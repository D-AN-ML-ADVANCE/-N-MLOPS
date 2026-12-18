# UI-HOME vòng68 — skip-link label + mechanism proof + mutation controls

2026-12-17 10:36–10:49Z. Two parts, in the coordinator's order: (1) switch the
three labels to the approved key; (2) prove the mechanism with a harness and
negative controls; (3) raise the gate parity constant 309→310 and the
home/sections literal-set constant 36→37 (both ordered by the DM).

Static inspection only (**NO_BROWSER**): fragment navigation itself was not
executed.

Harness (new): `$JCODE_SCRATCH_DIR/home68/home68_skiplink.cjs` — `node --check`
OK, exit 0, 15 checks + 15 mutation controls.

## 1. Label switch (text only)

| file | before | after |
|---|---|---|
| app/page.tsx:114 | `{t("sections.title")}` | `{t("a11y.skipToContent")}` |
| app/sections/page.tsx:114 | `{t("sections.title")}` | `{t("a11y.skipToContent")}` |
| SectionLoginClient.tsx:167 | `{t(TITLE_KEYS[section])}` | `{t("a11y.skipToContent")}` |

Verified per file on the skip-link block only: new label present, old expression
absent, no other key touched (`sections.title` is still the h1,
`TITLE_KEYS` still drives the login heading). `lib/i18n.tsx` untouched by this
lane: **ef04f42f**, en 310 / hi 310, identical key sets.

## 2. Mechanism checks T1–T5 (3/3 pages)

| file | T1 target | T2 first focusable | T3 hidden+reveal+no aria-hidden | T4 target not tabbable | T5 approved label |
|---|---|---|---|---|---|
| app/page.tsx | PASS | PASS | PASS | PASS | PASS |
| app/sections/page.tsx | PASS | PASS | PASS | PASS | PASS |
| SectionLoginClient.tsx | PASS | PASS | PASS | PASS | PASS |

Evidence:
- **T1** `skipLinks=1 mains#main=1 dupIds=[]` — the `#main` target exists exactly
  once in the same file and no id is duplicated.
- **T2** first focusable in source order is the skip link:
  page `<a>@110, <Link>@119, <Link>@132`; sections `<a>@110, <Link>@119,
  <Link>@133`; login `<a>@163, <Link>@172, <button>@199`. `<Link>` counts as
  focusable (renders `<a href>`); the first harness version missed it (fixed, §5).
- **T3** `-translate-y-24=true focus:translate-y-0=true`, no `aria-hidden` on the
  link or ancestors.
- **T4** exactly one `<main id="main">`, `tabIndex=none`, 0 positive tabIndex.
- **T5** `a11y.skipToContent` exists in both dictionaries, is the skip link's
  label, and no old label expression remains in the block.

## 3. Mechanism relied on

`<a href="#main">` → URL gains `#main` → the UA scrolls the target into view and
sets the **sequential focus navigation starting point** to `<main id="main">`, so
the next Tab continues at the first focusable inside the content (header logo),
not at the top. `<main>` deliberately has no `tabindex`: `tabIndex={-1}` is also
valid and would move DOM focus to the landmark, but it can paint a page-wide
outline that cannot be verified without a browser; T4 pins the invariants the
spec path depends on.

## 4. Mutation controls (15/15 PASS, 5 per page)

| mutation | expected failures | actual |
|---|---|---|
| M1 remove `id="main"` | T1 + T4 | `[T1,T4]` |
| M2 remove `focus:translate-y-0` | T3 | `[T3]` |
| M3 move skip link after `</main>` | T2 | `[T2]` |
| M4 `tabIndex={3}` on `<main>` | T4 | `[T4]` |
| M5 wrong label key | T5 | `[T5]` |

M1 necessarily breaks T4 too (both assert the same id); that collateral is
declared in the expected set rather than hidden.

## 5. Harness fix recorded

T2 initially ignored Next's `<Link>` (only `<a>` matched), so it listed buttons
as the runner-up. Fixed by treating `<Link>` as focusable; the conclusion did not
change, the evidence is now correct.

## 6. Gate constants updated (ordered in the DM, no threshold relaxed)

- `A1` dictionary parity 309 → **310**, still asserting en = hi.
- `A3` used-key set in page/sections 36 → **37**, and it now additionally
  asserts the delta is exactly `a11y.skipToContent` (the coordinator-ordered
  label switch). Every other threshold unchanged.

`GATE_EXIT:0` 0.39 s: `REGRESSION 15/15`, `AUDIT57 5/5`, `AUDIT58 6/6`
(31 sinks: router 9, href 22, incl. the 3 `#main` anchors),
`AUDIT59 7/7`, `AUDIT61 6/6` (47 entries, 0 dead), `A13` 0 hardcoded text.

Other invariants unchanged: contrast 82 pairs / **1** below (decorative "404"),
motion 32 transitions / **32 guarded / 0 unguarded**, quality 31 controls /
0 focus-or-hover gaps / 33 focus rings all >= 3:1.

## 7. Verification

- `./node_modules/.bin/tsc --noEmit` → **0**, 51.65 s.
- `./node_modules/.bin/eslint` (5 owned files) → **0**, 65.91 s.
- `.next/lock`: absent. No `next build` run by this lane.

## 8. Hashes

| file | v67 | v68 |
|---|---|---|
| app/page.tsx | 2371e249 | **f740bc3a** |
| app/sections/page.tsx | 9bba58eb | **a3d4ce9d** |
| app/login/[section]/page.tsx | db92700d | db92700d (untouched) |
| SectionLoginClient.tsx | 7cc211f4 | **c603aada** |
| app/not-found.tsx | 71c43cda | 71c43cda (untouched) |
| app/layout.tsx | afbc9291 | afbc9291 (read-only) |
| lib/i18n.tsx | ef04f42f | **ef04f42f** (A11y's file, unchanged) |

**Build:** 3 files changed — `app/page.tsx`, `app/sections/page.tsx`,
`app/login/[section]/SectionLoginClient.tsx`. Diff is one label expression per
file (`t("sections.title")` / `t(TITLE_KEYS[section])` → `t("a11y.skipToContent")`).
