# SWARM ROUND 23 — VÒNG 109: 3D HEADER THU NHỊP DỌC Ở <sm → CANVAS TOP 313.1 → 291.1px (COORDINATOR)

- Base `b0c5187` (v108). Coordinator tự làm.
- Vấn đề đo được ở 320×568 (delivery build `XV8iaUnLVcVIba92mYTxI`, code `b0c5187`, `probe_v109_header_spacing.py`):
  header 3D **230.1px** = row0 **106px** (`py-1.5` = 6/6, `gap-y-1.5` = 6) + row1 **123.1px** (`pb-2` = 8, `gap-y-1.5` = 6)
  → canvas top 313.1px, visible 254.9px. Chip row 52px (không đụng tới).
- DOM emulation trước khi sửa (`probe_v109_header_spacing2.py`, không chạm padding/mask của chip row):
  | phương án | headerH | canvas top | ghi chú |
  |---|---|---|---|
  | hiện tại (v108) | 230.1 | 313.1 | |
  | D chỉ trim padding ngoài | 220.1 | 301.1 | không đủ mục tiêu <300 |
  | **C trim cả gap + padding 2 hàng** | **208.1** | **291.1** | chọn; chipsH vẫn 52, không truncate, không tràn ngang |
- Sửa (1 file `Clinic3DClient.tsx`, 2 chuỗi class, mobile-only qua prefix `sm:`):
  1. hàng 1: `gap-y-1.5 px-3 py-1.5 sm:px-4 sm:py-3` → `gap-y-0.5 px-3 pt-1 pb-0.5 sm:gap-y-1.5 sm:px-4 sm:py-3`
  2. hàng filter: `gap-y-1.5 px-3 pb-2 sm:px-4 sm:pb-3` → `gap-y-0.5 px-3 pb-1 sm:gap-y-1.5 sm:px-4 sm:pb-3`
  Không bỏ control nào; chip row (52px), touch target 44px, thứ tự tab giữ nguyên.
- Kết quả đo (320×568, verify build `3R7AHCS6hPiRSsSh0wTQH`, en + hi như nhau):
  - header **230.1 → 208.1px** (row0 106→96, row1 123.1→111.1)
  - canvas top **313.1 → 291.1px** (dưới 300px)
  - canvas visible **254.9 → 276.9px**
  - chip row vẫn 52px; H1 không truncate; không tràn ngang (320=320); touch ≥ 44px; axe 0;
    3 nhóm filter còn đủ (4 zone + 7 category + 1 open-only); 1280 giữ nguyên (header 225, chip wrapper `display: contents`).

## Gate + control âm
`coord-104/gate_v109_3d_header_spacing.py` (23 check): 320 en+hi (header ≤ 212; canvas top ≤ 296;
visible ≥ 270; chip row = 52; H1 không truncate; không tràn ngang; touch ≥ 44px; 3 nhóm filter; axe 0;
không page error) + 1280 (header ≤ 230; chip wrapper `display: contents`; không page error).
- BEFORE (delivery `XV8iaUnLVcVIba92mYTxI`, code `b0c5187`): **8/23 FAIL** (6 check số đo + 2 check
  "filter groups" sai kỳ vọng ban đầu, đã sửa: chip row có 3 nhóm chứ không phải 2).
- AFTER (build `3R7AHCS6hPiRSsSh0wTQH`): **23/23 PASS**.
- tsc 0, eslint 0 (`tsc_v109.out`/`eslint_v109.out` 0 byte).

## Regression (verify build `3R7AHCS6hPiRSsSh0wTQH`, `coord-104/regression_v109.log`)
27/28 gate xanh: v101 11/11; v99 2d 55 ux 18 3d 15; v97 29/18/16; v96 2d 67 ux 23 3d 18; v100 ux 15/15;
v95 9/9; v91 31/31; v92 6/6+10/10; v93 6/6+4/4; verify3d 20/20; layout 41/41; text2d 8/8; polish 9/9;
audit 97/97; clinic_audit 42/42; r2_features 34/34; v97 src 15/15; v99 src 17/17.
`v96_source` 9/12 FAIL = có sẵn ở HEAD. Chạy lại trên build v109: v108 27/27, v107 28/28, v106 12/12
(canvas top 291.1, header 208.1), v105 4/4, v104c 3/3.

## Build / delivery
- Commit code **`c1d4490`**; sha16 `Clinic3DClient.tsx` `6c916c7a → 5867e9cdbec8c5e8`; i18n `6ac75579`,
  2D `7f35ac5c` không đổi.
- Delivery KHÔNG env **`8PA4ixMvtFka2SFIFpNIs`** (grep `127.0.0.1:8010` trong `.next/static .next/server` = rỗng);
  pin `v132_build_audit.cjs` cập nhật: `v130` **83/83**, `v131` **42/42**, `v132` **46/46**.

## Việc còn mở
- 3D canvas top @320×568 = **291.1px** (visible 276.9px). Header 208.1px còn: home+title 44, search 44,
  chip 52, hàng kết quả+zoom 44, padding 24. Muốn thấp nữa phải bỏ chip row (mất UI lọc) hoặc gom search.
- 3D bóng chân 2 xe cuối chập silhouette + `shadowMap.needsUpdate` cho mesh castShadow động (chưa đo pixel).
- `journeyPlaceholder` 12px contrast 4.65 ở HI 320 (advisory).
