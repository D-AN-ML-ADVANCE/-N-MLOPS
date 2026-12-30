# UC22 • Thẻ truy cập bản đồ 3D • 30/12/2026

Bổ sung cho bản bàn giao tại d2f546f. Đây là quyền trong bản đồ mô phỏng, không điều khiển cửa vật lý. Không cấp quyền API xem hồ sơ, gọi số, kê đơn hay quản lý tài khoản. Không nhập PIN ở cửa, không dùng mã thẻ của người khác để mở cửa.

## Chính sách mặc định

| Phiên đang dùng | Ngoài khu công cộng |
|---|---|
| Khách | Không có thẻ, có thể chuyển sang đăng nhập |
| Member (tài khoản bệnh nhân) | Phòng lâm sàng được gọi theo lượt đang chọn hoặc đích cận lâm sàng hợp lệ, cộng phòng Admin cấp cho cả tài khoản |
| Staff | P106 đào tạo, P705 phòng trực, cộng phòng được cấp |
| Hospital | P006 tổng đài, P106 đào tạo, cộng phòng được cấp |
| Admin | Tất cả phòng 3D |

Khu công cộng đi thẳng: P004, P005, P203, P204, P303, P404, P405, P604 và tiện ích công cộng khu B/C. Khu B/C chỉ mô phỏng. Mở cả phiên bệnh nhân và nhân viên thì dùng phiên bệnh nhân, không cộng hai thẻ. Member dùng chung tài khoản điện thoại gia đình, không tách theo hồ sơ con. Nếu cần quyền riêng theo người, không cấp quyền lâu dài cho tài khoản dùng chung.

## Thao tác

1. Đăng nhập, mở `/clinic-2d`. Mở mục **Thẻ truy cập** để xem mã và phòng theo nguồn. Mã MB- được tạo lần đầu máy chủ trả thẻ cho Member. Mã là định danh để Admin tra cứu, không phải bí mật mở cửa.
2. Admin vào `/admin#accounts`. Tìm nhân viên theo tên/mã rồi chọn **Quyền vào phòng 3D**, hoặc nhập mã MB- và chọn **Tra thẻ**. Kiểm tra đúng người trước khi cấp.
3. Chọn từng phòng theo tên/mã hoặc bấm nhóm: Tiếp đón P006, Cận lâm sàng P002/P202/P205/P304, Cấp cứu P601/P603/P605/P606, Đào tạo P106. Các nhóm chỉ chọn sẵn phòng, không tạo vai trò nghiệp vụ. Bỏ chọn từng phòng hoặc **Xóa quyền bổ sung** để thu hồi. Kiểm tra danh sách, nhập PIN Admin, xác nhận. Lưu thay toàn bộ danh sách bổ sung, không sửa quyền mặc định. Nếu nhiều Admin thao tác đồng thời, lần lưu sau có thể ghi đè lần trước.
4. Tại cửa hạn chế, chọn **Mở cửa → Quét thẻ của tôi**. Khi hợp lệ, chờ cửa mở rồi vào. Thiếu quyền thì ở ngoài, có thể quét lại sau khi được cấp. Mỗi lần quét kiểm tra API, quyền hiển thị được đồng bộ khoảng 15 giây khi tab hoạt động. Thu hồi một nguồn không xóa quyền từ nguồn khác. Quyền bổ sung không tự hết hạn khi kết thúc lượt khám.

## Triển khai và kiểm tra

- `backend/accounts.py`: DEFAULTS, PRESETS, GET `/auth/map-access` theo phiên, GET `/auth/accounts` trả ma trận cho Admin, GET/POST `/auth/member-cards/{key_id}` cho Admin. POST cần `admin_pin` và `rooms`. Quyền nhân viên dùng `/auth/accounts/{user_id}/action`. `backend/rooms_api.py` xác minh lời mời theo lượt.
- `backend/models/user.py`: bảng mới `member_cards` chứa số điện thoại, mã ngẫu nhiên và quyền bổ sung. Bảo vệ như dữ liệu cá nhân. Dùng cơ chế `create_all` của ứng dụng, cần quyền tạo bảng. Phát hành backend trước frontend. Khi rollback, quay lại frontend trước rồi API, giữ bảng để không mất quyền. Bản UI cũ không hiểu quyền mặc định mới.
- `frontend/components/EmployeeAccounts.tsx`: màn cấp thẻ. `frontend/app/clinic-2d/{Clinic3DClient.tsx,DoorCard.tsx,useRoomAccess.ts}`: cửa P và B/C, thẻ, kiểm tra phiên. Giới hạn: kiểm soát hiển thị ở client, không dùng để bảo vệ tài sản bí mật hoặc thay thế kiểm tra API nghiệp vụ.
- `backend/tests/test_accounts.py`, `tests/accounts-browser.py`, `tests/room-invitation.py`. Trước phát hành thực tế cần xác nhận ma trận mặc định với đơn vị vận hành và thử riêng B/C trên thiết bị đích.
