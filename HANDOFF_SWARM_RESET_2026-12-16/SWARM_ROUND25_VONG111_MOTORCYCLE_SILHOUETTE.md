# SWARM ROUND 25 — VÒNG 111: HÀNG XE MÁY NGOÀI TRỜI TÁCH SILHOUETTE (COORDINATOR + 2 LANE SWARM)

- Base `d1331fd` (v110). Coordinator sửa source, 2 lane swarm chạy song song (gate + clearance/tsc).
- Sửa **1 file**: `frontend/app/clinic-2d/clinic3d/furnitureSpec.ts` (10 thêm / 5 bớt).

## 1. Vấn đề đo được (walk-spawn 1280×900, canvas host 850×660)
- Ảnh walk-spawn (`probe_v111_car_shadows.py`, `probe_v111_walk_spawn.png`):
  mask thân xe tối (r<45,g<53,b<70,b≥r,b−r<45) trong x 440..850, y 350..460 → **3 khối**, không phải 4:
  `500..547 (w48)`, `562..623 (w62)`, **`625..780 (w156)`** — xe 3 và 4 chập một silhouette.
  Column profile dải bóng: **không có cột nào trống** giữa x≈470..780 (bóng chân cũng liền).
- Đối tượng là **hàng xe máy** `x=908, py=[830,850,870,890]` (không phải hàng ô tô x=470).
- Hình học khớp tuyệt đối: chiếu perspective (cam `(697,818,1.6)`, yaw 85.5°, fov 50, 850×660)
  cho gap thân xe 3→4 = **−13.4px** (đo được −13px), tâm xe 3→4 chồng nhau.
  Nguyên nhân: pitch 20px = 1.0m nhưng thân xe sâu 0.6m=12px, hở chỉ 8px; bóng chân đổ **0.513m/trục
  = 10.3px** (đèn `[28,60,28]`, elevation 22.92°) > 8px → bóng cũng chập.

## 2. Chọn toạ độ (quét có ràng buộc, không phải "đoán")
Ràng buộc: trong khung (mép đông ≤843px), hở lane5 (y≤816) ≥4px, hở cây/đèn (mép đông 856px), hở lòng
đường, ngoài sân ER, trên apron. Kết quả quét: phần lớn phương án trong khung chỉ đạt gap 0..8px.
**Chọn `x=940, py=[828,858,888,918]`** (pitch 30px = 1.5m, dời đông +32px):
- body gap **12.5px**, bóng chân gap **16.7px**, mép đông màn 832.3 < 843, hở lane5 6px, hở cây/đèn 64px.

## 3. Kết quả gate (before/after + control âm)
`coord-104/gate_v111_bike_row.py` (lane dove viết; playwright, screenshot chỉ canvas host, CC 4-lân cận,
`cnt≥400`, x 440..850 y 350..460; có env `GATE_IMAGE` để chạy offline):
- **BEFORE** (ảnh walk-spawn build delivery `iqP1C…`, code chưa sửa): **3 failures / 5** —
  `count_4_body_components` (n=3), `min_body_gap_ge_6` (gaps [14,1]), `widest_component_le_120` (w=156).
- **AFTER** (test build `GsqtVYg_hzN9cyU8gudoS`, code có fix): **5/5 PASS** —
  4 khối `492..531 (w40)`, `574..629 (w56)`, `658..729 (w72)`, `743..831 (w89)`; gaps **[42, 28, 13]**;
  mép đông **831 ≤ 843**; không overlap.
- Negative control = chính BEFORE (ảnh thật của code cũ), gate đỏ đúng 3 chỗ.

## 4. Lane verify (swarm, không cần server)
`coord-104/verify_bike_clearance.py`: **6/6 PASS** — hở cây/đèn **64px**, hở lòng đường **85px**,
hở sân ER **280px**, trong apron (margin nam 136px), 4 xe không chồng nhau (pitch 30 > sâu 12, gap 18px),
hở lane5 ≥4px.
`tsc --noEmit` **exit 0** (`tsc_v111b.out`), `eslint furnitureSpec.ts` **exit 0** (`eslint_v111b.out`).

## 5. Regression (test build `GsqtVYg_hzN9cyU8gudoS`)
**Bị RAM, không phải code**: máy chỉ còn **417MB** (stack Docker Doctor Plant chiếm ~4.3GB: app.jar 1.7GB,
llama-server 1.3GB, clickhouse 0.67GB, neo4j 0.57GB), swap đầy → Chromium timeout 30s:
`v101_takeover exit=1` (Page.goto timeout), rồi `v99_2d` 54/55. Build cũng từng fail `ENOMEM`
(`ChunkLoadError … failed to load chunk`) trước khi dùng `CIRCLE_NODE_TOTAL=1` → build xanh.
⇒ **Regression 28-gate cần chạy lại khi RAM trống**; gate v111 + clearance + tsc/eslint thì đã xanh.

## 6. Build / delivery
- Ghi chú build: Next 16 sinh BUILD_ID mới mỗi lần build → phải pin lại `v132_build_audit.cjs`.
- Test build (API 8010): `GsqtVYg_hzN9cyU8gudoS`.
- Delivery build (không env): xem log `build_delivery_v111.log` / `.next/BUILD_ID` — grep `127.0.0.1:8010` = 0.
- sha16 `furnitureSpec.ts` **`960b0a6646f50c6b`**; 3D/2D/i18n/data không đổi.

## 7. Việc còn mở
- **Regression 28-gate trên test build** chưa hoàn tất vì RAM (cần chạy lại khi tắt stack Docker khác).
- v110 vẫn chờ quyết định UX: header 3D @320×568 = 208.1px; 4 phương án A/B/C/E đều mất control/hint.
- `journeyPlaceholder` 12px contrast 4.65 ở HI 320 (advisory).
