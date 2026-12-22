#!/usr/bin/env bun
/**
 * Zero-dependency headless Chrome UX auditor & screenshot runner.
 * Talks directly to local Google Chrome / Chromium via Chrome DevTools Protocol (CDP).
 *
 * Usage:
 *   bun ux-check.mjs <url-or-html-file> [options]
 *
 * Options:
 *   --out <dir>              Directory for PNG screenshots & report.json (default: /tmp/opencode/ux-review)
 *   --viewports <list>       Comma-separated WxH list (default: 1440x900,390x844)
 *   --design <path>          Path to DESIGN.md (YAML frontmatter tokens checked for drift)
 *   --thesis <selector>      CSS selector for primary thesis/headline (must be visible above fold)
 *   --action <selector>      CSS selector for primary CTA (must be visible above fold & wired)
 *   --before <json-file>     Save interactive wiring inventory before editing
 *   --kept <json-file>       Verify all interactive wiring from --before still exists
 *   --no-shots               Skip writing PNG screenshots
 *   --json                   Print machine-readable JSON only to stdout
 *   --help                   Show this help text
 *
 * Exit codes:
 *   0  Clean (no primary error findings)
 *   1  Runtime / launch / target load error
 *   2  Primary UX/layout findings detected (or missing wiring on --kept)
 */

import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const SCRIPT_DIR = path.dirname(new URL(import.meta.url).pathname);
const DOM_AUDIT_PATH = path.join(SCRIPT_DIR, "dom-audit.js");

function parseArgs(argv) {
  const args = {
    target: null,
    outDir: "/tmp/opencode/ux-review",
    viewports: [
      { name: "desktop", width: 1440, height: 900 },
      { name: "mobile", width: 390, height: 844 },
    ],
    designPath: null,
    thesisSelector: null,
    actionSelector: null,
    beforePath: null,
    keptPath: null,
    noShots: false,
    jsonOnly: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--help" || a === "-h") {
      args.help = true;
    } else if (a === "--out" && argv[i + 1]) {
      args.outDir = argv[++i];
    } else if (a === "--viewports" && argv[i + 1]) {
      const parts = argv[++i].split(",").map((s) => s.trim()).filter(Boolean);
      args.viewports = parts.map((p, idx) => {
        const m = p.match(/^(\d+)x(\d+)$/i);
        if (!m) throw new Error(`Invalid viewport "${p}" (expected WxH, e.g. 1440x900)`);
        const width = parseInt(m[1], 10);
        const height = parseInt(m[2], 10);
        const name = width <= 480 ? "mobile" : width >= 1024 ? "desktop" : `vp${idx + 1}-${width}`;
        return { name, width, height };
      });
    } else if (a === "--design" && argv[i + 1]) {
      args.designPath = argv[++i];
    } else if (a === "--thesis" && argv[i + 1]) {
      args.thesisSelector = argv[++i];
    } else if (a === "--action" && argv[i + 1]) {
      args.actionSelector = argv[++i];
    } else if (a === "--before" && argv[i + 1]) {
      args.beforePath = argv[++i];
    } else if (a === "--kept" && argv[i + 1]) {
      args.keptPath = argv[++i];
    } else if (a === "--no-shots") {
      args.noShots = true;
    } else if (a === "--json") {
      args.jsonOnly = true;
    } else if (!a.startsWith("-") && !args.target) {
      args.target = a;
    } else {
      throw new Error(`Unknown or incomplete option: ${a}`);
    }
  }
  return args;
}

function findChrome() {
  const candidates = [
    process.env.UX_CHROME_BIN,
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/snap/bin/chromium",
  ].filter(Boolean);
  for (const bin of candidates) {
    if (fs.existsSync(bin)) return bin;
  }
  throw new Error("Could not find Chrome/Chromium binary. Set UX_CHROME_BIN to a valid executable.");
}

/**
 * Lightweight parser for DESIGN.md YAML frontmatter (colors, typography.fontFamily, rounded).
 * Zero dependencies.
 */
function parseDesignMd(filePath) {
  const raw = fs.readFileSync(filePath, "utf8");
  const fmMatch = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!fmMatch) return null;
  const fm = fmMatch[1];

  const colors = [];
  const fonts = [];
  const radii = [];

  let section = null;
  for (const rawLine of fm.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "");
    if (!line.trim()) continue;
    const topMatch = line.match(/^([a-zA-Z0-9_-]+):\s*$/);
    if (topMatch) {
      section = topMatch[1].toLowerCase();
      continue;
    }
    if (/^[a-zA-Z0-9_-]+:\s+\S/.test(line)) {
      section = null;
      continue;
    }

    if (section === "colors") {
      const m = line.match(/^\s+[a-zA-Z0-9_-]+:\s*["']?([^"'\n]+?)["']?\s*$/);
      if (m && !m[1].includes("{")) colors.push(m[1].trim());
    } else if (section === "rounded") {
      const m = line.match(/^\s+[a-zA-Z0-9_-]+:\s*["']?([\d.]+)px["']?\s*$/i);
      if (m) radii.push(parseFloat(m[1]));
    } else if (section === "typography") {
      const m = line.match(/^\s+fontFamily:\s*["']?([^"'\n]+?)["']?\s*$/i);
      if (m) {
        for (const fam of m[1].split(",")) {
          const clean = fam.trim().replace(/^['"]|['"]$/g, "");
          if (clean) fonts.push(clean);
        }
      }
    }
  }

  return { source: path.resolve(filePath), colors, fonts, radii };
}

function compareWiring(before, after) {
  const missing = [];
  const keyLink = (x) => `${x.href}|${x.text}`;
  const keyBtn = (x) => `${x.id}|${x.name}|${x.text}`;
  const keyInput = (x) => `${x.tag}|${x.id}|${x.name}|${x.type}`;
  const keyForm = (x) => `${x.id}|${x.action}`;

  const checkBucket = (label, prevArr, curArr, keyFn) => {
    const curSet = new Set((curArr || []).map(keyFn));
    for (const item of prevArr || []) {
      const k = keyFn(item);
      if (!curSet.has(k)) {
        missing.push({ kind: label, item });
      }
    }
  };

  checkBucket("link", before.links, after.links, keyLink);
  checkBucket("button", before.buttons, after.buttons, keyBtn);
  checkBucket("input", before.inputs, after.inputs, keyInput);
  checkBucket("form", before.forms, after.forms, keyForm);
  return missing;
}

class CdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }

  connect() {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;
      ws.addEventListener("open", () => resolve());
      ws.addEventListener("error", (err) => reject(new Error(`CDP WebSocket error: ${err.message || err}`)));
      ws.addEventListener("message", (evt) => {
        const msg = JSON.parse(typeof evt.data === "string" ? evt.data : new TextDecoder().decode(evt.data));
        if (msg.id && this.pending.has(msg.id)) {
          const { resolve: res, reject: rej } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) rej(new Error(`CDP ${msg.error.code}: ${msg.error.message}`));
          else res(msg.result);
        } else if (msg.method) {
          const list = this.listeners.get(msg.method);
          if (list) {
            for (const fn of list) fn(msg.params);
          }
        }
      });
      ws.addEventListener("close", () => {
        for (const [, { reject: rej }] of this.pending) {
          rej(new Error("CDP connection closed"));
        }
        this.pending.clear();
      });
    });
  }

  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }

  waitForEvent(method, timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Timed out waiting for CDP event ${method}`)), timeoutMs);
      const handler = (params) => {
        clearTimeout(timer);
        const arr = this.listeners.get(method) || [];
        const idx = arr.indexOf(handler);
        if (idx >= 0) arr.splice(idx, 1);
        resolve(params);
      };
      this.on(method, handler);
    });
  }

  send(method, params = {}, timeoutMs = 20000) {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP request timed out: ${method}`));
      }, timeoutMs);
      this.pending.set(id, {
        resolve: (val) => {
          clearTimeout(timer);
          resolve(val);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        },
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    try {
      this.ws?.close();
    } catch {
      // ignore
    }
  }
}

async function launchChrome(chromeBin, profileDir) {
  const proc = Bun.spawn(
    [
      chromeBin,
      "--headless=new",
      "--password-store=basic",
      "--use-mock-keychain",
      "--disable-gpu",
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--disable-background-networking",
      "--disable-extensions",
      "--disable-sync",
      "--disable-crash-reporter",
      "--no-crash-upload",
      "--metrics-recording-only",
      "--no-first-run",
      "--mute-audio",
      "--remote-debugging-port=0",
      `--user-data-dir=${profileDir}`,
      "about:blank",
    ],
    { stdout: "ignore", stderr: "pipe" }
  );

  // Continuously read stderr (and keep draining after startup so Chrome never blocks on pipe buffer)
  const reader = proc.stderr.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let port = null;
  let browserWsUrl = null;
  let resolveReady;
  let rejectReady;
  const readyPromise = new Promise((res, rej) => {
    resolveReady = res;
    rejectReady = rej;
  });

  const startupTimer = setTimeout(() => {
    rejectReady(new Error(`Timed out waiting for Chrome DevTools. stderr:\n${buf.slice(0, 800)}`));
  }, 15000);

  (async () => {
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (!port && value) {
          buf += decoder.decode(value, { stream: true });
          const m = buf.match(/DevTools listening on (ws:\/\/127\.0\.0\.1:(\d+)\/devtools\/browser\/[^\s]+)/);
          if (m) {
            browserWsUrl = m[1];
            port = parseInt(m[2], 10);
            clearTimeout(startupTimer);
            resolveReady();
          }
        }
      }
      if (!port) {
        clearTimeout(startupTimer);
        rejectReady(new Error(`Chrome exited before DevTools started. stderr:\n${buf.slice(0, 800)}`));
      }
    } catch {
      // ignore stream teardown on kill
    }
  })();

  try {
    await readyPromise;
  } catch (err) {
    try { proc.kill("SIGKILL"); } catch {}
    throw err;
  }

  // Connect to browser target and explicitly create a clean content tab (avoids chrome:// WebUI targets)
  const browserCdp = new CdpClient(browserWsUrl);
  await browserCdp.connect();
  const created = await browserCdp.send("Target.createTarget", { url: "about:blank" });
  const pageWsUrl = `ws://127.0.0.1:${port}/devtools/page/${created.targetId}`;

  return { proc, port, browserCdp, pageWsUrl, targetId: created.targetId };
}

function startStaticServer(htmlPath) {
  const absHtml = path.resolve(htmlPath);
  const rootDir = path.dirname(absHtml);
  const entryName = path.basename(absHtml);

  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(req) {
      const url = new URL(req.url);
      let relPath = decodeURIComponent(url.pathname);
      if (relPath === "/") relPath = `/${entryName}`;
      const candidate = path.resolve(rootDir, `.${relPath}`);
      if (!candidate.startsWith(rootDir) || !fs.existsSync(candidate) || fs.statSync(candidate).isDirectory()) {
        return new Response("Not found", { status: 404 });
      }
      return new Response(Bun.file(candidate));
    },
  });

  return {
    server,
    url: `http://127.0.0.1:${server.port}/${encodeURIComponent(entryName)}`,
  };
}

async function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }

  if (args.help || !args.target) {
    console.log(
      [
        "Usage: bun ux-check.mjs <url-or-html-file> [options]",
        "",
        "Options:",
        "  --out <dir>          Output folder for screenshots & report.json (default: /tmp/opencode/ux-review)",
        "  --viewports <list>   Comma-separated WxH list (default: 1440x900,390x844)",
        "  --design <path>      Path to DESIGN.md for YAML token drift checks",
        "  --thesis <selector>  Verify thesis/headline selector is visible above fold",
        "  --action <selector>  Verify primary CTA selector is visible above fold & wired",
        "  --before <file>      Save interactive wiring inventory JSON",
        "  --kept <file>        Verify interactive wiring matches saved --before JSON",
        "  --no-shots           Skip capturing PNG screenshots",
        "  --json               Print JSON report only to stdout",
      ].join("\n")
    );
    process.exit(args.help ? 0 : 1);
  }

  let targetUrl = args.target;
  let staticSrv = null;
  if (!/^https?:\/\//i.test(targetUrl) && !/^file:\/\//i.test(targetUrl)) {
    if (!fs.existsSync(targetUrl)) {
      console.error(`Target file does not exist: ${targetUrl}`);
      process.exit(1);
    }
    staticSrv = startStaticServer(targetUrl);
    targetUrl = staticSrv.url;
  }

  let designTokens = null;
  if (args.designPath) {
    if (!fs.existsSync(args.designPath)) {
      console.error(`DESIGN.md not found at: ${args.designPath}`);
      process.exit(1);
    }
    designTokens = parseDesignMd(args.designPath);
  }

  fs.mkdirSync(args.outDir, { recursive: true });
  const profileDir = fs.mkdtempSync(path.join("/tmp/opencode", "ux-chrome-"));
  const domAuditSource = fs.readFileSync(DOM_AUDIT_PATH, "utf8");

  let chrome = null;
  let cdp = null;

  const cleanup = async () => {
    try { cdp?.close(); } catch {}
    try {
      if (chrome?.browserCdp) {
        await Promise.race([
          chrome.browserCdp.send("Browser.close"),
          new Promise((r) => setTimeout(r, 800)),
        ]);
        chrome.browserCdp.close();
      }
    } catch {}
    try { staticSrv?.server?.stop(true); } catch {}
    if (chrome?.proc) {
      try { chrome.proc.kill("SIGTERM"); } catch {}
      await new Promise((r) => setTimeout(r, 150));
      try { chrome.proc.kill("SIGKILL"); } catch {}
    }
    try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {}
  };

  process.on("SIGINT", async () => { await cleanup(); process.exit(130); });
  process.on("SIGTERM", async () => { await cleanup(); process.exit(143); });

  try {
    const chromeBin = findChrome();
    chrome = await launchChrome(chromeBin, profileDir);
    cdp = new CdpClient(chrome.pageWsUrl);
    await cdp.connect();

    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Log.enable");

    const allFindings = [];
    const screenshots = [];
    const viewportMetrics = [];
    let primaryWiring = null;

    for (let vpIdx = 0; vpIdx < args.viewports.length; vpIdx++) {
      const vp = args.viewports[vpIdx];
      const runtimeErrors = [];
      const onException = (params) => {
        const desc =
          params.exceptionDetails?.exception?.description ||
          params.exceptionDetails?.text ||
          "Uncaught exception";
        runtimeErrors.push(desc.split("\n")[0].slice(0, 140));
      };
      const onConsole = (params) => {
        if (params.type === "error") {
          const text = (params.args || []).map((a) => a.value ?? a.description ?? "").join(" ").trim();
          if (text) runtimeErrors.push(text.slice(0, 140));
        }
      };

      // Reset to about:blank before subsequent viewports so responsive JS/layout loads cleanly
      if (vpIdx > 0) {
        await cdp.send("Page.navigate", { url: "about:blank" });
      }

      cdp.on("Runtime.exceptionThrown", onException);
      cdp.on("Runtime.consoleAPICalled", onConsole);

      await cdp.send("Emulation.setDeviceMetricsOverride", {
        width: vp.width,
        height: vp.height,
        deviceScaleFactor: vp.width <= 480 ? 2 : 1,
        mobile: vp.width <= 480,
      });

      const loadPromise = cdp.waitForEvent("Page.loadEventFired", 15000);
      loadPromise.catch(() => {}); // prevent unhandled rejection if Page.navigate fails early
      const navRes = await cdp.send("Page.navigate", { url: targetUrl });
      if (navRes?.errorText) {
        throw new Error(`Navigation failed (${navRes.errorText}) for ${targetUrl}`);
      }
      await loadPromise;

      // Wait for fonts & two animation frames + brief settle
      await cdp.send("Runtime.evaluate", {
        expression: `new Promise(async (resolve) => {
          try { if (document.fonts && document.fonts.ready) await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 2500))]); } catch {}
          requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 250)));
        })`,
        awaitPromise: true,
      });

      // Remove error listeners for this viewport
      cdp.listeners.set("Runtime.exceptionThrown", []);
      cdp.listeners.set("Runtime.consoleAPICalled", []);

      for (const errMsg of runtimeErrors.slice(0, 3)) {
        allFindings.push({
          severity: "error",
          rule: "script-error",
          viewport: vp.name,
          selector: "window",
          message: `Uncaught error or console.error on load: ${errMsg}`,
        });
      }

      // Inject and execute DOM audit
      const auditOptions = {
        viewport: vp,
        thesisSelector: args.thesisSelector,
        actionSelector: args.actionSelector,
        designTokens,
      };
      const evalRes = await cdp.send("Runtime.evaluate", {
        expression: `(() => {
          ${domAuditSource}
          return globalThis.__runUxDomAudit(${JSON.stringify(auditOptions)});
        })()`,
        returnByValue: true,
      });

      if (evalRes.exceptionDetails) {
        throw new Error(`DOM audit threw: ${evalRes.exceptionDetails.text || "unknown error"}`);
      }

      const audit = evalRes.result.value;
      viewportMetrics.push({ ...audit.viewport, ...audit.metrics });
      allFindings.push(...audit.findings);
      if (!primaryWiring) primaryWiring = audit.wiring;

      // Capture screenshots (above-the-fold + full page)
      if (!args.noShots) {
        const foldPath = path.join(args.outDir, `${vp.name}-fold.png`);
        const fullPath = path.join(args.outDir, `${vp.name}.png`);

        const foldShot = await cdp.send("Page.captureScreenshot", {
          format: "png",
          captureBeyondViewport: false,
        });
        fs.writeFileSync(foldPath, Buffer.from(foldShot.data, "base64"));
        screenshots.push(foldPath);

        const fullHeight = Math.max(vp.height, Math.min(audit.metrics.scrollHeight || vp.height, 12000));
        const fullShot = await cdp.send("Page.captureScreenshot", {
          format: "png",
          captureBeyondViewport: true,
          clip: { x: 0, y: 0, width: vp.width, height: fullHeight, scale: 1 },
        });
        fs.writeFileSync(fullPath, Buffer.from(fullShot.data, "base64"));
        screenshots.push(fullPath);
      }
    }

    // Wiring snapshot / comparison
    if (args.beforePath && primaryWiring) {
      fs.mkdirSync(path.dirname(path.resolve(args.beforePath)), { recursive: true });
      fs.writeFileSync(args.beforePath, JSON.stringify(primaryWiring, null, 2));
    }

    let missingWiring = [];
    if (args.keptPath && primaryWiring) {
      if (!fs.existsSync(args.keptPath)) {
        console.error(`--kept baseline file not found: ${args.keptPath}`);
        await cleanup();
        process.exit(1);
      }
      const prevWiring = JSON.parse(fs.readFileSync(args.keptPath, "utf8"));
      missingWiring = compareWiring(prevWiring, primaryWiring);
      for (const m of missingWiring.slice(0, 6)) {
        allFindings.push({
          severity: "error",
          rule: "wiring-removed",
          viewport: args.viewports[0].name,
          selector: m.kind,
          message: `Previously present ${m.kind} went missing after edit: ${JSON.stringify(m.item)}`,
        });
      }
    }

    const errors = allFindings.filter((f) => f.severity === "error");
    const warnings = allFindings.filter((f) => f.severity === "warn");

    const report = {
      target: args.target,
      resolvedUrl: targetUrl,
      design: designTokens?.source || null,
      screenshots,
      viewports: viewportMetrics,
      summary: {
        errors: errors.length,
        warnings: warnings.length,
        status: errors.length === 0 ? "PASS" : "FAIL",
      },
      findings: allFindings,
      missingWiringCount: missingWiring.length,
    };

    const reportPath = path.join(args.outDir, "report.json");
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));

    if (args.jsonOnly) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(
        `UX Check [${report.summary.status}] — ${errors.length} error(s), ${warnings.length} warning(s) | report: ${reportPath}`
      );
      if (screenshots.length) {
        console.log(`Screenshots: ${screenshots.join(", ")}`);
      }
      for (const f of allFindings) {
        const tag = f.severity === "error" ? "ERR " : "WARN";
        const detail = f.actual ? ` (${f.actual} -> ${f.target})` : "";
        console.log(`  [${tag}] [${f.viewport}] ${f.rule} @ ${f.selector}: ${f.message}${detail}`);
      }
    }

    await cleanup();
    process.exit(errors.length > 0 ? 2 : 0);
  } catch (err) {
    await cleanup();
    console.error(`ux-check failed: ${err.message}`);
    process.exit(1);
  }
}

main();
