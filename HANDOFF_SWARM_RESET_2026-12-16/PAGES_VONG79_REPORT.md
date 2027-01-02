# PAGES VÒNG 79 REPORT — `/hospital` tràn ngang 320/360 + inline confirm (bỏ `window.confirm`)

Ngày: 2026-12-19. Lane: UI-PAGES. Repo: `/mnt/d/Hospital-Management-main/Hospital-Management-main/frontend`.
Chỉ sửa 2 file thuộc ownership: `app/hospital/page.tsx`, `app/doctor/page.tsx`. `app/admin/page.tsx` không cần sửa (không có `window.confirm/alert/prompt`, không có hàng không wrap mới). Không sửa `lib/i18n.tsx`, `components/*`, `lib/api.ts`, không build/commit/xoá `.next`. Không có `.bak/.orig` trong repo (bản sao lưu nằm ở scratch `/home/vuduytien/.jcode/scratch/pages79/orig_*.tsx`).

## 1. Bảng fix

| File:line | Lỗi | Sửa | Control âm |
|---|---|---|---|
| `frontend/app/hospital/page.tsx:381-397` | **F-A**: hàng tên khoa `<div className="flex items-center gap-3">` không wrap; `<h2 class="text-lg font-bold text-ink">` không co được (min-content) + 2 badge → đo browser thật `scrollWidth 363` ở viewport 320 và 360 | Hàng ngoài `flex min-w-0 flex-wrap items-center justify-between gap-3`; hàng tên khoa `flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2`; `h2` thêm `min-w-0 break-words`; 2 badge `shrink-0`. Giữ nguyên nội dung, thứ tự, aria | C1: đổi lại `flex items-center gap-3` + `h2` bỏ `min-w-0 break-words` → `checks_v79` FAIL 3 check, exit 1; khôi phục → exit 0, sha khớp |
| `frontend/app/hospital/page.tsx:447-449` | Mô tả khoa dài không break | `break-words` trên `<p>` mô tả | nằm trong cùng vùng F-A; không đổi nội dung |
| `frontend/app/hospital/page.tsx:478-492` | Ô giờ OPD `w-56` (224px) cứng, có thể tràn khối nội bộ ở 320 (khối trong card còn ~192px) | Khối `min-w-0`; input `w-full max-w-56` thay `w-56` | C1/checks F5: bắt buộc không còn ` w-56 ` và phải có `w-full max-w-56` |
| `frontend/app/hospital/page.tsx:543-552` | Hàng bác sĩ `flex items-center justify-between` không wrap, tên dài đẩy tràn ở 320 | Hàng thêm `min-w-0 flex-wrap gap-2`; khối chữ `min-w-0`; tên + dòng chuyên khoa `break-words` | C2: đổi lại hàng không wrap → FAIL `F5 hospital doctor rows wrap + min-w-0 text`, exit 1; khôi phục khớp sha |
| `frontend/app/hospital/page.tsx:63-66,398-470` | **F-B**: `app/hospital/page.tsx:398` dùng `window.confirm` native khi ngừng khoa, chặn luồng, không style/không đồng bộ UI | Bỏ `window.confirm`. Thêm state `confirmDeactivateId: number \| null` (1 confirm/lúc, theo dept id) + `deactivateTriggerRef`. Ngừng khoa → hiện câu hỏi `t("hospital.confirmDeactivate", { name: dept.name })` cạnh 2 nút `t("common.confirm")` / `t("common.cancelAction")`. Confirm chạy đúng `action("dept-${id}", "/hospital/departments/${id}", "PUT", { is_active: !dept.is_active })` như cũ, `setConfirmDeactivateId(null)`, chỉ `void load()` khi ok. Cancel đóng confirm + `requestAnimationFrame(() => deactivateTriggerRef.current?.focus())`. Cả 2 nút `disabled={busyKey === \`dept-${dept.id}\`}`. Kích hoạt (inactive → active) vẫn 1 click như cũ | C3: chèn lại `window.confirm` vào nhánh confirm → FAIL `F6 no window.confirm/alert/prompt call left`, exit 1. C4: bỏ dòng rAF focus → FAIL `F6 hospital confirm cancel restores focus to trigger`, exit 1. Khôi phục → exit 0, sha khớp |
| `frontend/app/doctor/page.tsx:83-90,427-433` | **F-B**: `app/doctor/page.tsx:429` dùng `window.confirm` native cho skip/complete | Bỏ khối `window.confirm` khỏi `handleUpdateStatus`. Thêm state `confirmTarget: { patientId, action: "skip" \| "complete" } \| null` (1 confirm/lúc, theo patient + action) + `confirmTriggerRef`. Nút Complete/Skip mở confirm inline dùng `t("doctor.confirmSkip")` / `t("doctor.confirmComplete")`, cạnh `t("common.confirm")` / `t("common.cancelAction")`. Confirm gọi `handleConfirmedUpdate()` → `handleUpdateStatus` giữ nguyên `portalFetch("/patients/${patientId}/${action}", { method: "PUT" })`, thông báo/retry/refresh y hệt; đóng confirm sau khi xong. Cancel đóng + `requestAnimationFrame(() => confirmTriggerRef.current?.focus())`. Cả 2 nút `disabled={actionLoading}`. Đổi khoa cũng đóng confirm | C5: chèn lại `window.confirm` vào `handleUpdateStatus` → FAIL `F6 no window.confirm/alert/prompt call left`, exit 1. C6: bỏ `disabled={actionLoading}` trên nút Confirm → FAIL `F6 doctor confirm buttons disabled while action busy`, exit 1. Khôi phục → exit 0, sha khớp |
| i18n keys (không sửa `lib/i18n.tsx`) | Dùng key có sẵn | `hospital.confirmDeactivate` (`{name}`), `doctor.confirmSkip`, `doctor.confirmComplete`, `common.confirm`, `common.cancelAction` — đều có EN+HI non-empty | C7: đổi `hospital.confirmDeactivate` → `hospital.doesNotExistV79` → FAIL 2 check (`I2 ... missing=hospital.doesNotExistV79`, `F6 hospital inline confirm...`), exit 1; khôi phục → exit 0 |

Không đổi API/payload/trạng thái busy/thông báo kết quả/retry. `admin/page.tsx` không có `window.confirm/alert/prompt`, không đổi.

## 2. Control âm (mutation → gate FAIL exit 1 → khôi phục)

Log: `/home/vuduytien/.jcode/scratch/pages79/control_*.out`

| Control | Mutation | Exit | FAIL |
|---|---|---|---|
| C1_hospital_dept_no_wrap | hàng khoa trả về `flex items-center gap-3`, h2 bỏ `min-w-0 break-words` | 1 | 3 (`F5 hospital dept row wraps...`, `F5 ... h2 min-w-0 break-words`, `F5 no non-wrapping dept name row left`) |
| C2_hospital_doctor_row_no_wrap | hàng bác sĩ trả về `flex items-center justify-between` không wrap | 1 | 1 (`F5 hospital doctor rows wrap + min-w-0 text`) |
| C3_hospital_native_confirm | chèn lại `window.confirm` vào nhánh confirm ngừng khoa | 1 | 1 (`F6 no window.confirm/alert/prompt call left...`) |
| C4_hospital_no_focus_restore | bỏ `requestAnimationFrame(...focus())` khi Cancel | 1 | 1 (`F6 hospital confirm cancel restores focus to trigger`) |
| C5_doctor_native_confirm | chèn lại `window.confirm` vào `handleUpdateStatus` | 1 | 1 (`F6 no window.confirm/alert/prompt call left...`) |
| C6_doctor_confirm_not_disabled | bỏ `disabled={actionLoading}` trên nút Confirm ở doctor | 1 | 1 (`F6 doctor confirm buttons disabled while action busy`) |
| C7_missing_i18n_key | đổi key `hospital.confirmDeactivate` → key không tồn tại | 1 | 2 (`I2 ... missing=hospital.doesNotExistV79`, `F6 hospital inline confirm uses hospital.confirmDeactivate {name}`) |

Sau mỗi control đã khôi phục từ bản gốc scratch; `cmp` khớp và sha256 trùng với trước mutation. Chạy lại cuối: `checks_v79.mjs` → `CHECKS: 124 FAILURES: 0`, `GATE_EXIT:0`; `gate_v79.mjs` → `CHECKS: 247 FAILURES: 0`, `GATE_EXIT:0`.

## 3. Gate

| Gate | Kết quả | Ghi chú |
|---|---|---|
| `checks_v77.mjs` gốc (`scratch/pages76`) | exit 1; 86 PASS / 3 FAIL | Chỉ 3 FAIL predicate i18n cũ (`sha f1951207` / 837 key) vì coordinator đã nâng `lib/i18n.tsx` lên 841 key sha `1e38e4e6` (lane không sửa i18n). Không có FAIL sản phẩm nào khác. Log `scratch/pages79/checks_v77_orig.out`. |
| `checks_v79.mjs` (copy từ `checks_v78.mjs`; cập nhật predicate i18n 841/`1e38e4e6` + thêm check F5/F6) | exit 0; `CHECKS: 124 FAILURES: 0` | Không nới tiêu chí sản phẩm; chỉ cập nhật số key/hash dict hiện hành và bổ sung check cho fix vòng 79. Log `scratch/pages79/checks_v79_final.out`. |
| `gate_v79.mjs` (copy `gate.mjs` v76: G1-G10 palette/a11y/content guard + B1-B8; sửa **1 predicate** B3) | exit 0; `CHECKS: 247 FAILURES: 0` | Predicate B3 cũ neo vào chuỗi `if (dept.is_active && !window.confirm` (đã bị thay theo yêu cầu F-B); đổi neo sang nhánh confirm inline `confirmDeactivateId === dept.id ?` để kiểm cùng tiêu chí "deactivate chỉ reload khi ok" — không nới tiêu chí. Log `scratch/pages79/gate_v79_final.out`. |
| Palette token (G8) | PASS 11/11 file | Không thêm/xoá màu literal nào trong 2 file sửa. |
| i18n dict thật | EN=841, HI=841, parity 0 lệch; `lib/i18n.tsx` sha256 `1e38e4e621f22b34cd7c5efaf348bd3e672b7b9af507ae93d4c9762d6896484b` (không sửa) | Các key dùng non-empty cả EN+HI: `common.confirm` ("Confirm"/"पुष्टि करें"), `common.cancelAction` ("Cancel"/"रद्द करें"), `hospital.confirmDeactivate` ("Deactivate {name}?"/"{name} को निष्क्रिय करें?"), `doctor.confirmSkip`, `doctor.confirmComplete`. |
| Content guard | 0 placeholder (TODO/FIXME/Lorem/token placeholder) | PASS trong G10 + checks_v79. |
| `node node_modules/typescript/bin/tsc --noEmit` | exit 0, 0 dòng lỗi | Log `scratch/pages79/tsc.out` rỗng. |
| `./node_modules/.bin/eslint app/hospital/page.tsx app/doctor/page.tsx` | exit 0, 0 dòng | Log `scratch/pages79/eslint_final.out` rỗng. |

## 4. sha256 các file sửa

```
91c32e58e86594d48e452fc6f5d46691ac7892130ebd5e1721d0061b175cb178  frontend/app/hospital/page.tsx
630383eb17ff8d188c6c19fc53cb807be6efc992a1d6738e886ddf11c200f25d  frontend/app/doctor/page.tsx
```

Không sửa `frontend/app/admin/page.tsx` (sha256 `a9a913c1542b315309ab0f773ad1cc9d226402dba797a183fa6ccfd34090a5f3`).

Lưu ý: không có browser trong lane này; đo lại `scrollWidth <= clientWidth` ở 320/360/390/414 cho `/hospital`, `/admin`, `/doctor` (EN+HI) và hành vi focus/disable của confirm inline do coordinator chạy sau build.
