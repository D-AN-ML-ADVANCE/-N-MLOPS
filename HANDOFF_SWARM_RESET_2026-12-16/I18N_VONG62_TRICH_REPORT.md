# I18N vòng 62 — OPS TRÍCH chuỗi admin/doctor (chưa sửa source)

Ngày: 2026-12-18 (+07) · Lane: UI-OPS · Repo: `frontend/` · Chế độ: **chỉ đọc + đo tĩnh**, KHÔNG browser, KHÔNG `next build`, KHÔNG sửa file source.
Ownership giữ nguyên: `app/admin/page.tsx` (**72793087**), `app/doctor/page.tsx` (**5cfd9808**). `lib/i18n.tsx` (31f95585) **không chạm** (A11y sở hữu).

## 0. Số liệu tổng (đo bằng AST, không suy đoán)

| Hạng mục | admin/page.tsx | doctor/page.tsx | Tổng |
|---|---|---|---|
| SHA256 (8 ký tự, trước = sau) | `72793087` | `5cfd9808` | không đổi |
| Dòng file | 1118 | 970 | 2088 |
| Chuỗi người dùng nhìn thấy (occurrence/row đã gom) | 121 | 93 | **214** |
| Unique hiển thị | 121 | 93 | **213** (chồng 1: `QueueLess`) |
| CHROME (dịch được) | 106 | 72 | **178** |
| DỮ LIỆU (API/dữ liệu) | 6 | 10 | **16** |
| KHÔNG-DỊCH (brand/tên/đơn vị/lệnh/symbol) | 9 | 11 | **20** |
| Key mới cần (CHROME, không tính reuse) | 102 | 72 | **174** (98 admin + 72 doctor + 4 dùng chung `common.*`) |
| Key đợt 1 (ưu tiên) | 12 | 20 | **32** (mục tiêu ~30) |
| Key đợt 2 | 90 | 52 | **142** |
| Key tái dùng có sẵn | 4 | (dùng chung) | **4** (`common.refresh`, `common.refreshing`, `common.retry`, `login.signOut`) |

### Phương pháp + control âm
- Trích bằng TypeScript AST trên đúng hash trên: `JsxText`, string/template literal, JSX attr (`aria-label`, `title`, `placeholder`, `alt`, `name` của Area/Bar), `setError/setMessage/setCallAnnouncement`, `window.confirm`, object label maps.
- Raw trước lọc: **461 occurrence**. Sau khi bỏ class CSS/attr kỹ thuật/console/API path: **247 unique / 297 occurrence**. Bảng dưới là **214 row đã phân loại tay**, đối chiếu coverage: chỉ còn 2 giá trị không nằm trong bảng (`"error"`, `"info"` — enum type, không hiển thị).
- **Control âm** (bản sao ở scratch, không chạm source): xoá `Hospital Operations Overview` trong bản sao → extractor báo giá trị đó 1 → 0; chèn chuỗi `GHOST_SENTENCE_SHOULD_NOT_BE_EXTRACTED` trong comment JSX → extractor không nhận (`ghost_after=false`). Chứng minh phép đếm phản ứng với source và bỏ comment theo cấu trúc AST.

## 1. Bảng trích đầy đủ — admin/page.tsx (121 row)

| Trang | Dòng | Chuỗi hiển thị | Loại | Key đề xuất | Ghi chú/Đợt |
|---|---|---|---|---|---|
| admin | 361 | QueueLess | NO-TRANSLATE | — | brand name (also doctor:491) |
| admin | 364 | Operations & Analytics Console | CHROME | admin.subtitle | w1 |
| admin | 378 | {n} Bottleneck Alert(s) | CHROME | admin.alertBottlenecks | w2 |
| admin | 380 | Hospital Flow Nominal | CHROME | admin.flowNominal | w1 |
| admin | 381 | Checking hospital flow… | CHROME | admin.flowChecking | w1 |
| admin | 387 | Auto-refreshing • Last: {time} | CHROME | admin.autoRefreshLast | w2 |
| admin | 398 | Refreshing... | CHROME | common.refreshing (reuse) | existing |
| admin | 398 | ↻ Refresh | CHROME | common.refresh (reuse) | existing |
| admin | 407 | ⬇ Export today (CSV) | CHROME | admin.exportToday | w1 |
| admin | 414 | Doctor Console → | CHROME | admin.doctorConsole | w1 |
| admin | 424, doctor:542 | Sign out | CHROME | login.signOut (reuse) | existing |
| admin | 431, doctor:549 | Public View ↗ | CHROME | common.publicView | w2 |
| admin | 447 | Hospital Operations Overview | CHROME | admin.title | w1 |
| admin | 450 | Live patient queues, department workloads, physician capacity, and operational bottleneck detection. | CHROME | admin.description | w2 |
| admin | 456 | 📅 Today's Live Flow | CHROME | admin.todayLiveFlow | w2 |
| admin | 471 | Ensure the backend server is running at {API_BASE_URL}. | CHROME | admin.errorBackendHint | w1 |
| admin | 212 | Unable to connect to hospital analytics service. | CHROME | admin.errorConnect | w1 |
| admin | 313 | CSV export failed. Please try again. | CHROME | admin.errorExport | w1 |
| admin | 478, doctor:611 | Retrying… | CHROME | common.retrying | w2 |
| admin | 478, doctor:611 | Retry | CHROME | common.retry (reuse) | existing |
| admin | 486 | Loading hospital analytics… | CHROME | admin.loadingAnalytics | w1 |
| admin | 492 | Total Intake | CHROME | admin.statTotalIntake | w2 |
| admin | 495,505,517,527,537,548 | Loading… | CHROME | common.loadingEllipsis | w2 |
| admin | 497 | Registered today | CHROME | admin.statTotalIntakeHint | w2 |
| admin | 502,783 | Waiting in Queue | CHROME | admin.statWaiting | w2 |
| admin | 508 | ~{n}m avg wait | CHROME | admin.statAvgWait | w2 |
| admin | 514 | Consulting Now | CHROME | admin.statConsulting | w2 |
| admin | 519 | In doctor rooms | CHROME | admin.statConsultingHint | w2 |
| admin | 524,784 | Completed Visits | CHROME | admin.statCompleted | w2 |
| admin | 529 | Finished care | CHROME | admin.statCompletedHint | w2 |
| admin | 534 | Priority / Special | CHROME | admin.statPriority | w2 |
| admin | 539 | Emergency / Elderly | CHROME | admin.statPriorityHint | w2 |
| admin | 544 | Physicians Active | CHROME | admin.statPhysicians | w2 |
| admin | 553 | On duty | CHROME | admin.statPhysiciansHint | w2 |
| admin | 566 | Operational Bottleneck Engine & Resource Suggestions | CHROME | admin.bottleneckTitle | w2 |
| admin | 569 | Automated operational recommendations based on active queue loads, doctor presence, and wait velocity. | CHROME | admin.bottleneckDesc | w2 |
| admin | 575 | Rule-Based Intelligence | CHROME | admin.bottleneckBadge | w2 |
| admin | 590 | {dept} — {load_level} Queue Load | CHROME | admin.queueLoad | w2 |
| admin | 598 | {n} waiting (~{m}m) | CHROME | admin.waitingHint | w2 |
| admin | 604 | Manage OPD → | CHROME | admin.manageOpd | w1 |
| admin | 613 | All OPDs are operating within normal queue capacities. No bottlenecks detected. Average wait times are optimal. | CHROME | admin.allNominal | w2 |
| admin | 619 | Loading department loads — bottleneck analysis will appear once live data arrives. | CHROME | admin.loadingDeptLoadsHint | w2 |
| admin | 632 | Hourly Patient Arrival Velocity vs Capacity | CHROME | admin.flowChartTitle | w2 |
| admin | 635 | Patient registrations across OPD hours compared against peak handling capacity. | CHROME | admin.flowChartDesc | w2 |
| admin | 639 | OPD Hours (08:00 - 17:00) | CHROME | admin.opdHours | w2 |
| admin | 668 | Patient Intake | CHROME | admin.seriesPatientIntake | w2 |
| admin | 677 | Handling Capacity | CHROME | admin.seriesCapacity | w2 |
| admin | 686 | Loading flow data... | CHROME | admin.loadingFlow | w2 |
| admin | 696 | Intake Priority Breakdown | CHROME | admin.priorityChartTitle | w2 |
| admin | 699 | Emergency vs regular hospital intake distribution. | CHROME | admin.priorityChartDesc | w2 |
| admin | 733 | No priority data | CHROME | admin.noPriorityData | w2 |
| admin | 759 | Department Workload Comparison | CHROME | admin.workloadChartTitle | w2 |
| admin | 762 | Active waiting queues versus completed consultations per OPD department. | CHROME | admin.workloadChartDesc | w2 |
| admin | 789 | Loading department comparison... | CHROME | admin.loadingWorkload | w2 |
| admin | 799 | Live Department Queue Matrix & Doctor Availability | CHROME | admin.matrixTitle | w2 |
| admin | 802 | Granular metrics for each outpatient department, current serving tokens, and status. | CHROME | admin.matrixDesc | w2 |
| admin | 810, doctor:112 | Department | CHROME | common.department | w2 |
| admin | 811 | Attending Doctor | CHROME | admin.colDoctor | w2 |
| admin | 812 | Room | CHROME | admin.colRoom | w2 |
| admin | 813 | Waiting | CHROME | admin.colWaiting | w2 |
| admin | 814 | Now Serving | CHROME | admin.colNowServing | w2 |
| admin | 815 | Est. Wait | CHROME | admin.colEstWait | w2 |
| admin | 816 | Load Level | CHROME | admin.colLoadLevel | w2 |
| admin | 817 | Action | CHROME | admin.colAction | w2 |
| admin | 824 | Loading department loads… | CHROME | admin.loadingDeptLoads | w2 |
| admin | 824 | No department load data yet. | CHROME | admin.noDeptLoads | w2 |
| admin | 839 | Break | CHROME | admin.onBreakBadge | w2 |
| admin | 847 | patients | CHROME | admin.unitPatients | w2 |
| admin | 859 | No wait | CHROME | admin.noWait | w2 |
| admin | 859,508,598 | min / m (unit) | NO-TRANSLATE | common.minutes (reuse for min) | unit |
| admin | 879 | Open Console → | CHROME | admin.openConsole | w1 |
| admin | 894 | Historical Hospital Dataset | CHROME | admin.histTitle | w2 |
| admin | 897 | Imported completed visits, weekly service load and the staff roster. Reported separately from today's live queue. | CHROME | admin.histDesc | w2 |
| admin | 901 | Demo import | CHROME | admin.histBadge | w2 |
| admin | 910 | Historical Visits | CHROME | admin.histVisits | w2 |
| admin | 912 | {weeks} weeks · {services} services | CHROME | admin.histVisitsHint | w2 |
| admin | 915 | Avg. Length of Stay | CHROME | admin.histAvgStay | w2 |
| admin | 916,1034 | d (days unit) | NO-TRANSLATE | — | unit |
| admin | 917 | Arrival to departure | CHROME | admin.histAvgStayHint | w2 |
| admin | 920 | Avg. Patient Satisfaction | CHROME | admin.histSatisfaction | w2 |
| admin | 922 | Across imported visits | CHROME | admin.histSatisfactionHint | w2 |
| admin | 925 | Staff Roster | CHROME | admin.histStaff | w2 |
| admin | 927 | {shifts} weekly shifts imported | CHROME | admin.histStaffHint | w2 |
| admin | 943 | Weekly Demand vs Admissions | CHROME | admin.demandChartTitle | w2 |
| admin | 946 | Summed across the four services for all 52 imported weeks. | CHROME | admin.demandChartDesc | w2 |
| admin | 976 | Patients Requested | CHROME | admin.seriesRequested | w2 |
| admin | 984 | Patients Admitted | CHROME | admin.seriesAdmitted | w2 |
| admin | 992 | Patients Refused | CHROME | admin.seriesRefused | w2 |
| admin | 1004 | Service Performance | CHROME | admin.servicePerfTitle | w2 |
| admin | 1006 | Visits, stay length, satisfaction and roster attendance per service. | CHROME | admin.servicePerfDesc | w2 |
| admin | 1012 | Service | CHROME | admin.colService | w2 |
| admin | 1013 | Visits | CHROME | admin.colVisits | w2 |
| admin | 1014 | Avg Stay | CHROME | admin.colAvgStay | w2 |
| admin | 1015 | Satisfaction | CHROME | admin.colSatisfaction | w2 |
| admin | 1016 | Staff | CHROME | admin.colStaff | w2 |
| admin | 1017 | Attendance | CHROME | admin.colAttendance | w2 |
| admin | 1024 | No historical services imported. | CHROME | admin.noServices | w2 |
| admin | 130 | Emergency (service label) | CHROME | admin.serviceEmergency | w2 |
| admin | 131 | Surgery | CHROME | admin.serviceSurgery | w2 |
| admin | 132 | General Medicine Ward | CHROME | admin.serviceGeneralMedicine | w2 |
| admin | 133 | Intensive Care Unit | CHROME | admin.serviceIcu | w2 |
| admin | 1050 | Roster Attendance | CHROME | admin.rosterTitle | w2 |
| admin | 1052 | Highest attendance across the imported 52-week schedule. | CHROME | admin.rosterDesc | w2 |
| admin | 1056 | No staff attendance imported. | CHROME | admin.noAttendance | w2 |
| admin | 1081 | Import Quality Report | CHROME | admin.qualityTitle | w2 |
| admin | 1085-1090 | Read {rows} schedule rows; {accepted} matched to the roster and {rejected} rejected because {n} names are not on it. {n} matched names had conflicting role/service values, resolved in the roster's favour. | CHROME | admin.qualitySummary | w2 |
| admin | 1093 | The importer did not leave a quality report for this dataset. | CHROME | admin.qualityMissing | w2 |
| admin | 1097 | {n} dataset visits were also seeded as today's waiting tokens so the live screens stay populated. Historical rows never affect today's counters. | CHROME | admin.qualitySeeded | w2 |
| admin | 1106-1110 | No historical dataset imported yet. Run {code} inside {dir} to load the CSVs. | CHROME | admin.histEmpty | w2 |
| admin | 1108 | python import_demo_data.py | NO-TRANSLATE | — | shell command |
| admin | 1110 | backend/ | NO-TRANSLATE | — | path |
| admin | 196 | Failed to load admin analytics | NO-TRANSLATE | — | internal Error only logged |
| admin | 299 | Export failed ({status}) | NO-TRANSLATE | — | internal Error only logged |
| admin | 304 | queueless-today-{date}.csv | NO-TRANSLATE | — | download filename |
| admin | 592 | {item.suggestion} | DATA | — | backend-generated suggestion |
| admin | 746 | {item.priority} | DATA | — | backend enum displayed raw |
| admin | 864/866/871 | {opd.load_level} (Normal/Elevated/Critical) | DATA | — | backend enum displayed raw; optional map keys |
| admin | 831,836,844 | department_name / doctor_name / room_number | DATA | — | API data |
| admin | 1031 | {row.service} (fallback) | DATA | — | API code if not in SERVICE_LABELS |
| admin | 1062-1064 | person.name / person.role | DATA | — | API data |
| admin | 357,361,471,562,587,611,618,852,855 | symbols: Q ⚠️ ⚡ ✓ ⏳ # — | NO-TRANSLATE | — | symbol/punctuation |

## 2. Bảng trích đầy đủ — doctor/page.tsx (93 row)

| Trang | Dòng | Chuỗi hiển thị | Loại | Key đề xuất | Ghi chú/Đợt |
|---|---|---|---|---|---|
| doctor | 24 | Cardiology | DATA | — | fallback dept name (API provides real list) |
| doctor | 25 | General Medicine | DATA | — | fallback dept name |
| doctor | 26 | Orthopedics | DATA | — | fallback dept name |
| doctor | 27 | Dental | DATA | — | fallback dept name |
| doctor | 28 | Neurology | DATA | — | fallback dept name |
| doctor | 29 | Gastroenterology | DATA | — | fallback dept name |
| doctor | 24 | Dr. Sharma | NO-TRANSLATE | — | sample proper name (fallback only) |
| doctor | 25 | Dr. Singh | NO-TRANSLATE | — | sample proper name |
| doctor | 26 | Dr. Kapoor | NO-TRANSLATE | — | sample proper name |
| doctor | 27 | Dr. Mehta | NO-TRANSLATE | — | sample proper name |
| doctor | 28 | Dr. Verma | NO-TRANSLATE | — | sample proper name |
| doctor | 29 | Dr. Malhotra | NO-TRANSLATE | — | sample proper name |
| doctor | 24-29 | Room 204 / 101 / 302 / 108 / 401 / 205 | NO-TRANSLATE | — | room identifiers (fallback only) |
| doctor | 117 | Attending Specialist | CHROME | doctor.fallbackDoctor | w2 |
| doctor | 118 | OPD Room | CHROME | doctor.fallbackRoom | w2 |
| doctor | 93 | Could not load departments and doctors: the request timed out. | CHROME | doctor.errorMetaTimeout | w1 |
| doctor | 138 | Availability status could not be confirmed. Refreshing queue... | CHROME | doctor.errorAvailabilityUnconfirmed | w1 |
| doctor | 153 | Failed to update doctor availability. | CHROME | doctor.errorAvailability | w1 |
| doctor | 161 | Failed to update doctor availability. Backend unreachable. | CHROME | doctor.errorAvailabilityUnreachable | w1 |
| doctor | 146 | {name} status set to {status}. Public OPD updated! | CHROME | doctor.availabilitySet | w2 |
| doctor | 146 | Available | CHROME | doctor.statusAvailable | w2 |
| doctor | 146 | On Break | CHROME | doctor.statusOnBreak | w2 |
| doctor | 202,209,271 | Could not refresh the queue. Showing last loaded patients. | CHROME | doctor.errorRefresh | w1 |
| doctor | 334 | Calling the next patient. | CHROME | doctor.announceCalling | w2 |
| doctor | 354 | Could not call the next patient. | CHROME | doctor.errorCallNext | w1 |
| doctor | 360 | No waiting patients | NO-TRANSLATE | — | API contract check, not displayed |
| doctor | 361 | No patients currently waiting in this department. | CHROME | doctor.noWaiting | w2 |
| doctor | 365 | Token #{n} ({name}) has been called to {room}. | CHROME | doctor.msgCalled | w2 |
| doctor | 373 | Failed to call next patient. Backend unreachable. | CHROME | doctor.errorCallNextUnreachable | w1 |
| doctor | 389 | Skip this patient (no-show)? | CHROME | doctor.confirmSkip | w2 |
| doctor | 389 | Mark consultation completed? | CHROME | doctor.confirmComplete | w2 |
| doctor | 410,434 | Failed to update status to {action}. | CHROME | doctor.errorUpdateStatus | w1 |
| doctor | 419 | Consultation started with | CHROME | doctor.msgConsultStarted | w2 |
| doctor | 420 | Consultation finished for | CHROME | doctor.msgCompleted | w2 |
| doctor | 421 | Marked as skipped for | CHROME | doctor.msgSkipped | w2 |
| doctor | 422 | Called specific patient | CHROME | doctor.msgCalledSpecific | w2 |
| doctor | 423 | Returned to the waiting queue: | CHROME | doctor.msgRequeued | w2 |
| doctor | 427 | {label} Token #{n} ({name}). | CHROME | doctor.msgTokenResult | w2 |
| doctor | 447 | 🚨 Emergency | CHROME | doctor.priorityEmergency | w2 |
| doctor | 453 | 👴 Elderly | CHROME | doctor.priorityElderly | w2 |
| doctor | 459 | 🤰 Pregnant | CHROME | doctor.priorityPregnant | w2 |
| doctor | 465 | 🔄 Follow-up | CHROME | doctor.priorityFollowUp | w2 |
| doctor | 471 | Regular | CHROME | doctor.priorityRegular | w2 |
| doctor | 491 | QueueLess | NO-TRANSLATE | — | brand name |
| doctor | 494 | Staff & Doctor Portal | CHROME | doctor.subtitle | w1 |
| doctor | 517 | Live (Refreshed {time}) | CHROME | doctor.liveRefreshed | w2 |
| doctor | 532 | Doctor Available | CHROME | doctor.doctorAvailable | w1 |
| doctor | 532 | Doctor On Break | CHROME | doctor.doctorOnBreak | w1 |
| doctor | 560 | Select Department: | CHROME | doctor.selectDepartment | w1 |
| doctor | 616 | Close | CHROME | doctor.closeBanner | w1 |
| doctor | 629 | Waiting Patients | CHROME | doctor.statWaiting | w2 |
| doctor | 634 | In line for {dept} | CHROME | doctor.statWaitingHint | w2 |
| doctor | 639 | Priority Cases | CHROME | doctor.statPriority | w2 |
| doctor | 644 | Emergency / Special care | CHROME | doctor.statPriorityHint | w2 |
| doctor | 649 | Currently Serving | CHROME | doctor.statServing | w2 |
| doctor | 652 | None | CHROME | doctor.none | w2 |
| doctor | 655 | Waiting to call | CHROME | doctor.waitingToCall | w2 |
| doctor | 661 | Treated Today | CHROME | doctor.statTreated | w2 |
| doctor | 666 | Completed visits | CHROME | doctor.statTreatedHint | w2 |
| doctor | 679 | Active Consultation | CHROME | doctor.activeConsultation | w2 |
| doctor | 686 | Currently In Room | CHROME | doctor.currentlyInRoom | w2 |
| doctor | 708 | Token Number | CHROME | doctor.tokenNumber | w2 |
| doctor | 720 | Age: {age} • Mobile: +91 {phone} | CHROME | doctor.ageMobile | w2 |
| doctor | 730 | Reason For Visit / Reported Symptoms | CHROME | doctor.symptomsLabel | w2 |
| doctor | 733 | No specific symptoms reported during registration. | CHROME | doctor.noSymptoms | w2 |
| doctor | 745 | ▶ Patient Entered — Start Consultation | CHROME | doctor.btnStartConsult | w1 |
| doctor | 755 | ✓ Complete Consultation & Free Room | CHROME | doctor.btnComplete | w1 |
| doctor | 765 | ⏭ Skip Patient (No Show) | CHROME | doctor.btnSkip | w1 |
| doctor | 775 | Consultation Room Empty | CHROME | doctor.roomEmptyTitle | w2 |
| doctor | 777 | No patient is currently called. Click below to call the next eligible patient according to priority. | CHROME | doctor.roomEmptyDesc | w2 |
| doctor | 787 | Priority Dispatch | CHROME | doctor.dispatchTitle | w2 |
| doctor | 789 | Auto-selects Emergency → Elderly → Pregnant → Follow-up → Regular | CHROME | doctor.dispatchDesc | w2 |
| doctor | 793 | {n} waiting | CHROME | doctor.waitingCount | w2 |
| doctor | 803 | Calling Patient... | CHROME | doctor.btnCalling | w1 |
| doctor | 803 | 📢 Call Next Patient | CHROME | doctor.btnCallNext | w1 |
| doctor | 822 | Waiting Queue ({n}) | CHROME | doctor.tabWaiting | w2 |
| doctor | 832 | Resolved Today ({n}) | CHROME | doctor.tabResolved | w2 |
| doctor | 841 | Loading queue records... | CHROME | doctor.loadingQueue | w2 |
| doctor | 848 | Queue is Clear | CHROME | doctor.queueClearTitle | w2 |
| doctor | 850 | There are no patients waiting in {dept}. | CHROME | doctor.queueClearDesc | w2 |
| doctor | 652,867,922 | Token #{n} | CHROME | doctor.tokenPrefix | w2 |
| doctor | 874 | ({age}y) | CHROME | doctor.ageShort | w2 |
| doctor | 895 | Call Now | CHROME | doctor.btnCallNow | w1 |
| doctor | 910 | No patients treated yet today. | CHROME | doctor.noTreated | w2 |
| doctor | 930 | Phone: +91 {phone} • Priority: {priority} | CHROME | doctor.historyMeta | w2 |
| doctor | 951 | Return this patient to the waiting queue | CHROME | doctor.requeueTitle | w2 |
| doctor | 953 | Requeue | CHROME | doctor.btnRequeue | w1 |
| doctor | 408 | {updated.detail} | DATA | — | backend error text displayed raw |
| doctor | 655,698,942 | {status} raw enum (called/consulting/completed/skipped/cancelled) | DATA | — | backend enum displayed raw |
| doctor | 930 | {priority} raw enum | DATA | — | backend enum displayed raw |
| doctor | 504,579,717 | session.name / dept.name / patient.name | DATA | — | API data |
| doctor | 487,505,507,619,711,862,869,874,882,924 | symbols: Q 🩺 • ✕ ✓ 🚪 # ( ) &ldquo; &rdquo; | NO-TRANSLATE | — | symbol/punctuation |
| doctor | 395,741,751,761,891,948 | consult\|complete\|skip\|call\|requeue (action args) | NO-TRANSLATE | — | code enum; appears inside errorUpdateStatus text |

## 3. Phân đợt

### 3.1. ĐỢT 1 — 32 key ưu tiên (nút · tiêu đề · lỗi · trạng thái)

| # | Key | Chuỗi EN | Trang:Dòng |
|---|---|---|---|
| 1 | `admin.subtitle` | Operations & Analytics Console | admin:364 |
| 2 | `admin.flowNominal` | Hospital Flow Nominal | admin:380 |
| 3 | `admin.flowChecking` | Checking hospital flow… | admin:381 |
| 4 | `admin.exportToday` | ⬇ Export today (CSV) | admin:407 |
| 5 | `admin.doctorConsole` | Doctor Console → | admin:414 |
| 6 | `admin.title` | Hospital Operations Overview | admin:447 |
| 7 | `admin.errorBackendHint` | Ensure the backend server is running at {API_BASE_URL}. | admin:471 |
| 8 | `admin.errorConnect` | Unable to connect to hospital analytics service. | admin:212 |
| 9 | `admin.errorExport` | CSV export failed. Please try again. | admin:313 |
| 10 | `admin.loadingAnalytics` | Loading hospital analytics… | admin:486 |
| 11 | `admin.manageOpd` | Manage OPD → | admin:604 |
| 12 | `admin.openConsole` | Open Console → | admin:879 |
| 13 | `doctor.errorMetaTimeout` | Could not load departments and doctors: the request timed out. | doctor:93 |
| 14 | `doctor.errorAvailabilityUnconfirmed` | Availability status could not be confirmed. Refreshing queue... | doctor:138 |
| 15 | `doctor.errorAvailability` | Failed to update doctor availability. | doctor:153 |
| 16 | `doctor.errorAvailabilityUnreachable` | Failed to update doctor availability. Backend unreachable. | doctor:161 |
| 17 | `doctor.errorRefresh` | Could not refresh the queue. Showing last loaded patients. | doctor:202,209,271 |
| 18 | `doctor.errorCallNext` | Could not call the next patient. | doctor:354 |
| 19 | `doctor.errorCallNextUnreachable` | Failed to call next patient. Backend unreachable. | doctor:373 |
| 20 | `doctor.errorUpdateStatus` | Failed to update status to {action}. | doctor:410,434 |
| 21 | `doctor.subtitle` | Staff & Doctor Portal | doctor:494 |
| 22 | `doctor.doctorAvailable` | Doctor Available | doctor:532 |
| 23 | `doctor.doctorOnBreak` | Doctor On Break | doctor:532 |
| 24 | `doctor.selectDepartment` | Select Department: | doctor:560 |
| 25 | `doctor.closeBanner` | Close | doctor:616 |
| 26 | `doctor.btnStartConsult` | ▶ Patient Entered — Start Consultation | doctor:745 |
| 27 | `doctor.btnComplete` | ✓ Complete Consultation & Free Room | doctor:755 |
| 28 | `doctor.btnSkip` | ⏭ Skip Patient (No Show) | doctor:765 |
| 29 | `doctor.btnCalling` | Calling Patient... | doctor:803 |
| 30 | `doctor.btnCallNext` | 📢 Call Next Patient | doctor:803 |
| 31 | `doctor.btnCallNow` | Call Now | doctor:895 |
| 32 | `doctor.btnRequeue` | Requeue | doctor:953 |

### 3.2. ĐỢT 2 — 142 key còn lại
Toàn bộ CHROME còn lại (nhãn thẻ số liệu + hint, tiêu đề/mô tả/legend biểu đồ, header bảng, badge, nhãn ưu tiên, toast/status template, confirm dialog, empty state, khối Historical + Import Quality, câu mô tả dài, các key dùng chung `common.publicView` / `common.retrying` / `common.loadingEllipsis` / `common.department`). Danh sách đầy đủ = các row cột "Ghi chú/Đợt" = `w2` trong §1–§2. Có thể kéo lên đợt 1 nếu owner muốn: `admin.alertBottlenecks` (378), 5 badge ưu tiên `doctor.priority*` (447–471), 4 nhãn thẻ số liệu `doctor.stat*` (629–661).

### 3.3. Tái dùng key đã có (không thêm mới)
- `common.refreshing` = "Refreshing..." (admin:398)
- `common.refresh` = "↻ Refresh" (admin:398)
- `common.retry` = "Retry" (admin:478, doctor:611)
- `login.signOut` = "Sign out" (admin:424, doctor:542)
- `common.minutes` = "min" (admin:859 "min"; lưu ý admin dùng "m" ở 508/598 — đề nghị thống nhất về key hoặc giữ "m").

## 4. Rủi ro i18n trang y tế + chuỗi nên giữ nguyên tiếng Anh

### 4.1. Rủi ro cụ thể
1. **Sai nghĩa lâm sàng/điều phối**: `Emergency`, `Priority Cases`, `Emergency / Elderly`, `Emergency / Special care`, badge `Emergency/Elderly/Pregnant/Follow-up/Regular`, `Priority Dispatch` và mô tả `Auto-selects Emergency → Elderly → Pregnant → Follow-up → Regular`. Đây là quy tắc phân loại ưu tiên; dịch sai/thuật ngữ lệch với bảng phân loại của bệnh viện có thể gây gọi sai thứ tự khám. Cần owner/bệnh viện chốt thuật ngữ Hindi (ví dụ Emergency = आपातकाल hay इमरजेंसी) trước khi thêm key HI.
2. **Hành động một chiều**: `Skip Patient (No Show)`, confirm `Skip this patient (no-show)?`, `Mark consultation completed?`. Không được dịch "Skip" thành "Cancel/Hủy"; phải giữ nghĩa bỏ lượt do vắng mặt.
3. **Trạng thái backend hiện raw**: `called/consulting/completed/skipped/cancelled` (doctor:655, 698, 942), `priority` (doctor:930), `load_level` Normal/Elevated/Critical (admin:590, 871), `item.priority` (admin:746), `item.suggestion` (admin:592), `updated.detail` (doctor:408). Nếu dịch chrome mà không map các enum này → màn hình trộn Anh/Hindi. Đề nghị map client-side bằng dictionary key cố định (không dịch free-text backend), hoặc giữ nguyên.
4. **Placeholder đổi thứ tự từ**: các template `Token #{n} ({name}) has been called to {room}.`, `{label} Token #{n} ({name}).`, `{n} waiting (~{m}m)`, `There are no patients waiting in {dept}.`, câu Import Quality (4 số). Hindi đảo trật tự → phải dùng placeholder có tên (`{token}`, `{name}`, `{room}`) chứ không ghép chuỗi con; đặc biệt 2 chỗ đang so sánh bằng chính chuỗi hiển thị (`doctor:202/271` so với `doctor:209`) — khi i18n phải đổi sang so sánh theo key/flag, nếu không bản dịch sẽ làm logic retry/banner sai.
5. **Chuỗi chứa token kỹ thuật**: `Failed to update status to {action}.` chèn nguyên `consult/complete/skip/call/requeue`; nếu dịch câu thành tiếng Hindi vẫn lộ token tiếng Anh. Nên map action → nhãn người đọc.
6. **Đơn vị/số**: `min`, `m`, `d`, `{age}y`, `+91`. Dịch đơn vị phải thống nhất; `d` (ngày) hiện khá tối nghĩa. Không dịch dấu phân cách/format số.
7. **Plural/pseudo-plural**: `Bottleneck Alert(s)`, `{n} patients` — tiếng Hindi cần cấu trúc số nhiều khác; nên dùng placeholder số thay vì ghép "(s)".

### 4.2. Đề nghị GIỮ NGUYÊN tiếng Anh / không đưa vào i18n
- Brand: `QueueLess`, chữ `Q`.
- Tên riêng mẫu/fallback: `Dr. Sharma`, `Dr. Singh`, `Dr. Kapoor`, `Dr. Mehta`, `Dr. Verma`, `Dr. Malhotra`; mã phòng `Room 204/101/302/108/401/205`.
- Tên khoa fallback `Cardiology/General Medicine/...`: là dữ liệu (API trả tên khoa thật); nếu muốn Hindi phải map theo `code`, không sửa hằng fallback thành chuỗi dịch.
- Lệnh/đường dẫn: `python import_demo_data.py`, `backend/`, tên file `queueless-today-{date}.csv`.
- Contract/log nội bộ: `No waiting patients`, `Failed to load admin analytics`, `Export failed ({status})`, `AbortError`, `visibilitychange`.
- Symbol/emoji/dấu: `⚠️ ⚡ ✓ ⏳ 📅 🩺 ● ✕ 🚪 → ↗ ❯ # — • ( ) : / ~`.
- Thuật ngữ vận hành phổ biến ở Ấn Độ nên chốt glossary (có thể giữ EN hoặc transliterate): `OPD`, `Token`, `CSV`, `PIN`. **Quyết định thuộc owner.**
- `+91` trong `Mobile: +91` / `Phone: +91`: hiện hardcode; không phải chuỗi dịch mà là format dữ liệu (xem §5).

## 5. Phát hiện chuỗi hiển thị sai / khó hiểu (đề nghị owner quyết, chưa sửa)

1. **admin:471** — banner lỗi luôn nối `Ensure the backend server is running at {API_BASE_URL}.` cho **mọi** lỗi, kể cả `CSV export failed` (313) khi backend vẫn sống; đồng thời lộ URL nội bộ `API_BASE_URL` ra UI.
2. **doctor:202/209/271** — logic xoá banner dựa trên so sánh đúng chuỗi hiển thị `"Could not refresh the queue. Showing last loaded patients."`. Sẽ vỡ khi i18n (cùng 271 trong effect focus). Cần refactor sang mã lỗi trước khi dịch.
3. **doctor:698** — badge hiển thị `● {activePatient.status}` raw lowercase (`called`, `consulting`); **doctor:655** hiển thị `activePatient.status.toUpperCase()` (`CALLED`), **doctor:942** hiển thị raw lowercase (`completed`, `skipped`). Cùng một trạng thái nhưng 2 kiểu chữ và chưa dịch.
4. **doctor:146** — thông báo "status set to `Available`/`On Break`" nhưng nút header (532) là `Doctor Available`/`Doctor On Break`; tên trạng thái không thống nhất. Ngoài ra câu hiển thị tên bác sĩ `{updated.name} status set to...` — ngữ pháp lai.
5. **doctor:410/434** — lỗi `Failed to update status to {action}.` lộ token `consult/requeue...` không phải ngôn ngữ người dùng.
6. **doctor:720 / 930** — hardcode `+91` trước `phone`; nếu backend đã trả số có +91 hoặc số không phải Ấn Độ sẽ hiển thị sai (`+91 +91...`). Nên format từ dữ liệu.
7. **doctor:504** — header hiển thị `{session?.name || currentOpd.doctor}` rồi ngay sau là `{currentOpd.doctor}`: nếu session.name trùng tên bác sĩ sẽ lặp tên 2 lần (`Dr. X • Dr. X • Room ...`).
8. **admin:859** — `avg_wait_minutes > 0` mới hiện phút, còn lại hiện `No wait`: trường hợp API trả null/NaN cũng bị hiển thị "No wait" (gây hiểu nhầm là không phải chờ), thay vì "—".
9. **admin:508/598** — đơn vị viết tắt `m` dính liền số (`~12m avg wait`) và `avg wait` viết tắt; admin:847 dùng `patients`, doctor:793 dùng `waiting`; không thống nhất.
10. **admin:590** — `{item.department_name} — {item.load_level} Queue Load` (load_level là enum backend tiếng Anh, còn suggestion bên dưới là câu tiếng Anh tự do từ backend) → khó dịch đồng bộ nếu backend không đổi.
11. **admin:1085-1090** — câu Import Quality đọc "0 names are not on it" / "0 matched names had conflicting..." khi count = 0 (ngữ pháp/kỳ quặc); nên ẩn mệnh đề khi 0.
12. **admin:916/1034** — `Avg. Length of Stay` hiển thị `5d`; `d` không rõ nghĩa, nên "days" hoặc "ngày".
13. **doctor:850 / 634** — fallback `Department` / `OPD Room` / `Attending Specialist` (doctor:112/117/118) là chrome tiếng Anh sẽ lộ khi API khoa/doctor chưa về; cần đưa vào đợt 2 và giữ nhất quán.

## 6. Xác nhận phạm vi (không sửa gì)
- Không sửa `app/admin/page.tsx`, `app/doctor/page.tsx`, `lib/i18n.tsx`, `layout.tsx`, `SkipLink` hay bất kỳ file source nào. SHA 2 file đích trước/sau: `72793087` / `5cfd9808`.
- Không chạy `next build`; không dùng browser; không claim runtime.
- Chờ A11y thêm key (parity 330 → 330+174 nếu full; hoặc 330+32 cho đợt 1) rồi lane Ops mới ÁP vào 2 trang.
