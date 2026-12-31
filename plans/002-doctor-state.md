# 002 · IMP-01 — Đặt trạng thái đích của bác sĩ, chống thao tác lặp

## Trạng thái
Đã tích hợp mã · BLOCKED E2E / chưa kích hoạt · [Thực tế](../docs/OPERATIONS-V2.md) · P0 · M · HIGH · bug · 83a8b4e + working tree ngày 31/12/2026 · nhánh tien-feature. Phụ thuộc: 001: đã có test phân biệt quyền và trạng thái.

## Vì sao và hiện trạng
backend/main.py:1480–1490 đảo doctor.is_available; frontend/app/doctor/page.tsx:190 và frontend/app/hospital/page.tsx:649 dùng chung toggle. main.py:3251 còn một đường ghi qua sửa hồ sơ. backend/tests/test_api.py:290–313 dùng API cũ. UC03: không tự đóng lượt khi bác sĩ nghỉ.

**Quyết định đích:** hospital quản lý nhân sự vận hành, phòng, dịch vụ và ca; admin quản trị danh tính/quyền hệ thống, hỗ trợ vận hành ngoại lệ có lý do và nhật ký; staff làm nghiệp vụ được phân công. Không dùng quyền mở portal hoặc thẻ 3D làm quyền y tế. Các chi tiết API, schema, phân quyền phụ dưới đây là đề xuất, không phải chức năng đã chạy. Chỉ chuyển chủ quyền vận hành ở bước 006.

## Phạm vi và Git
- Trước tiên: `git diff --stat 83a8b4e..HEAD -- backend/main.py backend/models/doctor.py backend/database.py`, `git status --short -- backend/main.py backend/models/doctor.py backend/database.py backend/tests/test_api.py frontend/app/doctor/page.tsx frontend/app/hospital/page.tsx frontend/lib/i18n.tsx`, đọc cả diff local và file chưa track. Mốc HEAD thiếu thay đổi cục bộ. Đối chiếu lại bằng chứng trên, kể cả các thay đổi dự kiến từ bước phụ thuộc.
- Chỉ sửa trong: backend/main.py backend/models/doctor.py backend/database.py backend/tests/test_api.py frontend/app/doctor/page.tsx frontend/app/hospital/page.tsx frontend/lib/i18n.tsx, backend/tests/test_doctor_state.py, backend/tests_pg/test_doctor_state.py, tests/doctor_state-browser.py (ba file test mới), dòng trạng thái trong plans/README.md. Không thay provider, khóa, dữ liệu thật, hình học 3D hay tự nới quyền. Không reset/clean. Làm trên bản cô lập đủ thay đổi đã duyệt, nhánh đề xuất advisor/002-doctor-state; nếu được phép commit, tách test và thay đổi theo mục đích, tên dạng “Đặt trạng thái đích của bác sĩ, chống thao tác lặp”. Không tự push, merge hoặc deploy.
- Giữ FastAPI Depends, HTTPException, SQLAlchemy transaction; kiểu lỗi như backend/rooms_api.py:1002–1041. UI dùng portalFetch, useI18n, không hardcode một ngôn ngữ. Đọc frontend/AGENTS.md và tài liệu Next cục bộ trước sửa UI. Thay schema chỉ theo hướng bổ sung, kiểm tra khởi tạo hai lần trên DB cũ và mới.

## Lệnh và môi trường
Chạy từ gốc repo trên bản cô lập, Python venv đã kích hoạt; theo .github/workflows/ci.yml: `(cd backend && uv pip install --require-hashes -r requirements-ci.txt)`, `(cd frontend && npm ci)` nếu thiếu gói → exit 0. Chỉ dùng dữ liệu giả, SQLite tạm và QL_TEST_POSTGRES_URL trỏ PG dùng một lần theo backend/tests_pg/README.md. Không để DATABASE_URL trỏ hệ thống thật. Baseline: `(cd backend && python -m pytest tests/test_api.py tests/test_rooms_api.py -q)` → xanh hoặc ghi lỗi nền và dừng nếu ảnh hưởng phạm vi.

## Các bước và cổng kiểm tra
1. Đặc tả hai màn hình cùng thấy available=true, lần lượt yêu cầu nghỉ và thử lại sau mất phản hồi. Giữ fixture hai bác sĩ cùng khoa. Viết test tái hiện đảo hai lần bằng endpoint cũ; kiểm tra lượt đang khám không đổi.
   - Tạo backend/tests/test_doctor_state.py, theo fixture backend/tests/test_rooms_api.py hoặc test_api.py. Đặt test hiện trạng cần giữ có tên chứa baseline. `(cd backend && python -m pytest tests/test_doctor_state.py -k baseline -q)` → ít nhất một test chạy và đạt. Test hành vi đích phải thất bại đúng lý do trước sửa nếu chưa được hỗ trợ. Không giữ assertion yêu cầu hành vi sai.
2. Đề xuất PUT /doctors/{id}/availability với is_available và expected_version. Thêm version không âm, backfill rõ cho DB cũ; UPDATE có điều kiện theo id/version, ghi actor + giá trị cũ/mới trong cùng giao dịch. Nếu đã đúng đích trả trạng thái hiện tại không tăng phiên bản; khác đích và version cũ trả 409. Mọi đường ghi kể cả sửa hồ sơ và adapter cũ dùng cùng service; không cho staff sửa hồ sơ qua API hospital.
   - Kiểm tra backend trước UI; gom ghi và audit vào cùng transaction nếu có thay đổi trạng thái. `(cd backend && python -m pytest tests/test_doctor_state.py -q)` → mọi test đích đạt. Tạo backend/tests_pg/test_doctor_state.py dùng hai kết nối độc lập, kiểm tra nhất quán quyết định và trạng thái khi yêu cầu chồng nhau. `(cd backend && python -m pytest tests_pg/test_doctor_state.py -q -rs)` → ít nhất một test thực chạy, không skip.
3. Đổi cả hai UI sang trạng thái đích, khóa nút lúc gửi, hiển thị tên/ID đích, khi 409 tải mới chứ không tự đảo. Tắt toggle cũ sau khi kiểm kê client, không âm thầm đổi nghĩa. Chưa cho rằng bác sĩ đầu danh sách là đúng người; chỉ bật ghi Staff khi đã có xác minh danh tính ở 003.
   - `(cd frontend && npx tsc --noEmit && npm run lint -- --max-warnings 0 && npm run build)` → exit 0. Tạo tests/doctor_state-browser.py theo tests/hospital-management.py chỉ dùng localhost, hai tham số port và browser context riêng theo vai trò. Với frontend:3000 và API giả lập dữ liệu trên server tạm:8000 đang chạy, `python tests/doctor_state-browser.py 3000 8000` → exit 0 ở 390 và 1280 px, không lỗi trang, kiểm chứng API và trạng thái cuối thay vì chỉ thấy nút.

## Kiểm thử và vòng RSI
Hai client cùng nghỉ chỉ một lần đổi; mở lại với version cũ bị chặn nếu khác đích; thử ghi từ hai session PG và qua PUT hồ sơ; lỗi lưu audit rollback; không tự hủy, chuyển hay kết thúc lượt.

Giữ một biến thể chưa dùng khi sửa (đảo thứ tự người thao tác hoặc thay phạm vi ngay trước gửi). Chạy lại hai lần trên fixture sạch; ghi phiên bản, role, hành động, kết quả dự kiến/thực, số bản ghi thay đổi và lỗi hồi quy, không ghi dữ liệu bệnh nhân hay mã bí mật. Nếu lệch, thu hẹp điều kiện rồi lặp với cùng tiêu chí, không hạ assertion.

## Đủ điều kiện hoàn thành
- [ ] Ba cổng trên đạt; ca từ chối không có tác dụng phụ nghiệp vụ.
- [ ] `(cd backend && python -m pytest tests -q && python -m pytest tests_pg -q -rs)` đạt, không dùng suite PG bị skip để kết luận. `git diff --check` sạch, đối chiếu `git status --short` với baseline, không sửa ngoài phạm vi.
- [ ] Cập nhật plans/README.md với bằng chứng, ghi BLOCKED nếu thiếu môi trường. Chỉ DONE sau khi các điều kiện đều đạt.

## Điều kiện dừng, quay lui và bảo trì
Nếu còn client cũ chưa có kế hoạch chuyển, dừng bỏ endpoint. Rollback UI mới về chỉ đọc, giữ version và nhật ký, không bật lại toggle thiếu điều kiện.

Dừng nếu mã lệch ngoài dự kiến, cần thay ngoài phạm vi, mất kiểm soát dữ liệu hoặc cùng cổng lỗi hai lần sau khi thử sửa. Báo bước, lệnh, nguyên nhân và trạng thái cần giữ. Không tự chạy migration trên DB thật.
