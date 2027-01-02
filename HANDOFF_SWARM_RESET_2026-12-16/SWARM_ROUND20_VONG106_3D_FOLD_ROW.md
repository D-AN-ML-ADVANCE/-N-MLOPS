# SWARM ROUND 20 — VÒNG 106: 3D THU HÀNG KẾT QUẢ + ZOOM VỀ 1 HÀNG 44px (COORDINATOR)

- Base `3c3743e` (v105 docs). Coordinator tự làm (3 vòng liền lane idle → không spawn).
- Vấn đề đo được ở 320×568 (build v105): hàng kết quả + zoom của 3D cao **76px** còn 2D chỉ **44px**.
  Nguyên nhân trong `Clinic3DClient.tsx`: wrapper `flex ... flex-wrap` + span `whitespace-nowrap max-sm:basis-32 ...`
  → pill kết quả chiếm nguyên dòng (w 296, h 24), nhóm zoom (4 nút 44px = 194px) xuống dòng dưới (h 44).
  Thêm nữa 3D in ` · ${activeFilterSummary}` trực tiếp (2D để `sr-only sm:not-sr-only`).
- Sửa (1 file, 2 chỗ):
  1. wrapper: bỏ `flex-wrap` (một hàng, `items-center gap-2 sm:contents`).
  2. pill kết quả: dùng đúng typography/không xuống dòng của 2D
     (`flex-1 rounded-full px-2 py-1 text-[11px] leading-snug ... sm:truncate sm:px-2.5 sm:text-xs`, bỏ
     `whitespace-nowrap`/`max-sm:basis-32`/`truncate` ở base).
  3. summary filter: `<span className="sr-only sm:not-sr-only"> · {activeFilterSummary}</span>` (giống 2D).
- Kết quả đo (320×568):
  - row height **76 → 44px**; header **308.1 → 276.1px**; canvas top **471.1 → 439.1px (EN)**,
    **447.1 → 415.1px (HI)**.
  - pill kết quả không tràn (scrollW 94 = clientW 94); zoom 4 nút vẫn 44px; summary filter vẫn có cho
    screen reader (1×1px, text ` · Keyword “x quang”`).

## Gate + control
`$JCODE_SCRATCH_DIR/coord-104/gate_v106_3d_fold_row.py` (12 check, en + hi):
row ≤ 48px; canvas top ≤ 445px; pill không tràn; zoom ≥ 44px; summary sr-only khi có filter; row ≤ 48px khi
đang lọc.
- BEFORE (build `9vqrS27FIlEXh6nW1069f`, code `3c3743e`): **4/12 PASS (8 FAIL)**.
- AFTER (build `Slpl0xohGjLPkjeCLQ7dq`, code `cf3addf`): **12/12 PASS**.
- tsc 0, eslint 0 (`tsc_v106.out`/`eslint_v106.out` rỗng).

## Regression (verify build `Slpl0xohGjLPkjeCLQ7dq`, `regression_v106.log`)
v101 11/11; v99 2d 55/55 ux 18/18 3d 15/15; v97 29/29 18/18 16/16; v96 2d 67/67 ux 23/23 3d 18/18;
v100 ux 14/15 (chỉ `idle is static` — flake phép đo đã chứng minh ở v105: idle 1.5s = 0 draw, 1 element
screenshot = 18 draw; rerun 3 lần **15/15**); v95 9/9; v91 31/31; v92 6/6+10/10; v93 6/6+4/4; verify3d 20/20;
layout 41/41; text2d 8/8; polish 9/9; audit 97/97; clinic_audit 42/42; r2_features 34/34; v97 src 15/15;
v99 src 17/17. `v96_source` 9/12 FAIL = có sẵn ở HEAD.

## Build / delivery
- Commit code **`cf3addf`**; sha16 `Clinic3DClient.tsx` `c28db278→b49884e390c9d405`; i18n `6ac75579` không đổi.
- Delivery KHÔNG env **`g-PePN21F1wE8yZb2BKBt`** (grep `127.0.0.1:8010` trong `.next/static .next/server` = rỗng);
  pin `v132_build_audit.cjs` cập nhật: `v130` **83/83**, `v131` **42/42**, `v132` **46/46**.

## Việc còn mở (đã đo, chưa sửa)
- 3D canvas top @320×568 giờ **439px** (visible ~129px). Phần còn lại: header 276.1px + nav "Lộ trình khám" 142px.
  Gom nav (142px) sau một nút ở <sm sẽ đưa canvas top về ~296px, nhưng là quyết định UX nên chưa làm.
- `v100_ux3d` "overview canvas idle is static": gate cũ so 2 screenshot canvas nên flake; đề xuất sửa gate sau
  (dùng draw-count thay vì pixel-compare).
