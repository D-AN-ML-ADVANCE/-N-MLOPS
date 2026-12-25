# SWARM ROUND 31 — VÒNG 122: bản đồ 2D focus được bằng Tab nhưng KHÔNG có focus ring (Tailwind `focus:outline-none` làm nhiễm biến `--tw-outline-style`)

Ngày: 2026-12-25 · nhánh `tien-feature` · backend FROZEN · chỉ sửa **1 file** frontend
(`frontend/app/clinic-2d/Clinic2DClient.tsx`, +2/−2).

## 0. Xuất phát — từ lane keyboard/focus vòng 121

Lane `chicken` vòng 121 bị kill giữa lúc chạy nên chưa có JSON. Đầu vòng này coordinator chạy
nốt `coord-104/probe_v121_keyboard_focus.py` (4 tổ hợp path×viewport, 25 lần Tab mỗi tổ hợp)
và thu được `coord-104/probe_v121_keyboard_focus.out` (110382 bytes). Hai phát hiện mới xuất
hiện, cả hai đều chưa từng được kiểm chứng:

1. `/clinic-2d/classic` @320×568 và @1280×900: **`ringMissingCount: 1`** — phần tử là
   `<svg>` "2D floor plan of hospital floor 1 with 48 rooms…", tabIndex=0, focus được, nhưng
   `outline: none 2px …`, `boxShadow: none` ⇒ **không có focus ring**.
   `/clinic-2d` (3D) không có trường hợp nào thiếu ring (25/25 OK).
2. `skipLinkVisibleOnFocus: false` ở cả 4 tổ hợp — nghi skip-link không hiện khi focus.

## 1. Kiểm chứng trước khi kết luận (không đoán)

Probe `coord-104/probe_v122_svg_ring.py` (đọc, không sửa) đo cả hai:

| câu hỏi | kết quả đo | kết luận |
|---|---|---|
| skip-link có hiện khi focus? | bbox **ngay sau 60ms** y = 0.34 / 8.37; **sau khi transition 0.15s xong** y = **16**, w 184 h 36 | **KHÔNG phải bug** — v121 đọc bbox giữa lúc `transition: 150ms` đang chạy (`translate-y-24 → focus:translate-y-0`). Bỏ. |
| svg có ring không? | `matches(':focus-visible') = true`, nhưng `outlineStyle = "none"`, `outlineWidth = 2px`, `outlineColor = lab(55.0481 -49.9246 15.93)` (emerald-600) | **BUG THẬT**: width/color có, style bị `none` ⇒ không vẽ. |

Bằng chứng pixel: chụp vùng quanh svg lúc focus vs lúc blur → **0 pixel đổi** (77312 px vùng
320×568; 509 px đổi ở 1280×900 chỉ là hover/scroll khác, không phải viền).

## 2. Nguyên nhân gốc — CSS thật trong bundle production

Trích từ `frontend/.next/static/chunks/3nlvp_f7l_t89.css`:

```css
.focus\:outline-none:focus   { --tw-outline-style: none; outline-style: none }
.focus-visible\:outline:focus-visible { outline-style: var(--tw-outline-style); outline-width: 1px }
.focus-visible\:outline-2:focus-visible { outline-style: var(--tw-outline-style); outline-width: 2px }
@property --tw-outline-style { syntax:"*"; inherits:false; initial-value: solid }
```

`focus:outline-none` **ghi đè biến dùng chung** `--tw-outline-style` thành `none`, rồi
`focus-visible:outline-2` lại lấy `outline-style: var(--tw-outline-style)` ⇒ ra `none`.
Thứ tự rule trong CSS là `focus:outline-none` đứng trước (offset 56685 vs 57985), nên không
phải chuyện thứ tự — chuyện **biến bị nhiễm**. `outline-width: 2px` và màu vẫn còn, chỉ
style bị none, nên computed style trông "gần đúng" và rất dễ bỏ qua.

Đúng 2 chỗ trong toàn repo dùng pattern này (grep `focus:outline-none focus-visible:outline`):
`Clinic2DClient.tsx:2045` (svg bản đồ) và `:2259` (`h2#clinic-room-title`, tabIndex=-1, mục
tiêu của `detailTitleRef.focus()` sau khi chọn phòng — cũng mất ring).

## 3. Fix (1 file, 2 dòng)

sha16 `f484a2126a3abf7e` → **`ebd42111a5d92891`**.

```diff
- … select-none focus:outline-none focus-visible:outline focus-visible:outline-2
+ … select-none focus-visible:outline-solid focus-visible:outline-2
- … leading-snug focus:outline-none focus-visible:outline focus-visible:outline-2
+ … leading-snug focus-visible:outline-solid focus-visible:outline-2
```

Bỏ hẳn `focus:outline-none` (không còn gì để nó "tắt"), thay `focus-visible:outline` bằng
`focus-visible:outline-solid`. Tailwind v4 có utility này (`node_modules/tailwindcss/dist/lib.js`:
`t("outline-solid",[["--tw-outline-style","solid"],["outline-style","solid"]])`) nên biến
`--tw-outline-style` được set lại thành `solid` đúng lúc `:focus-visible` ⇒ viền vẽ ra.

Vẫn chỉ hiện khi `:focus-visible` (bàn phím), không hiện khi click chuột ⇒ không đổi trải
nghiệm chuột, không đổi layout (outline không chiếm chỗ), không đổi màu/độ rộng/offset.

## 4. Gate `coord-104/gate_v122_focus_ring.py` (8 check)

3 source (S1 không còn `focus:outline-none` trên phần tử có `focus-visible:outline`; S2 có
`focus-visible:outline-solid`; S3 cả svg và h2 đều được sửa) + 5 runtime:

| check | BEFORE (delivery `eXofrmD_b9dP0yc1rJkmc`) | AFTER (test build `J97F74lh83JsG2YDEbmZE`) |
|---|---|---|
| S1 | FAIL (dòng 2045, 2259) | PASS |
| S2 | FAIL | PASS |
| S3 | PASS (2) | PASS (2) |
| R1 svg nhận focus bằng Tab | PASS | PASS |
| R2 ring vẽ thật (style solid, width ≥2px) | **FAIL** `outlineStyle: 'none'` | **PASS** `outlineStyle: 'solid'` |
| R3 control chống mù (đo y hệt trên nút kế bên) | PASS **390 px** | PASS **390 px** |
| R4 ring thấy được bằng pixel | **FAIL 0 px** | **PASS 858 px** |
| R5 0 page error | PASS | PASS |
| **Tổng** | **4 FAIL / 8** | **8/8 PASS** |

Negative control kép:
1. **Gỡ fix** (chạy gate trên build delivery cũ = source HEAD) → đỏ đúng 4 check; R3 vẫn 390 px
   ⇒ phép đo pixel không mù, svg thực sự không có viền.
2. **R3 trong gate**: nút `View full map` (44×44, boxShadow ring) ngay trước svg trong tab
   order phải ghi được ≥200 px ⇒ nếu svg ra 0 px thì là do svg, không do phép đo.

Ghi chú gỡ lỗi gate (đáng nhớ): `tagName` của phần tử HTML là **chữ HOA** (`BUTTON`) còn của
SVG là chữ thường (`svg`) ⇒ so sánh phải `.lower()`. Và `blur()` reset điểm bắt đầu
sequential-focus về `<body>`, nên muốn đo "phần tử kế bên" phải **Shift+Tab** chứ không phải
`blur()` rồi Tab.

## 5. Regression + delivery

- `tsc --noEmit` 0 dòng (`coord-104/tsc_v122.out`), `eslint` 0 (`coord-104/eslint_v122.out`).
- Regression 28 gate (`coord-104/regression_v122.out`): 27 xanh ngay; **`audit_batch` exit=1**
  vì **backend 8010 đã chết giữa chừng** (`back8010.log`: "Application shutdown complete" —
  nó bị dừng bởi lệnh `stopback.py` ở vòng trước), lỗi `URLError: Connection refused`.
  Bật lại backend rồi chạy lại riêng: `gate_audit_batch_v87.py` **97/97**
  (`coord-104/audit_batch_rerun_v122.out`) ⇒ **28/28**.
- Delivery build (không `NEXT_PUBLIC_API_URL`): **`myQJ6dkS97sUGjqsNs8vr`**,
  `grep -rl 127.0.0.1:8010 .next --exclude-dir=dev --exclude-dir=cache` = **0**.
- Pin `v132_build_audit.cjs` cập nhật → audits **v130 83/83 · v131 42/42 · v132 46/46**
  (`coord-104/audit_v13{0,1,2}_v122.out`).
- Cuối vòng: ports 3000/8010 = `000`.

## 6. Việc còn mở (không đổi từ v121)

1. 10 chuỗi VI hardcode trong SVG bản đồ 2D (`Clinic2DClient.tsx:944-976`) — cần thêm key i18n.
2. v114: rút gọn `clinic.hintTouchShort` bản HI hay nới `gate_v99_live.py`.
3. `aria-live` filter: đã chứng minh đúng (`#clinic-room-result-count`), không cần sửa.
