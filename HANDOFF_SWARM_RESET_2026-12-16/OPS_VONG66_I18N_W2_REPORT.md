# OPS vòng 66 — áp 30 key admin/doctor đợt 2 (A11y v86)

Ngày: 2026-12-18 (+07) · Lane UI-OPS · Repo `frontend/`
Không browser, không `next build`, không sửa `lib/i18n.tsx` / `app/globals.css`.

## 0. Hash
| File | Trước | Sau | Ghi chú |
|---|---|---|---|
| app/admin/page.tsx | `3278966c…` | **`1adfa89e…`** | +21 site `t()` |
| app/doctor/page.tsx | `1f1ff60a…` | **`7a5df1f6…`** | +9 site `t()` |
| app/hospital/page.tsx | `f9d6b689…` | không đổi | — |
| lib/i18n.tsx (A11y) | `a9285170…` (452) | `2be5a3d3…` (parity **482/482** lúc đo cuối) | không chạm |

Full: admin `1adfa89e06de1ed5844057a0863943c4894f2424f1331d0790f0dbd2b7fe1247`,
doctor `7a5df1f6a060fc55625c6bc5072611affcac5f68b0a031c97cc425e0701b3275`.
Tổng site `t()` mới: **30/30** (admin 21 + doctor 9). Tổng call site `t("admin.*")`/`t("doctor.*")`:
admin **33** (12 cũ + 21), doctor **30** (21 cũ + 9).

## 1. Bảng 30 key đã áp
| # | Key | Site | Placeholder / call site |
|---:|---|---|---|
| 1 | `admin.alertBottlenecks` | admin:415 | `{ n: fmtMetric(activeBottlenecks.length) }` |
| 2 | `doctor.priorityEmergency` | doctor:468 | EN-both (lâm sàng) |
| 3 | `doctor.priorityElderly` | doctor:474 | EN-both (lâm sàng) |
| 4 | `doctor.priorityPregnant` | doctor:480 | EN-both (lâm sàng) |
| 5 | `doctor.priorityFollowUp` | doctor:486 | EN-both (lâm sàng) |
| 6 | `doctor.priorityRegular` | doctor:492 | EN-both (lâm sàng) |
| 7 | `doctor.statWaiting` | doctor:652 | |
| 8 | `doctor.statWaitingHint` | doctor:657 | `{ dept: currentOpd.name }` |
| 9 | `doctor.statPriority` | doctor:662 | EN-both (lâm sàng) |
| 10 | `doctor.statPriorityHint` | doctor:667 | EN-both (lâm sàng) |
| 11 | `admin.autoRefreshLast` | admin:424 | `{ time: formatClock(lastUpdated) || "—" }` |
| 12 | `admin.description` | admin:487 | |
| 13 | `admin.todayLiveFlow` | admin:493 | |
| 14 | `admin.statTotalIntake` | admin:529 | |
| 15 | `admin.statTotalIntakeHint` | admin:534 | |
| 16 | `admin.statWaiting` | admin:539 | |
| 17 | `admin.statAvgWait` | admin:545 | `{ n: fmtMetric(overview?.avg_wait_minutes) }` |
| 18 | `admin.statConsulting` | admin:551 | |
| 19 | `admin.statConsultingHint` | admin:556 | |
| 20 | `admin.statCompleted` | admin:561 | |
| 21 | `admin.statCompletedHint` | admin:566 | |
| 22 | `admin.statPriority` | admin:571 | |
| 23 | `admin.statPriorityHint` | admin:576 | EN-both (lâm sàng) |
| 24 | `admin.statPhysicians` | admin:581 | |
| 25 | `admin.statPhysiciansHint` | admin:590 | |
| 26 | `admin.bottleneckTitle` | admin:603 | |
| 27 | `admin.bottleneckDesc` | admin:606 | |
| 28 | `admin.bottleneckBadge` | admin:612 | |
| 29 | `admin.queueLoad` | admin:627 | `{ dept: item.department_name, load_level: item.load_level }` |
| 30 | `admin.waitingHint` | admin:635 | `{ n: fmtMetric(item.waiting), m: fmtMetric(item.avg_wait_minutes) }` |

- 6 key placeholder (`admin.alertBottlenecks`, `doctor.statWaitingHint`, `admin.autoRefreshLast`,
  `admin.statAvgWait`, `admin.queueLoad`, `admin.waitingHint`) truyền đúng tên biến, EN/HI cùng tập placeholder.
- 8 key lâm sàng giữ EN cả 2 locale (5 badge priority + `doctor.statPriority` + `doctor.statPriorityHint`
  + `admin.statPriorityHint`): EN===HI có chủ ý.
- Không đổi cách tính số: `fmtMetric` vẫn như cũ; 2 site đơn vị `min` chuyển đơn vị vào dict
  (`~{n}m avg wait`, `{n} waiting (~{m}m)`) nên truyền `fmtMetric(...)` không suffix.
- Không đổi `data.message === "No waiting patients"` (1→1), status enum (12→12), refresh `code:"refresh"` (1→1).
- Chart Recharts `name="Waiting in Queue"` / `name="Completed Visits"` giữ nguyên (series name, không phải stat card).

## 2. Chứng minh (`proof67.cjs`, 222 PASS, `PROVE67_FINAL_EXIT:0`)
Đọc dict thật từ `lib/i18n.tsx` bằng TS AST:
- parity EN=HI **482/482** (dynamic; lúc bắt đầu vòng là 452, A11y cập nhật song song lên 482, 30 key vẫn đủ EN+HI).
- 30/30 EN đúng nguyên văn report v86; 30/30 HI present non-empty; 6 placeholder EN==HI; 8 EN-both `EN===HI`; 22 dịch `HI!==EN`.
- 30/30 key có đúng 1 site trong admin/doctor; 6/6 call site placeholder đúng tên; 4 regex logic số giữ nguyên.
- 16 literal cũ admin + 7 literal cũ doctor có trong snapshot trước và đã mất trong source sau;
  literal so sánh dữ liệu còn nguyên.
- Control âm: (A) đổi `{ dept` → `{ dep` ở `admin.queueLoad` → mismatch bắt được;
  (B) xoá value HI `doctor.statWaiting` → thiếu key bắt được;
  (C) bỏ `{m}` trong EN `admin.waitingHint` → placeholder EN≠HI bắt được.
- prove65 (A1–A8, cập nhật A8 cho đơn vị đã vào dict): **EXIT 0 / 56 PASS**;
  prove65_i18n (32 key w1, parity dynamic): **EXIT 0 / 146 PASS**, parity 482/482.

## 3. Gate Ops (port 8076)
- DB copy mới: `backend/queueless.db` sha `6ac57f96…` == `uiops67/test.db`.
- `probe67.py`: EXIT 0 — 3 login, 7×401, call/consult/complete 200, double-complete 409, skip/requeue 409/409,
  overview/department-load/analytics sạch.
- `export67.py` seed "V67 Test" phone 9999999994: EXIT 0 fails=[] — ca A 173 B (9 cột, 1 row, IST, không `= + @`),
  ca B 91 B header-only.
- `audit51/53/54/55/56/57c/58`: EXIT 0 fails=[]; `census61`: EXIT 0; `measure50`: **TOTAL=17 MISSING=0**;
  `content_integrity`: **OK**.
- `tsc --noEmit` toàn project: **EXIT 0**, 0 dòng, 63 s.
- `eslint` 3 file: **EXIT 0**, 0 dòng, 80 s.
- Cleanup: `kill -TERM 93218` (lệnh riêng) → `PGREP_8076_EMPTY`, `PORT_8076_HTTP:000`, `PORT_8076_DOWN`.

## 4. Artifacts
`$JCODE_SCRATCH_DIR/uiops67/`: `proof67_final.out`, `prove65.out`, `prove65_i18n_final.out`, `probe67.out`,
`export67.out`, `audit*.out`, `census61.out`, `measure50.out`, `content67.out`, `tsc67.log`, `eslint67.log`,
`hashes67-final.txt`, `db67-sha.txt`.
