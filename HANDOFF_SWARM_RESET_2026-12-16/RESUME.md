# RESUME — QueueLess UI/UX/3D (đọc file này trước)

> **Đọc tiếp: `CONTEXT_DIGEST_2026-12-19.md`** — bản nén cửa sổ ngữ cảnh tự chứa (cập nhật 2026-12-21):
> vị trí repo, lệnh chuẩn, sha baseline, công thức test browser thật, chuẩn chất lượng, việc đã xong tới v89,
> việc còn mở (chỉ advisory), lệnh mở lại.

## Trạng thái hiện tại
- Nhánh push duy nhất: **`tien-feature`** (`git push origin HEAD:refs/heads/tien-feature`). **KHÔNG đụng `main`.**
- Commit mới nhất: **`864a8ba`** (v90 3D UX — code); trước đó `6ba849e` (verify race/focus), `4e1c9c9` (docs v89).
- **⚠️ `.next` hiện là test build `NN4Is-eVSdc3HscSlSAvo`** (env 8010; trước lint-fix cursor). Delivery build
  `sg5TvLeXTPegI-FLq-AnZ` **chưa gồm `864a8ba`**. Mai: rebuild test → `gate_v90_3d_ux`/`verify3d`/layout/polish
  → build delivery KHÔNG env → pin v132 → v130/v131/v132 → push `tien-feature` (KHÔNG đụng `main`).
- `lib/i18n.tsx` **`6ac75579`** EN=HI=**843**; 0 key mới; 0 object thiếu.
- Server 3000/8010 đã dừng; cây track sạch sau commit docs; tồn đọng: rebuild delivery v90 (xem report §4).
- Report chi tiết: `SWARM_ROUND5_VONG90_3D_UX.md`, `SWARM_ROUND4_VONG88_REPORT.md`, `AUDIT_FIXES_V87_REPORT.md`,
  `CLINIC2D_AUDIT_FIXES_V86_REPORT.md`, `IMPECCABLE_AUDIT_2026-12-20.md`, lịch sử `HANDOFF_CONTEXT_COMPRESS.md` §33–§57.

## Ghi chú nhanh
- Harness test: `/home/vuduytien/.jcode/scratch/usertest/` (venv, DB copy `queueless_deep.db`, gates, `stopnext.py`/`stopback.py`).
- Backend frozen; mọi fix chỉ ở frontend; builder là coordinator (không cho lane build/dev/commit/push).
- Còn lại chỉ advisory/design: Geist font, kicker eyebrow, 3 SVG annotation map (tiny-text), em-dash clinic (i18n),
  nested-cards 1 clinic, 2 dòng tên phòng P503 10.58px trong map.
