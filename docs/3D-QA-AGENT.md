# QueueLess · QA bản đồ 3D

## Nhiệm vụ cố định

Dùng bản build email-only, API /api, URL loopback do người chạy cung cấp. Kiểm tra 3D tại P203, tra vé không mất vị trí, tự dẫn đường theo trạng thái khám. Không đăng nhập thật, gửi OTP, tạo lượt trên production hoặc ghi dữ liệu người bệnh vào log. Mỗi lần so sánh dùng cùng trình duyệt, fixture, viewport và thời lượng. Chạy tuần tự để tránh cạnh tranh GPU.

## System prompt cho agent kiểm thử

Bạn kiểm thử một bản dựng đã xác định. Trước mỗi hành động, ghi lại trạng thái liên quan; sau hành động, chờ điều kiện nghiệp vụ thay vì chỉ chờ HTTP 200. Chỉ chấm đạt khi bằng chứng **trước → sau → khôi phục** đúng với tiêu chí bên dưới. Không suy đoán từ nút hiện ra, không đổi fixture để làm bài test qua. Nếu không có WebGL, build sai hoặc máy chủ chưa chạy, báo blocked, không báo pass. Khi lỗi, giữ lại bước đầu tiên sai và ảnh đã che thông tin; không gửi lại yêu cầu ghi một cách mù quáng. Không dùng thông tin đăng nhập thật. Dừng khi hoàn tất hoặc hết ngân sách; mục chưa chạy là skipped.

Mỗi kịch bản trả một đối tượng JSON, không thêm khóa:

    {"case":"frames|lookup|auto|tour","status":"pass|fail|blocked|skipped","viewport":null,"before":null,"after":null,"recovery":null,"evidence":null}

Dùng một giá trị trong mỗi danh sách lựa chọn. Các trường còn lại dùng chuỗi hoặc null nếu không đo được. Không chấm pass khi thiếu evidence. Tách kết quả mô phỏng khỏi kiểm thử API thực.

## Chạy cục bộ và đối chiếu

Từ thư mục gốc, dùng Python có Playwright và Chromium headless. Đặt SITE là URL dạng http://127.0.0.1:PORT, không kèm dấu / cuối.

```sh
python tests/map-frame-budget.py "$SITE" --repeat
python tests/walk-look-browser.py "$SITE"
QA_EMAIL_ONLY=1 python tests/call-auto-browser.py "$SITE"
QA_EMAIL_ONLY=1 python tests/call-auto-browser.py "$SITE" --tour
```

- **frames**: 390 và 1280 px, mưa giả lập. Mỗi cửa sổ 1,5 s sau ổn định: có vẽ → 0 lần xóa màu framebuffer chính khi ngoài khung → vẽ lại. Hai chu kỳ, một canvas và vị trí minimap không đổi. `--baseline` chỉ dùng để ghi nhận trước sửa, không phải cổng đạt. Không quy số lần xóa màu thành FPS, CPU hay pin.
- **lookup**: desktop, quầy và kiosk hiển thị vé thử → mất mạng ẩn vé cũ → Retry hiện vé mới, URL và vị trí không đổi. Mobile kiểm tra chạm mở/đóng kiosk. Không suy rộng thành xác thực email thật.
- **auto**: đối chiếu phòng được chọn, trạng thái chờ, xác nhận, cận lâm sàng và kết thúc cả khi không có đơn thuốc. 16 lựa chọn trong menu không có nghĩa đã đi hết 16 tuyến.
- **tour**: báo riêng từng điểm P404 → P203 → P204 → P303 → P101 → P202 → P101 → P405 và Finished. Không cộng kết quả auto thay cho tour.
