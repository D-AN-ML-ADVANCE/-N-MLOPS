# A11Y vòng 71 — đo lại sau làn sóng adopt #2 (lane UX-A11Y)

Snapshot: **2026-12-17 09:06:12Z**. Read-only với file lane khác; không browser; không build.

## 1. Hồi quy — `a11y_v71_regress.mjs` (EXIT:0, 12 assertion, 1.12 s)

404 `t()`=3/cứng=0 · parity EN=309 HI=309, enOnly/hiOnly=0 · placeholder 15 key/21 site,
MISSING=EXTRA=0 · 12 hostile · vars 7/7 · P1 7/7 + throw → memory · listener 2/0/1/2/0 ·
setLocale A1 1/1/hi, A2 0/0, A3 0/0, A4 0/0 · 2x2 = 4 cell, 1 active/locale, 4/4 nêu đích.

## 2. Adoption — `a11y_v71_measure.mjs`

| Khu vực | covered | TRUE | Δ vs v70 | FP | control thiếu/tổng | owner |
|---|---|---|---|---|---|---|
| queue | 3 | 0 | 0 | 0 | **0/8** (v70 8) | Queue |
| register | 4 | 0 | 0 | 0 | **0/2** (v70 2) | Queue |
| opds | 1 | **3** | −1 | 1 | **0/5** (v70 5) | Public |
| verify | 1 | 0 | 0 | 0 | **0/4** (v70 4) | Public |
| check-token | 1 | 0 | 0 | 1 | **0/1** (v70 1) | Public |
| admin | **6** | **0** | **−5** | 1 | 0/3 | Ops |
| doctor | 3 | 0 | 0 | 1 | 0/12 | Ops |
| hospital | 2 | 0 | 0 | 0 | 0/12 | Ops |
| home/sections/login/privacy/clinic-2d | — | 0 | 0 | 0 | 0 | — |
| **TỔNG** | **22** (v70 17) | **3** (v70 9) | **−6** | **4** (v70 3) | **0/78** (v70 20) | |

Control focus-visible: **0/78 thiếu — đã phủ 100%** (v67 từng 47/78).

### TRUE MISSING còn lại (3) — chủ Public
```
opds  app/opds/page.tsx:414  {loading ? "..." : activeOpdsCount}
opds  app/opds/page.tsx:426  {loading ? "..." : opds.length}
opds  app/opds/page.tsx:438  {loading ? "..." : totalWaiting}
```
Đây là 3 ô số liệu có `<p aria-live="off">` (chủ ý không đọc số), nhưng trạng thái “...” lúc tải
cũng không được thông báo; Public có `sr-only` status ở vùng refresh (`:496`) nhưng không phủ 3 ô này.
Skeleton opds giờ đã có `role={loading ? "status" : undefined}` → covered.
FP (không cần sửa): `opds:543`, `check-token:179`, `admin:762`, `doctor:529`.

**Ruler v71 thêm luật `covered:sibling-loading-status`**: một khối `{loading && <p role="status">…}` file-wide phủ trạng thái tải của cả view. Nhờ đó 5 dòng admin “Loading…” (Ops vừa thêm sr-only
“Loading hospital analytics…”) được tính covered, không còn TRUE; nếu không có luật này con số TRUE
sẽ là 8 và dễ khiến Ops sửa trùng.

## 3. Xung đột ARIA — `a11y_v71_aria_scan.mjs` (self-test 7/7 PASS)

| Loại | v69 | v70 | v71 |
|---|---|---|---|
| (a) role alert/status + `aria-live="off"` cùng element | 0 | 0 | **0** |
| (b) live lồng trong live | 0 | 0 | **0** |
| (b2) `aria-live="off"` trong live ancestor | 6 | 0 | **0** |
| (c) `aria-describedby` trỏ id không tồn tại | 0 | 0 | **0** |
| (d) `id` trùng trong file | 0 | 0 | **0** |
| **(e) MỚI: `role="status"` + `aria-busy="false"` cố định** | — | — | **0** |
| **(f) MỚI: `aria-describedby` trỏ node `aria-hidden="true"`** | — | — | **0** |

Live element nhìn thấy: 41 (v70: 38). Self-test fixture xấu chứng minh cả 7 detector (a,b,b2,c,d,e,f)
đều bắt đúng 1 ca.

## 4. Verify

| Lệnh | Kết quả |
|---|---|
| `node --check` 3 script v71 | PASS |
| `a11y_v71_regress.mjs` | EXIT:0, failures=0, 1.12 s |
| `a11y_v71_measure.mjs` | EXIT:0 |
| `a11y_v71_aria_scan.mjs` | EXIT:0 (mọi loại = 0); self-test 7/7 PASS |
| `./node_modules/.bin/tsc --noEmit` | EXIT:0, 0 dòng lỗi, **48.51 s** |
| `./node_modules/.bin/eslint lib/i18n.tsx components/LanguageSwitcher.tsx` | EXIT:0, 0 output, **70.59 s** |
| `next build` | không chạy |

Hash không đổi (không sửa file vòng này): `lib/i18n.tsx 748d7e52…`, `components/LanguageSwitcher.tsx 74ee70dc…`.
