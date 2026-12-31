# SSE tải local, 2026-12-31

PostgreSQL 16 Docker riêng, Uvicorn 3 worker. 120 vé waiting cùng khoa, số điện thoại và JWT khác nhau. Số stream theo worker: [34, 37, 49].
Hai lượt GET đồng thời khi SSE mở, cách nhau 5 giây. Đổi priority bằng một transaction. refresh và visible tính từ khi commit trả về tới frame và tới khi đọc đúng queue-status. refetch chỉ tính GET. Sau ngắt SSE, ép polling 3 lượt nghỉ 2 s giữa các lượt, đổi lại priority trước lượt 2. Không chạy UI, OTP hay provider.

| Mốc | Thành công/dự kiến | p95 ms (nearest rank) | max ms |
|---|---:|---:|---:|
| ready | 120/120 | 463.9 | 471.8 |
| refresh | 120/120 | 1888.4 | 1955.8 |
| refetch | 120/120 | 2046.2 | 2330.1 |
| visible | 120/120 | 3473.5 | 3537.0 |
| mixed | 240/240 | 877.3 | 922.6 |
| poll | 360/360 | 1184.8 | 1347.0 |

Lỗi ngoài dự kiến: 0 {}. Kiểm tra riêng: thiếu JWT 401, JWT vé khác 403. Một đợt ngắn, không suy ra tải bền vững.
