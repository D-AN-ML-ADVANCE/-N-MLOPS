# OPS vòng 78 — chặn "Call Now" khi phòng có visit active + thông báo lỗi mạng dễ hiểu

Ngày: 2026-12-19. Lane UI-OPS (`dove`) sửa code + gate, nhưng dừng trước khi viết báo cáo;
coordinator đã review diff, chạy lại gate và **xác minh bằng browser thật**.

## 1. File đã sửa
`frontend/app/doctor/room/page.tsx`, `frontend/app/admin/RoomShifts.tsx`, `frontend/lib/rooms.ts`
(`frontend/app/admin/rooms/page.tsx` không cần đổi).

## 2. Phát hiện (test browser thật của coordinator, 08:26–08:29Z) và cách sửa

| # | Hiện tượng đo được | Nguyên nhân | Sửa |
|---|---|---|---|
| F1 | Phòng P300 có TOKEN #4 · Called (active) + "#5 Deep B" trong danh sách chờ. Nút **Call Now** `disabled: false`; bấm → `POST /rooms/visits/6/events` **409**, banner "Room is holding token #4 (called). Complete or skip that visit first.", console `Failed to load resource: 409` | `disabled={busy}` không tính `activeVisit`; hint `doctorRoom.waitingHint` có nói luật nhưng không nối với nút | `disabled={busy \|\| Boolean(activeVisit)}`, `aria-describedby="doctor-call-blocked-reason"`, `title={t("doctorRoom.waitingHint")}`, `<p id="doctor-call-blocked-reason">` cho hint; guard `if (type === "call" && activeVisit) return;` trong `handleEvent`. Guard server giữ nguyên. |
| F4 | Kill backend rồi mở `/reception`, `/journey`: UI hiện chuỗi thô **"Failed to fetch"** (TypeError của fetch) | `err.message` được đưa thẳng ra banner | `errorText(err, fallback, translate?)` trong `lib/rooms.ts`: `isNetworkError` → `login.errorUnreachable`, `isTimeoutError` → `common.errorTimeout`, còn lại giữ `err.message` (lỗi HTTP thật từ server). Cập nhật call-site: doctor/room 5 chỗ, RoomShifts 4 chỗ. |

## 3. Bằng chứng (coordinator)
- Browser thật (Chromium headless, build `_Fng1hbQ2wmi3HJtvJXxd`, backend 8010 + DB copy):
  - `Call Now` khi có active visit: `{disabled: true, describedBy: "doctor-call-blocked-reason", title: "Only one visit can be called at a time per room — the server blocks a second call while one is active."}`
  - Sau khi bấm **Skip** visit active: `{disabled: false}` → gọi được bệnh nhân kế tiếp.
  - Kill backend → form login hiện "Unable to reach the QueueLess server. Please try again." (không còn "Failed to fetch").
- `tsc --noEmit` toàn project 0; `eslint` 0; build `_Fng1hbQ2wmi3HJtvJXxd` exit 0 (bản có API test) và build delivery xem handoff §41.
- Gate lane: `uiops78/v78_gate.cjs` + `uiops78/v78_i18n_proof.cjs` (dict 838 EN=HI, hash `a671b803`) — chạy lại bởi coordinator sau khi lane dừng.
