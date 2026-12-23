# Bộ nghiên cứu swarm toàn hệ thống QueueLess — mục lục

> Nguồn: 4 lane swarm subagent song song độc lập, đọc tĩnh toàn bộ hệ thống ngày 2026-12-13.
> Lệnh cấm xuyên suốt: không sửa code, không deploy, không push. File này và các file anh em là tài liệu tham khảo để phát triển tiếp.
> Đọc trước: `docs/ci-cd/HANDOFF-2026-12-13.md`, rồi file theo mảng bên dưới.

| File | Phạm vi | Câu hỏi trả lời |
| --- | --- | --- |
| `01-frontend-3d-ui.md` | FE Next/React, clinic3d WebGL, UI/UX/i18n/a11y | Bundle nằm ở đâu, 3D đã sẵn sàng chưa, nối trang thế nào |
| `02-backend-python-rust-parity.md` | FastAPI, Rust Axum SQLx, DB, parity hai backend | Backend nào là chuẩn, lệch nhau ở đâu, sửa theo thứ tự nào |
| `03-security-cicd-deploy.md` | Auth, CORS, secrets, GitHub Actions, Render/Vercel/container | Rủi ro thật nằm ở đâu, khóa cấu hình trước bằng gì |
| `04-qa-data-ops.md` | Test, dữ liệu demo, vận hành, chi phí | CI đang chạy được gì, thiếu test nào, vận hành còn trống gì |
| `05-roadmap-tong-hop.md` | Chéo hóa 4 lane thành lộ trình theo giai đoạn | Làm gì trước, việc nào là cấu hình, việc nào cần code riêng |

## Năm kết luận xuyên suốt bốn lane

1. **Python là backend hoàn chỉnh duy nhất hôm nay.** Rust là bản sao hàng đợi cũ đã cứng hoá tốt ở auth và `get_doctors`, nhưng thiếu toàn bộ cụm `/rooms/*`, thiếu Postgres, thiếu retention và mới có 21 test so với 201 của Python.
2. **3D chưa nối trang nhưng nền kỹ thuật đúng chuẩn.** `ClinicScene` lazy-load `ssr:false`, render-on-demand, fallback WebGL và reduced-motion đã sẵn. Việc còn lại là chọn một renderer, nối route lazy theo tương tác và đo bằng `next analyze`.
3. **Auth tốt, bề mặt trình duyệt và cấu hình là điểm yếu.** PBKDF2/JWT/OTP nhiều lớp đã đúng, nhưng PIN mặc định được seed, token ở `localStorage`, CORS regex rộng và retention chạy lúc khởi động là bốn điểm phải xử lý theo đúng thứ tự rủi ro.
4. **CI trên `stagging` đỏ chủ yếu vì nhánh đích cũ hơn local**, gồm thiếu `Cargo.lock`, một lỗi cú pháp thật ở `release.yml:118`, xung đột CodeQL default/advanced và license gitleaks. Đây là việc đồng bộ nhánh, không phải sửa ứng dụng.
5. **Chi phí vận hành lớn nhất là polling**, không phải tải trang: Doctor 4 giây, Admin và Queue 5 giây, OPD 8 giây đi thẳng backend. Mọi quyết định Vercel/Render phải tính trên số invocation này.

## Cách dùng bộ tài liệu này khi phát triển tiếp

- Việc ghi `CẤU HÌNH` làm được bằng thay đổi file hạ tầng hoặc GitHub Settings, không đụng logic ứng dụng.
- Việc ghi `CẦN CODE RIÊNG` phải qua đợt code riêng có review và test riêng, không gộp vào đợt CI/CD.
- Việc ghi `QUYẾT ĐỊNH` cần chủ dự án chốt trước khi code, điển hình là backend chuẩn cho roadmap phòng 3D và việc giữ hay thay `localStorage` bằng cookie.
