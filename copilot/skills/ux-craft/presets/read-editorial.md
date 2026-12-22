---
name: Editorial Reader (Read)
description: High-legibility documentation, article, and knowledge-base system built around 68ch measure and calm typographic rhythm.
mode: read
colors:
  canvas: "#fcfcfb"
  surface: "#f3f4f2"
  ink: "#17191c"
  ink-muted: "#525866"
  border: "#dce0e5"
  accent: "#1d4e89"
  accent-hover: "#143763"
  accent-ink: "#ffffff"
  code-bg: "#f0f2f5"
  callout-info: "#eaf1f9"
typography:
  display:
    fontFamily: "'Source Serif 4', Georgia, serif"
    fontSize: "2.375rem"
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  heading:
    fontFamily: "'Source Serif 4', Georgia, serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.25
  body:
    fontFamily: "'Source Serif 4', Georgia, serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.65
  ui:
    fontFamily: "'Public Sans', system-ui, -apple-system, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.4
  mono:
    fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.55
rounded:
  sm: "4px"
  md: "6px"
  lg: "8px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "28px"
  xl: "48px"
  2xl: "72px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-ink}"
    rounded: "{rounded.md}"
    padding: "9px 18px"
---

# Design System: Editorial Reader

## Overview

**Visual North Star: "The Annotated Monograph"**

Crafted for documentation sites, technical guides, long-form articles, and changelogs. Reading comfort and document hierarchy drive every decision: crisp near-white paper (`#fcfcfb`), strict `65–70ch` prose measure, clear sans-serif navigation, and zero visual clutter competing with the words.

## Colors

- **Canvas (`#fcfcfb`)** stays bright and neutral (avoid muddy beige/cream). **Surface (`#f3f4f2`)** frames sidebars, table headers, and callout boxes.
- **Ink (`#17191c`)** and **Ink Muted (`#525866`)** guarantee >7:1 reading contrast.
- **Accent (`#1d4e89`)** owns links (always underlined with `text-underline-offset: 0.18em`), active TOC items, and primary actions.

**The Reading-First Rule.** Never decorate prose margins with floating cards, badges, or background gradients. Only code blocks, callouts, figures, and tables earn surface fills.

## Typography

- **Prose & Headings:** `Source Serif 4` (`Source+Serif+4:opsz,wght@8..60,400;8..60,600`), roman (avoid italicized display heroes).
- **Navigation, Metadata & Captions:** `Public Sans` (`Public+Sans:wght@400;500;600`) so structural chrome separates instantly from body text.
- **Code:** `JetBrains Mono` on `code-bg` (`#f0f2f5`) with subtle border.
- **Heading Rhythm:** `h2` takes `margin-top: 2.4em; margin-bottom: 0.55em`. `h3` takes `margin-top: 1.8em; margin-bottom: 0.45em`.

## Layout

- **Single Article:** Centered `max-width: 68ch` reading column with `24–32px` desktop padding (`16px` mobile).
- **Docs Layout:** Optional `240px` left nav + `68ch` main reading column + optional `200px` right on-page TOC (`>1200px`). Below `960px`, collapse sidebars cleanly into an accessible menu/disclosure bar.
- Keep `≤4` visible sibling items per sidebar group before grouping under clear section headers.

## Elevation & Depth

- Completely flat. Separation relies on typography, whitespace, and `1px solid var(--border)` rules.

## Shapes

- Subtle `4–6px` corners on code blocks, callouts, and interactive controls. No pill-shaped prose containers.

## Components

- **Callouts:** Soft `callout-info` (`#eaf1f9`) or `surface` fill with a full `1px` border and a crisp leading title/icon — never a thick one-sided stripe on a rounded box.
- **Code Blocks:** `16px` padding, `overflow-x: auto`, explicit language label and copy button.
- **Links:** Underlined at rest with `text-underline-offset: 0.18em`; deepen to `accent-hover` on hover.

## Do's and Don'ts

### Do:
- **Do** constrain prose blocks to `max-width: 68ch` and set `text-wrap: balance` on headings + `text-wrap: pretty` on paragraphs.
- **Do** maintain strict heading order (`h1` → `h2` → `h3`) with zero skipped levels.

### Don't:
- **Don't** put uppercase micro-kickers or numbered labels (`01 / 02`) above headings.
- **Don't** justify text in narrow columns or shrink footnotes below `12px`.

```css
:root {
  --canvas: #fcfcfb;
  --surface: #f3f4f2;
  --ink: #17191c;
  --ink-muted: #525866;
  --border: #dce0e5;
  --accent: #1d4e89;
  --accent-hover: #143763;
  --accent-ink: #ffffff;
  --code-bg: #f0f2f5;
  --callout-info: #eaf1f9;
  --font-serif: 'Source Serif 4', Georgia, serif;
  --font-sans: 'Public Sans', system-ui, -apple-system, sans-serif;
  --font-mono: 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace;
  --radius-sm: 4px;
  --radius-md: 6px;
}
```
