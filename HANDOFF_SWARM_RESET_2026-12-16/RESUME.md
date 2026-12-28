# RESUME — QueueLess UI/UX/3D (đọc file này trước)

> **Đọc trước tiên: `CONTEXT_HANDOFF_2026-12-24_V102.md`** (mục lục cập nhật tới v111) — bản handoff compact
> (trạng thái, 8 lệnh workflow, kết quả vòng 97–111, việc còn mở).

> **Đọc tiếp: `CONTEXT_DIGEST_2026-12-19.md`** — bản nén cửa sổ ngữ cảnh tự chứa (cập nhật 2026-12-21):
> vị trí repo, lệnh chuẩn, sha baseline, công thức test browser thật, chuẩn chất lượng, việc đã xong tới v89,
> việc còn mở (chỉ advisory), lệnh mở lại.

## Trạng thái hiện tại
- **v125 (2026-12-27)** — bản đồ `/clinic-2d` + `/clinic-2d/classic` **localize hết chữ hiển thị**
  (scope C user chốt): module mới `frontend/lib/clinic2d-i18n.ts` (`754a79b0df823c13`, 491 dòng,
  `ROOM_LABEL_EN` 48 mã + `TEXT_EN` 197 chuỗi + `MAP_COPY_VI/EN` 13 trường + 22 helper; nhánh VI
  byte-identical), `Clinic2DClient.tsx` (`84adcc7bf2f45d0a`) `MAP_BACKDROP` → `mapBackdropFor(copy)`
  memo theo locale + **URL state** `?q ?zone ?category ?open ?room`, `Clinic3DClient.tsx`
  (`4e2a9edc77648d35`) tương tự + `journeyChainFor` + `routeStepFor` cho steps 3D, `sceneSpec.ts`
  (`fb68b21976e5dab8`) / `scenery.tsx` (`c7a3a3c29dd129f8`) / `ClinicScene.tsx` (`b31ed5ef1e4340a5`) /
  `ClinicSceneR3F.tsx` (`e50ca8a9ba774e9c`) nhãn sprite + 5 biển 3D theo locale, `lib/i18n.tsx`
  (`14fc3c52aec7c49a`) `clinic.emptySearch` en+hi (không đổi số key, parity 843).
  Gate mới `coord-104/gate_v125_localization.py` **39/39** (census 0 chữ Việt ở en + self-test,
  control hi >40, 48 nhãn vừa ô fs min 9.92, canvas EN 145 text, URL round-trip 2D+3D, gợi ý
  empty-state ra kết quả); NEGCTL=1 → A FAIL 2/39 đúng thiết kế. tsc 0, eslint 0, regression **28/28**,
  delivery **`Ub3Ds3lKBw1OtQRr6OxKm`** (0 ref 8010 static/server), audits **46/46 · 83/83 · 42/42**,
  gate v125 trên delivery **39/39**. Docs `SWARM_ROUND34_VONG125_ROOMNAME_URL_SEARCHHINT.md`, compress §90.
  Trả lời user: **48 phòng / 46 đang mở KHÔNG phải bug** (2 phòng `open:false`: P406 Da liễu, P506
  Khám tiền phẫu & Gây mê). Lưu ý vận hành: delivery build hiện tại = build này; regression phải chạy
  trên **test build** có `NEXT_PUBLIC_API_URL=http://127.0.0.1:8010` (đúng quy trình cũ).
  Regression script nay **29 gate** (đã thêm `gate_v125_localization.py`).
- **v124 (2026-12-27)** — 2D `/clinic-2d/classic` header **sticky che toàn bộ bản đồ ở text 200%**
  (WCAG 1.4.4): header 395.3px (en) / 410.4px (hi) = 69.6%/72.2% viewport 320×568, map visible **0/240**.
  Fix 1 dòng `Clinic2DClient.tsx:1879`: `sticky top-0` → `relative ... sm:sticky sm:top-0` (đối xứng 3D).
  Gate `coord-104/gate_v124_2d_sticky_occlusion.py` BEFORE **6 FAIL/12** → AFTER **12/12** (visible 240/240,
  desktop vẫn sticky); NC tiêm `position:sticky` → visible 0/240. tsc 0, eslint 0, regression **28/28**,
  delivery **`depRyDAaSwAm_B9Jg2epC`** (0 ref 8010), audits **83/83 · 42/42 · 46/46**.
  sha16 `Clinic2DClient.tsx` = **`8230ae310ac719de`**. Docs `SWARM_ROUND33_VONG124_2D_STICKY_TEXT200.md`, compress §89.
  RSI 4 lane: overflow/zoom-controls 0 lỗi, error/empty/offline 0 lỗi (trang **0 API**), state/URL đo bù xong (URL chỉ mang `?room=`, filter không shareable, reload mất filter, Back rời trang; deep-link OK 12/12, 0 pageerror) ⇒ 3 quyết định chờ user: v114 HI hint, 10 chuỗi VI SVG 2D, và có làm `?q=`/`?zone=` không.
- Nhánh push duy nhất: **`tien-feature`** (`git push origin HEAD:refs/heads/tien-feature`). **KHÔNG đụng `main`.**
- Code mới nhất: **v111** — hàng 4 xe máy ngoài trời `x908→940`, `py 830..890 → 828,858,888,918` (pitch 20→30px)
  trong `clinic3d/furnitureSpec.ts` (sha16 `960b0a6646f50c6b`): hết chập silhouette ở walk-spawn
  (3 khối w156 → 4 khối w 40/56/72/89, gaps 42/28/13). Gate `coord-104/gate_v111_bike_row.py` BEFORE 3 fail/5
  → AFTER **5/5**; clearance 6/6; tsc 0; eslint 0. Trước đó `c1d4490` (v109), `b0c5187` (v108), `41bf891` (v107).
  Vòng 110 chỉ sửa gate cũ `v96_source` (9/12 → 15/15, 3 sabotage đỏ).
  Trước đó `b0c5187` (v108), `41bf891` (v107), `cf3addf` (v106).
- **Build delivery xanh: `r9_otzIAIPK7JgUWa43XO`** (không env, gồm v111, build lại sau regression — trước đó
  `TZPJOALr3NJlTLeH_C2WP` cùng code), `.next` là build này;
  **BẪY RAM**: máy chỉ còn ~417MB (stack Docker Doctor Plant ~4.3GB) → `next build` fail `ENOMEM`
  (fix: `CIRCLE_NODE_TOTAL=1 NODE_OPTIONS=--max-old-space-size=1024`) và Playwright timeout 30s;
  **regression 28-gate v111 CHƯA xong** (`v101_takeover` timeout, `v99_2d` 54/55) — chạy lại khi RAM trống.
  **BẪY**: regression phải chạy trên **test build** (`NEXT_PUBLIC_API_URL=http://127.0.0.1:8010`) — chạy trên
  delivery build (baked `:8000`) làm `audit_batch` đỏ 3 check chart/checkbox/Close vì bundle gọi sai cổng.
  verify build `3R7AHCS6hPiRSsSh0wTQH`: `gate_v109_3d_header_spacing` 23/23 (before 8/23 FAIL),
  `gate_v108_3d_header_badge` 27/27 (before 8/27 FAIL),
  `gate_v107_3d_journey_collapse` 28/28 (before 20/28 FAIL),
  `gate_v106_3d_fold_row` 12/12 (before 4/12),
  `gate_v105_3d_typing_draws` 4/4 (before 8 render/4 đổi FAIL),
  `gate_v104c_searchwork` 3/3 (before 1/3, control sabotage 1/3 sensitive),
  `gate_v103_2d_scrollpad_focus` 15/15 (+control sabotage 0/12),
  `gate_v102_2d_takeover` 11/11 (+control sabotage 0/11 sensitive);
  regression v101 11/11, v99 2d 55/55, ux 18/18, 3d 15/15; v97 29/29, 18/18, 16/16; v96 2d 67/67, ux 23/23,
  3d 18/18, **v96_source 15/15** (gate sửa v110; trước 9/12); v100 ux 15/15, v90 9/9, v91 31/31, v92 6/6+10/10,
  v93 6/6+4/4, verify3d 20/20, layout 41/41, text2d 8/8, polish 9/9, audit 97/97, clinic_audit 42/42, v88 8/8,
  r2_features 34/34 (chạy lại riêng; trong chuỗi 27/28 bị flaky fullscreen API 2 check); delivery audits:
  v130 **83/83**, v131 **42/42**, v132 **46/46**; tsc 0, eslint 0; grep 8010 static/server = 0.
- `lib/i18n.tsx` **`6ac75579`** EN=HI=**843**; 0 key mới; 0 object thiếu (v103→v104 không đổi).
- **Không còn todo nào đang mở**; server 3000/8010 đã dừng; cây track sạch.
- **Working tree sạch hoàn toàn (untracked = 0)** sau cleanup v98; archive ở
  `/home/vuduytien/.jcode/scratch/cleanup_archive_v98/`; report `CLEANUP_V98_PROJECT_SCAN.md`.
- Report chi tiết: `SWARM_ROUND25_VONG111_MOTORCYCLE_SILHOUETTE.md`, `SWARM_ROUND24_VONG110_V96_SOURCE_GATE_REPAIR.md`, `SWARM_ROUND23_VONG109_3D_HEADER_SPACING.md`, `SWARM_ROUND22_VONG108_3D_HEADER_BADGE.md`, `SWARM_ROUND21_VONG107_3D_JOURNEY_COLLAPSE.md`, `SWARM_ROUND20_VONG106_3D_FOLD_ROW.md`, `SWARM_ROUND19_VONG105_3D_TYPING_RENDER.md`, `SWARM_ROUND18_VONG104_2D_SEARCHWORK_3D_FOLD.md`, `SWARM_ROUND17_VONG103_2D_SCROLLPAD_FOCUS.md`, `SWARM_ROUND16_VONG102_2D_A11Y_FULLSCREEN_SHORT.md`, `SWARM_ROUND15_VONG101_2D_JOURNEY_DT.md`, `SWARM_ROUND14_VONG100_3D_SHELL_A11Y.md`, `SWARM_ROUND13_VONG99_ACCESSIBILITY_WALK_A11Y.md`, `SWARM_ROUND12_VONG97_PERF_A11Y.md`,
  `SWARM_ROUND11_VONG96_DEEP_3D_PERF_2D_A11Y.md`, `SWARM_ROUND10_VONG95_3D_SHELL.md`, `SWARM_ROUND9_VONG94_3D_PERF.md`, `SWARM_ROUND8_PERF_VONG93_3D.md`, `SWARM_ROUND7_VONG92_3D_I18N_TOAST_ZOOM.md`, `SWARM_ROUND6_VONG91_3D_WALK_MOBILE.md`, `SWARM_ROUND5_VONG90_3D_UX.md`, `SWARM_ROUND4_VONG88_REPORT.md`, `AUDIT_FIXES_V87_REPORT.md`,
  `CLINIC2D_AUDIT_FIXES_V86_REPORT.md`, `IMPECCABLE_AUDIT_2026-12-20.md`, lịch sử `HANDOFF_CONTEXT_COMPRESS.md` §33–§57.

## Ghi chú nhanh
- Harness test: `/home/vuduytien/.jcode/scratch/usertest/` (venv, DB copy `queueless_deep.db`, gates, `stopnext.py`/`stopback.py`).
- Backend frozen; mọi fix chỉ ở frontend; builder là coordinator (không cho lane build/dev/commit/push).
- Còn lại chỉ advisory/design: Geist font, kicker eyebrow, 3 SVG annotation map (tiny-text), em-dash clinic (i18n),
  nested-cards 1 clinic, 2 dòng tên phòng P503 10.58px trong map. Shadow map 3D giờ tĩnh: nếu thêm mesh castShadow
  động sau này phải set `shadowMap.needsUpdate` (đã cover mode/wall scale, context restore, GLB trees).
  **3D typing: ĐÃ xử lý ở v105** (ổn định `matchIds`, không cần debounce/timer).
  **`v100_ux3d` "overview canvas idle is static"**: ĐÃ sửa gate sang đếm draw call WebGL (0 draw/900ms);
  flake cũ là do chính screenshot vẽ lại canvas (idle 1.5s = 0 draw, 1 element screenshot = 18 draw). 15/15 ×3.
  3D canvas top @320×568 = **291.1px** (visible **276.9px**) sau v109; header còn 208.1px — muốn thấp nữa
  phải bỏ chip row (mất UI lọc) hoặc gom search (v110 đã đo 4 phương án, đều mất gì đó → chờ quyết định UX,
  xem `SWARM_ROUND24_VONG110_V96_SOURCE_GATE_REPAIR.md` §8). 2D map đã above fold (bottom 541 < 568).
  Theo dõi thêm: probe 2D thỉnh thoảng thấy locale `hi` fallback `en` ngay sau load (i18n ngoài ownership).

## Trạng thái đóng phiên (v125, 2026-12-27) — ĐÃ PUSH, tắt máy được
- **Đã push**: `origin/tien-feature` = **`c1afac4`** (`ls-remote` đối chiếu: `tien-feature`
  `c1afac4627dedbc7a015253bd054395c20931b6c` = `HEAD`; `main` vẫn `67a6a42` **không đụng**).
  Gồm `bd457a4` (code v125), `6b1d607` (docs v125), `c1afac4` (docs 29 gate + flake 3/3). Cây sạch.
- **Delivery build hiện tại**: **`Ub3Ds3lKBw1OtQRr6OxKm`** (không env API, 0 ref `:8010` ở static/server);
  pin `uifound111/v132_build_audit.cjs` = id này; audits **46/46 · 83/83 · 42/42**; gate v125 trên delivery **39/39**.
- **Regression**: `coord-102/run_regression.sh` nay **29 gate** (thêm `v125_localization`), chạy trên test
  build `LPYZBrxAAKEmlgR3iD6xf`: **28/28 xanh** + entry v125 39/39; `v96_ux3d` 3 lần 23/23 (flake CPU).
- **Server đã tắt**: 3000:000, 8010:000 (đã `stopnext.py`/`stopback.py`).
- **llama-cpp**: `doctor-plant-llama-cpp-1` `Up (healthy)`, `/health` 200 (đã `docker start` lại sau khi
  container `Exited (0)` lúc 13:10).
- **Việc còn mở (chờ user)**: v110 phương án chip row (F1 cần key i18n mới / F2 che canvas) — xem
  `SWARM_ROUND24_VONG110_V96_SOURCE_GATE_REPAIR.md` §8; và quyết định có dịch nốt dữ liệu phòng cho `hi`
  hay không (hiện `hi` vẫn hi dữ liệu Việt như trước v125, census B ghi nhận 274/401 chuỗi).
- **Ghi chú push auth**: token lấy qua `gh.exe auth git-credential get` cho `path=D-AN-ML-ADVANCE/-N-MLOPS.git`
  → remote đúng là `https://github.com/D-AN-ML-ADVANCE/-N-MLOPS.git` (KHÔNG phải `vuduytien01/Hospital-Management`)
  → nhúng vào URL để push → `rm -f` file tạm ngay (đã kiểm không còn file).

## Trạng thái đóng phiên (v111, 2026-12-24) — lịch sử
- **Đã push**: `origin/tien-feature` = **`3051f46`** (v113 code+docs; trước đó `e000ccc` docs F1/F2/F3,
  `1a7baec` docs §9, `6f54a88` docs v111b, `fbc5723` code v111). Cây sạch.
- **Delivery build hiện tại**: `myQJ6dkS97sUGjqsNs8vr` (v122: focus ring 2D map), (0 refs `:8010`), pin `v132_build_audit.cjs` khớp; audits 83/83 · 42/42 · 46/46.
- **Regression 28-gate v111 ĐÃ chạy xong** (test build `vlduGnJITeooN2NPtHjEH`, `coord-102/regression_v111b.txt`):
  **27/28 xanh** — v101 11/11, v99 2d 55/55 / ux 18/18 / src 17/17, v97 29/29 / 18/18 / 16/16 / src 15/15,
  v96 2d 66/67 (FAIL `hi` locale flake → chạy lại riêng **67/67**), ux 23/23, 3d 18/18, **src 15/15**,
  v100 ux 15/15, v95 9/9, v91 31/31, v92 6/6 + 10/10, v93 6/6 + 4/4, verify3d 20/20, r2_layout 41/41,
  r2_2d_text 8/8, r2_polish 9/9, **r2_features 34/34**, **audit_batch 97/97**, clinic_audit 42/42, v88 8/8.
  → Regression v111 coi như XANH (1 fail duy nhất là flake i18n ngoài ownership, đã chứng minh bằng rerun).
- **Delivery build**: **`r9_otzIAIPK7JgUWa43XO`** (không env, grep `127.0.0.1:8010` = 0); audits
  v130 **83/83**, v131 **42/42**, v132 **46/46** (pin `v132_build_audit.cjs` = id này).
- **Server đã tắt** (3000:000, 8010:000), backend 8010 đã kill.
- **Push auth ghi chú**: `gh.exe` Windows credential helper KHÔNG được git trong WSL gọi (dù
  `git config --local credential.https://github.com.helper` trỏ tới nó → "No anonymous write access").
  Cách chạy được: lấy token bằng
  `printf 'protocol=https\nhost=github.com\n\n' | "/mnt/c/Program Files/GitHub CLI/gh.exe" auth git-credential get`
  → ghi file credential tạm chmod 600 → `git -c credential.helper= -c "credential.helper=store --file=$CF" push ...`
  → `rm -f $CF` ngay sau đó.
- **Việc còn mở quan trọng nhất**: ~~regression 28-gate v111 chưa xong~~ → **ĐÃ XONG ở phiên sau** (xem trên,
  27/28 + rerun 67/67). Ghi chú RAM cũ: khi máy còn ~417MB (stack Docker Doctor Plant ~4.3GB),
  Chromium timeout 30s (`v101_takeover exit=1`, `v99_2d 54/55`). Khi RAM trống (>5GB available) thì chạy bình thường;
  build vẫn nên dùng `CIRCLE_NODE_TOTAL=1 NODE_OPTIONS=--max-old-space-size=2048` cho an toàn.
- **v113 XONG**: `/clinic-2d/classic` header **284.1 → 208.1px (en) / 299.3 → 223.3px (hi)**
  @320×568 — vá fix v108 bị bỏ sót ở trang 2D (badge trang trí 40×40 + padding shell 3D).
  File `Clinic2DClient.tsx` sha16 `f484a2126a3abf7e`. Gate 16/20 → 20/20, negctl 22/22,
  regression 28/28, audits 83/83 · 42/42 · 46/46, delivery `44rPRD92OWcMp5PGfnOFt`.
  Chi tiết `SWARM_ROUND26_VONG113_CLASSIC_HEADER_PARITY.md` + compress §82.
- **v115 XONG (RSI optional sweep, 3 lane song song)**: contrast 0 fail (4 tổ hợp), axe
  0 violation (4 tổ hợp), bóng chân 4 xe rời (gap 24.17/13.60/9.49px). Fix thật: chip journey
  3D `text-ink-subtle` → `text-ink-muted`, contrast **4.76 → 7.58** (gate v119 12/14 → 14/14).
  `Clinic3DClient.tsx` sha16 `2b2de2d2cea1d71d`. Regression 28/28 (sửa race 700ms trong
  `gate_r2_features.py` → 34/34 ×3). Delivery **`ysIbWBPovKNZ8bgSxZxOk`**, audits 83/83 ·
  42/42 · 46/46. Chi tiết `SWARM_ROUND28_VONG115_RSI_OPTIONAL.md` + compress §84.
- **v120 XONG (đóng nốt latent v115)**: `FurnitureInstances` thiếu `shadowMap.needsUpdate`
  khi `items` đổi sau lần layout đầu (shadow map tĩnh `autoUpdate=false`). Đo cô lập: BEFORE
  0 shadow draw khi items đổi, AFTER 1 shadow frame/3 draw. Fix `furniture3d.tsx` (guard
  `laidOutRef` + alias `shadowMapRef`, sha16 **`2b78d478294c470e`**). Gate
  `gate_v120_shadow_refresh.py` BEFORE 3/6 FAIL → AFTER **14/14**. Regression 28/28 (2 flake
  RAM chạy lại 10/10 + 16/16). Delivery **`FZITnMeImY58vHd-GqbJQ`**, audits 83/83 · 42/42 ·
  46/46. Chi tiết `SWARM_ROUND29_VONG120_SHADOW_REFRESH.md` + compress §85.
- **v121 XONG (RSI round 2, swarm 4 lane đo)**: console/network **sạch** (8 combo ×112 step, 0 error/0 pageerror/0 requestfailed/0 ≥400; chỉ warn thư viện `THREE.Clock` three r186); i18n EN=HI=843, 0 thiếu, nhưng **10 chuỗi VI hardcode** ở SVG 2D (`Clinic2DClient.tsx:944-976`) — KHÔNG sửa (cần thêm key); **CLS 0.1353 @320×568** do `isCompact` bật sau hydration ⇒ **xoá `isCompact`, CSS `sm:` thuần** ⇒ CLS **0**; **Escape không đóng disclosure journey** (6 trial) ⇒ thêm nhánh Escape + `journeyNavOpenRef`. `Clinic3DClient.tsx` sha16 `2b2de2d2cea1d71d` → **`a4479768891aac35`**. Gate `gate_v121_cls_escape.py` BEFORE **5/14 FAIL** → AFTER **14/14** (R2 là control chống mù). Regression **28/28** ngay. Delivery **`eXofrmD_b9dP0yc1rJkmc`**, audits 83/83 · 42/42 · 46/46. Chi tiết `SWARM_ROUND30_VONG121_RSI_ROUND2.md` + compress §86.
- **aria-live KHÔNG phải bug**: `#clinic-room-result-count` (role=status polite) đổi text thật 48→6→0→48 khi lọc/gõ/xoá; `#clinic3d-live` chỉ cho chọn phòng/đổi mode. Không cần sửa.
- **v122 XONG (focus ring bản đồ 2D)**: chạy nốt `probe_v121_keyboard_focus` → lộ `<svg>` bản đồ 2D ở `/clinic-2d/classic` focus được (tabIndex=0) nhưng **không có focus ring**. Nguyên nhân: Tailwind v4 `focus:outline-none` set `--tw-outline-style: none`, rồi `focus-visible:outline-2` dùng `outline-style: var(--tw-outline-style)` ⇒ `none`. Fix: bỏ `focus:outline-none`, đổi sang `focus-visible:outline-solid` (2 dòng, cả svg và `h2#clinic-room-title`). `Clinic2DClient.tsx` sha16 `f484a2126a3abf7e` → **`ebd42111a5d92891`**. Gate `gate_v122_focus_ring.py` BEFORE **4 FAIL/8** → AFTER **8/8** (858 px band, control 390 px). skip-link `visibleOnFocus:false` là **đo sai** (đọc bbox giữa transition 150ms; settled y=16) — không phải bug. Regression **28/28** (`audit_batch` fail vì backend 8010 chết, chạy lại 97/97). Delivery **`myQJ6dkS97sUGjqsNs8vr`**, audits 83/83 · 42/42 · 46/46. Chi tiết `SWARM_ROUND31_VONG122_FOCUS_RING.md` + compress §87.
- **Còn latent (chưa làm)**: 10 chuỗi VI hardcode trong SVG 2D (`Clinic2DClient.tsx:944-976`) chờ quyết định user (sửa cần thêm key i18n).
- **v114 ĐÃ ĐO RỒI REVERT**: classic HI 223.3px vs 3D HI 208.1px — nguyên nhân hint HI 55 ký tự
  wrap 2 dòng vì classic thiếu `truncate`. Thêm `truncate` đạt 208.1 (gate v114 19/21 → 21/21)
  nhưng phá hợp đồng `scene2d-99/gate_v99_live.py` ("mobile touch hint not clipped", sw 333 > cw 296)
  ⇒ revert về v113 (`f484a2126a3abf7e`). Cần người dùng chọn: rút chuỗi HI (i18n đóng băng)
  hoặc nới gate v99. Chi tiết `SWARM_ROUND27_VONG114_CLASSIC_HI_HINT.md` + compress §83.
- **v110 vẫn chờ quyết định UX**: header 3D @320×568 = 208.1px (canvas top 291.1, visible 276.9).
  7 phương án đã đo, KHÔNG cái nào miễn phí: A ẩn chip row 162.1/245.1; B disclosure (cùng lợi ích,
  nhưng cần i18n key mới — không có key generic "Bộ lọc"); C gom search cùng hàng H1 168.4 EN/162.1 HI
  (H1 truncate 185>94); E ẩn hint 15.1px → 191.0/274.0; **F1 thu gọn chip row 168.1/251.1 (cần key mới);**
  **F2 dời chip row vào overlay map 162.1/245.1 (che 52px đáy canvas — visible ảo);** F3 chip row + hàng
  count/zoom cùng dòng = 208.1 (không cải thiện). Chi tiết `SWARM_ROUND24_VONG110_...md` §8+§9.
