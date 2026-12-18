# PUBLIC lane — vòng73: CONTRAST AUDIT sau sweep (token-aware, 4 file owned)

Owner: ui-public. Ghi 2026-12-18T15:02Z. Repo `.../Hospital-Management-main/frontend`.
File owned: `app/opds/page.tsx`, `app/verify/page.tsx`, `app/check-token/page.tsx`, `app/privacy/page.tsx`.
Không sửa source vòng này (0 cặp dưới ngưỡng → không cần fix). Không build, không browser.
`.next/lock` absent (15:00:31Z / 15:01Z). Build coordinator `1Er-aHFILbQIjz8vjx0IC` không chạy lại ở đây.

## 0. Hash (không đổi từ v72)

| File | Hash |
|---|---|
| `app/opds/page.tsx` | `816b25c23c69a379abbffa169b9f177224d5f245ae83904d82ea0e616c58bb43` |
| `app/verify/page.tsx` | `6cdef7f44e5daf8ef8955cda20fd9ba34f1cac5ae46320790cd5d00fd2a06c68` |
| `app/check-token/page.tsx` | `32b9453e48efa9025ff80c5d0b2277417bf64609f7eb27cf067c21647846d209` |
| `app/privacy/page.tsx` | `89ca7070df0396aa4758949758cd737cc70a13c34d9d01152af2545a765dff59` |
| `app/globals.css` (protected) | `e0d8e6ad4d8ad2ee159831290a4a02c0f5939e73abeb4315f00755e764c3985e` |
| `lib/i18n.tsx` (protected) | `bdbcb934a5a75b0b4b6c0c771bda6346130ba09cd6a0692a2e9b14c26981b0e6` |
| `components/SkipLink.tsx` (protected) | `f3dc44cbbcdbedc5737b6bafcfe68782eddc3f0daa3bd50bca5444e84dd4a42f` |

## 1. Đo — `contrast62_v73.cjs` (node --check 0, EXIT 0)

Token-aware: resolve class token (`bg-canvas`, `bg-surface`, `bg-surface-muted`, `text-ink`, …) từ
hex thật trong `app/globals.css`; class Tailwind khác resolve từ swatch thật `tailwindcss/theme.css`
(oklch→sRGB). Ancestor-aware TSX AST, alpha composite `/NN`, ngưỡng 4.5:1 text thường / 3:1 large text
và non-text. Chạy trên 4 file sau sweep và trên snapshot trước sweep (`tree_before72/`).

```
PAIRS_RESOLVED=217 TEXT_BELOW=0 NON_TEXT_BELOW=0 UNRESOLVED=4
LITERAL_TEXT_LT_4.5=0 LITERAL_NON_TEXT_LT_3=0 MIN_RATIO=4.51
TOKEN_BG_PAIRS=96 TOKEN_BG_MIN=4.55
```

- **217 cặp** resolved (trước = sau; 2 file ratios dump byte-identical `RATIOS_IDENTICAL`).
- **0 cặp text < 4.5** (kể cả literal, không chỉ theo ngưỡng large-text 3:1).
- **0 cặp non-text < 3**.
- **MIN_RATIO = 4.51**: `app/privacy/page.tsx:115` `text-ink-subtle` (#62748e) on body `bg-[#f6f9fc]`
  (cũng :60, :78 cùng 4.51).
- Nền token: **96 cặp resolved** dùng `bg-canvas` / `bg-surface` / `bg-surface-muted` (trước sweep: 0
  cặp vì chưa dùng token); min **4.55** tại `app/opds/page.tsx:486` `text-ink-subtle` on `bg-canvas`
  (#62748e on #f8fafc). Unique pairs: 4 `bg-canvas`, 28 `bg-surface`, 1 `bg-surface-muted`.

### Bảng cặp dưới ngưỡng

**Text < 4.5: 0 cặp**

| file:dòng | cặp | ratio |
|---|---|---:|
| (none) | — | — |

**Non-text < 3: 0 cặp**

| file:dòng | cặp | ratio |
|---|---|---:|
| (none) | — | — |

### Gần ngưỡng (tham khảo, tất cả PASS ≥ 4.5)

| file:dòng | cặp | ratio |
|---|---|---:|
| `app/privacy/page.tsx:115` | `text-ink-subtle` on `bg-[#f6f9fc]` | 4.51:1 |
| `app/privacy/page.tsx:60` | `text-ink-subtle` on `bg-[#f6f9fc]` | 4.51:1 |
| `app/privacy/page.tsx:78` | `text-ink-subtle` on `bg-[#f6f9fc]` | 4.51:1 |
| `app/opds/page.tsx:527` | `text-white` on `bg-rose-600` | 4.53:1 |
| `app/opds/page.tsx:486` | `text-ink-subtle` on `bg-canvas` | 4.55:1 |
| `app/check-token/page.tsx:206` | `text-ink-subtle` on `bg-slate-50/80` | 4.55:1 |
| `app/opds/page.tsx:655` | `text-ink-subtle` on `bg-slate-50/50` | 4.68:1 |
| `app/opds/page.tsx:303` | `text-ink-subtle` on `bg-white/90` | 4.76:1 |

## 2. UNRESOLVED (không kết luận; không có nền resolve được trong component)

| file:dòng | element | text class SAU | text class TRƯỚC | lý do |
|---|---|---|---|---|
| `app/verify/page.tsx:159` | `<p>` | `text-blue-600` | `text-blue-600` | không có bg ancestor trong cùng component |
| `app/verify/page.tsx:163` | `<h1>` | `text-slate-950` | `text-slate-950` | không có bg ancestor trong cùng component |
| `app/verify/page.tsx:167` | `<p>` | `text-ink-muted` | `text-slate-600` | không có bg ancestor trong cùng component |
| `app/verify/page.tsx:340` | `<p>` | `text-ink-subtle` | `text-slate-500` | không có bg ancestor trong cùng component |

- **4 UNRESOLVED trước == 4 UNRESOLVED sau** (cùng file:dòng/element; :167 và :340 chỉ đổi tên class
  do sweep `text-slate-600→text-ink-muted`, `text-slate-500→text-ink-subtle`).
- **Không có UNRESOLVED mới** do token nền: cả 4 không liên quan token bg; không có cặp nào bị mất nền
  vì sweep. (Giới hạn harness đã khai ở v71: ancestor ngoài component không resolve; không kết luận.)

## 3. Sửa

**0 cặp < 4.5 / < 3 → không sửa source.** Hash 4 file giữ nguyên như v72.

## 4. Gate suite (`gates73.txt`, 15:00:03Z, lock absent)

| Harness | Exit | Kết quả |
|---|---:|---|
| `v72_palette_proof.cjs` (vẫn dùng snapshot trước sweep) | 0 | **10/10** (hex 12/12, byte-exact, contrast before==after, 2 control) |
| `loop69_replica.mjs` | 0 | **52/52** `{R1:9,R2:7,R3:15,R4:5,R5:16}` |
| `skip68.cjs after` | 0 | **4/4** + control nội bộ ×4 |
| `skip68.cjs control` | 0 | 4/4 |
| `audit55_v69.cjs` | 0 | 15/15 |
| `audit56_timer.cjs` | 0 | 16/16 |
| `audit57_post.cjs` | 0 | 5/5, `rawEnglish=0` |
| `audit58_v69.cjs` (`PARITY_EXPECT=674`) | 0 | **36/36** |
| `a11y61_v72.cjs` | 0 | **21/21** |
| `contrast62_v73.cjs after` | 0 | `PAIRS_RESOLVED=217 TEXT_BELOW=0 NON_TEXT_BELOW=0 UNRESOLVED=4`; `LITERAL_TEXT_LT_4.5=0 LITERAL_NON_TEXT_LT_3=0 MIN_RATIO=4.51`; `TOKEN_BG_PAIRS=96 TOKEN_BG_MIN=4.55` |
| `focus64_v72.cjs after` | 0 | `TRUE_MISSING=0 MIN_CONTRAST=3.35 CONTRAST_BELOW_3=0` |
| `size65.cjs after` | 0 | `VIOLATION_24=0` |
| `external65.cjs after` | 0 | `LINKS=22 EXTERNAL=0 TARGET_BLANK=0 MISSING_REL=0 MISSING_NEWTAB_HINT=0 ICON_NOT_HIDDEN=0` |

## 5. Kiểm tra toàn project

- `./node_modules/.bin/tsc --noEmit` TOÀN project: **EXIT 0**, 0 dòng, **33 s** (15:01Z).
- `./node_modules/.bin/eslint` 4 file owned: **EXIT 0**, 0 dòng, **38 s** (15:01Z).
- `.next/lock`: absent trước (15:00:31Z) và sau.
- Không chạy `next build`; không claim browser; không xóa/kill lock.

## 6. Artifacts (`$JCODE_SCRATCH_DIR/public_loop73/`)

`contrast62_v73.cjs`, `contrast_after.log`, `contrast_before.log`, `ratios_after.txt`, `ratios_before.txt`,
`run_gates73.sh`, `gates73.txt`, `*.log`, `tsc.log`, `eslint.log`.
