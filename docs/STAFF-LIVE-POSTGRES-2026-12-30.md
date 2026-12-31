# QueueLess | MFA nhân viên và PostgreSQL nhiều worker — 30/12/2026

**Quyết định: chưa phát hành production.** Có bằng chứng đăng nhập thật trên PostgreSQL cô lập với tài khoản QA, không có bằng chứng nhân viên thật đã nhận SMS hoặc email. Render MCP trả unauthorized. Không đổi môi trường thật. Tài liệu này bổ sung và thay phần lưu cấu hình MFA trong AUTH-MFA-MAP-2026-12-30.md khi chọn database.

## Chọn công cụ

- FastAPI + Uvicorn: dùng lại API và màn hình 6 ngôn ngữ. Worker là process riêng, không dùng biến RAM để truyền OTP giữa chúng. SQLAlchemy + psycopg2: tận dụng PostgreSQL hiện có cho khóa giao dịch, hạn mức và cập nhật nguyên tử. Không cần Redis hay dịch vụ nhận dạng mới cho luồng đã kiểm thử; chưa có số đo tải để kết luận về quy mô lớn.
- PyOTP 2.9.0 kiểm TOTP. Admin và Hospital bắt buộc TOTP, Staff có thể dùng TOTP hoặc SMS. JWT gắn revision và dấu ràng buộc MFA. Không thay sang PIN đơn nếu nhà cung cấp lỗi. Không có passkey trong bản này.
- cryptography 51.0.1 Fernet lưu mã hóa seed/số/email trong staff_enrollments, khóa nằm ngoài DB. HMAC riêng để phát hiện trùng yếu tố; AUTH_SECRET và STAFF_MFA_KEY phải nhất quán giữa worker. Không đổi tùy tiện: thay khóa Fernet mà không chuyển mã sẽ khóa người dùng; thay AUTH_SECRET cần lập kế hoạch cập nhật fingerprint và đăng nhập lại.
- Firebase Web + Admin SDK hiện có xác minh SMS trên web. Infobip cũ gửi SMS cho tài khoản cấu hình sms. Giữ WhatsApp Cloud cho luồng bệnh nhân và Resend cho email cấp tài khoản, cảnh báo PIN đúng. Không dùng email thay yếu tố thứ hai.

## Chuẩn bị môi trường trước khi cấp

1. Chọn PostgreSQL staging, sao lưu trước khi chuyển môi trường. Cài backend/requirements.txt. API mới phải đã tạo bảng, tài khoản tồn tại và hoạt động. Dùng tài khoản QA được phép, chưa dùng dữ liệu bệnh nhân. Chạy API ở staging có APP_ENV=production, OTP_DEBUG=false, DATABASE_URL trỏ đúng PG, AUTH_SECRET mạnh. Không chạy tests_pg trên DB sử dụng thật: fixture xóa bảng.
2. Khai báo STAFF_MFA_STORE=database, STAFF_MFA_KEY (Fernet.generate_key(), lưu riêng trong secret manager); không đặt trong frontend hoặc Git. Chế độ này không đọc STAFF_MFA_JSON, không fallback. Nếu chưa cấp, sau PIN API trả 503. Giữ admin dự phòng, chuẩn bị truy cập console IT trước khi chuyển chế độ. Muốn chuẩn bị trước khi cutover, chạy console với cấu hình database trong môi trường riêng kết nối đúng DB đã có schema. Không vô hiệu hóa MFA để khắc phục.
3. Firebase Phone cho số đã đăng ký: giữ FIREBASE_PROJECT_ID, FIREBASE_WEB_API_KEY, FIREBASE_WEB_APP_ID, GOOGLE_APPLICATION_CREDENTIALS và OTP_SMS_PREFIXES. Trên Firebase kiểm tra Phone, vùng SMS, domain được phép và reCAPTCHA. Infobip dùng OTP_SMS_PROVIDER=infobip, INFOBIP_API_KEY, INFOBIP_TRIAL_TO, INFOBIP_TRIAL_UNTIL, OTP_SMS_PREFIXES. Không tự đổi nhà cung cấp khi hết quota. Resend: RESEND_API_KEY và RESEND_FROM thuộc domain đã xác minh.
4. Người vận hành đối chiếu hồ sơ nhân sự trực tiếp và quyền sử dụng số/email. Tạo user từ Admin hoặc dùng tài khoản quản trị seed đã đổi PIN. Cấp từng người qua terminal tin cậy, không đặt bí mật trên dòng lệnh:

~~~sh
python backend/enroll_staff.py totp
# Hoặc chỉ cho staff:
python backend/enroll_staff.py firebase  # Firebase Phone trên web
python backend/enroll_staff.py sms       # Infobip
~~~

Nhập mã, email và số quốc tế đã đối chiếu với hồ sơ nhân sự hoặc seed Authenticator riêng. Xác nhận ENROLL và email OTP. Với Infobip/TOTP, kiểm tra thêm OTP ngay trong CLI; với Firebase, IT gắn số đã xác minh ngoài hệ thống, việc chứng minh sở hữu số qua SMS diễn ra khi đăng nhập web. Không cấp phiên trước khi xác minh. Thay MFA thành công sẽ thu hồi phiên cũ.

5. Firebase: đăng nhập /login/staff, nhập số đã cấp theo chuẩn +84…, gửi SMS qua reCAPTCHA, nhập OTP. Server so khớp số từ ID token với DB, kiểm thời điểm và chống sử dụng lại. Không thay đổi hồ sơ khi nhập số trên web. CLI dưới đây chỉ dành cho Infobip hoặc TOTP, chỉ chạy trên host tin cậy. Có thể phát sinh phí.

~~~sh
python backend/verify_staff_live.py https://API_HOST --portal staff --method sms
python backend/verify_staff_live.py https://API_HOST --portal admin --method totp
~~~

6. Đối chiếu kết quả nhà cung cấp, test khóa/đổi PIN, thu hồi phiên, sai role. Đồng bộ UI trước API. Không để API cũ chỉ PIN cùng phục vụ. Render cần xác thực lại, kiểm tra biến môi trường, bộ nhớ và hạn mức PG trước deploy. render.yaml đề xuất WEB_CONCURRENCY=2, DB_POOL_SIZE=3, DB_MAX_OVERFLOW=2: 10 kết nối/instance tối đa cho pool API, chưa tính deploy chồng, cron hoặc CLI. Theo dõi 429/503, thời gian chờ pool, bộ nhớ. Có thể giảm worker về 1 mà vẫn giữ PG và MFA; không rollback về bản chỉ PIN.

## Bằng chứng

- Regression kênh cũ: kiểm thử Infobip với HTTP mô phỏng, Firebase Admin với chứng thực mô phỏng và UI không gửi SMS, TOTP chạy thật trên API cục bộ.
- PostgreSQL 16.16 Docker: 46/46 đạt sau khi chạy lại với schema ổn định. Lượt ban đầu 41 đạt, một lỗi teardown do bảng mới phát sinh giữa lần chạy. Đã sửa race tạo schema và seed khi boot đồng thời.
- Uvicorn 3 PID khác nhau, APP_ENV=production cục bộ, DB tạm: 503 trước enrollment, email sở hữu mô phỏng, TOTP thật. Worker A cấp 202, B và C cùng xác minh ra 200/401; cả ba đọc được /auth/map-access, sau đổi PIN cả ba trả 401. Lần thứ 9 chạm 429 sau 8 lần sai PIN. Email cảnh báo cố ý không cấu hình trong test này. Không phải benchmark tải, không phải ba máy chủ PG.
- Resend đã chấp nhận một thư tới địa chỉ mô phỏng delivered@resend.dev. Chưa kiểm chứng hộp thư hay điện thoại thật; chưa deploy production.

Chạy lại trên máy có Docker và venv backend/requirements-dev.txt (đứng tại gốc repo):

~~~sh
bash tests/run-staff-workers.sh suite
bash tests/run-staff-workers.sh workers
~~~

## Mã và tài liệu gốc

- backend/staff_mfa.py, enroll_staff.py, verify_staff_live.py, rotate_staff_pin.py, resend_mail.py: yếu tố, cấp phát, xác nhận, thu hồi. backend/auth.py, accounts.py, database.py, pg_otp.py, main.py: giới hạn PIN, OTP/IP dùng chung, seed, pool. tests/staff-workers.py và backend/tests_pg/test_shared_auth.py: kiểm thử phân tán.
- [FastAPI workers](https://fastapi.tiangolo.com/deployment/server-workers/), [SQLAlchemy pool](https://docs.sqlalchemy.org/en/20/core/pooling.html), [Fernet](https://cryptography.io/en/latest/fernet/), [PyOTP](https://pyauth.github.io/pyotp/).
- [Firebase Phone](https://firebase.google.com/docs/auth/web/phone-auth), [Firebase Admin](https://firebase.google.com/docs/auth/admin/verify-id-tokens), [Resend](https://resend.com/docs/dashboard/emails/send-test-emails).
