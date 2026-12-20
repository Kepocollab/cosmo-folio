---
name: apple-editorial-da
description: >-
  Reverse-engineered Apple Editorial / Poster design system and motion skill for
  Folio (CosmoFolio). Load before creating, modifying, or auditing any UI view,
  component, stylesheet, overlay, card, list, toolbar, or animation.
---

# Folio Apple Editorial / Poster Design & Motion System

## 1. Posture & Artistic Direction (`Operate + Read`)

Folio adapts the design language of the reference Apple Editorial desktop workspace into a public-ready system for student and community life across three focused tabs: **Resources**, **Calendar**, and **Mail**. All HCI, Gestalt, accessibility, and 120Hz motion laws enforced alongside these tokens live in `.agents/rules/design-laws-and-heuristics.md`.

- **Dual Posture:** **Operate** for fast navigation, filtering, scheduling, and inbox triage; **Read** for notes, slide decks, spreadsheets, PDF-style handouts, and email threads.
- **Recognize Before Reading:** Give the user's real content the primary plane—document previews and readable prose in **Resources**, open time blocks in **Calendar**, message bodies in **Mail**—while locking global navigation landmarks (`Resources`, `Calendar`, `Mail`) in stable positions.
- **Calm, Architectural, Monochrome at Rest:** High-contrast neutrals and crisp `1px` hairlines carry the structure. Zero decorative gradients, zero glowing orbs, zero tinted logo pills, zero gray helper subtitles, and zero colored status dots.

---

## 2. Semantic Palette & 85 / 12 / 3 Color Discipline

### The 85 / 12 / 3 Ratio
- **85% Canvas & Paper:** Flat architectural tile canvas and pure paper cards (`#F5F5F7` + `#FFFFFF` in Light; `#000000` + `#161617` + `#1D1D1F` in Dark), with zero radial ambient halos.
- **12% Ink:** High-contrast typography, neutral icons, active monochrome controls (`.js-btn-ink`), and `1.5px` editorial rules (`var(--rule-ink)`).
- **3% Action Blue:** Exclusively reserved for the single primary CTA per surface, active links, and primary selection indicators (`--accent`). Never use action blue for browser focus outlines or decorative badges.

### Light Mode Tokens (`:root`)
| Role | CSS Variable | Value | Usage |
| :--- | :--- | :--- | :--- |
| Canvas / Tile | `--bg`, `--surface-alt` | `#F5F5F7` | App canvas, recessed panels, inset chips |
| Pure Paper | `--surface` | `#FFFFFF` | Cards, editor sheets, tables, opaque modals |
| Surface Hover | `--surface-hover` | `#E8E8ED` | Ghost button and row hover fill |
| Ink | `--fg`, `--rule-ink` | `#1D1D1F` | Primary text, headings, neutral icons, rules |
| Muted Metadata | `--muted` | `#5E5E63` | Dates, timestamps, file sizes (WCAG AA `>= 5.8:1`) |
| Hairline | `--line`, `--hairline` | `#D2D2D7` | Primary `1px` structural borders & dividers |
| Strong Hairline | `--line-strong`, `--hairline-strong` | `#B0B0B8` | Focused input edge, high-contrast hairline |
| Action Blue | `--accent` / `--accent-hover` | `#0066CC` / `#0052A3` | Primary CTA, links (`--accent-fg: #FFFFFF`) |
| Action Tint | `--accent-tint` | `rgba(0, 102, 204, 0.10)` | Subtle active highlight wash |
| Neutral Focus Edge | `--focus-ring-edge` | `#6E6E73` | Keyboard `:focus-visible` ring (non-inputs) |
| Toggle Track (Off) | `--toggle-track-off` | `#6C6C72` | Unchecked switch track (WCAG 1.4.11 `>= 3:1` on canvas) |
| Semantic Status | `--ok` / `--warn` / `--danger` / `--violet` | `#0B6E4B` / `#9A4E00` / `#BE0012` / `#5C3BE0` | Category coding & exception states (`10–12%` tints) |
| Glass Chrome / Sheet | `--glass-chrome` / `--glass-surface` / `--glass-sheet` | `rgba(245,245,247,0.90)` / `rgba(255,255,255,0.96)` / `rgba(255,255,255,0.985)` | Translucent floating bars & popovers (`blur <= 16px`) |
| Scrims | `--glass-scrim` / `--sheet-scrim` | `rgba(29,29,31,0.24)` / `rgba(29,29,31,0.12)` | Modal & drawer backdrops |

### Dark Mode Tokens (`:root[data-theme="dark"]`)
| Role | CSS Variable | Value | Usage |
| :--- | :--- | :--- | :--- |
| Canvas | `--bg` | `#000000` | Deep architectural dark stage |
| Primary Surface | `--surface` | `#161617` | Cards, sheets, tables, modals |
| Secondary Surface | `--surface-alt` | `#1D1D1F` | Recessed bars, inset blocks, subtle chips |
| Surface Hover | `--surface-hover` | `#28282B` | Ghost button and row hover fill |
| Inverse Ink | `--fg`, `--rule-ink` | `#F5F5F7` | Primary text, headings, neutral icons |
| Muted Metadata | `--muted` | `#98989F` | Dates, timestamps, file sizes (WCAG AA `>= 5.9:1`) |
| Hairline | `--line`, `--hairline` | `#2C2C2E` | Primary `1px` borders & list dividers |
| Strong Hairline | `--line-strong`, `--hairline-strong` | `#424245` | Focused input edge, high-contrast hairline |
| Action Blue | `--accent` / `--accent-hover` | `#2997FF` / `#47A8FF` | Primary CTA (`--accent-fg: #000000`) |
| Action Tint | `--accent-tint` | `rgba(41, 151, 255, 0.15)` | Active highlight wash |
| Neutral Focus Edge | `--focus-ring-edge` | `#8E8E93` | Keyboard `:focus-visible` ring (non-inputs) |
| Toggle Track (Off) | `--toggle-track-off` | `#8E8E93` | Unchecked switch track (WCAG 1.4.11 `>= 3:1` on surface) |
| Semantic Status | `--ok` / `--warn` / `--danger` / `--violet` | `#30D158` / `#FF9F0A` / `#FF453A` / `#A78BFA` | Category coding & exception states (`14–15%` tints) |
| Glass Chrome / Scrim | `--glass-chrome` / `--glass-scrim` | `rgba(22,22,23,0.88)` / `rgba(0,0,0,0.62)` | Dark translucent chrome & modal backdrop |

### Calibrated Elevation & Theme-Safety
- Use semantic variables exclusively (`var(--surface)`, `var(--fg)`, `var(--accent)`). Never hardcode `bg-white`, `#FFFFFF`, or `#1D1D1F` inside components, diagrams, or previews.
- Rely on calibrated shadow tokens (`--shadow-card`, `--shadow-pill-active`, `--shadow-capsule`, `--shadow-popover`, `--shadow-modal`, `--shadow-accent-btn`). Never stack Tailwind `shadow-lg`/`shadow-xl` over glass popovers, and never apply a second `backdrop-filter` on opaque modal cards sitting above a blurred scrim.

---

## 3. Typography System

```css
--font-display: "SF Pro Display", -apple-system, BlinkMacSystemFont, system-ui, sans-serif;
--font-sans:    "SF Pro Text", -apple-system, BlinkMacSystemFont, system-ui, sans-serif;
--font-mono:    ui-monospace, "SF Mono", Menlo, monospace;
```

- **Display (`--font-display`):** `font-weight: 600`; tight H1 tracking `-0.035em`; crisp H1 / H2 / H3 hierarchy with `first:mt-0`.
- **Body & Prose (`--font-sans`):** `16px` base UI text; `16.5px` reading prose with `line-height: 1.72` and centered/bounded reading measure of `max-w-[68ch]`.
- **Monospace (`--font-mono`):** Reserved strictly for genuine code snippets, structured kickers, coordinates, and technical counters in full ink (`var(--fg)`).
- **`tabular-nums` Everywhere Numeric:** Mandatory on all counters, timestamps, calendar day numbers, durations, spreadsheet cells, attachment counts, and badge numbers to eliminate horizontal jitter.
- **Legibility Floor:** Avoid micro-labels smaller than `11.5px`. Never substitute file paths or byte counts for recognizable content previews.

---

## 4. Geometry, Anti-Bloat & Optical Craft

### Concentric Border Radii
Every nested rounded surface inside a padded container (`padding <= 24px`) must satisfy:

```text
outerRadius = innerRadius + padding [+ borderWidth]
```

- Never assign `innerRadius >= outerRadius` (causes pinched or bloated hover corners).
- Standard chains: `rounded-[20px] p-2` -> `rounded-xl` (`12px`) -> `p-2` -> `rounded-sm` (`4px`); `rounded-[22px] p-2` -> `rounded-[14px] p-1.5` -> `rounded-lg` (`8px`); or pill-in-pill (`rounded-full` inside `rounded-full`). Base editorial cards start at `12px–16px`.
- In Tailwind v4 components, store default radius in a dedicated constant separate from variant classes so caller overrides are never defeated by utility cascade order.

### Single-Contour & Zero Box-in-Box Discipline
- **Max 1 visible border per logical unit.** Inside a card, sheet, or modal, separate sections with tonal contrast (`bg-[var(--surface-alt)]`) or `1px` hairlines (`divide-y divide-[var(--line)]`, `border-t`)—never nest bordered cards inside bordered cards.
- **Never stack CSS `border` + `box-shadow` ring.** Pick one crisp edge, and keep custom surface rules inside `@layer components` so Tailwind utilities override cleanly.
- **Edge-to-Edge Readers & Hairline Grids:** Open document viewers sit flush beneath the top bar without redundant floating outer shells. Dense monthly calendars and lists use `gap-px bg-[var(--hairline)]` or `divide-y` instead of dozens of individually bordered/shadowed mini-cards.

### Borderless Ghost Secondary Toolbars
- Utility actions in top bars, document toolbars, calendar headers, and mail headers use borderless ghost styling: `border-transparent bg-transparent hover:bg-[var(--surface-hover)]/80`.
- Enforce uniform heights (`h-8` top bar / `h-7` sub-bar; square `h-8 w-8` / `h-7 w-7` icon buttons) separated by slim `h-3.5 w-px bg-[var(--line)]` dividers.
- Render static active titles as plain editorial text (`/` breadcrumb separator), never inside button-like bordered boxes. Hide clean "Save" pills when `!dirty && !saving`. Never stack two segmented controls vertically or make a sub-tab bar larger than the primary navigation bar.

### Crisp Media Inset Outlines & Optical Alignment
- **Media Outlines, Zero Muddy Vignettes:** Give thumbnails, diagrams, and previews a crisp neutral inset outline: `outline outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10` (remove competing outer `border`). Never darken media with heavy inset gradients.
- **Optical Padding:** Reduce padding by `2px` on the icon side (`ps-2.5 pe-3.5` for leading icons, `ps-3 pe-2` for trailing icons). Nudge right-pointing Play triangles `translate-x-[1px]`.
- **Constant Left Rail & Zero Ghost-Width Theft:** Use fixed-width leading icon slots so titles align along one vertical axis. Never leave `opacity-0` hover actions occupying permanent horizontal layout width—overlay them (`absolute right-2`) with keyboard parity (`focus-visible:opacity-100` / `group-focus-within:opacity-100`).
- **Scroll Containment & Portals:** Apply `overscroll-contain` on every scrollable modal, drawer, popover, and list. Render floating dropdowns and date pickers via `createPortal(..., document.body)` with viewport-clamped `position: fixed`.

---

## 5. Calibrated Motion Signature

### Timing Curves (`src/styles/tokens.css` & `src/lib/motion.ts`)
- **Primary Deceleration (`--ease-out`, `EASE_OUT`):** `cubic-bezier(0.22, 0.61, 0.36, 1)` — calm Apple deceleration with **zero bounce** and **zero elastic overshoot**.
- **Conversation / Thread S-Curve (`--ease-chat`, `CHAT_EASE`):** `cubic-bezier(0.25, 0.1, 0.25, 1)` — soft-start, soft-land curve for mail replies and thread entries.
- **Symmetric Ease (`--ease-in-out`):** `cubic-bezier(0.45, 0, 0.55, 1)`.

### Exact Calibrated Durations
| Moment | Token / Class | Duration | Transform / Behavior |
| :--- | :--- | :--- | :--- |
| Tactile press | `--dur-press`, `.js-press`, `TAP_SPRING` | `150ms` (`150–160ms`) | `scale(0.96)` chips/buttons; `scale(0.985–0.992)` list rows |
| Hover / border / fill | `--dur-fast` | `190ms` (`160–220ms`) | Background, border, and ink shift only (no row wobble) |
| Origin popover / menu | `POPOVER_VARIANTS` | `220ms` in / `180ms` out | `scale(0.96 -> 1)` + `opacity`, origin matched to trigger |
| Modal / overlay exit | `TWEEN_DRAWER_EXIT`, `DIALOG_VARIANTS`, `SCRIM_VARIANTS` | `140–220ms` (`<= 220ms`) | Exits are always strictly `<= 220ms` and brisker than entrances |
| Drawers & accordions | `CollapsibleRegion`, `.js-grid-expand` | `200–220ms` in / `160ms` out (`180ms` unmount) | Compositor-only `opacity` + `translate3d(0, -4px, 0)` reveal (zero `grid-template-rows` animation) |
| Views, tabs & cards | `.js-view-glide`, `.js-tab-glide`, `PANEL_VARIANTS` | `380–500ms` (`300–320ms` tab glide) | Directional `translate3d` glide + `opacity` (CSS `@keyframes` rest at `transform: none`; Motion v12 variants omit `transitionEnd`) |
| Capped list stagger | `STAGGER_CONTAINER`, `staggerDelay()`, `.js-mail-list-enter` | `<= 45ms` / item | **Capped at 6–8 items** (`<= 360ms` total) so lists never feel sluggish |

---

## 6. Mandatory Primitive Map (Reuse First)

Never ship raw `{open && <div />}` pop-ins, native form dropdowns, or ad-hoc motion wrappers. Map every UI pattern to Folio's shared primitives:

| UI Pattern | Required Primitive / Class | Key Mechanics |
| :--- | :--- | :--- |
| **Top tabs & segmented filters** | `SlidingSegmentedControl` | Smooth sliding indicator pill (`.js-sliding-pill-animated`), zero `layoutId`, full arrow-key support |
| **Tab / view transitions** | `AnimatedTabPanel` | Directional `.js-tab-glide` / `.js-view-glide`, interruptible CSS keyframes, `transform: none` at rest |
| **Expand / collapse sections** | `CollapsibleRegion` | `.js-grid-expand` (compositor-only `opacity` + `translate3d` + `visibility`, `200ms`/`220ms` in, `160ms` out, `180ms` unmount, `display: none` when closed), automatic `aria-hidden` + `inert` |
| **Dropdown selectors** | `AppSelect` | Replaces ALL native `<select>`; portaled to `document.body`, rotating chevron (`220ms`), `220ms` in / `180ms` out |
| **Date selectors** | `DatePickerPopover` | Replaces ALL `<input type="date">`; portaled popover, fixed 6-row 42-cell grid (`0 px` height jump), horizontal month glide |
| **Modals & dialogs** | `ModalShell` | `role="dialog" aria-modal="true"`, `max-h-[88vh] flex flex-col`, `overscroll-contain` body, pinned footer, `SCRIM_VARIANTS` + `DIALOG_VARIANTS`, smooth GPU exit before unmount |
| **Tactile & micro feedback** | `.js-press`, `.js-btn-primary`, `.js-btn-ink`, `.js-copy-pop`, `.js-star-pop`, `.js-strikethrough-line` | `150ms` press compression, subtle scale pop on copy/star, left-to-right `::after` `scaleX` completion strike |

---

## 7. WKWebView & 120Hz Stability Guardrails

- **Composite-Only Properties:** Animate **only** `transform` (`translate3d`, `scale`, `rotate`), `opacity`, or `clip-path`. Never animate `width`, `font-size`, `margin`, `box-shadow`, `grid-template-rows`, or `height: "auto"`.
- **Forbidden Motion Patterns:**
  - **ZERO `layoutId`** — causes blocked clicks, geometry thrashing, and dropped frames in WKWebView and 120Hz displays.
  - **ZERO `AnimatePresence mode="wait"`** — stalls rapid user tab/view switching.
  - **ZERO `height: "auto"`** — replace with `CollapsibleRegion` (compositor-only `opacity` + `translate3d`, zero `grid-template-rows` animation).
- **Motion v12 Exit Transform Safety:** In Motion v12 (`motion-dom`), do **not** put `transitionEnd: { transform: "none" }` on resting `animate` states — it sets `latestValues.transform = "none"` and suppresses `buildTransform()` during `exit`, killing exit `scale`/`y`/`x` animations. Use `transform: none` only at the end of CSS `@keyframes` (`.js-view-glide`, `.js-tab-glide`).
- **Zero Scrollbar Shift:** Set `overflow-y: scroll` + `overscroll-behavior: contain` on main page scrollers (`.js-scroll-page`) and `overflow-x: clip` on `html, body` so scrollbar presence never shifts layout horizontally (`CLS = 0`).
- **Virtualization & Layer Hygiene:** Apply `content-visibility: auto`, `contain: layout paint style`, and `contain-intrinsic-size` on dense repeating items (`.js-thumb-card`, `.js-mail-row`). Keep `backdrop-filter` blur `<= 16px`.
- **Zero Hover Wobble & Zero Reveal Theater:** Never translate list rows horizontally on hover; never split frequent tab or message switches into blocking word-by-word cascades.

---

## 8. Accessibility & Pointer Hygiene

1. **Reduced Motion (`@media (prefers-reduced-motion: reduce)`):** Disable keyframe animations, micro-scale compressions, and glides; replace with calm `150ms ease` opacity/color fades. Add `motion-reduce:transition-none`, `motion-reduce:animate-none`, and `motion-reduce:transform-none` on animated Tailwind glyphs, and check `prefersReducedMotion()` / `scrollBehavior()` in JS motion logic.
2. **Reduced Transparency (`@media (prefers-reduced-transparency: reduce)`):** Disable `backdrop-filter` / `-webkit-backdrop-filter` and promote translucent chrome/popovers to opaque `var(--surface)` (scrims to `rgba(0, 0, 0, 0.5)`).
3. **Increased Contrast (`@media (prefers-contrast: more)`):** Elevate `--hairline` to `var(--line-strong)` in both Light and Dark themes.
4. **Hover Media Scoping (`@media (hover: hover)`):** Gate hover-only transforms and lifts behind `@media (hover: hover)` (and `(pointer: fine)` where appropriate) so touch/trackpad interactions never stick.
5. **Focus & Touch Cleanliness:** Apply `-webkit-tap-highlight-color: transparent` to custom interactive controls, add `border: 1px solid transparent` on shadow-only surfaces for `forced-colors`, enforce flat border-only focus on text inputs (`.js-field`) with zero blue outer glow, and use neutral `var(--focus-ring-edge)` for `:focus-visible`.

---

## 9. Pre-Ship Quick Check

| Dimension | Pass Criteria |
| :--- | :--- |
| **Palette & Contrast** | 85/12/3 Light & Dark tokens only; zero hardcoded `bg-white`/`#1D1D1F`; WCAG AA verified |
| **Geometry** | Concentric radii (`outer = inner + padding + border`); max 1 contour/unit; borderless ghost secondary toolbars |
| **Typography** | SF Pro Display/Text (`-0.035em` H1, `16px` base, `68ch` prose), `tabular-nums` on every number |
| **Primitives** | Uses `SlidingSegmentedControl`, `AnimatedTabPanel`, `CollapsibleRegion`, `AppSelect`, `DatePickerPopover`, `ModalShell` |
| **Motion & 120Hz** | `cubic-bezier(0.22, 0.61, 0.36, 1)`, smooth GPU exits strictly `<= 220ms`, capped `<= 45ms` stagger, zero `layoutId` / `mode="wait"` / `height: "auto"`, never use `transitionEnd: { transform: "none" }` on Motion v12 `animate`, `overflow-y: scroll` |
| **Accessibility & Laws** | Full `prefers-reduced-motion`, `prefers-reduced-transparency`, `prefers-contrast: more`, `@media (hover: hover)`, neutral focus rings, and conformance with `.agents/rules/design-laws-and-heuristics.md` |
