# UI-HOME vòng69 — static CLS/LCP risk census

2026-12-17 11:00–11:06Z. Static inspection only (**NO_BROWSER**): no LCP, CLS or
computed layout value is measured or claimed. Everything below is a count of
source constructs plus height arithmetic on the real utility classes.

Harness (new): `$JCODE_SCRATCH_DIR/home69/home69_cls.cjs` — `node --check` OK,
exit 0 (`RESULT:PASS`).

Scope: `app/page.tsx`, `app/sections/page.tsx`,
`app/login/[section]/page.tsx`, `SectionLoginClient.tsx`, `app/not-found.tsx`.
`app/layout.tsx` is read-only and only inspected for the font path.

## 1. (1a) Media elements — measured result: none

| kind | count | missing width/height or aspect | missing alt | missing loading/priority |
|---|---|---|---|---|
| `<img>` / `<Image>` | 0 | 0 | 0 | 0 |
| `<iframe>` / `<embed>` / `<video>` | 0 | 0 | 0 | 0 |
| CSS `background-image` / `bg-[url(...)]` | 0 | n/a | n/a | n/a |

Consequence: there is **no image LCP candidate and no image-driven CLS** on these
pages. The largest above-the-fold element is text (`h1`, card headings); the logo
is a `<div>` with the letter "Q", the badges are emoji characters, so nothing
needs intrinsic dimensions.

Font path (read-only): `app/layout.tsx` loads Geist/Geist_Mono through
`next/font/google` (self-hosted at build time, automatic fallback metrics, no
render-blocking `fonts.googleapis.com` `<link>`). No third-party font request is
issued at runtime.

## 2. (1b) Above-the-fold blocks whose height depends on async data — measured: 0

| construct | occurrences |
|---|---|
| `skeleton` / `animate-pulse` / placeholder blocks | 0 |
| `Suspense` boundaries | 0 |
| mount-time `fetch()` in these pages | 0 |

The only network call in the lane is `fetch("/auth/staff-login")` inside the
login submit handler (`SectionLoginClient.tsx:110`), i.e. after a user action, so
it cannot shift the first paint. There is no route-level `loading.tsx` for these
pages either. **Nothing to reserve: the three criteria land at 0.**

## 3. (1c) Separately measured: post-hydration *session* blocks (not async data)

These are not skeleton/placeholder blocks; they are client-state branches that
flip once `useHydrated()` reads storage. Reported because they are the only
height-changing conditionals above the fold.

| file | line | conditional | height delta |
|---|---|---|---|
| app/page.tsx | 182, 187 | signed-in badge chips (inside the 44px icon row) | 0 (badge is shorter than the icon) |
| app/page.tsx | 214 | patient card actions: 2 controls in both states | 0 |
| app/page.tsx | 248 | portal card actions: 1 control → 2 controls | **+46 px** |
| app/sections/page.tsx | 176, 181, 208, 242 | same structure | 0 / **+46 px** |
| SectionLoginClient.tsx | 194 | patient session panel appears above the hint | **+180 px** |

Height model (from the actual utilities, nothing invented):

```
primary control   py-3  + text-sm -> 12*2 + 20 = 44 px
secondary control py-2.5+ text-xs -> 10*2 + 16 + 2 border = 38 px
gap-2 = 8 px
portal card: 44 -> 44+8+38 = 90 px  (delta 46)
patient card: 90 -> 90             (delta 0)
login panel: 20 + 44 + 12 + 38 + 8 + 32 + 2 + 24(mb-6) = 180 px
```

**Decision: no reservation added, and why.** Reserving is the only CSS-level fix
that does not change content, but the price is paid by the majority state:

- `min-h-24` (96px) on the portal action stack would make both states 96px (delta
  0), but every *anonymous* visitor — the dominant case — would get 52px of
  permanent empty space at the bottom of all three portal cards.
- Reserving the login panel would put 180px of blank space above the form for
  every visitor who is not a returning patient.

The instruction was to size a reserve from an existing skeleton; these branches
have no skeleton, and inventing one would add visual content that was not asked
for. The shift is bounded (46px, once per navigation), driven by the visitor's
own stored session, and does not occur at all for anonymous visitors.

If the coordinator prefers CLS-zero over density, the exact patch is one class:
add `min-h-24` to `className="mt-5 flex flex-col gap-2"` in `app/page.tsx` and
`app/sections/page.tsx` (both states then >= 90px -> delta 0). For the login
panel the equivalent reserve is 180px of blank; not recommended — the
alternative would be moving the panel below the form, which is a content-order
change and out of scope.

## 4. Criteria

```
CRITERIA: missingDimensions=0 missingAlt=0 unreservedAsyncBlocks=0
RESULT:PASS
```

## 5. Verification (no source change this round)

- `node home68_skiplink.cjs` → 15/15 checks + 15/15 mutation controls, exit 0.
- `node home68-regression.cjs` → `GATE_EXIT:0`: `REGRESSION 15/15`,
  `AUDIT57 5/5`, `AUDIT58 6/6` (31 sinks, href 22), `AUDIT59 7/7`,
  `AUDIT61 6/6` (47 entries, 0 dead), `A1` en=hi=310, `A3` 37 keys.
- `./node_modules/.bin/tsc --noEmit` → **0**, 20.66 s.
- `./node_modules/.bin/eslint` (5 owned files) → **0**, 33.85 s.
- `.next/lock` absent; no `next build` run by this lane.

## 6. Hashes (unchanged — zero edits)

| file | hash |
|---|---|
| app/page.tsx | f740bc3a |
| app/sections/page.tsx | a3d4ce9d |
| app/login/[section]/page.tsx | db92700d |
| SectionLoginClient.tsx | c603aada |
| app/not-found.tsx | 71c43cda |
| app/layout.tsx | afbc9291 (read-only) |
| lib/i18n.tsx | ef04f42f (A11y's file) |

Nothing to build from this round.
