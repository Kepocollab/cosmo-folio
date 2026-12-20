---
name: autonomous-level3-workflow
description: Level-3 autonomous multi-wave engineering workflow for Folio (CosmoFolio). Includes a Triage Gate (Modes 1/2/3), disjoint file ownership, mandatory craft/veto brief injection, serialized 8 GB Mac CI mutex, localhost Playwright QA (CLS=0, 120Hz <= 8.33ms, Light/Dark multi-res), independent adversarial judging (>= 95/100 & 0 vetoes), and a 2-attempt self-healing circuit breaker.
---

# Folio Autonomous Level-3 Workflow

> **Mandatory Entrypoint:** Before editing code or delegating tasks in **Folio (CosmoFolio)**, classify the change through the **Triage Gate** (Section 1).
> **Session Start Reflex:** Read `AGENTS.md`, `MEMORY.md`, `DESIGN.md`, and `.agents/rules/craft-and-vetoes.md` using parallel ranged `read_file` calls (`<= 200` lines per read).

---

## 0. Non-Negotiable Repository Invariants

| Invariant | Exact Enforcement |
| :--- | :--- |
| **3-Tab Scope** | Strictly 3 top-level tabs: `Resources`, `Calendar`, `Mail`. Zero scope creep into extra top-level tabs. |
| **File Line Cap** | Strictly `<= 300` lines (target `<= 250`) across `src/` (`.ts`, `.tsx`, `.css`), enforced by `scripts/check-hygiene.py`. |
| **Strict TypeScript** | `0` `any`, `0` `@ts-ignore` / `@ts-nocheck`, `noUnusedLocals`, `noUnusedParameters`, `noImplicitAny` (`npm run typecheck` + `scripts/check-perimeters.py`). |
| **Zero Leaks / Secrets** | Zero API keys (`sk-*`, `AIza*`, `ghp_*`, `github_pat_*`), personal names, local macOS user paths, private workspace names, or real emails. |
| **Local-First State** | Single `localStorage` key `cosmo-folio.workspace.v1` with safe in-memory fallback for Node/Vitest; dynamic date-anchored fictional seed data. |
| **Custom Controls** | Zero native `<select>` or `<input type="date">`. Use custom `AppSelect` and fixed 6-row 42-cell `DatePickerPopover`. |
| **GPU-Only Motion** | Animate `transform`, `opacity`, `clip-path`, or CSS Grid `0fr <-> 1fr` only. Zero `layoutId`, zero `AnimatePresence mode="wait"`, zero `height: "auto"` in motion props. Omit `transitionEnd: { transform: "none" }` on Motion v12 `animate` states (use `transform: none` only at the end of CSS `@keyframes`). |
| **8 GB Mac RAM Mutex** | Strictly **ONE** heavy command at a time (`tsc`, `vitest`, `vite build`, Chromium/Playwright). Set `NODE_OPTIONS="--max-old-space-size=1024"`, use `vitest run --maxWorkers=1`, and reap servers/browsers in `finally:`. |
| **Evidence Before Claims** | Never claim pass or fix without fresh exit code `0` output and visually inspected screenshots. |

---

## 1. Triage Gate (Classify Before Acting)

| Signal | Mode 1: **Simple** | Mode 2: **Medium** | Mode 3: **Autonomous Level-3** |
| :--- | :--- | :--- | :--- |
| **Blast Radius** | `1-2` files, single module | `3-10` files, multi-module or UI + store | `> 10` files, cross-tab wave, QA sweep, or submission gate |
| **Contracts** | No public type, store, CSS token, or persistence change | New/updated prop, store action, CSS primitive, or `.ics` logic | Multi-subsystem types, cross-tab bridges, theme/motion overhaul, or release audit |
| **Topology** | Single-shot atomic change (1 agent) | Frozen interface contract + disjoint fan-out | Full 6-stage pipeline (wave fan-out + Adversarial Judge + Circuit Breaker) |
| **Verification Bar** | `guard` + `typecheck` + targeted test + smoke check | Full serialized CI + Light/Dark multi-res + `CLS = 0` | Full CI + Playwright QA + `CLS = 0` + 120Hz `<= 8.33 ms/frame` + Judge (`>= 95/100`, `0` vetoes) |

### Automatic Escalation Rules (Never Downgrade)
- **Simple -> Medium** if edits exceed `2` files, touch `src/styles/tokens.css` / `src/lib/motion.ts` / `src/store/`, alter overlays/focus/exit animations, or uncover a second root cause.
- **Medium -> Autonomous Level-3** if edits exceed `10` files, span `>= 2` main tabs (`Resources`, `Calendar`, `Mail`) simultaneously, or target a milestone/demo submission gate.

---

## 2. Mode 1 — Simple (Single-Shot Atomic Change)

1. Read target file(s) and nearest test via parallel ranged `read_file` (`<= 200` L).
2. Apply minimal edit preserving `<= 300` lines, strict TS, `DESIGN.md` tokens, and craft vetoes.
3. Run **one at a time**:
   ```bash
   npm run guard
   NODE_OPTIONS="--max-old-space-size=1024" npm run typecheck
   NODE_OPTIONS="--max-old-space-size=1024" npx vitest run --maxWorkers=1 <target.test.ts>
   ```
4. If UI/CSS changed, smoke-check affected flow in built `dist/` (Light & Dark, `0` console/page errors, `0` layout jump).
5. Report exact changed `file:line`, verification outputs, and exit codes.

---

## 3. Mode 2 — Medium (Contract + Disjoint Fan-Out + Visual Check)

1. **M1 — Freeze Contract:** Write exact TS types, store actions, CSS custom properties, and a **100% disjoint file ownership table**. Forbid workers from executing `tsc`, `vitest`, `vite build`, or browsers.
2. **M2 — Disjoint Fan-Out:** Delegate non-overlapping file lists to parallel workers with the **Mandatory Brief Injection Payload** (Section 5) pasted verbatim.
3. **M3 — Orchestrator Integration & Serialized CI:** Check `git diff --stat`, resolve shared barrel wiring, then execute Stage S3 sequentially.
4. **M4 — Multi-Res Light/Dark & `CLS = 0`:** Serve `dist/` (`npm run preview`, never dev HMR) and verify `1440x900`, `1280x800`, and `420x844` in Light (`#f5f5f7`) and Dark (`#000000`) with `CLS = 0`, `0 px` overflow, `0 px` occlusion, smooth exit motion, and `0` console/page errors. Reap processes in `finally:`.

---

## 4. Mode 3 — Autonomous Level-3 Pipeline

```text
[S1 Spec & Disjoint Ownership]
        |
        v
[S2 Wave Fan-Out + Brief Injection]
        |
        v
[S3 Serialized 8 GB Mac CI Mutex]
        |
        v
[S4 Localhost Playwright QA (CLS=0, 120Hz <= 8.33ms, Light/Dark Multi-Res)]
        |
        v
[S5 Independent Adversarial Judge (>= 95/100 & 0 Vetoes)]
        |
   +----+----+
  PASS      FAIL --> [S6 Self-Healing Fix Loop] --(attempt <= 2)--> S2/S3
   |                        |
   v                 (attempt > 2: CIRCUIT BREAKER)
[Cleanup & MEMORY.md]       v
                     [HARD STOP + Blocker Escalation Report]
```

### S1 — Spec & Disjoint Ownership
1. Read `AGENTS.md`, `MEMORY.md`, `DESIGN.md`, `.agents/rules/craft-and-vetoes.md`, and affected files via parallel ranged `read_file` (`<= 200` L).
2. Produce an **Execution Manifest**:
   - Prioritized issue/feature list (`P0`/`P1`/`P2`) with exact `file:line` references.
   - Frozen cross-module interfaces (`src/types/*`, `src/store/*`, CSS token names, motion variants).
   - **Disjoint File Ownership Matrix:** zero file owned by two concurrent workers. Shared entrypoints (`src/App.tsx`, `src/types/index.ts`, `package.json`) belong to a single owner or are wired by the Orchestrator.
   - Explicit ban forbidding concurrent workers from running build, typecheck, test, or browser commands.

### S2 — Wave Fan-Out with Brief Injection
- Split large builds (`> 12` files) into ordered waves:
  - **Wave 1 (Foundations):** design tokens, motion helpers, domain types, seed data, `.ics` engine, store, guard scripts.
  - **Wave 2 (Primitives & Views):** reusable controls (`AppSelect`, `DatePickerPopover`, `SlidingSegmentedControl`, `ModalShell`, `CollapsibleRegion`) and tab feature modules (`Resources`, `Calendar`, `Mail`).
  - **Wave 3 (Integration & Tests):** root shell wiring, cross-tab bridges, unit tests, docs.
- Run a quick diff/contract gate between waves.
- Paste Section 5 **verbatim** into every worker brief; spawned workers do not inherit global instructions.

### S3 — Serialized 8 GB Mac CI Mutex
Run strictly **one command at a time**, halting immediately on any non-zero exit:
```bash
npm run guard
NODE_OPTIONS="--max-old-space-size=1024" npm run typecheck
NODE_OPTIONS="--max-old-space-size=1024" npm test
NODE_OPTIONS="--max-old-space-size=1024" npm run build
```

### S4 — Localhost Playwright QA (`CLS = 0`, `<= 8.33 ms`, Light/Dark Multi-Res)
Serve production `dist/` on `http://127.0.0.1:4178` (never Vite HMR) and execute `python3 scripts/qa_verify_localhost.py` with guaranteed `finally:` teardown of server, browser, and temp profiles:
- **Viewport x Theme Matrix (6 combinations):** `1440x900`, `1280x800`, and `420x844` in Light (`#f5f5f7`) and Dark (`#000000`).
- **Layout & Visual Gates:**
  - `CLS = 0` on boot, tab switch, popover open, month navigation (42-cell grid), and accordion expand/collapse.
  - `0 px` horizontal overflow (`scrollWidth <= innerWidth`) and `0 px` floating occlusion.
  - `>= 24 px` physical hit targets across interactive controls.
  - Persistence check across `page.reload()` (favorites, new/edited events, mail read/archive/reply state).
  - `0` console errors, `0` uncaught `pageerror`, `0` unexpected failed network requests.
- **120Hz Motion & Performance Gate:**
  - Interactive frame work time `<= 8.33 ms/frame` (p95 during tab glides, popover opens, drawer/sheet transitions, calendar switching).
  - GPU-only animated properties (`transform`, `opacity`, `clip-path`, CSS Grid `0fr <-> 1fr`); zero animated `filter: blur(...)` or `box-shadow` transitions; `0%` idle animation CPU.
  - `prefers-reduced-motion: reduce` resolves transitions immediately.
- Visually inspect every freshly captured PNG before proceeding.

### S5 — Independent Adversarial Judge (`>= 95/100` & `0` Vetoes)
Executed by an independent reviewer (Orchestrator or dedicated Judge — **never** the author of the code under review):
1. **Binary Hard Veto Gate (Check First):** Audit screenshots, DOM telemetry, exit animations, and code diffs against every rule in `.agents/rules/craft-and-vetoes.md`. Any single veto failure = **automatic FAIL**.
2. **Dual Craft Score (`>= 95/100` on BOTH):**
   - **Score A — Design Fidelity, Clarity & Campus Utility:** `>= 95 / 100`
   - **Score B — Reliability, Motion Fluidity & Measured Speed:** `>= 95 / 100`
   - **Defect Ceiling:** `0` P0, `0` P1, `0` console/page/network errors.
3. **Forensic Evidence Audit:** Confirm fresh exit codes (`0`), clean `git diff` (no debug logs, no secrets, no private leaks, every `src/` file `<= 300` lines), and newly generated screenshots.

### S6 — Self-Healing Fix Loop (2-Attempt Circuit Breaker)
When S3, S4, or S5 fails:
- **Attempt 1 (Root-Cause Fix):** Reproduce failure, inspect raw DOM/computed styles/logs, identify root cause (never `setTimeout` patches or cosmetic masks), assign disjoint micro-fixes with Section 5 injected, then re-run S3 -> S4 -> S5.
- **Attempt 2 (Structural Isolation):** Perform minimal A/B isolation if the defect persists, apply a clean structural fix, and re-run S3 -> S4 -> S5.
- **Circuit Breaker Trip (after Attempt 2 still fails):**
  - **HARD STOP — zero 3rd autonomous retry.**
  - Never weaken assertions, raise `8.33 ms` / `CLS = 0` / `<= 300 L` / `>= 95/100` limits, skip tests, or silence errors.
  - Kill stray preview/browser processes and emit a **Blocker Escalation Report** containing: (a) failing gate and `file:line`, (b) root-cause findings from Attempts 1 and 2, (c) telemetry/screenshot references, and (d) 2 concrete next-step options.

### Teardown & Memory Update (On PASS)
- Verify zero stray Vite/Chromium child processes and remove temporary profiles.
- Update `MEMORY.md` (`< 100` lines) only for durable ADRs or newly verified gotchas.

---

## 5. Mandatory Worker Brief Injection Payload (Modes 2 & 3)

Paste this block verbatim into every worker prompt that modifies `src/` or `scripts/`:

```markdown
### Mandatory Folio Craft & Hygiene Contract
- **Write Scope (STRICT):** Edit ONLY `<explicit file list>`. Touch ZERO other files. Do NOT run `tsc`, `vitest`, `vite build`, or browsers.
- **Hygiene:** Keep every `src/` file `<= 300` lines (target `<= 250`). Strict TypeScript (`0` `any`, `0` `@ts-ignore`, `0` `@ts-nocheck`, no unused locals/params). Zero secrets, real emails, personal names, private workspace references, or hardcoded macOS user paths.
- **Design Tokens:** Use semantic CSS tokens from `src/styles/tokens.css` (Light `#f5f5f7`/`#ffffff`/`#1d1d1f`/`#0066cc`; Dark `#000000`/`#161617`/`#1d1d1f`/`#f5f5f7`/`#2997ff`). Single contour (no box-in-box), `tabular-nums` on numerals, WCAG AA contrast, neutral `:focus-visible` ring, flat `.js-field` input focus with `box-shadow: none` (zero blue focus boxes or outer glow).
- **Controls & Layout:** Strictly 3 tabs (`Resources`, `Calendar`, `Mail`). ZERO native `<select>` (use `AppSelect`). ZERO native `<input type="date">` (use fixed 6-row 42-cell `DatePickerPopover`, `0 px` vertical jump). `0 px` horizontal overflow (`1440x900`, `1280x800`, `420x844`), `0 px` floating occlusion, `>= 24 px` hit targets, `<= 4` text elements per compact zone, zero colored status dots, zero filler subtitles.
- **Motion & 120Hz Guardrails:** Smooth GPU exit on every dismiss (never hard `0 ms` unmount). Animate `transform`, `opacity`, `clip-path`, or Grid `0fr <-> 1fr` (`.js-grid-expand`) only. ZERO `layoutId`, ZERO `AnimatePresence mode="wait"`, ZERO `height: "auto"` in TS/TSX motion props. Omit `transitionEnd: { transform: "none" }` on Motion v12 `animate` states (use `transform: none` only at the end of CSS `@keyframes`) and honor `prefers-reduced-motion: reduce`.
- **Persistence:** State changes persist through `workspaceStore` (`cosmo-folio.workspace.v1`) across tab switches and page reloads.
```
