# A11Y VÒNG 83 — 20 key clinic.* batch2 P1 (EN + HI)

Ngày: 2026-12-18 · Lane UX-A11Y · Nguồn key: `CLINIC_KEYS_BATCH2.md` (lane 3D). Không sửa file 3D/2D, không `next build`, không browser.

## 0. Kết quả

| Hạng mục | Trước | Sau |
|---|---|---|
| `lib/i18n.tsx` sha256 | `5db7cf30…` | **`67b7903d…`** |
| Parity EN / HI | 362 / 362 | **382 / 382** (+20 `clinic.*`) |
| enOnly / hiOnly / duplicate | 0 / 0 / 0 | **0 / 0 / 0** |
| Placeholder keys / call sites | 17 / 21 | **18 / 24** (xem §2) |
| Placeholder mismatch EN/HI | 0 | **0** |
| String matrix | 362×4 = 1448 | **382×2×2 = 1528 calls, 0 violation** |
| Regression v83 | 29 assertion | **30 assertion, EXIT 0** |
| `tsc --noEmit` toàn project | 0 | **EXIT 0**, 0 dòng, 35.81 s |
| `eslint` 2 file (i18n, switcher) | 0 | **EXIT 0**, 0 dòng, 60.34 s |
| `LanguageSwitcher` / `SkipLink` / `globals.css` | `74ee70dc` / `f3dc44cb` / `e0d8e6ad` | **không đổi** |

## 1. 20 key P1 đã thêm (đúng tên báo cáo, chỉ `clinic.resultsCount` có `{n}`)

`clinic.skipRoomList`, `clinic.home`, `clinic.pageTitle2d`, `clinic.zoneLabel`, `clinic.categoryLabel`,
`clinic.openNow`, `clinic.closed`, `clinic.zoomIn`, `clinic.zoomOut`, `clinic.homeView`,
`clinic.fullscreenEnter`, `clinic.hintOverview`, `clinic.hintWalk`, `clinic.hint2d`,
`clinic.journeyTitle`, `clinic.journeyCta`, `clinic.legendTitle`, `clinic.resultsCount` (`{n}`),
`clinic.opdQueue`, `clinic.registerNow`.

- EN: đúng nguyên văn cột EN của `CLINIC_KEYS_BATCH2.md` (assert 20/20 exact).
- HI: đúng cột HI (Devanagari thật, giữ OPD/W A S D/Q/E/Esc/Home/Enter/1/2; không có key nào phải giữ EN cả 2 locale).
- Không áp key vào `Clinic3DClient.tsx` / `Clinic2DClient.tsx` (lane 3D/2D sẽ áp).

## 2. Placeholder: 18 key / 24 site (không phải 21)

- 18 key: 15 baseline + 2 (`admin.errorBackendHint`, `doctor.errorUpdateStatus`, vòng 82) + 1 (`clinic.resultsCount`, vòng 83).
- Call sites thực đo: **24** = baseline 21 + **3 site Ops đã áp trong lúc chạy**:
  `app/admin/page.tsx:508` (`admin.errorBackendHint`, 1) và `app/doctor/page.tsx:431,455`
  (`doctor.errorUpdateStatus`, 2). Đã kiểm MISSING=0 EXTRA=0 noVars=0.
- `clinic.resultsCount` chưa có call site nào (lane 3D/2D chưa áp), nên sites không tăng từ key này.
- Nếu coordinator đếm riêng "do vòng 83": +1 placeholder key, +0 call site.

## 3. Chứng minh

- `a11y_v83_regress.mjs` **EXIT 0 / 30 assertion**: parity 382, dup 0, no enOnly/hiOnly,
  placeholder parity 0, 18 key/24 site no mismatch, 12 hostile, vars 7/7, P1, listener, setLocale A1–A4,
  404 3 t()/0 hard, 2×2, skipToContent, clinic.* 40/40 (batch1 20 + batch2 20), chỉ resultsCount có placeholder,
  batch2 P1 20/20 present + EN exact + HI checks, admin/doctor w1 32/32, reuse keys, cancel terminology,
  matrix 1528 call 0 violation, switcher (a)–(d) (ring 5.17:1).
- **Control âm matrix**: copy scratch thêm `undefined` vào EN `clinic.resultsCount` ⇒
  `MATRIX VIOLATION en/clinic.resultsCount/mode0, mode1`, 2 violations, **EXIT 1**.
- Hash: i18n `5db7cf30…` → **`67b7903d…`**; switcher / SkipLink / globals unchanged.
