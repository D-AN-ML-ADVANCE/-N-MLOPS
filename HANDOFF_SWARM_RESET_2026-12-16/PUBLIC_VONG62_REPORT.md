# PUBLIC lane — vòng62: tương phản chữ WCAG AA + 4 TRUE MISSING aria (opds)

Owner: ui-public. Written 2026-12-17T09:10Z. Repo: `.../Hospital-Management-main`.
Scope: `app/opds/page.tsx`, `app/verify/page.tsx`, `app/check-token/page.tsx`, `app/privacy/page.tsx`.
Không sửa `lib/i18n.tsx`, không đổi layout, không build/browser.

Harness: `/home/vuduytien/.jcode/scratch/public_loop62/contrast62.cjs` (TSX AST, ancestor-aware,
cùng ruler Home v65 / Clinic2D round70: Tailwind v3 sRGB xấp xỉ v4 — hạn chế đã khai báo; alpha
`/NN` composite; variant `hover:`/`sm:`/`disabled:`… bị bỏ qua; ngưỡng 4.5:1 thường, 3:1 lớn
≥24px hoặc ≥18.66px bold; non-text (aria-hidden/svg) 3:1; `role="status"`/kế thừa màu đi qua chuỗi
ancestor; `const` class variants (statusBadge) được resolve).

## 1. ĐO TRƯỚC (08:47Z, cây v61)

`PAIRS_RESOLVED=221 TEXT_BELOW=8 NON_TEXT_BELOW=0 UNRESOLVED=0`

| # | file:dòng | cặp | tỉ lệ | cỡ/đậm |
|---|---|---|---|---|
| 1 | opds:300 | `text-slate-400` on `bg-white/90` | 2.56:1 | 10px w600 |
| 2 | opds:564 | `text-slate-400` on `bg-white` | 2.56:1 | 16px w400 |
| 3 | opds:745 | `text-slate-400` on `bg-white` | 2.56:1 | 12px w400 |
| 4 | check-token:84 | `text-slate-400` on `bg-white/90` | 2.56:1 | 10px w600 |
| 5 | verify:330 | `text-emerald-600` on `bg-emerald-50` | 3.58:1 | 14px w500 |
| 6 | opds:520 | `text-rose-600` on `bg-rose-50` | 4.28:1 | 12px w400 |
| 7 | opds:93 (statusBadge closed) | `text-slate-500` on `bg-slate-100` | 4.34:1 | 12px w700 |
| 8 | verify:324 | `text-red-600` on `bg-red-50` | 4.41:1 | 14px w500 |

Phân loại: 8/8 là **TEXT THẬT**. Non-text dưới 3:1: 0. Unresolved (không xác định nền): 0.
Hai chấm màu (`opds:96/376`) từng bị đếm nhầm là text do bug harness (đọc attribute initializer);
đã sửa `realText()` để chỉ đọc JSX children và bỏ qua decoration không có text color riêng.

## 2. SỬA tối thiểu (chỉ đổi shade gần nhất, không đổi nền/brand)

| file:dòng | trước | sau | tỉ lệ sau |
|---|---|---|---|
| opds:300 | `text-slate-400` | `text-slate-500` | 4.75:1 |
| opds:564 → :568 | `text-slate-400` | `text-slate-500` | 4.76:1 |
| opds:745 → :749 | `text-slate-400` | `text-slate-500` | 4.76:1 |
| check-token:84 | `text-slate-400` | `text-slate-500` | 4.75:1 |
| verify:330 | `text-emerald-600` | `text-emerald-700` | 5.21:1 |
| opds:520 | `text-rose-600` | `text-rose-700` | 5.72:1 |
| opds:93 statusBadge | `text-slate-500` | `text-slate-600` | 6.92:1 |
| verify:324 | `text-red-600` | `text-red-700` | 5.91:1 |

Không đổi background nào. Không thêm key i18n (parity 309). Không đổi layout.

## 3. 4 TRUE MISSING aria (A11y v70) — đã xử lý trong cùng vòng

- opds:414/:426/:438 (+ ô thứ 4 `averageWaitMinutes`) — stat placeholder đổi theo poll:
  thêm **`aria-live="off"`** vào cả 4 thẻ `<p>` giá trị.
- opds:539 skeleton chỉ có `aria-busy`: thêm **`role={loading ? "status" : undefined}`** trên chính
  grid, giữ `aria-busy={loading}`. Nghĩa là: trong lúc tải, node là `role="status"` + busy=true;
  sau khi tải, role biến mất nên không announce mỗi poll (tránh tái tạo anti-pattern vòng61).

## 4. ĐO SAU

- `contrast62 after`: **`TEXT_BELOW=0`**, NON_TEXT_BELOW=0, UNRESOLVED=0, 221 pairs.
- `a11y61` (cập nhật 2 tiêu chí v62): **21/21**, `TICK_DRIVEN_LIVE_REGIONS=0`,
  `e.opds.stats.silenced 4/4`, `e.opds.skeleton.statusWhileLoading`.
- `tsc --noEmit` EXIT 0 (08:55:42Z→08:56:29Z), `eslint` 4 file EXIT 0 (→08:57:47Z).
- Parity **309/309** (618 entries). `.next/lock` absent đầu+cuối.

Hash cây v62 (trước khi sang vòng63 focus):

```
ab6d7afe…  app/opds/page.tsx
8190a049…  app/verify/page.tsx
622efef1…  app/check-token/page.tsx
e36e175f…  app/privacy/page.tsx   (không đổi)
```

Ghi chú chính sách emerald-700: trong 4 file public **không có** surface `bg-emerald-600` + chữ
trắng, nên không phải đổi gì; các CTA hiện dùng `bg-blue-600` (text trắng 5.17:1, đạt AA).
