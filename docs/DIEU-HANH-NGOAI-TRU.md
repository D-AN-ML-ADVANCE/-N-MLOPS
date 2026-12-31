# Điều hành ngoại trú trên nhánh devv-tien

## Dùng thử với dữ liệu giả lập

1. Đăng nhập quản trị, vào `/admin` → **Tài khoản** để cấp mã cho nhân viên và chọn đúng chức danh. Xem [quy trình cấp Admin phụ](PORTAL-ACCESS.md) nếu cần thêm quản trị viên. Quyền bản đồ chỉ mở cửa trong mô phỏng.
2. Vào `/admin/rooms` để tạo phòng có dịch vụ và lập ca. Ví dụ dùng P101 và P102 cùng dịch vụ `general`. Kiểm tra giờ trên thiết bị khi chọn thời điểm. API lưu giờ UTC.
3. Quay lại `/admin` → **Điều hành ngoại trú** → **Ca & nhân sự**. Chọn ca, mã nhân viên, chức danh, khoa và xác nhận bằng PIN quản trị. Có thể xếp nhiều người trên một ca. Một nhân viên chỉ được nhận một phân công tại một thời điểm.
4. Mở hồ sơ trình duyệt riêng cho từng người dùng. Đăng nhập ở `/login/staff`. Nếu phòng chưa có người nhận ca, chọn **Nhận ca**. Trạng thái nhận ca dùng chung cho phòng như UC05. Nhân viên chưa được phân công sẽ thấy màn hình chờ.
5. Dùng **Bàn giao** để thay người trong cùng chức danh và khoa. Người nhận có hiệu lực ngay trong ca đang chạy. Ca tương lai có hiệu lực từ giờ bắt đầu. **Thu hồi** chấm dứt phân công mà không chuyển bệnh nhân. Hàng đợi vẫn gắn với phòng. Khi chuyển ca khác cần lập và phân công ca mới.
6. Theo dõi **Tải phòng**. Cảnh báo xuất hiện khi phòng có từ 10 người chờ hoặc lượt lâu nhất chờ từ 30 phút. Khi tạm dừng nhận lượt, hệ thống giữ hàng đợi cũ và tăng phiên bản phòng. Có thể mở lại sau khi điều phối từng lượt ở quầy.
7. **Báo cáo** hiển thị 1, 7, 30 hoặc 90 ngày theo mốc ngày của backend hiện tại. Chỉ lượt có giờ gọi hợp lệ mới đóng góp vào thời gian chờ. CSV tổng hợp không có tên, điện thoại và triệu chứng.
8. **Nhật ký** hiển thị tối đa 100 sự kiện mới nhất. Tìm theo mã người thao tác hoặc tên thao tác. Phạm vi gồm quản trị tài khoản, phân công, tải, mô hình, xuất CSV chi tiết, các thay đổi nghiệp vụ và những lần từ chối 403 qua bộ kiểm tra quyền. Không lưu nội dung form, PIN hay token. Không phải nhật ký bất biến cho toàn bộ yêu cầu đọc.

## Quyền thao tác trong từng ca

- Chọn chức danh khi tạo tài khoản. Khi xếp ca, danh sách nhân viên chỉ hiện người có chức danh tương ứng và tài khoản cũ chưa có chức danh. Lần phân công đầu tiên cố định chức danh của tài khoản cũ nếu không có ca đang mở hoặc sắp tới khác chức danh.
- Trong **Ca & nhân sự**, chọn ca và chức danh, chọn nhân viên và khoa, rồi bỏ chọn các thao tác không cần thiết trước khi phân công. Ví dụ lễ tân được tiếp nhận nhưng không chuyển phòng. Lễ tân không có tùy chọn khám hay cấp thuốc.
- Chọn **Sửa quyền** ở dòng người đang trực để thay đổi quyền trong ca hiện tại. Xác nhận bằng PIN. Các ca khác giữ nguyên. Quyền xem cần thiết của chức danh vẫn áp dụng trong phạm vi được giao.
- **Bàn giao** mặc định kế thừa những giới hạn cũ. Chỉ có thể bàn giao cho người cùng chức danh, trong cùng khoa và ca. Nếu cần thu hồi toàn bộ quyền đọc và ghi của ca, dùng **Thu hồi**.
- Quyền được kiểm tra trên API trước khi thực hiện thao tác. Ví dụ bỏ quyền gọi số sẽ chặn gọi đích danh, gọi lượt kế tiếp và gọi từ màn hình phòng.

## Chức danh và phạm vi

| Chức danh | Nơi làm việc | Phạm vi |
| --- | --- | --- |
| Tiếp nhận | /reception | Tiếp nhận, QR, lịch hẹn, phân và chuyển phòng trong khoa |
| Điều phối | /reception | Xem tải, gợi ý, phân và chuyển phòng trong khoa |
| Điều dưỡng | /doctor/room | Gọi, ghi nhận vắng và bỏ qua trong phòng được giao |
| Bác sĩ | /doctor và /doctor/room | Lượt được giao đúng phòng và khoa, chỉ định, kế hoạch sau khám, kết thúc khám |
| Kỹ thuật viên | /doctor | Chỉ định tại phòng hoặc kết quả chuyển đến đúng phòng, theo khoa nguồn |
| Dược sĩ | /doctor | Đơn chờ của khoa được giao và đối chiếu cấp thuốc |

Backend kiểm tra lại ở mỗi yêu cầu. Giao diện cập nhật khi quay lại cửa sổ và mỗi 15 giây. Thông tin tải tổng hợp dùng chung cho các cổng nội bộ. Admin cấu hình ca và xem tải tổng hợp. Quyền tại quầy thuộc nhân viên được phân công. Quản trị không được gọi số, khám, chỉ định, trả kết quả hay cấp thuốc bằng vai trò admin.

## Kiểm tra quầy khi nhiều khoa cùng mở

Ví dụ quầy Nội tổng hợp phục vụ khoa `general`. P101 phục vụ Nội tổng hợp, P102 chỉ phục vụ Răng hàm mặt và P103 phục vụ cả hai khoa. Quầy chỉ tải hàng đợi P101 và P103. Trong P103 chỉ hiện các lượt Nội tổng hợp. Kiểm tra phiên đăng nhập sau ít nhất hai lần làm mới. Màn hình tải tổng hợp vẫn có thể hiển thị các phòng của khoa khác, không kèm danh sách bệnh nhân.

## Mô hình dự báo

Bấm **Huấn luyện** để tạo một phiên bản hồi quy dự báo phút chờ từ số đăng ký trong 30 phút trước đó của khoa. Chỉ sử dụng dữ liệu 90 ngày gần nhất với ít nhất 30 lượt được gọi hợp lệ. Dành 20% lượt cuối theo thời gian để kiểm định. Tập học phải có ít nhất 20 lượt đã được gọi trước thời điểm kiểm định. Với khoa có dưới 10 mẫu học, dùng hệ số chung.

Xem MAE, RMSE và MAE của mô hình dự báo trung bình trên cùng tập kiểm định. Kết quả đo bằng phút, thấp hơn là tốt hơn. Chọn một phiên bản để bật, chọn phiên bản cũ để quay lui hoặc tắt dự báo. Màn hình chỉ hiện dự báo cho khoa có đăng ký trong 30 phút gần nhất. Dự báo không thay đổi ưu tiên hay tự chuyển bệnh nhân. Chưa có giám sát sai lệch dữ liệu đầu vào theo thời gian thực.

## Lưu ý khi nâng cấp

- Backend Python tự tạo các bảng mới qua cơ chế `Base.metadata.create_all` hiện có. Các bảng mới gồm `employee_duties`, `operations_audit`, `wait_models`, `wait_selection`, `staff_professions` và `duty_restrictions`. Không tự gán quyền lâm sàng dựa trên quyền 3D hoặc tên bác sĩ.
- Trước khi vận hành, kiểm tra phân công cho các tài khoản staff cũ. Chức danh gắn với tài khoản. Khoa, phòng và quyền thao tác gắn với ca. Mặc định không có ca hợp lệ thì không có quyền thao tác nghiệp vụ.
- `ALLOW_DEMO_STAFF=1` được dùng trong bộ kiểm thử cũ cho tài khoản mẫu chưa từng có phân công. Không có hiệu lực khi chạy production. Để trống khi dùng bình thường.
- Khi `APP_ENV=production`, API xuất CSV chi tiết chỉ nhận mã admin có trong `IDENTIFIED_EXPORT_ADMINS` (phân tách bằng dấu phẩy). Mặc định danh sách trống. Dùng CSV tổng hợp trong tab Báo cáo nếu không có quyền này.
- Mốc tính ngày kế thừa backend là UTC+05:30. Cần thống nhất múi giờ bệnh viện trước khi sử dụng số liệu cho cơ sở ở Việt Nam.
- Chạy kiểm thử từ thư mục backend bằng `python -m pytest tests/test_operations.py -q`. Bộ kiểm thử dùng SQLite riêng. Cần kiểm thử cạnh tranh trên PostgreSQL trước khi đưa vào vận hành thực tế.
