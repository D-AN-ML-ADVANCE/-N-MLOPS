# PLAN ĐIỀU PHỐI (nhánh `dieuphoi`) — không conflict với phần 2D đang làm

> Tài liệu lịch sử: quy tắc cũ về một số điện thoại chỉ có một lượt đã được thay thế. Xem [đặc tả hiện hành UC01–UC10, HĐ01–HĐ08](USE-CASES.md) và [bản Word](USE-CASES.docx).


Ngày chốt: 2026-12-11 · Cơ sở: `LO_TRINH_DIEU_PHOI.md` + 2 docx đặc tả UML/điều phối + `CLINIC-2D-PLAN.md` + base `Hospital-Management-main/` tại chỗ.
Trạng thái: **HOÀN THÀNH đợt điều phối 2026-12-12 (tiếp tục sau handoff ngủ)**. Backend API + model + router, test UC01-UC05/UC07 (backend/tests/test_rooms_api.py, pytest toàn backend 67 passed) và frontend (lib/rooms.ts, /reception, /reception/twin, /doctor/room, app/admin/RoomShifts.tsx; npx tsc --noEmit exit 0, npm run build xanh đủ route mới) đã commit trên nhánh dieuphoi (c342ea7, 9043ed0). Phần 2D (đóng băng ở bản gốc) không đụng: sha256 3 file cấm trùng snapshot dieuphoi (4f7c1dfc clinic2d-data.ts, bff75de4 Clinic2DClient.tsx, 8108d164 page.tsx). Còn Smoke sống 6.4 hoàn [ADDRESS] (API 20/20 PASS; 3 route HTTP 200). Backlog §8 [PERSON_NAME].


Cap nhat 2026-12-13: backend 73 passed (them test gan sai dich vu, transfer lap, sua test SSE treo), frontend lint/tsc exit 0, build 27 routes xanh; smoke song tren backend that PASS (login 3 portal + overview 200; luong quay intake/assign/call/consult/complete tren DB E2E rieng). E2E browser qua @e2e-dev chua chay duoc (Firefox bridge can bam Add thu cong) - da thay bang smoke API that; giu nguyen 3 file test portal chua tick trong E2E_CHECKPOINT.

Cap nhat 2026-12-13 (Batch A/B/C): backend 85 passed. Them: alias dich vu (cardio->cardiology...), event cancel/absent (cancel duoc ca luc awaiting chua co phong), POST /rooms/{id}/signal (khong tu tao ca gia khi chua co ca mo; cadence 15s thuong/45s khi called/busy, snapshot co signal_age_seconds/signal_fresh/cadence_seconds), median thoi gian kham that (median_consult_minutes, fallback avg cau hinh), map_x/map_y tren room/snapshot, POST /rooms/seed-demo idempotent (P101/P102/P103, admin), GET /rooms/permission-matrix, QR HMAC-SHA256 (GET /rooms/visits/{id}/qr, POST /rooms/visits/qr/verify), UC06 clinical steps (POST /rooms/visits/{id}/clinical/orders, POST /rooms/clinical/{step_id}/complete; chua xong step thi complete bi chan 409; complete ghi completed_by, replay la no-op). Frontend: reception co nut Cancel, twin hien signal/median/map, doctor/room co clinical steps (reset theo tung luot kham, hien completed_by). Kiem chung: pytest tests 85 passed, lint/tsc exit 0, build 27 routes. Live smoke API that (DB E2E rieng, cong 18080 vi 8000 bi tien trinh khac chiem): login 3 portal 200, seed-demo, mo ca+check-in, intake, assign P101, QR verify true, call/consult, clinical order 201, complete bi chan 409, clinical complete done, complete luot completed, signal fresh, permission-matrix - OVERALL PASS. Chua tick (giu nguyen): FE Tuan 1 va BE Tuan 1 ve demo 2 may/E2E browser that; toan bo muc 2D World (ngoai pham vi, khong dung).

## 0. Hiện trạng đã đối chiếu (sự thật tại chỗ, không suy đoán)

| Hạng mục | Base đang có | Đặc tả mong muốn | Khoảng trống |
|---|---|---|---|
| Backend | `backend/main.py` (1935 dòng): OTP, `POST /patients` (tự đăng ký theo khoa), `call/consult/complete/skip/cancel/requeue/call-next`, `queue-status`, admin analytics. Occupancy chặn theo **khoa** (1 người/phòng-khoa/ngày). | UC01 cấp số tại quầy chống lặp, UC02 phân phòng từ twin+W, UC03 gọi theo **phòng**, UC04 chuyển phòng, UC05 mở ca phòng, UC07 hành trình cá nhân | Chưa có mô hình phòng/ca/phân phòng. `Patient` chỉ có `department`(chuỗi)+`token_number`+`status`, không có `room_id/assignment/visit_step`, không có mốc called/consult riêng. POST /patients hiện là bệnh nhân tự đăng ký bằng OTP — **không** dùng làm kênh quầy. |
| Frontend | `/register` (bệnh nhân tự đăng ký), `/doctor` (staff console theo khoa), `/admin`, `/queue/[id]`, `/opds`, `/clinic-2d` | `/reception` (quầy), `/reception/twin` (sơ đồ điều phối), `/admin/RoomShifts`, `/doctor/room` | Các route trên **chưa tồn tại** ở bản local này (lộ [ADDRESS] mô tả ở mốc 4/PR1-4 trên GitHub `0f2214a`, không có tại chỗ). Nhánh này build lại theo đúng hợp đồng đó. |
| 2D đang làm | `frontend/app/clinic-2d/{page,Clinic2DClient}.tsx` + `frontend/lib/clinic2d-data.ts` (32 phòng, dữ liệu tĩnh `open/queueNow/waitMins`, sha256 đã ghi ở `_clinic2d_safe/CHECKSUMS.txt`), kế hoạch [PERSON_NAME] `CLINIC-2D-PLAN.md` | Bản đồ bệnh viện tĩnh cho bệnh nhân tra cứu + tìm đường | **Đóng băng**: không sửa 3 file trên ở nhánh này. Twin điều phối là màn **khác** (`/reception/twin`), dữ liệu sống từ API, không tái dùng data tĩnh của 2D. |
| Mã phòng | 2D: P101=[PERSON_NAME] tổng quát, **P102=[PERSON_NAME] mạch**, P103=Hô hấp. Đặc tả điều phối: P101/P102=[PERSON_NAME] tổng quát, P103=[PERSON_NAME]. | Hai hệ mã cùng tên P10x nhưng khác nghĩa | **Conflict đã biết, xử lý bằng seed riêng**: nhánh điều phối seed phòng logic `P101/P102/P103` theo nghĩa đặc tả (khoa `general`/`general`/`orthopedics`), **không** khẳng định trùng vật lý với 32 phòng 2D. Khi hợp nhất về sau phải có bảng ánh xạ phòng-vật lý ↔ phòng-điều phối (UC09). Không sửa data 2D để né conflict này. |

Lệnh kiểm chứng cơ sở (đã chạy trên bản gốc trước khi tách nhánh): `pytest` backend + `npm run build` frontend đều xanh (ghi ở mục 6).

## 1. Ranh giới không conflict (cứng)

**Cấm đụng ở nhánh `dieuphoi`** (đã copy nguyên trạng vào nhánh, chỉ đọc để tham chiếu mã phòng):

- `frontend/lib/clinic2d-data.ts`
- `frontend/app/clinic-2d/Clinic2DClient.tsx`, `frontend/app/clinic-2d/page.tsx`
- `docs/CLINIC-2D-PLAN.md` (bản ở gốc workspace), thư mục `_clinic2d_safe/`

**Được đụng / được thêm:**

- Backend: file **mới** `backend/rooms_api.py` (đúng tên lộ [ADDRESS] nhắc) + sửa tối thiểu `backend/main.py` (chỉ thêm `include_router` + import, không sửa logic cũ), thêm model mới trong `backend/models/room_twin.py` + đăng ký ở `models/__init__.py`, thêm cột nullable vào `Patient` qua `ensure_schema()` (tương thích ngược), test mới `backend/tests/test_rooms_api.py`.
- Frontend: route **mới** `/reception`, `/reception/twin`, `/doctor/room`, component mới `frontend/app/admin/RoomShifts.tsx`. Không sửa `/clinic-2d`, không sửa `/doctor/page.tsx`, `/admin/page.tsx`, `/register`, `/queue/[id]` ở đợt này (chỉ đọc). Helper mới `frontend/lib/rooms.ts` (không sửa `lib/api.ts`/`lib/auth.ts`).
- Tài liệu: file này nằm **trong** repo nhánh (`docs/PLAN-DIEUPHOI.md`), bản gốc ở `docs/` ngoài repo không sửa.

Vì repo gốc không có `.git`, "nhánh khác" thực hiện bằng: copy toàn bộ project sang thư mục anh em `_dieuphoi_branch/` (loại `node_modules/.next/*.db`), `git init` + commit mốc 0 nguyên trạng, rồi tạo nhánh git `dieuphoi` làm việc trên đó. Bản gốc `Hospital-Management-main/` giữ nguyên cho nhóm 2D.

## 2. Phạm vi đợt này (chốt theo lộ [ADDRESS]: nghiệm thu UC01–UC03 + chuyển phòng)

Chỉ làm phần phục vụ 3 UC nghiệm thu của lộ [ADDRESS] và UC04 chuyển phòng (tình huống ngoại lệ nghiệm thu), ánh xạ từ đặc tả UML:[PERSON_NAME]

| UC đặc tả | Đợt này | Cách làm trên base hiện có (không phá API cũ) |
|---|---|---|
| UC07 Tra cứu hành trình (một phần) | **Có (mỏng) + QR** | `GET /rooms/visits/{id}/journey` có kiểm soát bằng `claims_may_access` như `queue-status` cũ. QR điểm chạm đã làm ở đợt Batch A/B/C 2026-12-13: `GET /rooms/visits/{id}/qr` cấp payload + chữ ký HMAC-SHA256, `POST /rooms/visits/qr/verify` kiểm chứng bằng `hmac.compare_digest` (code: `rooms_api.py` visit_qr/verify_qr). |
| UC01 Cấp số tại quầy | **Có** | `POST /rooms/visits` (staff/admin): khóa chống lặp `idempotency_key` + chặn trùng SĐT đang active trong ngày (kế thừa quy tắc `create_patient`), sinh `token_number` theo khoa/ngày như cũ, trạng thái khởi đầu **`awaiting_assignment`** (chưa có trong base — thêm status mới, không đổi các status cũ). Alias dịch vụ đã làm đợt Batch A/B/C: `cardio->cardiology`, `ortho->orthopedics`, `gp->general`... (`SERVICE_ALIASES`). |
| UC05 Mở ca (một phần) | **Có** | `Room + RoomService + RoomShift`; `POST /rooms/shifts` chỉ admin: chồng giờ trên cùng phòng → `409`, ca cũ giữ nguyên (đúng UC01 của lộ trình 4 tuần). Điều dưỡng "xác nhận có mặt" = `POST /rooms/shifts/{id}/check-in` (staff). Tín hiệu nhịp đã làm đợt Batch A/B/C: `POST /rooms/{id}/signal` (không tự tạo ca giả khi chưa có ca mở), snapshot có `signal_age_seconds/signal_fresh/cadence_seconds` (thường 15s, khẩn 45s khi phòng `called/busy`). |
| UC02 Phân phòng + xếp hạng W | **Có** | `GET /rooms/snapshot?service=` lọc phòng đủ kiện (mở ca, đúng dịch vụ, còn nhận, đúng nhân sự ca), tính W theo công thức mục 7 đặc tả điều phối (vị trí bận: `max(0, còn lại ca)`; đã gọi: +1 lượt dự kiến; `avg_minutes` mặc định cấu hình theo dịch vụ, mặc định lấy hằng `AVERAGE_CONSULTATION_TIME=8` sẵn có; snapshot còn có `median_consult_minutes` từ thời gian khám thật, fallback về avg cấu hình). `POST /rooms/assignments` kiểm tra lại `room_version` optimistic-lock: lệch phiên bản → `409` kèm snapshot mới (đúng ngoại lệ UC02). Ghi `Assignment` + tăng `RoomState.version` cùng giao dịch. `POST /rooms/seed-demo` (admin, idempotent) tạo P101/P102/P103 phục vụ demo/test. |
| UC03 Gọi/xử lý theo phòng | **Có** | `POST /rooms/visits/{id}/events` với `type=call|consult|complete|skip|cancel|absent` (cancel/absent làm ở Batch A/B/C; cancel được cả khi lượt còn `awaiting_assignment` chưa có phòng): chặn gọi chồng **theo phòng** (đặc tả: P102 đang gọi thì chặn gọi tiếp ở P102, P101 cùng khoa vẫn gọi được) — khác quy tắc theo khoa của base cũ, giữ nguyên bản cũ không sửa. Ghi mốc `called_at/consulted_at/completed_at` riêng (base cũ không có). |
| UC04 Chuyển người đang chờ | **Có** | `POST /rooms/assignments/transfer`: chỉ khi lượt còn `waiting` ở phòng nguồn, phòng đích đủ kiện, `room_version` khớp cả 2 phòng → đóng assignment cũ, mở mới, giữ nguyên mã phiếu + giờ đăng ký, ghi `reason`. Lệch điều kiện → hủy toàn bộ (409). |
| UC08 Giám sát tải | **Có mức đọc + SSE** | Chính `GET /rooms/snapshot` + `room_version`, `waiting_count`, `called/consulting token` cho quầy đối chiếu. SSE `GET /rooms/stream` (`text/event-stream`, interval 5s, client helper trong `frontend/lib/rooms.ts`) đã có ở backend; các trang twin hiện vẫn đọc snapshot theo nhịp poll. Chưa làm đề xuất chuyển hàng loạt. Handled/turnaway/absent ngoài đợt: vẫn backlog. |
| UC09 Cấu hình phòng/quyền (mức tối thiểu) | **Có tối thiểu + permission-matrix** | `POST /rooms` (admin) tạo phòng với `code` ổn định + `map_x/map_y` (snapshot trả `map_x/map_y` để gắn vật lý sau này); quyền theo role sẵn có (`admin` cấu hình, `staff` vận hành quầy/phòng, bệnh nhân chỉ xem lượt của mình). `GET /rooms/permission-matrix` (staff+) liệt kê phòng + `RoomStaffAssignment` + vai trò theo phòng, đã có đợt Batch A/B/C. Chưa làm ma trận quyền chi tiết từng điều dưỡng-phòng ở mức khóa nghiệp vụ (backlog). |
| UC06 Cận lâm sàng nhiều bước | **Có tối thiểu (Batch A/B/C)** | `POST /rooms/visits/{id}/clinical/orders` tạo ClinicalStep pending + đặt `Patient.visit_step="clinical_pending"`; `POST /rooms/clinical/{step_id}/complete` ghi `completed_by`, replay là no-op; complete lượt khám bị chặn `409` khi còn step pending (kèm `pending_step_ids`); hết step thì `visit_step` trở về trạng thái lượt. Frontend `/doctor/room` có clinical steps. |

Ngoài đợt (backlog còn lại như lộ trình gốc): đề xuất chuyển hàng loạt ở twin, handled/turnaway ngoài các event đã có, thí nghiệm A/B (§10 đặc tả điều phối), và demo vật lý hai máy (đã có E2E hai phiên trình duyệt trên cùng API/DB ở cập nhật Week 1 cuối file). Các mục QR điểm chạm, tín hiệu nhịp 15s/khẩn 45s, vắng/hủy nâng cao, chỉ định cận lâm sàng từng ghi backlog ở đây đã làm ở đợt Batch A/B/C 2026-12-13 (xem bảng trên).

## 3. Mô hình dữ liệu mới (thêm, không đổi cũ)

- `rooms`: `id, code(unique, VD P101), name, department_code(FK chuỗi khoa như Patient.department), map_x, map_y, is_active`
- `room_services`: `room_id, service_code` (vd `general`, `orthopedics`; `service_code` dùng chung không gian với `department` của Patient để khỏi thêm bảng dịch vụ riêng ở đợt demo — ghi chú ánh xạ ở §8)
- `room_shifts`: `id, room_id, staff_name, open_at, close_at, accepts_new(bool), status(open/closed/paused...), checked_in_at, last_signal_at`
- `room_states`: `room_id(unique), version(int), updated_at` — mỗi biến động của phòng tăng `version` đúng 1 (phục vụ optimistic lock + sau này là nguồn SSE)
- `assignments`: `id, patient_id, room_id, shift_id, status(active/closed), reason, idempotency_key(unique), assigned_at, closed_at`
- `room_events`: nhật ký tối thiểu `id, room_id, patient_id, type, created_at` (phục vụ đối soát số chờ; chưa phải outbox đầy đủ)
- `Patient` thêm cột nullable: `called_at, consulted_at, completed_at` + `visit_step` (theo dõi bước hiện tại của lượt: `awaiting_assignment`/`clinical_pending`/trạng thái lượt) + trạng thái mới `awaiting_assignment` (chỉ dùng bởi luồng quầy; luồng tự đăng ký cũ giữ `waiting`)

Số chờ của phòng = đếm `Patient.status='waiting'` có assignment active về phòng đó (đúng định nghĩa §6 đặc tả điều phối: gọi tách khỏi số chờ). Phòng "sẵn sàng nhận" = ca đang mở + `accepts_new` + nhân sự đã check-in + vị trí trống (không có `called/consulting` active ở phòng); "đang khám nhưng vẫn nhận vào hàng" vẫn nằm trong snapshot với W>0.

## 4. API mới (chỉ thêm, prefix `/rooms`, giữ nguyên mọi route cũ)

```
POST /rooms                              admin       tạo phòng (UC09 tối thiểu)
GET  /rooms                              staff+      danh sách phòng
POST /rooms/shifts                       admin       mở ca, chống trùng giờ cùng phòng (UC01 lộ trình)
POST /rooms/shifts/{id}/check-in         staff+      điều dưỡng xác nhận tại phòng (UC05 một phần)
GET  /rooms/snapshot?service=<code>      staff+      phòng đủ kiện + W + version + số chờ (UC02/UC08)
POST /rooms/visits                       staff+      cấp phiếu tại quầy, chống lặp theo idempotency_key (UC01)
POST /rooms/assignments                  staff+      phân phòng theo room_version (UC02)
POST /rooms/assignments/transfer         staff+      chuyển phòng đang chờ (UC04)
POST /rooms/visits/{id}/events           staff+      call|consult|complete|skip|cancel|absent, ghi mốc riêng (UC03)
GET  /rooms/visits/{id}/journey          owner/staff hành trình cá nhân (UC07 một phần)
POST /rooms/{id}/signal                  staff+      tín hiệu nhịp phòng (15s thường / 45s khẩn) (Batch A/B/C)
GET  /rooms/visits/{id}/qr               staff+      QR lượt khám ký HMAC-SHA256 (UC07)
POST /rooms/visits/qr/verify             staff+      kiểm chứng QR (UC07)
POST /rooms/visits/{id}/clinical/orders  staff+      tạo bước cận lâm sàng pending (UC06)
POST /rooms/clinical/{step_id}/complete  staff+      hoàn tất bước cận lâm sàng (UC06)
GET  /rooms/permission-matrix            staff+      ma trận phòng/nhân sự/vai trò (UC09)
POST /rooms/seed-demo                    admin       seed P101/P102/P103 idempotent (demo/test)
GET  /rooms/stream                       staff+      SSE snapshot sống (UC08)
```

Lỗi dùng đúng mã đã có trong đặc tả: trùng giờ ca `409`, lệch `room_version` `409` kèm snapshot, phòng vừa ngừng nhận → giữ phiếu `awaiting_assignment`, gọi chồng cùng phòng `409`, bệnh nhân khác xem lượt `403` (tái dùng `claims_may_access`).

## 5. Frontend mới (route mới, không sửa trang cũ)

- `/reception` — quầy: cấp phiếu (form tên/SĐT/dịch vụ → nhận mã), danh sách chờ phân, chọn phòng từ snapshot (hiển thị lý do xếp hạng W), chuyển P101→P102 cho lượt đang chờ, nút mở sơ đồ điều phối.
- `/reception/twin` — sơ đồ điều phối đọc **API sống** (`GET /rooms/snapshot`): thẻ từng phòng mã/số chờ/trạng thái vị trí (`ready|busy|called|paused`)/độ mới dữ liệu. **Không** import `clinic2d-data.ts`, không vẽ 32 phòng tĩnh.
- `/doctor/room` — nhân viên phòng: theo `room_id` chọn từ snapshot, gọi → bắt đầu khám → hoàn tất cho lượt của phòng mình.
- `app/admin/RoomShifts.tsx` — form mở ca nối `POST /rooms/shifts`, hiện lỗi trùng giờ từ API. (Trang `/admin` cũ không sửa ở đợt này; việc gắn vào admin là một dòng import ở đợt tích hợp sau khi nhóm duyệt.)
- `lib/rooms.ts` — client mỏng cho các API trên, dùng `portalFetch/patientFetch` sẵn có.

## 6. Kiểm chứng bắt buộc trước khi bàn giao

Kết quả đã chạy 2026-12-12 trên nhánh dieuphoi: pytest 67 passed (gồm 11 test rooms mới), npx tsc --noEmit exit 0, npm run build xanh; sha256 3 file 2D cấm đụng giữ nguyên snapshot. Mục 6.4 đã chạy smoke sống 2026-12-12: API 20/20 PASS (admin mở ca/check-in, staff bị chặn mở ca, intake chống lặp, gán P101, twin snapshot, chuyển P102 giữ token, call/consult/complete) và 3 route mới HTTP 200 + heading đúng trên Next thật. Route /admin/rooms (gắn RoomShifts, commit ea85d18) cũng đã lint HTTP 200; build hiện 26 route. Cập nhật đối chiếu 2026-12-13: pytest đã lên 85 passed (logic mới Batch A/B/C nằm trong `backend/tests/test_rooms_api.py`, 29 hàm test rooms) và build 27 route; các dòng 6.1/6.4 bên dưới giữ nguyên văn tiêu chí đợt 2026-12-12, phần Batch A/B/C/Week 1 xem hai dòng cập nhật đầu file và bảng §2 đã đồng bộ.

1. `cd backend && python -m pytest tests -q` — toàn bộ test cũ xanh (không hồi quy) + test mới `test_rooms_api.py` đạt các tiêu chí kiểm thử trích từ đặc tả:
   - UC01: cấp lặp cùng `idempotency_key` trả cùng mã phiếu; phiếu mới N042 nằm trong danh sách chờ phân.
   - UC02: P101 có 3 chờ (W=24 với 6 phút/lượt cấu hình), P102 sẵn sàng (W=0) cùng dịch vụ, P103 khác dịch vụ bị loại; chọn P102 → chờ P102 tăng đúng 1.
   - UC05: ca trùng giờ cùng phòng bị `409`, ca cũ giữ nguyên; lễ tân tạo ca bị từ chối.
   - UC03/UC04: gọi chồng cùng phòng bị chặn, phòng khác cùng khoa vẫn gọi được; chuyển P101→P102 giữ mã phiếu/giờ đăng ký, số chờ hai phòng đổi đúng ±1, lượt đã `called` bị từ chối chuyển.
   - UC07: chủ phiếu xem được journey, SĐT khác bị `403`.
2. `cd frontend && npx tsc --noEmit && npm run build` xanh.
3. `sha256sum` 3 file 2D cấm đụng trong bản copy phải khớp `_clinic2d_safe/CHECKSUMS.txt` (bằng chứng không conflict).
4. Kiểm thử tay luồng duy nhất bằng 2 phiên trình duyệt riêng: admin mở ca → quầy cấp phiếu, gán P101, mở `/reception/twin` → chuyển sang P102 → bệnh nhân thấy đúng phòng → phòng gọi/hoàn tất (đúng 4 mốc lộ trình).

## 7. Thứ tự thực hiện trong nhánh

1. [XONG] Copy repo trừ node_modules/.next/*.db -> git init -> commit chore snapshot base (cebe70c) -> nhánh dieuphoi.
2. [XONG] Backend model + rooms_api.py + mount tối thiểu trong main.py (b932a75, ca630fe) -> test mục 6.1 (c342ea7, pytest 67 passed).
3. [XONG] Frontend lib/rooms.ts + 3 route + component admin (9043ed0).
4. [XONG] Build/test mục 6.1-6.3 xanh + checksum 2D giữ nguyên; smoke sống 6.4 (API 20/20 PASS, 3 route HTTP 200, commit b923cc6).

## 8. Điểm cần nhóm quyết khi hợp nhất về sau (ngoài phạm vi đợt này)

- Ánh xạ mã phòng điều phối ↔ phòng vật lý 2D (UC09/HĐ08): P102 điều phối ≠ P102 tim mạch trên bản đồ 2D.
- Có thay rule occupancy theo khoa của luồng cũ bằng theo phòng hay sống song song: đợt này sống song song (luồng quầy mới theo phòng, luồng tự đăng ký cũ theo khoa), khi hợp nhất phải chọn một.
- `service_code` hiện mượn không gian `department`; nếu tách dịch vụ khỏi khoa cần migration riêng.

Cap nhat 2026-12-13 (Week 1 browser): da chay E2E browser that bang Chromium headless voi 2 browser context tach biet (phien staff va phien benh nhan) tren cung 1 API (127.0.0.1:8001) + 1 DB E2E rieng (frontend 3000, NEXT_PUBLIC_API_URL=http://[IP_ADDRESS]:8001). Luong PASS toan bo: admin seed-demo P101/P102/P103, mo ca P101/P102 + check-in; staff login form -> /doctor; reception UI cap token #1 va Send here P101; benh nhan OTP (dev code) -> /journey thay "You are at P101"; doctor/room call -> consult -> complete; benh nhan tai lai thay completed; 2 phien tach biet (patient context khong co portal token). Bang chung: tests/week1-browser/e2e_week1.mjs + e2e.out (OVERALL PASS) + 4 anh shot-reception/journey/journey-done/doctor.png. Luu y trung thuc: day la 2 phien trinh duyet tach biet tren cung may (mo phong 2 may dung chung API/DB), chua phai 2 may vat ly that; cac muc 2D World van giu nguyen chua tick va khong dung.
