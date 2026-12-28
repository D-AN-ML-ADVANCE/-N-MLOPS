# PAGES VÒNG 82 — Test ẩn sâu (XSS/storage/500/overflow) + focus cho inline panel/confirm

Phiên 2026-12-20 (tiếp §46). Môi trường: backend 8010 trên bản copy `$USERTEST/queueless_deep.db`
(`OTP_DEBUG=true`), frontend build `NEXT_PUBLIC_API_URL=http://127.0.0.1:8010` chạy cổng 3000, Chromium headless.

## 1. Test ẩn (deep25.py — 9 check, PASS 8/9 trước sửa, FAIL đúng 1 lỗi thật)
| Check | Kết quả |
|---|---|
| XSS `<img src=x onerror=window.__xss=1>` đặt làm tên bệnh nhân ở `/reception` | PASS: không chạy (window.__xss falsy, 0 dialog), hiển thị nguyên văn text; `/doctor/room` cũng không chạy |
| localStorage hỏng (`queueless.portal='{bad json'`, `queueless.patient='null'`, locale='xx') qua `/admin,/reception,/doctor,/verify,/` | PASS: 0 pageerror, fallback EN |
| `/rooms/snapshot` trả 500 | PASS: `/reception` vẫn render + banner "boom" + Retry |
| `emulate_media('print')` vào `/opds` | PASS: render bình thường |
| Mở "Add department" → focus `dept_code` | PASS |
| **Escape đóng "Add department" → focus về nút mở** | **FAIL: BODY (mất focus)** |

## 2. Lỗi thật #1 — panel "Add department" (`/hospital`) mất focus khi đóng
Nguyên nhân: nút "+ Add department" **unmount** khi panel mở nên `panelTriggerRef` trỏ node đã tách;
Escape/Cancel/Save gọi `.focus()` lên node tách → focus rơi về `<body>` (Add doctor/Edit doctor không bị
vì nút mở của chúng vẫn mounted).

Sửa (`frontend/app/hospital/page.tsx`, sha `d7fbb751…` → `a3bee15c…`):
- `registerAddDeptTrigger = useCallback(el => { if (el) panelTriggerRef.current = el }, [])` gắn `ref={…}`
  cho nút "+ Add department" (ref ổn định; **không** dùng inline arrow — xem control âm dưới).
- 3 effect focus đổi sang "chỉ chạy khi state đổi thực sự" (`wasAddDeptOpen`, `prevAddDoctorFor`,
  `prevEditingDoctorId`) để **không cướp focus khi mount lần đầu**; chỉ focus khi `isConnected`.

Control âm (mutation thật, build `N2cKot0dI3ewsTte48nGf` với ref inline):
- `deep25c.py` **5 FAIL / 16, EXIT 1** (Add doctor/Esc/Edit doctor đều về nhầm `+ Add department`
  vì inline ref bị gọi lại mỗi render, đè `panelTriggerRef`).
- Khôi phục bằng `useCallback` → gate **16/16 EXIT 0** (build `d1RDSTnkqemkqMJmz0kk1`).
- Trước khi sửa hoàn toàn (HEAD cũ) gate `deep25c`: **3 FAIL / 16, EXIT 1** (Esc/Cancel/Save Add dept).

## 3. Lỗi thật #2 — ba inline-confirm mất focus / Escape không đóng (`/reception`, `/hospital`, `/doctor`)
Gate `deep29.py` trên build cũ: **11 FAIL / 24, EXIT 1**; sau sửa: **24/24 EXIT 0**.

| Hành vi | Trước | Sau |
|---|---|---|
| Mở confirm (nút mở unmount) | focus rơi `BODY` | focus nút **an toàn** (Keep waiting / Cancel) |
| Escape khi confirm đang mở | không làm gì | đóng confirm + trả focus nút mở |
| Cancel/Keep waiting | trả focus nút mở (OK) | giữ nguyên |
| Xác nhận (reception cancel) | `BODY` | focus banner `role=status` ("Token #9 cancelled.") |
| Xác nhận (hospital deactivate) | `BODY` | focus lại nút trigger (giờ là "Activate") |
| Xác nhận (doctor skip) | `BODY` | focus banner `#doctor-feedback` (`role=status`) |

Sửa:
- `frontend/app/reception/page.tsx` (`70b87eb7…` → `871b0e1b…`): `CancelControl` thêm `dismissRef` + effect
  focus "Keep waiting" khi mở, `dismiss()` + `onKeyDown` Escape trên group; banner có `bannerRef/tabIndex=-1`,
  `focusBannerRef` bật trong `handleCancel` (success + error) → effect focus banner.
- `frontend/app/hospital/page.tsx` (`d7fbb751…` → `a3bee15c…`): confirm deactivate có `confirmCancelRef` focus khi mở,
  `registerDeactivateTrigger` (useCallback ổn định), effect theo `confirmDeactivateId` trả focus trigger khi đóng
  (Cancel/Escape/xác nhận xong); listener Escape toàn trang xử lý thêm `confirmDeactivateId`.
- `frontend/app/doctor/page.tsx` (`ca0cd6ba…` → `8dcaea53…`): `confirmDismissRef` focus "Cancel" khi mở confirm,
  Escape trên group đóng + trả focus trigger; effect feedback đổi từ "chỉ error" → mọi message trừ `code==="refresh"`
  → sau Skip/Complete thành công focus banner thay vì mất focus.

## 4. Gate chống hồi quy (browser thật)
- `deep25c.py` (panel + trap + không cướp focus khi load): **16/16 EXIT 0**
- `deep26b.py` (409 mã khoa trùng không ghi đè tên khoa cũ, tên dài 70 ký tự không tràn 390/320, dialog Edit
  vừa 390): **9/9 EXIT 0**
- `deep27.py` (reception cancel: an toàn/Escape/banner): **12/12 EXIT 0**
- `deep29.py` (reception + hospital + doctor inline confirm): **24/24 EXIT 0** (baseline cũ 11/24 EXIT 1)
- `deep30.py` (focus không bị polling cướp sau 11s ở `/reception,/doctor,/doctor/room,/admin,/hospital`):
  **10/10 EXIT 0**
- `window.confirm` trong `frontend/app|components|lib`: **0**

## 5. Chốt
- Delivery build **`ThVAEU1kEzm2yZwUYmIUa`** (không `NEXT_PUBLIC_API_URL`): tsc 0, next build 0, eslint 0, 24 HTML;
  v130 **83/83**, v131 **42/42**, v132 **46/46** (đã cập nhật pin BUILD_ID) — tất cả EXIT 0.
- i18n: `lib/i18n.tsx` sha `6ac75579` không đổi, **EN=HI=843**, 1115 site `t()` literal resolve, 0 thiếu,
  0 placeholder. Không thêm/đổi key.
- Commit trên `tien-feature`; server test đã dừng (3000/8010 đều 000); cây track sạch.
