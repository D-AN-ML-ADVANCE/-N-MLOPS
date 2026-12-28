# A11Y VÒNG 89 — 30 key admin đợt 2 lô 4 (parity 527 → 557)

Ngày: 2026-12-18 · Lane: UX-A11Y · Không browser, không `next build`, không sửa admin/doctor/3D/2D.

## 0. Kết quả

| Hạng mục | Trước | Sau |
|---|---|---|
| `lib/i18n.tsx` sha256 | `d1a3c4c5…` | **`a9008a82…`** |
| `components/LanguageSwitcher.tsx` | `4873da8f…` | `4873da8f…` (không đổi) |
| `components/SkipLink.tsx` | `f3dc44cb…` | `f3dc44cb…` (không đổi) |
| `app/globals.css` | `e0d8e6ad…` | `e0d8e6ad…` (không đổi) |
| Parity EN / HI | 527 / 527 | **557 / 557** (+30 admin w2 lô 4) |
| enOnly / hiOnly / duplicate | 0 / 0 / 0 | **0 / 0 / 0** |
| Placeholder keys / call sites | 34 / 32 | **36 / 32** (+2 key, 0 site mới) |
| Placeholder mismatch | 0 | **0** (noVars=0 MISSING=0 EXTRA=0) |
| String matrix | 527×2×2 | **557×2×2 = 2228 calls, 0 violation** |
| Regression v89 | 42 assertion | **46 assertion, EXIT 0** (1.8s) |
| `tsc --noEmit` toàn project | 0 | **EXIT 0**, 0 dòng, 40.26s |
| `eslint` 3 file owned | 0 | **EXIT 0**, 0 dòng, 55.84s |

## A. 30 key đã thêm (đúng thứ tự bảng §1 `I18N_VONG62_TRICH_REPORT.md`, tiếp sau `admin.histDesc`)

Bắt đầu bằng `admin.histBadge` (treo từ lô trước), rồi `admin.histVisits` … `admin.noAttendance`.

| # | Key | EN | HI | Ghi chú |
|---:|---|---|---|---|
| 1 | `admin.histBadge` | Demo import | डेमो आयात | |
| 2 | `admin.histVisits` | Historical Visits | ऐतिहासिक विज़िट | |
| 3 | `admin.histVisitsHint` | {weeks} weeks · {services} services | {weeks} सप्ताह · {services} सेवाएँ | placeholder `{weeks}` `{services}` |
| 4 | `admin.histAvgStay` | Avg. Length of Stay | औसत ठहराव अवधि | |
| 5 | `admin.histAvgStayHint` | Arrival to departure | आगमन से प्रस्थान तक | |
| 6 | `admin.histSatisfaction` | Avg. Patient Satisfaction | औसत मरीज़ संतुष्टि | |
| 7 | `admin.histSatisfactionHint` | Across imported visits | आयातित विज़िट के आधार पर | |
| 8 | `admin.histStaff` | Staff Roster | स्टाफ़ रोस्टर | |
| 9 | `admin.histStaffHint` | {shifts} weekly shifts imported | {shifts} साप्ताहिक शिफ़्ट आयातित | placeholder `{shifts}` |
| 10 | `admin.demandChartTitle` | Weekly Demand vs Admissions | साप्ताहिक माँग बनाम भर्ती | |
| 11 | `admin.demandChartDesc` | Summed across the four services for all 52 imported weeks. | सभी 52 आयातित सप्ताहों के लिए चारों सेवाओं का योग। | |
| 12 | `admin.seriesRequested` | Patients Requested | अनुरोधित मरीज़ | |
| 13 | `admin.seriesAdmitted` | Patients Admitted | भर्ती मरीज़ | |
| 14 | `admin.seriesRefused` | Patients Refused | अस्वीकृत मरीज़ | |
| 15 | `admin.servicePerfTitle` | Service Performance | सेवा प्रदर्शन | |
| 16 | `admin.servicePerfDesc` | Visits, stay length, satisfaction and roster attendance per service. | प्रति सेवा विज़िट, ठहराव अवधि, संतुष्टि और रोस्टर उपस्थिति। | |
| 17 | `admin.colService` | Service | सेवा | |
| 18 | `admin.colVisits` | Visits | विज़िट | |
| 19 | `admin.colAvgStay` | Avg Stay | औसत ठहराव | |
| 20 | `admin.colSatisfaction` | Satisfaction | संतुष्टि | |
| 21 | `admin.colStaff` | Staff | स्टाफ़ | |
| 22 | `admin.colAttendance` | Attendance | उपस्थिति | |
| 23 | `admin.noServices` | No historical services imported. | कोई ऐतिहासिक सेवा आयातित नहीं। | |
| 24 | `admin.serviceEmergency` | Emergency | Emergency | **EN cả 2 (lâm sàng)** |
| 25 | `admin.serviceSurgery` | Surgery | Surgery | **EN cả 2 (lâm sàng)** |
| 26 | `admin.serviceGeneralMedicine` | General Medicine Ward | General Medicine Ward | **EN cả 2 (lâm sàng)** |
| 27 | `admin.serviceIcu` | Intensive Care Unit | Intensive Care Unit | **EN cả 2 (lâm sàng)** |
| 28 | `admin.rosterTitle` | Roster Attendance | रोस्टर उपस्थिति | |
| 29 | `admin.rosterDesc` | Highest attendance across the imported 52-week schedule. | आयातित 52-सप्ताह कार्यक्रम में उच्चतम उपस्थिति। | |
| 30 | `admin.noAttendance` | No staff attendance imported. | कोई स्टाफ़ उपस्थिति आयातित नहीं। | |

### Chuỗi giữ tiếng Anh ở cả 2 locale (4 key)
4 nhãn dịch vụ/khoa của dataset lịch sử (`admin.serviceEmergency`, `admin.serviceSurgery`,
`admin.serviceGeneralMedicine`, `admin.serviceIcu`) — tên dịch vụ y tế chính thức, cần glossary/tên
khoa của bệnh viện; chưa chốt ⇒ giữ EN cả 2 locale. `Surgery`/ICU cũng có thể transliterate, nhưng
giữ nguyên tránh lệch với tên khoa hiển thị ở nơi khác.

### Placeholder mới (2 key, tổng placeholder keys 34 → 36)
`admin.histVisitsHint` (`{weeks}`, `{services}`), `admin.histStaffHint` (`{shifts}`).
Call sites giữ nguyên 32 (chưa lane nào áp 2 key mới), mismatch 0.

## B. Verify

- `a11y_v89_regress.mjs` **EXIT 0 / 46 assertion** (1.8s): parity 557/557, dup 0, no enOnly/hiOnly,
  placeholder parity mismatch 0, placeholder call sites 36 keys/32 sites noVars=0 MISSING=0 EXTRA=0,
  12 hostile, vars 7/7, P1 7/7+throw, listener 2/0/1/2/0, setLocale A1–A4, 404 3 t()/0 hard, 2x2 4/4,
  skipToContent, clinic.* 125/125, admin/doctor w1 32/32, w2 30/30, w2 lô3 30/30, w2 lô4 30/30
  (26 dịch + 4 EN-both, 2 placeholder mới), reuse keys, cancel terminology,
  matrix 557×2×2 = 2228 call 0 violation, switcher (a)–(d) 5.25:1.
- Control âm: chèn trùng key `admin.histBadge` trong EN ở bản copy scratch (I18N_PATH) ⇒ 3 FAIL
  (parity 558/557, dupEN=1, w4 enExact=29/30), **EXIT 1**. File gốc không đổi.
- `tsc --noEmit` EXIT 0 (0 dòng, 40.26s); `eslint` 3 file owned EXIT 0 (0 dòng, 55.84s).
