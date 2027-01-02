# I18N vòng 63 — Ops sửa hiển thị nhóm A (không thêm key)

Ngày: 2026-12-18 (+07) · Lane UI-OPS · Chỉ sửa `frontend/app/admin/page.tsx` + `frontend/app/doctor/page.tsx`.
`lib/i18n.tsx` không chạm (A11y cập nhật song song lên `5db7cf30`, parity 362).

## 0. Hash
| File | Trước | Sau |
|---|---|---|
| app/admin/page.tsx | `72793087` (49334 B) | **`8c7d078c`** (50384 B) |
| app/doctor/page.tsx | `5cfd9808` (41503 B) | **`b6ae3760`** (42324 B) |
| app/hospital/page.tsx | `4bd1c5b2` | không đổi |
| lib/i18n.tsx | — | `5db7cf30` (A11y, không chạm) |

## 1. Phân loại §5 (A sửa ngay / B cần key / C cố ý)

| # | Phát hiện | Loại | Xử lý vòng63 |
|---|---|---|---|
| 1 | admin:471 banner luôn nối "Ensure backend…" + lộ API_BASE_URL | **A** | Chỉ nối khi lỗi kết nối (`errorHint`); export fail không còn hint. API_BASE_URL là env public (`/api`/NEXT_PUBLIC), không phải secret; giữ cho chẩn đoán connect. |
| 2 | doctor:202/209/271 so sánh chuỗi hiển thị để clear/focus | **A** | `message.code:"refresh"`; clear + focus effect dùng `code`, không so text. |
| 3 | doctor status lower/upper không nhất quán (655/698/942) | **A** | `formatStatus()` dùng ở 3 site (Capitalized). Bản dịch enum vẫn là B (map key). |
| 4 | doctor:720/930 hardcode `+91` | **C** | Schema `patient.phone ^[0-9]{10}$`, register hiển thị `+91`; đúng chủ ý. Đa quốc gia cần cột country (backend frozen) — đề xuất sau. |
| 5 | doctor:410/434 lộ token `{action}` | **B** | Key `doctor.errorUpdateStatus` đã có (đợt1); cần owner quyết map action → nhãn, không tự đổi câu. |
| 6 | doctor:146 "Available/On Break" vs 532 "Doctor Available/Doctor On Break" | **B** | Thống nhất thuật ngữ khi có key đợt2. |
| 7 | doctor:504 session.name trùng doctor → lặp tên | **A** | `identityLabel()` gộp trùng; ẩn bullet khi room = "—". |
| 8 | admin:859 "No wait" khi API null/NaN | **A** | `fmtWait()`: null/undefined/NaN/∞ → "—"; 0 → "No wait"; >0 → "N min". |
| 9 | admin:508/598 đơn vị `m` vs `min`, "avg wait" | **A (một phần)** | Đổi `m` → `min` (2 site). "avg wait" viết tắt → **B**. |
| 10 | admin:590 `{load_level} Queue Load` + suggestion backend | **B** | Enum backend/data; map client-side khi có key đợt2. |
| 11 | admin:1085-1090 "0 names are not on it" | **A** | `scheduleQualityLine()`: chỉ nêu rejected/names khi count > 0; conflict clause khi > 0. |
| 12 | admin:916/1034 đơn vị `d` | **B** | Cần wording/key ("days"/"ngày") đợt2. |
| 13 | doctor fallback "Department/Attending Specialist/OPD Room" | **A** | Fallback đổi thành `—` (`DEPARTMENTS_FALLBACK_PLACEHOLDER`); không lộ tiếng Anh khi API chưa về. |

Key cần thêm cho nhóm B (đợt2, KHÔNG tự thêm): `admin.statAvgWait` (đã có trong danh sách đợt2 v62), `admin.queueLoad`, `admin.loadLevel*` (map enum), `admin.histAvgStay`/unit days, `doctor.action*`/label map, `doctor.status*` thống nhất, `doctor.errorUpdateStatus` (đã có đợt1, chỉ cần quyết nội dung).

## 2. Chứng minh (`prove63.cjs`) — 51 PASS, control âm từng nhóm
- A1 fmtWait: null/undefined/NaN/Infinity → "—"; 0→"No wait"; 7→"7 min"; 2.5→"2.5 min". Before: cả null/NaN/∞ đều "No wait". Mutation bỏ guard → fail.
- A2 hint: fetch catch set `errorHint(true)`, export catch `false`, 2 success clear; JSX conditional. Before: export fail cũng nối hint. Control bỏ conditional → fail.
- A3 quality: clean → "Read 100 schedule rows; 100 matched to the roster." (không "0 names"); rejected names>0 / rejected names=0 / conflicts đúng; before clean đọc "0 names are not on it. 0 matched names…". Control bỏ guard → fail.
- A4 status: called→Called, consulting→Consulting, ""→"—"; 0 `toUpperCase()`; 3 site formatStatus. Before: CALLED vs called. Control revert 1 site → fail.
- A5 identity: ("Dr. A","Dr. A")→"Dr. A"; undefined→"Dr. A"; khác→"Staff X • Dr. A"; rỗng→"—". Before undefined→"Dr. A • Dr. A". Control → fail.
- A6 fallback: before có 3 literal; after không còn, dùng placeholder; control re-add → fail.
- A7 refresh: text display còn 1 lần; code set/clear/focus guard; before 3 lần so sánh text.
- A8 unit: before 2 `"m"`, after 0 `"m"` + 2 `" min"`; control → fail.

`PROVE63_EXIT:0` (log `uiops63/prove63.out`).

## 3. Gate Ops (chạy lại sau sửa)
- DB copy mới: `backend/queueless.db` sha `6ac57f96…` → `uiops63/test.db` cùng sha; uvicorn venv125 port 8073 (1 tiến trình nền).
- `probe63.py` (3 hunk: port/phone 9999999983/name V63): **PROBE63_EXIT:0** (3 login, 7×401, call/consult/complete 200, double-complete 409, skip/requeue 409/409, overview/dept/analytics sạch, export A 174 B / B 91 B header-only).
- `export63.py` seed "V63 Test" phone 9999999984: **EXPORT63_EXIT:0 fails=[]** — A 173 B, 9 cột, 1 row, IST, không cell `= + @`; B 91 B header-only.
- `census61.cjs` (chạy trên file mới): **EXIT:0** — 9 write action state+finally+401; doctor 1/1/5; hospital raw 8/replay 2/6 site 6/6; admin 0 write.
- audit51 EXIT0, audit53 EXIT0, audit54 EXIT0, audit55 EXIT0, audit56 EXIT0, audit58 EXIT0 (fixture refresh thêm `code:"refresh"` + control text-only).
  - audit57b EXIT:1 là **kỳ vọng** vì đúng 1 cell numeric "Est. Wait" đổi payload có chủ đích; `audit57c.cjs` khai báo allow-list: 8/8 cells, 7 y nguyên, 1 diff khớp `fmtWait(opd.avg_wait_minutes)` → **AUDIT57C_EXIT:0**; control mutation vẫn bị bắt.
- `measure50.cjs`: **TOTAL=17 MISSING=0**.
- `content_integrity.cjs`: FILES=54 STRING_LITERALS=8211 → **CONTENT_INTEGRITY: OK**.
- `tsc --noEmit` toàn project (frontend): **EXIT 0, 0 dòng**.
- `eslint` 3 file: **EXIT 0, 0 dòng**.

## 4. Cleanup
- Stop uvicorn 8073 lệnh riêng (`kill -TERM 71424`): `PGREP_8073_EMPTY`, `PORT_8073_HTTP:000`, `PORT_8073_DOWN`.
- Không `next build`; không browser.
