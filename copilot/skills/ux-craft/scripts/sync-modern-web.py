#!/usr/bin/env python3
"""Re-vendor a curated subset of Modern Web Guidance (built distribution) into ux-craft.

Clones https://github.com/GoogleChrome/modern-web-guidance (shallow) to a temp dir,
copies a UX-focused subset of skills/modern-web-guidance/guides/ into
skills/ux-craft/references/modern-web/, rewrites `npx ... retrieve "id"`
cross-references to local relative Markdown links, and regenerates the marked
listing + snapshot line in references/modern-web-index.md.

Stdlib only. Requires git + network for the clone.
"""

import datetime
import os
import posixpath
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

REPO_URL = "https://github.com/GoogleChrome/modern-web-guidance.git"
SKILL_DIR = Path(__file__).resolve().parent.parent
DEST = SKILL_DIR / "references" / "modern-web"
INDEX = SKILL_DIR / "references" / "modern-web-index.md"

# Categories vendored completely.
FULL_CATEGORIES = {
    "css",
    "forms",
    "accessibility",
    "html",
    "visual-design",
    "user-experience",
    "ui-components",
}

# Categories vendored selectively (guide stems), to keep the corpus focused on
# broadly reusable UX patterns rather than one-off effects.
SELECTIVE = {
    "ui-atoms": {
        "icons",
        "single-line-overflow",
        "responsive-table",
        "viewport-aware-dropdowns",
        "position-aware-tooltips",
    },
    "ui-behaviors": {
        "animate-element-entry-exit",
        "animate-to-from-top-layer",
        "custom-button-actions",
        "declarative-dialog-popover-control",
        "light-dismiss-a-dialog",
        "motion",
        "persistent-top-layer-ui",
        "platform-controls-dismiss-dialog",
        "prevent-page-scroll-under-modal-dialog",
        "interactive-content-reveal",
        "search-hidden-content",
        "sortable-table",
        "same-document-transitions",
        "cross-document-transitions",
    },
}

# `(via `npx -y modern-web-guidance@latest retrieve "id"`)` or a bare
# `npx -y modern-web-guidance@latest retrieve "id"` reference.
REF_RE = re.compile(
    r"\(via\s*`(?:npx|pnpx)\s+(?:-y\s+)?modern-web-guidance@latest\s+retrieve\s+\"([^\"]+)\"`\)"
    r"|`(?:npx|pnpx)\s+(?:-y\s+)?modern-web-guidance@latest\s+retrieve\s+\"([^\"]+)\"`"
)
LISTING_RE = re.compile(
    r"<!-- GENERATED LISTING START -->.*?<!-- GENERATED LISTING END -->", re.S
)
SNAPSHOT_RE = re.compile(r"<!-- SNAPSHOT -->.*?<!-- /SNAPSHOT -->")


def first_heading(text: str) -> str:
    for line in text.splitlines():
        stripped = line.strip()
        if stripped.startswith("# "):
            return stripped[2:].strip()
        if stripped:
            break
    return "(untitled)"


def main() -> int:
    if DEST.parent != SKILL_DIR / "references" or DEST.name != "modern-web":
        print(f"Refusing to write outside the skill tree: {DEST}", file=sys.stderr)
        return 1
    if not INDEX.exists():
        print(f"Index not found: {INDEX}", file=sys.stderr)
        return 1

    tmp_root = Path("/tmp/opencode") if Path("/tmp/opencode").is_dir() else None
    tmp_dir = Path(tempfile.mkdtemp(prefix="modern-web-sync-", dir=tmp_root))
    try:
        clone_dir = tmp_dir / "repo"
        subprocess.run(
            ["git", "clone", "--depth", "1", REPO_URL, str(clone_dir)],
            check=True,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
        )
        commit = (
            subprocess.run(
                ["git", "-C", str(clone_dir), "rev-parse", "--short", "HEAD"],
                check=True,
                capture_output=True,
                text=True,
            )
            .stdout.strip()
        )
        src_guides = clone_dir / "skills" / "modern-web-guidance" / "guides"
        if not src_guides.is_dir():
            print(f"Unexpected built-repo layout, guides dir missing: {src_guides}", file=sys.stderr)
            return 1

        # Select guides: relative posix path -> source path.
        selected: dict[str, Path] = {}
        missing_selective: list[str] = []
        for category_path in sorted(p for p in src_guides.iterdir() if p.is_dir()):
            category = category_path.name
            md_files = sorted(category_path.glob("*.md"))
            if category in FULL_CATEGORIES:
                chosen = md_files
            elif category in SELECTIVE:
                wanted = SELECTIVE[category]
                chosen = [p for p in md_files if p.stem in wanted]
                found = {p.stem for p in chosen}
                missing_selective.extend(f"{category}/{s}" for s in sorted(wanted - found))
            else:
                continue
            for file_path in chosen:
                selected[f"{category}/{file_path.name}"] = file_path

        if missing_selective:
            print(f"Warning: selective guides not found upstream: {', '.join(missing_selective)}")

        # Guide id (filename stem) -> vendored relative path. First sorted wins on collision.
        id_to_target: dict[str, str] = {}
        for rel in sorted(selected):
            stem = Path(rel).stem
            if stem in id_to_target:
                print(f"Warning: duplicate vendored guide id {stem!r}; keeping {id_to_target[stem]}")
                continue
            id_to_target[stem] = rel

        if DEST.exists():
            shutil.rmtree(DEST)
        DEST.mkdir(parents=True)

        total_bytes = 0
        headings: dict[str, str] = {}
        for rel in sorted(selected):
            text = selected[rel].read_text(encoding="utf-8")
            headings[rel] = first_heading(text)
            current_dir = posixpath.dirname(rel)

            def repl(match: re.Match, current_dir: str = current_dir) -> str:
                gid = match.group(1) or match.group(2)
                target = id_to_target.get(gid)
                if target is None:
                    return (
                        f"`{gid}` (not vendored locally — upstream "
                        "`GoogleChrome/modern-web-guidance`)"
                    )
                link = posixpath.relpath(target, start=current_dir or ".")
                return f"[{gid}]({link})"

            rewritten = REF_RE.sub(repl, text)
            out_path = DEST / rel
            out_path.parent.mkdir(parents=True, exist_ok=True)
            out_path.write_text(rewritten, encoding="utf-8")
            total_bytes += len(rewritten.encode("utf-8"))

        # Regenerate the listing + snapshot line in the index.
        listing_lines: list[str] = []
        current_category = None
        for rel in sorted(selected):
            category = rel.split("/", 1)[0]
            if category != current_category:
                if current_category is not None:
                    listing_lines.append("")
                listing_lines.append(f"### `{category}/` ({sum(1 for r in selected if r.startswith(category + '/'))} guides)")
                listing_lines.append("")
                current_category = category
            listing_lines.append(f"- `{rel}` — {headings[rel]}")
        listing = (
            "<!-- GENERATED LISTING START -->\n"
            + "\n".join(listing_lines)
            + "\n<!-- GENERATED LISTING END -->"
        )

        index_text = INDEX.read_text(encoding="utf-8")
        if not LISTING_RE.search(index_text):
            print(f"Index is missing GENERATED LISTING markers: {INDEX}", file=sys.stderr)
            return 1
        index_text = LISTING_RE.sub(lambda _: listing, index_text, count=1)
        snapshot_text = (
            f"{datetime.date.today().isoformat()} · built repo commit {commit} · "
            f"{len(selected)} guides vendored"
        )
        index_text = SNAPSHOT_RE.sub(
            lambda _: f"<!-- SNAPSHOT -->{snapshot_text}<!-- /SNAPSHOT -->",
            index_text,
            count=1,
        )
        INDEX.write_text(index_text, encoding="utf-8")

        print(
            f"Vendored {len(selected)} guides ({total_bytes / 1024:.0f} KiB) "
            f"from {REPO_URL} @ {commit} into {DEST}"
        )
        return 0
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
