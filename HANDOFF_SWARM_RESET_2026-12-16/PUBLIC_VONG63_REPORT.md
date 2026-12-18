# PUBLIC lane — vòng63: focus-visible cho 10 control + xác nhận TRUE MISSING = 0

Owner: ui-public. Written 2026-12-17T09:12Z. Repo: `.../Hospital-Management-main`.
Scope: 4 file public (`opds`, `verify`, `check-token`, `privacy`). Không sửa `lib/i18n.tsx`.
Không đổi layout, không thêm key, không build/browser.

Harness: `/home/vuduytien/.jcode/scratch/public_loop63/focus63.cjs` (TSX AST).
TRUE control = `<a>` hoặc `<button>` native, không có `focus-visible:ring-*` /
`focus-visible:outline-*`. Next `<Link>` báo riêng (ngoài ruler đã chốt).

## 1. ĐO TRƯỚC — khớp đúng danh sách A11y v70

`CONTROLS=10 TRUE_MISSING=10` (đúng 10 dòng: opds 5, verify 4, check-token 1):

| file:dòng | tag | class hiện tại (rút gọn) |
|---|---|---|
| opds:308 | a | `text-sm font-semibold text-slate-600 transition hover:text-blue-600` |
| opds:314 | a | `text-sm font-medium text-slate-500 …` |
| opds:320 | a | `text-sm font-medium text-slate-500 …` |
| opds:499 | button | refresh `rounded-xl border … disabled:opacity-50` |
| opds:524 | button | retry `bg-rose-600 … hover:bg-rose-700` |
| verify:218 | button | submit gửi OTP `bg-blue-600 … focus:ring-4` (không focus-visible) |
| verify:279 | button | submit xác thực OTP (như trên) |
| verify:288 | button | resend (text) |
| verify:305 | button | đổi số điện thoại (text) |
| check-token:173 | button | submit tra cứu |

TRUE MISSING aria (A11y v70): 4 điểm opds — stat placeholder `:414/:426/:438` (+ ô `avgWait`) và
skeleton `:539`. Đã xử lý ở vòng62, đo lại vẫn đạt (mục 4).

## 2. SỬA

Thêm đúng chuỗi `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500`
cho cả 10 control. Không đổi màu nền, không đổi text, không đổi key i18n, không đổi layout.

- 2 nút submit verify giữ nguyên `focus:ring-4 focus:ring-blue-200`; Tailwind xếp `focus-visible`
  sau `focus` nên khi focus bằng bàn phím ring-2/blue-500 thắng (mục 3 đo màu ring thực tế).
- Không có surface `bg-emerald-600` + chữ trắng trong 4 file → chính sách emerald-700 không áp dụng;
  CTA hiện tại `bg-blue-600` + `text-white` = 5.17:1 (đạt AA).

## 3. ĐO SAU

`CONTROLS=10 TRUE_MISSING=0`, `RING_BELOW_3=0`:

| vị trí | ring | nền kề | tỉ lệ |
|---|---|---|---|
| opds 308/314/320/499, verify 218/279/288/305, check-token 173 | `ring-blue-500` | `#ffffff` | **3.68:1** |
| opds:524 (retry trong alert rose) | `ring-blue-500` | `#fff1f2` (rose-50) | **3.35:1** |

Tất cả ≥ 3:1 (WCAG 2.4.11). Không có ring nào dưới ngưỡng.

Ngoài ruler (báo để quyết vòng sau): **19 Next `<Link>`** vẫn chưa có `focus-visible`
(logo, nav, CTA hero/how-it-works, footer, privacy:57…). Đây là link thật, keyboard vẫn Tab tới;
ruler A11y v70 không tính `<Link>` nên không nằm trong 10. Đề xuất vòng64 xử lý nếu coordinator duyệt.

## 4. TRUE MISSING aria (4 điểm opds) — xác nhận đạt

- `e.opds.stats.silenced`: **4/4** `<p>` giá trị mang `aria-live="off"` (placeholder `...` đổi theo
  poll nhưng im lặng).
- `e.opds.skeleton.statusWhileLoading`: grid có `aria-busy={loading}` và
  `role={loading ? "status" : undefined}` → lúc tải là status + busy=true, sau tải role biến mất
  (không chatty). `TICK_DRIVEN_LIVE_REGIONS=0`.

## 5. Chứng minh tổng (loop63)

| Harness | Exit | Kết quả |
|---|---|---|
| `loop63_replica.mjs` (MỚI, node --check 0, FRESH 9000000062 / OLD 9000000064) | 0 | **52/52** `{R1:9,R2:7,R3:15,R4:5,R5:16}` |
| `audit55_errorpaths.cjs` | 0 | 15/15 |
| `audit56_timer.cjs` | 0 | 16/16 |
| `audit57_post.cjs` | 0 | 5/5 (22 setter calls, 9 `t()`, 0 raw English) |
| `audit58_detail.cjs` | 0 | 36/36 |
| `a11y61.cjs` | 0 | **21/21**, tick-driven 0 |
| `contrast62.cjs after` | 0 | `TEXT_BELOW=0`, 221 pairs, unresolved 0 |
| `focus63.cjs after` | 0 | `TRUE_MISSING=0`, `RING_BELOW_3=0` |

`tsc --noEmit`: 09:07:27Z → 09:08:12Z, **EXIT 0** (45 s).
`eslint` 4 file: 09:08:12Z → 09:09:29Z, **EXIT 0** (77 s).
Parity: **618 entries = 309 key × 2**, 0 lệch ⇒ **309/309**. `.next/lock` absent đầu + cuối.

## 6. Hash giao coordinator (cây cuối)

```
3555fdd3e8cb7d5ef67956b1f4bfa014330e18541b8edc44811bacb48b067bba  app/opds/page.tsx
9c96250bec7e0505b29151fbf256b7456dfd4dbb4b48126db80b68db17301d7b  app/verify/page.tsx
0dc5088c52067ae8ba9118946760de273e54df4ec736b259da8bbe19c2674d29  app/check-token/page.tsx
e36e175f382bb771443a1f5036b751c02929d5a6a3a4bdf1503bbce29a20ce6c  app/privacy/page.tsx
```

Hash ghi 09:06:09Z và 09:09:29Z giống hệt nhau.
