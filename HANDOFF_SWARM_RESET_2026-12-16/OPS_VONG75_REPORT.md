# OPS vòng 75 — Săn lỗi ẩn + cải thiện UI/UX (4 file rooms)

Ngày: 2026-12-19 · Lane UI-OPS · Không browser, không `next build`, không commit/push, không xoá `.next`, không kill lane khác.
Ownership (chỉ sửa các file này): `frontend/app/admin/rooms/page.tsx`, `frontend/app/admin/RoomShifts.tsx`,
`frontend/app/doctor/room/page.tsx`, `frontend/lib/rooms.ts`.
Không chạm `frontend/lib/i18n.tsx` (dict giữ nguyên **837 key**, sha256 `f1951207…`), không chạm file nào khác.
Không có browser → không claim LCP/CLS/INP/FPS/ảnh chụp/a11y-tree runtime.

## 0. Hash trước → sau

| File | sha256 trước | sha256 sau |
|---|---|---|
| `frontend/app/admin/rooms/page.tsx` | `c5735d20e1fcb93fbc136ccac5840ee1a35e27d87bcce1aa78ad4536ec63d742` | `e0b2e5b3f32a5fde8fa0a18f2bf6438fbe5f38f30a960020b1c7e8e302d9775d` (v75b; v75 trước đó `74527cf9…`) |
| `frontend/app/admin/RoomShifts.tsx` | `4728ca3b0ba18e0d68f9b9c7da500c5f4ff7fd7d8c9d3ebc04d8d4c48bddacaa` | `b01fa3853de5c26b150f251d4756c8419b0ba56f400b0b5400262998f2c60e4e` |
| `frontend/app/doctor/room/page.tsx` | `26d07cf139d562186433f0c83798e7fe5fdabbe92017a93fecbae145e8d4e958` | `a06595629f365f331081096208b6ec7ba5c4887086f9b1e9475ddd6bdc2d09ea` |
| `frontend/lib/rooms.ts` | `a55cd726b4830f9d164b290e8bc2301c045aeb2cb467d686e2b8ec355ce3133b` | `053c8699cc89bac978c962cdcca78f71293b064d0b44741acbe25da918e19395` |
| `frontend/lib/i18n.tsx` (protected) | `f1951207e62b415cd28867c488adfb0a97cf424eed0f7b0ffcd194cf80091e2d` | **không đổi** `f1951207e62b415cd28867c488adfb0a97cf424eed0f7b0ffcd194cf80091e2d` |

## 1. Bảng lỗi ẩn → đường đi → vì sao lỗi → sửa → control âm

Số dòng "trước" là file gốc (bản sao `uiops75/before/`), "sau" là file hiện tại. Mọi control âm là bản copy mutation trong
`/home/vuduytien/.jcode/scratch/uiops75/ctrl/` (repo không bị đổi), chạy `v75_gate.cjs`/`i18n75_proof.cjs` với override →
**exit 1**, khôi phục = dùng lại file repo (exit 0).

| # | File:line trước | Đường đi / vì sao lỗi thật | Sửa (sau) | Chứng minh | Control âm |
|---|---|---|---|---|---|
| 1 | `doctor/room/page.tsx:235-237` | Chọn lại option rỗng `"Select a room…"`: `Number("") === 0`, `Number.isFinite(0)` true → `setRoomId(0)` (không phải `null`). Vòng poll 5s gọi `GET /rooms/0/queue` → 404 lặp lại và banner lỗi; `roomId` 0 không phải nullish nên không rơi về phòng mặc định. | `raw.trim() === "" \|\| !Number.isFinite(next) ? null : next` (`:297`) | Harness trích đúng arrow `onChange` từ AST, chạy thật: trước `setRoomId got [0]`, sau `null`; value `"7"` → `7`; `"abc"` → `null`. `gate-before.out` B1 FAIL, `gate-after.out` B1 PASS. | `CTRL-B-select-empty-0` → exit 1, FAIL B1 |
| 2 | `lib/rooms.ts:242-261` | `apiErrorMessage` trả `detail.message` **không trim**: backend trả `{"detail":{"message":""}}` → chuỗi rỗng, banner trống (fallback bị bỏ qua). `detail[0].msg` cũng không trim. Doc comment nói nhận cả dict có `message` nhưng code không đọc `record.message` (proxy trả `{message:"..."}` bị mất thông điệp). | Trim-check mọi nhánh, quét toàn bộ `detail[]` tìm msg khác rỗng, đọc thêm top-level `message`, cuối cùng mới fallback (`:244-270`). Thêm `errorText(err, fallback)` cho throwable rỗng (`:272-275`). | Harness transpile thật `lib/rooms.ts`, gọi `apiErrorMessage`: trước `{"detail":{"message":""}}` → `""`; `{message:"Top-level msg"}` → `"fallback"`; sau tất cả PASS + 8 case hồi quy (string, detail string, detail.message, array, null...). | `CTRL-A-api-empty-msg` → exit 1 (A1,A2); `CTRL-A2-errorText-blank` → exit 1 (A6) |
| 3 | `doctor/room/page.tsx:118-129, 131-151` + `lib/rooms.ts` (không có hàm list) | `clinicalSteps` chỉ là state cục bộ, reset mỗi lần đổi bệnh nhân, **không đọc lại từ server**. Backend có `GET /rooms/visits/{id}/clinical/orders` và chặn `complete` khi còn step `pending` (backend `rooms_api.py:1818-1824`). Reload trang khi còn step pending → UI trống step, bấm "Complete & free room" chỉ nhận 409, bác sĩ không có nút nào để hoàn tất step → dead-end. | Thêm `getClinicalOrders(visitId)` (`lib/rooms.ts:432-436`, GET đúng path backend) và `ClinicalOrder.completed_by/room_id` (`:208,214`). Effect theo `activeVisit?.id` nạp orders từ server, có cờ `cancelled` + `clinicalVisitId` chống response cũ (`doctor/room/page.tsx:148-167`). | Gate A7 (behavioral: bắt path/method thật = `/rooms/visits/12/clinical/orders` GET); D2a. Probe backend thật trên port 8081: tạo visit → tạo order 201 `pending` → GET list 200 trả `pending` → complete step 200 `done`, `completed_by="Duty Doctor"` → GET lại `[(1,"done"),(2,"pending")]` (chứng minh reload vẫn thấy step pending). | `CTRL-A3-clinical-path` → exit 1 (A7); `CTRL-K-doctor-steps-fetch` → exit 1 (D) |
| 4 | `doctor/room/page.tsx:313` | `{s.status ?? t("doctorRoom.stepPending")}`: backend luôn trả `"pending"`/`"done"` nên `??` không bao giờ kích hoạt → hiển thị enum tiếng Anh thô ở cả locale HI. | `stepStatusLabel`: `done/completed → t("status.completed")`, `pending/thiếu → t("doctorRoom.stepPending")`, lạ → raw (`:64-68`, dùng ở `:373`). Tái dùng key có sẵn, không thêm key. | Gate D2b/D2c/D6 PASS; `i18n75` PASS (2 key có trong dict EN+HI, EN≠HI). Trước: D6 FAIL. | `CTRL-J-doctor-steps-raw` → exit 1 (D6) |
| 5 | `doctor/room/page.tsx:66-92, 94-110` | Race polling: `refresh` đang bay cho phòng A; user chọn phòng B (`setQueue([])`); effect mới gọi `refresh()` nhưng `inFlight.current` chặn → phòng B chờ tới 5s; khi request A trả về, nó ghi `setQueue(queue phòng A)` đè lên lựa chọn B. Ngoài ra `refresh` đóng gói `t` trong deps nên đổi ngôn ngữ tạo lại interval. | Dùng `reqSeq`/`activeReq`: mỗi request có số hiệu, kiểm tra `reqSeq.current !== req` sau **mỗi** await trước khi set state; effect mới (đổi phòng/locale) tăng `reqSeq` + xoá `activeReq` để request cũ bị bỏ và request mới chạy ngay (`:77-124`). `refresh` chỉ phụ thuộc `roomId`; fallback lỗi qua `tRef`. | Gate D1a/b/c PASS; trước FAIL (D1). | `CTRL-I-doctor-reqseq` → exit 1 (D) |
| 6 | `admin/RoomShifts.tsx:60-77` | `loadRooms = useCallback(..., [shiftRoomId, t])` + `useEffect(... [loadRooms])`: mỗi lần chọn phòng khác trong `<select>` → callback đổi identity → effect chạy lại → gọi `GET /rooms` thừa. Đồng thời closure cũ `if (!shiftRoomId && list[0]) setShiftRoomId(String(list[0].id))` có thể ghi đè phòng vừa tạo/chọn. | `loadRooms` deps `[]`, cập nhật chọn phòng bằng functional updater `setShiftRoomId(prev => prev || ...)` (`:91-111`), fallback lỗi qua `tRef`. | Gate C3/C4 PASS (AST đọc deps `useCallback`); trước `deps=[shiftRoomId, t]`, `oldClosure=true`. | `CTRL-C-loaddeps-shiftRoomId` → exit 1 (C3); `CTRL-C2-load-closure` → exit 1 (C4) |
| 7 | `admin/RoomShifts.tsx:84-89` | `Number(roomAvg)` không kiểm tra: `"abc"` → `NaN` → `JSON.stringify({avg_minutes: NaN})` thành `null` **âm thầm**; `"1e999"` → `Infinity` → cũng thành `null`; số `<=0` hoặc `>240` vi phạm backend `RoomServiceIn(gt=0, le=240)` → 422 tiếng Anh. Input chỉ có `min` thiếu `max`. | `avgMinutesInput` thuần: rỗng → `{ok:true,value:null}`; không hữu hạn / `<=0` / `>240` → `{ok:false}`; thêm `max={MAX_AVG_MINUTES}` (`:35-49, 134-137, 295`). | Gate C1 behavioral 10 case PASS (""→null, 6→6, 240→240, 0/-5/241/abc/1e999→ok:false); trước FAIL (C0 helpers thiếu). | `CTRL-D-avg-parse` → exit 1 (C1) |
| 8 | `admin/RoomShifts.tsx:112-118` | Không kiểm tra cửa sổ ca: `closeAt <= openAt` gửi thẳng lên server → 422 `"close_at must be after open_at."` (đã chứng minh runtime, hiện tiếng Anh cả ở locale HI). Giá trị rỗng/hỏng → `new Date(...).toISOString()` ném `RangeError: Invalid time value` hiện message thô. | `isValidShiftWindow` (`:52-56`) chặn rỗng/reversed/equal (so sánh đúng epoch local của `datetime-local`), guard trước khi POST (`:164-174`), thêm `min={openAt || undefined}` cho input close (`:387`). | Gate C2 behavioral 6 case PASS; probe backend thật: reversed/equal đều 422 `close_at must be after open_at.` → cần guard client. | `CTRL-E-date-window` → exit 1 (C2) |
| 9 | `admin/RoomShifts.tsx:79-104, 106-132, 134-150` | `required` HTML không chặn chuỗi toàn khoảng trắng: `"   ".trim() === ""` vẫn POST → backend 422 tiếng Anh; `room_id: Number(shiftRoomId)` với `""` → 0. `busy` là state (cập nhật sau re-render) không đủ chặn double-click; backend tạo clinical order **không có idempotency** (`rooms_api.py:2224-2239`) nên double submit có thể tạo 2 lab order / 2 yêu cầu. | Trim guard roomCode/roomName/staffName, kiểm tra `roomIdNum` hữu hạn > 0 (`:125-129, 164-174`); thêm `busyRef` + `withBusy()` khóa đồng bộ cho cả 3 handler (`:116-123`, dùng ở `:139,175,202`). Doctor page cũng có `withBusy` cho create/complete/event (`:169-176, 182,195,208`). | Gate C5/C6a/c PASS; D3/D7 PASS. Trước C5/C6/D3/D7 FAIL. | `CTRL-F-busyref-guard` → exit 1 (C5); `CTRL-L-doctor-busyref` → exit 1 (D); `CTRL-R-whitespace-guard` → exit 1 (C6) |
| 10 | `admin/RoomShifts.tsx:134-150, 331` | Sau khi check-in thành công, `lastShift.checked_in_at` có giá trị nhưng nút "Check in latest" vẫn enable → bấm lại POST `/check-in` thêm (server no-op nhưng UI lặp thông báo); handler cũng không tự kiểm tra `checked_in_at`. Đổi phòng trong `<select>` không xoá `lastShift` → nút check-in vẫn trỏ ca của phòng cũ. | `handleCheckIn` return sớm nếu đã checked (`:201`), nút `disabled={busy \|\| !lastShift \|\| Boolean(lastShift.checked_in_at)}` (`:413`), select onChange `setLastShift(null)` (`:340-343`), tạo phòng mới cũng reset (`:146`). | Gate C6e/C6l/C6n PASS; trước C6/C6n FAIL. | `CTRL-G-checkin-disabled` → exit 1 (C6) |
| 11 | `admin/RoomShifts.tsx:164-175`; `doctor/room/page.tsx:210-225` | Banner lỗi dùng `role="status"` (polite) cho cả lỗi → screen reader không đọc ngay; thiếu `aria-busy` khi đang gửi; ô ghi chú chỉ có placeholder (không có accessible name ổn định); heading số lượng chờ không có `aria-live` nên thay đổi hàng đợi mỗi 5s không được thông báo. | `role={kind === "error" ? "alert" : "status"}` (`RoomShifts:231`, `doctor:266`); `aria-busy={busy}` section/form (`RoomShifts:221,242,312`, `doctor:260`); `aria-live="polite"` cho waiting title + step list (`doctor:370,406`); `aria-label` note (`doctor:388`). | Gate C6h/C6i, D4a/b/c/d PASS; trước FAIL. | `CTRL-H-role-alert` → exit 1 (C6); `CTRL-M-doctor-role` → exit 1 (D) |
| 12 | `admin/RoomShifts.tsx:248-252, 60-73` | Khi `listRooms()` lỗi, `loadingRooms=false`, `rooms=[]` → form hiển thị "Create a room first..." **sai** (thực ra tải lỗi), không có nút thử lại, cũng không set `loadingRooms=true` khi retry. | Thêm state `loadError`; nhánh riêng `loadError && rooms.length===0` hiển thị thông báo + nút `common.retry` gọi `loadRooms()`, `loadRooms` set `loadingRooms(true)` đầu vào (`:91-111, 312-328`). | Gate C6j/C6k PASS; trước FAIL. | `CTRL-S-load-retry` → exit 1 (C6) |
| 13 | `admin/rooms/page.tsx:21-24` | Gọi `router.replace()` **trong lúc render** (side effect khi render, React strict mode render 2 lần) và trả UI admin cho tới khi hydration xong → người chưa đăng nhập thấy thoáng giao diện quản trị trước khi bị đẩy về login. | `authorized = hydrated && session && (admin\|staff)`; redirect trong `useEffect` (`:21-26`); `if (!authorized) return null` (`:28`) chặn cả flash lẫn render side effect. | Gate E1 (AST: mọi `router.replace` phải nằm trong `useEffect` hoặc event handler, và ≥1 trong effect) + E2 (trả null trước khi authorized). Trước `total=2 inEffect=0`. | `CTRL-N-admin-render-redirect` → exit 1 (E1) |
| 14 | `admin/rooms/page.tsx:45-53`; `doctor/room/page.tsx:196-204, 222` | `<button>` thiếu `type="button"` (logout, dismiss). Hiện không nằm trong `<form>` nên chưa gây submit nhầm, nhưng là bom hẹn giờ nếu sau này bọc form; thêm luôn để chuẩn. | Thêm `type="button"` cho tất cả button (`admin:50`, `doctor:249,276`). | Gate E3 kiểm tra AST **mọi `<button>`** ở cả 3 file có attr `type`; trước FAIL lines admin [45], doctor [196,222], sau PASS. | `CTRL-O-admin-button-type` → exit 1 (E3 admin); `CTRL-P-doctor-button-type` → exit 1 (E3 doctor) |

### Ứng viên đã soi nhưng KHÔNG phải lỗi thật (không sửa bừa)
- **Trùng `id`/`htmlFor` do nhiều `RoomShifts`**: grep toàn repo chỉ có 1 mount `app/admin/rooms/page.tsx:59` → không có trùng id. `id_integrity.cjs frontend`: `DANGLING_TOTAL=0`.
- **`<a>` nội bộ thay `next/link`**: cả 3 file đã dùng `next/link` cho route nội bộ.
- **Heading nhảy cấp**: `h1` (header) → `h2` (section) → `h3` (form RoomShifts), không nhảy cấp.
- **Múi giờ `datetime-local`**: `localInputValue` tạo giờ local, `new Date(openAt)` parse local, `toISOString()` UTC; backend `_to_naive_utc` chuẩn hoá → khớp, không lệch.
- **Poll 5s chồng request**: đã có `inFlight`/`activeReq` chặn chồng; lỗi thật nằm ở race response cũ ghi đè phòng mới (đã sửa #5).
- **`key` list trùng**: waiting dùng `visit.id`, steps dùng `s.id`, rooms dùng `room.id` — duy nhất.
- **`usePortalSession` gây loop effect**: `useSyncExternalStore` trả cache object ổn định khi không đổi (`lib/auth.ts:readPortal`) → effect không chạy lại mỗi render.
- **Nút gọi/hoàn thành/skip khi hàng đợi rỗng**: các nút chỉ render khi `activeVisit`/`waitingVisits.length>0`; không có nút mồ côi.
- **`department`/`service` key `dept.*`**: `SERVICE_OPTIONS` 6 mã khớp `dept.general/orthopedics/cardiology/dental/neurology/gastro` (i18n harness kiểm tra).
- **`Link`/`aria-label`/`htmlFor`**: i18n harness 76 literal site + 6 labelKey PASS.

## 2. Cải thiện UI/UX kèm theo (không đổi màu ngoài token, không thêm key i18n)
- Vùng chạm ≥44px: `min-h-11` cho nút/link/input/checkbox label ở cả 3 file (header links/logout, nút hành động, input form, nút dismiss `h-11 w-11`).
- `aria-busy` trên section/form khi `busy`; `role=alert` cho lỗi; `aria-live=polite` cho tiêu đề hàng đợi + danh sách step; `aria-label` cho ô ghi chú.
- Nút retry tải phòng thật (`common.retry`), nút check-in disabled kèm trạng thái đã check-in; đổi phòng reset ca gần nhất.
- Đã thử thêm `border-border-strong/text-ink` cho nút retry nhưng làm **palette proof cũ đổi số đếm** (EXACT counts) → đổi sang style underline thừa hưởng `text-danger` của khối cha để giữ palette proof xanh nguyên trạng.

## 3. Key i18n
- **Không thêm/đổi key nào trong `lib/i18n.tsx`** (837 key, EN=HI, sha256 `f1951207…`).
- Key **tái dùng có sẵn** (đều có EN≠HI trong dict thật): `common.retry` (Retry / पुनः प्रयास करें), `status.completed` (Completed / पूर्ण).
- **Đề xuất coordinator thêm (không bắt buộc, hiện đang dùng message generic cùng key sẵn có `roomShifts.errorOpenShift/errorCreate`)**:
  - `roomShifts.errorTimeRange` — EN: `Close time must be after open time.` — HI: `बंद होने का समय खुलने के समय के बाद होना चाहिए।` — lý do: báo rõ lỗi cửa sổ ca thay vì message generic.
  - `roomShifts.errorAvgMinutes` — EN: `Avg minutes must be between 1 and 240.` — HI: `औसत मिनट 1 से 240 के बीच होने चाहिए।` — lý do: nêu giới hạn backend `gt=0, le=240`.
  - `roomShifts.errorRequired` — EN: `Room code and name are required.` — HI: `कक्ष कोड और नाम आवश्यक हैं।` — lý do: chặn chuỗi toàn khoảng trắng.
  - `doctorRoom.errorLoadSteps` — EN: `Could not load clinical steps.` — HI: `क्लिनिकल चरण लोड नहीं हो सके।` — lý do: lỗi khi nạp orders từ server.

## 4. Bằng chứng thực (lệnh, exit code, số trước/sau)

### 4.1 Harness mới `uiops75/v75_gate.cjs` (28 check, chạy code thật + AST)
- Bản gốc (`--rooms/--shifts/--doctor/--admin` trỏ `before/`): **EXIT 1, failures=20** (`gate-before.out`), gồm các FAIL A1,A2,A3,A4,A6,A7,B1,C0,C3,C4,C5,C6,C6n,D,D6,D7,E1,E2,E3(admin),E3(doctor).
- Bản sau sửa (file repo): **EXIT 0, failures=0, 28 PASS** (`gate-final.out`, `gate-after.out`).

### 4.2 Control âm (mutations trong `uiops75/ctrl/`, repo không đổi)
Tất cả **exit 1** (chi tiết `ctrl-summary.out`, `ctrl-extra.out`):
`CTRL-A-api-empty-msg` (A1,A2), `CTRL-A2-errorText-blank` (A6), `CTRL-A3-clinical-path` (A7),
`CTRL-B-select-empty-0` (B1), `CTRL-C-loaddeps-shiftRoomId` (C3), `CTRL-C2-load-closure` (C4),
`CTRL-D-avg-parse` (C1), `CTRL-E-date-window` (C2), `CTRL-F-busyref-guard` (C5),
`CTRL-G-checkin-disabled` (C6), `CTRL-H-role-alert` (C6), `CTRL-I-doctor-reqseq` (D),
`CTRL-J-doctor-steps-raw` (D6), `CTRL-K-doctor-steps-fetch` (D), `CTRL-L-doctor-busyref` (D),
`CTRL-M-doctor-role` (D), `CTRL-N-admin-render-redirect` (E1), `CTRL-O-admin-button-type` (E3 admin),
`CTRL-P-doctor-button-type` (E3 doctor), `CTRL-R-whitespace-guard` (C6), `CTRL-S-load-retry` (C6).
Control i18n `CTRL-Q-i18n-missing-hi` (bỏ key HI `common.retry` khỏi bản copy dict) → `i18n75_proof` **exit 1**:
`dict parity … hi=836`, `every used key exists in HI dict :: missing=["common.retry"]`.

### 4.3 Gate cuối (đều chạy lại sau thay đổi cuối cùng)
| Gate | Lệnh | Kết quả |
|---|---|---|
| `tsc --noEmit` toàn project | `./node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` (`tsc75-final.log`) | **EXIT 0**, 0 dòng lỗi |
| `eslint` 4 file | `./node_modules/.bin/eslint app/admin/rooms/page.tsx app/admin/RoomShifts.tsx app/doctor/room/page.tsx lib/rooms.ts` (`eslint75-final.log`) | **EXIT 0**, 0 dòng |
| a11y 4 check + child | `node uiops71/a11y_v71_skipmain.mjs V75FINAL` (`a11y75-final.out`) | **EXIT 0**, 11 PASS (SkipLink trước mọi focusable, `id="main"` tồn tại, đúng 1 `<main>`, không nested; RoomShifts 0 main/SkipLink) |
| Palette proof | `node uiops73/palette73_recheck.mjs --label V75FINAL` (`palette75-final.out`) | **EXIT 0**, 12 PASS (8 mapping hex identical, contrast MIN 4.55, 0 class EXACT cũ còn lại, `lib/rooms.ts` 0 hex) |
| i18n đọc dict thật EN+HI | `node uiops75/i18n75_proof.cjs --label V75FINAL` (`i18n75-final.out`) | **EXIT 0**, failures=0; `t_call_expressions=79 (5+32+42)`, `literal_sites=76`, `distinct_keys=90`, `reuse_keys=23`; EN=HI=837; mọi key tồn tại EN+HI, EN≠HI, placeholder khớp, logic/API literal giữ nguyên (đã cập nhật harness: scan thêm `tRef.current("…")` và 2 key tái dùng `common.retry`, `status.completed`) |
| Content guard | `node HANDOFF_SWARM_RESET_2026-12-16/guards/content_integrity.cjs` (`content75-final.out`) | **EXIT 0**, `FILES=67 STRING_LITERALS=11313`, `CONTENT_INTEGRITY: OK (0 placeholder tokens, 0 mojibake)` |
| `measure50` | `node uiops70/measure50.cjs V75` (`measure50_75.out`) | **EXIT 0**, `regions=17 covered=17 true_missing=0`, `MEASURE50_TOTAL=17 MISSING=0 byArea={}` |
| `id_integrity` | `node guards/id_integrity.cjs frontend` (`id75.out`) | `DANGLING_REF_FILES=0 DANGLING_TOTAL=0` (chỉ còn REVIEW `id="main"` branch-exclusive của lane khác) |

### 4.4 Gate Ops runtime (chỉ DB copy, port 8081) — vì có đổi hành vi runtime (GET clinical orders mới, chọn phòng, validation)
- DB copy: `cp backend/queueless.db uiops75/test.db` → sha256 cả hai `6ac57f9699b06c24092c95eea33971b79a35889f4f0cf17deba77583de8e5bf8` (`db75-sha.txt`); **DB gốc không bị chạy**.
- Server: `DATABASE_URL="sqlite:////home/vuduytien/.jcode/scratch/uiops75/test.db" venv125/bin/python -m uvicorn main:app --host 127.0.0.1 --port 8081` (log `backend75.log`, pid thật 43250).
- Probe (`venv125/bin/python uiops75/probe75.py`, **exit 0**, `probe75.out`):
  - `health: 200 {'status':'ok','database':'reachable'}`
  - login admin/staff 200; seed-demo 200; rooms 4
  - `shift reversed window: 422 {'detail': 'close_at must be after open_at.'}`; `shift equal window: 422` (chứng minh guard client #8 là cần thiết)
  - `create visit: 200 id=2`
  - `create clinical order: 201 {'id':1,'status':'pending','completed_by':None}`
  - `GET /rooms/visits/{id}/clinical/orders: 200 count=1` (đúng endpoint `getClinicalOrders` mới)
  - `complete step: 200 {'id':1,'status':'done','completed_by':'Duty Doctor'}`
  - `GET orders after complete: 200 status=done completed_by=Duty Doctor` (khớp map `done → status.completed`)
  - tạo thêm order pending → `GET orders shows pending step for reload UI: 200 [(1,'done'),(2,'pending')]` (chứng minh UI reload giờ thấy step pending nhờ sửa #3)
- Dừng server: `kill 43250`; xác nhận `alive=no`, `curl /health` → `port_http=000`, `ss -ltnp | grep 8081` → `PORT_8081_DOWN`, `pgrep -af 'uvicorn.*8081'` → `NO_UVICORN_8081`.

### 4.5 Sha256 cuối (`hashes75-final.txt`)
```
e0b2e5b3f32a5fde8fa0a18f2bf6438fbe5f38f30a960020b1c7e8e302d9775d  app/admin/rooms/page.tsx
b01fa3853de5c26b150f251d4756c8419b0ba56f400b0b5400262998f2c60e4e  app/admin/RoomShifts.tsx
a06595629f365f331081096208b6ec7ba5c4887086f9b1e9475ddd6bdc2d09ea  app/doctor/room/page.tsx
053c8699cc89bac978c962cdcca78f71293b064d0b44741acbe25da918e19395  lib/rooms.ts
f1951207e62b415cd28867c488adfb0a97cf424eed0f7b0ffcd194cf80091e2d  lib/i18n.tsx (không đổi)
```

## 5. Artifacts (`/home/vuduytien/.jcode/scratch/uiops75/`)
`v75_gate.cjs`, `i18n75_proof.cjs`, `probe75.py`, `before/` (4 bản gốc), `ctrl/` (mutations), `ctrl-summary.out`,
`ctrl-extra.out`, `gate-before.out`, `gate-after.out`, `gate-final.out`, `i18n75.out`, `i18n75-final.out`, `a11y75-final.out`,
`palette75-final.out`, `content75-final.out`, `measure50_75.out`, `id75.out`, `tsc75-final.log`, `eslint75-final.log`,
`probe75.out`, `backend75.log`, `db75-sha.txt`, `hashes75-before.txt`, `hashes75-final.txt`, `final-suite.out`.

## 6. Vòng 75b — Sửa regression SSR của `app/admin/rooms/page.tsx` (báo bởi coordinator iwazaru)

### 6.1 Lỗi regression (do chính vòng 75)
- Build `6DHEMjl-1PwBMaI-K_H5M` cho `frontend/.next/server/app/admin/rooms.html` chỉ 9482 byte, `main=0`, `href="#main"=0`
  (trước vòng 75: `main=1 skip=1`). Nguyên nhân: vòng 75 thêm `if (!authorized) return null;` sau `const authorized = hydrated && …`;
  lúc SSR `hydrated=false` nên cả `SkipLink` + `<main id="main">` không được render.
- Giữ nguyên phần đúng của v75: redirect `/login/staff` chỉ nằm trong `useEffect` (không gọi `router.replace` trong render).

### 6.2 Cách sửa (`frontend/app/admin/rooms/page.tsx`)
- Bỏ `if (!authorized) return null;`. Thay bằng **một** cặp `<SkipLink />` + `<main id="main">` vô điều kiện (luôn render ở mọi nhánh, kể cả SSR),
  bên trong `<main>` rẽ nhánh `{!authorized ? ( ... ) : ( ... )}`:
  - `!authorized`: `<p role="status" aria-live="polite" className="mx-auto max-w-7xl px-6 py-16 text-center text-sm font-semibold">{t("rooms.loadingRooms")}</p>`
    (key SẴN CÓ `rooms.loadingRooms`, không thêm key), `<main>` có `aria-busy={!authorized || undefined}`.
  - `authorized`: toàn bộ `<header>` + `<Link>` + nút sign-out + `<RoomShifts />` (khung staff **chỉ** nằm trong nhánh này).
- `useEffect(() => { if (hydrated && !authorized) router.replace("/login/staff"); }, [hydrated, authorized, router]);` giữ nguyên.
- Không thêm class màu mới (giữ palette count), không thêm key i18n.

### 6.3 Chứng minh (harness mới `uiops75/ssr75b.cjs`, không browser)
- Dùng **ReactDOMServer.renderToStaticMarkup thật** trên component đã transpile (mock `next/link`, `next/navigation`, `@/lib/auth`,
  `@/lib/i18n`, `SkipLink`, `RoomShifts`; `hydrated`/`session` bơm theo kịch bản) + AST checks.
- Bản sau sửa: **EXIT 0, 12 PASS** (`ssr75b-final.out`):
  - S1 no `return null`; S2 SkipLink=1, main=1, id=main, cả hai ngoài conditional; S3 `<main>` không nằm trong conditional;
    S4 redirect effect=1, handler=1, render=0; S5 nhánh `!authorized` có `role="status"` + `aria-live="polite"` + `t("rooms.loadingRooms")`;
    S6 header + RoomShifts chỉ nằm trong conditional authorized.
  - R1 SSR `hydrated=false, session=null`: `main#main=1`, `href="#main"=1`, `rooms.loadingRooms=true`, `noStaff=true` (HTML 252 byte).
  - R2 SSR loading có `aria-busy="true"`, `role="status"`, `aria-live="polite"`.
  - R3 `hydrated=true, session=null` (chưa authorized): vẫn main=1/href=1/loading, không lộ header/RoomShifts.
  - R4 `hydrated=true, session=admin`: main=1, href=1, có `rooms.kicker` + RoomShifts (HTML 927 byte).

### 6.4 Control âm vòng 75b (`uiops75/ctrl/CTRL-75B-*`, repo không đổi; chi tiết `ctrl-75b.out`)
| Control | Mutation | Exit | FAIL |
|---|---|---:|---|
| `CTRL-75B-early-return-null` | Khôi phục đúng regression: thêm `if (!authorized) return null;` | **1** | S1 (`count=1`), R1 (`main=0 href=0 loading=false bytes=0`), R2, R3 |
| `CTRL-75B-no-main-in-loading` | Đưa `<main id="main">` vào trong nhánh `authorized` (bỏ `<main>` khỏi nhánh loading) | **1** | S2 (`mainCond=true`), S3, R1 (`main=0 href=1 bytes=98`), R2, R3 |
| `CTRL-75B-skip-conditional` | Đặt `{authorized && <SkipLink />}` (bỏ SkipLink khỏi nhánh loading) | **1** | R1 (`main=1 href=0`), R3 |

### 6.5 Gate cuối vòng 75b (`uiops75/final-suite-75b.out`, đều EXIT 0)
- `tsc --noEmit` toàn project: **EXIT 0**, 0 dòng lỗi (`tsc75b.log`).
- `eslint` file admin rooms: **EXIT 0**; `eslint` 4 file owned: **EXIT 0** (`eslint75b.log`, `eslint75b-4files.log`).
- `ssr75b.cjs`: **EXIT 0**, 12 PASS (`ssr75b-final.out`).
- `v75_gate.cjs` (E2 đã cập nhật theo yêu cầu SSR shell thay vì `return null`): **EXIT 0**, 28 PASS (`gate75b-final.out`).
- `i18n75_proof.cjs` đọc dict thật EN+HI (đã cập nhật logic literal admin -> `{!authorized ? (` + `aria-busy={!authorized || undefined}`):
  **EXIT 0**, failures=0, `t_call_expressions=80 (6+32+42)`, `literal_sites=77`, `distinct_keys=90`, EN=HI=837 (`i18n75b-final.out`).
- `palette73_recheck.mjs`: **EXIT 0**, 12 PASS (`palette75b-final.out`).
- `a11y_v71_skipmain.mjs`: **EXIT 0**, 11 PASS (`a11y75b-final.out`) — SkipLink đúng 1 lần, `<main id="main">` đúng 1 lần, không nested.
- `content_integrity.cjs`: **EXIT 0**, `FILES=67 STRING_LITERALS=11317`, `CONTENT_INTEGRITY: OK` (`content75b.out`).
- `measure50`: **EXIT 0**, `MEASURE50_TOTAL=17 MISSING=0 byArea={}` (`measure50_75b.out`).

### 6.6 Sha256 sau vòng 75b (`hashes75b-final.txt`)
```
e0b2e5b3f32a5fde8fa0a18f2bf6438fbe5f38f30a960020b1c7e8e302d9775d  app/admin/rooms/page.tsx
b01fa3853de5c26b150f251d4756c8419b0ba56f400b0b5400262998f2c60e4e  app/admin/RoomShifts.tsx
a06595629f365f331081096208b6ec7ba5c4887086f9b1e9475ddd6bdc2d09ea  app/doctor/room/page.tsx
053c8699cc89bac978c962cdcca78f71293b064d0b44741acbe25da918e19395  lib/rooms.ts
f1951207e62b415cd28867c488adfb0a97cf424eed0f7b0ffcd194cf80091e2d  lib/i18n.tsx (không đổi)
```
