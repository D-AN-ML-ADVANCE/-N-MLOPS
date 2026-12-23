# RESUME — QueueLess UI/UX/3D (đọc file này trước)

> **Đọc tiếp: `CONTEXT_DIGEST_2026-12-19.md`** — bản nén cửa sổ ngữ cảnh tự chứa (cập nhật 2026-12-21):
> vị trí repo, lệnh chuẩn, sha baseline, công thức test browser thật, chuẩn chất lượng, việc đã xong tới v89,
> việc còn mở (chỉ advisory), lệnh mở lại.

## Trạng thái hiện tại
- Nhánh push duy nhất: **`tien-feature`** (`git push origin HEAD:refs/heads/tien-feature`). **KHÔNG đụng `main`.**
- Commit mới nhất: **`0e42f4e`** (v94 perf: draw calls 83→29, GLB trees instanced, atlas billboards, walls/selection merged); trước đó `41ea274` (v93), `88fad03` (v92), `e7a3092` (v91), `864a8ba` (v90).
- **Build delivery xanh: `q9oDdXJG7aQpWhpGuhyNN`** (không env, gồm `0e42f4e`), `.next` là build này;
  test build `F3hgLU-gM6dwLwqPBKSnR`: draw calls **29** (v93: 83), `gate_v93_scene_perf` 6/6, `verify3d` 20/20,
  `gate_v90` 9/9, `gate_v91` 31/31, `gate_v92_longwait` 6/6, `gate_v92_shell` 10/10, `gate_v93_shell` 4/4,
  layout 41/41, polish 9/9, audit 42/42, r2features 34/34; delivery audits: v130 **83/83**, v131 **42/42**,
  v132 **46/46**; tsc 0, eslint 0; grep 8010 = 0.
- `lib/i18n.tsx` **`6ac75579`** EN=HI=**843**; 0 key mới; 0 object thiếu.
- **Không còn todo nào đang mở**; server 3000/8010 đã dừng; cây track sạch.
- Report chi tiết: `SWARM_ROUND9_VONG94_3D_PERF.md`, `SWARM_ROUND8_PERF_VONG93_3D.md`, `SWARM_ROUND7_VONG92_3D_I18N_TOAST_ZOOM.md`, `SWARM_ROUND6_VONG91_3D_WALK_MOBILE.md`, `SWARM_ROUND5_VONG90_3D_UX.md`, `SWARM_ROUND4_VONG88_REPORT.md`, `AUDIT_FIXES_V87_REPORT.md`,
  `CLINIC2D_AUDIT_FIXES_V86_REPORT.md`, `IMPECCABLE_AUDIT_2026-12-20.md`, lịch sử `HANDOFF_CONTEXT_COMPRESS.md` §33–§57.

## Ghi chú nhanh
- Harness test: `/home/vuduytien/.jcode/scratch/usertest/` (venv, DB copy `queueless_deep.db`, gates, `stopnext.py`/`stopback.py`).
- Backend frozen; mọi fix chỉ ở frontend; builder là coordinator (không cho lane build/dev/commit/push).
- Còn lại chỉ advisory/design: Geist font, kicker eyebrow, 3 SVG annotation map (tiny-text), em-dash clinic (i18n),
  nested-cards 1 clinic, 2 dòng tên phòng P503 10.58px trong map.
