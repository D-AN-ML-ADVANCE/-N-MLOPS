# OPS vòng 67 — áp 30 key admin lô 4 (A11y v89)

Ngày: 2026-12-18 (+07) · Lane UI-OPS · Repo `frontend/`
Không browser, không `next build`, không sửa `lib/i18n.tsx` / `app/globals.css`.

## 0. Hash
| File | Trước | Sau | Ghi chú |
|---|---|---|---|
| app/admin/page.tsx | `1adfa89e…` | **`6437aac7…`** | +30 site `t()` |
| app/doctor/page.tsx | `7a5df1f6…` | không đổi | 0 key lô 4 khớp doctor |
| app/hospital/page.tsx | `f9d6b689…` | không đổi | — |
| lib/i18n.tsx (A11y) | `a9008a82…` | không đổi (parity **557/557**) | không chạm |

Full: admin `6437aac7a85d0cc34abaf5765581649a256132a6d431b602e3d665f87d1ca100`.
Call site `t("admin.*")`: 33 → **63** (+30). `t("doctor.*")`: 30 (không đổi).

## 1. Bảng 30 key đã áp (tất cả `admin.*`)
| # | Key | Site admin | Placeholder / ghi chú |
|---:|---|---|---|
| 1 | `admin.histBadge` | hist badge | |
| 2 | `admin.histVisits` | card label | |
| 3 | `admin.histVisitsHint` | card hint | `{ weeks: fmtMetric(weeks), services: fmtMetric(services) }` |
| 4 | `admin.histAvgStay` | card label | |
| 5 | `admin.histAvgStayHint` | card hint | |
| 6 | `admin.histSatisfaction` | card label | |
| 7 | `admin.histSatisfactionHint` | card hint | |
| 8 | `admin.histStaff` | card label | |
| 9 | `admin.histStaffHint` | card hint | `{ shifts: shifts.toLocaleString() }` |
| 10 | `admin.demandChartTitle` | h4 | |
| 11 | `admin.demandChartDesc` | p | |
| 12 | `admin.seriesRequested` | Area name | |
| 13 | `admin.seriesAdmitted` | Area name | |
| 14 | `admin.seriesRefused` | Area name | |
| 15 | `admin.servicePerfTitle` | h4 | |
| 16 | `admin.servicePerfDesc` | p | |
| 17 | `admin.colService` | th | |
| 18 | `admin.colVisits` | th | |
| 19 | `admin.colAvgStay` | th | |
| 20 | `admin.colSatisfaction` | th | |
| 21 | `admin.colStaff` | th | |
| 22 | `admin.colAttendance` | th | |
| 23 | `admin.noServices` | empty row | |
| 24 | `admin.serviceEmergency` | `serviceLabel()` | EN-both (lâm sàng) |
| 25 | `admin.serviceSurgery` | `serviceLabel()` | EN-both (lâm sàng) |
| 26 | `admin.serviceGeneralMedicine` | `serviceLabel()` | EN-both (lâm sàng) |
| 27 | `admin.serviceIcu` | `serviceLabel()` | EN-both (lâm sàng) |
| 28 | `admin.rosterTitle` | h4 | |
| 29 | `admin.rosterDesc` | p | |
| 30 | `admin.noAttendance` | empty li | |

- 2 placeholder mới **đều có site mới**: `admin.histVisitsHint` 1 site (`weeks`, `services`),
  `admin.histStaffHint` 1 site (`shifts`). Biểu thức số giữ nguyên: `fmtMetric(...)`,
  `shifts.toLocaleString()`. Tổng placeholder call site: 32 → **34** (2 site mới).
- 4 key dịch vụ lâm sàng EN-both. `SERVICE_LABELS` const (ngoài component) được thay bằng helper
  `serviceLabel()` trong component gọi `t("admin.service*")`, giữ nguyên mapping 4 mã + fallback `row.service`.
- Không đổi literal so sánh: `"No waiting patients"` 1, status enum 12, `code:"refresh"` 1.
- Không đổi cách tính số/`fmtMetric`/`fmtPct`/`d` suffix.

## 2. Chứng minh (`proof68.cjs`, 219 PASS, `PROVE68_EXIT:0`)
Đọc dict thật `lib/i18n.tsx` bằng TS AST (parity 557/557):
- 30/30 EN đúng report v89; 30/30 HI present; 26 dịch HI!=EN; 4 EN-both EN===HI; 2 placeholder EN/HI khớp.
- 30/30 key có đúng 1 site trong admin; doctor 0 site batch-4; 6 kiểm tra biểu thức placeholder.
- `serviceLabel` extract + chạy thật với `t` mock: emergency/surgery/general_medicine/icu map đúng 4 key,
  mã lạ fallback về raw code; `SERVICE_LABELS` đã xoá; render dùng `serviceLabel(row.service)`.
- 21 literal cũ có trong snapshot trước và mất trong source sau; literal old th/de fallen literals gone.
- Control âm: (A) đổi `weeks`→`week` ở `admin.histVisitsHint` → mismatch bắt được;
  (B) xoá value HI `admin.histBadge` → thiếu key bắt được;
  (C) bỏ `{services}` trong EN `admin.histVisitsHint` → EN≠HI placeholder bắt được.
- prove65 (56 PASS) + prove65_i18n (146 PASS) chạy lại: EXIT 0, parity 557/557.

## 3. Gate Ops (port 8077)
- DB copy mới: `backend/queueless.db` sha `6ac57f96…` == `uiops68/test.db`.
- `probe68.py`: EXIT 0; `export68.py` seed "V68 Test" phone 9999999996: EXIT 0 fails=[] (A 173 B, 9 cột, 1 row; B 91 B header-only).
- `audit51/53/54/55/56/58`: EXIT 0; `census61`: EXIT 0; `measure50`: **TOTAL=17 MISSING=0**; `content_integrity`: **OK**.
- `audit57c`: cập nhật harness trong scratch cho header `th` đã là `{t("admin.col*")}` (resolve EN dict)
  → **EXIT 0** (8/8 numeric cells, chỉ Est. Wait khai báo, control mutation PASS). Không sửa product vì việc này.
- `tsc --noEmit` toàn project: **EXIT 0**, 0 dòng, 16 s.
- `eslint` 3 file: **EXIT 0**, 0 dòng, 21 s.
- Cleanup: `kill -TERM 98452` (lệnh riêng) → `PGREP_8077_EMPTY`, `PORT_8077_HTTP:000`, `PORT_8077_DOWN`.

## 4. Artifacts
`$JCODE_SCRATCH_DIR/uiops68/`: `proof68.out`, `prove65.out`, `prove65_i18n.out`, `probe68.out`, `export68.out`,
`audit*.out`, `census61.out`, `measure50.out`, `content68.out`, `tsc68.log`, `eslint68.log`,
`hashes68-after.txt`, `hashes68-final.txt`, `db68-sha.txt`.
