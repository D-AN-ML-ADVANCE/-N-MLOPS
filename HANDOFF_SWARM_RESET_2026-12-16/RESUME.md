# RESUME — QueueLess UI/UX/3D (đọc file này trước)

> **Đọc tiếp: `CONTEXT_DIGEST_2026-12-19.md`** — bản nén cửa sổ ngữ cảnh tự chứa (cập nhật 2026-12-21):
> vị trí repo, lệnh chuẩn, sha baseline, công thức test browser thật, chuẩn chất lượng, việc đã xong tới v89,
> việc còn mở (chỉ advisory), lệnh mở lại.

## Trạng thái hiện tại
- Nhánh push duy nhất: **`tien-feature`** (`git push origin HEAD:refs/heads/tien-feature`). **KHÔNG đụng `main`.**
- Commit mới nhất: **`7f5ae94`** (docs handoff v98; code cleanup **`13e7d0f`**: dọn 1.162 untracked rác,
  archive docs/tests ngoài repo, commit CI-required requirements-ci/tests_pg/config + .gitignore; app code
  không đổi). Trước đó `6058caa` (v97), `007f354` (v96), `790b929` (v95).
- **Build delivery xanh: `1a4sUnL0tV3UWZTgdJ6iO`** (không env, gồm `6058caa`), `.next` là build này;
  test build `bZsdYG9czERCGXgnwclj7`: `gate_v97_2d` 29/29 (perf avg 19.92ms), `gate_v97_scene3d` 16/16
  + negctl old-counts exit1, `gate_v97_ux3d` 18/18; `gate_v96_2d` 67/67, `gate_v96_scene3d` 18/18 (shadow
  lower bound 5→4), `gate_v96_ux3d` 23/23, meta 2/2, `gate_v95` 44/44, v90 9/9, v91 31/31, v92 6/6+10/10,
  v93 scene 6/6, v93 shell 4/4, verify3d 20/20, layout 41/41, text2d 8/8, polish 9/9, audit 42/42,
  r2features 34/34; delivery audits: v130 **83/83**, v131 **42/42**, v132 **46/46**; tsc 0, eslint 0;
  grep 8010 static/server = 0.
- `lib/i18n.tsx` **`6ac75579`** EN=HI=**843**; 0 key mới; 0 object thiếu.
- **Không còn todo nào đang mở**; server 3000/8010 đã dừng; cây track sạch.
- **Working tree sạch hoàn toàn (untracked = 0)** sau cleanup v98; archive ở
  `/home/vuduytien/.jcode/scratch/cleanup_archive_v98/`; report `CLEANUP_V98_PROJECT_SCAN.md`.
- Report chi tiết: `SWARM_ROUND12_VONG97_PERF_A11Y.md`, `SWARM_ROUND11_VONG96_DEEP_3D_PERF_2D_A11Y.md`, `SWARM_ROUND10_VONG95_3D_SHELL.md`, `SWARM_ROUND9_VONG94_3D_PERF.md`, `SWARM_ROUND8_PERF_VONG93_3D.md`, `SWARM_ROUND7_VONG92_3D_I18N_TOAST_ZOOM.md`, `SWARM_ROUND6_VONG91_3D_WALK_MOBILE.md`, `SWARM_ROUND5_VONG90_3D_UX.md`, `SWARM_ROUND4_VONG88_REPORT.md`, `AUDIT_FIXES_V87_REPORT.md`,
  `CLINIC2D_AUDIT_FIXES_V86_REPORT.md`, `IMPECCABLE_AUDIT_2026-12-20.md`, lịch sử `HANDOFF_CONTEXT_COMPRESS.md` §33–§57.

## Ghi chú nhanh
- Harness test: `/home/vuduytien/.jcode/scratch/usertest/` (venv, DB copy `queueless_deep.db`, gates, `stopnext.py`/`stopback.py`).
- Backend frozen; mọi fix chỉ ở frontend; builder là coordinator (không cho lane build/dev/commit/push).
- Còn lại chỉ advisory/design: Geist font, kicker eyebrow, 3 SVG annotation map (tiny-text), em-dash clinic (i18n),
  nested-cards 1 clinic, 2 dòng tên phòng P503 10.58px trong map. Shadow map 3D giờ tĩnh: nếu thêm mesh castShadow
  động sau này phải set `shadowMap.needsUpdate` (đã cover mode/wall scale, context restore, GLB trees).
  Theo dõi thêm: probe 2D thỉnh thoảng thấy locale `hi` fallback `en` ngay sau load (i18n ngoài ownership).
