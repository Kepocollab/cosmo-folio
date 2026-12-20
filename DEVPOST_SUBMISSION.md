# Cosmo Hacks 2026 — Devpost Submission

- **Project Name:** Folio (CosmoFolio)
- **Theme:** *Tech for Student & Community Life* — *"Small Problem. Real Impact."*
- **Division:** **College / University**
- **Live Demo:** https://cosmo-folio-three.vercel.app/
- **Source Code:** https://github.com/Kepocollab/cosmo-folio

## Tagline

Turn a campus email into a plan.

## Inspiration

Every week as a student or community organizer involves the same quiet friction: a professor emails a midterm PDF and extra office hours; a club coordinator sends a slide deck draft; a mutual aid group shares a Saturday shift and an inventory CSV. Immediately, a single message fractures across three disconnected tools—a file folder, a calendar app, and an inbox—where links and deadlines disappear.

We built **Folio** for Cosmo Hacks 2026's *"Small Problem. Real Impact."* theme to keep those three everyday workflows calm, fast, and directly connected in one local-first interface.

## What it does

Folio focuses strictly on **three top-level tabs** so navigation never gets in the way:

1. **Resources** — A visual library with Grid and List views for Markdown notes, Markdown-backed handouts + local IndexedDB binary `.pdf` upload/download (no cloud sync or server parsing), editable slide decks, spreadsheets with live sums, and SVG diagrams. Open any item in a distraction-free reader with live Markdown editing, `[[wiki-link]]` navigation, linked calendar events & emails, folder/tag/favorite filters, deferred search, and drag-and-drop local file import.
2. **Calendar** — A fixed 6-row × 7-column (**42-cell**) **Month** grid (`0 px` vertical shift when paging months), an overlap-aware **Week** view with pointer drag-to-move and **15-minute** snap resize handles, and a clean **Agenda** view. Includes RFC 5545 `.ics` import and export, week-start and weekend preferences, a day-overflow popover, and a custom 42-cell `DatePickerPopover`.
3. **Mail & AI Mail/PDF Sync** — A split-pane inbox across fictional Campus, Community, and Personal accounts (`@oakridge.edu`, `@oakridge-aid.org`, `@example.org`) with threaded reading, single/bulk `.eml` & `.mbox` / pasted raw email import (including base64 PDF text/page extraction), an inline collapsible reply box (`R` to reply, `⌘↵` to send, `Esc` to cancel, `E` to archive), an attachment gallery with inline thumbnails and modal previews, and one-click **Fetch mail & PDFs (`⌘⇧M`)** that pulls fresh campus/community messages, auto-files embedded PDFs/slides/CSVs into Resources idempotently, and opens **AI Mail & PDF Digest (`MailAiDigestView`)** with **Schedule all** (+ atomic Undo).
4. **Workspace Sidebar & Folio AI Dock** — A pinnable **Workspace Sidebar (`⌘⇧B`)** (drawer on narrow viewports, inline pinned rail on desktop) surfacing Mail & PDF sync, inboxes, favorites, folders, and upcoming schedule items, paired with **Folio AI (`⌘J`)**—a draggable floating bar that expands smoothly or docks into a resizable, retractable right side panel with edge-tab reopen, grounded citations across emails/PDFs/notes/events, offline Local AI (EN/FR intents), and optional **Gemini 2.5 Flash (BYOK)** allowed cleanly via `vercel.json` CSP.

**Cross-tab bridges** turn reading into action in one click:
- **Plan this email / Add to Calendar → In Calendar · View** parses multiple events per email with live Calendar overlap cues (`Free slot` vs. conflict warning), adds unscheduled events and saves attachments atomically with Undo, keeps you right in the message, and links everything via `sourceMailId`.
- **Save to Resources → Saved · Open** copies an email attachment straight into your library with matching handout/masthead previews and instant jumping.
- **Automatic bidirectional linking (order-independent & rename-safe):** whether you add the event first or save the attachment first, Folio reconciles `sourceMailId`, `sourceAttachmentId`, `linkedResourceId`/`linkedResourceIds`, and `linkedEventIds` in both directions so Event details opens all linked files, the Resource reader opens scheduled events and offers reverse links (`Schedule study block`, `Share via Mail`), renaming preserves deduplication, deleting cleans dangling refs with lossless Undo, and valid `localStorage` changes sync across browser tabs.
- **Portable exports:** jump from Calendar event details or the Resource reader straight back to the source email, export individual resources/spreadsheets (`.md`/`.csv`/`.svg`) or single events (`.ics`), edit spreadsheets with `Tab`/`Shift+Tab`/`Enter` + row delete, and export/restore the full workspace as `.json` in Settings.
- **`⌘K` Command Palette** searches across tabs (`⌘1`–`⌘3`), resources, events, and mail (including archived threads), while a single contextual top-bar **`+ New`** CTA adapts to **New resource**, **New event**, or **Compose mail**.

Everything renders in a disciplined **85 / 12 / 3** Apple Editorial Light and pure black (`#000000`) dark theme, persisting metadata locally in `localStorage` (`cosmo-folio.workspace.v1`) and uploaded `.pdf` binaries in browser IndexedDB—with no backend, no cloud sync or server parsing, and dynamically date-anchored fictional Oakridge University demo data so every calendar and inbox is alive immediately on first load.

## How we built it

- **Frontend stack & chunk splitting:** React 19, TypeScript 5.8 (strict mode), Vite 6, Tailwind CSS v4, Motion 12, and Lucide React, with `React.lazy` tab chunk splitting so initial load stays crisp and secondary views hydrate cleanly without blocking full-screen spinners.
- **Local-first state:** Custom reactive store (`src/store/workspaceStore.ts`) persisting to `localStorage` under `cosmo-folio.workspace.v1`, with an automatic in-memory fallback for Node/Vitest.
- **Interoperability:** Hand-written RFC 5545 `.ics` parser and serializer (`src/lib/ics.ts`) supporting text escaping/unescaping, 75-octet UTF-8 line folding, `STATUS:COMPLETED` (`done`) round-tripping, and category mapping.
- **Design system & codified design laws:** Public specification in `DESIGN.md`, `.agents/skills/apple-editorial-da/SKILL.md`, and `.agents/rules/design-laws-and-heuristics.md` codifying universal HCI/UX laws (Fitts's, Hick's, Jakob's, Miller's `<= 4` text elements/zone, Doherty Threshold, Postel's Law), Gestalt geometry (8pt rhythm, concentric radii, single-contour surfaces), WCAG 2.1 AA contrast (`--violet: #5C3BE0`, `--toggle-track-off: #6C6C72`), 120Hz GPU-only motion (`<= 220ms` exits), and six reusable primitives (`SlidingSegmentedControl`, `AnimatedTabPanel`, `CollapsibleRegion`, `AppSelect`, `DatePickerPopover`, and `ModalShell`).
- **Automated guardrails:**
  - `scripts/check-hygiene.py` enforces a `<= 300` line cap on every `src/` `.ts`/`.tsx`/`.css` file and scans both relative paths and file contents (including `.agents/` rules/skills, `vite.config.ts`, `tsconfig.json`, and `.gitignore`) for secrets or private data leaks, reporting all matches per file.
  - `scripts/check-perimeters.py` bans native `<select>`, native `<input type="date">`, `any`, `@ts-ignore`/`@ts-nocheck`, `outline: auto`, `layoutId`, `AnimatePresence mode="wait"`, `height: "auto"` motion props, and unsafe XSS sinks (`dangerouslySetInnerHTML`, `innerHTML`, `eval(`, `new Function`, `javascript:`) across non-test `src/` files.
  - **20 Automated Vitest suites (162 tests)** cover AI mail/PDF sync, `.mbox`/base64 PDF extraction, `QuotaExceededError` fail-closed guards, EN/FR assistant intents & dock width clamping (`src/lib/aiMailAndAssistant.test.ts`), RFC 5545 `.ics` round-tripping & import reports (`src/lib/ics.test.ts`, `src/lib/icsImport.test.ts`), SVG/CSV/EML/PDF/conflict security & parsers (`src/lib/securityAndParsers.test.ts`), workspace JSON backup export/restore validation (`src/lib/workspaceBackup.test.ts`), reactive store persistence, undo bundles & bidirectional bridges (`src/store/workspaceStore.test.ts`, `src/store/workspaceBundle.test.ts`, `src/store/workspaceLinks.test.ts`), sentence-scoped multi-event mail parsing (`src/store/mailDraftParser.test.ts`, `src/store/mailSentenceParser.test.ts`), `AppSelect`/shared accessibility & `happy-dom` hooks (`src/components/shared/appSelectUtils.test.ts`, `src/components/shared/sharedA11y.test.tsx`, `src/hooks/hooks.test.tsx`), NL command palette ranking (`src/components/Layout/commandPaletteActions.test.ts`), Calendar 42-cell/overlap utilities (`src/components/Calendar/calendarUtils.test.ts`), Mail helpers (`src/components/Mail/mailHelpers.test.ts`), Resources/Markdown/wiki-link helpers (`src/components/Resources/resourceHelpers.test.ts`, `src/components/Resources/markdownHelpers.test.ts`, `src/components/Resources/wikiLinkHelpers.test.ts`), and CSS motion/focus token invariants (`src/styles/motionTokens.test.ts`).

## Challenges we ran into

- **Zero-shift calendar geometry:** Variable 5- vs. 6-row months cause jarring vertical jumps. Standardizing both the Month grid and `DatePickerPopover` on a fixed 6-row × 7-column (42-cell) layout locked vertical stability to `0 px`.
- **Smooth Week-view direct manipulation:** Handling pointer capture, overlapping timed events, drag-vs-click disambiguation, and **15-minute** snap resizing across day columns without layout thrashing required careful coordinate math and cleanup hooks (`useWeekEventDrag.ts`).
- **GPU-only motion without abrupt unmounts:** Replacing `layoutId`, `AnimatePresence mode="wait"`, and `height: "auto"` transitions with `transform`/`opacity`/`clip-path` choreography and compositor-only `opacity` + `translate3d` reveal (`.js-grid-expand`, zero `grid-template-rows` animation) kept disclosures and exits smooth while honoring `prefers-reduced-motion`, `prefers-reduced-transparency`, and `prefers-contrast: more`.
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

`React`, `TypeScript`, `Vite`, `Tailwind CSS`, `Motion`, `Lucide React`, `Vitest`, `RFC 5545 (.ics)`, `localStorage`, `IndexedDB`, `Python`

## AI Tool Usage Disclosure

Transparently disclosing AI assistance per **Cosmo Hacks 2026** rules: AI coding assistants were used for scaffolding, iterative React/TypeScript/CSS code generation, automated QA and static guardrail scripting, documentation drafting, and visual/motion audit checks. Architectural decisions, scope limits (3 tabs, local-first storage, fictional demo data), `DESIGN.md` standards, and automated verification gates (`guard`, `typecheck`, `test`, `build`, and multi-viewport QA) were directed, reviewed, and enforced throughout development.

## Workshop Bonus & Timezone Replay Summary

> Per **Cosmo Hacks 2026** rules, each validated workshop adds **+3 team points** (not per person). If a timezone prevented live attendance, explain that constraint in the Devpost form, watch the official replay, and summarize key takeaways below. **Replace every `[...]` placeholder below — fill before submitting.**

- **Timezone constraint *(fill before submitting)*:** `[State team timezone vs. live workshop schedule, or note live attendance.]`
- **Workshop 1 — Replay / Attendance Summary *(fill before submitting)*:** `[Workshop title] — [2–3 concrete takeaways and how they shaped CosmoFolio, e.g. scope, UX clarity, or testing.]`
- **Workshop 2 — Replay / Attendance Summary *(fill before submitting)*:** `[Optional: Workshop title] — [2–3 concrete takeaways.]`

## Submission Eligibility Checklist

- **Created during Cosmo Hacks 2026 *(fill before submitting)*:** `[Confirm commit window matches official hackathon start/end dates.]`
- **Public GitHub repository:** https://github.com/Kepocollab/cosmo-folio
- **Demo video length:** **2–3 minutes** (script below targets **2:30**) — `[Insert final uploaded demo video URL — fill before submitting.]`
- **AI tool disclosure:** Included above and in `README.md`.
- **Tie-breaker order (official rubric):** Impact & Theme Fit → Functionality → Technical Implementation.

## 5 × 20 Judging Rubric Checklist

- **Creativity (20 pts):** Unifies three everyday student/community tools around direct cross-tab bridges (**Add to Calendar**, **Save to Resources**, linked `sourceMailId`/`sourceAttachmentId`/`linkedResourceId` metadata) in a calm editorial shell rather than a cluttered dashboard.
- **Functionality (20 pts):** Full client-side interactivity across Resources (live Markdown/slide/sheet viewers + drag-drop), Calendar (Month/Week/Agenda, drag-move, 15-min resize, `.ics` import/export preserving internal links on re-import), Mail (split-pane, inline reply, previews), `⌘K` palette, theme toggle, and `localStorage` persistence.
- **Technical Implementation (20 pts):** React 19 + strict TypeScript (`0` `any`), `React.lazy` tab chunk splitting, `<= 300` lines/file cap, custom accessible `AppSelect`, `DatePickerPopover`, and WAI-ARIA `ResourceOverflowEventsMenu`, RFC 5545 `.ics` codec, local IndexedDB `.pdf` blob storage, GPU-only motion, comprehensive Vitest + `happy-dom` test suites, codified design laws, and automated hygiene/perimeter scripts.
- **Impact & Theme Fit (20 pts):** Built directly for *Tech for Student & Community Life* (*"Small Problem. Real Impact."*), featuring realistic courses (`CS 201`, `MATH 210`, `PSYC 105`), student clubs (`Robotics Club`), and community organizing (`Mutual Aid` pantry shifts) with zero account or paywall barriers.
- **Presentation (20 pts):** Cohesive Light/Dark Apple Editorial `DESIGN.md`, concise copy with zero clutter, clear README & AI disclosure, and a crisp 2:30 single-case live demo video that proves end-to-end usefulness and reload persistence without touring every screen.

## Timed 2:30 Demo Video Script

> **Production guidance:** Follow **one complete student case** from start to finish rather than touring unrelated screens. Record native 16:9 at 60 fps directly against the running app—no fabricated UI, no static splash card before the action. Keep on-screen captions short (3–5 words) tied to the visible state change. Let the pointer decelerate onto each target and hold contact through the consequence before cutting. Verify final legibility at small preview width (`390 px`).

| Time | Scene | Action on Screen | Voiceover / Caption Focus |
| :--- | :--- | :--- | :--- |
| **0:00–0:04** | Live motion cold open | Cut straight into the running Folio app on **Mail** as *"CS 201 Midterm Scope & Extra Office Hours"* opens with live motion (zero static splash card). | **Division + hook:** *"College / University Division — turn a campus email into a plan."* |
| **0:04–0:32** | Multi-event Mail & Plan this email | Show **both** detected event cards (`Prof. Brooks Extra Office Hours` and `CS 201 Midterm Exam`) with inline highlighted date/time/location spans and live Calendar overlap check. Click **Plan this email** to schedule unscheduled slots and save `CS201-Midterm-Guide.pdf` in one atomic step, keeping **Mail** open with **In Calendar · View** and **Saved · Open** flipped live. | *"One email has two dates and a study guide. One click plans both without leaving your inbox."* |
| **0:32–0:55** | `.eml` / paste intake & Save to Resources | Open **Import** in Mail, paste a raw campus email (or drop an `.eml` file) with a time/location, import it to show instant event detection, then preview/save an attachment to **Resources** (Markdown-backed handout or local IndexedDB `.pdf`). | *"Works with pasted text, `.eml` files, and local `.pdf` uploads — zero server parsing."* |
| **0:55–1:30** | Bidirectional jumps & reverse links | Click **In Calendar · View** → `Event details` shows both the saved guide and source email link. Click the guide → reader opens with source email + event chips. Open **Links** (`Schedule study block` / `Share via Mail`) to show reverse Resource → Calendar/Mail jumps, then click the email chip to land back in Mail. | *"Open any note, event, or email and the whole thread stays connected both ways."* |
| **1:30–2:08** | Pure black dark theme + `⌘R` reload + Calendar proof | Switch to the **pure black (`#000000`) dark theme**, press **`⌘R`** to reload completely, confirm the saved study guide and theme survived in `localStorage`/IndexedDB, then switch to **Calendar** (42-cell Month grid + Week view) showing `Prof. Brooks Extra Office Hours` and `CS 201 PS4 Due`. | *"No login, no backend — reload the page and every link is still right there."* |
| **2:08–2:30** | Outro (`<=15s` static) | Brief transition from the live dark Calendar to a clean final frame (`<= 15 s` static) displaying the **Folio** mark, *"Turn a campus email into a plan."*, and `https://github.com/Kepocollab/cosmo-folio` while naming the stack (`React 19`, `TypeScript`, `localStorage`, IndexedDB, `.ics`). | *"Folio — built for Cosmo Hacks 2026: three calm tabs, real bidirectional links."* |

*All Oakridge University names, email addresses, and datasets shown in the demo are 100% fictional.*
