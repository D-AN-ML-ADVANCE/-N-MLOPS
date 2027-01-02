# 005 · IMP-05 — Phân quyền nghiệp vụ Staff không thêm role đăng nhập

## Trạng thái
Đã tích hợp mã · BLOCKED E2E / chưa kích hoạt · [Thực tế](../docs/OPERATIONS-V2.md) · P1 · L · HIGH · security · 83a8b4e + working tree ngày 31/12/2026 · nhánh tien-feature. Phụ thuộc: 004: kiểm tra phân công và ca theo tài khoản đã có ở API phòng.

## Vì sao và hiện trạng
frontend/lib/PortalGuard.tsx:11–23 cho admin mở cổng nhưng không cấp chức năng lâm sàng. backend/auth.py:239–274 kiểm tra tài khoản. backend/rooms_api.py:49 STAFF gồm staff và admin. backend/care.py:100–154 và backend/aftercare.py:20 dùng staff riêng; backend/appointments.py:169–179 nhận hẹn. UC06: ClinicalStep tại phòng khác luồng /care. Không gộp hai luồng.

**Quyết định đích:** hospital quản lý nhân sự vận hành, phòng, dịch vụ và ca; admin quản trị danh tính/quyền hệ thống, hỗ trợ vận hành ngoại lệ có lý do và nhật ký; staff làm nghiệp vụ được phân công. Không dùng quyền mở portal hoặc thẻ 3D làm quyền y tế. Các chi tiết API, schema, phân quyền phụ dưới đây là đề xuất, không phải chức năng đã chạy. Chỉ chuyển chủ quyền vận hành ở bước 006.

## Phạm vi và Git
- Trước tiên: `git diff --stat 83a8b4e..HEAD -- backend/auth.py backend/models/user.py backend/database.py`, `git status --short -- backend/auth.py backend/models/user.py backend/database.py backend/capabilities.py backend/main.py backend/rooms_api.py backend/care.py backend/aftercare.py backend/appointments.py backend/accounts.py frontend/lib/PortalGuard.tsx frontend/lib/auth.ts frontend/lib/i18n.tsx frontend/app/doctor frontend/app/reception frontend/app/hospital/page.tsx`, đọc cả diff local và file chưa track. Mốc HEAD thiếu thay đổi cục bộ. Đối chiếu lại bằng chứng trên, kể cả các thay đổi dự kiến từ bước phụ thuộc.
- Chỉ sửa trong: backend/auth.py backend/models/user.py backend/database.py backend/capabilities.py backend/main.py backend/rooms_api.py backend/care.py backend/aftercare.py backend/appointments.py backend/accounts.py frontend/lib/PortalGuard.tsx frontend/lib/auth.ts frontend/lib/i18n.tsx frontend/app/doctor frontend/app/reception frontend/app/hospital/page.tsx, backend/tests/test_staff_capabilities.py, backend/tests_pg/test_staff_capabilities.py, tests/staff_capabilities-browser.py (ba file test mới), dòng trạng thái trong plans/README.md. Không thay provider, khóa, dữ liệu thật, hình học 3D hay tự nới quyền. Không reset/clean. Làm trên bản cô lập đủ thay đổi đã duyệt, nhánh đề xuất advisor/005-staff-capabilities; nếu được phép commit, tách test và thay đổi theo mục đích, tên dạng “Phân quyền nghiệp vụ Staff không thêm role đăng nhập”. Không tự push, merge hoặc deploy.
- Giữ FastAPI Depends, HTTPException, SQLAlchemy transaction; kiểu lỗi như backend/rooms_api.py:1002–1041. UI dùng portalFetch, useI18n, không hardcode một ngôn ngữ. Đọc frontend/AGENTS.md và tài liệu Next cục bộ trước sửa UI. Thay schema chỉ theo hướng bổ sung, kiểm tra khởi tạo hai lần trên DB cũ và mới.

## Lệnh và môi trường
Chạy từ gốc repo trên bản cô lập, Python venv đã kích hoạt; theo .github/workflows/ci.yml: `(cd backend && uv pip install --require-hashes -r requirements-ci.txt)`, `(cd frontend && npm ci)` nếu thiếu gói → exit 0. Chỉ dùng dữ liệu giả, SQLite tạm và QL_TEST_POSTGRES_URL trỏ PG dùng một lần theo backend/tests_pg/README.md. Không để DATABASE_URL trỏ hệ thống thật. Baseline: `(cd backend && python -m pytest tests/test_api.py tests/test_rooms_api.py -q)` → xanh hoặc ghi lỗi nền và dừng nếu ảnh hưởng phạm vi.

## Các bước và cổng kiểm tra
1. Lập bảng action → API → đối tượng → ca/phòng → ngoại lệ. Đề xuất quầy intake/QR/assign/transfer/check-in hẹn; điều phối đề xuất; bác sĩ gọi/khám/chuyển khoa/kế hoạch; kỹ thuật viên trả bước đúng dịch vụ; dược xác nhận cấp thuốc. Ưu tiên, điều dưỡng, nhận kết quả và người kiêm nhiệm phải được duyệt cụ thể trước khi bật. Không tạo module thu ngân mới.
   - Tạo backend/tests/test_staff_capabilities.py, theo fixture backend/tests/test_rooms_api.py hoặc test_api.py. Đặt test hiện trạng cần giữ có tên chứa baseline. `(cd backend && python -m pytest tests/test_staff_capabilities.py -k baseline -q)` → ít nhất một test chạy và đạt. Test hành vi đích phải thất bại đúng lý do trước sửa nếu chưa được hỗ trợ. Không giữ assertion yêu cầu hành vi sai.
2. Tạo policy backend quyết định theo tài khoản active + capability đã duyệt + phạm vi nghiệp vụ + hoàn cảnh. Phạm vi quầy theo bộ phận, không bắt buộc ca bác sĩ; giữ quan hệ điều trị và phạm vi phòng cho dữ liệu chuyên môn. Manager chỉ phân công trong danh mục đã phê duyệt; không tự cấp đặc quyền. Admin quản trị tài khoản, không tự nhận staff-only. Áp cho đường khoa và phòng, cả đọc, ghi, xuất và các endpoint phụ; không dựa vào JWT cũ hay thẻ 3D.
   - Kiểm tra backend trước UI; gom ghi và audit vào cùng transaction nếu có thay đổi trạng thái. `(cd backend && python -m pytest tests/test_staff_capabilities.py -q)` → mọi test đích đạt. Tạo backend/tests_pg/test_staff_capabilities.py dùng hai kết nối độc lập, kiểm tra nhất quán quyết định và trạng thái khi yêu cầu chồng nhau. `(cd backend && python -m pytest tests_pg/test_staff_capabilities.py -q -rs)` → ít nhất một test thực chạy, không skip.
3. UI nhận tập quyền của chính phiên, ẩn tác vụ không hợp lệ, giải thích thiếu ca; khi 403/đổi tài khoản xóa cache và tải lại. So sánh quyết định cũ/mới không ghi dữ liệu bệnh nhân, triển khai từng nhóm đã đủ phân công; ca đang phục vụ có người thay trước khi thu hồi.
   - `(cd frontend && npx tsc --noEmit && npm run lint -- --max-warnings 0 && npm run build)` → exit 0. Tạo tests/staff_capabilities-browser.py theo tests/hospital-management.py chỉ dùng localhost, hai tham số port và browser context riêng theo vai trò. Với frontend:3000 và API giả lập dữ liệu trên server tạm:8000 đang chạy, `python tests/staff_capabilities-browser.py 3000 8000` → exit 0 ở 390 và 1280 px, không lỗi trang, kiểm chứng API và trạng thái cuối thay vì chỉ thấy nút.

## Kiểm thử và vòng RSI
Test bảng cho từng action có ít nhất một cho phép và một từ chối trực tiếp qua API; staff quầy không cấp thuốc, dược không lập đơn, hospital không chuyển lượt, admin không /care, bệnh nhân vẫn xem đúng lượt; test đổi ca, tài khoản khóa, quyền bị thu hồi giữa phiên và nhiều chức năng hợp lệ.

Giữ một biến thể chưa dùng khi sửa (đảo thứ tự người thao tác hoặc thay phạm vi ngay trước gửi). Chạy lại hai lần trên fixture sạch; ghi phiên bản, role, hành động, kết quả dự kiến/thực, số bản ghi thay đổi và lỗi hồi quy, không ghi dữ liệu bệnh nhân hay mã bí mật. Nếu lệch, thu hẹp điều kiện rồi lặp với cùng tiêu chí, không hạ assertion.

## Đủ điều kiện hoàn thành
- [ ] Ba cổng trên đạt; ca từ chối không có tác dụng phụ nghiệp vụ.
- [ ] `(cd backend && python -m pytest tests -q && python -m pytest tests_pg -q -rs)` đạt, không dùng suite PG bị skip để kết luận. `git diff --check` sạch, đối chiếu `git status --short` với baseline, không sửa ngoài phạm vi.
- [ ] Cập nhật plans/README.md với bằng chứng, ghi BLOCKED nếu thiếu môi trường. Chỉ DONE sau khi các điều kiện đều đạt.

## Điều kiện dừng, quay lui và bảo trì
Dừng nếu chủ nghiệp vụ chưa xác nhận phạm vi ưu tiên/kiêm nhiệm hoặc có đường API bỏ kiểm tra. Rollback theo nhóm về chính sách đã duyệt gần nhất, không mặc định cho phép. Mỗi action mới phải có rule và test từ chối.

Dừng nếu mã lệch ngoài dự kiến, cần thay ngoài phạm vi, mất kiểm soát dữ liệu hoặc cùng cổng lỗi hai lần sau khi thử sửa. Báo bước, lệnh, nguyên nhân và trạng thái cần giữ. Không tự chạy migration trên DB thật.
