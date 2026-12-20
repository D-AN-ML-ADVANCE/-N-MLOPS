# PAGES vòng 81 — Focus trap cho dialog "Edit doctor" (`/hospital`)

Ngày: 2026-12-20 (UTC). Lane: UI-PAGES.
File duy nhất được sửa: `frontend/app/hospital/page.tsx`.
Không sửa `lib/i18n.tsx`, `components/*`, không đổi class/CSS/i18n key, không đổi submit/PUT.

## 1. Lỗi

- Vị trí cũ: `frontend/app/hospital/page.tsx:667-674` (dialog Edit doctor khai báo
  `role="dialog" aria-modal="true" aria-labelledby="edit-doctor-title"`).
- Coordinator đo bằng Chromium headless (1280×900): mở Edit thì focus vào đúng
  `INPUT:edit_doctor_name` (`focusInDialog: true`), nhưng Tab 14 lần thì focus thoát
  ra `BODY`, các `A`/`BUTTON`/`INPUT` của trang phía sau
  (`OUT:BODY`, `OUT:A`, `OUT:BUTTON`, ...). Trái với `aria-modal="true"`.
- Nguyên nhân: effect `document` keydown duy nhất (dòng 135-145 cũ) chỉ xử lý
  `Escape`; không có nhánh `Tab` nào để giữ focus trong dialog.

## 2. Sửa

Chỉ trong `frontend/app/hospital/page.tsx`:

1. **Ref dialog** — dòng 67:
   `const editDoctorDialogRef = useRef<HTMLDivElement | null>(null);`
   Gắn vào chính `<div role="dialog">` — dòng 707: `ref={editDoctorDialogRef}`.
   Giữ nguyên `aria-modal="true"`, `aria-labelledby="edit-doctor-title"` và
   `<h3 id="edit-doctor-title">`.

2. **Nhánh Tab trong document keydown** — dòng 135-182 (cùng effect với Escape,
   dependency `[showAddDept, addDoctorFor, editingDoctor]`):
   - `Escape` giữ nguyên hành vi (đóng panel, `setEditingDoctor(null)`); effect
     dòng 195-196 vẫn trả focus về `panelTriggerRef` (nút Edit).
   - Khi `event.key === "Tab"` và `editingDoctor` đang mở:
     - Lấy danh sách focusable **bên trong dialog** bằng
       `dialog.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')`.
     - Lọc chỉ phần tử đang hiển thị: `.filter((el) => el.offsetParent !== null)`
       (input/button ẩn hoặc nằm ngoài layout bị loại; với dialog `fixed` thì con
       của nó vẫn có `offsetParent !== null`).
     - `first = focusables[0]`, `last = focusables[focusables.length - 1]`.
     - Xác định focus hiện tại có nằm trong dialog không:
       `active = document.activeElement`; `inside = active !== null && dialog.contains(active)`.
     - **Focus rơi ra ngoài dialog** (BODY hoặc phần tử trang sau, ví dụ do click
       chuột): `!inside` → `event.preventDefault()` và focus ngay
       `event.shiftKey ? last : first`. Vì vậy lần Tab kế tiếp luôn quay vào dialog.
     - **Trong dialog**:
       - `Shift+Tab` tại `first` → `event.preventDefault(); last.focus();`
       - `Tab` tại `last` → `event.preventDefault(); first.focus();`
       - Các trường hợp giữa → để trình duyệt tự Tab bình thường.
     - Phòng hờ danh sách rỗng: `preventDefault()` và `dialog.focus()`.
   - **Không dùng** `inert`/`aria-hidden` trên `document.body`.
   - Listener vẫn là `document.addEventListener("keydown", onKeyDown)` và được gỡ
     đúng ở cleanup: `return () => document.removeEventListener("keydown", onKeyDown);`
     (dòng 181); effect tự bỏ qua khi không có panel nào mở.

3. Không đổi: `PUT /hospital/doctors/${editingDoctor.id}` + body `doctorDraft`
   (dòng 752-756), các class Tailwind, i18n key, `Escape` + trả focus về nút Edit.

## 3. Chứng minh

Scratch: `/home/vuduytien/.jcode/scratch/pages81`.

### (a) Gate tĩnh + regex/AST (gate mới)

Lệnh: `node /home/vuduytien/.jcode/scratch/pages81/gate_v81.mjs`
→ **exit 0**, `CHECKS: 21  FAILURES: 0`.

Các check tiêu biểu (PASS):
- `editDoctorDialogRef` khai báo `useRef<HTMLDivElement | null>(null)` và gắn cạnh
  `role="dialog" aria-modal="true" aria-labelledby="edit-doctor-title"`.
- Effect keydown có `Escape` (close) + `event.key !== "Tab" || !editingDoctor`.
- Có selector focusable đầy đủ (a[href], button/input/select/textarea không disabled,
  `[tabindex]:not([tabindex="-1"])`), có `.filter((el) => el.offsetParent !== null)`.
- Có `event.shiftKey`, wrap `Shift+Tab` first→last và `Tab` last→first với `preventDefault()`.
- Có `dialog.contains(active)` + nhánh `!inside` đưa focus vào lại dialog.
- Có `addEventListener` và `removeEventListener` cleanup.
- Giữ `editDoctorFirstField.focus()` / `panelTriggerRef.focus()` và PUT body `doctorDraft`.
- Không có `document.body.inert` / `setAttribute("aria-hidden")`.
- `lib/i18n.tsx` sha256 bắt đầu `6ac75579` (843 key EN=HI, sha đầy đủ
  `6ac755792bf3e1b3115be17305f7d1c56eb1073908771ba2f7a268c3c32549ca`).
- Palette màu giống hệt `HEAD`; content guard 0 placeholder.

### (b) Control âm

Biến đổi: xoá toàn bộ nhánh `Tab` trong `onKeyDown` (giữ `Escape`, giữ cleanup) trên
file thật, chạy lại gate.
- Trước mutation: sha256 `d7fbb75134df592754cb5629d72c99dfafe41d36d3b330424d4aa9973aa8251a`.
- Mutation: `MUTATED_TAB_BRANCH_REMOVED 35615` (exit 0) → file còn 35,615 ký tự,
  sha `1c59f927aa032754022177b20ed23721d286ecf93f2b78c76853ef7d30db60bd`.
- Gate: **exit 1**, `CHECKS: 21  FAILURES: 8`, FAIL cụ thể:
  `Tab branch gated on editingDoctor`, `focusable query uses full selector`,
  `visible filter offsetParent !== null`, `first/last focusables computed`,
  `Shift+Tab check present`, `Shift+Tab at first wraps to last`,
  `Tab at last wraps to first`, `focus outside dialog re-enters`.
  Output: `control_neg_v81.out`.
- Khôi phục từ `pages81/page_after.tsx` → sha256 lại đúng
  `d7fbb75134df592754cb5629d72c99dfafe41d36d3b330424d4aa9973aa8251a`,
  gate v81 **exit 0** (`CHECKS: 21 FAILURES: 0`), output `gate_v81_final.out`.

### (c) Gate cũ + kiểm tra toàn project

| Lệnh | Exit | Kết quả |
|---|---|---|
| `node ../pages80/gate_v80.mjs` | 0 | `CHECKS: 37 FAILURES: 0` (gồm i18n 843 + palette + content guard 3 file) `gate_v80_v81.out` |
| `node node_modules/typescript/bin/tsc --noEmit` (toàn `frontend`) | 0 | 0 dòng lỗi `tsc_v81.out` |
| `./node_modules/.bin/eslint app/hospital/page.tsx` | 0 | 0 dòng lỗi/cảnh báo `eslint_v81.out` |
| `git diff --stat -- frontend` | 0 | chỉ `frontend/app/hospital/page.tsx` (+42/-4) |

### (d) SHA256

`frontend/app/hospital/page.tsx`:
`d7fbb75134df592754cb5629d72c99dfafe41d36d3b330424d4aa9973aa8251a`

(Trước khi sửa: `898bdb8a3b4660fc0d6e44e5d7214589788959e51f8b4db2f1435b061c2c5b0f`.)

## 4. Ghi chú cho test browser thật của coordinator

- Mở Edit: focus `edit_doctor_name` (không đổi).
- Tab liên tiếp: chỉ quay vòng trong 5 focusable của dialog
  (`edit_doctor_name`, `edit_doctor_specialization`, `edit_doctor_room`, Save nếu
  enabled, Cancel). Lưu ý khi Save disabled thì selector loại Save ra nên vòng còn
  3 input + Cancel.
- Shift+Tab từ `edit_doctor_name` → nhảy tới Cancel (focusable cuối).
- Click chuột ra nền trang rồi Tab → focus vào lại `edit_doctor_name`
  (Shift+Tab → Cancel).
- Escape: đóng dialog và trả focus về nút Edit như cũ.
- Không đổi selector/DOM ngoài việc gắn ref (không thêm `data-*`, class hay CSS).
