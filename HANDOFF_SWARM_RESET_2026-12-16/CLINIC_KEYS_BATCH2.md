# CLINIC_KEYS_BATCH2 — Đề xuất key `clinic.*` đợt 2 cho Clinic 2D + 3D

Ngày: 2026-12-18 · Lane: scene-3d (read-only) · Repo: `frontend/`
**Chỉ báo cáo. KHÔNG sửa source, KHÔNG sửa `lib/i18n.tsx`, KHÔNG thêm key.** Không browser, không `next build`.

## 0. Tóm tắt đo được

| Hạng mục | Số đo |
|---|---|
| Hash lúc trích (không đổi sau vòng này) | `Clinic3DClient.tsx` **d9dbe34a**, `Clinic2DClient.tsx` **d0c171c5**, `lib/i18n.tsx` **5db7cf30** (parity EN=HI=**362**), `lib/clinic2d-data.ts` **7a8b8f75** |
| VN UI literal còn cứng (AST, bỏ comment, decode escape) | 3D **208** occurrence; 2D **175** occurrence; **204** giá trị unique chung |
| Key đề xuất sau dedup + gộp fragment thành template | **144** key (`P1 20`, `P2 86`, `P3 38`) |
| Key dùng chung 2D+3D | **78** |
| Chỉ 3D / chỉ 2D | **51** / **15** |
| Key cần placeholder | **36** (P1: 1 key duy nhất là `clinic.resultsCount` `{n}`) |
| Key đã áp hiện có (không đề xuất lại) | 3D: 20 key / 23 site; 2D: 16 key / 18 site (4 key 3D-only hợp lệ: `loading3d`, `modeOverview`, `modeWalk`, `pageTitle`) |
| Key cũ đã có không lặp lại | Batch 1 vẫn giữ nguyên: `clinic.loading3d`, `pageTitle`, `searchLabel`, `searchPlaceholder`, `clearSearch`, `clearFilters`, `filterZone`, `filterCategory`, `filterOpen`, `onlyOpen`, `modeOverview`, `modeWalk`, `detailDoctor`, `detailHours`, `detailOffHours`, `detailLocation`, `detailServices`, `listSort`, `showAllRooms`, `listEmpty` |

Ghi chú nguồn 2D: report v82/v83 có bảng 16 key đã áp và 7 concept "literal (no key)" (Phòng liên quan, Phòng gần nhất, Hàng chờ OPD, Đăng ký khám, Sao chép liên kết, Danh sách phòng, Xem tất cả) nhưng **không có danh sách chuỗi còn lại cần key**. Vòng này trích trực tiếp từ `Clinic2DClient.tsx` hiện tại (`d0c171c5`), nên 7 concept trên đều đã có key đề xuất trong bảng dưới. Công cụ trích: làn A11Y `a11y_v80_extract.mjs` cho 3D (202 occ / 177 unique) và extractor AST tương đương của lane cho cả 2 file (số trên); chênh 3D 202 vs 208 là do extractor gộp/tách template chunk khác nhau, cả hai đều decode `\uXXXX` và bỏ comment.

Đa lane: trong lúc trích, lane Clinic2D đổi `Clinic2DClient.tsx` `a099857c` → **`d0c171c5`** (palette sweep, không đổi chuỗi/dòng). Extractor đã chạy lại trên `d0c171c5`; toàn bộ `2D:` line trong bảng là của bản `d0c171c5`. Lane 3D không ghi file nào của 2D/i18n.

## 1. Quy tắc dedup 2D ↔ 3D

- Cùng một chuỗi VI (hoặc cùng concept, không có tham số động khác nhau) → **một key chung**, cột `File:dòng` liệt kê cả `3D:…` và `2D:…`.
- Chỉ tách key khi wording/ngữ cảnh thật khác: `clinic.pageTitle` (đã có, nói 3D) vs **`clinic.pageTitle2d`**; `hintOverview`/`hintWalk` (3D) vs **`hint2d`** (2D); `headerMeta3d` vs **`headerMeta2d`**; `sceneDesc3d` vs **`map2dDesc`**; `kbHelp2d` vs `kbHelpWalk`/`kbHelpOverview`.
- 8 occurrence "minh họa" hiện có được gom vào 5 template key (`waitBusyBadge`, `waitBadge`, `waitCardLine`, `waitPanelLine`, `waitAria`) + 3 key badge (`waitingSim`, `2dWaitSimLower`, `2dWaitShort`); không key nào bọc chuỗi `minh họa` đơn lẻ.
- Bảng dưới dùng cùng tên placeholder đã hợp lệ trong `resolveTemplate` (named `{...}`), EN/HI có cùng tập placeholder (đã kiểm 0 mismatch).

## 2. P1 — ĐÚNG 20 KEY BATCH KẾ TIẾP (parity 362 → 382)

Tiêu chí P1: hiển thị mặc định hoặc trên mọi màn (header/filter/zoom/hint/journey banner/legend/count/footer link/CTA chi tiết). Chỉ **1** key P1 cần placeholder: **`clinic.resultsCount`** dùng `{n}`; 19 key còn lại chuỗi tĩnh, không placeholder.

| Key đề xuất | VI gốc | EN | HI | File:dòng | Placeholder |
|---|---|---|---|---|---|
| `clinic.skipRoomList` | Bỏ qua đến danh sách phòng | Skip to room list | कक्ष सूची पर जाएँ | 3D:480; 2D:1328 | - |
| `clinic.home` | Trang chủ | Home | होम | 3D:516; 2D:1364 | - |
| `clinic.pageTitle2d` | Bản đồ phòng khám 2D — Tầng 1 | 2D Clinic Map — Floor 1 | 2D क्लिनिक नक्शा — तल 1 | 2D:1371 | - |
| `clinic.zoneLabel` | Khu vực: | Zone: | क्षेत्र: | 3D:242,575; 2D:1027,1422 | - |
| `clinic.categoryLabel` | Nhóm: | Group: | समूह: | 3D:243,590; 2D:1028,1437 | - |
| `clinic.openNow` | Đang mở cửa | Open now | अभी खुला | 3D:302,612,942; 2D:1459,1965,2023 | - |
| `clinic.closed` | Ngưng tiếp nhận | Not accepting patients | मरीज़ स्वीकार नहीं | 3D:302,943,1187,1195; 2D:1966,2024,2286 | - |
| `clinic.zoomIn` | Phóng to sơ đồ | Zoom in map | नक्शा ज़ूम इन करें | 3D:625; 2D:1472 | - |
| `clinic.zoomOut` | Thu nhỏ sơ đồ | Zoom out map | नक्शा ज़ूम आउट करें | 3D:632; 2D:1479 | - |
| `clinic.homeView` | Xem toàn cảnh sơ đồ | View full map | पूरा नक्शा देखें | 3D:647; 2D:1494 | - |
| `clinic.fullscreenEnter` | Phóng toàn màn hình bản đồ | Open fullscreen map | नक्शा फ़ुलस्क्रीन करें | 3D:639; 2D:1486 | - |
| `clinic.hintOverview` | Kéo để xoay góc nhìn · Cuộn chuột để phóng to · Phím 1/2 đổi chế độ · Home xem toàn cảnh | Drag to rotate · Scroll to zoom · 1/2 to switch mode · Home for full view | घुमाने के लिए खींचें · ज़ूम के लिए स्क्रॉल करें · मोड बदलने के लिए 1/2 · पूरा दृश्य Home | 3D:617 | - |
| `clinic.hintWalk` | Đi bộ: W A S D di chuyển · Q/E xoay · Esc về tổng quan · Home về toàn cảnh | Walk: W A S D to move · Q/E to turn · Esc for overview · Home for full view | वॉक: चलने के लिए W A S D · मुड़ने के लिए Q/E · अवलोकन के लिए Esc · पूरा दृश्य Home | 3D:617 | - |
| `clinic.hint2d` | Chạm phòng để xem · Hai ngón hoặc cuộn chuột để phóng to · Phím mũi tên di chuyển, Enter chọn phòng khi bản đồ được chọn | Tap a room to view · Pinch or scroll to zoom · Arrow keys move, Enter selects a room when the map is focused | कक्ष देखने के लिए टैप करें · दो उँगलियों या स्क्रॉल से ज़ूम करें · तीर कुंजियाँ घुमाती हैं, नक्शा चयनित होने पर Enter कक्ष चुनता है | 2D:1464 | - |
| `clinic.journeyTitle` | Khám bệnh chuẩn | Standard visit path | मानक जाँच मार्ग | 3D:659 | - |
| `clinic.journeyCta` | Đi bộ theo hành trình | Walk the journey | यात्रा पर चलें | 3D:662 | - |
| `clinic.legendTitle` | Chú thích khu vực | Area legend | क्षेत्र संकेत | 3D:933; 2D:2014 | - |
| `clinic.resultsCount` | {n} phòng phù hợp | {n} matching rooms | {n} मेल खाते कक्ष | 3D:619; 2D:1466 | {n} |
| `clinic.opdQueue` | Hàng chờ OPD | OPD queue | OPD कतार | 3D:1090,1225; 2D:2182,2316 | - |
| `clinic.registerNow` | Đăng ký khám | Register now | अभी पंजीकरण करें | 3D:1075; 2D:2163 | - |

## 3. Bảng đầy đủ P2 (86)

| Key đề xuất | VI gốc | EN | HI | File:dòng | Placeholder |
|---|---|---|---|---|---|
| `clinic.searchShortcutTitle` | Nhấn / để tìm phòng | Press / to search rooms | कक्ष खोजने के लिए / दबाएँ | 3D:556; 2D:1403 | - |
| `clinic.fullscreenExit` | Thoát toàn màn hình | Exit fullscreen | फ़ुलस्क्रीन से बाहर आएँ | 3D:639,696; 2D:1486,1511 | - |
| `clinic.fullscreenExitTitle` | Thoát toàn màn hình (Esc) | Exit fullscreen (Esc) | फ़ुलस्क्रीन से बाहर आएँ (Esc) | 3D:640,697; 2D:1487,1512 | - |
| `clinic.fullscreenEnterTitle` | Phóng toàn màn hình bản đồ (f, Esc để thoát) | Open fullscreen map (f, Esc to exit) | नक्शा फ़ुलस्क्रीन करें (f, बाहर निकलने के लिए Esc) | 3D:640; 2D:1487 | - |
| `clinic.homeViewTitle` | Xem toàn cảnh sơ đồ (0) | View full map (0) | पूरा नक्शा देखें (0) | 3D:647; 2D:1494 | - |
| `clinic.zoomInTitle` | Phóng to sơ đồ (+) | Zoom in map (+) | नक्शा ज़ूम इन करें (+) | 3D:625; 2D:1472 | - |
| `clinic.zoomOutTitle` | Thu nhỏ sơ đồ (-) | Zoom out map (-) | नक्शा ज़ूम आउट करें (-) | 3D:632; 2D:1479 | - |
| `clinic.zoomAtMax` | Đã phóng to tối đa | Maximum zoom reached | अधिकतम ज़ूम पर पहुँचे | 3D:625; 2D:1472 | - |
| `clinic.zoomAtMin` | Đã thu nhỏ tối đa | Minimum zoom reached | न्यूनतम ज़ूम पर पहुँचे | 3D:632; 2D:1479 | - |
| `clinic.zoomControls` | Điều khiển phóng to | Zoom controls | ज़ूम नियंत्रण | 3D:621; 2D:1468 | - |
| `clinic.modeGroup` | Chế độ xem bản đồ 3D | 3D map view modes | 3D नक्शा दृश्य मोड | 3D:703 | - |
| `clinic.map3dLabel` | Bản đồ 3D tầng 1 | 3D map, floor 1 | 3D नक्शा, तल 1 | 3D:691 | - |
| `clinic.map2dLabel` | Sơ đồ mặt bằng tầng 1 | 2D floor plan, floor 1 | 2D तल योजना, तल 1 | 2D:1505 | - |
| `clinic.detailPanelLabel` | Chi tiết phòng và danh sách phòng | Room details and room list | कक्ष विवरण और कक्ष सूची | 3D:954; 2D:2035 | - |
| `clinic.roomFunction` | Phòng chức năng | Function room | कार्यात्मक कक्ष | 3D:978; 2D:2059 | - |
| `clinic.waitingSim` | Đang chờ (minh họa) | Waiting (illustrative) | प्रतीक्षा में (उदाहरणात्मक) | 3D:985; 2D:2066 | - |
| `clinic.noWaitingPerson` | Không có người chờ | No one waiting | कोई प्रतीक्षा में नहीं | 3D:988; 2D:2069 | - |
| `clinic.noQueue` | Không có hàng chờ | No queue | कोई कतार नहीं | 3D:1198; 2D:2289 | - |
| `clinic.queueBusy` | Hàng chờ lâu | Long queue | लंबी कतार | 3D:1202; 2D:2293 | - |
| `clinic.journeyNextTitle` | Đi tiếp theo hành trình | Continue the journey | यात्रा जारी रखें | 3D:1015; 2D:2103 | - |
| `clinic.journeyFirstStep` | Bước đầu tiên | First step | पहला चरण | 3D:1026; 2D:2114 | - |
| `clinic.journeyLastStep` | Bước cuối | Last step | अंतिम चरण | 3D:1031; 2D:2119 | - |
| `clinic.journeyFirstStepLabel` | Đây là bước đầu tiên của hành trình | This is the first step of the journey | यह यात्रा का पहला चरण है | 3D:1026; 2D:2114 | - |
| `clinic.journeyLastStepLabel` | Đây là bước cuối của hành trình | This is the last step of the journey | यह यात्रा का अंतिम चरण है | 3D:1031; 2D:2119 | - |
| `clinic.journeyPrevLabel` | ← Trước: | ← Previous: | ← पिछला: | 3D:1024; 2D:2112 | - |
| `clinic.journeyNextLabel` | Tiếp: | Next: | अगला: | 3D:1029; 2D:2117 | - |
| `clinic.pickerPrev` | Trước | Previous | पिछला | 3D:835 | - |
| `clinic.nearestRooms` | Phòng gần nhất | Nearest rooms | निकटतम कक्ष | 3D:1038; 2D:2126 | - |
| `clinic.relatedRooms` | Phòng liên quan | Related rooms | संबंधित कक्ष | 3D:1055; 2D:2143 | - |
| `clinic.bookAhead` | Đặt lịch trước | Book ahead | पहले से बुक करें | 3D:1079; 2D:2171 | - |
| `clinic.routeFromGate` | Tìm đường từ cổng chính | Directions from main gate | मुख्य गेट से रास्ता | 3D:1087; 2D:2179 | - |
| `clinic.routeFromAmbulance` | Tìm đường từ bãi xe cứu thương | Directions from ambulance bay | एम्बुलेंस बे से रास्ता | 3D:1087; 2D:2179 | - |
| `clinic.hideRoute` | Ẩn đường đi | Hide route | रास्ता छिपाएँ | 3D:1087; 2D:2179 | - |
| `clinic.copyLink` | Sao chép liên kết | Copy link | लिंक कॉपी करें | 3D:1097; 2D:2189 | - |
| `clinic.linkCopied` | Đã sao chép liên kết | Link copied | लिंक कॉपी हो गया | 3D:1097; 2D:2189 | - |
| `clinic.pickerSelect` | Chọn phòng | Choose room | कक्ष चुनें | 3D:827 | - |
| `clinic.pickerGroup` | Chọn phòng bằng bàn phím | Choose a room with the keyboard | कीबोर्ड से कक्ष चुनें | 3D:821 | - |
| `clinic.pickerCurrent` | Chọn phòng hiện tại | Go to selected room | चयनित कक्ष पर जाएँ | 3D:865 | - |
| `clinic.dragToWalk` | Kéo để đi | Drag to walk | चलने के लिए खींचें | 3D:905 | - |
| `clinic.viewAll` | Xem tất cả | View all | सभी देखें | 3D:1128; 2D:2220 | - |
| `clinic.roomListTitle` | Danh sách phòng | Room list | कक्ष सूची | 3D:1119; 2D:2211 | - |
| `clinic.sortRelevance` | Theo mức liên quan | By relevance | प्रासंगिकता के अनुसार | 3D:1151; 2D:2243 | - |
| `clinic.sortMapOrder` | Theo thứ tự sơ đồ | By map order | नक्शा क्रम के अनुसार | 3D:1151; 2D:2243 | - |
| `clinic.emptyOpen` | Không có phòng đang mở nào khớp bộ lọc hiện tại. | No open rooms match the current filters. | वर्तमान फ़िल्टर से कोई खुला कक्ष मेल नहीं खाता। | 3D:1211; 2D:2302 | - |
| `clinic.emptySearch` | Không tìm thấy phòng nào. Thử từ khóa khác, ví dụ “tim”, “nhi”, “mắt”. | No rooms found. Try another keyword, e.g. “heart”, “pediatric”, “eye”. | कोई कक्ष नहीं मिला। दूसरा शब्द आज़माएँ, जैसे “हृदय”, “बाल”, “आँख”। | 3D:1212; 2D:2303 | - |
| `clinic.filterNoneTitle` | Không có phòng nào khớp bộ lọc hiện tại | No rooms match the current filters | वर्तमान फ़िल्टर से कोई कक्ष मेल नहीं खाता | 3D:582,597; 2D:1429,1444 | - |
| `clinic.hintTouchShort` | Chạm phòng để xem · Hai ngón để phóng to | Tap a room to view · Pinch to zoom | देखने के लिए कक्ष पर टैप करें · ज़ूम के लिए दो उँगलियाँ | 3D:616; 2D:1463 | - |
| `clinic.walkTitle` | Đang ở chế độ đi bộ | In walk mode | वॉक मोड में हैं | 3D:625,632 | - |
| `clinic.resetRouteLabel` | Về điểm xuất phát của lộ trình | Return to route start | मार्ग के प्रारंभ पर लौटें | 3D:752 | - |
| `clinic.resetRouteText` | Về cổng | Back to gate | गेट पर लौटें | 3D:755 | - |
| `clinic.orbitLeft` | Xoay góc nhìn sang trái | Rotate view left | दृश्य बाएँ घुमाएँ | 3D:731 | - |
| `clinic.orbitRight` | Xoay góc nhìn sang phải | Rotate view right | दृश्य दाएँ घुमाएँ | 3D:742 | - |
| `clinic.turnLeftHold` | Giữ để xoay trái khi đi bộ | Hold to turn left while walking | चलते समय बाएँ मुड़ने के लिए दबाए रखें | 3D:731 | - |
| `clinic.turnRightHold` | Giữ để xoay phải khi đi bộ | Hold to turn right while walking | चलते समय दाएँ मुड़ने के लिए दबाए रखें | 3D:742 | - |
| `clinic.turnLeftTitle` | Xoay trái (Q) | Turn left (Q) | बाएँ मुड़ें (Q) | 3D:732 | - |
| `clinic.turnRightTitle` | Xoay phải (E) | Turn right (E) | दाएँ मुड़ें (E) | 3D:743 | - |
| `clinic.turnLeftHoldTitle` | Giữ để xoay trái (Q) | Hold to turn left (Q) | बाएँ मुड़ने के लिए दबाए रखें (Q) | 3D:732 | - |
| `clinic.turnRightHoldTitle` | Giữ để xoay phải (E) | Hold to turn right (E) | दाएँ मुड़ने के लिए दबाए रखें (E) | 3D:743 | - |
| `clinic.holdForward` | Giữ để tiến | Hold to move forward | आगे बढ़ने के लिए दबाए रखें | 3D:876,877 | - |
| `clinic.holdBack` | Giữ để lùi | Hold to move back | पीछे जाने के लिए दबाए रखें | 3D:888,889 | - |
| `clinic.footerNote` | Ghi chú đi lại: Cổng chính (phía Nam) vào Sảnh P404 → Tiếp đón P203 để đăng ký → Phòng chờ P303 → Phòng khám theo khoa. Cánh Tây có Tiêm chủng, lấy máu, truyền dịch. Cấp cứu (ER), ICU và Phòng mổ nằm ở Cánh Đông — xe cứu thương vào lối riêng phía Đông, không đi qua cổng chính. Số người chờ trên sơ đồ là số liệu mô phỏng để minh họa; hàng chờ thực tế xem tại | Wayfinding note: Main gate (South) → Lobby P404 → Reception P203 to register → Waiting area P303 → Clinic rooms by department. West Wing has vaccination, blood draw and infusion. Emergency (ER), ICU and Operating Rooms are in East Wing — ambulances use the separate east entrance, not the main gate. Waiting counts on the map are illustrative; see actual queues at | मार्ग नोट: मुख्य गेट (दक्षिण) → लॉबी P404 → पंजीकरण के लिए रिसेप्शन P203 → प्रतीक्षा क्षेत्र P303 → विभाग अनुसार क्लिनिक कक्ष। पश्चिम विंग में टीकाकरण, रक्त नमूना और इन्फ्यूशन है। आपातकाल (ER), ICU और ऑपरेशन थिएटर पूर्व विंग में हैं — एम्बुलेंस पूर्व द्वार से आती है, मुख्य गेट से नहीं। नक्शे पर प्रतीक्षा संख्या उदाहरणात्मक है; वास्तविक कतार देखें: | 3D:1223; 2D:2314 | - |
| `clinic.webglError` | Không tải được bản đồ 3D. Danh sách phòng bên dưới vẫn chọn và xem chi tiết được. | Could not load the 3D map. The room list below still lets you select and view room details. | 3D नक्शा लोड नहीं हो सका। नीचे की कक्ष सूची से कक्ष चुनकर विवरण देखा जा सकता है। | 3D:795 | - |
| `clinic.webglRecovering` | Đồ họa 3D bị gián đoạn, đang khôi phục… Danh sách phòng bên dưới vẫn dùng được. | 3D graphics were interrupted and are recovering… The room list below is still usable. | 3D ग्राफ़िक्स बाधित हुआ, पुनर्प्राप्ति जारी है… नीचे की कक्ष सूची अभी भी उपयोगी है। | 3D:799 | - |
| `clinic.journeyRouteError` | Không tạo được lộ trình hành trình. | Could not build the journey route. | यात्रा मार्ग नहीं बनाया जा सका। | 3D:368 | - |
| `clinic.registerTitle` | Đăng ký khám: | Register: | पंजीकरण: | 3D:1074; 2D:2162 | - |
| `clinic.bookAheadTitle` | Đặt lịch khám trước: | Book an appointment: | अपॉइंटमेंट बुक करें: | 3D:1078; 2D:2170 | - |
| `clinic.copyLinkTitle` | Sao chép liên kết tới {code} — {name} | Copy link to {code} — {name} | {code} — {name} का लिंक कॉपी करें | 3D:1094; 2D:2186 | {code} {name} |
| `clinic.sortStatus` | Đang sắp: {label} | Sorting by: {label} | क्रम: {label} | 3D:1152; 2D:2244 | {label} |
| `clinic.listCount` | Danh sách phòng ({n}) | Room list ({n}) | कक्ष सूची ({n}) | 3D:1119,1165; 2D:2211,2257 | {n} |
| `clinic.headerMeta3d` | {rooms} khoa phòng · {open} đang mở · Bấm vào phòng để xem chi tiết · chọn Tổng quan hoặc Đi bộ để tham quan 3D | {rooms} rooms · {open} open · Tap a room for details · choose Overview or Walk for the 3D tour | {rooms} कक्ष · {open} खुले · विवरण के लिए कक्ष पर टैप करें · 3D भ्रमण के लिए Overview या Walk चुनें | 3D:525 | {rooms} {open} |
| `clinic.headerMeta2d` | {rooms} khoa phòng · {open} đang mở · Bấm vào phòng để xem chi tiết & tìm đường từ cổng chính | {rooms} rooms · {open} open · Tap a room for details & directions from the main gate | {rooms} कक्ष · {open} खुले · विवरण और मुख्य गेट से रास्ते के लिए कक्ष पर टैप करें | 2D:1373 | {rooms} {open} |
| `clinic.waitBusyBadge` | Chờ lâu ~{mins} phút (minh họa) | Long wait ~{mins} min (illustrative) | लंबी प्रतीक्षा ~{mins} मिनट (उदाहरणात्मक) | 3D:967,1187; 2D:2048 | {mins} |
| `clinic.waitBadge` | Chờ ~{mins} phút (minh họa) | Wait ~{mins} min (illustrative) | प्रतीक्षा ~{mins} मिनट (उदाहरणात्मक) | 3D:1187 | {mins} |
| `clinic.waitCardLine` | ~{n} người đang chờ · dự kiến ~{mins} phút (minh họa) | ~{n} people waiting · estimated ~{mins} min (illustrative) | ~{n} लोग प्रतीक्षा में · अनुमानित ~{mins} मिनट (उदाहरणात्मक) | 3D:1197; 2D:2288 | {n} {mins} |
| `clinic.waitPanelLine` | ~{n} người · dự kiến chờ ~{mins} phút | ~{n} people · estimated wait ~{mins} min | ~{n} लोग · अनुमानित प्रतीक्षा ~{mins} मिनट | 3D:987,988; 2D:2068,2069 | {n} {mins} |
| `clinic.2dNoOnline` | không nhận đăng ký trực tuyến | does not accept online registration | ऑनलाइन पंजीकरण स्वीकार नहीं करता | 2D:2080,2166 | - |
| `clinic.2dReceptionTitle` | Đến Tiếp đón & Đăng ký (P203): | Go to Reception & Registration (P203): | रिसेप्शन और पंजीकरण (P203) पर जाएँ: | 2D:2166 | - |
| `clinic.2dReceptionNote` | Đến tiếp đón P203 để được xếp phòng | Go to reception P203 to be assigned a room | कक्ष आवंटन के लिए रिसेप्शन P203 पर जाएँ | 2D:2167 | - |
| `clinic.2dBookingNotice` | Phòng này không nhận đăng ký khám trực tuyến — đến Tiếp đón P203 để được lễ tân xếp phòng. | This room does not accept online registration — go to Reception P203 for staff to assign a room. | यह कक्ष ऑनलाइन पंजीकरण स्वीकार नहीं करता — कक्ष आवंटन के लिए रिसेप्शन P203 पर जाएँ। | 2D:2080 | - |
| `clinic.2dClosedNotice` | Phòng hiện ngưng tiếp nhận ({hours}). Vẫn xem được đường đi và dịch vụ; chỉ đặt khám trước khi phòng mở cửa lại. | This room is not accepting patients ({hours}). Directions and services are still viewable; booking is only available once the room reopens. | यह कक्ष मरीज़ स्वीकार नहीं कर रहा ({hours})। रास्ता और सेवाएँ देखी जा सकती हैं; बुकिंग केवल कक्ष दोबारा खुलने पर उपलब्ध है। | 3D:999; 2D:2087 | {hours} |
| `clinic.2dBadgeOpenShort` | Đang mở | Open | खुला | 2D:1963 | - |
| `clinic.2dBadgeClosedShort` | Ngưng | Closed | बंद | 2D:1963 | - |
| `clinic.2dWaitShort` | chờ (mh) | wait (sim) | प्रतीक्षा (उदा.) | 2D:1963 | - |
| `clinic.2dWaitSimLower` | đang chờ (minh họa) | waiting (illustrative) | प्रतीक्षा में (उदाहरणात्मक) | 2D:1965 | - |
| `clinic.shortWait` | Chờ ~ | Wait ~ | प्रतीक्षा ~ | 3D:1187 | - |
| `clinic.longWait` | Chờ lâu | Long wait | लंबी प्रतीक्षा | 2D:1938 | - |

## 4. Bảng đầy đủ P3 — sr-only / announce / aria (38)

| Key đề xuất | VI gốc | EN | HI | File:dòng | Placeholder |
|---|---|---|---|---|---|
| `clinic.waitAria` | {code} — {name}, dự kiến chờ khoảng {mins} phút (số minh họa) | {code} — {name}, estimated wait about {mins} min (illustrative figures) | {code} — {name}, अनुमानित प्रतीक्षा लगभग {mins} मिनट (उदाहरणात्मक) | 3D:1175 | {code} {name} {mins} |
| `clinic.journeyNavAria` | Hành trình khám bệnh chuẩn | Standard visit journey | मानक जाँच यात्रा | 3D:657 | - |
| `clinic.journeyStepsAria` | Các bước: {title} | Steps: {title} | चरण: {title} | 3D:665 | {title} |
| `clinic.journeySectionAria` | Hành trình: {title} | Journey: {title} | यात्रा: {title} | 3D:1014; 2D:2102 | {title} |
| `clinic.journeyStepAria` | Bước {n}: {role} — {code} {name} | Step {n}: {role} — {code} {name} | चरण {n}: {role} — {code} {name} | 3D:1026,1031; 2D:2114,2119 | {n} {role} {code} {name} |
| `clinic.journeyProgress` | Bước {n}/{total} · Hiện tại: | Step {n}/{total} · Current: | चरण {n}/{total} · वर्तमान: | 3D:1018; 2D:2106 | {n} {total} |
| `clinic.journeyPrevAria` | Quay lại bước trước trong hành trình {title}: {code} — {name} | Go back to the previous journey step {title}: {code} — {name} | यात्रा के पिछले चरण {title} पर लौटें: {code} — {name} | 3D:1023; 2D:2111 | {title} {code} {name} |
| `clinic.journeyNextAria` | Đi tiếp bước tiếp theo trong hành trình {title}: {code} — {name} | Go to the next journey step {title}: {code} — {name} | यात्रा के अगले चरण {title} पर जाएँ: {code} — {name} | 3D:1028; 2D:2116 | {title} {code} {name} |
| `clinic.nearestRoomsAria` | Phòng gần nhất với {code} | Rooms nearest to {code} | {code} के निकटतम कक्ष | 3D:1037; 2D:2125 | {code} |
| `clinic.relatedRoomsAria` | Phòng liên quan đến {code} | Rooms related to {code} | {code} से संबंधित कक्ष | 3D:1054; 2D:2142 | {code} |
| `clinic.viewRelatedAria` | Xem phòng liên quan {code} — {name} | View related room {code} — {name} | संबंधित कक्ष {code} — {name} देखें | 3D:1059; 2D:2147 | {code} {name} |
| `clinic.routeStepsAria` | Các bước đi từ {from} đến {to} | Steps from {from} to {to} | {from} से {to} तक के चरण | 3D:1107; 2D:2199 | {from} {to} |
| `clinic.pointsAria` | Điểm A: {a} · Điểm B: {b} | Point A: {a} · Point B: {b} | बिंदु A: {a} · बिंदु B: {b} | 3D:948; 2D:2029 | {a} {b} |
| `clinic.pickerPrevTitle` | Phòng trước (mũi tên trái khi cụm này đang được chọn) | Previous room (left arrow while this cluster is focused) | पिछला कक्ष (यह समूह चयनित होने पर बायाँ तीर) | 3D:832 | - |
| `clinic.pickerNextTitle` | Phòng sau (mũi tên phải khi cụm này đang được chọn) | Next room (right arrow while this cluster is focused) | अगला कक्ष (यह समूह चयनित होने पर दायाँ तीर) | 3D:853 | - |
| `clinic.pickerPrevAria` | Phòng trước: {code} — {name} | Previous room: {code} — {name} | पिछला कक्ष: {code} — {name} | 3D:831 | {code} {name} |
| `clinic.pickerNextAria` | Phòng sau: {code} — {name} | Next room: {code} — {name} | अगला कक्ष: {code} — {name} | 3D:852 | {code} {name} |
| `clinic.pickerCurrentAria` | Chọn phòng theo danh sách, hiện đang xem {code} — {name} | Choose a room from the list, currently viewing {code} — {name} | सूची से कक्ष चुनें, वर्तमान में {code} — {name} देख रहे हैं | 3D:842 | {code} {name} |
| `clinic.pickerFlyTitle` | Bay tới phòng đang xem, rồi dùng W A S D / phím mũi tên điều khiển camera | Fly to the selected room, then use W A S D / arrow keys to control the camera | चयनित कक्ष पर उड़ें, फिर कैमरा नियंत्रित करने के लिए W A S D / तीर कुंजियाँ उपयोग करें | 3D:862 | - |
| `clinic.pickerHint` | Mũi tên trái/phải đổi phòng kề theo danh sách · Home/End về phòng đầu/cuối · Enter bay tới phòng hiện tại. Khi khung bản đồ được chọn, phím mũi tên vẫn điều khiển camera như cũ. | Left/right arrows change to the adjacent room in the list · Home/End jump to the first/last room · Enter flies to the current room. When the map frame is focused, arrow keys still control the camera as before. | बाएँ/दाएँ तीर सूची में निकटवर्ती कक्ष बदलते हैं · Home/End पहले/अंतिम कक्ष पर ले जाते हैं · Enter वर्तमान कक्ष पर उड़ता है। नक्शा फ़्रेम चयनित होने पर तीर कुंजियाँ पहले की तरह कैमरा नियंत्रित करती हैं। | 3D:868 | - |
| `clinic.viewportAria` | Khung nhìn 3D tầng 1. | 3D viewport, floor 1. | 3D दृश्य क्षेत्र, तल 1. | 3D:764 | - |
| `clinic.modeAriaWalk` | Chế độ đi bộ: dùng W A S D hoặc các nút để di chuyển, Q E để xoay, Esc về tổng quan. | Walk mode: use W A S D or the on-screen buttons to move, Q E to turn, Esc for overview. | वॉक मोड: चलने के लिए W A S D या स्क्रीन बटन, मुड़ने के लिए Q E, अवलोकन के लिए Esc। | 3D:764 | - |
| `clinic.modeAriaOverview` | Chế độ tổng quan: kéo để xoay, cuộn chuột để phóng to, mũi tên để di chuyển điểm nhìn. | Overview mode: drag to rotate, scroll to zoom, arrow keys to move the view. | अवलोकन मोड: घुमाने के लिए खींचें, ज़ूम के लिए स्क्रॉल करें, दृश्य घुमाने के लिए तीर कुंजियाँ। | 3D:764 | - |
| `clinic.kbHelpWalk` | Bàn phím: chọn khung bản đồ, W A S D hoặc phím mũi tên để đi theo hướng nhìn, Q E hoặc kéo chuột để xoay, phím Esc hoặc 1 về tổng quan, Home về toàn cảnh. Danh sách phòng bên dưới vẫn chọn được phòng. Tab tới cụm Chọn phòng ngay dưới bản đồ: phím mũi tên trái/phải hoặc nút Trước/Sau đổi phòng kề theo danh sách, nút Chọn phòng hiện tại bay tới phòng đang xem rồi đưa focus về khung bản đồ. | Keyboard: focus the map frame, W A S D or arrow keys to walk along the view direction, Q E or drag to turn, Esc or 1 for overview, Home for full view. The room list below can still select rooms. Tab to the Choose room cluster below the map: left/right arrows or the Previous/Next buttons change to adjacent rooms in the list, and the Go to selected room button flies to the current room then returns focus to the map frame. | कीबोर्ड: नक्शा फ़्रेम चुनें, दृश्य दिशा में चलने के लिए W A S D या तीर कुंजियाँ, मुड़ने के लिए Q E या खींचें, अवलोकन के लिए Esc या 1, पूरा दृश्य Home। नीचे की कक्ष सूची से भी कक्ष चुने जा सकते हैं। नक्शे के नीचे कक्ष चुनें समूह तक Tab करें: बाएँ/दाएँ तीर या पिछला/अगला बटन सूची में निकटवर्ती कक्ष बदलते हैं, चयनित कक्ष बटन वर्तमान कक्ष पर उड़कर फ़ोकस नक्शा फ़्रेम पर लौटाता है। | 3D:810 | - |
| `clinic.kbHelpOverview` | Bàn phím: chọn khung bản đồ, phím mũi tên để di chuyển điểm nhìn, phím cộng trừ để phóng to thu nhỏ, Q E xoay góc nhìn, 0 hoặc Home xem toàn cảnh, 1 xem tổng quan, 2 vào chế độ đi bộ, f toàn màn hình. Lưu ý phím mũi tên chỉ di chuyển điểm nhìn khi khung bản đồ đang được chọn; khi Tab tới cụm Chọn phòng ngay dưới bản đồ, phím mũi tên trái/phải đổi phòng kề theo danh sách và nút Chọn phòng hiện tại bay tới phòng đang xem. Danh sách phòng bên dưới cũng chọn được phòng bằng bàn phím. | Keyboard: focus the map frame, arrow keys move the view, plus/minus zoom, Q E rotate the view, 0 or Home for full view, 1 for overview, 2 for walk mode, f for fullscreen. Note that arrow keys only move the view while the map frame is focused; when Tab reaches the Choose room cluster below the map, left/right arrows change to adjacent rooms in the list and the Go to selected room button flies to the current room. The room list below can also select rooms with the keyboard. | कीबोर्ड: नक्शा फ़्रेम चुनें, तीर कुंजियाँ दृश्य हिलाती हैं, प्लस/माइनस ज़ूम, Q E दृश्य घुमाते हैं, 0 या Home पूरा दृश्य, 1 अवलोकन, 2 वॉक मोड, f फ़ुलस्क्रीन। ध्यान रखें कि तीर कुंजियाँ केवल तब दृश्य हिलाती हैं जब नक्शा फ़्रेम चयनित हो; Tab से नक्शे के नीचे कक्ष चुनें समूह पर पहुँचने पर बाएँ/दाएँ तीर सूची में निकटवर्ती कक्ष बदलते हैं और चयनित कक्ष बटन वर्तमान कक्ष पर उड़ता है। नीचे की कक्ष सूची से भी कीबोर्ड द्वारा कक्ष चुने जा सकते हैं। | 3D:811 | - |
| `clinic.kbHelp2d` | Bàn phím: chọn bản đồ, dùng phím mũi tên để di chuyển, phím cộng trừ để phóng to thu nhỏ, phím 0 hoặc Home để xem toàn cảnh, phím f để toàn màn hình, phím / hoặc Ctrl+K để tìm phòng. Nhấp đúp chuột hoặc chạm hai lần để phóng to tại điểm chạm. Tab đến một phòng rồi nhấn Enter hoặc phím cách để xem chi tiết. Danh sách phòng bên dưới cũng chọn được phòng bằng bàn phím. | Keyboard: focus the map, arrow keys move, plus/minus zoom, 0 or Home for full view, f for fullscreen, / or Ctrl+K to search rooms. Double-click or double-tap to zoom at the pointer. Tab to a room then press Enter or Space to view details. The room list below can also select rooms with the keyboard. | कीबोर्ड: नक्शा चुनें, तीर कुंजियाँ हिलाती हैं, प्लस/माइनस ज़ूम, 0 या Home पूरा दृश्य, f फ़ुलस्क्रीन, / या Ctrl+K से कक्ष खोजें। पॉइंटर पर ज़ूम के लिए डबल-क्लिक या डबल-टैप करें। किसी कक्ष तक Tab करें और विवरण के लिए Enter या Space दबाएँ। नीचे की कक्ष सूची से भी कीबोर्ड द्वारा कक्ष चुने जा सकते हैं। | 2D:1506 | - |
| `clinic.sceneDesc3d` | Đây là bản đồ 3D tầng 1 của bệnh viện, gồm {n} khoa phòng. Khi khung nhìn được chọn, bàn phím điều khiển được camera (W A S D, Q E, 1/2, Home, Esc). Nếu trình duyệt không hỗ trợ WebGL, dùng danh sách phòng và bảng thông tin bên dưới để chọn và xem phòng. | This is a 3D map of hospital floor 1 with {n} rooms. When the view is focused, the keyboard controls the camera (W A S D, Q E, 1/2, Home, Esc). If the browser does not support WebGL, use the room list and details panel below to select and view rooms. | यह अस्पताल की तल 1 का 3D नक्शा है, जिसमें {n} कक्ष हैं। दृश्य चयनित होने पर कीबोर्ड कैमरा नियंत्रित करता है (W A S D, Q E, 1/2, Home, Esc)। यदि ब्राउज़र WebGL समर्थित नहीं है, तो कक्ष चुनने और देखने के लिए नीचे की कक्ष सूची और विवरण पैनल उपयोग करें। | 3D:769 | {n} |
| `clinic.map2dDesc` | Sơ đồ mặt bằng 2D tầng 1 bệnh viện, gồm {n} khoa phòng. Dùng phím mũi tên để di chuyển, phím cộng trừ để phóng to, Enter để chọn phòng. | 2D floor plan of hospital floor 1 with {n} rooms. Use arrow keys to move, plus/minus to zoom, Enter to select a room. | अस्पताल की तल 1 का 2D तल योजना, जिसमें {n} कक्ष हैं। हिलने के लिए तीर कुंजियाँ, ज़ूम के लिए प्लस/माइनस, कक्ष चुनने के लिए Enter उपयोग करें। | 2D:1530 | {n} |
| `clinic.announceWalkMode` | Chế độ Đi bộ. Dùng W A S D hoặc các nút để di chuyển, Q E để xoay, Esc về Tổng quan. Đang xem {code} — {name}. | Walk mode. Use W A S D or the buttons to move, Q E to turn, Esc for Overview. Viewing {code} — {name}. | वॉक मोड। चलने के लिए W A S D या बटन, मुड़ने के लिए Q E, अवलोकन के लिए Esc। {code} — {name} देख रहे हैं। | 3D:290 | {code} {name} |
| `clinic.announceOverviewMode` | Chế độ Tổng quan. | Overview mode. | अवलोकन मोड। | 3D:292 | - |
| `clinic.announceSelected` | Đã chọn {code} — {name}. {status}. | Selected {code} — {name}. {status}. | {code} — {name} चुना गया। {status}। | 3D:302 | {code} {name} {status} |
| `clinic.announceRoute` | Từ {origin} đến {code} khoảng {meters} mét, đi bộ khoảng {minutes} phút. | From {origin} to {code}, about {meters} metres, roughly {minutes} minutes on foot. | {origin} से {code} तक लगभग {meters} मीटर, पैदल लगभग {minutes} मिनट। | 3D:301 | {origin} {code} {meters} {minutes} |
| `clinic.announceJourneyStart` | Bắt đầu hành trình {title}: {n} bước, tổng khoảng {meters} mét. | Journey started: {title}. {n} steps, about {meters} metres total. | यात्रा शुरू: {title}। {n} चरण, कुल लगभग {meters} मीटर। | 3D:384 | {title} {n} {meters} |
| `clinic.filterQuery` | Từ khóa “{q}” | Keyword “{q}” | कीवर्ड “{q}” | 3D:241; 2D:1026 | {q} |
| `clinic.filterZoneActive` | Khu vực: {zone} | Zone: {zone} | क्षेत्र: {zone} | 3D:242,575; 2D:1027,1422 | {zone} |
| `clinic.filterCategoryActive` | Nhóm: {category} | Group: {category} | समूह: {category} | 3D:243,590; 2D:1028,1437 | {category} |
| `clinic.filterOpenOnly` | Chỉ phòng đang mở | Open rooms only | केवल खुले कक्ष | 3D:244; 2D:1029 | - |
| `clinic.openOnlySr` | Chỉ hiện phòng đang mở cửa ({n} phòng) | Show only open rooms ({n} rooms) | केवल खुले कक्ष दिखाएँ ({n} कक्ष) | 3D:612; 2D:1459 | {n} |

## 5. Key cần placeholder (36)

| Key | Placeholder | Ưu tiên | Ghi chú |
|---|---|---|---|
| `clinic.resultsCount` | `{n}` | P1 | số phòng khớp; P1 duy nhất có placeholder |
| `clinic.copyLinkTitle` | `{code} {name}` | P2 | {code}, {name} lấy từ dữ liệu phòng |
| `clinic.sortStatus` | `{label}` | P2 | {label} lấy từ sort label đã dịch |
| `clinic.listCount` | `{n}` | P2 | {n} số phòng |
| `clinic.headerMeta3d` | `{rooms} {open}` | P2 | {rooms} tổng phòng, {open} đang mở; 2 placeholder |
| `clinic.headerMeta2d` | `{rooms} {open}` | P2 | {rooms}, {open} |
| `clinic.waitBusyBadge` | `{mins}` | P2 | {mins} phút chờ |
| `clinic.waitBadge` | `{mins}` | P2 | {mins} |
| `clinic.waitCardLine` | `{n} {mins}` | P2 | {n} người, {mins} phút |
| `clinic.waitPanelLine` | `{n} {mins}` | P2 | {n} người, {mins} phút |
| `clinic.waitAria` | `{code} {name} {mins}` | P3 | {code}, {name}, {mins} |
| `clinic.2dClosedNotice` | `{hours}` | P2 | {hours} giờ khám |
| `clinic.journeyStepsAria` | `{title}` | P3 | {title} tên hành trình |
| `clinic.journeySectionAria` | `{title}` | P3 | {title} |
| `clinic.journeyStepAria` | `{n} {role} {code} {name}` | P3 | {n} số bước, {role}, {code}, {name} |
| `clinic.journeyProgress` | `{n} {total}` | P3 | {n}/{total} bước |
| `clinic.journeyPrevAria` | `{title} {code} {name}` | P3 | {title}, {code}, {name} |
| `clinic.journeyNextAria` | `{title} {code} {name}` | P3 | {title}, {code}, {name} |
| `clinic.nearestRoomsAria` | `{code}` | P3 | {code} |
| `clinic.relatedRoomsAria` | `{code}` | P3 | {code} |
| `clinic.viewRelatedAria` | `{code} {name}` | P3 | {code}, {name} |
| `clinic.routeStepsAria` | `{from} {to}` | P3 | {from}, {to} |
| `clinic.pointsAria` | `{a} {b}` | P3 | {a}, {b} gồm code/tên phòng |
| `clinic.pickerPrevAria` | `{code} {name}` | P3 | {code}, {name} |
| `clinic.pickerNextAria` | `{code} {name}` | P3 | {code}, {name} |
| `clinic.pickerCurrentAria` | `{code} {name}` | P3 | {code}, {name} |
| `clinic.sceneDesc3d` | `{n}` | P3 | {n} tổng số phòng |
| `clinic.map2dDesc` | `{n}` | P3 | {n} tổng số phòng |
| `clinic.announceWalkMode` | `{code} {name}` | P3 | {code}, {name} |
| `clinic.announceSelected` | `{code} {name} {status}` | P3 | {code}, {name}, {status} |
| `clinic.announceRoute` | `{origin} {code} {meters} {minutes}` | P3 | {origin}, {code}, {meters}, {minutes} |
| `clinic.announceJourneyStart` | `{title} {n} {meters}` | P3 | {title}, {n}, {meters} |
| `clinic.filterQuery` | `{q}` | P3 | {q} = từ khóa người dùng nhập |
| `clinic.filterZoneActive` | `{zone}` | P3 | {zone} = nhãn khu vực (dữ liệu, không dịch) |
| `clinic.filterCategoryActive` | `{category}` | P3 | {category} = nhãn nhóm (dữ liệu, không dịch) |
| `clinic.openOnlySr` | `{n}` | P3 | số phòng đang mở |

Quy ước: dùng placeholder có tên như dict hiện tại (`{n}`, `{q}`, `{code}`, `{name}`, `{mins}`, …). Không có key nào dùng placeholder vị trí. Kiểm tự động: 0 key trùng, 0 EN chứa dấu tiếng Việt, 0 HI trùng EN, 0 mismatch placeholder EN/HI.

## 6. Dữ liệu / địa danh — đề nghị KHÔNG dịch (không tạo key)

| Nơi / dòng | Chuỗi / nguồn | Lý do |
|---|---|---|
| 3D:576, 2D:1423 | `Tất cả`, `Tất cả khu vực`, `Cánh Tây`, `Tòa chính`, `Tòa nhà chính`, `Cấp cứu`, `Cấp cứu và phẫu thuật` | tên khu/toà campus (A11Y v80 §1.2) |
| 3D:591, 2D:1438 | `Tất cả`, `Tất cả nhóm`, `Khám`, `Khám chuyên khoa`, `Cận lâm sàng`, `Cấp cứu (nhóm)`, `Dịch vụ`, `Hành chính`, `Đào tạo` | tên nhóm chuyên khoa |
| 3D:660 | `Cổng → Tiếp đón → BHYT → Chờ → Khám → Cận lâm sàng → Nhà thuốc` | chuỗi tên điểm đến lộ trình |
| 3D:753, 755 | `Về cổng / bãi cứu thương`, `Về cổng` | địa danh (chỉ `resetRouteLabel`/`resetRouteText` là chrome) |
| 3D:691, 992 | `Tầng 1` | tên tầng toà |
| 2D:1549-1570, 1557, 1558, 1561, 1562, 1608, 1626 | `CÁNH TÂY — DỊCH VỤ KHÁM`, `CẤP CỨU & PHẪU THUẬT`, `Bãi xe phía trước · Xe máy / ô tô`, `Lối vào cấp cứu phía Đông →`, `Lối thoát hiểm Tây/Đông`, `CỔNG CHÍNH — SẢNH P404`, `BÃI XE CỨU THƯƠNG`, `BÃI XE MÁY`, `BÃI XE Ô TÔ`, `TÒA NHÀ CHÍNH` | nhãn địa danh trên SVG bản đồ 2D |
| dữ liệu 3D/2D | `{room.nameVi}`, `{selected.nameEn}`, `{room.code}`, `ZONE_LABELS`, `CATEGORY_LABELS`, `step.role`, `step.note`, `journey.title`, `journey.description`, `originLabel`, `selected.hours`, `reasons.join` | dữ liệu từ `lib/clinic2d-data` / catalog, không phải literal UI |
| mã trong chuỗi | `P404`, `P203`, `P303`, `ER`, `ICU`, `BHYT`, `OPD`, `W A S D` | mã/khoa viết tắt, giữ nguyên |

## 7. Không sửa gì + xác nhận cây sạch

| Kiểm | Kết quả |
|---|---|
| Hash trước/sau | 3D `d9dbe34a`, 2D `d0c171c5`, i18n `5db7cf30`, clinic2d-data `7a8b8f75` — không đổi |
| `tsc --noEmit` toàn project | **EXIT 0, 0 dòng** |
| `eslint` 8 file owned (3D lane) | **EXIT 0, 0 dòng** |
| File đã ghi | chỉ `HANDOFF_SWARM_RESET_2026-12-16/CLINIC_KEYS_BATCH2.md` (report); 0 file source/dict |
| `.next/lock` | absent |

## 8. Ghi chú cho lane A11Y khi thêm batch P1

- Thêm đúng 20 key §2 vào cuối block `clinic.*` của `en` và `hi` để parity 362 → **382**; giữ nguyên 20 key batch 1 và 32 key admin/doctor.
- `clinic.resultsCount` cần `{n}` (EN `{n} matching rooms`, HI `{n} मेल खाते कक्ष`): thêm 1 key placeholder mới, vẫn giữ placeholder parity EN/HI.
- Các P2/P3 (124 key) nên gom đợt 3; ưu tiên P2 nhóm shared 2D+3D trước. Không đổi tên key nào đã đề xuất ở đây nếu lane 3D sẽ áp tự động.
- `clinic.pageTitle` hiện có không dùng cho 2D; 2D dùng key mới `clinic.pageTitle2d`.

