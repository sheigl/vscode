#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.10"
# dependencies = []
# ///
"""Sync the model catalog: llama-swap -> the llm_router gateway -> OpenCode + VS Code.

The chain, in order:

  0. commit+push any uncommitted changes in the ai.home repos (opencode-config,
     the VS Code repo, agents-config), so agents/skills/scripts edited here
     actually reach the other machines; --dry-run only reports them
  1. llama-swap configs on ai.home / desktop2.home / server.home  (source of truth)
  2. POST /api/v1/providers/{id}/models/preview then /models/sync on the gateway;
     then PUT /api/v1/models/{id} to fold each llama-swap entry's aliases onto
     its deployment's `aliases` list and to default `maxConcurrent` to 1 when a
     deployment has none (llama-swap configs keep includeAliasesInList off, so
     the provider sync sees canonical entries only)
  3. gen_litellm_models.py            -> ~/.config/opencode/opencode.jsonc, commit+push
  4. gen_vscode_models.py generate    -> ~/.config/Code/User/models.json, commit+push
     gen_vscode_models.py apply       -> machine-local chatLanguageModels.json
  5. gen_copilot.py generate          -> ~/.config/Code/User/copilot, commit+push
     gen_copilot.py apply             -> ~/.copilot agents/skills/mcp-config.json
  6. every other machine: pull the OpenCode / VS Code repos (and ~/.agents
     where cloned), apply, and tar-overlay the skill trees

Run this after editing any llama-swap config. It stops at the first failure, is
safe to re-run (every step is idempotent) and prints what changed.

    sync.py                 run the chain
    sync.py --dry-run       report drift only: compare each llama-swap endpoint
                            with the gateway, then preview both clients to /tmp and
                            diff them; nothing is written or committed
    sync.py --no-vscode     skip step 4

Requires LITELLM_SERVER and LITELLM_API_KEY in the environment.
"""

from __future__ import annotations

import io
import json
import os
import re
import shlex
import shutil
import subprocess
import sys
import tarfile
import tempfile
import time
import urllib.request
from pathlib import Path

OPENCODE_DIR = Path(os.environ.get("MODEL_SYNC_OPENCODE_DIR", "~/.config/opencode")).expanduser()
VSCODE_DIR = Path(os.environ.get("MODEL_SYNC_VSCODE_DIR", "~/.config/Code/User")).expanduser()
AGENTS_SKILLS_DIR = Path(os.environ.get("MODEL_SYNC_AGENTS_SKILLS_DIR", "~/.agents/skills")).expanduser()
AGENTS_DIR = Path(os.environ.get("MODEL_SYNC_AGENTS_DIR", "~/.agents")).expanduser()
WATCH = [w for w in os.environ.get("MODEL_SYNC_WATCH", "flash-next").split(",") if w]


def fail(msg: str) -> "NoReturn":  # type: ignore[name-defined]
    print(f"\nFAILED: {msg}", file=sys.stderr)
    raise SystemExit(1)


def need_env() -> None:
    missing = [v for v in ("LITELLM_SERVER", "LITELLM_API_KEY") if not os.environ.get(v)]
    if missing:
        fail(f"{', '.join(missing)} not set (both generators need them)")


def http_json(url: str, timeout: int = 15, auth: bool = True):
    headers = {"Authorization": f"Bearer {os.environ['LITELLM_API_KEY']}"} if auth else {}
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))


def litellm_models(timeout: int = 15) -> list[dict]:
    return http_json(os.environ["LITELLM_SERVER"].rstrip("/") + "/v1/models", timeout).get("data", [])


def router_get(path: str, timeout: int = 60):
    return http_json(os.environ["LITELLM_SERVER"].rstrip("/") + path, timeout)


def router_mutate(method: str, path: str, payload: dict, timeout: int = 900):
    """A management call that changes the gateway; a 409 is a conflict, not a retry."""
    url = os.environ["LITELLM_SERVER"].rstrip("/") + path
    req = urllib.request.Request(
        url, data=json.dumps(payload).encode("utf-8"), method=method,
        headers={"Authorization": f"Bearer {os.environ['LITELLM_API_KEY']}",
                 "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", "replace")
        fail(f"{method} {path} -> HTTP {exc.code}: {body[:600]}")


def router_post(path: str, payload: dict, timeout: int = 900):
    return router_mutate("POST", path, payload, timeout)


def router_put(path: str, payload: dict, timeout: int = 60):
    return router_mutate("PUT", path, payload, timeout)


def router_providers() -> tuple[list[dict], int | None]:
    """The gateway's providers (one per llama-swap machine) and the store revision."""
    payload = router_get("/api/v1/providers")
    items = payload.get("items", []) if isinstance(payload, dict) else payload
    return items, (payload.get("revision") if isinstance(payload, dict) else None)


def router_models() -> list[dict]:
    payload = router_get("/api/v1/models")
    return payload.get("items", []) if isinstance(payload, dict) else payload


def router_groups() -> list[dict]:
    payload = router_get("/api/v1/groups")
    return payload.get("items", []) if isinstance(payload, dict) else payload


def is_llamaswap_provider(p: dict) -> bool:
    """A provider that fronts a llama-swap: a public prefix and a /v1 base URL."""
    return bool(p.get("modelPrefix")) and "/v1" in str(p.get("baseUrl") or "")


def served_inventory(p: dict) -> list[dict]:
    """The models upstream llama-swap lists for this provider."""
    base = str(p["baseUrl"]).rsplit("/v1", 1)[0]
    return http_json(base + "/v1/models", 30, auth=False).get("data", [])


def upstream_aliases(p: dict, served: list[dict]) -> dict[str, list[str]]:
    """Canonical upstream id -> full public alias names declared by llama-swap.

    llama-swap's /v1/models reports each entry's aliases under
    meta.llamaswap.aliases (still present with includeAliasesInList off, which
    is what keeps alias entries out of the gateway's provider sync).
    """
    prefix = str(p.get("modelPrefix") or "")
    out: dict[str, list[str]] = {}
    for item in served:
        if not isinstance(item, dict) or not item.get("id"):
            continue
        mid = str(item["id"])
        meta = item.get("meta") if isinstance(item.get("meta"), dict) else {}
        ls_meta = meta.get("llamaswap") if isinstance(meta.get("llamaswap"), dict) else {}
        if str(ls_meta.get("type") or "").lower() == "alias":
            continue
        raw = ls_meta.get("aliases") or item.get("aliases") or []
        public: list[str] = []
        for alias in raw:
            name = f"{prefix}{alias}"
            if name not in public:
                public.append(name)
        out[mid] = public
    return out


def remap_groups(remap: dict[str, str], revision: int | None) -> int | None:
    """Point group members at the canonical deployment before alias deployments are pruned."""
    if not remap:
        return revision
    for group in router_groups():
        changed = False
        members: list[dict] = []
        seen: dict[str, dict] = {}
        for member in group.get("members") or []:
            if not isinstance(member, dict):
                continue
            old = str(member.get("deploymentId") or "")
            new = remap.get(old, old)
            if new != old:
                changed = True
            if new in seen:
                changed = True
                keep = seen[new]
                keep["enabled"] = bool(keep.get("enabled")) or bool(member.get("enabled"))
                keep["priority"] = min(int(keep.get("priority", 0)), int(member.get("priority", 0)))
                continue
            moved = dict(member)
            moved["deploymentId"] = new
            seen[new] = moved
            members.append(moved)
        payload = {k: v for k, v in group.items() if k not in ("id", "createdAt", "updatedAt")}
        ai_router = payload.get("aiRouter")
        if isinstance(ai_router, dict):
            ai_router = dict(ai_router)
            if ai_router.get("fallbackDeploymentId") in remap:
                ai_router["fallbackDeploymentId"] = remap[ai_router["fallbackDeploymentId"]]
                changed = True
            if isinstance(ai_router.get("routes"), list):
                routes = []
                for route in ai_router["routes"]:
                    route = dict(route) if isinstance(route, dict) else route
                    if isinstance(route, dict) and route.get("deploymentId") in remap:
                        route["deploymentId"] = remap[route["deploymentId"]]
                        changed = True
                    routes.append(route)
                ai_router["routes"] = routes
            payload["aiRouter"] = ai_router
        if not changed:
            continue
        payload["members"] = members
        response = router_put(f"/api/v1/groups/{group['id']}", payload)
        revision = sync_revision(response, revision)
        moved = sum(1 for m in group.get("members") or []
                    if isinstance(m, dict) and str(m.get("deploymentId")) in remap)
        print(f"    group {group.get('alias')}: remapped {moved} alias member(s) to canonical deployments")
    return revision


DEFAULT_MAX_CONCURRENT = 1


def reconcile_model_aliases(
    p: dict, aliases: dict[str, list[str]], revision: int | None
) -> tuple[int | None, int]:
    """Reconcile deployment fields the provider sync does not manage.

    - Write the llama-swap aliases onto the canonical deployment (`aliases`).
    - Default `maxConcurrent` to DEFAULT_MAX_CONCURRENT when the deployment has
      none (missing or 0 = unlimited); explicit positive values are preserved.
    """
    prefix = str(p.get("modelPrefix") or "")
    deployments = [m for m in router_models() if m.get("providerId") == p["id"]]
    updated = 0
    for model in deployments:
        changes: list[str] = []
        payload = {k: v for k, v in model.items() if k not in ("id", "createdAt", "updatedAt")}
        upstream = str(model.get("upstreamModel"))
        if upstream in aliases:
            want = aliases[upstream]
            current = [str(a) for a in (model.get("aliases") or [])]
            if current != want:
                payload["aliases"] = want
                changes.append(f"aliases = {', '.join(want) if want else '(none)'}")
        concurrency = model.get("maxConcurrent")
        if concurrency is None or int(concurrency or 0) <= 0:
            payload["maxConcurrent"] = DEFAULT_MAX_CONCURRENT
            changes.append(f"maxConcurrent = {DEFAULT_MAX_CONCURRENT}")
        if not changes:
            continue
        response = router_put(f"/api/v1/models/{model['id']}", payload)
        revision = sync_revision(response, revision)
        updated += 1
        print(f"       ~ {model.get('alias')}: {'; '.join(changes)}")
    return revision, updated


def run(cmd: list[str], cwd: Path | None = None, quiet: bool = False) -> str:
    print(f"  $ {' '.join(cmd)}" + (f"   (in {cwd})" if cwd else ""), flush=True)
    proc = subprocess.run(cmd, cwd=str(cwd) if cwd else None, capture_output=True, text=True)
    out = (proc.stdout or "") + (proc.stderr or "")
    if proc.returncode != 0:
        print(out[-1200:])
        fail(f"exit {proc.returncode}: {cmd[0]}")
    if not quiet:
        for line in out.strip().splitlines()[-6:]:
            print(f"     {line}"[:200])
    return out


def capture(cmd: list[str], cwd: Path | None = None) -> tuple[int, str]:
    proc = subprocess.run(cmd, cwd=str(cwd) if cwd else None, capture_output=True, text=True)
    return proc.returncode, (proc.stdout or "") + (proc.stderr or "")


def ssh_capture(host: str, script: str) -> tuple[int, str]:
    """Run a shell script on host in a login shell, so uv/git are on PATH."""
    return capture(["ssh", "-o", "BatchMode=yes", "-o", "ConnectTimeout=10", host,
                    "bash -lc " + shlex.quote(script)])


def remote_hosts() -> list[str]:
    """Every machine that reaches its llama-swap config over ssh.

    Taken from scripts/config.json so a new box only has to be added there.
    MODEL_SYNC_REMOTE_HOSTS=host1,host2 overrides it for a one-off run.
    """
    env = os.environ.get("MODEL_SYNC_REMOTE_HOSTS")
    if env is not None:
        return [h.strip() for h in env.split(",") if h.strip()]
    try:
        cfg = json.loads((OPENCODE_DIR / "scripts" / "config.json").read_text())
        machines = cfg.get("llama_swap", {}).get("machines", {})
    except (OSError, json.JSONDecodeError):
        return []
    hosts: list[str] = []
    for machine in machines.values():
        host = (machine or {}).get("ssh")
        if host and host not in hosts:
            hosts.append(host)
    return hosts


PROBE = ('[ -d "$HOME/.config/opencode/.git" ] && echo opencode; '
         '[ -d "$HOME/.agents/.git" ] && echo agentsrepo; '
         '[ -f "$HOME/.config/Code/User/models.json" ] && echo vscode; '
         '[ -d "$HOME/.copilot" ] && echo copilot; true')

PULL = ('git -C "$DIR" fetch --prune origin'
        ' && ( git -C "$DIR" merge --ff-only origin/HEAD'
        ' || git -C "$DIR" pull --ff-only )')


def _tar_filter(info: tarfile.TarInfo) -> tarfile.TarInfo | None:
    """Leave caches and editor droppings out of the copied trees."""
    parts = Path(info.name).parts
    if "__pycache__" in parts or ".git" in parts:
        return None
    if info.name.endswith((".pyc", ".pyo", ".DS_Store")):
        return None
    return info


def _tree_stats(path: Path) -> tuple[int, int]:
    """(entries, files) of a tree, caches excluded — the counts a sync reports."""
    if not path.is_dir():
        return 0, 0
    files = [p for p in path.rglob("*") if p.is_file()
             and "__pycache__" not in p.parts and ".git" not in p.parts
             and p.suffix not in (".pyc", ".pyo") and p.name != ".DS_Store"]
    entries = sum(1 for p in path.iterdir() if p.is_dir())
    return entries, len(files)


def _md_count(path: Path) -> int:
    return len(list(path.glob("*.md"))) if path.is_dir() else 0


def _copilot_counts() -> tuple[int, int]:
    agents = VSCODE_DIR / "copilot" / "agents"
    skills = VSCODE_DIR / "copilot" / "skills"
    n_agents = len(list(agents.glob("*.agent.md"))) if agents.is_dir() else 0
    n_skills = sum(1 for p in skills.iterdir() if p.is_dir()) if skills.is_dir() else 0
    return n_agents, n_skills


def push_dir(host: str, local: Path, remote: str) -> tuple[int, str]:
    """Overlay a directory onto a host (tar over ssh).

    Existing files are replaced, but files the source no longer has are left
    alone: a machine may keep its own skills next to the shared ones.
    """
    if not local.exists():
        return 1, f"{local} does not exist"
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w:gz") as tar:
        tar.add(local, arcname=".", filter=_tar_filter)
    script = f'mkdir -p {remote} && tar -xzf - -C {remote}'
    proc = subprocess.run(
        ["ssh", "-o", "BatchMode=yes", "-o", "ConnectTimeout=10", host,
         "bash -lc " + shlex.quote(script)],
        input=buf.getvalue(), capture_output=True,
    )
    return proc.returncode, (proc.stdout + proc.stderr).decode("utf-8", "replace")


def sync_remote(hosts: list[str], vscode: bool) -> list[str]:
    """Pull the generated files on the other machines. Best effort per host.

    Returns the list of failures; main() exits non-zero if it is not empty.
    """
    print("\n6. pulling the generated files on the other machines ...")
    if not hosts:
        print("  no remote machines configured")
        return []
    failures: list[str] = []
    oc_dirs, oc_files = _tree_stats(OPENCODE_DIR / "skills")
    sh_dirs, sh_files = _tree_stats(AGENTS_SKILLS_DIR)
    n_agents = _md_count(OPENCODE_DIR / "agents")
    n_models = len(vscode_model_keys())
    cp_agents, cp_skills = _copilot_counts()
    for host in hosts:
        rc, out = ssh_capture(host, PROBE)
        if rc != 0:
            print(f"  {host}: unreachable")
            for line in out.strip().splitlines()[-2:]:
                print(f"     {line}"[:200])
            failures.append(host)
            continue
        have = set(out.split())
        print(f"  {host}:")
        if "opencode" in have:
            rc, out = ssh_capture(host, PULL.replace("$DIR", "$HOME/.config/opencode"))
            suffix = f" ({n_agents} agents, {oc_dirs} skills)" if rc == 0 else ""
            print(f"    OpenCode  {'ok' if rc == 0 else 'FAILED'}{suffix}")
            if rc:
                failures.append(f"{host}:opencode")
                for line in out.strip().splitlines()[-3:]:
                    print(f"      {line}"[:200])
        else:
            print("    OpenCode  no checkout, skipped")

        # Both skill trees are git-tracked on ai.home (~/.config/opencode in
        # opencode-config, ~/.agents in agents-config). The OpenCode pull
        # above already delivers the opencode skills, but keep the tar
        # overlay so skills still update when a host's pull is blocked by
        # local edits. Hosts with an agents-config checkout pull ~/.agents;
        # the rest receive ~/.agents/skills by tar overlay (which also
        # carries this sync skill and its scripts).
        if "agentsrepo" in have:
            rc, out = ssh_capture(host, PULL.replace("$DIR", "$HOME/.agents"))
        else:
            rc, out = push_dir(host, AGENTS_SKILLS_DIR, "$HOME/.agents/skills")
        suffix = f" ({sh_dirs} dirs, {sh_files} files)" if rc == 0 else ""
        print(f"    Shared    {'ok' if rc == 0 else 'FAILED'}{suffix}")
        if rc:
            failures.append(f"{host}:shared")
            for line in out.strip().splitlines()[-3:]:
                print(f"      {line}"[:200])

        rc, out = push_dir(host, OPENCODE_DIR / "skills", "$HOME/.config/opencode/skills")
        suffix = f" ({oc_dirs} dirs, {oc_files} files)" if rc == 0 else ""
        print(f"    Skills    {'ok' if rc == 0 else 'FAILED'}{suffix}")
        if rc:
            failures.append(f"{host}:skills")
            for line in out.strip().splitlines()[-3:]:
                print(f"      {line}"[:200])

        if not vscode:
            continue
        if "vscode" in have:
            rc, out = ssh_capture(
                host,
                PULL.replace("$DIR", "$HOME/.config/Code/User")
                + ' && cd "$HOME/.config/Code/User" && uv run gen_vscode_models.py apply',
            )
            suffix = f" ({n_models} models)" if rc == 0 else ""
            print(f"    VS Code   {'ok' if rc == 0 else 'FAILED'}{suffix}")
            if rc:
                failures.append(f"{host}:vscode")
                for line in out.strip().splitlines()[-3:]:
                    print(f"      {line}"[:200])
        else:
            print("    VS Code   no models.json, skipped")

        if "vscode" in have:
            rc, out = ssh_capture(
                host,
                'cd "$HOME/.config/Code/User"'
                ' && if [ -f gen_copilot.py ]; then uv run gen_copilot.py apply;'
                ' else echo "no gen_copilot.py in this checkout"; fi',
            )
            suffix = f" ({cp_agents} agents, {cp_skills} skills)" if rc == 0 else ""
            print(f"    Copilot   {'ok' if rc == 0 else 'FAILED'}{suffix}")
            if rc:
                failures.append(f"{host}:copilot")
                for line in out.strip().splitlines()[-3:]:
                    print(f"      {line}"[:200])
        elif "copilot" in have:
            rc, out = push_dir(host, VSCODE_DIR / "copilot", "$HOME/.copilot")
            suffix = f" ({cp_agents} agents, {cp_skills} skills)" if rc == 0 else ""
            print(f"    Copilot   {'ok' if rc == 0 else 'FAILED'}{suffix}")
            if rc:
                failures.append(f"{host}:copilot")
                for line in out.strip().splitlines()[-3:]:
                    print(f"      {line}"[:200])
        else:
            print("    Copilot   no ~/.copilot, skipped")
    return failures


def opencode_view(path: Path) -> dict[str, dict]:
    """Parse the model blocks of an opencode.jsonc."""
    txt = path.read_text()
    out: dict[str, dict] = {}
    for key, body in re.findall(r'^\s{8}"([^"]+)":\s*\{(.*?)\n\s{8}\}', txt, re.M | re.S):
        lim = re.search(r'"limit":\s*\{\s*"context":\s*(\d+),\s*"input":\s*(\d+),\s*"output":\s*(\d+)', body)
        out[key] = {
            "context": int(lim.group(1)) if lim else None,
            "input": int(lim.group(2)) if lim else None,
            "output": int(lim.group(3)) if lim else None,
            "vision": '"image"' in body,
            "tool_call": re.search(r'"tool_call":\s*true', body) is not None,
            "reasoning": re.search(r'"reasoning":\s*true', body) is not None,
        }
    return out


def opencode_model_keys(path: Path | None = None) -> set[str]:
    return set(opencode_view(path or OPENCODE_DIR / "opencode.jsonc"))


def opencode_limits(path: Path | None = None) -> list[tuple[str, int, int, int]]:
    view = opencode_view(path or OPENCODE_DIR / "opencode.jsonc")
    return [(k, v["context"], v["input"], v["output"]) for k, v in view.items()
            if v["context"] is not None]


def vscode_view(path: Path | None = None) -> dict[str, dict]:
    path = path or VSCODE_DIR / "models.json"
    if not path.exists():
        return {}
    data = json.loads(path.read_text())
    models = data.get("models", []) if isinstance(data, dict) else data
    return {
        (m.get("name") or m.get("id")): {
            "input": m.get("maxInputTokens"),
            "output": m.get("maxOutputTokens"),
            "vision": m.get("vision"),
            "tool_call": m.get("toolCalling"),
        }
        for m in models
    }


def vscode_model_keys(path: Path | None = None) -> set[str]:
    return set(vscode_view(path))


def print_limit_sanity(path: Path, note: str = "") -> None:
    print(f"\nlimit sanity (OpenCode{note})")
    limits = opencode_limits(path)
    bad = [(k, c, i) for k, c, i, o in limits if i <= 1 or o >= c]
    if bad:
        for k, c, i in bad:
            print(f"  !! {k}: context {c}, input {i} — OpenCode will compact immediately")
        print("     fix with an override in ~/.config/opencode/scripts/config.json")
    else:
        print("  ok: no entry with input<=1 or output>=context")
    for k, c, i, o in limits:
        if any(w.lower() in k.lower() for w in WATCH):
            print(f"  {k}: context {c}, input {i}, output {o}")


def print_synced_content() -> None:
    """Counts of everything a sync distributes (agents, skills, Copilot)."""
    oc_dirs, oc_files = _tree_stats(OPENCODE_DIR / "skills")
    sh_dirs, sh_files = _tree_stats(AGENTS_SKILLS_DIR)
    cp_agents, cp_skills = _copilot_counts()
    print("\nsynced content (ai.home counts)")
    print(f"  OpenCode agents     {_md_count(OPENCODE_DIR / 'agents')}")
    print(f"  commands            {_md_count(OPENCODE_DIR / 'commands')}")
    print(f"  opencode skills     {oc_dirs} dirs / {oc_files} files")
    print(f"  shared skills       {sh_dirs} dirs / {sh_files} files")
    print(f"  Copilot agents      {cp_agents}")
    print(f"  Copilot skills      {cp_skills}")


def print_remote(remote: list[str], failures: list[str] | None) -> None:
    print("\nother machines (step 6, over ssh)")
    if failures is None:
        print(f"  would pull/apply on: {', '.join(remote) or '(none)'}   (dry run)")
    elif failures:
        print(f"  FAILED: {', '.join(failures)}")
        print("  fix the host and re-run sync.py (every step is idempotent)")
    else:
        print(f"  updated: {', '.join(remote) or '(none)'}")


def print_router_drift() -> None:
    """Router vs llama-swap: canonical ids, their aliases, and metadata the catalog needs."""
    print("\nRouter vs llama-swap (source of truth)")
    try:
        providers, _ = router_providers()
        models = router_models()
    except Exception as exc:
        print(f"  could not read the router ({str(exc)[:120]}); check skipped")
        return
    clean = True
    for p in providers:
        if not is_llamaswap_provider(p):
            continue
        prefix = p["modelPrefix"]
        try:
            served_items = served_inventory(p)
        except Exception as exc:
            print(f"  {prefix}: unreachable ({str(exc)[:100]})")
            clean = False
            continue
        alias_map = upstream_aliases(p, served_items)
        served = set(alias_map)
        separate_alias_items = [
            str(it.get("id")) for it in served_items
            if isinstance(it, dict)
            and str(((it.get("meta") or {}).get("llamaswap") or {}).get("type") or "").lower() == "alias"
        ]
        here = [m for m in models if m.get("providerId") == p["id"]]
        have = {str(m.get("upstreamModel")) for m in here}
        missing = sorted(served - have)
        stale = sorted(have - served)
        by_upstream: dict[str, list[dict]] = {}
        for model in here:
            by_upstream.setdefault(str(model.get("upstreamModel")), []).append(model)
        alias_gaps: list[tuple[str, list[str], list[str]]] = []
        for uid in sorted(served):
            want = alias_map.get(uid) or []
            candidates = by_upstream.get(uid) or []
            if not candidates:
                continue
            model = next((m for m in candidates if m.get("alias") == f"{prefix}{uid}"), candidates[0])
            current = [str(a) for a in (model.get("aliases") or [])]
            if current != want:
                alias_gaps.append((str(model.get("alias")), want, current))
        concurrency_gaps = [
            str(m.get("alias")) for m in here
            if m.get("maxConcurrent") is None or int(m.get("maxConcurrent") or 0) <= 0
        ]
        drift_parts = []
        if missing or stale:
            drift_parts.append(f"+{len(missing)} -{len(stale)}")
        if alias_gaps:
            drift_parts.append(f"aliases {len(alias_gaps)}")
        if concurrency_gaps:
            drift_parts.append(f"maxConcurrent {len(concurrency_gaps)}")
        drift = " ".join(drift_parts) if drift_parts else "ok"
        print(f"  {prefix}: {len(served)} served, {len(served & have)} in the router   {drift}")
        for i in missing:
            print(f"    + {prefix}{i}")
        for i in stale:
            print(f"    - {prefix}{i}")
        for name, want, current in alias_gaps[:6]:
            print(f"    ~ {name}: {len(current)} alias(es), expected {len(want)}"
                  + (f" ({', '.join(want)})" if want else ""))
        if len(alias_gaps) > 6:
            print(f"    ~ ... {len(alias_gaps) - 6} more alias list(s) out of date")
        if concurrency_gaps:
            print(f"    ~ {len(concurrency_gaps)} deployment(s) without maxConcurrent"
                  f" (default {DEFAULT_MAX_CONCURRENT}; e.g. {concurrency_gaps[0]})")
        if separate_alias_items:
            clean = False
            print(f"    ! upstream lists {len(separate_alias_items)} alias entry/entries separately"
                  f" (includeAliasesInList: true); gateway sync expects canonical entries only")
        if missing or stale or alias_gaps or concurrency_gaps:
            clean = False
        gaps = [m.get("alias") for m in here
                if not (m.get("contextLength") and m.get("maxOutputTokens"))]
        if gaps:
            print(f"    ~ {len(gaps)} alias(es) still without context and/or max output"
                  f" (e.g. {gaps[0]}); a sync that reports them fixes that")
    if clean:
        print("  ok: every llama-swap id and alias is in the router")


def plan_lists(plan: dict) -> tuple[list, list, list, list, list]:
    """added/updated/removed/blocked/missing, whichever way the plan spells them.

    A build may report counts (additions/updates) with an items list that carries
    the action, or the newer added/updated/removed arrays; accept both.
    """
    items = [i for i in (plan.get("items") or []) if isinstance(i, dict)]
    def pick(key, action):
        got = plan.get(key)
        if isinstance(got, list):
            return got
        return [i for i in items if i.get("action") == action]
    return (pick("added", "add"), pick("updated", "update"), pick("removed", "remove"),
            plan.get("blocked") or [], plan.get("missing") or [])


def sync_revision(applied, previous):
    """The sync response's revision may be a number or the whole store snapshot."""
    rev = (applied or {}).get("revision", previous)
    return rev.get("revision", previous) if isinstance(rev, dict) else rev


def sync_router() -> None:
    """Each machine provider: preview, apply, then fold upstream aliases onto deployments.

    Apply re-discovers rather than replaying the preview, so its plan is the
    authoritative one. Prune is unconditional, so a provider whose inventory
    came back empty would delete its models; the router refuses a zero-model
    discovery as an error, which is why a failure here stops the run.

    llama-swap configs set includeAliasesInList: false, so the gateway sees one
    canonical model per entry; the entry's aliases arrive in meta.llamaswap and
    are written to the deployment's `aliases` list. Any old separate alias
    deployment is remapped in groups and removed by the provider sync first.
    """
    providers, revision = router_providers()
    if revision is None:
        fail("GET /api/v1/providers returned no revision")
    targets = [p for p in providers if is_llamaswap_provider(p)]
    if not targets:
        fail("no llama-swap providers on the router")
    inventories: dict[str, tuple[list[dict] | None, str]] = {}
    for p in targets:
        try:
            served = served_inventory(p)
        except Exception as exc:
            inventories[p["id"]] = (None, str(exc))
        else:
            inventories[p["id"]] = (served, "" if served else "empty inventory")
    alias_maps: dict[str, dict[str, list[str]]] = {}
    for p in targets:
        served, error = inventories[p["id"]]
        if served and not error:
            alias_maps[p["id"]] = upstream_aliases(p, served)
    remap: dict[str, str] = {}
    if alias_maps:
        models = router_models()
        by_alias = {str(m.get("alias")): m for m in models}
        for p in targets:
            wanted = alias_maps.get(p["id"])
            if not wanted:
                continue
            prefix = str(p["modelPrefix"])
            for uid, public_aliases in wanted.items():
                canonical = by_alias.get(f"{prefix}{uid}")
                if not canonical or canonical.get("providerId") != p["id"]:
                    continue
                for public in public_aliases:
                    alias_model = by_alias.get(public)
                    if (alias_model and alias_model.get("providerId") == p["id"]
                            and alias_model.get("id") != canonical.get("id")):
                        remap[alias_model["id"]] = canonical["id"]
    if remap:
        print(f"  folding {len(remap)} separate alias deployment(s) into model aliases ...")
        revision = remap_groups(remap, revision)
    for p in targets:
        print(f"\n  {p['modelPrefix']:<10} {p.get('name')}")
        served, error = inventories[p["id"]]
        if served is None:
            print(f"     skipped: unreachable ({error[:90]})")
            continue
        if not served:
            print("     skipped: the inventory came back empty; a sync would prune every model")
            continue
        preview = router_post(f"/api/v1/providers/{p['id']}/models/preview", {"revision": revision})
        plan = (preview or {}).get("plan") or {}
        add, upd, rem, blocked, missing = plan_lists(plan)
        print(f"     preview: discovered {plan.get('discovered', '?')}"
              f"  +{len(add) or plan.get('additions', 0)}"
              f" ~{len(upd) or plan.get('updates', 0)}"
              f" -{len(missing)}"
              + (f"  blocked {len(blocked)}" if blocked else ""))
        applied = router_post(f"/api/v1/providers/{p['id']}/models/sync", {"revision": revision})
        plan = (applied or {}).get("plan") or {}
        revision = sync_revision(applied, revision)
        add, upd, rem, blocked, missing = plan_lists(plan)
        print(f"     applied: +{len(add)} ~{len(upd)} -{len(rem)}"
              f"  unchanged {plan.get('unchanged', '?')}  (revision {revision})")
        for it in add:
            print(f"       + {it.get('alias')}")
        for it in upd:
            ch = it.get("changes")
            print(f"       ~ {it.get('alias')}" + (f": {', '.join(ch)}" if ch else ""))
        for it in rem:
            print(f"       - {it.get('alias')}  (upstream {it.get('upstreamModel')})")
        for it in blocked:
            print(f"       ! {it.get('alias')}: {it.get('reason')}")
        for w in plan.get("warnings") or []:
            print(f"       warning: {w}")
        revision, n_models = reconcile_model_aliases(
            p, alias_maps.get(p["id"], {}), revision)
        if n_models:
            print(f"     deployments: {n_models} updated (aliases / maxConcurrent)")


def make_preview(cmd: list[str], cwd: Path, target: Path, label: str) -> bool:
    """Generate a catalog file to a temp path. The generators stage only their
    own target, so a temp path outside a repo writes the file and stops at the
    skipped commit; that exit code is expected and ignored."""
    rc, out = capture(cmd + [str(target)], cwd=cwd)
    if target.exists():
        return True
    print(f"\n{label}\n  could not generate a preview (exit {rc})")
    for line in out.strip().splitlines()[-3:]:
        print(f"    {line}"[:200])
    return False


def print_view_diff(title: str, live: dict[str, dict], preview: dict[str, dict]) -> None:
    added = sorted(set(preview) - set(live))
    removed = sorted(set(live) - set(preview))
    changed = sorted(k for k in set(live) & set(preview) if live[k] != preview[k])
    if not (added or removed or changed):
        print(f"\n{title}\n  models: {len(live)}   (no change)")
        return
    print(f"\n{title}\n  models: {len(live)} -> {len(preview)}   "
          f"+{len(added)} -{len(removed)}" + (f" ~{len(changed)}" if changed else ""))
    for k in added:
        print(f"    + {k}")
    for k in removed:
        print(f"    - {k}")
    for k in changed:
        bits = [f"{f} {live[k].get(f)} -> {preview[k].get(f)}"
                for f in ("context", "input", "output", "vision", "tool_call", "reasoning")
                if live[k].get(f) != preview[k].get(f)]
        print(f"    ~ {k}" + (": " + ", ".join(bits) if bits else ""))


def dry_run_report(remote: list[str]) -> None:
    print("\n2. checking for drift (nothing is written) ...")
    print_router_drift()

    base = Path("/tmp/opencode")
    tmp = Path(tempfile.mkdtemp(prefix="model-catalog-dry-",
                                dir=str(base) if base.is_dir() else None))
    generated = None
    try:
        oc_target = tmp / "opencode.jsonc"
        if make_preview(["uv", "run", "scripts/gen_litellm_models.py"],
                        OPENCODE_DIR, oc_target, "OpenCode"):
            generated = oc_target
            print_view_diff("OpenCode (~/.config/opencode/opencode.jsonc)",
                            opencode_view(OPENCODE_DIR / "opencode.jsonc"),
                            opencode_view(oc_target))

        vs_target = tmp / "models.json"
        if make_preview(["uv", "run", "gen_vscode_models.py"],
                        VSCODE_DIR, vs_target, "VS Code"):
            print_view_diff("VS Code (~/.config/Code/User/models.json)",
                            vscode_view(), vscode_view(vs_target))

        print_limit_sanity(generated or OPENCODE_DIR / "opencode.jsonc",
                           ", generated" if generated else "")
        print_synced_content()
    finally:
        shutil.rmtree(tmp, ignore_errors=True)

    print_remote(remote, None)


def report(litellm: list[dict], before: set[str], oc_before: set[str], vs_before: set[str],
           remote: list[str], remote_failures: list[str] | None = None) -> None:
    ids = {m["id"] for m in litellm}
    added, removed = sorted(ids - before), sorted(before - ids)
    print("\nrouter")
    print(f"  models: {len(ids)}" + (f"   +{len(added)} -{len(removed)}" if (added or removed) else "   (no change)"))
    for i in added:
        print(f"    + {i}")
    for i in removed:
        print(f"    - {i}")

    oc_now, vs_now = opencode_model_keys(), vscode_model_keys()
    print("\nOpenCode (~/.config/opencode/opencode.jsonc)")
    print(f"  models: {len(oc_now)}" + (f"   +{len(oc_now - oc_before)} -{len(oc_before - oc_now)}"
                                        if oc_now != oc_before else "   (no change)"))
    missing = sorted(i for i in (ids - oc_now)
                     if not re.search(r"embed|rerank", i, re.I))
    if missing:
        print(f"  in the router but not generated: {missing[:6]}{' ...' if len(missing) > 6 else ''}")
    if not vs_before and not vs_now:
        print("\nVS Code: models.json not found, skipped")
    else:
        print(f"\nVS Code (~/.config/Code/User/models.json)")
        print(f"  models: {len(vs_now)}" + (f"   +{len(vs_now - vs_before)} -{len(vs_before - vs_now)}"
                                            if vs_now != vs_before else "   (no change)"))

    print_limit_sanity(OPENCODE_DIR / "opencode.jsonc")
    print_synced_content()
    print_remote(remote, remote_failures)


_SECRET_NAMES = {"service.json", ".env"}
_SECRET_SUFFIXES = (".pem", ".key")


def _git(repo: Path, *args: str) -> subprocess.CompletedProcess:
    return subprocess.run(["git", "-C", str(repo), *args], capture_output=True, text=True)


def commit_uncommitted(dry: bool) -> None:
    """Commit+push anything uncommitted in the ai.home repos, before syncing.

    Covers opencode-config, the VS Code repo and agents-config. Ignored
    files are untouched (git add -A respects .gitignore) and secret-named
    files are left unstaged. --dry-run only reports what would be committed.
    A clean repo that is ahead of its upstream is pushed too, so a failed
    push from an earlier run is retried here. Aborts the sync on failure:
    hosts pull from the remotes, so an unpushed commit would be silently
    skipped by every other machine.
    """
    for repo in (OPENCODE_DIR, VSCODE_DIR, AGENTS_DIR):
        if not (repo / ".git").exists():
            print(f"  {repo}: no git repo, skipped")
            continue
        label = str(repo).replace(str(Path.home()), "~")
        status = _git(repo, "status", "--porcelain").stdout.strip()
        ahead = _git(repo, "rev-list", "--count", "@{upstream}..HEAD")
        ahead_n = (int(ahead.stdout.strip())
                   if ahead.returncode == 0 and ahead.stdout.strip().isdigit() else 0)
        if not status and not ahead_n:
            print(f"  {label}: clean")
            continue
        if dry:
            if status:
                files = status.splitlines()
                print(f"  {label}: would commit {len(files)} uncommitted file(s) + push:")
                for line in files[:12]:
                    print(f"    {line}")
                if len(files) > 12:
                    print(f"    ... and {len(files) - 12} more")
            else:
                print(f"  {label}: would push {ahead_n} commit(s)")
            continue
        did_commit = False
        if status:
            _git(repo, "add", "-A")
            staged = _git(repo, "diff", "--cached", "--name-only").stdout.splitlines()
            skipped = [f for f in staged
                       if Path(f).name in _SECRET_NAMES
                       or f.endswith(_SECRET_SUFFIXES)
                       or "credential" in Path(f).name.lower()]
            for f in skipped:
                _git(repo, "restore", "--staged", "--", f)
                print(f"  {label}: left unstaged (secret-named): {f}")
            staged = [f for f in staged if f not in skipped]
            if staged:
                body = "\n".join(f"- {f}" for f in staged[:50])
                if len(staged) > 50:
                    body += f"\n... and {len(staged) - 50} more"
                c = _git(repo, "commit", "-q", "-m",
                         "sync: auto-commit uncommitted changes before syncing",
                         "-m", body)
                if c.returncode != 0:
                    fail(f"pre-sync commit failed in {label}: "
                         f"{(c.stderr or c.stdout).strip()[:200]}")
                short = _git(repo, "rev-parse", "--short", "HEAD").stdout.strip()
                print(f"  {label}: committed {len(staged)} file(s) ({short})")
                did_commit = True
        if not (did_commit or ahead_n):
            continue
        p = _git(repo, "push", "-q")
        if p.returncode != 0:
            time.sleep(3)
            p = _git(repo, "push", "-q")
        if p.returncode != 0:
            fail(f"pre-sync push failed in {label}: "
                 f"{(p.stderr or p.stdout).strip()[:200]}")
        print(f"  {label}: pushed")


def main() -> int:
    dry = "--dry-run" in sys.argv
    skip_vscode = "--no-vscode" in sys.argv
    need_env()

    print("\n0. committing uncommitted changes in the ai.home repos ...")
    commit_uncommitted(dry)

    print("1. reading the current catalog ...")
    try:
        before_models = litellm_models()
    except Exception as exc:
        fail(f"cannot read the gateway ({exc}); is the router up? try without --dry-run")
    before = {m["id"] for m in before_models}
    oc_before, vs_before = opencode_model_keys(), vscode_model_keys()
    remote = remote_hosts()
    print(f"  router {len(before)} models | OpenCode {len(oc_before)} | VS Code {len(vs_before)}")

    if dry:
        dry_run_report(remote)
        print("\n(dry run: nothing was regenerated)")
        return 0

    print("\n2. syncing the router from llama-swap ...")
    sync_router()

    print("\n3. confirming the gateway list ...")
    after_models = litellm_models()
    added = {m["id"] for m in after_models} - before
    print(f"  up: {len(after_models)} models" + (f"  (+{len(added)} new)" if added else ""))

    print("\n4. regenerating the OpenCode config ...")
    if not (OPENCODE_DIR / "scripts/gen_litellm_models.py").exists():
        fail(f"no scripts/gen_litellm_models.py under {OPENCODE_DIR}")
    run(["uv", "run", "scripts/gen_litellm_models.py"], cwd=OPENCODE_DIR)

    have_vscode = (VSCODE_DIR / "gen_vscode_models.py").exists()
    if skip_vscode:
        print("\n5. VS Code: skipped (--no-vscode)")
    elif have_vscode:
        print("\n5. regenerating the VS Code config ...")
        run(["uv", "run", "gen_vscode_models.py"], cwd=VSCODE_DIR)
        run(["uv", "run", "gen_vscode_models.py", "apply"], cwd=VSCODE_DIR)
        vs_before = vs_before
    else:
        print(f"\n5. VS Code: no gen_vscode_models.py under {VSCODE_DIR}, skipped")

    if skip_vscode:
        print("\n5b. Copilot: skipped (--no-vscode)")
    elif (VSCODE_DIR / "gen_copilot.py").exists():
        print("\n5b. translating the OpenCode customizations for Copilot ...")
        run(["uv", "run", "gen_copilot.py"], cwd=VSCODE_DIR)
        run(["uv", "run", "gen_copilot.py", "apply"], cwd=VSCODE_DIR)
    else:
        print(f"\n5b. Copilot: no gen_copilot.py under {VSCODE_DIR}, skipped")

    failures = sync_remote(remote, vscode=not skip_vscode and have_vscode)
    report(after_models, before, oc_before, vs_before, remote, failures)
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
