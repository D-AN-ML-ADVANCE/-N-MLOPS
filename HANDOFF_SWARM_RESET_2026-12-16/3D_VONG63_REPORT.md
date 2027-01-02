# 3D lane vòng63 — SkipLink + main#main, WebGL context loss/restore, full re-verify
Session: spider · 2026-12-17 19:20 → 2026-12-18 10:10 +07 · repo `frontend/`
Mode: static + transpiled execution of extracted real source. **NO_BROWSER**, no runtime/visual
claim, no `next build`, `.next/lock` absent.

## 0. Byte-delta proof of the loop (no prose needed)

Each edited file was reversed by exactly the v63 edits and re-hashed against the loop62 freeze.
`v63_delta_proof.js`: **D1/D2/D3 PASS, FAIL=0**.

```
ClinicScene.tsx    4e6ba0e7  - interface props (4 lines)      -> 6c7b0184  MATCH
Clinic3DClient.tsx 2c2d0724  - 8 named edits                  -> 20408ad8  MATCH
ClinicSceneR3F.tsx 9c62c29b  - 4 named edits                  -> e3bd1bc5  MATCH
```

No other byte moved, and every anchor had to match or the script fails loudly.

## A. SkipLink is the first focusable element; single `<main id="main">`

Change confined to the shell `Clinic3DClient.tsx` (page.tsx untouched, as ordered):

- `<>` + `<SkipLink />` rendered **before** `<main id="main" lang="vi">`.
- The pre-existing in-page link `href="#clinic-room-list"` is kept as the second focusable.
- `SkipLink` is the shared client component (`components/SkipLink.tsx`, `f3dc44cb`): `href="#main"`,
  label `t("a11y.skipToContent")` (parity 310 has it in EN+HI).

`v63_skip_main.js`: **13/13 PASS**.

| Check | Measurement |
|---|---|
| S1 first focusable | `SkipLink@24`, next focusable is `<a@145` (the room-list skip) |
| S2 ordering | SkipLink index < `<main` index |
| S3 main count | open=1, close=1, in returned tree=1 |
| S4 id | `<main id="main" lang="vi"` present |
| S5 nesting | no nested `<main>` |
| S7 resolve | `href="#main"` resolves to an existing id |
| **S8 negative control** | remove `id="main"` in-memory → same resolver returns **false** (the check can fail) |
| S10 | room-list skip link + `id="clinic-room-list"` intact |
| S11/S12 | i18n key + visible-on-focus + focus ring |

## B. WebGL context loss / restore

Behaviour change, all in-lane:

- `ClinicSceneR3F.tsx` now has two **pure exported reducers**, executed by the harness:
  - `applyWebglContextLost(event, state, notify)`: always `preventDefault()`; first loss per mounted
    canvas sets `state.lost`, then notifies once.
  - `applyWebglContextRestored(state, notify)`: only if `mounted && lost`; clears `lost`, notifies once.
- The component wires `webglcontextlost` **and** `webglcontextrestored`, exactly one listener each,
  removed on cleanup. The context-lost path no longer consumes `reportErrorOnce`/`onError` (a lost
  context is recoverable; the permanent error banner stays for real render failures).
- Shell renders a transient `role="status" aria-live="polite"` banner:
  "Đồ họa 3D bị gián đoạn, đang khôi phục… Danh sách phòng bên dưới vẫn dùng được." and clears it on
  restore. The permanent error branch is checked first, so an unrecoverable error still wins.
- `ClinicSceneProps` gains optional `onContextLost?()` / `onContextRestored?()`; the imperative
  `ClinicScene.tsx` (dead renderer, types only) is unchanged at runtime.

Before → after (from code and the v53/v62 latch log): before, a loss reported `onError` once and
there were **0 restored listeners** (no recovery path); after, `preventDefault` + 1 lost listener +
1 restored listener + transient banner.

`v63_context_handlers.js`: **L1–L5 PASS (5/5 latch), M1 control PASS, W1–W6 PASS**, FAIL=0.

| Check | Result |
|---|---|
| L1 one loss | preventDefault=1, lostNotify=1, lost=true, onError=0, raf=0, onReady=0 |
| L2 three losses | lostNotify=1 (idempotent), preventDefault=3, 1 listener add |
| L3 restore after loss | restoredNotify=1, lost=false; second restore adds 0 |
| L4 restore without loss / unmounted | notify=0/0; no onError |
| L5 cleanup | removes 1 lost + 1 restored; post-cleanup dispatch changes nothing |
| **M1 negative control** | delete `preventDefault()` from a copy → L1 predicate becomes false |
| W1–W6 | 1 add/1 remove per event; no error/raf/controls in context path; shell wires both; banner is a polite status and error branch precedes it |

**Verification boundary (explicit):** the reducers and the DOM wiring are verified by execution with
mocked canvas/refs. The GPU actually re-initialising the drawing buffer is three/R3F browser
behaviour and is **not** verified here.

## C. Full re-verify on the merged tree

| Suite | Result | Log |
|---|---|---|
| Static regression (hashes + refs + cleanup + imports) | 43/43 PASS | `v63-regress.log` |
| Context latch + control + wiring (new) | 12/12 PASS (L1–L5 = 5/5) | `v63-latch.log` |
| rAF coalescing / unmount cancel | 19/19 PASS | `v63-raf.log` |
| Allocation probes | 12/12 PASS, FAILURES=0 | `v63-alloc.log` |
| Dispose idempotency | 18/18 PASS | `v63-dispose.log` |
| Cross-id 2D↔3D (X1 48/48) + label sites | 12/12 PASS | `v63-crossid.log` |
| Shared adoption equivalence | 8/8 PASS | `v63-equivalence.log` |
| Canvas a11y census | 26/26 PASS | `v63-canvas.log` |
| SkipLink + main (new) | 13/13 PASS | `v63-skip.log` |
| Byte-delta reversal (new) | 3/3 PASS | inline §0 |

## D. Gates

| Gate | Result |
|---|---|
| `tsc --noEmit` whole project | **EXIT 0** (empty log) |
| `eslint` 8 lane files | **EXIT 0, 0 problems, 0 warnings** |
| `guards/content_integrity.cjs` | **OK**, FILES=41 STRING_LITERALS=7849, 0 tokens / 0 mojibake |
| i18n parity | **EN=310 HI=310**, enOnly/hiOnly 0/0, `a11y.skipToContent` both |
| `.next/lock` | absent |

## E. Hash to build (frozen after all edits)

```
2c2d0724  87751  app/clinic-2d/Clinic3DClient.tsx      (loop62 20408ad8 + skip/main + banner)
9c62c29b  22852  app/clinic-2d/clinic3d/ClinicSceneR3F.tsx (loop62 e3bd1bc5 + context reducers)
4e6ba0e7  28028  app/clinic-2d/clinic3d/ClinicScene.tsx     (loop62 6c7b0184 + type-only props)
203c29a3  39704  app/clinic-2d/clinic3d/scenery.tsx        (unchanged)
0f59bdfb  12260  app/clinic-2d/clinic3d/furniture3d.tsx    (unchanged)
7c6eaa60   6088  app/clinic-2d/clinic3d/sparkLayer.tsx     (unchanged)
89b983b6  10276  app/clinic-2d/clinic3d/cameraRig.tsx      (unchanged)
7b69d11d  37655  app/clinic-2d/clinic3d/controls.ts        (unchanged)
408e1857   2506  lib/clinic-shared.ts                      (unchanged, coordinator-owned)
285c2e02  53582  lib/i18n.tsx                              (unchanged this loop, parity 310)
f3dc44cb    806  components/SkipLink.tsx                   (consumed as-is)
```

## F. Residual / notes

1. `SkipLink` uses the shared blue style while this page is emerald; it is the coordinator-specified
   component and I did not fork it. A page-level `className` override is possible if brand parity
   matters.
2. Real GPU recovery after `webglcontextrestored` remains three/R3F's responsibility; the shell only
   clears its banner. No runtime claim is made.
3. Context loss no longer consumes the one-shot `onError` latch, by design. If GPU restoration is
   impossible, the canvas can remain blank with only the recovering banner; a timeout that escalates
   to the permanent error banner would be a separate product decision.
4. Loop62 cross-lane notes still stand: i18n hash drifted (parity 310 held), `Clinic2DClient` dead.
