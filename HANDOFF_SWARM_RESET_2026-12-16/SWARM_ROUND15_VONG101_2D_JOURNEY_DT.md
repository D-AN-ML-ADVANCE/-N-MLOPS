# SWARM ROUND 15 — VÒNG 101: 2D JOURNEY CARD + DETAIL LABEL 320 (COORDINATOR TAKEOVER)

- Base `a698dad`, `tien-feature`. Lane `scene2d-100` (swan) được dừng sau ~40 phút chỉ probe (không sửa file);
  coordinator takeover: dùng findings probe (`gridSW 285 > gridW 228` journey buttons tại 320 EN; `<dt>`
  "Waiting (illustrative)" `sw 111 > cw 98`) + gate mới `$JCODE_SCRATCH_DIR/scene2d-101/gate_v101_2d_takeover.py`.
- Test build `LgEh5KCCp3lHa-SdkbuWi` (before) → verify `KlqIlE3NskHxZn-qCMsoe`.
- Fix commit **`194c31c`** (`Clinic2DClient.tsx` `f717c7e6→fcb2b906`, i18n `6ac75579` không đổi):
  - Journey prev/next grid `grid-cols-1 min-w-0`, buttons/placeholder `w-full min-w-0` →
    max button right **331 → 274** (≤ aside 304) ở EN/HI 320; label vẫn truncate như cũ.
  - 4 `<dt>` trong detail dl bọc text bằng `span.min-w-0.break-words` → EN 320 `sw/cw 111/98 → 98/98`.
- Gate: BEFORE **4 FAIL/11** (journey EN/HI 320, dt EN 320, journey Next focus ở HI 320 chưa tới title do
  selector "next" tiếng Việt/Ấn → đã sửa gate chọn button cuối của journey grid) → AFTER **11/11 PASS**.
  Control runtime sabotage (bỏ min-w-0/nowrap dt): `maxBtnR 331`, `badDts 1` → CONTROL SENSITIVE PASS.
- Regression trên verify build: v100 ux 15/15; v99 2d 55/55, 3d 15/15, ux 18/18; v97 29/29, 16/16, 18/18;
  v96 2d 67/67, 3d 18/18, ux 23/23; v95 44/44; v90 9/9; v91 31/31; v92 6/6+10/10; v93 6/6+4/4;
  verify3d 20/20; layout 41/41; text2d 8/8; polish 9/9; audit 42/42; r2features 34/34. tsc 0, eslint 0.
- Delivery KHÔNG env **`I7CxBBvV2G3U08XIH2I3d`** (grep 8010 static/server = 0), pin v132: `v130` **83/83**,
  `v131` **42/42**, `v132` **46/46**. Server dừng; cây sạch.
