# Xác minh số điện thoại và tra cứu lượt khám

## Hợp đồng giữa giao diện và API

- Dùng chung bộ chọn 18 vùng tại xác minh, tra cứu và tiếp đón. Chọn Việt Nam cho số nội địa hoặc dán +84. Không đổi cấu hình vùng toàn ứng dụng. US/CA dùng chung +1, cần tự chọn nếu vùng hiện tại khác.
- Giao diện chuyển số di động Việt Nam 09xx xxx xxx thành +849xx xxx xxx. Backend nhận chuỗi chuẩn có dấu +, riêng số Ấn Độ duy trì khóa 10 chữ số để giữ lịch sử. Không suy đoán quốc gia của bản ghi cũ.
- Backend chuẩn hóa trước khi giới hạn gửi, cấp phiên, đăng ký, tra cứu và nhận bệnh. Phòng khám vẫn kiểm tra phiên đúng số, tránh trùng lượt. Bản đồ P203 là hướng dẫn, không tạo lượt.
- GET /auth/otp-options không nhận số điện thoại. Nếu backend không phản hồi hoặc không cấu hình mã vùng, màn hình xác minh hiển thị Thử lại và lối đến P203 thay vì yêu cầu nhập số. Endpoint chỉ phản ánh cấu hình, không chứng minh SMS đã đến máy.
- Mã có hạn 5 phút, chờ 30 giây giữa các lần gửi. Chỉ nhận phản hồi có delivery=sms hoặc debug cục bộ có mã hợp lệ. Được cổng SMS tiếp nhận không đồng nghĩa điện thoại đã nhận tin. Lỗi SMS trả 503, không cho dùng mã chưa gửi.

## Chọn kênh trên trang xác minh

Đặt OTP_DEBUG=false. Cấu hình độc lập từng kênh tại backend (xem backend/.env.example). OTP_SMS_PREFIXES là danh sách cho phép chung, ví dụ +84,+91. Không tự chuyển kênh, không gửi nhiều lần hay đồng thời. Kiểm tra GET /auth/otp-options trước khi thử nghiệm. Phản hồi chỉ chứa khả năng đã cấu hình, không xác nhận hạn mức hoặc tình trạng chuyển phát.

- **Firebase Authentication (SMS):** bật Phone và vùng SMS trong Firebase, thêm queueless-3pi.pages.dev vào Authorized domains, cấu hình giới hạn gửi và hạn chế API key web cho đúng miền. Đặt FIREBASE_PROJECT_ID, FIREBASE_WEB_API_KEY và FIREBASE_WEB_APP_ID theo ứng dụng Web. Chỉ ba giá trị công khai này và authDomain được frontend dùng. Mount JSON tài khoản dịch vụ có quyền đọc người dùng của đúng dự án vào tệp bí mật; GOOGLE_APPLICATION_CREDENTIALS là đường dẫn tuyệt đối đến tệp. Không dùng emulator hoặc số thử trên production. Web dùng reCAPTCHA, chỉ giữ phiên Firebase trong bộ nhớ. POST /auth/firebase kiểm tra token Admin, trạng thái thu hồi, đăng nhập bằng điện thoại trong 5 phút, số trùng khớp và chống dùng lại bằng bảng firebase_phone_proofs. Máy chủ cần tạo được bảng này khi khởi động. Hạn mức tại Firebase vẫn cần thiết vì trình duyệt yêu cầu SMS trực tiếp.
- **WhatsApp Cloud API:** dùng số doanh nghiệp và mẫu Authentication có nút Copy Code được Meta duyệt, hạn 5 phút. Đặt WHATSAPP_PHONE_NUMBER_ID (ID, không phải số điện thoại), WHATSAPP_ACCESS_TOKEN, WHATSAPP_OTP_TEMPLATE, WHATSAPP_TEMPLATE_LANGUAGE và WHATSAPP_GRAPH_VERSION. Trên /verify chọn WhatsApp rồi yêu cầu mã; API /auth/request-otp nhận channel=whatsapp. Mã tới ứng dụng WhatsApp, không phải SMS. /auth/verify-otp xác minh cùng phiên với hạn mức chung của SMS.
- **Resend:** xác minh tên miền, dùng RESEND_API_KEY chỉ có quyền gửi và RESEND_FROM thuộc miền đã xác minh. Sau khi bệnh nhân đăng nhập, mở phần xác minh email dưới thông tin lượt khám. /auth/email/request và /auth/email/verify chỉ chấp nhận phiên bệnh nhân, không cấp token hoặc gửi thông tin khám. Xác nhận email chỉ hiển thị trong màn hình hiện tại; không liên kết email vĩnh viễn hay đăng ký nhận thông báo. Không ghi email vào hồ sơ.

## Triển khai và kiểm tra

1. Triển khai đúng commit nhánh tien-feature trên dịch vụ Render Python, root backend, giữ một worker vì OTP lưu trong bộ nhớ tiến trình. Không dùng OTP_DEBUG trên production. Cấu hình FRONTEND_ORIGINS chứa https://queueless-3pi.pages.dev và giữ nguyên DB, khóa phiên và mã nhân viên hiện tại.
2. Đặt TWILIO_ACCOUNT_SID và TWILIO_AUTH_TOKEN trong kho bí mật của backend. Tạo Verify Service riêng cho QueueLess, chọn mã 6 chữ số và đặt TWILIO_VERIFY_SERVICE_SID (VA…). Kiểm tra Geo Permissions và cấu hình OTP_SMS_PREFIXES theo danh sách được phép, ví dụ +84,+91. Để trống danh sách nếu chưa sẵn sàng trả phí. Không đặt các giá trị bí mật ở Pages hoặc gửi qua chat.
3. Kiểm tra /health và thử nhận tin với số được chủ số đồng ý. Kiểm tra không lộ dev_code, mã chỉ dùng một lần, vào đúng khoa và tra cứu lại đúng lượt. Không dùng dữ liệu bệnh nhân thật trong thử nghiệm.
4. Với Verify, SDK yêu cầu Twilio tạo mã, chỉ lưu mã định danh phiên VE… ở server. Mã phải được dịch vụ xác nhận đúng phiên, đúng số, đúng tài khoản và kênh SMS. QueueLess giới hạn 5 phút từ lần yêu cầu hiện tại; thời hạn nội bộ nhà cung cấp có thể khác. Không dùng đồng thời hai luồng. Chỉ khi TWILIO_VERIFY_SERVICE_SID trống mới dùng luồng cũ TWILIO_MESSAGING_SERVICE_SID (MG…). Lỗi Verify không kích hoạt gửi lần hai.
5. phonenumberslite kiểm tra định dạng, loại số và mã quốc tế trước khi gửi thật, không thay thế bước xác minh OTP. Khi OTP_DEBUG=true (chỉ máy phát triển), không dùng nhà cung cấp hoặc kiểm tra đầu số thật.
6. API chỉ công bố đầu số có trong cả OTP_SMS_PREFIXES và danh sách vùng của ứng dụng. Lỗi dịch vụ Verify (429/503) khi kiểm tra mã không tính vào 5 lần nhập sai. Sau 3 lỗi dịch vụ trong một phiên, yêu cầu mã mới khi hết thời gian chờ. Giới hạn IP vẫn áp dụng.
7. Kiểm thử cục bộ: python -m pytest backend/tests; node --experimental-strip-types tests/portal-locales.mjs; python tests/verify-browser.py PORT (Playwright Chromium, giả lập API). Không cần SMS thật.
