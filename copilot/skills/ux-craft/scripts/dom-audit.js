/**
 * Standalone browser DOM/CSS UX auditor.
 * Runs inside a Chromium page via ux-check.mjs (CDP) or chrome-devtools MCP `evaluate`.
 * Zero external dependencies.
 *
 * Usage inside page:
 *   globalThis.__runUxDomAudit({ viewport: { name: "desktop", width: 1440, height: 900 }, ... })
 */
(function attachUxDomAudit(globalObj) {
  const OVERUSED_FONTS = new Set([
    "inter",
    "roboto",
    "space grotesk",
    "plus jakarta sans",
    "fraunces",
    "geist",
    "geist sans",
  ]);

  const BUZZWORD_PATTERNS = [
    /\blorem ipsum\b/i,
    /\bsupercharge your\b/i,
    /\bstreamline your workflow\b/i,
    /\bempower your team\b/i,
    /\bnext-generation platform\b/i,
    /\bworld-class solution\b/i,
    /\bcutting-edge ai\b/i,
    /\bunlock the power of\b/i,
    /\brevolutionalize\b/i,
    /\brevolutionize your\b/i,
  ];

  // Shared 1x1 canvas to resolve ANY computed CSS color (rgb, rgba, oklch, color(srgb ...))
  let colorCtx = null;
  const colorCache = new Map();

  function parseColor(cssColor) {
    if (!cssColor || cssColor === "transparent" || cssColor === "none") {
      return { r: 0, g: 0, b: 0, a: 0 };
    }
    if (colorCache.has(cssColor)) return colorCache.get(cssColor);

    // Fast path for standard rgb/rgba
    const rgbMatch = cssColor.match(
      /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+%?))?\s*\)$/i
    );
    if (rgbMatch) {
      let a = 1;
      if (rgbMatch[4] !== undefined) {
        a = rgbMatch[4].endsWith("%")
          ? parseFloat(rgbMatch[4]) / 100
          : parseFloat(rgbMatch[4]);
      }
      const res = {
        r: Math.round(parseFloat(rgbMatch[1])),
        g: Math.round(parseFloat(rgbMatch[2])),
        b: Math.round(parseFloat(rgbMatch[3])),
        a: Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 1,
      };
      colorCache.set(cssColor, res);
      return res;
    }

    // Fallback via canvas 2D for oklch(), color(srgb ...), hsl(), etc.
    try {
      if (!colorCtx) {
        const c = document.createElement("canvas");
        c.width = 1;
        c.height = 1;
        colorCtx = c.getContext("2d", { willReadFrequently: true });
      }
      colorCtx.clearRect(0, 0, 1, 1);
      colorCtx.fillStyle = "rgba(0,0,0,0)";
      colorCtx.fillStyle = cssColor;
      colorCtx.fillRect(0, 0, 1, 1);
      const data = colorCtx.getImageData(0, 0, 1, 1).data;
      const res = { r: data[0], g: data[1], b: data[2], a: data[3] / 255 };
      colorCache.set(cssColor, res);
      return res;
    } catch {
      return { r: 0, g: 0, b: 0, a: 0 };
    }
  }

  function compositeOver(fg, bg) {
    const a = fg.a + bg.a * (1 - fg.a);
    if (a <= 0) return { r: 255, g: 255, b: 255, a: 1 };
    return {
      r: Math.round((fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / a),
      g: Math.round((fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / a),
      b: Math.round((fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / a),
      a,
    };
  }

  function relativeLuminance(c) {
    const chan = [c.r, c.g, c.b].map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * chan[0] + 0.7152 * chan[1] + 0.0722 * chan[2];
  }

  function contrastRatio(c1, c2) {
    const l1 = relativeLuminance(c1);
    const l2 = relativeLuminance(c2);
    const hi = Math.max(l1, l2);
    const lo = Math.min(l1, l2);
    return (hi + 0.05) / (lo + 0.05);
  }

  function rgbToHsl(c) {
    const r = c.r / 255;
    const g = c.g / 255;
    const b = c.b / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    let s = 0;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    }
    return { s, l };
  }

  function colorDistance(a, b) {
    return Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);
  }

  function toHex(c) {
    const h = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
    return `#${h(c.r)}${h(c.g)}${h(c.b)}`;
  }

  function shortSelector(el) {
    if (!el || el.nodeType !== 1) return "unknown";
    const tag = el.tagName.toLowerCase();
    if (el.id) return `${tag}#${el.id}`;
    const cls = Array.from(el.classList || [])
      .filter((c) => c && c.length < 32 && !/^[a-z0-9]{10,}$/i.test(c))
      .slice(0, 2);
    if (cls.length) return `${tag}.${cls.join(".")}`;
    const parent = el.parentElement;
    if (parent && parent.tagName !== "HTML") {
      const pTag = parent.tagName.toLowerCase();
      const pId = parent.id ? `#${parent.id}` : parent.classList?.[0] ? `.${parent.classList[0]}` : "";
      return `${pTag}${pId} > ${tag}`;
    }
    return tag;
  }

  function isScreenReaderOnly(el, style) {
    if (!el || !style) return false;
    const cls = (el.className && typeof el.className === "string") ? el.className : "";
    if (/\b(sr-only|visually-hidden)\b/i.test(cls)) return true;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 2 && rect.height <= 2 && style.overflow === "hidden") return true;
    if (style.clip === "rect(0px, 0px, 0px, 0px)" || style.clipPath === "inset(50%)") return true;
    return false;
  }

  function isRendered(el, style) {
    if (!el || el.nodeType !== 1) return false;
    if (el.hidden || el.getAttribute("aria-hidden") === "true") return false;
    const st = style || getComputedStyle(el);
    if (st.display === "none" || st.visibility === "hidden" || parseFloat(st.opacity) === 0) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function hasDirectVisibleText(el) {
    for (const node of el.childNodes) {
      if (node.nodeType === 3 && node.textContent && node.textContent.trim().length > 0) {
        return true;
      }
    }
    return false;
  }

  function effectiveBackgroundInfo(el) {
    const layers = [];
    let hasPhotoBg = false;
    let cur = el;
    while (cur && cur.nodeType === 1) {
      const st = getComputedStyle(cur);
      if (st.backgroundImage && /url\(/i.test(st.backgroundImage)) {
        hasPhotoBg = true;
      }
      const c = parseColor(st.backgroundColor);
      if (c.a > 0) {
        layers.push(c);
        if (c.a >= 0.99) break;
      }
      cur = cur.parentElement;
    }
    let bg = { r: 255, g: 255, b: 255, a: 1 };
    for (let i = layers.length - 1; i >= 0; i--) {
      bg = compositeOver(layers[i], bg);
    }
    return { color: bg, hasPhotoBg };
  }

  function primaryFontName(fontFamilyStr) {
    if (!fontFamilyStr) return "";
    const first = fontFamilyStr.split(",")[0] || "";
    return first.trim().replace(/^["']|["']$/g, "").toLowerCase();
  }

  function parseRadiusPx(st) {
    return Math.max(
      parseFloat(st.borderTopLeftRadius) || 0,
      parseFloat(st.borderTopRightRadius) || 0,
      parseFloat(st.borderBottomLeftRadius) || 0,
      parseFloat(st.borderBottomRightRadius) || 0
    );
  }

  function hasVisibleBorder(st) {
    const sides = [
      [parseFloat(st.borderTopWidth) || 0, st.borderTopStyle, st.borderTopColor],
      [parseFloat(st.borderRightWidth) || 0, st.borderRightStyle, st.borderRightColor],
      [parseFloat(st.borderBottomWidth) || 0, st.borderBottomStyle, st.borderBottomColor],
      [parseFloat(st.borderLeftWidth) || 0, st.borderLeftStyle, st.borderLeftColor],
    ];
    return sides.some(([w, style, col]) => w >= 0.5 && style !== "none" && parseColor(col).a > 0.08);
  }

  function isCardLike(el, st, rect) {
    const tag = el.tagName;
    if (
      [
        "HTML",
        "BODY",
        "MAIN",
        "HEADER",
        "FOOTER",
        "NAV",
        "ASIDE",
        "SECTION",
        "FORM",
        "TABLE",
        "THEAD",
        "TBODY",
        "TFOOT",
        "TR",
        "TH",
        "TD",
        "DIALOG",
        "A",
        "BUTTON",
        "INPUT",
        "SELECT",
        "TEXTAREA",
        "LABEL",
        "UL",
        "OL",
      ].includes(tag)
    ) {
      return false;
    }
    if (rect.width < 100 || rect.height < 34) return false;
    if (rect.width > window.innerWidth * 0.92 && rect.height > window.innerHeight * 0.6) return false;
    const radius = parseRadiusPx(st);
    const bordered = hasVisibleBorder(st);
    const hasShadow = st.boxShadow && st.boxShadow !== "none";
    const bg = parseColor(st.backgroundColor);
    const parentBg = el.parentElement ? effectiveBackgroundInfo(el.parentElement).color : { r: 255, g: 255, b: 255, a: 1 };
    const distinctBg = bg.a > 0.3 && colorDistance(compositeOver(bg, parentBg), parentBg) > 10;
    return (bordered || hasShadow || distinctBg) && (radius >= 4 || bordered || hasShadow);
  }

  function firstVisibleTextRect(container) {
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (!node.textContent || !node.textContent.trim()) continue;
      const parent = node.parentElement;
      if (!parent || !isRendered(parent)) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const r = range.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return r;
    }
    return null;
  }

  function runUxDomAudit(options = {}) {
    const vpWidth = Math.min(window.innerWidth, options.viewport?.width || window.innerWidth);
    const vpHeight = options.viewport?.height || window.innerHeight;
    const vpName = options.viewport?.name || `${vpWidth}x${vpHeight}`;
    const isMobile = vpWidth <= 480;
    const design = options.designTokens || null;

    const findings = [];
    const ruleCounts = new Map();
    const MAX_PER_RULE = 4;

    function report(severity, rule, selector, message, actual, target) {
      const count = ruleCounts.get(rule) || 0;
      if (count >= MAX_PER_RULE) return;
      ruleCounts.set(rule, count + 1);
      const item = { severity, rule, viewport: vpName, selector, message };
      if (actual !== undefined) item.actual = String(actual);
      if (target !== undefined) item.target = String(target);
      findings.push(item);
    }

    const allElements = Array.from(document.querySelectorAll("body *"));

    // 1. Horizontal overflow
    const docOverflow = document.documentElement.scrollWidth - vpWidth;
    if (docOverflow > 1) {
      const culprits = [];
      for (const el of allElements) {
        const st = getComputedStyle(el);
        if (!isRendered(el, st)) continue;
        // Skip elements inside intentional horizontal scroll containers
        let inScroller = false;
        let p = el.parentElement;
        while (p && p !== document.documentElement) {
          const pst = getComputedStyle(p);
          if ((pst.overflowX === "auto" || pst.overflowX === "scroll") && p.scrollWidth > p.clientWidth) {
            inScroller = true;
            break;
          }
          p = p.parentElement;
        }
        if (inScroller) continue;
        const r = el.getBoundingClientRect();
        if (r.right > vpWidth + 1.5) {
          culprits.push({ sel: shortSelector(el), excess: Math.round(r.right - vpWidth) });
        }
      }
      culprits.sort((a, b) => b.excess - a.excess);
      const top = culprits[0];
      report(
        "error",
        "horizontal-overflow",
        top ? top.sel : "html",
        `Page overflows viewport horizontally by ${Math.round(docOverflow)}px.`,
        `${document.documentElement.scrollWidth}px`,
        `<=${vpWidth}px`
      );
    }

    // 2. Broken images
    for (const img of document.querySelectorAll("img")) {
      const st = getComputedStyle(img);
      if (st.display === "none" || st.visibility === "hidden") continue;
      const rawSrc = (img.getAttribute("src") || "").trim();
      if (!rawSrc || rawSrc === "#" || !img.complete || img.naturalWidth === 0) {
        report(
          "error",
          "broken-image",
          shortSelector(img),
          `Image failed to load or has empty src ("${rawSrc || "empty"}").`,
          `naturalWidth=${img.naturalWidth}`,
          "valid loaded image"
        );
      }
    }

    // 2b. Semantics & platform basics (distilled from Modern Web Guidance)
    if (!(document.documentElement.getAttribute("lang") || "").trim()) {
      report(
        "warn",
        "html-lang-missing",
        "html",
        "Document has no lang attribute; screen readers cannot select the correct voice/pronunciation.",
        "(missing)",
        "lang attribute on <html>"
      );
    }
    for (const img of document.querySelectorAll("img")) {
      const st = getComputedStyle(img);
      if (st.display === "none" || st.visibility === "hidden") continue;
      if (!img.hasAttribute("alt")) {
        report(
          "error",
          "missing-alt",
          shortSelector(img),
          'Image has no alt attribute (use alt="" only for purely decorative images).',
          "(missing)",
          "alt attribute"
        );
      }
    }
    for (const el of document.querySelectorAll("[tabindex]")) {
      const ti = parseInt(el.getAttribute("tabindex"), 10);
      if (Number.isFinite(ti) && ti > 0) {
        report(
          "warn",
          "positive-tabindex",
          shortSelector(el),
          `Positive tabindex (${ti}) breaks natural tab order; use 0 (focusable in page order) or -1 (programmatic focus only).`,
          String(ti),
          "tabindex 0 or -1"
        );
      }
    }
    for (const el of document.querySelectorAll('[role="button"]')) {
      if (!["BUTTON", "A", "INPUT"].includes(el.tagName) && !el.hasAttribute("tabindex")) {
        report(
          "warn",
          "button-not-focusable",
          shortSelector(el),
          'Element with role="button" is not focusable (no tabindex); keyboard users cannot reach it. Prefer a native <button>.',
          "(no tabindex)",
          'native <button> or tabindex="0" with keyboard handlers'
        );
      }
    }
    const AUTOCOMPLETE_HINT =
      /(mail|tel|phone|postal|zip|address|street|cc-|credit|card-number|expiry|cvc|cvv|password|username|user-name|full-name|given-name|family-name)/i;
    for (const el of document.querySelectorAll("input, select, textarea")) {
      const type = (el.getAttribute("type") || "").toLowerCase();
      if (["hidden", "submit", "button", "reset", "image"].includes(type)) continue;
      const st = getComputedStyle(el);
      if (st.display === "none" || st.visibility === "hidden") continue;
      const hasLabel =
        (el.labels && el.labels.length > 0) ||
        el.closest("label") ||
        (el.getAttribute("aria-label") || "").trim() ||
        (el.getAttribute("aria-labelledby") || "").trim();
      if (!hasLabel) {
        report(
          "error",
          "unlabeled-form-control",
          shortSelector(el),
          "Form control has no associated <label>, aria-label, or aria-labelledby (a placeholder is not a label).",
          "(unlabeled)",
          "associated <label for> or wrapping <label>"
        );
      }
      if (el.tagName === "INPUT" && !el.hasAttribute("autocomplete")) {
        const hintSource = `${type} ${el.getAttribute("name") || ""} ${el.id || ""}`;
        if (type === "email" || type === "tel" || AUTOCOMPLETE_HINT.test(hintSource)) {
          report(
            "warn",
            "missing-autocomplete",
            shortSelector(el),
            "Input looks like email/phone/address/payment/identity data but has no autocomplete token; autofill and password managers cannot help users.",
            "(missing)",
            "autocomplete token (e.g. email, tel, cc-number)"
          );
        }
      }
    }

    // 3. Collect typography stats & per-element checks
    const bodySizes = [];
    const headingSizes = [];
    const headingOrder = [];
    const verticalGaps = [];
    const cardElements = new Set();
    const renderedFonts = new Set();
    const designFonts = new Set((design?.fonts || []).map((f) => f.toLowerCase()));
    const designColors = (design?.colors || []).map((c) => parseColor(c)).filter((c) => c.a > 0);
    const designRadii = new Set((design?.radii || []).map((n) => Math.round(n)));

    const bodyTextAll = (document.body.innerText || "").trim();
    const bodyFont = primaryFontName(getComputedStyle(document.body).fontFamily);
    if (bodyFont) renderedFonts.add(bodyFont);

    for (const el of allElements) {
      const tag = el.tagName;
      if (["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "SVG", "PATH", "G", "DEFS", "CLIPPATH", "META", "LINK"].includes(tag)) {
        continue;
      }
      const st = getComputedStyle(el);
      if (st.display === "none") continue;
      const rect = el.getBoundingClientRect();

      // Hidden content at rest check (opacity: 0 on substantial visible-box text)
      if (
        !el.hidden &&
        el.getAttribute("aria-hidden") !== "true" &&
        !isScreenReaderOnly(el, st) &&
        rect.width >= 40 &&
        rect.height >= 16 &&
        parseFloat(st.opacity) === 0 &&
        hasDirectVisibleText(el) &&
        !el.closest("details:not([open]), [hidden], [aria-hidden='true']")
      ) {
        const txt = (el.textContent || "").trim();
        if (txt.length >= 20) {
          report(
            "error",
            "content-hidden-at-rest",
            shortSelector(el),
            "Text block has opacity: 0 at rest (likely stuck behind a JS reveal animation).",
            "opacity: 0",
            "opacity: 1 at rest"
          );
        }
        continue;
      }

      if (!isRendered(el, st) || isScreenReaderOnly(el, st)) continue;

      const fontSize = parseFloat(st.fontSize) || 16;
      const fontWeight = parseInt(st.fontWeight, 10) || 400;
      const lineHeight = st.lineHeight === "normal" ? fontSize * 1.2 : (parseFloat(st.lineHeight) || fontSize * 1.2);
      const fam = primaryFontName(st.fontFamily);
      if (fam) renderedFonts.add(fam);

      // Card tracking
      if (isCardLike(el, st, rect)) {
        cardElements.add(el);
      }

      // Headings tracking
      if (/^H[1-6]$/.test(tag)) {
        const level = parseInt(tag[1], 10);
        headingOrder.push({ level, el, sel: shortSelector(el) });
        if (level <= 2) headingSizes.push(fontSize);

        // Oversized long H1 on desktop
        if (!isMobile && level === 1) {
          const words = (el.innerText || "").trim().split(/\s+/).filter(Boolean).length;
          if (words >= 8 && rect.height > vpHeight * 0.36) {
            report(
              "warn",
              "oversized-h1",
              shortSelector(el),
              `Long H1 (${words} words) consumes ${Math.round((rect.height / vpHeight) * 100)}% of viewport height.`,
              `${Math.round(rect.height)}px`,
              `<=36% of ${vpHeight}px`
            );
          }
        }

        // Heading rhythm: rendered space above must exceed space below
        if (level >= 2 && level <= 4) {
          const prev = el.previousElementSibling;
          const next = el.nextElementSibling;
          if (prev && next && isRendered(prev) && isRendered(next)) {
            const pRect = prev.getBoundingClientRect();
            const nRect = next.getBoundingClientRect();
            // Same vertical flow (not side-by-side columns)
            const sameColPrev = Math.abs(pRect.left - rect.left) < Math.max(pRect.width, rect.width) * 0.85;
            const sameColNext = Math.abs(nRect.left - rect.left) < Math.max(nRect.width, rect.width) * 0.85;
            if (sameColPrev && sameColNext && pRect.bottom <= rect.top + 2 && nRect.top >= rect.bottom - 2) {
              const gapAbove = Math.round(rect.top - pRect.bottom);
              const gapBelow = Math.round(nRect.top - rect.bottom);
              if (gapBelow >= 4 && gapAbove <= gapBelow) {
                report(
                  "error",
                  "heading-rhythm",
                  shortSelector(el),
                  "Heading sits as close or closer to the previous block than to its own content.",
                  `above=${gapAbove}px, below=${gapBelow}px`,
                  "gapAbove > gapBelow"
                );
              }
            }
          }
        }

        // Kicker / eyebrow above heading check
        const prev = el.previousElementSibling;
        if (prev && isRendered(prev)) {
          const prevText = (prev.innerText || "").trim();
          const prevWords = prevText.split(/\s+/).filter(Boolean).length;
          const pst = getComputedStyle(prev);
          const pRect = prev.getBoundingClientRect();
          const pFont = parseFloat(pst.fontSize) || 14;
          const gap = rect.top - pRect.bottom;
          const isUppercase =
            pst.textTransform === "uppercase" ||
            (prevText.length >= 3 && prevText === prevText.toUpperCase() && /[A-Z]/.test(prevText));
          const isPill = parseRadiusPx(pst) >= 12 && parseColor(pst.backgroundColor).a > 0.05;
          const looksLikeNav = prev.tagName === "NAV" || prev.closest("nav") || prev.querySelectorAll("a").length > 1;
          if (
            !looksLikeNav &&
            prevWords >= 1 &&
            prevWords <= 5 &&
            prevText.length <= 40 &&
            pFont <= 14 &&
            pFont < fontSize * 0.72 &&
            gap >= -2 &&
            gap <= 28 &&
            pRect.bottom <= rect.top + 4 &&
            (isUppercase || isPill)
          ) {
            report(
              "error",
              "kicker-above-heading",
              shortSelector(prev),
              `Uppercase kicker or pill chip ("${prevText}") sits directly above ${tag}. Delete it and let the heading lead.`,
              `${Math.round(pFont)}px above ${Math.round(fontSize)}px ${tag}`,
              "no kicker above heading"
            );
          }
        }
      }

      // Direct text checks (contrast, size, leading, measure, gradient-text, occlusion)
      const directText = hasDirectVisibleText(el);
      const ownText = directText ? (el.innerText || "").trim() : "";

      if (tag === "P" && ownText.length >= 25) {
        bodySizes.push(fontSize);

        // Tiny body text
        if (fontSize < 13.5 && !el.closest("footer")) {
          report(
            "error",
            "tiny-text",
            shortSelector(el),
            "Body paragraph font size is below 14px.",
            `${fontSize.toFixed(1)}px`,
            ">=14px (16px ideal)"
          );
        }

        // Body text touching viewport edges
        const minEdge = isMobile ? 11 : 15;
        if (rect.width >= 160 && ownText.length >= 40) {
          const leftDist = Math.round(rect.left);
          const rightDist = Math.round(vpWidth - rect.right);
          if (leftDist < minEdge || rightDist < minEdge) {
            report(
              "error",
              "body-text-viewport-edge",
              shortSelector(el),
              "Body paragraph touches viewport edge without sufficient container padding.",
              `left=${leftDist}px, right=${rightDist}px`,
              `>=${minEdge + 1}px horizontal inset`
            );
          }
        }

        // Multi-line leading & line length
        if (rect.height > fontSize * 1.9 && ownText.length >= 60) {
          const ratio = lineHeight / fontSize;
          if (ratio < 1.3) {
            report(
              "error",
              "tight-leading",
              shortSelector(el),
              "Multi-line body text has cramped line-height (<1.3).",
              ratio.toFixed(2),
              "1.5-1.7"
            );
          }
          if (!el.closest("table, pre, code") && ownText.length >= 120) {
            try {
              const range = document.createRange();
              range.selectNodeContents(el);
              const lineRects = Array.from(range.getClientRects()).filter((r) => r.width > 10 && r.height > 4);
              // Count distinct vertical lines
              const lineYs = [];
              for (const lr of lineRects) {
                if (!lineYs.some((y) => Math.abs(y - lr.top) < fontSize * 0.5)) {
                  lineYs.push(lr.top);
                }
              }
              const lineCount = lineYs.length;
              if (lineCount >= 2) {
                const charsPerLine = Math.round(ownText.length / lineCount);
                if (charsPerLine > 95) {
                  report(
                    "error",
                    "line-length",
                    shortSelector(el),
                    "Prose line length is far too wide (>95ch). Constrain container to 65-75ch.",
                    `~${charsPerLine}ch`,
                    "65-75ch"
                  );
                } else if (charsPerLine > 82) {
                  report(
                    "warn",
                    "line-length",
                    shortSelector(el),
                    "Prose line length exceeds comfortable measure (>82ch).",
                    `~${charsPerLine}ch`,
                    "65-75ch"
                  );
                }
              }
            } catch {
              // ignore range failures
            }
          }
        }

        // All-caps body paragraph
        if (ownText.length >= 80) {
          const isAllCaps =
            st.textTransform === "uppercase" ||
            (ownText === ownText.toUpperCase() && /[A-Z]{20}/.test(ownText.replace(/[^A-Z]/gi, "")));
          if (isAllCaps) {
            report(
              "warn",
              "all-caps-body",
              shortSelector(el),
              "Long body passage (>=80 chars) is set in all caps.",
              "uppercase",
              "sentence case"
            );
          }
        }
      }

      // Undersized functional UI text
      if (
        directText &&
        ownText.length >= 1 &&
        !["SUB", "SUP"].includes(tag) &&
        !el.closest("code, pre")
      ) {
        const floor = el.closest("footer") && !["A", "BUTTON", "INPUT"].includes(tag) ? 9.8 : 10.8;
        if (fontSize < floor) {
          report(
            "error",
            "undersized-ui-text",
            shortSelector(el),
            "Functional UI text is smaller than 11px.",
            `${fontSize.toFixed(1)}px`,
            ">=11px (>=12px preferred)"
          );
        }
      }

      // Gradient text tell
      const bgClip = st.backgroundClip || st.webkitBackgroundClip || "";
      const textFill = st.webkitTextFillColor ? parseColor(st.webkitTextFillColor) : null;
      const textCol = parseColor(st.color);
      if (
        directText &&
        bgClip.includes("text") &&
        st.backgroundImage &&
        st.backgroundImage.includes("gradient") &&
        (textCol.a < 0.1 || (textFill && textFill.a < 0.1))
      ) {
        report(
          "error",
          "gradient-text",
          shortSelector(el),
          "Decorative gradient text detected. Use solid high-contrast text color.",
          st.backgroundImage.slice(0, 48),
          "solid text color"
        );
      }

      // WCAG Contrast & gray-on-color (only when not on a photo background-image and not gradient-text)
      if (directText && ownText.length >= 1 && textCol.a > 0.1) {
        const bgInfo = effectiveBackgroundInfo(el);
        if (!bgInfo.hasPhotoBg) {
          const effectiveFg = compositeOver(textCol, bgInfo.color);
          const ratio = contrastRatio(effectiveFg, bgInfo.color);
          const isLarge = fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700);
          const minRatio = isLarge ? 3.0 : 4.5;
          const isDisabled = el.disabled || el.getAttribute("aria-disabled") === "true";
          if (!isDisabled && ratio < minRatio - 0.05) {
            report(
              "error",
              "low-contrast",
              shortSelector(el),
              `Text contrast ${ratio.toFixed(2)}:1 fails WCAG AA (${toHex(effectiveFg)} on ${toHex(bgInfo.color)}).`,
              `${ratio.toFixed(2)}:1`,
              `>=${minRatio.toFixed(1)}:1`
            );
          }

          // Gray text on colored background
          const bgHsl = rgbToHsl(bgInfo.color);
          const fgHsl = rgbToHsl(effectiveFg);
          if (
            !isDisabled &&
            bgHsl.s > 0.2 &&
            bgHsl.l > 0.1 &&
            bgHsl.l < 0.88 &&
            fgHsl.s < 0.07 &&
            fgHsl.l > 0.25 &&
            fgHsl.l < 0.78
          ) {
            report(
              "warn",
              "gray-on-color",
              shortSelector(el),
              `Neutral gray text (${toHex(effectiveFg)}) on colored surface (${toHex(bgInfo.color)}) looks washed out. Tint text from the surface hue or use high-contrast ink.`,
              toHex(effectiveFg),
              "surface-tinted or crisp ink"
            );
          }
        }
      }

      // Dark glow / zero-offset colored halo check
      if (st.boxShadow && st.boxShadow !== "none") {
        // Parse individual shadow clauses roughly
        const shadowParts = st.boxShadow.split(/,(?![^(]*\))/);
        const bgLum = relativeLuminance(effectiveBackgroundInfo(el).color);
        for (const part of shadowParts) {
          const colMatch = part.match(/rgba?\([^)]+\)|color\([^)]+\)/i);
          if (!colMatch) continue;
          const sc = parseColor(colMatch[0]);
          const shsl = rgbToHsl(sc);
          const nums = part
            .replace(colMatch[0], "")
            .match(/-?[\d.]+px/g)
            ?.map((n) => parseFloat(n)) || [];
          const ox = nums[0] || 0;
          const oy = nums[1] || 0;
          const blur = nums[2] || 0;
          const isChromatic = shsl.s > 0.3 && sc.a > 0.15;
          if (isChromatic && ((ox === 0 && oy === 0 && blur >= 10) || (bgLum < 0.12 && blur >= 12))) {
            report(
              "error",
              "dark-glow",
              shortSelector(el),
              "Chromatic glow shadow halo detected. Use neutral elevation shadow or surface layering.",
              part.trim().slice(0, 60),
              "neutral offset shadow or flat border"
            );
            break;
          }
        }
      }

      // Decorative radial spotlight halo
      if (
        st.backgroundImage &&
        /radial-gradient/i.test(st.backgroundImage) &&
        rect.width >= 200 &&
        rect.height >= 150 &&
        /rgba?\([^)]+,\s*0\)|transparent/i.test(st.backgroundImage)
      ) {
        report(
          "warn",
          "radial-halo",
          shortSelector(el),
          "Decorative radial-gradient halo/spotlight detected behind section.",
          "radial-gradient",
          "solid or intentionally structured surface"
        );
      }

      // Side-tab thick one-sided accent border on rounded element
      const radius = parseRadiusPx(st);
      if (radius >= 4 && rect.width >= 100 && rect.height >= 36) {
        const bw = [
          parseFloat(st.borderTopWidth) || 0,
          parseFloat(st.borderRightWidth) || 0,
          parseFloat(st.borderBottomWidth) || 0,
          parseFloat(st.borderLeftWidth) || 0,
        ];
        const maxSide = Math.max(bw[1], bw[3]);
        const otherMax = Math.max(bw[0], bw[2], Math.min(bw[1], bw[3]));
        if (maxSide >= 3 && otherMax <= 1.5) {
          report(
            "error",
            "side-tab",
            shortSelector(el),
            "Thick one-sided accent border on a rounded box. Use a full border, subtle tint, or leading icon.",
            `side=${maxSide}px, radius=${Math.round(radius)}px`,
            "full border or 0px radius"
          );
        }
      }

      // Cramped padding inside bordered or distinctly-filled block containers
      if (
        ["DIV", "ARTICLE", "ASIDE", "SECTION", "BLOCKQUOTE", "PRE", "LI"].includes(tag) &&
        rect.width >= 120 &&
        rect.height >= 22 &&
        st.display !== "inline"
      ) {
        const bordered = hasVisibleBorder(st);
        const bg = parseColor(st.backgroundColor);
        const parentBg = el.parentElement ? effectiveBackgroundInfo(el.parentElement).color : { r: 255, g: 255, b: 255, a: 1 };
        const distinctBg = bg.a > 0.4 && colorDistance(compositeOver(bg, parentBg), parentBg) > 12;
        if (bordered || distinctBg) {
          const pl = parseFloat(st.paddingLeft) || 0;
          const pr = parseFloat(st.paddingRight) || 0;
          const pt = parseFloat(st.paddingTop) || 0;
          const pb = parseFloat(st.paddingBottom) || 0;
          if (Math.min(pl, pr) < 8 || Math.min(pt, pb) < 8) {
            // Measure actual rendered first text node inset (avoids false positives on table/list wrappers whose children provide padding)
            const tr = firstVisibleTextRect(el);
            if (tr) {
              const insetLeft = tr.left - rect.left;
              const insetTop = tr.top - rect.top;
              const insetBottom = rect.bottom - tr.bottom;
              if (insetLeft < 7 || Math.min(insetTop, insetBottom) < 5) {
                report(
                  "error",
                  "cramped-padding",
                  shortSelector(el),
                  "Text sits too close (<8px) to container border or background edge.",
                  `insetLeft=${Math.round(insetLeft)}px, insetTop=${Math.round(insetTop)}px`,
                  ">=12-16px padding"
                );
              }
            }
          }
        }
      }

      // Text overflow clipped by hidden container (excluding deliberate ellipsis)
      if (
        directText &&
        (st.overflowX === "hidden" || st.overflowX === "clip") &&
        st.textOverflow !== "ellipsis" &&
        el.scrollWidth > el.clientWidth + 3
      ) {
        report(
          "error",
          "text-overflow",
          shortSelector(el),
          `Text content overflows container width (${el.scrollWidth}px > ${el.clientWidth}px) and is clipped.`,
          `${el.scrollWidth}px / ${el.clientWidth}px`,
          "wrap or widen container"
        );
      }

      // Clipped positioned child inside overflow:hidden ancestor
      if (st.position === "absolute") {
        let p = el.parentElement;
        while (p && p !== document.body) {
          const pst = getComputedStyle(p);
          if (pst.overflow === "hidden" || pst.overflow === "clip" || pst.overflowY === "hidden") {
            const pr = p.getBoundingClientRect();
            if (
              rect.right > pr.right + 2 ||
              rect.bottom > pr.bottom + 2 ||
              rect.left < pr.left - 2 ||
              rect.top < pr.top - 2
            ) {
              report(
                "warn",
                "clipped-overflow-container",
                shortSelector(el),
                `Absolutely positioned element is clipped by overflow:hidden ancestor (${shortSelector(p)}).`,
                "clipped",
                "escape overflow container or allow visible overflow"
              );
            }
            break;
          }
          p = p.parentElement;
        }
      }

      // Text occlusion check (in-viewport headings, buttons, and paragraphs)
      if (
        directText &&
        ownText.length >= 3 &&
        ["H1", "H2", "H3", "P", "BUTTON", "A", "LABEL"].includes(tag) &&
        rect.top >= 0 &&
        rect.bottom <= vpHeight &&
        rect.left >= 0 &&
        rect.right <= vpWidth &&
        rect.width >= 20 &&
        rect.height >= 12
      ) {
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.5;
        const stack = document.elementsFromPoint(cx, cy);
        if (stack.length > 0) {
          const topEl = stack[0];
          if (topEl !== el && !el.contains(topEl) && !topEl.contains(el)) {
            const tst = getComputedStyle(topEl);
            const tbg = parseColor(tst.backgroundColor);
            if (tst.pointerEvents !== "none" && (tbg.a > 0.55 || (tst.backgroundImage && tst.backgroundImage !== "none"))) {
              report(
                "error",
                "text-occlusion",
                shortSelector(el),
                `Text element appears occluded by overlapping element (${shortSelector(topEl)}).`,
                `covered by ${shortSelector(topEl)}`,
                "no overlapping opaque element"
              );
            }
          }
        }
      }

      // Mobile touch targets (<44px) for non-inline controls
      if (
        isMobile &&
        (["BUTTON", "INPUT", "SELECT"].includes(tag) ||
          el.getAttribute("role") === "button" ||
          (tag === "A" && !el.closest("p, dd, blockquote")))
      ) {
        if (tag === "INPUT" && ["checkbox", "radio", "hidden"].includes(el.type)) {
          // checkboxes/radios are commonly wrapped by <label>
        } else if (rect.width < 24 || rect.height < 24) {
          report(
            "error",
            "undersized-touch-target",
            shortSelector(el),
            "Mobile interactive control is smaller than 24x24px WCAG minimum.",
            `${Math.round(rect.width)}x${Math.round(rect.height)}px`,
            ">=44x44px"
          );
        } else if (rect.width < 40 || rect.height < 40) {
          report(
            "warn",
            "undersized-touch-target",
            shortSelector(el),
            "Mobile tap target is below 44x44px comfortable minimum.",
            `${Math.round(rect.width)}x${Math.round(rect.height)}px`,
            ">=44x44px"
          );
        }
      }

      // Collect section vertical gaps for monotonous-spacing check
      if (["SECTION", "ARTICLE", "HEADER", "FOOTER"].includes(tag) && el.nextElementSibling) {
        const next = el.nextElementSibling;
        if (isRendered(next)) {
          const gap = Math.round(next.getBoundingClientRect().top - rect.bottom);
          if (gap > 0 && gap < 200) verticalGaps.push(gap);
        }
      }
    }

    // 4. Nested cards check
    for (const card of cardElements) {
      let p = card.parentElement;
      while (p) {
        if (cardElements.has(p)) {
          report(
            "error",
            "nested-cards",
            shortSelector(card),
            `Card container is nested inside another card (${shortSelector(p)}). Flatten with spacing or dividers.`,
            `${shortSelector(p)} > ${shortSelector(card)}`,
            "single surface level"
          );
          break;
        }
        p = p.parentElement;
      }
    }

    // 5. Icon-tile-stack check (3+ sibling cards in a row with icon box stacked above heading)
    const parentGroups = new Map();
    for (const card of cardElements) {
      if (!card.parentElement) continue;
      if (!parentGroups.has(card.parentElement)) parentGroups.set(card.parentElement, []);
      parentGroups.get(card.parentElement).push(card);
    }
    for (const [parent, cards] of parentGroups.entries()) {
      if (cards.length < 3) continue;
      let iconTileCards = 0;
      for (const card of cards) {
        const heading = card.querySelector("h2, h3, h4");
        if (!heading) continue;
        const hRect = heading.getBoundingClientRect();
        const iconBox = Array.from(card.querySelectorAll("div, span")).find((box) => {
          if (box.contains(heading)) return false;
          const r = box.getBoundingClientRect();
          const st = getComputedStyle(box);
          return (
            r.width >= 24 &&
            r.width <= 68 &&
            r.height >= 24 &&
            r.height <= 68 &&
            Math.abs(r.width - r.height) <= 10 &&
            parseColor(st.backgroundColor).a > 0.08 &&
            r.bottom <= hRect.top + 4
          );
        });
        if (iconBox) iconTileCards++;
      }
      if (iconTileCards >= 3) {
        report(
          "warn",
          "icon-tile-stack",
          shortSelector(parent),
          `${iconTileCards} sibling cards use the generic icon-tile-stacked-above-heading template. Place icons inline or vary layout structure.`,
          `${iconTileCards} icon-tile cards`,
          "inline icons or varied structure"
        );
      }
    }

    // 6. Flat type hierarchy check
    if (headingSizes.length > 0 && bodySizes.length > 0) {
      const maxHeading = Math.max(...headingSizes);
      bodySizes.sort((a, b) => a - b);
      const medianBody = bodySizes[Math.floor(bodySizes.length / 2)];
      if (maxHeading / medianBody < 1.25) {
        report(
          "error",
          "flat-type-hierarchy",
          "h1, h2",
          `Dominant heading (${maxHeading.toFixed(1)}px) is less than 1.25x body (${medianBody.toFixed(1)}px).`,
          `${(maxHeading / medianBody).toFixed(2)}x`,
          ">=1.25x"
        );
      }
    }

    // 7. Skipped heading levels
    for (let i = 1; i < headingOrder.length; i++) {
      const prev = headingOrder[i - 1];
      const cur = headingOrder[i];
      if (cur.level > prev.level + 1) {
        report(
          "warn",
          "skipped-heading",
          cur.sel,
          `Heading skips from h${prev.level} to h${cur.level}.`,
          `h${prev.level} -> h${cur.level}`,
          `h${prev.level + 1}`
        );
      }
    }

    // 8. First-viewport column overflow (desktop)
    if (!isMobile) {
      for (const container of document.querySelectorAll("section, main > div, .hero, [class*='hero'], [class*='grid']")) {
        const st = getComputedStyle(container);
        if (!["grid", "flex"].includes(st.display)) continue;
        const cr = container.getBoundingClientRect();
        if (cr.top > 280 || cr.width < 600) continue;
        const kids = Array.from(container.children).filter((c) => isRendered(c));
        if (kids.length < 2 || kids.length > 4) continue;
        const rects = kids.map((k) => k.getBoundingClientRect());
        // Verify they are side-by-side (distinct x positions, overlapping y start)
        const sideBySide = Math.abs(rects[0].left - rects[1].left) > 150 && Math.abs(rects[0].top - rects[1].top) < 120;
        if (!sideBySide) continue;
        const minBottom = Math.min(...rects.map((r) => r.bottom));
        const maxBottom = Math.max(...rects.map((r) => r.bottom));
        if (minBottom <= vpHeight && maxBottom > vpHeight * 1.45) {
          report(
            "warn",
            "first-viewport-column-overflow",
            shortSelector(container),
            "One opening column runs far past the fold while its sibling finishes inside the first viewport.",
            `short=${Math.round(minBottom)}px, tall=${Math.round(maxBottom)}px`,
            "balanced first-viewport columns"
          );
        }
      }
    }

    // 9. Overused AI fonts (waived if explicitly declared in DESIGN.md)
    for (const fam of renderedFonts) {
      if (OVERUSED_FONTS.has(fam) && !designFonts.has(fam)) {
        report(
          "warn",
          "overused-font",
          "body",
          `Overused AI default font "${fam}" detected. Choose a distinctive face or declare it intentionally in DESIGN.md.`,
          fam,
          "distinctive project typeface"
        );
      }
    }

    // 10. Monotonous spacing
    if (verticalGaps.length >= 6) {
      const counts = new Map();
      for (const g of verticalGaps) {
        const bucket = Math.round(g / 4) * 4;
        counts.set(bucket, (counts.get(bucket) || 0) + 1);
      }
      const maxCount = Math.max(...counts.values());
      if (maxCount / verticalGaps.length >= 0.85) {
        report(
          "warn",
          "monotonous-spacing",
          "main",
          "Nearly every section gap uses the same spacing value. Vary tight groupings and generous separations.",
          `${maxCount}/${verticalGaps.length} identical gaps`,
          "varied rhythm"
        );
      }
    }

    // 11. Marketing buzzwords
    for (const pat of BUZZWORD_PATTERNS) {
      const m = bodyTextAll.match(pat);
      if (m) {
        report(
          "warn",
          "marketing-buzzword",
          "body",
          `Generic AI filler phrase detected ("${m[0]}"). Replace with specific product language.`,
          m[0],
          "specific concrete copy"
        );
      }
    }

    // 12. DESIGN.md token drift checks (when --design provided)
    if (design) {
      if (designFonts.size > 0) {
        const GENERIC_FALLBACKS = new Set(["system-ui", "-apple-system", "sans-serif", "serif", "monospace", "ui-monospace", "georgia", "arial", "helvetica"]);
        for (const fam of renderedFonts) {
          if (!GENERIC_FALLBACKS.has(fam) && !designFonts.has(fam)) {
            report(
              "error",
              "design-system-font",
              "body",
              `Font "${fam}" is not declared in DESIGN.md typography.`,
              fam,
              Array.from(designFonts).join(", ")
            );
          }
        }
      }
      if (designRadii.size > 0) {
        for (const card of cardElements) {
          const r = Math.round(parseRadiusPx(getComputedStyle(card)));
          if (r > 0 && r < 999 && !Array.from(designRadii).some((dr) => Math.abs(dr - r) <= 2)) {
            report(
              "warn",
              "design-system-radius",
              shortSelector(card),
              `Border-radius ${r}px is outside DESIGN.md rounded scale.`,
              `${r}px`,
              Array.from(designRadii).map((n) => `${n}px`).join(", ")
            );
          }
        }
      }
      if (designColors.length > 0) {
        for (const btn of document.querySelectorAll("button, a.btn, [class*='btn']")) {
          const st = getComputedStyle(btn);
          if (!isRendered(btn, st)) continue;
          const bg = parseColor(st.backgroundColor);
          if (bg.a < 0.8) continue;
          const matchesToken = designColors.some((dc) => colorDistance(dc, bg) <= 18);
          if (!matchesToken) {
            report(
              "warn",
              "design-system-color",
              shortSelector(btn),
              `Button background ${toHex(bg)} is outside DESIGN.md color palette.`,
              toHex(bg),
              "DESIGN.md palette token"
            );
          }
        }
      }
    }

    // 13. First-viewport thesis & primary action checks (optional selectors)
    if (options.thesisSelector) {
      const thesisEl = document.querySelector(options.thesisSelector);
      if (!thesisEl || !isRendered(thesisEl)) {
        report("error", "first-viewport-thesis", options.thesisSelector, "Thesis element missing or hidden.", "missing", "visible above fold");
      } else {
        const r = thesisEl.getBoundingClientRect();
        if (r.top >= vpHeight || r.bottom <= 0) {
          report("error", "first-viewport-thesis", options.thesisSelector, "Thesis element sits outside the initial viewport.", `top=${Math.round(r.top)}px`, `<${vpHeight}px`);
        }
      }
    }
    if (options.actionSelector) {
      const actEl = document.querySelector(options.actionSelector);
      if (!actEl || !isRendered(actEl)) {
        report("error", "first-viewport-action", options.actionSelector, "Primary action element missing or hidden.", "missing", "visible above fold");
      } else {
        const r = actEl.getBoundingClientRect();
        if (r.bottom > vpHeight + 4) {
          report("error", "first-viewport-action", options.actionSelector, "Primary action is pushed below the fold.", `bottom=${Math.round(r.bottom)}px`, `<=${vpHeight}px`);
        }
        const tag = actEl.tagName;
        const href = (actEl.getAttribute("href") || "").trim();
        const isDeadLink = tag === "A" && (!href || href === "#" || href.toLowerCase().startsWith("javascript:void"));
        const isInteractive = ["BUTTON", "A", "INPUT", "SELECT"].includes(tag) || actEl.getAttribute("role") === "button" || actEl.hasAttribute("onclick");
        if (!isInteractive || isDeadLink) {
          report("error", "dead-primary-action", options.actionSelector, "Primary action element has no working link or button wiring.", tag + (href ? ` href="${href}"` : ""), "working interactive control");
        }
      }
    }

    // 14. Interactive wiring inventory (for --before / --kept)
    const wiring = {
      links: Array.from(document.querySelectorAll("a[href]")).map((el) => ({
        href: el.getAttribute("href") || "",
        text: (el.innerText || el.getAttribute("aria-label") || "").trim().slice(0, 60),
      })),
      buttons: Array.from(document.querySelectorAll("button, [role='button'], input[type='submit'], input[type='button']")).map((el) => ({
        id: el.id || "",
        name: el.getAttribute("name") || "",
        text: (el.innerText || el.value || el.getAttribute("aria-label") || "").trim().slice(0, 60),
      })),
      inputs: Array.from(document.querySelectorAll("input:not([type='hidden']):not([type='submit']):not([type='button']), select, textarea")).map((el) => ({
        tag: el.tagName.toLowerCase(),
        id: el.id || "",
        name: el.getAttribute("name") || "",
        type: el.getAttribute("type") || "",
      })),
      forms: Array.from(document.querySelectorAll("form")).map((el) => ({
        id: el.id || "",
        action: el.getAttribute("action") || "",
      })),
    };

    return {
      viewport: { name: vpName, width: vpWidth, height: vpHeight },
      metrics: {
        scrollWidth: document.documentElement.scrollWidth,
        scrollHeight: document.documentElement.scrollHeight,
        renderedFonts: Array.from(renderedFonts),
        headingCount: headingOrder.length,
        cardCount: cardElements.size,
      },
      findings,
      wiring,
    };
  }

  globalObj.__runUxDomAudit = runUxDomAudit;
})(globalThis);
