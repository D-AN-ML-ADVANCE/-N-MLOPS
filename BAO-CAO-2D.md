# Báo cáo triển khai điều phối khám 2D

Nhánh làm việc `feature/dieu-phoi-2d` bắt đầu từ `origin/tien-feature` tại 76107ce. Thay đổi nằm trong FastAPI và Next.js. Phần Rust, cơ sở dữ liệu triển khai và nhánh main giữ nguyên.

## Chức năng và cách sử dụng

| Người sử dụng | Màn hình | Hành động |
|---|---|---|
| Quản trị | /login/admin → /admin/access | Tạo tài khoản lễ tân, chuyển giữa nhân viên và lễ tân, khóa hoặc mở tài khoản ngoài nhóm admin, xem 30 sự kiện phân quyền mới nhất. Bản thân admin không đổi quyền qua giao diện này. |
| Quản trị | /admin/rooms | Dùng chức năng thiết lập phòng, dịch vụ và ca trực đã có. Đối chiếu mã phòng với vị trí thực, mở ca và check-in trước khi nhận lượt. |
| Người khám | /verify → /register | Sau khi xác thực, giữ tùy chọn nhận phòng qua lễ tân. Hệ thống tạo số chờ phân phòng. Bỏ chọn để dùng luồng theo khoa cũ. |
| Lễ tân | /login/reception → /reception | Dùng tài khoản do quản trị tạo. Chọn lượt đang chờ hoặc tạo lượt tại quầy. Kiểm tra phòng, số chờ và thời gian ước tính rồi xác nhận. Chọn lượt đang chờ tại phòng để chuyển và ghi lý do. |
| Người khám | /journey?visit=… | Theo dõi phòng hiện tại, số người xếp hàng trước, lịch sử và đường đến phòng. Hủy khi còn chờ. |
| Chỉ đường | /clinic-2d?room=p101 | Dùng bản SVG 2D có sẵn. Bản đồ công cộng có số chờ minh họa. Số liệu điều phối theo dịch vụ được lấy từ API trong màn quầy. |

[Quầy](output/playwright/map-real.png) · [Điện thoại](output/playwright/patient-real.png) · [Quản trị](output/playwright/admin-real.png)

## Backend

- `POST /rooms/my-visits` kiểm tra điện thoại trong phiên OTP, chỉ nhận mức ưu tiên thường và dùng khóa riêng cho đăng ký trực tuyến.
- `POST /rooms/my-visits/{id}/cancel` và `POST /rooms/visits/{id}/cancel` kiểm tra quyền và trạng thái. Lượt đã gọi không hủy được qua hai API này. Hủy qua API người khám cũ cũng được chuyển sang xử lý thống nhất cho lượt điều phối.
- `GET /rooms/visits/{id}/journey` thêm waiting_ahead cho người khám đang chờ. Cách đếm theo thứ tự hàng đợi của phòng, không bao gồm người đang khám.
- Tạo lượt tại quầy, phân phòng, chuyển phòng yêu cầu vai trò reception. Quyền đó không cấp quyền thực hiện sự kiện khám hay thao tác quản trị. Tái sử dụng API snapshot, khóa phiên bản phòng, thuật toán gợi ý và lịch sử có sẵn.
- `GET/POST /admin/access`, `PUT /admin/access/{id}` quản lý tài khoản và phiên bản quyền. Hai bảng bổ sung portal_access và access_audit được tạo qua cơ chế create_all khi khởi động. Chuyên trách lễ tân lưu ở portal_access để giữ tương thích ràng buộc users.role. Cần dùng vai trò hiệu lực từ API đăng nhập. Sau thay đổi, phiên cũ bị từ chối ở yêu cầu tiếp theo và luồng snapshot kiểm tra lại trước mỗi khung.

## Phạm vi cần lưu ý

- Không phát triển thêm 3D. Mã và tài nguyên 3D cũ vẫn còn trong repository. Đường dẫn chính và /classic đều mở bản đồ 2D.
- Sơ đồ điều phối nối mã phòng với 48 vị trí có sẵn, chưa kiểm chứng mặt bằng thực tế. Nét đứt bắt đầu từ quầy P203. Liên kết người khám mở chỉ đường từ cổng theo bản đồ hiện có. Phòng ngoài sơ đồ chỉ có trong danh sách, không vẽ tuyến đoán.
- Quầy truy vấn lại mỗi 5 giây, hành trình mỗi 8 giây. Không có định vị trực tiếp hay cơ chế xác nhận người bệnh đã đến phòng.
- Phân quyền theo vai trò nội bộ và điện thoại xác thực. Chưa tách theo nhiều cơ sở hay người phụ thuộc dùng chung điện thoại. Quyền khám của staff/admin cũ và giới hạn theo phòng, ca cần một đợt rà soát riêng. Phần giao diện cũ còn tiếng Anh và Hindi.
- Kiểm thử cục bộ dùng SQLite, tài khoản và dữ liệu giả, lấy OTP từ chế độ phát triển. Chưa kiểm thử PostgreSQL, gửi SMS thực hay triển khai lên máy chủ. Không bật OTP_DEBUG trên môi trường thật.


## Kết quả kiểm tra cục bộ

- 139 bài pytest backend đạt, 288 cảnh báo về API sắp bị loại bỏ trong phụ thuộc. Python 3.14 chạy trong .venv riêng, một số gói mới hơn phiên bản ghim trong requirements. Không sửa tệp phiên bản phụ thuộc của dự án.
- Next.js production build thành công, gồm kiểm tra TypeScript. Có cảnh báo Next.js phát hiện nhiều lockfile. ESLint đạt trên các tệp frontend thay đổi. git diff --check đạt.
- Chromium với ba phiên tách biệt đã kiểm tra tạo tài khoản lễ tân, đăng ký bằng phiên OTP thử nghiệm, phân phòng qua sơ đồ, mở chỉ đường, chuyển phòng, hủy lượt từ điện thoại và thu hồi phiên của lễ tân sau khi khóa. Máy chủ thử nghiệm đã tắt.
- Để chạy ở môi trường phát triển, từ backend dùng môi trường Python đã cài thư viện và chạy uvicorn main:app --host 127.0.0.1 --port 8000. Từ frontend chạy npm run dev ở cổng 3000. Cần cấu hình tài khoản quản trị và cơ sở dữ liệu phát triển. Dùng /admin/access để tạo lễ tân, không có tài khoản lễ tân tạo sẵn. Nếu dùng npm start, cần build lại với NEXT_PUBLIC_API_URL của môi trường đích vì bản kiểm thử dùng cổng 8134.
