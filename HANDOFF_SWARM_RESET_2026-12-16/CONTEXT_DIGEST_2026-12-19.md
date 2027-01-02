# CONTEXT CAPSULE — QueueLess (nén cửa sổ ngữ cảnh, 2026-12-21)

Bản tự chứa, đọc file này là đủ để tiếp tục. Lịch sử chi tiết: `HANDOFF_CONTEXT_COMPRESS.md` (§33–§63),
các report trong cùng thư mục (`AUDIT_FIXES_V87_REPORT.md`, `CLINIC2D_AUDIT_FIXES_V86_REPORT.md`,
`SWARM_ROUND4_VONG88_REPORT.md`, `SWARM_ROUND5_VONG90_3D_UX.md`, `SWARM_ROUND6_VONG91_3D_WALK_MOBILE.md`, `SWARM_ROUND7_VONG92_3D_I18N_TOAST_ZOOM.md`, `SWARM_ROUND8_PERF_VONG93_3D.md`, `SWARM_ROUND9_VONG94_3D_PERF.md`, `SWARM_ROUND10_VONG95_3D_SHELL.md`, `IMPECCABLE_AUDIT_2026-12-20.md`).

## 0. Vị trí & lệnh chuẩn
- Repo: `/mnt/d/Hospital-Management-main/Hospital-Management-main` (frontend = `frontend/`, Next 16 + React 19;
  backend = FastAPI, **FROZEN**, không sửa code backend).
- Nhánh git duy nhất được push: **`tien-feature`** (`git push origin HEAD:refs/heads/tien-feature`).
  **Tuyệt đối không đụng/push `main`.**
- Commit mới nhất: **`790b929`** (v95 shell UX/a11y: mobile header, room rows, fullscreen, 44px footer, reduced-motion, §63) + docs v95 (sau đó) trên `0e42f4e` (v94 perf 83→29, §62) trên `41ea274` (v93 perf, §61) trên `88fad03` (v92, §60) trên `e7a3092` (v91, §59) trên `864a8ba` (v90, §58) trên `4e1c9c9` (docs v89) trên `917b0fd` trên `6ba849e` (§56) trên `5f99803`
  (docs v88) trên `30fbd0b` (swarm round 4 / v88, §55) trên `9e6eceb` (docs v87) trên `b3a830e` (audit fixes v87, §54)
  trên `e53d3fe` (clinic-2d audit fixes v86, §53) trên `114a2a1`/`b24b287`/`5a385ba` (§51) trên `fb88c27` (§50).
- `npx` hỏng → `./node_modules/.bin/<tool>` hoặc `node <path>`. TSC: `./node_modules/.bin/tsc --noEmit`.
- Build: `./node_modules/.bin/next build` (coordinator ONLY; lane không build). Lint: `./node_modules/.bin/eslint <files>`.
- **Build delivery xanh: `XZ54FDDMwB4eapaH-nStP`** (KHÔNG env `NEXT_PUBLIC_API_URL`, dựng từ `790b929`; `v132` đã pin).
  `.next` hiện là delivery build này. Test build `_R5FqnAAZTgSPh1ONn88Z`: `gate_v95_ux3d` **44/44**
  (NEGCTL 22 FAIL), `gate_v93_scene_perf` 6/6 (29 calls), `verify3d` 20/20, v90 9/9, v91 31/31,
  v92 6/6+10/10, v93 shell 4/4, layout 41/41, polish 9/9, audit 42/42, r2features 34/34; tsc 0, eslint 0.
  Delivery audit: `v130` **83/83** · `v131` **42/42** · `v132` **46/46**; grep `8010` = 0.
- Server test 3000/8010: **đã dừng** (curl = 000). Cây track sạch; **không còn todo nào đang mở**.

## 1. Baseline sha256 (16 ký tự)
| File | Hash |
|---|---|
| `lib/i18n.tsx` | `6ac75579` (EN=HI=**843**, 0 key mới; placeholder 0 thiếu) |
| `app/clinic-2d/Clinic2DClient.tsx` | `b193af4d8d7536ab` (v90) |
| `app/clinic-2d/Clinic3DClient.tsx` | `6da8f3b9915318dd` (v93) |
| `app/clinic-2d/clinic3d/scenery.tsx` | `7509d268360aeebd` (v90) |
| `app/verify/page.tsx` | `fdbab8524abe9b8d` |
| `app/globals.css` | `4d98c1386a80481c` |
| `app/layout.tsx` | đã bỏ `Geist_Mono` (1 font preload ~29KB) |
| Các file v87 khác | xem `AUDIT_FIXES_V87_REPORT.md` (18 file: admin/hospital/opds/reception/doctor/page/...) |

## 2. Test như người dùng thật (có browser)
- venv có fastapi/uvicorn/playwright + chromium: `/home/vuduytien/.jcode/scratch/usertest/venv`
  (`./venv/bin/python`). DB **copy** (không ghi repo DB): `$USERTEST/queueless_deep.db`.
- Backend 8010:
  `cd backend && APP_ENV=development DATABASE_URL=sqlite:////home/vuduytien/.jcode/scratch/usertest/queueless_deep.db AUTH_SECRET=dev-secret-for-user-testing-1234567890 OTP_DEBUG=true FRONTEND_ORIGINS=http://127.0.0.1:3000,http://localhost:3000 $USERTEST/venv/bin/python -m uvicorn main:app --host 127.0.0.1 --port 8010 &`
- Frontend test: `cd frontend && NEXT_PUBLIC_API_URL=http://127.0.0.1:8010 NODE_OPTIONS=--max-old-space-size=1536 ./node_modules/.bin/next build`
  rồi `NEXT_PUBLIC_API_URL=http://127.0.0.1:8010 ./node_modules/.bin/next start -p 3000 -H 127.0.0.1 &`.
  **Build delivery cuối cùng phải build lại KHÔNG env** (nếu không API 8010 bị nhúng vào bundle).
- Tài khoản: `ADM-001/123456`, `HOSP-001/123456`, `DR-101/123456`; OTP patient: `dev_code` trong response
  `/auth/request-otp` (`OTP_DEBUG=true`).
- Dừng server: `$USERTEST/venv/bin/python stopnext.py` / `stopback.py` (đừng `pkill -f`).

## 3. Chuẩn chất lượng đang áp (mọi thay đổi phải giữ)
- A11y: `<SkipLink />` đầu tiên, đúng 1 `<main id="main">`, heading không nhảy cấp, `type="button"` cho nút không submit,
  `htmlFor`/`id` khớp, focus không rơi BODY sau action/error, vùng chạm ≥24px (AA 2.5.8; best 44px), contrast text ≥4.5
  (large ≥3), non-text ≥3, `role=alert`/`aria-live` đúng chỗ, không `window.confirm`.
- Palette: ưu tiên token (`text-ink`, `text-ink-muted` #45556c, `text-ink-subtle` #62748e, `bg-primary`,
  `text-warning` #973c00, `text-info` #1447e6); chart admin dùng `title/desc/aria-label` + Legend formatter màu token.
- i18n: mọi chuỗi qua `t("…")`; khoá phải có EN+HI; **KHÔNG tự thêm/sửa `lib/i18n.tsx`** (coordinator-owned, hash `6ac75579`).
- Typography: không còn `text-[10px]`/`[0.625rem]`; body ≥11px; `p { text-wrap: pretty; }`; privacy prose `max-w-[48ch]`.
- Mobile: `documentElement.scrollWidth === clientWidth` ở 320/390/1280 cho EN và HI (HI sweep 32 route×vp sạch).
- Motion: không còn pulse/ping dots (tĩnh); skeleton loading có `motion-reduce:animate-none`; 3D/2D honor reduced-motion.
- Perf/font: chỉ Geist sans (đã bỏ Geist_Mono; 1 font preload ~29KB/route).
- Swarm rule cũ: file-separated ownership; lane không build/dev/commit/push/xoá `.next`/kill server; mỗi fix cần
  gate trước/sau + control âm (mutation → FAIL exit 1 → khôi phục sha khớp); báo số + sha16; lane lỗi provider →
  coordinator takeover + tự verify + viết report thay lane.

## 4. Đã xong (đừng làm lại)
- **v86 (`e53d3fe`) — clinic-2d audit fixes**: bỏ `opacity-70` hàng closed (contrast 4.76:1); legend + pill A/B
  chuyển vào caption bar dưới SVG (occlusion 13→0); SVG room hit rect ≥24px @320 (47→0); footer link ≥24px;
  `text-[10px]`→11px (smallText 30/15→0); picker hint 12px; SVG notes 15 units; footer `max-w-[55ch]`; 3D reduced-motion parity;
  h3 16px. Gates: clinic 42/42, layout 41/41, 2d_text 8/8, polish 9/9, verify3d 20/20.
- **v87 (`b3a830e`) — audit fixes toàn app (18 file)**: contrast admin (`bg-warning`, legend formatter, KPI `text-info`)
  + hospital (`text-ink-muted`, `text-warning`); chart admin `title/desc/aria-label` + Pie `rootTabIndex={-1}`;
  touch targets ≥24px (hospital 33 nút Add/toggle/edit, Sign out/Public View, console/public/footer links, checkbox RoomShifts 24px);
  all `text-[10px]`/`[0.625rem]`→11px; `/privacy` `max-w-[48ch]`; bỏ pulse/ping dots; bỏ Geist_Mono + `--font-mono`;
  `/opds` phẳng hoá nested cards 24→0, bỏ blue glow shadow dark CTA.
  `audit_ui` 50 route×vp: under24 **161→0**, smallText **700→27**, contrast **14→0**, names **8→0**, overflow 0, pageerror 0.
  `gate_audit_batch_v87` **97/97** (negative control 25 FAIL/97).
- **v88 (`30fbd0b`) — typography/map polish (swarm round 4)**: THANG 9.5→11; Long wait badge 8.5→11px + pill 64×16
  (fits=True); bỏ numeral 6px "30" trang trí; h2 clinic `text-2xl` (flat-type-hierarchy 0); `p { text-wrap: pretty }`
  (straggler 0). `gate_v88_polish` 8/8 (negctl 5 FAIL/8); audit_ui smallText **27→6** (chỉ 2 dòng tên P503 10.58px
  trong SVG ×3 viewport); clinic 42/42, layout 41/41, 2d_text 8/8, polish 9/9, verify3d 20/20, gate_audit_batch 97/97.
  Swarm round 4: 3 lane (`scene-88`, `public-88`, `staff-88`) fail provider ngay khởi động → coordinator takeover theo old rule.
- **v89 (`6ba849e`) — takeover QA /verify**: QA phát hiện 2 lỗi thật: (1) triple-click Send OTP gửi 3 request
  `/auth/request-otp` do race state (fix `sendingRef`/`verifyingRef`); (2) OTP sai làm focus rơi BODY
  (nút disabled khi verifying; fix effect focus `#otp`/`#phone` khi `error` đổi, role=alert vẫn giữ).
  `gate_v88_verify_races` trước fix **2 FAIL/5 (EXIT 1)** → sau **5/5 PASS**; `gate_r2_verify_focus` 8/8;
  `gate_audit_batch_v87` 97/97; `gate_v88_polish` 8/8; tsc 0; eslint 0.
- **Regression gates nền (đều EXIT 0)**: `deep25c` 16/16, `deep26b` 9/9, `deep27` 12/12, `deep29` 24/24, `deep30` 10/10,
  `gate_queue_confirm` 13/13, `gate_reception_refresh_race` 6/6, `gate_login_retry` 4/4, `gate_overflow_longnames` 8/8,
  `gate_r2_hospital_retry_dialog` 16/16, `gate_r2_queue_cancel_focus` 6/6, `gate_r2_doctor_complete_guard` 11/11,
  `3d-loop52-raf-harness` 19/19; `gate_r2_features` 32/34 (2 artifact fullscreen harness; probe fresh-context 7/7).
- **Exploration mới**: `hi_sweep.py` 16 route × 390/1280 locale `hi`: 0 tràn ngang, 0 clipped interactive, lang=hi,
  0 pageerror. `qa_v88_takeover.out`: OTP wrong/rapid, check-token unknown, journey bad id, opds offline, admin chart keyboard
  (ArrowRight giữ focus `role=application`, aria-label đúng) — ngoài 2 bug verify đã sửa, tất cả PASS.

## 4b. v90 (`864a8ba`) — swarm round 5: UI/UX 3D
- Mobile touch hint hiện đúng (`hidden` removed; 3D + 2D); 3D hover pointer+sky outline; selected-room
  emerald beacon; A/B route markers raised on 2m poles + bigger badge; reset-route tooltip localized.
- Gates (test build `NN4Is-eVSdc3HscSlSAvo`): `gate_v90_3d_ux` before 4 FAIL/8 → after **9/9** (negative
  control = pre-fix build), verify3d 20/20, layout 41/41, polish 9/9, tsc 0, eslint 0. Ảnh `shots3d/r5_*`.
- Swarm lanes 2 (`scene3d-90`/`ux3d-90`) không trả edit → coordinator takeover theo old rule.

## 4c. v91 (`e7a3092`) — swarm round 6: walk mode mobile
- Hint mobile đổi theo mode: walk = `Drag to walk` (trước vẫn `Tap a room to view · Pinch to zoom`);
  toast live `#clinic3d-live` trên coarse pointer = `In walk mode` (trước là câu W A S D bị cắt 771>196/126);
  desktop giữ nguyên hướng dẫn bàn phím.
- `gate_v91_3d_walk_mobile.py` before 12 FAIL/31 → after **31/31** (EN+HI, 390/320, desktop regression);
  regression v90 9/9, verify3d 20/20, layout 41/41, polish 9/9, audit 42/42; tsc 0, eslint 0; ảnh `r6_*`.

## 4d. v92 (`88fad03`) — swarm round 7: 3D i18n + toast + zoom
- Badge "Chờ lâu" trong 3D label atlas đã localize qua `t("clinic.longWait")` (prop `longWaitLabel`, width theo
  measureText); toast `#clinic3d-live` tự ẩn sau 4s; nút zoom walk mode mờ `opacity-45 cursor-not-allowed`.
- Swarm workers 2 lane failed/no report → coordinator takeover. Gates mới: longwait before 4 FAIL/6 → 6/6;
  shell before 3 FAIL/10 → 10/10. Regression: v91 31/31, v90 9/9, verify3d 20/20, layout 41/41, polish 9/9,
  audit 42/42; tsc 0, eslint 0. Ảnh `shots3d/r7_*`.

## 4e. v93 (`41ea274`) — swarm round 8: hiệu năng 3D
- Gộp 13 colored furniture InstancedMeshes thành 1 (`setColorAt`/`instanceColor`) → draw calls
  **107→83 (-24, -22.4%)**, tam giác giữ nguyên 21066, hình ảnh tương đương.
- `ClinicSceneR3F` bọc `React.memo`, ổn định callback scene trong `Clinic3DClient`, `RoomRow` memoized.
- `gate_v93_scene_perf` before FAIL (107 > 85) → **6/6 PASS**; regressions v90 9/9, v91 31/31, v92 6/6 + 10/10,
  verify3d 20/20 (83/21066), layout 41/41, polish 9/9, audit 42/42; tsc 0, eslint 0.

## 4f. v94 (`0e42f4e`) — swarm round 9: scene perf
- Cây GLB instanced theo primitive, walls 6→1 mesh, area labels 5 sprite→1 atlas, A/B markers→atlas + 2
  InstancedMesh, selection 2 lineSegments→1 geometry. Draw calls **83→29 (-65.1%)**; so v92 107→29 (-72.9%).
- Triangles overview 21066 không đổi; walk 19418→20504 (+5.6%); pixel diff walk 0.000%, overview ≤0.191%.
- Gates: scene_perf 6/6, verify3d 20/20, v90 9/9, v91 31/31, v92 6/6 + 10/10, v93 shell 4/4, layout 41/41,
  polish 9/9, audit 42/42, r2features 34/34; tsc 0, eslint 0. Shell lane không có thay đổi (không lỗi mới).

## 4g. v95 (`790b929`) — swarm round 10: shell UX/a11y
- Header mobile non-sticky (<640px; desktop sticky); room row name không bị badge bóp; fullscreen picker
  trong viewport + exit/Escape focus về map; 320px count pill không clip; footer OPD link 44px;
  reduced-motion tắt transition toast + skip-link; scroll-mt-4.
- Gate `gate_v95_ux3d`: pre 25 FAIL/44 (sửa harness hi còn 22 thật) → **44/44**; NEGCTL=1 **22 FAIL**.
  Regression v90-v94 + layout/polish/audit/r2features xanh; tsc 0, eslint 0.
- Còn mở ghi nhận từ dolphin (2D chưa sửa): SVG 2D `BÃI XE CỨU THƯƠNG` chồng nhãn phòng P604 "Cấp cứu"
  ratio 0.22-0.25, chưa fix.

## 5. Còn mở (chỉ advisory/craft, không chặn release)
- `overused-font` (Geist — quyết định thiết kế toàn app nếu muốn đổi).
- `kicker-above-heading` 18 route (uppercase eyebrow — pattern thiết kế).
- `tiny-text` 3 SVG annotation mixed-case trên `/clinic-2d/classic` (15 units render ~9.6px ở 1280×800;
  muốn hết cần ≥19 units gây tràn map; đã tăng +35%).
- `em-dash-overuse` clinic body (~22, phần lớn chuỗi i18n/data — không sửa vì cấm đổi i18n).
- `nested-cards` 1 ở note chi tiết clinic (`#clinic-no-register-note`), `first-viewport-column-overflow` false-positive.
- 2 dòng tên phòng P503 (`Y học cổ truyền` / `Vật lý trị liệu`) ép còn 10.58px trong map 2D (audit_ui smallText=6).

### Cập nhật vòng 96 (2026-12-23)
- Commit `007f354`: 2D `<main lang={locale}>` + ER bay 13px trong gap P604/P605 + long-wait badge EN/HI vừa pill
  không đè tên/status 390px; 3D shell clear-search/focus/picker aria + main lang; 3D static shadow map
  (orbit calls 29→24, walk 25→20, shadow 0 khi camera-only) + mobile DPR 1.5 (-43.8% pixels) + GLB tree shadow
  refresh; social metadata route-specific cho `/clinic-2d` + `/clinic-2d/classic`.
- Delivery **`_UTx09bjPqpxa4-huWfOM`**, v130 83/83, v131 42/42, v132 46/46; test build `feNskl5JwxqiGOm5oWwpn`.
- Xem `SWARM_ROUND11_VONG96_DEEP_3D_PERF_2D_A11Y.md` và `HANDOFF_CONTEXT_COMPRESS.md` §64.

### Cập nhật vòng 97 (2026-12-23)
- Commit `6058caa`: 3D overview 24→18 draw calls, walk 20→14, shadow 5→4 (ground 5→1, pick proxy
  visible=false, tree GLB 2→1); walk label card 7.74%→1.53% viewport; 2D search typing 44.35→19.92ms/key
  (memo RoomFurniture + hoist backdrop); fullscreen mobile canvas 320×568 108→367px / 568×320 3→219px;
  announce Link copied + dedupe loading/zero-result live regions; footer 44px; route pill wrap.
- Delivery **`1a4sUnL0tV3UWZTgdJ6iO`**, v130 83/83, v131 42/42, v132 46/46; test build `bZsdYG9czERCGXgnwclj7`.
- Xem `SWARM_ROUND12_VONG97_PERF_A11Y.md` và `HANDOFF_CONTEXT_COMPRESS.md` §65.

### Cleanup v98 (2026-12-23)
- Commit `13e7d0f`: dọn 1.162 untracked (~28,7 MB) — 928 loop snapshot backend tests, frontend `.e2e-run`
  (257 file) + `nul` + `perf_audit2.out`, root junk; archive docs/backups/27 test unique ngoài repo
  `/home/vuduytien/.jcode/scratch/cleanup_archive_v98/`; commit CI-required `requirements-ci.*`, `tests_pg/`,
  `.bandit.yaml`, `.cargo/audit.toml`, `docs/ci-cd/README.md`, `docs/research-swarm/README.md`; `.gitignore`
  ignore artifacts. Working tree giờ sạch hoàn toàn; delivery build vẫn `1a4sUnL0tV3UWZTgdJ6iO`.
- Xem `CLEANUP_V98_PROJECT_SCAN.md` và `HANDOFF_CONTEXT_COMPRESS.md` §66.

### Cập nhật vòng 99 (2026-12-23)
- Commit `a970a6a`: 2D chip contrast 3.7→9.72 + pill/status/hint wrap; 3D shell clear X center, native
  search cancel ẩn, short-viewport header non-sticky, touch lostpointercapture reset; 3D walk vehicles tách
  khối (slab 9.94%→2.69%), marker cap 80.6%→7.8%, mobile walk label 50→92px.
- Delivery **`ZDA2gbUAqignjcq6aFioL`**, v130 83/83, v131 42/42, v132 46/46; test build `389OwQ61E0yYO-S97VGis`.
- Xem `SWARM_ROUND13_VONG99_ACCESSIBILITY_WALK_A11Y.md` và `HANDOFF_CONTEXT_COMPRESS.md` §67.

### Cập nhật vòng 100 (2026-12-23)
- Commit `66b1740`: fullscreen focus trap; route steps `tabIndex=0`; chip active count contrast 6.7:1;
  repeat Copy link announce. Delivery **`eH-HaABnKzYz2EmUX2rn6`**; test build `CaeqCYBUn7yayrDX88fGr`.
- Xem `SWARM_ROUND14_VONG100_3D_SHELL_A11Y.md` và `HANDOFF_CONTEXT_COMPRESS.md` §68.

### Cập nhật vòng 101 (2026-12-23) — TAKEOVER
- Lane `scene2d-100` (swan) + `scene3d-100` (t-rex) dừng sau ~40 phút không diff → coordinator takeover.
- Commit `194c31c`: journey prev/next grid 320 (`grid-cols-1 min-w-0`, `w-full min-w-0`, max right 331→274
  ≤ aside 304) + 4 `<dt>` bọc `span.min-w-0.break-words` (EN 320 sw/cw 111/98→98/98). `Clinic2DClient.tsx`
  `f717c7e6→fcb2b906`; i18n `6ac75579` không đổi.
- Gate `$JCODE_SCRATCH_DIR/scene2d-101/gate_v101_2d_takeover.py`: BEFORE 4 FAIL/11 → **11/11 PASS**;
  runtime sabotage control sensitive PASS. Verify build `KlqIlE3NskHxZn-qCMsoe`; delivery
  **`I7CxBBvV2G3U08XIH2I3d`** (v130 83/83, v131 42/42, v132 46/46); tsc 0, eslint 0.
- Xem `SWARM_ROUND15_VONG101_2D_JOURNEY_DT.md`, `CONTEXT_HANDOFF_2026-12-23_V101.md` và §69.

### Cập nhật vòng 102 (2026-12-24) — TAKEOVER
- 3 lane `scene2d-102` / `scene3d-102` / `ux3d-102` chạy ~45 phút không diff → coordinator takeover.
- Commit `ca13b8f`: 2D `#clinic-route-steps` `tabIndex=0` (axe `scrollable-region-focusable` 1→0);
  fullscreen focus trap Tab/Shift+Tab + restore focus khi thoát; `@media (max-height:560px)` header non-sticky
  (map bị che 80.5/97.5/100/80.8% → 0px). Gate v102 BEFORE 11 FAIL → **11/11 PASS**, control sabotage 0/11.
- Verify `0Y7kWnCUe5ESanAoOdrSN`; delivery **`SELKTXmhv7kzPdhI1tYZu`** (v130 83/83, v131 42/42, v132 46/46);
  regression 28 gate xanh; tsc 0, eslint 0.
- Xem `SWARM_ROUND16_VONG102_2D_A11Y_FULLSCREEN_SHORT.md`, `CONTEXT_HANDOFF_2026-12-24_V102.md` và §70.

### Cập nhật vòng 103 (2026-12-24) — VERIFY DIFF WORKER
- Commit `251dd36`: 2D `scroll-padding-top` động theo header sticky (220/0 → 293/245/358/233px; skip link
  h3 bị che ở 1280 trước đó) + `clearFilters()` giữ focus ở `#clinic-room-search` (trước rơi `<body>`).
- Gate v103 BEFORE 6/15 → **15/15**, control sabotage 0/12 sensitive; verify `eMiBPXT0A-k1FRtJbYaNP`;
  delivery **`L7Om-RYzxwHlbvHNifgd2`** (v130 83/83, v131 42/42, v132 46/46); regression 28 gate xanh.
- Xem `SWARM_ROUND17_VONG103_2D_SCROLLPAD_FOCUS.md` và §71.

## 6. File quan trọng
- Handoff/report: `HANDOFF_SWARM_RESET_2026-12-16/{CONTEXT_DIGEST_2026-12-19,HANDOFF_CONTEXT_COMPRESS,RESUME}.md`,
  `{AUDIT_FIXES_V87_REPORT,CLINIC2D_AUDIT_FIXES_V86_REPORT,SWARM_ROUND4_VONG88_REPORT,IMPECCABLE_AUDIT_2026-12-20}.md`,
  `RESUME.md` (entry point).
- Scratch test: `/home/vuduytien/.jcode/scratch/usertest/` — gates `gate_audit_batch_v87.py`, `gate_v88_polish.py`,
  `gate_v88_verify_races.py`, `gate_clinic_audit_fixes.py`, `gate_r2_{layout,2d_text,polish,features}.py`,
  `verify3d.py`, `deep25c..30.py`, `audit_ui.py`, `hi_sweep.py`, `qa_v88_takeover.out`, `detect_*.json`,
  `$USERTEST/venv`, `queueless_deep.db`, `stopnext.py`/`stopback.py`.
- Coordinator gates: `/home/vuduytien/.jcode/scratch/uifound111/{v130_metadata,v131_robots,v132_build_audit}.cjs`
  (v132 pin `sg5TvLeXTPegI-FLq-AnZ`; nhớ cập nhật khi build delivery mới).

## 7. Lệnh mở lại (copy-paste)
```bash
cd /mnt/d/Hospital-Management-main/Hospital-Management-main
git branch --show-current   # phải là tien-feature
git status --short && git log --oneline -6
# nếu cần browser test:
cd backend && APP_ENV=development DATABASE_URL=sqlite:////home/vuduytien/.jcode/scratch/usertest/queueless_deep.db \
  AUTH_SECRET=dev-secret-for-user-testing-1234567890 OTP_DEBUG=true \
  FRONTEND_ORIGINS=http://127.0.0.1:3000,http://localhost:3000 \
  /home/vuduytien/.jcode/scratch/usertest/venv/bin/python -m uvicorn main:app --host 127.0.0.1 --port 8010 &
cd ../frontend && NEXT_PUBLIC_API_URL=http://127.0.0.1:8010 NODE_OPTIONS=--max-old-space-size=1536 \
  ./node_modules/.bin/next build && NEXT_PUBLIC_API_URL=http://127.0.0.1:8010 ./node_modules/.bin/next start -p 3000 -H 127.0.0.1 &
# sau khi xong: build delivery KHÔNG env + cập nhật BUILD_ID trong v132 + chạy v130/v131/v132 + dừng server
```
