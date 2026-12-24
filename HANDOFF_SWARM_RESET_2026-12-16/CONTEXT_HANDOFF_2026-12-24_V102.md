# HANDOFF COMPACT — 2026-12-24 (sau vòng 103) — ĐỌC FILE NÀY TRƯỚC

## Trạng thái (single source of truth)
- Repo `/mnt/d/Hospital-Management-main/Hospital-Management-main`; nhánh **`tien-feature`** ONLY (không đụng `main`);
  backend **FROZEN**; cây sạch (0 untracked).
- Code HEAD: **`251dd36`** (v103) — docs sẽ ở commit kế tiếp.
- Delivery build (`.next`, không env): **`L7Om-RYzxwHlbvHNifgd2`**; `v132_build_audit.cjs` pin đúng ID này.
  Audits: `v130` 83/83, `v131` 42/42, `v132` 46/46. Server 3000/8010 **đã dừng**.
- Verify test build gần nhất: `eMiBPXT0A-k1FRtJbYaNP`. i18n `lib/i18n.tsx` sha16 **`6ac75579`** (EN=HI=843, 0 key mới).
  `Clinic2DClient.tsx` **`de57cd9d38b572e0`**, `Clinic3DClient.tsx` `f00f53b13c30301b`.

## 8 lệnh phải thuộc (workflow mỗi vòng)
1. Test build: `cd frontend && NEXT_PUBLIC_API_URL=http://127.0.0.1:8010 NODE_OPTIONS=--max-old-space-size=1536 ./node_modules/.bin/next build` (~2 phút).
2. Backend test 8010: `cd backend && APP_ENV=development DATABASE_URL=sqlite:////home/vuduytien/.jcode/scratch/usertest/queueless_deep.db AUTH_SECRET=dev-secret-for-user-testing-1234567890 OTP_DEBUG=true FRONTEND_ORIGINS=http://127.0.0.1:3000,http://localhost:3000 /home/vuduytien/.jcode/scratch/usertest/venv/bin/python -m uvicorn main:app --host 127.0.0.1 --port 8010`
3. Web 3000: `cd frontend && PORT=3000 nohup node /home/vuduytien/.jcode/scratch/usertest/startnext_safe.cjs &` (chờ ~25–40s);
   dừng: `$USERTEST/venv/bin/python stopnext.py` / `stopback.py`.
4. Gate trước/sau + control âm cho fix mới; regression cũ; `./node_modules/.bin/tsc --noEmit -p tsconfig.json` + eslint = 0.
   Suite sẵn: `bash /home/vuduytien/.jcode/scratch/coord-102/run_regression.sh` (28 gate, ~13 phút).
5. Delivery: `cd frontend && env -u NEXT_PUBLIC_API_URL NODE_OPTIONS=--max-old-space-size=1536 ./node_modules/.bin/next build`;
   grep `127.0.0.1:8010` trong `.next/static .next/server` phải rỗng.
6. Pin BUILD_ID vào `/home/vuduytien/.jcode/scratch/uifound111/v132_build_audit.cjs`; chạy `node v130_metadata.cjs`, `v131_robots.cjs`, `v132_build_audit.cjs`.
7. Commit code + docs, `git push origin tien-feature`; dừng server.
8. `git status` = 0 dòng và `.next/BUILD_ID` = delivery.

## Kết quả 6 vòng gần nhất
- v97 `6058caa`: 3D calls overview 24→18, walk 20→14, shadow 5→4; walk label cap 15%; 2D search typing 44.35→19.92ms.
- v98 `13e7d0f`: dọn 1.162 untracked (~28,7MB), archive `scratch/cleanup_archive_v98/`.
- v99 `a970a6a`: 2D chip contrast 3.7→9.72; 3D shell/vehicles tách khối (slab 9.94%→2.69%), marker 80.6%→7.8%.
- v100 `66b1740`: 3D fullscreen focus trap, route-steps tabIndex, chip contrast 6.7:1, repeat Copy link announce.
- v101 `194c31c`: 2D journey grid 320 (331→274 ≤ aside 304), `<dt>` wrap (111/98→98/98).
- v102 `ca13b8f`: 2D route-steps `tabIndex=0` (axe serious scrollable-region-focusable 1→0), fullscreen
  Tab/Shift+Tab focus trap + restore focus khi thoát, short-viewport (≤560px) header non-sticky (map bị che
  80.5/97.5/100/80.8% → 0px). Gate v102: BEFORE 0/11 → AFTER 11/11; control sabotage 0/11 sensitive.
- v103 `251dd36`: 2D `scroll-padding-top` động theo header sticky thật (`headerRef` + ResizeObserver,
  pad 220/0 → 293/245/358/233px; skip link h3 trước bị che ở 1280 h3Top 12.5 vs header 225) + `clearFilters()`
  focus lại search (trước rơi `<body>`) + placeholder journey contrast 4.76→cao hơn. Gate v103: BEFORE 6/15 → 15/15,
  control sabotage 0/12 sensitive.

## Regression trên verify build v102
v101 11/11; v99 2d 55/55 / ux 18/18 / 3d 15/15; v97 29/29 / 18/18 / 16/16; v96 2d 67/67 / ux 23/23 / 3d 18/18;
v100 ux 15/15; v90 9/9; v91 31/31; v92 6/6+10/10; v93 6/6+4/4; verify3d 20/20; layout 41/41; text2d 8/8; polish 9/9;
audit 97/97; clinic_audit 42/42; v88 8/8; v97 src 15/15; v99 src 17/17; r2_features 34/34 (flaky lần đầu 2 FAIL, rerun xanh).
`v96_source` 9/12 FAIL là lỗi có sẵn ở HEAD (chạy trên file HEAD cho kết quả y hệt) — không phải hồi quy.

## Việc còn mở / ứng viên vòng sau
- 320×568: 2D map vẫn dưới fold (header 284px + journey/card); 3D canvas top 539px.
- 2D heading order H1 → H2(detail) → H3(room list) sibling-level; `journeyPlaceholder` 12px contrast 4.65 ở HI 320.
- 2D SVG overview text 2–3px @320 (thiết kế); 2D search perf 19.92ms sát ngưỡng 20ms.
- 3D: `bench_stone` góc west tối khi spawn; bóng chân 2 xe cuối chập nhẹ; shadow map tĩnh cần `needsUpdate`.
- i18n ngoài ownership: `hi` đôi khi fallback `en` ngay sau load (stored vẫn đúng).

## File handoff
- `RESUME.md` (entry), `CONTEXT_SNAPSHOT_2026-12-23.md` (hot state), `HANDOFF_CONTEXT_COMPRESS.md` §69–§70,
  `CONTEXT_DIGEST_2026-12-19.md`, reports `SWARM_ROUND16_VONG102_2D_A11Y_FULLSCREEN_SHORT.md` … `SWARM_ROUND4`.
- Scratch: `$USERTEST=~/.jcode/scratch/usertest` (venv, DB copy, stopnext/stopback, startnext_safe.cjs);
  gate mới `coord-102/{gate_v102_2d_takeover.py, control_runtime.py, run_regression.sh}`; audits `~/.jcode/scratch/uifound111`.
