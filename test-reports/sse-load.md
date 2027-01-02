# SSE tải local, 2026-12-31

PostgreSQL 16 Docker riêng, Uvicorn 3 worker. 60 vé waiting cùng khoa, số điện thoại và JWT khác nhau. Số stream theo worker: [11, 20, 29].
Đổi priority bằng một transaction. refresh và visible tính từ khi commit trả về tới frame và tới khi đọc đúng queue-status. refetch chỉ tính GET. Sau ngắt SSE, ép polling 3 lượt nghỉ 2 s giữa các lượt, đổi lại priority trước lượt 2. Không chạy UI, OTP hay provider.

| Mốc | Thành công/dự kiến | p95 ms (nearest rank) | max ms |
|---|---:|---:|---:|
| ready | 60/60 | 360.2 | 362.4 |
| refresh | 60/60 | 2139.4 | 2150.8 |
| refetch | 60/60 | 192.1 | 203.2 |
| visible | 60/60 | 2256.3 | 2280.3 |
| poll | 180/180 | 446.4 | 539.5 |

Lỗi ngoài dự kiến: 0 {}. Kiểm tra riêng: thiếu JWT 401, JWT vé khác 403. Một đợt ngắn, không suy ra tải bền vững.
