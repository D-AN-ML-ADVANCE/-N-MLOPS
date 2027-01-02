# A11Y VÒNG 82 — 32 key admin/doctor (Ops w1) EN + HI

Ngày: 2026-12-18 · Lane UX-A11Y · **Chỉ thêm dict trong `lib/i18n.tsx`**; không sửa `admin/page.tsx`/`doctor/page.tsx` (Ops chưa áp).
Không browser, không `next build`.

## 0. Kết quả

| Hạng mục | Trước | Sau |
|---|---|---|
| `lib/i18n.tsx` sha256 | `31f95585…` | **`5db7cf30…`** |
| Parity EN / HI | 330 / 330 | **362 / 362** (+32) |
| enOnly / hiOnly / duplicate | 0 / 0 / 0 | **0 / 0 / 0** |
| Placeholder keys / call sites | 15 / 21 | **17 / 21** (2 key template mới: `{API_BASE_URL}`, `{action}`; call sites không đổi vì Ops chưa áp) |
| Placeholder mismatch EN/HI | 0 | **0** |
| String matrix | 330×4 = 1320 | **362×2×2 = 1448 calls, 0 violation** |
| Regression v82 | — | **29 assertion, EXIT 0** |
| `tsc --noEmit` toàn project | 0 | **EXIT 0**, 0 dòng, 18.89 s |
| `eslint` 3 file owned | 0 | **EXIT 0**, 0 dòng, 24.14 s |
| `LanguageSwitcher` / `SkipLink` / `globals.css` | `74ee70dc` / `f3dc44cb` / `e0d8e6ad` | **không đổi** |

## 1. 32 key đã thêm (đúng key Ops đề xuất, không đổi tên)

Admin (12): `admin.subtitle`, `admin.flowNominal`, `admin.flowChecking`, `admin.exportToday`,
`admin.doctorConsole`, `admin.title`, `admin.errorBackendHint`, `admin.errorConnect`,
`admin.errorExport`, `admin.loadingAnalytics`, `admin.manageOpd`, `admin.openConsole`.

Doctor (20): `doctor.errorMetaTimeout`, `doctor.errorAvailabilityUnconfirmed`, `doctor.errorAvailability`,
`doctor.errorAvailabilityUnreachable`, `doctor.errorRefresh`, `doctor.errorCallNext`,
`doctor.errorCallNextUnreachable`, `doctor.errorUpdateStatus`, `doctor.subtitle`, `doctor.doctorAvailable`,
`doctor.doctorOnBreak`, `doctor.selectDepartment`, `doctor.closeBanner`, `doctor.btnStartConsult`,
`doctor.btnComplete`, `doctor.btnSkip`, `doctor.btnCalling`, `doctor.btnCallNext`, `doctor.btnCallNow`,
`doctor.btnRequeue`.

- EN: lấy đúng nguyên văn cột EN của `I18N_VONG62_TRICH_REPORT.md` (assert 32/32 exact).
- HI: Devanagari thật, giữ thuật ngữ vận hành OPD/CSV; `Skip Patient (No Show)` dịch là
  "मरीज़ छोड़ें (उपस्थित नहीं)" (không dịch thành huỷ); `{action}` và `{API_BASE_URL}` giữ nguyên placeholder.
- Không thêm 4 key tái dùng (`common.refresh`, `common.refreshing`, `common.retry`, `login.signOut`) vì đã có; có assert còn hiện diện.
- Không đổi tên key nào của Ops.

## 2. Chứng minh

- `node --check a11y_v82_regress.mjs` PASS.
- `a11y_v82_regress.mjs` **EXIT 0 / 29 assertion**: parity 362, dup 0, no enOnly/hiOnly,
  placeholder parity 0, placeholder 17 key/21 site MISING=EXTRA=0, 32 key present + EN exact + HI checks,
  2 placeholder key mới, 4 reuse key còn, hostile 12/12, vars 7/7, P1, listener, setLocale A1–A4,
  404 3 t()/0 hard, 2×2, skipToContent, clinic 20, cancel terminology, matrix 1448 calls 0 violation,
  switcher (a)–(d) (ring 5.17:1).
- **Control âm matrix**: bản copy scratch đổi `admin.subtitle` EN thêm `undefined` ⇒
  `MATRIX VIOLATION en/admin.subtitle/mode0, mode1`, 2 violations, **EXIT 1**.
- Lưu ý: `a11y_v80_regress.mjs` (bản cũ) fail đúng 2 assertion do hardcode `310+20=330` và `15 keys`
  (đã được thay bằng `a11y_v82_regress.mjs`, parity/matrix đọc từ dict).
- Hash: i18n `31f95585…` → **`5db7cf30…`**; switcher `74ee70dc`, SkipLink `f3dc44cb`, globals `e0d8e6ad` không đổi.
