# A11Y vòng 69 — adoption cuối + quét xung đột ARIA (lane UX-A11Y)

Snapshot: **2026-12-17 08:36:19Z**. Read-only với file lane khác; không browser; không build.
Cây vẫn đang được sửa song song.

## 1. Hồi quy — `a11y_v69_regress.mjs` (EXIT:0 failures=0, 1.1 s)

| Kiểm tra | Kết quả |
|---|---|
| 404 | `t()`=3, hardcoded=0 |
| parity | EN=309 HI=309, enOnly/hiOnly=0 |
| placeholder dictionary | 15 key, mismatch=0 |
| placeholder call site | 15 key, **21 site** (v68: 20; +1 site hợp lệ mới), MISSING=0 EXTRA=0, 0 site thiếu vars |
| hostile keys | 12/12 trả đúng key |
| vars contract | 7/7 (`{language}` không thay lần 2, `{{x}}`/`$&`/`$1` nguyên vẹn, null/undefined → "") |
| P1 | 7/7 giá trị; getItem throw → fallback memory `hi` |
| listener | add 2; key khác 0; đúng key 1; custom 2; cleanup 0 |
| setLocale | A1 1 write+1 dispatch+memory hi; A2 0/0; A3 `fr` 0/0 memory en; A4 same 0/0 |
| 2x2 replica | 4 cell, 1 active/locale, 4/4 aria-label nêu đích |

## 2. Adoption — ruler vòng69 (`a11y_v69_measure.mjs`)

Ruler mới phân loại: `covered` (có live ngay/forward), `FALSE POSITIVE` (live nằm ở ancestor mà
cửa sổ cũ không thấy, hoặc `role={…alert|status…}`), `TRUE MISSING` (không có live thật).

| Khu vực | covered | TRUE | FP | control thiếu/tổng | baseline v67 (R/C) |
|---|---|---|---|---|---|
| home | 0 | 0 | 0 | 0/4 | 0/0 |
| sections | 0 | 0 | 0 | 0/3 | 0/0 |
| login | 1 | 0 | 0 | 0/3 | 0/0 |
| queue | 3 | 0 | 0 | 8/8 | 3/8 |
| register | 1 | 3 | 0 | 2/2 | 4/2 |
| opds | 1 | 4 | 0 | 5/5 | 4/5 |
| verify | 1 | 0 | 0 | 4/4 | 1/4 |
| check-token | 1 | 0 | 1 | 1/1 | 1/1 |
| privacy | 0 | 0 | 0 | 0/0 | 0/0 |
| admin | 1 | 0 | 6 | 0/3 | 6/3 |
| doctor | 2 | 1 | 1 | 0/12 | 4/12 |
| hospital | 2 | 0 | 0 | 0/12 | 2/12 |
| clinic-2d | 0 | 0 | 0 | 0/21 | 0/0 |
| **TỔNG** | **13** | **8** | **8** | **20/78** | **25/47** |

Đọc đúng bảng: baseline v67 “25” là **raw uncovered của ruler cũ**, trong đó nay 13 vùng đã có live,
8 vùng hoá ra **luôn có live** (ruler cũ bỏ sót), còn **8 TRUE MISSING** thực sự chưa được xử lý.
Control thiếu ring: **47 → 20**.

### TRUE MISSING còn lại (file:line)

| file:dòng | loại | ghi chú |
|---|---|---|
| `app/register/page.tsx:287` | field name | đã có `id="name-error"` + `aria-describedby` trên input; thiếu `role="alert"` nếu muốn đọc ngay khi submit |
| `app/register/page.tsx:330` | field age | như trên (`age-error`) |
| `app/register/page.tsx:415` | field department | như trên (`department-error`) |
| `app/opds/page.tsx:414` | loading (stat) | `{loading ? "..." : activeOpdsCount}`; container không `aria-busy`/live |
| `app/opds/page.tsx:426` | loading (stat) | tương tự |
| `app/opds/page.tsx:438` | loading (stat) | tương tự |
| `app/opds/page.tsx:539` | loading (skeleton) | grid chỉ có `aria-busy={loading}`; thiếu `role="status"` |
| `app/doctor/page.tsx:708` | loading (button) | nút Call Next có `aria-busy`; text “Calling Patient...” không live |

### FALSE POSITIVE (không cần sửa, chỉ để đối chiếu)
`check-token:179` (nút có `aria-live="polite"`), `admin:428/438/450/460/470` + `admin:757`
(trong grid `role="status"` / td `role="status"`), `doctor:524` (div cha `role={…alert/status…}`).

### Control thiếu focus-visible (20)
queue 8 (`:275,352,361,398,407,435,450,459`), register 2 (`:519,540`), opds 5
(`:308,314,320,499,524`), verify 4 (`:218,279,288,305`), check-token 1 (`:173`).

## 3. Quét xung đột ARIA — `a11y_v69_aria_scan.mjs` (self-test PASS, 36 live element)

| Loại | Số ca | Chi tiết |
|---|---|---|
| (a) cùng element `role="alert|status|log"` + `aria-live="off"` | **0** | |
| (b) live lồng trong live | **0** | |
| (b2) `aria-live="off"` nằm TRONG một live ancestor | **6** | `app/admin/page.tsx:427,437,449,459,469,479` — đều là `<p aria-live="off">` trong grid `role="status"` tại `:422` |
| (c) `aria-describedby` trỏ id không tồn tại | **0** | mọi token (`name-error`,`age-error`,`department-error`,`clinic-2d` ids) đều có `id` cùng file |
| (d) `id` trùng trong cùng file | **0** | kể cả SVG gradient `patientFlow`,`demoRequested`,`demoAdmitted` |

**Đề xuất cho Ops (admin):** grid `:422` đang `role="status" aria-busy={loading}` trong khi 6 số liệu
con đều `aria-live="off"` — hai ý định mâu thuẫn (vừa muốn đọc cả grid vừa muốn tắt từng số). Chọn một:
bỏ `role="status"` khỏi grid và giữ `aria-busy` (khuyến nghị, tránh đọc 6 số mỗi lần poll), hoặc bỏ
`aria-live="off"` ở 6 con nếu thật sự muốn announce toàn grid.

## 4. Verify

| Lệnh | Kết quả |
|---|---|
| `node --check` 3 script v69 | PASS |
| `node a11y_v69_regress.mjs` | EXIT:0, failures=0, 1.1 s |
| `node a11y_v69_measure.mjs` | EXIT:0, 0.5 s |
| `node a11y_v69_aria_scan.mjs` | EXIT:1 **có chủ đích** (6 ca b2); self-test PASS |
| `./node_modules/.bin/tsc --noEmit` | EXIT:0, 0 dòng lỗi, **29.77 s** |
| `./node_modules/.bin/eslint lib/i18n.tsx components/LanguageSwitcher.tsx` | EXIT:0, 0 output, **40.51 s** |
| `next build` | không chạy |

Hash không đổi (không sửa file vòng này): `lib/i18n.tsx 748d7e52…`, `components/LanguageSwitcher.tsx 74ee70dc…`.
