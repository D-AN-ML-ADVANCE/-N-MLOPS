# PUBLIC lane — vòng67: skip link + landmark cho 4 trang public

Owner: ui-public. Written 2026-12-17T12:07Z. Repo: `.../Hospital-Management-main`.
Scope: 4 file public. Pattern copy nguyên `app/page.tsx:108-120`. Không sửa `lib/i18n.tsx`
(parity 310), không đổi màu/layout/text khác.

Harness MỚI: `/home/vuduytien/.jcode/scratch/public_loop67/skip67.cjs` (TSX AST).

## 1. ĐO TRƯỚC (11:13Z, grep + AST trên cây v66)

| Trang | skip link | `<main>` | id="main" | `<nav>` | aria-label | link (nav/footer) |
|---|---|---|---|---|---|---|
| opds | không | 1 | không | 1 | không | 22 (nav 5, footer 5) |
| check-token | không | 1 | không | 0 | – | 5 (header 2) |
| privacy | không | 1 | không | 0 | – | 2 |
| verify | không | **2** (Suspense fallback + page) | không | 0 | – | 0 |

⇒ 0/4 trang có skip link; 0/4 có `#main`; verify có 2 `<main>` trong source.

## 2. SỬA

- Thêm đúng pattern Home: `<a href="#main">` là phần tử focusable đầu tiên, class
  `absolute left-4 top-4 z-50 -translate-y-24 … focus:translate-y-0
  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500
  focus-visible:ring-offset-2`, nhãn `t("a11y.skipToContent")` (key sẵn có).
- `<main id="main" className="…">` (giữ nguyên class cũ) bọc nội dung; return đổi sang fragment.
- `app/verify/page.tsx`: fallback của Suspense đổi `<main …/>` → `<div …/>` để mỗi trang còn
  đúng 1 `<main>` trong source (cùng class, không đổi hiển thị).
- `app/privacy/page.tsx` là **server component**, `t()` là client-only nên nhãn dùng đúng giá trị
  EN của dict: `Skip to main content` (không thêm key; đã ghi chú trong code).
- Không đổi text/key/DOM ngoài fragment + skip anchor; không đổi màu/layout.

Nav của opds vẫn **chưa có aria-label**: dict không có key phù hợp và vòng này cấm thêm key.
Ghi nhận là deferral cần quyết định (thêm key `a11y.mainNav` sẽ đổi parity 310→311).

## 3. ĐO SAU

`SUMMARY pages=4 skipFirst=4 fails=0` (`SKIP67_EXIT:0`), mỗi trang:
- `oneMain` PASS (1), `mainId` = "main", `firstIsSkipLink` PASS (`<a href="#main">` là focusable đầu),
  `skipHiddenUntilFocus` PASS (`-translate-y-24` + `focus:translate-y-0`), `skipLabel` PASS,
  `targetExists` PASS.
- **Control**: xoá `id="main"` khỏi source trong bộ nhớ → `targetExists` FAIL cho cả 4
  (`controlWithoutIdFails` PASS), chứng minh test không phải tautology.

Landmark sau sửa: opds 1 main/1 nav/18 link (footer 5); check-token 1 main/5 link;
privacy 1 main/2 link; verify 1 main/1 link (skip).

## 4. Hồi quy (loop67)

| Harness | Exit | Kết quả |
|---|---|---|
| `loop67_replica.mjs` (MỚI, node --check 0, FRESH 9000000081 / OLD 9000000083) | 0 | **52/52** `{R1:9,R2:7,R3:15,R4:5,R5:16}` |
| `audit55_errorpaths.cjs` | 0 | 15/15 |
| `audit56_timer.cjs` | 0 | 16/16 |
| `audit57_post.cjs` | 0 | 5/5 |
| `audit58_detail.cjs` (`PARITY_EXPECT=310`) | 0 | 36/36 |
| `a11y61.cjs` | 0 | **21/21**, tick-driven 0 |
| `contrast62.cjs after` | 0 | `TEXT_BELOW=0` (225 cặp; skip link 5.17:1) |
| `focus64.cjs after` | 0 | `TRUE_MISSING=0`, `MIN_CONTRAST=3.35` |
| `size65.cjs after` | 0 | `VIOLATION_24=0` (UNDER_44=23: skip link 40px + 19 cũ) |
| `external65.cjs after` | 0 | 0 external / 0 blank / 0 missing |
| `skip67.cjs after` | 0 | 4/4 skip-first, control fail đúng |

`eslint` 4 file: 11:36:54Z → 11:41:16Z, **EXIT 0**. Parity: **620 = 310 × 2**, 0 lệch.
`.next/lock` absent đầu + cuối. Không build/browser.

### Ghi chú `tsc` (cross-lane)

- 11:36:12Z global `tsc --noEmit` = **EXIT 1** với đúng 1 lỗi:
  `app/doctor/page.tsx(547,27): error TS2304: Cannot find name 't'` — file của lane Doctor, mtime
  giữa-edit; lane Public không đụng.
- Scoped tsc 4 file owned (`public_loop66/tsconfig.public.json`, `include: []`):
  **SCOPED_TSC_EXIT=0**.
- Chạy lại global 11:43:44Z: **EXIT 0** (log rỗng) — lỗi giữa-edit đã hết.

Harness note (khai báo): `focus64` lần đầu báo 4 FAIL vì skip link là sibling của `<main>` nên
không có bg ancestor. Đã bổ sung fallback "nền trang = bg-* của `<main>`" rồi đo lại:
ring trên #f8fafc = 3.52:1, trên #f6f9fc = 3.48:1 (đạt ≥3). Không nới tiêu chí, chỉ sửa
điểm mù của ruler; MIN_CONTRAST vẫn 3.35.

## 5. Hash (cây cuối, giao coordinator build)

```
17fb5639252ee25a4643d0970e96784a69516f54ca65270cff6b92fd8adcfbae  app/opds/page.tsx
9d088f125db05e63bac554d175a14b3176dd3179a9e50476b52bd04042ca7b47  app/verify/page.tsx
012b41042b29ce108465d6853607bb73707e6786aace31592e63d2dd632b3cac  app/check-token/page.tsx
49eca1ec317bdd46b84a9a3ab9978e9fc6a6cf6e7c70871203560e996829120a  app/privacy/page.tsx
```

Hash ghi 11:22:17Z và 11:41:16Z giống hệt.
