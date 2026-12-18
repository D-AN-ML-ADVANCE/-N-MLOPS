# A11Y VÒNG 90 — 30 key admin/doctor đợt 2 lô 5 (parity 557 → 587)

Ngày: 2026-12-18 · Lane: UX-A11Y · Không browser, không `next build`, không sửa admin/doctor/3D/2D.

## 0. Kết quả

| Hạng mục | Trước | Sau |
|---|---|---|
| `lib/i18n.tsx` sha256 | `a9008a82…` | **`1183ec2b…`** |
| `components/LanguageSwitcher.tsx` | `4873da8f…` | `4873da8f…` (không đổi) |
| `components/SkipLink.tsx` | `f3dc44cb…` | `f3dc44cb…` (không đổi) |
| `app/globals.css` | `e0d8e6ad…` | `e0d8e6ad…` (không đổi) |
| Parity EN / HI | 557 / 557 | **587 / 587** (+30 admin/doctor w2 lô 5) |
| enOnly / hiOnly / duplicate | 0 / 0 / 0 | **0 / 0 / 0** |
| Placeholder keys / call sites | 36 / 34 | **43 / 55** (+7 key; +21 site Ops/lane áp song song) |
| Placeholder mismatch | 0 | **0** (noVars=0 MISSING=0 EXTRA=0) |
| String matrix | 557×2×2 | **587×2×2 = 2348 calls, 0 violation** |
| Regression v90 | 46 assertion | **50 assertion, EXIT 0** (0.5s) |
| `tsc --noEmit` toàn project | 0 | **EXIT 0**, 0 dòng, 23.30s |
| `eslint` 3 file owned | 0 | **EXIT 0**, 0 dòng, 26.71s |

## A. 30 key đã thêm (đúng thứ tự báo cáo Ops)

5 key admin quality/histEmpty + 25 key doctor.* (bỏ qua các key đã thêm ở w1/v86).

| # | Key | EN | HI |
|---:|---|---|---|
| 1 | `admin.qualityTitle` | Import Quality Report | आयात गुणवत्ता रिपोर्ट |
| 2 | `admin.qualitySummary` | Read {rows} schedule rows; {accepted} matched to the roster and {rejected} rejected because {n} names are not on it. {n} matched names had conflicting role/service values, resolved in the roster's favour. | पढ़ी गई {rows} शेड्यूल पंक्तियाँ; {accepted} रोस्टर से मेल खाईं और {rejected} अस्वीकृत क्योंकि {n} नाम रोस्टर में नहीं हैं। {n} मेल खाए नामों में भूमिका/सेवा मान असंगत थे, जिन्हें रोस्टर के पक्ष में हल किया गया। |
| 3 | `admin.qualityMissing` | The importer did not leave a quality report for this dataset. | इंपोर्टर ने इस डेटासेट के लिए गुणवत्ता रिपोर्ट नहीं छोड़ी। |
| 4 | `admin.qualitySeeded` | {n} dataset visits were also seeded as today's waiting tokens so the live screens stay populated. Historical rows never affect today's counters. | आज की प्रतीक्षा टोकन के रूप में {n} डेटासेट विज़िट भी सीड की गईं ताकि लाइव स्क्रीन भरी रहें। ऐतिहासिक पंक्तियाँ आज के काउंटरों को कभी प्रभावित नहीं करतीं। |
| 5 | `admin.histEmpty` | No historical dataset imported yet. Run {code} inside {dir} to load the CSVs. | अभी कोई ऐतिहासिक डेटासेट आयातित नहीं है। CSV लोड करने के लिए {dir} के अंदर {code} चलाएँ। |
| 6 | `doctor.fallbackDoctor` | Attending Specialist | प्रभारी विशेषज्ञ |
| 7 | `doctor.fallbackRoom` | OPD Room | OPD कक्ष |
| 8 | `doctor.availabilitySet` | {name} status set to {status}. Public OPD updated! | {name} की स्थिति {status} पर सेट हुई। सार्वजनिक OPD अपडेट हो गया! |
| 9 | `doctor.statusAvailable` | Available | उपलब्ध |
| 10 | `doctor.statusOnBreak` | On Break | अवकाश पर |
| 11 | `doctor.announceCalling` | Calling the next patient. | अगले मरीज़ को बुलाया जा रहा है। |
| 12 | `doctor.noWaiting` | No patients currently waiting in this department. | इस विभाग में अभी कोई मरीज़ प्रतीक्षा में नहीं है। |
| 13 | `doctor.msgCalled` | Token #{n} ({name}) has been called to {room}. | टोकन #{n} ({name}) को {room} में बुलाया गया है। |
| 14 | `doctor.confirmSkip` | Skip this patient (no-show)? | इस मरीज़ को छोड़ें (उपस्थित नहीं)? |
| 15 | `doctor.confirmComplete` | Mark consultation completed? | परामर्श पूर्ण चिह्नित करें? |
| 16 | `doctor.msgConsultStarted` | Consultation started with | इनके साथ परामर्श शुरू हुआ: |
| 17 | `doctor.msgCompleted` | Consultation finished for | इनके लिए परामर्श पूर्ण हुआ: |
| 18 | `doctor.msgSkipped` | Marked as skipped for | इनके लिए छोड़ा गया चिह्नित: |
| 19 | `doctor.msgCalledSpecific` | Called specific patient | विशिष्ट मरीज़ को बुलाया |
| 20 | `doctor.msgRequeued` | Returned to the waiting queue: | प्रतीक्षा कतार में लौटाया गया: |
| 21 | `doctor.msgTokenResult` | {label} Token #{n} ({name}). | {label} टोकन #{n} ({name})। |
| 22 | `doctor.liveRefreshed` | Live (Refreshed {time}) | लाइव (रीफ़्रेश {time}) |
| 23 | `doctor.statServing` | Currently Serving | अभी सेवा में |
| 24 | `doctor.none` | None | कोई नहीं |
| 25 | `doctor.waitingToCall` | Waiting to call | बुलाने की प्रतीक्षा |
| 26 | `doctor.statTreated` | Treated Today | आज उपचारित |
| 27 | `doctor.statTreatedHint` | Completed visits | पूर्ण विज़िट |
| 28 | `doctor.activeConsultation` | Active Consultation | सक्रिय परामर्श |
| 29 | `doctor.currentlyInRoom` | Currently In Room | अभी कक्ष में |
| 30 | `doctor.tokenNumber` | Token Number | टोकन संख्या |

### Lưu ý lâm sàng / ngữ nghĩa
- Không có key nào phải giữ EN cả 2 locale trong lô này (0 EN-both).
- `doctor.confirmSkip` giữ đúng nghĩa "bỏ lượt do vắng mặt": HI "इस मरीज़ को छोड़ें (उपस्थित नहीं)?",
  không dịch thành "hủy" — nhất quán với `doctor.btnSkip` (v82).
- `doctor.statusAvailable` / `doctor.statusOnBreak` nhất quán với `doctor.doctorAvailable` / `doctor.doctorOnBreak` (v82).

### Placeholder mới (7 key, tổng placeholder keys 36 → 43)
`admin.qualitySummary` (`{rows}`, `{accepted}`, `{rejected}`, `{n}`), `admin.qualitySeeded` (`{n}`),
`admin.histEmpty` (`{code}`, `{dir}`), `doctor.availabilitySet` (`{name}`, `{status}`),
`doctor.msgCalled` (`{n}`, `{name}`, `{room}`), `doctor.msgTokenResult` (`{label}`, `{n}`, `{name}`),
`doctor.liveRefreshed` (`{time}`).
Call sites đo được 55 (+21 so v89 do lane khác áp song song), noVars=0 MISSING=0 EXTRA=0 mismatch=0.

## B. Verify

- `a11y_v90_regress.mjs` **EXIT 0 / 50 assertion** (0.5s): parity 587/587, dup 0, no enOnly/hiOnly,
  placeholder parity mismatch 0, placeholder call sites 43 keys/55 sites noVars=0 MISSING=0 EXTRA=0,
  12 hostile, vars 7/7, P1 7/7+throw, listener 2/0/1/2/0, setLocale A1–A4, 404 3 t()/0 hard, 2x2 4/4,
  skipToContent, clinic.* 125/125, admin/doctor w1 32/32, w2 30/30, w2 lô3 30/30, w2 lô4 30/30,
  w2 lô5 30/30 (30 dịch thật, 7 placeholder mới), reuse keys, cancel terminology,
  matrix 587×2×2 = 2348 call 0 violation, switcher (a)–(d) 5.25:1.
- Control âm: đổi placeholder EN `doctor.msgTokenResult` `{name}` → `{names}` ở bản copy scratch
  (I18N_PATH) ⇒ 2 FAIL (placeholder mismatch=1, w5 phBad=1), **EXIT 1**. File gốc không đổi.
- `tsc --noEmit` EXIT 0 (0 dòng, 23.30s); `eslint` 3 file owned EXIT 0 (0 dòng, 26.71s).
