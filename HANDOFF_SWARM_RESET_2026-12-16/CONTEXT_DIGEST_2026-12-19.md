# CONTEXT CAPSULE — QueueLess (nén cửa sổ ngữ cảnh, 2026-12-19 08:05Z)

Bản tự chứa, đọc file này là đủ để tiếp tục. Chi tiết lịch sử: `HANDOFF_CONTEXT_COMPRESS.md` §33–§40.

## 0. Vị trí & lệnh chuẩn
- Repo: `/mnt/d/Hospital-Management-main/Hospital-Management-main` (frontend = `frontend/`, Next 16 + React 19;
  backend = FastAPI, **FROZEN**, không sửa code backend).
- Nhánh git duy nhất được push: **`tien-feature`** (`git push origin HEAD:refs/heads/tien-feature`).
  Commit mới nhất: **`6ba849e`** (takeover QA v89 — verify race/focus, §56) trên `5f99803` (docs v88) trên `30fbd0b` (swarm round 4 / v88, §55) trên `9e6eceb` (docs v87) trên `b3a830e` (audit fixes v87, §54) trên `e53d3fe` (§53) trên `5a385ba` (§51).
- `npx` hỏng → `./node_modules/.bin/<tool>` hoặc `node <path>`. TSC: `./node_modules/typescript/bin/tsc --noEmit`.
- Build: `./node_modules/.bin/next build` (coordinator ONLY; lane không build). Lint: `./node_modules/.bin/eslint app components lib`.
- Build xanh: delivery **`sg5TvLeXTPegI-FLq-AnZ`** (KHÔNG env `NEXT_PUBLIC_API_URL`, từ `6ba849e`; v132 đã pin);
  `.next` chính là delivery build này. tsc 0, eslint 0, v130 83/83, v131 42/42, v132 46/46.
  tsc 0, build 0, eslint 0, 24 HTML, 23/23 trang `main=1 skip=1` (chỉ `_global-error` builtin không),
  title unique 24/24 + hậu tố ` | QueueLess` (trừ `/` và `_global-error`).

## 1. Baseline (sha256 16 ký tự)
| File | Hash |
|---|---|
| `lib/i18n.tsx` | `6ac75579` (EN=HI=**843**, 15 key EN==HI cố ý, placeholder 106 key/130 site) |
| `app/clinic-2d/Clinic3DClient.tsx` | `46c269f33754ff5c` |
| `app/clinic-2d/Clinic2DClient.tsx` | `aa166b6bc73d6d89` |
| `app/journey/page.tsx` | `2d188aa0e46f3f24` |
| `app/reception/page.tsx` | `871b0e1b8480624a` |
| `app/reception/twin/page.tsx` | `e6b7de1d6f93c5cd` |
| `app/admin/rooms/page.tsx` | `e224bb431ab75943` |
| `app/admin/RoomShifts.tsx` | `ad5f9faf5fcfd833` |
| `app/doctor/room/page.tsx` | `004176b1d0518111` |
| `app/opds/page.tsx` | `1c8d148432ecd7e2` |
| `lib/format.ts` | `e59ed22178473a31` (Intl formatter cache, 81.3µs → 1.6µs/call) |
| `components/LanguageSwitcher.tsx` | `4873da8f6deb3a91` |
| `app/admin/page.tsx` | (xem báo cáo V87) |
| `app/opds/page.tsx` | (xem báo cáo V87) |
| `app/hospital/page.tsx` | (xem báo cáo V87) |
| `app/privacy/page.tsx` | (xem báo cáo V87) |
| `app/layout.tsx` | (xem báo cáo V87) |

## 2. Test như người dùng thật (CÓ browser) — công thức
- venv có fastapi/uvicorn/playwright + chromium: `/home/vuduytien/.jcode/scratch/usertest/venv`
  (`./venv/bin/python`, `./venv/bin/python -m playwright install chromium` nếu thiếu).
- DB **copy** (không ghi repo DB): `cp backend/queueless.db $USERTEST/queueless_test.db`.
- Backend: `cd backend && APP_ENV=development DATABASE_URL=sqlite:////…/queueless_test.db \
  AUTH_SECRET=dev-secret-for-user-testing-1234567890 OTP_DEBUG=true \
  FRONTEND_ORIGINS=http://127.0.0.1:3000,http://localhost:3000 \
  $USERTEST/venv/bin/python -m uvicorn main:app --host 127.0.0.1 --port 8010 &`
  (`OTP_DEBUG=true` → response `/auth/request-otp` có `dev_code`; cổng 8000 của máy bị container Docker chiếm).
- Frontend test: `NEXT_PUBLIC_API_URL=http://127.0.0.1:8010 ./node_modules/.bin/next build` rồi
  `NEXT_PUBLIC_API_URL=http://127.0.0.1:8010 ./node_modules/.bin/next start -p 3000 -H 127.0.0.1 &`.
  **Build delivery cuối cùng phải build lại KHÔNG env** (nếu không API URL 8010 bị nhúng vào bundle).
- Tài khoản: `ADM-001/123456`, `HOSP-001/123456`, `DR-101/123456`; OTP patient: xem `dev_code`.
- Kịch bản đã có: `$USERTEST/explore.py`, `flow1..18.py`, `verify77.py`, `verify77m.py`, `overflow.py`
  (ghi text + screenshot vào `$USERTEST/shots/`).

## 3. Chuẩn chất lượng đang áp (mọi lane phải giữ)
- A11y: `<SkipLink />` là phần tử focusable đầu tiên, đúng 1 `<main id="main">`, heading không nhảy cấp,
  `type="button"` cho nút không submit, `htmlFor`/`id` khớp, `aria-live` chỉ khi cần, vùng chạm ≥44px.
- Palette: chỉ dùng token (`text-ink`, `text-ink-subtle` 4.76:1, `text-ink-muted`, `bg-primary`…);
  cấm `text-slate-400` (2.63:1), `bg-emerald-600 text-white` (3.65:1); contrast text ≥4.5, non-text ≥3.
- i18n: mọi chuỗi hiển thị qua `t("…")`; khoá phải có EN+HI; placeholder EN==HI==vars; KHÔNG tự thêm key
  (`lib/i18n.tsx` là của coordinator). 1090 site `t()` hiện resolve 100%.
- Metadata: mỗi route có layout server metadata riêng (title/canonical/og), robots disallow 9 mục.
- Mobile: `document.documentElement.scrollWidth === clientWidth` ở 390px cho cả EN và HI.
- Content guard: 0 `[PERSON_NAME]`/`[HOSPITAL_NAME]`.

## 4. Swarm rule cũ (bắt buộc khi gọi lane)
- File-separated ownership, lane không chạm file lane khác; lane KHÔNG build/commit/push/xoá `.next`.
- Mỗi fix phải có **control âm** (mutation → gate FAIL exit 1 → khôi phục + sha khớp).
- Báo cáo bằng số: lệnh, exit code, số trước/sau, sha256. Không `.bak/.orig`.
- Giao tiếp tiếng Việt. Scratch mỗi lane: `$JCODE_SCRATCH_DIR/<tên>`.
- Lane bị lỗi provider (`stream interrupted`) → coordinator kiểm `git status` + `tsc`, tự chạy lại gate,
  viết report thay lane (đã xảy ra 2 lần: ops-77, pages-77b).
- Gate nền của coordinator: `/home/vuduytien/.jcode/scratch/uifound111/{v130_metadata,v131_robots,v132_build_audit}.cjs`
  (v132 pin BUILD_ID — nhớ cập nhật khi build mới), `/home/vuduytien/.jcode/scratch/v74_consistency_audit.cjs`
  (chạy từ `frontend/`), `/home/vuduytien/.jcode/scratch/pages76/checks_v77.mjs`,
  `/home/vuduytien/.jcode/scratch/uiops76/v76_gate.cjs`, `/home/vuduytien/.jcode/scratch/newroutes/v9_hidden_check.mjs`.

## 5. Đã xong tới vòng 77 (đừng làm lại)
- i18n đủ 837 key cho 5 route khôi phục (P1 72 + P2 91 + P3 6) + 186 site `t()`; P3 map enum qua
  `ROOM_STATUS_KEYS` / `VISIT_STATUS_KEYS` / `PRIORITY_KEYS`.
- Round 76: 8 lỗi 3D + 8 lỗi 2D + 14 newroutes + 14 ops + 14 pages (xem report `*_VONG7[67]_REPORT.md`).
- Round 77 (test browser thật): `/opds` mobile overflow, Complete guard khi pending step, reception auto filter,
  journey badge completed, LanguageSwitcher 7 staff console, privacy `lang="en"`, `/queue/active`, `name` attrs.
- 3D: `THREE.Clock` warning từ nội bộ `@react-three/fiber` 9.8.2 (three 0.186) — không phải code mình;
  `ReadPixels` warning chỉ do Chromium headless chụp ảnh.

## 6. Việc còn mở / gợi ý vòng sau
- Round 78 (đã xong, xem §41): Call Now guard, cancel confirm copy, `/opds` 320px card overflow, network error copy
  (`common.errorTimeout` thêm → dict 838), commit `ffc263b`.
- Còn gợi ý chưa làm: transfer giữa 2 phòng qua "Move here" (UI flow), chậm mạng (route delay), keyboard-only sâu
  cho clinic 2D/3D, copy "Signal: stale (…)" ở `/reception/twin`, `age` âm ở form reception (HTML min?), đăng xuất
  giữa phiên khi polling đang chạy.
- Đã xong phase 2 (§42): transfer 2 phòng, mạng chậm, keyboard 2D/3D, age âm, sign out khi polling, backend down;
  sửa `/hospital` tràn 320/360 và bỏ nốt `window.confirm` (0 còn lại), dict 841 (hash `1e38e4e6`), commit `407113b`.
- Đã xong phase 3 (§43): tên dài không tràn `/reception` 390 + `/journey` 390/1280 (+twin phòng thủ),
  twin signal age theo phút (`twin.signalAgoMin`), `/admin` 'Flow data unavailable' (`admin.flowUnavailable`), dict 843.
- Đã test thêm (§44): `/queue/<id>` với tên 100 ký tự không khoảng trắng → OK ở 390/1280. Cây track sạch, server đã dừng.
- Phiên 2026-12-20 (§45): dịch tên khoa ở `/doctor`, `/hospital`, `/admin` qua `DEPARTMENT_KEYS` (locale hi),
  cập nhật `CLAUDE.md` (Next 16, quality bar, lệnh local). `/check-token` disabled <10 số, empty-state dental OK.
- Đã xong (§46): test CRUD hospital (tạo khoa/bác sĩ OK), toggle availability, prefers-reduced-motion 3D/2D,
  perf tham chiếu (FCP/LCP 60–192ms headless local); sửa **focus trap** cho dialog Edit doctor (`9c19e60`).
- Còn gợi ý: test đường 'Use suggestion' khi có phòng eligible, đo perf trên mạng thật/CDP throttling,
  rà a11y cho các panel inline khác (Add department/Add doctor/OPD hours) về focus sau khi mở/đóng.
- Bài học: dùng `git status --short | grep '^??'` để bắt file nguồn mới (PrivacyContent.tsx đã bị bỏ sót 1 vòng);
  đừng viết inline python chứa chuỗi 'uvicorn main:app' rồi ps|grep (tự giết shell) — dùng `$USERTEST/stop*.py`;
  build có thể ENOMEM → `NODE_OPTIONS=--max-old-space-size=1536` + tắt server test trước khi build;
  đừng dùng `pkill -f "next start -p 3000"` (tự giết shell) — dùng `$USERTEST/stopsrv.py`.

- Phiên 2026-12-20 (§47, vòng 82): test ẩn XSS/localStorage hỏng/500/print; sửa **mất focus khi đóng panel
  "+ Add department"** (`/hospital`, useCallback ref + effect theo transition) và **inline-confirm 3 console**
  (`/reception` cancel, `/hospital` deactivate, `/doctor` skip/complete): focus nút an toàn khi mở, Escape đóng +
  trả focus, xác nhận xong focus banner/trigger. Gates: deep25c 16/16, deep26b 9/9, deep27 12/12, deep29 24/24
  (baseline 11 FAIL EXIT 1), deep30 10/10. Delivery build `ThVAEU1kEzm2yZwUYmIUa`, v130 83/83, v131 42/42,
  v132 46/46; dict 843 EN=HI (`6ac75579`) không đổi.

- Phiên 2026-12-20 (§48, vòng 83): 3D thật hơn — shadows PCF + AO vertex, tường trắng, sàn màu đậm, SkyDome
  gradient, AA/dpr, furniture/cây cast shadow; home camera fit theo phối cảnh (mobile hết cắt 2 cánh);
  gate `verify3d.py` 20/20. Ảnh `shots3d/v4_canvas_{desk,mob}.png`. Delivery build `esh3h8Ck6EVNzTotPIyeD`,
  v130 83/83, v131 42/42, v132 46/46; i18n không đổi (`6ac75579`).

- Phiên 2026-12-20 (§49, swarm round 1, vòng 84): 2 lane swarm (scene-83/ui-83) — sửa walk WASD/QE chết dưới
  frameloop demand (controls.ts requestRender), login không retry được sau lỗi (`submitInFlight` reset finally),
  overflow tên dài ở /opds + /doctor (1280/390/320 OK), queue cancel confirm focus/Escape/abort, reception
  refresh(force) sau action. Gates: verify3d 20/20, deep25c 16/16, deep26b 9/9, deep27 12/12, deep29 24/24,
  deep30 10/10, gate_login_retry 4/4, gate_overflow 8/8, gate_queue 13/13, gate_reception 6/6, loop52 19/19.
  Delivery build `5qHPIqpS5vBFZilU9WfdX`, v130 83/83, v131 42/42, v132 46/46; i18n `6ac75579`.

- Phiên 2026-12-20 (§50, swarm round 2, vòng 85): 2D map legend/pill neo đúng map (khỏi 4600px) + status zoom
  ≥6.5px; hospital retry re-runs follow-up + lỗi trong dialog edit; queue huỷ lỗi trả focus trigger; verify focus
  OTP/phone; doctor-room Complete guard tới khi orders tải xong. Gates: layout 38/38, 2d_text 8/8, hospital 16/16,
  queue 6/6, verify 8/8, docguard 11/11; regression verify3d 20/20, deep25c-30, gate_queue 13/13, reception 6/6,
  login 4/4, overflow 8/8, loop52 19/19. Delivery build `D-Mkv1X2Ya_b1jeYtRXJR`, v130 83/83, v131 42/42,
  v132 46/46; i18n `6ac75579`.

- Phiên 2026-12-20 (§51, vòng 86): polish round 3 — `prevListSigRef` chống StrictMode scroll đôi (2D/3D),
  3D live region width + touch walk buttons `bottom-12`; `gate_r2_polish` 9/9, negative control 3 FAIL/9;
  tsc 0; commit `5a385ba`.
- Phiên 2026-12-20 (§52, Impeccable audit read-only): **12/20 (Acceptable)**, P0=0/P1=3/P2=7/P3=5;
  báo cáo `IMPECCABLE_AUDIT_2026-12-20.md`. **TODO còn treo**: sửa lỗi xác nhận trong `clinic-2d/**`
  (chi tiết + ràng buộc gate trong `HANDOFF_NIGHT_2026-12-20.md`). Server test đã dừng.

- Phiên 2026-12-21 (§53, vòng 86): xong TODO clinic-2d/** — bỏ opacity-70 closed rows (contrast 4.76:1),
  2D legend/pill caption bar (occlusion 13→0), hit rect SVG rooms ≥24px (47→0 @320), footer link ≥24px,
  text-[10px]→11px (smallText 30/15→0), picker hint 12px, SVG notes 15 units, footer max-w-[55ch],
  3D reduced-motion parity, h3 16px. Gates: clinic 42/42 (negctl 17 FAIL/42), layout 41/41, 2d_text 8/8,
  polish 9/9, verify3d 20/20, features 32/34 (2 artifact; fullscreen probe 7/7). Detector: undersized/low-contrast/
  occlusion/line-length = 0; residual tiny-text 3 SVG annotations. Delivery build `fYr8HeQp6igj6ICWU3eIE`,
  v130 83/83, v131 42/42, v132 46/46; i18n `6ac75579`. Server dừng; báo cáo `CLINIC2D_AUDIT_FIXES_V86_REPORT.md`.

- Phiên 2026-12-21 (§54, vòng 87): xong phần còn lại của Impeccable audit (18 file): contrast admin/hospital +
  Recharts legend; chart title/desc/aria-label + Pie rootTabIndex=-1; touch target ≥24px toàn bộ (hospital 33 nút,
  header/footer/public links, checkbox rooms 24px); text-[10px]/[0.625rem]→11px; privacy prose max-w-[48ch];
  bỏ pulse/ping dots; bỏ Geist_Mono (1 font preload); opds nested cards 24→0 + bỏ dark-glow.
  `audit_ui`: under24 161→0, smallText 700→27 (SVG micro-glyph), contrast 14→0, names 8→0.
  `gate_audit_batch_v87` 97/97 (negctl 25 FAIL/97). Regression deep25c-30 + queue/reception/login/overflow EXIT 0.
  Delivery build `nRVZtGbzoOjgOqlZKZ7US`, v130 83/83, v131 42/42, v132 46/46; tsc 0, eslint 0; i18n `6ac75579`.

- Phiên 2026-12-21 (§55, swarm round 4 / vòng 88): spawn 3 lane old-rule (scene/public/staff-88) → cả 3 failed
  provider, coordinator takeover. HI sweep 32 route×vp sạch. Fix typography/map: THANG 9.5→11, Long wait
  badge 11px + pill 64×16, bỏ numeral 6px "30" trang trí, h2 clinic 24px (flat hierarchy 0), `p { text-wrap: pretty }`
  (straggler 0). `gate_v88_polish` 8/8 (negctl 5 FAIL/8); audit_ui smallText 27→6 (chỉ 2 dòng tên P503);
  gate_audit_batch 97/97; clinic 42/42, layout 41/41, 2d_text 8/8, polish 9/9, verify3d 20/20.
  Delivery build `oQuC9wt1MRs0XUuWLeL3B`, v130 83/83, v131 42/42, v132 46/46; tsc 0, eslint 0; i18n `6ac75579`.
  Report: `SWARM_ROUND4_VONG88_REPORT.md`.

- Phiên 2026-12-21 (§56, takeover QA v89): phát hiện + sửa 2 lỗi `/verify` (triple-click gửi 3 request OTP do state race;
  OTP sai focus rơi BODY) — commit `6ba849e`; gate mới `gate_v88_verify_races` trước 2 FAIL/5 → sau 5/5;
  `gate_r2_verify_focus` 8/8, `gate_audit_batch_v87` 97/97, `gate_v88_polish` 8/8; tsc/eslint 0.
  Delivery build `sg5TvLeXTPegI-FLq-AnZ`, v130 83/83, v131 42/42, v132 46/46; i18n `6ac75579`; server dừng.
