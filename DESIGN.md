---
version: alpha
name: Folio (CosmoFolio)
description: Calm Apple Editorial / Poster design system for a local-first student and community workspace uniting Resources, Calendar, and Mail.
---

# Folio (CosmoFolio) — Public Design System

## Overview

**Folio (CosmoFolio)** is a local-first productivity workspace built for **Cosmo Hacks 2026** (*Tech for Student & Community Life*). Designed around the **Apple Editorial / Poster** visual language, Folio prioritizes instant recognition, quiet architectural surfaces, and crisp 120Hz responsiveness across three integrated tabs:

1. **Resources** — Study notes, Markdown-backed handouts + local IndexedDB binary `.pdf` upload/download (no cloud sync), slide decks, spreadsheets, and architectural diagrams organized by course and community folder, with fast filtering, search, favorites, and distraction-free reading.
2. **Calendar** — Month (fixed 6-row 42-cell grid), Week (overlap-aware timed columns), and Agenda views for courses, exams, club meetings, deadlines, and community drives, with direct drag-and-drop rescheduling and full RFC 5545 `.ics` import/export.
3. **Mail** — Unified campus, community, and personal inbox with clean message reading, threaded replies, one-click **Save Attachment to Resources**, and one-click **Create Calendar Event from Mail**.

Folio adopts an **Operate + Read** posture: navigation landmarks stay locked and effortless to scan while active documents, schedules, and messages claim generous, uncluttered breathing room. All user edits persist locally in `localStorage` (`cosmo-folio.workspace.v1`) with zero login friction and zero cloud lock-in. Normative HCI, Gestalt, accessibility, and 120Hz motion laws backing these tokens are codified in `.agents/rules/design-laws-and-heuristics.md`.

## Colors

Folio enforces a disciplined **85 / 12 / 3** visual ratio in both Light and Dark modes:

- **85% Canvas & Paper:** Neutral architectural backgrounds (`#F5F5F7` canvas and `#FFFFFF` paper in Light; pure black `#000000` canvas, `#161617` primary surface, and `#1D1D1F` secondary surface in the Dark theme) with zero decorative gradients or background halos.
- **12% Ink:** Crisp primary typography, neutral icons, active monochrome pills, and `1.5px` editorial rules (`#1D1D1F` Light / `#F5F5F7` Dark).
- **3% Action Blue:** Reserved strictly for the single primary CTA per surface, active links, and primary selections (`#0066CC` Light / `#2997FF` Dark). Keyboard focus rings use neutral graphite (`#6E6E73` / `#8E8E93`), and text inputs use flat border emphasis with zero blue outer glow.

All foreground/background pairings meet or exceed **WCAG AA** (`>= 4.5:1` for text, `>= 3:1` for UI controls and graphics).

```yaml
colors:
  light:
    canvas: "#F5F5F7"
    surface: "#FFFFFF"
    surface-alt: "#F5F5F7"
    surface-hover: "#E8E8ED"
    ink: "#1D1D1F"
    muted: "#5E5E63"
    hairline: "#D2D2D7"
    hairline-strong: "#B0B0B8"
    primary: "#0066CC"
    primary-hover: "#0052A3"
    on-primary: "#FFFFFF"
    primary-tint: "rgba(0, 102, 204, 0.10)"
    focus-ring: "#6E6E73"
    toggle-track-off: "#6C6C72"
    ok: "#0B6E4B"
    warn: "#9A4E00"
    danger: "#BE0012"
    violet: "#5C3BE0"
  dark:
    canvas: "#000000"
    surface: "#161617"
    surface-alt: "#1D1D1F"
    surface-hover: "#28282B"
    ink: "#F5F5F7"
    muted: "#98989F"
    hairline: "#2C2C2E"
    hairline-strong: "#424245"
    primary: "#2997FF"
    primary-hover: "#47A8FF"
    on-primary: "#000000"
    primary-tint: "rgba(41, 151, 255, 0.15)"
    focus-ring: "#8E8E93"
    toggle-track-off: "#8E8E93"
    ok: "#30D158"
    warn: "#FF9F0A"
    danger: "#FF453A"
    violet: "#A78BFA"
```

### CSS Custom Property Mapping (`src/styles/tokens.css`)
| Semantic Token | Light (`:root`) | Dark (`:root[data-theme="dark"]`) |
| :--- | :--- | :--- |
| `--bg` / `--surface-alt` | `#F5F5F7` | `#000000` / `#1D1D1F` |
| `--surface` | `#FFFFFF` | `#161617` |
| `--surface-hover` | `#E8E8ED` | `#28282B` |
| `--fg` / `--rule-ink` | `#1D1D1F` | `#F5F5F7` |
| `--muted` | `#5E5E63` | `#98989F` |
| `--line` / `--hairline` | `#D2D2D7` | `#2C2C2E` |
| `--line-strong` / `--hairline-strong` | `#B0B0B8` | `#424245` |
| `--accent` / `--accent-hover` | `#0066CC` / `#0052A3` | `#2997FF` / `#47A8FF` |
| `--focus-ring-edge` | `#6E6E73` | `#8E8E93` |
| `--toggle-track-off` | `#6C6C72` | `#8E8E93` |
| `--violet` | `#5C3BE0` | `#A78BFA` |

## Typography

Folio uses native Apple system typography with crisp optical sizing, tight display tracking, comfortable long-form reading measures (`68ch` cap on prose columns), and mandatory `tabular-nums` on every numeric readout (dates, timestamps, calendar cells, attachment counts, grade/budget spreadsheets). UI chrome micro-labels stay `>= 11.5px` (scaled document preview thumbnails excepted).

```yaml
typography:
  display-h1:
    fontFamily: '"SF Pro Display", -apple-system, BlinkMacSystemFont, system-ui, sans-serif'
    fontSize: 28px
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: -0.035em
  heading-h2:
    fontFamily: '"SF Pro Display", -apple-system, BlinkMacSystemFont, system-ui, sans-serif'
    fontSize: 20px
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: -0.02em
  heading-h3:
    fontFamily: '"SF Pro Text", -apple-system, BlinkMacSystemFont, system-ui, sans-serif'
    fontSize: 16px
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: -0.01em
  body:
    fontFamily: '"SF Pro Text", -apple-system, BlinkMacSystemFont, system-ui, sans-serif'
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: 0em
  prose:
    fontFamily: '"SF Pro Text", -apple-system, BlinkMacSystemFont, system-ui, sans-serif'
    fontSize: 16.5px
    fontWeight: 400
    lineHeight: 1.72
    letterSpacing: 0em
  caption:
    fontFamily: '"SF Pro Text", -apple-system, BlinkMacSystemFont, system-ui, sans-serif'
    fontSize: 12px
    fontWeight: 500
    lineHeight: 1.35
    letterSpacing: 0em
  mono:
    fontFamily: 'ui-monospace, "SF Mono", Menlo, monospace'
    fontSize: 13px
    fontWeight: 500
    lineHeight: 1.45
    letterSpacing: 0em
```

## Layout

- **8pt Architectural Rhythm:** Generous clearance (`>= 12px` between distinct functional groups, tighter spacing within a single control group) and locked left rails so list titles align on one vertical axis.
- **Zero Horizontal Shift (`CLS = 0`):** Root `html, body` use `overflow-x: clip`, and main content scrollers (`.js-scroll-page`) use `overflow-y: scroll` with `overscroll-behavior: contain` so toggling content height never causes horizontal scrollbar jumps.
- **Fixed 6-Row 42-Cell Calendar Grid:** Both the full Month view and `DatePickerPopover` always render 6 rows × 7 columns (`42` cells), guaranteeing `0 px` vertical shift across months.
- **Responsive Breakpoints Verified:** Full visual parity, balanced columns, `0 px` floating occlusion, and `>= 24px` physical hit targets across desktop (`1440×900`), 14" laptop (`1280×800`), and mobile (`420×844`).
- **Single-Contour Hierarchy:** Maximum one visible `1px` border per logical unit; inner divisions rely on `divide-y`, `gap-px bg-[var(--hairline)]` grids, or tonal surface contrast (`--surface-alt`).

```yaml
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  2xl: 32px
  topbar-height: 52px
  control-sm: 28px
  control-md: 32px
```

## Elevation & Depth

Depth in Folio is restrained and functional—used solely to distinguish floating chrome (popovers, date pickers, modals, toasts) from flat editorial sheets:

- **Cards & Lists:** Subtle `1px` hairlines (`--line`) paired with near-imperceptible `--shadow-card` (`0 1px 2px rgba(29, 29, 31, 0.03)` in Light).
- **Floating Glass Chrome:** Top navigation bars and popovers may apply restrained translucency (`backdrop-filter: blur(<= 16px)`) with calibrated `--shadow-popover` / `--shadow-modal`. Opaque modal dialogs above a blurred scrim use solid `var(--surface)` with zero double-blur.
- **Crisp Media Framing:** Thumbnails and diagrams use a clean inset outline (`outline: 1px solid rgba(0, 0, 0, 0.10)` Light / `rgba(255, 255, 255, 0.10)` Dark, `outline-offset: -1px`) instead of muddy dark vignettes or heavy borders.

## Shapes

Every nested surface obeys **concentric curvature** (`outerRadius = innerRadius + padding + borderWidth`), preventing pinched corners or bloated hover highlights:

- **Editorial Cards & Sheets:** `12px–16px` (`rounded-xl` / `rounded-2xl`).
- **Dialogs & Floating Shells:** `20px` outer shell with `8px` padding enclosing `12px` inner surfaces.
- **Segmented Controls & Chips:** Pill-in-pill (`9999px`) or concentric `12px -> 8px` tracks.

```yaml
rounded:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 14px
  xl: 16px
  shell: 20px
  full: 9999px
```

## Motion & Micro-interaction

Folio's motion language is **immediate, interruptible, zero-bounce, and engineered for 120Hz displays (`<= 8.33ms` frame budget)**:

- **Calibrated Deceleration:** `cubic-bezier(0.22, 0.61, 0.36, 1)` governs views, tabs, popovers, drawers, and tactile presses; `cubic-bezier(0.25, 0.1, 0.25, 1)` provides a gentle S-curve for conversation/thread items.
- **Brisker Exits (`<= 220ms`) & Zero Hard Unmounts:** Every dismissible overlay (`×`, `Esc`, outside click, accordion close, toast dismiss) plays a smooth GPU exit strictly `<= 220ms` (`140–220ms`) before unmounting—always brisker than entrances and never an instantaneous pop-out.
- **Capped Organic Stagger:** List entrances stagger by `<= 45ms` per item, capped at `6–8` items (`<= 360ms` total) so interaction is never delayed.
- **Composite-Only Stability:** Animate only `transform`, `opacity`, and `clip-path` (compositor-only `opacity` + `translate3d` reveal, zero `grid-template-rows` animation). Strictly zero `layoutId`, zero `AnimatePresence mode="wait"`, and zero `height: "auto"` transitions. In Motion v12 (`motion-dom`), omit `transitionEnd: { transform: "none" }` on resting `animate` states (it suppresses exit transforms); apply `transform: none` only at the end of CSS `@keyframes`.

```yaml
motion:
  press:
    duration: 150ms
    timingFunction: "cubic-bezier(0.22, 0.61, 0.36, 1)"
  hover:
    duration: 190ms
    timingFunction: "cubic-bezier(0.22, 0.61, 0.36, 1)"
  popover-enter:
    duration: 220ms
    timingFunction: "cubic-bezier(0.22, 0.61, 0.36, 1)"
  popover-exit:
    duration: 180ms
    timingFunction: "cubic-bezier(0.22, 0.61, 0.36, 1)"
  modal-exit:
    duration: 220ms
    timingFunction: "cubic-bezier(0.22, 0.61, 0.36, 1)"
  drawer-exit:
    duration: 220ms
    timingFunction: "cubic-bezier(0.22, 0.61, 0.36, 1)"
  drawer:
    duration: 380ms
    timingFunction: "cubic-bezier(0.22, 0.61, 0.36, 1)"
  view-enter:
    duration: 320ms
    timingFunction: "cubic-bezier(0.22, 0.61, 0.36, 1)"
  view-exit:
    duration: 200ms
    timingFunction: "cubic-bezier(0.22, 0.61, 0.36, 1)"
  toast-enter:
    duration: 320ms
    timingFunction: "cubic-bezier(0.22, 0.61, 0.36, 1)"
  toast-exit:
    duration: 180ms
    timingFunction: "cubic-bezier(0.22, 0.61, 0.36, 1)"
  chat-message:
    duration: 380ms
    timingFunction: "cubic-bezier(0.25, 0.1, 0.25, 1)"
```

## Voice & Content Strategy

- **Calm & Direct:** Short, scannable labels (`Resources`, `Calendar`, `Mail`, `New Note`, `Save to Resources`, `Add to Calendar`) with zero marketing fluff or robotic jargon.
- **Zero Helper-Subtitle Clutter:** If a label and control already explain an action, omit gray descriptive subtitles beneath it. Reserve explanatory text strictly for actual error states or irreversible consequences.
- **`<= 4` Text Elements Per Short Zone:** Keep cards, list rows, and toolbar groups clean and effortless to scan at a glance.
- **Honest Fictional Seed Data:** Default campus and community datasets (`@oakridge.edu`, `@oakridge-aid.org`) are 100% fictional, anchored dynamically to the current date so Calendar and Mail always open live and immediately demonstrable.

## Components

Folio standardizes six reusable UI primitives across all three tabs:

- **`SlidingSegmentedControl`** — Primary tab bar (`Resources` · `Calendar` · `Mail`), Calendar view switcher (`Month` · `Week` · `Agenda`), and Mail/Resource filter bars with a composite-only `clip-path` sliding indicator pill.
- **`AnimatedTabPanel`** — Directional horizontal view and tab glides (`220ms`) with interruptible CSS animations and zero layout jump.
- **`CollapsibleRegion`** — Compositor-only `opacity` + `translate3d` reveal (`200ms`/`220ms` open, `160ms` close, `180ms` unmount delay, zero `grid-template-rows` animation) with `display: none`, `aria-hidden`, and `inert` focus protection when collapsed.
- **`AppSelect`** — Portaled custom selector replacing every native `<select>`, featuring a rotating chevron (`220ms`), rendered-width viewport clamping, keyboard navigation, and `220ms`/`180ms` GPU open/close motion.
- **`DatePickerPopover`** — Portaled custom calendar replacing every native `<input type="date">`, with a fixed 6-row 42-cell grid (`0 px` vertical shift) and horizontal month glide.
- **`ModalShell`** — Accessible `role="dialog" aria-modal="true"` container (`max-h-[88dvh]`, `overscroll-contain` scrollable body with scroll-edge cue, pinned footer, smooth scrim + card GPU exit).

```yaml
components:
  button-primary:
    backgroundColor: "{colors.light.primary}"
    textColor: "{colors.light.on-primary}"
    rounded: "{rounded.sm}"
    padding: "{spacing.md}"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.light.ink}"
    rounded: "{rounded.sm}"
    padding: "{spacing.sm}"
  editorial-card:
    backgroundColor: "{colors.light.surface}"
    borderColor: "{colors.light.hairline}"
    rounded: "{rounded.lg}"
    padding: "{spacing.lg}"
  input-field:
    backgroundColor: "{colors.light.surface}"
    borderColor: "{colors.light.hairline}"
    textColor: "{colors.light.ink}"
    rounded: "{rounded.sm}"
    padding: "{spacing.md}"
```

### Accessibility Standards
- **`prefers-reduced-motion: reduce`:** Disables keyframes, glides, and press scaling in favor of calm `150ms` opacity/color fades.
- **`prefers-reduced-transparency: reduce`:** Removes `backdrop-filter` and switches translucent chrome to opaque `var(--surface)`.
- **`prefers-contrast: more`:** Promotes `--hairline` to `--line-strong` in Light and Dark themes.
- **`@media (hover: hover)` & Keyboard Parity:** Hover transforms never stick on touch devices; hover-revealed row actions stay reachable via `focus-visible` / `focus-within`; physical hit targets stay `>= 24px` on every viewport.

## Do's and Don'ts

### Do
- Keep one primary CTA (`--accent`) per surface and render secondary toolbar actions as borderless ghost buttons.
- Use `AppSelect`, `DatePickerPopover`, `CollapsibleRegion`, and `ModalShell` so every overlay and disclosure plays a smooth GPU entrance and exit.
- Apply `tabular-nums` to all numbers, dates, times, and counters, and cap long-form reading columns at `68ch`.
- Test every feature in both Light and Dark themes at `1440×900`, `1280×800`, and `420×844`, plus after a full page reload, and verify conformance against `.agents/rules/design-laws-and-heuristics.md`.

### Don't
- Never ship native `<select>` or `<input type="date">` elements anywhere in the UI.
- Never apply blue focus boxes or outer box-shadow focus glows to text inputs (use crisp flat `border-color` transitions on `.js-field`).
- Never add colored status dots (`●`), redundant helper subtitles, stacked borders (box-in-box), or hover-lift animations on non-clickable cards.
- Never use `layoutId`, `AnimatePresence mode="wait"`, `height: "auto"` motion transitions, or hardcoded theme colors (`bg-white`, `#1D1D1F`).
