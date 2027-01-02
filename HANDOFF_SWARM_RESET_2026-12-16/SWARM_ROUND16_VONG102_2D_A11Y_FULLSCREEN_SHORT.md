# SWARM ROUND 16 — VÒNG 102: 2D FULLSCREEN FOCUS TRAP + ROUTE STEPS A11Y + SHORT-VIEWPORT HEADER (COORDINATOR TAKEOVER)

- Base `8117c77`, `tien-feature`. Cả 3 lane (`scene2d-102` swan, `scene3d-102` hog, `ux3d-102` poodle/stallion)
  chạy ~45 phút không diff, không report → dừng, coordinator takeover. Probe còn lại của lane:
  `scratch/scene2d-102/{qa_v102.py,qa2.py,baseline_map.out}`, `scratch/scene3d-102/gate_v102_scene3d.py`
  (before 15/15 PASS, không có lỗi mới) — không có finding 3D mới nên vòng này chỉ sửa 2D.
- Test build before `U-wCGOz0C7wS7bgoan-Wp` → verify `0Y7kWnCUe5ESanAoOdrSN`.
- Fix commit **`ca13b8f`** (`Clinic2DClient.tsx` `fcb2b906→ff584558`, i18n `6ac75579` không đổi), 3 lỗi có bằng chứng:
  1. `#clinic-route-steps` là scrollable region (`max-h-48 overflow-y-auto`, sh 258 > ch 192 ở 320) nhưng
     không focus được → axe-core **serious `scrollable-region-focusable`** (chỉ 2D, 3D đã có `tabIndex=0` từ v100).
     Thêm `tabIndex={0}` + `overscroll-contain` + focus ring. axe 2D 320 EN/HI: 1 violation → **0**.
  2. Fullscreen 2D không có focus trap: Tab khỏi control cuối rơi vào `<body>` (`inBody true, inside false`),
     Shift+Tab tương tự; đóng fullscreen bằng nút Exit cũng để focus ở `<body>`. Thêm trap `Tab`/`Shift+Tab`
     tuần hoàn trong `document.fullscreenElement === mapSectionRef.current` + restore focus về svg khi thoát.
     (giống v100 của 3D).
  3. Short viewport (≤560px: 568x320, 740x360, 320x500, 400x460): header sticky cao 236–284px che
     **80.5% / 97.5% / 100% / 80.8%** map sau khi scroll. Thêm `@media (max-height: 560px) { main > header
     { position: relative !important; top: auto !important } }` (đúng rule 3D dùng từ v99) → overlap **0 px**.
- Gate mới `$JCODE_SCRATCH_DIR/coord-102/gate_v102_2d_takeover.py`: BEFORE **0/11 PASS (11 FAIL)** → AFTER
  **11/11 PASS**. Control âm `control_runtime.py` (sabotage runtime: chặn set tabindex, stopImmediatePropagation
  Tab, ép sticky inline !important, blur khi thoát fullscreen) → **0/11 pass, sensitive=True**.
- tsc 0, eslint 0. Regression trên verify build (28 gate): v101 11/11, v99 2d 55/55, v97 2d 29/29, v96 2d 67/67,
  v100 ux 15/15, v99 ux 18/18, v97 ux 18/18, v96 ux 23/23, v99 3d 15/15, v97 3d 16/16, v96 3d 18/18,
  v97 src 15/15, v99 src 17/17, v90 9/9, v91 31/31, v92 6/6+10/10, v93 6/6+4/4, verify3d 20/20, layout 41/41,
  text2d 8/8, polish 9/9, audit 97/97, clinic_audit 42/42, v88 8/8, r2_features 34/34 (lần đầu flaky 2 fullscreen
  FAIL, rerun 34/34). `v96_source` 9/12 FAIL là lỗi **có sẵn ở HEAD** (chạy lại trên file HEAD cho kết quả y hệt).
- Delivery KHÔNG env **`SELKTXmhv7kzPdhI1tYZu`** (grep 8010 static/server = 0), pin v132 đã cập nhật:
  `v130` **83/83**, `v131` **42/42**, `v132` **46/46**. Servers dừng; cây sạch.
- Ảnh evidence: `coord-102/after_landscape_568x320_scrolled.png`, `after_route_steps_focus_320.png`,
  `after_fullscreen_1280.png`.
