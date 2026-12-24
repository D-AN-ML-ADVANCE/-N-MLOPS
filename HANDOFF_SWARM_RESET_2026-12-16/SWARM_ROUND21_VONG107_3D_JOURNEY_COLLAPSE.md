# SWARM ROUND 21 — VÒNG 107: 3D GOM NAV "LỘ TRÌNH KHÁM" SAU DISCLOSURE Ở <sm (COORDINATOR)

- Base `cf3addf` (v106). Coordinator tự làm.
- Vấn đề đo được ở 320×568 (verify build `IzXyeXuI-Up7_2fCp3fd3`, code `cf3addf`): giữa header và map còn
  nav "Lộ trình khám" cao **142px (EN) / 118px (HI)**:
  row1 68px (title 147.7px + CTA 183px wrap 2 dòng) + `ol` 7 pill 48px (scroll-x) + padding nav 16px.
  Canvas top **438.1px (EN) / 414.1px (HI)** → chỉ thấy **129.9 / 152.9px** canvas. 2D không có block này
  (map top 301.1px).
- Đo ứng viên bằng DOM emulation trước khi sửa (`coord-104/probe_v107_journey.py`):
  | phương án | navH | canvas top | visible |
  |---|---|---|---|
  | hiện tại | 142 (EN) | 438.1 | 129.9 |
  | A ẩn `ol` + row 1 hàng | 74 | 370.1 | 197.9 |
  | B A + CTA icon 44px | 62 | 358.1 | 209.9 |
  | C ẩn cả row1 | 18 | 314.1 | 253.9 |
  → chọn **B** (giữ title + CTA, chỉ ẩn dải bước, canvas +79px).
- Sửa (1 file, `Clinic3DClient.tsx`, 20 dòng thêm / 6 bớt):
  1. state `journeyNavOpen` (mặc định false).
  2. `< isCompact` (<=639px): tiêu đề thành nút disclosure 44px (`aria-expanded`, `aria-controls="clinic3d-journey-steps"`,
     `ChevronDown` xoay 180°, `motion-reduce` không transition qua `reducedMotion`); `sm+` giữ nguyên `<p>`.
  3. `ol#clinic3d-journey-steps`: `hidden` khi `isCompact && !journeyNavOpen`, ngược lại `mt-2 flex ...`.
     Chọn 1 bước thì `setJourneyNavOpen(false)` (đóng sau khi điều hướng).
  4. CTA: dưới sm `w-11 px-0` + chữ trong `span.sr-only` + `aria-label` → vẫn 44×44 và vẫn tên
     "Walk the journey" / "यात्रा पर चलें" (gate `r2_features` dùng accessible name).
- Kết quả đo (320×568, verify build `N-O85umcEToDwhO7jODsA`):
  - nav **142 → 62px (EN)**, **118 → 62px (HI)**
  - canvas top **438.1 → 359.1px (EN)**, **414.1 → 359.1px (HI)**
  - canvas visible **129.9 → 208.9px (EN)**, **152.9 → 208.9px (HI)**
  - disclosure 195.7×44 (EN) / 148×44 (HI); mở ra: 7 pill, min 44px, nav 118px; đóng lại: 62px.

## Gate + control âm
`coord-104/gate_v107_3d_journey_collapse.py` (28 check, en + hi): nav ≤ 68px; canvas top ≤ 365px;
visible ≥ 200px; disclosure ≥ 44px + `aria-expanded=false` + `aria-controls` trỏ tới element tồn tại;
`ol` không render khi đóng (h 0, hidden); CTA còn ≥ 44px + đúng tên; touch target ≥ 44px (cả 2 trạng thái);
axe serious/critical = 0 (cả 2 trạng thái); mở ra `aria-expanded=true` + 7 pill ≥ 44px; đóng lại về 62px;
CTA vẫn vào walk mode; không page error.
- BEFORE (build `IzXyeXuI-Up7_2fCp3fd3`, code `cf3addf`): **20/28 FAIL**.
- AFTER (build `N-O85umcEToDwhO7jODsA`, code `41bf891`): **28/28 PASS**.
- tsc 0, eslint 0.

## Regression (verify build `N-O85umcEToDwhO7jODsA`)
27/28 gate xanh: v101 11/11; v99 2d 55 ux 18 3d 15; v97 29/18/16; v96 2d 67 ux 23 3d 18; v100 ux 15/15
(đã sửa check flake thành draw-count, xem dưới); v95 9/9; v91 31/31; v92 6/6+10/10; v93 6/6+4/4;
verify3d 20/20; layout 41/41; text2d 8/8; polish 9/9; audit 97/97; clinic_audit 42/42; r2_features 34/34;
v97 src 15/15; v99 src 17/17. `v96_source` 9/12 FAIL = có sẵn ở HEAD. Chạy lại trên build v107:
v104c 3/3 (normalize 1.0), v105 4/4 (idle static sau khi gõ: 3/3 True), v106 12/12 (row 44px, canvas top 359.1).

## Sửa gate v100_ux3d (flake đã chứng minh)
Check "overview canvas idle is static" so 2 screenshot canvas → flake vì chính screenshot làm Chromium vẽ lại
canvas (idle 1.5s = 0 draw, 1 element screenshot = 18 draw). Đổi sang **đếm draw call thật**
(patch `drawElements/drawArrays/drawElementsInstanced/drawArraysInstanced`): screenshot settle →
reset đếm → 900ms idle → `idle_draws_900ms == 0`. Chạy 3 trial trên build `IzXyeXuI-Up7_2fCp3fd3`:
**15/15 ×3**, `idle_draws = 0` ×3; và trên build v107 vẫn 15/15.

## Build / delivery
- Commit code **`41bf891`**; sha16 `Clinic3DClient.tsx` **`b49884e3 → 5b044e618a8eacb5`**; i18n `6ac75579`, 2D `7f35ac5c` không đổi.
- Delivery KHÔNG env **`NPPeaj-Q3pN4tYRs2hkc_`** (grep `127.0.0.1:8010` trong `.next/static .next/server` = rỗng);
  pin `v132_build_audit.cjs` cập nhật: `v130` **83/83**, `v131` **42/42**, `v132` **46/46**.

## Việc còn mở
- Header 3D @320×568 vẫn 276.1px (sau v106). Muốn canvas top gần 314px nữa thì phải cắt header (quyết định UX).
- 3D bóng chân 2 xe cuối chập silhouette + `shadowMap.needsUpdate` cho mesh castShadow động (chưa đo pixel).
- `journeyPlaceholder` 12px contrast 4.65 ở HI 320 (advisory).
