---
name: Tactile Studio (Persuade Committed)
description: Committed deep-pine and mineral-light visual world with expressive grotesque display type and warm ochre accents.
mode: persuade
colors:
  hero-ground: "#14332b"
  hero-ink: "#f6f7f4"
  hero-ink-muted: "#b8cbc4"
  canvas: "#f7f8f6"
  surface: "#ffffff"
  ink: "#15201d"
  ink-muted: "#44554f"
  border: "#d4dcd8"
  accent: "#9e5b04"
  accent-hover: "#7d4702"
  accent-ink: "#ffffff"
  accent-on-dark: "#e8a838"
  accent-on-dark-ink: "#14332b"
typography:
  display:
    fontFamily: "'Bricolage Grotesque', system-ui, -apple-system, sans-serif"
    fontSize: "3.25rem"
    fontWeight: 700
    lineHeight: 1.08
    letterSpacing: "-0.025em"
  heading:
    fontFamily: "'Bricolage Grotesque', system-ui, -apple-system, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 600
    lineHeight: 1.18
    letterSpacing: "-0.015em"
  body:
    fontFamily: "'Work Sans', system-ui, -apple-system, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "'Work Sans', system-ui, -apple-system, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.35
rounded:
  sm: "6px"
  md: "10px"
  lg: "16px"
  pill: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "32px"
  xl: "64px"
  2xl: "96px"
components:
  button-primary-dark:
    backgroundColor: "{colors.accent-on-dark}"
    textColor: "{colors.accent-on-dark-ink}"
    rounded: "{rounded.md}"
    padding: "13px 24px"
  button-primary-light:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-ink}"
    rounded: "{rounded.md}"
    padding: "13px 24px"
---

# Design System: Tactile Studio

## Overview

**Visual North Star: "The Field Bindery"**

A warm, tactile consumer or creative-tool landing page system that avoids the AI-slop cream-and-serif cliché. It commits decisively to a deep forest-pine opening field (`#14332b`) paired with crisp mineral off-white (`#f7f8f6`) sections and rich ochre actions — expressive, grounded, and immediately memorable.

## Colors

- **Committed Opening Field (`#14332b`):** Owns the navigation + first viewport hero (and optionally the footer close). Text uses crisp `#f6f7f4` and pine-tinted muted ink `#b8cbc4` (>7.5:1 contrast, never generic gray).
- **Light Sections (`#f7f8f6` / `#ffffff`):** All neutrals carry a faint pine undertone (`#15201d`, `#44554f`, `#d4dcd8`) so the transition from dark hero to light body feels unified.
- **Context-Aware Accent:** Use warm gold `#e8a838` with deep pine text (`#14332b`, >8:1) on dark pine grounds; use rich ochre `#9e5b04` with white text (>5.5:1) on light mineral grounds.

**The Tinted-Neutral Rule.** Never drop raw neutral `#666666` gray onto pine or tinted mineral surfaces — use `hero-ink-muted` (`#b8cbc4`) on dark pine and `ink-muted` (`#44554f`) on light surfaces.

## Typography

- **Display & Headings:** `Bricolage Grotesque` (`Bricolage+Grotesque:wght@600;700`) — distinctive organic grotesque personality with strong readability.
- **Body & Controls:** `Work Sans` (`Work+Sans:wght@400;500;600`) at `1.0625rem` (`17px`), measure `60–70ch`.

## Layout

- `max-width: 1200px`, `24–32px` desktop gutters (`16px` mobile).
- **Opening Composition (`1440×900`):** Full-bleed `hero-ground` band spanning the header and first viewport, pairing a clear thesis headline + action with a generous visual/product showcase that sits comfortably above the fold.
- **Body Rhythm:** Alternate asymmetric editorial split sections, spacious pull-out proof blocks, and grounded lists rather than repetitive identical 3-card grids.

## Elevation & Depth

- Depth comes primarily from the deep-pine vs mineral-light contrast and clean surface framing (`1px solid var(--border)`).
- Featured framed visuals may use one soft, natural offset shadow: `0 16px 40px rgba(20, 51, 43, 0.12)`.

## Shapes

- Tactile `10px` buttons/inputs, `16px` media frames, `6px` small tags.

## Components

- **Buttons:** Distinct tactile fill (`accent-on-dark` inside the pine hero, `accent` on light bands), crisp `:focus-visible` ring (`2px solid` contrasting hue, `outline-offset: 3px`).
- **Photography / Visuals:** Real imagery or purposeful diagrams with clean `16px` framing and defined aspect ratios (`aspect-ratio`) to prevent layout shift.

## Do's and Don'ts

### Do:
- **Do** let the deep-pine color own the entire opening region (nav + hero) rather than sprinkling tiny green chips onto a white page.
- **Do** match the footer band to `hero-ground` (`#14332b`) to bookend the scroll cleanly.

### Don't:
- **Don't** use generic neutral gray text on the deep-pine hero.
- **Don't** add glowing shadows, gradient headlines, or uppercase micro-kickers above headings.

```css
:root {
  --hero-ground: #14332b;
  --hero-ink: #f6f7f4;
  --hero-ink-muted: #b8cbc4;
  --canvas: #f7f8f6;
  --surface: #ffffff;
  --ink: #15201d;
  --ink-muted: #44554f;
  --border: #d4dcd8;
  --accent: #9e5b04;
  --accent-hover: #7d4702;
  --accent-ink: #ffffff;
  --accent-on-dark: #e8a838;
  --accent-on-dark-ink: #14332b;
  --font-display: 'Bricolage Grotesque', system-ui, -apple-system, sans-serif;
  --font-sans: 'Work Sans', system-ui, -apple-system, sans-serif;
  --radius-sm: 6px;
  --radius-md: 10px;
  --radius-lg: 16px;
}
```
