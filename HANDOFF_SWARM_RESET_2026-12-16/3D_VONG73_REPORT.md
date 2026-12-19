# 3D lane vòng73 — CENSUS EXPORT CHẾT `Clinic3DClient.tsx` + `clinic3d/**`

Ngày: 2026-12-19 · Lane **SCENE-3D** · Repo `frontend/`
Chỉ sửa `app/clinic-2d/Clinic3DClient.tsx` + 9 file `app/clinic-2d/clinic3d/*` (+ harness/report). Không sửa `lib/i18n.tsx`, `lib/clinic-shared.ts`, `Clinic2DClient.tsx`, `components/**`, `app/globals.css`. Không git commit/push, không `next build`, không browser, không claim GPU.

## 0. Kết quả ngắn

- Census 112 export (107 named + 5 default; chưa tính 1 dòng re-export 4 tên) trên 10 file lane.
- Phân loại: **40 USED · 62 INTERNAL-ONLY · 10 UNUSED** (7 named + 3 default) + 1 tên re-export chết (`ClinicSceneMode`).
- Đã bỏ **10 export** (7 named + 3 default) và 1 dòng re-export; `UNUSED` sau sửa = **0** (còn 102 export: 100 named + 2 default). `Clinic3DClient.tsx` **không đổi** (`6ad0f97bc385a9db`, 179 call / 159 key).
- Ghi chú: `ClinicScene.tsx` bị thu từ 672 → 43 dòng vì default export `ClinicScene` chết kéo theo cả component imperative cũ + helper chỉ phục vụ nó (giữ lại sẽ sinh warning `@typescript-eslint/no-unused-vars`); file còn lại đúng hợp đồng type (`ModeRequestReason`, `ClinicSceneHandle`, `ClinicSceneProps`).

## 1. Hash TRƯỚC / SAU

| File | Trước | Sau | Dòng sau |
|---|---|---|---|
| `app/clinic-2d/Clinic3DClient.tsx` | `6ad0f97bc385a9db` | **`6ad0f97bc385a9db`** (không đổi) | 1261 wc / 1262 editor |
| `app/clinic-2d/clinic3d/ClinicSceneR3F.tsx` | `9c62c29b42eecf64` | `b64e4ac2bf078e4a` | 534 |
| `app/clinic-2d/clinic3d/ClinicScene.tsx` | `4e6ba0e7f1cb7a9d` | `478c1f07170ff488` | 43 |
| `app/clinic-2d/clinic3d/cameraRig.tsx` | `89b983b6870c107b` | `89b983b6870c107b` (không đổi) | 222 |
| `app/clinic-2d/clinic3d/controls.ts` | `7b69d11df66c8679` | `099bae1a717e13b8` | 811 |
| `app/clinic-2d/clinic3d/sparkLayer.tsx` | `7c6eaa60e6c94b08` | `e72a8d0ea89a7264` | 164 |
| `app/clinic-2d/clinic3d/scenery.tsx` | `203c29a31596ada3` | `2abd6da9cbeebf2a` | 880 |
| `app/clinic-2d/clinic3d/furniture3d.tsx` | `0f59bdfb9468d324` | `6bc06e1514384fa0` | 336 |
| `app/clinic-2d/clinic3d/furnitureSpec.ts` | `0ebb2d2d80b8918c` | `bace56b27c2e85f8` | 575 |
| `app/clinic-2d/clinic3d/sceneSpec.ts` | `dc7907bc78aa462a` | `d59a0377382c3150` | 544 |
| `lib/i18n.tsx` | `3ce1edb5` | `97fb8a6e` (lane i18n sửa song song, ngoài lane) | — |
| `lib/clinic-shared.ts` | `66b880e8` | `66b880e8` (không sửa) | — |

## 2. 10 export chết đã bỏ (file:dòng TRƯỚC → hành động)

| # | Export | Vị trí trước | Loại | Bằng chứng 0 consumer (grep `app/ lib/ components/ tests/ .e2e-run/ *.mjs`, loại node_modules/.next) | Hành động |
|---|---|---|---|---|---|
| 1 | `ClinicSceneMode` | `clinic3d/ClinicScene.tsx:16` | type | Chỉ xuất hiện ở khai báo + 1 dòng re-export (`ClinicSceneR3F.tsx:54`); không file nào import/`t`/test tham chiếu | Xoá type alias + bỏ tên khỏi `export type { ... } from "./ClinicScene"` |
| 2 | `ClinicScene` (default) | `clinic3d/ClinicScene.tsx:672` | default | Chỉ import type từ `./ClinicScene` (R3F:45-47, 51-56); không có default import/dynamic/require nào | Xoá `export default ClinicScene;` + xoá component imperative cũ + helper chỉ nó dùng (672→43 dòng) |
| 3 | `ClinicSceneR3F` (named) | `clinic3d/ClinicSceneR3F.tsx:268` | const | Consumer duy nhất là `export default ClinicSceneR3F` (dynamic import ở `Clinic3DClient.tsx:30` dùng default); không import named | `export const` → `const` (default export giữ nguyên) |
| 4 | `_DRAFT_NOTES` | `clinic3d/controls.ts:812` | const | Own=1 (chỉ khai báo), 0 import ngoài | Xoá khối `export const _DRAFT_NOTES = [...] as const;` |
| 5 | `groupFurnitureByKind` | `clinic3d/furnitureSpec.ts:579` | function | Own=1, 0 import ngoài, chỉ còn tên trong comment file | Xoá function + JSDoc |
| 6 | `roomWorldRect` | `clinic3d/furnitureSpec.ts:588` | function | Own=1, 0 import ngoài | Xoá function + JSDoc, bỏ import `rectToWorld` (chỉ function này dùng) |
| 7 | `pxToM` | `clinic3d/sceneSpec.ts:71` | const | Own=1, 0 import ngoài (chỉ còn trong comment dòng 17) | Xoá dòng const + sửa comment integration surface |
| 8 | `SparkSplat` | `clinic3d/sparkLayer.tsx:167` | const | Alias không ai import; R3F import `{ SparkLayer }` | Xoá alias + comment |
| 9 | `ClinicFurniture` (default) | `clinic3d/furniture3d.tsx:338` | default | R3F import `{ ClinicFurniture }` (named); không default import nào | Xoá `export default ClinicFurniture;` (named export giữ) |
| 10 | `ClinicScenery` (default) | `clinic3d/scenery.tsx:882` | default | R3F import `{ ClinicScenery }` (named); không default import nào | Xoá `export default ClinicScenery;` (named export giữ) |

Tổng: **7 named export + 3 default export = 10 export bỏ**, và **1 tên re-export** (`ClinicSceneMode`). Trước 112 (107 named + 5 default) → sau 102 (100 named + 2 default). Phân loại sau: **USED=40, INTERNAL-ONLY=62, UNUSED=0**.

## 3. Chứng minh

`v73_final_audit.cjs` (AST đọc export + import map toàn repo + re-export chain, đọc dict thật? không cần; hash): **16/16 PASS, FAIL=0**.

- `E1` 0 UNUSED còn lại; `N1–N11` 11 mẫu export đã xoá không còn trong source; `C1–C2` control âm chèn lại `export const SparkSplat` / `export function roomWorldRect` bị bắt.
- `H1` `Clinic3DClient.tsx` hash `6ad0f97bc385a9db`; `H2` 179 call / 159 key.
- Consumer check bổ sung bằng `rg` toàn repo (kể cả `tests/`, `frontend/.e2e-run/`, `*.mjs` root): không có tham chiếu code nào tới 10 tên đã bỏ (chỉ còn trong báo cáo `.md` cũ).

### Gate (chạy lại sau sửa)

| Suite | Kết quả |
|---|---|
| 43/43 regression (`v71_regress_3d.js`, hash pin đã cập nhật theo cây sau sửa) | **43/43 PASS** |
| Context loss/restore latch (`v70_context_handlers.js`) | **FAIL=0** (12/12) |
| rAF coalescing (`v62_raf-harness.mjs`) | **19/19 PASS** |
| Allocation probes (`v62_alloc_audit_AFTER.js`) | **FAILURES=0** |
| Dispose idempotency (`v62_dispose_audit.js`) | **FAIL=0** (18/18) |
| Cross-id 2D↔3D (`v71_crossid.js`) | **FAIL=0** (13/13) |
| Shared equivalence (`v71_shared_equivalence.js`) | **FAIL=0** (10/10) |
| Canvas a11y census (`v71_canvas_a11y.js`) | **26/26 PASS** |
| SkipLink + main (`v63_skip_main.js`) | **FAIL=0** (13/13) |
| Palette EXACT-only (`v69_palette_proof.mjs`) | **34/34 PASS** |
| `f`/Esc fullscreen (`v71_f_fullscreen_harness.js`) | **9/9 PASS** |
| Export audit v73 (`v73_final_audit.cjs`) | **16/16 PASS** |
| `tsc --noEmit` toàn project | **EXIT 0, 0 dòng** |
| `eslint` 10 file lane 3D | **EXIT 0, 0 dòng** |

Ghi chú ngoài lane: `lib/i18n.tsx` đã đổi `3ce1edb5 → 97fb8a6e` do lane i18n xoá 4 dead key v72 (coordinator đã duyệt). Vì vậy `v71_i18n_verify.js` còn 26/27 (FAIL duy nhất `V14c` vốn assert 4 key đó còn trong dict) và `v72_deadkey_audit.js` (assert 4 key còn trong dict) không còn áp dụng — không liên quan thay đổi export vòng này.

## 4. Phần chờ coordinator quyết

- Không còn UNUSED trong lane 3D.
- Lưu ý duyệt: việc xoá default `ClinicScene` kéo theo xoá component imperative cũ + helper trong `ClinicScene.tsx` (672→43 dòng, chỉ giữ type contract). Nếu muốn giữ component cũ thì cần quyết định riêng (khi đó `export default` phải giữ để tránh unused warning).
- Các INTERNAL-ONLY (62 export) **không sửa** (chỉ dùng trong chính file); nếu muốn thu hẹp surface thì mở vòng riêng.

## 5. Phụ lục — toàn bộ 102 export hiện tại + classification

| Vị trí | Loại | Tên | Phân loại | Consumer |
|---|---|---|---|---|
| `app/clinic-2d/Clinic3DClient.tsx:58` | default | `Clinic3DClient` | USED | frontend/app/clinic-2d/page.tsx |
| `app/clinic-2d/clinic3d/ClinicScene.tsx:7` | type | `ModeRequestReason` | USED (own=2) | (re-export consumer) |
| `app/clinic-2d/clinic3d/ClinicScene.tsx:9` | interface | `ClinicSceneHandle` | USED (own=1) | frontend/app/clinic-2d/clinic3d/ClinicSceneR3F.tsx |
| `app/clinic-2d/clinic3d/ClinicScene.tsx:21` | interface | `ClinicSceneProps` | USED (own=1) | frontend/app/clinic-2d/clinic3d/ClinicSceneR3F.tsx |
| `app/clinic-2d/clinic3d/ClinicSceneR3F.tsx:235` | interface | `WebglContextState` | INTERNAL-ONLY (own=4) | - |
| `app/clinic-2d/clinic3d/ClinicSceneR3F.tsx:246` | function | `applyWebglContextLost` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/ClinicSceneR3F.tsx:258` | function | `applyWebglContextRestored` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/ClinicSceneR3F.tsx:534` | default | `ClinicSceneR3F` | USED | frontend/app/clinic-2d/Clinic3DClient.tsx(dynamic) |
| `app/clinic-2d/clinic3d/ClinicSceneR3F.tsx:51` | re-export | `ClinicSceneHandle,ClinicSceneProps,ModeRequestReason` | USED (re-export) | from ./ClinicScene |
| `app/clinic-2d/clinic3d/cameraRig.tsx:53` | type | `CameraModeRequestReason` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/cameraRig.tsx:54` | type | `ZoomLimits` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/cameraRig.tsx:56` | interface | `CameraRigProps` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/cameraRig.tsx:100` | function | `CameraRig` | USED (own=2) | frontend/app/clinic-2d/clinic3d/ClinicSceneR3F.tsx |
| `app/clinic-2d/clinic3d/controls.ts:85` | type | `ClinicMode` | USED (own=5) | frontend/app/clinic-2d/Clinic3DClient.tsx,frontend/app/clinic-2d/clinic3d/ClinicScene.tsx,frontend/app/clinic-2d/clinic3d/ClinicSceneR3F.tsx,frontend/app/clinic-2d/clinic3d/cameraRig.tsx |
| `app/clinic-2d/clinic3d/controls.ts:87` | interface | `Vec2M` | INTERNAL-ONLY (own=9) | - |
| `app/clinic-2d/clinic3d/controls.ts:89` | interface | `WalkSpawn` | USED (own=3) | frontend/app/clinic-2d/clinic3d/ClinicSceneR3F.tsx,frontend/app/clinic-2d/clinic3d/cameraRig.tsx |
| `app/clinic-2d/clinic3d/controls.ts:91` | interface | `ControlsCallbacks` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/controls.ts:102` | interface | `ClinicControlsOptions` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/controls.ts:130` | interface | `ClinicControls` | USED (own=3) | frontend/app/clinic-2d/clinic3d/ClinicSceneR3F.tsx,frontend/app/clinic-2d/clinic3d/cameraRig.tsx |
| `app/clinic-2d/clinic3d/controls.ts:153` | const | `EYE_HEIGHT_M` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/controls.ts:154` | const | `WALK_SPEED_MPS` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/controls.ts:155` | const | `WALK_SPRINT_MULT` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/controls.ts:156` | const | `TURN_RATE_DEG_S` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/controls.ts:157` | const | `WALK_PITCH_CLAMP_DEG` | INTERNAL-ONLY (own=3) | - |
| `app/clinic-2d/clinic3d/controls.ts:158` | const | `DRAG_YAW_DEG_PER_PX` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/controls.ts:159` | const | `DRAG_PITCH_DEG_PER_PX` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/controls.ts:160` | const | `OVERVIEW_POLAR_MIN_DEG` | INTERNAL-ONLY (own=5) | - |
| `app/clinic-2d/clinic3d/controls.ts:161` | const | `OVERVIEW_POLAR_MAX_DEG` | INTERNAL-ONLY (own=5) | - |
| `app/clinic-2d/clinic3d/controls.ts:162` | const | `OVERVIEW_DIST_MIN_M` | INTERNAL-ONLY (own=6) | - |
| `app/clinic-2d/clinic3d/controls.ts:163` | const | `OVERVIEW_DIST_MAX_M` | INTERNAL-ONLY (own=6) | - |
| `app/clinic-2d/clinic3d/controls.ts:164` | const | `OVERVIEW_HOME_POLAR_DEG` | INTERNAL-ONLY (own=4) | - |
| `app/clinic-2d/clinic3d/controls.ts:165` | const | `FLY_DISTANCE_M` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/controls.ts:166` | const | `FLY_DURATION_MS` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/controls.ts:167` | const | `ORBIT_STEP_DEG` | INTERNAL-ONLY (own=3) | - |
| `app/clinic-2d/clinic3d/controls.ts:199` | function | `createClinicControls` | USED (own=1) | frontend/app/clinic-2d/clinic3d/cameraRig.tsx |
| `app/clinic-2d/clinic3d/furniture3d.tsx:70` | function | `deriveVisualExtras` | INTERNAL-ONLY (own=3) | - |
| `app/clinic-2d/clinic3d/furniture3d.tsx:185` | interface | `ClinicFurnitureProps` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/furniture3d.tsx:287` | function | `ClinicFurniture` | USED (own=1) | frontend/app/clinic-2d/clinic3d/ClinicSceneR3F.tsx |
| `app/clinic-2d/clinic3d/furnitureSpec.ts:52` | type | `FurnitureKind` | USED (own=6) | frontend/app/clinic-2d/clinic3d/furniture3d.tsx |
| `app/clinic-2d/clinic3d/furnitureSpec.ts:66` | interface | `FurnitureKindDef` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/furnitureSpec.ts:80` | const | `FURNITURE_KINDS` | USED (own=3) | frontend/app/clinic-2d/clinic3d/furniture3d.tsx |
| `app/clinic-2d/clinic3d/furnitureSpec.ts:115` | interface | `FurnitureObject` | USED (own=10) | frontend/app/clinic-2d/clinic3d/furniture3d.tsx |
| `app/clinic-2d/clinic3d/furnitureSpec.ts:131` | function | `hashString` | INTERNAL-ONLY (own=3) | - |
| `app/clinic-2d/clinic3d/furnitureSpec.ts:141` | function | `seededRng` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/furnitureSpec.ts:364` | function | `buildFurnitureForRoom` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/furnitureSpec.ts:443` | function | `buildOutdoorFurniture` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/furnitureSpec.ts:545` | function | `buildAllFurniture` | USED (own=1) | frontend/app/clinic-2d/clinic3d/cameraRig.tsx,frontend/app/clinic-2d/clinic3d/furniture3d.tsx |
| `app/clinic-2d/clinic3d/furnitureSpec.ts:557` | function | `furnitureAABB` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/furnitureSpec.ts:568` | function | `furnitureColliders` | USED (own=1) | frontend/app/clinic-2d/clinic3d/cameraRig.tsx |
| `app/clinic-2d/clinic3d/sceneSpec.ts:48` | const | `S` | USED (own=10) | frontend/app/clinic-2d/clinic3d/furnitureSpec.ts,frontend/app/clinic-2d/clinic3d/scenery.tsx |
| `app/clinic-2d/clinic3d/sceneSpec.ts:49` | const | `WALL_H` | USED (own=16) | frontend/app/clinic-2d/clinic3d/scenery.tsx |
| `app/clinic-2d/clinic3d/sceneSpec.ts:50` | const | `WALL_T` | USED (own=2) | frontend/app/clinic-2d/clinic3d/scenery.tsx |
| `app/clinic-2d/clinic3d/sceneSpec.ts:51` | const | `DOOR_W_PX` | USED (own=2) | frontend/app/clinic-2d/clinic3d/scenery.tsx |
| `app/clinic-2d/clinic3d/sceneSpec.ts:52` | const | `DOOR_H_M` | USED (own=4) | frontend/app/clinic-2d/clinic3d/scenery.tsx |
| `app/clinic-2d/clinic3d/sceneSpec.ts:53` | const | `EYE_H` | INTERNAL-ONLY (own=3) | - |
| `app/clinic-2d/clinic3d/sceneSpec.ts:56` | const | `CAT_COLORS` | USED (own=3) | frontend/app/clinic-2d/clinic3d/scenery.tsx |
| `app/clinic-2d/clinic3d/sceneSpec.ts:60` | const | `WALL_COLOR` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/sceneSpec.ts:61` | const | `FLOOR_COLOR` | INTERNAL-ONLY (own=3) | - |
| `app/clinic-2d/clinic3d/sceneSpec.ts:62` | const | `CORRIDOR_COLOR` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/sceneSpec.ts:63` | const | `OUTDOOR_COLOR` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/sceneSpec.ts:64` | const | `ER_YARD_COLOR` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/sceneSpec.ts:67` | interface | `Pt3` | INTERNAL-ONLY (own=10) | - |
| `app/clinic-2d/clinic3d/sceneSpec.ts:68` | interface | `PxRect` | INTERNAL-ONLY (own=6) | - |
| `app/clinic-2d/clinic3d/sceneSpec.ts:69` | interface | `WorldRect` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/sceneSpec.ts:71` | function | `toWorld` | USED (own=16) | frontend/app/clinic-2d/clinic3d/ClinicSceneR3F.tsx,frontend/app/clinic-2d/clinic3d/cameraRig.tsx,frontend/app/clinic-2d/clinic3d/furnitureSpec.ts,frontend/app/clinic-2d/clinic3d/scenery.tsx |
| `app/clinic-2d/clinic3d/sceneSpec.ts:77` | function | `rectToWorld` | USED (own=7) | frontend/app/clinic-2d/clinic3d/ClinicSceneR3F.tsx,frontend/app/clinic-2d/clinic3d/scenery.tsx |
| `app/clinic-2d/clinic3d/sceneSpec.ts:84` | interface | `BoxSpec` | USED (own=15) | frontend/app/clinic-2d/clinic3d/scenery.tsx |
| `app/clinic-2d/clinic3d/sceneSpec.ts:92` | const | `box` | INTERNAL-ONLY (own=10) | - |
| `app/clinic-2d/clinic3d/sceneSpec.ts:96` | type | `WallSide` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/sceneSpec.ts:97` | interface | `Doorway` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/sceneSpec.ts:110` | function | `doorwayForRoom` | USED (own=4) | frontend/app/clinic-2d/clinic3d/furnitureSpec.ts,frontend/app/clinic-2d/clinic3d/scenery.tsx |
| `app/clinic-2d/clinic3d/sceneSpec.ts:131` | function | `wallBoxesForRoom` | INTERNAL-ONLY (own=3) | - |
| `app/clinic-2d/clinic3d/sceneSpec.ts:183` | function | `buildWallsByCategory` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/sceneSpec.ts:199` | function | `corridorRects` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/sceneSpec.ts:209` | function | `entranceRects` | USED (own=2) | frontend/app/clinic-2d/clinic3d/furnitureSpec.ts |
| `app/clinic-2d/clinic3d/sceneSpec.ts:220` | function | `erYardRect` | USED (own=2) | frontend/app/clinic-2d/clinic3d/furnitureSpec.ts,frontend/app/clinic-2d/clinic3d/scenery.tsx |
| `app/clinic-2d/clinic3d/sceneSpec.ts:224` | interface | `FloorSets` | INTERNAL-ONLY (own=3) | - |
| `app/clinic-2d/clinic3d/sceneSpec.ts:232` | function | `buildFloors` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/sceneSpec.ts:261` | function | `furnitureKindFor` | USED (own=4) | frontend/app/clinic-2d/clinic3d/furnitureSpec.ts |
| `app/clinic-2d/clinic3d/sceneSpec.ts:360` | interface | `FurnitureInstance` | INTERNAL-ONLY (own=4) | - |
| `app/clinic-2d/clinic3d/sceneSpec.ts:363` | function | `furnitureBoxesForRoom` | INTERNAL-ONLY (own=3) | - |
| `app/clinic-2d/clinic3d/sceneSpec.ts:374` | function | `buildFurnitureByKind` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/sceneSpec.ts:384` | interface | `DoorLeaf` | INTERNAL-ONLY (own=3) | - |
| `app/clinic-2d/clinic3d/sceneSpec.ts:385` | function | `doorLeafForRoom` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/sceneSpec.ts:397` | interface | `LabelSpec` | USED (own=3) | frontend/app/clinic-2d/clinic3d/scenery.tsx |
| `app/clinic-2d/clinic3d/sceneSpec.ts:410` | function | `labelSpecForRoom` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/sceneSpec.ts:427` | interface | `RibbonSeg` | INTERNAL-ONLY (own=4) | - |
| `app/clinic-2d/clinic3d/sceneSpec.ts:428` | interface | `RouteMarker` | INTERNAL-ONLY (own=3) | - |
| `app/clinic-2d/clinic3d/sceneSpec.ts:432` | function | `routeRibbon` | USED (own=2) | frontend/app/clinic-2d/clinic3d/scenery.tsx |
| `app/clinic-2d/clinic3d/sceneSpec.ts:445` | function | `routeMarkers` | USED (own=2) | frontend/app/clinic-2d/clinic3d/scenery.tsx |
| `app/clinic-2d/clinic3d/sceneSpec.ts:452` | const | `MAIN_ORIGIN_PX` | USED (own=2) | frontend/app/clinic-2d/clinic3d/scenery.tsx |
| `app/clinic-2d/clinic3d/sceneSpec.ts:453` | const | `ER_ORIGIN_PX` | USED (own=1) | frontend/app/clinic-2d/clinic3d/scenery.tsx |
| `app/clinic-2d/clinic3d/sceneSpec.ts:456` | interface | `AABB` | USED (own=6) | frontend/app/clinic-2d/clinic3d/furnitureSpec.ts |
| `app/clinic-2d/clinic3d/sceneSpec.ts:467` | function | `buildColliders` | USED (own=2) | frontend/app/clinic-2d/clinic3d/cameraRig.tsx |
| `app/clinic-2d/clinic3d/sceneSpec.ts:485` | function | `resolveMove` | USED (own=1) | frontend/app/clinic-2d/clinic3d/cameraRig.tsx |
| `app/clinic-2d/clinic3d/sceneSpec.ts:499` | interface | `SceneSpec` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/sceneSpec.ts:513` | interface | `BuildSceneInput` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/sceneSpec.ts:524` | function | `buildSceneSpec` | USED (own=1) | frontend/app/clinic-2d/clinic3d/scenery.tsx |
| `app/clinic-2d/clinic3d/scenery.tsx:31` | interface | `ClinicSceneryProps` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/scenery.tsx:290` | function | `ClinicScenery` | USED (own=1) | frontend/app/clinic-2d/clinic3d/ClinicSceneR3F.tsx |
| `app/clinic-2d/clinic3d/sparkLayer.tsx:25` | const | `DEFAULT_SPLAT_URL` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/sparkLayer.tsx:27` | interface | `SparkLayerProps` | INTERNAL-ONLY (own=2) | - |
| `app/clinic-2d/clinic3d/sparkLayer.tsx:50` | function | `SparkLayer` | USED (own=1) | frontend/app/clinic-2d/clinic3d/ClinicSceneR3F.tsx |
