# PAGES VÒNG 80 — Bản địa hoá tên khoa trên console nhân viên

Ngày: 2026-12-20 (UTC 01:00–01:10). Lane UI-PAGES, repo `/mnt/d/Hospital-Management-main/Hospital-Management-main`.
Phạm vi sửa: chỉ `frontend/app/doctor/page.tsx`, `frontend/app/hospital/page.tsx`, `frontend/app/admin/page.tsx`. Không sửa `lib/i18n.tsx`, `components/*`, `lib/api.ts`, route khác; không `next build`, không commit/push, không xoá `.next`.

## Nguyên nhân

Sau vòng 80 coordinator test browser thật ở locale `hi`: chrome đã dịch nhưng tên khoa vẫn tiếng Anh vì các trang lấy thẳng `d.name` / `dept.name` / `department_name` / `name` từ API (`/departments`, `/hospital/overview`, `/admin/department-load`, `/admin/analytics`) thay vì map qua `DEPARTMENT_KEYS` như `/opds` và `/queue/[id]`.

## Cách sửa chung

Thêm helper cục bộ trong cả 3 file (không tạo file mới, không sửa lib):

```ts
const deptLabel = (code: string | null | undefined, fallback: string) =>
  code && DEPARTMENT_KEYS[code] ? t(DEPARTMENT_KEYS[code]) : fallback;
```

- Mã khoa lạ / rỗng / null → trả về `fallback` (tên API gốc), không vỡ.
- Locale `en`: `dept.*` trong `en` trùng tên tiếng Anh API cho 10 mã chuẩn → hiển thị giống hệt trước.
- `id`, `code`, `selectedDept`, key React, query param, payload `PUT` giữ nguyên hoàn toàn.

## Bảng file:line → lỗi → sửa → control âm

| File:line (sau sửa) | Lỗi | Sửa | Control âm (mutation → gate FAIL exit 1 → khôi phục, sha khớp) |
|---|---|---|---|
| `frontend/app/doctor/page.tsx:11` | Thiếu map tên khoa | Import `DEPARTMENT_KEYS` từ `@/lib/i18n` | D1 gate kiểm import |
| `frontend/app/doctor/page.tsx:77-78` | Chưa có helper bản địa | Thêm `deptLabel(code, fallback)` | D1 gate kiểm helper |
| `frontend/app/doctor/page.tsx:651` | Chip chọn khoa render `{dept.name}` (API tiếng Anh) | `{deptLabel(dept.id, dept.name)}`; `deptList` vẫn giữ `{ id: d.code/d.id, name: d.name }` cho logic | `control_C1_doctor_chip.out`: đổi lại `{dept.name}` → FAIL D2 x2, exit 1; khôi phục sha `ca0cd6ba…` |
| `frontend/app/doctor/page.tsx:153,156` | `currentOpd.name` lấy `.name` API, được nhúng vào `doctor.statWaitingHint`, `doctor.queueClearDesc`, … | API branch `deptLabel(fromApi.code, fromApi.name)`; fallback `deptLabel(fallbackDept.id, fallbackDept.name)`; vẫn fallback `"—"` | `control_C4_doctor_currentOpd.out`: đổi thành `fromApi.name` → FAIL D2, exit 1; khôi phục sha `ca0cd6ba…` |
| `frontend/app/hospital/page.tsx:6,40-41` | Thiếu import + helper | Import `DEPARTMENT_KEYS`, thêm `deptLabel` | D1 gate |
| `frontend/app/hospital/page.tsx:387` | `<h2>` hiển thị `{dept.name}` | `{deptLabel(dept.code, dept.name)}`; badge `{dept.code}` giữ nguyên | `control_C2_hospital_h2.out`: trả lại `{dept.name}` → FAIL D3 x2, exit 1; khôi phục sha `898bdb8a…` |
| `frontend/app/hospital/page.tsx:406` | `hospital.confirmDeactivate` dùng `{ name: dept.name }` | `{ name: deptLabel(dept.code, dept.name) }`; payload PUT `{ is_active: !dept.is_active }` giữ nguyên | `control_C5_hospital_confirm.out`: trả lại `dept.name` → FAIL D3 x2, exit 1; khôi phục sha `898bdb8a…` |
| `frontend/app/admin/page.tsx:11,207-208` | Thiếu import + helper | Import `DEPARTMENT_KEYS`, thêm `deptLabel` | D1 gate |
| `frontend/app/admin/page.tsx:700` | Banner bottleneck `admin.queueLoad` dùng `item.department_name` | `deptLabel(item.department_code, item.department_name)`; `key={item.department_id}` giữ nguyên | `control_C6_admin_bottleneck.out`: trả lại `item.department_name` → FAIL D4, exit 1; khôi phục sha `17d3a278…` |
| `frontend/app/admin/page.tsx:880-885` | Chart `BarChart` dùng thẳng `name` trong `department_workload` (object có `code` + `name`) | Map `data` sang `{ ...d, name: deptLabel(d.code, d.name) }` | `control_C7_admin_chart.out`: trả lại `name: d.name` → FAIL D4, exit 1; khôi phục sha `17d3a278…` |
| `frontend/app/admin/page.tsx:947` | Bảng dept-loads render `{opd.department_name}` | `{deptLabel(opd.department_code, opd.department_name)}`; `key={opd.department_id}` giữ nguyên | `control_C3_admin_table.out`: trả lại `{opd.department_name}` → FAIL D4 x2, exit 1; khôi phục sha `17d3a278…` |

Ghi chú: `item.suggestion` (chuỗi gợi ý từ backend) không thuộc object code/name hiển thị trực tiếp nên không đổi trong phạm vi này. Tên bác sĩ / phòng / bệnh nhân (dữ liệu người) giữ nguyên.

## Bằng chứng kiểm thử

Scratch: `/home/vuduytien/.jcode/scratch/pages80`. Gate mới: `pages80/gate_v80.mjs`.

### 1. Gate mới v80 (`D1`–`D6`, gồm import/helper, mọi site hiển thị, logic code giữ nguyên, mô phỏng `deptLabel` trên dict EN/HI thật, palette so HEAD, content guard, i18n 843 key)

- Lệnh: `node /home/vuduytien/.jcode/scratch/pages80/gate_v80.mjs`
- Kết quả: `CHECKS: 37 FAILURES: 0`, `GATE_EXIT:0` (log `gate_v80_final.out`)
- Mô phỏng D5: 6 mã `cardiology, general, orthopedics, dental, neurology, gastro` → locale `en` ra đúng nhãn tiếng Anh; locale `hi` ra tiếng Hindi khác nhãn gốc; mã lạ/rỗng/null/undefined trả fallback.
- i18n: `lib/i18n.tsx` sha256 `6ac755792bf3e1b3115be17305f7d1c56eb1073908771ba2f7a268c3c32549ca` (843 EN / 843 HI) — không sửa.

### 2. Control âm (7 control, tất cả exit 1 rồi khôi phục đúng sha)

| Control | Mutation | Exit | FAIL | Sha sau khôi phục |
|---|---|---|---|---|
| C1 doctor chip | `deptLabel(dept.id, dept.name)` → `dept.name` | 1 | D2 x2 | `ca0cd6ba…` khớp |
| C2 hospital h2 | `deptLabel(dept.code, dept.name)` → `dept.name` | 1 | D3 x2 | `898bdb8a…` khớp |
| C3 admin table | `deptLabel(opd.department_code, opd.department_name)` → `opd.department_name` | 1 | D4 x2 | `17d3a278…` khớp |
| C4 doctor currentOpd | `deptLabel(fromApi.code, fromApi.name)` → `fromApi.name` | 1 | D2 | `ca0cd6ba…` khớp |
| C5 hospital confirm | `name: deptLabel(dept.code, dept.name)` → `name: dept.name` | 1 | D3 x2 | `898bdb8a…` khớp |
| C6 admin bottleneck | `deptLabel(item.department_code, item.department_name)` → `item.department_name` | 1 | D4 | `17d3a278…` khớp |
| C7 admin chart | `name: deptLabel(d.code, d.name)` → `name: d.name` | 1 | D4 | `17d3a278…` khớp |

### 3. Gate/checks vòng cũ

- `node pages79/gate_v79.mjs` → `CHECKS: 247 FAILURES: 0`, exit 0 (log `gate_v79_after.out`). Gồm palette, i18n key tồn tại, content guard, a11y, heading, ids, buttons, behavior v76-v79.
- `node pages79/checks_v79.mjs` → exit 1, 5 FAIL nhưng đều là assertion literal cũ / stale dict, không phải hồi quy:
  - `I1 i18n.tsx sha256 starts with 1e38e4e6`: hiện tại là `6ac75579…` (843 key theo brief vòng 80, cũ kỳ vọng 841 key/hash v79).
  - `I1 EN/HI dict has 841 keys`: hiện tại 843.
  - `F5 hospital dept h2 min-w-0 break-words`: regex cũ khớp cứng `{dept.name}</h2>`, nay là `{deptLabel(dept.code, dept.name)}</h2>`; class `min-w-0 break-words text-lg font-bold text-ink` vẫn giữ nguyên.
  - `F6 hospital inline confirm uses hospital.confirmDeactivate {name}`: regex cũ khớp cứng `{ name: dept.name }`, nay là `{ name: deptLabel(dept.code, dept.name) }`; key và hành vi confirm giữ nguyên.
  - Không có FAIL nào khác ở 119 check còn lại.

### 4. Typecheck + lint trên file cuối

- `cd frontend && ./node_modules/typescript/bin/tsc --noEmit` → exit 0, 0 dòng (log `tsc_final.out`).
- `cd frontend && ./node_modules/.bin/eslint app/doctor/page.tsx app/hospital/page.tsx app/admin/page.tsx` → exit 0, 0 dòng (log `eslint_final.out`).

## SHA256 cuối

| File | Sha256 |
|---|---|
| `frontend/app/doctor/page.tsx` | `ca0cd6bace08dbc1da8f5b999a137a41ed4d8ffa326dae6b35cc289b1b32ca60` |
| `frontend/app/hospital/page.tsx` | `898bdb8a3b4660fc0d6e44e5d7214589788959e51f8b4db2f1435b061c2c5b0f` |
| `frontend/app/admin/page.tsx` | `17d3a2784932b2fbfa2b913a320d40a59bafa4d9e1758453a9528b6c0dc9fbe5` |
| `frontend/lib/i18n.tsx` (không đổi) | `6ac755792bf3e1b3115be17305f7d1c56eb1073908771ba2f7a268c3c32549ca` |

Trước sửa (orig lưu ở `pages80/orig/`):
doctor `630383eb17ff8d188c6c19fc53cb807be6efc992a1d6738e886ddf11c200f25d`,
hospital `91c32e58e86594d48e452fc6f5d46691ac7892130ebd5e1721d0061b175cb178`,
admin `9ddc031ae4100056bc1b2a6a8f5a059a3c733ce24ec0933cde24978e8ba0cd68`.
