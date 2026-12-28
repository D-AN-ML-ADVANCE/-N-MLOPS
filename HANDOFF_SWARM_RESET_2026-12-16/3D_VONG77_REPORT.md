# 3D lane vòng77 - truy nguyên THREE.Clock + ReadPixels, rà 3D, gate (SCENE-3D)

Ngày: 2026-12-19 (giờ +07) · Lane **SCENE-3D** · Repo `frontend/`
Chỉ đọc/sửa các file lane 3D cho phép. **Không sửa file source nào** trong vòng này (giữ nguyên sha256 v76). Không `next build`, không commit/push, không xoá `.next`, không browser, không chạm `lib/i18n.tsx`.

## 0. Tóm tắt

- `THREE.Clock` warning: nguồn **nội bộ `@react-three/fiber` 9.8.2**, không phải code lane. Bằng chứng file:line + phiên bản ở §1. Không hack `node_modules`.
- `GPU stall due to ReadPixels`: **không phải lỗi sản phẩm**. Code lane không có `preserveDrawingBuffer`, `readPixels`, `readRenderTargetPixels`, `toDataURL`, `toBlob`; Canvas `gl` chỉ có `antialias` + `powerPreference`. Bằng chứng §2. Cảnh báo đến từ pipeline screenshot/readback của Chromium headless (SwiftShader).
- Rà 3D: **không tìm thấy lỗi chắc chắn**. Có gate runtime mới chứng minh: reduced-motion lúc refresh (mount) và giữa chuyến bay, đổi mode khi đang drag, attach/detach cân bằng listener + rAF + OrbitControls dispose. Ghi nhận 1 điểm nhỏ không sửa (§3.2).
- Harness mới `v77_audit.cjs`: **9/9 PASS, exit 0**. Negative controls `v77_negative_controls.cjs`: **10/10 PASS, exit 0** (6 mutation → audit exit 1 đúng FAIL line → restore sha khớp → harness xanh lại).
- Toàn bộ gate 3D + palette + v76 + v77: **17/17 suite exit 0**. `tsc --noEmit` toàn project: **exit 0, 0 dòng**. `eslint` 10 file lane: **exit 0, 0 dòng**.
- Source sha256 y hệt v76: không đổi hành vi, không đổi key i18n.

## 1. Nguồn `THREE.Clock` (warning trong console Chromium headless)

### 1.1 Nơi gọi `new THREE.Clock` / `Clock()`

| Vị trí | Nội dung | Ghi chú |
|---|---|---|
| `frontend/node_modules/@react-three/fiber/dist/events-e51d7528.esm.js:1207` | `clock: new THREE.Clock(),` | Trong store khởi tạo của R3F (chunk ESM thật được `react-three-fiber.esm.js` import) |
| `frontend/node_modules/@react-three/fiber/dist/events-e51d7528.esm.js:17520` | `let delta = state.clock.getDelta();` | Nhịp frame của R3F dùng đúng clock này để tính `delta` truyền vào `useFrame` |
| `frontend/node_modules/@react-three/fiber/dist/events-0dab3c53.cjs.dev.js:1232` | `clock: new THREE__namespace.Clock(),` | Bản CJS dev (không phải bundle Next dùng) |
| `frontend/node_modules/@react-three/fiber/dist/events-98e95d43.cjs.prod.js:1232` | `clock: new THREE__namespace.Clock(),` | Bản CJS prod |
| `frontend/node_modules/three/src/core/Clock.js:61` | `warn( 'Clock: This module has been deprecated. Please use THREE.Timer instead.' ); // @deprecated, r183` | Nơi phát warning |
| `frontend/node_modules/three/build/three.core.js:56832` | dòng warning tương ứng trong build | Cùng nội dung |

Phiên bản:
- `three` **0.186.0** (`frontend/node_modules/three/package.json`)
- `@react-three/fiber` **9.8.2** (`frontend/node_modules/@react-three/fiber/package.json`), peer `"three": ">=0.156"`

### 1.2 Code lane

- Quét 10 file lane (`Clinic3DClient.tsx` + `clinic3d/*`): **0** tham chiếu `new Clock`, `new THREE.Clock`, `THREE.Clock`, `.clock` hay `clock:`. (Icon `Clock3` của lucide trong `Clinic3DClient.tsx` không liên quan.)
- `cameraRig.tsx:216-218` chỉ dùng `useFrame((_, delta) => { controlsRef.current?.step(delta * 1000); })`; `delta` do R3F tính từ `state.clock` nội bộ. Lane không tự tạo `Clock` hay helper nào bọc `Clock`.

### 1.3 Kết luận + đề xuất giảm

- Nguồn warning nằm trong **nội bộ `@react-three/fiber` 9.8.2**, không sửa được từ code lane nếu không patch `node_modules` (bị cấm). Vì vậy **không thay bằng `performance.now()` / `THREE.Timer` ở lane**: đổi `delta` của `useFrame` sẽ phải can thiệp store của R3F, không phải phạm vi file lane.
- `three` 0.186 đánh dấu `Clock` deprecated từ r183; R3F 9.8.2 vẫn tạo `new THREE.Clock()` khi khởi tạo store. Đề xuất cho coordinator: khi có bản `@react-three/fiber` mới chuyển sang `THREE.Timer`, nâng version (cần sửa `package.json`/lock, ngoài phạm vi lane này). Không nên hạ `three` xuống <0.183 hay lọc console toàn cục.
- Gate `v77_audit.cjs` check `CLOCK-NODE` (R3F 9.8.2 line 1207 + three 0.186 line 61 + R3F còn dùng `state.clock`) và `CLOCK-LANE` (0 tham chiếu trong lane + `useFrame` delta driver). Control âm: chèn `void new THREE.Clock();` vào `controls.ts` → `FAIL CLOCK-LANE` exit 1 → khôi phục.

## 2. `GPU stall due to ReadPixels`

### 2.1 Kiểm tra code lane

- 10 file lane: **0** chuỗi `preserveDrawingBuffer|readPixels|readRenderTargetPixels|toDataURL|toBlob`.
- `ClinicSceneR3F.tsx:465`: `gl={{ antialias: false, powerPreference: "high-performance" }}`. Gate parse đúng 2 key `[antialias, powerPreference]`, **không có `preserveDrawingBuffer`** (mặc định false của three).
- `frontend/node_modules/@react-three/fiber/dist/events-e51d7528.esm.js`: **0** tham chiếu `readPixels|preserveDrawingBuffer|toDataURL|toBlob`.
- `frontend/node_modules/three/src/renderers/WebGLRenderer.js`: mặc định `preserveDrawingBuffer = false,` (dòng 80); `_gl.readPixels` chỉ xuất hiện **2 lần**, tại dòng **3183** và **3265**, đều nằm trong `this.readRenderTargetPixels` (khai báo dòng 3132) / `this.readRenderTargetPixelsAsync` (dòng 3216). Code lane không gọi 2 hàm này.

### 2.2 Kết luận

Cảnh báo `GPU stall due to ReadPixels` phát sinh từ **Chromium headless/SwiftShader khi chụp screenshot hoặc readback compositor** (coordinator dùng Chromium headless). Không phải lỗi sản phẩm, không có đường code nào của lane đọc pixel hay bật `preserveDrawingBuffer`. Không cần sửa code sản phẩm; nếu muốn xác nhận thêm ở phía test, so sánh log console khi chỉ thao tác trang (không gọi `Page.captureScreenshot`) với khi chụp ảnh.

Gate `READPIXEL-LANE` + `READPIXEL-NODE`. Control âm: thêm `preserveDrawingBuffer: true` vào prop `gl` của `ClinicSceneR3F.tsx` → `FAIL READPIXEL-LANE` exit 1 → khôi phục.

## 3. Rà 3D một lượt

### 3.1 Các điểm đã rà và kết quả

| Nhóm | Kết quả rà | Bằng chứng |
|---|---|---|
| Listener/rAF khi unmount | `Clinic3DClient`: cleanup `fullscreenchange`, `keydown`, `matchMedia` (compact/reduced/coarse), rAF scroll/announce; `ClinicSceneR3F`: webglcontextlost/restored listener theo `canvasEl` + `DrawStatsReporter` clearInterval; `CameraRig`: `controls.dispose()`; `controls.detach()` gỡ window/document/canvas/rmQuery listeners, `cancelAnimationFrame`, `orbit.dispose()` | Gate `LISTENERS`: trước dispose `doc=1 win=4 canvas=6 rm=1`, sau dispose tổng **0**; rAF `1 -> 0`; `orbitDisposed=true`, listener của orbit rỗng. Control âm: xoá `window.removeEventListener("keydown", onKeyDown)` → `FAIL LISTENERS` exit 1 |
| Dispose khi đổi mode | Đổi mode không tạo/huỷ geometry; `setMode` chỉ đổi cờ orbit và áp pose; `clearTransientInput` xoá input; các effect dispose scenery/furniture theo ownership đã chứng minh ở v76 (`v76_hidden_bugs.cjs` 21/21, `v62_dispose_audit` FAIL=0, `v62_alloc_audit` FAIL=0) | `gates_v2.log` |
| Đổi mode khi đang drag | Walk drag active, `setMode("overview")` rồi `setMode("walk")` khi pointer cũ còn xuống: `clearTransientInput` đặt `drag.active=false`, `pointermove` cũ không xoay; drag mới hoạt động lại bình thường; OrbitControls trong three r186 cũng bỏ qua `pointermove` khi `enabled=false` (OrbitControls.js:1594) và vẫn dọn ở `pointerup` | Gate `DRAG-MODE`: `yawDrag=7.5`, `yawAfterModeSwitchMove=0`, `yawNewDrag=3`. Control âm: bỏ `drag.active = false;` trong `clearTransientInput` → `yawAfterModeSwitchMove=7.5` FAIL exit 1 |
| `prefers-reduced-motion` lúc refresh/mount | Shell khởi tạo state `reducedMotion=false`, nhưng `controls.attach()` dùng `(opts.reducedMotion ?? false) \|\| (rmQuery?.matches ?? false)` nên OS reduce=true vẫn nhảy tức thì ngay khi mount; deep-link `ReadyGate` dùng `{ instant: true }`; CSS `.route-line` có `@media (prefers-reduced-motion: reduce) { animation: none !important; }`; list scroll dùng `behavior: reducedMotion ? "auto" : "smooth"` | Gate `RM-REFRESH`: `rmMatches=true opts=false` → `immediate=7.500 after300ms=7.500`; `RM-CSS` pass. Control âm: đổi `\|\|` thành `??` → `immediate=51.981 after300ms=46.195` FAIL exit 1 |
| Reduced-motion giữa chuyến bay | `onRmChange` nhảy thẳng tới `fly.to` rồi huỷ fly | Gate `RM-MIDFLIGHT`: `start=51.981 mid=46.195 afterRmEvent=7.500 afterStep=7.500`. Control dương gián tiếp qua `RM-REFRESH` |
| Pointer capture/double-tap/lock | `onPointerDown/End` walk + touch double-tap overview; `pointerLockOnDrag` mặc định false; capture tự nhả theo spec pointerup/pointercancel; `clearTransientInput` + `detach` dọn trạng thái | Rà source `controls.ts:466-543, 687-710` |
| Spark layer | `enabled=false` mặc định (`SPARK_ENABLED=false`), không import chunk; effect lazy có cờ `disposed` và `disposeAll` idempotent | Rà `sparkLayer.tsx`, `ClinicSceneR3F.tsx:64,507` |

### 3.2 Ghi nhận nhỏ (không sửa vì không chắc chắn là lỗi, diff tối thiểu)

- `Clinic3DClient.tsx` inline CSS có `@media (prefers-reduced-motion: reduce)` tắt `.route-line` nhưng **không** tắt transition `.skip-link { transition: top .15s }` (bản 2D có `.skip-link { transition: none !important; }` trong media query). Ngoài ra còn `transition-opacity duration-500` cho live region và `transition` màu nền nút. Đây là transition trang trí ngắn, không phải chuyển động camera/route; nếu muốn parity tuyệt đối với 2D có thể thêm `.skip-link { transition: none !important; }` ở vòng sau (sẽ đổi hash `Clinic3DClient.tsx` và cần cập nhật pin v71/v73/v74).
- Không thấy lỗi rõ ràng nào khác trong phạm vi 10 file lane.

## 4. Gate chạy lại (scratch `/home/vuduytien/.jcode/scratch/3d77/`)

Lưu ý: lần chạy song song đầu tiên (gates + tsc/eslint cùng lúc) bị `ENOMEM` giữa vài harness do máy chỉ 7.6 GiB RAM; đã chạy lại **tuần tự** toàn bộ, log `gates_v2.log`, tất cả exit 0. `tsc` và `eslint` chạy riêng sau đó.

| Suite | Kết quả | Log |
|---|---|---|
| `v71_regress_3d.js` (43/43) | **43/43 PASS**, exit 0 | `gates_v2.log` |
| `v70_context_handlers.js` | FAIL=0, exit 0 | `gates_v2.log` |
| `v71_crossid.js` | FAIL=0, exit 0 | `gates_v2.log` |
| `v71_shared_equivalence.js` | FAIL=0, exit 0 | `gates_v2.log` |
| `v71_canvas_a11y.js` | **26/26 PASS**, exit 0 | `gates_v2.log` |
| `v63_skip_main.js` | FAIL=0, exit 0 | `gates_v2.log` |
| `v71_f_fullscreen_harness.js` | **9/9 PASS**, exit 0 | `gates_v2.log` |
| `v73_final_audit.cjs` | **16/16 PASS**, exit 0 | `gates_v2.log` |
| `v74_consistency_audit.cjs` | **22/22 PASS**, exit 0 | `gates_v2.log` |
| `v62_dispose_audit.js` | FAIL=0, exit 0 | `gates_v2.log` |
| `v62_alloc_audit_AFTER.js` | FAILURES=0, exit 0 | `gates_v2.log` |
| `v62_raf-harness.mjs` | **19/19 PASS**, exit 0 | `gates_v2.log` |
| `v69_palette_proof.mjs` | **34/34 PASS**, exit 0 | `gates_v2.log` |
| `v76_hidden_bugs.cjs` | **21/21 PASS**, exit 0 | `gates_v2.log` |
| `v76_negative_controls.cjs` | **12/12 PASS**, exit 0 | `gates_v2.log` |
| `v77_audit.cjs` (mới) | **9/9 PASS**, exit 0 | `audit.log`, `gates_v2.log` |
| `v77_negative_controls.cjs` (mới) | **10/10 PASS**, exit 0 | `negatives.log`, `gates_v2.log` |
| `./node_modules/typescript/bin/tsc --noEmit` toàn project | **exit 0, 0 dòng** | `tsc.log` |
| `./node_modules/.bin/eslint` 10 file lane | **exit 0, 0 dòng** | `eslint.log` |

Chi tiết mới `v77_audit.cjs` (`V77_AUDIT_PASS=9 FAIL=0`):

```
PASS CLOCK-NODE :: r3f@9.8.2 events-e51d7528.esm.js:1207 "clock: new THREE.Clock()" ; three@0.186.0 Clock.js:61 warning ; r3f clock refs=5
PASS CLOCK-LANE :: lane files referencing Clock=0 [] ; cameraRig useFrame delta driver=true
PASS READPIXEL-LANE :: lane refs=0 [] ; Canvas gl keys=[antialias,powerPreference] (no preserveDrawingBuffer)
PASS READPIXEL-NODE :: r3f refs=0 ; three WebGLRenderer default preserveDrawingBuffer=false=true ; _gl.readPixels only inside readRenderTargetPixels/Async at lines [3183,3265]
PASS RM-CSS :: route-line animation disabled under media=true ; list scroll uses reducedMotion=true ; skip-link transition guard (2D parity, informational)=false
PASS RM-REFRESH :: rmMatches=true opts=false -> immediate=7.500 after300ms=7.500 (expect 7.500 both, instant)
PASS RM-MIDFLIGHT :: start=51.981 mid=46.195 afterRmEvent=7.500 afterStep=7.500 (expect 7.500 at end)
PASS DRAG-MODE :: yawDrag=7.5 yawAfterModeSwitchMove=0 (expect 0) yawNewDrag=3 (expect 3)
PASS LISTENERS :: before doc=1 win=4 canvas=6 rm=1 ; after total=0 raf=1->0 orbitDisposed=true
```

Negative controls (`V77_NEGATIVE_PASS=10 FAIL=0`):

```
PASS CLOCK-LANE control: exit=1 targeted=FAIL CLOCK-LANE :: lane files referencing Clock=1 [controls.ts]
PASS READPIXEL control: exit=1 targeted=FAIL READPIXEL-LANE :: lane refs=1 [ClinicSceneR3F.tsx] ; Canvas gl keys=[antialias,powerPreference,...]
PASS RM-CSS control: exit=1 targeted=FAIL RM-CSS :: route-line animation disabled under media=false
PASS RM-REFRESH control: exit=1 targeted=FAIL RM-REFRESH :: immediate=51.981 after300ms=46.195
PASS DRAG-MODE control: exit=1 targeted=FAIL DRAG-MODE :: yawAfterModeSwitchMove=7.5 (expect 0)
PASS LISTENERS control: exit=1 targeted=FAIL LISTENERS :: after total=1
PASS restored client sha=7f301a1f729934a9
PASS restored scene sha=b64e4ac2bf078e4a
PASS restored controls sha=02533aa92d8c7a50
PASS harness after restore exit=0
```

Harness mới (scratch `3d77/`):
- `v77_audit.cjs` sha256 `cbf3b71c48ae7311ac1d352a203a98c8c72c48ebdee7e55e4926945422f77ce4`
- `v77_negative_controls.cjs` sha256 `d24508fc1a2d4da6229b2a609f7951c0e255c6a00d1605201344e821bdabc7a6`
- `audit.log` sha256 `237fd81e11f1661086d88459e4cfcfbcd352b023011c058e574565d01636ca0a`
- `negatives.log` sha256 `b8ab16a9ba261af18ffab2f323a7e391bae136b3ce7fd5d0ee173fbd9da47dde`
- `gates_v2.log` sha256 `77ad1318d8cf80605aea53c67b433ec6bbdc07df7b223c730cca4ee7bd6bdf66`
- `tsc.log` sha256 `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` (0 byte)
- `eslint.log` sha256 `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` (0 byte)

## 5. sha256 source sau vòng77 (KHÔNG đổi so với v76)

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

Tham chiếu không đổi:
- `lib/i18n.tsx` = `f1951207e62b415cd28867c488adfb0a97cf424eed0f7b0ffcd194cf80091e2d`
- `app/clinic-2d/Clinic2DClient.tsx` = `028b9c265ff0452a1a430e000adb201c12d4cb4b0e5fb35c5b5fd8a278f0ab43`

File duy nhất được tạo trong repo: `HANDOFF_SWARM_RESET_2026-12-16/3D_VONG77_REPORT.md`.
