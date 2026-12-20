---
trigger: always_on
---

# Folio Craft & Human Design Veto Gate (Non-Negotiable)

This rulebook fuses all 10 Human Design Vetoes with anti-saccade and direct-manipulation craft rules for **Folio (CosmoFolio)**.

> **Hard Enforcement Gate:** Any **single** violation below is a **critical defect**: cap review verdicts at `<= 11/15` and `<= 85/100`, block merge/ship, and fix immediately. Never award `15/15` or `>= 95/100` while any veto fails visually or functionally in Light or Dark mode.

---

## Veto 1 — Zero Floating Occlusion & Zero Horizontal Overflow (`0 px`)

- Floating chrome (popovers, dropdowns, date pickers, toasts, drawers, sticky bars) MUST NEVER overlap, dim, or clip any interactive control, input, calendar cell, or action button across **`1440×900`** (desktop), **`1280×800`** (14" laptop), and **`420×844`** (mobile), at rest or scrolled.
- **Zero horizontal overflow (`scrollWidth <= innerWidth`):** Enforce `overflow-x: clip` on `html, body` and responsive wrapping/grids on every viewport down to `420px`.
- **Top-Layer Portals:** Render `AppSelect`, `DatePickerPopover`, and context menus inside `createPortal(..., document.body)` with viewport clamping and deterministic top z-index layers above modals and sticky headers so no workspace surface can ever clip or cover them.

## Veto 2 — Visual Column Balance & Zero Orphan Tiles

- In multi-column layouts (Resources grid, Calendar views, Mail split pane), sibling columns must carry balanced visual weight with no `> 30%` dead empty void beside active content.
- Under `480px`, 4-item rows collapse cleanly to `2×2` grids and metric/filter strips wrap symmetrically without leaving awkward half-row orphan gaps.

## Veto 3 — One Intent, One Control (Zero Duplicates)

- Never place two buttons with the same purpose on one surface (e.g. duplicate `Copy`, `Delete`, `Save`, or `New` controls in both header and footer).
- Maximum **one** primary CTA (`--accent`) per surface. Secondary toolbar controls stay borderless ghost actions (`border-transparent bg-transparent`) separated by `1px` hairlines.
- Hide clean `Save` controls when `!dirty && !saving`. Never stack multiple segmented navigation bars vertically or size a sub-bar larger than the primary tab bar.

## Veto 4 — Anti-Bloat Calm Chrome, `<= 4` Texts/Zone, Zero Status Dots & Zero Helper Subtitles

- **Hard `<= 4` text elements cap per short visual zone** (card, header strip, list row, settings row) without truncating long-form document prose or data table content.
- **ZERO colored status dots/pastilles (`●`)** beside labels, folders, mail accounts, or badges.
- **ZERO unnecessary technical or explanatory helper subtitles:** If a heading, drawer, button, or control is self-explanatory, ship zero gray micro-caption beneath it. Show helper/alert copy **only** on an actual error or genuine consent consequence.
- **ZERO duplicate titles** (never repeat a title across card header and expanded receipt) and **ZERO default status noise** (omit redundant "Confirmed" pills; badge only actionable exceptions like provisional, done, or error).
- **ZERO fake "AI Mode / Live" pills**, tinted logo halos, or decorative badge walls. Collapse stacked metadata pills into a single dot-separated line (`Folder · Kind`).

## Veto 5 — Tactile Affordance Honesty, `CLS = 0` & `<= 8.33ms` 120Hz Physics

- **Affordance Truth:** Non-clickable surfaces (static document titles, read-only summary tiles, empty states) MUST NEVER hover-lift or imitate buttons.
- **Immediate Tactile Response:** Interactive controls respond on the next frame (`150ms var(--ease-out)` micro-compression `scale(0.96–0.992)` on `:active`), with hover transforms gated by `@media (hover: hover)`. Never shift list rows horizontally (`translateX`) on hover.
- **Smooth Direct Manipulation:** Calendar drag-and-drop freezes scale during drag (`0` stutter), bounds tracks cleanly without overlapping numbers/handles, and always cleans up listeners on `window` `pointerup` / `blur` + `releasePointerCapture`.
- **120Hz Performance Budget:** Maintain **`CLS = 0`** and **`<= 8.33ms`** per animation frame (`<= 16.67ms` at 60Hz):
  - Animate composite-only properties (`transform`, `opacity`, `clip-path`, or compositor-only `opacity` + `translate3d` reveal with zero `grid-template-rows` animation).
  - **ZERO `layoutId`**, **ZERO `AnimatePresence mode="wait"`**, **ZERO `height: "auto"`** in motion transitions.
  - In Motion v12 (`motion-dom`), omit `transitionEnd: { transform: "none" }` on resting `animate` states (it suppresses `buildTransform()` during `exit`). Use `transform: none` only at the end of CSS `@keyframes`.
  - Lock main page scrollers to `overflow-y: scroll` + `overscroll-behavior: contain` (`.js-scroll-page`) so scrollbar toggling causes `0 px` horizontal shift.

## Veto 6 — Local-First Persistence & Cross-Tab Continuity

- Every user action—creating, editing, favoriting, or deleting Resources; creating, moving, completing, importing, or deleting Calendar events; reading, starring, archiving, replying, or sending Mail; saving Mail attachments to Resources; drafting Calendar events from Mail; and switching Light/Dark theme—MUST survive tab switches **and** full `page.reload()` via persisted `localStorage` (`cosmo-folio.workspace.v1` + theme key).
- Cross-tab bridges carry live user data seamlessly (never resetting to stale defaults). Destructive actions provide clean undo restoration where appropriate.

## Veto 7 — Strict TypeScript, `<= 300` Lines/File, Explicit Tokens & Zero Privacy Leaks

- **File Length Ceiling:** Every file under `src/**/*.{ts,tsx,css}` MUST stay strictly **`<= 300` lines**.
- **Strict TypeScript:** **`0` `any`** (`: any`, `as any`, `<any>`), **`0` `@ts-ignore` / `@ts-nocheck`**, zero unused locals or parameters.
- **Explicit CSS Token Declarations:** Every `--ease-*`, `--dur-*`, color, and shadow custom property referenced in `src/styles/*.css` MUST be explicitly declared in `:root` (and `:root[data-theme="dark"]` for theme tokens).
- **Zero Privacy Leaks & Zero Secrets:** Never place personal names, private workspace names, local user home-directory paths, real email addresses, API keys, or secrets anywhere in code, seed data, UI, tests, or documentation. Use 100% fictional campus and community data (`@oakridge.edu`, `@oakridge-aid.org`).

## Veto 8 — Apple Editorial Craft, Dual-Theme Contrast & Accessibility Parity

- Enforce Folio's Light (`#F5F5F7` / `#FFFFFF` / `#1D1D1F` / `#0066CC`) and Dark (`#000000` / `#161617` / `#1D1D1F` / `#F5F5F7` / `#2997FF`) semantic tokens with 85/12/3 balance, concentric radii (`outer = inner + padding + border`), single contour per logical unit, crisp media inset outlines (`outline-1 -outline-offset-1`), `tabular-nums` on every number, and `max-w-[68ch]` reading prose.
- Verify **WCAG AA contrast** (`>= 4.5:1` text, `>= 3:1` UI controls & graphics) in both Light and Dark themes across `1440×900`, `1280×800`, and `420×844`.
- Ship complete `@media (prefers-reduced-motion: reduce)`, `@media (prefers-reduced-transparency: reduce)`, `@media (prefers-contrast: more)`, and `forced-colors` (`border: 1px solid transparent` on shadow-only surfaces) coverage, plus `overscroll-contain` on every scrollable container and keyboard parity (`focus-visible:opacity-100` on hover-revealed controls).

## Veto 9 — Zero Native `<select>`, Zero Native `<input type="date">` & Fixed 6-Row 42-Cell Calendar Grid

- **ZERO Native `<select>`:** Never render raw browser `<select>` anywhere in `src/`. Every dropdown uses `<AppSelect>` (portaled popover, rotating chevron, smooth `220ms` in / `180ms` out GPU motion, keyboard navigation).
- **ZERO Native `<input type="date">`:** Never render raw `<input type="date">` anywhere in `src/`. Every date input uses `<DatePickerPopover>` (portaled custom calendar, GPU open/close, horizontal month glide).
- **Fixed 6-Row × 7-Column (42-Cell) Calendar Grid:** Both the main monthly Calendar grid and `DatePickerPopover` ALWAYS render 6 fixed week rows (`42` day cells), guaranteeing **`0 px` vertical jump** when navigating between 28-, 30-, and 31-day months.
- **Zero In-Flow Expansion Shift:** Opening a popover, quick-add menu, or selector inside a grid card floats cleanly above the grid (`0.0 px` height shift; `align-items: start` prevents stretching sibling cards).

## Veto 10 — Recurring Zero-Tolerance Interaction Laws

1. **Smooth GPU Exit Animation On EVERY Dismiss (`×`, `Esc`, outside click, accordion close, toast dismiss):** NEVER hard-unmount a modal, popover, drawer, banner, or toast with raw `{open && <div />}`. Every appearing surface MUST play a calibrated GPU exit (`opacity` + subtle `scale`/`translate3d` over `140–220ms var(--ease-out)`, or compositor-only `opacity` + `translate3d` reveal for disclosures with zero `grid-template-rows` animation) before unmounting.
2. **Flat Crisp Input Focus — ZERO Blue Focus Boxes & ZERO Outer Focus Glow On Inputs:** NEVER apply browser native blue (`outline: auto`), `--accent` blue rings, or outer `box-shadow` glow around `<input>`, `<textarea>`, or field wrappers (prevents clipping inside `overflow: hidden` containers and eliminates visual noise). Text fields (`.js-field`) transition ONLY `border-color: var(--line-strong)` with `outline: none; box-shadow: none;`. Buttons, tabs, and links use calm neutral graphite `:focus-visible` (`outline: 2px solid var(--focus-ring-edge); outline-offset: 2px;`).
3. **Physical Hit Targets `>= 24 px` Everywhere:** Size interactive controls intrinsically to `>= 28–34 px` (`h-7 w-7` compact / `h-8 w-8` headers & modals; larger where touch ergonomics benefit) so real rendered hit targets remain `>= 24 px` across `420px`, `1280px`, and `1440px`.
4. **Zero Ghost-Width Theft & Local Selection Hygiene:** Overlay hover-revealed row actions (`absolute right-2`) rather than reserving invisible horizontal space. Clicking outside clears local selection; highlight only the selected item (`data-selected="true"`), never an entire parent container; commit and `blur()` single-line editable inputs on `Enter`.
5. **Clean Hairlines & Left-to-Right Completion Strike:** Replace decorative dashed dividers with crisp `1px` hairlines. Strike completed calendar tasks with a smooth left-to-right `::after` `scaleX(0 -> 1)` line (`.js-strikethrough-line`). Keep save toasts concise without redundant `"Open"` button spam.

---

## Automated Verification Contract

Before any release or wave sign-off, ALL checks must pass with `0` violations:

| Check | Command / Gate | Required Result |
| :--- | :--- | :--- |
| Hygiene & Perimeters | `npm run guard` | `<= 300` lines/file, `0` leaks, `0` native `<select>` / `<input type="date">`, `0` `any` / `layoutId` / `mode="wait"` / `outline: auto` |
| Static Types & Unit Tests | `npm run typecheck && npm test` | `0` TS errors, `100%` passing tests |
| Production Bundle | `npm run build` | Clean Vite build with `0` warnings/errors |
| Visual & Motion QA | `python3 scripts/qa_verify_localhost.py` | `CLS = 0`, `<= 8.33ms` budget, `0` occlusion, `0` overflow across `1440×900`, `1280×800`, `420×844` (Light & Dark), reload persistence verified |
