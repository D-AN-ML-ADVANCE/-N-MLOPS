# QueueLess — chuyển ngày ICT và triển khai có kiểm soát

Bản tích hợp dùng mô hình cấp quyền theo hồ sơ và ca của Operations V2. Đọc OPERATIONS-V2.md trước khi cấp quyền. Không xem legacy/prepare là chế độ cưỡng chế quyền V2. Không chuyển traffic nếu chưa kiểm tra QL_OPERATIONS_V2=1, MFA và quyền tài khoản trên staging.

## Không đổi chính sách âm thầm

Nhánh tien-feature có hai bộ chính sách không tương thích. Không bật lẫn các module permissions, wait_model, DutyGate và OperationsDesk. Phiên bản PR #11 (chức danh, Admin phụ, dự báo ML) được giữ nguyên tại commit 8caa72315b04997b6363c4130a39e6bc1e724791. Muốn chạy tiếp bộ cũ, dùng checkout biệt lập từ bản clone đầy đủ:

    git worktree add --detach ../queueless-pr11 8caa72315b04997b6363c4130a39e6bc1e724791

Không trỏ hai phiên bản vào cùng DB. Bản Python mới dừng trước khi tự tạo bảng nếu phát hiện schema quyền PR #11. Không xóa bảng để vượt kiểm tra. Với DB đó cần đợt chuyển đổi quyền và đối chiếu riêng, không chạy cutover dưới đây thay cho chuyển đổi chức danh.

## Chuyển ngày bệnh viện từ UTC+05:30 sang UTC+07:00

- Dừng ghi, chụp backup nhất quán. Kiểm tra phục hồi độc lập. Gán QL_PREFLIGHT_URL cho bản sao, chạy python ict_preflight.py trong backend. Rà soát các lịch đã hẹn, ca qua ngày, trùng số, ngày bất thường và index duy nhất. Không tự đánh số lại.
- Trên bản sao trước: gán QL_MIGRATION_URL qua secret manager. python migrate_ict.py thử ghi trong transaction rồi rollback. python migrate_ict.py --apply --backup PATH ghi thật. Với SQLite, PATH phải chưa tồn tại trong thư mục riêng; với PostgreSQL là file pg_dump đã xác minh bên ngoài (công cụ chỉ kiểm tra không rỗng). Không lấy URL từ log hay ghi file bí mật vào Git.
- Kiểm tra lại preflight, số lượng lượt và số vé; chạy lại dry-run phải trả changed=0. Cập nhật backend, frontend, CSV registered_at_ict đồng bộ. Nếu lỗi, dừng ghi, khôi phục sang DB khác, đối soát lượt phát sinh trước khi chuyển lại phiên bản và kết nối.

## Tải qua reverse proxy

Từ gốc repo trong virtualenv có backend requirements và httpx, Docker Linux host networking, chạy QL_LOAD_USERS=120 python tests/load-ticket-sse.py --nginx. Dùng Nginx loopback, PostgreSQL tạm, JWT tổng hợp, không gọi OTP thật. Cấu hình tests/queue-nginx.conf là fixture HTTP, không phải cấu hình TLS công khai. Với proxy thực giữ streaming HTTP/1.1, tắt buffering, gzip và caching trên luồng; không ghi Authorization vào log. Phân biệt 502 lúc chờ worker khởi động với lỗi sau readiness. Kết quả tại test-reports/sse-proxy-120.md.
