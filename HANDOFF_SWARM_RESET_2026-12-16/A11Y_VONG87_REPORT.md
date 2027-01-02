# A11Y VÒNG 87 — 30 key admin đợt 2 lô 3 (parity 452 → 482)

Ngày: 2026-12-18 · Lane: UX-A11Y · Không browser, không `next build`, không sửa admin/doctor/3D/2D.

## 0. Kết quả

| Hạng mục | Trước | Sau |
|---|---|---|
| `lib/i18n.tsx` sha256 | `a9285170…` | **`2be5a3d3…`** |
| `components/LanguageSwitcher.tsx` | `4873da8f…` | `4873da8f…` (không đổi) |
| `components/SkipLink.tsx` | `f3dc44cb…` | `f3dc44cb…` (không đổi) |
| `app/globals.css` | `e0d8e6ad…` | `e0d8e6ad…` (không đổi) |
| Parity EN / HI | 452 / 452 | **482 / 482** (+30 admin w2 lô 3) |
| enOnly / hiOnly / duplicate | 0 / 0 / 0 | **0 / 0 / 0** |
| Placeholder keys / call sites | 24 / 26 | **24 / 26** (0 placeholder mới) |
| Placeholder mismatch | 0 | **0** (noVars=0 MISSING=0 EXTRA=0) |
| String matrix | 452×2×2 | **482×2×2 = 1928 calls, 0 violation** |
| Regression v87 | 36 assertion | **39 assertion, EXIT 0** (1.3s) |
| `tsc --noEmit` toàn project | 0 | **EXIT 0**, 0 dòng, 62.06s |
| `eslint` 3 file owned | 0 | **EXIT 0**, 0 dòng, 90.16s |

## A. 30 key đã thêm (đúng thứ tự bảng §1 `I18N_VONG62_TRICH_REPORT.md`, tiếp sau `admin.waitingHint`)

Bỏ qua `common.department` (namespace `admin.*`/`doctor.*`); `admin.histBadge` để lô sau.

| # | Key | EN | HI | Ghi chú |
|---:|---|---|---|---|
| 1 | `admin.allNominal` | All OPDs are operating within normal queue capacities. No bottlenecks detected. Average wait times are optimal. | सभी OPD सामान्य कतार क्षमता के भीतर कार्य कर रहे हैं। कोई बॉटलनेक नहीं मिला। औसत प्रतीक्षा समय इष्टतम है। | |
| 2 | `admin.loadingDeptLoadsHint` | Loading department loads — bottleneck analysis will appear once live data arrives. | विभागीय भार लोड हो रहे हैं — लाइव डेटा आते ही बॉटलनेक विश्लेषण दिखाई देगा। | |
| 3 | `admin.flowChartTitle` | Hourly Patient Arrival Velocity vs Capacity | प्रति घंटा मरीज़ आगमन गति बनाम क्षमता | |
| 4 | `admin.flowChartDesc` | Patient registrations across OPD hours compared against peak handling capacity. | OPD घंटों में मरीज़ पंजीकरण की तुलना अधिकतम संभाल क्षमता से। | |
| 5 | `admin.opdHours` | OPD Hours (08:00 - 17:00) | OPD समय (08:00 - 17:00) | |
| 6 | `admin.seriesPatientIntake` | Patient Intake | मरीज़ आगमन | |
| 7 | `admin.seriesCapacity` | Handling Capacity | संभाल क्षमता | |
| 8 | `admin.loadingFlow` | Loading flow data... | प्रवाह डेटा लोड हो रहा है... | |
| 9 | `admin.priorityChartTitle` | Intake Priority Breakdown | आगमन प्राथमिकता विवरण | |
| 10 | `admin.priorityChartDesc` | Emergency vs regular hospital intake distribution. | Emergency vs regular hospital intake distribution. | **EN cả 2 (lâm sàng)** |
| 11 | `admin.noPriorityData` | No priority data | प्राथमिकता डेटा नहीं | |
| 12 | `admin.workloadChartTitle` | Department Workload Comparison | विभागीय कार्यभार तुलना | |
| 13 | `admin.workloadChartDesc` | Active waiting queues versus completed consultations per OPD department. | प्रत्येक OPD विभाग के सक्रिय प्रतीक्षा कतारों बनाम पूर्ण परामर्शों की तुलना। | |
| 14 | `admin.loadingWorkload` | Loading department comparison... | विभागीय तुलना लोड हो रही है... | |
| 15 | `admin.matrixTitle` | Live Department Queue Matrix & Doctor Availability | लाइव विभागीय कतार मैट्रिक्स और डॉक्टर उपलब्धता | |
| 16 | `admin.matrixDesc` | Granular metrics for each outpatient department, current serving tokens, and status. | प्रत्येक आउटपेशेंट विभाग के विस्तृत मीट्रिक, वर्तमान सेवारत टोकन और स्थिति। | |
| 17 | `admin.colDoctor` | Attending Doctor | प्रभारी डॉक्टर | |
| 18 | `admin.colRoom` | Room | कक्ष | |
| 19 | `admin.colWaiting` | Waiting | प्रतीक्षा | |
| 20 | `admin.colNowServing` | Now Serving | अभी सेवा में | |
| 21 | `admin.colEstWait` | Est. Wait | अनुमानित प्रतीक्षा | |
| 22 | `admin.colLoadLevel` | Load Level | भार स्तर | |
| 23 | `admin.colAction` | Action | कार्रवाई | |
| 24 | `admin.loadingDeptLoads` | Loading department loads… | विभागीय भार लोड हो रहे हैं… | |
| 25 | `admin.noDeptLoads` | No department load data yet. | अभी कोई विभागीय भार डेटा नहीं। | |
| 26 | `admin.onBreakBadge` | Break | अवकाश | |
| 27 | `admin.unitPatients` | patients | मरीज़ | |
| 28 | `admin.noWait` | No wait | प्रतीक्षा नहीं | |
| 29 | `admin.histTitle` | Historical Hospital Dataset | ऐतिहासिक अस्पताल डेटासेट | |
| 30 | `admin.histDesc` | Imported completed visits, weekly service load and the staff roster. Reported separately from today's live queue. | आयातित पूर्ण विज़िट, साप्ताहिक सेवा भार और स्टाफ़ रोस्टर। आज की लाइव कतार से अलग रिपोर्ट किया गया। | |

### Chuỗi giữ tiếng Anh ở cả 2 locale (1 key)
`admin.priorityChartDesc` ("Emergency vs regular hospital intake distribution.") — chứa thuật ngữ
phân loại `Emergency` mà Ops §4.1 cảnh báo cần glossary bệnh viện; chưa chốt ⇒ giữ EN cả 2 locale.
Các chuỗi còn lại không có placeholder (batch này 0 key placeholder).

## B. Verify

- `a11y_v87_regress.mjs` **EXIT 0 / 39 assertion** (1.3s): parity 482/482, dup 0, no enOnly/hiOnly,
  placeholder parity mismatch 0, placeholder call sites 24 keys/26 sites noVars=0 MISSING=0 EXTRA=0,
  12 hostile, vars 7/7, P1 7/7+throw, listener 2/0/1/2/0, setLocale A1–A4, 404 3 t()/0 hard, 2x2 4/4,
  skipToContent, clinic.* 80/80 + P1/P2 60/60, admin/doctor w1 32/32, w2 30/30, w2 lô3 30/30
  EN exact + HI valid (29 dịch + 1 EN-both), 0 placeholder mới, reuse keys, cancel terminology,
  matrix 482×2×2 = 1928 call 0 violation, switcher (a)–(d) 5.25:1.
- Control âm: đổi EN `admin.histDesc` thành `undefined` trong bản copy scratch (I18N_PATH) ⇒
  FAIL (present=29/30 enExact=29/30 empty=1), **EXIT 1**. File gốc không đổi.
- `tsc --noEmit` EXIT 0 (0 dòng, 62.06s); `eslint` 3 file owned EXIT 0 (0 dòng, 90.16s).
