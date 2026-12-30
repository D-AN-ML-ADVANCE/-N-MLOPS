# Tài khoản và quyền phòng

- Bệnh nhân dùng OTP. Không cấp mã nhân viên hoặc PIN quản trị cho bệnh nhân.
- Người vận hành lấy mã tài khoản khởi tạo ở biến ADMIN_CODE, HOSPITAL_CODE, STAFF_CODE; khi không cấu hình, lần khởi tạo dùng ADM-001, HOSP-001, DR-101. PIN khởi tạo tương ứng là ADMIN_PIN, HOSPITAL_PIN, STAFF_PIN trong kho bí mật backend. Không công khai giá trị, không đưa vào mã frontend. Các biến môi trường chỉ dùng lúc tạo tài khoản còn thiếu, không ghi đè PIN đã đổi. Không thể đọc ngược PIN hiện hành từ cơ sở dữ liệu.
- Sau khi xác minh danh tính ngoài hệ thống, quản trị đăng nhập /login/admin → Tài khoản → Cấp tài khoản. Nhập họ tên, chọn nhân viên hoặc quản lý, chọn từng phòng theo mã và tên, xác nhận bằng PIN quản trị. Chuyển mã và PIN riêng cho đúng người. Đóng hộp thoại hoặc chuyển tab sẽ ẩn thông tin. Nếu không còn PIN, quản trị cấp lại; phiên cũ bị từ chối ở lần xác thực tiếp theo. Khóa tài khoản khi nghỉ việc. Không có cổng tự nâng quyền quản trị. Tài khoản quản trị cần người vận hành xử lý khôi phục riêng.

| Vai trò | Phạm vi |
|---|---|
| Bệnh nhân | Phiếu thuộc số đã xác minh, phòng khám theo giấy phép của đúng lượt đang chọn |
| Nhân viên | Cổng chung cho sáu chức danh. Quyền theo phân công trong ca. Xem [Điều hành ngoại trú](DIEU-HANH-NGOAI-TRU.md). |
| Quản lý | Khoa, giờ khám, bác sĩ, xem tải phòng. Không cấp mã. |
| Quản trị | Cấp mã, quản lý phòng, thống kê, thao tác điều phối được API cho phép. Không tự có quyền điều trị hoặc mở tất cả cửa 3D. |

Phòng công cộng mở theo quy tắc bản đồ. B/C là khu mô phỏng, không phải lượt chỉ định thật. Các quyền bổ sung do quản trị chọn chỉ chi phối mô phỏng 3D, không cấp quyền đọc hồ sơ hoặc thao tác API lâm sàng. Trên máy dùng chung, phiên bệnh nhân được ưu tiên. Khi không có phiên bệnh nhân, GET /auth/map-access trả về danh sách mã cho nhân viên đang đăng nhập. Làm mới sau 15 giây và khi trở lại tab; ngắt mạng thu hồi quyền bổ sung. Lối ra vẫn mở cho người ở trong. Đăng xuất cả hai phiên trước khi giao máy cho người khác.

Kiểm thử: backend/tests/test_accounts.py và tests/accounts-browser.py (API test tách biệt). Tham chiếu: [OWASP Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html), [OWASP Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html).
