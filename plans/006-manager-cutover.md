# 006 · IMP-06 — Bàn giao nhân sự, phòng và ca cho Hospital Manager

## Trạng thái
Đã tích hợp mã · BLOCKED E2E / chưa kích hoạt · [Thực tế](../docs/OPERATIONS-V2.md) · P1 · L · HIGH · direction · 83a8b4e + working tree ngày 31/12/2026 · nhánh tien-feature. Phụ thuộc: 005: có policy theo hành động, phạm vi, ca; 004 đã nhận diện người phụ trách.

## Vì sao và hiện trạng
Role API là hospital. frontend/app/admin/rooms/page.tsx:19 dùng PortalGuard access=admin, nhúng frontend/app/admin/RoomShifts.tsx. backend/rooms_api.py:823,934 chỉ admin tạo phòng/ca. backend/main.py:3040–3252 cho hospital/admin quản lý danh mục. backend/accounts.py:149–189 quản lý tài khoản và PIN là trách nhiệm Admin. UC08 tổng hợp không đồng nghĩa được đọc hồ sơ.

**Quyết định đích:** hospital quản lý nhân sự vận hành, phòng, dịch vụ và ca; admin quản trị danh tính/quyền hệ thống, hỗ trợ vận hành ngoại lệ có lý do và nhật ký; staff làm nghiệp vụ được phân công. Không dùng quyền mở portal hoặc thẻ 3D làm quyền y tế. Các chi tiết API, schema, phân quyền phụ dưới đây là đề xuất, không phải chức năng đã chạy. Chỉ chuyển chủ quyền vận hành ở bước 006.

## Phạm vi và Git
- Trước tiên: `git diff --stat 83a8b4e..HEAD -- backend/rooms_api.py backend/main.py backend/models/room_twin.py`, `git status --short -- backend/rooms_api.py backend/main.py backend/models/room_twin.py backend/database.py backend/capabilities.py backend/accounts.py backend/tests/test_rooms_api.py backend/tests/test_api.py frontend/app/hospital frontend/app/admin/RoomShifts.tsx frontend/app/admin/rooms/page.tsx frontend/components/RoomShifts.tsx frontend/lib/PortalGuard.tsx frontend/lib/rooms.ts frontend/lib/i18n.tsx tests/hospital-management.py docs/USE-CASES.md`, đọc cả diff local và file chưa track. Mốc HEAD thiếu thay đổi cục bộ. Đối chiếu lại bằng chứng trên, kể cả các thay đổi dự kiến từ bước phụ thuộc.
- Chỉ sửa trong: backend/rooms_api.py backend/main.py backend/models/room_twin.py backend/database.py backend/capabilities.py backend/accounts.py backend/tests/test_rooms_api.py backend/tests/test_api.py frontend/app/hospital frontend/app/admin/RoomShifts.tsx frontend/app/admin/rooms/page.tsx frontend/components/RoomShifts.tsx frontend/lib/PortalGuard.tsx frontend/lib/rooms.ts frontend/lib/i18n.tsx tests/hospital-management.py docs/USE-CASES.md, backend/tests/test_manager_cutover.py, backend/tests_pg/test_manager_cutover.py, tests/manager_cutover-browser.py (ba file test mới), dòng trạng thái trong plans/README.md. Không thay provider, khóa, dữ liệu thật, hình học 3D hay tự nới quyền. Không reset/clean. Làm trên bản cô lập đủ thay đổi đã duyệt, nhánh đề xuất advisor/006-manager-cutover; nếu được phép commit, tách test và thay đổi theo mục đích, tên dạng “Bàn giao nhân sự, phòng và ca cho Hospital Manager”. Không tự push, merge hoặc deploy.
- Giữ FastAPI Depends, HTTPException, SQLAlchemy transaction; kiểu lỗi như backend/rooms_api.py:1002–1041. UI dùng portalFetch, useI18n, không hardcode một ngôn ngữ. Đọc frontend/AGENTS.md và tài liệu Next cục bộ trước sửa UI. Thay schema chỉ theo hướng bổ sung, kiểm tra khởi tạo hai lần trên DB cũ và mới.

## Lệnh và môi trường
Chạy từ gốc repo trên bản cô lập, Python venv đã kích hoạt; theo .github/workflows/ci.yml: `(cd backend && uv pip install --require-hashes -r requirements-ci.txt)`, `(cd frontend && npm ci)` nếu thiếu gói → exit 0. Chỉ dùng dữ liệu giả, SQLite tạm và QL_TEST_POSTGRES_URL trỏ PG dùng một lần theo backend/tests_pg/README.md. Không để DATABASE_URL trỏ hệ thống thật. Baseline: `(cd backend && python -m pytest tests/test_api.py tests/test_rooms_api.py -q)` → xanh hoặc ghi lỗi nền và dừng nếu ảnh hưởng phạm vi.

## Các bước và cổng kiểm tra
1. Kiểm kê mọi nơi ghi nhân sự/phòng/dịch vụ/ca/khoa/lịch/bác sĩ, gồm URL cũ, nhập mẫu và sửa hồ sơ. Tạo quyền vận hành hospital theo đơn vị được giao. Tách danh mục nhân viên tối thiểu khỏi endpoint quản trị identity. Không lộ PIN/MFA, hồ sơ bệnh nhân hay cấp role. Giữ ràng buộc lịch hẹn 409, trùng ca và kiểm tra tải trước đóng phòng.
   - Tạo backend/tests/test_manager_cutover.py, theo fixture backend/tests/test_rooms_api.py hoặc test_api.py. Đặt test hiện trạng cần giữ có tên chứa baseline. `(cd backend && python -m pytest tests/test_manager_cutover.py -k baseline -q)` → ít nhất một test chạy và đạt. Test hành vi đích phải thất bại đúng lý do trước sửa nếu chưa được hỗ trợ. Không giữ assertion yêu cầu hành vi sai.
2. Tách RoomShifts thành component dùng chung không chứa gate admin. Workspace /hospital có Nhân sự, Phòng & dịch vụ, Ca trực, Theo dõi tải. Form chọn người theo ID, hiện xung đột và lượt cần bàn giao. /admin/rooms chuyển sang giám sát và hỗ trợ ngoại lệ. Phía server mặc định cấm Admin ghi vận hành thường quy sau chuyển đổi, kể cả API cũ. Không thay đổi nghiệp vụ lâm sàng qua ngoại lệ.
   - Kiểm tra backend trước UI; gom ghi và audit vào cùng transaction nếu có thay đổi trạng thái. `(cd backend && python -m pytest tests/test_manager_cutover.py -q)` → mọi test đích đạt. Tạo backend/tests_pg/test_manager_cutover.py dùng hai kết nối độc lập, kiểm tra nhất quán quyết định và trạng thái khi yêu cầu chồng nhau. `(cd backend && python -m pytest tests_pg/test_manager_cutover.py -q -rs)` → ít nhất một test thực chạy, không skip.
3. Cấp quyền cho manager chính và dự phòng trước khi gỡ quyền cũ. Thử trên dữ liệu giả: Admin tạo user → Manager phân công, lập ca → Staff nhận và phục vụ → Manager xem tải. Ngoại lệ Admin cần xác thực lại, lý do, phạm vi một hành động/đối tượng, hạn rõ, ghi audit trong cùng giao dịch và thông báo Manager. Không cho tự mở rộng. Chỉ chuyển khi có người trực, không ca mồ côi, ngoại lệ hết hạn bị từ chối. Cập nhật UC05/08/09 và hướng dẫn bàn giao.
   - `(cd frontend && npx tsc --noEmit && npm run lint -- --max-warnings 0 && npm run build)` → exit 0. Tạo tests/manager_cutover-browser.py theo tests/hospital-management.py chỉ dùng localhost, hai tham số port và browser context riêng theo vai trò. Với frontend:3000 và API giả lập dữ liệu trên server tạm:8000 đang chạy, `python tests/manager_cutover-browser.py 3000 8000` → exit 0 ở 390 và 1280 px, không lỗi trang, kiểm chứng API và trạng thái cuối thay vì chỉ thấy nút.

## Kiểm thử và vòng RSI
Dùng hai Manager khác phạm vi, Staff, Admin. Kiểm tra giao diện lẫn HTTP: Manager không reset PIN, tạo admin hoặc xem hồ sơ; Admin không ghi thường quy; ngoại lệ đúng đích dùng một lần, sai đích/hết hạn/thiếu lý do bị chặn; audit lỗi thì rollback. Không chuyển người bệnh khi chỉ xem gợi ý. Chuyển ca giữa lượt không làm mất vé.

Giữ một biến thể chưa dùng khi sửa (đảo thứ tự người thao tác hoặc thay phạm vi ngay trước gửi). Chạy lại hai lần trên fixture sạch; ghi phiên bản, role, hành động, kết quả dự kiến/thực, số bản ghi thay đổi và lỗi hồi quy, không ghi dữ liệu bệnh nhân hay mã bí mật. Nếu lệch, thu hẹp điều kiện rồi lặp với cùng tiêu chí, không hạ assertion.

## Đủ điều kiện hoàn thành
- [ ] Ba cổng trên đạt; ca từ chối không có tác dụng phụ nghiệp vụ.
- [ ] `(cd backend && python -m pytest tests -q && python -m pytest tests_pg -q -rs)` đạt, không dùng suite PG bị skip để kết luận. `git diff --check` sạch, đối chiếu `git status --short` với baseline, không sửa ngoài phạm vi.
- [ ] Cập nhật plans/README.md với bằng chứng, ghi BLOCKED nếu thiếu môi trường. Chỉ DONE sau khi các điều kiện đều đạt.

## Điều kiện dừng, quay lui và bảo trì
Dừng nếu không xác định được phạm vi đơn vị quản lý, chưa có Manager dự phòng hoặc chưa duyệt thời hạn và người giám sát ngoại lệ. Khi có sự cố: khóa ghi cấu hình, giữ ca và lượt hiện hữu, phục hồi policy đã duyệt cùng UI tương ứng, đối soát audit; không xóa liên kết hay cấp lại quyền toàn cục.

Dừng nếu mã lệch ngoài dự kiến, cần thay ngoài phạm vi, mất kiểm soát dữ liệu hoặc cùng cổng lỗi hai lần sau khi thử sửa. Báo bước, lệnh, nguyên nhân và trạng thái cần giữ. Không tự chạy migration trên DB thật.
