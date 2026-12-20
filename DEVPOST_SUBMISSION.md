# Cosmo Hacks 2026 — Devpost Submission

- **Project Name:** Folio (CosmoFolio)
- **Theme:** *Tech for Student & Community Life* — *"Small Problem. Real Impact."*
- **Division:** **College / University**
- **Live Demo:** https://cosmo-folio-three.vercel.app
- **Source Code:** https://github.com/Kepocollab/cosmo-folio

## Tagline

A calm, local-first workspace that unites student files, schedules, and campus email into three linked views—zero logins, zero tab sprawl.

## Inspiration

Every week as a student or community organizer involves the same quiet friction: a professor emails a midterm PDF and extra office hours; a club coordinator sends a slide deck draft; a mutual aid group shares a Saturday shift and an inventory CSV. Immediately, a single message fractures across three disconnected tools—a file folder, a calendar app, and an inbox—where links and deadlines disappear.

We built **Folio** for Cosmo Hacks 2026's *"Small Problem. Real Impact."* theme to keep those three everyday workflows calm, fast, and directly connected in one local-first interface.

## What it does

Folio focuses strictly on **three top-level tabs** so navigation never gets in the way:

1. **Resources** — A visual library with Grid and List views for Markdown notes, PDF-style handouts, slide decks, spreadsheets, and SVG diagrams. Open any item in a distraction-free reader with live Markdown editing, slide and spreadsheet viewers, linked calendar events, folder/tag/favorite filters, deferred search, and drag-and-drop local file import.
2. **Calendar** — A fixed 6-row × 7-column (**42-cell**) **Month** grid (`0 px` vertical shift when paging months), an overlap-aware **Week** view with pointer drag-to-move and **15-minute** snap resize handles, and a clean **Agenda** view. Includes RFC 5545 `.ics` import and export, week-start and weekend preferences, a day-overflow popover, and a custom 42-cell `DatePickerPopover`.
3. **Mail** — A split-pane inbox across fictional Campus, Community, and Personal accounts (`@oakridge.edu`, `@oakridge-aid.org`, `@example.org`) with threaded reading, an inline collapsible reply box (`R` to reply, `⌘↵` to send, `Esc` to cancel, `E` to archive), and an attachment gallery with inline thumbnails and modal previews.

**Cross-tab bridges** turn reading into action in one click:
- **Add to Calendar → In Calendar · View** turns an email thread into a pre-filled calendar event while preserving `sourceMailId`, and immediately updates the banner to jump back to that event.
- **Save to Resources → Saved · Open** copies an email attachment straight into your library for instant jumping.
- **Bidirectional source links & portable exports:** jump from Calendar event details or the Resource reader straight back to the source email, export individual resources/spreadsheets (`.md`/`.csv`/`.svg`) or single events (`.ics`), edit spreadsheets with `Tab`/`Shift+Tab`/`Enter` + row delete, and export/restore the full workspace as `.json` in Settings.
- **`⌘K` Command Palette** searches across tabs (`⌘1`–`⌘3`), resources, events, and mail (including archived threads), while a single contextual top-bar **`+ New`** CTA adapts to **New resource**, **New event**, or **Compose mail**.

Everything renders in a disciplined **85 / 12 / 3** Apple Editorial Light/Dark theme and persists locally in `localStorage` (`cosmo-folio.workspace.v1`)—with no backend, no account setup, and dynamically date-anchored fictional Oakridge University demo data so every calendar and inbox is alive immediately on first load.

## How we built it

- **Frontend stack & chunk splitting:** React 19, TypeScript 5.8 (strict mode), Vite 6, Tailwind CSS v4, Motion 12, and Lucide React, with `React.lazy` tab chunk splitting so initial load stays crisp and secondary views hydrate cleanly without blocking full-screen spinners.
- **Local-first state:** Custom reactive store (`src/store/workspaceStore.ts`) persisting to `localStorage` under `cosmo-folio.workspace.v1`, with an automatic in-memory fallback for Node/Vitest.
- **Interoperability:** Hand-written RFC 5545 `.ics` parser and serializer (`src/lib/ics.ts`) supporting text escaping/unescaping, 75-octet UTF-8 line folding, `STATUS:COMPLETED` (`done`) round-tripping, and category mapping.
- **Design system & codified design laws:** Public specification in `DESIGN.md`, `.agents/skills/apple-editorial-da/SKILL.md`, and `.agents/rules/design-laws-and-heuristics.md` codifying universal HCI/UX laws (Fitts's, Hick's, Jakob's, Miller's `<= 4` text elements/zone, Doherty Threshold, Postel's Law), Gestalt geometry (8pt rhythm, concentric radii, single-contour surfaces), WCAG 2.1 AA contrast (`--violet: #5C3BE0`, `--toggle-track-off: #6C6C72`), 120Hz GPU-only motion (`<= 220ms` exits), and six reusable primitives (`SlidingSegmentedControl`, `AnimatedTabPanel`, `CollapsibleRegion`, `AppSelect`, `DatePickerPopover`, and `ModalShell`).
- **Automated guardrails:**
  - `scripts/check-hygiene.py` enforces a `<= 300` line cap on every `src/` `.ts`/`.tsx`/`.css` file and scans both relative paths and file contents (including `.agents/` rules/skills, `vite.config.ts`, `tsconfig.json`, and `.gitignore`) for secrets or private data leaks, reporting all matches per file.
  - `scripts/check-perimeters.py` bans native `<select>`, native `<input type="date">`, `any`, `@ts-ignore`/`@ts-nocheck`, `outline: auto`, `layoutId`, `AnimatePresence mode="wait"`, `height: "auto"` motion props, and unsafe XSS sinks (`dangerouslySetInnerHTML`, `innerHTML`, `eval(`, `new Function`, `javascript:`) across non-test `src/` files.
  - **8 Vitest unit test suites** cover RFC 5545 `.ics` round-tripping (`src/lib/ics.test.ts`), workspace JSON backup export/restore validation (`src/lib/workspaceBackup.test.ts`), reactive store persistence & cross-tab bridges (`src/store/workspaceStore.test.ts`), `AppSelect` keyboard & option navigation (`src/components/shared/appSelectUtils.test.ts`), fixed 42-cell Calendar & overlap utilities (`src/components/Calendar/calendarUtils.test.ts`), Mail filtering & thread helpers (`src/components/Mail/mailHelpers.test.ts`), Resources filtering & parsing helpers (`src/components/Resources/resourceHelpers.test.ts`), and CSS motion/focus token invariants (`src/styles/motionTokens.test.ts`).

## Challenges we ran into

- **Zero-shift calendar geometry:** Variable 5- vs. 6-row months cause jarring vertical jumps. Standardizing both the Month grid and `DatePickerPopover` on a fixed 6-row × 7-column (42-cell) layout locked vertical stability to `0 px`.
- **Smooth Week-view direct manipulation:** Handling pointer capture, overlapping timed events, drag-vs-click disambiguation, and **15-minute** snap resizing across day columns without layout thrashing required careful coordinate math and cleanup hooks (`useWeekEventDrag.ts`).
- **GPU-only motion without abrupt unmounts:** Replacing `layoutId`, `AnimatePresence mode="wait"`, and `height: "auto"` transitions with `transform`/`opacity`/`clip-path` choreography and CSS Grid `0fr <-> 1fr` (`.js-grid-expand`) kept disclosures and exits smooth while honoring `prefers-reduced-motion`, `prefers-reduced-transparency`, and `prefers-contrast: more`.
- **Replacing native form controls cleanly:** Shipping accessible, portaled replacements (`AppSelect` and `DatePickerPopover`) required viewport clamping, focus trapping, Escape layering inside modals and the reader overlay, and keyboard parity.
- **RFC 5545 `.ics` edge cases:** Folding long lines at 75 UTF-8 octets without splitting multi-byte sequences or surrogate pairs, preserving `STATUS:COMPLETED` (`done`), escaping commas/semicolons/newlines, validating calendar dates, and rolling midnight-adjacent end times safely without corrupting imported events.
- **Strict modularity:** Keeping every source file under 300 lines pushed us to split views into focused, maintainable helpers and subcomponents.

## Accomplishments we're proud of

- **Cohesive 3-tab workflow with zero backend friction:** Opening an email, booking the office hours, saving the midterm PDF, and viewing both linked together works offline in one browser tab and survives a full reload.
- **Calm, editorial visual polish in Light and Dark modes:** Consistent 85 / 12 / 3 visual balance, flat input focus, neutral focus rings, concentric radii, and readable card previews across desktop, laptop, and mobile viewports.
- **Disciplined engineering gates:** Automated hygiene checks, architectural perimeter enforcement, strict TypeScript, and unit tests guard every change instead of relying on manual checklists alone.
- **Always-fresh demo data:** Anchoring Oakridge University seed dates relative to `new Date()` guarantees judges always see upcoming exams, shifts, and unread messages immediately.

## What we learned

- Constraining scope to **three well-linked tabs** creates far more day-to-day clarity than piling on half-finished widgets.
- Automated static perimeter checks (banning native selects, layout-thrashing animations, and bloated files early) preserve UI craft much faster than late polish passes.
- Making every dismissible overlay exit smoothly—and making hover actions keyboard-reachable—immediately raises perceived product quality.

## What's next

- Optional encrypted backup/export bundles so students can archive or move an entire semester workspace (notes + schedule + mail metadata) between devices.
- Subscribed `.ics` feed sync for live university timetables and community club calendars.
- Installable offline PWA packaging with service worker caching.
- Richer native PDF rendering and customizable keyboard shortcuts.

## Built With

`React`, `TypeScript`, `Vite`, `Tailwind CSS`, `Motion`, `Lucide React`, `Vitest`, `RFC 5545 (.ics)`, `localStorage`, `Python`

## AI Tool Usage Disclosure

Transparently disclosing AI assistance per **Cosmo Hacks 2026** rules: AI coding assistants were used for scaffolding, iterative React/TypeScript/CSS code generation, automated QA and static guardrail scripting, documentation drafting, and visual/motion audit checks. Architectural decisions, scope limits (3 tabs, local-first storage, fictional demo data), `DESIGN.md` standards, and automated verification gates (`guard`, `typecheck`, `test`, `build`, and multi-viewport QA) were directed, reviewed, and enforced throughout development.

## 5 × 20 Judging Rubric Checklist

- **Creativity (20 pts):** Unifies three everyday student/community tools around direct cross-tab bridges (**Add to Calendar**, **Save to Resources**, linked `sourceMailId`/`linkedResourceId` metadata) in a calm editorial shell rather than a cluttered dashboard.
- **Functionality (20 pts):** Full client-side interactivity across Resources (live Markdown/slide/sheet viewers + drag-drop), Calendar (Month/Week/Agenda, drag-move, 15-min resize, `.ics` import/export), Mail (split-pane, inline reply, previews), `⌘K` palette, theme toggle, and `localStorage` persistence.
- **Technical Implementation (20 pts):** React 19 + strict TypeScript (`0` `any`), `React.lazy` tab chunk splitting, `<= 300` lines/file cap, custom accessible `AppSelect` & 42-cell `DatePickerPopover`, RFC 5545 `.ics` codec, GPU-only motion, 8 Vitest unit suites, codified design laws, and automated hygiene/perimeter scripts.
- **Impact & Theme Fit (20 pts):** Built directly for *Tech for Student & Community Life* (*"Small Problem. Real Impact."*), featuring realistic courses (`CS 201`, `MATH 210`, `PSYC 105`), student clubs (`Robotics Club`), and community organizing (`Mutual Aid` pantry shifts) with zero account or paywall barriers.
- **Presentation (20 pts):** Cohesive Light/Dark Apple Editorial `DESIGN.md`, concise copy with zero clutter, clear README & AI disclosure, and a crisp 2:30 live-interaction demo video that proves persistence across reload.

## Timed 2:30 Demo Video Script

> **Production guidance:** Record native 16:9 at 60 fps directly against the running app—no fabricated UI, no static splash card before the action. Keep on-screen captions short (3–5 words) tied to the visible state change. Let the pointer decelerate onto each target and hold contact through the consequence before cutting. Verify final legibility at small preview width (`390 px`).

| Time | Scene | Action on Screen | Voiceover / Caption Focus |
| :--- | :--- | :--- | :--- |
| **0:00–0:10** | Cold open in live app | Open straight onto Folio's active workspace (`Resources`). Hover calmly across the three tabs: `Resources`, `Calendar`, `Mail`. | **Explicit division statement:** *"We are competing in the College / University Division."* Briefly frame the small problem: course files, club schedules, and community emails scattered across disconnected tabs. |
| **0:10–0:40** | Resources | Browse visual previews (notes, PDFs, slides, spreadsheets, SVG diagrams). Toggle a folder/favorite filter. Open `Graph Traversal Study Guide` to show the live Markdown reader + linked calendar events, briefly open a spreadsheet or slide deck, and drag-and-drop a sample file into a folder. | *"Files, notes, and decks live in one calm library."* Show real editing and instant preview updates without leaving the view. |
| **0:40–1:12** | Calendar | Switch `Month` → `Week` → `Agenda`. Page months once to show the fixed 6-row 42-cell grid with `0 px` shift. In `Week`, drag an event to a new slot and drag its bottom edge to resize in 15-minute increments. Click the single top-bar **`+ New`** button (**New event**) briefly to show the custom `DatePickerPopover` and `AppSelect`, then open Calendar preferences to show `.ics` import/export. | *"Direct scheduling—zero jump, standard `.ics`."* Keep camera tight on the pointer and event block during drag and resize. |
| **1:12–1:40** | Mail | Jump to `Mail` (note the top-bar **`+ New`** button adapts to **Compose mail**). Switch briefly across Campus, Community, and Personal filters. Open *"CS 201 Midterm Scope & Extra Office Hours"*. Click **Reply** (or press `R`) to reveal the inline collapsible composer, type a quick reply, and press `⌘↵` to send it into the thread. | *"One inbox for class, clubs, and community."* Show the smooth disclosure and threaded reply landing in place. |
| **1:40–2:00** | Cross-tab bridges | From the same email, click **Add to Calendar** and confirm the pre-filled office hours event. Then click **Save to Resources** on `CS201-Midterm-Guide.pdf`—hold on the state change to **Saved · Open**, click it, and land directly inside the saved resource. | *"One click turns email into schedule and study material."* Do not cut away before **Saved · Open** registers. |
| **2:00–2:15** | `⌘K` & Dark Mode | Press `⌘K`, type a quick query matching across tabs/events/files, navigate via keyboard. Toggle Light → Dark mode to show the calm 85 / 12 / 3 obsidian theme. | *"Keyboard-first, comfortable day or night."* |
| **2:15–2:30** | Reload persistence & outro | Press `⌘R` to reload the browser. Show the sent reply, moved calendar event, saved PDF resource, and Dark theme intact from `localStorage`. Settle on a clean frame showing the Folio mark, tagline, and public repo URL (`https://github.com/Kepocollab/cosmo-folio`). | *"Everything stays right where you left it—local-first, zero logins. Built for Cosmo Hacks 2026."* |

*All Oakridge University names, email addresses, and datasets shown in the demo are 100% fictional.*
