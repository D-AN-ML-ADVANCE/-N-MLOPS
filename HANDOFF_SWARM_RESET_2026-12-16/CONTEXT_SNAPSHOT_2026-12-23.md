# CONTEXT SNAPSHOT — 2026-12-24 (HOT STATE, sau vòng 109) — nén tối đa

## 1. Vị trí & git
- Repo `/mnt/d/Hospital-Management-main/Hospital-Management-main`; nhánh duy nhất **`tien-feature`**; **KHÔNG đụng `main`**;
  backend FROZEN. Code HEAD **`c1d4490`** (v109), docs commit kế tiếp (= origin, cây sạch, untracked 0).
- Trước đó: `7a74020` (v108 docs), `b0c5187` (v108), `8d6d620` (v107 docs), `41bf891` (v107).

## 2. Build & audit
- Delivery `.next` = **`8PA4ixMvtFka2SFIFpNIs`** (KHÔNG env, dựng từ `c1d4490`); `v132_build_audit.cjs` pin đúng ID.
  Audits: `v130` **83/83**, `v131` **42/42**, `v132` **46/46**. Server 3000/8010 **đã dừng**.
- Verify build gần nhất: `3R7AHCS6hPiRSsSh0wTQH` (v109); before: `XV8iaUnLVcVIba92mYTxI` (delivery v108).
- i18n `lib/i18n.tsx` `6ac75579` (EN=HI=843, 0 key mới); `Clinic2DClient.tsx` **`7f35ac5c0b652adf`** (v104);
  `Clinic3DClient.tsx` **`5867e9cdbec8c5e8`** (v109); `clinic2d-data.ts` `d42ff915e6d57e25` (v104).

## 3. Kết quả xanh trên verify build v104 (`OHVs2mt0ee1s61jYOQ1iD`)
- Gate v104c **3/3** (before 1/3, 2 FAIL) + control sabotage **1/3 sensitive**; gate v102 **11/11**, v103 **15/15**.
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
- v109 fix (`c1d4490`): thu nhịp dọc 2 hàng header 3D ở <sm → header 230.1→208.1px, canvas top
  313.1→291.1px, visible 254.9→276.9px. Gate `gate_v109_3d_header_spacing.py` BEFORE 8/23 → AFTER 23/23.
- v108 fix (`b0c5187`): ẩn badge MapPin trang trí ở <sm (`hidden ... sm:flex`) → header 276.1→230.1px,
  canvas top 359.1→313.1px, visible 208.9→254.9px; H1 không truncate. Gate
  `gate_v108_3d_header_badge.py` BEFORE 8/27 → AFTER 27/27.
- v107 fix (`41bf891`): 3D gom nav "Lộ trình khám" 142px sau disclosure <sm (nút 44px `aria-expanded`,
  `ol` `hidden` tới khi mở) → nav 142→62px EN / 118→62px HI, canvas top 438.1→359.1px,
  visible 129.9→208.9px. Gate `gate_v107_3d_journey_collapse.py` BEFORE 20/28 → AFTER 28/28.
- v106 fix (`cf3addf`): 3D hàng kết quả+zoom về 1 hàng 44px (bỏ flex-wrap/basis-32/whitespace-nowrap, summary
  sr-only) → row 76→44px, header 308.1→276.1px, canvas top 471.1→439.1px EN / 415.1px HI.
  Gate `gate_v106_3d_fold_row.py` BEFORE 4/12 → AFTER 12/12.
- v105 fix (`4d22954`): `Clinic3DClient.tsx` `matchIds` cache theo content signature
  (`matchSig = matches.map(r => r.id).join(",")`) → scenery `invalidate()` chỉ chạy khi tập khớp đổi.
  BEFORE **8 render/4 đổi FAIL** → AFTER **4/4 PASS** (3/3 trial), gate `coord-104/gate_v105_3d_typing_draws.py`;
  control âm = build trước khi sửa. Kèm bằng chứng `v100_ux3d` idle-static là flake: idle 1.5s = 0 draw,
  1 element screenshot = 18 draw (canvas pixels vẫn giống nhau, hash `10094cab`).
- v104 fix (`636069e`):
  1. `clinic2d-data.ts`: precompute `searchNameVi/searchNameWords/searchKeywordWords/searchKeywordSquashed(Set)`;
     `searchRooms` không normalize lại mỗi lần gọi; phrase bonus giữ ĐÚNG TUYỆT ĐỐI (`Set.has`).
  2. `Clinic2DClient.tsx`: 1 `searchRooms(query,"all","all")` useMemo → `baseMatches` + `zoneCounts`/`categoryCounts`
     (trước 3 pass/keystroke) ⇒ `normalize()` calls/keystroke BEFORE **131.0** → AFTER **1.0**; golden 22 query diff 0.
  3. `Clinic3DClient.tsx` CSS-only: header `py-1.5`, journey `px-3 pt-2`/`p-2`, breadcrumb `hidden sm:inline`,
     grid `p-3 gap-3` → canvas top @320×568 **539 → 471.1px** (EN visible 96.9px; HI 447.1/120.9).
  Gate `coord-104/gate_v104c_searchwork.py`: BEFORE 1/3 → AFTER 3/3; control sabotage 1/3 sensitive.
  **Loại**: `sceneFilter` debounce 160ms (diff worker) → `v100_ux3d` idle-static FAIL 3/3, kể cả sau khi seed
  `ids: matchIds` → bỏ hẳn; build cuối `v100_ux3d` 15/15 ×3.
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

## 5. Việc còn mở (đã đo lại ở v104)
- 2D map @320×568 **đã above fold** (bottom 541.1 EN / 556.3 HI); heading order axe 0 (H1→H2→H3);
  3D `bench_stone` meanLuma 49.9 — cả 3 KHÔNG cần sửa.
- 3D typing: ĐÃ xử lý ở v105 (ổn định `matchIds`, không cần debounce).
- 3D canvas top @320×568 giờ **291.1px** (visible 276.9px). Header còn 208.1px (home+title 44,
  search 44, chip 52, kết quả+zoom 44, padding 24) — muốn thấp nữa phải bỏ chip row (mất UI lọc).
  v110 đo 4 phương án A/B/C/E đều mất control/hint hoặc H1 truncate → chờ quyết định UX.
- **v111 XONG**: hàng xe máy `x940, py=828/858/888/918` (pitch 30px) → hết chập silhouette ở walk-spawn
  (BEFORE 3 khối w156 → AFTER 4 khối w 40/56/72/89, gaps 42/28/13); gate 5/5, clearance 6/6, tsc 0, eslint 0.
  Delivery **`r9_otzIAIPK7JgUWa43XO`** (audits 83/83 · 42/42 · 46/46); regression 28-gate 27/28 +
  v96_2d rerun 67/67 (flake `hi` locale) ⇒ XANH.
- Regression 28-gate v111 **ĐÃ XONG** khi RAM trống (`coord-102/regression_v111b.txt`, test build `vlduGnJITeooN2NPtHjEH`).
  `v100_ux3d` idle-static ĐÃ đổi sang draw-count (15/15 ×3).
- `v96_source` ĐÃ SỬA ở v110 (gate cũ) → 15/15, control âm 3 sabotage; regression phải chạy trên **test build**
  (`NEXT_PUBLIC_API_URL=:8010`), delivery build baked `:8000` làm `audit_batch` đỏ 3 check.
  Delivery trước: `iqP1CmTcnMizCRocNGHUp` (v110).
- `journeyPlaceholder` 12px contrast 4.65 ở HI 320; 2D SVG overview text 2–3px @320 (thiết kế);
  bóng chân 2 xe cuối chập nhẹ; shadow map tĩnh cần `needsUpdate`.
- i18n ngoài ownership: `hi` đôi khi fallback `en` ngay sau load (stored vẫn đúng).

## 6. Đọc thêm (chỉ khi cần)
`CONTEXT_HANDOFF_2026-12-24_V102.md` (compact đầy đủ), `RESUME.md`, `HANDOFF_CONTEXT_COMPRESS.md` §72,
`SWARM_ROUND16_VONG102_2D_A11Y_FULLSCREEN_SHORT.md`, `CONTEXT_DIGEST_2026-12-19.md`.
