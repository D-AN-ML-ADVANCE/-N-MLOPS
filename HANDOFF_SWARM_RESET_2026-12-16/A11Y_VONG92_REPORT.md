# A11Y VÒNG 92 — AUDIT VỆ SINH i18n (read-only, 609 key)

Ngày: 2026-12-18 · Lane: UX-A11Y · **Không sửa dict**, không browser, không `next build`.

Snapshot đo lúc **2026-12-18T13:51:27Z** (script `a11y_v92_audit.mjs`, log `a11y_v92_audit_log.txt`).
Lưu ý: Ops đang áp key song song nên dead key giảm trong lúc audit: 94 (13:47Z) → 80 (13:50:31Z)
→ **54 (13:51:27Z)**. Số dưới đây là snapshot cuối; key nào vừa được Ops áp sẽ rời nhóm (b).

## 0. Tổng quan

| Hạng mục | Số |
|---|---|
| Keys EN / HI | 609 / 609, parity 0 lệch |
| File nguồn quét (.ts/.tsx: app+components+lib, trừ lib/i18n.tsx) | 54 |
| Dùng literal (xuất hiện `"key"`/`'key'`/`` `key` ``) | 546 |
| Dùng động (map/template) — không kết luận dead | 9 |
| Dead (không thấy dùng) | **54** |
| EN==HI | **15** (đúng 15 EN-both đã biết; 0 ngoài danh sách) |
| Nhóm trùng value EN | **29 nhóm / 69 key** |

## 1. DEAD KEYS — bảng (a)/(b)/(c) (tổng 54)

### (a) Key cũ còn sót — 2 key
| Key | EN | Ghi chú |
|---|---|---|
| `common.you` | You | không có tham chiếu nào trong 54 file |
| `verify.errorSend` | Could not send the OTP. Please try again. | trang verify dùng errorPhone/errorVerify/errorUnreachable, không dùng key này |

Không xoá (chỉ báo). Đề nghị owner/Public quyết: xoá hoặc nối vào luồng lỗi gửi OTP.

### (b) Key vừa thêm, lane chưa áp — 52 key

**Ops (admin/doctor/common) — 51 key:**
- `admin.*` — 30 key (v87 lô 3): `admin.allNominal`, `admin.loadingDeptLoadsHint`, `admin.flowChartTitle`,
  `admin.flowChartDesc`, `admin.opdHours`, `admin.seriesPatientIntake`, `admin.seriesCapacity`,
  `admin.loadingFlow`, `admin.priorityChartTitle`, `admin.priorityChartDesc`, `admin.noPriorityData`,
  `admin.workloadChartTitle`, `admin.workloadChartDesc`, `admin.loadingWorkload`, `admin.matrixTitle`,
  `admin.matrixDesc`, `admin.colDoctor`, `admin.colRoom`, `admin.colWaiting`, `admin.colNowServing`,
  `admin.colEstWait`, `admin.colLoadLevel`, `admin.colAction`, `admin.loadingDeptLoads`,
  `admin.noDeptLoads`, `admin.onBreakBadge`, `admin.unitPatients`, `admin.noWait`,
  `admin.histTitle`, `admin.histDesc`.
- `doctor.*` — 17 key: `doctor.ageMobile`, `doctor.symptomsLabel`, `doctor.noSymptoms`,
  `doctor.roomEmptyTitle`, `doctor.roomEmptyDesc`, `doctor.dispatchTitle`, `doctor.dispatchDesc`,
  `doctor.waitingCount`, `doctor.tabWaiting`, `doctor.tabResolved`, `doctor.loadingQueue`,
  `doctor.queueClearTitle`, `doctor.queueClearDesc`, `doctor.ageShort`, `doctor.noTreated`,
  `doctor.historyMeta`, `doctor.requeueTitle`.
- `common.*` — 4 key (v91): `common.publicView`, `common.retrying`, `common.loadingEllipsis`,
  `common.department`.

**3D/2D — 1 key:** `clinic.shortWait` (v88, chưa áp vào Clinic2D/3DClient).

### (c) Dùng qua biến/template — 9 key (KHÔNG phải dead)
- 6 key `status.*` (`status.waiting`, `status.called`, `status.consulting`, `status.completed`,
  `status.skipped`, `status.cancelled`): nằm trong `VISIT_STATUS_KEYS` (lib/i18n.tsx) và dùng qua
  `t(VISIT_STATUS_KEYS[patient.status])` ở QueueClient.
- 3 key `login.role.*` (`login.role.admin`, `login.role.hospital`, `login.role.staff`): dùng qua
  template literal `` t(`login.role.${mismatchRole}`) `` ở SectionLoginClient (2 site).

## 2. EN==HI — 15 key, tất cả đều là EN-both có chủ ý (0 key ngoài danh sách)

| Key | Value (EN=HI) | Lý do |
|---|---|---|
| `doctor.priorityEmergency` | 🚨 Emergency | phân loại ưu tiên lâm sàng (v86) |
| `doctor.priorityElderly` | 👴 Elderly | phân loại ưu tiên lâm sàng |
| `doctor.priorityPregnant` | 🤰 Pregnant | phân loại ưu tiên lâm sàng |
| `doctor.priorityFollowUp` | 🔄 Follow-up | phân loại ưu tiên lâm sàng |
| `doctor.priorityRegular` | Regular | phân loại ưu tiên lâm sàng |
| `doctor.statPriority` | Priority Cases | thuật ngữ ưu tiên (v86) |
| `doctor.statPriorityHint` | Emergency / Special care | thuật ngữ ưu tiên (v86) |
| `admin.statPriorityHint` | Emergency / Elderly | thuật ngữ ưu tiên (v86) |
| `admin.priorityChartDesc` | Emergency vs regular hospital intake distribution. | thuật ngữ Emergency (v87) |
| `admin.serviceEmergency` | Emergency | tên dịch vụ/khoa (v89) |
| `admin.serviceSurgery` | Surgery | tên dịch vụ/khoa (v89) |
| `admin.serviceGeneralMedicine` | General Medicine Ward | tên dịch vụ/khoa (v89) |
| `admin.serviceIcu` | Intensive Care Unit | tên dịch vụ/khoa (v89) |
| `doctor.dispatchTitle` | Priority Dispatch | quy tắc điều phối ưu tiên (v91) |
| `doctor.dispatchDesc` | Auto-selects Emergency → Elderly → Pregnant → Follow-up → Regular | quy tắc điều phối ưu tiên (v91) |

Không có key nào EN==HI ngoài 15 key này. Không có chuỗi đáng lẽ dịch được nhưng bị bỏ sót.

## 3. TRÙNG VALUE EN — 29 nhóm / 69 key

Top 10 nhóm lớn nhất (value → các key):

| # | Value EN | Số key | Keys | Gợi ý |
|---:|---|---:|---|---|
| 1 | Staff | 4 | nav.staff, login.role.staff, sections.staff.title, admin.colStaff | khác namespace/ngữ cảnh; giữ tách hoặc gộp qua key chung `common.staff` |
| 2 | Age | 4 | register.ageLabel, register.agePlaceholder, queue.age, queue.slip.age | label + placeholder trùng chuỗi; có thể tái dùng 1 key `common.age` |
| 3 | Hospital | 3 | nav.hospital, login.role.hospital, sections.hospital.title | tên vai trò/section; tách namespace là chủ ý |
| 4 | Admin | 3 | nav.admin, login.role.admin, sections.admin.title | như trên |
| 5 | Available | 3 | status.available, hospital.available, doctor.statusAvailable | **ứng viên gộp `status.available`** (cùng nghĩa) |
| 6 | Priority | 3 | register.priorityLabel, queue.priority, queue.slip.priority | **ứng viên gộp `common.priority`** |
| 7 | Emergency | 3 | dept.emergency, priority.emergency, admin.serviceEmergency | tách ngữ cảnh (khoa/mức ưu tiên/dịch vụ lịch sử) — giữ |
| 8 | Patient | 3 | queue.patient, queue.slip.patient, sections.patient.title | tách ngữ cảnh; có thể gộp 2 key queue |
| 9 | Employee code + PIN | 3 | sections.staff.criterion1, sections.hospital.criterion1, sections.admin.criterion1 | **ứng viên gộp 1 key chung** |
| 10 | Sign in | 2 | nav.signIn, login.submit | tách nav/nút; giữ |

Các nhóm còn lại (19 nhóm, 2 key/nhóm): `Department` (common.department, register.departmentLabel),
`Track Existing Token` (hero.ctaSecondary, cta.secondary), `Updated {time}` (live.updated, queue.updated),
`Attending Specialist` (card.attending, doctor.fallbackDoctor), `Est. Wait` (card.estWait, admin.colEstWait),
`Now Serving` (card.nowServing, admin.colNowServing), `No wait` (wait.noWait, admin.noWait),
`Home` (footer.home, clinic.home), `Mobile Number` (verify.mobileLabel, check.phoneLabel),
`Unable to reach the QueueLess server. Please try again.` (verify.errorUnreachable, login.errorUnreachable),
`Surgery` (dept.surgery, admin.serviceSurgery), `General Medicine Ward` (dept.general_medicine,
admin.serviceGeneralMedicine), `Intensive Care Unit` (dept.icu, admin.serviceIcu),
`Regular` (priority.regular, doctor.priorityRegular), `Currently Serving` (queue.currentlyServing,
doctor.statServing), `Waiting` (status.waiting, admin.colWaiting), `Open my queue →`
(login.continueToken, sections.patientContinue), `OPD hours` (hospital.timing, clinic.detailHours),
`Room` (hospital.room, admin.colRoom).

Nhận xét: phần lớn trùng do namespace chủ đích (clinic vs admin/doctor vs queue). Ứng viên gộp đáng làm
nhất: `Available` (3), `Priority` (3), `Employee code + PIN` (3), `Age` (4), `Department` (2),
`Updated {time}` (2), `Currently Serving` (2), `OPD hours` (2). **Không gộp trong vòng này** (read-only,
cần owner duyệt vì đổi key ảnh hưởng call site nhiều lane).

## 4. Verify (read-only, không đổi hash)

- `a11y_v92_audit.mjs` **EXIT 0** / 7 check PASS (keys 609 parity; used+dynamic+dead=keys;
  dead=a+b; (a)=2; (c)=9; EN==HI=15; duplicate groups=29).
- `lib/i18n.tsx` sha256 **`83cd58c7…`** (không đổi); switcher `4873da8f…`, SkipLink `f3dc44cb…`,
  globals `e0d8e6ad…` (không đổi).
- `tsc --noEmit` toàn project **EXIT 0**, 0 dòng, 16.23s.
- `eslint` 3 file owned **EXIT 0**, 0 dòng, 24.28s.
