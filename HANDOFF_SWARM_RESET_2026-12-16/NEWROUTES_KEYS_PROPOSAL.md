# NEWROUTES_KEYS_PROPOSAL — Đề xuất i18n cho 5 route mới (vòng 97, READ-ONLY)

Ngày: 2026-12-19 · Lane: **UX-A11Y** · Không sửa file nào ngoài `lib/i18n.tsx` (vòng này chưa sửa gì) ·
**Chưa thêm key nào vào dict** — chờ coordinator duyệt lô.

## 0. Snapshot & phương pháp

- Đọc (read-only) 6 file:
  - `app/journey/page.tsx` (241 dòng hiện tại)
  - `app/reception/page.tsx` (662)
  - `app/reception/twin/page.tsx` (272)
  - `app/admin/rooms/page.tsx` (62)
  - `app/admin/RoomShifts.tsx` (348)
  - `app/doctor/room/page.tsx` (346)
- Tất cả **0 `useI18n`**, toàn bộ chrome là tiếng Anh cứng.
- **Lưu ý đồng thời**: trong lúc đọc, một lane khác đang sửa 6 file này (thêm `SkipLink` + `id="main"` +
  palette token + sửa `[PERSON_NAME]` → `Neurology` lúc 06:58–06:59Z). Số dòng dưới đây là bản đọc 06:55Z,
  hiện tại lệch ~+3/+4 dòng; tìm theo chuỗi EN là chắc chắn.
- Phân loại:
  - **CHROME** = chữ giao diện do frontend viết → cần key.
  - **DỮ LIỆU** = chuỗi backend/người dùng trả về (tên, mã, `next_step`, `err.message`, `status` thô…) → không tạo key.
  - **KHÔNG-DỊCH** = mã kỹ thuật, ví dụ (`P104`, `/journey?visit=42`, toạ độ map…) → giữ nguyên.
  - **REUSE** = đã có key trong dict, dùng lại, **không thêm key trùng**.

## 1. Tóm tắt số lượng (đề xuất)

| File | CHROME (occurrence) | Key MỚI | Key REUSE |
|---|---:|---:|---:|
| `journey/page.tsx` | 28 | 21 | 2 (`common.loadingEllipsis`, `rooms.navTwin`) |
| `reception/page.tsx` | 66 | 50 | 13 (`dept.*` 6, `priority.*` 5, `queue.age`, `queue.priority`, `hospital.cancel`, `admin.colService`, `login.signOut`, `rooms.*`, `common.dismiss`) |
| `reception/twin/page.tsx` | 40 | 28 | 11 (`dept.*` 6, `admin.colService`, `admin.colWaiting`, `card.estWait`, `common.minutes`, `rooms.*`, `login.signOut`) |
| `admin/rooms/page.tsx` | 5 | 2 (`rooms.kicker`, `rooms.title`) | 3 (`rooms.navReception`, `rooms.navTwin`, `login.signOut`) |
| `admin/RoomShifts.tsx` | 35 | 24 | 8 (`dept.*` 6, `admin.colService`, `hospital.room`, `rooms.loadingRooms`) |
| `doctor/room/page.tsx` | 42 | 32 | 6 (`common.dismiss`, `priority.*`, `status.*`, `doctor.btnCallNow`, `rooms.navTwin`, `login.signOut`) |
| **Chung `rooms.*` / `common.*`** | — | 12 (bảng §2, gồm `common.dismiss` + 6 `rooms.status.*`) | — |
| **TỔNG** | **~216** | **169 key mới** (P3 gồm 6 `rooms.status.*`; bỏ P3 = **163**) | — |

Tổng key mới chính xác phụ thuộc lô duyệt; danh sách chi tiết dưới đây là nguồn đếm cuối cùng
(xem §9 — bảng key mới theo file).

### Nhóm key lô đề xuất (ưu tiên giảm dần)

| Lô | Nội dung | File | Key mới |
|---|---|---|---:|
| **P1** | nút / tiêu đề / lỗi / trạng thái tải | cả 5 route | **72** (3×24, xem §11) |
| **P2** | nhãn form, aria-label, empty state, meta, hint | cả 5 route | **91** |
| **P3** | bảng thô `position_status` + map enum `priority/services` vào key sẵn có | twin/reception/doctorRoom | **6** (tùy chọn) |
| **REUSE** | `dept.*` 6, `priority.*` 5, `status.*` 6, `login.signOut`, `hospital.cancel`, `hospital.room`, `admin.colService`, `admin.colWaiting`, `card.estWait`, `queue.age`, `queue.priority`, `doctor.btnCallNow`, `common.loadingEllipsis`, `common.minutes` | — | 0 |

## 2. Key dùng chung đề xuất (`rooms.*` + `common.*`)

| Key | EN | HI | Placeholder | Ghi chú |
|---|---|---|---|---|
| `common.dismiss` | Dismiss | बंद करें | — | aria-label nút ✕ (reception + doctorRoom) |
| `rooms.navReception` | Reception desk ↗ | रिसेप्शन डेस्क ↗ | — | link ở twin/admin/rooms |
| `rooms.navTwin` | Coordination map ↗ | समन्वय नक्शा ↗ | — | link ở journey/reception/admin/rooms/doctorRoom |
| `rooms.navDoctorRoom` | Doctor room ↗ | डॉक्टर कक्ष ↗ | — | link ở reception |
| `rooms.loadingRooms` | Loading rooms… | कक्ष लोड हो रहे हैं… | — | RoomShifts + WaitingTransfers |
| `rooms.recommended` | recommended | अनुशंसित | — | badge nhỏ |
| `rooms.status.ready` | ready | तैयार | — | P3: map `position_status` |
| `rooms.status.busy` | busy | व्यस्त | — | P3 |
| `rooms.status.called` | called | बुलाया गया | — | P3 |
| `rooms.status.paused` | paused | रुका हुआ | — | P3 |
| `rooms.status.unconfirmed` | unconfirmed | अपुष्ट | — | P3 |
| `rooms.status.closed` | closed | बंद | — | P3 |

Key REUSE đã có sẵn (không thêm):
`dept.general` ("General Medicine"), `dept.orthopedics`, `dept.cardiology`, `dept.dental`, `dept.neurology`,
`dept.gastro`; `priority.regular`, `priority.follow_up`, `priority.elderly`, `priority.pregnant`,
`priority.emergency`; `status.waiting/called/consulting/completed/skipped/cancelled`; `login.signOut`
("Sign out"), `hospital.cancel` ("Cancel"), `hospital.room` ("Room"), `admin.colService` ("Service"),
`admin.colWaiting` ("Waiting"), `card.estWait` ("Est. Wait"), `queue.age` ("Age"), `queue.priority`
("Priority"), `doctor.btnCallNow` ("Call Now"), `common.loadingEllipsis` ("Loading…"), `common.minutes`
("min").

---

## 3. `app/journey/page.tsx` — namespace `journey.*`

| Dòng | Chuỗi | Loại | Key / ghi chú |
|---:|---|---|---|
| 58 | `Could not load this journey.` | CHROME | `journey.errorLoad` |
| 83 | `Enter a positive visit id (printed on your token).` | CHROME | `journey.errorVisitId` |
| 93 | `patient ${phone}` | DỮ LIỆU | ghép vào `journey.signedIn` (`{who}`) |
| 95 | `${role} ${name}` | DỮ LIỆU | `role` enum (staff/admin) + tên |
| 104 | `Patient journey · UC07` | CHROME | `journey.kicker` |
| 106 | `Where is my visit?` | CHROME | `journey.title` |
| 109 | `Signed in: {signedInAs}` | CHROME | `journey.signedIn` |
| 111 | `Coordination map ↗` | CHROME | REUSE `rooms.navTwin` |
| 123 | `Visit id (from reception)` | CHROME | `journey.visitIdLabel` |
| 131 | placeholder `e.g. 42` | CHROME | `journey.visitIdPlaceholder` |
| 139 | `Loading…` | CHROME | REUSE `common.loadingEllipsis` |
| 139 | `Show journey` | CHROME | `journey.showJourney` |
| 143 | `Sign in with your patient phone (OTP) to see your own visit. Staff can open any visit.` | CHROME | `journey.otpHint` |
| 158 | `Enter a visit id above, or open a link like /journey?visit=42 from reception.` | CHROME | `journey.emptyPrompt` (giữ URL) |
| 169 | `You are at {code}` | CHROME | `journey.atRoom` |
| 170 | `No room assigned yet` | CHROME | `journey.noRoom` |
| 173 | `Token #{token} · {name}` | CHROME | `journey.tokenHeader` |
| 176 | `Status: {status} · entered {time}` | CHROME | `journey.statusLine` |
| 177 | ` · refreshed {time}` | CHROME | `journey.refreshed` |
| 185 | `journey.next_step` | DỮ LIỆU | server text |
| 191 | `Room history` | CHROME | `journey.roomHistory` |
| 193 | `No room assigned yet — waiting at reception.` | CHROME | `journey.roomHistoryEmpty` |
| 199–206 | `room_code`, `room_name`, `status`, `reason`, dates | DỮ LIỆU | — |
| 203 | ` · from {time}` | CHROME | `journey.from` |
| 205 | ` · until {time}` | CHROME | `journey.until` |
| 214 | `Milestones` | CHROME | `journey.milestones` |
| 216 | `No call/consult events yet.` | CHROME | `journey.milestonesEmpty` |
| 222–225 | `event.type`, `event.room_code`, giờ | DỮ LIỆU | `event.type` enum backend |
| 104/173/181/202 | `visit.status` thô | DỮ LIỆU (P3: map `status.*`) | — |

### Key mới `journey.*` (21)

| Key | EN | HI | Placeholder |
|---|---|---|---|
| `journey.kicker` | Patient journey · UC07 | रोगी यात्रा · UC07 | — |
| `journey.title` | Where is my visit? | मेरी जाँच कहाँ है? | — |
| `journey.signedIn` | Signed in: {who} | साइन इन: {who} | {who} |
| `journey.visitIdLabel` | Visit id (from reception) | विज़िट आईडी (रिसेप्शन से) | — |
| `journey.visitIdPlaceholder` | e.g. 42 | उदा. 42 | — |
| `journey.showJourney` | Show journey | यात्रा दिखाएँ | — |
| `journey.otpHint` | Sign in with your patient phone (OTP) to see your own visit. Staff can open any visit. | अपनी विज़िट देखने के लिए रोगी फ़ोन (OTP) से साइन इन करें। स्टाफ़ कोई भी विज़िट खोल सकता है। | — |
| `journey.emptyPrompt` | Enter a visit id above, or open a link like /journey?visit=42 from reception. | ऊपर विज़िट आईडी दर्ज करें, या रिसेप्शन से /journey?visit=42 जैसा लिंक खोलें। | — |
| `journey.errorLoad` | Could not load this journey. | यह यात्रा लोड नहीं हो सकी। | — |
| `journey.errorVisitId` | Enter a positive visit id (printed on your token). | धनात्मक विज़िट आईडी दर्ज करें (आपके टोकन पर छपी है)। | — |
| `journey.atRoom` | You are at {code} | आप {code} पर हैं | {code} |
| `journey.noRoom` | No room assigned yet | अभी कोई कक्ष आवंटित नहीं | — |
| `journey.tokenHeader` | Token #{token} · {name} | टोकन #{token} · {name} | {token} {name} |
| `journey.statusLine` | Status: {status} · entered {time} | स्थिति: {status} · प्रवेश {time} | {status} {time} |
| `journey.refreshed` | · refreshed {time} | · {time} पर रीफ़्रेश | {time} |
| `journey.roomHistory` | Room history | कक्ष इतिहास | — |
| `journey.roomHistoryEmpty` | No room assigned yet — waiting at reception. | अभी कोई कक्ष आवंटित नहीं — रिसेप्शन पर प्रतीक्षा। | — |
| `journey.from` | · from {time} | · {time} से | {time} |
| `journey.until` | · until {time} | · {time} तक | {time} |
| `journey.milestones` | Milestones | पड़ाव | — |
| `journey.milestonesEmpty` | No call/consult events yet. | अभी कोई कॉल/परामर्श घटना नहीं। | — |

---

## 4. `app/reception/page.tsx` — namespace `reception.*`

### 4.1 CHROME / DỮ LIỆU

| Dòng | Chuỗi | Loại | Key / ghi chú |
|---:|---|---|---|
| 25–30 | `General Medicine` … `Gastroenterology` | CHROME (enum) | REUSE `dept.general/orthopedics/cardiology/dental/neurology/gastro` |
| 34–38 | `Regular`, `Follow-up`, `Elderly`, `Pregnant`, `Emergency` | CHROME (enum) | REUSE `priority.regular/follow_up/elderly/pregnant/emergency` |
| 126 | `Token #{token} issued for {name} — awaiting room assignment.` | CHROME | `reception.issued` |
| 135 | `Could not issue this token.` | CHROME | `reception.errorIssue` |
| 154 | `Token #{token} sent to {code}.` | CHROME | `reception.sentTo` |
| 161 | `Assignment failed.` | CHROME | `reception.errorAssign` |
| 171 | `Cancel token #{token} for {name}?` | CHROME | `reception.cancelConfirm` |
| 176 | `Token #{token} cancelled.` | CHROME | `reception.cancelled` |
| 180 | `Cancel failed.` | CHROME | `reception.errorCancel` |
| 194 | `Transferring token #{token} — pick the destination room below.` | CHROME | `reception.transferring` |
| 209 | `reception transfer` | KHÔNG-DỊCH | giá trị `reason` gửi API |
| 212 | `Token #{token} moved {from} → {to}.` | CHROME | `reception.moved` |
| 221 | `Transfer failed.` | CHROME | `reception.errorTransfer` |
| 238 | `Suggestion: move a waiting visit from {source} to {target} (~{mins} min saved). Pick the visit in "Transfer a waiting visit" below, then confirm with "Move here" on {target}.` | CHROME | `reception.suggestionBanner` |
| 252 | `Reception dispatch` | CHROME | `reception.kicker` |
| 254 | `Reception desk` | CHROME | `reception.title` |
| 258 | `Live (refreshed {time})` | CHROME | `reception.liveRefreshed` |
| 261 | `Coordination map ↗` | CHROME | REUSE `rooms.navTwin` |
| 264 | `Doctor room ↗` | CHROME | REUSE `rooms.navDoctorRoom` |
| 273 | `Sign out` | CHROME | REUSE `login.signOut` |
| 292 | aria-label `Dismiss` | CHROME | REUSE `common.dismiss` |
| 300 | `Issue a token` | CHROME | `reception.issueToken` |
| 302 | `New visits start as awaiting assignment. Picking a room sends the patient there.` | CHROME | `reception.issueHint` |
| 307 | `Patient name` | CHROME | `reception.patientName` |
| 320 | `Age` | CHROME | REUSE `queue.age` |
| 335 | `Priority` | CHROME | REUSE `queue.priority` |
| 353 | `Phone (10 digits)` | CHROME | `reception.phoneLabel` |
| 359 | title `Phone must be exactly 10 digits` | CHROME | `reception.phoneTitle` |
| 368 | `Service` | CHROME | REUSE `admin.colService` |
| 388 | `Working…` | CHROME | `reception.working` |
| 388 | `Issue token` | CHROME | `reception.issueButton` |
| 397 | `Awaiting assignment ({n})` | CHROME | `reception.awaitingTitle` |
| 399 | `Select a visit, then choose a room on the right. Rooms are ranked by estimated wait.` | CHROME | `reception.awaitingHint` |
| 403 | `Service` (label filter) | CHROME | REUSE `admin.colService` |
| 405 | aria-label `Service filter` | CHROME | `reception.serviceFilterAria` |
| 420 | `Loading reception queue…` | CHROME | `reception.loadingQueue` |
| 423 | `Nobody is waiting for a room right now.` | CHROME | `reception.awaitingEmpty` |
| 439–442 | `#{token} {name}`, `· {service}` | DỮ LIỆU | — |
| 446 | `{priority} · entered {time}` | CHROME | `reception.visitMeta` |
| 449 | `Cancel` | CHROME | REUSE `hospital.cancel` |
| 460 | `Choose destination room` | CHROME | `reception.chooseDestRoom` |
| 460 | `Choose a room` | CHROME | `reception.chooseRoom` |
| 464 | `For token #{token} ({name}).` | CHROME | `reception.forToken` |
| 465 | `Select an awaiting visit above first.` | CHROME | `reception.selectVisitFirst` |
| 467 | `Recommended now: {code}.` | CHROME | `reception.recommendedNow` |
| 472 | `No rooms configured yet. An admin can create rooms and open shifts.` | CHROME | `reception.noRooms` |
| 491 | `recommended` | CHROME | REUSE `rooms.recommended` |
| 494 | `room.position_status` thô | DỮ LIỆU (P3: `rooms.status.*`) | — |
| 498 | `{name} · {n} waiting · ~{mins} min` | CHROME | `reception.roomMeta` |
| 507 | `Move here` / `Send here` | CHROME | `reception.moveHere` / `reception.sendHere` |
| 511 | `not ready (shift / service / check-in)` | CHROME | `reception.notReady` |
| 522 | `Eligible rooms: {n}` | CHROME | `reception.eligibleRooms` |
| 529 | `Suggested transfers` | CHROME | `reception.suggestedTransfers` |
| 531 | `Advisory only — nothing moves automatically. Suggestions pair a loaded room with a ready room that would lower the estimated wait for the same service.` | CHROME | `reception.suggestedHint` |
| 535 | `Loading suggestions…` | CHROME | `reception.loadingSuggestions` |
| 537 | `No transfer is worth suggesting right now.` | CHROME | `reception.noSuggestion` |
| 546–547 | `{source} ({n} waiting, ~{mins} min) → {target} ({tN} waiting, ~{tMins} min) · saves ~{saved} min` | CHROME | `reception.suggestionLine` |
| 554 | `Use this suggestion` | CHROME | `reception.useSuggestion` |
| 563 | `Transfer a waiting visit` | CHROME | `reception.transferWaitingTitle` |
| 565 | `Only visits still waiting (not yet called) can move. The token number and entry time stay the same. Current waiting visits are listed per room below.` | CHROME | `reception.transferWaitingHint` |
| 604 | `Could not load room queues.` | CHROME | `reception.errorRoomQueues` |
| 612 | `Loading rooms…` | CHROME | REUSE `rooms.loadingRooms` |
| 618 | `No waiting visits in any room right now.` | CHROME | `reception.noWaitingAnywhere` |
| 626 | `{code} · {n} waiting` | CHROME | `reception.roomWaitingHeader` |
| 634 | `#{token} {name}` | DỮ LIỆU | — |
| 639 | `Transfer…` | CHROME | `reception.transferAction` |
| 643 | `Cancel` | CHROME | REUSE `hospital.cancel` |

### 4.2 Key mới `reception.*` (50)

| Key | EN | HI | Placeholder |
|---|---|---|---|
| `reception.kicker` | Reception dispatch | रिसेप्शन डिस्पैच | — |
| `reception.title` | Reception desk | रिसेप्शन डेस्क | — |
| `reception.liveRefreshed` | Live (refreshed {time}) | लाइव ({time} पर रीफ़्रेश) | {time} |
| `reception.issued` | Token #{token} issued for {name} — awaiting room assignment. | टोकन #{token} {name} के लिए जारी — कक्ष आवंटन प्रतीक्षित। | {token} {name} |
| `reception.errorIssue` | Could not issue this token. | यह टोकन जारी नहीं हो सका। | — |
| `reception.sentTo` | Token #{token} sent to {code}. | टोकन #{token} {code} भेजा गया। | {token} {code} |
| `reception.errorAssign` | Assignment failed. | आवंटन विफल। | — |
| `reception.cancelConfirm` | Cancel token #{token} for {name}? | टोकन #{token} ({name}) रद्द करें? | {token} {name} |
| `reception.cancelled` | Token #{token} cancelled. | टोकन #{token} रद्द किया गया। | {token} |
| `reception.errorCancel` | Cancel failed. | रद्द करना विफल। | — |
| `reception.transferring` | Transferring token #{token} — pick the destination room below. | टोकन #{token} स्थानांतरित हो रहा है — नीचे गंतव्य कक्ष चुनें। | {token} |
| `reception.moved` | Token #{token} moved {from} → {to}. | टोकन #{token} {from} → {to} ले जाया गया। | {token} {from} {to} |
| `reception.errorTransfer` | Transfer failed. | स्थानांतरण विफल। | — |
| `reception.suggestionBanner` | Suggestion: move a waiting visit from {source} to {target} (~{mins} min saved). Pick the visit in "Transfer a waiting visit" below, then confirm with "Move here" on {target}. | सुझाव: एक प्रतीक्षित विज़िट {source} से {target} ले जाएँ (~{mins} मिनट बचें)। नीचे "प्रतीक्षित विज़िट स्थानांतरित करें" में विज़िट चुनें, फिर {target} पर "यहाँ ले जाएँ" से पुष्टि करें। | {source} {target} {mins} |
| `reception.issueToken` | Issue a token | टोकन जारी करें | — |
| `reception.issueHint` | New visits start as awaiting assignment. Picking a room sends the patient there. | नई विज़िट 'आवंटन प्रतीक्षित' से शुरू होती हैं। कक्ष चुनने पर रोगी वहाँ भेजा जाता है। | — |
| `reception.patientName` | Patient name | रोगी का नाम | — |
| `reception.phoneLabel` | Phone (10 digits) | फ़ोन (10 अंक) | — |
| `reception.phoneTitle` | Phone must be exactly 10 digits | फ़ोन ठीक 10 अंकों का होना चाहिए | — |
| `reception.working` | Working… | प्रक्रिया जारी… | — |
| `reception.issueButton` | Issue token | टोकन जारी करें | — |
| `reception.awaitingTitle` | Awaiting assignment ({n}) | आवंटन प्रतीक्षित ({n}) | {n} |
| `reception.awaitingHint` | Select a visit, then choose a room on the right. Rooms are ranked by estimated wait. | विज़िट चुनें, फिर दाएँ कक्ष चुनें। कक्ष अनुमानित प्रतीक्षा के अनुसार क्रमबद्ध हैं। | — |
| `reception.serviceFilterAria` | Service filter | सेवा फ़िल्टर | — |
| `reception.loadingQueue` | Loading reception queue… | रिसेप्शन कतार लोड हो रही है… | — |
| `reception.awaitingEmpty` | Nobody is waiting for a room right now. | अभी कोई कक्ष की प्रतीक्षा में नहीं है। | — |
| `reception.visitMeta` | {priority} · entered {time} | {priority} · प्रवेश {time} | {priority} {time} |
| `reception.chooseDestRoom` | Choose destination room | गंतव्य कक्ष चुनें | — |
| `reception.chooseRoom` | Choose a room | कक्ष चुनें | — |
| `reception.forToken` | For token #{token} ({name}). | टोकन #{token} ({name}) के लिए। | {token} {name} |
| `reception.selectVisitFirst` | Select an awaiting visit above first. | पहले ऊपर से प्रतीक्षित विज़िट चुनें। | — |
| `reception.recommendedNow` | Recommended now: {code}. | अभी अनुशंसित: {code}। | {code} |
| `reception.noRooms` | No rooms configured yet. An admin can create rooms and open shifts. | अभी कोई कक्ष कॉन्फ़िगर नहीं। एडमिन कक्ष बना सकता है और शिफ़्ट खोल सकता है। | — |
| `reception.roomMeta` | {name} · {n} waiting · ~{mins} min | {name} · {n} प्रतीक्षा में · ~{mins} मिनट | {name} {n} {mins} |
| `reception.moveHere` | Move here | यहाँ ले जाएँ | — |
| `reception.sendHere` | Send here | यहाँ भेजें | — |
| `reception.notReady` | not ready (shift / service / check-in) | तैयार नहीं (शिफ़्ट / सेवा / चेक-इन) | — |
| `reception.eligibleRooms` | Eligible rooms: {n} | योग्य कक्ष: {n} | {n} |
| `reception.suggestedTransfers` | Suggested transfers | सुझाए गए स्थानांतरण | — |
| `reception.suggestedHint` | Advisory only — nothing moves automatically. Suggestions pair a loaded room with a ready room that would lower the estimated wait for the same service. | केवल सलाह — कुछ भी अपने आप नहीं हिलता। सुझाव एक भारी कक्ष को तैयार कक्ष के साथ जोड़ते हैं जिससे उसी सेवा की अनुमानित प्रतीक्षा घटे। | — |
| `reception.loadingSuggestions` | Loading suggestions… | सुझाव लोड हो रहे हैं… | — |
| `reception.noSuggestion` | No transfer is worth suggesting right now. | अभी कोई स्थानांतरण सुझाने योग्य नहीं। | — |
| `reception.suggestionLine` | {source} ({n} waiting, ~{mins} min) → {target} ({tN} waiting, ~{tMins} min) · saves ~{saved} min | {source} ({n} प्रतीक्षा में, ~{mins} मिनट) → {target} ({tN} प्रतीक्षा में, ~{tMins} मिनट) · ~{saved} मिनट बचत | {source} {n} {mins} {target} {tN} {tMins} {saved} |
| `reception.useSuggestion` | Use this suggestion | यह सुझाव लें | — |
| `reception.transferWaitingTitle` | Transfer a waiting visit | प्रतीक्षित विज़िट स्थानांतरित करें | — |
| `reception.transferWaitingHint` | Only visits still waiting (not yet called) can move. The token number and entry time stay the same. Current waiting visits are listed per room below. | केवल अभी प्रतीक्षा में (बिना बुलाए) विज़िट ही हट सकती हैं। टोकन नंबर और प्रवेश समय वही रहता है। नीचे प्रति कक्ष वर्तमान प्रतीक्षित विज़िट सूचीबद्ध हैं। | — |
| `reception.errorRoomQueues` | Could not load room queues. | कक्ष कतारें लोड नहीं हो सकीं। | — |
| `reception.noWaitingAnywhere` | No waiting visits in any room right now. | अभी किसी भी कक्ष में प्रतीक्षित विज़िट नहीं। | — |
| `reception.roomWaitingHeader` | {code} · {n} waiting | {code} · {n} प्रतीक्षा में | {code} {n} |
| `reception.transferAction` | Transfer… | स्थानांतरित करें… | — |

---

## 5. `app/reception/twin/page.tsx` — namespace `twin.*`

| Dòng | Chuỗi | Loại | Key / ghi chú |
|---:|---|---|---|
| 22–28 | `General Medicine` … `Gastroenterology` | CHROME (enum) | REUSE `dept.*` (6) |
| 60 | `Could not load the coordination snapshot.` | CHROME | `twin.errorLoad` |
| 136 | `Coordination twin · UC08` | CHROME | `twin.kicker` |
| 138 | `Live room load` | CHROME | `twin.title` |
| 142 | `Streaming` / `Polling` | CHROME | `twin.streaming` / `twin.polling` |
| 142 | ` · updated {time}` | CHROME | `twin.updated` |
| 145 | `Reception desk ↗` | CHROME | REUSE `rooms.navReception` |
| 154 | `Sign out` | CHROME | REUSE `login.signOut` |
| 164 | `Service` | CHROME | REUSE `admin.colService` |
| 181 | `Snapshot {time}` | CHROME | `twin.snapshot` |
| 185 | ` · recommended: ` | CHROME | `twin.recommendedPrefix` |
| 199 | `Loading live snapshot…` | CHROME | `twin.loading` |
| 202 | `No dispatch rooms yet. Create rooms and open checked-in shifts to see load here.` | CHROME | `twin.empty` |
| 224 | `recommended` | CHROME | REUSE `rooms.recommended` |
| 224 | `room.code`, `room.name` | DỮ LIỆU | — |
| 229 | `room.position_status` thô | DỮ LIỆU (P3: `rooms.status.*`) | — |
| 235 | `Waiting` | CHROME | REUSE `admin.colWaiting` |
| 239 | `Est. wait` | CHROME | REUSE `card.estWait` |
| 242 | ` min` | CHROME | REUSE `common.minutes` |
| 246 | `Version` | CHROME | `twin.version` |
| 252 | `Signal: no signal yet` / `{n}s ago` / `fresh (…)` / `just now` / `stale (…)` | CHROME | `twin.signalLabel`, `twin.signalNone`, `twin.signalAgo`, `twin.signalFresh`, `twin.signalJustNow`, `twin.signalStale` |
| 253 | ` · median consult {n} min` | CHROME | `twin.medianConsult` |
| 254 | ` · map ({x}, {y})` | KHÔNG-DỊCH | toạ độ kỹ thuật, giữ nguyên |
| 257 | `Accepting new visits` / `Not accepting new visits right now` | CHROME | `twin.accepting` / `twin.notAccepting` |
| 258 | ` · calling #{n}` | CHROME | `twin.calling` |
| 259 | ` · consulting #{n}` | CHROME | `twin.consulting` |
| 262 | `Shift open` / `Shift closed` | CHROME | `twin.shiftOpen` / `twin.shiftClosed` |
| 262 | `check-in yes` / `check-in no` | CHROME | `twin.checkInYes` / `twin.checkInNo` |
| 263 | `avg {n} min/visit` | CHROME | `twin.avgPerVisit` |
| 264 | ` · last assigned {time}` | CHROME | `twin.lastAssigned` |
| 252–264 | `signal_age_seconds`, `median_consult_minutes`, `avg_minutes`, … | DỮ LIỆU | số liệu |

### Key mới `twin.*` (28)

| Key | EN | HI | Placeholder |
|---|---|---|---|
| `twin.kicker` | Coordination twin · UC08 | समन्वय ट्विन · UC08 | — |
| `twin.title` | Live room load | लाइव कक्ष भार | — |
| `twin.streaming` | Streaming | स्ट्रीमिंग | — |
| `twin.polling` | Polling | पोलिंग | — |
| `twin.updated` | · updated {time} | · {time} पर अपडेट | {time} |
| `twin.snapshot` | Snapshot {time} | स्नैपशॉट {time} | {time} |
| `twin.recommendedPrefix` | · recommended: | · अनुशंसित: | — |
| `twin.loading` | Loading live snapshot… | लाइव स्नैपशॉट लोड हो रहा है… | — |
| `twin.empty` | No dispatch rooms yet. Create rooms and open checked-in shifts to see load here. | अभी कोई डिस्पैच कक्ष नहीं। यहाँ भार देखने के लिए कक्ष बनाएँ और चेक-इन शिफ़्ट खोलें। | — |
| `twin.errorLoad` | Could not load the coordination snapshot. | समन्वय स्नैपशॉट लोड नहीं हो सका। | — |
| `twin.version` | Version | संस्करण | — |
| `twin.signalLabel` | Signal: {state} | सिग्नल: {state} | {state} |
| `twin.signalNone` | no signal yet | अभी सिग्नल नहीं | — |
| `twin.signalAgo` | {n}s ago | {n} सेकंड पहले | {n} |
| `twin.signalFresh` | fresh ({age}) | ताज़ा ({age}) | {age} |
| `twin.signalJustNow` | just now | अभी-अभी | — |
| `twin.signalStale` | stale ({age}) | पुराना ({age}) | {age} |
| `twin.medianConsult` | · median consult {n} min | · औसत परामर्श {n} मिनट | {n} |
| `twin.accepting` | Accepting new visits | नई विज़िट स्वीकार कर रहा है | — |
| `twin.notAccepting` | Not accepting new visits right now | अभी नई विज़िट स्वीकार नहीं कर रहा | — |
| `twin.calling` | · calling #{n} | · बुला रहे #{n} | {n} |
| `twin.consulting` | · consulting #{n} | · परामर्श #{n} | {n} |
| `twin.shiftOpen` | Shift open | शिफ़्ट खुली | — |
| `twin.shiftClosed` | Shift closed | शिफ़्ट बंद | — |
| `twin.checkInYes` | check-in yes | चेक-इन हाँ | — |
| `twin.checkInNo` | check-in no | चेक-इन नहीं | — |
| `twin.avgPerVisit` | avg {n} min/visit | औसत {n} मिनट/विज़िट | {n} |
| `twin.lastAssigned` | · last assigned {time} | · अंतिम आवंटन {time} | {time} |

(Đếm: 28 key — xem §9 tổng cập nhật.)

---

## 6. `app/admin/rooms/page.tsx` — namespace `rooms.*`

| Dòng | Chuỗi | Loại | Key / ghi chú |
|---:|---|---|---|
| 29 | `Admin · dispatch setup` | CHROME | `rooms.kicker` |
| 31 | `Rooms & shifts` | CHROME | `rooms.title` |
| 35 | `Reception desk ↗` | CHROME | REUSE `rooms.navReception` |
| 38 | `Coordination map ↗` | CHROME | REUSE `rooms.navTwin` |
| 47 | `Sign out` | CHROME | REUSE `login.signOut` |

Key mới: `rooms.kicker` ("Admin · dispatch setup" / "एडमिन · डिस्पैच सेटअप"), `rooms.title`
("Rooms & shifts" / "कक्ष और शिफ़्ट").

---

## 7. `app/admin/RoomShifts.tsx` — namespace `roomShifts.*`

| Dòng | Chuỗi | Loại | Key / ghi chú |
|---:|---|---|---|
| 25–30 | `General Medicine` … `Gastroenterology` | CHROME (enum) | REUSE `dept.*` (6) |
| 65 | `Could not load rooms.` | CHROME | `roomShifts.errorLoad` |
| 89 | `Room {code} created.` | CHROME | `roomShifts.created` |
| 96 | `Could not create the room.` | CHROME | `roomShifts.errorCreate` |
| 119 | `Shift #{id} opened. Check in to make the room eligible.` | CHROME | `roomShifts.shiftOpened` |
| 124 | `Could not open this shift.` | CHROME | `roomShifts.errorOpenShift` |
| 139 | `Shift #{id} checked in — room is ready.` | CHROME | `roomShifts.checkedIn` |
| 142 | `Could not check in this shift.` | CHROME | `roomShifts.errorCheckIn` |
| 156 | `Dispatch rooms & shifts` | CHROME | `roomShifts.heading` |
| 158 | `Rooms here are logical dispatch rooms (P101, P102, …). Overlapping shift windows on the same room are rejected by the server.` | CHROME | `roomShifts.intro` |
| 177 | `Create a room` | CHROME | `roomShifts.createTitle` |
| 181 | `Room code` | CHROME | `roomShifts.roomCode` |
| 188 | placeholder `P104` | KHÔNG-DỊCH | ví dụ mã kỹ thuật |
| 194 | `Room name` | CHROME | `roomShifts.roomName` |
| 206 | `Service` | CHROME | REUSE `admin.colService` |
| 223 | `Avg minutes / visit` | CHROME | `roomShifts.avgMinutes` |
| 241 | `Create room` | CHROME | `roomShifts.createButton` |
| 246 | `Open a shift` | CHROME | `roomShifts.openShiftTitle` |
| 248 | `Loading rooms…` | CHROME | REUSE `rooms.loadingRooms` |
| 250 | `Create a room first, then open its shift.` | CHROME | `roomShifts.createFirst` |
| 256 | `Room` | CHROME | REUSE `hospital.room` |
| 274 | `Staff on duty` | CHROME | `roomShifts.staffOnDuty` |
| 286 | `Opens at` | CHROME | `roomShifts.opensAt` |
| 299 | `Closes at` | CHROME | `roomShifts.closesAt` |
| 318 | `Accepting new visits in this shift` | CHROME | `roomShifts.acceptingNew` |
| 326 | `Open shift` | CHROME | `roomShifts.openButton` |
| 334 | `Check in latest shift` | CHROME | `roomShifts.checkInLatest` |
| 340 | `Latest: shift #{id} for room #{room} · {staff} · checked in` / `… · not checked in yet` | CHROME | `roomShifts.latestChecked` / `roomShifts.latestNotChecked` |
| 82, 267, 339 | mã/tên phòng, staff name, id | DỮ LIỆU | — |

### Key mới `roomShifts.*` (24)

| Key | EN | HI | Placeholder |
|---|---|---|---|
| `roomShifts.errorLoad` | Could not load rooms. | कक्ष लोड नहीं हो सके। | — |
| `roomShifts.created` | Room {code} created. | कक्ष {code} बनाया गया। | {code} |
| `roomShifts.errorCreate` | Could not create the room. | कक्ष नहीं बनाया जा सका। | — |
| `roomShifts.shiftOpened` | Shift #{id} opened. Check in to make the room eligible. | शिफ़्ट #{id} खुली। कक्ष को योग्य बनाने के लिए चेक-इन करें। | {id} |
| `roomShifts.errorOpenShift` | Could not open this shift. | यह शिफ़्ट नहीं खोली जा सकी। | — |
| `roomShifts.checkedIn` | Shift #{id} checked in — room is ready. | शिफ़्ट #{id} चेक-इन — कक्ष तैयार है। | {id} |
| `roomShifts.errorCheckIn` | Could not check in this shift. | इस शिफ़्ट का चेक-इन नहीं हो सका। | — |
| `roomShifts.heading` | Dispatch rooms & shifts | डिस्पैच कक्ष और शिफ़्ट | — |
| `roomShifts.intro` | Rooms here are logical dispatch rooms (P101, P102, …). Overlapping shift windows on the same room are rejected by the server. | यहाँ के कक्ष तार्किक डिस्पैच कक्ष हैं (P101, P102, …)। एक ही कक्ष की अतिव्यापी शिफ़्ट विंडो सर्वर अस्वीकार करता है। | — |
| `roomShifts.createTitle` | Create a room | कक्ष बनाएँ | — |
| `roomShifts.roomCode` | Room code | कक्ष कोड | — |
| `roomShifts.roomName` | Room name | कक्ष नाम | — |
| `roomShifts.avgMinutes` | Avg minutes / visit | औसत मिनट / विज़िट | — |
| `roomShifts.createButton` | Create room | कक्ष बनाएँ | — |
| `roomShifts.openShiftTitle` | Open a shift | शिफ़्ट खोलें | — |
| `roomShifts.createFirst` | Create a room first, then open its shift. | पहले कक्ष बनाएँ, फिर उसकी शिफ़्ट खोलें। | — |
| `roomShifts.staffOnDuty` | Staff on duty | ड्यूटी पर स्टाफ़ | — |
| `roomShifts.opensAt` | Opens at | खुलने का समय | — |
| `roomShifts.closesAt` | Closes at | बंद होने का समय | — |
| `roomShifts.acceptingNew` | Accepting new visits in this shift | इस शिफ़्ट में नई विज़िट स्वीकार | — |
| `roomShifts.openButton` | Open shift | शिफ़्ट खोलें | — |
| `roomShifts.checkInLatest` | Check in latest shift | नवीनतम शिफ़्ट चेक-इन करें | — |
| `roomShifts.latestChecked` | Latest: shift #{id} for room #{room} · {staff} · checked in | नवीनतम: शिफ़्ट #{id}, कक्ष #{room} · {staff} · चेक-इन | {id} {room} {staff} |
| `roomShifts.latestNotChecked` | Latest: shift #{id} for room #{room} · {staff} · not checked in yet | नवीनतम: शिफ़्ट #{id}, कक्ष #{room} · {staff} · अभी चेक-इन नहीं | {id} {room} {staff} |

---

## 8. `app/doctor/room/page.tsx` — namespace `doctorRoom.*`

| Dòng | Chuỗi | Loại | Key / ghi chú |
|---:|---|---|---|
| 59 | `Could not load this room.` | CHROME | `doctorRoom.errorLoad` |
| 110 | `Clinical step #{id} created.` | CHROME | `doctorRoom.stepCreated` |
| 112 | `Could not create clinical step.` | CHROME | `doctorRoom.errorCreateStep` |
| 121 | `Clinical step #{id} completed.` | CHROME | `doctorRoom.stepCompleted` |
| 123 | `Could not complete clinical step.` | CHROME | `doctorRoom.errorCompleteStep` |
| 133 | `Token #{token} is now {status}.` | CHROME | `doctorRoom.tokenNow` |
| 139 | `Could not update this visit.` | CHROME | `doctorRoom.errorUpdate` |
| 154 | `Doctor room · UC03` | CHROME | `doctorRoom.kicker` |
| 156 | `Room console` | CHROME | `doctorRoom.title` |
| 160 | `Live (refreshed {time})` | CHROME | `doctorRoom.liveRefreshed` |
| 163 | `Coordination map ↗` | CHROME | REUSE `rooms.navTwin` |
| 172 | `Sign out` | CHROME | REUSE `login.signOut` |
| 191 | aria-label `Dismiss` | CHROME | REUSE `common.dismiss` |
| 199 | `My room` | CHROME | `doctorRoom.myRoom` |
| 212 | `Select a room…` | CHROME | `doctorRoom.selectRoom` |
| 215 | `{code} — {name} ({status}, {n} waiting)` | CHROME | `doctorRoom.roomOption` |
| 220 | `No dispatch rooms configured yet.` | CHROME | `doctorRoom.noRooms` |
| 225 | `Loading room queue…` | CHROME | `doctorRoom.loadingQueue` |
| 229 | `In this room now` | CHROME | `doctorRoom.inRoomNow` |
| 234 | `Token #{token}` | CHROME | `doctorRoom.tokenHeading` |
| 236 | `activeVisit.name` | DỮ LIỆU | — |
| 238 | `{priority} · {status}` | CHROME/DỮ LIỆU | map `priority.*` + `status.*` (P3) |
| 239, 321 | `symptoms`, `note` | DỮ LIỆU | — |
| 250 | `Start consultation` | CHROME | `doctorRoom.startConsult` |
| 259 | `Complete & free room` | CHROME | `doctorRoom.completeFree` |
| 267 | `Skip` | CHROME | `doctorRoom.skip` |
| 271 | `Clinical steps` | CHROME | `doctorRoom.clinicalSteps` |
| 272 | `Orders must be completed before the visit can complete.` | CHROME | `doctorRoom.clinicalHint` |
| 277 | `#{id} {type} · {note} · {status}` | DỮ LIỆU (fallback `lab`/`pending`) | `doctorRoom.stepPending` cho fallback `pending` |
| 280 | `Complete step` | CHROME | `doctorRoom.completeStep` |
| 282 | ` · by {who}` | CHROME | `doctorRoom.by` |
| 288 | placeholder `Note (optional)` | CHROME | `doctorRoom.notePlaceholder` |
| 291 | `Add lab order` | CHROME | `doctorRoom.addLabOrder` |
| 298 | `Pick your room above to see who is here.` | CHROME | `doctorRoom.pickRoomFirst` |
| 299 | `No patient is called or consulting in this room right now.` | CHROME | `doctorRoom.noActive` |
| 306 | `Waiting in this room ({n})` | CHROME | `doctorRoom.waitingTitle` |
| 309 | `Only one visit can be called at a time per room — the server blocks a second call while one is active.` | CHROME | `doctorRoom.waitingHint` |
| 312 | `Nobody is waiting in this room.` | CHROME | `doctorRoom.waitingEmpty` |
| 318 | `#{token} {name}` | DỮ LIỆU | — |
| 320 | `{priority} · {symptoms}` | DỮ LIỆU | priority map P3 |
| 330 | `Call now` | CHROME | REUSE `doctor.btnCallNow` ("Call Now") |
| 236, 277, 282 | tên, `completed_by`, `s.type` | DỮ LIỆU | — |

### Key mới `doctorRoom.*` (32)

| Key | EN | HI | Placeholder |
|---|---|---|---|
| `doctorRoom.errorLoad` | Could not load this room. | यह कक्ष लोड नहीं हो सका। | — |
| `doctorRoom.stepCreated` | Clinical step #{id} created. | क्लिनिकल चरण #{id} बनाया गया। | {id} |
| `doctorRoom.errorCreateStep` | Could not create clinical step. | क्लिनिकल चरण नहीं बनाया जा सका। | — |
| `doctorRoom.stepCompleted` | Clinical step #{id} completed. | क्लिनिकल चरण #{id} पूर्ण। | {id} |
| `doctorRoom.errorCompleteStep` | Could not complete clinical step. | क्लिनिकल चरण पूरा नहीं हो सका। | — |
| `doctorRoom.tokenNow` | Token #{token} is now {status}. | टोकन #{token} अब {status} है। | {token} {status} |
| `doctorRoom.errorUpdate` | Could not update this visit. | यह विज़िट अपडेट नहीं हो सकी। | — |
| `doctorRoom.kicker` | Doctor room · UC03 | डॉक्टर कक्ष · UC03 | — |
| `doctorRoom.title` | Room console | कक्ष कंसोल | — |
| `doctorRoom.liveRefreshed` | Live (refreshed {time}) | लाइव ({time} पर रीफ़्रेश) | {time} |
| `doctorRoom.myRoom` | My room | मेरा कक्ष | — |
| `doctorRoom.selectRoom` | Select a room… | कक्ष चुनें… | — |
| `doctorRoom.roomOption` | {code} — {name} ({status}, {n} waiting) | {code} — {name} ({status}, {n} प्रतीक्षा में) | {code} {name} {status} {n} |
| `doctorRoom.noRooms` | No dispatch rooms configured yet. | अभी कोई डिस्पैच कक्ष कॉन्फ़िगर नहीं। | — |
| `doctorRoom.loadingQueue` | Loading room queue… | कक्ष कतार लोड हो रही है… | — |
| `doctorRoom.inRoomNow` | In this room now | अभी इस कक्ष में | — |
| `doctorRoom.tokenHeading` | Token #{token} | टोकन #{token} | {token} |
| `doctorRoom.startConsult` | Start consultation | परामर्श शुरू करें | — |
| `doctorRoom.completeFree` | Complete & free room | पूर्ण करें और कक्ष खाली करें | — |
| `doctorRoom.skip` | Skip | छोड़ें | — |
| `doctorRoom.clinicalSteps` | Clinical steps | क्लिनिकल चरण | — |
| `doctorRoom.clinicalHint` | Orders must be completed before the visit can complete. | विज़िट पूर्ण होने से पहले ऑर्डर पूरे होने चाहिए। | — |
| `doctorRoom.stepPending` | pending | लंबित | — |
| `doctorRoom.completeStep` | Complete step | चरण पूर्ण करें | — |
| `doctorRoom.by` | · by {who} | · {who} द्वारा | {who} |
| `doctorRoom.notePlaceholder` | Note (optional) | नोट (वैकल्पिक) | — |
| `doctorRoom.addLabOrder` | Add lab order | लैब ऑर्डर जोड़ें | — |
| `doctorRoom.pickRoomFirst` | Pick your room above to see who is here. | यहाँ कौन है देखने के लिए ऊपर अपना कक्ष चुनें। | — |
| `doctorRoom.noActive` | No patient is called or consulting in this room right now. | अभी इस कक्ष में कोई रोगी बुलाया या परामर्श में नहीं है। | — |
| `doctorRoom.waitingTitle` | Waiting in this room ({n}) | इस कक्ष में प्रतीक्षा ({n}) | {n} |
| `doctorRoom.waitingHint` | Only one visit can be called at a time per room — the server blocks a second call while one is active. | प्रति कक्ष एक समय में केवल एक विज़िट बुलाई जा सकती है — एक सक्रिय रहने पर सर्वर दूसरी कॉल रोकता है। | — |
| `doctorRoom.waitingEmpty` | Nobody is waiting in this room. | इस कक्ष में कोई प्रतीक्षा में नहीं। | — |

---

## 9. Tổng đếm key mới (theo bảng trên)

| Namespace | Key mới |
|---|---:|
| `journey.*` | 21 |
| `reception.*` | 50 |
| `twin.*` | 28 |
| `roomShifts.*` | 24 |
| `doctorRoom.*` | 32 |
| `rooms.*` (bảng §2: 5 shared + 6 status; + 2 ở `admin/rooms`) | 13 |
| `common.dismiss` | 1 |
| **TỔNG** | **169 key mới** (nếu duyệt cả P3 `rooms.status.*`; bỏ P3 còn **163**) |

- Placeholder: **47 key mới** có `{...}` (đếm từ bảng key; cần gate placeholder EN/HI parity khi thêm).
- Parity dự kiến sau khi duyệt: **668 + 169 = 837** (hoặc **831** nếu bỏ P3).
- **Chưa thêm key nào** — chờ coordinator duyệt lô P1/P2/P3.

## 11. P1 đã duyệt — chia 3 lần ghi (24/24/24 = 72 key)

Đã thêm vào `lib/i18n.tsx` vòng 98 (chưa áp vào file route).

- **Lần 1 (24):** `rooms.navReception`, `rooms.navTwin`, `rooms.navDoctorRoom`, `rooms.loadingRooms`, `rooms.kicker`, `rooms.title`; `journey.kicker`, `journey.title`, `journey.signedIn`, `journey.showJourney`, `journey.errorLoad`, `journey.errorVisitId`, `journey.atRoom`, `journey.noRoom`, `journey.tokenHeader`, `journey.roomHistory`; `reception.kicker`, `reception.title`, `reception.issued`, `reception.errorIssue`, `reception.sentTo`, `reception.errorAssign`, `reception.cancelConfirm`, `reception.cancelled`.
- **Lần 2 (24):** `reception.errorCancel`, `reception.transferring`, `reception.moved`, `reception.errorTransfer`, `reception.issueToken`, `reception.working`, `reception.issueButton`, `reception.loadingQueue`, `reception.moveHere`, `reception.sendHere`, `reception.errorRoomQueues`, `reception.awaitingTitle`; `twin.kicker`, `twin.title`, `twin.streaming`, `twin.polling`, `twin.loading`, `twin.errorLoad`, `twin.accepting`, `twin.notAccepting`; `roomShifts.errorLoad`, `roomShifts.created`, `roomShifts.errorCreate`, `roomShifts.shiftOpened`.
- **Lần 3 (24):** `roomShifts.errorOpenShift`, `roomShifts.checkedIn`, `roomShifts.errorCheckIn`, `roomShifts.heading`, `roomShifts.createTitle`, `roomShifts.openShiftTitle`, `roomShifts.createButton`, `roomShifts.openButton`, `roomShifts.checkInLatest`; `doctorRoom.errorLoad`, `doctorRoom.stepCreated`, `doctorRoom.errorCreateStep`, `doctorRoom.stepCompleted`, `doctorRoom.errorCompleteStep`, `doctorRoom.tokenNow`, `doctorRoom.errorUpdate`, `doctorRoom.kicker`, `doctorRoom.title`, `doctorRoom.startConsult`, `doctorRoom.completeFree`, `doctorRoom.skip`, `doctorRoom.completeStep`, `doctorRoom.addLabOrder`, `doctorRoom.loadingQueue`.

Còn lại P2 91 key + P3 6 key — chưa làm.

## 10. Ghi chú / defect phát hiện khi đọc (không sửa vì ngoài ownership)

1. **PII placeholder `[PERSON_NAME]`** ở `app/admin/RoomShifts.tsx:29` (label `neurology`) — đã được
   lane khác sửa thành `Neurology` lúc 06:59Z trong lúc đọc. `app/reception/twin/page.tsx` cũng đã là
   `Neurology`. Ghi nhận để coordinator xác nhận không còn literal `[PERSON_NAME]` trong 6 file.
2. `app/reception/twin/page.tsx`, `app/reception/page.tsx`, `app/doctor/room/page.tsx` hiển thị thô
   `room.position_status` (enum tiếng Anh: ready/busy/called/paused/unconfirmed/closed) và
   `visit.status` (waiting/called/consulting/completed/skipped/cancelled). Đề xuất P3 map qua
   `rooms.status.*` + `status.*` sẵn có (không tạo key trùng cho visit status).
3. Không có `useI18n`/`t()` trong cả 6 file; chưa có `aria-label` tiếng Việt cho nút ✕ (ngoài
   `Dismiss`) — nằm trong lô key `common.dismiss`.
4. `reception/page.tsx:209` gửi `reason: "reception transfer"` lên API — giữ nguyên KHÔNG-DỊCH.
5. Các file đang được lane khác sửa đồng thời (SkipLink/palette) — khi triển khai i18n phải rebase theo
   trạng thái mới nhất; đề xuất này chỉ read-only, không chạm file nào trong 6 file.
