# DESIGN.md Specification

A project's `DESIGN.md` captures its durable visual system so every page, component, and agent builds inside one coherent identity. Our `ux-check.mjs` script parses the YAML frontmatter directly to flag font, color, radius, and type-scale drift.

## Format

Start with compact YAML frontmatter containing only tokens the project actually uses, followed by up to eight canonical Markdown sections in order. **Tokens in frontmatter are normative; prose explains where and why to apply them.**

```markdown
---
name: Project Name
description: One-line visual thesis
mode: operate # operate | read | persuade | experience
colors:
  canvas: "#f7f8fa"
  surface: "#ffffff"
  surface-subtle: "#eef1f5"
  ink: "#11161d"
  ink-muted: "#4b5563"
  border: "#d8dee6"
  accent: "#0f5bd6"
  accent-hover: "#0b46a8"
  success: "#157347"
  warning: "#b45309"
  error: "#c42b2b"
typography:
  display:
    fontFamily: "Public Sans, system-ui, -apple-system, sans-serif"
    fontSize: "2rem"
    fontWeight: 600
    lineHeight: 1.18
    letterSpacing: "-0.02em"
  heading:
    fontFamily: "Public Sans, system-ui, -apple-system, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.3
  body:
    fontFamily: "Public Sans, system-ui, -apple-system, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "Public Sans, system-ui, -apple-system, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 500
    lineHeight: 1.3
  mono:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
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
    textColor: "#ffffff"
    rounded: "{rounded.md}"
    padding: "10px 16px"
---

# Design System: Project Name

## Overview
**Visual North Star: "[Short concrete metaphor]"**
2-3 sentences explaining personality, density, ambient use scene (light/dark), and core visual restraint.

## Colors
Describe role assignments (canvas, elevated surfaces, primary/secondary ink, single accent discipline, semantic states).

**The One-Accent Rule.** Use `accent` only for primary actions, active navigation, and focus indicators — never decorative fills across whole lists.

## Typography
State Display, Body, and Mono families, scale discipline, measure (`65-75ch`), and numeric formatting (`tabular-nums`).

## Layout
Grid columns, max container width, sidebar/shell width, responsive collapse breakpoints, and tight-vs-generous spacing rhythm.

## Elevation & Depth
State explicitly whether surfaces use flat hairline borders, tonal layering, or subtle shadows. Give exact `box-shadow` values if used.

## Shapes
Border-radius hierarchy and border treatments.

## Components
Concise rules for buttons, inputs, navigation, containers/tables, and states (`hover`, `focus-visible`, `disabled`, `loading`, `empty`, `error`).

## Do's and Don'ts
### Do:
- Concrete actionable rule with exact token/value.
### Don't:
- Concrete prohibition grounded in this system.
```

## Rules for Writing or Updating `DESIGN.md`

1. **Never duplicate conflicting token values.** Keep exact hex/rem/px values in YAML frontmatter and reference token names in prose.
2. **Use Named Rules (`**The [Name] Rule.**`).** Short, citable doctrines work far better for local agents than vague mood adjectives.
3. **Document ground truth, not fantasy.** When documenting an existing codebase, extract real values from CSS custom properties, theme files, and computed styles.
4. **Never canonize slop.** Do not record craft-floor violations (kickers, nested cards, low contrast, tiny `<11px` UI text) as intentional design-system rules.
5. **Preserve an existing `DESIGN.md`.** If a project already has one, do not overwrite it silently without asking or confirming a redesign.
