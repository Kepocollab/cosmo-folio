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
- `scripts/check-perimeters.py`: enforces `NO_NATIVE_SELECT`, `NO_NATIVE_DATE_INPUT`, `NO_TS_IGNORE_OR_ANY`, `NO_OUTLINE_AUTO`, `NO_LAYOUT_ID`, `NO_ANIMATE_PRESENCE_WAIT`, `NO_HEIGHT_AUTO_MOTION` across non-test `src/` files.

## Verified Gotchas
- Keep `.agents/skills/apple-editorial-da/` and all repo paths/docs free of personal tokens; `check-hygiene.py` enforces both relative paths and file contents.
- Construct private-token regexes via string concatenation in `scripts/check-hygiene.py` so the scanner never self-flags.
- Serve production `dist/` on an ephemeral loopback port (never Vite HMR) for Playwright `CLS = 0` and motion measurements; clear cold-load long tasks after initial settle while recording `cold_load_long_tasks` transparently in `report.json`, and reap servers/browsers in `finally:`.

## Verified Final Status
- **Guards:** `npm run guard` PASS (`86` `src/` files `<= 300` L, `102` content files & `159` paths scanned, `0` leaks, `0` perimeter errors).
- **Tests & Build:** Vitest `8/8` files (`78/78` tests PASS, `3.10s`); `tsc --noEmit && vite build` PASS (`2.02s`, `dist/theme-init.js` present).
- **Playwright QA (`qa-out/report.json`):** `32/32` screenshots (`1440×900`, `1280×800`, `420×844` Light/Dark). **`14/15` hard gates passed simultaneously** (`--only-dynamic` Wave 8, `47.45s`, `host_loadavg: [5.28, 4.61, 4.66]`): `console/page/request errors: 0`, `overflow_px: 0`, `native_select: 0`, `native_date_input: 0`, `under_24px_controls: 0`, `under_24px_calendar_cells: 0`, `blue_focus: 0`, `floating_occlusion: 0`, `shell_delta_px: 0.0`, `grid_delta_px: 0` (`713 px`), `cls_total: 0`, `e2e_persistence: true` (`9/9`), `reduced_motion_pass: true`, **`exit_animations_smooth: 3/3`** (`command_palette` 15 frames `opacity 0.835`, `mail_compose_modal` 16 frames `opacity 0.8622`, `date_picker_popover` 12 frames `opacity 0.6188`). `total_long_tasks_over_50ms: 2` (plus `cold_load_long_tasks_over_50ms: 2`).
- **Verification Wave 2 (`final-judge-2`, Attempt 2):** **PASS** — `0` Vetoes, `0` P0/P1/P2 defects, Score A **`97/100`**, Score B **`96/100`**, Cosmo Hacks Rubric **`96/100`**.
- **Wave 8 (40-Agent Audit Closure):** Closed all `26` P1 findings (`src/lib/themedSvg.ts` dark SVGs & `safeImageDataUrl`, deep backup schema validation, `public/theme-init.js` + CSP/`Permissions-Policy` in `vercel.json`, ICS `VALARM` scoping, `ResourceReaderOverlay` event chip `onClose()`, `CommandPalette` `tabIndex={-1}`/`Enter` guard, mobile `ResourceSlideViewer` height, touch-reachable spreadsheet row delete, `ResourcePreviewCard`/`.js-field` focus visibility, `SettingsPopover` focus management, `<h1>`/`<h2>` landmarks, `@media print` dark reset, `<AnimatedBanner>` exits, `3.84 GPA` math fix, live URLs & Motion v12 docs aligned).
