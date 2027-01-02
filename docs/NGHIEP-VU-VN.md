# Ngoại trú Việt Nam: từ chỉ định đến chỉ đường

## Đối chiếu quy trình

- [BV Đại học Y Dược TP.HCM](https://bvdaihoc.com.vn/thu-vien-suc-khoe/di-kham-tai-benh-vien-dai-hoc-y-duoc-tp-ho-chi-minh-nguoi-benh-can-chuan-bi-gi-p-3874): đối chiếu lịch, chuẩn bị hồ sơ cũ, chỉ đi cận lâm sàng nếu được chỉ định, quay lại bác sĩ xem kết quả.
- [Trung tâm Tiêu hóa – Gan mật, BV Bạch Mai](https://tieuhoaganmat.bachmai.gov.vn/quy-trinh-kham-chua-benh-ngoai-tru-tt-tieu-hoa-gan-mat/): nơi tiếp nhận và thu phí khác nhau theo diện khám; phải đủ kết quả trước khi quay lại kết luận.
- [BV TWQĐ 108](https://www.benhvien108.vn/quy-trinh-kham-danh-cho-doi-tuong-bao-hiem.htm): luồng bảo hiểm có thủ tục tài chính riêng. Không suy ra một quầy hoặc thứ tự thanh toán cho mọi bệnh viện.

## Quyết định triển khai UC06B và UC07

Mã phòng dưới đây thuộc bản đồ QueueLess, không phải số phòng của các bệnh viện trên. 16 tuyến tham quan chỉ minh họa, không tạo chỉ định.

1. Chọn đúng vé, kể cả khi dùng số của gia đình. Bản đồ tiếng Việt → **Thủ tục cho lượt này**. Hình thức khám và lý do đến chỉ thay đổi gợi ý trên thiết bị, không xác minh quyền lợi hay đổi thứ tự. Đổi vé xóa lựa chọn. Nếu trẻ dưới 18 tuổi, nhắc người đi cùng đối chiếu giấy tờ.
2. Gợi ý hồ sơ nếu đã có: Nội tổng hợp — thuốc đang dùng; Tim mạch — điện tâm đồ hoặc siêu âm tim; Tiêu hóa — phiếu nội soi; Răng hàm mặt — phim răng; Chấn thương chỉnh hình — phim và hồ sơ cũ; Thần kinh — diễn tiến và kết quả cũ. Đây không phải yêu cầu thực hiện kỹ thuật mới.
3. Staff ở /doctor xác nhận đúng lượt đang khám. Không có chỉ định thì không tạo chuỗi. Nếu có, chọn 1–3 phòng khác nhau theo phiếu. Ví dụ P202 → P304 → P205 là dữ liệu thử, không phải phác đồ. Mỗi lần chỉ mở một điểm đến. Phòng sau chỉ để xem trước. Không dùng đồng thời bước tại phòng UC06A cho cùng chỉ định.
4. Từng phòng đối chiếu người và kết quả ngoài hệ thống, xác nhận đúng ID bước. Chuyển tiếp giữ lượt ở ngoài hàng khám. Phòng kế bị đánh dấu ngừng hoạt động: từ chối chuyển, kiểm tra lại với điều phối, không tự bỏ qua. Xác nhận bước cuối mới đưa về hàng khoa gốc, giữ số nhưng không hứa cùng phòng hay cùng bác sĩ. Chuyển chuyên khoa là nghiệp vụ riêng.
5. P405 chỉ khi có đơn chờ cấp. Ngày tái khám đề nghị không phải suất đã đặt. Múi giờ lịch hiện theo cấu hình cũ IST, chưa phải giờ Việt Nam.

## Giới hạn và kiểm thử

Không kết nối HIS/LIS, BHYT hoặc thu tiền. Không tự phân quyền theo chuyên môn từng bác sĩ; quyền staff dùng chung. Phòng không bị đóng trong dữ liệu không chứng minh có người trực. Chưa hỗ trợ hai chỉ định song song, lặp phòng trong cùng chuỗi hay nhập viện tự động.

- backend/tests/test_care.py: kiểm tra quyền, dữ liệu cũ, tính hợp lệ và tuần tự.
- tests/intake-browser.py: hai thành viên, kiểm tra QR, chuỗi ba phòng và chuyển khoa với API thử nghiệm.
- tests/call-auto-browser.py: đối chiếu 16 tuyến mẫu và tự dẫn với dữ liệu mô phỏng.
