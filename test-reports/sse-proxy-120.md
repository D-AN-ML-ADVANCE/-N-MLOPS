# SSE tải local, 2026-12-31

PostgreSQL 16 Docker riêng, Uvicorn 3 worker. 120 vé waiting cùng khoa, số điện thoại và JWT khác nhau. Số stream theo worker: [73, 82, 85].
Nginx HTTP loopback, 132.0s. 19 đợt GET khi mở SSE, 2 lần đổi ưu tiên, 58 heartbeat mỗi kết nối đầu, máy chủ kết thúc luồng, kết nối lại rồi 3 đợt polling dự phòng. Không UI hay TLS.

| Mốc | Thành công/dự kiến | p95 ms (nearest rank) | max ms |
|---|---:|---:|---:|
| ready | 120/120 | 464.9 | 472.1 |
| refresh | 240/240 | 1974.7 | 2009.4 |
| refetch | 240/240 | 1215.5 | 1478.7 |
| visible | 240/240 | 3010.3 | 3110.3 |
| mixed | 2280/2280 | 966.4 | 1420.7 |
| poll | 360/360 | 691.6 | 767.8 |
| reopen | 120/120 | 31.8 | 116.0 |

Lỗi ngoài dự kiến: 0 {}. Kiểm tra riêng: thiếu JWT 401, JWT vé khác 403. Một đợt ngắn, không suy ra tải bền vững.
