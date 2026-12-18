# PUBLIC lane — vòng64: focus-visible cho 19 Next `<Link>`

Owner: ui-public. Written 2026-12-17T09:26Z. Repo: `.../Hospital-Management-main`.
Scope: 4 file public. Không sửa `lib/i18n.tsx`, không đổi text/DOM structure/layout.

Harness MỚI: `/home/vuduytien/.jcode/scratch/public_loop64/focus64.cjs` (TSX AST).
Interactive = `<a>`, `<button>`, Next `<Link>`. Phân loại:
inline = className chứa `inline` hoặc có ancestor `<p>`; còn lại là block/nav.
Yêu cầu: block/nav có `focus-visible:ring-*`; inline có `focus-visible:outline-*`.
Đo thêm tương phản indicator với nền gần nhất (WCAG 2.4.11 ≥3:1).

## 1. ĐO TRƯỚC

`INTERACTIVE=29 TRUE_MISSING=19 (inline 2, block/nav 17)`

| # | file:dòng | loại | ghi chú |
|---|---|---|---|
| 1 | opds:294 | block | logo `flex items-center gap-3` |
| 2 | opds:326 | block | nav Check Token (text) |
| 3 | opds:332 | block | nav Sign in (bg-slate-900) |
| 4 | opds:342 | block | mobile Sign in |
| 5 | opds:358 | block | header CTA Get token |
| 6 | opds:392 | block | hero CTA primary |
| 7 | opds:398 | block | hero CTA secondary |
| 8 | opds:727 | block | how-it-works CTA primary |
| 9 | opds:733 | block | how-it-works CTA secondary |
| 10 | opds:755 | block | footer Home |
| 11 | opds:758 | block | footer Check token |
| 12 | opds:761 | block | footer Get token |
| 13 | opds:764 | block | footer Doctor login |
| 14 | opds:767 | block | footer Sections |
| 15 | check-token:78 | block | logo |
| 16 | check-token:92 | block | Back home |
| 17 | check-token:158 | **inline** | link "register now" trong alert (`inline-block`, underline) |
| 18 | check-token:193 | **inline** | link "get new" trong `<p>` |
| 19 | privacy:57 | block | "← Back to Home" |

10 control native của vòng63 vẫn PASS (không nằm trong 19).

## 2. SỬA

- 17 block/nav: thêm `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500`.
- 2 inline (check-token:158/193): thêm
  `focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500`
  (outline không làm đổi layout dòng chữ).
- Không đổi text, key i18n, DOM structure; chỉ thêm utility vào className.

## 3. ĐO SAU

`INTERACTIVE=29 TRUE_MISSING=0 (inline 0, block/nav 0)`

Indicator contrast (mọi nền):
- `ring-blue-500` vs white: **3.68:1** (nav, footer, form, check-token)
- `ring-blue-500` vs rose-50 (retry trong alert): **3.35:1**
- `ring-blue-500` vs slate-950 (CTA trên nền tối): **5.48:1**
- `outline-blue-500` vs rose-50 (inline 158): **3.35:1**; vs white (inline 193): **3.68:1**

`MIN_CONTRAST=3.35`, `CONTRAST_BELOW_3=0`.

## 4. Hồi quy (loop64)

| Harness | Exit | Kết quả |
|---|---|---|
| `loop64_replica.mjs` (MỚI, node --check 0, FRESH 9000000066 / OLD 9000000068) | 0 | **52/52** `{R1:9,R2:7,R3:15,R4:5,R5:16}` |
| `audit55_errorpaths.cjs` | 0 | 15/15 |
| `audit56_timer.cjs` | 0 | 16/16 |
| `audit57_post.cjs` | 0 | 5/5 (0 raw English) |
| `audit58_detail.cjs` | 0 | 36/36 |
| `a11y61.cjs` | 0 | **21/21**, tick-driven 0 |
| `contrast62.cjs after` | 0 | `TEXT_BELOW=0`, 221 pairs, unresolved 0 |
| `focus64.cjs after` | 0 | `TRUE_MISSING=0`, `MIN_CONTRAST=3.35` |

`tsc --noEmit`: 09:22:56Z → 09:23:41Z, **EXIT 0** (45 s).
`eslint` 4 file: 09:23:41Z → 09:24:43Z, **EXIT 0** (62 s).
Parity: **618 = 309 × 2**, 0 lệch. `.next/lock` absent đầu + cuối. Không build/browser.

## 5. Hash (cây cuối, giao coordinator build)

```
04b215f24fe4893070a2cb6af1b074ad093a46a4133349a44c05e22686d3952d  app/opds/page.tsx
9c96250bec7e0505b29151fbf256b7456dfd4dbb4b48126db80b68db17301d7b  app/verify/page.tsx
6f613aefde861f962aa5d35ec399b959dd7b90f673b18f0695a521432ba2da96  app/check-token/page.tsx
0762153ea2350abbc8d9c4a3f3b544d9a1eed3f6184460b501f8efb28f960102  app/privacy/page.tsx
```

Hash ghi 09:21:23Z và 09:24:43Z giống hệt. `verify` không đổi so với vòng63.
