# QueueLess — Chuyển trách nhiệm vận hành | 31/12/2026

**Đã tích hợp 6 phần và migration local; chưa bật V2. [Hướng dẫn chuyển quyền](../docs/OPERATIONS-V2.md).** Mốc 83a8b4e + working tree. [Bản đồ hiện trạng UC01–UC13](role-handoffs-current.md). Số đầu file là thứ tự thực hiện, IMP là mã phát hiện ban đầu.

## Thứ tự thực hiện

| Kế hoạch | Mức · công · rủi ro · nhóm | Phụ thuộc | Trạng thái | Bằng chứng chạy |
|---|---|---|---|---|
| [IMP-02 — Đo quyền phòng theo hành động, không dùng cờ chung](001-room-contract.md) | P0 · M · MED · tests | — | Mã tích hợp · BLOCKED E2E | test_shift_operations.py |
| [IMP-01 — Đặt trạng thái đích của bác sĩ, chống thao tác lặp](002-doctor-state.md) | P0 · M · HIGH · bug | 001 | Mã tích hợp · BLOCKED E2E | test_doctor_state.py |
| [IMP-03 — Liên kết tài khoản Staff với hồ sơ bác sĩ theo ID](003-staff-doctor-link.md) | P0 · L · HIGH · migration | 002 | Mã tích hợp · BLOCKED E2E | test_operations_policy.py |
| [IMP-04 — Ràng buộc nhận ca và tín hiệu với phân công](004-shift-ownership.md) | P0 · L · HIGH · security | 003 | Mã tích hợp · BLOCKED E2E | test_shift_operations.py |
| [IMP-05 — Phân quyền nghiệp vụ Staff không thêm role đăng nhập](005-staff-capabilities.md) | P1 · L · HIGH · security | 004 | Mã tích hợp · BLOCKED E2E | test_ops_care.py |
| [IMP-06 — Bàn giao nhân sự, phòng và ca cho Hospital Manager](006-manager-cutover.md) | P1 · L · HIGH · direction | 005 | Mã tích hợp · BLOCKED E2E | test_operations_policy.py |

001 → 002 → 003 → 004 → 005 → 006. Ghi nhận hành vi trước khi đổi; trạng thái đích cần ID ổn định trước khi bật ghi Staff; chính sách ca dùng liên kết đã xác nhận; chuyển quyền sau cùng khi các nhóm đã có người phụ trách. Có thể chuẩn bị dữ liệu giả và giao diện độc lập nhưng không bật quyền trước cổng phụ thuộc.

## Ranh giới sau chuyển đổi

| Hành động | Hospital Manager (hospital) | Admin | Staff |
|---|---|---|---|
| Tài khoản, MFA, PIN, khóa, quyền nền, thẻ 3D | Không | Quản trị | Không |
| Hồ sơ nhân sự vận hành, khoa, lịch, phòng, dịch vụ, phân ca | Chủ trì trong phạm vi | Chỉ ngoại lệ có lý do, xác thực lại và audit | Xem phần được giao |
| Nhận ca, phát tín hiệu | Giám sát | Hỗ trợ ngoại lệ được duyệt, không giả danh | Đúng người, phòng và ca |
| Xử lý lượt, chỉ định, dược | Không theo role quản lý | Không thêm quyền chuyên môn; rà riêng quyền điều phối cũ | Theo chức năng, phạm vi và quan hệ điều trị |
| Theo dõi tải | Tổng hợp và điều phối nguồn lực | Giám sát, báo cáo hệ thống | Theo công việc |

## Diễn tập chuyển quyền

1. Admin tạo và kích hoạt danh tính, không tự gán chuyên môn. Manager chính và dự phòng đăng nhập được, thấy đúng đơn vị. Tài khoản chưa ghép chỉ được thấy hướng dẫn phù hợp.
2. Manager phân nhân sự, mở phòng và ca. Staff nhận ca. Đối chiếu snapshot và tín hiệu. Thử lại với người khác phòng và thẻ 3D bổ sung; dữ liệu không được thay đổi khi bị từ chối.
3. Trong khi có lượt đang khám, chuyển ca có xác nhận người tiếp nhận. Kiểm tra cùng mã lượt, không mất hoặc nhân đôi; thử rút giờ có hẹn và kiểm tra 409.
4. Chỉ gỡ quyền ghi thường quy cũ khi không còn ca mồ côi, đã kiểm thử hỗ trợ ngoại lệ và có người trực dự phòng. Nếu không đạt, giữ ca/lượt, dừng chuyển đổi và đối soát. Không cấp quyền toàn hệ thống để xử lý tạm.

**Quy tắc chi tiết cần chủ nghiệp vụ xác nhận trước khi bật:** bác sĩ kiêm nhiệm, ca nhận sớm/thay, phạm vi liên khoa, người được đổi ưu tiên, thời hạn và người giám sát ngoại lệ Admin. Không tự quyết bằng cách mở rộng quyền.

## RSI và các giả định bị loại

- Không dùng thẻ 3D làm quyền hồ sơ, không suy bác sĩ từ tên hoặc khoa, không coi admin vào được trang là được dùng mọi API. Không đồng nhất trạng thái nghỉ với đóng ca.
- Không mở thêm role đăng nhập hoặc dự án thu ngân. IMP-07–10 chưa nằm trong đợt này; audit tối thiểu cho ngoại lệ vẫn bắt buộc.
- Mỗi vòng ghi: phiên bản và fixture → kết quả trước → thay đổi → API/UI/DB sau → biến thể độc lập → kết quả chạy lại. Nếu thiếu PG hoặc E2E, ghi BLOCKED thay vì DONE. Tên test trong đề xuất có thể khác bản tích hợp; xem bảng trên.
