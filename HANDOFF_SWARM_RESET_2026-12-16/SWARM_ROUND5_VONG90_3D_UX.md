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

## 4. Hoàn tất build delivery + kiểm chứng lại (2026-12-22)
- Test rebuild (env `NEXT_PUBLIC_API_URL=http://127.0.0.1:8010`): BUILD_ID `S-QOktdU81I-AluGi_X2s`,
  `BUILD_EXIT:0`. Backend 8010 trên DB copy + frontend 3000 chạy lại. Gates trên test build sau lint-fix:
  `gate_v90_3d_ux` **9/9 EXIT 0**, `verify3d` **20/20**, `gate_r2_layout` **41/41**, `gate_r2_polish` **9/9**,
  `gate_clinic_audit_fixes` **42/42** (log `v90b_*.out`). Cursor pointer qua DOM query canvas vẫn PASS.
- Dừng server (`stopnext.py` killed [3547], `stopback.py` killed_backend [2548]; curl F=000 B=000).
- Delivery build **KHÔNG env**: `NODE_OPTIONS=--max-old-space-size=1536 ./node_modules/.bin/next build` →
  `BUILD_EXIT:0`, BUILD_ID **`JSxkfAFdhtJy2j9BCws7w`**. `grep 127.0.0.1:8010` và `localhost:8010`
  trong `.next/static` = **0/0**.
- Pin `BUILD_EXPECTED = "JSxkfAFdhtJy2j9BCws7w"` trong `v132_build_audit.cjs`:
  `v130_metadata.cjs` **83/83**, `v131_robots.cjs` **42/42**, `v132_build_audit.cjs` **46/46** (tất cả EXIT 0;
  log `v130_v90.out`, `v131_v90.out`, `v132_v90.out`).
- `.next` hiện là delivery build `JSxkfAFdhtJy2j9BCws7w` (gồm commit `864a8ba`, i18n `6ac75579`).
  Server 3000/8010 đã dừng; cây track sạch. **Không còn việc tồn đọng.**
- Artifact: `$USERTEST/gate_v90_3d_ux.py`, `gate_v90_before.out`, `gate_v90_after.out`,
  `v90b_{gate_v90,verify3d,layout,polish,audit}.out`, `build_v90_{test,delivery}.log`,
  `shots3d/r5_{before,after}_{desk,mob}.png`.
