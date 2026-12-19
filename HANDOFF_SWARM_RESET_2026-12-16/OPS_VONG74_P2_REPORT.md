# OPS vòng 74 — ÁP P2 + P3 i18n vào 3 file rooms

Ngày: 2026-12-19 · Lane UI-OPS · Không browser, không `next build`, không commit/push.
Ownership: chỉ sửa `frontend/app/admin/RoomShifts.tsx`, `frontend/app/doctor/room/page.tsx`,
`frontend/app/admin/rooms/page.tsx`. Không chạm `frontend/lib/i18n.tsx` (dict giữ nguyên **837 key**,
sha256 `f1951207…`), không chạm `lib/rooms.ts` (`a55cd726…`).

## 0. Hash trước → sau

| File | v73 | v74 |
|---|---|---|
| `frontend/app/admin/rooms/page.tsx` | `c5735d20…` | `c5735d20e1fcb93fbc136ccac5840ee1a35e27d87bcce1aa78ad4536ec63d742` (không đổi; 0 chuỗi P2/P3) |
| `frontend/app/admin/RoomShifts.tsx` | `da46dc39…` | `4728ca3b0ba18e0d68f9b9c7da500c5f4ff7fd7d8c9d3ebc04d8d4c48bddacaa` |
| `frontend/app/doctor/room/page.tsx` | `3efaacb5…` | `26d07cf139d562186433f0c83798e7fe5fdabbe92017a93fecbae145e8d4e958` |
| `frontend/lib/i18n.tsx` (protected) | `f1951207…` | `f1951207e62b415cd28867c488adfb0a97cf424eed0f7b0ffcd194cf80091e2d` (không đổi) |
| `frontend/lib/rooms.ts` (protected) | `a55cd726…` | `a55cd726b4830f9d164b290e8bc2301c045aeb2cb467d686e2b8ec355ce3133b` (không đổi) |

## 1. Key P2/P3 đã áp

### `app/admin/RoomShifts.tsx` — 10 key P2 mới (10 site mới)

| dòng | key | EN | HI |
|---:|---|---|---|
| 160 | `roomShifts.intro` | Rooms here are logical dispatch rooms (P101, P102, …). Overlapping shift windows on the same room are rejected by the server. | यहाँ के कक्ष तार्किक डिस्पैच कक्ष हैं (P101, P102, …)। एक ही कक्ष की अतिव्यापी शिफ़्ट विंडो सर्वर अस्वीकार करता है। |
| 182 | `roomShifts.roomCode` | Room code | कक्ष कोड |
| 195 | `roomShifts.roomName` | Room name | कक्ष नाम |
| 224 | `roomShifts.avgMinutes` | Avg minutes / visit | औसत मिनट / विज़िट |
| 251 | `roomShifts.createFirst` | Create a room first, then open its shift. | पहले कक्ष बनाएँ, फिर उसकी शिफ़्ट खोलें। |
| 275 | `roomShifts.staffOnDuty` | Staff on duty | ड्यूटी पर स्टाफ़ |
| 287 | `roomShifts.opensAt` | Opens at | खुलने का समय |
| 300 | `roomShifts.closesAt` | Closes at | बंद होने का समय |
| 319 | `roomShifts.acceptingNew` | Accepting new visits in this shift | इस शिफ़्ट में नई विज़िट स्वीकार |
| 340 | `roomShifts.latestChecked` / `roomShifts.latestNotChecked` | Latest: shift #{id} for room #{room} · {staff} · checked in / not checked in yet (1 site ternary, 2 key, placeholder `{id} {room} {staff}`) | नवीनतम: शिफ़्ट #{id}, कक्ष #{room} · {staff} · … |

### `app/doctor/room/page.tsx` — 17 key P2 mới + 2 reuse + 17 map-key P3

| dòng | key | EN | HI |
|---:|---|---|---|
| 191 | `doctorRoom.liveRefreshed` (placeholder `{time}`) | Live (refreshed {time}) | लाइव ({time} पर रीफ़्रेश) |
| 222 | `common.dismiss` (reuse) | Dismiss | बंद करें |
| 230 | `doctorRoom.myRoom` | My room | मेरा कक्ष |
| 243 | `doctorRoom.selectRoom` | Select a room… | कक्ष चुनें… |
| 246 | `doctorRoom.roomOption` (`{code} {name} {status} {n}`) | {code} — {name} ({status}, {n} waiting) | {code} — {name} ({status}, {n} प्रतीक्षा में) |
| 256 | `doctorRoom.noRooms` | No dispatch rooms configured yet. | अभी कोई डिस्पैच कक्ष कॉन्फ़िगर नहीं। |
| 265 | `doctorRoom.inRoomNow` | In this room now | अभी इस कक्ष में |
| 270 | `doctorRoom.tokenHeading` (`{token}`) | Token #{token} | टोकन #{token} |
| 307 | `doctorRoom.clinicalSteps` | Clinical steps | क्लिनिकल चरण |
| 308 | `doctorRoom.clinicalHint` | Orders must be completed before the visit can complete. | विज़िट पूर्ण होने से पहले ऑर्डर पूरे होने चाहिए। |
| 313 | `doctorRoom.stepPending` | pending | लंबित |
| 318 | `doctorRoom.by` (`{who}`) | · by {who} | · {who} द्वारा |
| 324 | `doctorRoom.notePlaceholder` | Note (optional) | नोट (वैकल्पिक) |
| 334 | `doctorRoom.pickRoomFirst` | Pick your room above to see who is here. | यहाँ कौन है देखने के लिए ऊपर अपना कक्ष चुनें। |
| 335 | `doctorRoom.noActive` | No patient is called or consulting in this room right now. | अभी इस कक्ष में कोई रोगी बुलाया या परामर्श में नहीं है। |
| 342 | `doctorRoom.waitingTitle` (`{n}`) | Waiting in this room ({n}) | इस कक्ष में प्रतीक्षा ({n}) |
| 345 | `doctorRoom.waitingHint` | Only one visit can be called at a time per room — the server blocks a second call while one is active. | प्रति कक्ष एक समय में केवल एक विज़िट बुलाई जा सकती है — एक सक्रिय रहने पर सर्वर दूसरी कॉल रोकता है। |
| 348 | `doctorRoom.waitingEmpty` | Nobody is waiting in this room. | इस कक्ष में कोई प्रतीक्षा में नहीं। |
| 366 | `doctor.btnCallNow` (reuse) | Call Now | अभी बुलाएँ |

### `app/admin/rooms/page.tsx`

0 chuỗi P2/P3 còn lại (5 chrome đã áp P1 vòng 73). Không sửa file này.

## 2. P3 — map enum thô

Trong `app/doctor/room/page.tsx` (chỉ nơi còn hiển thị enum thô):

- `room.position_status` → `positionStatusLabel()` qua `POSITION_STATUS_KEYS`:
  `ready→rooms.status.ready`, `busy→rooms.status.busy`, `called→rooms.status.called`,
  `paused→rooms.status.paused`, `unconfirmed→rooms.status.unconfirmed`, `closed→rooms.status.closed`.
  Dùng trong `option` qua `t("doctorRoom.roomOption", { ..., status: positionStatusLabel(room.position_status) })`.
- `visit.status` → `statusLabel()` qua `VISIT_STATUS_KEYS` sẵn có (`waiting/called/consulting/completed/skipped/cancelled`
  → `status.*`), dùng cho `activeVisit.status` và `status` trong `doctorRoom.tokenNow`.
- `visit.priority` → `priorityLabel()` qua `PRIORITY_KEYS` sẵn có (`regular/follow_up/elderly/pregnant/emergency`
  → `priority.*`), dùng cho `activeVisit.priority` và `visit.priority`.
- **Giá trị lạ**: helper trả nguyên giá trị thô (`return key ? t(key) : raw` / `: value`); riêng priority thiếu/null
  vẫn mặc định `"regular"` → `priority.regular` như hành vi cũ (`value ?? "regular"`). Không đổi khóa/so sánh:
  `activeVisit.status === "called"`, `v.status === "consulting"/"called"/"waiting"`, `s.status !== "done"/"completed"`.
- Các file khác trong repo (reception, twin) ngoài ownership — không chạm.

## 3. Bằng chứng — harness đọc dict THẬT EN+HI (`i18n74_proof.cjs`) — EXIT 0

```
PASS V74 dict parity EN==HI and >= 837 :: en=837 hi=837
PASS V74 every used key exists in EN dict :: missing=[]
PASS V74 every used key exists in HI dict :: missing=[]
PASS V74 only P1/P2/P3 + reuse keys used (no unknown keys) :: out=[]
PASS V74 EN != HI for every used key in dict :: same=[]
PASS V74 placeholders: EN==HI==call vars for every site
PASS V74 P3: POSITION_STATUS_KEYS maps all 6 room.position_status enums -> rooms.status.*
PASS V74 P3: room.position_status rendered only via positionStatusLabel() (raw site gone)
PASS V74 P3: visit.priority via PRIORITY_KEYS + PRIORITY_KEYS[raw] fallback raw
PASS V74 P3: visit.status via VISIT_STATUS_KEYS + fallback raw
PASS V74 P3: activeVisit/waiting priority+status use helpers; tokenNow status mapped
PASS V74 P3: no raw {activeVisit.status} / {visit.priority} display
PASS V74 old literal gone for every applied P2/P3 key :: left=[]
PASS V74 t() literal site exists for every applied P2/P3 key :: missing=[]
PASS V74 P1 sites + dept labelKeys still present (no regression) :: missing=[]
PASS V74 logic/comparison/API literals untouched (doctor room) :: missing=[]
PASS V74 logic/API literals + P104 example untouched (RoomShifts) :: missing=[]
PASS V74 logic/routes untouched (admin/rooms page) :: missing=[]
SUMMARY label=V74 files=3 t_call_expressions=71 (5+27+39) literal_sites=68 labelKey_sites=6 distinct_keys=89 p1_p2_p3_keys=67 reuse_keys=22 dynamic_helper_calls=4 (o.labelKey|key|key|key)
EXIT:0 failures=0
```

- `t_call_expressions` 71 (trước v74: 38 → sau: **71**; gồm 5 admin rooms, 27 RoomShifts, 39 doctor room).
- `literal_sites` 68 dòng key (1 ternary `latestChecked/latestNotChecked` = 2 key), `labelKey_sites` 6 (`dept.*`),
  `distinct_keys` 89 = 67 key `rooms.*/roomShifts.*/doctorRoom.*` + 22 reuse (`dept.*`, `priority.*`, `status.*`,
  `common.dismiss`, `doctor.btnCallNow`, `login.signOut`, `admin.colService`, `hospital.room`).
- Toàn bộ bảng site/key/EN/HI: `$JCODE_SCRATCH_DIR/uiops73/proof74.out`.
- Không còn literal cũ; logic/API literals + `placeholder="P104"` + route/link nguyên vẹn (các check PASS ở trên).

## 4. Control âm (tất cả EXIT 1)

| Control | Mô tả (bản sao trong scratch, repo không đổi) | Exit | FAIL lines |
|---|---|---:|---|
| `CTRL1_HI_KEY_MISSING` | Bỏ key HI `roomShifts.roomCode` khỏi `ctrl1_i18n74.tsx` | **1** | `dict parity … hi=836`; `every used key exists in HI dict :: missing=["roomShifts.roomCode"]` |
| `CTRL2_LITERAL_RESTORED` | Trả `{t("doctorRoom.myRoom")}` về `My room` (`ctrl2_doctor_room_page.tsx`) | **1** | `old literal gone … left=["doctorRoom.myRoom: My room"]`; `t() literal site … missing=["doctorRoom.myRoom"]` |
| `CTRL3_PLACEHOLDER_MISMATCH` | Đổi EN `roomShifts.created` `{code}`→`{kode}` (`ctrl3_i18n74.tsx`) | **1** | `placeholders … roomShifts.created: EN{kode} != HI{code}; call vars {code} != EN {kode}` |
| `CTRL4_RAW_STATUS_RESTORED` (extra P3) | Trả `positionStatusLabel(room.position_status)` về `room.position_status` | **1** | `P3: room.position_status rendered only via positionStatusLabel() (raw site gone)` |

## 5. Giữ regression cũ

| Kiểm tra | Lệnh / script | Kết quả |
|---|---|---|
| a11y 4 check (SkipLink/main 2 page + child RoomShifts) | `node /home/vuduytien/.jcode/scratch/uiops71/a11y_v71_skipmain.mjs` (`a11y74.out`) | **EXIT 0**, `EXIT:0 failures=0` (11 PASS) |
| Palette proof | `node palette73_recheck.mjs` (`palette74.out`) | **EXIT 0**, `EXIT:0 failures=0` (hex 8/8 identical, contrast giữ nguyên, MIN 4.55) |
| Content guard | `node HANDOFF_SWARM_RESET_2026-12-16/guards/content_integrity.cjs` (`content74.out`) | **EXIT 0**, `FILES=67 STRING_LITERALS=11135`, `CONTENT_INTEGRITY: OK (0 placeholder tokens, 0 mojibake)` |
| measure50 | `node /home/vuduytien/.jcode/scratch/uiops70/measure50.cjs V74` (`measure50_74.out`) | **EXIT 0**, `regions=17 covered=17 true_missing=0`, `MEASURE50_TOTAL=17 MISSING=0 byArea={}` |
| `tsc --noEmit` toàn project | `./node_modules/.bin/tsc --noEmit -p tsconfig.json` (`tsc74.log`) | **EXIT 0** (0 dòng lỗi; đã chạy lại sau khi file `reception/page.tsx` do lane khác sửa tạm thời lỗi `o.label` — lỗi ngoài ownership, lần chạy cuối 0) |
| `eslint` 3 file owned | `./node_modules/.bin/eslint app/admin/RoomShifts.tsx app/doctor/room/page.tsx app/admin/rooms/page.tsx` (`eslint74.log`) | **EXIT 0** (0 dòng) |

Gate Ops backend: không sửa hành vi runtime backend/API (chỉ thay chuỗi hiển thị + map nhãn enum phía frontend;
payload gửi API giữ nguyên) → không chạy lại uvicorn 8081. Xác nhận port hiện **DOWN**:
`pgrep -af 'uvicorn|8081'` rỗng, `curl http://127.0.0.1:8081/health` → `PORT_8081_HTTP:000`.

## 6. Chuỗi chrome còn lại

Quét AST JSX text + `placeholder`/`aria-label`/`title`/`alt` string literal trên 3 file:
- `app/admin/rooms/page.tsx`: **0**
- `app/admin/RoomShifts.tsx`: **1** — `placeholder="P104"` (ví dụ mã kỹ thuật, KHÔNG-DỊCH theo proposal §7)
- `app/doctor/room/page.tsx`: **0**

## 7. Artifacts (`$JCODE_SCRATCH_DIR/uiops73/`)

`i18n74_proof.cjs`, `proof74.out`, `ctrl1..4.out`, `ctrl1_i18n74.tsx`, `ctrl2_doctor_room_page.tsx`,
`ctrl3_i18n74.tsx`, `ctrl4_doctor_room_page.tsx`, `a11y74.out`, `palette74.out`, `content74.out`,
`measure50_74.out`, `tsc74.log`, `eslint74.log`, `hashes74-final.txt`.
