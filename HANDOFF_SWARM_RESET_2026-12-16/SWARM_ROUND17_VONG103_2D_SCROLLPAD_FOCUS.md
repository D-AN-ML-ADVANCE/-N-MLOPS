# SWARM ROUND 17 — VÒNG 103: 2D SCROLL-PADDING THEO HEADER THẬT + CLEAR-FILTERS GIỮ FOCUS (WORKER + COORDINATOR VERIFY)

- Base `008217c` (v102). Lane `scene2d-102` (dromedary) tỉnh lại sau khi bị stop và nộp diff sau lúc coordinator
  đã push v102; coordinator đã freeze cả 2 worker (`dromedary`, `hog`) rồi tự verify diff như một vòng mới.
  `scene3d-102` (hog) không có diff; `ux3d-102` không có diff.
- Diff worker (44 dòng đổi trong `Clinic2DClient.tsx`, `ca13b8f`→**`251dd36`**, sha16 `ff584558→de57cd9d`,
  i18n `6ac75579` không đổi). 3 claim, coordinator verify bằng đo thực:
  1. `scroll-padding-top` hard-code 220px (≤639) / 0 (sm+) trong khi header sticky cao 225–366px →
     skip link đưa `h3` room list lên `top 12.5` trong khi header bottom 225 (**bị che hoàn toàn** ở 1280 EN/HI).
     Sửa: `headerRef` + `ResizeObserver` đặt `scrollPaddingTop = headerHeight + 8` (0 nếu header không sticky).
     AFTER: pad 293/245/358/233px; `h3Top` 305.9/258.1/389.1/245.5 đều dưới header.
  2. `clearFilters()` làm mất focus về `<body>` vì nút kích hoạt unmount (list "View all", header X, empty state).
     Sửa: focus `searchRef` sau khi clear. BEFORE `inBody:true` ở 320/1280 EN+HI → AFTER `activeElement=INPUT#clinic-room-search`.
  3. Placeholder journey (`journeyFirstStep/LastStep`) đổi `text-ink-subtle`→`text-ink-muted`:
     contrast 4.76 → cao hơn (advisory, không phải lỗi). Kèm bỏ `scroll-mt-[220px]`/`sm:scroll-mt-0` thủ công
     vì đã có `scrollPaddingTop` động; `clearSearch` X cũng focus lại search.
- Gate mới `$JCODE_SCRATCH_DIR/coord-102/gate_v103_2d_scrollpad_focus.py` (15 check):
  BEFORE **6/15 PASS (9 FAIL)** → AFTER **15/15 PASS**. Control âm `control_v103_runtime.py`
  (sabotage: xoá scrollPaddingTop, ép scroll-padding 0, blur search sau khi clear) → **0/12 pass, sensitive=True**.
- tsc 0, eslint 0. Verify build `eMiBPXT0A-k1FRtJbYaNP`; regression 28 gate: v101 11/11, v99 2d 55/55 ux 18/18
  3d 15/15, v97 29/29 18/18 16/16, v96 2d 67/67 ux 23/23 3d 18/18, v100 ux 15/15, v90 9/9, v91 31/31,
  v92 6/6+10/10, v93 6/6+4/4, verify3d 20/20, layout 41/41, text2d 8/8, polish 9/9, audit 97/97, clinic_audit
  42/42, v88 8/8, v97 src 15/15, v99 src 17/17, r2_features 34/34; `v96_source` 9/12 FAIL là lỗi có sẵn ở HEAD.
  Gate v102 recheck: **11/11**.
- Delivery KHÔNG env **`L7Om-RYzxwHlbvHNifgd2`** (grep 8010 static/server = 0), pin v132 đã cập nhật:
  `v130` **83/83**, `v131` **42/42**, `v132` **46/46**. Servers dừng; cây sạch.
