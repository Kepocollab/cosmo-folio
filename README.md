# Folio (CosmoFolio)

A local-first student and community workspace built for **Cosmo Hacks 2026** (*Tech for Student & Community Life*, **College / University Division**).

**Live Demo:** https://cosmo-folio-three.vercel.app · **Repository:** https://github.com/Kepocollab/cosmo-folio

Students and campus organizers spend too much energy jumping between disconnected tabs—a folder for PDFs and notes, a calendar for deadlines and shifts, and an inbox where dates and attachments get buried. **Folio** brings those daily workflows into **three calm, linked views**—**Resources**, **Calendar**, and **Mail**—with instant cross-tab bridges and zero login friction.

## Core Features

### Resources
- **Visual library with Grid and List views** for Markdown notes, PDF-style handouts, slide decks, spreadsheets, and SVG diagrams.
- **Built-in readers and live editing:** Distraction-free reader overlay with a live Markdown editor, slide deck viewer, and spreadsheet viewer.
- **Direct file import:** Drag and drop local files onto the workspace to add them directly to the active folder (or `Imported`).
- **Fast organization:** Filter by section, folder, favorites, sort order, and deferred search, with linked calendar events surfaced right inside the reader.

### Calendar
- **Three views:** Fixed 6-row × 7-column (**42-cell**) **Month** grid (`0 px` vertical jump when paging months), overlap-aware **Week** timeline, and scannable **Agenda** list.
- **Direct manipulation:** Drag events across days in Month view, or drag-move and resize timed events in **15-minute** snap increments in Week view.
- **RFC 5545 `.ics` interoperability:** Import and export standard `.ics` calendar files with proper text escaping, `STATUS:COMPLETED` / `done` round-tripping, and 75-octet UTF-8 line folding.
- **Custom controls & preferences:** Configurable week start and weekend visibility, day-overflow popover, and a portaled 42-cell `DatePickerPopover`.

### Mail
- **Split-pane inbox** uniting fictional Campus, Community, and Personal accounts (`@oakridge.edu`, `@oakridge-aid.org`, `@example.org`).
- **Inline collapsible replies:** Expand replies smoothly (`R`), compose with `⌘↵` to send or `Esc` to cancel, archive with `E`, star messages, and browse threaded conversations.
- **Attachment gallery & preview:** Inspect PDF, CSV/spreadsheet, slide, and image thumbnails inline or in a full preview modal.

### Cross-Tab Bridges & Workspace Shell
- **Add to Calendar / In Calendar · View:** Turn any email thread directly into a pre-filled calendar event (`sourceMailId` preserves the link back to Mail), and watch the banner transition immediately to **In Calendar · View**.
- **Save to Resources:** Send email attachments straight into Resources with one click; the card updates to **Saved · Open** so you can jump straight to it.
- **Full 3-way navigation:** Jump back from any Calendar `EventDetailModal` or `ResourceReaderOverlay` to its source email thread or linked file, export individual resources (`.md`/`.csv`/`.svg`/`.txt`) or single events (`.ics`), and navigate spreadsheet cells with `Tab`/`Shift+Tab`/`Enter` plus one-click CSV export.
- **Single contextual `+ New` CTA:** One top-bar `+ New` button adapts to the active tab (**New resource**, **New event**, or **Compose mail**) so toolbars stay calm with zero duplicate primary buttons.
- **`⌘K` Command Palette:** Search across tabs (`⌘1`–`⌘3`), resources, calendar events, and mail messages (including archived threads) from anywhere.
- **Light & Dark themes:** Disciplined **85 / 12 / 3** Apple Editorial palette (crisp paper canvas in Light, true obsidian canvas in Dark) with automatic theme switching.
- **Local-first persistence & portable JSON backup:** Every change persists to `localStorage` under `cosmo-folio.workspace.v1` (with an in-memory fallback for Node/Vitest), plus Settings actions to export/import a `.json` workspace backup or reset demo data.

## Architecture & Engineering Craft

Folio is built with **React 19**, **TypeScript 5.8**, **Vite 6**, **Tailwind CSS v4**, **Motion 12**, and **Lucide React**.

- **Strict file-size cap:** Every `.ts`, `.tsx`, and `.css` file under `src/` stays at `<= 300` lines, enforced by `scripts/check-hygiene.py`.
- **Strict TypeScript:** Zero `any`, zero `@ts-ignore` / `@ts-nocheck`, `noUnusedLocals`, `noUnusedParameters`, and `noImplicitAny`.
- **Zero native `<select>` or `<input type="date">`:** All dropdowns and date fields use custom, keyboard-accessible portaled primitives (`AppSelect` and `DatePickerPopover`), enforced by `scripts/check-perimeters.py`.
- **`CLS = 0` layout discipline:** Fixed 6-row 42-cell calendar grids, `overflow-x: clip` on the document root, `overflow-y: scroll` main scrollers with `overscroll-behavior: contain`, and single-contour editorial borders.
- **GPU-only motion:** Animates only `transform`, `opacity`, `clip-path`, and CSS Grid `0fr <-> 1fr` (`.js-grid-expand`). Zero `layoutId`, zero `AnimatePresence mode="wait"`, and zero `height: "auto"` motion transitions. Every dismissible overlay plays a smooth exit before unmounting.
- **Accessibility & user preferences:** Neutral `:focus-visible` rings, flat `.js-field` input focus (no blue outer glow), `tabular-nums` across numeric readouts, `68ch` reading measure, and full support for `prefers-reduced-motion`, `prefers-reduced-transparency`, and `prefers-contrast: more`.

### Repository Layout

| Path | Responsibility |
| :--- | :--- |
| `src/types/` | Domain contracts for Resources, Calendar, Mail, and shell state |
| `src/data/` | Dynamically date-anchored fictional seed data for Oakridge University |
| `src/lib/` | Shared motion variants (`motion.ts`) and RFC 5545 `.ics` codec (`ics.ts`) |
| `src/store/` | Reactive local-first store (`localStorage` + Node/Vitest fallback) |
| `src/styles/` | Light/Dark tokens, glass chrome, cards, motion, and transition CSS |
| `src/components/` | Custom shared primitives plus `Resources`, `Calendar`, `Mail`, and `Layout` views |
| `scripts/` | Hygiene scanner, perimeter guard, and localhost verification tooling |

## Quick Start

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (configured for port `5178`).

## Verification

Run checks serially (recommended on 8 GB RAM machines; you may prefix Node commands with `NODE_OPTIONS="--max-old-space-size=1024"`):

```bash
# 1. File-size cap, secret/privacy hygiene, and architectural/motion perimeter checks
npm run guard

# 2. Strict TypeScript typecheck
npm run typecheck

# 3. Unit tests (RFC 5545 .ics codec, workspace store bridges, AppSelect utils, motion tokens)
npm test

# 4. Production build
npm run build

# 5. Run automated multi-viewport QA against the production dist/ build
python3 scripts/qa_verify_localhost.py
```

`npm run guard` runs `python3 scripts/check-hygiene.py && python3 scripts/check-perimeters.py`, scanning both relative paths and file contents (including `.agents/skills/*`, `vite.config.ts`, `tsconfig.json`, and `.gitignore`) for leaks and perimeter violations. `scripts/qa_verify_localhost.py` automatically serves `dist/` on an ephemeral loopback port and checks desktop (`1440×900`), laptop (`1280×800`), and mobile (`420×844`) viewports in both Light and Dark themes (`>= 24px` target floor with zero exemptions, `CLS = 0`, smooth mid-exit transforms, and separated cold-load vs. interactive long-task reporting).

For design tokens and component standards, see [DESIGN.md](DESIGN.md) and [.agents/skills/apple-editorial-da/SKILL.md](.agents/skills/apple-editorial-da/SKILL.md).

## AI Tool Usage Disclosure

In accordance with **Cosmo Hacks 2026** guidelines, AI coding assistants were used during development for:

- **Scaffolding and code generation** across modular React/TypeScript components, stylesheets, and unit tests.
- **Automated QA and guardrail scripting** (such as Python hygiene/perimeter checks and browser verification scripts).
- **Documentation drafting and visual/motion audit reviews** against the project's design system and accessibility rules.

All architectural constraints (3-tab scope, local-first storage, custom primitives, `<= 300` lines/file cap), design standards (`DESIGN.md`), code review decisions, and verification gates (`guard`, `typecheck`, `test`, `build`, and visual QA) were explicitly specified, reviewed, and enforced through automated repository checks.

## Fictional Demo Data & License

All sample accounts, courses, emails, attachments, and community events—including **Oakridge University**, `alex.chen@oakridge.edu`, `volunteers@oakridge-aid.org`, and `alex@example.org`—are **100% fictional** and anchored dynamically to the current date so the workspace always opens with active, ready-to-explore content. No backend server, tracking, or external login is required.

Released under the [MIT License](https://opensource.org/licenses/MIT).
