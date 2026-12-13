# NGỦ — HANDOFF MASTER (2026-12-11 đêm, ~21:11 VN)
> Đọc file này đầu tiên khi mở lại. 2 nhánh việc song song: **(A) Clinic 2D** ở bản gốc, **(B) Điều phối `dieuphoi`** ở bản copy có git. Không trộn 2 bản.

## 0. Bản đồ thư mục (sự thật tại chỗ)

```
D:\Hospital-Management-main\            <- workspace mở máy này (KHÔNG có .git)
  SLEEP-HANDOFF-MASTER.md               <- file này (bản chính)
  docs\CLINIC-2D-PLAN.md  docs\LO_TRINH_DIEU_PHOI.md
  docs\*.docx                           <- đặc tả điều phối + UML (gốc để đối chiếu)
  docs\quality\                         <- audits + handoff + raw text trích từ docx
  _clinic2d_safe\                       <- backup AN TOÀN 2D + CHECKSUMS.txt + ảnh chụp
  Hospital-Management-main\             <- (A) BẢN GỐC đang chạy, KHÔNG git, nhóm 2D sửa ở đây
  _dieuphoi_branch\                     <- (B) BẢN COPY có git, nhánh dieuphoi, việc điều phối ở đây
```

---

## 1. ĐÃ XONG

### (A) Clinic 2D — bản gốc `Hospital-Management-main/`
- Route `/clinic-2d`: `frontend/app/clinic-2d/page.tsx` + `Clinic2DClient.tsx` + `frontend/lib/clinic2d-data.ts` (38 phòng/phần tử, bản đồ tầng 1, tìm kiếm không dấu, lọc khu/nhóm, zoom/pan/pinch, tìm đường A->B, panel phòng).
- Đã fix theo 2 audit (UI + A11Y): phòng bấm được bằng bàn phím (`tabindex/role=button/aria-label/aria-pressed/Enter-Space`), pinch 2 ngón, search có label ẩn + `type=search`, focus ring, `prefers-reduced-motion`, nút phóng 44px/chip 36px + `aria-pressed`, `aria-live` số chờ/kết quả, deep-link `?room=<id>`, dim phòng lọc thì `aria-hidden`.
- Bằng chứng: `npm run build` xanh, route Static. DOM served 38/38 phòng role=button. Ảnh `_clinic2d_safe/a11y-after-desktop.png` + `a11y-after-mobile.png`. Prerender `_clinic2d_safe/clinic-2d-prerendered.html`.
- Audit gốc (điểm trước fix): `docs/quality/CLINIC2D-UI-AUDIT.md` (P0x2,P1x4,P2x5,P3x3), `CLINIC2D-A11Y-AUDIT.md` (P0x1,P1x5,P2x6,P3x4). Handoff riêng: `docs/quality/CLINIC2D-HANDOFF.md` = `_clinic2d_safe/CLINIC2D-HANDOFF.md`.
- **Backup an toàn:** `_clinic2d_safe/` gồm source + plan + audits + html + png + `CHECKSUMS.txt`. File sống ở bản gốc khớp backup (xem mục 5).

### (B) Điều phối — nhánh `dieuphoi` trong `_dieuphoi_branch/` (ĐÃ COMMIT, cây sạch)
```
b932a75 feat(dieuphoi): backend rooms API + model, pause for sleep handoff
cebe70c chore: snapshot base truoc nhanh dieuphoi (2D nguyên trạng lúc tách nhánh)
```
- Model mới `backend/models/room_twin.py` (118 dòng): `Room, RoomService, RoomShift, RoomState, Assignment, RoomEvent`.
- `Patient` thêm cột nullable: `intake_key, called_at, consulted_at, completed_at` (`backend/models/patient.py`).
- API `backend/rooms_api.py` (886 dòng), prefix `/rooms`:
  - `POST/GET /rooms` (UC09 tối thiểu)
  - `POST /rooms/shifts` admin chống trùng giờ 409 + `POST /rooms/shifts/{id}/check-in` (UC05)
  - `GET /rooms/snapshot?service=` tính W + `room_version` (UC02/UC08), `GET /rooms/awaiting`, `GET /rooms/{id}/queue`
  - `POST /rooms/visits` idempotency_key, status `awaiting_assignment` (UC01)
  - `POST /rooms/assignments` optimistic lock `expected_room_version` -> 409 (UC02)
  - `POST /rooms/assignments/transfer` chỉ khi `waiting` (UC04)
  - `POST /rooms/visits/{id}/events` `call|consult|complete|skip`, chặn gọi chồng cùng phòng (UC03)
  - `GET /rooms/visits/{id}/journey` 403 SĐT khác (UC07 mỏng)
- Glue tối thiểu: `backend/models/__init__.py` export model mới; `backend/main.py` (`ensure_schema()` thêm cột + `include_router(rooms_router)`). Logic cũ trong `main.py` không đổi.
- Plan chi tiết: `_dieuphoi_branch/docs/PLAN-DIEUPHOI.md` (= `docs/quality/PLAN-DIEUPHOI-DRAFT.md`). Handoff riêng: `_dieuphoi_branch/docs/SLEEP-HANDOFF.md` (= `docs/quality/DIEUPHOI-SLEEP-HANDOFF.md`).
- Nguồn đặc tả: `docs/LO_TRINH_DIEU_PHOI.md` + 2 docx trong `docs/` + text trích `docs/quality/dieuphoi-raw.txt`, `uml-raw.txt`. Lộ trình 4 tuần mốc 4/commit `0f2214a` trên GitHub là tham chiếu, không có ở máy này.

---

## 2. DỞ / CHƯA LÀM (làm đúng thứ tự này)

### (B) Điều phối — PHẦN DỞ CHÍNH
1. **Test backend chưa viết:** `backend/tests/test_rooms_api.py` CHƯA tồn tại. Fixtures sẵn: `client` (staff), `patient_headers` trong `conftest.py`. Lưu ý `clear_patients` chỉ xóa `Patient` — test mới phải tự dọn `Assignment/RoomEvent/RoomShift/Room` hoặc mở rộng fixture. Tiêu chí: PLAN mục 6.1 (UC01 lặp key trả cùng phiếu; UC02 P101 3 chờ W=24 @6ph, P102 W=0, P103 khác dịch vụ bị loại; UC05 trùng giờ 409 + lễ tân tạo ca bị chối; UC03/UC04 gọi chồng bị chặn, chuyển P101->P102 giữ mã/giờ, ±1 số chờ, đã `called` bị từ chối chuyển; UC07 journey + 403).
2. **Seed demo chưa làm:** P101/P102 dịch vụ `general` avg 6 phút + P103 `orthopedics`. Cần cho test UC02.
3. **Frontend CHƯA có gì (đều chưa tồn tại, đã kiểm tra):**
   - `frontend/lib/rooms.ts` — client mỏng, dùng `getApiBaseUrl()` (`lib/api.ts`) + token (`lib/auth.ts`)
   - `frontend/app/reception/page.tsx` (quầy cấp phiếu/phân phòng/chuyển phòng)
   - `frontend/app/reception/twin/page.tsx` (sơ đồ điều phối đọc API sống, KHÔNG import `clinic2d-data.ts`)
   - `frontend/app/doctor/room/page.tsx` (gọi/khám/hoàn tất theo phòng)
   - `frontend/app/admin/RoomShifts.tsx` (chưa gắn vào `/admin` cũ — đợt này không sửa trang admin cũ)
4. **Chưa chạy** `pytest` / `tsc` / `npm run build` trên bản có code mới của nhánh dieuphoi. (Base trước tách nhánh từng xanh — ghi trong plan — không phải bằng chứng cho code mới.)
5. Chưa demo tay 2 máy (plan mục 6.4): admin mở ca -> quầy cấp phiếu -> gán P101 -> `/reception/twin` -> chuyển P102 -> bệnh nhân thấy đúng phòng -> gọi/hoàn tất.

### (A) Clinic 2D — còn lại, KHÔNG chặn ship
- Client component toàn trang (perf P2, chấp nhận), font SVG trên phone nhỏ khi xem toàn cảnh (đã có pinch/fly-to), `lang=root` en vs nội dung VI (P3).
- MCP bị chặn OAuth (UI-VERIFY, SVG-MAKER, DA-CUAU-WEB-UI-TEST): cần tự chạy `jcode mcp login UI-VERIFY` trong terminal, không login từ session được. Đã dùng thật Playwright + Chrome headless thay thế.

### Backlog chung (ngoài đợt này, đừng chèn nửa vời)
UC06 cận lâm sàng nhiều bước, SSE `/rooms/stream`, nhịp tín hiệu 15s/45s, QR điểm chạm, avg từ trung vị thời gian khám thật, vắng/hủy, ma trận quyền điều dưỡng-phòng, ánh xạ phòng-vật lý (2D) <-> phòng-điều phối (UC09 đầy đủ).

---

## 3. PLAN TIẾP (theo PLAN-DIEUPHOI mục 7)

```
1. [XONG] Snapshot base cebe70c, nhánh dieuphoi
2. [XONG backend dở test] model + rooms_api + mount  -> TIẾP: seed P101/P102/P103 -> test_rooms_api.py -> pytest xanh
3. Frontend lib/rooms.ts + /reception + /reception/twin + /doctor/room + admin/RoomShifts.tsx
4. Build/test mục 6 (tsc + build + sha256 2D) -> demo 2 máy -> commit từng bước nhỏ
```

Nghiệm thu đợt: UC01 cấp số quầy chống lặp, UC02 phân phòng theo W + optimistic lock, UC03 gọi theo phòng chặn chồng, UC04 chuyển phòng chờ, UC05 mở ca chống trùng giờ, UC07 journey mỏng. UC08 đọc qua snapshot. UC06 = backlog.

---

## 4. CẤM ĐỤNG (rất quan trọng)

Ở nhánh dieuphoi **không sửa 3 file 2D**:
- `_dieuphoi_branch/frontend/lib/clinic2d-data.ts`
- `_dieuphoi_branch/frontend/app/clinic-2d/Clinic2DClient.tsx`
- `_dieuphoi_branch/frontend/app/clinic-2d/page.tsx`

Lý do: bản gốc `Hospital-Management-main/` KHÔNG có git và nhóm 2D đang sửa song song ở đó. Hash nhánh dieuphoi lệch backup an toàn là bình thường (2D sửa sau lúc copy) — so trong nội bộ nhánh, không so file sống.

Conflict mã phòng đã biết: P102 điều phối = Nội tổng quát; P102 trên 2D = Tim mạch. Seed logic theo đặc tả, tuyệt đối không sửa data 2D để né.

Twin điều phối là `/reception/twin` dùng API sống — không import `clinic2d-data.ts`, không vẽ 32 phòng của 2D.

---

## 5. CHECKSUMS (đã kiểm chứng lúc lưu ngủ 2026-12-11 đêm)

Bản gốc (A) khớp `_clinic2d_safe/`:
```
4f7c1dfc224027bec19b8a5bca75c1c68daf648cfd4b77fede2f054b53ec9d38  frontend/lib/clinic2d-data.ts
08c81a37cf46367ed1d1aa4ad063a939c9c2314bd46ddc0ae7b9082e1e7af3ae  frontend/app/clinic-2d/Clinic2DClient.tsx
8108d1643151be1c2348696ce573a773fa81beccb3f7c7da96c90014ca53b938  frontend/app/clinic-2d/page.tsx
```
Nhánh dieuphoi (B) — 3 file cấm đụng giữ nguyên snapshot:
```
4f7c1dfc224027bec19b8a5bca75c1c68daf648cfd4b77fede2f054b53ec9d38  frontend/lib/clinic2d-data.ts
bff75de40c94a1bf94d648613f447b5d36e922e47fcbc6ac2a37dd7933387a89  frontend/app/clinic-2d/Clinic2DClient.tsx
8108d1643151be1c2348696ce573a773fa81beccb3f7c7da96c90014ca53b938  frontend/app/clinic-2d/page.tsx
```
Backend điều phối lúc commit `b932a75`:
```
94f582b8257202bc04c5c428f2039e6570a688551059b3ee1a8a558faa7054be  backend/rooms_api.py
b117b7caadde60e261b17a7d6aaee76a9edef55a1ac7ca6d9a554e108a1fcb04  backend/models/room_twin.py
cf76fce11c79fac85f2bdea221f1907b3f7190812ef9c13157e05dff233fa2c8  backend/main.py
f7068bcfae3cd02839565f80399890ea53f66defdcc893d456772183c353f751  backend/models/__init__.py
26f69344e6a0392b06d47487d0fbe6a943efae49267e9383bbf007f099de211e  backend/models/patient.py
```

---

## 6. LỆNH MỞ LẠI (copy-paste)

```bash
# --- Việc điều phối (ưu tiên tiếp) ---
cd /mnt/d/Hospital-Management-main/_dieuphoi_branch
git checkout dieuphoi
git log --oneline -5
git status --short --branch
cd backend && python -m pytest tests -q
cd ../frontend && npx tsc --noEmit && npm run build
sha256sum frontend/lib/clinic2d-data.ts frontend/app/clinic-2d/Clinic2DClient.tsx frontend/app/clinic-2d/page.tsx

# --- Việc 2D ở bản gốc ---
cd /mnt/d/Hospital-Management-main/Hospital-Management-main/frontend
npm run build
# mở http://localhost:3000/clinic-2d
```

## 7. Ghi chú kỹ thuật nhớ lâu
- Occupancy luồng cũ theo **khoa** (`main.py` gốc) sống song song; luồng quầy mới theo **phòng**. Không thay rule cũ trong đợt này.
- `service_code` mượn không gian `department` (`general`/`orthopedics`).
- `GET /rooms/{room_id}/queue` phải đứng sau `/snapshot` và `/awaiting` kẻo nuốt path tĩnh.
- Import `rooms_api` đặt sau `app = FastAPI(...)` để tránh vòng import; model phải có trong `models/__init__.py` trước `Base.metadata.create_all`.
- Room "sẵn sàng nhận" = ca mở + `accepts_new` + đã check-in + còn vị trí trống; phòng đang khám vẫn ở trong snapshot với W>0. Số chờ = `Patient.status='waiting'` có assignment active.
