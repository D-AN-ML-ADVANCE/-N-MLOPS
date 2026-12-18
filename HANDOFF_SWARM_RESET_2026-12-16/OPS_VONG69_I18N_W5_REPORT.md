# OPS vòng 69 — áp 30 key admin/doctor lô 5 (A11y v90)

Ngày: 2026-12-18 · Lane UI-OPS · Không browser, không `next build`, không sửa `lib/i18n.tsx`.
Ghi chú: hash admin/doctor bên dưới là hash CUỐI sau khi hoàn tất thêm vòng 70 (lô 6 + completeness).

## 0. Hash cuối
| File | Trước v69 | Sau v69+v70 |
|---|---|---|
| app/admin/page.tsx | `6437aac7…` | **`da2f8756…`** |
| app/doctor/page.tsx | `7a5df1f6…` | **`861fb1d8…`** |
| app/hospital/page.tsx | `f9d6b689…` | không đổi |
| lib/i18n.tsx (A11y) | `83cd58c7…` (609) | **`c42d5d62…`** (parity **620/620**) |

## 1. 30 key v90 đã áp
- Admin 5: `admin.qualityTitle`, `admin.qualitySummary`, `admin.qualityMissing`, `admin.qualitySeeded`, `admin.histEmpty`.
- Doctor 25: `doctor.fallbackDoctor`, `fallbackRoom`, `availabilitySet`, `statusAvailable`, `statusOnBreak`,
  `announceCalling`, `noWaiting`, `msgCalled`, `confirmSkip`, `confirmComplete`, `msgConsultStarted`, `msgCompleted`,
  `msgSkipped`, `msgCalledSpecific`, `msgRequeued`, `msgTokenResult`, `liveRefreshed`, `statServing`, `none`,
  `waitingToCall`, `statTreated`, `statTreatedHint`, `activeConsultation`, `currentlyInRoom`, `tokenNumber`.
- 31 site (30 key; `doctor.fallbackRoom` 2 site: currentOpd + header hide condition).
- **7 placeholder key có site mới = 7 site**: `admin.qualitySummary` `{rows, accepted, rejected, n}`,
  `admin.qualitySeeded` `{n}`, `admin.histEmpty` `{code, dir}`, `doctor.availabilitySet` `{name, status}`,
  `doctor.msgCalled` `{n, name, room}`, `doctor.msgTokenResult` `{label, n, name}`, `doctor.liveRefreshed` `{time}`.
- `admin.qualitySummary`: key có 1 `{n}` dùng cho 2 đại lượng khác nhau (rejected_name_count và conflicts) và
  luôn chứa 2 mệnh đề. Ops giữ nguyên fix A3 (ẩn mệnh đề khi count=0) bằng marker nội bộ trong
  `scheduleQualityLine(schedule, t)`: EN/HI đều cho kết quả đúng clean/rejected/conflicts và độc lập 2 số.
  Không thêm/không sửa key.
- `doctor.fallbackDoctor/Room` áp thay placeholder "—" trong `currentOpd`, header vẫn ẩn room khi là fallback
  (`currentOpd.room !== t("doctor.fallbackRoom")`).
- `doctor.confirmSkip` giữ nghĩa "bỏ lượt do vắng mặt" theo HI v90.

## 2. Chứng minh
- `proof69.cjs`: **192 PASS, PROVE69_EXIT:0** (dict thật parity 620, 30/30 EN exact, HI translated, 7/7 placeholder
  call site đúng tên, 31 site, old literal gone, comparison literals untouched, 2 control âm).
- `prove65` cập nhật A3 theo `scheduleQualityLine(schedule, t)` + test thêm EN/HI & 2 counts độc lập; A6 theo
  fallback keys; **EXIT 0**.
- `prove65_i18n`, `proof67` (statWaiting/statCompleted thêm site chart series → 32 site), `proof68`: đều EXIT 0.
- `qa69.cjs`: 0 issue (nested t=0, template t=0, concat=0, adjacent English=0, placeholder args sai=0).

## 3. Gate (port 8078)
- DB copy mới `queueless.db` `6ac57f96…` == `uiops70/test.db`; backend 1 tiến trình 8078.
- probe70/export70 EXIT 0 fails=[] (A 173 B, 9 cột, 1 row; B 91 B header-only);
  audit51/53/54/55/56/58 EXIT 0; audit57c cập nhật allowlist cho `t("admin.unitPatients")` + `fmtWait(..., t("admin.noWait"))` → EXIT 0;
  census61 EXIT 0; measure50 **17/17 MISSING=0**; content_integrity OK.
- tsc toàn project EXIT 0 (0 dòng, 13 s); eslint 3 file EXIT 0 (0 dòng, 21 s).
- Stop 8078 lệnh riêng: `PGREP_8078_EMPTY`, `PORT_8078_HTTP:000`, `PORT_8078_DOWN`.

Artifacts: `$JCODE_SCRATCH_DIR/uiops70/` (`proof69.out`, `prove65*.out`, `qa69.out`, `probe70.out`, `export70.out`, `audit*.out`, `measure50.out`, `tsc70.log`, `eslint70.log`, `hashes70-final.txt`).
