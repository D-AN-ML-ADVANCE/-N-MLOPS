# A11Y VÒNG 91 — LÔ 6 CHỐT admin/doctor (22 key còn lại: parity 587 → 609)

Ngày: 2026-12-18 · Lane: UX-A11Y · Không browser, không `next build`, không sửa admin/doctor/3D/2D.

## 0. Kết quả

| Hạng mục | Trước | Sau |
|---|---|---|
| `lib/i18n.tsx` sha256 | `1183ec2b…` | **`83cd58c7…`** |
| `components/LanguageSwitcher.tsx` | `4873da8f…` | `4873da8f…` (không đổi) |
| `components/SkipLink.tsx` | `f3dc44cb…` | `f3dc44cb…` (không đổi) |
| `app/globals.css` | `e0d8e6ad…` | `e0d8e6ad…` (không đổi) |
| Parity EN / HI | 587 / 587 | **609 / 609** (+22: 18 doctor + 4 common) |
| enOnly / hiOnly / duplicate | 0 / 0 / 0 | **0 / 0 / 0** |
| Placeholder keys / call sites | 43 / 55 | **51 / 55** (+8 key; 0 site mới) |
| Placeholder mismatch | 0 | **0** (noVars=0 MISSING=0 EXTRA=0) |
| String matrix | 587×2×2 | **609×2×2 = 2436 calls, 0 violation** |
| Regression v91 | 50 assertion | **55 assertion, EXIT 0** (0.6s) |
| `tsc --noEmit` toàn project | 0 | **EXIT 0**, 0 dòng, 21.03s |
| `eslint` 3 file owned | 0 | **EXIT 0**, 0 dòng, 26.74s |

## 1. Số thực còn thiếu = **22 key** (không phải ~52)

Đối chiếu `I18N_VONG62_TRICH_REPORT.md`: 174 đề xuất = **170 unique `admin.*`/`doctor.*`**
+ **4 key dùng chung `common.*`**. Trước v91 đã có 152 key admin/doctor (w1 32 + w2 lô 1–4 = 120).
Còn lại đúng **22**: 18 `doctor.*` + 4 `common.*`.

### 18 key doctor.* (16 dịch HI thật + 2 EN-both lâm sàng)

| # | Key | EN | HI |
|---:|---|---|---|
| 1 | `doctor.ageMobile` | Age: {age} • Mobile: +91 {phone} | उम्र: {age} • मोबाइल: +91 {phone} |
| 2 | `doctor.symptomsLabel` | Reason For Visit / Reported Symptoms | आने का कारण / बताए गए लक्षण |
| 3 | `doctor.noSymptoms` | No specific symptoms reported during registration. | पंजीकरण के दौरान कोई विशेष लक्षण नहीं बताए गए। |
| 4 | `doctor.roomEmptyTitle` | Consultation Room Empty | परामर्श कक्ष खाली है |
| 5 | `doctor.roomEmptyDesc` | No patient is currently called. Click below to call the next eligible patient according to priority. | अभी कोई मरीज़ नहीं बुलाया गया है। प्राथमिकता के अनुसार अगले पात्र मरीज़ को बुलाने के लिए नीचे क्लिक करें। |
| 6 | `doctor.dispatchTitle` | Priority Dispatch | Priority Dispatch (EN both) |
| 7 | `doctor.dispatchDesc` | Auto-selects Emergency → Elderly → Pregnant → Follow-up → Regular | Auto-selects Emergency → Elderly → Pregnant → Follow-up → Regular (EN both) |
| 8 | `doctor.waitingCount` | {n} waiting | {n} प्रतीक्षारत |
| 9 | `doctor.tabWaiting` | Waiting Queue ({n}) | प्रतीक्षा कतार ({n}) |
| 10 | `doctor.tabResolved` | Resolved Today ({n}) | आज निपटाए गए ({n}) |
| 11 | `doctor.loadingQueue` | Loading queue records... | कतार रिकॉर्ड लोड हो रहे हैं... |
| 12 | `doctor.queueClearTitle` | Queue is Clear | कतार खाली है |
| 13 | `doctor.queueClearDesc` | There are no patients waiting in {dept}. | {dept} में कोई मरीज़ प्रतीक्षा में नहीं है। |
| 14 | `doctor.tokenPrefix` | Token #{n} | टोकन #{n} |
| 15 | `doctor.ageShort` | ({age}y) | ({age} वर्ष) |
| 16 | `doctor.noTreated` | No patients treated yet today. | आज अभी तक किसी मरीज़ का उपचार नहीं हुआ। |
| 17 | `doctor.historyMeta` | Phone: +91 {phone} • Priority: {priority} | फ़ोन: +91 {phone} • प्राथमिकता: {priority} |
| 18 | `doctor.requeueTitle` | Return this patient to the waiting queue | इस मरीज़ को प्रतीक्षा कतार में लौटाएँ |

### 4 key common.* (dùng chung admin/doctor)

| Key | EN | HI |
|---|---|---|
| `common.publicView` | Public View ↗ | सार्वजनिक दृश्य ↗ |
| `common.retrying` | Retrying… | पुनः प्रयास हो रहा है… |
| `common.loadingEllipsis` | Loading… | लोड हो रहा है… |
| `common.department` | Department | विभाग |

### EN-both lô này (2 key)
`doctor.dispatchTitle` ("Priority Dispatch") và `doctor.dispatchDesc` ("Auto-selects Emergency → Elderly →
Pregnant → Follow-up → Regular") — quy tắc phân loại/điều phối ưu tiên lâm sàng, cần glossary bệnh viện;
giữ EN cả 2 locale.

### Placeholder mới (8 key, tổng 43 → 51)
`doctor.ageMobile` (`{age}`, `{phone}`), `doctor.waitingCount` (`{n}`), `doctor.tabWaiting` (`{n}`),
`doctor.tabResolved` (`{n}`), `doctor.queueClearDesc` (`{dept}`), `doctor.tokenPrefix` (`{n}`),
`doctor.ageShort` (`{age}`), `doctor.historyMeta` (`{phone}`, `{priority}`).
Call sites giữ 55 (các key mới chưa có site), mismatch 0.

## 2. TỔNG KẾT TOÀN BỘ ADMIN/DOCTOR (w1 + w2 lô 1–6)

| Hạng mục | Số |
|---|---|
| Key admin/doctor đã thêm | **170 / 170** (`admin.*` 98 + `doctor.*` 72) |
| Key `common.*` bổ sung theo báo cáo | **4 / 4** |
| Tổng đề xuất 174 đã phủ | **174 / 174**, completeness assert `proposed=174 missing=0` |
| Key EN-both (lâm sàng/điều phối/glossary chưa chốt) | **15** |
| Key admin/doctor có HI thật | 155 / 170 |
| Placeholder key trong 174 | 2 (w1) + 6 (lô1) + 0 (lô2) + 2 (lô3) + 7 (lô4) + 8 (lô5) = 25? → xem ghi chú |

Ghi chú placeholder: 174 key admin/doctor+common chứa 25 key placeholder (w1: admin.errorBackendHint,
doctor.errorUpdateStatus; v86: 6; v89: 2; v90: 7; v91: 8). Các placeholder còn lại trong tổng 51 là của
`clinic.*` (11) + các trang public (`sections.*`, `login.*`, `live.*`, `error.*`, `how.*`, `queue.*`,
`verify.*`, `language.*`, `admin/doctor` 25) = 51.

### 15 key EN-both (đầy đủ)
- v86 (8): `doctor.priorityEmergency`, `doctor.priorityElderly`, `doctor.priorityPregnant`,
  `doctor.priorityFollowUp`, `doctor.priorityRegular`, `doctor.statPriority`, `doctor.statPriorityHint`,
  `admin.statPriorityHint`.
- v87 (1): `admin.priorityChartDesc`.
- v89 (4): `admin.serviceEmergency`, `admin.serviceSurgery`, `admin.serviceGeneralMedicine`, `admin.serviceIcu`.
- v91 (2): `doctor.dispatchTitle`, `doctor.dispatchDesc`.

## 3. Verify

- `a11y_v91_regress.mjs` **EXIT 0 / 55 assertion** (0.6s): parity 609/609, dup 0, no enOnly/hiOnly,
  placeholder parity mismatch 0, placeholder call sites 51 keys/55 sites noVars=0 MISSING=0 EXTRA=0,
  12 hostile, vars 7/7, P1 7/7+throw, listener 2/0/1/2/0, setLocale A1–A4, 404 3 t()/0 hard, 2x2 4/4,
  skipToContent, clinic.* 125/125, admin/doctor w1 32/32, w2 30/30, lô3 30/30, lô4 30/30, lô5 30/30,
  lô6 18/18 (16 dịch + 2 EN-both, 8 placeholder mới), common 4/4 EN exact + HI Devanagari,
  **completeness 174 report-proposed keys present EN+HI (missing=0)**, reuse keys, cancel terminology,
  matrix 609×2×2 = 2436 call 0 violation, switcher (a)–(d) 5.25:1.
- Control âm: đổi EN `doctor.dispatchTitle` "Priority Dispatch" → "Dispatch" ở bản copy scratch
  (I18N_PATH) ⇒ 2 FAIL (w6 enExact=17/18; enBoth=1/2), **EXIT 1**. File gốc không đổi.
- Điều chỉnh harness (không sửa source): lane khác tách `app/not-found.tsx` thành server component +
  `app/not-found-body.tsx`; assertion 404 đọc `not-found-body.tsx` nếu tồn tại (vẫn 3 t()/0 hard).
- `tsc --noEmit` EXIT 0 (0 dòng, 21.03s); `eslint` 3 file owned EXIT 0 (0 dòng, 26.74s).
