# CLINIC 3D VÒNG 83 — Làm 3D thật hơn (ánh sáng, bóng đổ, vật liệu, khung hình) + UI shell

Phiên 2026-12-20. Audit bằng ảnh canvas thật (Chromium headless + SwiftShader, backend 8010 trên bản copy
`$USERTEST/queueless_deep.db`), so sánh trước/sau.

## 1. Đánh giá trước (baseline `shots3d/before_canvas_{desk,mob}.png`)
- **Phẳng, thiếu khối**: không có shadow map/AO; `hemisphereLight 1.15` + `directionalLight 1.55` làm mọi mặt
  tường/đồ vật sáng gần như nhau; tường dùng cùng màu pastel với sàn (CAT_COLORS) → phòng chỉ là các ô màu.
- **Khung hình cắt ở mobile**: camera khởi đầu cố định `[0, 34, 44]` (Canvas prop) chứ không phải home pose;
  homePose cũ dùng công thức ngang/sâu bỏ qua phối cảnh nên ở aspect 1.11 hai cánh Đông/Tây của tòa nhà
  **ra ngoài canvas** (ảnh before_canvas_mob).
- **Nền trời phẳng** một màu `#dbeafe`, đường chân trời gắt giữa sky và slab; `antialias: false`, `dpr [1,1.75]`
  → răng cưa ở viền.
- **Đồ đạc** là hộp phẳng một màu, không có gradation sáng/tối theo chiều cao.

## 2. Thay đổi (sha trước → sau)
| File | Trước | Sau | Nội dung |
|---|---|---|---|
| `clinic3d/ClinicSceneR3F.tsx` | `b64e4ac2…` | `832f405b…` | `shadows` bật (PCF, pin `gl.shadowMap.type = PCFShadowMap` vì three 0.186 bỏ PCFSoft → hết warning), `antialias: true`, `dpr [1,2]`, nền/fog `#e8f1fa` |
| `clinic3d/scenery.tsx` | `102f64a6…` | `4a7c4804…` | `SkyDome` gradient; rig sáng 3 điểm (hemi 0.5, key 2.25 ấm [28,60,28] **castShadow** 2048 ortho ±38/±32, fill lạnh 0.42); tường **trắng** `WALL_COLOR` + AO dọc bake vào vertex color (`addVerticalShade` 0.8→1.0); sàn category đậm hơn (`CAT_HEX`: `#bbf7d0/#bfdbfe/#fecaca/#fde68a/#cbd5e1/#ddd6fe`); floor/slab/corridor/threshold/ribbon `receiveShadow`, wall/door `castShadow`; door leaf `#e8eef6` |
| `clinic3d/furniture3d.tsx` | `6bc06e15…` | `49f62704…` | unit box bake AO dọc (0.76→1.0) + `vertexColors`, roughness 0.8; mọi `instancedMesh` + GLB cây `castShadow/receiveShadow` |
| `clinic3d/controls.ts` | `02533aa9…` | `891e83c1…` | `homeFitDistance(aspect)` chiếu 8 góc footprint (sàn+tường) qua đúng mô hình camera (`applyOrbitPose`) → tìm khoảng cách nhỏ nhất giữ mọi góc trong khung (mx 0.93, my 0.9); `OVERVIEW_HOME_POLAR_DEG 50 → 40` (góc diorama cao hơn, lấp chiều cao); **attach() áp home pose ngay** thay vì để camera prop `[0,34,44]` |
| `clinic3d/sceneSpec.ts` | `d59a0377…` | `11bae4ae…` | label world width cap 2.4 → 2.6 m (dễ đọc hơn) |

## 3. Kiểm chứng
- Ảnh: `$USERTEST/shots3d/v4_canvas_{desk,mob}.png` (desktop 1010×660, mobile 356×320) — tường trắng có bóng đổ
  mềm trong phòng, sàn màu rõ theo khu, sky gradient, AA mịn; mobile thấy **trọn** tòa nhà (trước bị cắt 2 bên).
  Walk mode: `v3_walk1.png` (tường + cửa + cây có bóng).
- Gate mới `$USERTEST/verify3d.py`: **20/20 EXIT 0**
  (canvas 1, 0 pageerror, chỉ còn warning `THREE.Clock` của R3F, 0 warning PCFSoftShadowMap, draw stats
  63–103 calls / 18.7–21.0k tris, ảnh canvas không trắng, nút xoay đổi khung, Walk/Overview đổi mode, mobile + desktop).
- Static: `3d-loop52-raf-harness.mjs` 19/19; `3d-loop51-replica.mjs` pass=34 fail=9 (9 fail là drift cũ từ
  loop51, không phải hồi quy do vòng này — không thêm listener/raf nào).
- tsc 0, eslint 0 (5 file 3D), build test OK; i18n không đổi (`6ac75579`, EN=HI=843, 1115 site `t()`).

## 4. Chốt
- Commit **`d036013`** (8 file: 5 file 3D + report + handoff + digest), push `7c6d78e..d036013` lên `tien-feature`.
- Delivery build **`esh3h8Ck6EVNzTotPIyeD`** (không `NEXT_PUBLIC_API_URL`): tsc 0, next build 0, eslint 0,
  24 HTML; v130 **83/83**, v131 **42/42**, v132 **46/46** (đã pin BUILD_ID mới) — tất cả EXIT 0.
- `window.confirm` = 0; server test đã dừng (3000/8010 = 000); cây track sạch.
