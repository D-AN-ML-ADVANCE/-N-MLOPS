# HANDOFF NGỦ — nhánh `dieuphoi` (lưu 2026-12-11 đêm)

Mở lại: `cd /mnt/d/Hospital-Management-main/_dieuphoi_branch && git status && git log -1`
Nhánh git: `dieuphoi`. Repo gốc `Hospital-Management-main/` **không** có git, dành cho nhóm 2D.
Plan chi tiết: `docs/PLAN-DIEUPHOI.md`. Bản workspace: `docs/quality/PLAN-DIEUPHOI-DRAFT.md`.

## 1. Đã xong (có trên git sau commit này)

- Snapshot base `cebe70c` (2D nguyên trạng lúc tách nhánh).
- Model mới `backend/models/room_twin.py`: Room, RoomService, RoomShift, RoomState, Assignment, RoomEvent.
- `Patient` thêm cột nullable: `intake_key`, `called_at`, `consulted_at`, `completed_at`.
- API `backend/rooms_api.py` (~886 dòng), prefix `/rooms`:
  - `POST/GET /rooms` — UC09 tối thiểu
  - `POST /rooms/shifts` (admin, chống trùng giờ 409) + `POST /rooms/shifts/{id}/check-in` — UC05
  - `GET /rooms/snapshot?service=` (W + eligible + room_version) — UC02/UC08
  - `GET /rooms/awaiting`, `GET /rooms/{id}/queue`
  - `POST /rooms/visits` (idempotency_key, status `awaiting_assignment`) — UC01
  - `POST /rooms/assignments` (optimistic lock `expected_room_version`) — UC02
  - `POST /rooms/assignments/transfer` — UC04 (chỉ lượt `waiting`)
  - `POST /rooms/visits/{id}/events` (`call|consult|complete|skip`, chặn gọi chồng **theo phòng**) — UC03
  - `GET /rooms/visits/{id}/journey` (403 SĐT khác) — UC07 mỏng
- Glue tối thiểu (làm lúc lưu đêm): `models/__init__.py` export model mới; `main.py` `ensure_schema()` thêm cột Patient + `app.include_router(rooms_router)`. Logic cũ trong `main.py` không đổi.

## 2. Dở / chưa làm (làm tiếp khi mở máy)

Thứ tự đúng plan mục 7:

1. **Test backend** `backend/tests/test_rooms_api.py` (chưa tồn tại). Fixtures sẵn: `client` là staff, `patient_headers` trong `conftest.py`. Nhớ: `clear_patients` chỉ xóa `Patient` — test mới phải tự dọn Assignment/RoomEvent/RoomShift/Room (hoặc mở rộng fixture). Tiêu chí: PLAN mục 6.1 (UC01/02/05/03/04/07).
2. **Seed demo** P101/P102 (dịch vụ `general`, avg 6 phút) + P103 (`orthopedics`). Chưa có. Cần cho test UC02.
3. **Frontend** chưa có:
   - `frontend/lib/rooms.ts` (client mỏng, dùng `getApiBaseUrl()` trong `lib/api.ts` + token từ `lib/auth.ts`)
   - `/reception`, `/reception/twin`, `/doctor/room`
   - `frontend/app/admin/RoomShifts.tsx` (chưa gắn vào `/admin` cũ)
4. Chưa chạy `pytest` / `tsc` / `npm run build` trên bản có code mới.
5. Chưa kiểm thử tay 2 trình duyệt (PLAN mục 6.4).

## 3. Cấm đụng (2D đang làm ở bản gốc)

Không sửa 3 file này trong nhánh `dieuphoi`:
- `frontend/lib/clinic2d-data.ts`
- `frontend/app/clinic-2d/Clinic2DClient.tsx`
- `frontend/app/clinic-2d/page.tsx`

Sha tại snapshot nhánh (commit mốc 0, **không** so với file sống ở `Hospital-Management-main/` vì nhóm 2D đang sửa song song):
- data `4f7c1dfc224027bec19b8a5bca75c1c68daf648cfd4b77fede2f054b53ec9d38`
- page `8108d1643151be1c2348696ce573a773fa81beccb3f7c7da96c90014ca53b938`
- Clinic2DClient `bff75de40c94a1bf94d648613f447b5d36e922e47fcbc6ac2a37dd7933387a89` (lệch `_clinic2d_safe/CHECKSUMS.txt` vì 2D sửa sau lúc copy)

Twin điều phối là `/reception/twin`, API sống, **không** import `clinic2d-data.ts`.

Conflict mã phòng: P102 điều phối = Nội tổng quát; P102 trên 2D = Tim mạch. Seed logic theo đặc tả, không sửa data 2D.

## 4. Lệnh mở lại (copy-paste)

```bash
cd /mnt/d/Hospital-Management-main/_dieuphoi_branch
git checkout dieuphoi
git log --oneline -5
# 1) test backend
cd backend && python -m pytest tests -q
# 2) sau khi có frontend
cd ../frontend && npx tsc --noEmit && npm run build
# 3) chứng minh không đụng 2D
sha256sum frontend/lib/clinic2d-data.ts frontend/app/clinic-2d/Clinic2DClient.tsx frontend/app/clinic-2d/page.tsx
```

## 5. Ghi chú kỹ thuật cho session sau

- Occupancy luồng cũ vẫn theo **khoa** (`main.py`). Luồng quầy mới theo **phòng**. Sống song song.
- `service_code` mượn không gian `department` (`general` / `orthopedics`).
- `GET /rooms/{room_id}/queue` đứng **sau** `/snapshot` và `/awaiting` (tránh nuốt path tĩnh).
- Import `rooms_api` đặt sau `app = FastAPI(...)` để tránh vòng import với `main.py`. Model phải nằm trong `models/__init__.py` **trước** `Base.metadata.create_all`.
- Backlog (không làm đợt này): UC06 cận lâm sàng, SSE `/rooms/stream`, nhịp 15s/45s, QR, W học từ trung vị, ma trận quyền điều dưỡng-phòng.
