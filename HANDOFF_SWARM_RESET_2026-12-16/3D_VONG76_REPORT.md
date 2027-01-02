# 3D lane vòng76 — săn lỗi ẩn + sửa tối thiểu (SCENE-3D)

Ngày: 2026-12-19 · Lane **SCENE-3D** · Repo `frontend/`
Chỉ sửa: `app/clinic-2d/Clinic3DClient.tsx`, `app/clinic-2d/clinic3d/scenery.tsx`, `app/clinic-2d/clinic3d/controls.ts`.
Không sửa `Clinic2DClient.tsx`, `lib/i18n.tsx`, route 5 trang mới, `components/*`. Không `next build`, không commit/push, không browser — mọi kết luận bằng số đo tĩnh/AST/node harness.

## 0. Tóm tắt

- Tìm và **chứng minh bằng harness node** (chạy trên source thật, deterministic, NO_BROWSER) **8 lỗi ẩn**, sửa cả 8 bằng thay đổi tối thiểu.
- Harness `v76_hidden_bugs.cjs`: **TRƯỚC 8 PASS / 12 FAIL (exit 1)** → **SAU 21 PASS / 0 FAIL (exit 0)**.
- Negative control `v76_negative_controls.cjs`: revert từng fix → harness FAIL đúng check (exit 1) → khôi phục, sha256 khớp: **12 PASS / 0 FAIL (exit 0)**.
- Không thêm/đổi key i18n; dict `lib/i18n.tsx` vẫn `f1951207e62b415c…`.
- Gate 3D: 43/43, latch context, rAF, alloc, dispose, cross-id, equivalence, canvas 26/26, skip/main, palette 34/34, f/Esc 9/9, export 16/16 đều EXIT 0. `tsc --noEmit` 0 dòng, eslint 10 file lane 3D 0 dòng.
- **Lưu ý duy nhất v74**: `v74_consistency_audit.cjs` 21/22, FAIL duy nhất là `H2 Clinic2DClient untouched` vì **lane khác sửa `Clinic2DClient.tsx` đồng thời** (hash `bcad11a3…` lúc baseline 09:08 → `028b9c26…`, mtime 09:19:52 +07). 3D không chạm file này; mọi check 3D của v74 đều PASS (H1 hash 3D đã cập nhật, A_*/B_* PASS).

## 1. Bảng lỗi ẩn — đường đi → vì sao là lỗi → sửa → control âm

| # | Lỗi (file:dòng TRƯỚC → SAU) | Đường đi dẫn tới lỗi | Vì sao là lỗi thật | Sửa tối thiểu | Chứng minh + control âm |
|---|---|---|---|---|---|
| 1 | **Scenery dispose nhầm scope**: 1 effect dọn dẹp dùng chung cho mọi GPU resource (`scenery.tsx:642-665` → `648-693`) | 1 `useEffect` có `all = [wallMeshes, corridorMeshes, … labelAtlas, areaLabels, markers, selectionEdges, selectionFloorEdges]` và deps gồm cả `selectionEdges/markers/ribbonGeometry/wallMeshes`. Đổi `selectedId` (selectionEdges đổi) hoặc bật/tắt route (ribbonGeometry/markers đổi) → React chạy cleanup của **toàn bộ** `all`. `disposeOnce` chặn dispose lần 2 nhưng lần 1 đã xoá buffer/texture đang sống. Ba.js `onGeometryDispose` xoá attribute khỏi WebGL, `texture.dispose()` xoá texture; frame sau phải upload lại toàn bộ tường/sàn/atlas 2048×960. | Chọn phòng/toggle route → GPU re-upload toàn cảnh mỗi lần chọn (nhất là label atlas 8MB), churn bộ nhớ GPU, có thể hitch. | Tách thành 6 effect theo ownership: 1 effect tĩnh `all.forEach(disposeOnce)` (corridor/outdoor/threshold/leaf/pick/floor/chevron/labelAtlas/areaLabels) + 5 effect riêng `wallMeshes`, `ribbonGeometry`, `selectionEdges`, `selectionFloorEdges`, `markers` mỗi effect chỉ dispose resource của chính nó khi memo thay thế/unmount. | `v76_hidden_bugs.cjs` D1: TRƯỚC `collateral disposals across scenarios=48` (3 scenario) → SAU `0`. Control âm: thêm `selectionEdges` lại deps effect tĩnh → FAIL `collateral=26` exit 1. |
| 2 | **Rò `BoxGeometry` tạm** khi tạo `EdgesGeometry` (`scenery.tsx:635,639` → `632-646`) | `selectionEdges`/`selectionFloorEdges` gọi `new THREE.EdgesGeometry(new THREE.BoxGeometry(...))`; BoxGeometry tạm không bao giờ được `dispose()`. Mỗi lần đổi phòng tạo 2 geometry rác. | EdgesGeometry copy dữ liệu sang geometry mới; box nguồn bỏ đi nhưng vẫn là BufferGeometry chưa dispose (rò tài nguyên JS/GPU khi scene rebuild). | Tạo `const box`, `const edges = new THREE.EdgesGeometry(box)`, `box.dispose()`, return edges (cả 2 memo). | D2: `un-disposed temp boxes=2 → 0`, `fixed patterns=0 → 2`; `D2-safe` chạy Three thật: dispose event=1, edges còn 24 position. Control âm: bỏ `box.dispose()` → FAIL D2 exit 1. |
| 3 | **Nút xoay trái/phải ở walk bị kẹt xoay mãi** (`Clinic3DClient.tsx:751-772` → `756-790`) | `onClick` ternary: overview → `orbitStep(±15)`, walk → `setTouchTurn(±1)`; `onPointerUp`/`onPointerLeave` đặt `0`. Chuột/touch: `pointerdown → pointerup → click`; `click` chạy SAU `pointerup` nên set `±1` lần cuối, cực đại. Không còn event reset nếu con trỏ vẫn trên nút (desktop) / touch không có pointerleave. | Người dùng bấm 1 lần nút xoay ở walk → camera xoay vô hạn đến khi rê chuột ra khỏi nút. `TouchTurn` giữ `±1` trong vòng lặp `stepWalk`. | `onPointerDown` (walk): capture pointer + `setTouchTurn(±1)`; `onClick` chỉ còn overview `orbitStep`; reset `0` ở `pointerup/pointercancel/lostpointercapture/pointerleave`; thêm keyboard `Space/Enter` down/up cho walk. | B1.1/B1.2: TRƯỚC chuỗi `[0,-1]` / `[0,1]` (final ≠ 0) → SAU `[-1,0]` / `[1,0]`; B1.1o/B1.2o overview vẫn orbit ±15, turn rỗng. Control âm: trả onClick ternary + bỏ setTouchTurn ở pointerdown → FAIL B1.1 exit 1. |
| 4 | **Nút giữ Tiến/Lùi không dùng được bằng bàn phím** (`Clinic3DClient.tsx:898-921` → `911-945`) | Hai nút chỉ có `onPointerDown/Up/Cancel`. Button native nhận `Enter/Space` → phát `click`, không phát pointerdown/up → không có handler nào chạy. | Người dùng bàn phím (tablet có keyboard ngoài, hoặc switch control kích hoạt `click`) không điều khiển được Tiến/Lùi dù nút focus được và có `aria-label`/`title`. | Thêm `onKeyDown/onKeyUp` (Space/Enter → `setTouchMove` ±1/0) và `onBlur` reset 0. | B2.1/B2.2: TRƯỚC `keyDown/Up present=false down=[] up=[]` → SAU down `forward=±1`, up `forward=0`. Control âm: xoá onKeyDown nút forward → FAIL B2.1 exit 1. |
| 5 | **Announce "Bắt đầu hành trình" bị ghi đè** (`Clinic3DClient.tsx:396-416`, effect `328-335` → thêm ref `318`, guard `333-334`, set `419`) | `startJourneyWalk()` gọi `announce(journeyStart)` (đặt rAF), rồi set `selectedId=ids[0]`. Commit → effect `[selectedId]` chạy trước rAF, gọi `announce(selected)` → `announce` cancel rAF cũ (coalescing) và chỉ giữ message selected. Comment tại `313-315` đã cố suppress mode announce nhưng quên selected announce. | Thông điệp hành trình (tên, số bước, tổng mét) không bao giờ tới live region; người dùng chỉ nghe announce phòng đầu. | Thêm `suppressSelectedAnnounceRef: Ref<string|null>`: set `ids[0]` khi `startJourneyWalk` và `selectedId !== ids[0]`; effect selectedId consume & return (và clear flag nếu không khớp). | A1-mech: chạy `announce` thật + fake rAF → `journey-start` bị cancel, chỉ `selected-room` tới. A1 sau fix guard đủ; A1-fixed delivered=`journey-start`. Control âm: bỏ dòng set flag → FAIL A1 exit 1. |
| 6 | **`aria-live` đọc trùng khi chọn phòng** (`Clinic3DClient.tsx:1182` → `1202`) | Dòng tóm tắt phòng đang chọn (`{selected.code} · roomStatusText(selected) · waitInline`) có `aria-live="polite"`, đồng thời `#clinic3d-live` cũng được `announce()` đầy đủ ở effect `[selectedId]`. Cả hai đổi cùng lúc khi chọn phòng. | Screen reader đọc 2 lần nội dung gần trùng cho mỗi lần chọn phòng. Vùng live chuyên dụng `#clinic3d-live` là nguồn announce duy nhất (S1 canvas-a11y yêu cầu). | Bỏ `aria-live="polite"` khỏi `<p>` summary; giữ nội dung đọc theo reading order + giữ `#clinic3d-live` (và result-count/status/sort/graphics live khác không đổi). | A2: TRƯỚC waitSummaryLive=true (5 polite) → SAU waitSummaryLive=false (4 polite, dedicated vẫn còn). Control âm: chèn lại `aria-live="polite"` → FAIL A2 exit 1. |
| 7 | **`dollyBy` không huỷ chuyến bay** (`controls.ts:640-645` → `640-646`) | `flyToRoom` bắt đầu fly 900ms. Nút zoom header (`zoomCentered` → `dollyBy`) và phím Equal/Minus/PageUp/Down gọi `dollyBy` trực tiếp, không qua `cancelFly()`. Trong khi `orbitStep` (dòng 634), wheel, pointerdown, double-tap đều đã `cancelFly()`. | Frame `stepFly` kế tiếp ghi đè pose, zoom của người dùng bị nuốt; chỉ wheel/double-tap zooms được. Không đối xứng với các input khác (§4.4 huỷ animation khi có input người dùng). | Thêm `cancelFly()` ngay sau guard `mode !== "overview"` trong `dollyBy`. | C1 (Three thật + OrbitControls stub + controls.ts transpile chạy thật): TRƯỚC dZoom=39.170 → sau step 46.195 (fly ghi đè) → SAU 39.170 giữ nguyên; C1-ctrl orbitStep vẫn giữ pose; C2-base không pref vẫn animate như cũ. Control âm: bỏ `cancelFly()` → FAIL C1 exit 1. |
| 8 | **Reduced-motion OS bị bỏ qua khi shell chưa kịp set** (`controls.ts:651` → `652-654`) | `attach()`: `reducedMotion = opts.reducedMotion ?? (rmQuery?.matches ?? false)`. `CameraRig` luôn truyền `propsRef.current.reducedMotion` (boolean; shell khởi tạo `useState(false)` trước effect matchMedia). Vì `??` chỉ fallback khi null/undefined, `false ?? true` = `false` → bỏ qua `prefers-reduced-motion: reduce` lúc mount. | Thiết bị bật reduced-motion: chuyến fly đầu tiên vẫn animate 900ms thay vì nhảy tức thì (chỉ đúng nếu media change event xảy ra sau đó). | `reducedMotion = (opts.reducedMotion ?? false) || (rmQuery?.matches ?? false)` (tôn trọng OS khi `matches=true`; `onRmChange` vẫn cập nhật theo event). | C2 (rmQuery.matches=true, opts=false): TRƯỚC immediateDistance=51.981, afterStep=46.195 (animated) → SAU 7.500 / 7.500 (instant). C2-base no-pref vẫn animated 51.981→30.193. Control âm: đổi lại `??` → FAIL C2 exit 1. |

### Ứng viên đã rà nhưng KHÔNG sửa (vì không phải lỗi thật / ngoài phạm vi tối thiểu)

- Pointer capture trên canvas (walk) và joystick: spec tự nhả khi `pointerup/pointercancel`; đã có cleanup `clearTransientInput` + `detach`; không rò.
- Resize renderer/camera: R3F `<Canvas>` tự ResizeObserver; `controls.onResize` chỉ bổ sung khi window resize, không gây lệch aspect.
- `requestAnimationFrame`/observer/listener cleanup: các effect đã có cleanup (gate v62_raf 19/19, v70 latch 0 fail).
- Joystick `setJoy` mỗi `pointermove` re-render toàn shell (perf tiềm năng trên coarse pointer) — không sửa vòng này để giữ diff tối thiểu, ghi nhận cho vòng sau.
- `Clinic3DClient` effect `[selectedId]`/`[mode]` có eslint-disable exhaustive-deps; đã kiểm tra closure dùng state mới nhất tại render tương ứng, không sai hành vi.

## 2. Bằng chứng trước / sau

Log scratch (`/home/vuduytien/.jcode/scratch/3d76/`):

| File | Nội dung |
|---|---|
| `bugs_before.log` | `V76_HIDDEN_BUGS_PASS=8 FAIL=12`, exit 1 — 12 check FAIL đúng 8 nhóm lỗi |
| `bugs_after.log` | `V76_HIDDEN_BUGS_PASS=21 FAIL=0`, exit 0 |
| `bugs_negatives.log` | `V76_NEGATIVE_PASS=12 FAIL=0`, exit 0 — 8 mutation đều làm harness exit 1 + khôi phục sha khớp |
| `gates_after.log` | toàn bộ gate 3D + v76 sau fix |
| `tsc_after.log` | 0 dòng, `tsc_exit=0` |
| `eslint_after.log` | 0 dòng, exit 0 (10 file lane 3D) |

Harness: `3d76/v76_hidden_bugs.cjs` (dùng TypeScript AST + require Three thật + transpile `controls.ts` chạy thật), `3d76/v76_negative_controls.cjs`.

## 3. Gate sau khi sửa

| Suite | Kết quả |
|---|---|
| `v71_regress_3d.js` (pin hash 3 file đổi + line count mới) | **43/43 PASS**, exit 0 |
| `v70_context_handlers.js` | **FAIL=0**, exit 0 |
| `v71_crossid.js` | **FAIL=0**, exit 0 |
| `v71_shared_equivalence.js` | **FAIL=0**, exit 0 |
| `v71_canvas_a11y.js` | **26/26 PASS**, exit 0 |
| `v63_skip_main.js` | **FAIL=0**, exit 0 |
| `v71_f_fullscreen_harness.js` | **9/9 PASS**, exit 0 |
| `v73_final_audit.cjs` (H1 hash mới, H2 183 call/163 key) | **16/16 PASS**, exit 0 |
| `v74_consistency_audit.cjs` | **21/22**, exit 1 — chỉ `H2 Clinic2DClient untouched` fail do lane khác sửa 2D đồng thời (xem §0); H1/A_*/B_* PASS |
| `v62_dispose_audit.js` | **FAIL=0**, exit 0 |
| `v62_alloc_audit_AFTER.js` | **FAILURES=0**, exit 0 |
| `v62_raf-harness.mjs` | **19/19 PASS**, exit 0 |
| `v69_palette_proof.mjs` | **34/34 PASS**, exit 0 (không đổi màu) |
| `v76_hidden_bugs.cjs` | **21/21 PASS**, exit 0 |
| `v76_negative_controls.cjs` | **12/12 PASS**, exit 0 |
| `./node_modules/typescript/bin/tsc --noEmit` toàn project | **exit 0, 0 dòng** |
| `./node_modules/.bin/eslint` 10 file lane 3D | **exit 0, 0 dòng** |

### Pin harness đã cập nhật (và lý do)

- `v71_regress_3d.js`: `BASE.Clinic3DClient` → `7f301a1f…`, `BASE.controls` → `02533aa9…`, `BASE.scenery` → `102f64a6…`; `E43` line count 1262/1261 → **1284/1283** (thêm handlers bàn phím/pointer + guard announce); title đổi `v76 baseline`.
- `v73_final_audit.cjs`: `H1` hash 16 ký tự → `7f301a1f729934a9` (hash đổi do sửa Clinic3DClient).
- `v74_consistency_audit.cjs`: `H1` hash 16 ký tự → `7f301a1f729934a9`. Không đổi pin 2D (không phải lane này).
- Không đổi chuỗi/i18n/key nào khác; `t()` 183 call / 163 key giữ nguyên.

## 4. sha256 sau khi xong

| File | sha256 |
|---|---|
| `app/clinic-2d/Clinic3DClient.tsx` | `7f301a1f729934a9a41ef930d34dbf6b3bd505a916a9d449d38a538370f71db6` |
| `app/clinic-2d/clinic3d/cameraRig.tsx` | `89b983b6870c107b42b79b911c671109b5a2c2a986fa4839b82d850d2ba2f4f8` |
| `app/clinic-2d/clinic3d/ClinicScene.tsx` | `478c1f07170ff48819e484023ee9a0960ef8a80a79cb407c94637f976716a035` |
| `app/clinic-2d/clinic3d/ClinicSceneR3F.tsx` | `b64e4ac2bf078e4af884a50a2bb2dec1939bbb6cc8c908a40548f76c84eb1b46` |
| `app/clinic-2d/clinic3d/controls.ts` | `02533aa92d8c7a50c7c17461bc09473f8d5e05989e479472708d0807a0f10838` |
| `app/clinic-2d/clinic3d/furniture3d.tsx` | `6bc06e1514384fa02775fdacc86a2ab1fed12b87cc5263583ed1f7063b6b5e00` |
| `app/clinic-2d/clinic3d/furnitureSpec.ts` | `bace56b27c2e85f8c165b3d70b1f7cf70b46aa6c18c9fc7e17666fa8b738e87b` |
| `app/clinic-2d/clinic3d/scenery.tsx` | `102f64a6b04f895b02609497d4559bd605c82dc848295b29c55b4946bf235517` |
| `app/clinic-2d/clinic3d/sceneSpec.ts` | `d59a0377382c3150b70dae048e620a6a3f10c8e1209745eca35caf08179a250c` |
| `app/clinic-2d/clinic3d/sparkLayer.tsx` | `e72a8d0ea89a7264c9dfe821a23e6bb7d20db3d2070f520fae0fcba2a69521f6` |

Tham chiếu không đổi từ lane này:
- `lib/i18n.tsx` = `f1951207e62b415cd28867c488adfb0a97cf424eed0f7b0ffcd194cf80091e2d` (không sửa).
- `app/clinic-2d/Clinic2DClient.tsx` = `028b9c265ff0452a1a430e000adb201c12d4cb4b0e5fb35c5b5fd8a278f0ab43` (lúc baseline 09:08 là `bcad11a3…`; mtime 09:19:52 +07 — **lane khác sửa**, không phải lane 3D).
