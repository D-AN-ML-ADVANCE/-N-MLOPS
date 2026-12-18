# PUBLIC lane — vòng60 / improve: xác nhận + đo lại vùng trạng thái async (aria)

Owner: ui-public. Written 2026-12-17T08:10Z. Lane: UI-PUBLIC, phase /improve.
Repo: `/mnt/d/Hospital-Management-main/Hospital-Management-main` (no git).
Scope: `app/opds/page.tsx`, `app/verify/page.tsx`, `app/check-token/page.tsx`,
`app/privacy/page.tsx`. No other file touched. No source edit was required in this loop.

## 0. Trạng thái cây khi nhận bàn giao

Worker trước đã sửa 3 file rồi chết trước khi kiểm/báo (mtime 07:30:32–07:31:11Z, sau BUILD10
07:25:11Z). Đã đọc `HANDOFF_SWARM_RESET_2026-12-16/RESUME.md` + §13.22 / §13.27 / §14.

Hash nhận bàn giao (khớp hash trong prompt):

```
867a6627…  app/opds/page.tsx        754 dòng (wc -l; prompt ghi 755 — lệch 1, file có trailing newline)
a6b84362…  app/verify/page.tsx      337 dòng (prompt ghi 338)
dcb59eec…  app/check-token/page.tsx 209 dòng (prompt ghi 210)
e36e175f…  app/privacy/page.tsx     119 dòng (không đổi)
```

`app/verify/page.tsx` vẫn giữ nguyên fix vòng58 (`apiErrorMessage`, 2 call site,
`catch { t("verify.errorUnreachable") }`) — worker aria không làm rơi fix này.

## 1. improve-0 — tsc + eslint (việc đầu tiên)

| Check | Start (UTC) | End (UTC) | Wall | Exit |
|---|---|---|---|---|
| `./node_modules/.bin/tsc --noEmit` | 08:06:53Z | 08:07:32Z | 39 s | **0** (0 dòng) |
| `./node_modules/.bin/eslint` 4 file owned | 08:07:32Z | 08:08:20Z | 48 s | **0** (0 dòng) |

Không có lỗi typing nào trong 3 file vừa sửa ⇒ không cần sửa gì. `.next/lock` absent ở đầu và cuối;
không xoá lock, không kill process, không chạy `next build`.

## 2. improve-1 — ĐO trước/sau (harness độc lập)

- TRƯỚC: log do worker chết để lại `/home/vuduytien/.jcode/scratch/public_loop59/a11y59_before.log`
  (chạy 07:29Z trên nội dung trước khi sửa).
- SAU: harness MỚI `/home/vuduytien/.jcode/scratch/public_loop60/a11y60.cjs`,
  `node --check` EXIT 0, `A11Y60_EXIT:0`, tự parse AST 4 file ⇒ tái lập đúng kết quả AFTER:
  `COUNTS a=10/10 b=2/2 c=4/4`, `TOTAL_MISSING=0`.

### 2.1 Nhóm (a) — vùng trạng thái async cần `role="alert"/"status"` hoặc `aria-live`

| Vùng | Trước (file:dòng) | Sau (file:dòng) | Thuộc tính thêm |
|---|---|---|---|
| verify error | verify:313 | verify:318 | `role="alert"` |
| verify message | verify:319 | verify:324 | `role="status"` |
| verify devCode | verify:240 | verify:243 | `aria-live="polite"` |
| verify resend countdown | verify:284 | verify:288 | `aria-live="polite"` |
| verify sending label | verify:217 | verify:218 | `aria-live="polite"` |
| verify verifying label | verify:276 | verify:279 | `aria-live="polite"` |
| check-token error | check:168 | check:168 | `role="alert"` |
| check-token loading label | check:173 | check:173 | `aria-live="polite"` |
| opds error | opds:498 | opds:499 | `role="alert"` |
| opds refresh label | opds:482 | opds:482 | `aria-live="polite"` |

Trước **0/10**, sau **10/10**.

### 2.2 Nhóm (b) — vùng kết quả async cần `aria-live="polite"`

| Vùng | Trước | Sau | Thêm |
|---|---|---|---|
| opds cards grid | opds:520 | opds:521 | `aria-live="polite"` |
| check-token notFound | check:156 | check:156 | `aria-live="polite"` |

Trước **0/2**, sau **2/2**.

### 2.3 Nhóm (c) — vùng đang tải cần `aria-busy`

| Vùng | Trước | Sau | Thêm |
|---|---|---|---|
| opds grid | opds:520 | opds:521 | `aria-busy={loading}` |
| check-token form | check:117 | check:117 | `aria-busy={loading}` |
| verify form gửi OTP | verify:173 | verify:173 | `aria-busy={sending}` |
| verify form xác thực OTP | verify:228 | verify:230 | `aria-busy={verifying}` |

Trước **0/4**, sau **4/4**.

Tổng: **16 thiếu → 0 thiếu**. Việc sửa của worker trước là THẬT (đo lại độc lập) và ĐỦ theo
định nghĩa đã đăng ký trước.

## 3. improve-1 (tiếp) — census mở rộng: còn chỗ nào khác?

PART2 của `a11y60.cjs` quét MỌI phần tử JSX render biểu thức async:

| File | Số site | Kết luận |
|---|---|---|
| `app/verify/page.tsx` | 8 | 7 covered; 1 "OPEN" là false positive: `@171` là `<div>` bọc `<form aria-busy={sending}>` (busy nằm trên form, không phải ancestor) |
| `app/check-token/page.tsx` | 4 | 4/4 covered |
| `app/opds/page.tsx` | 11 | 5 covered; 2 false positive (`@454` alert nằm trong nhánh conditional — PART1 PASS); 4 metric + 1 freshness ticker chưa live (xem dưới) |
| `app/privacy/page.tsx` | 0 | trang tĩnh, không có trạng thái async |

### Quyết định có đo lường: KHÔNG thêm aria-live cho ticker (deliberate non-action)

- `opds:403/415/427/439` — 4 ô metric (`activeOpdsCount`, `opds.length`, `totalWaiting`,
  `averageWaitMinutes`) đổi giá trị mỗi lần poll **8 s** (xem `setInterval(fetchOpds, 8000)`,
  opds:221).
- `opds:473/475` — nhãn "Updated at HH:MM" / "Fetching live data", cũng đổi mỗi 8 s.

Đặt live region lên các ô này sẽ phát thông báo mỗi 8 giây suốt phiên (spam screen reader), trong khi
vùng kết quả chính (cards grid) đã là live region. Vì vậy giữ im lặng cho ticker; đây là lựa chọn
có lý do, không phải thiếu sót.

### Rủi ro cần coordinator biết (không tự sửa vì sẽ phá tiêu chí đã đăng ký)

1. `opds` grid `aria-live="polite"` + poll 8 s ⇒ thay đổi số token có thể bị đọc lại mỗi 8 s.
   Hợp lý cho bảng hàng đợi nhưng là "chatty"; muốn giảm phải đổi mô hình (ví dụ `role="feed"` hoặc
   chỉ live trên cột token), tức thay tiêu chí đã đăng ký → cần coordinator quyết.
2. `verify` nút resend mang `aria-live="polite"` và text đếm ngược đổi **mỗi 1 s** (30 → 0) ⇒ cùng
   lý do trên, có thể đọc 30 lần. Muốn im chỉ cần bỏ live khỏi nút resend và chỉ đọc khi nút bật lại.
   Không sửa trong vòng này vì tiêu chí pre-registered yêu cầu `verify.resend` có live.

Cả hai chỉ là đánh giá spec-level; KHÔNG có bằng chứng browser/AT (không claim browser).

## 4. improve-2 — chứng minh hồi quy (script MỚI)

Thư mục: `/home/vuduytien/.jcode/scratch/public_loop60/`.

| Harness | Exit | Kết quả |
|---|---|---|
| `loop60_replica.mjs` (`node --check` EXIT 0, FRESH=9000000055, OLD=9000000058, cooldown cô lập trước mọi verify-otp) | **0** | **52/52** — groups `{"R1":9,"R2":7,"R3":15,"R4":5,"R5":16}` |
| `audit55_errorpaths.cjs` | **0** | 15/15 (429/network/400/network + control kẹt) |
| `audit56_timer.cjs` | **0** | 16/16 (1 timer, 30→0 monotonic, unmount clear, re-arm 1, control leak) |
| `audit57_post.cjs` (audit57 với case E ĐẢO CHIỀU) | **0** | 5/5; `DETAIL_PATH throws=0 setErrorErrMessage=false rendered=true` |
| `audit58_detail.cjs` | **0** | 36/36 (5 ca × EN/HI, render == dict, không `detail`) |

Ghi chú về audit57: harness vòng57 kiểm "detail CÓ reach UI" (tiêu chí của lỗi trước khi sửa). Sau
fix vòng58, chạy nguyên bản sẽ FAIL đúng như thiết kế. Vòng này tạo `audit57_post.cjs` giữ nguyên
census A–D và đảo case E thành `E.backendDetailBlocked`, kèm assert helper `apiErrorMessage` + đúng
2 call site. Tiêu chí cũ được "nghỉ hưu" cùng lỗi, không âm thầm nới lỏng.

## 5. Parity i18n

`lib/i18n.tsx`: **618 entries = 309 key × 2 ngôn ngữ**, không key nào lệch (0 key khác 2).
Không thêm key nào trong vòng này ⇒ **parity 309/309** giữ nguyên.

## 6. Hash + build

```
before (08:05:29Z) = after (08:08:20Z), diff rỗng
867a6627…  app/opds/page.tsx
a6b84362…  app/verify/page.tsx
dcb59eec…  app/check-token/page.tsx
e36e175f…  app/privacy/page.tsx
```

Không sửa source trong vòng này (measure + proof only). BUILD10 (07:25:11Z) đã hết hiệu lực từ
07:30Z; cây hiện tại vẫn cần coordinator build mới. Không chạy `next build`, không browser.
