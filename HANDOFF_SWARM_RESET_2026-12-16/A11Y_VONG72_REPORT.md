# A11Y vòng 72 — đóng hồ sơ adoption (lane UX-A11Y)

Snapshot cuối: **2026-12-17 09:17:49Z** (đo 3 lần: 09:11, 09:14, 09:18 — Public chưa kịp adopt 3 ô stat).
Read-only với file lane khác; không browser; không build.

## 1. Hồi quy + switcher — `a11y_v72_regress.mjs` (EXIT:0, **16 assertion**, 0.98 s)

12 assertion như v71 đều PASS (404 3/0 · parity 309/309 · placeholder 15 key/21 site MISSING=EXTRA=0 ·
hostile 12/12 · vars 7/7 · P1 7/7 + throw → memory · listener 2/0/1/2/0 · setLocale A1 1/1/hi, A2 0/0,
A3 0/0, A4 0/0 · 2x2 4/4).

Switcher (a)-(d):
| Mục | Kết quả |
|---|---|
| (a) motion-reduce | `motion-reduce:transition-none` đúng **1**, base `transition` vẫn còn |
| (b) ring | `focus-visible:outline-2` + `focus-visible:outline-offset-2` |
| (c) aria-label | `t("language.switchTo", { language: LOCALE_LABELS[code] })` — nêu đích |
| (d) contrast | `#2563eb` vs trắng = **5.17:1** ≥ 3:1 |

## 2. Adoption cuối — `a11y_v72_measure.mjs`

| Khu vực | covered | TRUE | Δ vs v71 | FP | control thiếu/tổng | owner |
|---|---|---|---|---|---|---|
| opds | 1 | **3** | 0 | 1 | 0/5 | Public |
| queue | 3 | 0 | 0 | 0 | 0/8 | Queue |
| register | 4 | 0 | 0 | 0 | 0/2 | Queue |
| verify | 1 | 0 | 0 | 0 | 0/4 | Public |
| check-token | 1 | 0 | 0 | 1 | 0/1 | Public |
| admin | 6 | 0 | 0 | 1 | 0/3 | Ops |
| doctor | 3 | 0 | 0 | 1 | 0/12 | Ops |
| hospital | 2 | 0 | 0 | 0 | 0/12 | Ops |
| home/sections/login/privacy/clinic-2d | — | 0 | 0 | 0 | 0 | — |
| **TỔNG** | **22** | **3** | **0** | **4** | **0/81** | |

**TRUE còn lại (3) — chủ Public, chưa kịp adopt:**
```
opds  app/opds/page.tsx:414  {loading ? "..." : activeOpdsCount}
opds  app/opds/page.tsx:426  {loading ? "..." : opds.length}
opds  app/opds/page.tsx:438  {loading ? "..." : totalWaiting}
```
Lý do: 3 ô vẫn `<p aria-live="off">`; grid bao ngoài (`app/opds/page.tsx:408`) chưa có
`aria-busy` hay `role={loading ? "status" : undefined}`. Cách sửa 1 dòng (đề xuất Public, như admin):
thêm `aria-busy={loading}` lên grid và 1 `<p role="status" className="sr-only">{loading ? … : null}</p>`,
hoặc `role={loading ? "status" : undefined}` trên chính grid. FP (không cần sửa): `opds:543`,
`check-token:179`, `admin:762`, `doctor:529`.

## 3. Tổng kết 3 chỉ số qua các vòng (để ghi handoff)

| Chỉ số | v67 (baseline) | v69 | v70 | v71 | **v72 (cuối)** |
|---|---|---|---|---|---|
| Vùng async thiếu live — raw/TRUE | 25 raw (ruler cũ) | 8 TRUE (13 covered, 8 FP) | 9 TRUE | 3 TRUE | **3 TRUE** (Public pending) |
| Control thiếu focus-visible | 47 / 78 | 20 / 78 | 20 / 78 | **0 / 78** | **0 / 81** |
| Xung đột ARIA | — | (b2)=6, còn lại 0 | (b2)=0 | tất cả 0 | **tất cả 0** |
| Live element trong 12 khu | — | 36 | 38 | 41 | **41** |

Xung đột chi tiết v72 (`a11y_v72_aria_scan.mjs`, self-test 7/7 PASS):
(a) role alert/status + `aria-live="off"` cùng element = **0** ·
(b) live lồng live = **0** · (b2) `aria-live="off"` trong live ancestor = **0** (từ 6) ·
(c) `aria-describedby` mồ côi = **0** · (d) `id` trùng = **0** ·
(e) `role="status"` + `aria-busy="false"` cố định = **0** ·
(f) `aria-describedby` trỏ node `aria-hidden="true"` = **0**.

## 4. Verify

| Lệnh | Kết quả |
|---|---|
| `node --check` 3 script v72 | PASS |
| `a11y_v72_regress.mjs` | EXIT:0, failures=0, 0.98 s |
| `a11y_v72_measure.mjs` | EXIT:0 |
| `a11y_v72_aria_scan.mjs` | EXIT:0; self-test 7/7 PASS |
| `./node_modules/.bin/tsc --noEmit` | EXIT:0, 0 dòng lỗi, **45.93 s** |
| `./node_modules/.bin/eslint lib/i18n.tsx components/LanguageSwitcher.tsx` | EXIT:0, 0 output, **70.09 s** |
| `next build` | không chạy |

Hash không đổi (không sửa file vòng này): `lib/i18n.tsx 748d7e52…`, `components/LanguageSwitcher.tsx 74ee70dc…`.
