# SWARM ROUND 2 — VÒNG 85: 2D map layout/text, hospital retry+modal error, queue cancel fail focus, verify focus, doctor-room Complete guard

Hai lane swarm mới (`scene-83b`, `ui-83b`) làm tiếp từ commit `be6a47d`. Worker chạy rất lâu và không gửi report
(kẹp bởi server reload trước đó); coordinator đã dừng 2 worker, tự chạy lại toàn bộ gate trên cây hiện tại và chốt.

## 1. Lỗi ẩn/bug đã sửa (sha16 trước → sau)
| File | Trước | Sau | Bug | Sửa |
|---|---|---|---|---|
| `clinic-2d/Clinic2DClient.tsx` | `028b9c26` | `30af14b0` | **Legend + pill A/B bị đẩy ~4600px dưới map trên desktop** vì `<section>` map bị grid kéo cao bằng panel phòng bên phải (absolute bottom neo vào section). Mobile: section cao hơn map nên legend/pill lệch khỏi map. Ngoài ra ở zoom 2x, chữ trạng thái co còn 5.1px (29/48 phòng < 6px) do chỉ dùng nhãn ngắn ở overview | `lg:self-start` cho section + bọc map trong khối `relative` để legend/pill neo vào map; legend `sm:max-w-[44%]`; nhãn trạng thái dùng dạng ngắn bất cứ khi nào full text < 8.5 SVG units (min ≥ 6.5px, zoom chỉ to lên). Gate `gate_r2_layout`: **26 FAIL/38 → 0 FAIL/38**; `gate_r2_2d_text` 8/8 |
| `clinic-2d/Clinic3DClient.tsx` | `7f301a1f` | `2a953012` | Legend/pill/live-region/walk controls neo sai khi section bị kéo cao; picker phím nằm ngoài khung map | bọc overlay trong khối `relative` của map + `lg:self-start`; live region lên `top-[64px]`; giữ picker ngoài wrapper camera; gate `gate_r2_layout` (gồm `walk touch controls inside canvas` 320/390) 38/38 |
| `hospital/page.tsx` | `a3bee15c` | `807efe38` | **Retry sau khi save lỗi không chạy follow-up thành công** (không reload/đóng panel → UI cũ, Save vẫn enabled dù server đã lưu); **lỗi lưu trong dialog Edit doctor hiện banner nằm sau modal** (focus rời aria-modal dialog, `activeInDialog=False`) | `action(..., onSuccess)` và retry chạy lại cả onSuccess; banner lỗi trong dialog (`editDialogErrorRef`, role=alert) + ẩn banner trang khi dialog mở; mở dialog xoá lỗi/retry cũ. Gate `gate_r2_hospital_retry_dialog` **16/16** |
| `queue/[id]/QueueClient.tsx` | `683e9701` | `776a7845` | **Huỷ token thất bại làm focus rơi BODY** (panel confirm unmount khi focus ở nút Yes) | `focusLeaveAfterFailRef` → trả focus về nút "Cancel token" sau khi lỗi. Gate `gate_r2_queue_cancel_focus` **6/6** |
| `verify/page.tsx` | `7b5f092b` | `18a88a63` | Sau "Send OTP" và sau "Change Mobile Number", nút bấm unmount → **focus rơi BODY** | refs phone/otp + effect theo `otpSent` → focus OTP input / phone input. Gate `gate_r2_verify_focus` **8/8** |
| `doctor/room/page.tsx` | `690b684e` | `8edb9a46` | **Complete bật khi clinical orders chưa tải xong/lỗi** → bấm vào ăn 409 | `clinicalLoadedFor` — Complete bị guard tới khi orders của đúng visit tải xong; hint "Orders must be completed…". Gate `gate_r2_doctor_complete_guard` **11/11** |

## 2. Gate (test build `fJGkGqz3ZSs2xAlavG56A`, DB copy)
- Mới: `gate_r2_layout` **38/38**; `gate_r2_2d_text` **8/8**; `gate_r2_hospital_retry_dialog` **16/16**;
  `gate_r2_queue_cancel_focus` **6/6**; `gate_r2_verify_focus` **8/8**; `gate_r2_doctor_complete_guard` **11/11**.
- `gate_r2_features`: **31/34** — 3 FAIL là artifact của harness: (a) check `'0' restores full view` so sánh với
  viewBox đã pan thay vì full view ban đầu; (b) 2 check fullscreen 2D fail khi chạy sau chuỗi keyboard trong
  cùng context headless — probe riêng (`fs_probe.py`) xác nhận cả `/clinic-2d/classic` và `/clinic-2d` đều
  `document.fullscreenElement === SECTION`, nút Exit hiện, không lỗi console.
- Regression: `verify3d` 20/20, `deep25c` 16/16, `deep26b` 9/9, `deep27` 12/12, `deep29` 24/24, `deep30` 10/10,
  `gate_queue_confirm` 13/13, `gate_reception_refresh_race` 6/6, `gate_login_retry` 4/4,
  `gate_overflow_longnames` 8/8, `3d-loop52-raf-harness` 19/19 — tất cả EXIT 0.
- Đo thêm: 0 overlap giữa tên phòng và dòng trạng thái sau sửa (`probe_2d_col.py`), ảnh `shots3d/r2after_*`.
- Control âm (lane ghi nhận trước/giữa): layout gate trước sửa 26 FAIL/38; các gate source bắt thiếu marker
  trước sửa; 2D text trước sửa min status 5.1px/29 phòng <6px.

## 3. Chốt
- Commit trên `tien-feature` (6 file code + report + handoff + digest).
- Delivery build **`D-Mkv1X2Ya_b1jeYtRXJR`** (không `NEXT_PUBLIC_API_URL`): tsc 0, eslint 0, next build 0, 24 HTML;
  v130 **83/83**, v131 **42/42**, v132 **46/46** (pin BUILD_ID mới); i18n không đổi key (`6ac75579`, EN=HI=843); site `t()` literal 1115 → 1117 (dùng lại key sẵn có), 0 thiếu.
- Server test dừng (3000/8010 = 000); `window.confirm` = 0; cây track sạch.
- Tồn đọng (vòng sau): login PIN placeholder vẫn `tracking-[0.4em]` (chữ "4–8 digits" giãn cách); 2D mobile
  overview vẫn rất nhỏ (cần pinch zoom); nhãn "Longwait" trên 2D là EN (đúng khi locale EN, kiểm lại HI).
