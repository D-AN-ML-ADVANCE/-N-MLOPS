# PUBLIC lane — vòng65: kích thước vùng chạm (WCAG 2.5.8 ≥24px, mục tiêu 44px)

Owner: ui-public. Written 2026-12-17T10:49Z. Repo: `.../Hospital-Management-main`.
Scope: 4 file public. Không sửa `lib/i18n.tsx`, không đổi text/key/DOM structure/màu.

Harness MỚI: `/home/vuduytien/.jcode/scratch/public_loop65/size65.cjs` (TSX AST).
Suy kích thước từ `h-*/min-h-*/w-*/min-w-*/p-*/px-*/py-*/text-*` + kích thước icon con.
Input mặc định ≥24px cao. Inline link trong câu (`<p>` ancestor hoặc `inline`/`inline-block`)
được miễn trừ 2.5.8 và liệt kê riêng.

## 1. ĐO TRƯỚC

`INTERACTIVE=32 VIOLATION_24=6 UNDER_44=19 UNRESOLVED_W=24 INLINE_TEXT=2`

6 vi phạm <24 (đều là link text nav/footer, cao 20px do `text-sm` mà không có padding):

| file:dòng | control | cao × rộng |
|---|---|---|
| opds:308 | `<a>` nav Live OPDs | 20 × ? |
| opds:314 | `<a>` nav How it works | 20 × ? |
| opds:320 | `<a>` nav Features | 20 × ? |
| opds:326 | `<Link>` nav Check Token | 20 × ? |
| check-token:92 | `<Link>` Back home | 20 × ? |
| privacy:57 | `<Link>` Back to Home | 20 × ? |

2 inline link (check-token:158/193) thuộc diện miễn trừ inline-in-sentence. Không có
icon-only control nào trong 4 file (LanguageSwitcher là component của lane khác).
24 control có width không suy ra được từ class (link text phụ thuộc nội dung) → UNRESOLVED_W.

## 2. SỬA

6 control trên: thêm `inline-flex items-center min-h-[24px]` (padding tương đương theo chỉ đạo).
Không đổi màu, text, key, DOM structure. Không có control nào cần `min-h-11 min-w-11` vì
không có icon-only.

## 3. ĐO SAU

`INTERACTIVE=32 VIOLATION_24=0 UNDER_44=19 UNRESOLVED_W=24 INLINE_TEXT=2`

UNDER_44 còn 19 — **cố ý giữ**, lý do từng nhóm:
- 6 nav/footer text link vừa sửa: đúng 24px (đạt mức tối thiểu; mục tiêu 44 không bắt buộc
  cho link text có khoảng cách).
- opds:294 / check-token:78 logo: suy ra 24 từ class nhưng thực tế cao 40 (`h-10` của icon con) —
  giới hạn harness (chỉ đọc class của chính control).
- opds:332 (28), 342 (32), 358 (40), 499 refresh (34), 524 retry (32), verify:288 resend (40):
  button/link text có padding hiển thị, không phải icon-only; giữ để không phá header/dòng.
- 5 footer link (755/758/761/764/767): 24px, text nav.

Không còn vi phạm 24px. Width unresolved là link text — chiều rộng do nội dung quyết định,
luôn ≥ chiều cao chữ; không có control nào có width cố định <24.

## 4. Hồi quy (loop65)

Gate parity đã cập nhật **309 → 310** vì A11y thêm `a11y.skipToContent` (đúng cảnh báo của
coordinator). `audit58_detail.cjs` bản loop65 đọc `PARITY_EXPECT` (default 310) và vẫn assert
mỗi key có đủ EN+HI; bản gốc 309 trong loop58 giữ nguyên lịch sử.

| Harness | Exit | Kết quả |
|---|---|---|
| `loop65_replica.mjs` (MỚI, node --check 0, FRESH 9000000071 / OLD 9000000073) | 0 | **52/52** `{R1:9,R2:7,R3:15,R4:5,R5:16}` |
| `audit55_errorpaths.cjs` | 0 | 15/15 |
| `audit56_timer.cjs` | 0 | 16/16 |
| `audit57_post.cjs` | 0 | 5/5 (0 raw English) |
| `audit58_detail.cjs` | 0 | 36/36, `D.parity.310` |
| `a11y61.cjs` | 0 | **21/21**, tick-driven 0 |
| `contrast62.cjs after` | 0 | `TEXT_BELOW=0`, 221 pairs |
| `focus64.cjs after` | 0 | `TRUE_MISSING=0`, `MIN_CONTRAST=3.35` |
| `size65.cjs after` | 0 | `VIOLATION_24=0` |

`tsc --noEmit`: 10:45:00Z → 10:45:51Z, **EXIT 0** (51 s).
`eslint` 4 file: 10:45:51Z → 10:46:54Z, **EXIT 0** (63 s).
Parity: **620 entries = 310 key × 2**, 0 lệch. `.next/lock` absent đầu + cuối. Không build/browser.

Ghi chú harness: lần chạy đầu phân loại `inline-flex` là inline (miễn trừ) làm sai số; đã sửa
regex chỉ nhận `inline`/`inline-block`/`<p>` rồi đo lại — khai báo rõ, không nới tiêu chí.

## 5. Hash (cây cuối, giao coordinator build)

```
d421b9bc5ac45e3cb88a2ae7bb58184b9cc302fc23b5ad7bc0c1bf7518cb1927  app/opds/page.tsx
9c96250bec7e0505b29151fbf256b7456dfd4dbb4b48126db80b68db17301d7b  app/verify/page.tsx  (không đổi)
c588058e19d9c9f1b83e5d4b6cda0e5ace7de53c2e77e38f65c4d3f526f60da0  app/check-token/page.tsx
70377dbd8717ecf504f4d8e9b395f4a25648dbed0e778e0b867c9c166e5ef21b  app/privacy/page.tsx
```

Hash ghi 10:41:46Z và 10:46:54Z giống hệt.
