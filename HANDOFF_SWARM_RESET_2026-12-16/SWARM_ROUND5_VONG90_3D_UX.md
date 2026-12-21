# SWARM ROUND 5 — VÒNG 90: CẢI THIỆN UI/UX 3D (`/clinic-2d`)

## 1. Swarm rule cũ
- Spawn 2 lane file-separated: `scene3d-90` (`frontend/app/clinic-2d/clinic3d/**`) và `ux3d-90`
  (`frontend/app/clinic-2d/Clinic3DClient.tsx`) theo old swarm rule.
- Không lane nào trả edit/report (worker biến mất/không hoạt động) → coordinator takeover toàn bộ,
  tự QA + sửa + gate + viết report thay lane (đúng old rule).

## 2. Thay đổi (commit `864a8ba`, 3 file, chưa đổi i18n `6ac75579`)
| File | sha16 before → after |
|---|---|
| `frontend/app/clinic-2d/Clinic3DClient.tsx` | `46c269f33754ff5c` → `fd5ac6e30acef9a5` |
| `frontend/app/clinic-2d/Clinic2DClient.tsx` | `aa166b6bc73d6d89` → `b193af4d8d7536ab` |
| `frontend/app/clinic-2d/clinic3d/scenery.tsx` | (trước v90) → `7509d268360aeebd` |

- **Mobile touch hint trước đây không bao giờ hiển thị**: `clinic.hintTouchShort` có class
  `hidden ... sm:hidden` (ẩn ở mọi kích thước). Bỏ `hidden`, giữ `sm:hidden` + `block min-w-0` →
  ở 390/320 hiện "Tap a room to view · Pinch to zoom" (3D + 2D parity). Trước: `display:none, 0×0`.
- **Hover feedback trong 3D**: pick proxy mesh có `onPointerMove/onPointerOut` (chỉ chuột, bỏ qua khi
  đang kéo/buttons≠0 và touch); phòng dưới con trỏ có viền sky `#0ea5e9`, canvas đổi `cursor:pointer`
  (dùng query DOM canvas thay vì sửa `gl.domElement` để pass eslint `react-hooks/immutability`), reset
  cursor khi rời/unmount. Trước: không có dấu hiệu click được.
- **Selected room beacon**: thêm cột sáng dọc emerald trong suốt (cylinder h=4.1, opacity .32) tại tâm phòng
  đang chọn, ngoài khung viền + sàn đã có → dễ tìm phòng từ overview.
- **A/B route markers dễ thấy hơn**: thêm cột mốc cao 2m + nâng badge sprite lên y=2.25, scale 1.1→1.35
  để vượt tường overview hạ thấp (0.42) và dễ nhận ra điểm đầu/cuối tuyến.
- **Tooltip nút reset walk mode**: `title="Về cổng / bãi cứu thương"` hardcoded tiếng Việt →
  `title={t("clinic.resetRouteLabel")}` (khớp aria-label, EN "Return to route start").
- Giữ nguyên: demand frameloop (`invalidate` khi hover/selection đổi), keyboard, reduced-motion,
  dispose/listener symmetry, i18n keys.

## 3. Bằng chứng (test build `NN4Is-eVSdc3HscSlSAvo`, backend 8010)
- `gate_v90_3d_ux.py` (mới): **trước fix 4 FAIL/8 EXIT 1** (`gate_v90_before.out`: hint 3D `display:none`,
  hint 2D `display:none`, không có pointer cursor khi hover, reset title tiếng Việt) → **sau fix 9/9 PASS**
  (`gate_v90_after.out`: hint 390 hiển thị 366×15, hover cursor pointer tại (0.25,0.55), click chọn phòng
  (`Sảnh chính & Cổng vào` → `Bàn thông tin & Hướng dẫn`), reset title/aria = "Return to route start",
  0 pageerror). Negative control = chính gate chạy trên build trước fix.
- `verify3d.py`: **20/20** (draw calls/tris trong budget ≤200/≤90000, overview/walk non-blank, orbit đổi ảnh,
  walk mode switch, no PCFSoft warning, no pageerror).
- `gate_r2_layout.py`: **41/41**; `gate_r2_polish.py`: **9/9** (touch walk controls vẫn trong canvas,
  không overlap, 320/390).
- `tsc --noEmit`: EXIT 0; `eslint` 3 file: EXIT 0 (sau fix immutability).
- Ảnh evidence: `shots3d/r5_before_{desk,mob}.png`, `shots3d/r5_after_{desk,mob}.png`.
- Draw stats desktop sau thay đổi: xem `v90_verify3d.out` (trong budget).

## 4. ⚠️ VIỆC CÒN LẠI NGÀY MAI (chưa làm do handoff gấp)
- **Chưa build delivery cho v90**: `.next` hiện là **test build `NN4Is-eVSdc3HscSlSAvo`** (có
  `NEXT_PUBLIC_API_URL=8010`), dựng trước khi sửa eslint cursor (chỉ khác cơ chế set cursor:
  `gl.domElement` → DOM query canvas). Delivery build gần nhất `sg5TvLeXTPegI-FLq-AnZ` **chưa gồm `864a8ba`**.
- Việc cần làm khi mở lại:
  1. `cd frontend && NEXT_PUBLIC_API_URL=http://127.0.0.1:8010 ./node_modules/.bin/next build` (test) →
     start backend 8010 + next 3000 → chạy lại `gate_v90_3d_ux.py` (kỳ vọng 9/9, kiểm cursor sau khi đổi
     sang query canvas), `verify3d.py` 20/20, `gate_r2_layout.py` 41/41, `gate_r2_polish.py` 9/9.
  2. Build delivery **KHÔNG env** → cập nhật `BUILD_ID` trong
     `/home/vuduytien/.jcode/scratch/uifound111/v132_build_audit.cjs` → chạy `v130_metadata.cjs` 83/83,
     `v131_robots.cjs` 42/42, `v132_build_audit.cjs` 46/46; grep `127.0.0.1:8010` trong `.next/static` = 0.
  3. Commit docs/digest, push `git push origin HEAD:refs/heads/tien-feature` (**KHÔNG đụng `main`**),
     dừng server (`stopnext.py`/`stopback.py`).
- Server 3000/8010 hiện **đã dừng**; cây track sạch sau commit docs; i18n `6ac75579` (EN=HI=843) không đổi.
- Artifact: `$USERTEST/gate_v90_3d_ux.py`, `gate_v90_before.out`, `gate_v90_after.out`,
  `v90_verify3d.out`, `v90_layout.out`, `v90_polish.out`, `tsc_v90b.log`, `eslint_v90b.log`,
  `shots3d/r5_{before,after}_{desk,mob}.png`.
