# QueueLess | Bàn giao sản phẩm và mã nguồn

**30/12/2026 • Nhánh tien-feature • Mốc mã d2f546f**

Dành cho người nhận dự án: đọc mục 1 để chạy thử, mục 2–4 để sửa theo nghiệp vụ, mục 5–8 để vận hành và nghiệm thu. Phụ lục chỉ đến file, hàm, dòng, phòng và commit. Tìm theo mã UC, URL hoặc tên file. Đây là ảnh chụp một phiên bản, không phải cam kết dịch vụ luôn online.

**Tra nhanh:** 1. Tiếp nhận dự án • 2. Đăng nhập, cấp tài khoản, OTP (UC14–16) • 3. Nghiệp vụ (UC01–13) • 4. Các trang và bản đồ (UC17–21) • 5. Dữ liệu • 6. Dựng và triển khai • 7. Việc còn lại • 8. Kiểm thử • Phụ lục A–D: 19 file trang, 84 thao tác HTTP, 48 phòng P, 16 tuyến và 183 commit.

## 1. Nhận dự án trong 15 phút

**Sản phẩm làm gì?** Điều phối khám ngoại trú từ xác minh liên hệ tới nhận số, phân phòng, gọi khám, chuyển tuyến, cấp thuốc và hẹn lại. Có hai cách vào hàng và hai cách ghi chỉ định. Đây là bốn nhánh cần hiểu trước khi sửa. Bản đồ hỗ trợ tìm đường, không phải nguồn quyết định nghiệp vụ.

| Mở ở đâu | Bản đối chiếu ngày 30/12 | Cách hiểu |
|---|---|---|
| https://queueless-3pi.pages.dev | Cloudflare Pages, d2f546f | Web xuất tĩnh. Dùng /sections để chọn cổng. |
| https://queueless-api-tpwt.onrender.com | Render Free, cd936a1 | FastAPI. Commit kế tiếp chỉ đổi frontend và test trình duyệt. Không cần chạy máy cá nhân để phục vụ hai URL này. |
| D:/Hospital-Management-main/Hospital-Management-main | Thư mục có .git, backend, frontend, tests | Dùng git rev-parse --show-toplevel. Đừng sửa nhầm thư mục cha, bản zip hoặc bản build tạm. |
| HANDOFF.md, docs/USE-CASES.md | Tài liệu kế thừa | Giữ UC01–13 và HĐ01–11. Phần dưới tích hợp lại nội dung 29/12, bổ sung hành vi mới và điểm sửa. Không lấy SHA, số test hoặc quy tắc cũ làm trạng thái hiện tại. |

**Ranh giới nghiệm thu:** có API và giao diện ghi dữ liệu cho luồng ngoại trú. Không coi đây là HIS hoàn chỉnh. Không có căn cứ xác nhận đồng bộ máy xét nghiệm, ký đơn điện tử, thanh toán, BHYT, kho thuốc, điều xe thật, định vị người thật hoặc hệ thống loa toàn viện. Dữ liệu mẫu, mô hình 3D và các tuyến tham quan không chứng minh cơ sở vật chất hay nhân sự đang trực. Chưa nghiệm thu dùng với dữ liệu bệnh nhân thật.

### Kịch bản demo nên chạy trên môi trường test

1. Dùng ba hồ sơ trình duyệt riêng: admin, staff, bệnh nhân. Hai tab cùng profile dùng chung localStorage, không phải hai người độc lập. Đổi sang tiếng Việt, chọn vùng nhập số, lưu lại ID lượt và mã phòng thử, không lưu PIN/OTP.
2. Admin vào /admin tạo staff, cấp P102, sau đó cấu hình phòng và ca ở /admin/rooms. Admin nhận ca vừa tạo qua giao diện. Xác minh phòng đang nhận đúng dịch vụ trên /reception/twin. Quyền P102 trên bản đồ không tạo ca.
3. Đăng ký A online, kiểm tra waiting. Tạo B ở quầy, kiểm tra awaiting_assignment rồi gán phòng. Không tạo lại A ở quầy. Dùng hai phòng hợp lệ nếu muốn thử chuyển B. Xem thông báo từ phía bệnh nhân.
4. Staff gọi A, vào khám, gửi P202 rồi P304, xác nhận lần lượt, kiểm tra số cũ quay lại hàng. Gọi và khám lại. Chọn hoặc chuyển chuyên khoa hoặc chốt hậu khám. Nếu chuyển, khoa nhận phải gọi và khám trước khi lập kế hoạch.
5. Với đơn thử đã đối chiếu, lưu kế hoạch rồi hoàn tất. Kiểm tra hàng nhà thuốc, xác nhận một lần, thử gửi lại. Đặt giờ hẹn từ tài khoản bệnh nhân. Check-in chỉ thử với lịch đúng ngày. Không chỉnh đồng hồ máy chủ production.
6. Đăng xuất ở bản đồ, kiểm tra tab khác, nút Quay lại và truy cập lại URL riêng. Ghi kết quả theo vai trò, thiết bị, ID thử, thời điểm, HTTP và SHA. Đây là hướng dẫn chạy, không phải tuyên bố rằng toàn bộ kịch bản đã chạy ở production.

### Chọn đúng luồng khi người dùng hỏi

| Hiện tượng | Hành động đúng | Không nên làm |
|---|---|---|
| Có số online nhưng chưa có phòng | Xem hàng khoa và lịch sử của ID đó | Tạo thêm lượt quầy |
| Chưa có phòng, bước care_pending | Xem /care/pending, trả theo ID bước | Gán lại ở quầy |
| Đổi phòng cùng dịch vụ khi đang đợi | UC04, giữ khoa và số | Chuyển chuyên khoa |
| Cần làm xét nghiệm rồi quay về | UC06B, giữ số gốc | Tạo khoa nhận mới |
| Bác sĩ chuyển sang khoa khác | UC10, giữ ID, cấp số khoa nhận | Dùng nút trả kết quả |
| Ngày tái khám có rồi nhưng chưa có giờ | Mở UC13, chọn suất còn trống | Coi tệp lịch là xác nhận đặt chỗ |
| Đã nhận ca nhưng cửa 3D vẫn khóa | Kiểm tra phiên bệnh nhân, mã phòng và quyền bản đồ | Nâng quyền admin để chữa lỗi |

## 2. Giao diện, tác nhân và xác thực

Quy ước đường dẫn: A = frontend/app, C = frontend/components, L = frontend/lib, B = backend, T = tests. Các file .tsx là UI, .ts là dữ liệu hoặc logic client, .py là máy chủ hoặc test. Mỗi URL có file trang cụ thể ở phụ lục A. API dùng {id} trong phần kể để dễ đọc, tên tham số đúng ở phụ lục B.

| Vai trò | Mở màn hình | Quyền và giới hạn |
|---|---|---|
| Khách | /, /sections, /opds, /privacy, /clinic-2d, /clinic-2d/classic | Xem và tìm đường. Số điện thoại hoặc ID đơn lẻ không thay thế phiên xác thực. |
| Bệnh nhân / đại diện | /login/patient, /verify, /register, /check-token, /queue/{id}, /journey | Dùng số đã xác minh. Người giữ số thấy các lượt cùng số. Chưa tách danh tính từng thành viên. |
| Nhân viên staff | /login/staff → /doctor. Thêm /doctor/room, /reception, /reception/twin | Dùng chung quyền cho nhiều chức trách. Đổi ưu tiên, /care, nghiệp vụ hậu khám nhân viên cần staff. |
| Quản lý hospital | /login/hospital → /hospital, xem /reception/twin | Quản trị dữ liệu chuyên khoa, lịch, bác sĩ. Xem tải không cho phép tự chuyển bệnh nhân. |
| Quản trị admin | /login/admin → /admin, /admin/rooms | Quản lý hospital, phân tích, CSV, tài khoản, phòng, ca và một số thao tác hàng. PortalGuard cho qua nhiều trang hơn quyền của một số endpoint. Không dùng admin thay staff. |

### UC14. Vào cổng, đổi phiên và đăng xuất

- **Trang chủ:** A/page.tsx ưu tiên công việc bệnh nhân, truy cập vé và phần sau khám khi có phiên. A/sections/page.tsx là nơi chọn bốn cổng, mở lại cổng đang dùng hoặc thoát. A/login/[section]/SectionLoginClient.tsx cùng C/AccessHelp.tsx giải thích cách lấy tài khoản theo vai trò. Mã nhân viên và PIN khác OTP bệnh nhân.
- **Phiên:** B/main.py nhận POST /auth/staff-login, B/auth.py kiểm token, vai trò, trạng thái hoạt động và revision. TTL mặc định 12 giờ cho cả hai loại. L/auth.ts đọc queueless.patient và queueless.portal, kiểm hình dạng, hạn, phát sự kiện và theo dõi tab. L/PortalGuard.tsx đợi hydrate, chuyển sai cổng về trang phù hợp. API mới là nơi quyết định quyền.
- **Thoát:** A/layout.tsx gắn C/SessionBar.tsx. Chưa đăng nhập: đến /sections. Khi có phiên: bấm đúng nút theo vai trò hoặc đuôi số. Thanh mới trả về /sections, nút riêng trên trang có thể giữ hướng điều hướng cũ. Toàn màn hình 3D có thanh nằm trong vùng fullscreen. Hai loại phiên có thể cùng tồn tại, thoát một loại không thoát loại còn lại. Trên máy dùng chung phải kiểm tra và thoát cả hai.
- **Phía máy chủ:** POST /auth/logout ghi mã phiên vào revoked_sessions, dọn mục hết hạn khi gọi. Token mới có jti, token cũ dùng dấu vân tay thay thế. Không hủy mọi thiết bị. Luồng stream kiểm lại quyền khi đang phát. Hai lần thoát cùng token còn hạn không làm hỏng phiên khác. Thử B/tests/test_logout.py và T/accounts-browser.py.
- **Giới hạn cần biết:** fetch keepalive không đợi xác nhận trước khi xóa cục bộ. Mất mạng có thể để token phía server còn hiệu lực đến khi hết hạn. Không có nút thu hồi toàn bộ thiết bị bệnh nhân. Không hứa xóa sạch mọi bộ nhớ: thao tác xóa phiên bệnh nhân xử lý số chờ OTP, lựa chọn vé và dấu đã xem cảnh báo. Tùy chọn ngôn ngữ, bố cục và mô phỏng không phải hồ sơ khám. Tab khác tải lại khi thay hoặc mất phiên cũ. Kiểm thêm tình huống storage bị chặn và tab ngủ.

### UC15. Cấp và quản lý tài khoản nhân viên

**Admin → /admin → khối #accounts.** Mở biểu mẫu, chọn staff hoặc hospital, nhập tên (1–80), chọn mã phòng hợp lệ, xác nhận PIN của chính admin. Nhận mã EMP- hoặc HOSP- và PIN ngẫu nhiên 8 chữ số. Giữ số 0 đầu. Bàn giao bí mật qua kênh riêng rồi đóng hộp thoại. Không ghi bí mật vào ticket, Git hoặc tài liệu. Không có luồng tự tạo admin trong form này.

| Thao tác | Ghi gì | Kiểm sau thao tác |
|---|---|---|
| Cấp mới | POST /auth/accounts, User và PortalAccess | Đăng nhập đúng vai trò. Danh sách không dùng để xem lại PIN. |
| rooms | Thay tập mã phòng, không tăng revision | Chờ tải lại quyền. Phòng công cộng không cần cấp. Không đổi quyền API lâm sàng. |
| reset | Đổi hash PIN, tăng revision | Phiên cũ không còn được chấp nhận. Dùng PIN mới, không khôi phục PIN cũ. |
| disable | is_active=false, xóa quyền phòng, tăng revision | Mất quyền. Không có action bật lại trong bộ ba hiện tại. |

**Điểm sửa:** C/EmployeeAccounts.tsx, B/accounts.py, B/models/user.py, B/auth.py. GET /auth/accounts và POST /auth/accounts/{user_id}/action. Không nhầm User đăng nhập với Doctor trong danh mục. Tạo bác sĩ không tạo tài khoản, cấp tài khoản không tự nhận ca. Tài khoản bootstrap lấy từ cấu hình khi mã chưa tồn tại, đổi biến môi trường không phải quy trình reset tài khoản đang có.

### UC16. Xác minh điện thoại và email

1. /check-token nhận số để tìm lượt, /verify xác minh trước khi đọc thông tin riêng. C/PhoneField.tsx, C/RegionPicker.tsx, L/phone.ts, L/region.ts và B/phone_numbers.py xử lý vùng và chuẩn hóa. 18 vùng chọn số không đồng nghĩa 18 thị trường nhận SMS được. Thay số phải chọn lại kênh và bỏ mã cũ.
2. Đọc GET /auth/otp-options. Dùng SMS khi được hỗ trợ, phương án dự phòng cần người dùng chủ động chọn. Không tự gửi đồng thời qua nhiều nhà cung cấp. POST /auth/request-otp rồi /auth/verify-otp. Mã do ứng dụng quản lý có thời hạn 5 phút, không suy ra cùng TTL cho dịch vụ ngoài. Khi kênh không sẵn sàng, kiểm tra cấu hình, giới hạn và đến tiếp đón thay vì bỏ qua xác minh.
3. B/infobip_trial.py giới hạn số được phép, thời hạn thử và trong chế độ quota kiểm tra quyền lợi miễn phí cùng số dư. Không đổi sang gửi trả phí khi hết thử. Xem thêm B/sms_delivery.py, verify_sdk.py, whatsapp_cloud.py. Firebase dùng L/firebase-phone.ts, B/firebase_phone.py, POST /auth/firebase, phiên SDK trong bộ nhớ và signOut sau lấy ID token. Có mã tích hợp không chứng minh nhà cung cấp đang bật hay đã phát tin thành công.
4. Sau đăng nhập, L/auth.ts chọn vé hoạt động, ví gia đình /register?visits=1 hoặc đăng ký. C/EmailVerification.tsx nằm trong vé đúng chủ số, dùng /auth/email/request và /auth/email/verify, B/resend_mail.py. Không phải cơ chế bỏ qua OTP điện thoại. Kiểm thử T/verify-browser.py, B/tests/test_channels.py và các test nhà cung cấp.

## 3. Đặc tả vận hành từ tiếp đón đến tái khám

**Cách đọc:** mỗi UC nêu điều kiện, thao tác, hiệu ứng và kiểm tra nên chạy. Dòng “Vị trí” là điểm bắt đầu sửa. Các mục kiểm tra không mặc định đã chạy ở bản cuối. Các mã HĐ đối chiếu ở cuối chương.

### UC01 • Tiếp nhận, xác minh và cấp số

**Vị trí và lưu ý:** A/register/page.tsx, A/verify/page.tsx, A/reception/page.tsx, C/FamilyVisits.tsx → B/schemas/patient.py (check_family_intake), B/main.py, B/rooms_api.py. Tuổi 1–120, tên tối đa 120, triệu chứng tùy chọn tối đa 1.000 ký tự ở PatientCreate. Test: test_family.py, intake-browser.py.

**Tác nhân:** Người bệnh hoặc người đại diện đã xác thực điện thoại; quầy có quyền staff hoặc admin. HĐ01, HĐ03.

**Luồng chính:** Trên /verify chọn quốc gia và kênh khả dụng. Tự đăng ký qua POST /patients: nhập tên, tuổi, chọn khám ban đầu hoặc một trong sáu khoa ngoại trú gốc nếu đã biết khoa (Nội tổng hợp, Răng hàm mặt, Tim mạch, Tiêu hóa, Chấn thương chỉnh hình, Thần kinh; chỉ chọn khoa đang hoạt động), lý do khám tùy chọn. Vào waiting theo khoa với mức regular. Tại quầy dùng POST /rooms/visits với dịch vụ và khóa chống lặp; lượt vào awaiting_assignment, tiếp tục UC02.

**Gia đình:** Sau vé đầu, chọn đăng ký người thân, xác nhận có quyền và gửi additional_member=true. Cả hai kênh cùng kiểm tra tối đa 5 lượt hoạt động trong ngày trên một số. Tên trùng sau chuẩn hóa không được tự gộp hoặc phân biệt chỉ bằng tuổi. Người giữ phiên OTP thấy và quản lý tất cả vé chung số.

**Kiểm tra:** Gửi lại đúng yêu cầu quầy cùng khóa không sinh vé thứ hai. Không dùng lại khóa cho người khác. Thử mẹ và con, thiếu xác nhận, trùng tên, vượt hạn mức và xếp lại lượt khi đã đủ 5. Khi không thể xác minh, hướng dẫn đến tiếp đón P203, không bỏ qua OTP online.

### UC02 • Chọn phòng lần đầu

**Vị trí và lưu ý:** A/reception/page.tsx → L/rooms.ts (listAwaiting, getSnapshot, createAssignment) → B/rooms_api.py, B/models/room_twin.py. Kiểm tra Assignment.active theo patient_id, không ghép chỉ bằng token_number. Test: test_rooms_api.py.

**Tác nhân:** Quầy, sau UC01 tại quầy. HĐ01. Không áp dụng cho lượt đang làm cận lâm sàng.

**Luồng chính:** GET /rooms/awaiting → GET /rooms/snapshot?service=… → POST /rooms/assignments. Phòng hoạt động, đúng dịch vụ, trong ca, đã nhận ca và còn nhận lượt. Xem thời gian chờ ước tính gồm phần còn lại của lượt đang giữ chỗ và thời gian các lượt phía trước. Nhân viên xác nhận phòng và phiên bản, tạo phân công hiệu lực, chuyển sang waiting.

**Ngoại lệ:** Không có phòng phù hợp thì giữ chờ phân. Phiên bản cũ trả 409: tải lại trước khi chọn. Độ mới tín hiệu là thông tin tham khảo, không phải điều kiện cứng của hàm kiểm tra phòng.

**Kiểm tra:** Hai nhân viên cùng thao tác không tạo hai phân công hiệu lực. Lượt có visit_step=care_pending không xuất hiện ở quầy dù cùng mang trạng thái awaiting_assignment.

### UC03 • Gọi, khám, ưu tiên và kết thúc

**Vị trí và lưu ý:** A/doctor/page.tsx, A/doctor/PriorityReview.tsx, A/doctor/room/page.tsx → B/main.py (transition_status), B/rooms_api.py. Test: test_visit_state.py, test_api.py. Thứ tự gọi tiếp theo khoa: emergency → elderly và pregnant cùng hạng → follow_up → regular, sau đó số tăng dần.

**Tác nhân:** Staff hoặc admin gọi và cập nhật lượt. Chỉ staff xác nhận thay đổi ưu tiên. HĐ04, HĐ05.

**Luồng chính:** Theo khoa dùng /doctor và PUT /patients/{id}/call, /consult, /complete; theo phòng dùng /doctor/room và POST /rooms/visits/{id}/events. Chờ → đã gọi (giữ chỗ) → đang khám → hoàn tất, UC06 hoặc UC10. Không gọi chồng cùng vị trí. Xác nhận đúng người trước khi khám.

**Ưu tiên:** Người bệnh không tự cấp ưu tiên. Staff kiểm tra căn cứ ngoài ứng dụng, có thể đặt tại quầy hoặc PATCH /patients/{id}/priority cho lượt waiting trong ngày với expected_priority. Nếu mức đã đổi, làm mới thay vì ghi đè. Hệ thống không xác minh giấy tờ tự động. Trường hợp cần cấp cứu không chờ số trên ứng dụng.

**Kiểm tra:** Xử lý vắng, bỏ qua, hủy theo trạng thái và kênh; người bệnh hủy đúng vé của mình khi waiting hoặc called. Không cho hoàn tất khi còn chỉ định chưa xong. Xếp lại lượt bị bỏ qua hoặc hủy phải kiểm tra lại hạn mức gia đình.

### UC04 • Chuyển phòng trong khi chờ

**Vị trí và lưu ý:** A/reception/page.tsx, C/DeskTransfer.tsx, C/RoomAlerts.tsx → L/rooms.ts (transferVisit, getJourney) → B/rooms_api.py. Test: coordination-browser.py. Phát loa là thao tác riêng sau giao dịch, không phải điều kiện commit.

**Tác nhân:** Nhân viên quầy có quyền staff hoặc admin. HĐ02, HĐ07. Chỉ khi đang waiting và có phân công nguồn hiệu lực.

**Luồng chính:** Tại /reception, chọn trực tiếp hoặc dùng gợi ý quá tải từ UC08. Chọn đúng lượt, kiểm tra phòng khác cùng dịch vụ, ước tính thời gian chờ từng phòng và số người chờ trước và sau, phiên bản hai phòng. Chọn lý do: quá tải (overload), đóng phòng (closed), người bệnh yêu cầu (request) hoặc khác (other). Khi quầy xác nhận, POST /rooms/assignments/transfer đóng phân công cũ và mở phân công mới. Giữ nguyên ID, khoa, số và giờ đăng ký.

**Phát loa:** Sau khi chuyển thành công, nhân viên bấm “Phát loa” trên phiếu chuyển. Mỗi lần bấm, đọc lại hành trình để xác minh đúng lượt, số, trạng thái waiting và phân công tại phòng đích. Không xác minh được thì dừng. SpeechSynthesis chỉ đọc số thứ tự và phòng đích (tiếng Việt có cả phòng nguồn), không đọc tên hay lý do. Nếu thiếu giọng phù hợp, máy bận hoặc phát lỗi, nhân viên đọc thủ công câu hiển thị.

**Ngoại lệ:** Đã gọi hoặc đang khám thì không dùng thao tác này. Nếu phòng ngừng nhận hoặc dữ liệu đã đổi, làm mới cả hai phòng. Không tạo lượt thay thế.

**Kiểm tra:** Chuyển thành công chỉ còn một phân công hiệu lực. Gửi lại cùng khóa không tăng hàng lần nữa. Thử chuyển lượt đã gọi phải bị từ chối.

### UC05 • Lập và nhận ca phòng

**Vị trí và lưu ý:** A/admin/RoomShifts.tsx (createShift và checkInShift cho ca vừa tạo), A/admin/rooms/page.tsx → L/rooms.ts → B/rooms_api.py. Có API check-in cho staff, không suy ra có màn hình tự nhận mọi ca cho staff. sendRoomSignal là hàm client, không khẳng định có nút riêng ở mọi phòng.

**Tác nhân:** Admin lập ca; staff hoặc admin nhận ca. HĐ08, HĐ04. Cần phòng đã cấu hình từ UC09.

**Luồng chính:** POST /rooms/shifts khai báo khung giờ và khả năng nhận. POST /rooms/shifts/{id}/check-in xác nhận có mặt. POST /rooms/{id}/signal ghi tín hiệu. Quầy kiểm tra lại khả năng nhận trên snapshot trước khi phân.

**Kiểm tra:** Ca chồng giờ không thay ca cũ. Nhận ca lặp không tăng phiên bản vô ích. Tín hiệu ngoài ca không tự tạo ca. Đang có ca không đồng nghĩa với nhận mọi dịch vụ.

### UC06 • Theo dõi chỉ định và trả người bệnh

**Vị trí và lưu ý:** A/doctor/room/page.tsx tạo bước lab với ghi chú tùy chọn. A/doctor/Care.tsx quản lý luồng đi phòng. B/models/room_twin.py (ClinicalStep) khác B/care.py (Handoff, CareSequence). Test: test_care.py, intake-browser.py. Kế hoạch hậu khám đã lưu cũng chặn gửi đi.

**Tác nhân:** HĐ05, HĐ06. Phân biệt hai cơ chế độc lập. Không ghi một chỉ định đồng thời ở cả hai nơi.

**A • Tại phòng:** Staff hoặc admin dùng POST /rooms/visits/{id}/clinical/orders tạo ClinicalStep, visit_step=clinical_pending. POST /rooms/clinical/{step_id}/complete xác nhận từng bước. Không tự giải phóng phòng hoặc đưa vào danh sách /care. Còn bước pending thì chặn kết thúc khám và gửi đi.

**B • Đi phòng chức năng:** Chỉ staff, khi consulting trong ngày. POST /care/{id}/send với expected_department, expected_token và target là p202 (xét nghiệm), p205 (chẩn đoán hình ảnh) hoặc p304 (siêu âm). Có thể thêm `next_targets` theo thứ tự chỉ định (tối đa hai phòng chức năng còn lại, không lặp). Xem quy tắc từng vé tại Việt Nam trong docs/NGHIEP-VU-VN.md. Đóng phân công cũ nếu có, ghi Handoff. Trạng thái awaiting_assignment + care_pending: không gọi ở khoa, không phân phòng ở quầy. Vé hiển thị điểm đến.

**Trả về:** Mở GET /care/pending, lọc phòng và làm mới. Đối chiếu người bệnh, kiểm tra kết quả bên ngoài ứng dụng rồi POST /care/steps/{step_id}/return. Dùng ID bước, không dùng ID lượt. Nếu còn chặng, tạo bước mới cho đúng phòng kế và tiếp tục tạm rời hàng. Chỉ sau chặng cuối mới trở về waiting + returned ở khoa chỉ định với số cũ. Phải gọi và vào khám lại trước khi gửi một chuỗi mới.

**Kiểm tra:** Trả hai lần bị từ chối lần sau. Không tự tăng ưu tiên, không bảo đảm đúng phòng hay bác sĩ cũ. Mỗi lần chỉ đi một đích. Không có kết nối tự lấy kết quả từ máy xét nghiệm.

### UC07 • Vé gia đình, QR và hành trình

**Vị trí và lưu ý:** A/queue/[id]/QueueClient.tsx, A/journey/page.tsx, C/FamilyVisits.tsx, C/TicketQR.tsx, C/TicketScanner.tsx, A/clinic-2d/MyVisit.tsx. B/rooms_api.py (visit_ticket, visit_map_access). Test: test_ticket_qr.py, test_map_access.py. API xác minh QR cho staff/admin nhưng khối quét tại /reception đang điều kiện hóa theo staff.

**Tác nhân:** Người đã xác thực số chung; staff hoặc admin xác minh tại quầy. HĐ03.

**Luồng chính:** GET /patients/mine/active lấy các lượt đang hoạt động. Chọn theo tên, tuổi, khoa và số. GET /patients/{id}/queue-status và GET /rooms/visits/{id}/journey cho biết trạng thái và lịch sử. Khi care_target có giá trị, ưu tiên đường đến phòng chức năng thay vì thời gian chờ khám. Đổi thành viên phải đổi cả vé và bản đồ.

**Cảnh báo đổi phòng:** Khi thẻ trình duyệt đang hiển thị và có mạng, giao diện kiểm tra GET /rooms/my-transfers mỗi 6 giây (thử lại sau 20 giây nếu lỗi). Phiên người bệnh nhận thông báo cho tất cả thành viên cùng số đã xác thực, kể cả khi đang xem vé khác. Chỉ lấy lượt hôm nay còn waiting hoặc called có phân công active sau khi đổi phòng. Đối chiếu ID lượt, số và hai phòng. Đóng chỉ ẩn lần chuyển đó trong thẻ hiện tại (sessionStorage). Nếu chọn xem đường, hệ thống kiểm tra lại đích trước khi mở lộ trình 3D tại /clinic-2d. Nếu không tìm thấy phòng, hỏi quầy.

**QR:** Phiên bệnh nhân đúng số lấy GET /rooms/visits/{id}/ticket. Mã có chữ ký, hạn 120 giây, không chứa tên, số điện thoại hay triệu chứng. Quầy quét camera hoặc ảnh và gửi POST /rooms/visits/qr/verify. Đối chiếu ít nhất hai thông tin nhận diện trước thao tác tiếp. Quét không tự gọi, chuyển hay xác nhận ưu tiên.

**Kiểm tra:** QR có thể quét lại khi còn hạn và hợp lệ; hết hạn thì lấy mã mới. Sai chữ ký, vé hủy hoặc kết thúc không được dùng. Hủy vé con không hủy vé mẹ. Số khác không được xem hành trình. Không nhầm với API /qr cũ dành cho nhân viên.

### UC08 • Giám sát tải và đề nghị phân lại

**Vị trí và lưu ý:** A/reception/twin/page.tsx → L/rooms.ts (openSnapshotStream, getTransferSuggestions) → B/rooms_api.py (snapshot_stream). Có nhánh chuyển sang polling. Test: T/backend-sse-browser, T/reception-suggest-browser. Nếu lỗi stream, kiểm tra header Authorization, quyền và trạng thái tab trước khi tăng tần suất.

**Tác nhân:** Staff, admin và hospital đọc tổng quan qua API; staff hoặc admin lấy đề xuất. HĐ07.

**Luồng chính:** GET /rooms/live, /rooms/snapshot và /rooms/stream cung cấp dữ liệu giám sát. So sánh số chờ, vị trí đang giữ, thời gian dự kiến và tuổi tín hiệu. Khi phòng quá tải, GET /rooms/transfer-suggestions gợi ý phòng thay thế và số phút có thể tiết kiệm. Dùng gợi ý ở /reception chỉ lọc theo phòng nguồn và điền trước phòng đích. Quầy kiểm tra lại từng lượt và thực hiện UC04 nếu phù hợp.

**Kiểm tra:** Đọc đề xuất không di chuyển bệnh nhân. Không lấy dữ liệu mẫu trên bản đồ làm bằng chứng một phòng đang nhận. Bảng tổng hợp không phải danh sách chỉ định; dùng /care/pending cho UC06B.

### UC09 • Cấu hình phòng và quyền

**Vị trí và lưu ý:** A/admin/rooms/page.tsx, A/admin/RoomShifts.tsx → B/rooms_api.py. B/models/room_twin.py giữ phòng, dịch vụ và trạng thái. Quyền tương tác 3D ở B/accounts.py tách biệt. Không chạy seed-demo trên DB thật để chữa thiếu phòng.

**Tác nhân:** Admin cấu hình phòng; hospital quản lý khoa và giờ khám qua cổng bệnh viện. HĐ08.

**Luồng chính:** POST /rooms tạo mã phòng và dịch vụ; GET /rooms/permission-matrix cho staff hoặc admin đối chiếu phân công. Sau đó thực hiện UC05. Mã phòng điều phối phải được đối chiếu vị trí thực tế trước khi dùng sơ đồ mẫu để chỉ đường.

**Kiểm tra:** Staff không được lập ca thay admin. Admin không mặc nhiên có quyền staff đối với /care hoặc thay đổi ưu tiên. Các vai trò bác sĩ, quầy, điều dưỡng và kỹ thuật viên là trách nhiệm nghiệp vụ, chưa phải bốn quyền đăng nhập riêng. Không suy ra mọi API đều khóa theo từng phòng.

### UC10 • Chuyển chuyên khoa trong cùng lượt

**Vị trí và lưu ý:** A/doctor/Care.tsx → B/care.py (send, next_number). B/schemas/patient.py giới hạn sáu khoa: general, dental, cardiology, gastro, orthopedics, neurology. Test: test_care.py. Thêm khoa trên dashboard chưa mở tự đăng ký hay chuyển tới khoa mới ngoài danh sách này.

**Tác nhân:** Chỉ staff trên /doctor. HĐ05 → HĐ03 → HĐ04. Bắt đầu khi đang khám trong ngày và không còn ClinicalStep chờ.

**Luồng chính:** Xác nhận khoa nhận khác khoa hiện tại, thuộc nhóm ngoại trú cho phép và đang hoạt động. POST /care/{id}/send kèm target là mã khoa, expected_department và expected_token. Đóng phân công nguồn nếu có, lưu lịch sử, giữ ID lượt, bảo lưu số cũ để không cấp lại cho người khác và cấp số theo khoa nhận. Trạng thái waiting + referred. Khoa nhận gọi theo UC03, không cần OTP hay đăng ký mới.

**Ngoại lệ:** Đích sai hoặc cùng khoa trả 422. Khoa ngừng hoạt động, dữ liệu nguồn đổi hoặc bước chưa xong trả 409. Tải lại lượt trước khi quyết định tiếp. Không tự đưa trở lại khoa gửi, không dùng nút trả kết quả của UC06B.

**Kiểm tra:** Khoa nhận có thể cấp số trùng giá trị số ở khoa nguồn. Kiểm tra ID, khoa và lịch sử, không chỉ so hai số. Đang chờ đổi phòng cùng dịch vụ phải dùng UC04.

### UC11 • Lập kế hoạch sau khám

**Vị trí và lưu ý:** A/doctor/Aftercare.tsx, C/Medicines.tsx → B/aftercare.py (Create, Medicine, create). Test: test_aftercare.py, test_medicines.py. Tái khám phải có đủ khoa và ngày, 1–90 ngày tới. Kế hoạch không tự kết thúc lượt.

**Tác nhân:** Bác sĩ có quyền staff trên /doctor. HĐ09. Lượt consulting hôm nay, chưa có kế hoạch và không còn ClinicalStep pending.

**Luồng chính:** Đối chiếu ID, khoa và số hiện tại. Nhập mã tham chiếu (rx_ref) của đơn đã ký ở hệ thống ngoài, hoặc chọn ngày và khoa tái khám, hoặc ghi cả hai. POST /aftercare/visits/{patient_id} lưu một kế hoạch cho lượt. Có thể ghi tối đa 20 dòng thuốc theo đơn đã ký: tên, hàm lượng, số lượng nguyên 1–9999, đơn vị và hướng dẫn. Nhà thuốc và chủ số xem cùng danh sách. Không tự đề xuất liều hay ký số. Sau khi chốt, không chuyển khoa, gửi đi, tạo thêm chỉ định, hủy hay bỏ qua lượt. Bác sĩ kết thúc khám riêng theo UC03.

**Kiểm tra:** Mã đơn dài 3–48 ký tự gồm chữ Latin không dấu, chữ số, dấu chấm, gạch dưới hoặc gạch nối. Nếu nhắc tái khám, phải chọn cả ngày từ 1 đến 90 ngày tới và khoa ngoại trú đang hoạt động. Dữ liệu sai trả 422. Nếu lượt đã đổi, còn bước chờ hoặc đã có kế hoạch, tải lại sau lỗi 409, không tạo thêm.

### UC12 • Xác nhận cấp thuốc tại nhà thuốc

**Vị trí và lưu ý:** A/doctor/Aftercare.tsx cho nhân viên. C/MyAftercare.tsx trên trang chủ, vé đã hoàn tất và hộp thoại P405 cho người bệnh. B/aftercare.py (pharmacy, dispense). Phân biệt xem đơn và xác nhận giao. Test: test_aftercare.py.

**Tác nhân:** Nhân viên nhà thuốc có quyền staff trên /doctor. HĐ10.

**Luồng chính:** GET /aftercare/pharmacy chỉ liệt kê lượt completed còn trong thời hạn lưu có đơn pending. Đối chiếu người nhận, lượt và đơn đã ký bên ngoài. Khi giao thuốc, nhập lại đúng mã đơn và xác nhận qua POST /aftercare/visits/{patient_id}/dispense. Hệ thống chuyển sang dispensed và ghi người, thời điểm xác nhận. Gia đình có thể xem trạng thái và mở đường đến P405 khi còn chờ.

**Kiểm tra:** Lượt chỉ có nhắc tái khám không vào hàng nhà thuốc. Mã hợp lệ nhưng không khớp hoặc xác nhận lần hai trả 409. Dừng và đối chiếu lại, không giao thuốc lần nữa.

### UC13 • Đặt, đổi, hủy và tiếp nhận lịch tái khám

**Vị trí và lưu ý:** C/FollowUpBooking.tsx, C/MyAftercare.tsx, C/AppointmentDesk.tsx → B/appointments.py. Test: test_appointments.py, coordination-browser.py. booked trước giờ, due từ giờ hẹn, late sau 30 phút, missed khi qua ngày chưa nhận, checked_in khi đã xác nhận. Endpoint check-in đối chiếu ngày, giờ đã lưu và cờ đã nhận, không bắt phải đúng phút hẹn.

**Tác nhân:** Người bệnh hoặc người đại diện đã xác thực số điện thoại. HĐ11.

**Luồng chính:** Mở mục sau khám trên trang chủ hoặc vé. GET /aftercare/mine trả kế hoạch của các lượt đã hoàn tất cùng số còn trong thời hạn lưu. Chọn đúng thành viên, kiểm tra ngày và khoa tái khám. Chọn giờ từ GET /aftercare/visits/{patient_id}/slots. POST cùng đường dẫn với expected là giờ hiện tại (null nếu chưa có) và time là giờ mới (null để hủy). Mỗi khoa giữ một chỗ cho mỗi khung 30 phút theo giờ OPD, múi giờ IST (UTC+05:30). Ngày và khoa theo chỉ định. Khi trùng hoặc dữ liệu cũ, trả 409 và giữ lịch trước đó. Không cho đặt ngày có nguy cơ hết hạn lưu hồ sơ. Tải .ics trước khi đặt chỉ nhắc cả ngày; sau khi đặt tệp ghi giờ hẹn. Khi đổi hoặc hủy cần cập nhật lịch cá nhân thủ công. Khi cần khám lại, mở /register theo khoa và đăng ký lượt mới.

**Kiểm tra:** Với lượt có ngày tái khám, kiểm tra chức năng tải tệp lịch riêng tư (.ics) và nhập vào lịch cá nhân. Không đưa tên, điện thoại hay mã đơn vào tệp. Lễ tân xem GET /aftercare/appointments?day=YYYY-MM-DD, đối chiếu người đến và xác nhận POST /aftercare/visits/{patient_id}/check-in kèm time đúng ngày hẹn, đúng giờ đã lưu. Sau xác nhận không đổi hoặc hủy được. Không tự cấp số.

### Mười một luồng hoạt động theo vai trò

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

## 4. Các màn hình bổ trợ và bản đồ

### UC17. OPD công khai và quản trị

| Trang | Người dùng làm gì | Nguồn, lỗi thường gặp và điểm sửa |
|---|---|---|
| /opds | Xem tình hình khoa, giờ, tải và số đang gọi khi có. Dùng thông tin cập nhật trước khi đi. | A/opds/page.tsx, GET /opds. Phân biệt đang tải, dữ liệu rỗng, dữ liệu cũ và lỗi mạng. Không suy từ số công khai ra danh tính. |
| /journey | Nhập ID lượt, xem diễn tiến, làm mới khi cũ | A/journey/page.tsx và useSnapshotExpiry.ts, L/rooms.ts. ID không phải số thứ tự. Không dùng trạng thái cache để ra quyết định chuyển. |
| /hospital | Quản lý khoa, bật/tắt, sửa giờ OPD, thêm/sửa bác sĩ, chuyên môn, phòng, trạng thái | A/hospital/page.tsx, B/main.py nhóm hospital, B/appointments.py protect_bookings. Thử thay giờ xung đột lịch đã đặt. Doctor.room_number không tự tạo Room hoặc hình 3D. |
| /admin | Xem tổng quan, tải theo khoa, phân tích, xuất CSV hôm nay và quản lý tài khoản | A/admin/page.tsx, B/main.py nhóm admin. Đối chiếu cùng ngày IST. Bảo vệ CSV như dữ liệu riêng. Phần /demo/overview riêng với lượt đang khám, xem B/import_demo_data.py, B/models/demo.py. |
| /privacy | Đọc thông tin sử dụng dữ liệu | A/privacy/page.tsx. Khi đổi nhà cung cấp, thời hạn lưu hay quyền dùng số chung phải rà lại nội dung. Trang này không chứng minh tuân thủ pháp lý. |

**Giao diện chung:** L/i18n.tsx và các tệp vi-core, vi-clinic, es, fr, zh, clinic2d-i18n. Sáu ngôn ngữ Việt, Anh, Hindi, Pháp, Tây Ban Nha, Trung giản thể. Đổi vùng không đổi ngày nghiệp vụ. A/globals.css, C/LanguageSwitcher.tsx, SkipLink, StatusScreen, L/fetch-state.ts phụ trách hiển thị, nội dung chờ/lỗi và truy cập bàn phím. Đã có các đợt sửa tràn 320px, tên dài, tương phản, focus, thông báo đọc màn hình, đồng bộ query và metadata. Không coi đó là chứng nhận WCAG. Thử 320/390/768px và desktop, zoom 200%, bàn phím, cảm ứng, chuỗi dài và thanh phiên hai vai trò.

### UC18. Tìm phòng trên sơ đồ 2D và danh bạ

- /clinic-2d là bản 3D mặc định dù tên URL có “2d”. /clinic-2d/classic mở sơ đồ SVG. Từ đây tìm bằng mã, tên địa phương hoặc dịch vụ, dùng lọc, chọn phòng và xem thông tin. Ví dụ /clinic-2d?room=p102. Thử đổi ngôn ngữ, xóa lọc, tải lại liên kết và quay về. Không suy ra đúng quyền chỉ từ query string.
- Trong A/clinic-2d: Clinic2DClient.tsx quản lý bản vẽ, tương tác và chỉ đường. RoomDirectory.tsx, RoomIdentity.tsx, RoomActions.tsx là nơi đối chiếu danh bạ và hành động theo phòng. L/clinic2d-data.ts chứa hình học, cửa, tên, dịch vụ và số mẫu. L/clinic2d-i18n.ts xử lý tên bản địa hóa. Khi đổi phòng, kiểm tra cả SVG, 3D, từ khóa, lối vào, điểm cuối, mã API và quyền.
- Thử bàn phím: di chuyển focus vào sơ đồ, kiểm tra viền focus, mở chi tiết rồi Escape. Giữ nhãn đọc được khi phóng to. Khi WebGL lỗi dùng bản classic, không yêu cầu đăng ký lại.

### UC19. Đi bộ ba tầng và tự dẫn

**Cách dùng:** mở /clinic-2d, chọn điểm đến, chuyển giữa tổng quan và đi bộ. WASD di chuyển, Q/E xoay, rê/kéo để nhìn, L khóa điều khiển nhìn bằng chuột, F toàn màn hình. Có joystick, tốc độ 1×/3×/5× và tăng tốc Shift. Dùng thanh công cụ, đổi bố cục nổi/neo, cài camera, đồ họa. Chọn tuyến, quan sát điểm rẽ, ngắt tự dẫn bằng thao tác thủ công, thử thang máy/cầu thang và chọn tầng. Khoảng cách theo tuyến khác đường chim bay.

| Sửa gì | File dưới A/clinic-2d | Kiểm tra lại |
|---|---|---|
| Vòng đời khung, chọn mục tiêu, mất đồ họa | Clinic3DClient.tsx, MapSettings.tsx, clinic3d/ClinicSceneR3F.tsx và Graphics.tsx | Đổi chế độ, fullscreen, reload, không mất nút thoát |
| Góc nhìn, avatar, tốc độ, va chạm | clinic3d/controls.ts, cameraRig.tsx, Avatar.tsx, sceneSpec.ts, walkSpace.ts | Chạy nhanh qua cửa đang mở và cửa khóa, góc tường, ghế, kính |
| Lập tuyến và dừng đúng cửa | AutoRoute.tsx, WalkActions.tsx, clinic3d/walkPlanner.ts, lineOfSight.ts | Đổi đích giữa đường, checkpoint, không xuyên vách, không kéo người về vị trí cũ |
| Đổi tầng, thang, hành lang, ghế | Transit.tsx, bộ chọn tầng, clinic3d/levels.ts, wards.ts, Wings.tsx, UpperDoors.tsx | B01–B36 và C01–C36 là 72 phòng ảo, không gửi mã phụ khu vào API xếp hàng |
| Thiết bị và cửa | AssetDialog.tsx, WardObjects.tsx, interactions.ts, clinic3d/Doors.tsx, doorPhysics.ts, furnitureSpec.ts, furniture3d.tsx | Tầm nhìn, cửa trượt/cuốn, tương tác gần, thao tác lại không xuyên vật cản |

**Test có sẵn:** T/walk-routes.mjs, walk-advanced.py, walk-look-browser.py, walk-speed-browser.py, door-physics.mjs, clinic-clearance.cjs, transit-browser.py, transit-click.py, quick-floor.py, checkpoint-browser.py và map-settings.py. Đọc đầu file trước khi chạy vì URL, port và giả lập khác nhau.

### UC20. Vé thật, bảng gọi, quyền cửa và tuyến mẫu

1. Chọn vé ở MyVisit.tsx. Xem đích đang được máy chủ trả, không tin riêng ID trong URL hay queueless.selectedVisit. RoomBoard.tsx, CallTicker.tsx và clinic3d/CallDisplays.tsx hiển thị thông tin gọi. C/CarePreview.tsx và sampleCatalog.ts cung cấp 16 tuyến mẫu ở phụ lục. Tham quan không sinh chỉ định hoặc quyền vào phòng.
2. **Chủ vé:** GET /rooms/visits/{patient_id}/map-access kiểm tra sở hữu và lượt còn hiệu lực. Khi called/consulting cần phân công active để trả mã phòng. Khi care_pending chỉ trả đích chức năng hiện tại. waiting thông thường không phải giấy mời. Không trả mã không có nghĩa mất vé. Không mở cửa bằng cách tự sửa query.
3. **Nhân viên:** useRoomAccess.ts lấy GET /auth/map-access khi không ở chế độ bệnh nhân, làm mới khoảng 15 giây khi tab hoạt động, bỏ quyền cache khi không lấy được dữ liệu. Nếu đăng nhập cả hai, không hợp quyền. Thoát bệnh nhân để dùng quyền nhân viên. B/accounts.py phân biệt mã cấp được và tiện ích công cộng. Quyền này không phải ACL hồ sơ y tế. Xem T/room-invitation.py, room-directory.py, accounts-browser.py.
4. **Gợi ý tiếng Việt:** đối chiếu người đi cùng, hồ sơ cũ, diện khám và lý do đến theo vé, không xác minh bảo hiểm, không tự tạo ưu tiên. P405 chỉ là đích cấp thuốc khi có đơn phù hợp. Đọc docs/NGHIEP-VU-VN.md. Nếu mã cơ sở không khớp sơ đồ thì xác nhận với quầy, không tự đổi phân công theo mô hình.

### UC21. Tương tác môi trường, riêng tư và mô phỏng

- Kiosk và bảng có thể dẫn đến thao tác thật như xác minh, đăng ký, mở vé. Phân biệt với ngồi ghế, giường, tủ, kính, HVAC, sân vườn, xe cứu thương và cổng cuốn. Locker.tsx dùng sessionStorage cho mô phỏng. TransferRide.tsx không gọi xe hay chuyển hồ sơ. WeatherBar.tsx và clinic3d/Atmosphere.tsx, Glass.tsx, Hvac.tsx không điều khiển thiết bị thật.
- Presence.tsx và B/presence.py: tham gia phản ứng ẩn danh theo lựa chọn, POST /map/presence. TTL 15 giây, tối đa 512 khách trong bộ nhớ tiến trình, khoảng cách cử chỉ 3 giây. Không dùng để điểm danh, kiểm đếm bệnh nhân hay xác minh vị trí. Kiểm tra từ chối tham gia, hai tab, offline và hết hạn. T/climate-social.py, environment-browser.py, asset-actions.py, clinic-stations.py, B/tests/test_presence.py.

### Tình huống bàn giao hay nhầm trên bản đồ

| Người thử thấy gì | Kiểm tra hôm nay | Cách xử lý |
|---|---|---|
| Đã chọn P102 nhưng cửa khóa | So sánh vai trò đang hiển thị, GET /auth/map-access hoặc mã do visit_map_access trả | Nếu đang ở chế độ bệnh nhân thì chọn vé đúng. Chỉ dùng quyền nhân viên khi đã thoát phiên bệnh nhân. |
| Có số gọi nhưng không có hướng mở phòng | Đối chiếu patient_id, phân công active và mã phòng trên sơ đồ | Gọi theo khoa có thể không gắn một phòng. Không suy ra cửa từ số thứ tự. |
| Tuyến mẫu đi qua BHYT hoặc nhà thuốc | Xác định đang xem sample hay vé thật | Chuyển sang vé đúng, chỉ theo kế hoạch được xác nhận. Không ghi chỉ định dựa trên sample. |
| Nhấn đi thang nhưng danh sách chờ không đổi | Kiểm tra đang ở tầng B/C của mô hình | Di chuyển avatar chỉ thay đổi mô phỏng. Đổi phòng chờ thực hiện UC04. |
| Bệnh nhân rời máy quầy | Kiểm cả hai nút thoát, thử tab thứ hai và Back | Không dựa vào việc đóng riêng modal hoặc chuyển về trang chủ. |

## 5. Kiến trúc và hợp đồng dữ liệu

**Đường đi một thao tác:** trang Next.js → L/auth.ts hoặc L/rooms.ts → L/api.ts → FastAPI, kiểm token và quyền → handler nghiệp vụ → SQLAlchemy → trả HTTP → UI làm mới. Trang tĩnh vẫn cần API chạy. Không dùng biến NEXT_PUBLIC để chứa khóa riêng. Tên thư mục backend_rust không có nghĩa bản Render đang dùng Rust. Dùng backend/main.py cho hệ đang bàn giao. Xem docs/ACTIVE-BACKEND-SCOPE.md trước khi chọn đích sửa.

| Đối tượng | Quan hệ và điểm kiểm tra | File dưới backend |
|---|---|---|
| Patient | Một dòng là một lượt, không phải hồ sơ người duy nhất. id ổn định, phone dùng chung, token_number gắn ngày và khoa, status khác visit_step. | models/patient.py, schemas/patient.py, main.py |
| Department, OPDSchedule, Doctor | Danh mục và giờ, trạng thái hoạt động, bác sĩ. Tách khỏi tài khoản và đồ họa. | models/department.py, opd_schedule.py, doctor.py |
| Room, RoomService, RoomShift, RoomState | Phòng, dịch vụ, ca, trạng thái và phiên bản. Xem snapshot trước khi ghi. | models/room_twin.py, rooms_api.py |
| Assignment, RoomEvent, ClinicalStep | Giữ lịch sử khi đổi phòng, không sửa đè phân công cũ. ClinicalStep lưu bước tại phòng. | models/room_twin.py |
| Handoff, CareSequence | Đích hiện tại, nguồn, số bảo lưu, các chặng còn lại. | care.py |
| Aftercare, AftercareMedicine, Appointment | Kế hoạch theo lượt, nhiều dòng thuốc, lịch và thông tin nhận hẹn. | aftercare.py, appointments.py |
| User, PortalAccess, RevokedSession | Tài khoản, quyền bản đồ, revision và phiên thu hồi. | models/user.py, accounts.py, auth.py |
| DemoVisit và nhóm demo | Dữ liệu lịch sử minh họa. Không lấy để đánh giá hàng chờ hiện tại. | models/demo.py, import_demo_data.py |

### Máy trạng thái cần giữ

| Trước | Thao tác | Sau và lưu ý |
|---|---|---|
| Mới tại quầy | Phân phòng | awaiting_assignment → waiting nếu không phải care_pending |
| waiting | Gọi | called. Gọi tiếp theo khoa sắp ưu tiên và số, không phải xếp theo khoảng cách bản đồ. |
| called | Bắt đầu | consulting. Luồng chuẩn cần bước này dù API khoa cho phép complete từ called. |
| consulting | UC06B / UC10 | Giữ tạm ngoài hàng rồi trả số cũ / chuyển ngay sang hàng khoa nhận |
| called hoặc consulting | Hoàn tất theo khoa | completed. Không tự cấp thuốc, tạo lịch hay vé mới. |
| waiting hoặc called | Hủy theo khoa | cancelled. Chủ vé phải đúng quyền. Hủy chờ phân tại quầy dùng nhánh sự kiện phòng. |
| waiting, called hoặc consulting | Skip theo khoa | skipped nếu qua điều kiện. Kiểm tra kế hoạch đã lập và bước chưa xong trước khi xử lý. |
| skipped hoặc cancelled | Requeue | waiting sau kiểm tra lại ngày và gia đình. Không áp dụng completed. |

**Không dùng bảng trên thay cho điều kiện của từng handler.** Hai kênh cập nhật khác nhau. /rooms/visits/{id}/events hỗ trợ call, consult, complete, skip, cancel, absent. Kiểm tra phân công đang hiệu lực và phiên bản phòng. Cùng thao tác ở /patients và /rooms không nhất thiết có cùng điều kiện. Giữ khóa chống lặp cho cùng ý định, không gửi lại một lệnh ghi mù sau timeout. Khi 409 đọc lại bản ghi gốc trước khi cập nhật. Kiểm tra ngày theo IST, không theo ngày của máy người dùng.

### Quy ước lỗi khi hỗ trợ

- 401: kiểm tra hạn, thu hồi, tài khoản bị khóa hoặc reset. Đăng nhập lại đúng loại. 403: đối chiếu endpoint và vai trò, không chỉ nhìn sidebar. 404: kiểm tra ID và quyền sở hữu, không dò ID người khác. 409: dữ liệu đã thay đổi, trùng lượt, hết suất hoặc sai trạng thái. 422: kiểm kiểu, tên trường, mã khoa, ID bước. 429: dừng gửi và tuân thủ thời gian chờ.
- UI trống: kiểm tra /live, /ready, /health, Network, URL API lúc build, CORS, HTTP và ngày vận hành. Nếu chỉ tải lại vé bị lỗi, kiểm frontend/public/_redirects và out/queue/active.html. Nếu chỉ Twin chậm, kiểm /rooms/stream, nhánh polling, tín hiệu gần nhất và kết nối. Không in Bearer, QR, tên hay số điện thoại vào log hỗ trợ.
- Lệch ngày: B/main.py và B/rooms_api.py dùng UTC+05:30, B/appointments.py nhập mốc này, L/auth.ts dùng Asia/Kolkata. UTC lưu trữ và ngày bệnh viện khác nhau. Không sửa riêng ngôn ngữ để đổi sang giờ Việt Nam. Kiểm tra bộ lọc hôm nay, dọn dữ liệu, uniqueness, lịch và CSV cùng lúc.

## 6. Dựng môi trường, phát hành và quay lui

### Local trên Bash/WSL

Từ gốc repo. Dùng môi trường sạch, không nạp biến production. Ví dụ dưới tạo DB mới trong thư mục tạm và không bật dịch vụ trả phí. Dùng Python 3.12 như lượt pytest, Node tương thích Next đã khóa trong frontend/package-lock.json. Chạy từng terminal riêng. Dừng bằng Ctrl+C. Nếu đã có clone đang làm dở, kiểm git status trước, không reset hay xóa DB.

~~~bash
# Terminal 1, repo root
git status -sb
git log -1 --oneline
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements-dev.txt
export APP_ENV=dev FRONTEND_ORIGINS=http://localhost:3000
export DATABASE_URL="sqlite:///$(mktemp -d)/demo.db"
export AUTH_SECRET="$(python -c 'import secrets;print(secrets.token_hex(32))')"
# Chỉ test local. Dùng mã và PIN thử riêng theo backend/.env.example.
export OTP_DEBUG=true
cd backend
python -m uvicorn main:app --host 127.0.0.1 --port 8000 --workers 1
~~~

~~~bash
# Terminal 2, repo root
cd frontend
npm ci
NEXT_PUBLIC_API_URL=http://127.0.0.1:8000 NEXT_PUBLIC_SITE_URL=http://localhost:3000 npm run dev
# Mở http://localhost:3000/sections. Không trộn localhost với 127.0.0.1 cho origin UI.
~~~

**Biến cần bàn giao bằng quyền truy cập riêng:** DATABASE_URL PostgreSQL, AUTH_SECRET ổn định, APP_ENV, FRONTEND_ORIGINS, ADMIN_CODE, ADMIN_PIN, STAFF_CODE, STAFF_PIN, HOSPITAL_CODE, HOSPITAL_PIN, PATIENT_RETENTION_DAYS, OTP_DEBUG phải tắt trên production. Khi dùng Infobip, kiểm INFOBIP_TRIAL_TO, INFOBIP_TRIAL_UNTIL (ngày dừng hoặc quota) và sự hiện diện của INFOBIP_API_KEY, không ghi giá trị. Đọc backend/.env.example, frontend/.env.local.example và render.yaml. Đối chiếu cấu hình dịch vụ ngoài theo module đang dùng. Không gửi .env, DB, cookie, log người bệnh hay ảnh chứa mã đăng nhập. Giao qua trình quản lý bí mật, đổi quyền sau khi nhận.

### Kiểm thử và build trước khi phát hành

~~~bash
# Từ repo root, venv đã kích hoạt, không trỏ DB thật
python -m pytest backend/tests -q --tb=short
cd frontend
npm run lint -- --max-warnings=0
STATIC_EXPORT=true NEXT_PUBLIC_API_URL=https://queueless-api-tpwt.onrender.com NEXT_PUBLIC_SITE_URL=https://queueless-3pi.pages.dev npm run build
test -s out/_redirects && test -s out/queue/active.html && test -s out/opds.html
~~~

- Test Playwright Python cần cài playwright và Chromium trong môi trường test riêng. Dùng static server hỗ trợ URL không đuôi .html trên 8794. Tạo FastAPI test riêng trên 8796 với APP_ENV=test, FRONTEND_ORIGINS=http://127.0.0.1:8794, SQLite trống, AUTH_SECRET riêng, ADMIN_CODE=QA-ADMIN và ADMIN_PIN thử cùng giá trị trong tiến trình test. Chạy python tests/accounts-browser.py từ gốc. Để chạy nhánh hai phiên phải cấp QA_PATIENT bằng token test cho số fixture của script, ký trong cùng môi trường test. Không mượn token production. Nếu thiếu biến, script bỏ nhánh này mà không đếm skip.
- Các file *.e2e.ts ở gốc tests có cấu hình e2e.config.ts riêng, không coi chúng là bộ @playwright/test. PostgreSQL concurrency, backfill và database cũ nằm ở backend/tests_pg, đọc README riêng và dùng DB có thể hủy. Kiểm thêm .github/workflows/ci.yml, e2e.yml, security.yml, deploy.yml. Có workflow không chứng minh CI đã xanh trên SHA này.

### Checklist triển khai

1. Xác nhận chủ dự án cấp quyền Git, Cloudflare Pages queueless-3pi, Render và DB. Xác định SHA đồng ý phát hành, sao lưu DB và kiểm khả năng restore trước thay đổi schema. B/main.py gọi Base.metadata.create_all khi khởi động, không có nghĩa tự nâng cấp mọi bảng cũ. Không đồng nhất nhánh Git tien-feature với tên nhánh production main của Pages.
2. Backend trước: root backend, cài requirements.txt, chạy uvicorn main:app --host 0.0.0.0 --port $PORT --workers 1. Đối chiếu render.yaml với cấu hình dịch vụ đang chạy. Một số trạng thái như OTP và presence theo tiến trình. Không tăng workers tùy tiện. Kiểm /ready, /health, CORS và endpoint riêng tư. Không bật OTP_DEBUG cho tiện demo.
3. Frontend sau: kiểm biến NEXT_PUBLIC tại thời điểm build, xuất frontend/out, giữ rewrite /queue/* → /queue/active 200. Triển khai thư mục out vào đúng project Pages. Kiểm URL chính chứ không chỉ URL preview. Xem DEPLOY_CLOUDFLARE.md và DEPLOY_RENDER.md như hướng dẫn, đối chiếu lại đích hiện hành.
4. Smoke test không phá dữ liệu: trang chủ, /sections, /opds, mở URL trực tiếp, đăng nhập test được phép, logout, back, tab thứ hai. Ghi SHA cả hai, deployment ID, giờ, người duyệt. Nếu sai frontend, chọn deployment Pages trước đã biết tương thích. Nếu sai API, chọn bản Render tương thích schema. Không lùi qua thay đổi thu hồi token mà chưa đánh giá phiên cũ. Rollback code không hoàn tác DB. Nếu DB thay đổi, thử restore tách biệt trước và xin phê duyệt thao tác thật.

## 7. Việc còn lại và tiêu chí nhận bàn giao

| Ưu tiên | Việc cần làm | Điều kiện đóng |
|---|---|---|
| P0 trước dữ liệu thật | Chốt ai được xem và ghi theo khoa, phòng, chức trách và đại diện gia đình. Đánh giá localStorage, XSS, thu hồi khi offline và log truy cập. | Có ma trận backend, test chéo hai người, ca hết hạn, session bị thu hồi, máy dùng chung. Không lấy việc giấu nút làm kiểm soát. |
| P0 trước vận hành | Xác nhận PostgreSQL, backup/restore, retention, múi giờ, mã phòng thực, giới hạn kênh OTP và người chịu trách nhiệm trực. | Biên bản phục hồi trên DB tách biệt, kiểm ca qua ngày, đo gửi nhận có phép, sơ đồ được cơ sở xác nhận. |
| P0 bảo trì | GitHub lúc push báo 24 cảnh báo trên nhánh mặc định, trong đó 3 critical, 5 high, 15 moderate, 1 low. Đây không phải số đã xác nhận cho tien-feature. | Kiểm lại cảnh báo cho đúng branch và lockfile, xử lý theo mức ảnh hưởng rồi chạy lại regression. |
| P1 | Kiểm hai quầy cùng thao tác, đổi phòng khi đang gọi, tranh suất, reconnect SSE, mạng yếu và fallback 2D. | Một phân công hiệu lực, không nhân đôi vé, không mất lịch cũ, không hiện dữ liệu người trước. |
| P1 | Phân biệt tài khoản, bác sĩ, ca, quyền 3D. Rà trực quan các trang có nút thoát cũ và thanh mới. | Không có CTA mâu thuẫn, không tràn mobile, thao tác bằng bàn phím, đọc rõ vai trò khi có hai phiên. |
| P2 | Thiết kế tích hợp HIS/LIS, BHYT, nhà thuốc và loa nếu có nhu cầu thật. | Có hợp đồng dữ liệu, môi trường test, đối soát và chủ nghiệp vụ phê duyệt. Không đưa chức năng mô phỏng vào danh sách đã tích hợp. |

**Mốc thay đổi nổi bật để đọc diff:** a2754d3 và 2edf3ec cho nền UI, bd457a4 cho bản đồ, 69323a2 cho hạ tầng, 30bafec và 681b339 cho gia đình, 964f98d và 3a42c86 cho điều phối sau khám, 6d6c584 cho thuốc và lịch, fbe561f và 5cf8a96 cho chuỗi chỉ định, b163862 và 9e2b8d9 cho tầng, 5089f06 cho SMS thử, ca20dbb và 244ae54 cho tài khoản, cd936a1 và d2f546f cho đăng xuất. Phụ lục D liệt kê đầy đủ phạm vi Git đã chọn.

**Người nhận ký xác nhận khi:** mở được repo đúng nhánh, tự dựng được môi trường sạch, thao tác được cả hai đường vào hàng, phân biệt UC04/06/10, biết thu hồi tài khoản, có quyền xem triển khai và bản sao lưu, có danh sách rủi ro và người phụ trách. Tài liệu này không thay cho việc chuyển quyền hạ tầng.

## 8. Kết quả kiểm thử QueueLess • 30/12/2026

**Mốc:** frontend d2f546f, API cd936a1. Báo cáo lập từ các lần chạy vừa hoàn tất, không cộng các loại kiểm tra khác nhau thành một tỷ lệ đạt.

| Phạm vi | Đạt | Lỗi cuối | Bỏ qua | Flaky | Thời gian |
|---|---|---|---|---|---|
| pytest backend/tests | 354 | 0 | 0 theo tổng kết | Không đo | 106,03 giây |
| Python Playwright, Chromium, tests/accounts-browser.py | 1 kịch bản, 7 mốc PASS | 0 | 0 nhánh nêu dưới | Không đo retry | 22,65 giây cho job gồm dựng API và dừng API |
| Firefox, WebKit | Chưa chạy | Không rõ | Không tính | Không rõ | Không có |
| ESLint, Next static export | Hoàn thành | 0 | Không áp dụng | Không áp dụng | Không ghi tổng |
| HTTP production | 22/22 URL có data-session-bar | 0 ở lượt kiểm cuối | Không áp dụng | Không đo | Không ghi từng URL |

### Chi tiết Playwright

Chromium ở viewport 390 × 844, tiếng Việt, service worker bị chặn. Frontend tĩnh 127.0.0.1:8794, chặn và chuyển yêu cầu API đến FastAPI thử ở 8796 với SQLite riêng. Không dùng OTP thật. Bảy mốc là các lệnh kiểm trong cùng script, không phải bảy test cô lập. Script không xuất JSON từng test, không có thời lượng mỗi bước. Không có căn cứ báo 0 flaky cho toàn hệ thống.

| Mốc | Kỳ vọng đã quan sát |
|---|---|
| Cấp tài khoản | Admin tạo staff, đóng hộp thoại và thấy dòng tài khoản |
| P101 | Staff chưa được cấp, data-room-permitted=false |
| P203 | Phòng công cộng, true |
| P102 | Phòng được cấp, true |
| Đặt lại PIN | Phiên cũ mất quyền khi tải lại, không hiện mã trong nội dung kiểm tra |
| Bệnh nhân và admin đồng thời | Thoát bệnh nhân ở bản đồ, còn phiên admin. Tab khác xóa lựa chọn lượt. Nhánh này cần QA_PATIENT. |
| Đăng xuất admin | Thoát tại /opds, tab admin quay lại login, token cũ gọi /auth/map-access nhận 401. Khách từ /journey bấm đăng nhập đi /sections. |

**Sự cố đã xử lý:** lượt đầu tests/accounts-browser.py:60 gặp “Please use browser.new_context()” do fixture một trang không tạo được tab thứ hai. Đã sửa fixture, chạy lại thành công. Đây là sửa mã kiểm thử, không phải tự retry qua lỗi. pytest còn một cảnh báo deprecation từ Starlette TestClient/AnyIO. Không còn test thất bại trong hai lần chạy cuối nêu trên.

**Kiểm tra triển khai:** Cloudflare Pages ghi nhận đúng commit, Render báo live. POST /auth/logout khi không có thông tin xác thực trả 401. Lượt HTTP đầu với urllib mặc định trả 403. Lượt sau với User-Agent QueueLess-Release-Check/1.0 lấy được HTML có thanh phiên trên 22 đường dẫn. Đây không phải kiểm thử đăng nhập thật trên 22 màn hình. Trang được kiểm: /, /sections, /login/patient, /login/admin, /login/staff, /login/hospital, /doctor, /doctor/room, /admin, /admin/rooms, /reception, /reception/twin, /hospital, /register, /verify, /check-token, /journey, /clinic-2d, /clinic-2d/classic, /opds, /privacy, /queue/active.

**So với trước:** HANDOFF.md từng ghi 319 pytest. Lần mới 354, tăng 35 trường hợp đạt, không chứng minh tỷ lệ lỗi giảm vì phạm vi đã thay đổi. Không có chuỗi JSON Playwright cùng cấu hình để tính xu hướng retry. Không có bảng đo tốc độ nhiều trình duyệt.

**Việc cần chạy sau bàn giao:** backend/tests_pg trên PostgreSQL riêng, quy trình hai quầy tranh cùng lượt, đặt cùng suất, thử mất mạng giữa lúc logout, cấp lại quyền khi stream còn mở, QR hết hạn, mốc nửa đêm IST, OTP thật có phê duyệt, thiết bị cảm ứng thật và cả Firefox/WebKit. Lưu artifact CI đã che dữ liệu riêng. Không đẩy báo cáo ra dịch vụ nhắn tin bên ngoài.

## Phụ lục A. Trang và tệp vào

Tính từ frontend/app. [section] sinh bốn cổng. [id] dùng trang tĩnh active và rewrite. Không đếm các trang lỗi là use case.

| Đường dẫn | File |
|---|---|
| /admin | admin/page.tsx |
| /admin/rooms | admin/rooms/page.tsx |
| /check-token | check-token/page.tsx |
| /clinic-2d/classic | clinic-2d/classic/page.tsx |
| /clinic-2d | clinic-2d/page.tsx |
| /doctor | doctor/page.tsx |
| /doctor/room | doctor/room/page.tsx |
| /hospital | hospital/page.tsx |
| /journey | journey/page.tsx |
| /login/[section] | login/[section]/page.tsx |
| /opds | opds/page.tsx |
| / | page.tsx |
| /privacy | privacy/page.tsx |
| /queue/[id] | queue/[id]/page.tsx |
| /reception | reception/page.tsx |
| /reception/twin | reception/twin/page.tsx |
| /register | register/page.tsx |
| /sections | sections/page.tsx |
| /verify | verify/page.tsx |

## Phụ lục B. Chỉ mục HTTP và điểm sửa

Trích decorator FastAPI và đăng ký logout tại mốc mã. Đường dẫn tương đối với API, không gồm docs tự sinh hoặc middleware. Mở file trong backend tại dòng khai báo rồi xem dependencies, model và nhánh lỗi. Danh sách không đồng nghĩa mọi API đều có nút UI.

### main.py • 41 thao tác

| HTTP | URL | Hàm:dòng |
|---|---|---|
| POST | /auth/logout | auth.sign_out via main:795 |
| GET | / | home:1168 |
| GET | /live | live:1176 |
| GET | /health | health:1182 |
| GET | /ready | ready:1229 |
| GET | /auth/otp-options | otp_options:1239 |
| POST | /auth/request-otp | request_otp:1264 |
| POST | /auth/verify-otp | verify_otp:1299 |
| POST | /auth/firebase | firebase_sign_in:1311 |
| POST | /auth/email/request | request_email:1335 |
| POST | /auth/email/verify | verify_email:1349 |
| POST | /auth/staff-login | staff_login:1375 |
| GET | /departments | get_departments:1409 |
| GET | /doctors | get_doctors:1414 |
| PUT | /doctors/{doctor_id}/toggle-availability | toggle_doctor_availability:1436 |
| POST | /patients | create_patient:1457 |
| GET | /opds | get_opd_status:1574 |
| GET | /patients | get_patients:1696 |
| GET | /patients/mine/active | my_active_visits:1792 |
| GET | /patients/by-phone/{phone} | get_patient_by_phone:1798 |
| GET | /patients/{patient_id} | get_patient:1845 |
| PATCH | /patients/{patient_id}/priority | update_patient_priority:1866 |
| PUT | /patients/{patient_id}/call | call_patient:1895 |
| PUT | /patients/{patient_id}/consult | consult_patient:1946 |
| PUT | /patients/{patient_id}/complete | complete_patient:1962 |
| PUT | /patients/{patient_id}/skip | skip_patient:1980 |
| PUT | /patients/{patient_id}/cancel | cancel_patient:1997 |
| PUT | /patients/{patient_id}/requeue | requeue_patient:2015 |
| PUT | /patients/call-next | call_next_patient:2110 |
| GET | /patients/{patient_id}/queue-status | get_queue_status:2181 |
| GET | /admin/overview | get_admin_overview:2312 |
| GET | /admin/department-load | get_department_load:2376 |
| GET | /admin/analytics | get_admin_analytics:2483 |
| GET | /admin/export/today.csv | export_today_csv:2606 |
| GET | /demo/overview | get_demo_overview:2676 |
| GET | /hospital/overview | get_hospital_overview:2981 |
| POST | /hospital/departments | create_hospital_department:3022 |
| PUT | /hospital/departments/{department_id} | update_hospital_department:3049 |
| PUT | /hospital/departments/{department_id}/schedule | update_hospital_schedule:3082 |
| POST | /hospital/doctors | create_hospital_doctor:3133 |
| PUT | /hospital/doctors/{doctor_id} | update_hospital_doctor:3161 |

### rooms_api.py • 26 thao tác

| HTTP | URL | Hàm:dòng |
|---|---|---|
| POST | /rooms | create_room:824 |
| GET | /rooms | list_rooms:898 |
| POST | /rooms/shifts | create_shift:935 |
| POST | /rooms/shifts/{shift_id}/check-in | check_in_shift:1003 |
| GET | /rooms/snapshot | get_snapshot:1048 |
| GET | /rooms/live | get_rooms_live:1098 |
| GET | /rooms/transfer-suggestions | get_transfer_suggestions:1111 |
| GET | /rooms/awaiting | list_awaiting:1116 |
| GET | /rooms/{room_id}/queue | room_queue:1150 |
| POST | /rooms/visits | create_reception_visit:1194 |
| POST | /rooms/assignments | create_assignment:1296 |
| POST | /rooms/assignments/transfer | transfer_visit:1420 |
| POST | /rooms/visits/{patient_id}/events | record_visit_event:1588 |
| GET | /rooms/visits/{patient_id}/journey | get_journey:1924 |
| GET | /rooms/permission-matrix | permission_matrix:2048 |
| POST | /rooms/seed-demo | seed_demo:2069 |
| POST | /rooms/{room_id}/signal | room_signal:2138 |
| GET | /rooms/visits/{patient_id}/qr | visit_qr:2179 |
| GET | /rooms/visits/{patient_id}/map-access | visit_map_access:2205 |
| GET | /rooms/visits/{patient_id}/ticket | visit_ticket:2229 |
| GET | /rooms/my-transfers | my_transfers:2241 |
| POST | /rooms/visits/qr/verify | verify_qr:2269 |
| POST | /rooms/visits/{patient_id}/clinical/orders | create_clinical_order:2328 |
| POST | /rooms/clinical/{step_id}/complete | complete_clinical:2351 |
| GET | /rooms/visits/{patient_id}/clinical/orders | list_clinical_orders:2387 |
| GET | /rooms/stream | get_snapshot_stream:2453 |

### accounts.py • 4 thao tác

| HTTP | URL | Hàm:dòng |
|---|---|---|
| GET | /auth/map-access | map_access:67 |
| GET | /auth/accounts | accounts:73 |
| POST | /auth/accounts | create:93 |
| POST | /auth/accounts/{user_id}/action | change:113 |

### care.py • 3 thao tác

| HTTP | URL | Hàm:dòng |
|---|---|---|
| POST | /care/{patient_id}/send | send:101 |
| GET | /care/pending | pending:143 |
| POST | /care/steps/{step_id}/return | return_results:154 |

### aftercare.py • 5 thao tác

| HTTP | URL | Hàm:dòng |
|---|---|---|
| POST | /aftercare/visits/{patient_id} | create:109 |
| GET | /aftercare/visits/{patient_id} | visit:159 |
| GET | /aftercare/mine | mine:175 |
| GET | /aftercare/pharmacy | pharmacy:182 |
| POST | /aftercare/visits/{patient_id}/dispense | dispense:189 |

### appointments.py • 4 thao tác

| HTTP | URL | Hàm:dòng |
|---|---|---|
| GET | /aftercare/visits/{patient_id}/slots | available:141 |
| POST | /aftercare/visits/{patient_id}/slots | reserve:146 |
| GET | /aftercare/appointments | appointments:170 |
| POST | /aftercare/visits/{patient_id}/check-in | check_in:179 |

### presence.py • 1 thao tác

| HTTP | URL | Hàm:dòng |
|---|---|---|
| POST | /map/presence | presence:71 |

## Phụ lục C. Phòng và tuyến tham quan

Mã P từ frontend/lib/clinic2d-data.ts. Tên trên sơ đồ không phải danh mục đăng ký, lịch trực hay bằng chứng phòng đang mở. Các điểm B/C chỉ tồn tại ở mô hình mở rộng.

| Mã | Tên trên sơ đồ | Mã | Tên trên sơ đồ |
|---|---|---|---|
| P001 | Tiêm chủng & Phòng ngừa | P401 | Mắt |
| P002 | Phòng lấy máu | P402 | Tai Mũi Họng |
| P003 | Phòng truyền dịch | P403 | Răng Hàm Mặt |
| P004 | Bàn thông tin & Hướng dẫn | P404 | Sảnh chính & Cổng vào |
| P005 | Căn-tin bệnh viện | P405 | Nhà thuốc bệnh viện |
| P006 | Tổng đài & Hỗ trợ từ xa | P406 | Da liễu |
| P101 | Nội tổng quát | P501 | Cơ xương khớp |
| P102 | Tim mạch | P502 | Nội tiết & Đái tháo đường |
| P103 | Hô hấp | P503 | Y học cổ truyền & Vật lý trị liệu |
| P104 | Thần kinh & Đột quỵ | P504 | Sức khỏe tâm thần |
| P105 | Tiêu hóa | P505 | Dinh dưỡng & Tiết chế |
| P106 | Hội trường & Đào tạo | P506 | Khám tiền phẫu & Gây mê |
| P201 | Nhi khoa | P601 | Hồi sức tích cực (ICU) |
| P202 | Xét nghiệm (Lab) | P602 | Phòng mổ / Phẫu thuật |
| P203 | Tiếp đón & Đăng ký | P603 | Hồi tỉnh & Hậu phẫu |
| P204 | Bảo hiểm y tế (BHYT) | P604 | Cấp cứu (ER) |
| P205 | Chẩn đoán hình ảnh | P605 | Đơn vị hồi sức tim mạch (CCU) |
| P206 | Ngoại tổng quát | P606 | Phòng sốc & Hồi sức cấp cứu |
| P301 | Sản phụ khoa | P701 | Ngân hàng máu |
| P302 | Khám theo yêu cầu (VIP) | P702 | Lưu trữ hồ sơ |
| P303 | Phòng chờ lớn | P703 | Tiệt khuẩn trung tâm |
| P304 | Siêu âm & Thăm dò chức năng | P704 | Phòng truyền dịch mở rộng |
| P305 | Nội soi chẩn đoán | P705 | Phòng trực bác sĩ ca đêm |
| P306 | Chấn thương chỉnh hình | P706 | Khám sức khỏe tổng quát |

### 16 ví dụ trong sampleCatalog.ts

Đọc từ trái sang phải. Mã lặp là chặng quay lại. Không dùng làm hướng dẫn điều trị.

| Tuyến | Điểm theo thứ tự |
|---|---|
| 1 | P404 → P203 → P204 → P303 → P101 → P202 → P101 → P405 |
| 2 | P404 → P203 → P303 → P101 |
| 3 | P404 → P203 → P303 → P101 → P205 → P101 |
| 4 | P404 → P203 → P303 → P101 → P405 |
| 5 | P404 → P203 → P303 → P102 → P304 → P102 |
| 6 | P404 → P203 → P303 → P103 → P205 → P103 |
| 7 | P404 → P203 → P303 → P201 → P202 → P201 → P405 |
| 8 | P404 → P203 → P303 → P301 → P304 → P301 |
| 9 | P404 → P203 → P303 → P306 → P205 → P306 |
| 10 | P404 → P203 → P204 → P303 → P502 → P202 → P502 → P405 |
| 11 | P404 → P203 → P303 → P401 |
| 12 | P404 → P203 → P303 → P402 → P405 |
| 13 | P404 → P203 → P303 → P403 → P205 → P403 |
| 14 | P404 → P203 → P303 → P101 → P303 → P102 |
| 15 | P404 → P203 → P303 → P706 → P002 → P706 |
| 16 | P404 → P203 → P303 → P105 → P304 → P202 → P105 → P405 |

## Phụ lục D. Nhật ký thay đổi có thể tra cứu

Phạm vi Git 34b07f2..d2f546f, theo thứ tự git log --reverse. Bao gồm các đợt kế thừa, test và tài liệu trong nhánh, không quy mọi commit cho một người. Tiêu đề gốc để tra cứu, không dùng làm chứng nhận đã chạy. Dùng git show --stat SHA để xem file, git show SHA -- đường/dẫn để xem bản vá. Mốc trước đó: 46fa534 tạo hệ thống, 3dddbee hàng đợi, 9ecb3cc i18n và truy vấn, 16fd99d cổng, cfa45ca dữ liệu lịch sử, b1aad92 và e9b36dd xuất tĩnh.

| SHA | Ngày Git | Nội dung commit |
|---|---|---|
| 1eb5900 | 2026-12-13 | chore: push full system to tien-feature via MCP (batch start) |
| 7fa6c8c | 2026-12-13 | feat: publish full system (backend + UI/UX + frozen 2D) to tien-feature |
| a2754d3 | 2026-12-19 | feat(ui/ux/i18n): clinic 2D route, i18n 672 keys, palette tokens, per-route metadata, a11y hardening |
| 2edf3ec | 2026-12-19 | feat(frontend): bring 5 restored routes to project standard (a11y, palette, contrast, metadata, i18n P1, 3D cleanup) |
| eb5f482 | 2026-12-19 | docs(handoff): record P1 i18n application, build QK_99mOnGPE3v9aOyvMri and push 2edf3ec |
| 3b84f98 | 2026-12-19 | fix(seo): add QueueLess brand suffix to 3 nested route titles (build HDdzPgse8x47c3RdxlnBl) |
| 9efe229 | 2026-12-19 | feat(i18n): add 97 P2/P3 keys for the 5 restored routes (EN=HI=837) |
| 5581e07 | 2026-12-19 | feat(i18n): apply P2/P3 keys to the 5 restored routes (186 sites, 172 keys); build DAv1o8FKEJUwPGkxxu5qA |
| b230017 | 2026-12-19 | docs(handoff): record P2/P3 i18n application and build DAv1o8FKEJUwPGkxxu5qA |
| baddf17 | 2026-12-19 | fix(ui/3d/ux): repair hidden bugs across 3D, 2D, staff consoles and public pages |
| 54a7189 | 2026-12-19 | docs(handoff): record round 76 hidden-bug fixes and build wNJmzLKm5EUoMTaZbOy06 |
| 57b1bb8 | 2026-12-19 | fix(ux): browser-tested round - opds mobile overflow, doctor complete guard, reception filter, switchers, privacy lang |
| acc007a | 2026-12-19 | docs(handoff): real-user browser test session, round 77 fixes and build wRME8fhkQwGcz514OCbm8 |
| cdd52b4 | 2026-12-19 | docs(handoff): compress context into CONTEXT_DIGEST_2026-12-19 and refresh RESUME |
| ffc263b | 2026-12-19 | fix(ux): deep-test round - doctor Call Now guard, cancel confirm copy, opds 320px card, friendly network errors |
| 3688ef5 | 2026-12-19 | docs(handoff): record deep-test round 78, build X5B1GcLlQPLmCyKB7ZmSQ and refresh digest |
| 407113b | 2026-12-19 | fix(ux): phase-2 deep tests - hospital 320/360 overflow, inline confirms replace window.confirm |
| a47a885 | 2026-12-19 | docs(handoff): record phase 2 deep tests, build 4x8EnjQZyVlMR7oWbyHuz and update digest |
| 882c94c | 2026-12-19 | docs(handoff): refresh RESUME to phase 2 state (build 4x8EnjQZyVlMR7oWbyHuz, dict 841) |
| a713876 | 2026-12-19 | fix(ux): long unbroken patient names no longer overflow reception/journey; twin signal age in minutes; admin flow status |
| 96b61d9 | 2026-12-19 | docs(handoff): record phase 3 long-name overflow fixes, build MXc-YcL3GhcjBf6DaI9MK and digest update |
| 6120793 | 2026-12-19 | docs(handoff): session close §44 - final state, build MXc-YcL3GhcjBf6DaI9MK, clean tree |
| ed011bb | 2026-12-20 | fix(i18n): localize department names in doctor/hospital/admin consoles; refresh CLAUDE.md for Next 16 and quality bar |
| 18cc6b7 | 2026-12-20 | docs(handoff): record session 2026-12-20 dept i18n + CLAUDE.md, build afc5rR8cVZHZmqIxUOLXt |
| 9c19e60 | 2026-12-20 | fix(a11y): trap focus inside the aria-modal edit-doctor dialog |
| 1836b95 | 2026-12-20 | docs(handoff): record session §46 CRUD/reduced-motion/perf tests and focus trap fix, build lJ9h9vh3KjX7bFYzC6wkA |
| 7c6d78e | 2026-12-20 | fix(a11y): focus for inline panels/confirms and Escape dismiss |
| d036013 | 2026-12-20 | feat(clinic3d): realistic lighting, shadows, materials and perspective home fit |
| 014a614 | 2026-12-20 | docs(handoff): pin vong83 commit d036013 in digest and report |
| be6a47d | 2026-12-20 | fix: swarm round 1 hidden bugs (walk keys, login retry, long-name overflow, queue cancel, reception refresh) |
| ece8ed7 | 2026-12-20 | docs(handoff): pin swarm round 1 commit be6a47d in digest |
| fb88c27 | 2026-12-20 | fix: swarm round 2 (2D map anchor/zoom text, hospital retry + dialog error, queue/verify focus, doctor-room Complete guard) |
| 5a385ba | 2026-12-21 | fix(clinic): polish round 3 (StrictMode double-scroll guard, 3D walk touch controls inside canvas) |
| b24b287 | 2026-12-21 | docs(handoff): save Impeccable audit report and night handoff for clinic-2d fixes |
| e53d3fe | 2026-12-21 | fix(clinic): apply confirmed impeccable-audit fixes (2D/3D) |
| 114a2a1 | 2026-12-21 | docs(handoff): record v86 clinic-2d audit fixes, delivery build fYr8HeQp6igj6ICWU3eIE |
| b3a830e | 2026-12-21 | fix(a11y/ui): apply remaining impeccable-audit fixes across app |
| 9e6eceb | 2026-12-21 | docs(handoff): record v87 audit fixes, delivery build nRVZtGbzoOjgOqlZKZ7US |
| 30fbd0b | 2026-12-21 | feat(clinic/ui): v88 polish : SVG micro-glyph legibility, heading step, orphan control |
| 5f99803 | 2026-12-21 | docs(handoff): swarm round 4 / v88 report and delivery build oQuC9wt1MRs0XUuWLeL3B |
| 6ba849e | 2026-12-21 | fix(verify): guard OTP send/verify against same-tick double clicks and restore focus on error |
| 917b0fd | 2026-12-21 | docs(handoff): record v89 verify race/focus fix and delivery build sg5TvLeXTPegI-FLq-AnZ |
| 4e1c9c9 | 2026-12-21 | docs(handoff): final compressed context capsule, resume pointer and session close |
| 864a8ba | 2026-12-21 | feat(clinic3d): improve 3D map UX : pointer hover feedback, selection beacon, raised A/B markers, visible mobile touch hint |
| 6fe6ca5 | 2026-12-21 | docs(handoff): v90 3D UX changes + pending delivery build note for next session |
| 7531207 | 2026-12-22 | docs(handoff): v90 delivery build JSxkfAFdhtJy2j9BCws7w verified (gates 9/9·20/20·41/41·9/9·42/42, audits 83/83·42/42·46/46) |
| e7a3092 | 2026-12-22 | fix(clinic3d): touch-accurate walk hint and live toast on mobile |
| 0bd14e9 | 2026-12-22 | docs(handoff): v91 walk-mode mobile fix + delivery ebCseg4XFhTVLM0flf-Xd (31/31, audits 83/42/46) |
| 88fad03 | 2026-12-22 | fix(clinic3d): localize 3D long-wait badge, auto-hide status toast, dim disabled zoom |
| 559e12f | 2026-12-22 | docs(handoff): v92 3D long-wait i18n + toast + zoom + delivery HkKUCeqvpqYpHO1Z6JlgM |
| 41ea274 | 2026-12-22 | perf(clinic3d): cut draw calls 107-&gt;83 (-24, -22.4%) and memoize scene/room rows |
| 0a04ab2 | 2026-12-22 | docs(handoff): v93 perf draw calls 107-&gt;83 + delivery s1v1LDc5POa7xDQuPl3Qn |
| 0e42f4e | 2026-12-23 | perf(clinic3d): cut draw calls 83-&gt;29 (-65%) with GLB tree instancing, atlas billboards, merged walls/selection |
| 3e97bdc | 2026-12-23 | docs(handoff): v94 scene perf draw calls 83-&gt;29 + delivery q9oDdXJG7aQpWhpGuhyNN |
| 790b929 | 2026-12-23 | fix(clinic3d): mobile shell UX/a11y fixes : non-sticky mobile header, readable room rows, fullscreen picker/focus, 44px footer link |
| a11baf2 | 2026-12-23 | docs(handoff): v95 shell UX/a11y + delivery XZ54FDDMwB4eapaH-nStP |
| 007f354 | 2026-12-23 | fix(clinic-2d): deeper 2D/3D a11y, mobile perf and social metadata |
| 536a01e | 2026-12-23 | docs(handoff): v96 deep 2D/3D a11y + perf + delivery _UTx09bjPqpxa4-huWfOM |
| 6058caa | 2026-12-23 | perf(clinic-2d): v97 3D draw calls 24→18, 2D search render, fullscreen a11y |
| 92d68a8 | 2026-12-23 | docs(handoff): v97 3D calls 24→18 + 2D perf + fullscreen a11y (delivery 1a4sUnL0tV3UWZTgdJ6iO) |
| 13e7d0f | 2026-12-23 | chore(cleanup): remove generated scratch artifacts and restore CI-required files |
| 7f5ae94 | 2026-12-23 | docs(handoff): v98 project cleanup : 1162 untracked removed, CI files restored |
| 48e2fd6 | 2026-12-23 | docs(handoff): sync RESUME latest commit before immediate handoff |
| 92799e5 | 2026-12-23 | docs(handoff): compress context snapshot before v99 |
| a970a6a | 2026-12-23 | fix(clinic-2d): v99 accessibility, walk visuals and touch/short-viewport fixes |
| 8cc3eb2 | 2026-12-23 | docs(handoff): v99 a11y/walk fixes + delivery ZDA2gbUAqignjcq6aFioL |
| 66b1740 | 2026-12-23 | fix(clinic3d): v100 a11y : filter chip contrast, fullscreen focus trap, route steps focus, repeat copy announce |
| a698dad | 2026-12-23 | docs(handoff): v100 a11y shell fixes + delivery eH-HaABnKzYz2EmUX2rn6 |
| 194c31c | 2026-12-23 | fix(clinic2d): v101 journey card overflow at 320 + detail label wrap |
| 1f97143 | 2026-12-23 | docs(handoff): v101 2D journey/dt fix + compact handoff (delivery I7CxBBvV2G3U08XIH2I3d) |
| 8117c77 | 2026-12-23 | docs(handoff): compact hot-state snapshot + digest v101 |
| ca13b8f | 2026-12-24 | fix(clinic2d): v102 fullscreen focus trap, route-steps focusable, short-viewport header |
| 008217c | 2026-12-24 | docs(handoff): v102 2D a11y/fullscreen/short-viewport + compact handoff (delivery SELKTXmhv7kzPdhI1tYZu) |
| 251dd36 | 2026-12-24 | fix(clinic2d): v103 scroll-padding tracks sticky header + clear-filters keeps focus (worker lane, coordinator verified) |
| 25045aa | 2026-12-24 | docs(handoff): v103 2D scroll-padding + clear-filters focus (delivery L7Om-RYzxwHlbvHNifgd2) |
| 636069e | 2026-12-24 | perf(clinic-2d): fold search fields once per room, 3 scored passes -&gt; 1 per keystroke |
| d227401 | 2026-12-24 | docs(handoff): v104 round report, RESUME, snapshot, compress §72 |
| 4d22954 | 2026-12-24 | perf(clinic-3d): stable matchIds identity so typing only re-renders on match change |
| 3c3743e | 2026-12-24 | docs(handoff): v105 round report, RESUME, snapshot, compress §73 |
| cf3addf | 2026-12-24 | fix(clinic-3d): one 44px result-count + zoom row on mobile (was 76px) |
| f9f573f | 2026-12-24 | docs(handoff): v106 round report, RESUME, snapshot, compress §74 |
| 41bf891 | 2026-12-24 | v107: gom nav &#x27;Lộ trình khám&#x27; sau disclosure ở &lt;sm (3D canvas top 438.1 → 359.1px) |
| 8d6d620 | 2026-12-24 | docs(handoff): v107 round report, RESUME, snapshot, V102 handoff, compress §75 |
| b0c5187 | 2026-12-24 | v108: ẩn badge trang trí 40px ở &lt;sm để H1 cùng dòng Home (3D canvas top 359.1 → 313.1px) |
| 7a74020 | 2026-12-24 | docs(handoff): v108 round report, RESUME, snapshot, V102 handoff, compress §76 |
| c1d4490 | 2026-12-24 | v109: thu nhịp dọc 2 hàng header 3D ở &lt;sm (canvas top 313.1 → 291.1px) |
| afc52fb | 2026-12-24 | docs(handoff): v109 round report, RESUME, snapshot, V102 handoff, compress §77 |
| d1331fd | 2026-12-24 | docs(handoff): v110 sửa gate v96_source (15/15 + control âm), bẫy build env khi regression |
| fbc5723 | 2026-12-24 | v111: hàng xe máy ngoài trời cách 30px, dời đông x940 (hết chập silhouette walk-spawn) |
| c2d3eaa | 2026-12-24 | docs(handoff): v111 round report, RESUME, snapshot, V102 handoff, compress §79 |
| 6c29207 | 2026-12-24 | docs(handoff): trạng thái đóng phiên v111 (push, build, bẫy RAM, việc còn mở) |
| f95cd45 | 2026-12-25 | docs(handoff): v111 regression 28-gate xong (27/28 + rerun 67/67), delivery r9_otzIAIPK7JgUWa43XO, §80 |
| 6f54a88 | 2026-12-25 | docs(handoff): pin delivery r9_otzIAIPK7JgUWa43XO + regression v111 xanh trong RESUME/snapshot/V102 |
| 1a7baec | 2026-12-25 | docs(handoff): v110 §9 đo 3 phương án chip row (F1 -40px cần i18n key, F2 -46px che canvas, F3 no-op) |
| e000ccc | 2026-12-25 | docs(handoff): ghi 3 phương án chip row F1/F2/F3 vào RESUME + compress §81 |
| 3051f46 | 2026-12-25 | fix(clinic-2d): header classic 284.1 -&gt; 208.1px (en) / 299.3 -&gt; 223.3 (hi) @320x568 - port v108 badge/padding fix to Classic |
| 0a0976c | 2026-12-25 | docs(handoff): RESUME ghi remote 3051f46 + delivery 44rPRD92OWcMp5PGfnOFt |
| 3d409a2 | 2026-12-25 | docs(handoff): v114 đo classic HI hint (223.3 vs 208.1) rồi revert vì gate v99_2d cấm cắt hint |
| ca908d6 | 2026-12-25 | fix(clinic-2d): journey step chips contrast 4.76 -&gt; 7.58 (ink-subtle -&gt; ink-muted, match classic) |
| 3f445e9 | 2026-12-25 | fix(clinic-2d/3d): refresh static shadow map when installed furniture items change |
| 5970df6 | 2026-12-25 | fix(clinic-2d/3d): kill 0.1353 CLS at 320px and let Escape close the journey disclosure |
| 8d01194 | 2026-12-25 | fix(clinic-2d): the 2D map svg is tabbable but draws no focus ring |
| 65676dd | 2026-12-25 | docs(clinic-2d): sweep the two bug classes fixed in v121/v122, find nothing new |
| a1a6881 | 2026-12-25 | docs(handoff): nghỉ 2026-12-25 : trạng thái sau v113-v123 (CHƯA push) |
| d041603 | 2026-12-27 | fix(clinic-2d): keep the 2D header out of flow below sm (text 200% covered the map) |
| dc3d2b9 | 2026-12-27 | docs(handoff): v124 : 2D sticky header occludes the map at text 200% (fixed), RSI lane results |
| c71a776 | 2026-12-27 | docs(handoff): v124 state/URL lane measured after the lane died (deep-link ok, filter not in URL) |
| bd457a4 | 2026-12-27 | feat(clinic-2d): localize every visible string (scope C), add URL filter state, real search hints |
| 6b1d607 | 2026-12-27 | docs(handoff): v125 localization + URL state + search hints, honest notes on 48 rooms/46 open |
| c1afac4 | 2026-12-27 | docs(handoff): v125 : regression now 29 gates, v96_ux3d flake verified 3/3 clean |
| 76107ce | 2026-12-27 | docs(handoff): v125 end-of-session block : pushed c1afac4, delivery build, llama healthy, servers off |
| d395d67 | 2026-12-28 | fix(frontend): route /queue/&#42; deep links to static queue page |
| c196a6c | 2026-12-28 | fix(frontend): English metadata for clinic-2d routes |
| 652bf73 | 2026-12-28 | feat(ux): real loading, timeout and failure states for patient-facing screens |
| dcad192 | 2026-12-28 | feat(ui/ux/3d): RSI round 1 from parallel swarm lanes |
| 4534ce2 | 2026-12-28 | fix(a11y): focus management, live regions and 24px targets (RSI round 2, lane 5) |
| 3ea3cb6 | 2026-12-28 | feat(ux): landing page, dedicated chooser and OPDS freshness states |
| 7eeb98f | 2026-12-29 | feat(3d): separate clinic corridors, shade queue states and enlarge zone signs |
| f1b346e | 2026-12-29 | perf(map): isolate animated directions and fit room labels without hiding list items |
| fdd9ad5 | 2026-12-29 | fix(map): preserve label spacing on small SVG viewports |
| 8297ab8 | 2026-12-29 | docs: document QueueLess architecture, use cases, data model and workflows in Vietnamese |
| 660c425 | 2026-12-29 | feat(patient): carry department through OTP, recover visits and clarify 3D destinations |
| 420e9f4 | 2026-12-29 | feat(patient): carry department from clinic maps and keep assigned visits accessible |
| 1e55070 | 2026-12-29 | feat(clinic): guide 3D visits with live walk locator, room search and detailed interiors |
| 2d71471 | 2026-12-29 | feat(clinic): build outdoor welcome halls, QR kiosks and reception lanes |
| 29ca596 | 2026-12-29 | feat(clinic): restore room furnishings and connect patient navigation to 3D interiors |
| 4eaf2b7 | 2026-12-29 | feat(clinic): add walk-through doors, public call boards and account-based visit guidance |
| e589653 | 2026-12-29 | feat(clinic): add 3x running and clarify specialty, room codes and service search |
| 1149c87 | 2026-12-29 | feat(clinic): move 3D controls off the scene and align touch and keyboard navigation |
| 28dcd89 | 2026-12-29 | feat(clinic): restore floating 3D controls and remember dock preference |
| c7aebce | 2026-12-29 | feat(portals): prioritize patient tasks, localize Vietnamese and French, align role navigation and visit notices |
| 183691b | 2026-12-29 | feat(portals): add Spanish and Simplified Chinese, search localized room names and guard early selections |
| cd4a451 | 2026-12-29 | fix(patient): guide unsupported phone regions to reception and validate OTP transitions |
| 7329834 | 2026-12-29 | feat(patient): connect international phone identity, OTP SMS delivery and reception across visits |
| 8cca7af | 2026-12-29 | polish(patient): clarify SMS readiness and make verification and lookup errors actionable |
| ceb0d5e | 2026-12-29 | feat(auth): integrate Twilio Verify SDK and international mobile validation with session-bound checks |
| 26055b5 | 2026-12-29 | fix(otp): bound provider retries separately and advertise only supported prefixes |
| 14460c1 | 2026-12-29 | feat(auth): add Firebase phone sign-in, WhatsApp Cloud OTP and patient email verification via Resend |
| 94882d1 | 2026-12-29 | fix(auth): tolerate measured Firebase clock drift while preserving replay and freshness checks |
| 69323a2 | 2026-12-29 | deploy: connect Cloudflare Pages and health checks to Singapore Render API |
| 3229a9f | 2026-12-29 | fix(intake): restrict self booking to outpatient care and reserve priority changes for staff |
| 3ee8efd | 2026-12-29 | feat(intake): guide unsure patients to general OPD and confirm priority at staff review |
| 30bafec | 2026-12-29 | feat(visits): support shared contact, expiring tickets and atomic care handoffs |
| 681b339 | 2026-12-29 | feat(patient): family ticket wallet, QR scan and guided specialty and test handoffs |
| bdd2615 | 2026-12-29 | docs: map outpatient routing UC01-UC10 to live family, QR and clinical handoffs |
| 964f98d | 2026-12-29 | feat: notify room transfers and coordinate signed prescription pickup and follow-up |
| 3a42c86 | 2026-12-29 | feat: desk overload transfers, patient alerts, PA, pharmacy and follow-up calendar |
| 1430c26 | 2026-12-29 | feat: add opt-in Infobip trial SMS transport with recipient and expiry guards |
| 6d6c584 | 2026-12-29 | feat: record structured prescription lines and reserve follow-up visits with reception check-in |
| 1694f9d | 2026-12-29 | feat: add three walking speeds, joystick boost and first-person navigation HUD |
| 3672150 | 2026-12-29 | docs: hand off QueueLess deployments, verification and recovery for Dec 29 |
| cd166f9 | 2026-12-30 | feat: synchronize follow-up status, recheck staff access and guide corridor turns |
| 83a3f17 | 2026-12-30 | fix: patch Next.js and FastAPI stack and lock CI dependencies |
| a72ff55 | 2026-12-30 | fix: patch Rust JWT, lock toolchain dependencies and isolate OTP test state |
| 8eb7b8c | 2026-12-30 | feat: follow mouse in clinic walk mode and add contextual 3D interactions with swept collisions |
| e2cb7c8 | 2026-12-30 | feat: lock mouse camera with L or toolbar while keeping 3D picking active |
| 72e4131 | 2026-12-30 | feat: simulate sliding door clearance and connect clinic kiosks and call boards to patient actions |
| 79bb52b | 2026-12-30 | test: wait for clinic camera pose before station picks |
| f358db6 | 2026-12-30 | feat: add persistent 3D map settings for walking, camera and layout |
| 9445582 | 2026-12-30 | feat: add interruptible 3D navigation, accessible movement, contextual actions and graphics controls |
| 84bc720 | 2026-12-30 | feat: model clinic exterior, P702 rolling shutter and city weather in 3D |
| 618f2d1 | 2026-12-30 | feat: publish active room calls without patient details in department snapshots |
| 14fd4ef | 2026-12-30 | feat: guide verified visits across stops and animate clinic calls |
| 9d6d9f3 | 2026-12-30 | feat: widen two-way clinic aisles and guide outpatient review and discharge |
| 0ba3a2e | 2026-12-30 | feat: preview 16 outpatient sample routes with localized step details |
| fbe561f | 2026-12-30 | feat: sequence staff-confirmed functional orders per visit |
| 5cf8a96 | 2026-12-30 | feat: guide Vietnamese visits through individually confirmed orders |
| f13efa7 | 2026-12-30 | feat: interact with ambulance transfer simulation, lockers, beds and seating in 3D |
| 64fecc4 | 2026-12-30 | feat: verify 3D room checkpoints and restore the walker to the reached destination |
| 56c162b | 2026-12-30 | feat: opt-in anonymous map reactions with bounded ephemeral sessions |
| a0a2bae | 2026-12-30 | feat: add paired door seats, hourly weather, glass, HVAC and anonymous reactions |
| b163862 | 2026-12-30 | feat: connect three walkable floors by lift and stairs and make garden seating interactive |
| 0958393 | 2026-12-30 | fix: make lift and stairs directly selectable and connect sixteen upper-floor rooms |
| 19995a6 | 2026-12-30 | feat: verify room invitations against the active owner visit |
| 9e2b8d9 | 2026-12-30 | feat: gate rolling shutters by visit and expand two interactive hospital floors |
| bd51e6a | 2026-12-30 | feat: route to floor picker destinations and widen upper halls with paired seating |
| 83a63d5 | 2026-12-30 | fix: prefer Infobip SMS without automatic provider fallback |
| 5df7323 | 2026-12-30 | feat: compact room directory on both maps and explicit backup OTP opt-in |
| 5089f06 | 2026-12-30 | fix: gate trial SMS by live Infobip free grant and zero credit |
| ca20dbb | 2026-12-30 | feat: admin-issued employee codes, revocable PIN sessions and explicit 3D room grants |
| 244ae54 | 2026-12-30 | feat: role-specific onboarding, account administration and scoped map interactions |
| cd936a1 | 2026-12-30 | feat: revoke individual staff and patient sessions on logout |
| d2f546f | 2026-12-30 | feat: expose role-specific login and logout across routes and fullscreen maps |
