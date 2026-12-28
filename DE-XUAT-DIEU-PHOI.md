# QueueLess · Từ bản đồ chỉ đường đến bàn điều phối khám

## Phạm vi đánh giá

Đọc mã trên máy ngày 27/12/2026. Thư mục hiện hành ở main ef01731, khác cả origin/main 67a6a42. Bản đánh giá chức năng nâng cao dựa trên origin/tien-feature 76107ce qua git show, không đổi nhánh, không xác nhận bản nào đang chạy trên máy chủ. origin/develop b08a54f cũng có quầy và twin. Nhánh origin/codex/moc-4-digital-twin 0f2214a dùng vai trò reception và room cùng API /twin riêng. Không ghép hai bộ API một cách tự động.

Mở [demo cục bộ](demo-dieu-phoi.html) bằng trình duyệt. [Ảnh máy tính](output/playwright/dieu-phoi.png) và [ảnh điện thoại](output/playwright/mobile.png). Sáu phòng giả định, mã phòng và vị trí chỉ dùng minh họa. Dữ liệu lưu trong bộ nhớ một tab. Bộ chọn vai trò dùng để trình diễn, không xác thực người dùng.

## Hiện trạng qua mã nguồn

| Phần | Đã có | Việc cần xác minh hoặc bổ sung |
|---|---|---|
| Người khám | main có /verify, /register, /opds, /check-token, /queue/[id], OTP theo điện thoại, đăng ký theo khoa, xem và hủy lượt. Nhánh tính năng có /journey, API QR và các bước dịch vụ | Liên kết tài khoản với đúng hồ sơ và lượt. Tách người phụ thuộc nếu dùng chung điện thoại. Một màn hình hiển thị bước hiện tại, đích tiếp theo và đường đi |
| Lễ tân | frontend/app/reception/page.tsx trên nhánh tính năng có tiếp nhận, phân, hủy, chuyển và gợi ý chuyển. /reception/twin hiển thị thẻ phòng theo dịch vụ qua SSE, dự phòng truy vấn mỗi 5 giây | Đặt hàng chờ, đề xuất và mặt bằng cùng màn hình. Cho biết số liệu cập nhật lúc nào và vì sao phòng bị loại |
| Phòng khám | /doctor/room và backend/rooms_api.py có sự kiện gọi, khám, kết thúc, bỏ qua, vắng, hủy. Có tạo và hoàn thành bước cận lâm sàng | Tách quyền theo nghiệp vụ và ca, đặc biệt thao tác chuyên môn. Kiểm tra lại lượt đang gắn với phòng tại thời điểm ghi |
| Điều hành | /hospital quản lý khoa, bác sĩ, lịch. /admin có thống kê, tải khoa, xuất CSV. Nhánh tính năng có /admin/rooms và ma trận theo phòng | Tách quyền cấu hình, quản lý tài khoản, xuất dữ liệu và thao tác khám |
| Mặt bằng | /clinic-2d/classic dùng Clinic2DClient.tsx và frontend/lib/clinic2d-data.ts với 48 mục, lọc, tìm, thu phóng, tuyến A–B. /clinic-2d mặc định mở Clinic3DClient | Số chờ 2D là mô phỏng. Chưa thấy lớp ghép dữ liệu /rooms/live vào giao diện 2D này. 48 mục gồm cả khu phụ trợ, không thể suy ra có 48 phòng nhận khám |
| Dữ liệu vận hành | backend/models/room_twin.py và backend/rooms_api.py có phòng, ca, dịch vụ, phân công, phiên bản, sự kiện, tín hiệu, snapshot, gợi ý và stream | Phân công cho biết điểm đến dự kiến. Tín hiệu phòng không chứng minh người khám đã đến. Nếu cần xác nhận đến, bổ sung quét QR hoặc nút xác nhận tại phòng |

## Giao diện và quy trình đề xuất

1. Người khám xác thực, chọn gói hoặc dịch vụ, lấy số. Tại quầy, tra cứu lượt đã tạo trước khi tạo lượt mới. Xác nhận bằng QR hoặc mã tiếp nhận, hiển thị tối thiểu thông tin nhận dạng cần đối chiếu.
2. Lễ tân chọn lượt. Bản đồ làm nổi các phòng phù hợp, có chú thích bằng chữ cho ngưng nhận, dữ liệu cũ và chưa có ca. Hiện số chờ, phút dự kiến, đường đi và lý do gợi ý. Khi chuyển phòng, hiển thị chênh lệch thời gian và tác động tới vị trí xếp hàng trước khi xác nhận.
3. Điện thoại chỉ hiện lượt cá nhân, chỉ dẫn bằng chữ song song với đường trên bản đồ, số người phía trước, nút yêu cầu trợ giúp và thông báo đổi phòng. Màn công cộng chỉ hiển thị mã gọi và phòng.
4. Nhân viên xác nhận đã đến, gọi số, bắt đầu, hoàn tất hoặc ghi nhận vắng. Lượt vắng đi vào danh sách xử lý tại quầy, không tự động đổi phòng. Ngưng nhận lượt mới vẫn cho phép xử lý người đã xếp hàng.
5. Với gói khám nhiều bước, quản lý một lượt chính và các bước có điều kiện trước sau. Chỉ chọn trong các bước đã được phép thực hiện. Ví dụ minh họa có hai bước độc lập, khi một phòng ngưng nhận thì đề xuất bước còn lại. Người có thẩm quyền chuyên môn cấu hình điều kiện, hệ thống không tự thêm chỉ định. Kết thúc khi các bước bắt buộc hoàn thành hoặc được xử lý ngoại lệ có ghi nhận.

## Ma trận quyền đích

| Vai trò | Phạm vi đọc | Được thay đổi | Giới hạn |
|---|---|---|---|
| Người khám | Lượt thuộc hồ sơ của mình | Đăng ký, hủy khi còn đủ điều kiện | Không tra cứu lượt khác bằng mã lượt đơn thuần |
| Lễ tân | Hàng đợi và thông tin tiếp nhận cần thiết tại cơ sở, ca được giao | Tiếp nhận, phân, chuyển khi còn chờ, ghi lý do, hỗ trợ lượt vắng | Không cập nhật kết quả, hoàn tất khám hoặc cấp tài khoản |
| Nhân viên phòng | Hàng và lượt đang gắn với phòng, ca đã được phân công | Gọi, xác nhận đến, vắng, trạng thái phòng. Khám hoặc chỉ định cần quyền chuyên môn riêng | Không đổi phòng tùy ý, không xử lý phòng khác |
| Quản lý cơ sở | Tải tổng hợp, phòng, lịch trong cơ sở | Phòng, dịch vụ, lịch ca, phân công, ngưng nhận | Không mặc nhiên xem hồ sơ hay ghi kết quả |
| Quản trị hệ thống | Tài khoản, chính sách, nhật ký tối thiểu | Cấp, thu hồi quyền và khóa phiên | Không tự thừa hưởng quyền khám, tiếp nhận hay xuất hồ sơ |

### Cách triển khai phía máy chủ

- Hiện frontend/lib/auth.ts và backend/auth.py ở 76107ce chỉ có admin, hospital, staff cho cổng nội bộ. STAFF trong rooms_api.py bao gồm cả staff và admin. Quầy và phòng đều chấp nhận hai vai trò này. _require_room_scope ở dòng 2097 chỉ dùng cho signal, cho qua khi chưa có phân công. permission-matrix hỗ trợ hiển thị. Phải kiểm tra quyền riêng cho từng yêu cầu.
- Dùng hàm chung kiểm tra tài khoản còn hoạt động, quyền hành động, cơ sở, phòng, ca và quan hệ với lượt. Lấy thông tin từ dữ liệu máy chủ. Từ chối nếu thiếu phân công bắt buộc. Kiểm tra cả API /patients cũ, /rooms, dữ liệu QR, chức năng xuất, truy vấn danh sách và luồng SSE. Khóa tài khoản cần vô hiệu hóa phiên và kết thúc quyền đọc luồng đang mở.
- Tách staff hiện có qua bảng phân công, duyệt từng tài khoản trước khi bật quyền mới. Giữ hospital cho quản lý cơ sở. Thêm reception, giới hạn staff theo phòng và chức trách. Không tự cấp cả hai quyền cho tài khoản cũ. Frontend nhận danh sách hành động được phép để dựng menu. Bỏ bộ chuyển vai trò của mock khi tích hợp.
- Ghi nhật ký gồm người thực hiện, thời điểm, hành động, mã lượt, phòng trước/sau, lý do, kết quả. Hạn chế thông tin cá nhân trong nhật ký. Xem lại PIN khởi tạo và chế độ trả OTP thử nghiệm trong backend/main.py của main trước khi triển khai.

## Thứ tự tích hợp

1. Chọn nhánh tính năng làm cơ sở thử nghiệm sau khi so sánh với nhánh phát hành. Viết test quyền trước, bổ sung kiểm tra quyền máy chủ, sau đó điều chỉnh màn đăng nhập và menu.
2. Tách bản đồ SVG dùng chung. Tạo bảng nối cơ sở, tầng, mã hình trên sơ đồ và room_id. Đối soát mã với dịch vụ thực tế, không nối chỉ vì cùng chuỗi P101. Phòng chưa nối hiển thị “Chưa liên kết” và không cho phân. Dùng /rooms/live cho số liệu tổng hợp nội bộ, /rooms/snapshot?service=... cho gợi ý và /rooms/stream theo dịch vụ. Không công khai các API nội bộ cho người khám.
3. Giữ thuật toán hiện có để chọn phòng hoạt động, đúng dịch vụ, có ca đã check-in, đang nhận. Xếp theo thời gian chờ ước tính, số chờ, lần phân gần nhất. Bổ sung kiểm tra tín hiệu còn mới. Tách dữ liệu mất kết nối khỏi phòng không có người chờ. Khi mất đồng bộ, khóa ghi, tải lại snapshot và yêu cầu xác nhận lại.
4. Với /rooms/assignments gửi expected_room_version và idempotency_key. Với /rooms/assignments/transfer gửi cả expected_from_version, expected_to_version, lý do và khóa chống gửi trùng. Khi nhận 409 tải lại hai phòng, không tự chuyển sang phòng khác. Chỉ báo cho người khám sau khi giao dịch thành công.
5. Thử tại một khu trước khi mở rộng ra cả bản đồ. Theo dõi thời gian từ tiếp nhận đến gọi số, tỷ lệ chuyển, tỷ lệ vắng, sai số dự báo chờ và số phòng có tín hiệu cũ. Chỉ cân nhắc mô hình dự báo khi có dữ liệu so sánh với cách tính hiện tại.

## Tiêu chí nghiệm thu khi kết nối thật

- Hai quầy cùng phân một lượt chỉ tạo một phân công hiệu lực. Bấm lại sau lỗi mạng không tạo lượt thứ hai.
- Người khám khác, nhân viên ngoài ca, chưa được giao phòng, khác cơ sở hoặc đã khóa đều bị từ chối khi gọi API trực tiếp. Lễ tân không hoàn tất khám, admin thuần không gọi số.
- Khi phòng ngưng nhận hoặc bắt đầu khám giữa lúc mở hộp xác nhận và lúc gửi, máy chủ từ chối thao tác không còn hợp lệ. Không mất vị trí ở phòng cũ nếu chuyển thất bại.
- Kiểm tra bản đồ bằng dữ liệu thật từng phòng, đối chiếu quầy, phòng và điện thoại sau chuyển. Thử mất mạng, kết nối lại, đổi ca, hủy, vắng và hoàn tất gói nhiều bước.

Bản HTML chỉ kiểm chứng tương tác một tab. Demo dùng ước tính đơn giản, ngưỡng cảnh báo 20 phút minh họa, một tài khoản phòng P101 và một người khám A024. Chưa chạy API, cơ sở dữ liệu, nhiều phiên, QR hay SSE thật.
