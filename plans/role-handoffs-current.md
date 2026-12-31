# QueueLess | Quan hệ nghiệp vụ Staff – Hospital Manager – Admin

31/12/2026 · tien-feature · HEAD 83a8b4e + thay đổi local. Bản đồ hiện trạng để chọn phạm vi /improve, không phải chính sách đã phê duyệt. Đối chiếu tĩnh docs/USE-CASES.md, frontend và backend. Không đo thời gian chờ, không suy luận tần suất sự cố. Đường dẫn dưới đây tính từ gốc repo.

## 1. Không nhầm tác nhân với hồ sơ

Hospital Manager dùng role `hospital`, không phải chuỗi `hospital-manager`. `/hospital` quản lý danh mục. `/doctor` và `/reception` dùng chung `staff`. Admin qua được cả hai cổng nhưng API nghiệp vụ vẫn kiểm tra từng thao tác. `frontend/lib/auth.ts:7,27–35`, `frontend/lib/PortalGuard.tsx:11–23`. Có bốn khái niệm riêng: User đăng nhập, Doctor thuộc khoa, RoomStaffAssignment gắn người với phòng, RoomShift ghi tên người trực. Chọn khoa không chứng minh nhân viên là bác sĩ trực. Thẻ 3D không phải phân công ca và không cấp quyền xem hồ sơ (`backend/accounts.py:28–29,96–103`; `backend/models/room_twin.py:95–125,251–255`).

## 2. Bàn giao thực tế

| Điểm giao | Người khởi tạo → người dùng kết quả | Dữ liệu/điều kiện | Chỗ đối chiếu |
|---|---|---|---|
| Cấp tài khoản | Admin → staff/hospital | Tạo tài khoản, đổi quyền bản đồ, thao tác quản trị cần xác minh. Chưa đồng nghĩa đã cấp MFA hay tạo Doctor. | backend/accounts.py:45–61,120–172; backend/main.py:1402–1457 |
| UC09 danh mục | Hospital hoặc Admin → Staff và người bệnh | Khoa, bác sĩ, giờ OPD. Tạo lịch mới cần bác sĩ; thay giờ phải bảo vệ lịch tái khám đã đặt. Không phải ca phòng. | frontend/app/hospital/page.tsx:417–812; backend/main.py:3105–3215; backend/appointments.py:76–83 |
| UC09 → UC05 | Admin → Staff/Admin → quầy | Admin tạo phòng, dịch vụ và ca. Nhận ca ghi thời điểm và tín hiệu đầu. Phòng đang mở còn phải phù hợp dịch vụ, giờ, khả năng nhận. Không suy từ trạng thái bác sĩ. | backend/rooms_api.py:310–322,823,934–1045,2137–2159 |
| UC01/02/07 | Người bệnh hoặc quầy → điều phối | Tự lấy số gắn phiên điện thoại; tiếp nhận tại quầy là API riêng. Quầy xác minh QR, chọn phòng cho lượt chờ. | backend/main.py:1500–1517; backend/rooms_api.py:1193,1295,2268 |
| UC03/04 | Staff/Admin → phòng khám | Phân biệt hàng khoa `/patients/...` và phòng `/rooms/...`. Chỉ chuyển phòng khi đang chờ có nguồn hợp lệ; không coi gợi ý là lệnh. Gọi → khám → hoàn tất; có luồng bỏ qua/xếp lại. Chỉ staff xác nhận ưu tiên. | backend/main.py:1929–2074,2169; backend/rooms_api.py:1419,1587 |
| UC06/10 | Phòng khám → nơi thực hiện → quầy/phòng khám | ClinicalStep tại phòng cho staff/admin khác `/care` chỉ staff. Chuyển chuyên khoa cùng lượt khác chuyển phòng khi chờ; không tạo lượt thứ hai. | docs/USE-CASES.md:74–82,112–120; backend/rooms_api.py:2327,2350; backend/care.py:100–154 |
| UC11/12/13 | Staff khám → nhà thuốc → người bệnh → quầy | Staff lập kế hoạch, nhà thuốc xác nhận; người bệnh đặt/đổi/hủy hẹn, staff tiếp nhận. Không suy admin được thao tác chuyên môn từ quyền mở trang. | docs/USE-CASES.md:122–145; backend/aftercare.py:20; backend/appointments.py:140–178 |
| UC08 phản hồi tải | Cả ba xem → Staff/Admin quyết định | Tổng quan live/snapshot/stream cho cả ba. Đề xuất chuyển phòng cho staff/admin, quầy xác nhận từng lượt. Admin có analytics và xuất CSV riêng. | backend/rooms_api.py:1047,1097,1110,2452; backend/main.py:2371,2542,2665 |

## 3. Đối chiếu lặp (RSI): điều gì thay đổi sau khi đọc bằng chứng?

1. **Giả định Admin là cấp trên nên làm thay được tất cả** → bác bỏ. UC03, UC06, UC09–12 và guard staff-only nhất quán. Giữ ngoại lệ này trong mọi cải tiến. Không mở rộng quyền lâm sàng để sửa lỗi UI.
2. **Giả định màn hình cùng khoa luôn nhắm cùng bác sĩ** → không bảo đảm. `/doctors` không sắp thứ tự, UI tìm bản ghi đầu khớp khoa (`backend/main.py:1458–1478`, `frontend/app/doctor/page.tsx:161`). Bảng OPD ưu tiên doctor_id của lịch (`backend/main.py:1697–1713`); lịch mới chọn ID nhỏ nhất, sửa giờ không đổi bác sĩ (`3140–3179`). Nếu có A và B cùng khoa, thứ tự trả về B,A có thể khiến Staff cập nhật B trong khi màn hình bệnh nhân theo A. Chưa có bằng chứng sự cố thật.
3. **Giả định cùng bấm Nghỉ là an toàn** → bác bỏ theo phép đảo boolean. `/hospital` và `/doctor` cùng gọi toggle (`frontend/app/hospital/page.tsx:649`, `frontend/app/doctor/page.tsx:190`, `backend/main.py:1480–1490`). Hai yêu cầu lần lượt cùng ý định từ màn hình cũ có thể đưa bác sĩ về trạng thái ban đầu. PUT sửa bác sĩ có trường đích (`main.py:3251`) nhưng chỉ dành cho hospital/admin; không cấp endpoint quản trị cho staff. Nhãn break chưa phải lệnh đóng ca.
4. **Giả định nhận ca và signal cùng điều kiện** → bác bỏ. Check-in theo role và ID ca, ghi cả last_signal_at; không truyền người đang thao tác vào hàm, không so cửa sổ giờ tại bước check-in. Signal kiểm tra phân công nếu nhân viên đã được phân; chưa có phân công thì tương thích cũ. `_active_shift` lọc giờ riêng: không kết luận nhận sớm làm phòng mở sớm. UC05 cho phép Admin nhận ca; chưa có quyết định cấm nhận thay. Xem `backend/rooms_api.py:1002–1040,2106–2150`.
5. **Giả định ma trận đã xác thực quyền cá nhân** → bác bỏ. `backend/rooms_api.py:2047–2066` trả staff=true ở cả hai nhánh, hospital=true trong dữ liệu dù chỉ staff/admin gọi được endpoint. Đây không phải bằng chứng hospital được thao tác phòng. `backend/tests/test_rooms_api.py:549–557` chỉ kiểm tra HTTP và kiểu kết quả; không kiểm tra đúng/sai phòng. Các test tín hiệu ở 538,605,763,1568 có mục tiêu khác.

## 4. Bộ tình huống dùng để quyết định vòng sau – chưa chạy

| Tình huống giả lập | Kết quả mong muốn đề xuất / quyết định còn thiếu |
|---|---|
| Hai bác sĩ A/B, lịch A, đảo thứ tự danh sách; Staff, Manager mở đồng thời | Luôn thấy đúng tên và ID đích trước khi ghi; không tự đổi B. Nếu chưa chỉ định, hiển thị rõ thay vì tự chọn. |
| Cả hai bấm Nghỉ, gửi lại sau mất mạng | Kết quả vẫn nghỉ; nếu một người mở lại trên dữ liệu cũ thì báo xung đột, tải mới. Không tự hủy lượt đang khám. |
| Nhân viên được phân P102 nhận P103, gửi tín hiệu P103; thử cả chưa phân, Admin nhận thay, ca sớm, ca hết giờ | Thống nhất chính sách cho hai thao tác; nếu từ chối thì thời gian và phiên bản không đổi. Nhận lặp hợp lệ chỉ tăng một lần. Chốt quy tắc ngoại lệ trước khi siết. |
| Hospital theo dõi quá tải; Admin vào /doctor; Staff có thêm thẻ 3D | Hospital xem tổng hợp, không thực thi chuyển; Admin không thực hiện /care thay Staff; thẻ không thay đổi quyền nghiệp vụ. |
| Quản lý rút giờ khám có hẹn, quầy đang phục vụ | Giữ bảo vệ 409 cho lịch xung đột; không tự di chuyển hoặc hủy lượt. |

Mỗi vòng sau cần ghi trước/sau trên cùng phiên bản dữ liệu giả, cùng vai trò và hành động, thêm một ca chưa dùng để chọn phương án. Không xem số test tăng là bằng chứng nghiệp vụ đúng nếu chưa kiểm tra bản ghi đích, trạng thái và tác dụng phụ. Chưa chạy E2E, chưa kiểm chứng đa worker, chưa khảo sát nhân viên thực địa hay đo SLA.
