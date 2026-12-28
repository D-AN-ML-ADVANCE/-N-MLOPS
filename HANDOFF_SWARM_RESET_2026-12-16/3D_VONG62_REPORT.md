# 3D lane vòng62 — inherit check, canvas a11y audit, full re-verify
Session: spider · 2026-12-17 19:20–20:05 +07 · repo `frontend/`
Mode: static + transpiled execution. **NO_BROWSER**, no runtime/visual claim, no `next build`.

## 1. Inherited edit left by the dead worker — COMPLETE (proved by hash reversal)

The dead worker's last action was "Add sr-only scene description and reference it" (+4/−1 around
`Clinic3DClient.tsx:748-754`). State on disk when I took over:

| # | Evidence |
|---|---|
| 1 | Wrapper now carries `aria-describedby="clinic3d-kb-help clinic3d-scene-desc"` (line 745). |
| 2 | `<p id="clinic3d-scene-desc" className="sr-only">` exists at line 751, inside the wrapper, 3 lines. |
| 3 | Both referenced ids exist and are unique: static ids=12, duplicates=0. |
| 4 | No dangling `aria-describedby/labelledby/controls` anywhere in the client: refs=6, dangling=0. |
| 5 | Text is factually correct: "gồm **48** khoa phòng" matches `CLINIC2D_ROOMS` = 36 main + 6 west + 6 east = **48**. |
| 6 | Text matches the real WebGL fallback (error banner offers the room list + info panel). |
| 7 | `getByRole`-style graph: skip link `#clinic-room-list` target exists. |

**Strongest proof — exact reversal hashes to the pinned baseline** (`v62_inherit_proof.js`):

```
live          20408ad8…  86701 bytes  1207 lines
reverse edit1 (remove " clinic3d-scene-desc" token) + edit2 (remove the 3-line <p>)
rebuilt       f0d269fd116f28c4…  == pinned baseline f0d269fd116f28c4…   MATCH
byte delta    86701 − 86270 = 431  (exactly the two edits)
PASS I1…I8, FAIL=0
```

So the inherited file is **baseline f0d269fd + exactly those two edits, nothing else**. No edit was
needed; I changed no source bytes this loop.

## 2. Canvas / WebGL accessibility audit (v62 AFTER)

| Field | Measurement |
|---|---|
| CANVAS-ATTR | raw `<canvas>`: `aria-hidden="true"` (set twice: host div + `onCreated`), `tabIndex=-1`. R3F `<Canvas>` itself has no role/tabIndex/aria-label (correct). |
| ROLE | **focus proxy = the wrapper `<div ref={wrapperRef} tabIndex={0} role="group">`**, with `aria-label="Khung nhìn 3D tầng 1. …"` and `aria-describedby="clinic3d-kb-help clinic3d-scene-desc"`. |
| FALLBACK-TEXT | `#clinic3d-scene-desc` sr-only (253 chars, names 48 rooms + keyboard set + WebGL fallback) and `#clinic3d-kb-help` sr-only (mode-specific keys). Both referenced, ids resolve 2/2. |
| TABINDEX | wrapper `tabIndex=0` true; canvas `tabIndex=-1` true; no focusable element between the hidden host div and `<Canvas>` (192-char segment). |
| KB-HELP-DISCOVERABLE | visible help present, sr-only help present, `aria-keyshortcuts` on 6 controls. |
| STATE-ANNOUNCE | one dedicated `#clinic3d-live role=status aria-live=polite`; 4 polite regions total, all bound to text changes (result count, live announcement, wait text, status note) — none to a timer. |
| ID-GRAPH | 12 static ids, 0 dup, 6 aria refs, 0 dangling. |
| 2D-ROUTE | `/clinic-2d` renders **3D only**; `Clinic2DClient.tsx` has **0 importers** and no route. There is therefore no 2D view to link to. In-page AT alternatives: skip link → `#clinic-room-list`, keyboard room picker, 48-button room list, detail panel, `/opds`, `/register`. No `/clinic-2d` self-link (correct). |

**Verdict: 26/26 PASS, 0 FAIL** (`v62_canvas_a11y_AFTER.js`). Note: the dead worker's BEFORE script
reported `any route imports 2D=true`; that was a harness false positive (it matched comments
mentioning `Clinic2DClient`). The corrected import-only scan is false.

Informational (not a defect, not changed): the wrapper `aria-label` already carries mode
instructions, and `#clinic3d-kb-help` repeats them. On focus a screen reader reads label + 253-char
scene-desc + ~450-char kb-help, which is chatty but correct. Shortening the label would be a real
improvement but is a copy decision, not an inherited-edit completion; left for a deliberate loop.

## 3. Full re-verify on the inherited tree

All scripts are new v62 replicas (`node --check` clean before each run). Only the pinned
Clinic3DClient hash and the line-count assertion were updated; the other 7 file hashes are the same
as v61, which is itself the evidence that nothing else moved.

| Suite | Result | Log |
|---|---|---|
| Static regression (hash pin + rAF refs + cleanup + imports) | **43/43 PASS** | `v62-regress.log` |
| WebGL context-loss latch | **5/5 PASS** | `v62-latch.log` |
| rAF coalescing / unmount cancel | **19/19 PASS** | `v62-raf.log` |
| Per-frame allocation probes | **12/12 PASS**, FAILURES=0 | `v62-alloc.log` |
| Dispose idempotency (furniture3d + scenery) | **18/18 PASS** | `v62-dispose.log` |
| Cross-id 2D↔3D + label sites | **X1 48/48**, 12/12 PASS | `v62-crossid.log` |
| Shared adoption equivalence | **8/8 PASS** | `v62-equivalence.log` |
| Canvas a11y census (new) | **26/26 PASS** | `v62-a11y-AFTER.log` |
| Inherit reversal proof (new) | **8/8 PASS** | inline above |

Correction for the record: the allocation suite is 12 assertions, not 19. The 19/19 figure in the
lane brief belongs to the rAF suite (19 checks). Reported as measured, not as briefed.

## 4. Gates

| Gate | Result |
|---|---|
| `./node_modules/.bin/tsc --noEmit` (whole project) | **TSC_EXIT:0** (empty log) |
| `eslint` on the 8 lane files | **ESLINT_EXIT:0** (empty log) |
| `guards/content_integrity.cjs` | **CONTENT_INTEGRITY: OK**, FILES=40 STRING_LITERALS=7783, 0 tokens / 0 mojibake |
| i18n parity | **EN=310 HI=310**, enOnly/hiOnly 0/0, dups 0/0, `a11y.skipToContent` both |
| `.next/lock` | absent |

## 5. Hash to build (frozen)

```
20408ad8  86701  app/clinic-2d/Clinic3DClient.tsx   <- changed vs baseline f0d269fd (inherited edit)
6c7b0184  27840  app/clinic-2d/clinic3d/ClinicScene.tsx
e3bd1bc5  20848  app/clinic-2d/clinic3d/ClinicSceneR3F.tsx
203c29a3  39704  app/clinic-2d/clinic3d/scenery.tsx
0f59bdfb  12260  app/clinic-2d/clinic3d/furniture3d.tsx
7c6eaa60   6088  app/clinic-2d/clinic3d/sparkLayer.tsx
89b983b6  10276  app/clinic-2d/clinic3d/cameraRig.tsx
7b69d11d  37655  app/clinic-2d/clinic3d/controls.ts
408e1857   2506  lib/clinic-shared.ts   (unchanged, coordinator-owned)
285c2e02  53582  lib/i18n.tsx           (cross-lane: differs from §17 ef04f42f, parity still 310)
```

## 6. Cross-lane notes (not mine to fix)

1. `lib/i18n.tsx` is `285c2e02`, not the §17 baseline `ef04f42f`. Parity is still **310/310** with 0
   side-only and `a11y.skipToContent` in both, so this is a content edit by another lane, not a
   parity break. Coordinator should re-pin the hash in §17/§20.
2. The former global `tsc` error at `app/doctor/page.tsx:547` is gone; whole-project tsc is now 0.
3. `app/clinic-2d/Clinic2DClient.tsx` is dead code: no page imports it and no route renders it.
   If a 2D view is meant to be an AT alternative, someone must add a route and a link; that is a
   product/coordinator decision, outside 3D file ownership.
4. To avoid stale-file hazards from the dead worker: the pinned hash moved f0d269fd → 20408ad8 by
   exactly the two a11y edits above; any lane asserting the old hash must be told.

## 7. Artifacts (scratch, outside the repo)

`v62_inherit_proof.js`, `v62_canvas_a11y_AFTER.js`, `v62_regress_3d_AFTER.js`,
`v62_audit_webgl_latch.js`, `v62_raf-harness.mjs`, `v62_alloc_audit_AFTER.js`,
`v62_dispose_audit.js`, `v62_crossid.js`, `v62_shared_equivalence.js`, plus their `.log`s.
