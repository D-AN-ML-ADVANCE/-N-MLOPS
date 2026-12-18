# Clinic2D loop74 — independent verification report (session sloth, 2026-12-17 18:43 +07)

Scope checked: `lib/clinic-shared.ts` (new), `app/clinic-2d/Clinic2DClient.tsx`,
`app/clinic-2d/Clinic3DClient.tsx` (read-only, lane 3D), data/page/3D files, i18n parity.
Method: static + transpiled execution (TypeScript 5.9.3 `transpileModule`), **no browser, no build**.

## Concurrency note (important for the coordinator)

Two workers were editing the same lanes concurrently in this window. Edits I measured:

| Time (+07) | Event |
|---|---|
| 17:34:03 | `lib/clinic-shared.ts` created by another worker |
| 17:38:10 | `Clinic2DClient.tsx` switched to imports |
| 17:59:06 | `clinic-shared.ts` + `Clinic3DClient.tsx` rewritten (text repair, see below) |
| 18:11:37 | lane 3D adopted `clinic-shared` with `{ simulationNote: true }` |

I made **no source edits**; the lane's target state already existed on disk, so I verified it.

## 1. Behavior identity of the extraction (2D) — measured live at 17:47Z, pre-fix snapshot

Compared the new module against the pre-refactor inline block (2D and 3D blocks were byte-identical):

| Check | Result |
|---|---|
| `roomStatusText` 48/48 rooms | 0 mismatches |
| `sortRooms` 5 sorts × 14 queries × 4 zones × 7 categories = 1960 cases | 0 order mismatches |
| reference semantics (`relevance` returns input ref, others return new array) | 1960/1960 |
| `waitTone` grid 31×6 = 186 cells (+ anchors 0/9/10/19/20/25) | 0 mismatches |
| `LIST_SORTS` | 5/5 deep-equal to old copy |
| module purity (React/DOM/fetch/storage/env) | 0 hits |

## 2. Text repair found in the same diff (user-visible, must be known before build)

Three UI strings had literal redaction tokens (`[ADDRESS]`, `[PERSON_NAME]`) written into the
source by an earlier agent that copied its own redacted tool output. They were repaired at 17:59:06:

| Before (on disk) | After |
|---|---|
| `Liên [ADDRESS] nhất` | `Liên quan nhất` |
| `[ADDRESS] mở cửa · ~N đang chờ` | `Hiện mở cửa · ~N đang chờ` |
| `Đang mở cửa · không [PERSON_NAME] chờ` | `Đang mở cửa · không có người chờ` |

Evidence: transpiled 17:48 artifact contained the tokens (3 occurrences); the old dev chunk
(`.next/dev/server/chunks/ssr/frontend_117lb-f._.js:127-129`, mtime 2026-12-13) shows the same
corruption, so it had been shipping in dev for days. Repo-wide scan now: **0 tokens** in source
(1 remaining hit is an old handoff markdown, `_header_filters_handoff/HANDOFF-header-filters.md`).
This is a fix, not a regression, but it changes visible copy.

## 3. Regression gates (re-run on current content, all in-lane)

| Gate | Result |
|---|---|
| BN-2 markers / occurrences / census | **8 / 8 / 25** (census now spans Client + shared) |
| filter matrix 4 zones × 7 categories | 28/28 cells match independent filter; 48 distinct ids; membership errors 0 |
| nearest/related, 48 rooms | 0 violations, 0 empty, related counts 5-6 |
| search/identity | 15/15 cases PASS (incl. `.*`, unicode, whitespace, empty) |
| refs/ids/htmlFor/svg group | 0 dangling, 0 dup, conditional guards equivalent; 1 informational unreferenced id `clinic-route-steps` (pre-existing) |
| keyboard vs sr-only help parity | 8/8 groups, 0 handled-not-mentioned |
| motion-reduce | 0 missing, 0 unguarded (4 CSS/timer + 1 JS guarded) |
| contrast (AST, ancestor-aware) | 10 raw flags, 0 unresolved — all are icons (`h-4 w-4`, aria-hidden), translucent `bg-white/20` chips, or inline `CAT_STYLE.solid`; **0 AA text failures** |
| hover duplicate backgrounds | 0 |
| cross-id 2D↔3D | 48/48 ids; 0 ids foreign to 2D; exit 1 only from the **pre-existing** `missingFurniture: ["p106"]` (documented §13.9, fallback parity true) |

## 4. i18n parity

`EN=310 HI=310`, enOnly/hiOnly = 0/0, dup = 0/0, `a11y.skipToContent` present in both.
Baseline moved 309→310 as pre-announced.

## 5. Type/lint

| Command | Result |
|---|---|
| `./node_modules/.bin/tsc --noEmit` | exit 1, 14.5 s — **1 error, out of lane**: `app/doctor/page.tsx(547,27) TS2304: Cannot find name 't'` (Ops lane, edited 18:04) |
| tsc errors in clinic-2d / clinic3d / lib | **0** |
| `eslint` on 9 files (Client2D, Client3D, page, data, shared, scenery, furniture3d, furnitureSpec, sceneSpec) | **exit 0**, 48.5 s |

## 6. Frozen state (sha256|8, md5|8, bytes, mtime)

```
f7ec2afc 8028a29e 160012 17:38:10  app/clinic-2d/Clinic2DClient.tsx   (was 9c1c9fc8 / 161624)
f0d269fd cf32bb13  86270 18:11:37  app/clinic-2d/Clinic3DClient.tsx   (lane 3D, adopted shared)
dfd4fa5b 099540ef    406 2026-12-13 app/clinic-2d/page.tsx            (untouched)
7a8b8f75 3eb49365  42906 11:01:05  lib/clinic2d-data.ts               (untouched)
408e1857 3de1cb1b   2506 17:59:06  lib/clinic-shared.ts               (new)
203c29a3 4a4b2dcf  39704 15:29:44  clinic3d/scenery.tsx               (lane 3D, unchanged)
0f59bdfb af7b4694  12260 15:28:09  clinic3d/furniture3d.tsx           (unchanged)
0ebb2d2d 903fb240  30612 2026-12-14 clinic3d/furnitureSpec.ts         (unchanged)
dc7907bc ba1376f5  24657 2026-12-16 clinic3d/sceneSpec.ts           (unchanged)
```

`.next/lock` absent; 0 `.bak`/`.orig` created by this lane.

## 7. Residual risk / follow-ups

1. **3D must keep passing `{ simulationNote: true }`.** Shared's default is `false` per the approved
   API, and the measured pre-refactor text **did** carry " (minh họa)"; the 18:11 3D edit passes
   `true` (3 call sites), so behavior is preserved. A future 3D call without opts would silently
   drop the BN-2 label.
2. `CAT_STYLE` is still duplicated in both clients (identical). Deferred by scope; next candidate
   for `clinic-shared` without touching 3D this round.
3. The one global `tsc` error (`app/doctor/page.tsx:547`) belongs to the Ops lane and blocks a
   clean global build at this moment.
