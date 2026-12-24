# CONTEXT SNAPSHOT — 2026-12-24 (HOT STATE, sau vòng 103) — nén tối đa

## 1. Vị trí & git
- Repo `/mnt/d/Hospital-Management-main/Hospital-Management-main`; nhánh duy nhất **`tien-feature`**; **KHÔNG đụng `main`**;
  backend FROZEN. Code HEAD **`251dd36`** (v103), docs commit kế tiếp (= origin, cây sạch, untracked 0).
- Trước đó: `ca13b8f` (v102), `194c31c` (v101), `66b1740` (v100), `a970a6a` (v99), `13e7d0f` (v98).

## 2. Build & audit
- Delivery `.next` = **`L7Om-RYzxwHlbvHNifgd2`** (KHÔNG env, dựng từ `251dd36`); `v132_build_audit.cjs` pin đúng ID.
  Audits: `v130` **83/83**, `v131` **42/42**, `v132` **46/46**. Server 3000/8010 **đã dừng**.
- Verify build gần nhất: `eMiBPXT0A-k1FRtJbYaNP` (v103); build before `0Y7kWnCUe5ESanAoOdrSN` (v102).
- i18n `lib/i18n.tsx` `6ac75579` (EN=HI=843, 0 key mới); `Clinic2DClient.tsx` **`de57cd9d38b572e0`** (v103);
  `Clinic3DClient.tsx` `f00f53b13c30301b` (v100, không đổi từ đó).

## 3. Kết quả xanh trên verify build v102
- Gate v102 **11/11** (before 11 FAIL) + control sabotage **0/11 sensitive**; gate v103 **15/15** (before 9 FAIL) + control **0/12**.
- Regression 28 gate: v101 11/11, v99 2d 55/55 ux 18/18 3d 15/15, v97 29/29 18/18 16/16, v96 2d 67/67 ux 23/23
  3d 18/18, v100 ux 15/15, v90 9/9, v91 31/31, v92 6/6+10/10, v93 6/6+4/4, verify3d 20/20, layout 41/41,
  text2d 8/8, polish 9/9, audit 97/97, clinic_audit 42/42, v88 8/8, v97 src 15/15, v99 src 17/17,
  r2_features 34/34 (flaky 2 FAIL lần đầu, rerun xanh). tsc 0, eslint 0.
- `v96_source` 9/12 FAIL: lỗi **có sẵn ở HEAD** (chạy lại trên file HEAD cho kết quả y hệt) — bỏ qua.
- v102 fix (`Clinic2DClient.tsx` `fcb2b906→ff584558`):
  1. `#clinic-route-steps` `tabIndex={0}` + `overscroll-contain` + focus ring → axe serious
     `scrollable-region-focusable` 1 → **0** ở 2D 320 EN/HI.
  2. Fullscreen 2D: trap `Tab`/`Shift+Tab` trong `document.fullscreenElement === mapSectionRef.current`
     (trước: Tab khỏi control cuối rơi `<body>`) + restore focus về svg khi thoát fullscreen.
  3. `@media (max-height: 560px) { main > header { position: relative !important; top: auto !important } }`
     (map bị header che 80.5/97.5/100/80.8% tại 568x320, 740x360, 320x500, 400x460 → 0px).
- v103 fix (`251dd36`, diff của worker scene2d-102 do coordinator verify):
  1. `scroll-padding-top` động = header sticky thật + 8 (`headerRef` + ResizeObserver): 220/0 → 293/245/358/233px;
     trước đó skip link đưa `h3` room list lên top 12.5 trong khi header bottom 225 (bị che, 1280 EN/HI).
  2. `clearFilters()` focus lại `#clinic-room-search`; trước đó focus rơi `<body>` vì nút View all/X unmount.
  3. Placeholder journey `text-ink-subtle`→`text-ink-muted` (contrast 4.76→cao hơn); bỏ `scroll-mt-[220px]` tay.
  Gate v103: BEFORE 6/15 (9 FAIL) → AFTER **15/15**, control sabotage 0/12 sensitive.

## 4. Workflow mỗi vòng (bắt buộc, coordinator ONLY)
1. Test build: `cd frontend && NEXT_PUBLIC_API_URL=http://127.0.0.1:8010 NODE_OPTIONS=--max-old-space-size=1536 ./node_modules/.bin/next build` (~2 phút).
2. Backend 8010: `APP_ENV=development DATABASE_URL=sqlite:////home/vuduytien/.jcode/scratch/usertest/queueless_deep.db AUTH_SECRET=dev-secret-for-user-testing-1234567890 OTP_DEBUG=true FRONTEND_ORIGINS=http://127.0.0.1:3000,http://localhost:3000 venv/bin/python -m uvicorn main:app --host 127.0.0.1 --port 8010`.
3. Web 3000: `PORT=3000 nohup node /home/vuduytien/.jcode/scratch/usertest/startnext_safe.cjs &` (chờ 25–40s);
   dừng: `$USERTEST/venv/bin/python stopnext.py` / `stopback.py`.
4. Gate trước/sau + control âm; suite sẵn: `bash /home/vuduytien/.jcode/scratch/coord-102/run_regression.sh` (28 gate, ~13 phút);
   `tsc --noEmit -p tsconfig.json` + eslint = 0.
5. Delivery: `env -u NEXT_PUBLIC_API_URL NODE_OPTIONS=--max-old-space-size=1536 ./node_modules/.bin/next build`; grep `127.0.0.1:8010` trong `.next/static .next/server` = rỗng.
6. Pin BUILD_ID vào `~/.jcode/scratch/uifound111/v132_build_audit.cjs`; chạy `node v130_metadata.cjs`, `v131_robots.cjs`, `v132_build_audit.cjs`.
7. Commit code + docs, `git push origin tien-feature`, dừng server, `.next/BUILD_ID` = delivery.
- Lane rule: `scene2d` chỉ `Clinic2DClient.tsx`; `scene3d` chỉ `clinic3d/**`; `ux3d` chỉ `Clinic3DClient.tsx`;
  lane KHÔNG build/dev/commit/push/kill; ~15–20 phút không diff → coordinator takeover (2 vòng liền 3 lane đều idle).

## 5. Việc còn mở (advisory, chưa fix)
- 320×568: 2D map vẫn dưới fold (header 284px + card); 3D canvas top 539px.
- 2D heading order H1 → H2(detail) → H3(room list) sibling-level; `journeyPlaceholder` 12px contrast 4.65 ở HI 320.
- 2D SVG overview text 2–3px @320 (thiết kế); 2D search perf 19.92ms sát ngưỡng 20ms.
- 3D: `bench_stone` góc west tối khi spawn; bóng chân 2 xe cuối chập nhẹ; shadow map tĩnh cần `needsUpdate`.
- i18n ngoài ownership: `hi` đôi khi fallback `en` ngay sau load (stored vẫn đúng).

## 6. Đọc thêm (chỉ khi cần)
`CONTEXT_HANDOFF_2026-12-24_V102.md` (compact đầy đủ), `RESUME.md`, `HANDOFF_CONTEXT_COMPRESS.md` §70,
`SWARM_ROUND16_VONG102_2D_A11Y_FULLSCREEN_SHORT.md`, `CONTEXT_DIGEST_2026-12-19.md`.
