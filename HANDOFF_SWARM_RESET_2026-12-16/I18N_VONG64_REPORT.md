# I18N vòng 64 (+ xác nhận vòng 63) — Ops áp 32 key đợt 1, giữ literal so sánh, gate đầy đủ

Ngày: 2026-12-18 (+07) · Lane UI-OPS · Repo `frontend/` · KHÔNG browser · KHÔNG `next build`.
Ownership: `app/admin/page.tsx`, `app/doctor/page.tsx`, `app/hospital/page.tsx`. Không sửa `lib/i18n.tsx`.

## 0. Hash
| File | Trước v63 | Sau v63 | Sau v64 (hiện tại) | Bytes |
|---|---|---|---|---|
| app/admin/page.tsx | `72793087` | `8c7d078c` | **`58cc8461`** | 50384→… |
| app/doctor/page.tsx | `5cfd9808` | `b6ae3760` | **`e575168b`** | … |
| app/hospital/page.tsx | `4bd1c5b2` | `4bd1c5b2` | **`4bd1c5b2`** | không đổi |
| lib/i18n.tsx (A11y) | 31f95585 | 5db7cf30 | `d9de4e26` (đọc lúc 19:39, parity **422**) | không chạm |

`sha256` đầy đủ 16 ký tự: admin `58cc846122aa2765`, doctor `e575168bfd0c3e6d`,
hospital `4bd1c5b26bfd4731`, i18n `d9de4e263b2c1b86`. Admin/doctor/hospital không đổi trong suốt vòng verify.

## 1. Áp 32 key đợt 1 (v64) — TRƯỚC/SAU
- TRƯỚC (`8c7d078c` / `b6ae3760`): 0 site `t("admin.…")` / `t("doctor.…")`.
- SAU: **12 key admin + 20 key doctor** hiện diện trong dict EN+HI (parity EN=HI=**422** tại thời điểm đo cuối;
  lúc giữa vòng A11y cập nhật lên 422, proof chạy lại sau cập nhật vẫn `EXIT:0`).
- **33 call site / 31 dòng**: admin 12 call; doctor 21 call (trong đó `doctor.errorUpdateStatus` dùng 2 site,
  `doctor.errorRefresh` dùng 1 site hiển thị + code `"refresh"` cho logic). Tất cả key có placeholder EN/HI khớp:
  `admin.errorBackendHint` truyền `{ API_BASE_URL }`; `doctor.errorUpdateStatus` truyền `{ action }` (2 site).
- Không còn literal hiển thị cũ cho 32 key (trừ các literal là hợp đồng dữ liệu/so sánh — xem §2).

## 2. Không làm hỏng i18n / literal so sánh
Đo bằng AST/đếm trên source hiện tại (`prove65_i18n.cjs`, 146 PASS):
- `"No waiting patients"` (so sánh `data.message === ...`): **1 → 1**, không dịch.
- Status enum so sánh `status === "called|consulting|completed|skipped|cancelled"`: **12 → 12**, không đổi.
- Refresh dùng `code: "refresh"` + `prev?.code === "refresh"` + `message.code !== "refresh"`: đủ 3 marker;
  không còn so sánh text hiển thị.
- Key/giá trị EN và HI đều tồn tại; control âm: đổi key sai → bắt được; xoá 1 key HI → bắt được;
  đặt EN==HI → bắt được. Tổng: `PROVE65_I18N_EXIT:0` (146 PASS).

## 3. Vòng 63 — display defect nhóm A (xác nhận còn nguyên sau khi áp key)
| # | Defect | Loại | TRƯỚC | SAU | Control âm |
|---|---|---|---|---|---|
| A1 | `No wait` cho null/NaN/∞ | A | null/NaN/∞ → "No wait" | `fmtWait()`: null/undefined/NaN/∞ → "—"; 0 → "No wait"; 7 → "7 min" | bỏ guard → FAIL |
| A2 | Banner lỗi luôn nối hint backend | A | export fail cũng nối hint | `errorHint` true chỉ khi connect fail; export fail false; JSX chỉ render hint khi `errorHint` (dùng `t("admin.errorBackendHint", {API_BASE_URL})`) | bỏ conditional → FAIL |
| A3 | "0 names are not on it" | A | clean đọc "and 0 rejected because 0 names… 0 matched names…" | chỉ nêu rejected/names khi >0; conflict clause khi >0 | bỏ guard → FAIL |
| A4 | status lower/UPPER lẫn lộn | A | CALLED vs called | `formatStatus()` 3 site (Called/Consulting/—) | revert 1 site → FAIL |
| A5 | lặp tên doctor header | A | `Dr. A • Dr. A` | `identityLabel()` gộp trùng, rỗng → "—" | bỏ guard → FAIL |
| A6 | fallback "Department/Attending Specialist/OPD Room" | A | lộ tiếng Anh | `DEPARTMENTS_FALLBACK_PLACEHOLDER` = "—" | thêm lại literal → FAIL |
| A7 | so sánh text refresh | A | 3 literal so sánh | 0 literal trong page; 1 giá trị EN trong dict; code `"refresh"` | — |
| A8 | đơn vị `m` | A | 2 call `"m"` | 0 `"m"`, 2 `" min"` | đổi lại `"m"` → FAIL |

**Nhóm B/C giữ nguyên, chờ owner/A11y dict đợt 2 (không tự sửa):**
- B: `doctor:410/434` lộ token `{action}` (`doctor.errorUpdateStatus` đã có key đợt 1, nội dung câu cần owner quyết);
  `doctor:146` "Available/On Break" vs "Doctor Available/Doctor On Break"; `admin:508/598` "avg wait";
  `admin:590` load_level/suggestion backend; `admin:590/864-871` map enum; `admin:916/1034` đơn vị "d";
  `doctor` map status enum; key đợt 2 (142 key).
- C: `+91` hardcode (schema phone 10 số Ấn Độ, đúng chủ ý); brand QueueLess; symbol/emoji; command/path.

Proof v63+v64 (harness cập nhật cho i18n, chạy trên source hiện tại):
- `prove65.cjs`: **PROVE65_EXIT:0** (56 PASS, gồm control âm từng nhóm A).
- `prove65_i18n.cjs`: **PROVE65_I18N_EXIT:0** (146 PASS, gồm control âm key/parity).

## 4. Gate Ops (chạy lại từ đầu trên source hiện tại)
- DB copy mới: `backend/queueless.db` sha `6ac57f96…` → `uiops65/test.db` cùng sha (`db65-sha.txt`).
- Backend MỘT tiến trình nền duy nhất port **8074** (DATABASE_URL = SQLite test.db; pgrep 1 dòng).
- `probe65.py`: **PROBE65_EXIT:0** — 3 login (admin/hospital/staff), 7×401, call/consult/complete 200,
  double-complete 409, skip/requeue 409/409, overview/department-load/analytics sạch (6 OPD, waiting=0, hourly=0).
- `export65.py` seed "V65 Test" phone 9999999988: **EXPORT65_EXIT:0 fails=[]** — ca A 173 B, 9 cột, 1 row,
  IST, không cell bắt đầu `= + @`; ca B 91 B header-only. Giữ deferred thông báo "0 rows".
- `audit51.cjs` EXIT:0 · `audit53` EXIT:0 · `audit54` EXIT:0 · `audit55` EXIT:0 · `audit56` EXIT:0 ·
  `audit57c` EXIT:0 (8/8 cells, 7 y nguyên, 1 diff khai báo là `fmtWait`) · `audit58` EXIT:0.
- `census61.cjs`: **CENSUS61_EXIT:0** — 9 write action state+finally+401; doctor 1/1/5; hospital raw 8/replay 2/6 site 6/6; admin 0.
- `measure50.cjs`: **MEASURE50_TOTAL=17 MISSING=0**.
- `content_integrity.cjs`: **CONTENT_INTEGRITY: OK** (0 placeholder, 0 mojibake).
- `tsc --noEmit` toàn project: **EXIT 0, 0 dòng** (~83 s thực).
- `eslint` 3 file: **EXIT 0, 0 dòng** (~109 s thực).
- Không `next build`; không browser; không claim runtime UI.

## 5. Cleanup
- Stop uvicorn 8074 bằng lệnh riêng (`kill -TERM 86796`): `PGREP_8074_EMPTY`, `PORT_8074_HTTP:000`, `PORT_8074_DOWN`.
- Không còn tiến trình backend nào của lane (8052/8053/8073/8074 đều down).

## 6. Artifacts
`$JCODE_SCRATCH_DIR/uiops65/`: `prove65.out`, `prove65_i18n_recheck.out`, `probe65.out`, `export65.out`,
`audit*.out`, `census61.out`, `measure50.out`, `content65.out`, `tsc65.log`, `eslint65.log`, `hashes65-final.txt`.
