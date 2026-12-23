# SWARM ROUND 10 — VÒNG 95: 3D SHELL UX/A11Y (MOBILE HEADER, ROWS, FULLSCREEN, REDUCED-MOTION)

## 1. Swarm rule cũ
- Test env: test build `JeoTgsQ5Hpwsz3iXq00LS` (web 3000 + backend 8010).
- Spawn 3 lane file-separated: `scene2d-95` (dolphin, `Clinic2DClient.tsx`), `scene3d-95` (octopus,
  `clinic3d/**`), `ux3d-95` (scorpion, `Clinic3DClient.tsx`).
- `dolphin` + `octopus` **failed do provider error** (`tokdeepseek-v4.1-flash` terminated) trước khi sửa
  file (chỉ có probe/scratch: dolphin tìm thấy 1 overlap text 2D "BÃI XE CỨU THƯƠNG" vs "Cấp cứu" ratio
  0.22-0.25 nhưng chưa sửa; octopus chưa tới baseline script).
- `scorpion` sửa `Clinic3DClient.tsx` + viết gate `gate_v95_ux3d.py` (pre-fix 25 FAIL/44), chạy tsc/eslint
  0, rồi dừng ở ~30-50 phút → coordinator takeover: sửa nốt 2 lỗi reduced-motion, sửa harness regex hi,
  rebuild test, chạy gate after + NEGCTL + full regression, delivery.

## 2. Thay đổi (commit `790b929`, 1 file `Clinic3DClient.tsx`, i18n `6ac75579` không đổi)
sha16 `6da8f3b9915318dd` → `165080bca70d7e47` (31 thêm / 16 bớt):
- **Header mobile không sticky**: `<640px` header `relative` (trước sticky 284px = 50% viewport 320×568),
  `sm:sticky sm:top-0` giữ desktop; `scroll-padding-top` mobile 220px→12px; room list `scroll-mt-4`.
- **Room row name đọc được**: bỏ badge trạng thái khỏi dòng tên (trước bóp tên còn 0px ở 320/390);
  status vẫn có ở dòng text dưới + busy icon + aria-label.
- **Fullscreen**: layout flex cột giữ room picker trong viewport (trước picker top 899 > viewport 900 bị
  cắt), canvas vẫn sized/drawing; exit fullscreen bằng nút/Escape trả focus về map frame thay vì BODY.
- **320px result-count pill** không bị cắt (flex-wrap + `max-sm:basis-32`, zoom group `max-sm:ml-auto`).
- **Footer OPD queue link** ≥44px cao (`min-h-[44px] inline-flex items-center`).
- **prefers-reduced-motion**: `#clinic3d-live` và `.skip-link` `transition: none !important` (bản scorpion
  đặt rule trước base rule nên bị override; coordinator thêm `!important` + selector live toast), live toast
  thêm `motion-reduce:transition-none`.
- **Skip link / câu chữ**: không đổi; i18n keys không đổi.

## 3. Bằng chứng (test build `_R5FqnAAZTgSPh1ONn88Z`)
- Gate mới `$JCODE_SCRATCH_DIR/ux3d-95/gate_v95_ux3d.py`:
  - Pre-fix: **25 FAIL/44** (`gate_v95_before.out`) — gồm 3 fail regex hi cho closed text là false-negative
    của gate (đã sửa sang `मरीज़ स्वीकार नहीं`); thực chất 22 lỗi thật.
  - Sau fix: **44/44 PASS EXIT 0** (`gate_v95_after.out`: row name minW 94-160px, count pill 94/164/145px
    không clip, footer link h=44, mobile header pos relative & bottom<=0, desktop sticky; fullscreen picker
    visible + calls >0; exit focus aria "3D viewport..."; reduced-motion live/skip transition 0s; normal 0.5s).
  - Negative control `NEGCTL=1` (inject old DOM state): **22 FAIL/44 EXIT 1** (`gate_v95_negctl.out`).
- Regression (`v95_*.out`): `gate_v90` 9/9, `gate_v91` 31/31, `gate_v92_longwait_i18n` 6/6,
  `gate_v92_shell` 10/10, `gate_v93_scene_perf` 6/6 (29 calls), `gate_v93_shell_perf` 4/4, `verify3d` 20/20,
  `gate_r2_layout` 41/41, `gate_r2_polish` 9/9, `gate_clinic_audit_fixes` 42/42, `gate_r2_features` 34/34
  (rerun sau flake 2D fullscreen lần đầu); tất cả EXIT 0.
- `tsc --noEmit` EXIT 0; `eslint Clinic3DClient.tsx` EXIT 0.
- Ảnh: `$JCODE_SCRATCH_DIR/ux3d-95/v95_after_{en_320_rows,en_1280_rows,fs_390,fs_1280}.png`,
  `v95_before.out`, `v95_after.out`, `v95_negctl.out`.

## 4. Lane 2D/3D scene
- `scene2d-95`/`scene3d-95` không có edit nào (provider error) → không đổi code 2D/scene. Ghi nhận finding
  còn mở của dolphin: SVG 2D `BÃI XE CỨU THƯƠNG` (x1101,y474) bị text nhãn phòng P604 "Cấp cứu" (x1102.5,
  y482.75) chồng bbox ratio 0.22-0.25 và bị room che; chưa sửa trong vòng này.

## 5. Build delivery + audit
- Dừng server (`stopnext.py` killed [60108], `stopback.py` killed_backend [32501]; curl F=000 B=000).
- Delivery build KHÔNG env: `BUILD_EXIT:0`, BUILD_ID **`XZ54FDDMwB4eapaH-nStP`**; grep `8010` trong
  `.next/static` = 0. Pin `v132_build_audit.cjs` → `v130` **83/83**, `v131` **42/42**, `v132` **46/46**.
- `.next` là delivery build `XZ54FDDMwB4eapaH-nStP` (gồm `790b929`); server đã dừng; cây track sạch.
- Artifact: `$JCODE_SCRATCH_DIR/ux3d-95/{gate_v95_ux3d.py,gate_v95_before.out,gate_v95_after.out,gate_v95_negctl.out}`,
  `$USERTEST/v95_*.out`, `build_v95_{test,test2,test3,delivery}.log`.
