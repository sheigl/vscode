# Modern Web Guidance — Vendored Index

Expert web-platform guidance from GoogleChrome/modern-web-guidance (the *built* distribution of GoogleChrome/modern-web-guidance-src), vendored locally so `ux-craft` works fully offline with no CLI, binary, or network dependency. Licensed under Apache-2.0; see the upstream repository for full terms.

- Snapshot: <!-- SNAPSHOT -->2026-12-23 · built repo commit f86bda7 · 120 guides vendored<!-- /SNAPSHOT -->
- Source: https://github.com/GoogleChrome/modern-web-guidance (guides under `skills/modern-web-guidance/guides/`)
- Vendored subset: `css/`, `forms/`, `accessibility/`, `html/`, `visual-design/`, `user-experience/`, `ui-components/` (complete), plus selected broadly-reusable files from `ui-atoms/` and `ui-behaviors/`. Intentionally **not** vendored (out of UX scope): `built-in-ai/`, `performance/`, `security/`, `privacy/`, `pwa/`, `wasm/`, `webmcp/`, `js/`. Cross-references to those are rewritten as "not vendored locally" notes during sync.

## How to Retrieve (Bounded — Read This First)

1. **Match the task to 1 specific guide** using the quick mapping below (or grep the file listing at the bottom).
2. **Optionally add 1 discipline guide** (`css/css.md`, `forms/forms.md`, `accessibility/accessibility.md`, `html/html.md`, `visual-design/typography.md`, `visual-design/color.md`) if the specific guide links to one.
3. **Never read more than 2 guides per task.** Do not scan the whole corpus; these files are reference for a specific pattern, not context to load wholesale. Small local models lose task focus when flooded.
4. **Baseline rule:** features marked Baseline Widely Available in a guide are safe without fallbacks. For newer features, follow the guide's *Fallback strategies* section unless the user stated a custom browser-support policy.
5. Cross-references inside vendored guides are local relative Markdown links (rewritten from upstream `npx retrieve` calls). Follow at most one such link per task.

## Quick Mapping: Task Keywords → Guide

| Task / pattern | Read first | Also consider |
|---|---|---|
| Page/component layout, flex vs grid, responsive behavior | `css/css-layout.md` | `css/responsive-design.md`, `css/size-aware-styling.md` (container-relative components), `css/fluid-scaling.md` |
| CSS architecture, cascade layers, nesting, tokens | `css/css.md` | `css/design-token-reactivity.md` |
| Parent/child/sibling state styling (`:has()`) | `css/style-parent-with-has.md` | `css/child-state-based-styling.md`, `css/content-based-styling.md` |
| Modal dialog, confirmation, light dismiss | `ui-components/dialog.md` | `ui-behaviors/light-dismiss-a-dialog.md`, `ui-behaviors/prevent-page-scroll-under-modal-dialog.md`, `ui-behaviors/declarative-dialog-popover-control.md` |
| Popover, tooltip, menu, dropdown, hovercard | `ui-components/tooltip.md` | `ui-components/menu.md`, `ui-components/context-menu.md`, `ui-atoms/viewport-aware-dropdowns.md`, `ui-atoms/position-aware-tooltips.md` |
| Tabs, accordion, navigation drawer, navbar, breadcrumbs | `ui-components/tabs.md` | `ui-components/accordion.md`, `ui-components/navigation-drawer.md`, `ui-components/navbar.md` |
| Cards in a grid, content/action/choice cards | `ui-components/card.md` | `css/css-layout.md` (subgrid alignment) |
| Data table, responsive table, sortable table | `ui-atoms/responsive-table.md` | `ui-behaviors/sortable-table.md` |
| Loading skeleton, spinner, progress | `ui-components/skeleton.md` | `ui-components/spinner.md`, `ui-components/progress.md` |
| Toasts / notifications | `ui-components/persistent-toast-notifications.md` | — |
| Forms in general, labels, control choice | `forms/forms.md` | `forms/brand-consistent-forms.md` |
| Form validation timing and error feedback | `forms/validate-input-after-interaction.md` | `forms/required-field-feedback.md`, `accessibility/accessible-error-announcement.md` |
| Autofill (address, sign-in, payment), OTP | `forms/autofill-address-form.md` | `forms/autofill-sign-in-form.md`, `forms/autofill-payment-form.md`, `forms/sms-otp-form.md` |
| Custom select / combobox / switch / slider / rating | `forms/branded-select-styling.md` | `forms/switch.md`, `forms/slider.md`, `forms/rating.md` |
| Auto-growing textarea / input | `forms/form-fields-automatically-fit-contents.md` | `css/animate-to-intrinsic-sizes.md` |
| Enter-to-submit (chat/search/rename inputs) | `forms/ime-safe-enter-submit.md` | — |
| Accessibility semantics, landmarks, focus, names | `accessibility/accessibility.md` | `accessibility/respect-os-text-scale.md`, `accessibility/accessible-generated-content.md` |
| Dark mode / theme toggle / color schemes | `visual-design/dark-mode.md` | `visual-design/color.md`, `visual-design/contrast-color.md` |
| Browser UI theming (selection, carets, scrollbars, `:autofill`) | `visual-design/browser-ui-theming.md` | `visual-design/customize-scrollbar-color-and-thickness.md`, `forms/autofill-highlight-inputs.md` |
| Typography, responsive type, text wrapping | `visual-design/typography.md` | `visual-design/improve-text-layout-and-legibility.md`, `visual-design/precise-text-alignment.md` |
| Entry/exit animation, expanding panels | `ui-behaviors/animate-element-entry-exit.md` | `ui-behaviors/animate-to-from-top-layer.md`, `css/animate-to-intrinsic-sizes.md` |
| Page/state transitions | `ui-behaviors/same-document-transitions.md` | `ui-behaviors/cross-document-transitions.md` |
| Disclosure / show more / search hidden content | `ui-behaviors/interactive-content-reveal.md` | `ui-behaviors/search-hidden-content.md` |
| Motion timing/easing in general | `ui-behaviors/motion.md` | `css/individual-transform-properties.md` |
| Preference-aware UI (reduced motion/contrast) | `user-experience/natural-interactions.md` | `user-experience/form-factor-adaptation.md` |
| Web components, shadow DOM | `html/web-components.md` | `html/accessible-web-components.md`, `html/styling-web-components.md` |
| Icons, truncated single-line text | `ui-atoms/icons.md` | `ui-atoms/single-line-overflow.md` |

## Re-syncing

Vendored guides are a snapshot. To refresh, run (stdlib-only Python 3; needs `git` and network for the clone):

```bash
python3 ~/.config/opencode/skills/ux-craft/scripts/sync-modern-web.py
```

The script clones the built repo to a temp dir, copies the curated subset into `references/modern-web/`, rewrites `npx … retrieve "id"` cross-references to local relative links, and regenerates the listing below plus the snapshot line. Hand-written sections of this index are preserved (only the marked generated regions are replaced).

## Vendored Guides (Generated Listing)

<!-- GENERATED LISTING START -->
### `accessibility/` (4 guides)

- `accessibility/accessibility.md` — Accessibility Coding Guidelines
- `accessibility/accessible-error-announcement.md` — Accessible Error Announcement
- `accessibility/accessible-generated-content.md` — Accessible generated content
- `accessibility/respect-os-text-scale.md` — Respect Operating System Text Scale

### `css/` (18 guides)

- `css/animate-to-intrinsic-sizes.md` — Animate to Intrinsic Sizes
- `css/atrule-support-conditionals.md` — Conditionally Apply CSS Based on At-Rule Support
- `css/calculate-with-intrinsic-sizes.md` — Calculate With Intrinsic Sizes
- `css/child-state-based-styling.md` — Child State Based Styling
- `css/content-based-styling.md` — Content Based Styling
- `css/css-layout.md` — CSS Layouts and Responsive Design
- `css/css.md` — CSS: Modern Architecture
- `css/design-token-reactivity.md` — Design Token Reactivity
- `css/dynamic-sibling-styling.md` — Styling siblings based on count and index
- `css/fluid-scaling.md` — Fluid Scaling
- `css/individual-transform-properties.md` — Individual Transform Properties
- `css/overflow-clipping-control.md` — Overflow Clipping Control
- `css/reduce-style-repetition.md` — Reduce Style Repetition with CSS Functions
- `css/responsive-design.md` — Responsive design
- `css/selector-atrule-combinations.md` — Selector & @-rule Combinations
- `css/size-aware-styling.md` — Size Aware Styling
- `css/style-parent-with-has.md` — Style a Form Group When a Field Is Invalid with :has()
- `css/usage-aware-component-variations.md` — Semantic Component Adaptation

### `forms/` (20 guides)

- `forms/animated-select-picker.md` — Animated Select Picker
- `forms/autofill-address-form.md` — Build an address form that follows best practice
- `forms/autofill-highlight-inputs.md` — Customize the styling of autofilled form fields
- `forms/autofill-payment-form.md` — Build a payment form that follows best practice
- `forms/autofill-sign-in-form.md` — Build a sign-in form that follows best practice
- `forms/autofill-sign-up-form.md` — Build a sign-up form that follows best practice
- `forms/brand-consistent-forms.md` — Brand-Consistent Forms
- `forms/branded-select-styling.md` — Branded Select Styling
- `forms/custom-select-picker-layouts.md` — Custom Select Picker Layouts
- `forms/form-fields-automatically-fit-contents.md` — Form Fields Automatically Fit Contents
- `forms/forms.md` — Forms
- `forms/ime-safe-enter-submit.md` — IME-safe enter-to-submit
- `forms/rating.md` — Star rating
- `forms/required-field-feedback.md` — Required Field Feedback
- `forms/rich-media-picker.md` — Rich Media Picker (Customizable Select)
- `forms/select-menu-interaction.md` — Select Menu Interaction
- `forms/slider.md` — Brand-Consistent Range Slider
- `forms/sms-otp-form.md` — SMS OTP form verification
- `forms/switch.md` — Build Accessible Switch Controls
- `forms/validate-input-after-interaction.md` — Validate Input After Interaction

### `html/` (8 guides)

- `html/accessible-web-components.md` — Accessible Web Components
- `html/custom-elements.md` — Custom Elements
- `html/form-associated-custom-elements.md` — Form-Associated Custom Elements
- `html/html.md` — HTML
- `html/prerendering-custom-elements.md` — Pre-rendering custom elements
- `html/shadow-dom.md` — Shadow DOM, Templates & Slots
- `html/styling-web-components.md` — Styling Web Components
- `html/web-components.md` — Web Components Orientation

### `ui-atoms/` (5 guides)

- `ui-atoms/icons.md` — Using and managing icons
- `ui-atoms/position-aware-tooltips.md` — Position Aware Tooltips
- `ui-atoms/responsive-table.md` — Responsive tables
- `ui-atoms/single-line-overflow.md` — Single-line text overflow
- `ui-atoms/viewport-aware-dropdowns.md` — Viewport-Aware Dropdowns

### `ui-behaviors/` (14 guides)

- `ui-behaviors/animate-element-entry-exit.md` — Animate Element Entry and Exit
- `ui-behaviors/animate-to-from-top-layer.md` — Animate Elements To and From Top Layer
- `ui-behaviors/cross-document-transitions.md` — Cross-Document Transitions
- `ui-behaviors/custom-button-actions.md` — Custom Button Actions
- `ui-behaviors/declarative-dialog-popover-control.md` — Declarative Dialog and Popover Control
- `ui-behaviors/interactive-content-reveal.md` — Interactive Content Reveal
- `ui-behaviors/light-dismiss-a-dialog.md` — Light-Dismiss a Dialog
- `ui-behaviors/motion.md` — Motion
- `ui-behaviors/persistent-top-layer-ui.md` — Persistent Top Layer UI
- `ui-behaviors/platform-controls-dismiss-dialog.md` — Platform Controls Dismiss Dialog
- `ui-behaviors/prevent-page-scroll-under-modal-dialog.md` — Prevent the Page Underneath a Modal Dialog from Scrolling
- `ui-behaviors/same-document-transitions.md` — Same Document Transitions
- `ui-behaviors/search-hidden-content.md` — Search hidden content
- `ui-behaviors/sortable-table.md` — Sortable Table

### `ui-components/` (25 guides)

- `ui-components/accordion.md` — Accordion
- `ui-components/app-menus.md` — Build an application menu bar
- `ui-components/breadcrumbs.md` — Build breadcrumbs
- `ui-components/card.md` — Build a Card
- `ui-components/carousel.md` — Build a carousel
- `ui-components/checkbox.md` — Styling Checkboxes
- `ui-components/context-menu.md` — Context Menu
- `ui-components/copy-button.md` — Copy button
- `ui-components/dark-mode-toggle.md` — Dark mode toggles
- `ui-components/dialog.md` — Dialog
- `ui-components/hovercard.md` — Build an interactive hovercard
- `ui-components/menu.md` — Build a popup menu
- `ui-components/navbar.md` — Responsive Site Navigation
- `ui-components/navigation-drawer.md` — Navigation Drawer
- `ui-components/persistent-app-tours.md` — Creating Persistent App Tours
- `ui-components/persistent-toast-notifications.md` — Creating Toast Notifications
- `ui-components/progress-ring.md` — Progress ring
- `ui-components/progress.md` — Build a Styled Progress Bar
- `ui-components/scrollspy.md` — Build a Scrollspy Navigation
- `ui-components/skeleton.md` — Skeleton loading pattern
- `ui-components/spinner.md` — Loading spinner
- `ui-components/stack-drill-down.md` — Stack Drill Down
- `ui-components/tabs.md` — Tabbed interfaces
- `ui-components/toolbar.md` — Build a toolbar
- `ui-components/tooltip.md` — Show a tooltip when hovering

### `user-experience/` (3 guides)

- `user-experience/content-first-noise-reduction.md` — Maximize content and reduce noise
- `user-experience/form-factor-adaptation.md` — Adapt to the form factor
- `user-experience/natural-interactions.md` — Implement natural interactions

### `visual-design/` (23 guides)

- `visual-design/adapt-scrollbar-to-contrast-preferences.md` — Adapt scrollbar to high-contrast preferences
- `visual-design/apply-webgl-shaders.md` — Apply WebGL shaders to HTML content
- `visual-design/browser-ui-theming.md` — Theming browser-generated UI
- `visual-design/color.md` — Color
- `visual-design/complex-shapes.md` — Complex Shapes
- `visual-design/contrast-color.md` — Ensure text readability with dynamic background colors
- `visual-design/custom-text-decorations.md` — Custom text decorations
- `visual-design/customize-scrollbar-color-and-thickness.md` — Customize the color or thickness of a scrollbar
- `visual-design/dark-mode.md` — Dark mode
- `visual-design/element-shape.md` — Non-rectangular element shapes
- `visual-design/equal-width-text-lines.md` — Equal-Width Text Lines
- `visual-design/export-html-media-from-canvas.md` — Export HTML content from canvas
- `visual-design/expose-canvas-content-to-browser-features.md` — Expose canvas content to browser features
- `visual-design/improve-text-layout-and-legibility.md` — Improve Text Layout and Legibility
- `visual-design/interactive-content-in-3d-scenes.md` — Enable interactive HTML content in 3D scenes
- `visual-design/precise-text-alignment.md` — Precise Text Alignment
- `visual-design/shaped-cutouts.md` — Shaped Cutouts
- `visual-design/teaser.md` — Teaser
- `visual-design/typography.md` — Typography
- `visual-design/visual-effects.md` — Visual effects
- `visual-design/visually-stable-font-fallbacks.md` — Visually Stable Font Fallbacks
- `visual-design/visually-stable-mixed-fonts.md` — Visually Stable Mixed Fonts
- `visual-design/visually-texture-content.md` — Visually Texture Content
<!-- GENERATED LISTING END -->
