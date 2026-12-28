# HANDOFF NGỦ — 2026-12-20 đêm (audit Impeccable + clinic polish, nhánh `tien-feature`)

> **CẬP NHẬT 2026-12-21 (sau khi ngủ dậy):** TODO mục 2 dưới đây **ĐÃ XONG** trong commit `e53d3fe`
> (nhánh `tien-feature`, delivery build `fYr8HeQp6igj6ICWU3eIE`, v130 83/83 · v131 42/42 · v132 46/46,
> tsc/eslint 0, server test đã dừng). Chi tiết bằng chứng + phần còn mở:
> `CLINIC2D_AUDIT_FIXES_V86_REPORT.md`. Phần 2 bên dưới giữ làm lịch sử.

Mở lại: `cd /mnt/d/Hospital-Management-main/Hospital-Management-main && git status --short && git log --oneline -2`
Nhánh: `tien-feature`. Commit mới nhất: **`5a385ba`** (polish round 3). Trước đó: `fb88c27` (swarm round 2).
Server test 3000/8010: **đã dừng** (`stopnext.py`/`stopback.py`; curl 3000/8010 = 000).

## 0. Trạng thái build (QUAN TRỌNG)
- `.next/BUILD_ID` hiện tại = **`BIpTESI5wOZIeJPGEMUXW`** — đây là **test build** dựng với
  `NEXT_PUBLIC_API_URL=http://127.0.0.1:8010` (bị nhúng vào bundle) và **đã gồm** thay đổi `5a385ba`.
- Delivery build gần nhất (không env) là `D-Mkv1X2Ya_b1jeYtRXJR` dựng từ `fb88c27` → **cũ hơn `5a385ba`**.
- Việc phải làm sau khi sửa clinic-2d: build lại delivery **KHÔNG** đặt `NEXT_PUBLIC_API_URL`, cập nhật
  `BUILD_ID` trong `v132_build_audit.cjs`, chạy lại v130/v131/v132, tsc 0, eslint 0.

## 1. ĐÃ XONG (có trên git, cây sạch)

### 1.1. Impeccable audit (read-only, không sửa code)
- Lệnh: skill `impeccable` → `audit`. Kết quả: **12/20 (Acceptable)** — P0=0, P1=3, P2=7, P3=5.
  - Accessibility 2 · Performance 3 · Theming 2 · Responsive 2 · Implementation Integrity 3 (PASS).
  - 0 tràn ngang 50/50 route×viewport (320/390/1280); 0 pageerror; 1 `<main>`+1 `<h1>` mọi route;
    i18n `6ac75579` EN=HI=843; 0 `window.confirm`.
- Báo cáo đầy đủ: `HANDOFF_SWARM_RESET_2026-12-16/IMPECCABLE_AUDIT_2026-12-20.md`
  (bản gốc skill lưu tại `.impeccable/audit/2026-12-20T17-09-28Z__project.md`, untracked).
- Artifact thô (trong `/home/vuduytien/.jcode/scratch/usertest/`):
  - `audit_ui.py` + `audit_ui.json` (rendered: overflow/heading/contrast/under24/under44/smallText)
  - `scan_detect.py` + `detect_summary.json` + `detect_<vp>_<route>.json` (detector URL, 8 route × 1280/390)
  - `detect_src.json` (source scan), `perf_audit2.py` + `perf_audit2.json` (fresh context + 4G throttle)
- P1/P2 xác nhận (chi tiết ở báo cáo):
  - P1 contrast: `/admin` (`text-indigo-600` 4.24:1, `text-blue-600` 3.68:1, `text-emerald-600` 3.77:1,
    `bg-amber-600 text-white` Manage OPD 3.20:1, legend Recharts lấy màu series), `/hospital`
    (chip code 4.35:1, `text-amber-600` trên amber-50 3.09:1, trên canvas 3.06:1), clinic closed rows
    `opacity-70` → 3.6:1 / 2.7:1.
  - P1 touch target <24px: `/hospital` 33 (Add doctor 82×16, Add department 129×20), `/clinic-2d/classic`@320
    47 SVG room (27×22; @390 31×25 — 10 under44), footer link "OPD queue" 70×16 (cả 2 clinic),
    header/nav links 16px nhiều console, `admin/rooms` toggle 16×16.
  - P1 chart `/admin`: 4 phần tử focusable `svg`/`g` không accessible name / không table fallback.
  - P2: 281 chữ <11px (`/opds` 121, `/admin` 40, `/clinic-2d` 30, `/reception/twin` 25);
    2D classic legend + A/B pill che 13 nhãn SVG @1280; pulse/ping không có `motion-reduce:animate-none`;
    perf (Geist_Mono không dùng nhưng preload ~74KB/route; `/clinic-2d` 488KB JS / 593KB, 2.0s load 4G;
    classic 4169 DOM nodes); 850 hex literal TSX + 0 dark mode; nested cards 54 (/opds 24); `/privacy` 107–115 ch/dòng.
  - P3: kicker-above-heading 18 route, straggler, flat hierarchy `/clinic-2d` (h3 14px vs body 16px),
    22 em-dash clinic copy, font Geist phổ thông.
- Hệ quả: **không fix gì ngoài clinic-2d/** trong phiên này (audit read-only).

### 1.2. Polish round 3 — `5a385ba` (đã commit, tsc 0)
- `Clinic2DClient.tsx` (`4c7ff4d5250bd9aa`) + `Clinic3DClient.tsx` (`bddd19cb32391d27`):
  - `prevListSigRef` chống chạy đôi effect mount của React StrictMode → hết tự cuộn trang xuống panel khi load
    (`scrollY 0`, map trong viewport đầu).
  - 3D live region `max-w-[calc(100%-160px)]`; 2 nút walk cảm ứng `bottom-24` → `bottom-12` hết đè pill A/B /
    nút quay lại ở 320/390.
- Bằng chứng: `gate_r2_polish.py` — **9/9 PASS** (`gate_r2_polish_after.out`); negative control
  (`gate_r2_polish_negctl.out`) **3 FAIL/9** (2D scrollY=2 + 3D overlap live/nút tại 390 và 320).
  TSC `--noEmit` exit 0 (chạy lại sau thay đổi).

## 2. PHẦN DỞ — TODO duy nhất còn treo

> **"Sửa các lỗi/điểm xấu xác nhận được trong `clinic-2d/**` (chỉ file thuộc quyền), giữ demand frameloop +
> keyboard + reduced-motion + dispose/listener symmetry, không đổi i18n key"**

Chỉ được sửa `frontend/app/clinic-2d/Clinic2DClient.tsx`, `Clinic3DClient.tsx` (và `app/clinic-2d/clinic3d/*`
nếu thật cần). **Không** sửa `lib/i18n.tsx` (khoá i18n), backend frozen, không `.bak/.orig`.

### 2.1. Fix đã xác nhận (ưu tiên từ trên xuống)

1. **[P1 contrast] Bỏ `opacity-70` ở hàng phòng closed** (đã verify detector low-contrast 3.6:1 & 2.7:1):
   - `Clinic2DClient.tsx:2344` — class `... ${!room.open ? "opacity-70" : ""}` → bỏ hẳn.
   - `Clinic3DClient.tsx:1234` — tương tự.
   - Lý do: token `text-ink-muted` (#45556c, 7.4:1) và `text-ink-subtle` (#62748e, 4.7:1) trên trắng đã đạt;
     trạng thái đóng đã có chấm xám + chữ "Closed"/badge, không cần giảm opacity cả hàng.
   - Kiểm: `li:nth-of-type(24)` không còn contrast fail; note selected row dùng `bg-emerald-50` — đo lại.

2. **[P1/P2 target]**
   - Footer link "OPD queue" 70×16 (cả 2 file, ~dòng 2390 2D / 1281 3D):
     thêm `inline-block py-1` (hoặc `inline-flex min-h-6 items-center`) để cao ≥24px.
   - SVG room 27×22 @320 (47 target <24px) / 31×25 @390 (10 target <44px) trong `Clinic2DClient.tsx`:
     svg map (dòng ~1578) scale = bề rộng container / 1216 (meet). Cần bề rộng render ≥ ~320px để phòng
     cao ≥24px (320/1216*93 ≈ 24.5). Hướng: bọc svg trong wrapper `overflow-x-auto` + svg `min-w-[320px]`
     (container 288px ở viewport 320 → cuộn ngang nội bộ 32px; 390 container 358 → không cuộn, phòng ~34×27).
     Đã kiểm tra: `documentElement.scrollWidth` vẫn phải = clientWidth (gate layout check overflow).
     Hướng khác ít xâm lấn: giảm padding grid `p-4` ở màn nhỏ — nhưng phải chạy lại gate layout.

3. **[P2 occlusion] Legend + pill A/B che 13 nhãn SVG trên `/clinic-2d/classic` @1280** (detector `text-occlusion`):
   - Hiện tại: legend `sm:absolute sm:bottom-3 sm:left-3 sm:max-w-[44%]`, pill `absolute bottom-3 right-3` nằm
     trong 2 lớp `<div className="relative">` lồng nhau (dòng 1569-1570, đóng ở ~2092/2098) — **có 1 div dư**,
     dọn khi sửa.
   - Nhãn bị che: P701, P702, P703, P006, "Tổng đài"/"& Hỗ trợ", "máu", "BÃI XE Ô TÔ", "BÃI XE MÁY",
     "⇥ Lối thoát hiểm Đông", "★ CỔNG CHÍNH — SẢNH P404", "Bãi xe phía trước · Xe m…", "⇤ Lối thoát hiểm Tây".
   - **RÀNG BUỘC GATE**: `gate_r2_layout.py` yêu cầu trên `>=640px` legend nằm **trong bounds svg**
     (`legendNearMap: lr.top >= wr.top-1 && lr.bottom <= wr.bottom+1`) và pill nằm trong svg (`pillOnMap`).
     → Đưa legend/pill xuống dưới SVG sẽ FAIL gate này (trừ khi cập nhật gate có chủ đích + ghi lý do).
     Hướng giữ gate: đặt legend/pill vào vùng viewBox không có nhãn (vd. dải trống trên/phía trên) hoặc
     thêm margin trong viewBox — nhưng **tăng viewBox height sẽ giảm scale → nguy cơ fail `gate_r2_2d_text`
     (status px ≥6.5)**; cần đo. Hoặc giảm kích thước legend/pill + dời vị trí (vd. legend góc trên-trái nơi
     ít nhãn, pill góc trên-phải) và verify bằng detector. Có thể thu gọn legend thành nút mở/đóng
     (`aria-expanded`, mặc định gọn) nhưng phải giữ test `gate_r2_features`/text.
   - Đo sau fix: chạy lại `impeccable detect http://127.0.0.1:3000/clinic-2d/classic --json` → `text-occlusion` = 0.

4. **[P2 undersized text] `text-[10px]` → `text-[11px]`**:
   - 2D: 4 chỗ (dòng 1483, 1498, 1511, 2355) → rendered 15 phần tử (`smallTextEx` 48/36/48/20/46 ở pills).
   - 3D: 9 chỗ (dòng 620, 635, 647, 714, 898, 1245×2 badge, 1246) → rendered 30 phần tử.
   - `#clinic-room-picker-hint` (3D dòng 996) đang `text-[11px]` (detector `tiny-text` "11px body text") →
     đổi `text-xs` (12px), giữ `text-ink-muted`.

5. **[P2 tiny-text SVG] 3 nhãn text trực tiếp trong SVG 2D @1280 đang 11/11/12px**:
   - Direct `<text>` của SVG: dòng 1616 (11), 1619 (12), 1620 (11), 1627 (12), 1628 (12), 1666 (11), 1684 (11).
   - Detector `tiny-text` flag `text:nth-of-type(5)`, `(7)`, `(9)` (11px/11px/12px); zone labels `fontSize={13}`
     không bị flag → nâng các nhãn trên lên `fontSize={13}` (kiểm tra width/overflow bằng `gate_r2_2d_text`).
   - Không đổi `fontSize` của status/name trong room (`fs`, `stFs`) vì gate 2d_text phụ thuộc.

6. **[P2 line-length] Footer `<p>`** (2D 2389, 3D 1280): thêm `max-w-[75ch]` cho `<p>` (detector ~214 chars/2 dòng).

7. **[P3] Flat type hierarchy** (detector advisory: h3 14px, body 16px, h1 18px, h2 20px):
   - h3 `text-sm` → `text-base` tại 2D:2281 / 3D:1168 (h3 đang là tiêu đề panel phụ, truncate).
   - h1 `sm:text-lg` (18) < h2 `text-xl` (20): có thể nâng h1 `sm:text-xl` hoặc để nguyên; nếu đổi phải
     kiểm header wrap ở 320/390/1280.
   - Chỉ làm nếu không phá layout/text gates.

8. **[P2 reduced-motion parity]** 3D đang thiếu `motion-reduce:transition-none` ở 3 nút filter
   (dòng 618, 633, 645) và hàng list (1234) trong khi 2D có (1481, 1496, 1509, 2344) → thêm cùng class khi sửa.

9. **False positive / bỏ qua có ghi chú**: `first-viewport-column-overflow` (`/clinic-2d` viewport đầu thực sự
   có map + panel), `overused-font` (Geist — quyết định thiết kế toàn app), `em-dash-overuse` 22–25
   (phần lớn chuỗi i18n/data — **không sửa vì cấm đổi i18n key**), `nested-cards` 1
   (`section.mt-4.rounded-xl` / `#clinic-no-register-note`) và `straggler` 1 (`#clinic-no-register-note > p`)
   là advisory nhỏ, có thể xử lý nếu dư thời gian.

### 2.2. Ràng buộc kỹ thuật phải giữ
- 3D: `frameloop="demand"` + `requestRender()` cho WASD/QE; keyboard map (Enter/Space/+/−/0/Home/arrows/Esc);
  touch walk controls trong canvas; `dispose` và listener symmetry (pointer/wheel/keydown remove đúng);
  reduced-motion cho camera/motion.
- 2D: pan/zoom/pinch/double-click/keyboard; `prevListSigRef` (vừa thêm) giữ nguyên; compact status logic giữ.
- Không thêm i18n key; không sửa `lib/i18n.tsx`.

### 2.3. Cách test lại (browser thật)
```bash
# scratch: /home/vuduytien/.jcode/scratch/usertest
# DB copy + backend 8010 (OTP_DEBUG=true), nếu cần reset:
./venv/bin/python stopback.py; ./venv/bin/python stopnext.py
# build test (CÓ env 8010) — xong nhớ build delivery KHÔNG env:
cd /mnt/d/Hospital-Management-main/Hospital-Management-main/frontend
NEXT_PUBLIC_API_URL=http://127.0.0.1:8010 ./node_modules/.bin/next build
NEXT_PUBLIC_API_URL=http://127.0.0.1:8010 ./node_modules/.bin/next start -p 3000 -H 127.0.0.1 &
# gate / đo:
$USERTEST/venv/bin/python $USERTEST/gate_r2_layout.py
$USERTEST/venv/bin/python $USERTEST/gate_r2_2d_text.py
$USERTEST/venv/bin/python $USERTEST/gate_r2_polish.py
$USERTEST/venv/bin/python $USERTEST/gate_r2_features.py      # biết trước 3 artifact harness
$USERTEST/venv/bin/python $USERTEST/audit_ui.py              # 0 overflow; xem under24/under44/smallText clinic
IMPECCABLE_BROWSER=/home/vuduytien/.cache/ms-playwright/chromium-1260/chrome-linux64/chrome \
  /home/vuduytien/.jcode/skills/impeccable/scripts/impeccable detect --json --viewport 1280x800 \
  http://127.0.0.1:3000/clinic-2d/classic   # mong đợi: low-contrast 0, text-occlusion 0, tiny-text 0, undersized-ui-text giảm
```
- Regression nền sau khi sửa: `verify3d.py` 20/20, `deep25c/26b/27/29/30`, `gate_queue_confirm`,
  `gate_reception_refresh_race`, `gate_login_retry`, `gate_overflow_longnames`, `gate_r2_*`, `3d-loop52-raf-harness`.
- Mỗi fix phải có **negative control** (mutate ngược → gate FAIL exit 1 → khôi phục, sha khớp) và ghi số trước/sau.
- Build delivery cuối: `./node_modules/.bin/next build` **KHÔNG env**, chạy `v130_metadata.cjs` 83/83,
  `v131_robots.cjs` 42/42, `v132_build_audit.cjs` 46/46 (cập nhật BUILD_ID mới trong v132), eslint 0, tsc 0.
- Dừng server bằng `stopback.py` / `stopnext.py` (đừng `pkill -f`).

## 3. Mở lại nhanh
```bash
cd /mnt/d/Hospital-Management-main/Hospital-Management-main
git status --short && git log --oneline -3
git show --stat 5a385ba
# Đọc: HANDOFF_SWARM_RESET_2026-12-16/IMPECCABLE_AUDIT_2026-12-20.md (mục 2.1 ở trên)
```
