# A11Y vòng 70 — xác nhận adopt + đo lại (lane UX-A11Y)

Snapshot cuối: **2026-12-17 08:50:37Z** (sau 2 lần đo: 08:43 chưa adopt, 08:46 Queue adopt, 08:50 Ops adopt).
Read-only với file lane khác; không browser; không build.

## 1. Hồi quy — `a11y_v70_regress.mjs` (EXIT:0 failures=0, 12 assertion, 0.62 s)

404 `t()`=3/cứng=0 · parity EN=309 HI=309, enOnly/hiOnly=0 · placeholder 15 key/21 site,
MISSING=EXTRA=0 · 12 hostile trả key · vars 7/7 · P1 7/7 + throw → memory · listener 2/0/1/2/0 ·
setLocale A1 1/1/hi, A2 0/0, A3 0/0, A4 0/0 · 2x2 = 4 cell, 1 active/locale, 4/4 nêu đích.

## 2. Adoption — `a11y_v70_measure.mjs` (cùng định nghĩa v69, TRUE vs FP)

| Khu vực | covered | TRUE | Δ vs v69 | FP | control thiếu/tổng | owner |
|---|---|---|---|---|---|---|
| queue | 3 | 0 | 0 | 0 | 8/8 | Queue |
| register | 4 | **0** | **−3** | 0 | 2/2 | Queue |
| opds | 1 | 4 | 0 | 0 | 5/5 | Public |
| verify | 1 | 0 | 0 | 0 | 4/4 | Public |
| check-token | 1 | 0 | 0 | 1 | 1/1 | Public |
| admin | 1 | **5** | **+5** | 1 | 0/3 | Ops |
| doctor | 3 | **0** | **−1** | 1 | 0/12 | Ops |
| hospital | 2 | 0 | 0 | 0 | 0/12 | Ops |
| home/sections/login/privacy/clinic-2d | — | 0 | 0 | 0 | 0 | — |
| **TỔNG** | **17** | **9** | **+1** | **3** | **20/78** | |

Xác nhận từng việc đã giao:
- (i) **Ops/admin bỏ `role="status"` khỏi grid**: ĐÃ LÀM (`app/admin/page.tsx:421` giờ chỉ
  `aria-busy={loading}`). Hệ quả: (b2) 6 → 0, nhưng 5 dòng “Loading…” (`:428,438,450,460,470`)
  chuyển từ “được announce bởi grid” sang **TRUE MISSING theo ruler** vì con vẫn `aria-live="off"`.
  Đây là hệ quả phân loại, không phải defect mới. Đề xuất (Ops quyết): nếu muốn announce lần tải đầu,
  dùng `role={loading ? "status" : undefined}` trên grid (chỉ lúc loading) hoặc 1 `sr-only` “Loading
  dashboard…”; nếu không, giữ nguyên và chấp nhận im lặng khi tải.
- (ii) **Queue thêm `role="alert"` cho register field**: ĐÃ LÀM (3 alert tại `:290,334,420` + server
  error `:510`). TRUE register 3 → 0.
- (iii) **Public xử lý opds:414/426/438/539**: CHƯA (vẫn 4 TRUE: 3 stat placeholder + skeleton).
- (iv) **Ops xử lý doctor:708**: ĐÃ LÀM bằng `<span role="status" className="sr-only">{callAnnouncement}</span>`
  cạnh nút (`:716`); TRUE doctor 1 → 0.

### TRUE MISSING còn lại (9) — file:dòng
```
opds   app/opds/page.tsx:414   {loading ? "..." : activeOpdsCount}
opds   app/opds/page.tsx:426   {loading ? "..." : opds.length}
opds   app/opds/page.tsx:438   {loading ? "..." : totalWaiting}
opds   app/opds/page.tsx:539   {loading ? (              // skeleton, grid chỉ aria-busy
admin  app/admin/page.tsx:428  {loading ? "Loading…" : …total_patients}
admin  app/admin/page.tsx:438  {loading ? "Loading…" : …waiting_patients}
admin  app/admin/page.tsx:450  {loading ? "Loading…" : …consulting_patients}
admin  app/admin/page.tsx:460  {loading ? "Loading…" : …completed_patients}
admin  app/admin/page.tsx:470  {loading ? "Loading…" : …emergency_cases}
```
FP (không cần sửa): `check-token:179`, `admin:757`, `doctor:529`.

Control thiếu `focus-visible` vẫn **20/78** (queue 8, register 2, opds 5, verify 4, check-token 1) —
chưa lane nào adopt phần này.

## 3. Xung đột ARIA — `a11y_v70_aria_scan.mjs` (self-test mở rộng có (b2), PASS)

| Loại | v69 | v70 | Ghi chú |
|---|---|---|---|
| (a) role alert/status + `aria-live="off"` cùng element | 0 | **0** | |
| (b) live lồng trong live | 0 | **0** | |
| (b2) `aria-live="off"` trong live ancestor | 6 | **0** | Ops đã gỡ `role="status"` khỏi grid admin |
| (c) `aria-describedby` trỏ id không tồn tại | 0 | **0** | |
| (d) `id` trùng trong file | 0 | **0** | |

Live element nhìn thấy: 38 (v69: 36).

## 4. Verify

| Lệnh | Kết quả |
|---|---|
| `node --check` 3 script v70 | PASS |
| `a11y_v70_regress.mjs` | EXIT:0, failures=0, 0.62 s |
| `a11y_v70_measure.mjs` | EXIT:0 |
| `a11y_v70_aria_scan.mjs` | EXIT:0 (không còn ca a/c/d; b2=0); self-test PASS |
| `./node_modules/.bin/tsc --noEmit` | EXIT:0, 0 dòng lỗi, **35.38 s** |
| `./node_modules/.bin/eslint lib/i18n.tsx components/LanguageSwitcher.tsx` | EXIT:0, 0 output, **50.90 s** |
| `next build` | không chạy |

Hash không đổi (không sửa file vòng này): `lib/i18n.tsx 748d7e52…`, `components/LanguageSwitcher.tsx 74ee70dc…`.
