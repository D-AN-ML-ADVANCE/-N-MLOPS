# [PERSON_NAME] 2D — Hospital Management (QueueLess)
Ngày: 2026-12-11 · Trạng thái: PLAN chốt trước khi BUILD

## 1. Mục tiêu
Bản đồ 2D tầng 1 của bệnh viện giống bệnh viện thật: mọi phòng khám/khoa đều có vị trí trên sơ đồ,
người bệnh tìm được phòng, xem bác sĩ + giờ khám + số chờ, và được chỉ đường từ Cổng chính tới cửa phòng.

## 2. Đối tượng dùng
- Bệnh nhân/bệnh nhân mới: tìm phòng, đường đi, tránh hỏi đường.
- Thân nhân: tìm Nhà thuốc, Tiêm chủng, Lấy máu, Truyền dịch, phòng chờ.
- Nhân viên: tra cứu nhanh vị trí khoa phòng.

## 3. Bố cục mặt bằng (tầng 1, 32 phòng)
### Tòa nhà chính (4 hàng x 6 phòng, hành lang khung quanh)
Hàng Bắc: Nội tổng quát · Tim mạch · Hô hấp · Thần kinh & Đột quỵ · Tiêu hóa · Hội trường & Đào tạo
Hàng 2: Nhi khoa · Xét nghiệm Lab · Tiếp đón & Đăng ký · Bảo hiểm Y tế · Chẩn đoán hình ảnh X-quang/CT/MRI · Ngoại tổng quát
Hàng 3: Sản phụ khoa · Khám theo yêu cầu (VIP) · Phòng chờ lớn · Siêu âm & Thăm dò chức năng · Nội soi · Chấn thương chỉnh hình
Hàng Nam: Mắt · Tai Mũi Họng · Răng Hàm Mặt · Sảnh chính & Cổng vào · Nhà thuốc bệnh viện · Da liễu
### Cánh Tây — Dịch vụ khám (trục dọc trái)
Tiêm chủng & Phòng ngừa · Phòng lấy máu · Phòng truyền dịch · Quầy thông tin & Hướng dẫn
### Cánh Đông — Cấp cứu & Phẫu thuật (trục dọc phải, lối xe cứu thương phía Đông)
Hồi sức tích cực ICU · Khu phẫu thuật / Phòng mổ · Hồi tỉnh & Hậu phẫu · Cấp cứu ER
### Hạ tầng hiển thị
Cổng chính phía Nam (có bậc thềm vào sảnh) · Hành lang ngang/vòng · Thang bộ & Thang máy ở các nút giao ·
lối thoát EXIT · La bàn Bắc · Chú thích màu theo khu · Bãi xe (ghi chú dưới sơ đồ)

## 4. Luồng bệnh nhân chuẩn (để chỉ dẫn bám theo)
Cổng chính -> Sảnh/Tiếp đón -> (Bảo hiểm Y tế nếu cần) -> Phòng chờ -> Phòng khám chuyên khoa ->
Xét nghiệm/Chẩn đoán hình ảnh -> Nhà thuốc. Cấp cứu đi thẳng lối Đông, không qua sảnh chính.

## 5. Dữ liệu mỗi phòng (data model `ClinicRoom`)
id, code (P101...), nameVi, nameEn, labelLines (nhãn ngắn trong ô), zone (west/center/eastMain/eastCare),
category (kham/canlam/capcuu/dichvu/hanhchinh/daotao), doctor, hours, services[], open,
queueNow + waitMins suy từ id (ổn định, không random mỗi lần render), rect {x,y,w,h}, door {x,y},
keywords (tìm không dấu).

## 6. Tương tác bắt buộc
1. Zoom +/- , kéo pan, nút Fit; click phòng (phân biệt kéo vs click).
2. Tìm kiếm theo tên/mã/từ khóa không dấu; lọc theo Khu + theo nhóm chuyên khoa; danh sách phòng bấm để chọn & zoom.
3. Panel chi tiết: bác sĩ, giờ khám, trạng thái mở/đóng, số chờ, thời gian chờ, dịch vụ;
   nút "Tìm đường từ Cổng chính" và link sang /register (đăng ký số) + /opds (hàng chờ OPD sẵn có).
4. Tìm đường A->B: đồ thị nút giao hành lang + cửa phòng, Dijkstra, đường vẽ nét đứt chạy trên sơ đồ,
   mốc A/B, tổng mét + phút đi bộ (80 m/phút), danh sách bước rẽ trái/phải/đi thẳng.
5. Chú thích màu khu, trạng thái điểm chấm xanh (mở) / xám (đóng).

## 7. Kỹ thuật
- `frontend/lib/clinic2d-data.ts`: dữ liệu thuần + đồ thị + `findClinicPath()` (không phụ thuộc React).
- `frontend/app/clinic-2d/Clinic2DClient.tsx`: SVG tương tác (client component).
- `frontend/app/clinic-2d/page.tsx`: metadata + mount client.
- Pure data nên kiểm tra bằng build TypeScript của Next.

## 8. Lưu an toàn
Mỗi phần xong: copy vào `_clinic2d_safe/` (plan này + source), chạy build, ghi checksum SHA256.
Không đụng backend, không sửa các trang hiện có ngoài việc thêm route mới.

## 9. Nghiệm thu
- [x] Mở /clinic-2d thấy đủ phòng, nhãn đọc được, không chồng chữ. (Đã vượt scope gốc 32 -> 48 phòng từ đợt mở rộng 2026-12-12; E2E `count=48` trong `tests/clinic-2d-browser/e2e-final.out`, screenshot desktop/mobile đã xem trực tiếp.)
- [x] Tìm "tim mach" ra Tim mạch; lọc Khu Đông ra ICU/Phòng mổ/Cấp cứu. (Probe `tests/clinic-2d-browser/probe_plan9.out` PASS 9/9: tìm không dấu ra P102 đầu tiên; chip Cánh Đông ra 6 phòng gồm P601 ICU/P602 Phòng mổ/P604 ER.)
- [x] Chọn một phòng xa (VD ICU) -> đường vẽ đúng hành lang, có mét/phút + bước đi. (E2E final PASS: route ICU xuất phát tại bãi xe cứu thương phía Đông, kèm mét/phút và danh sách bước; ảnh `shot-final-desktop-icu.png`.)
- [x] Zoom/pan mượt, chọn phòng sau khi kéo không bị nhầm. (Probe PASS 9/9: kéo pan không đổi lựa chọn đang chọn, nút zoom đổi `viewBox`, click sạch sau pan/zoom chọn đúng phòng và ghi `?room=`.)
- [x] `npm run build` xanh; bản sao an toàn + checksum có trong `_clinic2d_safe/`. (`build-final.out` 27/27 static `BUILD_EXIT=0`; Client đồng bộ cả 4 bản hash `fb464c94...`; `sha256sum -c _clinic2d_safe/CHECKSUMS.txt` OK 7/7 sau cập nhật.)
