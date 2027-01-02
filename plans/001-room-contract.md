# 001 · IMP-02 — Đo quyền phòng theo hành động, không dùng cờ chung

## Trạng thái
Đã tích hợp mã · BLOCKED E2E / chưa kích hoạt · [Thực tế](../docs/OPERATIONS-V2.md) · P0 · M · MED · tests · 83a8b4e + working tree ngày 31/12/2026 · nhánh tien-feature. Phụ thuộc: Không.

## Vì sao và hiện trạng
backend/rooms_api.py:2047–2066 trả staff: bool(assigns) if assigns else True. Đây là danh sách phân công, không phải quyết định cá nhân. Dòng 2106–2139: signal lọc user_id khi đã phân phòng; chưa phân phòng có nhánh tương thích. Check-in tại 1002 chỉ kiểm role. backend/tests/test_rooms_api.py:549 kiểm HTTP và kiểu dữ liệu. frontend/lib/rooms.ts:178,421 nhận ma trận. UC08 cho cả ba xem tải nhưng chỉ staff/admin lấy đề xuất.

**Quyết định đích:** hospital quản lý nhân sự vận hành, phòng, dịch vụ và ca; admin quản trị danh tính/quyền hệ thống, hỗ trợ vận hành ngoại lệ có lý do và nhật ký; staff làm nghiệp vụ được phân công. Không dùng quyền mở portal hoặc thẻ 3D làm quyền y tế. Các chi tiết API, schema, phân quyền phụ dưới đây là đề xuất, không phải chức năng đã chạy. Chỉ chuyển chủ quyền vận hành ở bước 006.

## Phạm vi và Git
- Trước tiên: `git diff --stat 83a8b4e..HEAD -- backend/rooms_api.py frontend/lib/rooms.ts backend/tests/test_rooms_api.py`, `git status --short -- backend/rooms_api.py frontend/lib/rooms.ts backend/tests/test_rooms_api.py`, đọc cả diff local và file chưa track. Mốc HEAD thiếu thay đổi cục bộ. Đối chiếu lại bằng chứng trên, kể cả các thay đổi dự kiến từ bước phụ thuộc.
- Chỉ sửa trong: backend/rooms_api.py frontend/lib/rooms.ts backend/tests/test_rooms_api.py, backend/tests/test_room_contract.py, backend/tests_pg/test_room_contract.py, tests/room_contract-browser.py (ba file test mới), dòng trạng thái trong plans/README.md. Không thay provider, khóa, dữ liệu thật, hình học 3D hay tự nới quyền. Không reset/clean. Làm trên bản cô lập đủ thay đổi đã duyệt, nhánh đề xuất advisor/001-room-contract; nếu được phép commit, tách test và thay đổi theo mục đích, tên dạng “Đo quyền phòng theo hành động, không dùng cờ chung”. Không tự push, merge hoặc deploy.
- Giữ FastAPI Depends, HTTPException, SQLAlchemy transaction; kiểu lỗi như backend/rooms_api.py:1002–1041. UI dùng portalFetch, useI18n, không hardcode một ngôn ngữ. Đọc frontend/AGENTS.md và tài liệu Next cục bộ trước sửa UI. Thay schema chỉ theo hướng bổ sung, kiểm tra khởi tạo hai lần trên DB cũ và mới.

## Lệnh và môi trường
Chạy từ gốc repo trên bản cô lập, Python venv đã kích hoạt; theo .github/workflows/ci.yml: `(cd backend && uv pip install --require-hashes -r requirements-ci.txt)`, `(cd frontend && npm ci)` nếu thiếu gói → exit 0. Chỉ dùng dữ liệu giả, SQLite tạm và QL_TEST_POSTGRES_URL trỏ PG dùng một lần theo backend/tests_pg/README.md. Không để DATABASE_URL trỏ hệ thống thật. Baseline: `(cd backend && python -m pytest tests/test_api.py tests/test_rooms_api.py -q)` → xanh hoặc ghi lỗi nền và dừng nếu ảnh hưởng phạm vi.

## Các bước và cổng kiểm tra
1. Tạo fixture hai staff S1/S2, P102/P103, manager, admin và bệnh nhân. Dùng xác thực theo từng user, không mock require_role. Ghi rõ 200/403, version, last_signal_at và ID cho từng thao tác; chụp hành vi cũ riêng cho case chưa phân công và check-in khác phòng, không coi đó là chính sách đích.
   - Tạo backend/tests/test_room_contract.py, theo fixture backend/tests/test_rooms_api.py hoặc test_api.py. Đặt test hiện trạng cần giữ có tên chứa baseline. `(cd backend && python -m pytest tests/test_room_contract.py -k baseline -q)` → ít nhất một test chạy và đạt. Test hành vi đích phải thất bại đúng lý do trước sửa nếu chưa được hỗ trợ. Không giữ assertion yêu cầu hành vi sai.
2. Thêm trường phân biệt danh mục vai trò và quyết định của caller cho signal/check_in kèm reason_code. Tái dùng hàm quyết định của API, không sao chép boolean ở React. Giữ shape rooms/matrix/rows cũ trong giai đoạn chuyển; không cấp thêm quyền đọc cho hospital, không tiết lộ danh sách nhân sự qua snapshot.
   - Xác nhận cả response cũ và dữ liệu bổ sung. `(cd backend && python -m pytest tests/test_room_contract.py -q)` → mọi test đích đạt. Tạo backend/tests_pg/test_room_contract.py dùng hai kết nối độc lập, kiểm tra nhất quán quyết định và trạng thái khi yêu cầu chồng nhau. `(cd backend && python -m pytest tests_pg/test_room_contract.py -q -rs)` → ít nhất một test thực chạy, không skip.
3. So sánh dự báo và kết quả trên cùng fixture độc lập cho mỗi hành động. Trường hợp không có ca là trạng thái nghiệp vụ, không biến thành quyền. Bổ sung ca chỉ có thẻ 3D, ca bị khóa và nhân viên không có phân công.
   - `(cd frontend && npx tsc --noEmit && npm run lint -- --max-warnings 0 && npm run build)` → exit 0. Tạo tests/room_contract-browser.py theo tests/hospital-management.py chỉ dùng localhost, hai tham số port và browser context riêng theo vai trò. Với frontend:3000 và API giả lập dữ liệu trên server tạm:8000 đang chạy, `python tests/room_contract-browser.py 3000 8000` → exit 0 ở 390 và 1280 px, không lỗi trang, kiểm chứng API và trạng thái cuối thay vì chỉ thấy nút.

## Kiểm thử và vòng RSI
S1 được P102 không phát tín hiệu P103; Admin theo luật hiện hành; hospital đọc snapshot nhưng không đọc matrix; member không ghi; cấp thẻ 3D không đổi kết quả. Giữ test số truy vấn theo lô.

Giữ một biến thể chưa dùng khi sửa (đảo thứ tự người thao tác hoặc thay phạm vi ngay trước gửi). Chạy lại hai lần trên fixture sạch; ghi phiên bản, role, hành động, kết quả dự kiến/thực, số bản ghi thay đổi và lỗi hồi quy, không ghi dữ liệu bệnh nhân hay mã bí mật. Nếu lệch, thu hẹp điều kiện rồi lặp với cùng tiêu chí, không hạ assertion.

## Đủ điều kiện hoàn thành
- [ ] Ba cổng trên đạt; ca từ chối không có tác dụng phụ nghiệp vụ.
- [ ] `(cd backend && python -m pytest tests -q && python -m pytest tests_pg -q -rs)` đạt, không dùng suite PG bị skip để kết luận. `git diff --check` sạch, đối chiếu `git status --short` với baseline, không sửa ngoài phạm vi.
- [ ] Cập nhật plans/README.md với bằng chứng, ghi BLOCKED nếu thiếu môi trường. Chỉ DONE sau khi các điều kiện đều đạt.

## Điều kiện dừng, quay lui và bảo trì
Dừng nếu consumer cần cờ legacy để ra quyết định thật. Quay lui phần bổ sung response và parser cùng nhau; giữ test. Khi đổi luật ở 004–006 phải cập nhật cùng bộ hợp đồng.

Dừng nếu mã lệch ngoài dự kiến, cần thay ngoài phạm vi, mất kiểm soát dữ liệu hoặc cùng cổng lỗi hai lần sau khi thử sửa. Báo bước, lệnh, nguyên nhân và trạng thái cần giữ. Không tự chạy migration trên DB thật.
