# Xác minh điện thoại và tra cứu số thứ tự

## Shaping — chọn hướng

Ảnh 497 × 626 cho thấy người dùng phải nhập số +84, thấy số lặp lại và không thể gửi. `backend/main.py` dùng 10 chữ số nội địa, không có trường quốc gia. Đổi ngôn ngữ hay múi giờ không thay đổi khả năng gửi mã. Bỏ +84 hoặc chuyển số Việt Nam thành 10 chữ số Ấn Độ đều không giải quyết nhu cầu.

Quyết định: hỏi mã quốc gia trước. Với đầu số chưa hỗ trợ, không thu số, không khóa người dùng ở nút mờ; mở quầy tiếp đón P203 trên bản đồ mẫu hoặc cho chọn số Ấn Độ khác. Xem bản đồ không tạo lượt khám. Chỉ mở OTP quốc tế sau khi backend có định danh quốc tế, dịch vụ gửi và kiểm thử xuyên suốt.

## Main Flow — tiêu chí nghiệm thu

1. `/verify` và `/check-token` dùng chung lựa chọn quốc gia. Đổi mã xóa dữ liệu cũ, không thay đổi vùng toàn ứng dụng. Nhận biết +84 khi dán; không đoán quốc gia từ +1.
2. Với +91, nhập 10 chữ số → gửi một lần → che số trừ 4 số cuối → nhập hoặc dán 6 chữ số → tiếp tục đúng khoa. Đổi số phải trả focus về ô số. Gửi lại xóa mã cũ, tính thời gian chờ theo đồng hồ.
3. Phản hồi thiếu dữ liệu hoặc sai người nhận không được tạo phiên. Lỗi mạng có đường thử lại. Quay về trang chủ trong khi chờ không bị điều hướng ngược.

## Engineering — kiểm tra và rút kinh nghiệm

- `node --experimental-strip-types tests/portal-locales.mjs`: mã gọi, định dạng, biến trong bản dịch.
- `python tests/verify-browser.py PORT`: chạy với Playwright Chromium và frontend tại `127.0.0.1:PORT`. Chặn yêu cầu ngoài, giả lập API OTP, không gửi SMS. Khi đổi hợp đồng API, cập nhật cả mẫu phản hồi thành công và các phản hồi sai.
- Kiểm tra thủ công ở 320, 497 và 1280 px: nút chính trong màn hình, mở đúng P203, không tràn ngang. Kiểm tra lại luồng đăng ký và tra cứu với cơ sở dữ liệu thử riêng.

Bản đầu không đạt 11/15 ca trình duyệt. Bài học: kiểm tra trạng thái trước khi nhập dữ liệu, không chỉ thử nút gửi. Bổ sung hồi quy cho gửi lại và phản hồi đúng định dạng nhưng khác người nhận.
