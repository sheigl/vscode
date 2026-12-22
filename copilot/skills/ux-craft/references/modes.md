# Surface Modes & Craft Recipes

Load this reference when choosing layout topology, typography, color roles, or interaction patterns for a specific surface mode.

---

## Mode 1: Operate (Dashboards, Apps, Tools, Admin, Settings, Forms)

Familiarity and precision are features. The tool should disappear into the task.

- **Typography:** One strong workhorse sans carries headings, labels, buttons, body, and tables; monospace only for code, IDs, or aligned numeric telemetry. Use a **fixed `rem` scale** (not fluid `clamp()`) with a tight `1.15–1.2×` step ratio so dense panels stay calm. Use `font-variant-numeric: tabular-nums` everywhere numbers align or change.
- **Color:** Default to **Restrained** — two neutral surface layers (e.g., tinted sidebar/canvas + crisp main work surface), clear hairline borders, one primary accent reserved for primary actions and active selection, plus distinct semantic state tokens (`success`, `warning`, `error`, `info`). A pure gray screen with zero surface separation feels unfinished; a tinted neutral layer makes regions legible without heavy boxes.
- **Layout:** Standard, predictable navigation (side rail, top bar, breadcrumbs, tabs, command palette). Group by proximity before adding borders or cards. Collapse structurally at breakpoints (collapsible drawer, responsive table scroll container with horizontal inset, stacked toolbar) rather than shrinking text into illegibility.
- **Components & States:** Every control ships with `default`, `hover`, `focus-visible`, `active`, `disabled`, `loading`, and `error`. Use skeleton placeholders instead of centered spinners. Empty states explain what goes here and provide the next action. Exhaust inline panels and progressive disclosure before reaching for a modal. Overlays (`<dialog>`, popover API, `position: fixed`, portals) must escape `overflow: hidden` / `overflow: auto` ancestors.
- **Motion:** `150–250ms` `cubic-bezier(0.2, 0.8, 0.2, 1)` for state feedback only. Zero page-load choreography.

---

## Mode 2: Read (Docs, Articles, Guides, Changelogs, Knowledge Bases)

Comprehension, scannability, and sustained reading comfort come first.

- **Typography:** Body `16–18px` (`1rem–1.125rem`), measure `60–72ch`, line-height `1.55–1.7`. Pair either one crisp humanist sans or a readable editorial serif (prose/headings) with a clean sans (UI/nav/captions) and mono (code blocks).
- **Heading Rhythm:** Every heading must sit noticeably farther from the preceding block than from the text it introduces (e.g., `margin-top: 2.25em; margin-bottom: 0.55em`). Never skip heading levels (`h1` → `h2` → `h3`).
- **Paragraph Rhythm:** Use vertical paragraph spacing *or* first-line indentation, never both. Keep `text-wrap: balance` on headings and `text-wrap: pretty` on paragraphs.
- **Navigation & Cognitive Load:** One primary reading path. Keep sidebars to `≤4` visible sibling choices per group before collapsible categorization. Put related links at the end instead of interrupting mid-article. Keep callouts and code blocks flush with the column grid.

---

## Mode 3: Persuade (Landing Pages, Campaigns, Pricing, Product Showcases)

The visitor decides and acts. Earned originality beats safe templates.

- **First Viewport Is a Thesis, Not a Header:** Inside `1440×900`, the visitor must grasp *what this is*, *why it matters*, and *what to do next* without scrolling — and see proof of the product itself (a real UI preview, diagram, interactive demo, or concrete artifact), not abstract buzzwords over empty space.
- **Color Strategy:** Choose one intentionally before picking hex values:
  - *Committed:* one saturated brand hue owns 30–60% of key sections/regions (fields of color, not tiny accent speckles).
  - *Full palette:* 3–4 named roles with clear contrast discipline.
  - *Drenched:* the canvas itself carries the brand color with tuned ink/surface steps.
- **Typography:** Decisive display/body contrast (`≥1.5×` H1-to-H2 or `≥2.2×` H1-to-body). Keep display headlines concise (short phrases at `3–4.5rem`, smaller for full sentences so H1 never swallows the entire viewport). Pull display tracking slightly negative optically (`-0.02em` to `-0.035em`, never tighter than `-0.04em`).
- **Scroll Pacing:** Alternate density, scale, and visual rhythm across sections (never repeat the same 3-card row three times down the page). Use tight intra-group spacing (`8–16px`) and generous section breaks (`64–112px`). End with a grounded footer/close.
- **Proof Over Claims:** Show concrete specifics, realistic interactive previews, or verified numbers. Label synthetic demonstration data honestly; never invent customer counts, testimonials, or fake press logos.

---

## Mode 4: Experience (Portfolios, Galleries, Creative Artifacts)

The artifact leads from pixel one; navigation and metadata stay quiet.

- **Structure:** One clear decision per screen (which piece to inspect), rather than competing filter + sort + tag + search toolbars blocking the work.
- **Restraint Around the Work:** Neutral or purposefully toned surround that never competes with the displayed artifacts. Crisp captions, predictable back/next traversal, full keyboard support.

---

## Cross-Mode CSS Rules That Prevent Common Small-Model Mistakes

### Color & Dark Mode
- Prefer `oklch()` or well-calibrated hex scales where chroma tapers near very light (`L > 90%`) and very dark (`L < 20%`) tones.
- Never invert a light theme mechanically for dark mode. Build dark mode with **tonal surface elevation** (base canvas `#101215` → panel `#171a1f` → raised `#20242b`), subtle `1px` top/edge borders (`rgba(255,255,255,0.08)`), and desaturated accents so text remains comfortable.
- Compensate light text on dark backgrounds with slightly higher line-height (`+0.05` to `+0.1`) and a touch more tracking (`+0.01em`) if thin strokes wash out.

### Layout & Spacing
- Pick a `4px` base scale (`4, 8, 12, 16, 24, 32, 48, 64, 96px`). Never repeat `24px` for every gap and margin on the page.
- Prefer CSS Grid / Flexbox `gap` over child margin hacks.
- Use container padding `≥16px` on mobile (`≥24–32px` on desktop) so body copy never touches viewport edges.
- Respect `@media (prefers-reduced-motion: reduce)` by replacing travel animations with instant or gentle opacity state transitions (never kill essential feedback).
- On interactive drag/slider/scrollable controls, ensure touch usability (`touch-action`) and clear keyboard alternatives (`Arrow` keys, `Enter`, `Escape`).
