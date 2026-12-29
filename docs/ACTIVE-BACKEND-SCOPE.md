# PHẠM VI ĐANG LÀM — BACKEND / ALL-ELSE-OTHER

> Tài liệu lịch sử: quy tắc cũ về một số điện thoại chỉ có một lượt đã được thay thế. Xem [đặc tả hiện hành UC01–UC10, HĐ01–HĐ08](USE-CASES.md) và [bản Word](USE-CASES.docx).


Ngày chốt: 2026-12-13. File này là hướng dẫn riêng cho phần đang làm
(điều phối backend + frontend vận hành), song song với file đóng băng 2D
ở `_clinic2d_safe/FROZEN-2D-INSTRUCTIONS.md` (ngoài repo).
Trạng thái tại lúc lưu ngủ 2026-12-13: HEAD `98c0259`, cây git sạch,
swarm đợt 1 + UI gợi ý đã xong và đã thu hồi mọi worker.

## Ranh giới cứng

- **Được đụng:** backend điều phối (`backend/rooms_api.py`,
  `backend/models/room_twin.py`, `backend/main.py` mức tối thiểu,
  `backend/tests/`), frontend vận hành không thuộc `/clinic-2d`
  (`frontend/lib/rooms.ts`, `frontend/app/reception/`,
  `frontend/app/doctor/room/`, `frontend/app/admin/RoomShifts.tsx`,
  route `/admin/rooms`), tài liệu kế hoạch/handoff của phần backend.
- **Tuyệt đối không đụng:** toàn bộ phần 2D/UI/UX theo
  `_clinic2d_safe/FROZEN-2D-INSTRUCTIONS.md` — gồm
  `frontend/app/clinic-2d/*`, `frontend/lib/clinic2d-data.ts`,
  `docs/CLINIC-2D-PLAN.md`, `_clinic2d_safe/*`,
  `tests/clinic-2d-browser/*`. Mọi yêu cầu đụng 2D phải bị từ chối
  dứt khoát theo file đóng băng, trừ lệnh gỡ đóng băng rõ ràng.
- Màn `/reception/twin` thuộc phạm vi này (điều phối trên phòng logic
  P101/P102...), không thuộc 2D đóng băng.

## Hiện trạng thật đã đối chiếu (2026-12-13)

- Backend: `backend/rooms_api.py` có 22 route (đã gồm `GET /rooms/transfer-suggestions` ở swarm đợt 1). Đã có đủ UC01-UC05,
  UC07 journey + QR HMAC, UC06 clinical steps tối thiểu, UC08 snapshot
  + SSE `GET /rooms/stream`, UC09 tối thiểu + permission-matrix,
  `POST /rooms/seed-demo`, signal cadence 15s/45s, service aliases,
  cancel/absent, `median_consult_minutes`, `map_x/map_y`.
  Test: `backend/tests/test_rooms_api.py` 36 hàm test rooms (29 cũ + 4 siết chặt Batch A/B/C + 3 của transfer-suggestions, ở swarm đợt 1);
  toàn backend `python3 -m pytest tests -q` = 92 passed sau tích hợp swarm đợt 1.
- Frontend vận hành: `lib/rooms.ts` có helper SSE
  `openSnapshotStream`; màn `/reception/twin` ĐÃ nối SSE với fallback
  poll 5 giây + safety-net 6 giây, và đã được probe trình duyệt thật
  kiểm chứng ở swarm đợt 1 (stream chết -> header chuyển Polling ->
  trang tự cập nhật `waiting_count`, xem `tests/backend-sse-browser/`).
  Màn `/reception` đã hiện khối "Suggested transfers" dùng endpoint
  `transfer-suggestions` (advisory, nút "Use this suggestion" chỉ đặt
  sẵn phòng nguồn/đích rồi hướng dẫn chọn lượt + bấm "Move here",
  không tự chuyển); đã probe trình duyệt thật PASS 8/8
  (`tests/reception-suggest-browser/`).
  Các test SSE backend đã có:
  requires-auth, rejects-patient, yields-frame, unknown-service-frame.
  Ghi nhận trung thực: permission-matrix hiện KHÔNG có restriction
  theo phòng của caller và trường `roles.staff` luôn True (đã có test
  mới khóa đúng hành vi thật); QR chữ ký sai trả HTTP 200
  `valid=false` chứ không phải 403.
- Điểm yếu đã được siết ở swarm đợt 1 (2026-12-13):
  test cũ `test_permission_matrix_staff_restricted_to_assigned_rooms`
  giữ nguyên, và có thêm `test_permission_matrix_structure_and_patient_rejected`
  khóa đúng cấu trúc/hành vi thật; median có test chặt không nhánh rỗng;
  QR có test chữ ký bị sửa 1 ký tự; signal có test cadence 15s/45s +
  `signal_fresh` theo trạng thái phòng. Tên test cũ nhắc "restricted"
  vẫn gây hiểu lầm — đổi tên nằm ngoài phạm vi đợt này.

## Backlog đang làm (swarm, chia lane không giẫm file)

| Lane | Việc | File được sửa | Tiêu chí xong |
|---|---|---|---|
| A | Siết test thật cho signal/permission-matrix/median/QR-invalid | `backend/tests/test_rooms_api.py` | XONG: 4 test mới; file rooms 36 passed; toàn backend 92 passed khi tích hợp |
| B | Kiểm chứng độ bền SSE ở màn twin (stream chết -> fallback poll; reconnect khi quay lại tab) bằng probe trình duyệt trên server thật, sửa tối thiểu nếu probe fail | `frontend/app/reception/twin/page.tsx` | XONG: probe OVERALL PASS thật (`tests/backend-sse-browser/probe-sse.out`), không cần sửa code |
| C | Thêm `GET /rooms/transfer-suggestions?service=` gợi ý chuyển lượt đang chờ sang phòng đủ kiện tốt hơn (đọc từ snapshot/W hiện có, không tự chuyển) | `backend/rooms_api.py` (thêm route + helper nhỏ) + append test vào `backend/tests/test_rooms_api.py` PHẦN CUỐI có marker riêng để không đụng lane A | XONG: route staff+ trả `{service, generated_at, suggestions[]}` kèm `saved_minutes`, 3 test mới PASS; UI reception đã hiện gợi ý này (probe PASS 8/8) |

Quy tắc swarm đợt này: mỗi worker một lane/file riêng như trên, xong
lane nào thu hồi worker lane đó, root tích hợp và chạy kiểm chứng
toàn cục (`pytest`, `tsc`, lint targeted, build) trước khi commit.
Không worker nào được đụng file 2D đóng băng.

## Kiểm chứng bắt buộc trước khi bàn giao mỗi đợt

1. `cd backend && python3 -m pytest tests -q` toàn xanh.
2. `cd frontend && npx tsc --noEmit` exit 0 (khi có sửa frontend).
3. Lint targeted các file frontend đã sửa, exit 0.
4. `npm run build` xanh khi có sửa frontend.
5. `git status` chỉ chứa file thuộc phạm vi lane đã giao; tuyệt đối
   không có diff ở file 2D đóng băng.
