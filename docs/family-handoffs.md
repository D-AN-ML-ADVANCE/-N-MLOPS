# Vé gia đình và bàn giao trong ngày

> Xem [đặc tả hiện hành UC01–UC13, HĐ01–HĐ11](USE-CASES.md) và [bản Word](USE-CASES.docx).


## Phạm vi

- Số điện thoại là kênh liên lạc, không phải định danh duy nhất của một người. Một phiên OTP có quyền xem và quản lý **tất cả** các lượt gắn với số đó. Chỉ dùng số chung khi được phép. Không có phân quyền riêng giữa các thành viên. Không dùng cho các hồ sơ cần bảo mật độc lập.
- Sau vé đầu, chọn **Đăng ký cho người thân**, xác nhận quyền đăng ký, nhập tên và tuổi của người đi khám. Tối đa 5 lượt đang hoạt động trong ngày bệnh viện. Trùng tên sau chuẩn hóa bị chặn, không tự gộp hồ sơ; cần nhân viên hỗ trợ xác minh hoặc dùng số khác. Đổi tên vẫn có thể vượt kiểm tra trùng; tên không phải bằng chứng định danh.
- Trên từng vé chọn **Hiện mã QR lượt khám**. Mã ký, có hạn 120 giây, không chứa tên, số điện thoại, triệu chứng hay mã đăng nhập. Trong thời hạn mã có thể được quét nhiều lần. Không chia sẻ ảnh mã. Tại quầy, dùng camera hoặc chọn ảnh. Đối chiếu ít nhất hai định danh độc lập trước khi xử lý; không dùng số phòng làm định danh. Việc quét không tự đổi trạng thái.

## Quy trình

1. Nhân viên gọi số, bắt đầu khám và đối chiếu người bệnh. Chỉ gửi đi khi đang khám. Việc chỉ định dựa trên quyết định chuyên môn ngoài ứng dụng; không tự suy bệnh từ triệu chứng.
2. **Chuyển chuyên khoa:** xác nhận khoa nhận đang hoạt động. Giữ ID lượt, đóng phân phòng cũ, cấp số theo hàng đợi khoa đích. Không đăng ký lại. Số có thể trùng về giá trị giữa hai khoa; đọc kèm khoa và ID.
3. **Cận lâm sàng:** trong sơ đồ mẫu, P202 xét nghiệm, P205 chẩn đoán hình ảnh, P304 siêu âm. Tách khỏi hàng gọi khám và hàng chờ phân phòng. Nhân viên mở danh sách chờ kết quả, lọc phòng, làm mới, xác minh người bệnh và kết quả rồi chuyển về khoa gốc. Giữ số gốc, không tự nâng mức ưu tiên. Xem đường đi trên vé và lịch sử ở Hành trình.
4. Mỗi lần chỉ xử lý một đích. Nếu cần thêm dịch vụ, sau khi quay lại, gọi và bắt đầu khám rồi chỉ định bước tiếp. Đây là hàng đợi trong ngày, không phải HIS/LIS/PACS, không lưu kết quả hoặc tự kiểm tra giờ mở cửa từng máy. Không cam kết quay lại đúng bác sĩ hoặc phòng cũ. Cần quy trình riêng cho ca qua ngày, chuyển nhầm, dịch vụ ngừng hoạt động và quyền theo chuyên môn; hiện vai trò staff dùng chung.

## Tham khảo thiết kế

- Bộ Y tế: Quyết định 1313/QĐ-BYT ngày 22/04/2013, quy trình khám có cận lâm sàng, phụ lục 4. https://soyte.laichau.gov.vn/upload/2000987/20221006/1313_qd-byt_184515-2_c5eb210b64.pdf
- WHO, Patient Identification: https://www.who.int/docs/default-source/patient-safety/patient-safety-solutions/ps-solution2-patient-identification.pdf
- HL7 FHIR ServiceRequest: https://hl7.org/fhir/servicerequest.html (phân biệt yêu cầu chuyển và thực hiện dịch vụ; không phải tuyên bố tương thích FHIR).
