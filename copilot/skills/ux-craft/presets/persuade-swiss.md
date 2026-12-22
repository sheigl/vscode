---
name: Swiss Architectural (Persuade Sharp)
description: High-contrast modern product and marketing system with asymmetric grids, decisive display scale, and one signal accent.
mode: persuade
colors:
  canvas: "#ffffff"
  surface: "#f3f4f6"
  ink: "#111214"
  ink-muted: "#4a4f5a"
  border: "#d4d7dd"
  accent: "#c82c17"
  accent-hover: "#a02211"
  accent-ink: "#ffffff"
  dark-band: "#111214"
  dark-ink: "#f7f8fa"
typography:
  display:
    fontFamily: "'Archivo', system-ui, -apple-system, sans-serif"
    fontSize: "3.5rem"
    fontWeight: 700
    lineHeight: 1.04
    letterSpacing: "-0.03em"
  heading:
    fontFamily: "'Archivo', system-ui, -apple-system, sans-serif"
    fontSize: "2rem"
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  body:
    fontFamily: "'Source Sans 3', system-ui, -apple-system, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "'Source Sans 3', system-ui, -apple-system, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.3
  mono:
    fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  none: "0px"
  sm: "2px"
  md: "4px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "32px"
  xl: "64px"
  2xl: "96px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-ink}"
    rounded: "{rounded.md}"
    padding: "13px 24px"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "13px 24px"
---

# Design System: Swiss Architectural

## Overview

**Visual North Star: "The Industrial Specification Poster"**

Designed for developer products, technical platforms, hardware, and confident modern SaaS landing pages. Authority comes from crisp architectural grid lines, decisive display typography, stark black/white contrast, and one committed signal-vermilion accent — zero soft rounded card bloat.

## Colors

- **Gallery White (`#ffffff`)** and **Cool Mist (`#f3f4f6`)** alternate cleanly across major bands, broken up by one high-contrast **Dark Band (`#111214`)** for proof, specs, or final CTA.
- **Signal Vermilion (`#c82c17`)** owns primary actions, key figures, and deliberate full-region highlights (>5.5:1 with `#ffffff`).

**The Grid-Not-Cards Rule.** Organize feature rows, comparisons, and specifications with crisp `1px solid var(--border)` grid hairlines and generous padding rather than floating rounded cards with drop shadows.

## Typography

- **Display & Section Headings:** `Archivo` (`Archivo:wght@600;700`), short punchy headlines (`3–6` words) at `2.75–3.5rem` on desktop (`2–2.5rem` on mobile), tight `-0.03em` tracking, `text-wrap: balance`.
- **Body Copy:** `Source Sans 3` (`Source+Sans+3:wght@400;600`) at `1.0625rem` (`17px`), max `65ch`.
- **Specs / Code:** `JetBrains Mono` with `tabular-nums`.

## Layout

- **12-Column Asymmetric Grid:** `max-width: 1240px`, `24–32px` page margin (`16px` mobile).
- **First Viewport (`1440×900`):** Asymmetric split — headline + concise value sentence + primary & secondary CTA on the left (`5–6 cols`), concrete product artifact / live UI preview / technical diagram on the right (`6–7 cols`), all cleanly above the fold.
- **Scroll Pacing:** Vary section topology every band (e.g., asymmetric split hero → hairline 3-column spec strip → full-bleed dark proof band → 2-column deep-dive → compact pricing/CTA → grounded footer). Never repeat identical card rows.

## Elevation & Depth

- Flat architectural planes separated by crisp `1px` rules and high-contrast band switches (`#ffffff` ↔ `#f3f4f6` ↔ `#111214`). No drop shadows on page content.

## Shapes

- Sharp `2–4px` radii on buttons and inputs; `0px` on structural grid frames and section dividers.

## Components

- **Primary Button:** Solid `accent` (`#c82c17`) with `#ffffff` text, `4px` radius, crisp hover darken (`#a02211`).
- **Secondary Button:** `1px solid var(--ink)` outline, transparent fill, fills to `ink` with white text on hover.
- **Navigation:** Single clean top bar (`64px` height), brand mark left, `≤4` links center/right, one primary action button right. Collapses cleanly on mobile (`<768px`).

## Do's and Don'ts

### Do:
- **Do** show real product substance (actual UI, architecture, real metrics, or working demo) in the first viewport.
- **Do** separate major sections with `72–96px` vertical rhythm (`48–64px` mobile).

### Don't:
- **Don't** place pill badges or uppercase kickers above the hero H1.
- **Don't** use gradient text, blurred drop shadows, or icon-above-heading card triplets.
- **Don't** write a 15-word sentence at `3.5rem` (tighten copy or scale H1 down so it never crowds out the CTA).

```css
:root {
  --canvas: #ffffff;
  --surface: #f3f4f6;
  --ink: #111214;
  --ink-muted: #4a4f5a;
  --border: #d4d7dd;
  --accent: #c82c17;
  --accent-hover: #a02211;
  --accent-ink: #ffffff;
  --dark-band: #111214;
  --dark-ink: #f7f8fa;
  --font-display: 'Archivo', system-ui, -apple-system, sans-serif;
  --font-sans: 'Source Sans 3', system-ui, -apple-system, sans-serif;
  --font-mono: 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace;
  --radius-sm: 2px;
  --radius-md: 4px;
}
```
