# UI-HOME vòng65 — /IMPROVE #2: text contrast (WCAG AA)

2026-12-17 08:33–08:40Z. Static measurement only (**NO_BROWSER**): no rendering,
no computed style, no screenshot. Numbers come from the Tailwind palette and the
WCAG 2.x relative-luminance formula.

Script (new): `$JCODE_SCRATCH_DIR/home65/home65_contrast.cjs` (`node --check` OK).
It builds the JSX element tree, resolves each element's text colour, nearest
background in the ancestor chain, effective font size and weight, composites
`/NN` opacity over white, then applies 4.5:1 (normal) / 3:1 (large = >=24px, or
>=18.66px with weight >=700). Variant prefixes (`hover:`, `focus:`, `sm:` …) are
ignored. Threshold and criteria were fixed before the edit.

Harness fix recorded: `<Link>` (Next component) was first treated as the HTML
void `<link>`; correcting that moved 72 resolved / 14 unresolved to
**79 resolved / 0 unresolved**. The first run's figure is not used anywhere.

## 1. Measurement before

79 pairs resolved, 0 unresolved, **12 below threshold**:

| file:line | element | pair | ratio | need |
|---|---|---|---|---|
| not-found:47 | `<p>` 404 | slate-200 on background | 1.17 | 3 (60px w900, large) |
| page:277 | issuedNote | slate-400 on background | 2.43 | 4.5 (12px w400) |
| sections:271 | issuedNote | slate-400 on background | 2.43 | 4.5 |
| SectionLoginClient:292 | security note | slate-400 on background | 2.43 | 4.5 |
| page:118 | tagline | slate-400 on white/90 | 2.56 | 4.5 (10px w600) |
| sections:118 | tagline | slate-400 on white/90 | 2.56 | 4.5 |
| page:209 | patient continue button | white on emerald-600 | 3.77 | 4.5 (14px w700) |
| page:227 | patient CTA link | white on emerald-600 | 3.77 | 4.5 |
| sections:203 | patient continue button | white on emerald-600 | 3.77 | 4.5 |
| sections:221 | patient CTA link | white on emerald-600 | 3.77 | 4.5 |
| SectionLoginClient:192 | continue-as-patient | white on emerald-600 | 3.77 | 4.5 |
| SectionLoginClient:262 | error banner | rose-600 on rose-50 | 4.28 | 4.5 |

Unresolved: none. Seven containers carry a background but no own colour
(header/section/`main`/login card); they inherit `text-slate-900` / body
`#0f172a`, i.e. 16.9–17.85:1, so no hidden pair escapes the count.

## 2. Fix (text only, nearest shade that passes, no bg/brand change)

- 5× `text-slate-400` → `text-slate-500`: 4.504:1 on `#f6f9fc`, 4.759:1 on
  white (page:118, page:277, sections:118, sections:271, login:292).
- 1× `text-rose-600` → `text-rose-700` on `bg-rose-50`: 4.28 → 5.72:1
  (login:262).
- No other class touched; no background, no text node, no key, no DOM change.

Proof it stayed class-only: the v64 structural fingerprint (all `className`
values stripped) and the literal-JSX-text hash are **identical** before and
after (`home64-quality.cjs`, `diff` of `struct=`/`text=` → no output).

## 3. Measurement after

79 pairs resolved, 0 unresolved, **6 below threshold** — every one is
intentional and explained:

| file:line | pair | ratio | decision |
|---|---|---|---|
| not-found:47 | slate-200 on background, 60px w900 | 1.17 | kept: the giant "404" is pure decoration (WCAG 1.4.3 incidental/decoration exception); the same information is in the `<h1>` (`notFound.title`) directly below it. No shade above slate-200 keeps the faded look. |
| page:209, page:227, sections:203, sections:221, login:192 | white on emerald-600, 14px w700 | 3.77 | kept: the only fixes are a background change (emerald-600 → emerald-700 = 5.48:1) or a black label (5.57:1) or >=18.66px text. All three are explicitly out of scope this round (no bg/brand change, no design/size change). Needs a coordinator decision; also affects queue/register, which use the same emerald-600 + white pattern. |

Everything else is >=4.5:1 (muted notes now 4.50/4.76, plain body 16.9+,
blue/emerald/violet accents 4.8–6.5).

## 4. Verification (real exits)

- `node home65-regression.cjs` → `GATE_EXIT:0` 1.2 s: `REGRESSION 15/15`,
  `AUDIT57 5/5`, `AUDIT58 6/6`, `AUDIT59 7/7`, `AUDIT61 6/6` (47 sink
  occurrences, 0 dead), parity 309/309, key set 36, 4 login sections vs 3 roles.
- `./node_modules/.bin/tsc --noEmit` → **0**, 39.75 s.
- `./node_modules/.bin/eslint` (5 owned files) → **0**, 29.12 s.
- `.next/lock`: absent. No `next build` run.

## 5. Hashes

| file | v64 | v65 |
|---|---|---|
| app/page.tsx | de9bc0a8 | **039dfc7f** |
| app/sections/page.tsx | 623b9c53 | **ed49cf5c** |
| app/login/[section]/page.tsx | db92700d | db92700d (untouched) |
| app/login/[section]/SectionLoginClient.tsx | d3ba00e4 | **c692dc10** |
| app/not-found.tsx | 98442c8c | 98442c8c (untouched) |
| app/layout.tsx | afbc9291 | afbc9291 (read-only) |

**Build:** 3 files changed — `app/page.tsx`, `app/sections/page.tsx`,
`app/login/[section]/SectionLoginClient.tsx`. Class-only diff:
`text-slate-400` → `text-slate-500`, `text-rose-600` → `text-rose-700`.

## 6. Approved CTA policy applied (coordinator decision, 08:46Z)

Policy: a primary action surface with white text uses `bg-emerald-700` (same
hue, one shade darker). Applied to the five emerald CTAs in the Home lane —
`page.tsx:213,229`, `sections/page.tsx:207,223`,
`SectionLoginClient.tsx:196`: `bg-emerald-600` → `bg-emerald-700` and, so hover
stays distinguishable, `hover:bg-emerald-700` → `hover:bg-emerald-800`.
There was no `active:bg-emerald-*` in these files, so nothing to adjust there.

| pair | before | after |
|---|---|---|
| white on emerald (button/link, 14px w700) | 3.77:1 (fail) | **5.48:1 (pass)** |
| white on hover surface | 5.48:1 | **7.68:1** |

Re-measured: 79 pairs resolved, 0 unresolved, **1 below threshold** — only
`not-found.tsx:47` `text-slate-200` 1.17:1 (decorative "404", intentionally
kept; the same information is in the `h1`).

Verification after this change: `GATE_EXIT:0` 0.12 s (`REGRESSION 15/15`,
`AUDIT57 5/5`, `AUDIT58 6/6`, `AUDIT59 7/7`, `AUDIT61 6/6`), `TSC_EXIT:0`
14.22 s, `ESLINT_EXIT:0` 21.89 s, `.next/lock` absent. Structural + text
fingerprints still identical to v64: class-only.

Hashes after the CTA change: `page.tsx` **d790abc5**, `sections/page.tsx`
**d12af16e**, `SectionLoginClient.tsx` **fece06e1**; `login/[section]/page.tsx`
db92700d, `not-found.tsx` 98442c8c, `layout.tsx` afbc9291 unchanged.
