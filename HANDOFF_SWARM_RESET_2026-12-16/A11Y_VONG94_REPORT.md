# A11Y VÒNG 94 — Clinic lô 8 CHỐT: P3 + 8 key shared (parity 620 → 674)

Ngày: 2026-12-18 · Lane: UX-A11Y · Không browser, không `next build`, không sửa file 3D/2D.

## 0. Kết quả

| Hạng mục | Trước | Sau |
|---|---|---|
| `lib/i18n.tsx` sha256 | `c42d5d62…` | **`bdbcb934…`** |
| `components/LanguageSwitcher.tsx` | `4873da8f…` | `4873da8f…` (không đổi) |
| `components/SkipLink.tsx` | `f3dc44cb…` | `f3dc44cb…` (không đổi) |
| `app/globals.css` | `e0d8e6ad…` | `e0d8e6ad…` (không đổi) |
| Parity EN / HI | 620 / 620 | **674 / 674** (+54 clinic.*) |
| enOnly / hiOnly / duplicate | 0 / 0 / 0 | **0 / 0 / 0** |
| Placeholder keys / call sites | 57 / 72 | **91 / 72** (+34 key; 0 site mới) |
| Placeholder mismatch | 0 | **0** (noVars=0 MISSING=0 EXTRA=0) |
| String matrix | 620×2×2 | **674×2×2 = 2696 calls, 0 violation** |
| Regression v94 | 58 assertion | **62 assertion, EXIT 0** (0.6s) |
| `tsc --noEmit` toàn project | 0 | **EXIT 0**, 0 dòng, 20.16s |
| `eslint` 3 file owned | 0 | **EXIT 0**, 0 dòng, 26.04s |

## 1. Số thực & dedup

Đề xuất P3: 2D 18 + 3D 42 = 60; cộng 8 key shared theo quyết định coordinator = 68.

| Loại | Số | Ghi chú |
|---|---:|---|
| Batch2 P3 chưa có dict | 38 | 36 key 3D + `kbHelp2d`, `map2dDesc` (2D-only) |
| New P3 2D | 5 | `roomAriaBusy`, `roomAriaWait`, `roomAriaNoQueue`, `filterOptionSr`, `viewNearestAria` |
| New P3 3D | 6 | `filterChipAria`, `announceViewing`, `pickerFlyAria`, `viewNearestAria`, `waitAriaBusySuffix`, `waitAriaNoQueueSuffix` |
| Trừ dedup/đã có | -3 | `clinic.filterOpenOnly` **đã có** → dùng `clinic.onlyOpen` (2D §1.1); `clinic.filterChipAria` = `clinic.filterOptionSr` chọn 1 (cùng EN/HI `{label} ({n} rooms)`); `clinic.viewNearestAria` trùng 2D/3D chọn bản 2D |
| Shared 8 key (DM) | +8 | `statusOpenWaiting`, `statusOpenWaitingSim`, `statusOpenEmpty`, `sortOptionRelevance`, `sortOptionCode`, `sortOptionWaitAsc`, `sortOptionWaitDesc`, `sortOptionQueueDesc`; EN đúng 8 dòng DM; reuse `clinic.closed`; **không thêm** `statusOpenNoQueue` |
| **Tổng thêm** | **54** | 46 P3 unique + 8 shared |

- 54/54 EN + HI thật, 0 EN-both, 0 placeholder mismatch. clinic.* tổng **190 key**.
- 34 key có placeholder mới (tổng placeholder keys 57 → 91), call sites giữ 72 (P3 chưa lane nào áp tại snapshot).

## 2. Bảng 54 key đã thêm (EN + HI)

| # | Key | EN | HI | Nguồn |
|---:|---|---|---|---|
| 1 | `clinic.filterQuery` | Keyword “{q}” | कीवर्ड “{q}” | batch2 |
| 2 | `clinic.openOnlySr` | Show only open rooms ({n} rooms) | केवल खुले कक्ष दिखाएँ ({n} कक्ष) | batch2 |
| 3 | `clinic.kbHelp2d` | Keyboard: focus the map, arrow keys move, plus/minus zoom, 0 or Home for full view, f for fullscreen, / or Ctrl+K to search rooms. Double-click or double-tap to zoom at the pointer. Tab to a room then press Enter or Space to view details. The room list below can also select rooms with the keyboard. | कीबोर्ड: नक्शा चुनें, तीर कुंजियाँ हिलाती हैं, प्लस/माइनस ज़ूम, 0 या Home पूरा दृश्य, f फ़ुलस्क्रीन, / या Ctrl+K से कक्ष खोजें। पॉइंटर पर ज़ूम के लिए डबल-क्लिक या डबल-टैप करें। किसी कक्ष तक Tab करें और विवरण के लिए Enter या Space दबाएँ। नीचे की कक्ष सूची से भी कीबोर्ड द्वारा कक्ष चुने जा सकते हैं। | batch2 |
| 4 | `clinic.map2dDesc` | 2D floor plan of hospital floor 1 with {n} rooms. Use arrow keys to move, plus/minus to zoom, Enter to select a room. | अस्पताल की तल 1 का 2D तल योजना, जिसमें {n} कक्ष हैं। हिलने के लिए तीर कुंजियाँ, ज़ूम के लिए प्लस/माइनस, कक्ष चुनने के लिए Enter उपयोग करें। | batch2 |
| 5 | `clinic.pointsAria` | Point A: {a} · Point B: {b} | बिंदु A: {a} · बिंदु B: {b} | batch2 |
| 6 | `clinic.journeySectionAria` | Journey: {title} | यात्रा: {title} | batch2 |
| 7 | `clinic.journeyProgress` | Step {n}/{total} · Current: | चरण {n}/{total} · वर्तमान: | batch2 |
| 8 | `clinic.journeyPrevAria` | Go back to the previous journey step {title}: {code} — {name} | यात्रा के पिछले चरण {title} पर लौटें: {code} — {name} | batch2 |
| 9 | `clinic.journeyNextAria` | Go to the next journey step {title}: {code} — {name} | यात्रा के अगले चरण {title} पर जाएँ: {code} — {name} | batch2 |
| 10 | `clinic.nearestRoomsAria` | Rooms nearest to {code} | {code} के निकटतम कक्ष | batch2 |
| 11 | `clinic.relatedRoomsAria` | Rooms related to {code} | {code} से संबंधित कक्ष | batch2 |
| 12 | `clinic.viewRelatedAria` | View related room {code} — {name} | संबंधित कक्ष {code} — {name} देखें | batch2 |
| 13 | `clinic.routeStepsAria` | Steps from {from} to {to} | {from} से {to} तक के चरण | batch2 |
| 14 | `clinic.filterZoneActive` | Zone: {zone} | क्षेत्र: {zone} | batch2 |
| 15 | `clinic.filterCategoryActive` | Group: {category} | समूह: {category} | batch2 |
| 16 | `clinic.announceWalkMode` | Walk mode. Use W A S D or the buttons to move, Q E to turn, Esc for Overview. Viewing {code} — {name}. | वॉक मोड। चलने के लिए W A S D या बटन, मुड़ने के लिए Q E, अवलोकन के लिए Esc। {code} — {name} देख रहे हैं। | batch2 |
| 17 | `clinic.announceOverviewMode` | Overview mode. | अवलोकन मोड। | batch2 |
| 18 | `clinic.announceRoute` | From {origin} to {code}, about {meters} metres, roughly {minutes} minutes on foot. | {origin} से {code} तक लगभग {meters} मीटर, पैदल लगभग {minutes} मिनट। | batch2 |
| 19 | `clinic.announceSelected` | Selected {code} — {name}. {status}. | {code} — {name} चुना गया। {status}। | batch2 |
| 20 | `clinic.announceJourneyStart` | Journey started: {title}. {n} steps, about {meters} metres total. | यात्रा शुरू: {title}। {n} चरण, कुल लगभग {meters} मीटर। | batch2 |
| 21 | `clinic.journeyNavAria` | Standard visit journey | मानक जाँच यात्रा | batch2 |
| 22 | `clinic.journeyStepsAria` | Steps: {title} | चरण: {title} | batch2 |
| 23 | `clinic.journeyStepAria` | Step {n}: {role} — {code} {name} | चरण {n}: {role} — {code} {name} | batch2 |
| 24 | `clinic.viewportAria` | 3D viewport, floor 1. | 3D दृश्य क्षेत्र, तल 1. | batch2 |
| 25 | `clinic.modeAriaWalk` | Walk mode: use W A S D or the on-screen buttons to move, Q E to turn, Esc for overview. | वॉक मोड: चलने के लिए W A S D या स्क्रीन बटन, मुड़ने के लिए Q E, अवलोकन के लिए Esc। | batch2 |
| 26 | `clinic.modeAriaOverview` | Overview mode: drag to rotate, scroll to zoom, arrow keys to move the view. | अवलोकन मोड: घुमाने के लिए खींचें, ज़ूम के लिए स्क्रॉल करें, दृश्य घुमाने के लिए तीर कुंजियाँ। | batch2 |
| 27 | `clinic.sceneDesc3d` | This is a 3D map of hospital floor 1 with {n} rooms. When the view is focused, the keyboard controls the camera (W A S D, Q E, 1/2, Home, Esc). If the browser does not support WebGL, use the room list and details panel below to select and view rooms. | यह अस्पताल की तल 1 का 3D नक्शा है, जिसमें {n} कक्ष हैं। दृश्य चयनित होने पर कीबोर्ड कैमरा नियंत्रित करता है (W A S D, Q E, 1/2, Home, Esc)। यदि ब्राउज़र WebGL समर्थित नहीं है, तो कक्ष चुनने और देखने के लिए नीचे की कक्ष सूची और विवरण पैनल उपयोग करें। | batch2 |
| 28 | `clinic.kbHelpWalk` | Keyboard: focus the map frame, W A S D or arrow keys to walk along the view direction, Q E or drag to turn, Esc or 1 for overview, Home for full view. The room list below can still select rooms. Tab to the Choose room cluster below the map: left/right arrows or the Previous/Next buttons change to adjacent rooms in the list, and the Go to selected room button flies to the current room then returns focus to the map frame. | कीबोर्ड: नक्शा फ़्रेम चुनें, दृश्य दिशा में चलने के लिए W A S D या तीर कुंजियाँ, मुड़ने के लिए Q E या खींचें, अवलोकन के लिए Esc या 1, पूरा दृश्य Home। नीचे की कक्ष सूची से भी कक्ष चुने जा सकते हैं। नक्शे के नीचे कक्ष चुनें समूह तक Tab करें: बाएँ/दाएँ तीर या पिछला/अगला बटन सूची में निकटवर्ती कक्ष बदलते हैं, चयनित कक्ष बटन वर्तमान कक्ष पर उड़कर फ़ोकस नक्शा फ़्रेम पर लौटाता है। | batch2 |
| 29 | `clinic.kbHelpOverview` | Keyboard: focus the map frame, arrow keys move the view, plus/minus zoom, Q E rotate the view, 0 or Home for full view, 1 for overview, 2 for walk mode, f for fullscreen. Note that arrow keys only move the view while the map frame is focused; when Tab reaches the Choose room cluster below the map, left/right arrows change to adjacent rooms in the list and the Go to selected room button flies to the current room. The room list below can also select rooms with the keyboard. | कीबोर्ड: नक्शा फ़्रेम चुनें, तीर कुंजियाँ दृश्य हिलाती हैं, प्लस/माइनस ज़ूम, Q E दृश्य घुमाते हैं, 0 या Home पूरा दृश्य, 1 अवलोकन, 2 वॉक मोड, f फ़ुलस्क्रीन। ध्यान रखें कि तीर कुंजियाँ केवल तब दृश्य हिलाती हैं जब नक्शा फ़्रेम चयनित हो; Tab से नक्शे के नीचे कक्ष चुनें समूह पर पहुँचने पर बाएँ/दाएँ तीर सूची में निकटवर्ती कक्ष बदलते हैं और चयनित कक्ष बटन वर्तमान कक्ष पर उड़ता है। नीचे की कक्ष सूची से भी कीबोर्ड द्वारा कक्ष चुने जा सकते हैं। | batch2 |
| 30 | `clinic.pickerPrevAria` | Previous room: {code} — {name} | पिछला कक्ष: {code} — {name} | batch2 |
| 31 | `clinic.pickerPrevTitle` | Previous room (left arrow while this cluster is focused) | पिछला कक्ष (यह समूह चयनित होने पर बायाँ तीर) | batch2 |
| 32 | `clinic.pickerCurrentAria` | Choose a room from the list, currently viewing {code} — {name} | सूची से कक्ष चुनें, वर्तमान में {code} — {name} देख रहे हैं | batch2 |
| 33 | `clinic.pickerNextAria` | Next room: {code} — {name} | अगला कक्ष: {code} — {name} | batch2 |
| 34 | `clinic.pickerNextTitle` | Next room (right arrow while this cluster is focused) | अगला कक्ष (यह समूह चयनित होने पर दायाँ तीर) | batch2 |
| 35 | `clinic.pickerFlyTitle` | Fly to the selected room, then use W A S D / arrow keys to control the camera | चयनित कक्ष पर उड़ें, फिर कैमरा नियंत्रित करने के लिए W A S D / तीर कुंजियाँ उपयोग करें | batch2 |
| 36 | `clinic.pickerHint` | Left/right arrows change to the adjacent room in the list · Home/End jump to the first/last room · Enter flies to the current room. When the map frame is focused, arrow keys still control the camera as before. | बाएँ/दाएँ तीर सूची में निकटवर्ती कक्ष बदलते हैं · Home/End पहले/अंतिम कक्ष पर ले जाते हैं · Enter वर्तमान कक्ष पर उड़ता है। नक्शा फ़्रेम चयनित होने पर तीर कुंजियाँ पहले की तरह कैमरा नियंत्रित करती हैं। | batch2 |
| 37 | `clinic.waitAria` | {code} — {name}, estimated wait about {mins} min (illustrative figures) | {code} — {name}, अनुमानित प्रतीक्षा लगभग {mins} मिनट (उदाहरणात्मक) | batch2 |
| 38 | `clinic.roomAriaBusy` | {code} — {name}, {status}, about {n} people waiting (illustrative figures), estimated long wait ~{mins} min | {code} — {name}, {status}, लगभग {n} लोग प्रतीक्षा में (उदाहरणात्मक), अनुमानित लंबी प्रतीक्षा ~{mins} मिनट | 2Dnew |
| 39 | `clinic.roomAriaWait` | {code} — {name}, {status}, about {n} people waiting (illustrative figures), estimated wait ~{mins} min | {code} — {name}, {status}, लगभग {n} लोग प्रतीक्षा में (उदाहरणात्मक), अनुमानित प्रतीक्षा ~{mins} मिनट | 2Dnew |
| 40 | `clinic.roomAriaNoQueue` | {code} — {name}, {status}, no queue | {code} — {name}, {status}, कोई कतार नहीं | 2Dnew |
| 41 | `clinic.filterOptionSr` | {label} ({n} rooms) | {label} ({n} कक्ष) | 2Dnew |
| 42 | `clinic.viewNearestAria` | View {code} — {name}, about {meters} m away, about {minutes} min walk | {code} — {name} देखें, लगभग {meters} मीटर दूर, पैदल लगभग {minutes} मिनट | 2Dnew |
| 43 | `clinic.announceViewing` | `Viewing {code} — {name}.` | `{code} — {name} देख रहे हैं।` | 3Dnew |
| 44 | `clinic.pickerFlyAria` | `Fly to the current room {code} — {name} and return focus to the 3D map frame` | `वर्तमान कक्ष {code} — {name} पर उड़ें और फ़ोकस 3D नक्शा फ़्रेम पर लौटाएँ` | 3Dnew |
| 45 | `clinic.waitAriaBusySuffix` | `, long queue` | `, लंबी कतार` | 3Dnew |
| 46 | `clinic.waitAriaNoQueueSuffix` | `, no queue` | `, कोई कतार नहीं` | 3Dnew |
| 47 | `clinic.statusOpenWaiting` | Open now · ~{n} waiting | अभी खुला · ~{n} प्रतीक्षा में | DM |
| 48 | `clinic.statusOpenWaitingSim` | Open now · ~{n} waiting (illustrative) | अभी खुला · ~{n} प्रतीक्षा में (उदाहरणात्मक) | DM |
| 49 | `clinic.statusOpenEmpty` | Open now · no one waiting | अभी खुला · कोई प्रतीक्षा में नहीं | DM |
| 50 | `clinic.sortOptionRelevance` | Most relevant | सबसे प्रासंगिक | DM |
| 51 | `clinic.sortOptionCode` | Room code A-Z | कक्ष कोड A-Z | DM |
| 52 | `clinic.sortOptionWaitAsc` | Shortest wait first | सबसे कम प्रतीक्षा पहले | DM |
| 53 | `clinic.sortOptionWaitDesc` | Longest wait first | सबसे लंबी प्रतीक्षा पहले | DM |
| 54 | `clinic.sortOptionQueueDesc` | Most people waiting | सबसे अधिक लोग प्रतीक्षा में | DM |

## 3. Census CHROME literal còn lại (theo 2 doc census)

| Lane | Chrome occurrences | Chrome key | Data occurrences (không tạo key) |
|---|---:|---:|---:|
| 2D (`CLINIC_KEYS_BATCH3_2D.md`) | 39 (27 key: P1 6 + P2 3 + P3 18) | 27 | 25 |
| 3D (`CLINIC_KEYS_BATCH3_3D.md`) | 68 (67 có dấu + 1 `Sau`; 48 key: P1 5 + P2 1 + P3 42) | 48 | 20 |

Sau v94 **mọi key CHROME của cả 2 lane đều đã có trong dict** (kể cả 8 key shared §6 cho
`lib/clinic-shared.ts`). Tại snapshot 14:17Z, 0/54 key mới đã được áp vào source (literal còn nguyên
chờ lane 2D/3D thay); sau adopt, chrome literal của 2 file sẽ về 0, còn lại đúng data 25 + 20 occurrence.

## 4. Verify

- `a11y_v94_regress.mjs` **EXIT 0 / 62 assertion** (0.6s): parity 674/674, dup 0, no enOnly/hiOnly,
  placeholder parity mismatch 0, placeholder call sites 91 keys/72 sites noVars=0 MISSING=0 EXTRA=0,
  12 hostile, vars 7/7, P1 7/7+throw, listener 2/0/1/2/0, setLocale A1–A4, 404 3 t()/0 hard,
  2x2 4/4, skipToContent, clinic.* 190/190 (51 placeholder keys), batch1/P1/P2 60/60, remaining 45/45,
  batch3 11/11, admin/doctor w1 32 + lô1..6 + completeness 174/174, **P3+shared 54/54 EN exact + HI exact**,
  34 placeholder mới, dedup/existing guards, DM 8 fixed EN exact, reuse keys, cancel terminology,
  matrix 674×2×2 = 2696 call 0 violation, switcher (a)–(d) 5.25:1.
- Control âm: đổi EN `clinic.statusOpenEmpty` "Open now · no one waiting" → "Open now" ở bản copy
  scratch (I18N_PATH) ⇒ 2 FAIL (enExact=53/54; DM 8 guard), **EXIT 1**. File gốc không đổi.
- `tsc --noEmit` EXIT 0 (0 dòng, 20.16s); `eslint` 3 file owned EXIT 0 (0 dòng, 26.04s).
