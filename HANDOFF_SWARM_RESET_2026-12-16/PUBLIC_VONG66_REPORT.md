# PUBLIC lane — vòng66: link ra ngoài (target/rel/new-tab/icon)

Owner: ui-public. Written 2026-12-17T11:08Z. Repo: `.../Hospital-Management-main`.
Scope: 4 file public. Không sửa source vòng này (0 vi phạm). Không đổi key i18n (parity 310).

Harness MỚI: `/home/vuduytien/.jcode/scratch/public_loop66/external65.cjs` (TSX AST).
Quét mọi `<a>`/`<Link>`: href ngoài origin (http(s)://, //host, mailto:, tel:), `target="_blank"`,
`rel` thiếu noopener/noreferrer, thiếu chỉ báo tab mới (aria-label hoặc text chứa new tab/tab mới),
và `<svg>` con không có `aria-hidden`.

## 1. ĐO TRƯỚC (và SAU — không có gì để sửa)

`LINKS=22 EXTERNAL=0 TARGET_BLANK=0 MISSING_REL=0 MISSING_NEWTAB_HINT=0 ICON_NOT_HIDDEN=0`

22 link gồm: 3 `<a href="#...">` (anchor trong trang chủ OPDs) + 19 `<Link>` nội bộ.
Toàn bộ href: `/`, `/check-token`, `/verify`, `/sections`, `/login/staff`, `#opds`,
`#how-it-works`, `#features`. Không có link ngoài domain, không `target="_blank"`, không `mailto:`.

Hệ quả theo 3 nhóm yêu cầu:
- rel `noopener noreferrer`: **không áp dụng** (0 link target blank) → 0 thiếu.
- chỉ báo screen reader "mở tab mới": **không áp dụng** (0 link mở tab mới) → 0 thiếu.
  `grep -i "newTab|new tab|opensIn|external|tab mới"` trong `lib/i18n.tsx` = 0 key, nên kể cả
  sau này có link ngoài cũng không được thêm key (parity 310).
- icon trang trí trong link: 0 `<svg>` trong 22 link → 0 icon thiếu `aria-hidden`.
  Hai ký tự trang trí là **text**, không phải icon element: `🔐` trong nav "Sign in" và `←`
  trong privacy "← Back to Home"; screen reader đọc chúng như ký tự. Muốn ẩn phải bọc span
  `aria-hidden` (đổi DOM/text) — không làm vì ngoài phạm vi và không có yêu cầu.

**Không sửa source.** `external65 after` giữ nguyên 0/0/0.

## 2. Chứng minh tổng (loop66)

| Harness | Exit | Kết quả |
|---|---|---|
| `loop66_replica.mjs` (MỚI, node --check 0, FRESH 9000000076 / OLD 9000000078) | 0 | **52/52** `{R1:9,R2:7,R3:15,R4:5,R5:16}` |
| `audit55_errorpaths.cjs` | 0 | 15/15 |
| `audit56_timer.cjs` | 0 | 16/16 |
| `audit57_post.cjs` | 0 | 5/5 (0 raw English) |
| `audit58_detail.cjs` (`PARITY_EXPECT=310`) | 0 | 36/36 |
| `a11y61.cjs` | 0 | **21/21**, tick-driven 0 |
| `contrast62.cjs after` | 0 | `TEXT_BELOW=0`, 221 pairs |
| `focus64.cjs after` | 0 | `TRUE_MISSING=0`, `MIN_CONTRAST=3.35` |
| `size65.cjs after` | 0 | `VIOLATION_24=0` |
| `external65.cjs after` | 0 | 0 external / 0 blank / 0 missing |

`eslint` 4 file: 10:58:23Z → 10:59:29Z, **EXIT 0** (66 s).
Parity: **620 entries = 310 × 2**, 0 lệch. `.next/lock` absent đầu + cuối. Không build/browser.

### Ghi chú `tsc` (cross-lane, đã tự hết)

- 10:57:35Z `tsc --noEmit` toàn dự án = **EXIT 2**, nhưng lỗi nằm ở
  `app/queue/[id]/QueueClient.tsx:140/145/265` và `app/register/page.tsx:180/194` (TS2345,
  `t(queueErrorKey(...))` truyền `string` vào `TranslationKey`). Hai file này có mtime 10:51:59Z,
  do lane khác sửa giữa lúc đó; lane Public không đụng.
- Kiểm riêng 4 file owned bằng tsconfig tạm (`public_loop66/tsconfig.public.json`,
  `include: []`, chỉ 4 file): **SCOPED_TSC_EXIT=0**.
- 11:06:40Z chạy lại `tsc --noEmit` toàn dự án: **GLOBAL_TSC_NOW_EXIT=0** — lỗi cross-lane
  là trạng thái giữa-edit, đã biến mất; không cần can thiệp.

## 3. Hash

Không đổi so với vòng65 (không sửa source):

```
d421b9bc5ac45e3cb88a2ae7bb58184b9cc302fc23b5ad7bc0c1bf7518cb1927  app/opds/page.tsx
9c96250bec7e0505b29151fbf256b7456dfd4dbb4b48126db80b68db17301d7b  app/verify/page.tsx
c588058e19d9c9f1b83e5d4b6cda0e5ace7de53c2e77e38f65c4d3f526f60da0  app/check-token/page.tsx
70377dbd8717ecf504f4d8e9b395f4a25648dbed0e778e0b867c9c166e5ef21b  app/privacy/page.tsx
```

Hash ghi 10:55:51Z và 10:57:38Z giống hệt.
