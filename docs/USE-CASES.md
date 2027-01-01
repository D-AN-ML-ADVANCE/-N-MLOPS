# Điều phối khám ngoại trú • QueueLess

[Tải bản Word có sơ đồ](USE-CASES.docx)

**Bản vận hành 29/12/2026**. Giữ mã UC01–UC09 và HĐ01–HĐ08 của đặc tả UML gốc. UC10 bổ sung chuyển chuyên khoa. UC11–UC13 và HĐ09–HĐ11 mô tả các bước sau khám. Đây là hành vi của bản mẫu trong ngày, không phải hướng dẫn chẩn đoán hoặc quy trình lâm sàng đã được bệnh viện phê duyệt.

## Chọn đúng luồng điều phối

| Tình huống | Ai thao tác và ở đâu | Điều gì thay đổi? |
|---|---|---|
| Chưa biết khám khoa nào | Người bệnh • /register • UC01 | Chọn khám ban đầu ở Nội tổng hợp, không tự chẩn đoán. |
| Có phiếu quầy, chưa có phòng | Quầy • /reception • UC02 | Gán phòng đủ điều kiện, bắt đầu chờ. |
| Đang chờ, cần đổi phòng cùng dịch vụ | Quầy • /reception • UC04 | Đổi phân công, giữ khoa và số. |
| Đang khám, cần ghi bước tại phòng | Nhân viên • /doctor/room • UC06A | Theo dõi bước, không chuyển hàng. |
| Đang khám, cần đi làm xét nghiệm | Staff • /doctor • UC06B | Tạm rời hàng. Trả về khoa chỉ định với số cũ khi có kết quả. |
| Đang khám, cần chuyển chuyên khoa | Staff • /doctor • UC10 | Vào hàng khoa nhận với số theo khoa đó, không tự quay về. |
| Cần biết đi đâu tiếp | Người bệnh • vé, hành trình, bản đồ • UC07 | Chọn đúng thành viên trước khi xem đích đến. |
| Cần nhận thuốc hoặc xem ngày tái khám | Bác sĩ • UC11 → nhà thuốc • UC12 hoặc gia đình • UC13 | Đối chiếu đúng lượt đã hoàn tất. Chọn giờ và xác nhận đặt lịch để giữ chỗ. |

**Quy tắc nhận diện:** một số điện thoại có thể quản lý nhiều người. Mỗi lượt giữ một ID xuyên suốt. Đọc số thứ tự kèm khoa; hai khoa có thể phát cùng giá trị số. Phòng, số thứ tự và QR không thay thế việc đối chiếu người bệnh.

## UC01 • Tiếp nhận, xác minh và cấp số

**Tác nhân:** Người bệnh hoặc người đại diện đã xác thực điện thoại; quầy có quyền staff hoặc admin. HĐ01, HĐ03.

**Luồng chính:** Trên /verify chọn quốc gia và kênh khả dụng. Tự đăng ký qua POST /patients: nhập tên, tuổi, chọn khám ban đầu hoặc một trong sáu khoa ngoại trú gốc nếu đã biết khoa (Nội tổng hợp, Răng hàm mặt, Tim mạch, Tiêu hóa, Chấn thương chỉnh hình, Thần kinh; chỉ chọn khoa đang hoạt động), lý do khám tùy chọn. Vào waiting theo khoa với mức regular. Tại quầy dùng POST /rooms/visits với dịch vụ và khóa chống lặp; lượt vào awaiting_assignment, tiếp tục UC02.

**Gia đình:** Sau vé đầu, chọn đăng ký người thân, xác nhận có quyền và gửi additional_member=true. Cả hai kênh cùng kiểm tra tối đa 5 lượt hoạt động trong ngày trên một số. Tên trùng sau chuẩn hóa không được tự gộp hoặc phân biệt chỉ bằng tuổi. Người giữ phiên OTP thấy và quản lý tất cả vé chung số.

**Kiểm tra:** Gửi lại đúng yêu cầu quầy cùng khóa không sinh vé thứ hai. Không dùng lại khóa cho người khác. Thử mẹ và con, thiếu xác nhận, trùng tên, vượt hạn mức và xếp lại lượt khi đã đủ 5. Khi không thể xác minh, hướng dẫn đến tiếp đón P203, không bỏ qua OTP online.

## UC02 • Chọn phòng lần đầu

**Tác nhân:** Quầy, sau UC01 tại quầy. HĐ01. Không áp dụng cho lượt đang làm cận lâm sàng.

**Luồng chính:** GET /rooms/awaiting → GET /rooms/snapshot?service=… → POST /rooms/assignments. Phòng hoạt động, đúng dịch vụ, trong ca, đã nhận ca và còn nhận lượt. Xem thời gian chờ ước tính gồm phần còn lại của lượt đang giữ chỗ và thời gian các lượt phía trước. Nhân viên xác nhận phòng và phiên bản, tạo phân công hiệu lực, chuyển sang waiting.

**Ngoại lệ:** Không có phòng phù hợp thì giữ chờ phân. Phiên bản cũ trả 409: tải lại trước khi chọn. Độ mới tín hiệu là thông tin tham khảo, không phải điều kiện cứng của hàm kiểm tra phòng.

**Kiểm tra:** Hai nhân viên cùng thao tác không tạo hai phân công hiệu lực. Lượt có visit_step=care_pending không xuất hiện ở quầy dù cùng mang trạng thái awaiting_assignment.

## UC03 • Gọi, khám, ưu tiên và kết thúc

**Tác nhân:** Bác sĩ xác nhận khám xong; lễ tân gọi lượt tiếp theo cho phòng. Chỉ staff xác nhận thay đổi ưu tiên. HĐ04, HĐ05.

**Bàn giao sau khám:** Khi giao dịch hoàn tất thành công, phòng được nhả, không tự gọi. Trong ngày bệnh viện, sự kiện hoàn tất gần nhất chưa có lượt gọi tiếp là tín hiệu bàn giao, kể cả khi quầy tải lại trang. Quầy /reception cập nhật mỗi 3 giây khi đang mở. Khi có người chờ và phòng sẵn sàng, bấm **Gọi số** ở đầu bảng. Không cần xác nhận bàn giao lần hai. Khi phòng trống nhưng không còn ai chờ, không hiện nút gọi.

Trong V2 cần đồng thời dispatch và queue cùng khoa, bác sĩ có ca đã check-in; không cấp quyền khám cho lễ tân. Legacy dùng vai trò staff chung, không xác minh hai người khác nhau. Máy chủ kiểm tra lại phòng, ca, phiên bản, phân phòng và đầu hàng theo ưu tiên rồi số vé; ghi visit.desk_call cùng giao dịch. Khi gặp 409, đọc lại bảng thay vì tự gọi số khác. Chuyển đi xét nghiệm không phải hoàn tất khám.

**Luồng chính:** Theo khoa dùng /doctor và PUT /patients/{id}/call, /consult, /complete; theo phòng dùng /doctor/room và POST /rooms/visits/{id}/events. Chờ → đã gọi (giữ chỗ) → đang khám → hoàn tất, UC06 hoặc UC10. Không gọi chồng cùng vị trí. Xác nhận đúng người trước khi khám.

**Ưu tiên:** Người bệnh không tự cấp ưu tiên. Staff kiểm tra căn cứ ngoài ứng dụng, có thể đặt tại quầy hoặc PATCH /patients/{id}/priority cho lượt waiting trong ngày với expected_priority. Nếu mức đã đổi, làm mới thay vì ghi đè. Hệ thống không xác minh giấy tờ tự động. Trường hợp cần cấp cứu không chờ số trên ứng dụng.

**Kiểm tra:** Xử lý vắng, bỏ qua, hủy theo trạng thái và kênh; người bệnh hủy đúng vé của mình khi waiting hoặc called. Không cho hoàn tất khi còn chỉ định chưa xong. Xếp lại lượt bị bỏ qua hoặc hủy phải kiểm tra lại hạn mức gia đình.

## UC04 • Chuyển phòng trong khi chờ

**Tác nhân:** Nhân viên quầy có quyền staff hoặc admin. HĐ02, HĐ07. Chỉ khi đang waiting và có phân công nguồn hiệu lực.

**Luồng chính:** Tại /reception, chọn trực tiếp hoặc dùng gợi ý quá tải từ UC08. Chọn đúng lượt, kiểm tra phòng khác cùng dịch vụ, ước tính thời gian chờ từng phòng và số người chờ trước và sau, phiên bản hai phòng. Chọn lý do: quá tải (overload), đóng phòng (closed), người bệnh yêu cầu (request) hoặc khác (other). Khi quầy xác nhận, POST /rooms/assignments/transfer đóng phân công cũ và mở phân công mới. Giữ nguyên ID, khoa, số và giờ đăng ký.

**Phát loa:** Sau khi chuyển thành công, nhân viên bấm “Phát loa” trên phiếu chuyển. Mỗi lần bấm, đọc lại hành trình để xác minh đúng lượt, số, trạng thái waiting và phân công tại phòng đích. Không xác minh được thì dừng. SpeechSynthesis chỉ đọc số thứ tự và phòng đích (tiếng Việt có cả phòng nguồn), không đọc tên hay lý do. Nếu thiếu giọng phù hợp, máy bận hoặc phát lỗi, nhân viên đọc thủ công câu hiển thị.

**Ngoại lệ:** Đã gọi hoặc đang khám thì không dùng thao tác này. Nếu phòng ngừng nhận hoặc dữ liệu đã đổi, làm mới cả hai phòng. Không tạo lượt thay thế.

**Kiểm tra:** Chuyển thành công chỉ còn một phân công hiệu lực. Gửi lại cùng khóa không tăng hàng lần nữa. Thử chuyển lượt đã gọi phải bị từ chối.

## UC05 • Lập và nhận ca phòng

> [V2](OPERATIONS-V2.md): Manager lập ca đích danh, Staff nhận và báo hiệu; bàn giao tạm ngừng nhận mới. Phần dưới mô tả luồng cũ.

**Tác nhân:** Admin lập ca; staff hoặc admin nhận ca. HĐ08, HĐ04. Cần phòng đã cấu hình từ UC09.

**Luồng chính:** POST /rooms/shifts khai báo khung giờ và khả năng nhận. POST /rooms/shifts/{id}/check-in xác nhận có mặt. POST /rooms/{id}/signal ghi tín hiệu. Quầy kiểm tra lại khả năng nhận trên snapshot trước khi phân.

**Kiểm tra:** Ca chồng giờ không thay ca cũ. Nhận ca lặp không tăng phiên bản vô ích. Tín hiệu ngoài ca không tự tạo ca. Đang có ca không đồng nghĩa với nhận mọi dịch vụ.

## UC06 • Theo dõi chỉ định và trả người bệnh

**Tác nhân:** HĐ05, HĐ06. Phân biệt hai cơ chế độc lập. Không ghi một chỉ định đồng thời ở cả hai nơi.

**A • Tại phòng:** Staff hoặc admin dùng POST /rooms/visits/{id}/clinical/orders tạo ClinicalStep, visit_step=clinical_pending. POST /rooms/clinical/{step_id}/complete xác nhận từng bước. Không tự giải phóng phòng hoặc đưa vào danh sách /care. Còn bước pending thì chặn kết thúc khám và gửi đi.

**B • Đi phòng chức năng:** Chỉ staff, khi consulting trong ngày. POST /care/{id}/send với expected_department, expected_token và target là p202 (xét nghiệm), p205 (chẩn đoán hình ảnh) hoặc p304 (siêu âm). Có thể thêm `next_targets` theo thứ tự chỉ định (tối đa hai phòng chức năng còn lại, không lặp). Xem [quy tắc từng vé tại Việt Nam](NGHIEP-VU-VN.md). Đóng phân công cũ nếu có, ghi Handoff. Trạng thái awaiting_assignment + care_pending: không gọi ở khoa, không phân phòng ở quầy. Vé hiển thị điểm đến.

**Trả về:** Mở GET /care/pending, lọc phòng và làm mới. Đối chiếu người bệnh, kiểm tra kết quả bên ngoài ứng dụng rồi POST /care/steps/{step_id}/return. Dùng ID bước, không dùng ID lượt. Nếu còn chặng, tạo bước mới cho đúng phòng kế và tiếp tục tạm rời hàng. Chỉ sau chặng cuối mới trở về waiting + returned ở khoa chỉ định với số cũ. Phải gọi và vào khám lại trước khi gửi một chuỗi mới.

**Kiểm tra:** Trả hai lần bị từ chối lần sau. Không tự tăng ưu tiên, không bảo đảm đúng phòng hay bác sĩ cũ. Mỗi lần chỉ đi một đích. Không có kết nối tự lấy kết quả từ máy xét nghiệm.

## UC07 • Vé gia đình, QR và hành trình

**Tác nhân:** Người đã xác thực số chung; staff hoặc admin xác minh tại quầy. HĐ03.

**Luồng chính:** GET /patients/mine/active lấy các lượt đang hoạt động. Chọn theo tên, tuổi, khoa và số. GET /patients/{id}/queue-status và GET /rooms/visits/{id}/journey cho biết trạng thái và lịch sử. Khi care_target có giá trị, ưu tiên đường đến phòng chức năng thay vì thời gian chờ khám. Đổi thành viên phải đổi cả vé và bản đồ.

**Cảnh báo đổi phòng:** Khi thẻ trình duyệt đang hiển thị và có mạng, giao diện kiểm tra GET /rooms/my-transfers mỗi 6 giây (thử lại sau 20 giây nếu lỗi). Phiên người bệnh nhận thông báo cho tất cả thành viên cùng số đã xác thực, kể cả khi đang xem vé khác. Chỉ lấy lượt hôm nay còn waiting hoặc called có phân công active sau khi đổi phòng. Đối chiếu ID lượt, số và hai phòng. Đóng chỉ ẩn lần chuyển đó trong thẻ hiện tại (sessionStorage). Nếu chọn xem đường, hệ thống kiểm tra lại đích trước khi mở lộ trình 3D tại /clinic-2d. Nếu không tìm thấy phòng, hỏi quầy.

**QR:** Phiên bệnh nhân đúng số lấy GET /rooms/visits/{id}/ticket. Mã có chữ ký, hạn 120 giây, không chứa tên, số điện thoại hay triệu chứng. Quầy quét camera hoặc ảnh và gửi POST /rooms/visits/qr/verify. Đối chiếu ít nhất hai thông tin nhận diện trước thao tác tiếp. Quét không tự gọi, chuyển hay xác nhận ưu tiên.

**Kiểm tra:** QR có thể quét lại khi còn hạn và hợp lệ; hết hạn thì lấy mã mới. Sai chữ ký, vé hủy hoặc kết thúc không được dùng. Hủy vé con không hủy vé mẹ. Số khác không được xem hành trình. Không nhầm với API /qr cũ dành cho nhân viên.

## UC08 • Giám sát tải và đề nghị phân lại

> [V2](OPERATIONS-V2.md): Xem tải không cấp quyền điều phối. Staff cần dispatch và phạm vi phù hợp. Phần dưới mô tả luồng cũ.

**Tác nhân:** Staff, admin và hospital đọc tổng quan qua API; staff hoặc admin lấy đề xuất. HĐ07.

**Luồng chính:** GET /rooms/live, /rooms/snapshot và /rooms/stream cung cấp dữ liệu giám sát. So sánh số chờ, vị trí đang giữ, thời gian dự kiến và tuổi tín hiệu. Khi phòng quá tải, GET /rooms/transfer-suggestions gợi ý phòng thay thế và số phút có thể tiết kiệm. Dùng gợi ý ở /reception chỉ lọc theo phòng nguồn và điền trước phòng đích. Quầy kiểm tra lại từng lượt và thực hiện UC04 nếu phù hợp.

**Kiểm tra:** Đọc đề xuất không di chuyển bệnh nhân. Không lấy dữ liệu mẫu trên bản đồ làm bằng chứng một phòng đang nhận. Bảng tổng hợp không phải danh sách chỉ định; dùng /care/pending cho UC06B.

## UC09 • Cấu hình phòng và quyền

> [V2](OPERATIONS-V2.md): Manager cấu hình phòng và ca, Admin quản trị danh tính và thẻ 3D. Ngoại lệ tạo ca cần PIN, lý do và nhật ký. Phần dưới mô tả luồng cũ.

**Tác nhân:** Admin cấu hình phòng; hospital quản lý khoa và giờ khám qua cổng bệnh viện. HĐ08.

**Luồng chính:** POST /rooms tạo mã phòng và dịch vụ; GET /rooms/permission-matrix cho staff hoặc admin đối chiếu phân công. Sau đó thực hiện UC05. Mã phòng điều phối phải được đối chiếu vị trí thực tế trước khi dùng sơ đồ mẫu để chỉ đường.

**Kiểm tra:** Staff không được lập ca thay admin. Admin không mặc nhiên có quyền staff đối với /care hoặc thay đổi ưu tiên. Các vai trò bác sĩ, quầy, điều dưỡng và kỹ thuật viên là trách nhiệm nghiệp vụ, chưa phải bốn quyền đăng nhập riêng. Không suy ra mọi API đều khóa theo từng phòng.

## UC10 • Chuyển chuyên khoa trong cùng lượt

**Tác nhân:** Chỉ staff trên /doctor. HĐ05 → HĐ03 → HĐ04. Bắt đầu khi đang khám trong ngày và không còn ClinicalStep chờ.

**Luồng chính:** Xác nhận khoa nhận khác khoa hiện tại, thuộc nhóm ngoại trú cho phép và đang hoạt động. POST /care/{id}/send kèm target là mã khoa, expected_department và expected_token. Đóng phân công nguồn nếu có, lưu lịch sử, giữ ID lượt, bảo lưu số cũ để không cấp lại cho người khác và cấp số theo khoa nhận. Trạng thái waiting + referred. Khoa nhận gọi theo UC03, không cần OTP hay đăng ký mới.

**Ngoại lệ:** Đích sai hoặc cùng khoa trả 422. Khoa ngừng hoạt động, dữ liệu nguồn đổi hoặc bước chưa xong trả 409. Tải lại lượt trước khi quyết định tiếp. Không tự đưa trở lại khoa gửi, không dùng nút trả kết quả của UC06B.

**Kiểm tra:** Khoa nhận có thể cấp số trùng giá trị số ở khoa nguồn. Kiểm tra ID, khoa và lịch sử, không chỉ so hai số. Đang chờ đổi phòng cùng dịch vụ phải dùng UC04.

## UC11 • Lập kế hoạch sau khám

**Tác nhân:** Bác sĩ có quyền staff trên /doctor. HĐ09. Lượt consulting hôm nay, chưa có kế hoạch và không còn ClinicalStep pending.

**Luồng chính:** Đối chiếu ID, khoa và số hiện tại. Nhập mã tham chiếu (rx_ref) của đơn đã ký ở hệ thống ngoài, hoặc chọn ngày và khoa tái khám, hoặc ghi cả hai. POST /aftercare/visits/{patient_id} lưu một kế hoạch cho lượt. Có thể ghi tối đa 20 dòng thuốc theo đơn đã ký: tên, hàm lượng, số lượng nguyên 1–9999, đơn vị và hướng dẫn. Nhà thuốc và chủ số xem cùng danh sách. Không tự đề xuất liều hay ký số. Sau khi chốt, không chuyển khoa, gửi đi, tạo thêm chỉ định, hủy hay bỏ qua lượt. Bác sĩ kết thúc khám riêng theo UC03.

**Kiểm tra:** Mã đơn dài 3–48 ký tự gồm chữ Latin không dấu, chữ số, dấu chấm, gạch dưới hoặc gạch nối. Nếu nhắc tái khám, phải chọn cả ngày từ 1 đến 90 ngày tới và khoa ngoại trú đang hoạt động. Dữ liệu sai trả 422. Nếu lượt đã đổi, còn bước chờ hoặc đã có kế hoạch, tải lại sau lỗi 409, không tạo thêm.

## UC12 • Xác nhận cấp thuốc tại nhà thuốc

**Tác nhân:** Nhân viên nhà thuốc có quyền staff trên /doctor. HĐ10.

**Luồng chính:** GET /aftercare/pharmacy chỉ liệt kê lượt completed còn trong thời hạn lưu có đơn pending. Đối chiếu người nhận, lượt và đơn đã ký bên ngoài. Khi giao thuốc, nhập lại đúng mã đơn và xác nhận qua POST /aftercare/visits/{patient_id}/dispense. Hệ thống chuyển sang dispensed và ghi người, thời điểm xác nhận. Gia đình có thể xem trạng thái và mở đường đến P405 khi còn chờ.

**Kiểm tra:** Lượt chỉ có nhắc tái khám không vào hàng nhà thuốc. Mã hợp lệ nhưng không khớp hoặc xác nhận lần hai trả 409. Dừng và đối chiếu lại, không giao thuốc lần nữa.

## UC13 • Đặt, đổi, hủy và tiếp nhận lịch tái khám

**Tác nhân:** Người bệnh hoặc người đại diện đã xác thực số điện thoại. HĐ11.

**Luồng chính:** Mở mục sau khám trên trang chủ hoặc vé. GET /aftercare/mine trả kế hoạch của các lượt đã hoàn tất cùng số còn trong thời hạn lưu. Chọn đúng thành viên, kiểm tra ngày và khoa tái khám. Chọn giờ từ GET /aftercare/visits/{patient_id}/slots. POST cùng đường dẫn với expected là giờ hiện tại (null nếu chưa có) và time là giờ mới (null để hủy). Mỗi khoa giữ một chỗ cho mỗi khung 30 phút theo giờ OPD, múi giờ IST (UTC+05:30). Ngày và khoa theo chỉ định. Khi trùng hoặc dữ liệu cũ, trả 409 và giữ lịch trước đó. Không cho đặt ngày có nguy cơ hết hạn lưu hồ sơ. Tải .ics trước khi đặt chỉ nhắc cả ngày; sau khi đặt tệp ghi giờ hẹn. Khi đổi hoặc hủy cần cập nhật lịch cá nhân thủ công. Khi cần khám lại, mở /register theo khoa và đăng ký lượt mới.

**Kiểm tra:** Với lượt có ngày tái khám, kiểm tra chức năng tải tệp lịch riêng tư (.ics) và nhập vào lịch cá nhân. Không đưa tên, điện thoại hay mã đơn vào tệp. Lễ tân xem GET /aftercare/appointments?day=YYYY-MM-DD, đối chiếu người đến và xác nhận POST /aftercare/visits/{patient_id}/check-in kèm time đúng ngày hẹn, đúng giờ đã lưu. Sau xác nhận không đổi hoặc hủy được. Không tự cấp số.

## Mười một luồng hoạt động theo vai trò

| Mã | Trình tự thực hiện | Điểm dừng hoặc bàn giao |
|---|---|---|
| HĐ01 • Quầy | Xác nhận thành viên → cấp số → xem phòng → gán | Chưa có phòng: giữ phiếu, không cấp lại. |
| HĐ02 • Quầy | Chọn lượt đang chờ → kiểm tra hai phòng → chọn lý do → xác nhận → xác minh lại trước khi phát loa | Nếu đã gọi: dừng, không chuyển UC04. |
| HĐ03 • Người bệnh | Xác thực → chọn vé → đối chiếu QR → theo dõi đích đến | QR chỉ khi cần. Khi đổi phòng, xem cảnh báo và tùy chọn mở đường 3D. |
| HĐ04 • Điều dưỡng | Nhận ca → kiểm tra chỗ → gọi → xác nhận đến | Ghi nhận vắng nếu cần. Không có trạng thái đến riêng giữa called và consulting. |
| HĐ05 • Bác sĩ | Khám → kết thúc, chỉ định tại chỗ, gửi đi hoặc chuyển khoa | Đối chiếu lại người và khoa trước mỗi quyết định. |
| HĐ06 • Phòng chức năng | Lọc phòng → đối chiếu → thực hiện → xác nhận có kết quả | Trả theo ID bước. Chưa có kết quả thì không trả. |
| HĐ07 • Điều phối | Xem tải tại /reception/twin → kiểm tra gợi ý → báo quầy | Gợi ý quá tải không tự chuyển. Quầy quyết định từng lượt ở /reception. |
| HĐ08 • Quản trị | Cấu hình phòng → dịch vụ → lập ca → bàn giao | Chỉ phân khi đã nhận ca và đủ điều kiện. |
| HĐ09 • Bác sĩ | Kiểm tra lượt → lưu mã đơn ngoài và/hoặc nhắc tái khám → kết thúc khám | Không tạo kế hoạch thứ hai. |
| HĐ10 • Nhà thuốc | Chọn đơn chờ → đối chiếu → nhập lại mã → xác nhận giao thuốc | Sai mã hoặc đã cấp thì dừng. |
| HĐ11 • Gia đình | Chọn thành viên → xem ngày và khoa → tùy chọn tải ICS | Đặt giờ → xác nhận đến tại lễ tân → đăng ký lượt mới. |

**Ca mẫu xuyên suốt:** Mẹ và con cùng số, hai ID khác nhau. Mẹ khám Nội tổng hợp → P202 → quay về Nội tổng hợp → được gọi và khám lại → chuyển Tim mạch → hoàn tất. Con vẫn chờ độc lập; đổi vé phải đổi theo người. Nếu chỉ đổi phòng khi con đang chờ tại phòng, dùng UC04 thay vì chuyển chuyên khoa.

## Sơ đồ hoạt động liên khoa

```mermaid
flowchart TD
  Self[UC01 · Tự lấy số] --> Dept[Chờ theo khoa]
  Desk[UC01 · Tại quầy] --> Assign[UC02 · Chờ phân phòng]
  Shift[UC09 và UC05 · Phòng và ca] --> Assign
  Assign --> Room[Chờ tại phòng]
  Load[UC08 · Theo dõi tải] -.-> Move[UC04 · Đổi phòng]
  Room --> Move --> Room
  Room --> Call[UC03 · Gọi và đối chiếu]
  Dept --> Call
  Call --> Consult{Đang khám}
  Consult --> Local[UC06A · Bước tại phòng]
  Local -->|Hoàn tất các bước| Consult
  Consult --> Away[UC06B · P202, P205 hoặc P304]
  Away -->|Xác nhận có kết quả| Back[Khoa chỉ định · số cũ]
  Back --> Dept
  Consult --> Ref[UC10 · Khoa nhận cấp số]
  Ref --> Dept
  Consult -->|Không còn bước chờ| Done[Hoàn tất]
  Done --> DeskReady{Phòng sẵn sàng và có lượt chờ?}
  DeskReady -->|Có| NextCall[Lễ tân gọi lượt tiếp theo]
  NextCall --> Call
  Consult -->|Tùy chọn khi hết bước chờ| Plan[UC11 · Kế hoạch sau khám]
  Plan -->|Kết thúc khám| Done
  Done -->|Có đơn chờ| Pharmacy[UC12 · Cấp thuốc]
  Done -->|Có ngày và khoa| Reminder[UC13 · Nhắc tái khám]
  Ticket[UC07 · Vé và hành trình] -.-> Dept
  Ticket -.-> Room
  Ticket -.-> Away
```

## Đối chiếu triển khai và kiểm thử

| Mã | Mã nguồn xử lý | Kiểm thử đối chiếu |
|---|---|---|
| UC01, UC03 | backend/main.py, backend/rooms_api.py | backend/tests/test_api.py, backend/tests/test_family.py |
| UC02–UC05, UC08, UC09 | backend/rooms_api.py, frontend/app/reception | backend/tests/test_rooms_api.py |
| UC06A | backend/rooms_api.py, frontend/app/doctor/room | test_clinical_flow_requires_completion_before_doctor_complete |
| UC06B, UC10 | backend/care.py, frontend/app/doctor/Care.tsx | backend/tests/test_care.py: đi và trả cả ba đích, quyền, phiên cũ, khoa nhận |
| UC07 | frontend/components/TicketQR.tsx, TicketScanner.tsx, FamilyVisits.tsx | backend/tests/test_ticket_qr.py, tests/intake-browser.py |
| UC04, UC07, UC08 | frontend/components/DeskTransfer.tsx, RoomAlerts.tsx | backend/tests/test_rooms_api.py, thử phát loa và ẩn thông báo trên hai thẻ |
| UC11–UC13 | backend/aftercare.py, frontend/app/doctor/Aftercare.tsx, frontend/components/MyAftercare.tsx | backend/tests/test_aftercare.py, test_medicines.py, test_appointments.py, tests/coordination-browser.py |

**Ranh giới nghiệm thu:** Ngày bệnh viện hiện tính theo UTC+05:30, không theo quốc gia số điện thoại. Bản mẫu chưa xử lý đầy đủ qua ngày, gửi nhầm cần thu hồi, nhiều đích song song, bảo mật độc lập giữa người chung số hoặc chuyển thẳng về đúng bác sĩ cũ. Nếu sai người, sai phòng hoặc thiếu kết quả, dừng thao tác và báo điều phối; không đánh dấu hoàn tất để vượt bước.

**Nguồn:** Đặc tả UML gốc và báo cáo điều phối trong thư mục docs của workspace, đối chiếu với mã và test của nhánh tien-feature. Xem thêm [hướng dẫn vé và bàn giao](family-handoffs.md), [xác thực](verify-flow.md) và [tổng quan hệ thống](../README.md). Kế hoạch điều phối tháng 12 cũ chỉ dùng tra cứu lịch sử.
