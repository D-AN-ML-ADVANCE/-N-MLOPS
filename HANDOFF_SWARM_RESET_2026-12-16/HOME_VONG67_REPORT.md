# UI-HOME vòng67 — /IMPROVE #4: tab order + skip link

2026-12-17 09:06–09:20Z. Static inspection only (**NO_BROWSER**): focus order and
the reveal-on-focus behaviour were not exercised in a browser.

Scripts (new/updated): `$JCODE_SCRATCH_DIR/home67/home67_a11y.cjs` (census),
`home67-quality.cjs` (v64 metrics with a ring regex fix, see §6),
`home67-gate.cjs` / `home67-deadlink.cjs` / `home67-regression.cjs`
(versioned copies, sink inventory updated in §5). All pass `node --check`.

## 1. Measured before

| file | controls | tabIndex>0 | clickable non-interactive bad | skip link | `<main>` id |
|---|---|---|---|---|---|
| app/page.tsx | 11 | 0 | 0 | no | none |
| app/sections/page.tsx | 9 | 0 | 0 | no | none |
| app/login/[section]/page.tsx | 0 | 0 | 0 | no | — |
| SectionLoginClient.tsx | 7 | 0 | 0 | no | none |
| app/not-found.tsx | 1 | 0 | 0 | no | none |

- (a) positive `tabIndex`: **0** (no `tabIndex` at all in the five files).
- (b) clickable non-interactive elements: **0** — all 8 `onClick` handlers sit on
  `<button>` (page 211/219/251, sections 205/213/245, login 194/202).
- (c) pages with >=5 controls: page, sections, SectionLoginClient — **3/3**
  missing both a skip link and `id="main"`.
- (d) focusable inside `aria-hidden="true"`: **0** — the only two
  `aria-hidden` nodes (page:169, sections:163) are the emoji badge divs with no
  focusable descendant.

## 2. Fix

Added one skip link per page with >=5 controls (page, sections, login) and
`id="main"` on the corresponding `<main>`. The link is the first focusable
element, placed **before** `<main>` inside a fragment, so activating it does not
loop back onto itself:

```
<a href="#main"
   className="absolute left-4 top-4 z-50 -translate-y-24 rounded-xl bg-blue-600
              px-4 py-2 text-sm font-bold text-white hover:bg-blue-700 shadow-lg
              transition motion-reduce:transition-none focus:translate-y-0
              focus-visible:outline-none focus-visible:ring-2
              focus-visible:ring-blue-500 focus-visible:ring-offset-2">
```

Visually hidden off the top edge (`-translate-y-24`) and revealed by
`focus:translate-y-0`; no layout impact (absolute). White on blue-600 = 5.17:1,
hover blue-700, focus ring blue-500 (3.48:1, vòng64 standard), transitions obey
prefers-reduced-motion (vòng66 standard).

**Label text** — a new i18n key is not allowed (parity must stay 309, and gate A1
asserts it), and hardcoded JSX text would break A13. So the link is named by its
destination heading, which is already localized in en/hi:
- home + sections: `t("sections.title")` ("Choose your portal")
- login: `t(TITLE_KEYS[section])` (e.g. "Admin sign in")

Nothing else changed: no tabIndex existed to fix, no clickable div, no
aria-hidden focus trap.

`not-found.tsx` intentionally gets no skip link: one control, no header to skip.
`login/[section]/page.tsx` is a pure wrapper with no controls.

## 3. Measured after

| file | controls | tabIndex>0 | clickable bad | skip link | `<main>` id |
|---|---|---|---|---|---|
| app/page.tsx | 12 | 0 | 0 | **yes** | **main** |
| app/sections/page.tsx | 10 | 0 | 0 | **yes** | **main** |
| SectionLoginClient.tsx | 8 | 0 | 0 | **yes** | **(none),main** |

(a) 0 → 0; (b) 0 → 0; (c) 3 missing → **0**; (d) 0 → 0.

Other invariants re-measured after the change: text contrast 82 pairs / 0
unresolved / **1** below (only the decorative "404"), motion 32 transitions /
**32 guarded / 0 unguarded**, quality: 31 controls, 0 without focus indicator,
0 without hover, 0 busy-guard gaps, 0 raw hex, 0 absolute px, 33 focus rings all
>= 3:1.

## 4. Verification (real exits)

- `node home67-regression.cjs` → `GATE_EXIT:0` 0.95 s: `REGRESSION 15/15`,
  `AUDIT57 5/5`, `AUDIT58 6/6`, `AUDIT59 7/7`, `AUDIT61 6/6` (dead link 47
  entries, 0 dead), parity 309/309, key set 36, 4 sections vs 3 roles.
- `./node_modules/.bin/tsc --noEmit` → **0**, 48.58 s.
- `./node_modules/.bin/eslint` (5 owned files) → **0**, 70.19 s.
- `.next/lock`: absent. No `next build` run by this lane.

## 5. Gate criteria updated (not relaxed)

The sink inventory in `AUDIT58 D1` is exact, so it was updated for the three
intentional navigation points rather than loosened:

- expected `href` per file: page 8→9, sections 6→7, login client 4→5
  (total 19→22; 31 sinks).
- `D2` allowed-href list gains `/href="#main"/`; the count in the message is now
  computed, not hardcoded.
- Dead-link resolver ignores `#`-only anchors by construction (it only collects
  hrefs starting with `/`), so its 47 entries and "0 dead" are unchanged.

## 6. Harness fix recorded

`home64-quality.cjs` counted `focus-visible:ring-offset-2` as a ring colour
("offset-2" → unknown token → "below 3:1"). The v67 copy excludes
`ring-offset-*` and adds blue-700/emerald-800 to the palette; that false
positive (3) is why the first post-edit quality run reported 3 bad rings.

## 7. Hashes

| file | v66 | v67 |
|---|---|---|
| app/page.tsx | d6f7de92 | **2371e249** |
| app/sections/page.tsx | f5fd39f1 | **9bba58eb** |
| app/login/[section]/page.tsx | db92700d | db92700d (untouched) |
| app/login/[section]/SectionLoginClient.tsx | 014cb5b6 | **7cc211f4** |
| app/not-found.tsx | 71c43cda | 71c43cda (untouched) |
| app/layout.tsx | afbc9291 | afbc9291 (read-only) |

**Build:** 3 files changed — `app/page.tsx`, `app/sections/page.tsx`,
`app/login/[section]/SectionLoginClient.tsx`. Structural change is exactly
+1 `<a href="#main">` per page and `id="main"` on `<main>`; all other elements,
text and keys are unchanged.
