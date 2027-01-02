# QueueLess — xử lý lộ PIN, xác minh hai bước và bản đồ | 30/12/2026

**Trạng thái: mã nguồn và kiểm thử cục bộ. Chưa triển khai production.** Không có bằng chứng từ các bài test rằng một tài khoản thật đã bị xâm nhập. Không gửi SMS/email thật và không đổi PIN trên DB thật.

## Nếu nghi lộ mã + PIN ngay bây giờ

1. Khóa tài khoản trong quản lý nhân viên nếu được phép; báo IT trực qua kênh độc lập. Giữ lại thời điểm, mã tài khoản và nhật ký truy cập; không đưa PIN/OTP vào ticket. Rà lại thay đổi quyền, thao tác trên lượt khám và tài khoản mới phát sinh.
2. Quản trị vận hành kiểm tra đúng môi trường, DB và bản sao lưu. Từ thư mục dự án, với quyền quản trị máy chủ, chạy `python backend/rotate_staff_pin.py MA_NHAN_VIEN` (thay mã thật). Nhập kín PIN ngẫu nhiên mới 8 số hai lần. Công cụ cập nhật hash và tăng revision trong một giao dịch, kể cả admin. Không tự mở khóa hay đổi quyền phòng. Đổi biến PIN seed không thay hash đã tồn tại.
3. Kiểm tra token cũ bị từ chối khi gọi API, thử PIN cũ phải thất bại. Trên bản MFA, challenge trước khi đổi PIN cũng không còn hợp lệ. Nếu nghi thiết bị bị chiếm, thay bí mật TOTP hoặc xác minh lại số, tăng version và đồng bộ mọi instance. Không chỉ tăng version nếu bí mật đã lộ.
4. Xác minh chủ tài khoản ngoài hệ thống trước khi cấp lại và mở khóa. Kiểm tra lại quyền, thông báo chủ tài khoản. Nếu chưa có bản vá trên máy chủ, ưu tiên khóa ngay bằng công cụ hiện hữu, không chờ phát hành.

## Chính sách và UI

| Vai trò | Sau khi nhập đúng mã + PIN | Nếu chưa cấp yếu tố |
|---|---|---|
| Admin, Hospital | TOTP 6 số trên ứng dụng xác thực | Production từ chối (503) |
| Staff | TOTP, Firebase Phone hoặc Infobip theo cấu hình đã cấp | Production từ chối (503) |
| Bệnh nhân, member | Không thay đổi xác thực bệnh nhân | Không dùng MFA nhân viên để nâng quyền |

Resend xác minh email khi cấp MFA và cảnh báo đăng nhập sau khi PIN đúng. Không dùng email để vượt MFA. Trên web Firebase người dùng nhập số đã đăng ký để nhận SMS, không được thay số của tài khoản.

- POST /auth/staff-login → 202 chỉ gồm challenge_id, method, expires_in. POST /auth/staff-verify nhận challenge_id, portal, otp; chỉ cấp JWT sau khi xác minh. 401 sai/hết hạn, 422 sai định dạng, 429 giới hạn, 503 chưa cấu hình hoặc không thể xác minh.
- backend/staff_mfa.py: challenge 300 giây, OTP tối đa 5 lượt thử phía API, gửi lại sau tối thiểu 60 giây, không cấp JWT khi chưa có bằng chứng hợp lệ.
- backend/main.py, auth.py: kiểm tra tài khoản, vai trò, revision và dấu ràng buộc cấu hình MFA. Phiên PIN cũ không được chấp nhận khi bật MFA. backend/resend_mail.py gửi cảnh báo, không gửi mã đăng nhập nhân viên qua email.

## Checklist phát hành — không bỏ qua

1. Cài dependencies đã khóa, gồm PyOTP 2.9.0. Kiểm tra quyền tạo bảng staff_challenges lúc khởi động hoặc tạo trước theo model. Dùng HTTPS, đồng bộ giờ, AUTH_SECRET mạnh và nhất quán. Chạy thử trên staging với STAFF_MFA_REQUIRED=true. Dev/test không có cấu hình và không bật cờ vẫn hỗ trợ PIN đơn; APP_ENV=production không cho tắt.
2. IT đối chiếu từng mã nhân viên viết hoa, kể cả tài khoản mới cấp từ UI. Cấp mỗi người một seed ngẫu nhiên riêng bằng pyotp.random_base32(), chuyển trực tiếp tới ứng dụng xác thực qua kênh bảo mật. Không đưa QR, seed hay JSON thật vào Git, frontend, log, chat hoặc báo cáo. Chưa có UI tự đăng ký/khôi phục. Cất STAFF_MFA_JSON trong kho bí mật backend, một dòng. Ví dụ **không dùng được**, thay toàn bộ placeholder:

~~~json
{"ADM-EXAMPLE":{"totp":"<32 ký tự Base32 riêng>","email":"admin@example.invalid","version":1},"DR-EXAMPLE":{"sms":"<số E.164 đã xác minh>","email":"staff@example.invalid"}}
~~~

3. Firebase Phone cho số đã đăng ký: giữ FIREBASE_PROJECT_ID, FIREBASE_WEB_API_KEY, FIREBASE_WEB_APP_ID, GOOGLE_APPLICATION_CREDENTIALS và OTP_SMS_PREFIXES. Trên Firebase kiểm tra Phone, vùng SMS, domain được phép và reCAPTCHA. Infobip dùng OTP_SMS_PROVIDER=infobip, INFOBIP_API_KEY, INFOBIP_TRIAL_TO, INFOBIP_TRIAL_UNTIL, OTP_SMS_PREFIXES. Không tự đổi nhà cung cấp khi hết quota. Resend: RESEND_API_KEY và RESEND_FROM thuộc domain đã xác minh. Với MFA trong DB, xem STAFF-LIVE-POSTGRES-2026-12-30.md. Trong JSON, khóa firebase dành cho Firebase, sms dành cho Infobip.
4. Kiểm tra đủ tài khoản admin dự phòng trước chuyển đổi. Phát hành UI hiểu 202 trước, sau đó chuyển đồng bộ toàn bộ API; không để phiên bản API chỉ PIN còn nhận request. Kiểm tra 3 vai trò, từ chối token cũ, provider thật bằng tài khoản thử được phép. Nếu cấu hình sai, hạn chế truy cập và sửa bí mật; không hạ cấp sang PIN đơn.
5. Đã test 3 worker trên PostgreSQL cô lập. Còn thiếu: xác minh thiết bị nhận thật, phát hành và passkey/WebAuthn.

## Bản đồ và tương tác

- Clinic2DClient.tsx và components/SessionBar.tsx: căn nhãn Đông, Tab đầu tiên trên /clinic-2d/classic đi tới liên kết mở danh sách phòng, Enter chuyển focus.
- AutoRoute.tsx + MyVisit.tsx: khi nhận đổi phòng, tạm dừng, chỉ giữ ID và số vé để đối chiếu. Xóa phòng và quyền cũ, tải lại dữ liệu máy chủ, xác nhận khi đúng lượt và có phòng khám. Không coi sự kiện trình duyệt là quyền truy cập.
- Clinic3DClient.tsx + clinic3d/controls.ts: nhận đúng danh sách phòng trên thẻ khi nằm/ngồi ở tầng 1. Vẫn kiểm tra vị trí và vật cản. Quyền 3D không cấp quyền API y tế. clinic3d/furniture3d.tsx: thanh chắn giường, chân bánh, đệm lưng và tay vịn ghế chờ trong kích thước cũ.

## Căn cứ lựa chọn

- [NIST SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html): không dùng email làm xác thực ngoài băng; SMS bị hạn chế, không dùng để thay TOTP của admin. [OWASP MFA](https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html): tránh hạ cấp qua đăng ký lại hoặc khôi phục.
- [Firebase Phone](https://firebase.google.com/docs/auth/web/phone-auth), [Firebase Admin](https://firebase.google.com/docs/auth/admin/verify-id-tokens), [PyOTP](https://pyauth.github.io/pyotp/).
- [W3C G1](https://www.w3.org/WAI/WCAG22/Techniques/general/G1), [React useEffect](https://react.dev/reference/react/useEffect): thứ tự điều hướng bàn phím và loại phản hồi cũ khi tải bất đồng bộ.
- Dùng lại SDK hiện có, không yêu cầu thêm dịch vụ SMS khác.
