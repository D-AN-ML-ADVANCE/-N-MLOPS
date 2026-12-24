# SWARM ROUND 22 — VÒNG 108: 3D BỎ BADGE TRANG TRÍ 40px Ở <sm → CANVAS TOP 359.1 → 313.1px (COORDINATOR)

- Base `41bf891` (v107). Coordinator tự làm.
- Vấn đề đo được ở 320×568 (verify build `N-O85umcEToDwhO7jODsA`, code `41bf891`, `probe_v108_header.py`):
  header 3D **276.1px** = home link 44 | khối tiêu đề 40 (badge 40 + H1 wrap dòng riêng) | search 44 |
  chip 52 | hàng kết quả+zoom 44 | padding. Canvas top 359.1px, visible 208.9px.
- Hai hướng đo bằng DOM emulation trước khi sửa:
  | phương án | headerH | canvas top | ghi chú |
  |---|---|---|---|
  | hiện tại (v107) | 276.1 | 359.1 | |
  | A ẩn chip row | 226.1 | 309.1 | **loại**: chip là UI lọc zone/category duy nhất trên mobile |
  | B A + ẩn hàng kết quả+zoom | 153.0 | 236.0 | loại (mất zoom + count) |
  | D cho khối tiêu đề `flex:1 1 0` (cùng dòng Home) | 230.1 | 313.1 | **loại**: H1 bị truncate (scrollW 185 > clientW 142) |
  | **G chỉ ẩn badge MapPin trang trí (aria-hidden)** | **230.1** | **313.1** | **chọn**: H1 không truncate (185 = 185) |
- Sửa (1 file `Clinic3DClient.tsx`, 1 chỗ + comment): badge
  `hidden h-10 w-10 ... sm:flex` — dưới `sm` ẩn, `sm+` giữ nguyên. Badge vốn `aria-hidden` (trang trí) nên
  không mất thông tin nào; H1 "3D Clinic Map — Floor 1" / "3D क्लिनिक नक्शा — तल 1" nằm cùng dòng Home.
- Kết quả đo (320×568, verify build `MQ7vJvz4bodxZAuO7PGz9`, en + hi giống nhau):
  - header **276.1 → 230.1px**
  - canvas top **359.1 → 313.1px**
  - canvas visible **208.9 → 254.9px**
  - H1 không truncate (EN 185=185, HI 198=198); chip row vẫn hiện (h 52); không tràn ngang (320=320);
    touch target ≥ 44px; axe serious/critical 0; badge vẫn 40px ở 1280 (header 225).

## Gate + control âm
`coord-104/gate_v108_3d_header_badge.py` (27 check): 320 en+hi (header ≤ 232; canvas top ≤ 318;
visible ≥ 250; H1 không truncate; H1 còn text; badge 0px; chip row hiện; không tràn ngang; touch ≥ 44px;
axe 0; không page error) + 1280 (badge 40px; header ≤ 230; `clinic-chip-row` `display: contents`;
4 nút zone ≥ 44px; không page error).
- BEFORE (build delivery `NPPeaj-Q3pN4tYRs2hkc_`, code `41bf891`): **8/27 FAIL**.
- AFTER (build `MQ7vJvz4bodxZAuO7PGz9`): **27/27 PASS**.
- tsc 0, eslint 0 (`tsc_v108.out`/`eslint_v108.out` rỗng, 0 byte).

## Regression (verify build `MQ7vJvz4bodxZAuO7PGz9`, `coord-104/regression_v108.log`)
27/28 gate xanh: v101 11/11; v99 2d 55 ux 18 3d 15; v97 29/18/16; v96 2d 67 ux 23 3d 18; v100 ux 15/15;
v95 9/9; v91 31/31; v92 6/6+10/10; v93 6/6+4/4; verify3d 20/20; layout 41/41; text2d 8/8; polish 9/9;
audit 97/97; clinic_audit 42/42; r2_features 34/34; v97 src 15/15; v99 src 17/17.
`v96_source` 9/12 FAIL = có sẵn ở HEAD. Chạy lại trên build v108: v107 28/28, v106 12/12 (canvas top 313.1),
v105 4/4, v104c 3/3.

## Build / delivery
- Commit code **`b0c5187`**; sha16 `Clinic3DClient.tsx` `5b044e61 → 6c916c7a208fbad9`; i18n `6ac75579`,
  2D `7f35ac5c` không đổi.
- Delivery KHÔNG env **`XV8iaUnLVcVIba92mYTxI`** (grep `127.0.0.1:8010` trong `.next/static .next/server` = rỗng);
  pin `v132_build_audit.cjs` cập nhật: `v130` **83/83**, `v131` **42/42**, `v132` **46/46**.

## Việc còn mở
- 3D canvas top @320×568 = **313.1px** (visible 254.9px). Còn lại trong header: home+title 44, search 44,
  chip 52, hàng kết quả+zoom 44, padding 46. Muốn thấp nữa phải bỏ chip row (mất UI lọc) hoặc gom search.
- 3D bóng chân 2 xe cuối chập silhouette + `shadowMap.needsUpdate` cho mesh castShadow động (chưa đo pixel).
- `journeyPlaceholder` 12px contrast 4.65 ở HI 320 (advisory).
