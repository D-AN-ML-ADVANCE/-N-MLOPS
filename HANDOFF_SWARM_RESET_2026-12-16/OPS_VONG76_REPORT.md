# OPS vòng 76 — chặn Complete khi còn clinical step pending + LanguageSwitcher + name attributes

Ngày: 2026-12-19. Lane UI-OPS (`frog`) bị lỗi provider giữa vòng (stream interrupted, không kịp báo cáo);
coordinator đã review code, chạy lại gate và **xác minh bằng browser thật**.

## 1. File đã sửa
`frontend/app/doctor/room/page.tsx`, `frontend/app/admin/rooms/page.tsx`, `frontend/app/admin/RoomShifts.tsx`
(`frontend/lib/rooms.ts` không đổi).

## 2. Phát hiện (từ test browser thật của coordinator, 04:04Z) và cách sửa

| # | Hiện tượng đo được | Nguyên nhân | Sửa |
|---|---|---|---|
| 1 | Bấm "Complete & free room" khi còn step pending → API `POST /rooms/visits/2/events` trả **409**, toast "Clinical steps pending…", console `Failed to load resource: 409` | Nút chỉ `disabled={busy}`; client biết có step pending (`clinicalSteps`) nhưng không phản ánh vào nút | `pendingClinicalSteps = clinicalSteps.filter(status !== done/completed)`, `hasPendingClinical`; nút `disabled={busy \|\| hasPendingClinical}`, `aria-describedby="complete-clinical-reason"`, `title={t("doctorRoom.clinicalHint")}`; thêm `<p id="complete-clinical-reason">` khi pending; `handleEvent("complete")` return sớm nếu còn pending. Guard server giữ nguyên. |
| 2 | `/doctor/room`, `/admin/rooms` không có `[role=group][aria-label]` switcher (test browser: false) | 2 trang staff thiếu `LanguageSwitcher` | Import + render `<LanguageSwitcher />` trong header; header `flex-wrap` + `min-w-0` để không tràn 390px |
| 3 | Form RoomShifts có 9 control chỉ có `id`, thiếu `name` | Thiếu attribute autofill | Thêm `name`: `code`, `name`, `service`, `avg_minutes`, `room_id`, `staff_name`, `open_at`, `close_at`, `accepts_new` (id/label giữ nguyên); doctor room select thêm `name="room_id"` |

## 3. Bằng chứng
- Gate lane: `node /home/vuduytien/.jcode/scratch/uiops76/v76_gate.cjs` (chạy từ `frontend/`) → **EXIT 0 failures=0**
  (gồm AST check A4 `disabled={busy || hasPendingClinical}` + title/aria-describedby; A11/A12 doctor header wrap + name;
  B1..B4 admin/rooms switcher + wrap; C1..C4 RoomShifts 9 field name + label htmlFor).
- Browser thật (coordinator, Chromium headless, build `C0Za7E_ZdFC1NPJ-WVOWi`):
  - trước khi complete step: `{disabled: True, describedBy: "complete-clinical-reason", hint: "Orders must be completed before the visit can complete."}`
  - sau khi bấm "Complete step": `{disabled: False}`
  - `/doctor/room`, `/admin/rooms`: switcher `true`; mobile 390px `scrollWidth == clientWidth` (390).
- `tsc --noEmit` toàn project 0; `eslint` 0; build `C0Za7E_ZdFC1NPJ-WVOWi` exit 0.

## 4. Ghi chú
- `measure50`/gate Ops 8081: lane có chạy trước khi crash (DB copy `uiops76/test.db`, `measure50 17/17`, log trong scratch);
  coordinator đã dừng uvicorn 8081 còn sót và xác nhận không còn tiến trình nghe port.
