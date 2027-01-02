# 003 · IMP-03 — Liên kết tài khoản Staff với hồ sơ bác sĩ theo ID

## Trạng thái
Đã tích hợp mã · BLOCKED E2E / chưa kích hoạt · [Thực tế](../docs/OPERATIONS-V2.md) · P0 · L · HIGH · migration · 83a8b4e + working tree ngày 31/12/2026 · nhánh tien-feature. Phụ thuộc: 002: có thao tác đặt trạng thái theo ID và phiên bản.

## Vì sao và hiện trạng
backend/models/user.py:5–25 có department_id tùy chọn, role admin/hospital/staff. backend/models/doctor.py:6–17 có department_id nhưng chưa có user_id. frontend/app/doctor/page.tsx:161 dùng doctors.find theo khoa; backend/main.py:1697–1713 ưu tiên doctor_id của lịch; 3140–3179 chọn ID nhỏ nhất khi tạo lịch. UC09: lịch khoa khác ca phòng.

**Quyết định đích:** hospital quản lý nhân sự vận hành, phòng, dịch vụ và ca; admin quản trị danh tính/quyền hệ thống, hỗ trợ vận hành ngoại lệ có lý do và nhật ký; staff làm nghiệp vụ được phân công. Không dùng quyền mở portal hoặc thẻ 3D làm quyền y tế. Các chi tiết API, schema, phân quyền phụ dưới đây là đề xuất, không phải chức năng đã chạy. Chỉ chuyển chủ quyền vận hành ở bước 006.

## Phạm vi và Git
- Trước tiên: `git diff --stat 83a8b4e..HEAD -- backend/models/user.py backend/models/doctor.py backend/models/opd_schedule.py`, `git status --short -- backend/models/user.py backend/models/doctor.py backend/models/opd_schedule.py backend/database.py backend/main.py backend/accounts.py frontend/app/hospital/page.tsx frontend/app/doctor/page.tsx frontend/lib/i18n.tsx`, đọc cả diff local và file chưa track. Mốc HEAD thiếu thay đổi cục bộ. Đối chiếu lại bằng chứng trên, kể cả các thay đổi dự kiến từ bước phụ thuộc.
- Chỉ sửa trong: backend/models/user.py backend/models/doctor.py backend/models/opd_schedule.py backend/database.py backend/main.py backend/accounts.py frontend/app/hospital/page.tsx frontend/app/doctor/page.tsx frontend/lib/i18n.tsx, backend/tests/test_doctor_link.py, backend/tests_pg/test_doctor_link.py, tests/doctor_link-browser.py (ba file test mới), dòng trạng thái trong plans/README.md. Không thay provider, khóa, dữ liệu thật, hình học 3D hay tự nới quyền. Không reset/clean. Làm trên bản cô lập đủ thay đổi đã duyệt, nhánh đề xuất advisor/003-staff-doctor-link; nếu được phép commit, tách test và thay đổi theo mục đích, tên dạng “Liên kết tài khoản Staff với hồ sơ bác sĩ theo ID”. Không tự push, merge hoặc deploy.
- Giữ FastAPI Depends, HTTPException, SQLAlchemy transaction; kiểu lỗi như backend/rooms_api.py:1002–1041. UI dùng portalFetch, useI18n, không hardcode một ngôn ngữ. Đọc frontend/AGENTS.md và tài liệu Next cục bộ trước sửa UI. Thay schema chỉ theo hướng bổ sung, kiểm tra khởi tạo hai lần trên DB cũ và mới.

## Lệnh và môi trường
Chạy từ gốc repo trên bản cô lập, Python venv đã kích hoạt; theo .github/workflows/ci.yml: `(cd backend && uv pip install --require-hashes -r requirements-ci.txt)`, `(cd frontend && npm ci)` nếu thiếu gói → exit 0. Chỉ dùng dữ liệu giả, SQLite tạm và QL_TEST_POSTGRES_URL trỏ PG dùng một lần theo backend/tests_pg/README.md. Không để DATABASE_URL trỏ hệ thống thật. Baseline: `(cd backend && python -m pytest tests/test_api.py tests/test_rooms_api.py -q)` → xanh hoặc ghi lỗi nền và dừng nếu ảnh hưởng phạm vi.

## Các bước và cổng kiểm tra
1. Đếm hồ sơ thiếu liên kết, trùng tên, tài khoản nghỉ việc và bác sĩ khác khoa trên fixture. Đề xuất liên kết 1–1 đang hiệu lực qua bảng có FK, unique hai phía và lịch sử riêng. Xác nhận nghiệp vụ kiêm nhiệm trước khi áp unique. Không tự khớp theo tên, vị trí trả về hay số phòng.
   - Tạo backend/tests/test_doctor_link.py, theo fixture backend/tests/test_rooms_api.py hoặc test_api.py. Đặt test hiện trạng cần giữ có tên chứa baseline. `(cd backend && python -m pytest tests/test_doctor_link.py -k baseline -q)` → ít nhất một test chạy và đạt. Test hành vi đích phải thất bại đúng lý do trước sửa nếu chưa được hỗ trợ. Không giữ assertion yêu cầu hành vi sai.
2. Manager chọn hồ sơ Staff đang hoạt động từ danh mục tối thiểu và bác sĩ đúng khoa; Admin chỉ tạo/khóa tài khoản. Backend xác minh role, khoa, xung đột và ghi nhật ký; từ chối 409 nếu đã liên kết. GET ngữ cảnh của tôi trả bác sĩ theo user đã xác thực. Không thêm ID tài khoản vào GET /doctors công khai. Tách bác sĩ của tôi khỏi bác sĩ theo lịch khoa.
   - Kiểm tra backend trước UI; gom ghi và audit vào cùng transaction nếu có thay đổi trạng thái. `(cd backend && python -m pytest tests/test_doctor_link.py -q)` → mọi test đích đạt. Tạo backend/tests_pg/test_doctor_link.py dùng hai kết nối độc lập, kiểm tra nhất quán quyết định và trạng thái khi yêu cầu chồng nhau. `(cd backend && python -m pytest tests_pg/test_doctor_link.py -q -rs)` → ít nhất một test thực chạy, không skip.
3. UI hiển thị đúng hai danh tính nếu khác nhau, chặn ghi khi chưa ghép, có hướng dẫn liên hệ quản lý. Backend cũng chặn đổi trạng thái người khác dù đổi lựa chọn khoa. Không chặn quầy không có Doctor. Duyệt từng liên kết cũ; bật theo khoa sau khi danh sách thiếu cho ca sắp mở bằng 0.
   - `(cd frontend && npx tsc --noEmit && npm run lint -- --max-warnings 0 && npm run build)` → exit 0. Tạo tests/doctor_link-browser.py theo tests/hospital-management.py chỉ dùng localhost, hai tham số port và browser context riêng theo vai trò. Với frontend:3000 và API giả lập dữ liệu trên server tạm:8000 đang chạy, `python tests/doctor_link-browser.py 3000 8000` → exit 0 ở 390 và 1280 px, không lỗi trang, kiểm chứng API và trạng thái cuối thay vì chỉ thấy nút.

## Kiểm thử và vòng RSI
Đảo A/B cùng khoa không đổi đích; nhân viên không phải bác sĩ vẫn dùng quầy; khóa tài khoản thu hồi ghi ngay; hai quản lý gắn cùng hồ sơ chỉ một thành công; sửa liên kết không sửa lịch sử lượt.

Giữ một biến thể chưa dùng khi sửa (đảo thứ tự người thao tác hoặc thay phạm vi ngay trước gửi). Chạy lại hai lần trên fixture sạch; ghi phiên bản, role, hành động, kết quả dự kiến/thực, số bản ghi thay đổi và lỗi hồi quy, không ghi dữ liệu bệnh nhân hay mã bí mật. Nếu lệch, thu hẹp điều kiện rồi lặp với cùng tiêu chí, không hạ assertion.

## Đủ điều kiện hoàn thành
- [ ] Ba cổng trên đạt; ca từ chối không có tác dụng phụ nghiệp vụ.
- [ ] `(cd backend && python -m pytest tests -q && python -m pytest tests_pg -q -rs)` đạt, không dùng suite PG bị skip để kết luận. `git diff --check` sạch, đối chiếu `git status --short` với baseline, không sửa ngoài phạm vi.
- [ ] Cập nhật plans/README.md với bằng chứng, ghi BLOCKED nếu thiếu môi trường. Chỉ DONE sau khi các điều kiện đều đạt.

## Điều kiện dừng, quay lui và bảo trì
Nếu mô hình cho phép nhiều liên kết cùng lúc, dừng ràng buộc 1–1 và xin quyết định. Quay lui bằng ngừng ghi liên kết và chế độ chỉ đọc, không fallback chọn bác sĩ đầu tiên.

Dừng nếu mã lệch ngoài dự kiến, cần thay ngoài phạm vi, mất kiểm soát dữ liệu hoặc cùng cổng lỗi hai lần sau khi thử sửa. Báo bước, lệnh, nguyên nhân và trạng thái cần giữ. Không tự chạy migration trên DB thật.
