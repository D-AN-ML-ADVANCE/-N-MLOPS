# HANDOFF COMPACT — 2026-12-23 (sau vòng 101) — ĐỌC FILE NÀY TRƯỚC

## Trạng thái (single source of truth)
- Repo `/mnt/d/Hospital-Management-main/Hospital-Management-main`; nhánh **`tien-feature`** ONLY (không đụng `main`);
  backend **FROZEN**; cây sạch (0 untracked).
- Code HEAD: **`194c31c`** (v101) — docs sẽ ở commit kế tiếp.
- Delivery build (`.next`, không env): **`I7CxBBvV2G3U08XIH2I3d`**; `v132_build_audit.cjs` pin đúng ID này.
  Audits: `v130` 83/83, `v131` 42/42, `v132` 46/46. Server 3000/8010 **đã dừng**.
- Test build gần nhất: `KlqIlE3NskHxZn-qCMsoe`. i18n `lib/i18n.tsx` sha16 **`6ac75579`** (EN=HI=843, 0 key mới).

## 8 lệnh phải thuộc (workflow mỗi vòng)
1. Test build: `cd frontend && NEXT_PUBLIC_API_URL=http://127.0.0.1:8010 NODE_OPTIONS=--max-old-space-size=1536 ./node_modules/.bin/next build` (35-50s ready khi start; chờ ~2-4 phút).
2. Backend test 8010: `cd backend && APP_ENV=development DATABASE_URL=sqlite:////home/vuduytien/.jcode/scratch/usertest/queueless_deep.db AUTH_SECRET=dev-secret-for-user-testing-1234567890 OTP_DEBUG=true FRONTEND_ORIGINS=http://127.0.0.1:3000,http://localhost:3000 venv/bin/python -m uvicorn main:app --host 127.0.0.1 --port 8010`
3. Web 3000: `cd frontend && ./node_modules/.bin/next start -p 3000`; dừng bằng `$USERTEST/venv/bin/python $USERTEST/stopnext.py` / `stopback.py`.
4. Gates: `$USERTEST/venv/bin/python <gate>.py`, Chromium args 3D `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`; mọi gate cũ + `scene2d-101/gate_v101_2d_takeover.py`, `ux3d-100/gate_v100_ux3d.py`, `scene2d-99/...`, `scene2d-96/...`, `usertest/gate_r2_*.py`, `verify3d.py`.
5. Delivery: `cd frontend && env -u NEXT_PUBLIC_API_URL NODE_OPTIONS=--max-old-space-size=1536 ./node_modules/.bin/next build`; grep `127.0.0.1:8010` trong `.next/static .next/server` phải rỗng.
6. Pin BUILD_ID vào `/home/vuduytien/.jcode/scratch/uifound111/v132_build_audit.cjs`, chạy `node v130_metadata.cjs`, `v131_robots.cjs`, `v132_build_audit.cjs`.
7. Commit code + docs + `git push origin tien-feature`.
8. Dừng server, xác nhận `git status` sạch và `.next/BUILD_ID` = delivery.

## Kết quả các vòng gần nhất
- v97 `6058caa`: 3D calls overview 24→18, walk 20→14, shadow 5→4; walk label cap 15%; 2D search typing 44.35→19.92ms; fullscreen mobile compact; announce/dedupe live.
- v98 `13e7d0f`: dọn 1.162 untracked (~28,7MB), archive `/home/vuduytien/.jcode/scratch/cleanup_archive_v98/`, commit CI files thiếu, `.gitignore` chặn rác.
- v99 `a970a6a`: 2D chip contrast 3.7→9.72, pill/status/hint wrap; 3D shell clear X center/native cancel ẩn/short-viewport header/touch lostpointercapture; 3D walk vehicles tách khối (slab 9.94%→2.69%), marker 80.6%→7.8%, mobile label 50→92px.
- v100 `66b1740`: fullscreen focus trap, route-steps `tabIndex=0`, chip contrast 6.7:1, repeat Copy link announce.
- v101 `194c31c`: 2D journey grid overflow 320 (331→274 ≤ aside 304), detail `<dt>` wrap (111/98→98/98); gate v101 4 FAIL/11 → 11/11, control sensitive PASS.

## Gate regression status (trên verify build v101)
v100 ux 15/15; v99 2d 55/55, 3d 15/15, ux 18/18; v97 29/29, 16/16, 18/18; v96 2d 67/67, 3d 18/18, ux 23/23; v95 44/44; v90 9/9; v91 31/31; v92 6/6+10/10; v93 6/6+4/4; verify3d 20/20; layout 41/41; text2d 8/8; polish 9/9; audit 42/42; r2features 34/34. tsc 0, eslint 0.

## Việc còn mở / ứng viên vòng sau
- 320×568 map dưới fold (header ~316px + journey card ~190px): cần variant journey compact mobile nếu muốn.
- Heading order H1 → H2(detail) → H3(room list) sibling-level.
- 2D lane probe: `journeyPlaceholder` chữ 12px contrast 4.65 (sát ngưỡng) ở HI 320; SVG overview text 2-3px @320 (thiết kế).
- 3D spawn: bench_stone góc phải dưới tối; bóng chân 2 xe cuối chập silhouette nhẹ; shadow map tĩnh cần `needsUpdate` nếu thêm mesh castShadow động.
- i18n ngoài ownership: locale `hi` đôi khi fallback `en` ngay sau load (stored vẫn hi).

## File handoff
- `RESUME.md` (entry), `HANDOFF_CONTEXT_COMPRESS.md` §33–§68, `CONTEXT_DIGEST_2026-12-19.md`, `CONTEXT_SNAPSHOT_2026-12-23.md`,
  reports `SWARM_ROUND15_VONG101_2D_JOURNEY_DT.md` … `SWARM_ROUND4`, `CLEANUP_V98_PROJECT_SCAN.md`.
- Scratch: `$USERTEST=~/.jcode/scratch/usertest` (venv, DB copy, stopnext/stopback); gates mới `scene2d-101/`, `ux3d-100/`, `scene2d-99/`, `scene3d-99/`; audits `~/.jcode/scratch/uifound111`.
