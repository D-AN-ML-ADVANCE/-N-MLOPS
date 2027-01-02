# 004 · IMP-04 — Ràng buộc nhận ca và tín hiệu với phân công

## Trạng thái
Đã tích hợp mã · BLOCKED E2E / chưa kích hoạt · [Thực tế](../docs/OPERATIONS-V2.md) · P0 · L · HIGH · security · 83a8b4e + working tree ngày 31/12/2026 · nhánh tien-feature. Phụ thuộc: 003: đã phân biệt tài khoản, hồ sơ chuyên môn và nhân sự không phải bác sĩ.

## Vì sao và hiện trạng
backend/models/room_twin.py:95–125 lưu staff_name, checked_in_at, last_signal_at. backend/rooms_api.py:934 tạo ca chống chồng giờ, 1002–1040 check-in dùng cập nhật có điều kiện, 2106–2150 signal có scope. UC05: nhận lặp không tăng version, tín hiệu không tạo ca. frontend/lib/rooms.ts:319–326,417 gọi các API.

**Quyết định đích:** hospital quản lý nhân sự vận hành, phòng, dịch vụ và ca; admin quản trị danh tính/quyền hệ thống, hỗ trợ vận hành ngoại lệ có lý do và nhật ký; staff làm nghiệp vụ được phân công. Không dùng quyền mở portal hoặc thẻ 3D làm quyền y tế. Các chi tiết API, schema, phân quyền phụ dưới đây là đề xuất, không phải chức năng đã chạy. Chỉ chuyển chủ quyền vận hành ở bước 006.

## Phạm vi và Git
- Trước tiên: `git diff --stat 83a8b4e..HEAD -- backend/models/room_twin.py backend/database.py backend/rooms_api.py`, `git status --short -- backend/models/room_twin.py backend/database.py backend/rooms_api.py backend/tests/test_rooms_api.py frontend/lib/rooms.ts frontend/app/admin/RoomShifts.tsx frontend/app/doctor/page.tsx frontend/lib/i18n.tsx`, đọc cả diff local và file chưa track. Mốc HEAD thiếu thay đổi cục bộ. Đối chiếu lại bằng chứng trên, kể cả các thay đổi dự kiến từ bước phụ thuộc.
- Chỉ sửa trong: backend/models/room_twin.py backend/database.py backend/rooms_api.py backend/tests/test_rooms_api.py frontend/lib/rooms.ts frontend/app/admin/RoomShifts.tsx frontend/app/doctor/page.tsx frontend/lib/i18n.tsx, backend/tests/test_shift_owner.py, backend/tests_pg/test_shift_owner.py, tests/shift_owner-browser.py (ba file test mới), dòng trạng thái trong plans/README.md. Không thay provider, khóa, dữ liệu thật, hình học 3D hay tự nới quyền. Không reset/clean. Làm trên bản cô lập đủ thay đổi đã duyệt, nhánh đề xuất advisor/004-shift-ownership; nếu được phép commit, tách test và thay đổi theo mục đích, tên dạng “Ràng buộc nhận ca và tín hiệu với phân công”. Không tự push, merge hoặc deploy.
- Giữ FastAPI Depends, HTTPException, SQLAlchemy transaction; kiểu lỗi như backend/rooms_api.py:1002–1041. UI dùng portalFetch, useI18n, không hardcode một ngôn ngữ. Đọc frontend/AGENTS.md và tài liệu Next cục bộ trước sửa UI. Thay schema chỉ theo hướng bổ sung, kiểm tra khởi tạo hai lần trên DB cũ và mới.

## Lệnh và môi trường
Chạy từ gốc repo trên bản cô lập, Python venv đã kích hoạt; theo .github/workflows/ci.yml: `(cd backend && uv pip install --require-hashes -r requirements-ci.txt)`, `(cd frontend && npm ci)` nếu thiếu gói → exit 0. Chỉ dùng dữ liệu giả, SQLite tạm và QL_TEST_POSTGRES_URL trỏ PG dùng một lần theo backend/tests_pg/README.md. Không để DATABASE_URL trỏ hệ thống thật. Baseline: `(cd backend && python -m pytest tests/test_api.py tests/test_rooms_api.py -q)` → xanh hoặc ghi lỗi nền và dừng nếu ảnh hưởng phạm vi.

## Các bước và cổng kiểm tra
1. Bổ sung người được giao và người thực nhận bằng FK, bảo toàn tên lịch sử. Kiểm kê ca mở chưa có ID, không gán theo tên. Đề xuất ca hợp lệ [open_at,close_at) UTC, phòng hoạt động, đúng phân công còn hiệu lực. Cho phép nhiều nhân sự qua danh sách phân công khi đã được duyệt, không ép các vai trò phụ có Doctor.
   - Tạo backend/tests/test_shift_owner.py, theo fixture backend/tests/test_rooms_api.py hoặc test_api.py. Đặt test hiện trạng cần giữ có tên chứa baseline. `(cd backend && python -m pytest tests/test_shift_owner.py -k baseline -q)` → ít nhất một test chạy và đạt. Test hành vi đích phải thất bại đúng lý do trước sửa nếu chưa được hỗ trợ. Không giữ assertion yêu cầu hành vi sai.
2. Dùng chung kiểm tra cho check-in, tín hiệu và dự báo matrix. Kiểm tra danh tính trước cả nhánh trả lại ca đã nhận. Ghi người nhận, thời điểm, tín hiệu và version nguyên tử; giữ giới hạn tần suất. Staff trái phạm vi 403, ca không còn nhận 409. Giữ ngoại lệ nhận thay hiện hành trong giai đoạn chuyển có lý do và audit, chuyển sang chính sách 006 khi đủ điều kiện.
   - Kiểm tra backend trước UI; gom ghi và audit vào cùng transaction nếu có thay đổi trạng thái. `(cd backend && python -m pytest tests/test_shift_owner.py -q)` → mọi test đích đạt. Tạo backend/tests_pg/test_shift_owner.py dùng hai kết nối độc lập, kiểm tra nhất quán quyết định và trạng thái khi yêu cầu chồng nhau. `(cd backend && python -m pytest tests_pg/test_shift_owner.py -q -rs)` → ít nhất một test thực chạy, không skip.
3. Thêm Ca của tôi, giờ địa phương, phòng, nguyên nhân từ chối và người liên hệ. Thu hồi quyền cũ khi đổi phân công; không ngắt lượt đang khám hoặc âm thầm nhận thay. Chuyển ca có người tiếp nhận xác nhận; nếu chưa có người nhận, cảnh báo quản lý và dừng nhận lượt mới theo quyết định vận hành.
   - `(cd frontend && npx tsc --noEmit && npm run lint -- --max-warnings 0 && npm run build)` → exit 0. Tạo tests/shift_owner-browser.py theo tests/hospital-management.py chỉ dùng localhost, hai tham số port và browser context riêng theo vai trò. Với frontend:3000 và API giả lập dữ liệu trên server tạm:8000 đang chạy, `python tests/shift_owner-browser.py 3000 8000` → exit 0 ở 390 và 1280 px, không lỗi trang, kiểm chứng API và trạng thái cuối thay vì chỉ thấy nút.

## Kiểm thử và vòng RSI
S1/P102 và S2/P103; biên trước giờ, đúng mở, đúng đóng; gửi lại đúng user, gửi lại khác user; hai worker chỉ tăng version một lần; ngoài phạm vi không đổi last_signal_at. Test ca cũ, nghỉ đột xuất, không có phân công và khóa tài khoản.

Giữ một biến thể chưa dùng khi sửa (đảo thứ tự người thao tác hoặc thay phạm vi ngay trước gửi). Chạy lại hai lần trên fixture sạch; ghi phiên bản, role, hành động, kết quả dự kiến/thực, số bản ghi thay đổi và lỗi hồi quy, không ghi dữ liệu bệnh nhân hay mã bí mật. Nếu lệch, thu hẹp điều kiện rồi lặp với cùng tiêu chí, không hạ assertion.

## Đủ điều kiện hoàn thành
- [ ] Ba cổng trên đạt; ca từ chối không có tác dụng phụ nghiệp vụ.
- [ ] `(cd backend && python -m pytest tests -q && python -m pytest tests_pg -q -rs)` đạt, không dùng suite PG bị skip để kết luận. `git diff --check` sạch, đối chiếu `git status --short` với baseline, không sửa ngoài phạm vi.
- [ ] Cập nhật plans/README.md với bằng chứng, ghi BLOCKED nếu thiếu môi trường. Chỉ DONE sau khi các điều kiện đều đạt.

## Điều kiện dừng, quay lui và bảo trì
Không siết ca chưa ánh xạ hoặc chưa có phương án cho lượt đang khám. Tạm dừng cutover, giữ bản ghi đang phục vụ, chuyển xử lý ngoại lệ có audit; không cho phép tất cả khi mất cấu hình.

Dừng nếu mã lệch ngoài dự kiến, cần thay ngoài phạm vi, mất kiểm soát dữ liệu hoặc cùng cổng lỗi hai lần sau khi thử sửa. Báo bước, lệnh, nguyên nhân và trạng thái cần giữ. Không tự chạy migration trên DB thật.
