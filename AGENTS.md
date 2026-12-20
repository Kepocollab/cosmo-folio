# Folio (CosmoFolio) — Agent Guide

Compact engineering contract for **Folio**, a local-first Apple Editorial student and community workspace built for **Cosmo Hacks 2026** (*Tech for Student & Community Life*).

## Scope & Architecture

- **Strictly 3 top-level tabs:** `Resources`, `Calendar`, and `Mail`. Do not add extra top-level tabs or backend requirements.
- **Local-first state:** All workspace data persists to `localStorage` under `cosmo-folio.workspace.v1` with a safe in-memory fallback for Node/Vitest.
- **Cross-tab bridges:** Save mail attachments into `Resources`, turn mail threads into `Calendar` events, and link calendar events to study resources.
- **Directory layout:** `src/types/` (domain contracts), `src/data/` (dynamic fictional seed data), `src/lib/` (motion variants & RFC 5545 `.ics` codec), `src/store/` (reactive store), `src/styles/` (tokens, glass, cards, motion, transitions), `src/components/` (custom primitives & tab views), `scripts/` (hygiene, perimeter, and Playwright QA checks).

## Non-Negotiable Rules

- **Line cap:** Every `.ts`, `.tsx`, and `.css` file under `src/` must stay `<= 300` lines (target `<= 250`).
- **Strict TypeScript:** `0` `any`, `0` `@ts-ignore` / `@ts-nocheck`, `noUnusedLocals`, `noUnusedParameters`, `noImplicitAny`.
- **Zero private leaks:** Never commit API keys (`sk-*`, `AIza*`, `ghp_*`, `github_pat_*`), real emails, personal names, private workspace names, or hardcoded local macOS paths.
- **Custom controls & motion:** Never use native `<select>`, native `<input type="date">`, `outline: auto`, `layoutId`, `AnimatePresence mode="wait"`, or `height: "auto"` in TS/TSX motion props. Use `AppSelect`, the fixed 6-row 42-cell `DatePickerPopover`, and compositor-only `opacity` + `translate3d` reveal (`.js-grid-expand`, zero `grid-template-rows` animation).
- **Single-contour craft:** Flat `.js-field` input focus (`box-shadow: none`), neutral `:focus-visible` ring, zero colored status dots, zero filler subtitles, smooth GPU exit on every dismiss, `CLS = 0`, `<= 8.33 ms/frame` target.

## Verification Commands (Run Serially on 8 GB Mac)

Run **strictly one** heavy command at a time and wait for exit code `0`:

```bash
npm run guard
NODE_OPTIONS="--max-old-space-size=1024" npm run typecheck
NODE_OPTIONS="--max-old-space-size=1024" npm test
NODE_OPTIONS="--max-old-space-size=1024" npm run build
python3 scripts/qa_verify_localhost.py
```

- `npm run guard` executes `python3 scripts/check-hygiene.py && python3 scripts/check-perimeters.py` (relative paths + contents across repo, `.agents/skills/*`, `vite.config.ts`, `tsconfig.json`, and `.gitignore`).
- `python3 scripts/qa_verify_localhost.py` serves the built `dist/` bundle on an ephemeral loopback port across `1440x900`, `1280x800`, and `420x844` in Light and Dark themes (`CLS = 0`, `>= 24px` targets with zero exemptions, smooth GPU exits, `0` console/overflow/occlusion errors).

## Mandatory References

Read before planning or editing UI, motion, or cross-cutting code:

- [DESIGN.md](DESIGN.md) — Public design system, Light/Dark tokens, typography, spacing, and accessibility.
- [.agents/rules/design-laws-and-heuristics.md](.agents/rules/design-laws-and-heuristics.md) — Canonical HCI, Gestalt, accessibility, and 120Hz motion rulebook.
- [.agents/rules/craft-and-vetoes.md](.agents/rules/craft-and-vetoes.md) — Hard design vetoes and interaction craft rules (any veto = automatic fail).
- [.agents/skills/apple-editorial-da/SKILL.md](.agents/skills/apple-editorial-da/SKILL.md) — Detailed Apple Editorial layout, token, and motion specifications.
- [.agents/skills/autonomous-level3-workflow/SKILL.md](.agents/skills/autonomous-level3-workflow/SKILL.md) — Triage Gate (Modes 1/2/3), disjoint wave fan-out, QA, adversarial judge, and 2-attempt circuit breaker.
- [MEMORY.md](MEMORY.md) — Compact ADR log and verified repository gotchas.
