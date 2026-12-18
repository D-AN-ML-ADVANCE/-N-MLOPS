# A11Y VÒNG 86 — 30 key admin/doctor đợt 2 (parity 422 → 452)

Ngày: 2026-12-18 · Lane: UX-A11Y · Không browser, không `next build`, không sửa admin/doctor/3D/2D.

## 0. Kết quả

| Hạng mục | Trước | Sau |
|---|---|---|
| `lib/i18n.tsx` sha256 | `d9de4e26…` | **`a9285170…`** |
| `components/LanguageSwitcher.tsx` | `4873da8f…` | `4873da8f…` (không đổi) |
| `components/SkipLink.tsx` | `f3dc44cb…` | `f3dc44cb…` (không đổi) |
| `app/globals.css` | `e0d8e6ad…` | `e0d8e6ad…` (không đổi) |
| Parity EN / HI | 422 / 422 | **452 / 452** (+30 admin/doctor w2) |
| enOnly / hiOnly / duplicate | 0 / 0 / 0 | **0 / 0 / 0** |
| Placeholder keys / call sites | 18 / 26 | **24 / 26** (+6 key, chưa có call site mới) |
| Placeholder mismatch | 0 | **0** (noVars=0 MISSING=0 EXTRA=0) |
| String matrix | 452×2×2 | **452×2×2 = 1808 calls, 0 violation** |
| Regression v86 | 32 assertion | **36 assertion, EXIT 0** (1.4s) |
| `tsc --noEmit` toàn project | 0 | **EXIT 0**, 0 dòng, 47.38s |
| `eslint` 3 file owned | 0 | **EXIT 0**, 0 dòng, 58.44s |

## A. Thứ tự chọn 30 key

Theo `I18N_VONG62_TRICH_REPORT.md` §3.2: 10 key được báo cáo đánh dấu "có thể kéo lên đợt 1"
(`admin.alertBottlenecks`; 5 badge `doctor.priority*`; 4 nhãn thẻ `doctor.stat*`) trước, rồi 20 key
`admin.*` w2 kế tiếp theo đúng thứ tự bảng §1. `common.*` (publicView/retrying/loadingEllipsis/department)
chưa thêm trong vòng này (namespace yêu cầu `admin.*`/`doctor.*`).

## B. 30 key đã thêm (EN + HI)

| # | Key | EN | HI | Ghi chú |
|---:|---|---|---|---|
| 1 | `admin.alertBottlenecks` | {n} Bottleneck Alert(s) | {n} बॉटलनेक अलर्ट | placeholder `{n}` |
| 2 | `doctor.priorityEmergency` | 🚨 Emergency | 🚨 Emergency | EN cả 2 (lâm sàng) |
| 3 | `doctor.priorityElderly` | 👴 Elderly | 👴 Elderly | EN cả 2 (lâm sàng) |
| 4 | `doctor.priorityPregnant` | 🤰 Pregnant | 🤰 Pregnant | EN cả 2 (lâm sàng) |
| 5 | `doctor.priorityFollowUp` | 🔄 Follow-up | 🔄 Follow-up | EN cả 2 (lâm sàng) |
| 6 | `doctor.priorityRegular` | Regular | Regular | EN cả 2 (lâm sàng) |
| 7 | `doctor.statWaiting` | Waiting Patients | प्रतीक्षारत मरीज़ | |
| 8 | `doctor.statWaitingHint` | In line for {dept} | {dept} की कतार में | placeholder `{dept}` |
| 9 | `doctor.statPriority` | Priority Cases | Priority Cases | EN cả 2 (lâm sàng) |
| 10 | `doctor.statPriorityHint` | Emergency / Special care | Emergency / Special care | EN cả 2 (lâm sàng) |
| 11 | `admin.autoRefreshLast` | Auto-refreshing • Last: {time} | स्वतः रीफ़्रेश • अंतिम: {time} | placeholder `{time}` |
| 12 | `admin.description` | Live patient queues, department workloads, physician capacity, and operational bottleneck detection. | लाइव मरीज़ कतारें, विभागीय कार्यभार, चिकित्सक क्षमता और संचालन बॉटलनेक पहचान। | |
| 13 | `admin.todayLiveFlow` | 📅 Today's Live Flow | 📅 आज का लाइव प्रवाह | |
| 14 | `admin.statTotalIntake` | Total Intake | कुल आगमन | |
| 15 | `admin.statTotalIntakeHint` | Registered today | आज पंजीकृत | |
| 16 | `admin.statWaiting` | Waiting in Queue | कतार में प्रतीक्षारत | |
| 17 | `admin.statAvgWait` | ~{n}m avg wait | औसत प्रतीक्षा ~{n}मि | placeholder `{n}` |
| 18 | `admin.statConsulting` | Consulting Now | अभी परामर्श में | |
| 19 | `admin.statConsultingHint` | In doctor rooms | डॉक्टर कक्षों में | |
| 20 | `admin.statCompleted` | Completed Visits | पूर्ण विज़िट | |
| 21 | `admin.statCompletedHint` | Finished care | पूर्ण उपचार | |
| 22 | `admin.statPriority` | Priority / Special | प्राथमिकता / विशेष | |
| 23 | `admin.statPriorityHint` | Emergency / Elderly | Emergency / Elderly | EN cả 2 (lâm sàng) |
| 24 | `admin.statPhysicians` | Physicians Active | सक्रिय चिकित्सक | |
| 25 | `admin.statPhysiciansHint` | On duty | ड्यूटी पर | |
| 26 | `admin.bottleneckTitle` | Operational Bottleneck Engine & Resource Suggestions | संचालन बॉटलनेक इंजन और संसाधन सुझाव | |
| 27 | `admin.bottleneckDesc` | Automated operational recommendations based on active queue loads, doctor presence, and wait velocity. | सक्रिय कतार भार, डॉक्टर उपस्थिति और प्रतीक्षा गति पर आधारित स्वचालित संचालन सुझाव। | |
| 28 | `admin.bottleneckBadge` | Rule-Based Intelligence | नियम-आधारित बुद्धिमत्ता | |
| 29 | `admin.queueLoad` | {dept} — {load_level} Queue Load | {dept} — {load_level} कतार भार | placeholder `{dept}` `{load_level}` |
| 30 | `admin.waitingHint` | {n} waiting (~{m}m) | {n} प्रतीक्षारत (~{m}मि) | placeholder `{n}` `{m}` |

### Chuỗi giữ tiếng Anh ở cả 2 locale (8 key, theo yêu cầu #2)
5 badge phân loại ưu tiên (`doctor.priorityEmergency/Elderly/Pregnant/FollowUp/Regular`) +
`doctor.statPriority` ("Priority Cases") + `doctor.statPriorityHint` ("Emergency / Special care") +
`admin.statPriorityHint` ("Emergency / Elderly"). Lý do: Ops §4.1 cảnh báo đây là thuật ngữ
phân loại/điều phối lâm sàng, cần bệnh viện chốt glossary Hindi trước khi dịch (Emergency = आपातकाल
hay इमरजेंसी…). Chưa chốt ⇒ giữ EN cả 2 locale; sẽ dịch bổ sung khi owner chốt.

### Placeholder mới (6 key, tổng placeholder keys 18 → 24)
`admin.alertBottlenecks` `{n}`; `doctor.statWaitingHint` `{dept}`; `admin.autoRefreshLast` `{time}`;
`admin.statAvgWait` `{n}`; `admin.queueLoad` `{dept}` `{load_level}`; `admin.waitingHint` `{n}` `{m}`.
Tên placeholder giữ đúng báo cáo Ops; EN/HI cùng tập placeholder (phBad=0). Call sites hiện 26 (không thêm site mới).

## C. Verify

- `a11y_v86_regress.mjs` **EXIT 0 / 36 assertion** (1.4s): parity 452/452, dup 0, no enOnly/hiOnly,
  placeholder parity mismatch 0, placeholder call sites 24 keys/26 sites noVars=0 MISSING=0 EXTRA=0,
  12 hostile, vars 7/7, P1 7/7+throw, listener 2/0/1/2/0, setLocale A1–A4, 404 3 t()/0 hard, 2x2 4/4,
  skipToContent, clinic.* 80/80 + P1/P2 60/60, admin/doctor w1 32/32, w2 30/30 EN exact + HI valid
  (22 dịch + 8 EN-both), 6 placeholder key mới, reuse keys, cancel terminology,
  matrix 452×2×2 = 1808 call 0 violation, switcher (a)–(d) 5.25:1.
- Control âm: bỏ `{m}` trong EN `admin.waitingHint` ở bản copy scratch (I18N_PATH) ⇒
  2 FAIL (placeholder parity mismatch=1; w2 enExact=29/30 phBad=1), **EXIT 1**. File gốc không đổi.
- `tsc --noEmit` EXIT 0 (0 dòng, 47.38s); `eslint` 3 file owned EXIT 0 (0 dòng, 58.44s).
