# CLINIC-2D vòng 76 — săn lỗi ẩn + cải thiện UX (2D)

Ngày: 2026-12-19 · Lane: CLINIC-2D v76 · Repo: `/mnt/d/Hospital-Management-main/Hospital-Management-main/frontend`
Backend FastAPI: không chạm. Không `next build`, không commit/push, không xoá `.next`, không browser.
Chỉ sửa 1 file nguồn: `app/clinic-2d/Clinic2DClient.tsx` (+ báo cáo này).
`classic/page.tsx`, `lib/clinic2d-data.ts`, `lib/clinic-shared.ts`: đã đọc, không có lỗi cần sửa → không đổi hash.
Không thêm/đổi key trong `lib/i18n.tsx`; số occurrence `t("clinic.*")` giữ nguyên (gate v82 30/30 PASS).

## 0. Hash (sha256 đầy đủ)

| File | Trước | Sau |
|---|---|---|
| `app/clinic-2d/Clinic2DClient.tsx` | `bcad11a34c4d13ae73b7c305b797be059181ca4f075e839cb6d401cf5703b833` | `028b9c265ff0452a1a430e000adb201c12d4cb4b0e5fb35c5b5fd8a278f0ab43` |
| `app/clinic-2d/classic/page.tsx` | `63143fbfb40960bf8e8e60c4a6276afcdfc56f77de8d9f9a92eda614f676ee73` | không đổi |
| `lib/clinic2d-data.ts` | `7a8b8f755e70fc1aedb03b780482f499563e3f29759741adc4ff14b4e471ca83` | không đổi |
| `lib/clinic-shared.ts` | `66b880e83cf5716938ad993611daf20c1d796cb2d3f70610e8e8597921d217ea` | không đổi |

## 1. Bảng lỗi ẩn (đã chứng minh là lỗi thật bằng probe trước khi sửa)

Probe: `/home/vuduytien/.jcode/scratch/2d76/probe.mjs` (node, dùng TS transpile thật `clinic2d-data.ts`/`clinic-shared.ts`).
Gate: `/home/vuduytien/.jcode/scratch/2d76/gate_v76.mjs` (9 gate, exit 0). Control âm: `/home/vuduytien/.jcode/scratch/2d76/negctl.py`.

| # | File:line (trước → sau) | Đường đi tới lỗi | Vì sao là lỗi thật | Cách sửa | Control âm |
|---|---|---|---|---|---|
| 1 | `Clinic2DClient.tsx:1464,1057` → `:1001-1003,1497-1503` | Chip "Chỉ phòng mở" lấy `openCount = CLINIC_ROOMS.filter(r=>r.open).length` (46, toàn cục) cho cả số hiển thị, `sr-only` và `aria-label`. | Probe: 280 tổ hợp query×zone×category → **278/280** lệch so với `searchRooms(q,zone,category).filter(open).length`; **195** tổ hợp chip dự báo >0 nhưng bấm vào ra 0. Ví dụ `q="p406"` (phòng đóng) chip hiện 46, bấm → 0 kết quả. Trái với invariant đã ghi trong code ("a count always predicts what tapping that chip will show"). | Thêm `baseMatches` + `openFilteredCount = baseMatches.filter(r=>r.open).length`; chip dùng `openFilteredCount` cho số, `aria-label`, `sr-only`; thêm `disabled={openFilteredCount === 0 && !openOnly}` + class disabled. | M1 (đổi `n: openFilteredCount` → `n: openCount`): gate FAIL **2** (G1,G5), exit **1**; khôi phục sha khớp, gate exit 0. |
| 2 | `Clinic2DClient.tsx:2311` → `:2355` | Empty state: `openOnly && matches.length > 0 ? emptyOpen : emptySearch`. | `matches` đã bị `.filter(r => !openOnly || r.open)` ở dòng 995, nên khi `openOnly=true` thì `sortedMatches.length === 0` kéo theo `matches.length === 0` **luôn luôn**. Expression `openOnly && matches.length > 0` không bao giờ đúng → `clinic.emptyOpen` chết, người dùng luôn thấy "không tìm thấy phòng" sai ngữ cảnh. Probe: 8 tổ hợp có baseMatches>0 nhưng openOnly rỗng (vd `q="p406"`), 0 lần chọn `emptyOpen`. | Dùng `baseMatches.length > 0` (trước lọc openOnly) để phân biệt "không match gì" vs "có match nhưng đều đóng". | M2 (đổi lại `matches.length > 0`): gate FAIL G2, exit **1**; khôi phục OK. |
| 3 | `Clinic2DClient.tsx:1175` → `:1188-1195` | Phím mũi tên / `+ - = _` bấm khi focus đang ở một phòng `<g role=button>` nổi bọt lên `handleSvgKeyDown` của `<svg>`. | Guard cũ chỉ chặn `f/F/Home/Enter` (`tagName !== "svg"`), nên đang focus phòng mà bấm ArrowLeft/Right/Up/Down hoặc zoom key vẫn `preventDefault()` + pan/zoom bản đồ (probe: **8 phím rò**). Trái với comment "only act when the svg itself has focus". | Mở rộng guard inline (không thêm identifier ngoài để harness v87 extract arrow fn vẫn chạy) cho 4 phím mũi tên và 4 phím zoom; giữ `0` như nuance đã pin trong v87. `<svg>` vẫn pan/zoom bình thường. | M3 (bỏ 4 phím mũi tên khỏi guard): gate FAIL G3 (`leaks=ArrowLeft,ArrowRight,ArrowUp,ArrowDown`), exit **1**; khôi phục OK. |
| 4 | `Clinic2DClient.tsx:1210` → `:1231` | `onDoubleClick` so `performance.now() - lastTouchZoomRef.current < 600` khi `lastTouchZoomRef` khởi tạo `0`. | Trong **600ms đầu sau khi load trang**, `performance.now()` nhỏ hơn 600 nên mọi double-click chuột hợp lệ bị coi là "compat dblclick sau touch double-tap" và bị chặn (probe: `now=300`, ref=0 → 0 lần zoom, đúng ra 1). | Thêm điều kiện `lastTouchZoomRef.current > 0 && ...`; vẫn chặn đúng trong 600ms sau touch double-tap thật. | M4 (đổi về guard cũ): gate FAIL G4 (`t300/ref0=0`), exit **1**; khôi phục OK. |
| 5 | `Clinic2DClient.tsx:1460,1464` → `:1499-1503` | Nút "Chỉ phòng mở" có `aria-label={t("clinic.onlyOpen")}` **và** `<span class="sr-only">{t("clinic.openOnlySr",{n})}</span>`. | Theo accessible name computation, `aria-label` thắng nội dung con → screen reader chỉ nghe "Show only open rooms", **mất thông tin số phòng** trong `openOnlySr` (và số này còn sai ở #1). `aria-label` không khớp nội dung có số hiển thị. | `aria-label={`${t("clinic.onlyOpen")} (${openFilteredCount})`}` để name có count; giữ nguyên 3 call site `clinic.onlyOpen` và 1 call site `clinic.openOnlySr` (v82 không đổi count). | M5 (đổi aria-label về `t("clinic.onlyOpen")`): gate FAIL G5 (G1), exit **1**; khôi phục OK. |
| 6 | `Clinic2DClient.tsx:2121,2126,2140,2157,2176` → `:1124-1128,1066-1071,2160,2165,2179,2196,2215,2100` | Bấm nút trong panel chi tiết (journey prev/next, nearest, related, nút "Tiếp đón P203"): `selectRoom(id)` đổi selected → danh sách journey/nearest/related của phòng mới khác đi, nút vừa bấm bị unmount. | Focus của phần tử bị unmount rơi về `<body>` → người dùng bàn phím mất vị trí, phải Tab lại từ đầu; cũng không có `scroll-margin`/focus ring cho tiêu đề vừa đổi. | Thêm `selectRoom(id, fly, moveFocus)` + `pendingDetailFocus` → effect `[selectedId]` focus `h2#clinic-room-title` (`tabIndex={-1}`, `scroll-mt-[220px] sm:scroll-mt-24`, focus-visible outline emerald); 5 call site detail dùng `true, true`. List row/svg giữ nguyên thứ tự tab. | M6 (đổi `detailTitleRef.current?.focus()` → `void 0`): gate FAIL G6, exit **1**; khôi phục OK. |
| 7 | `Clinic2DClient.tsx:2267-2278` → `:1342-1356,2314-2320` | Danh sách 48 phòng chỉ có Tab qua từng button; không có phím mũi tên/Home/End dù `kbHelp2d` nói "room list below can also select rooms". | Người dùng bàn phím phải Tab tối đa 48 lần; không có roving focus trong list. | Thêm `handleListKeyDown`: ArrowDown/Up/Home/End dời focus giữa `sortedMatches`, có `preventDefault`, clamp ở biên; Enter/Space vẫn native trên `<button>`; giữ nguyên substring `type="button" onClick={() => selectRoom(room.id)}` mà v87 pin. `Escape` không thêm handler vì v87 pin "no JS Escape handler in 2D (browser-native)". | M7 (ArrowUp thành no-op): gate FAIL G7, exit **1**; khôi phục OK. |
| 8 | `Clinic2DClient.tsx:2199` → `:2238` | `linkCopied` chỉ đổi text trong nút Copy link, không có live region. | Screen reader có thể không thông báo "Link copied" sau khi bấm (không có `aria-live`). | Thêm `aria-live="polite"` vào `<span>` chứa text `clinic.linkCopied`/`clinic.copyLink` (không thêm call `t()` mới → v82 giữ 1 occurrence). | M8 (bỏ `aria-live`): gate FAIL G8, exit **1**; khôi phục OK. |

### Ứng viên đã kiểm tra nhưng KHÔNG phải lỗi (không sửa)
- Polling/timer rò: chỉ có 1 `window.setTimeout(...,80)` trong `onPointerUp` chỉ gán ref (không setState), không có `setInterval`/fetch; các `addEventListener`/`matchMedia` đều có cleanup.
- Out-of-order response: không có `fetch`/async data trong 4 file; dữ liệu tĩnh.
- `localStorage`/`sessionStorage`: không dùng → không có lỗi SSR storage.
- Chia 0/NaN: `clampView`/`zoomAt`/`svgPoint`/`vbScale`/`minutesFromMeters`/`clampLimit` đều guard (`Math.max`, `Number.isFinite`); `waitMins=0`/`queueNow=0` xử lý đúng qua `waitTone` (G9).
- Sort ổn định: `sortRooms` tie-break bằng `code`, `relevance` giữ thứ tự `searchRooms`; G9 pass, v79 20/20.
- Đếm kết quả khi filter zone/category: `zoneCounts`/`categoryCounts` tính đúng theo filter chéo + query + openOnly; chỉ chip open-only bị lỗi (#1).
- `aria-pressed` cho chip filter: đã có sẵn; các nút zoom dùng `aria-disabled` theo limit đã có.
- Focus ring: các nút/row đã có `focus-visible:ring`; bổ sung thêm cho h2 đích focus.

## 2. Bằng chứng thực thi (lệnh + exit + số)

Môi trường WSL `/mnt/d` chậm IO nên `tsc` mất ~100s, `eslint` ~6 phút do các lane khác chạy song song (không kill tiến trình khác).

| Gate | Lệnh | Kết quả |
|---|---|---|
| Probe lỗi trước sửa | `node /home/vuduytien/.jcode/scratch/2d76/probe.mjs` | exit 0; BUG1 278/280 lệch, 195 dự báo sai; BUG2 8 ca, 0 unreachable→emptyOpen; BUG3 8 phím rò; BUG4 zoom=0 tại t=300ms |
| Gate v76 | `node /home/vuduytien/.jcode/scratch/2d76/gate_v76.mjs` | **9/9 PASS**, `V76_GATE_EXIT: 0` |
| Control âm | `python3 /home/vuduytien/.jcode/scratch/2d76/negctl.py` | **8/8 mutation làm gate exit 1**; `RESTORED sha_match=True gate_exit=0`, `NEGCTL_EXIT=0` |
| Regression cũ v79 | `node clinic2d_v79_regress.mjs` | exit **0**, **20/20 PASS** |
| i18n v82 | `node clinic2d_v82_i18n.mjs` | exit **0**, **30/30 PASS** (key/site counts không đổi) |
| Palette sweep v84 | `node clinic2d_v84_palette_sweep.mjs` | exit **0**, **26/26 PASS**, `PALETTE_EXIT: 0` |
| Parity v85 | `node clinic2d_v85_parity.mjs` | exit **0**, **27/27 PASS** |
| Shortcuts v87 | `node clinic2d_v87_shortcuts.mjs` | exit **0**, **79/79 PASS** |
| `tsc --noEmit` toàn project | `cd frontend && ./node_modules/.bin/tsc --noEmit` | exit **0**, log **0 dòng** (`tsc_final.exit=0`, `tsc_final.log` rỗng) |
| `eslint` 4 file sửa | `./node_modules/.bin/eslint app/clinic-2d/Clinic2DClient.tsx app/clinic-2d/classic/page.tsx lib/clinic2d-data.ts lib/clinic-shared.ts` | exit **0**, log **0 dòng** (`eslint_final.exit=0`, `eslint_final.log` rỗng) |

### Control âm chi tiết (mutation → FAIL → khôi phục)
```
M1 G1 open-count->global: exit=1 fails=2 (G1,G5)
M2 G2 emptyOpen->matches: exit=1 fails=1 (G2)
M3 G3 drop arrow guard:   exit=1 fails=1 (G3; leaks=ArrowLeft,ArrowRight,ArrowUp,ArrowDown)
M4 G4 dblclick old guard: exit=1 fails=1 (G4; t300/ref0=0)
M5 G5 aria-label drops count: exit=1 fails=2 (G1,G5)
M6 G6 no heading focus:   exit=1 fails=1 (G6)
M7 G7 ArrowUp no-op:      exit=1 fails=1 (G7)
M8 G8 no copy live:       exit=1 fails=1 (G8)
RESTORED sha_match=True gate_exit=0
```

### Gate cũ fail sẵn trước khi sửa (không do lane này)
- `clinic2d_v83_consistency.mjs`: **32/33** exit 1 (fail `2D-only keys ... 2dOnly=19`), y hệt khi chạy `--2d` với bản `.before.tsx` (`base_v83.log`: 32/33 exit 1).
- `clinic2d_v92_inherit.mjs`: **31/34** exit 1 (thiếu 3 key P3 `clinic.waitAria*` trong dict EN/HI), y hệt khi chạy `--client` với bản `.before.tsx` (`base_v92.log`: 31/34 exit 1). Không sửa `lib/i18n.tsx` theo quy tắc lane.

## 3. Ghi chú
- Không thêm/đổi key i18n. `aria-label` chip open-only ghép số bằng template từ key `clinic.onlyOpen` sẵn có, không thêm key mới.
- Không đổi ID nào (giữ `clinic-room-search`, `clinic-room-sort`, `clinic-room-list`, `clinic-room-title`, `clinic-room-result-count`, `clinic2d-kb-help`, `clinic-route-steps`, ...). Không đổi output EN/HI của dict.
- Không có browser → không claim FPS/LCP/CLS/ảnh chụp/a11y-tree runtime; toàn bộ bằng chứng là node/AST + đọc source + tsc/eslint.
- Harness/scratch: `/home/vuduytien/.jcode/scratch/2d76/` (`probe.mjs`, `gate_v76.mjs`, `negctl.py`, các log `final_*`, `tsc_final.*`, `eslint_final.*`, bản `.before.tsx`/`.after.tsx`).
