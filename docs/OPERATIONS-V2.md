# Vận hành V2 – bàn giao ngày 31/12/2026

**Mã đã tích hợp, schema SQLite local đã nâng cấp. Chưa chuyển quyền thật, chưa E2E, chưa deploy.** [Sáu kế hoạch gốc](../plans/README.md) ghi giả định trước khi lập trình. Quy tắc bên dưới áp dụng ở chế độ 1.

## Ai làm gì

- **Admin**: tài khoản, khóa, PIN/MFA và thẻ phòng 3D. Thẻ không cấp quyền y tế. Không lập ca thường quy, không nhận ca thay nhân viên. Khi cần tạo ca khẩn, dùng POST /operations/exception với PIN xác nhận lại, lý do ít nhất 10 ký tự, nhân viên hợp lệ và thời gian có múi giờ. Bắt đầu tối đa 24 giờ tới, cho phép trễ tối đa 5 phút, dài tối đa 12 giờ. Không cấp quyền nâng cao cho lần sau. GET /operations/audit cho Admin xem nhật ký; quản lý chỉ thấy ngoại lệ trong phạm vi.
- **Hospital Manager**: /hospital → chọn nhân viên, khoa, chức năng và đúng hồ sơ bác sĩ. GET /operations/directory, PUT /operations/staff/{user_id} với revision (0 khi tạo). Quản lý có department_id chỉ sửa trong khoa; để trống là toàn viện, cần cho gán lần đầu người chưa có khoa hoặc chuyển khoa. Không gán theo tên. Muốn bỏ quyền trực hoặc chuyển khoa phải bàn giao ca hiện tại và ca đã lên lịch trước. Tạo phòng, dịch vụ, lập ca đích danh; xem GET /rooms/shifts.
- **Staff**: GET /operations/me là nguồn trạng thái UI. Tám chức năng: intake tiếp nhận theo nơi hẹn; queue hàng đợi; priority ưu tiên; dispatch điều phối; doctor khám/chỉ định; clinical thực hiện và trả kết quả; pharmacy cấp thuốc; shift nhận ca và báo hiệu. Chỉ gắn doctor_id khi có doctor, một hồ sơ cho một tài khoản cùng khoa. Trạng thái bác sĩ dùng PUT /doctors/{id}/availability với is_available và expected_version, không đảo trạng thái mù. Nghỉ không tự đóng ca.
- **Ca**: GET /rooms/shifts/mine gồm cả đề nghị nhận bàn giao. Xem actions.check_in và actions.signal kèm reason_code thay vì suy quyền từ danh sách role. Đúng nhân viên nhận ca trong khung [mở, đóng), sau đó mới báo hiệu. POST /rooms/shifts/{id}/handover với assigned_user_id để đề cử, null để tạm dừng. Dừng nhận mới và giữ người cũ đến khi người mới xác nhận. Người trực bị khóa không còn xác nhận phòng đủ điều kiện nhận lượt mới.
- **Lỗi**: 409 tải lại dữ liệu, đối chiếu trước khi gửi lại; 403 chính sách V2 làm mới quyền, không tự đăng xuất; không thử bằng quyền Admin để vượt qua. Phân quyền lại ở server, không dựa vào nút ẩn.

## Migration và kích hoạt

1. Ngừng ghi và backup trước nâng cấp. SQLite khác: từ backend trong virtualenv chạy `python operations_migration.py --sqlite queueless.db --backup /private/path/new-backup.db` (thư mục riêng đã có, file chưa tồn tại). Local đã làm, **không cần chạy lại**. PostgreSQL: sao lưu riêng trước khi khởi động phiên bản mới; migration startup có khóa giao dịch giữa worker. Chỉ PostgreSQL tạm đã kiểm tra.
2. Thêm staff_profiles, operation_audit, doctors.availability_version, room_shifts.assigned_user_id, checked_in_by và pending_user_id. Không tự ghép danh tính. Local: integrity_check OK, không đổi giá trị cũ của 18 bảng, chạy lại không thêm gì.
3. QL_OPERATIONS_V2=0 giữ quyền cũ. Đặt prepare đồng nhất trên mọi worker và khởi động lại để quản lý chuẩn bị nhân sự ở /hospital. **Thao tác lưu ghi thật vào hồ sơ và khoa**, chưa cưỡng chế V2. Đối chiếu theo mã nhân viên, kiểm tra quản lý dự phòng, ca hiện có và tương lai. Khi kiểm tra local: 1 quản lý hoạt động, 1 Staff chưa phân công, 0 ca mở thiếu chủ.
4. Chỉ chuyển 1 sau khi có người dự phòng, hoàn tất phân công, đồng bộ frontend/backend và được duyệt kiểm thử chuyển giao. Kiểm tra /operations/me trên từng worker. Cần E2E riêng trước phát hành: hai Staff tranh ca, bàn giao khi còn lượt, sai khoa, thẻ 3D, thu hồi quyền, cập nhật bác sĩ đồng thời, ngoại lệ và nhật ký. Chưa chạy theo yêu cầu.
5. Quay lui: dừng ghi, đối soát ca/lượt, cân nhắc quyền rộng hơn của chế độ cũ trước khi đưa tất cả worker về 0. Giữ schema và nhật ký. Không phục hồi đè bản cũ nếu đã có lượt mới; khôi phục sang DB riêng để đối chiếu.

## Điểm sửa chính

Backend: operations.py, operations_migration.py, doctor_state.py, models/doctor.py, rooms_api.py, main.py, appointments.py, care.py, aftercare.py. Frontend: components/OperationContext.tsx, components/OperationsDesk.tsx, lib/{auth,rooms}.ts, lib/PortalGuard.tsx, app/{hospital,doctor,doctor/room,reception,admin/rooms}/page.tsx, app/admin/RoomShifts.tsx. Test: backend/tests/test_{operations_policy,shift_operations,doctor_state,ops_care}.py và backend/tests_pg/test_operations.py.
