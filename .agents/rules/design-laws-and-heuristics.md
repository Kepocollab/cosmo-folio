---
trigger: always_on
---

# Folio Design Laws, UX Heuristics & Automated Enforcement

Normative laws governing every surface, interaction, token, and motion choice in **Folio (CosmoFolio)**. Paired with `DESIGN.md`, `.agents/rules/craft-and-vetoes.md`, and `.agents/skills/apple-editorial-da/SKILL.md`.

> **North Star — Recognize Before Reading:** Put the user's real content on the primary plane (readable pages in **Resources**, open time blocks in **Calendar**, message bodies in **Mail**), lock global landmarks (`Resources`, `Calendar`, `Mail`) in stable positions, and let every gesture answer on the very next frame.

---

## 1. HCI & Cognitive Laws

### Fitts's Law (Target Size & Spatial Stability)
- **Physical Hit-Target Floor:** Every visible interactive target MUST measure **`>= 24px`** in width and height on every viewport (`420px`, `1280px`, `1440px`), with **`>= 28–32px`** standard (`h-7`/`w-7` compact sub-bars; `h-8`/`w-8` primary toolbars and modal headers).
- **Locked Top Bar:** Global navigation tabs (`Resources`, `Calendar`, `Mail`) stay fixed on a stable axis regardless of changing local titles, counters, or contextual button widths.
- **Zero Hover Ghost-Width Shift:** Never leave `opacity-0` hover actions occupying permanent horizontal layout width. Overlay hover-revealed controls (`absolute right-2`) with full keyboard parity (`focus-visible:opacity-100`, `group-focus-within:opacity-100`).

### Hick's Law (Decision Load & Choice Economy)
- **Strictly 3 Top-Level Tabs:** `Resources`, `Calendar`, and `Mail` only — zero Home, Bot, or AI Dock tabs.
- **Single Primary CTA Per Surface:** At most **one** `--accent` primary button per header or modal. Secondary toolbar actions render as borderless ghost buttons separated by `1px` hairlines.
- **Single Navigation Bar:** Never stack two segmented controls vertically or render a sub-bar larger than the primary tab bar.
- **Hide No-Op Controls:** Omit clean `Save` buttons when `!dirty && !saving`, and never duplicate an action (e.g., `Delete`, `Copy`, `New`) in two places on the same surface.

### Jakob's Law (Familiar Mental Models & Keyboard Grammar)
- Preserve standard shortcuts: `⌘K` / `Ctrl+K` Command Palette, `⌘1`–`⌘3` tab switching, `R` to reply, `⌘↵` to send, `E` to archive.
- **Layered `Escape` Dismissal:** `Escape` closes only the topmost layer (open popover/menu → modal/reader overlay → active inline composer or local selection).
- **Roving Focus:** Arrow keys navigate segmented controls (`SlidingSegmentedControl`), custom dropdown menus (`AppSelect`), calendar grids, and command palette results predictably.

### Miller's Law & Hard `<= 4` Text Elements Per Zone
- **Hard `<= 4` Text Elements Per Short Zone:** Any compact card, list row, settings row, or header strip holds at most four distinct text elements (often two suffice). Never truncate long-form reading prose or spreadsheet cells.
- **One Quiet Metadata Line:** Collapse stacked pills or badges into a single quiet dot-separated metadata line (`Folder · Kind`).
- **Zero Subtitle Walls:** Omit gray descriptive helper subtitles in settings, modals, and headers whenever the label and control are self-explanatory. Reserve helper prose strictly for genuine errors, help, or irreversible consent consequences.

### Doherty Threshold (`<= 400ms` Perceived Latency)
- **Optimistic Local-First State:** Every mutation writes immediately to the reactive workspace store and persists to `localStorage` (`cosmo-folio.workspace.v1`) with zero network round-trips or loading flashes.
- **Non-Blocking Transitions:** Use deferred search filtering and `React.lazy` tab/secondary-view code-splitting without blocking full-screen spinners.

### Postel's Law (Be Liberal in What You Accept, Strict in What You Emit)
- **Forgiving Ingestion:** CSV, RFC 5545 `.ics` (folded lines, CRLF/LF, optional fields, escaping), and workspace `.json` backup importers parse real-world variations gracefully.
- **Strict Validation & Emission:** Validate emails, dates, and backup schemas strictly before committing; emit spec-compliant `.ics`/`.csv`/`.json`; enforce a zero-XSS sink ban (`0` `dangerouslySetInnerHTML`, `innerHTML`, `eval(`, `new Function`, `javascript:`).
- **Undoable Destructive Actions:** Deleting resources, calendar events, or mail threads surfaces a non-blocking undo action via the live toast container so accidental clicks stay recoverable.

---

## 2. Gestalt & Geometry Laws

### Proximity & 4px / 8pt Spacing Grid
- Build layouts on the **`4 / 8 / 12 / 16 / 24 / 32 / 48px`** rhythm.
- **Intra-Group < Inter-Group:** Keep sibling items within one control group tight (`4–8px`) and give distinct functional groups **`>= 12–16px`** clear separation.
- Maintain balanced visual columns with zero `> 30%` dead empty voids or awkward orphan tiles across `1440×900`, `1280×800`, and `420×844`.

### Common Region & Single-Contour (Zero Box-in-Box)
- **Maximum 1 Visible Border Per Logical Unit:** Never nest bordered cards inside bordered cards. Separate inner regions using tonal surface contrast (`--surface-alt`), `1px` `divide-y` hairlines, or `gap-px bg-[var(--hairline)]` grids.
- **Never Stack `border` + `box-shadow` Ring:** Choose one crisp contour per surface.
- **Zero-Shift Calendar Geometry:** Both the Month view and `DatePickerPopover` always render a fixed **6-row × 7-column (42-cell)** grid (`0 px` vertical jump when paging months).

### Concentric Border Radii
- Every nested rounded surface obeys:
  ```text
  R_outer = R_inner + padding + border
  ```
- Favor organic editorial softness (`20px` floating shell → `8px` pad → `12px` card; `12px–16px` base cards; pill-in-pill `9999px`) — never rigid sharp boxy shells or pinched corners where `R_inner >= R_outer`.

### Law of Prägnanz & Anti-Slop Removal Test
- When an interface feels dense, **remove** a navigation layer, duplicated button, or extraneous text before shrinking margins or font sizes.
- **Zero-Slop Ban List:**
  - **Zero** colored status dots (`●`) beside accounts, folders, labels, or pills.
  - **Zero** `"AI Mode"`, `"AI Live"`, or sparkle (`✨`) chrome.
  - **Zero** stock icons dressed up as brand logos — render the bespoke monochrome `FolioMark` silhouette cleanly at `16px` and `32px` without tinted pills.
  - **Zero** decorative hue gradients, ambient glows, gradient text, emoji UI labels, exclamation-mark microcopy, or fake hover lifts on non-clickable cards.

---

## 3. Typography, Color & Accessibility Laws

### Optical Alignment & Typographic Craft
- **Icon-Side Optical Padding (`-2px`):** Trim padding by `2px` on the icon side of icon+label buttons (`ps-2.5 pe-3.5` leading; `ps-3 pe-2` trailing).
- **Constant Left Rail:** Reserve fixed-width leading icon slots so titles in lists, filters, and menus align on one crisp vertical axis.
- **Numeric Stability (`tabular-nums`):** Apply `tabular-nums` to every counter, timestamp, date, duration, spreadsheet cell, and calendar day number.
- **Readable Editorial Scale:** Sentence-case UI labels; long-form prose capped at **`max-w-[68ch]`** with **`line-height: 1.72`** (`16.5px`); micro-text hard floor **`>= 11.5px`**; apply negative tracking (`-0.035em` H1, `-0.02em` H2) **only** to large display headings.

### Neutral Monochrome Ramp + Single Functional Accent (85 / 12 / 3)
- **85% Canvas & Paper:** Light `#F5F5F7` / `#FFFFFF`; Dark `#000000` / `#161617` / `#1D1D1F`.
- **12% Ink:** Light `#1D1D1F` (`--muted: #5E5E63`, `--line: #D2D2D7`); Dark `#F5F5F7` (`--muted: #98989F`, `--line: #2C2C2E`).
- **3% Functional Accent:** Single action blue (`#0066CC` Light / `#2997FF` Dark) reserved for primary CTAs, links, and active selections. Semantic category inks (`--ok`, `--warn`, `--danger`, `--violet: #5C3BE0` Light / `#A78BFA` Dark) use semantic CSS tokens exclusively — zero hardcoded colors in components or diagrams. Frame media with crisp `1px` inset outlines (`outline-1 -outline-offset-1`), never dark vignettes.

### WCAG 2.1 AA & Structural Accessibility
- **Contrast (SC 1.4.3 & 1.4.11):** Maintain **`>= 4.5:1`** for normal text and **`>= 3:1`** for non-text UI components — including off-state switch tracks (`--toggle-track-off: #6C6C72` Light / `#8E8E93` Dark), borders, and icons — in both Light and Dark themes.
- **Neutral Graphite `:focus-visible`:** Render `2px solid var(--focus-ring-edge)` (`#6E6E73` / `#8E8E93`) on interactive buttons, tabs, and links; strictly zero `outline: auto` or blue focus rings. Keep `.js-field` text inputs flat (`border-color` only, `box-shadow: none`).
- **Landmarks & Live Regions:** Render strictly **ONE `<main>`** landmark per document, and mount a **persistent `aria-live="polite"`** toast container so screen readers announce status updates without losing focus.
- **Scroll, Portal & Media Hygiene:** Apply `overscroll-contain` on every scrollable modal, drawer, popover, and list (`overflow-y: scroll` on `.js-scroll-page`, `overflow-x: clip` on `html, body` for `CLS = 0`). Portal and viewport-clamp all floating menus (`AppSelect`, `DatePickerPopover`; `0` native `<select>` / `<input type="date">`). Support `@media (prefers-contrast: more)`, `@media (prefers-reduced-transparency: reduce)`, `@media (hover: hover)`, `forced-colors` (`border: 1px solid transparent` on shadow-only surfaces), and `@media print` light-paper output.

---

## 4. 120Hz Physics & Continuity Motion Laws

- **Composite-Only GPU Budget (`<= 8.33ms` @ 120Hz):** Animate **only** `transform` (`translate3d`, `scale`, `rotate`), `opacity`, `clip-path`, and compositor-only `opacity` + `translate3d` reveal (`.js-grid-expand`, zero `grid-template-rows` animation). Strictly **zero** `layoutId`, **zero** `AnimatePresence mode="wait"`, **zero** `height: "auto"` motion props, **zero** `box-shadow` transitions, **zero** horizontal hover list wobble, and **zero** idle looping pulses.
- **Single Damped Signature:** Govern UI motion with **`cubic-bezier(0.22, 0.61, 0.36, 1)`** (`--ease-out`, `EASE_OUT` — zero bounce or elastic overshoot); use `cubic-bezier(0.25, 0.1, 0.25, 1)` (`CHAT_EASE`) for calm message thread reveals.
- **Calibrated Timing Envelope:**
  - Tactile press: **`150–160ms`** (`scale(0.96)` buttons, `scale(0.985–0.992)` rows).
  - Popovers & menus: **`180–220ms`** entrance, origin-anchored to trigger.
  - **Exits strictly `<= 220ms`** (`140–220ms`): every dismissible overlay (`×`, `Esc`, outside click, accordion close, toast dismiss) plays a smooth GPU exit before unmounting — never a raw `{open && <div />}` pop-out.
  - Capped list stagger: `<= 45ms` per item, capped at `6–8` items (`<= 360ms` total).
- **Direct Manipulation Continuity:** Reverse gestures interrupt seamlessly from the current frame. Drag/resize interactions bind pointer, handle, and state to the same frame sample with zero smoothing lag and guaranteed `window` `pointerup`/`blur` cleanup.
- **Motion v12 (`motion-dom`) Rule:** NEVER attach `transitionEnd: { transform: "none" }` to resting Motion `animate` states — it writes `latestValues.transform = "none"` and suppresses `buildTransform()` during `exit`. Use `transform: none` exclusively at the end of CSS `@keyframes`.
- **Full `prefers-reduced-motion` Parity:** `@media (prefers-reduced-motion: reduce)` and `prefersReducedMotion()` disable glides, scales, and keyframes in favor of calm `<= 150ms` opacity/color fades while preserving state, order, and immediate responsiveness.

---

## 5. Automated Enforcement Map

| Law Category | Automated Gate | Enforced Invariants |
| :--- | :--- | :--- |
| **Primitives, Motion & Security (Postel / 120Hz / A11y)** | `scripts/check-perimeters.py` | Bans native `<select>`, `<input type="date">`, `any`, `@ts-ignore`/`@ts-nocheck`, `outline: auto`, `layoutId`, `AnimatePresence mode="wait"`, `height: "auto"` motion props, and XSS sinks (`dangerouslySetInnerHTML`, `innerHTML`, `eval(`, `new Function`, `javascript:`). |
| **Modularity, Privacy & Hygiene** | `scripts/check-hygiene.py` | Enforces `<= 300` lines/file across all `src/**/*.{ts,tsx,css}` and scans repo contents (including `.agents/`) and relative paths for secrets or private/local leaks. |
| **Layout, Contrast, Focus, Motion & E2E (Fitts / Gestalt / WCAG / 120Hz)** | `scripts/qa_verify_localhost.py` | Audits `1440×900`, `1280×800`, and `420×844` × Light/Dark × 3 tabs: `0px` horizontal overflow, `>= 24px` hit targets, `0` floating occlusion, `CLS < 0.001`, zero blue focus rings, `42`-cell `0px` month shift, GPU exit sampling, `localStorage` reload persistence, and reduced-motion parity. |
| **Data Correctness, Tokens & Keyboard Parity (Jakob / Postel)** | Vitest (`npm test`) | 19 suites / 156 tests (incl. happy-dom a11y, hooks, wiki-links & NL palette ranking) verifying `.ics` round-tripping, workspace backup validation, local-first store, link cleanup/undo & rename-safe cross-tab bridges, natural-language mail parsing, `AppSelect` keyboard utils, Calendar/Mail/Resources helpers, Markdown inline link safety, and CSS `--ease-*`/`--dur-*`/flat-focus token invariants. |
