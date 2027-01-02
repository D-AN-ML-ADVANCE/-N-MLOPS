# Điều hành ngoại trú — tham chiếu PR #11 (8caa723)

> Đây là tài liệu của bản PR #11, không phải chính sách V2 đang tích hợp. Xem [hướng dẫn chuyển phiên bản](ICT-CUTOVER.md) và [phân quyền V2](OPERATIONS-V2.md) trước khi sử dụng.

## Dùng thử với dữ liệu giả lập

1. Đăng nhập quản trị, vào `/admin` → **Tài khoản** để cấp mã cho nhân viên và chọn đúng chức danh. Xem [quy trình cấp Admin phụ](PORTAL-ACCESS.md) nếu cần thêm quản trị viên. Quyền bản đồ chỉ mở cửa trong mô phỏng.
2. Vào `/admin/rooms` để tạo phòng có dịch vụ và lập ca. Ví dụ dùng P101 và P102 cùng dịch vụ `general`. Kiểm tra giờ trên thiết bị khi chọn thời điểm. API lưu giờ UTC.
3. Quay lại `/admin` → **Điều hành ngoại trú** → **Ca & nhân sự**. Chọn ca, mã nhân viên, chức danh, khoa và xác nhận bằng PIN quản trị. Có thể xếp nhiều người trên một ca. Một nhân viên chỉ được nhận một phân công tại một thời điểm.
4. Mở hồ sơ trình duyệt riêng cho từng người dùng. Đăng nhập ở `/login/staff`. Từng nhân viên phải chọn **Nhận ca** bằng tài khoản cá nhân. Quản trị không nhận thay. Bác sĩ và điều dưỡng xem số lượt chờ, đã gọi, đang khám và chỉ định chờ của khoa tại phòng trước khi xác nhận. Hệ thống lưu số liệu lúc xác nhận. Nhân viên chưa được phân công sẽ thấy màn hình chờ.
5. Dùng **Bàn giao** để thay người trong cùng chức danh và khoa. Quyền người bàn giao kết thúc ngay. Người thay thế cần tự nhận ca. Sửa quyền cho cùng người trong cùng phân công giữ lại thời điểm nhận ca. Ca tương lai có hiệu lực từ giờ bắt đầu. **Thu hồi** chấm dứt phân công mà không chuyển bệnh nhân. Hàng đợi vẫn gắn với phòng. Khi chuyển ca khác cần lập và phân công ca mới. Dùng **Hủy ca sắp tới** để hủy lịch chưa bắt đầu cùng mọi phân công trong ca. Nếu có người vừa cập nhật phòng, tải lại dữ liệu trước khi xác nhận.
6. Theo dõi **Tải phòng**. Cảnh báo xuất hiện khi phòng có từ 10 người chờ hoặc lượt lâu nhất chờ từ 30 phút. Cảnh báo thêm khi thiếu bác sĩ đã nhận ca có quyền khám và hoàn tất theo từng khoa, khi còn người chờ trong 15 phút cuối ca hoặc ngoài ca. Tải phòng tính lượt chờ trong ngày, độc lập với kỳ báo cáo. Chọn lý do can thiệp để lưu vào nhật ký. Khi tạm dừng nhận lượt, hệ thống giữ hàng đợi cũ và tăng phiên bản phòng. Có thể mở lại sau khi điều phối từng lượt ở quầy.
7. **Báo cáo** hiển thị 1, 7, 30 hoặc 90 ngày theo mốc ngày của backend hiện tại. Chỉ lượt có giờ gọi hợp lệ mới đóng góp vào thời gian chờ. CSV tổng hợp không có tên, điện thoại và triệu chứng.
8. **Nhật ký** thống kê tổng sự kiện và số lần bị từ chối trong kỳ đã chọn tại Báo cáo. Ô tìm kiếm áp dụng cho tối đa 100 sự kiện mới nhất trong kỳ. Tìm theo mã người thao tác hoặc tên thao tác. Phạm vi gồm quản trị tài khoản, phân công, tải, mô hình, xuất CSV chi tiết, các thay đổi nghiệp vụ và những lần từ chối 403 qua bộ kiểm tra quyền. Không lưu nội dung form, PIN hay token. Không phải nhật ký bất biến cho toàn bộ yêu cầu đọc.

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

Backend kiểm tra lại ở mỗi yêu cầu. Khi đang trực, giao diện kiểm tra lại phân công sau mỗi giây và khi trở lại cửa sổ. Khi chuyển tab, màn hình ẩn nội dung cho đến khi kiểm tra lại thành công. Mất quyền sẽ đóng không gian làm việc. Quầy chỉ hiện biểu mẫu cấp số nếu là lễ tân có quyền tiếp nhận. Bàn khám lấy tên và phòng từ phân công. Nút đổi trạng thái của bác sĩ mẫu không áp dụng cho nhân viên trực theo ca. Thông tin tải tổng hợp dùng chung cho các cổng nội bộ. Admin cấu hình ca và xem tải tổng hợp. Quyền tại quầy thuộc nhân viên được phân công. Quản trị không được gọi số, khám, chỉ định, trả kết quả hay cấp thuốc bằng vai trò admin.

## Kiểm tra quầy khi nhiều khoa cùng mở

Ví dụ quầy Nội tổng hợp phục vụ khoa `general`. P101 phục vụ Nội tổng hợp, P102 chỉ phục vụ Răng hàm mặt và P103 phục vụ cả hai khoa. Quầy chỉ tải hàng đợi P101 và P103. Trong P103 chỉ hiện các lượt Nội tổng hợp. Kiểm tra phiên đăng nhập sau ít nhất hai lần làm mới. Màn hình tải tổng hợp vẫn có thể hiển thị các phòng của khoa khác, không kèm danh sách bệnh nhân.

## Mô hình dự báo

Bấm **Huấn luyện** để tạo một phiên bản hồi quy dự báo phút chờ từ số đăng ký trong 30 phút trước đó của khoa. Chỉ sử dụng dữ liệu 90 ngày gần nhất với ít nhất 30 lượt được gọi hợp lệ. Dành 20% lượt cuối theo thời gian để kiểm định. Tập học phải có ít nhất 20 lượt đã được gọi trước thời điểm kiểm định. Với khoa có dưới 10 mẫu học, dùng hệ số chung.

Xem MAE, RMSE và MAE của mô hình dự báo trung bình trên cùng tập kiểm định. Kết quả đo bằng phút, thấp hơn là tốt hơn. Chọn một phiên bản để bật, chọn phiên bản cũ để quay lui hoặc tắt dự báo. Tab quản trị hiện dự báo cho khoa có đăng ký trong 30 phút gần nhất. Digital Twin hiển thị dự báo cho dịch vụ được chọn kèm phiên bản và chỉ báo khi dùng mô hình chung. Khi tắt mô hình, dự báo biến mất sau lần cập nhật tiếp theo. Dự báo không thay đổi ưu tiên hay tự chuyển bệnh nhân. Chưa có giám sát sai lệch dữ liệu đầu vào theo thời gian thực.

Mỗi lần tải bảng quản trị, hệ thống tính lại MAE cho các lượt đăng ký sau huấn luyện trong tối đa 7 ngày gần nhất có giờ gọi hợp lệ. Cảnh báo khi có ít nhất 20 mẫu và MAE lớn hơn 1,25 lần MAE kiểm định cộng 1 phút. Đây là ngưỡng thử nghiệm. Phép đo hồi cứu có thể thiên lệch do các lượt vẫn đang chờ chưa có kết quả. Quản trị quyết định có đổi phiên bản hay không.

## Lưu ý khi nâng cấp

- Backend Python tự tạo các bảng mới qua cơ chế `Base.metadata.create_all` hiện có. Các bảng mới gồm `employee_duties`, `operations_audit`, `wait_models`, `wait_selection`, `staff_professions`, `duty_restrictions` và `duty_receipts`. Sau nâng cấp, người đang trực phải xác nhận lại vì dữ liệu cũ chỉ ghi nhận theo phòng. Không tự gán quyền lâm sàng dựa trên quyền 3D hoặc tên bác sĩ.
- Trước khi vận hành, kiểm tra phân công cho các tài khoản staff cũ. Chức danh gắn với tài khoản. Khoa, phòng và quyền thao tác gắn với ca. Mặc định không có ca hợp lệ thì không có quyền thao tác nghiệp vụ.
- `ALLOW_DEMO_STAFF=1` được dùng trong bộ kiểm thử cũ cho tài khoản mẫu chưa từng có phân công. Không có hiệu lực khi chạy production. Để trống khi dùng bình thường.
- Khi `APP_ENV=production`, API xuất CSV chi tiết chỉ nhận mã admin có trong `IDENTIFIED_EXPORT_ADMINS` (phân tách bằng dấu phẩy). Mặc định danh sách trống. Dùng CSV tổng hợp trong tab Báo cáo nếu không có quyền này.
- Giờ bệnh viện là giờ Việt Nam (UTC+7). Nhập giờ ca theo giờ Việt Nam. Mốc 00:00 tương ứng 17:00 UTC ngày trước. Thời điểm lưu trong cơ sở dữ liệu vẫn theo UTC. Cột thời gian trong CSV chi tiết đổi từ `registered_at_ist` thành `registered_at_ict`.
- Không tự đổi số thứ tự lịch sử. Trước khi nâng cấp dữ liệu cũ, đối chiếu các lượt 00:00–01:29 giờ Việt Nam với ngày cấp số cũ, đặc biệt khi có số trùng trong một khoa. Xác nhận lại giờ của các lịch hẹn cũ nếu trước đó dùng UTC+05:30.
- Khi tab quản trị mở, phần ca và tải phòng gọi `GET /operations/live` mỗi 2 giây. Báo cáo, nhật ký và đánh giá ML được làm mới qua `GET /operations/board` mỗi 30 giây. Chu kỳ này chưa bao gồm thời gian mạng và xử lý.
- Chạy kiểm thử từ thư mục backend bằng `python -m pytest tests/test_operations.py -q`. Bộ kiểm thử dùng SQLite riêng. Cần kiểm thử cạnh tranh trên PostgreSQL trước khi đưa vào vận hành thực tế.
