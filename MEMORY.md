# Folio (CosmoFolio) — Live Memory

> Keep strictly under `100` lines. Record only durable ADRs, invariants, and verified gotchas.

## Product Scope
- **Hackathon:** Cosmo Hacks 2026 (*Tech for Student & Community Life*).
- **Surface:** Strictly **3 tabs** — `Resources`, `Calendar`, `Mail`. Local-first, zero required backend.

## Architecture Decision Records (ADRs)

- **ADR-001 — 3-Tab Focus & Cross-Tab Bridges:** Consolidate student and community workflows into `Resources` (notes, PDF-style handouts, slide decks, spreadsheets, SVG diagrams), `Calendar` (month/week/agenda + `.ics`), and `Mail` (3 fictional accounts, threads, attachments). Connect tabs via `saveAttachmentToResources`, `buildEventDraftFromMail`, and `linkedResourceId`.
- **ADR-002 — Apple Editorial Light/Dark Tokens:** Light canvas `#f5f5f7` / surface `#ffffff` / ink `#1d1d1f` / accent `#0066cc` / hairline `#d2d2d7` / muted `#5e5e63`; Dark canvas `#000000` / surface `#161617` / alt `#1d1d1f` / ink `#f5f5f7` / accent `#2997ff` / hairline `#2c2c2e` / muted `#98989f`. SF Pro system font stack, `tabular-nums`, neutral `:focus-visible` ring (`#6e6e73` light / `#8e8e93` dark), flat `.js-field` focus (`border-color` only, `box-shadow: none`).
- **ADR-003 — Local-First Persistence & Dynamic Seed Data:** Store state under `localStorage` key `cosmo-folio.workspace.v1` with an in-memory fallback for Node/Vitest. Anchor seed dates dynamically to `new Date()` so the demo always shows active upcoming events and recent threads. All names/domains are fictional (`@oakridge.edu`, `@oakridge-aid.org`, `@example.org`).
- **ADR-004 — Custom Accessible Controls:** Ban native `<select>` and `<input type="date">`. Ship custom `AppSelect` (keyboard-accessible floating popover) and fixed 6-row **42-cell** `DatePickerPopover` (`0 px` vertical jump when paging months).
- **ADR-005 — CSS-Only & GPU Motion Guardrails:** Use `cubic-bezier(0.22, 0.61, 0.36, 1)` (`--ease-out`) and `cubic-bezier(0.25, 0.1, 0.25, 1)` (`--ease-chat`). Animate `transform`, `opacity`, `clip-path`, or CSS Grid `0fr <-> 1fr` (`.js-grid-expand`) only. In Motion v12 (`motion-dom`), **omit** `transitionEnd: { transform: "none" }` on resting `animate` states (it sets `latestValues.transform = "none"` and kills `exit` transforms); end CSS `@keyframes` at `transform: none`. Ban `layoutId`, `AnimatePresence mode="wait"`, and `height: "auto"` in TS/TSX motion props. Honor `prefers-reduced-motion`, `prefers-reduced-transparency`, and `prefers-contrast: more`.
- **ADR-006 — 8 GB Mac Serialized Wave Orchestration:** Fan out editing across disjoint file-ownership waves with brief injection. Forbid workers from running builds/tests/browsers concurrently. Execute `guard -> typecheck -> test -> build -> qa_verify_localhost.py` strictly one at a time with `NODE_OPTIONS="--max-old-space-size=1024"` and `vitest run --maxWorkers=1`. Enforce a 2-attempt circuit breaker on failing gates.

## Automated Guardrails
- `scripts/check-hygiene.py`: `<= 300` lines/file in `src/` (`.ts`, `.tsx`, `.css`); scans relative paths AND file contents across repo code, docs, scripts, `.agents/` (including `.agents/skills/*` directory names), `vite.config.ts`, `tsconfig.json`, and `.gitignore` for secrets and split private-token patterns, reporting all matches per file.
- `scripts/check-perimeters.py`: enforces `NO_NATIVE_SELECT`, `NO_NATIVE_DATE_INPUT`, `NO_TS_IGNORE_OR_ANY`, `NO_OUTLINE_AUTO`, `NO_LAYOUT_ID`, `NO_ANIMATE_PRESENCE_WAIT`, `NO_HEIGHT_AUTO_MOTION`, and XSS sink bans (`dangerouslySetInnerHTML`, `innerHTML`, `eval(`, `new Function`, `javascript:`) across non-test `src/` files.

## Verified Gotchas
- Keep `.agents/skills/apple-editorial-da/` and all repo paths/docs free of personal tokens; `check-hygiene.py` enforces both relative paths and file contents.
- Construct private-token regexes via string concatenation in `scripts/check-hygiene.py` so the scanner never self-flags.
- Serve production `dist/` on an ephemeral loopback port (never Vite HMR) for Playwright `CLS = 0` and motion measurements; clear cold-load long tasks after initial settle while recording `cold_load_long_tasks` transparently in `report.json`, and reap servers/browsers in `finally:`.

## Verified Final Status (Wave 11 — Cosmo Hacks 2026 Ready)
- **Guards & Structure:** `106` `src/` files `<= 300` L (max `297` L in `src/lib/ics.test.ts`; `95` non-test files, `0` perimeter/XSS errors in `scripts/check-perimeters.py`). Project hygiene scan across `132` project files: `0` leaks.
- **Tests & Build:** Vitest **`11/11` suites (`107/107` tests PASS, `2.82s`)**; `tsc --noEmit && vite build` PASS (`2.13s`, `index` `408.84 kB`, lazy chunks: `CalendarView` `74.54 kB`, `MailView` `52.59 kB`, shared `EventEditorModal` `25.75 kB`, `motion` + `lucide`).
- **Playwright QA (`qa-out/report.json`):** `32/32` screenshots (`1440×900`, `1280×800`, `420×844` Light/Dark). **`16/16` gates PASS (`failed_gates: []`, `86.6s`, `host_loadavg: [7.7, 5.28, 4.92]`)**: `console/page/request errors: 0`, `overflow_px: 0`, `under_24px: 0`, `blue_focus: 0`, `floating_occlusion: 0`, `shell_delta_px: 0.0`, `grid_delta_px: 0`, `cls_total: 0`, **`e2e_persistence: true` (`14/14` incl. rename safety, bidirectional bridges, dark PDF reader & `3/3` dark SVGs)**, **`overflow_menu_e2e: true` (`6/6`)**, `reduced_motion_pass: true`, **`exit_animations_smooth: 3/3`** (`14/14/12` frames), **`0` cold-load & `0` interactive long tasks `> 50ms`**.
- **Independent Cosmo Hacks 2026 Jury (`final-cosmo-jury`):** **PASS — `90 / 100`** (`+7` vs Round 1 `83/100`): Créativité **`17/20`**, Fonctionnement **`19/20`**, Qualité de réalisation **`19/20`**, Impact & thème **`18/20`**, Présentation **`17/20`**, `0` P0/P1 regressions.
- **Wave 8–11 Summary:** Closed all `26` P1s (40-agent audit), codified `.agents/rules/design-laws-and-heuristics.md`, applied the 12-maquette Boost Design Refactor, fixed rename-safe `sourceAttachmentId`/bidirectional link Undo/focus traps/`workspaceBackup`/RFC 4180 multiline CSV/`safeImageDataUrl` + `1 MB` raster cap/`folio:storage-error` toast/`sanitizeSvgForDownload`/weekday-aware seed dates & `Lentils` parity/live NLP `resolveMailSuggestedEvent`/in-app `Local demo` cues, added `LICENSE` (MIT) & `1200×630` `public/og-card.png`, and refreshed README screenshots (`mail-to-plan.png`, `linked-pdf-reader.png`).
