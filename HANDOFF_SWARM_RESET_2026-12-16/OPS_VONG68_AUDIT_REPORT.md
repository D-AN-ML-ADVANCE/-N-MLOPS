# OPS vòng 68 — AUDIT literal còn lại sau 92 key (read-only)

Ngày: 2026-12-18 (+07) · Lane UI-OPS · Repo `frontend/`
Không sửa source sản phẩm (audit thuần đọc). Snapshot đo: trước khi v90 live (`lib/i18n.tsx` `a9008a82`, parity 557).
Công cụ: `i18n62/extract.mjs` (AST) → `uiops69/raw68.json` (460 raw: admin 239, doctor 221); đối chiếu inventory 214 row
(`i18n62/rows.mjs`) + dict thật; `uiops69/qa68.cjs`; file `uiops69/remaining82.txt`.

## 0. Tổng quan

| Hạng mục | Số lượng |
|---|---:|
| Key đã áp vào admin/doctor | 92 key / **93 site** (admin 63 site, doctor 30 site; `doctor.errorUpdateStatus` 2 site) |
| CHROME còn hardcoded thuộc danh sách 178 row (a) | **82 row** (39 admin-side + 46 doctor-side, 3 row shared) |
| — trong đó key đã có sẵn trong dict (chờ áp) | **60** (admin 35, doctor 25) |
| — trong đó key CHƯA có trong dict | **22** (4 `common.*` + 18 `doctor.*`) |
| CHROME mới KHÔNG thuộc danh sách 214 (b) | **0** |
| DATA + NO-TRANSLATE (c) | 16 DATA + 20 NO-TRANSLATE (theo inventory v62; không đổi) |

Không phát hiện CHROME mới ngoài danh sách 178. Mọi literal hiển thị còn lại khớp 82 row chưa áp hoặc thuộc nhóm data/không dịch.

## 1. Nhóm (a) — 82 row CHROME còn hardcoded

### 1.1. Key đã có trong dict, chờ áp (60)

**Admin (35):**
`admin.allNominal` (613), `admin.loadingDeptLoadsHint` (619), `admin.flowChartTitle` (632),
`admin.flowChartDesc` (635), `admin.opdHours` (639), `admin.seriesPatientIntake` (668),
`admin.seriesCapacity` (677), `admin.loadingFlow` (686), `admin.priorityChartTitle` (696),
`admin.priorityChartDesc` (699), `admin.noPriorityData` (733), `admin.workloadChartTitle` (759),
`admin.workloadChartDesc` (762), `admin.loadingWorkload` (789), `admin.matrixTitle` (799),
`admin.matrixDesc` (802), `admin.colDoctor` (811), `admin.colRoom` (812), `admin.colWaiting` (813),
`admin.colNowServing` (814), `admin.colEstWait` (815), `admin.colLoadLevel` (816), `admin.colAction` (817),
`admin.loadingDeptLoads` (824), `admin.noDeptLoads` (824), `admin.onBreakBadge` (839), `admin.unitPatients` (847),
`admin.noWait` (859), `admin.histTitle` (894), `admin.histDesc` (897), `admin.qualityTitle` (1081),
`admin.qualitySummary` (1085-1090), `admin.qualityMissing` (1093), `admin.qualitySeeded` (1097), `admin.histEmpty` (1106-1110).

**Doctor (25):**
`doctor.fallbackDoctor` (117), `doctor.fallbackRoom` (118), `doctor.availabilitySet` (146),
`doctor.statusAvailable` (146), `doctor.statusOnBreak` (146), `doctor.announceCalling` (334),
`doctor.noWaiting` (361), `doctor.msgCalled` (365), `doctor.confirmSkip` (389), `doctor.confirmComplete` (389),
`doctor.msgConsultStarted` (419), `doctor.msgCompleted` (420), `doctor.msgSkipped` (421),
`doctor.msgCalledSpecific` (422), `doctor.msgRequeued` (423), `doctor.msgTokenResult` (427),
`doctor.liveRefreshed` (517), `doctor.statServing` (649), `doctor.none` (652), `doctor.waitingToCall` (655),
`doctor.statTreated` (661), `doctor.statTreatedHint` (666), `doctor.activeConsultation` (679),
`doctor.currentlyInRoom` (686), `doctor.tokenNumber` (708).

### 1.2. Key CHƯA có trong dict (22)

| Key | Row (file:line) | Chuỗi | Ghi chú |
|---|---|---|---|
| `common.publicView` | admin:431, doctor:549 | Public View ↗ | shared |
| `common.retrying` | admin:478, doctor:611 | Retrying… | shared |
| `common.loadingEllipsis` | admin:495,505,517,527,537,548 | Loading… | nhiều site |
| `common.department` | admin:810, doctor:112 | Department | shared |
| `doctor.ageMobile` | doctor:720 | Age: {age} • Mobile: +91 {phone} | +91 đã chốt C |
| `doctor.symptomsLabel` | doctor:730 | Reason For Visit / Reported Symptoms | |
| `doctor.noSymptoms` | doctor:733 | No specific symptoms reported during registration. | |
| `doctor.roomEmptyTitle` | doctor:775 | Consultation Room Empty | |
| `doctor.roomEmptyDesc` | doctor:777 | No patient is currently called. Click below to call the next eligible patient according to priority. | |
| `doctor.dispatchTitle` | doctor:787 | Priority Dispatch | |
| `doctor.dispatchDesc` | doctor:789 | Auto-selects Emergency → Elderly → Pregnant → Follow-up → Regular | lâm sàng |
| `doctor.waitingCount` | doctor:793 | {n} waiting | |
| `doctor.tabWaiting` | doctor:822 | Waiting Queue ({n}) | |
| `doctor.tabResolved` | doctor:832 | Resolved Today ({n}) | |
| `doctor.loadingQueue` | doctor:841 | Loading queue records... | |
| `doctor.queueClearTitle` | doctor:848 | Queue is Clear | |
| `doctor.queueClearDesc` | doctor:850 | There are no patients waiting in {dept}. | |
| `doctor.tokenPrefix` | doctor:652,867,922 | Token #{n} | |
| `doctor.ageShort` | doctor:874 | ({age}y) | |
| `doctor.noTreated` | doctor:910 | No patients treated yet today. | |
| `doctor.historyMeta` | doctor:930 | Phone: +91 {phone} • Priority: {priority} | |
| `doctor.requeueTitle` | doctor:951 | Return this patient to the waiting queue | |

### 1.3. Bảng đầy đủ 82 row (line → key → text → dict)
Xem `uiops69/remaining82.txt` (sinh tự động từ rows.mjs + dict; gồm 36 row admin-only + 46 doctor-only/shared).

### 1.4. Reuse keys còn hardcoded (4 row, ngoài 82 key mới)
`common.refreshing` "Refreshing..." (admin), `common.refresh` "↻ Refresh" (admin),
`login.signOut` "Sign out" (admin+doctor), `common.retry` "Retry" (admin+doctor). Đều đã có key sẵn; có thể áp cùng lô 6.

## 2. Nhóm (b) — CHROME mới không thuộc danh sách 214: **0**
Đã so từng literal UI còn lại (jsx-text, attr `aria-label/title/placeholder`, setMessage/confirm, template chunk)
với 214 row: không có chuỗi CHROME mới. Các literal ngoài 178 CHROME rơi vào (c) hoặc hạ tầng
(`use client`, `AbortError`, console messages, API paths, class names, internal Error "Export failed (status)").

## 3. Nhóm (c) — DATA / KHÔNG-DỊCH (không dịch)
- **DATA (16 row)**: `item.suggestion`, `item.priority`, `opd.load_level`, department/doctor/room/patient names,
  `row.service` fallback, `person.name/role`, doctor fallback dept names (Cardiology…), `updated.detail`, raw status/priority enum.
- **NO-TRANSLATE (20 row)**: brand QueueLess; units `min`/`m`/`d`; `python import_demo_data.py`; path `backend/`;
  filename `queueless-today-{date}.csv`; internal errors; `"No waiting patients"` (API contract, không hiển thị);
  sample doctor names/rooms fallback; action enum args `consult|complete|skip|call|requeue`; symbols/emoji/dấu.

## 4. Kiểm tra chất lượng sau khi áp (`qa68.cjs`, EXIT 0, ISSUES 0)

| Hạng mục | Kết quả |
|---|---:|
| Site `t()` trong admin+doctor | **93** (92 key distinct; `doctor.errorUpdateStatus` 2 site) |
| Key thiếu EN hoặc HI | **0** |
| Site có placeholder | **11**; thiếu/thừa/sai tên biến | **0** |
| `t()` lồng trong `t()` (dịch 2 lần) | **0** |
| `t()` trong template literal `` `${t(...)}` `` | **0** |
| `t()` ghép chuỗi bằng `+` | **0** |
| JSX text tiếng Anh kề cận `{t(...)}` cùng element (ví dụ `t() + " patients"`) | **0** |
| Non-literal key | **0** |

Kết luận: không có lỗi chất lượng rõ ràng nào để sửa trong file Ops; không sửa source vòng 68.

Quan sát không chặn (ghi để owner quyết, không tự sửa):
- `admin.statAvgWait` EN `~{n}m avg wait`: khi API null, `n = fmtMetric(null) = "—"` → hiển thị `~—m avg wait`.
  Trước v66 là `~— avg wait`. Có thể owner muốn ẩn "~…m" khi không có số; cần key/format riêng.
- `doctor.errorUpdateStatus` truyền `{action}` token code (`consult`/`requeue`); vẫn là nhóm B chờ map action→nhãn.

## 5. Đề xuất lô 6
1. **Ưu tiên 1 (A11y thêm key)**: 22 key còn thiếu — 4 `common.*` (`publicView`, `retrying`, `loadingEllipsis`,
   `department`) + 18 `doctor.*` (room-empty/queue-empty/tabs/tokenPrefix/age/historyMeta/requeueTitle…).
   Trong đó `doctor.confirmSkip`/`confirmComplete`/`dispatch*`/`status*` cần giữ glossary lâm sàng như v86/v90.
2. **Ưu tiên 2 (Ops áp ngay không cần chờ)**: 60 key đã có dict (35 admin + 25 doctor, gồm 7 placeholder
   `admin.qualitySummary/qualitySeeded/histEmpty`, `doctor.availabilitySet/msgCalled/msgTokenResult/liveRefreshed`)
   + 4 reuse keys (`common.refresh`, `common.refreshing`, `common.retry`, `login.signOut`).
3. Sau lô 6 dự kiến CHROME hardcoded còn lại: ~4 doctor keys nhỏ + 18 doctor plan + 0 admin (trừ data/no-translate).

## 6. Artifacts
`$JCODE_SCRATCH_DIR/uiops69/`: `raw68.json`, `qa68.cjs`, `qa68.out`, `remaining82.txt`.
