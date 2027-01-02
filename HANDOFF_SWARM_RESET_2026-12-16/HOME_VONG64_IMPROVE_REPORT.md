# UI-HOME vòng64 — /IMPROVE (improve-0 → improve-2)

Lane UI-HOME, 2026-12-17 08:14–08:23Z. Repo has no git; every claim below is a
static measurement or a compiler/linter exit. **NO_BROWSER**: no rendering,
router or SSR claim follows from anything here.

Scripts (new for this loop): `$JCODE_SCRATCH_DIR/home64/`
`home64-quality.cjs` (metrics), `home64-gate.cjs`, `home64-deadlink.cjs`,
`home64-regression.cjs` (driver). All four passed `node --check`.

## 1. Review of the inherited edit (worker `deer`, 07:35–07:37Z, no report)

Four files were modified before that worker died: `app/page.tsx`,
`app/sections/page.tsx`, `app/login/[section]/SectionLoginClient.tsx`,
`app/not-found.tsx`. `app/layout.tsx` and `app/login/[section]/page.tsx` untouched.

What the edit actually did — proven class-only:

- Element sequence and line numbers are unchanged. Every control sits on the same
  line as in the pre-edit measurement (page 112/125/131/217/249/282, sections
  112/126/211/237/243/252), control count stays 28, and the DOM-skeleton hash
  (all `className` values stripped) and the literal-JSX-text hash are identical
  before and after my own edits (`struct=`/`text=` in `p0.log` == `p2.log`).
- page.tsx: 6 controls gained `focus-visible:*`; the `/` logo also gained
  `hover:opacity-90`; `bg-[#f6f9fc]` (line 109) became `bg-slate-50`.
- sections/page.tsx: the same 6 + 1 pattern, same background replacement.
- SectionLoginClient: all 7 controls gained `focus-visible:*`; two mains
  (155/162) lost `bg-[#f6f9fc]`; inputs untouched.
- not-found: only the main background changed (its single Link already had a ring).

Verdict: type-valid and structurally safe, but two of its choices are wrong and
were corrected (below). No text, no i18n key, no routing, no handler changed.

## 2. Two defects found in the inherited edit, and the minimal fix

**(a) Focus contrast regressed.** The edit replaced the browser's default focus
outline on 19 controls with a 4px `ring-*-200`: 1.34:1 (blue-200) / 1.21:1
(emerald-200) against the page surface. WCAG 2.2 2.4.11 (AA) needs 3:1. Nine
pre-existing rings used the same weak token, so 30 rings total were below 3:1.
Also every other lane already uses `ring-2` + `*-500` (admin, doctor, hospital,
clinic-2d), so the Home family was the only outlier.

Fix (class-only): `focus-visible:ring-4 ring-blue-200` → `ring-2 ring-blue-500`,
`ring-emerald-200` → `ring-2 ring-emerald-600` (emerald-500 is 2.56:1 and would
still fail), and the two inputs `focus:ring-4 ring-blue-100` → `focus:ring-2
ring-blue-500`. Measured: 30 rings below 3:1 → **0**, minimum ratio 3.48
(blue-500) / 3.57 (emerald-600). The emerald "continue" buttons had a blue ring
on an emerald surface; they now use the emerald token.

**(b) Background token changed the colour.** `bg-[#f6f9fc]` became `bg-slate-50`,
i.e. `#f6f9fc` → `#f8fafc`. That silently moved these pages off `--background`
(`app/globals.css:4`, `#f6f9fc`, still used by hospital/privacy/queue/register/
verify) while the other family (admin/doctor/opds/check-token) uses `#f8fafc`.
Fix: the five mains now use the existing theme token `bg-background`, which
resolves to `#f6f9fc` — raw hex still 0, and the rendered colour is exactly the
pre-edit value again. (If the utility were ever not generated, `<main>` would be
transparent and `body` is `#f6f9fc`, so the surface is identical either way.)

## 3. improve-1 — extension to sections / login / not-found

| criterion (5 owned files) | pre-deer 07:31Z | post-deer 08:14Z (P0) | final 08:20Z (P2) |
|---|---|---|---|
| controls (button/a/Link) | 28 | 28 | 28 |
| controls without focus indicator | 19 | 0 | **0** |
| controls without hover | 2 | 0 | **0** |
| busy-guarded controls | 3* | 4 | 4 |
| busy-guarded without disabled/aria-disabled | 0 | 0 | **0** |
| busy-guarded without `disabled:cursor-not-allowed` | n/a | 3 | **0** |
| raw hex in className | 5 | 0 | **0** |
| absolute `px` literals | 7 | 7 | **0** |
| `rem` literals | 0 | 0 | **7** |
| arbitrary `[..]` values (now all relative) | 18 | 8 | 8 |
| custom focus rings below 3:1 | ≥9 | 30 | **0** |
| inputs without a focus ring | 0 | 0 | **0** |

\* the pre-edit harness counted only click handlers; the current harness also
counts `type="submit"`. Not comparable, listed for honesty.

improve-1 edits: 6× `text-[10px]` → `text-[0.625rem]`, `rounded-[28px]` →
`rounded-[1.75rem]` (identical at the default 16px root, but now honours user
font scaling), and `disabled:cursor-not-allowed` on the three busy buttons that
lacked it. The remaining 8 `[..]` values are `0.625rem` ×6, `1.75rem`, `0.4em`
— relative units, no absolute pixel lengths left.

## 4. Verification (real exits and timings)

- `node home64-regression.cjs` → `GATE_EXIT:0` in 260 ms:
  `REGRESSION 15/15 PASS`, `AUDIT57 5/5 PASS`, `AUDIT58 6/6 PASS`,
  `AUDIT59 7/7 PASS`, `AUDIT61 6/6 PASS`, `RESULT:PASS`.
  (A1 dictionary parity en=hi=**309**, A3 home/sections key set **36**,
  4 login sections vs 3 portal roles, 0 dead link over 47 sink occurrences.)
- `./node_modules/.bin/tsc --noEmit` → **TSC_EXIT:0**, 31.95 s.
- `./node_modules/.bin/eslint` (6 files) → **ESLINT_EXIT:0**, 39.21 s.
- `.next/lock`: absent before and after. No `next build` was run.

## 5. Hashes

| file | inherited (07:37Z) | after this lane |
|---|---|---|
| app/page.tsx | df94bd73 | **de9bc0a8** |
| app/sections/page.tsx | f5fab258 | **623b9c53** |
| app/login/[section]/page.tsx | db92700d | db92700d (untouched) |
| app/login/[section]/SectionLoginClient.tsx | ae6d407a | **d3ba00e4** |
| app/not-found.tsx | 099ae772 | **98442c8c** |
| app/layout.tsx | afbc9291 | afbc9291 (read-only) |

**For the coordinator's build:** 4 files changed —
`app/page.tsx`, `app/sections/page.tsx`,
`app/login/[section]/SectionLoginClient.tsx`, `app/not-found.tsx`.
All changes are Tailwind class strings on existing elements; class names are
`bg-background`, `ring-2`, `ring-blue-500`, `ring-emerald-600`,
`text-[0.625rem]`, `rounded-[1.75rem]`, `disabled:cursor-not-allowed`.

## 6. Not claimed / deferred

- No browser, no screenshot, no computed-style check. Ring colours were resolved
  from the Tailwind palette by hand and their WCAG ratios computed numerically.
- `bg-background` generation was not verified by a CSS build (coordinator owns
  `next build`); the fallback makes the rendered surface identical regardless.
- Remaining 8 arbitrary values were left relative on purpose; converting them to
  named sizes would change the type scale/radius, which is a design decision.
