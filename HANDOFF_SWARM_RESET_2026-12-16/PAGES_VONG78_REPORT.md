# PAGES VÒNG 78 REPORT — Footer /opds 320px + map lỗi mạng/timeout

Ngày: 2026-12-19. Lane: UI-PAGES. Repo: `/mnt/d/Hospital-Management-main/Hospital-Management-main/frontend`.
Chỉ sửa 3 file thuộc ownership: `app/opds/page.tsx`, `app/register/page.tsx`, `app/queue/[id]/QueueClient.tsx`. Không sửa `lib/i18n.tsx`, `components/*`, `lib/api.ts`, không build/commit/xoá `.next`.

## 1. Bảng fix

| File:line | Lỗi | Sửa | Control âm |
|---|---|---|---|
| `frontend/app/opds/page.tsx:768` | F3: hàng link footer `<div className="flex items-center gap-6 ...">` không wrap, `gap-6` (24px×4) làm link "All Portals" vượt 320 (đo browser: scrollWidth 371/331 vs 320) | `flex flex-wrap items-center gap-x-4 gap-y-2 sm:gap-6 text-xs text-ink-subtle font-medium`. Giữ nguyên 5 link, href, thứ tự, class link, aria. Mobile gap 16px ngang + 8px dọc; từ `sm` trở lên giữ `gap-6` như cũ | Đổi lại `flex items-center gap-6` → `checks_v78.mjs` FAIL 2 check (F3 wrap + F3 no non-wrapping gap-6), exit 1; khôi phục → exit 0 |
| `frontend/app/register/page.tsx:10,22-23` | F4: `registerErrorMessage` lộ `TypeError.message` = "Failed to fetch" ra UI; nhánh `TimeoutError` trả `register.errorGeneric` thay vì key timeout | Import `isNetworkError, isTimeoutError` từ `@/lib/api`. `isNetworkError(error)` → `t("login.errorUnreachable")`; `isTimeoutError(error)` → `t("common.errorTimeout")`; các lỗi khác giữ `error.message` (đã là key dịch từ `throw new Error(t(...))`) rồi fallback `register.errorGeneric` | (a) network → `register.errorGeneric`: FAIL "register maps network -> login.errorUnreachable", exit 1; (b) timeout → `register.errorGeneric`: FAIL "register maps timeout -> common.errorTimeout", exit 1; khôi phục → exit 0 |
| `frontend/app/queue/[id]/QueueClient.tsx:7,190-194,300-306` | F4: `handleCancelVisit` catch đưa `err.message` ("Failed to fetch") ra `actionError`; nhánh timeout chưa map; catch `fetchQueueData` chỉ check `instanceof TypeError` | Import `isNetworkError, isTimeoutError`. Cancel: `isNetworkError` → `login.errorUnreachable`; `isTimeoutError` → `common.errorTimeout`; còn lại giữ `err.message` / `queue.cancelFailed`. Load catch: `isNetworkError` → `login.errorUnreachable`; `isTimeoutError` → `common.errorTimeout`; còn lại `queue.errorLoad` | (c) bỏ nhánh timeout ở cancel: FAIL "queue cancel maps timeout -> common.errorTimeout", exit 1; (d) bỏ nhánh timeout ở load: FAIL "queue load catch maps timeout too", exit 1; khôi phục → exit 0 |

Rà thêm trong ownership (grep `catch|\.message|setError|setMessage`): `verify/page.tsx` (catch → `verify.errorUnreachable`, đã map sẵn), `check-token/page.tsx` (catch → `verify.errorUnreachable`), `doctor/page.tsx` (dùng `isTimeoutError`/key sẵn có, không render `err.message`), `hospital/page.tsx`, `admin/page.tsx`, `login/[section]/SectionLoginClient.tsx`, `opds/page.tsx` đều map sang key i18n, không lộ `err.message`. Không có chỗ nào khác cần sửa.

Ghi chú F3 các container khác của `/opds`: đã grep `gap-6|whitespace-nowrap|min-w-|w-[|overflow-x` — các `grid gap-6` (dòng 553/602/660) là grid 1 cột ở mobile nên không tràn; `whitespace-nowrap` ở header chỉ nằm trong nút sign-in icon-only (`md:hidden`, text ẩn dưới `sm`) và nút CTA `hidden ... sm:inline-block`; không có width cứng. Chỉ footer cần sửa.

## 2. Control âm (mutation → gate FAIL exit 1 → khôi phục)

Log: `/home/vuduytien/.jcode/scratch/pages78/control_*.out`

| Control | Mutation | Exit | FAIL |
|---|---|---|---|
| F3_opds_footer_no_wrap | footer trả về `flex items-center gap-6` | 1 | 2 (`F3 opds footer link row wraps + mobile gap`, `F3 opds no non-wrapping gap-6 link row left`) |
| F4a_register_network_raw | `isNetworkError` → `register.errorGeneric` | 1 | 1 (`F4 register maps network -> login.errorUnreachable`) |
| F4b_register_timeout_raw | `isTimeoutError` → `register.errorGeneric` | 1 | 1 (`F4 register maps timeout -> common.errorTimeout`) |
| F4c_queue_cancel_timeout_raw | bỏ nhánh `isTimeoutError` ở cancel | 1 | 1 (`F4 queue cancel maps timeout -> common.errorTimeout`) |
| F4d_queue_load_timeout_raw | bỏ nhánh `isTimeoutError` ở load catch | 1 | 1 (`F4 queue load catch maps timeout too`) |
| F4e_missing_i18n_key | `common.errorTimeout` → `common.doesNotExistV78` | 1 | 2 (`I2 ... missing=common.doesNotExistV78`, F4 timeout) |

Sau khôi phục: `checks_v78.mjs` → `CHECKS: 103 FAILURES: 0`, `GATE_EXIT:0`.

## 3. Gate

| Gate | Kết quả | Ghi chú |
|---|---|---|
| `checks_v77.mjs` (bản gốc `scratch/pages76`) | exit 1; 86 PASS / 3 FAIL | 3 FAIL chỉ do predicate i18n cũ: `sha f1951207`/`837 keys` trong khi coordinator đã nâng `lib/i18n.tsx` lên `838 keys` sha `a671b803` (file i18n không do lane này sửa). Không có FAIL nào khác. |
| `checks_v78.mjs` (copy từ v77, cập nhật predicate i18n 838/a671b803 + thêm F3/F4) | exit 0; `CHECKS: 103 FAILURES: 0` | Không nới tiêu chí sản phẩm; chỉ cập nhật số key/hash dict hiện hành và bổ sung check cho fix vòng 78. |
| `gate77.mjs` (palette G8, a11y, content guard G10, i18n G9, …) | exit 1; 283 PASS / 2 FAIL | 2 FAIL có sẵn từ baseline ở `app/hospital/page.tsx` (gate cũ tìm `<header>` nhưng hospital dùng `div` top bar — checks_v77 đã dùng `between("return (", "{error && (")` và PASS). Lane này không sửa hospital. Palette G8 của cả 11 file PASS. |
| i18n dict thật EN+HI | 838 key EN, 838 key HI, parity OK, key dùng: `login.errorUnreachable`, `common.errorTimeout`, `register.errorGeneric`, `queue.errorLoad`, `queue.cancelFailed` tồn tại non-empty cả EN+HI | sha256 `lib/i18n.tsx` = `a671b80343b40ac879acd396e964ccbdce1b9d5d60c659a931ed0bb9ce309743` |
| Content guard | 0 placeholder (không TODO/FIXME/Lorem/token placeholder) | PASS trong checks_v77/v78 G10 |
| `node node_modules/typescript/bin/tsc --noEmit` | exit 0, 0 dòng lỗi | log `scratch/pages78/tsc.out` rỗng |
| `./node_modules/.bin/eslint` trên 13 file lane | exit 0, 0 dòng | log `scratch/pages78/eslint.out` rỗng |

## 4. sha256 các file sửa

```
f5bc0904775c1a4b2cd73704ad3b51499cde6cc739c3198691fc603baa34d0cd  frontend/app/opds/page.tsx
6e46056d121fb47246696ff1c410fcd200aa99345d306d989b68836c1d9be7f0  frontend/app/register/page.tsx
4939f4606f2e9a4ee4f84142d75e4eabef171d92cae4d883e28d9f8ee5d23b2a  frontend/app/queue/[id]/QueueClient.tsx
```

Lưu ý: không có browser trong lane này; đo `scrollWidth <= 320` ở 320/360/390/414 EN+HI do coordinator chạy sau build.
