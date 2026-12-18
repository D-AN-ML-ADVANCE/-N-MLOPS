# A11Y vòng 67 — báo cáo (lane UX-A11Y)

Ngày: 2026-12-17 · Repo: `frontend/` (Next 16.3.5 / React 19) · Không browser, không build.
Tree đang được các lane khác sửa song song (mtime `app/page.tsx` 14:35:40, `app/verify/page.tsx` 14:30:32
trong lúc đo). Mọi số dưới đây là **snapshot tại 07:36–07:38Z**; script in file:line để kiểm lại.

## 1. ĐO TRƯỚC — vùng trạng thái async không có `aria-live`/`role="status|alert"`

Script: `HANDOFF_SWARM_RESET_2026-12-16/a11y_v67_measure.mjs` (mới, `node --check` PASS,
0.16 s). Heuristic: conditional/early-return render trên state `loading|error|errors.*|serverError|
actionError|message|msg|success|err`; "covered" = thấy `aria-live` hoặc `role="status|alert"`
trong 9 dòng kể từ điều kiện. Attribute (`disabled={actionLoading}`) đã bị loại.

| Khu vực | uncovered / regions | banner | loading | field | file |
|---|---|---|---|---|---|
| home | 0 / 0 | 0/0 | 0/0 | 0/0 | `app/page.tsx` |
| sections | 0 / 0 | 0/0 | 0/0 | 0/0 | `app/sections/page.tsx` |
| login | 0 / 1 | 0/1 | 0/0 | 0/0 | `app/login/[section]/SectionLoginClient.tsx` |
| queue | 3 / 3 | 2/2 | 1/1 | 0/0 | `app/queue/[id]/QueueClient.tsx` |
| register | 4 / 4 | 1/1 | 0/0 | 3/3 | `app/register/page.tsx` |
| opds | 4 / 5 | 0/1 | 4/4 | 0/0 | `app/opds/page.tsx` |
| verify | 1 / 2 | 1/2 | 0/0 | 0/0 | `app/verify/page.tsx` (lane Public đang sửa) |
| check-token | 1 / 2 | 0/1 | 1/1 | 0/0 | `app/check-token/page.tsx` |
| privacy | 0 / 0 | 0/0 | 0/0 | 0/0 | `app/privacy/page.tsx` |
| admin | 6 / 6 | 1/1 | 5/5 | 0/0 | `app/admin/page.tsx` |
| doctor | 4 / 4 | 2/2 | 2/2 | 0/0 | `app/doctor/page.tsx` |
| hospital | 2 / 2 | 1/1 | 1/1 | 0/0 | `app/hospital/page.tsx` |
| clinic-2d | 0 / 0 | 0/0 | 0/0 | 0/0 | `app/clinic-2d/Clinic2DClient.tsx` |
| **TỔNG** | **25 / 29** | **8/12** | **14/14** | **3/3** | |

10 ví dụ (file:dòng):
```
app/queue/[id]/QueueClient.tsx:245   if (loading) {
app/queue/[id]/QueueClient.tsx:258   if (error || !patient) {
app/queue/[id]/QueueClient.tsx:468   {actionError && (
app/register/page.tsx:285            {errors.name && (
app/register/page.tsx:487            {serverError && (
app/opds/page.tsx:404                {loading ? "..." : activeOpdsCount}
app/opds/page.tsx:522                {loading ? (
app/admin/page.tsx:415               {error && (
app/doctor/page.tsx:511              {message && (
app/hospital/page.tsx:260            {loading ? (
```

## 2. ĐO TRƯỚC — control không có `focus-visible` ring

Cùng script (tag `<button>`/`<a>` quét brace-aware, tìm `focus-visible:` trong toàn tag).

| Khu vực | uncovered / controls |
|---|---|
| home | 0 / 4 |
| sections | 0 / 3 |
| login | 0 / 3 |
| queue | 8 / 8 |
| register | 2 / 2 |
| opds | 5 / 5 |
| verify | 4 / 4 |
| check-token | 1 / 1 |
| privacy | 0 / 0 |
| admin | 3 / 3 |
| doctor | 12 / 12 |
| hospital | 12 / 12 |
| clinic-2d | 0 / 21 |
| **TỔNG** | **47 / 78** |

## 3. SỬA trong ownership (improve-2)

Đo trước: 2 file owned (`lib/i18n.tsx`, `components/LanguageSwitcher.tsx`) chỉ có **1 control duy nhất**
(`<button>` trong map, render 2 instance) và **đã có ring hợp lệ**: `focus-visible:outline-2
focus-visible:outline-offset-2 focus-visible:outline-blue-600` (4 utility `focus-visible:`).
`lib/i18n.tsx` không có control nào. ⇒ **không có control nào thiếu ring để thêm**; việc "thêm ring"
là no-op theo đo đạc, không phải bỏ sót.

Ring hiện tại đạt WCAG 2.4.11: dày 2 px, offset 2 px, `#2563eb` trên nền wrapper trắng = **5.17:1**
(ngưỡng 3:1); với nút active nền `bg-blue-600`, offset tạo khe 2 px nên outline vẫn nằm trên nền trắng,
không dính 1.0:1.

Sửa thật (a11y, cùng file owned, không đổi key): thêm `motion-reduce:transition-none` cạnh
`transition` để người bật *prefers-reduced-motion* không nhận transition màu.

| Số đo | Trước | Sau |
|---|---|---|
| `focus-visible:` utility trong switcher | 4 | 4 |
| control owned có focus-visible | 1 tag / 2 instance | 1 tag / 2 instance |
| `motion-reduce:transition-none` | 0 | 1 |
| sha256 switcher | `f88ae1b6…` | `74ee70dc…` |
| sha256 i18n | `748d7e52…` | `748d7e52…` (không đổi) |

## 4. ĐỀ XUẤT cho lane sở hữu (improve-3, read-only — tôi không sửa file các lane khác)

Mức ưu tiên: **P1** = phản hồi lỗi/thành công người dùng phải nghe được; **P2** = trạng thái tải.

### P1 — banner lỗi/thành công thêm live region
| file:dòng | hiện tại | đề xuất |
|---|---|---|
| `app/queue/[id]/QueueClient.tsx:258` | `<main>` trang lỗi tải | `<main role="alert">` (nội dung đã có tiêu đề + mô tả) |
| `app/queue/[id]/QueueClient.tsx:468` | `<div>` `actionError` | `<div role="alert">` |
| `app/register/page.tsx:487` | `<div>` `serverError` | `<div role="alert">` |
| `app/admin/page.tsx:415` | `<div>` `error` | `<div role="alert">` |
| `app/hospital/page.tsx:187` | `<div>` `error` | `<div role="alert">` |
| `app/doctor/page.tsx:511` | `<div>` `message` (success/error/info) | `role={message.type === "error" ? "alert" : "status"}` + `aria-live="polite"` |
| `app/verify/page.tsx:325` | `<p>` `message` thành công (Public đang sửa) | `role="status" aria-live="polite"` |
| `app/hospital/page.tsx:266` | dòng stat đổi giữa `hospital.errorLoad` và số | tách 1 `<p role="status">` cho nhánh lỗi |

### P1 — lỗi field (register) phải gắn với input
| file:dòng | đề xuất |
|---|---|
| `app/register/page.tsx:285` (name) | `<p id="name-error" role="alert">`; input `id="name"` thêm `aria-invalid={!!errors.name}` và `aria-describedby={errors.name ? "name-error" : undefined}` |
| `app/register/page.tsx:323` (age) | `id="age-error"` + `aria-invalid`/`aria-describedby` trên `id="age"` |
| `app/register/page.tsx:401` (department) | `id="department-error"` + `aria-invalid`/`aria-describedby` trên `id="department"` |

### P2 — trạng thái tải
| file:dòng | đề xuất |
|---|---|
| `app/queue/[id]/QueueClient.tsx:245` | wrapper spinner `<div role="status" aria-live="polite">` (chứa `t("queue.loading")`) |
| `app/opds/page.tsx:522` | container skeleton `role="status"` + text ẩn `t("common.loading")` |
| `app/opds/page.tsx:404,416,428` | 3 số liệu `"..."`: đặt `aria-busy={loading}` trên grid chứa, **không** gắn live cho từng số (tránh 3 lần đọc) |
| `app/admin/page.tsx:428,438,450,460,470` | như trên: `aria-busy={loading}` trên grid, 1 `role="status"` mô tả chung |
| `app/doctor/page.tsx:739` | khối "Loading queue records..." → `role="status" aria-live="polite"` |
| `app/doctor/page.tsx:704` | nút Call Next: thêm `aria-busy={actionLoading}` (text nút đổi là phụ, không cần live riêng) |
| `app/check-token/page.tsx:179` | nút submit đã có form `aria-busy={loading}`; thêm `aria-busy={loading}` cho chính `<button>` là đủ |
| `app/hospital/page.tsx:260` | khối loading → `role="status"` |

### Control thiếu focus ring (47) — gợi ý class chung
Thêm vào `className`: `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2`
(ring 2 px màu `#2563eb`, 5.17:1 trên nền trắng; **không** dùng `ring-blue-200` vì chỉ ~1.4:1).
Phân bố: queue 8 (`:272,349,358,395,404,432,447,456`), register 2 (`:499,520`), opds 5
(`:298,304,310,482,507`), verify 4 (`:218,279,288,300`), check-token 1 (`:173`), admin 3
(`:325,336,374`), doctor 12 (`:448,461,491,522,642,652,662,699,714,724,790,847`), hospital 12
(`:178,196,225,244,293,332,365,405,419,463,519,537`). Clinic-2D 0/21 và home/sections/login 0 là
chuẩn tham chiếu.

## 5. Verify (execution)

| Lệnh | Kết quả |
|---|---|
| `node --check` 2 script mới | PASS |
| `node a11y_v67_verify.mjs` | `EXIT:0 failures=0` (0.61 s) — parity EN=309 HI=309; enOnly/hiOnly/dup = 0/0/0/0; placeholder mismatch=0; hostile keys 12/12 `string===key`; vars contract 7/7 (`{language}` không thay lần hai, `$&`/`$1` nguyên vẹn, null/undefined → ""); `motion-reduce` = 1; `document.documentElement.lang` theo locale |
| `./node_modules/.bin/tsc --noEmit` | **EXIT:0**, 0 dòng lỗi, 41.99 s (không còn lỗi từ `app/verify/page.tsx` tại thời điểm chạy) |
| `./node_modules/.bin/eslint lib/i18n.tsx components/LanguageSwitcher.tsx` | **EXIT:0**, 0 output, 58.27 s (chạy song song tsc + lane khác) |
| `next build` | **không chạy** theo rule |

Hash cuối: `lib/i18n.tsx 748d7e52…`, `components/LanguageSwitcher.tsx 74ee70dc…`.

Ghi chú: số đo mục 1–2 sẽ trôi khi lane khác tiếp tục sửa; bảng P1/P2 là danh sách bàn giao, không
phải trạng thái cuối cùng của cây.
