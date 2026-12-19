# PAGES vòng 77 — /opds mobile overflow, /queue/active, LanguageSwitcher, privacy lang, name attributes

Ngày: 2026-12-19. Lane UI-PAGES (`lion`) bị server restart dừng; lane tiếp quản (`cow`) bị lỗi provider giữa vòng.
Coordinator đã hoàn thiện phần thiếu, sửa predicate harness bị over-tight, build và **xác minh bằng browser thật**.

## 1. Phát hiện (test browser thật, 04:05–04:15Z) và cách sửa

| # | Bằng chứng trước | Sửa | Bằng chứng sau |
|---|---|---|---|
| 1 | `/opds` ở 390px: `documentElement.scrollWidth = 404` (EN) / **402** (HI); `<div class="flex items-center gap-3">` (SIGN IN + switcher) `right=404`; ảnh `mob_opds.png` nút हिन्दी bị cắt | Header `flex-wrap`, `min-w-0` logo + actions, `px-4 sm:px-6`, gap nhỏ hơn, SIGN IN còn icon dưới `sm` (giữ `aria-label`) | `scrollWidth = 390 = clientWidth` ở **cả EN và HI**; switcher vẫn hiển thị |
| 2 | `/queue/active` (id không phải số) khi đã đăng nhập patient vẫn "Patient information could not be found. ← Back to Home" | `isValidId` = số dương; nhánh `!isValidId`: chờ hydrate → nếu có `patientSession` thì `patientLandingRoute(phone)` rồi `router.replace`; nếu chưa đăng nhập → hint `login.patientHint` + CTA `login.patientCta` → `/verify`; nhánh id số giữ nguyên lỗi + back home | Browser: anon thấy hướng dẫn đăng nhập OTP; code path số giữ nguyên |
| 3 | `/doctor`, `/admin`, `/hospital` không có switcher | Thêm `LanguageSwitcher` vào top bar 3 trang (wrap + min-w-0) | Browser: switcher `true` cả 3; mobile 390 không tràn |
| 4 | `/privacy` ở locale `hi`: nav dịch nhưng nội dung tiếng Anh không khai báo ngôn ngữ | `PrivacyContent` bọc `<div lang={locale === "hi" ? "en" : undefined}>` | Browser (HI): `DIV:en` trong danh sách `[lang]` |
| 5 | Form thiếu `name` (check-token, register, verify, sections, hospital, login) | Thêm `name` cho control (id/label giữ nguyên) | Gate E1/E2 EXIT 0; browser login dùng `input[name=employee_code]` thành công |
| 6 | Coordinator bổ sung: `/hospital` header container thiếu `min-w-0` | Thêm `min-w-0` cho title div + right group | Gate C3 EXIT 0; mobile 390 OK |

## 2. Harness
`/home/vuduytien/.jcode/scratch/pages76/checks_v77.mjs` — **CHECKS 89 FAILURES 0 EXIT 0**.
4 predicate bị over-tight do lane viết dở, coordinator sửa lại cho đúng ngữ nghĩa (không nới hành vi sản phẩm):
- A3: cửa sổ ký tự 200 không đủ vì actions div chứa nhiều con trước switcher → kiểm theo block `{/* Actions */} … <LanguageSwitcher` (phải có `flex-wrap` + `min-w-0`).
- B2: nhánh lỗi id số nằm sau CTA block (>200 ký tự) → kiểm cấu trúc `) : ( <button … common.backHome` và `common.backHome` xuất hiện đúng 3 lần.
- C3: `/hospital` không có `<header sticky>` như doctor/admin → giữ check wrap/min-w-0 trên vùng top bar (đã thêm `min-w-0`).
- E2: DOM id thật của login là `employee-code` (gạch nối), name là `employee_code` (hợp đồng API) → sửa map id → name.

## 3. Bằng chứng browser + build
- Mobile 390px: `/opds` (EN+HI), `/privacy`, `/doctor`, `/admin`, `/hospital`, `/admin/rooms`, `/reception`, `/reception/twin`, `/doctor/room`, `/journey?visit=2` → tất cả `scrollWidth == clientWidth == 390`.
- Build `C0Za7E_ZdFC1NPJ-WVOWi` (có API 8010) và build delivery (xem handoff §39): tsc 0, next build 0, eslint 0.
