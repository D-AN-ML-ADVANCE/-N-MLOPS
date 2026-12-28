# OPS vòng 73 — ÁP P1 i18n (72-key live batch) vào 3 file rooms

Ngày: 2026-12-19 · Lane UI-OPS · Không browser, không `next build`, không commit/push.
Ownership: `app/admin/rooms/page.tsx`, `app/admin/RoomShifts.tsx`, `app/doctor/room/page.tsx`, `lib/rooms.ts`.
Dict live: `lib/i18n.tsx` **`9c6deaad`** (parity **740**, không sửa).

## 0. Hash

| File | v72 | v73 |
|---|---|---|
| app/admin/rooms/page.tsx | `650e7eec` | **`c5735d20`** |
| app/admin/RoomShifts.tsx | `d9d7ab6f` | **`da46dc39`** |
| app/doctor/room/page.tsx | `1340558a` | **`3efaacb5`** |
| lib/rooms.ts | `a55cd726` | `a55cd726` (không đổi; 0 chuỗi P1) |
| lib/i18n.tsx (protected) | `9c6deaad` | `9c6deaad` (không đổi) |

## 1. Cách làm

- Cả 3 file đều là **client component** (`"use client"`): thêm `import { useI18n } from "@/lib/i18n";` và `const { t } = useI18n();` ngay đầu component.
- `RoomShifts` là component con của `app/admin/rooms/page.tsx` (client), render trong `I18nProvider` (layout) ⇒ **gọi hook `useI18n()` trực tiếp trong chính nó** (không truyền `t` qua props).
- `SERVICE_OPTIONS`: đổi `label` cứng → `labelKey: "dept.*"` (`as const`) và render `{t(o.labelKey)}` (giữ nguyên `code` gửi API).
- Thêm `t` vào dependency của `loadRooms` (RoomShifts) và `refresh` (doctor/room) cho `react-hooks/exhaustive-deps`.
- KHÔNG thêm key; KHÔNG đổi chuỗi ngoài P1; KHÔNG đổi logic/so sánh; `lib/rooms.ts` không có chuỗi hiển thị P1.

## 2. Site → key đã áp (44 site / 42 key: 33 P1-mới + 9 reuse)

### `app/admin/rooms/page.tsx` (5 site / 5 key)

| dòng | key | EN | HI |
|---:|---|---|---|
| 34 | `rooms.kicker` | Admin · dispatch setup | एडमिन · डिस्पैच सेटअप |
| 36 | `rooms.title` | Rooms & shifts | कक्ष और शिफ़्ट |
| 40 | `rooms.navReception` | Reception desk ↗ | रिसेप्शन डेस्क ↗ |
| 43 | `rooms.navTwin` | Coordination map ↗ | समन्वय नक्शा ↗ |
| 52 | `login.signOut` (reuse) | Sign out | साइन आउट |

### `app/admin/RoomShifts.tsx` (22 site / 22 key)

| dòng | key | EN | HI |
|---:|---|---|---|
| 67 | `roomShifts.errorLoad` | Could not load rooms. | कक्ष लोड नहीं हो सके। |
| 91 | `roomShifts.created` | Room {code} created. | कक्ष {code} बनाया गया। |
| 98 | `roomShifts.errorCreate` | Could not create the room. | कक्ष नहीं बनाया जा सका। |
| 121 | `roomShifts.shiftOpened` | Shift #{id} opened. Check in to make the room eligible. | शिफ़्ट #{id} खुली। कक्ष को योग्य बनाने के लिए चेक-इन करें। |
| 126 | `roomShifts.errorOpenShift` | Could not open this shift. | यह शिफ़्ट नहीं खोली जा सकी। |
| 141 | `roomShifts.checkedIn` | Shift #{id} checked in — room is ready. | शिफ़्ट #{id} चेक-इन — कक्ष तैयार है। |
| 144 | `roomShifts.errorCheckIn` | Could not check in this shift. | इस शिफ़्ट का चेक-इन नहीं हो सका। |
| 158 | `roomShifts.heading` | Dispatch rooms & shifts | डिस्पैच कक्ष और शिफ़्ट |
| 179 | `roomShifts.createTitle` | Create a room | कक्ष बनाएँ |
| 208 | `admin.colService` (reuse) | Service | सेवा |
| 243 | `roomShifts.createButton` | Create room | कक्ष बनाएँ |
| 248 | `roomShifts.openShiftTitle` | Open a shift | शिफ़्ट खोलें |
| 250 | `rooms.loadingRooms` | Loading rooms… | कक्ष लोड हो रहे हैं… |
| 258 | `hospital.room` (reuse) | Room | कक्ष |
| 328 | `roomShifts.openButton` | Open shift | शिफ़्ट खोलें |
| 336 | `roomShifts.checkInLatest` | Check in latest shift | नवीनतम शिफ़्ट चेक-इन करें |
| option | `dept.general` (reuse) | General Medicine | सामान्य चिकित्सा |
| option | `dept.orthopedics` (reuse) | Orthopedics | अस्थि रोग |
| option | `dept.cardiology` (reuse) | Cardiology | हृदय रोग |
| option | `dept.dental` (reuse) | Dental | दंत चिकित्सा |
| option | `dept.neurology` (reuse) | Neurology | तंत्रिका रोग |
| option | `dept.gastro` (reuse) | Gastroenterology | जठरांत्र रोग |

### `app/doctor/room/page.tsx` (17 site / 17 key)

| dòng | key | EN | HI |
|---:|---|---|---|
| 62 | `doctorRoom.errorLoad` | Could not load this room. | यह कक्ष लोड नहीं हो सका। |
| 113 | `doctorRoom.stepCreated` | Clinical step #{id} created. | क्लिनिकल चरण #{id} बनाया गया। |
| 115 | `doctorRoom.errorCreateStep` | Could not create clinical step. | क्लिनिकल चरण नहीं बनाया जा सका। |
| 124 | `doctorRoom.stepCompleted` | Clinical step #{id} completed. | क्लिनिकल चरण #{id} पूर्ण। |
| 126 | `doctorRoom.errorCompleteStep` | Could not complete clinical step. | क्लिनिकल चरण पूरा नहीं हो सका। |
| 136 | `doctorRoom.tokenNow` | Token #{token} is now {status}. | टोकन #{token} अब {status} है। |
| 142 | `doctorRoom.errorUpdate` | Could not update this visit. | यह विज़िट अपडेट नहीं हो सकी। |
| 159 | `doctorRoom.kicker` | Doctor room · UC03 | डॉक्टर कक्ष · UC03 |
| 161 | `doctorRoom.title` | Room console | कक्ष कंसोल |
| 168 | `rooms.navTwin` | Coordination map ↗ | समन्वय नक्शा ↗ |
| 177 | `login.signOut` (reuse) | Sign out | साइन आउट |
| 230 | `doctorRoom.loadingQueue` | Loading room queue… | कक्ष कतार लोड हो रही है… |
| 255 | `doctorRoom.startConsult` | Start consultation | परामर्श शुरू करें |
| 264 | `doctorRoom.completeFree` | Complete & free room | पूर्ण करें और कक्ष खाली करें |
| 272 | `doctorRoom.skip` | Skip | छोड़ें |
| 285 | `doctorRoom.completeStep` | Complete step | चरण पूर्ण करें |
| 296 | `doctorRoom.addLabOrder` | Add lab order | लैब ऑर्डर जोड़ें |

Không áp các chuỗi P2/khác (`My room`, `Select a room…`, `Clinical steps`, `Live (refreshed …)`,
`Call now`, `Dismiss`, `Sign out` ở các file khác, `roomShifts.intro`, `roomShifts.createFirst`, v.v.) — giữ nguyên literal.

## 3. Chứng minh (`i18n73_proof.cjs` đọc dict thật EN+HI) — EXIT 0

```
dict parity EN==HI and >= 740 :: en=740 hi=740
every used key exists in EN dict :: missing=[]
every used key exists in HI dict :: missing=[]
only P1 new keys + allowed reuse keys used (no new/P2 keys) :: out=[]
EN != HI for all P1 keys in dict :: same=[]
placeholders: EN==HI==call vars for every site
old literal gone for every applied P1 key :: left=[]
t()/labelKey site exists for every applied key :: missing=[]
logic/comparison literals untouched (doctor room)
SUMMARY files=3 sites=44 keys=42 p1_new_keys=33 reuse_keys=9
EXIT:0 failures=0
```

- Placeholder: `roomShifts.created {code}`, `shiftOpened/checkedIn {id}`, `doctorRoom.stepCreated/stepCompleted {id}`,
  `doctorRoom.tokenNow {token,status}` — EN/HI/call vars khớp 100%.
- Logic/so sánh giữ nguyên: `activeVisit.status === "called"`, `v.status === "consulting"/"called"/"waiting"`,
  `s.status !== "done"/"completed"`, `banner.kind === "success"` … không bị thay.
- **Control âm 2+1** (tất cả EXIT 1):
  1. `CTRL1_HI_KEY_MISSING`: bỏ key `rooms.title` khỏi HI dict → 2 FAIL (`hi=739`, missing `["rooms.title"]`).
  2. `CTRL2_LITERAL_RESTORED`: bản sao `admin/rooms` trả `{t("rooms.title")}` về `Rooms &amp; shifts` → 2 FAIL (`old literal left=["rooms.title"]`, `missing site=["rooms.title"]`).
  3. `CTRL3_PLACEHOLDER_MISMATCH` (thêm): đổi EN `roomShifts.created` `{code}`→`{kode}` → 1 FAIL (EN{kode}≠HI{code}, call vars {code}≠EN {kode}).

## 4. Giữ regression cũ

- `a11y_v71_skipmain.mjs` (4 check × 2 page + 2 check child): **EXIT 0** (0 fail).
- `palette73_recheck.mjs` (palette proof v73, có delta v72 đã duyệt: `text-ink-subtle` −2, `text-ink-muted` +2 do 2 fix contrast v72): **EXIT 0** (hex 8/8 identical, contrast before==after, 0 text-slate-400, skip list như cũ).

## 5. Gate Ops (port 8081)

- DB copy `$JCODE_SCRATCH_DIR/uiops73/test.db` từ `backend/queueless.db` sha `6ac57f96` (== nguồn).
- Backend 1 chuỗi nền port 8081, `/health` 200.
- `probe73.py` **EXIT 0** (parity đầy đủ vòng 72: login 3 role, 401×7, call/consult/complete 200×3, 409×3, export 174/91 B, overview 0, dept-load 6 rows bottleneck False, analytics 4 lens).
- `export73.py` **EXIT 0** (A 173 B / 9 cột / 1 row "V73 Test" / phone 9999999993 / no =+@; B 91 B header-only).
- `audit51/53/54/55/56/57c/58`: tất cả **EXIT 0**; `census61.cjs` **EXIT 0**; `measure50.cjs` **TOTAL=17 MISSING=0**.
- Content guard: **OK** (67 file / 10 676 literal, 0 placeholder, 0 mojibake).
- `tsc --noEmit` toàn project: **EXIT 0** (0 dòng, 22.9 s).
- `eslint` 4 file owned: **EXIT 0** (0 dòng, 38.4 s).
- Dừng 8081 lệnh riêng: `PGREP_8081_EMPTY=YES`, `PORT_8081_HTTP:000`, `PORT_8081_DOWN=YES`.

## 6. Artifacts (`$JCODE_SCRATCH_DIR/uiops73/`)

`i18n73_proof.cjs`, `proof73.out`, `ctrl1.out`, `ctrl2.out`, `ctrl3.out`, `ctrl1_i18n.tsx`,
`ctrl2_admin_rooms_page.tsx`, `ctrl3_i18n.tsx`, `a11y73.out`, `palette73_recheck.mjs`, `palette73.out`,
`probe73.py/out`, `export73.py/out`, `audit5x.out`, `census61.out`, `measure50.out`, `tsc73.log`,
`eslint73.log`, `hashes73-final.txt`, `db73-sha.txt`, `backend.log`.
