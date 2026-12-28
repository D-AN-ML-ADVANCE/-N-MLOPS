# HANDOFF COMPACT — 2026-12-24 (sau vòng 109) — ĐỌC FILE NÀY TRƯỚC

## Trạng thái (single source of truth)
- Repo `/mnt/d/Hospital-Management-main/Hospital-Management-main`; nhánh **`tien-feature`** ONLY (không đụng `main`);
  backend **FROZEN**; cây sạch (0 untracked).
- Code HEAD: **`c1d4490`** (v109) = origin/tien-feature.
- Delivery build (`.next`, không env): **`8PA4ixMvtFka2SFIFpNIs`**; `v132_build_audit.cjs` pin đúng ID này.
  Audits: `v130` 83/83, `v131` 42/42, `v132` 46/46. Server 3000/8010 **đã dừng**.
- Verify test build gần nhất: `3R7AHCS6hPiRSsSh0wTQH`. i18n `lib/i18n.tsx` sha16 **`6ac75579`** (EN=HI=843, 0 key mới).
  `Clinic2DClient.tsx` **`7f35ac5c0b652adf`**, `Clinic3DClient.tsx` **`5867e9cdbec8c5e8`**,
  `clinic2d-data.ts` `d42ff915e6d57e25`.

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
- v109 `c1d4490`: thu nhịp dọc 2 hàng header 3D ở <sm (`gap-y-1.5→0.5`, `py-1.5→pt-1 pb-0.5`,
  `pb-2→pb-1`, giữ `sm:` nguyên) → header 230.1→208.1px, canvas top 313.1→291.1px, visible
  254.9→276.9px; chip row vẫn 52px, H1 không truncate, 3 nhóm filter còn đủ (4+7+1). Gate
  `gate_v109_3d_header_spacing.py` BEFORE 8/23 FAIL → AFTER **23/23**.
- v108 `b0c5187`: ẩn badge MapPin trang trí (aria-hidden) ở <sm (`hidden ... sm:flex`) để H1 cùng dòng
  Home → header 276.1→230.1px, canvas top 359.1→313.1px, visible 208.9→254.9px; H1 không truncate
  (185=185 EN / 198=198 HI); 1280 giữ nguyên (badge 40px, header 225). Loại: ẩn chip row (-50px nhưng mất
  UI lọc zone/category) và `flex:1 1 0` cho khối tiêu đề (H1 truncate). Gate
  `gate_v108_3d_header_badge.py` BEFORE 8/27 FAIL → AFTER **27/27**.
- v107 `41bf891`: 3D gom nav "Lộ trình khám" sau disclosure ở <sm (nút 44px `aria-expanded` +
  `aria-controls`; `ol` 7 bước `hidden` tới khi mở, chọn bước tự đóng; CTA icon-only 44px giữ tên qua
  `aria-label` + `sr-only`) → nav 142→62px (EN) / 118→62px (HI), canvas top 438.1→359.1px (EN) /
  414.1→359.1px (HI), visible 129.9→208.9px. Gate `gate_v107_3d_journey_collapse.py` BEFORE 20/28 FAIL →
  AFTER **28/28**. Đồng thời sửa check flake `v100_ux3d` sang **draw-count** (15/15 ×3).
- v106 `cf3addf`: 3D hàng kết quả + zoom về 1 hàng 44px như 2D (bỏ `flex-wrap`/`basis-32`/`whitespace-nowrap`,
  summary `sr-only sm:not-sr-only`) → row 76→44px, header 308.1→276.1px, canvas top 471.1→439.1px (EN) /
  415.1px (HI). Gate `gate_v106_3d_fold_row.py` BEFORE 4/12 → AFTER 12/12.
- v105 `4d22954`: 3D `matchIds` cache theo content signature (`matchSig` join id) → scene chỉ invalidate khi
  tập phòng khớp đổi. BEFORE 8 render/4 đổi (FAIL) → AFTER 4/4 (PASS); gate
  `coord-104/gate_v105_3d_typing_draws.py`; control âm = build trước khi sửa. Kèm bằng chứng
  `v100_ux3d` "idle canvas static" là flake (1 element screenshot = 18 draw, idle = 0 draw).
- v104 `636069e`: (1) 2D `clinic2d-data.ts` precompute `searchNameVi/searchNameWords/searchKeywordWords/
  searchKeywordSquashed(Set)` + `searchRooms` không normalize lại; `Clinic2DClient.tsx` 1 `searchRooms` useMemo
  thay 3 pass/keystroke → `normalize()` calls/key BEFORE **131.0** → AFTER **1.0** (golden 22 query diff 0).
  (2) 3D shell CSS-only (header `py-1.5`, journey `px-3 pt-2`/`p-2`, breadcrumb `hidden sm:inline`, grid `p-3 gap-3`)
  → canvas top @320×568 **539 → 471.1px** (EN visible 96.9px; HI 447.1/120.9). Gate
  `coord-104/gate_v104c_searchwork.py` BEFORE 1/3 → AFTER 3/3; control sabotage 1/3 sensitive.
  **ROI đo lại trước khi sửa**: 2D map đã above fold (bottom 541.1 < 568); heading order axe 0; `bench_stone`
  meanLuma 49.9 → cả 3 không cần sửa. **Loại**: `sceneFilter` debounce 160ms làm `v100_ux3d` idle-static FAIL 3/3
  (kể cả sau khi seed `ids: matchIds`) → bỏ, chỉ giữ CSS; build cuối `v100_ux3d` 15/15 ×3.

## Regression trên verify build v104/v105 (`OHVs2mt0ee1s61jYOQ1iD`, `cK_XQbCQwT-2qRju17wLq`)
v101 11/11; v99 2d 55/55 / ux 18/18 / 3d 15/15; v97 29/29 / 18/18 / 16/16; v96 2d 67/67 / ux 23/23 / 3d 18/18;
v100 ux 15/15; v90 9/9; v91 31/31; v92 6/6+10/10; v93 6/6+4/4; verify3d 20/20; layout 41/41; text2d 8/8; polish 9/9;
audit 97/97; clinic_audit 42/42; v88 8/8; v97 src 15/15; v99 src 17/17; r2_features 34/34 (flaky lần đầu 2 FAIL, rerun xanh).
`v96_source` 9/12 FAIL là lỗi có sẵn ở HEAD (chạy trên file HEAD cho kết quả y hệt) — không phải hồi quy.
**ĐÃ SỬA ở v110**: gate cũ so khớp copy cũ + hardcode `bottomReserve 32` + bỏ `textLength={168}` → sửa gate
(parse từ source, thêm S3f/S3g/S4f) → **15/15 PASS**, control âm 3 sabotage đều đỏ.
**BẪY**: regression phải chạy trên test build `NEXT_PUBLIC_API_URL=:8010`; trên delivery build (baked `:8000`)
`audit_batch` đỏ 3 check (charts/checkbox/Close) vì bundle gọi sai cổng.

## Việc còn mở / ứng viên vòng sau (đã đo lại ở v104)
- 2D map @320×568 **đã above fold** (bottom 541.1 EN / 556.3 HI) — không còn là việc mở.
- 2D heading order: axe `heading-order` 0, H1→H2→H3 không nhảy cấp — chỉ còn nhận xét ngữ nghĩa.
- 3D `bench_stone` west: meanLuma 49.9 (ROI 114.3) — trên ngưỡng tối, chỉ là thẩm mỹ.
- 3D typing: ĐÃ xử lý ở v105 bằng cách ổn định `matchIds` (không cần debounce/timer).
- 3D canvas top @320×568 giờ **291.1px** (visible **276.9px**) sau v109. Header còn 208.1px
  (home+title 44, search 44, chip 52, kết quả+zoom 44, padding 24) — muốn thấp nữa phải bỏ chip row
  (mất UI lọc) hoặc gom search. **v110 đã đo 4 phương án (A/B/C/E), đều mất control hoặc hint hoặc H1 bị
  truncate → chờ quyết định UX** (`SWARM_ROUND24_VONG110_V96_SOURCE_GATE_REPAIR.md` §8).
- 3D bóng 2 xe cuối chập silhouette: **ĐÃ SỬA ở v111** (hàng xe máy pitch 20→30px, `x908→940`):
  walk-spawn 3 khối w156 → 4 khối w 40/56/72/89; gate `coord-104/gate_v111_bike_row.py` 5/5 (before 3 fail/5),
  clearance 6/6, tsc/eslint 0. Delivery `r9_otzIAIPK7JgUWa43XO` (audits 83/83 · 42/42 · 46/46).
- Regression 28-gate v111 **ĐÃ chạy xong** (RAM trống): 27/28 xanh, `v96_2d` flake `hi` locale → rerun 67/67.
- `v100_ux3d` "idle canvas static": ĐÃ sửa gate sang đếm draw call (0 draw/900ms), 15/15 ×3.
- `journeyPlaceholder` 12px contrast 4.65 ở HI 320; 2D SVG overview text 2–3px @320 (thiết kế);
  bóng chân 2 xe cuối chập nhẹ; shadow map tĩnh cần `needsUpdate`.
- i18n ngoài ownership: `hi` đôi khi fallback `en` ngay sau load (stored vẫn đúng).

## File handoff
- `RESUME.md` (entry), `CONTEXT_SNAPSHOT_2026-12-23.md` (hot state), `HANDOFF_CONTEXT_COMPRESS.md` §69–§70,
  `CONTEXT_DIGEST_2026-12-19.md`, reports `SWARM_ROUND16_VONG102_2D_A11Y_FULLSCREEN_SHORT.md` … `SWARM_ROUND4`.
- Scratch: `$USERTEST=~/.jcode/scratch/usertest` (venv, DB copy, stopnext/stopback, startnext_safe.cjs);
  gate mới `coord-102/{gate_v102_2d_takeover.py, control_runtime.py, run_regression.sh}`; audits `~/.jcode/scratch/uifound111`.
