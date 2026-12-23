# CONTEXT SNAPSHOT — 2026-12-23 (nén nhanh trước vòng 99)

- Repo: `/mnt/d/Hospital-Management-main/Hospital-Management-main`, nhánh duy nhất **`tien-feature`**, HEAD **`48e2fd6`**
  (= origin, cây sạch, untracked = 0). KHÔNG đụng `main`; backend FROZEN.
- Delivery build hiện tại: **`.next` = `1a4sUnL0tV3UWZTgdJ6iO`** (không env). Test build gần nhất `bZsdYG9czERCGXgnwclj7`.
  Server 3000/8010 đã dừng. `v132_build_audit.cjs` pin `1a4sUnL0tV3UWZTgdJ6iO`; audit v130 83/83, v131 42/42, v132 46/46.
- Code mới nhất: `6058caa` (v97): 3D draw calls overview 24→18, walk 20→14, shadow 5→4; walk label cap 15%
  (card 7.74%→1.53%); 2D search typing 44.35→19.92ms/key; fullscreen mobile compact; announce Link copied;
  dedupe live regions; footer 44px; route pill wrap. `13e7d0f`: cleanup v98 (xoá 1.162 untracked, archive
  `/home/vuduytien/.jcode/scratch/cleanup_archive_v98/`, commit CI-required `requirements-ci.*`, `tests_pg`,
  configs, READMEs; `.gitignore` ignore artifacts). `007f354` (v96), `790b929` (v95).
- i18n `lib/i18n.tsx` sha16 `6ac75579`, EN=HI=843, 0 key mới. `main lang={locale}` 2D+3D; LOCALES chỉ en/hi.
- Test harness: `$USERTEST=/home/vuduytien/.jcode/scratch/usertest` (venv, DB copy `queueless_deep.db`,
  stopnext.py/stopback.py, gates). Gates v97: `scene2d-97/gate_v97_live.py` 29/29, `scene3d-97/gate_v97_scene3d.py`
  16/16 (+ negctl old counts exit1), `ux3d-97/gate_v97_ux3d.py` 18/18. Regression v96/v95/v90-v94/verify3d/
  layout/text2d/polish/audit/r2features 34/34 đều xanh trên test build.
- Việc còn mở/advisory: locale `hi` thỉnh thoảng fallback `en` ngay sau load (i18n ngoài ownership);
  2D search perf 19.92ms sát ngưỡng 20ms; ux3d-97 báo touch pad forward/back thiếu onLostPointerCapture và
  heading H3 room list sibling-level; 3D label walk 15% có thể nâng 18% nếu mobile nhỏ; shadow map tĩnh cần
  `needsUpdate` nếu thêm mesh castShadow động.
- Lệnh mở lại: backend uvicorn 8010 (env DB copy, OTP_DEBUG=true, FRONTEND_ORIGINS 3000) + test build
  `NEXT_PUBLIC_API_URL=http://127.0.0.1:8010 ./node_modules/.bin/next build` + `next start -p 3000`; xong
  build delivery KHÔNG env + pin BUILD_ID vào `$JCODE_SCRATCH_DIR/../uifound111/v132_build_audit.cjs` + audits.
- Chi tiết: `RESUME.md`, `HANDOFF_CONTEXT_COMPRESS.md` §63-§66, `SWARM_ROUND12_VONG97_PERF_A11Y.md`,
  `CLEANUP_V98_PROJECT_SCAN.md`.
