# CLINIC2D-CLASSIC v80 — route `/clinic-2d/classic`

Date: 2026-12-18 07:50Z · lane CLINIC2D-CLASSIC · no browser, no build, no git.

## What changed

| File | Before | After | Note |
|---|---|---|---|
| `frontend/app/clinic-2d/classic/page.tsx` | absent | **new, 18 lines, `63143fbf`** | server component, metadata |
| `frontend/app/clinic-2d/Clinic2DClient.tsx` | `b98625fd` | **`2898de6e`** | +`SkipLink` import/render, `<main>` → `<main id="main">` |

Untouched (hash re-checked): `Clinic3DClient.tsx` `861d9499`, `app/clinic-2d/page.tsx` `dfd4fa5b`,
`lib/clinic-shared.ts` `408e1857`, `lib/clinic2d-data.ts` `7a8b8f75`, `components/SkipLink.tsx` `f3dc44cb`.

## Step 1 — measured before

`node clinic2d_v79_deadcode.mjs` EXIT:0

```
IMPORTS_OF_Clinic2DClient: 0
IMPORTS_OF_Clinic3DClient: 1   app/clinic-2d/page.tsx:2
DEFAULT_EXPORT_PROPS: none (no props)
METADATA_EXPORT: no (page must supply it)
IDS_2D: 9  (no `main`; no `clinic3d-*`)
```
2D root was `<main lang="vi">` **without id**; its own skip link is
`<a href="#clinic-room-list">` → `#clinic-room-list` (`section id="clinic-room-list"`, line 2202).
Id overlap with 3D (`clinic-room-*`, 7 ids) is irrelevant at runtime: the two surfaces are separate
routes, never co-rendered. `main` was the one id 2D lacked and needed.

## Step 2 — implementation

`Clinic2DClient` now returns a fragment: `<SkipLink />` then `<main id="main" lang="vi">…</main>`.
`classic/page.tsx` renders `<Clinic2DClient />` and exports
`title "Bản đồ phòng khám 2D"`, a distinct description, `openGraph.url` and
`alternates.canonical` both `/clinic-2d/classic`. No layout/logic change in the 2D body.

## Step 3 — proof

### Landmark harness (AST, `typescript` compiler API)

`node clinic2d_classic_landmarks_v80.mjs` → `RESULT: 8/8 checks pass` EXIT:0

```
PASS C1 skip-first (first focusable = <SkipLink>)
PASS C2 href targets (href#=1 ids=10 dangling=[] skipHref=#main)
PASS C3 one main#main (main=1 main#main=1)
PASS C4 no nested main (nested=0)
PASS R1 page renders client / R2 page adds no main / R3 metadata / R4 default return
```

### Negative controls (mutated copies in /tmp, real files untouched)

| Mutation | Result | Exit |
|---|---|---|
| remove `id="main"` | FAIL C2 + C3 (6/8) | 1 |
| remove `<SkipLink />` | FAIL C1, first focusable `<a>` inside main (7/8) | 1 |
| fixture with duplicate + nested `<main id="main">` | FAIL C2 + C3 + C4 (5/8) | 1 |

### Identity / regression unchanged

`node clinic2d_v79_regress.mjs` before and after: both `GATES: 20/20 PASS`.
`G2 identity: status 48/48 | sort 25/25 | waitTone 186/186 | search 14/14`
(25 sort keys over all rooms, 186 waitTone samples; LIST_SORTS labels 5/5).
`G5 refs: ids=9→10 (the new `main`) dup=0 dangling=0`.

### Type/lint on whole project

- `./node_modules/.bin/tsc --noEmit` → `TSC_EXIT:0`, 0 `error TS`
- `./node_modules/.bin/eslint app/clinic-2d/Clinic2DClient.tsx app/clinic-2d/classic/page.tsx` → `ESLINT_EXIT:0`
- `.next/lock` absent (`exit 2`). No `next build` run.

## Not claimed

No browser, no rendered HTML, no screenshot, no focus-order observed in a real UA. All landmark
claims are static AST facts about the source that will render.
