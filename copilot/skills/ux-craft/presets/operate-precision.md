---
name: Precision Utility (Operate Light)
description: Calm, crisp daylight application system with flat hairline structure and disciplined single-accent hierarchy.
mode: operate
colors:
  canvas: "#f6f7f9"
  surface: "#ffffff"
  surface-subtle: "#eceff4"
  ink: "#111827"
  ink-muted: "#475467"
  border: "#d0d7e2"
  accent: "#0f5bd6"
  accent-hover: "#0a45a6"
  accent-ink: "#ffffff"
  success: "#11693f"
  warning: "#9a4a06"
  error: "#b91c1c"
typography:
  display:
    fontFamily: "'Public Sans', system-ui, -apple-system, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  heading:
    fontFamily: "'Public Sans', system-ui, -apple-system, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.3
  body:
    fontFamily: "'Public Sans', system-ui, -apple-system, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "'Public Sans', system-ui, -apple-system, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 500
    lineHeight: 1.3
  mono:
    fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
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
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "9px 16px"
---

# Design System: Precision Utility

## Overview

**Visual North Star: "The Calibrated Instrument Sheet"**

Built for daytime productivity apps, dashboards, admin consoles, and structured workflows. Hierarchy comes from tonal surface separation (`canvas` vs `surface`), hairline borders, and disciplined spacing — never heavy drop shadows or decorative gradients.

## Colors

- **Canvas (`#f6f7f9`)** sits behind sidebars and workspace rails; **Surface (`#ffffff`)** carries active work panels, tables, and forms.
- **Ink (`#111827`)** and **Ink Muted (`#475467`)** maintain >6.5:1 contrast across both light surfaces.
- **Accent (`#0f5bd6`)** marks primary actions, active tabs/nav items, and `:focus-visible` outlines.
- **Semantic states** (`success`, `warning`, `error`) pair color with explicit text labels or status icons.

**The One-Accent Rule.** Primary cobalt appears only on primary actions, active selection, and focus states — never as decorative backgrounds across cards or headings.

## Typography

- **UI & Headings:** `Public Sans` (Google Fonts: `Public+Sans:wght@400;500;600;700`, fallback `system-ui`).
- **Data / Code:** `JetBrains Mono` strictly for IDs, code snippets, and keybindings.
- **Scale:** Fixed `rem` scale (`0.8125rem` label, `0.9375rem` body, `1.125rem` H2, `1.75rem` H1). Never use fluid `clamp()` on dense app headings.
- Apply `font-variant-numeric: tabular-nums` to all metrics, timestamps, and table columns.

## Layout

- **App Shell:** `240px` collapsible left rail (`surface-subtle` or `canvas`) + fluid main workspace (`max-width: 1280px` inner container, `24–32px` desktop padding, `16px` mobile padding).
- **Spacing Rhythm:** `4px` base unit (`8px` tightly related controls, `16px` form field rhythm, `32–40px` between major panels). Headings always have at least `1.5×` more space above than below.
- **Responsive Collapse:** Below `768px`, side rail becomes an explicit menu drawer, multi-column toolbars stack cleanly, and wide data tables sit inside a horizontally scrollable wrapper with consistent left/right inset.

## Elevation & Depth

**The Flat-By-Default Rule.** Resting surfaces are flat with `1px solid var(--border)`. Reserve subtle shadow (`0 8px 24px rgba(17, 24, 39, 0.08)`) exclusively for floating overlays (popovers, command palettes, dialogs).

## Shapes

- Controls and inputs: `6px` (`--radius-md`).
- Panels and tables: `10px` (`--radius-lg`).
- Badges/chips: `4px` (`--radius-sm`) or `9999px` for counts only.

## Components

- **Buttons:** One primary filled button per toolbar/view; secondary actions use `surface` fill + `1px solid var(--border)`. Always implement `:hover`, `:focus-visible` (`2px solid var(--accent); outline-offset: 2px`), `:active`, and `:disabled`.
- **Tables & Lists:** Left-align text, right-align numbers (`tabular-nums`), sticky headers when scrolling, subtle row hover tint (`#f6f7f9`), clear empty states with next action.
- **Forms:** Visible top labels (never placeholder-only inputs), inline validation errors below the field, generous `16px` vertical field spacing.

## Do's and Don'ts

### Do:
- **Do** use `:root` CSS custom properties matching the YAML frontmatter tokens verbatim.
- **Do** theme `::selection` (`background: rgba(15, 91, 214, 0.16)`) and `caret-color: var(--accent)`.
- **Do** prefer inline drawers, tabs, and expandable rows before opening a modal.

### Don't:
- **Don't** nest cards inside cards; use subtle hairline dividers (`1px solid var(--border)`) instead.
- **Don't** add marketing hero sections, pill eyebrows above headings, or decorative gradients to an Operate screen.
- **Don't** drop functional labels below `12px` (`0.75rem`).

```css
:root {
  --canvas: #f6f7f9;
  --surface: #ffffff;
  --surface-subtle: #eceff4;
  --ink: #111827;
  --ink-muted: #475467;
  --border: #d0d7e2;
  --accent: #0f5bd6;
  --accent-hover: #0a45a6;
  --accent-ink: #ffffff;
  --success: #11693f;
  --warning: #9a4a06;
  --error: #b91c1c;
  --font-sans: 'Public Sans', system-ui, -apple-system, sans-serif;
  --font-mono: 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace;
  --radius-sm: 4px;
  --radius-md: 6px;
  --radius-lg: 10px;
}
```
