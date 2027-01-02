# SSE tải local, 2026-12-31

PostgreSQL 16 Docker riêng, Uvicorn 3 worker. 120 vé waiting cùng khoa, số điện thoại và JWT khác nhau. Số stream theo worker: [25, 46, 49].
Hai lượt GET đồng thời khi SSE mở, cách nhau 5 giây. Đổi priority bằng một transaction. refresh và visible tính từ khi commit trả về tới frame và tới khi đọc đúng queue-status. refetch chỉ tính GET. Sau ngắt SSE, ép polling 3 lượt nghỉ 2 s giữa các lượt, đổi lại priority trước lượt 2. Không chạy UI, OTP hay provider.

| Mốc | Thành công/dự kiến | p95 ms (nearest rank) | max ms |
|---|---:|---:|---:|
| ready | 120/120 | 902.8 | 922.5 |
| refresh | 120/120 | 2118.2 | 2167.1 |
| refetch | 120/120 | 3897.9 | 4391.0 |
| visible | 120/120 | 5336.5 | 5415.4 |
| mixed | 240/240 | 2321.5 | 2596.1 |
| poll | 360/360 | 1851.7 | 2123.8 |

Lỗi ngoài dự kiến: 0 {}. Kiểm tra riêng: thiếu JWT 401, JWT vé khác 403. Một đợt ngắn, không suy ra tải bền vững.
