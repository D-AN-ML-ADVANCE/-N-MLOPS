# OPS vòng 70 — áp nốt lô 6 (22 key) + completeness CHROME = 0

Ngày: 2026-12-18 · Lane UI-OPS · Không browser, không `next build`, không sửa `lib/i18n.tsx`.

## 0. Hash cuối
| File | Trước | Sau |
|---|---|---|
| app/admin/page.tsx | `6437aac7…` | **`da2f8756…`** |
| app/doctor/page.tsx | `7a5df1f6…` | **`861fb1d8…`** |
| app/hospital/page.tsx | `f9d6b689…` | không đổi |
| lib/i18n.tsx (A11y) | `83cd58c7…` | `c42d5d62…` (parity **620/620**) |

## 1. 22 key lô 6 (v91) — 31 site
| # | Key | Sites | Placeholder |
|---:|---|---|---|
| 1 | `common.publicView` | admin 1 + doctor 1 | |
| 2 | `common.retrying` | admin 1 + doctor 1 | |
| 3 | `common.loadingEllipsis` | admin 6 | |
| 4 | `common.department` | admin 1 | |
| 5 | `doctor.ageMobile` | doctor 1 | `{age, phone}` |
| 6 | `doctor.symptomsLabel` | doctor 1 | |
| 7 | `doctor.noSymptoms` | doctor 1 | |
| 8 | `doctor.roomEmptyTitle` | doctor 1 | |
| 9 | `doctor.roomEmptyDesc` | doctor 1 | |
| 10 | `doctor.dispatchTitle` | doctor 1 | EN-both (lâm sàng) |
| 11 | `doctor.dispatchDesc` | doctor 1 | EN-both (lâm sàng) |
| 12 | `doctor.waitingCount` | doctor 1 | `{n}` |
| 13 | `doctor.tabWaiting` | doctor 1 | `{n}` |
| 14 | `doctor.tabResolved` | doctor 1 | `{n}` |
| 15 | `doctor.loadingQueue` | doctor 1 | |
| 16 | `doctor.queueClearTitle` | doctor 1 | |
| 17 | `doctor.queueClearDesc` | doctor 1 | `{dept}` |
| 18 | `doctor.tokenPrefix` | doctor 3 | `{n}` |
| 19 | `doctor.ageShort` | doctor 1 | `{age}` |
| 20 | `doctor.noTreated` | doctor 1 | |
| 21 | `doctor.historyMeta` | doctor 1 | `{phone, priority}` |
| 22 | `doctor.requeueTitle` | doctor 1 | |

- **8 placeholder key có site mới = 10 site** (`tokenPrefix` 3 site; còn lại 1 site/key).
- 2 EN-both: `doctor.dispatchTitle`, `doctor.dispatchDesc`.
- Để completeness=0, áp tiếp **30 key admin còn hardcoded** (đã có sẵn trong dict từ các lô A11y trước) gồm:
  `admin.allNominal`, `loadingDeptLoadsHint`, `flowChartTitle/Desc`, `opdHours`, `seriesPatientIntake/Capacity`,
  `loadingFlow`, `priorityChartTitle/Desc`, `noPriorityData`, `workloadChartTitle/Desc`, `loadingWorkload`,
  `matrixTitle/Desc`, `colDoctor/Room/Waiting/NowServing/EstWait/LoadLevel/Action`, `loadingDeptLoads`, `noDeptLoads`,
  `onBreakBadge`, `unitPatients`, `noWait`, `histTitle`, `histDesc`; cộng 4 reuse key
  (`common.refresh`, `common.refreshing`, `common.retry`, `login.signOut`). Chart series
  `Waiting in Queue` / `Completed Visits` dùng `admin.statWaiting` / `admin.statCompleted`.
- `admin.noWait`: `fmtWait(value, noWait)` nhận label qua `t("admin.noWait")`, bỏ literal mặc định "No wait".

## 2. Completeness
- `proof70.cjs`: **PROVE70_EXIT:0** — 22/22 dict EN exact, HI đúng (2 EN-both), 31 site, 8 placeholder key/10 site đúng tên,
  old literal gone, comparison literals untouched (`"No waiting patients"` 1, status 12, code refresh 1), 3 control âm.
- **Completeness (inventory v62): 178/178 CHROME row có site `t()` → remaining = 0.**
- Raw AST extraction (`i18n62/extract.mjs` → `raw70.json`): còn 60 literal UI-like, tất cả thuộc nhóm cho phép:
  symbols/emoji/dấu, unit `min`/`%`, brand `QueueLess`/`Q`, filename `queueless-today-*.csv`, internal errors,
  API paths, fallback data `Cardiology…`, `&ldquo;/&rdquo;`, comparator `"No waiting patients"`. **0 CHROME tiếng Anh.**
- `qa69.cjs` trên source cuối: **193 site `t()`, 178 key distinct, 28 placeholder site, 0 issue**
  (nested t=0, t trong template literal=0, concat `+`=0, JSX text tiếng Anh kề `t()`=0, thiếu/thừa placeholder=0).
- `prove65`, `prove65_i18n`, `proof67`, `proof68`, `proof69`, `proof70`: tất cả EXIT 0.

## 3. Gate (port 8078)
- DB copy mới `queueless.db` `6ac57f96…` == `uiops70/test.db`; backend 1 tiến trình 8078.
- probe70/export70 EXIT 0 fails=[] (A 173 B, 9 cột, 1 row; B 91 B header-only).
- audit51/53/54/55/56/58 EXIT 0; audit57c allowlist cập nhật cho 2 payload đã i18n (`admin.unitPatients`,
  `fmtWait(..., t("admin.noWait"))`) → EXIT 0; census61 EXIT 0; **measure50 17/17 MISSING=0**; content OK.
- tsc toàn project EXIT 0 (0 dòng, 13 s); eslint 3 file EXIT 0 (0 dòng, 21 s).
- Stop 8078 lệnh riêng: `PGREP_8078_EMPTY`, `PORT_8078_HTTP:000`, `PORT_8078_DOWN`.

Artifacts: `$JCODE_SCRATCH_DIR/uiops70/` (`proof70.out`, `raw70.json`, `qa69.out`, `probe70.out`, `export70.out`, `audit*.out`, `measure50.out`, `tsc70.log`, `eslint70.log`, `hashes70-final.txt`).
