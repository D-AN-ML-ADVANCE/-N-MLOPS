# UI-HOME vòng66 — /IMPROVE #3: prefers-reduced-motion

2026-12-17 08:53–08:57Z. Static census only (**NO_BROWSER**): no media-feature
emulation, no rendering, no computed style.

Script (new): `$JCODE_SCRATCH_DIR/home66/home66_motion.cjs` (`node --check` OK).
It counts standalone `transition` / `animate-*` / `duration-*` tokens inside
`className` strings, checks whether the same class string carries a
`motion-reduce:(transition-none|animate-none|duration-0)` guard, greps for
JS-driven motion (`setTimeout`, `setInterval`, `requestAnimationFrame`,
`scrollIntoView`, `scrollTo`, `behavior: smooth|auto`), and scans every `app/**`
CSS file for `scroll-behavior: smooth` / `prefers-reduced-motion`.

## 1. Measured before

| file | transition | guarded | unguarded | animate | duration |
|---|---|---|---|---|---|
| app/page.tsx | 11 | 0 | 11 | 0 | 0 |
| app/sections/page.tsx | 9 | 0 | 9 | 0 | 0 |
| app/login/[section]/page.tsx | 0 | 0 | 0 | 0 | 0 |
| app/login/[section]/SectionLoginClient.tsx | 8 | 0 | 8 | 0 | 0 |
| app/not-found.tsx | 1 | 0 | 1 | 0 | 0 |
| **TOTAL** | **29** | **0** | **29** | 0 | 0 |

- (b) JS-driven motion: **none** in the five files (0 setTimeout/setInterval/
  rAF/scrollIntoView/scrollTo/`behavior: smooth`).
- (c) CSS `scroll-behavior: smooth`: **0 occurrences** across `app/**/*.css`,
  and 0 `prefers-reduced-motion` media queries. `app/globals.css:64`
  (`transition: background-color 5000s ease-in-out 0s`) is the autofill-freeze
  hack: no perceptible motion, and that file is not in this lane's ownership.
- House pattern already in use: Clinic2D writes `transition
  motion-reduce:transition-none` (4 occurrences), so Home now matches it.

## 2. Fix (class-only)

All 29 class strings got `motion-reduce:transition-none` immediately after
`transition`: page 11, sections 9, SectionLoginClient 8, not-found 1. Nothing
else changed — no `animate-*`/`duration-*` existed, no JS motion existed, and
there is no smooth scrolling to switch to `auto`, so no `matchMedia` branch was
needed (adding one would be dead code).

## 3. Measured after

| file | transition | guarded | **unguarded** |
|---|---|---|---|
| app/page.tsx | 11 | 11 | 0 |
| app/sections/page.tsx | 9 | 9 | 0 |
| app/login/[section]/page.tsx | 0 | 0 | 0 |
| app/login/[section]/SectionLoginClient.tsx | 8 | 8 | 0 |
| app/not-found.tsx | 1 | 1 | 0 |
| **TOTAL** | 29 | **29** | **0** |

JS motion still 0; CSS smooth still 0. Text contrast re-measured unchanged:
79 pairs, 0 unresolved, **1 below threshold** — only the decorative
`not-found:47` "404" (1.17:1), kept as decided in vòng65. Structural and text
fingerprints still identical to v64: class-only, no DOM/text/key change.

## 4. Verification (real exits)

- `node home65-regression.cjs` → `GATE_EXIT:0` 0.32 s: `REGRESSION 15/15`,
  `AUDIT57 5/5`, `AUDIT58 6/6`, `AUDIT59 7/7`, `AUDIT61 6/6` (47 sink
  occurrences, 0 dead), parity 309/309, key set 36, 4 sections vs 3 roles.
- `./node_modules/.bin/tsc --noEmit` → **0**, 59.59 s (machine busy with the
  coordinator build at the time).
- `./node_modules/.bin/eslint` (5 owned files) → **0**, 73.53 s.
- `.next/lock`: absent. No `next build` run by this lane.

## 5. Hashes

| file | v65b | v66 |
|---|---|---|
| app/page.tsx | d790abc5 | **d6f7de92** |
| app/sections/page.tsx | d12af16e | **f5fd39f1** |
| app/login/[section]/page.tsx | db92700d | db92700d (untouched) |
| app/login/[section]/SectionLoginClient.tsx | fece06e1 | **014cb5b6** |
| app/not-found.tsx | 98442c8c | **71c43cda** |
| app/layout.tsx | afbc9291 | afbc9291 (read-only) |

**Build:** 4 files changed — `app/page.tsx`, `app/sections/page.tsx`,
`app/login/[section]/SectionLoginClient.tsx`, `app/not-found.tsx`.
Class-only diff: `transition` → `transition motion-reduce:transition-none`
at 29 sites.
