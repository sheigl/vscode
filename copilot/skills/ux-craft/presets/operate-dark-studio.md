---
name: Dark Instrument (Operate Dark)
description: Layered charcoal dark-mode workspace with crisp tonal elevation, calibrated contrast, and zero neon glow clutter.
mode: operate
colors:
  canvas: "#111317"
  surface: "#181b21"
  surface-raised: "#21252e"
  ink: "#eef1f6"
  ink-muted: "#9ba3b4"
  border: "#2c3240"
  accent: "#4f8ff7"
  accent-hover: "#6ca3fa"
  accent-ink: "#0c1322"
  success: "#34d399"
  warning: "#f59e0b"
  error: "#f87171"
typography:
  display:
    fontFamily: "'Manrope', system-ui, -apple-system, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 600
    lineHeight: 1.22
    letterSpacing: "-0.02em"
  heading:
    fontFamily: "'Manrope', system-ui, -apple-system, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.32
  body:
    fontFamily: "'Manrope', system-ui, -apple-system, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "'Manrope', system-ui, -apple-system, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 500
    lineHeight: 1.35
  mono:
    fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.55
rounded:
  sm: "4px"
  md: "6px"
  lg: "10px"
  pill: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "40px"
  2xl: "64px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-ink}"
    rounded: "{rounded.md}"
    padding: "9px 16px"
  button-secondary:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "9px 16px"
---

# Design System: Dark Instrument

## Overview

**Visual North Star: "The Studio Control Desk"**

Designed for developer tools, telemetry dashboards, audio/media consoles, and long-session dark workspaces. Depth is expressed through three calibrated charcoal luminance steps (`#111317` → `#181b21` → `#21252e`) and clean `1px` edge definition — never pure `#000000` voids and never glowing neon shadows.

## Colors

- **Three Surface Steps:** `canvas` (`#111317`) for page frame/sidebar, `surface` (`#181b21`) for primary panels, `surface-raised` (`#21252e`) for inputs, hover rows, and floating menus.
- **Ink (`#eef1f6`)** avoids harsh pure-white halation while keeping >14:1 contrast. **Ink Muted (`#9ba3b4`)** keeps >6:1 contrast even on `surface-raised`.
- **Accent (`#4f8ff7`)** pairs with dark ink (`#0c1322`) inside primary buttons for >5.5:1 legibility.

**The Zero-Glow Rule.** Never use colored blurred `box-shadow` or `text-shadow` halos on dark surfaces. Indicate elevation with the next lighter surface step and `1px solid var(--border)`.

## Typography

- **UI & Headings:** `Manrope` (`Manrope:wght@400;500;600;700`), fallback `system-ui`.
- **Logs / Metrics / Code:** `JetBrains Mono` with `font-variant-numeric: tabular-nums`.
- Light-on-dark body copy uses generous `1.6` line-height so multi-line text stays crisp without eye strain.

## Layout

- `240px` left rail (`canvas`) + structured multi-panel main canvas (`surface`), `16px` grid gutters, `24–32px` page inset on desktop (`16px` mobile).
- Collapse secondary inspector panes below main workspace on `<900px` viewports; keep primary status and primary action visible in the top bar.

## Elevation & Depth

- Tonal layering (`canvas` → `surface` → `surface-raised`) plus `1px solid var(--border)` handles 95% of depth.
- Popovers/dialogs use `surface-raised`, `1px solid #3a4254`, and neutral shadow `0 12px 32px rgba(0, 0, 0, 0.45)`.

## Shapes

- `6px` controls/inputs, `10px` panels, `4px` status tags. Keep corner radii crisp and consistent.

## Components

- **Status Indicators:** Pair colored static dot (`8px`, no pulsing animation unless live streaming telemetry) with explicit text (`Healthy`, `Degraded`, `Failed`).
- **Inputs & Controls:** Dark `canvas` inset background inside `surface` panels, crisp `border`, clear `:focus-visible` ring (`2px solid var(--accent); outline-offset: 2px`).

## Do's and Don'ts

### Do:
- **Do** use `accent-ink` (`#0c1322`) on `accent`-filled buttons so button contrast exceeds 5.5:1.
- **Do** separate adjacent panels with `1px solid var(--border)` or surface luminance steps.

### Don't:
- **Don't** add cyan/purple gradients, ambient radial spotlight glows, or neon border shadows.
- **Don't** drop muted labels below `#9ba3b4` on `#21252e` (contrast falls below WCAG AA).

```css
:root {
  --canvas: #111317;
  --surface: #181b21;
  --surface-raised: #21252e;
  --ink: #eef1f6;
  --ink-muted: #9ba3b4;
  --border: #2c3240;
  --accent: #4f8ff7;
  --accent-hover: #6ca3fa;
  --accent-ink: #0c1322;
  --success: #34d399;
  --warning: #f59e0b;
  --error: #f87171;
  --font-sans: 'Manrope', system-ui, -apple-system, sans-serif;
  --font-mono: 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace;
  --radius-sm: 4px;
  --radius-md: 6px;
  --radius-lg: 10px;
}
```
