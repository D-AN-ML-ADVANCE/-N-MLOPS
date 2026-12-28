# CLINIC_KEYS_BATCH3_2D — Census chuỗi VI chrome còn cứng trong Clinic2DClient.tsx (v90, read-only)

Ngày: 2026-12-18 · Lane: CLINIC2D · Repo: `frontend/`
**Chỉ báo cáo. KHÔNG sửa source, KHÔNG sửa `lib/i18n.tsx`, KHÔNG thêm key.** Không browser, không `next build`.

## 0. Tóm tắt đo được

| Hạng mục | Số đo |
|---|---|
| Hash lúc trích (không đổi sau vòng này) | `Clinic2DClient.tsx` **d5fb163d** · `classic/page.tsx` **63143fbf** · `lib/clinic2d-data.ts` **7a8b8f75** · `lib/i18n.tsx` **83cd58c7** (125 key `clinic.*`, parity 609) |
| Chuỗi VI còn cứng trong `Clinic2DClient.tsx` (AST, bỏ comment + bỏ call `t()`, decode `\uXXXX`) | **64 occurrence** |
| Trong đó CHROME (không phải dữ liệu/địa danh) | **39 occurrence** |
| Dữ liệu/địa danh (đề nghị KHÔNG tạo key) | **25 occurrence** |
| Chrome map được vào key `clinic.*` ĐÃ CÓ trong dict (site bỏ sót) | **3 occurrence / 3 key** (`onlyOpen`, `openNow`, `closed`) |
| Chrome map vào key ĐÃ ĐỀ XUẤT batch2 P3 nhưng chưa có trong dict | **15 occurrence / 13 key** |
| Chrome cần key MỚI (chưa từng đề xuất) | **21 occurrence / 14 key** |
| Tổng key phải thêm vào `lib/i18n.tsx` | **27 key** (13 batch2 P3 + 14 mới) |
| Ưu tiên 27 key mới | **P1 6** · **P2 3** · **P3 18** |
| Ngoài file (chuỗi VI do `lib/clinic-shared.ts` trả về, 2D đang hiển thị) | **8 chuỗi** (3 trong `roomStatusText`, 5 nhãn `LIST_SORTS`) → xem §6 |
| `tsc --noEmit` toàn project | **EXIT 0** hôm nay (không sửa file nào) |
| eslint 7 file sở hữu | **EXIT 0** hôm nay (không sửa file nào) |

Nguồn đếm: AST `typescript` trên đúng file tại hash `d5fb163d`; chỉ tính chuỗi chứa ký tự có dấu tiếng Việt `[\u00C0-\u1EF9]`, loại tham số của `t(...)`, loại comment, gom template expression thành 1 record. Parse lại độc lập: 64 record, 0 record không phân loại.

## 1. Chuỗi CHROME còn cứng → map key (39 occurrence)

### 1.1 Dùng lại key ĐÃ CÓ trong dict (3 occurrence / 3 key, site bỏ sót)

| Dòng | Chuỗi VI | Key đã có | EN hiện có | HI hiện có | Ghi chú |
|---|---|---|---|---|---|
| 1029 | `Chỉ phòng đang mở` | `clinic.onlyOpen` | Show only open rooms | केवल खुले कक्ष दिखाएँ | nằm trong `activeFilterSummary` (tip + live region 1471), VI gốc batch1 khớp nguyên văn |
| 1918 | `đang mở cửa` | `clinic.openNow` | Open now | अभी खुला | fragment trong `aria-label` phòng; VI gốc "Đang mở cửa" (chữ hoa đầu khác) |
| 1918 | `ngưng tiếp nhận` | `clinic.closed` | Not accepting patients | मरीज़ स्वीकार नहीं | fragment trong `aria-label` phòng; VI gốc "Ngưng tiếp nhận" (chữ hoa đầu khác) |

Ghi chú: `.toLocaleLowerCase` (theo locale) không áp dụng cho tiếng Việt trong câu; chỉ cần dùng key như hiện có, chấp nhận chữ hoa đầu hoặc thêm `lowercase` cho câu aria.

### 1.2 Key batch2 P3 đã đề xuất, chưa có trong dict (15 occurrence / 13 key)

Tên key, VI/EN/HI giữ đúng như `CLINIC_KEYS_BATCH2.md` §4 (không đổi tên). Cột site 2D là dòng hiện tại.

| Key | VI gốc | EN | HI | Site 2D | Placeholder |
|---|---|---|---|---|---|
| `clinic.filterQuery` | Từ khóa “{q}” | Keyword “{q}” | कीवर्ड “{q}” | 1026 | {q} |
| `clinic.openOnlySr` | Chỉ hiện phòng đang mở cửa ({n} phòng) | Show only open rooms ({n} rooms) | केवल खुले कक्ष दिखाएँ ({n} कक्ष) | 1464 (2 record) | {n} |
| `clinic.kbHelp2d` | Bàn phím: chọn bản đồ, dùng phím mũi tên để di chuyển, phím cộng trừ để phóng to thu nhỏ, phím 0 hoặc Home để xem toàn cảnh, phím f để toàn màn hình, phím / hoặc Ctrl+K để tìm phòng. Nhấp đúp chuột hoặc chạm hai lần để phóng to tại điểm chạm. Tab đến một phòng rồi nhấn Enter hoặc phím cách để xem chi tiết. Danh sách phòng bên dưới cũng chọn được phòng bằng bàn phím. | Keyboard: focus the map, arrow keys move, plus/minus zoom, 0 or Home for full view, f for fullscreen, / or Ctrl+K to search rooms. Double-click or double-tap to zoom at the pointer. Tab to a room then press Enter or Space to view details. The room list below can also select rooms with the keyboard. | कीबोर्ड: नक्शा चुनें, तीर कुंजियाँ हिलाती हैं, प्लस/माइनस ज़ूम, 0 या Home पूरा दृश्य, f फ़ुलस्क्रीन, / या Ctrl+K से कक्ष खोजें। पॉइंटर पर ज़ूम के लिए डबल-क्लिक या डबल-टैप करें। किसी कक्ष तक Tab करें और विवरण के लिए Enter या Space दबाएँ। नीचे की कक्ष सूची से भी कीबोर्ड द्वारा कक्ष चुने जा सकते हैं। | 1511 | - |
| `clinic.map2dDesc` | Sơ đồ mặt bằng 2D tầng 1 bệnh viện, gồm {n} khoa phòng. Dùng phím mũi tên để di chuyển, phím cộng trừ để phóng to, Enter để chọn phòng. | 2D floor plan of hospital floor 1 with {n} rooms. Use arrow keys to move, plus/minus to zoom, Enter to select a room. | अस्पताल की तल 1 का 2D तल योजना, जिसमें {n} कक्ष हैं। हिलने के लिए तीर कुंजियाँ, ज़ूम के लिए प्लस/माइनस, कक्ष चुनने के लिए Enter उपयोग करें। | 1535 | {n} |
| `clinic.pointsAria` | Điểm A: {a} · Điểm B: {b} | Point A: {a} · Point B: {b} | बिंदु A: {a} · बिंदु B: {b} | 2034 | {a} {b} |
| `clinic.journeySectionAria` | Hành trình: {title} | Journey: {title} | यात्रा: {title} | 2107 | {title} |
| `clinic.journeyProgress` | Bước {n}/{total} · Hiện tại: | Step {n}/{total} · Current: | चरण {n}/{total} · वर्तमान: | 2111 (2 record) | {n} {total} |
| `clinic.journeyPrevAria` | Quay lại bước trước trong hành trình {title}: {code} — {name} | Go back to the previous journey step {title}: {code} — {name} | यात्रा के पिछले चरण {title} पर लौटें: {code} — {name} | 2116 | {title} {code} {name} |
| `clinic.journeyNextAria` | Đi tiếp bước tiếp theo trong hành trình {title}: {code} — {name} | Go to the next journey step {title}: {code} — {name} | यात्रा के अगले चरण {title} पर जाएँ: {code} — {name} | 2121 | {title} {code} {name} |
| `clinic.nearestRoomsAria` | Phòng gần nhất với {code} | Rooms nearest to {code} | {code} के निकटतम कक्ष | 2130 | {code} |
| `clinic.relatedRoomsAria` | Phòng liên quan đến {code} | Rooms related to {code} | {code} से संबंधित कक्ष | 2147 | {code} |
| `clinic.viewRelatedAria` | Xem phòng liên quan {code} — {name} | View related room {code} — {name} | संबंधित कक्ष {code} — {name} देखें | 2152 | {code} {name} |
| `clinic.routeStepsAria` | Các bước đi từ {from} đến {to} | Steps from {from} to {to} | {from} से {to} तक के चरण | 2204 | {from} {to} |

Ghi chú `viewRelatedAria` dòng 2152: nguồn có thêm hậu tố `: reasons.join("; ")` khi có lý do; truyền `name` gồm cả hậu tố hoặc nối thêm sau key, không cần key thứ hai.

### 1.3 Key MỚI (chưa từng đề xuất) — 21 occurrence / 14 key

| Key đề xuất | VI gốc | EN | HI | Site 2D | Placeholder | Ưu tiên |
|---|---|---|---|---|---|---|
| `clinic.headerMeta2dShort` | {rooms} khoa phòng · {open} đang mở | {rooms} rooms · {open} open | {rooms} कक्ष · {open} खुले | 1380 (2 record) | {rooms} {open} | **P1** |
| `clinic.2dWaitingInline` | ~{n} đang chờ (minh họa) | ~{n} waiting (illustrative) | ~{n} प्रतीक्षा में (उदाहरणात्मक) | 1970 | {n} | **P1** |
| `clinic.walkDistance` | ~{meters} m · ~{minutes} phút | ~{meters} m · ~{minutes} min | ~{meters} मीटर · ~{minutes} मिनट | 2138 | {meters} {minutes} | **P1** |
| `clinic.routeSummary` | Từ {origin} đến {code}: ~{meters} m · đi bộ ~{minutes} phút | From {origin} to {code}: ~{meters} m · ~{minutes} min walk | {origin} से {code} तक: ~{meters} मीटर · पैदल ~{minutes} मिनट | 2202 (4 record) | {origin} {code} {meters} {minutes} | **P1** |
| `clinic.viewing` | Đang xem | Viewing | दिखाया जा रहा है | 2284 | - | **P1** |
| `clinic.allLabel` | Tất cả | All | सभी | 1428, 1443 | - | **P1** |
| `clinic.allZones` | Tất cả khu vực | All zones | सभी क्षेत्र | 1428 | - | **P2** |
| `clinic.allCategories` | Tất cả nhóm | All groups | सभी समूह | 1443 | - | **P2** |
| `clinic.waitInline` | · chờ ~{mins} phút | · wait ~{mins} min | · प्रतीक्षा ~{mins} मिनट | 2257 | {mins} | **P2** |
| `clinic.roomAriaBusy` | {code} — {name}, {status}, khoảng {n} người đang chờ (số minh họa), dự kiến chờ lâu ~{mins} phút | {code} — {name}, {status}, about {n} people waiting (illustrative figures), estimated long wait ~{mins} min | {code} — {name}, {status}, लगभग {n} लोग प्रतीक्षा में (उदाहरणात्मक), अनुमानित लंबी प्रतीक्षा ~{mins} मिनट | 1918 | {code} {name} {status} {n} {mins} | **P3** |
| `clinic.roomAriaWait` | {code} — {name}, {status}, khoảng {n} người đang chờ (số minh họa), dự kiến chờ ~{mins} phút | {code} — {name}, {status}, about {n} people waiting (illustrative figures), estimated wait ~{mins} min | {code} — {name}, {status}, लगभग {n} लोग प्रतीक्षा में (उदाहरणात्मक), अनुमानित प्रतीक्षा ~{mins} मिनट | 1918 | {code} {name} {status} {n} {mins} | **P3** |
| `clinic.roomAriaNoQueue` | {code} — {name}, {status}, không có hàng chờ | {code} — {name}, {status}, no queue | {code} — {name}, {status}, कोई कतार नहीं | 1918 | {code} {name} {status} | **P3** |
| `clinic.filterOptionSr` | {label} ({n} phòng) | {label} ({n} rooms) | {label} ({n} कक्ष) | 1437, 1452 | {label} {n} | **P3** |
| `clinic.viewNearestAria` | Xem {code} — {name}, cách khoảng {meters} mét, đi bộ khoảng {minutes} phút | View {code} — {name}, about {meters} m away, about {minutes} min walk | {code} — {name} देखें, लगभग {meters} मीटर दूर, पैदल लगभग {minutes} मिनट | 2135 | {code} {name} {meters} {minutes} | **P3** |

Tổng theo ưu tiên: P1 = 6 key (headerMeta2dShort, 2dWaitingInline, walkDistance, routeSummary, viewing, allLabel); P2 = 3 key (allZones, allCategories, waitInline); P3 = 5 key mới (roomAriaBusy/Wait/NoQueue, filterOptionSr, viewNearestAria) + 13 key batch2 P3 = 18.

Ghi chú `{status}` trong `roomAria*`: truyền `room.open ? t("clinic.openNow") : t("clinic.closed")` (2 key đã có). Ba key đầy câu thay cho 4 fragment rời ở 1918 để dịch giả giữ được trật tự từ của tiếng Hindi. Phương án thay thế: nếu muốn ít key hơn, có thể ghép fragment `khoảng {n} người đang chờ (số minh họa)` + `dự kiến chờ lâu ~{mins} phút` + `dự kiến chờ ~{mins} phút` + dùng lại `clinic.noQueue` cho `, không có hàng chờ`; nhược điểm là ghép câu tiếng Hindi dễ sai trật tự nên khuyến nghị 3 key đầy câu.

## 2. Chuỗi DỮ LIỆU / ĐỊA DANH đề nghị KHÔNG tạo key (25 occurrence)

Theo tiền lệ `CLINIC_KEYS_BATCH2.md` §6 và A11Y v80 §1.2.

| Dòng | Chuỗi / nhóm chuỗi | Số record | Lý do |
|---|---|---|---|
| 1428 | `Cánh Tây`, `Tòa chính`, `Tòa nhà chính`, `Cấp cứu`, `Cấp cứu và phẫu thuật` | 5 | tên khu/toà campus (lọc zone); đã có `ZONE_LABELS` dữ liệu |
| 1443 | `Khám`, `Khám chuyên khoa`, `Cận lâm sàng`, `Cấp cứu`, `Cấp cứu (nhóm)`, `Dịch vụ`, `Hành chính`, `Đào tạo` | 8 | tên nhóm chuyên khoa; đã có `CATEGORY_LABELS` dữ liệu |
| 1554 | `CÁNH TÂY — DỊCH VỤ KHÁM` | 1 | nhãn địa danh trên SVG |
| 1555 | `TÒA NHÀ CHÍNH` | 1 | nhãn địa danh trên SVG |
| 1556 | `CẤP CỨU & PHẪU THUẬT` | 1 | nhãn địa danh trên SVG |
| 1562 | `★ CỔNG CHÍNH — SẢNH P404` | 1 | nhãn cổng/sảnh trên SVG |
| 1563 | `Bãi xe phía trước · Xe máy / ô tô` | 1 | nhãn bãi xe trên SVG |
| 1566 | `BÃI XE CỨU THƯƠNG` | 1 | nhãn địa danh trên SVG |
| 1567 | `Lối vào cấp cứu phía Đông →` | 1 | biển chỉ lối trên SVG |
| 1574 | `⇤ Lối thoát hiểm Tây` | 1 | biển lối thoát hiểm trên SVG |
| 1575 | `⇥ Lối thoát hiểm Đông` | 1 | biển lối thoát hiểm trên SVG |
| 1613 | `BÃI XE MÁY` | 1 | nhãn địa danh trên SVG |
| 1631 | `BÃI XE Ô TÔ` | 1 | nhãn địa danh trên SVG |
| 2078 | `· Tầng 1` | 1 | tên tầng (batch2 §6 đã xếp "Tầng 1" là dữ liệu, không tạo key) |

Ghi chú thêm (ASCII tiếng Việt, không dấu, ngoài bộ lọc dấu): dòng ~1590 `THANG ↑↓` và ký hiệu `B` la bàn, `A:`/`B:` đều là signage/địa danh trên SVG, đề nghị không tạo key.

## 3. Nhánh busy `waitPanelLine` cần key gì?

Đo hiện trạng (d5fb163d):

| Nơi | Hiện tại | Kết luận |
|---|---|---|
| 2073 panel "Đang chờ (minh họa)" | 2 nhánh cũ đã gộp thành 1 `t("clinic.waitPanelLine", { n, mins })` (VI "~N người · dự kiến chờ ~M phút"). Không còn chữ "chờ lâu" trong `waitPanelLine`. | Không cần key mới cho `waitPanelLine`. Ý "chờ lâu" đã được truyền tải bằng `clinic.waitBusyBadge` (2053, đã key) + `waitTone === "busy"` (màu đỏ) + icon cảnh báo. |
| 1918 `aria-label` phòng trên SVG | Còn nguyên 2 nhánh cứng: `dự kiến chờ lâu ~{mins} phút` (khi `waitMins >= 20`) và `dự kiến chờ ~{mins} phút`. | Cần key: `clinic.roomAriaBusy` cho nhánh busy và `clinic.roomAriaWait` cho nhánh thường (đi kèm `clinic.roomAriaNoQueue` cho `room.queueNow === 0`). Đây là chỗ duy nhất còn chuỗi "chờ lâu" cứng trong file. |
| 1970 status trên map | `~{n} đang chờ (minh họa)` (không phân busy/thường). | Cần `clinic.2dWaitingInline`; trạng thái busy trên map do badge `clinic.longWait` (1938, đã key) đảm nhiệm. |

Nếu sau này 2D muốn câu panel có chữ "chờ lâu" (hiện không có) thì thêm `clinic.waitPanelLineBusy` = VI "~{n} người · dự kiến chờ lâu ~{mins} phút" / EN "~{n} people · estimated long wait ~{mins} min" / HI "~{n} लोग · अनुमानित लंबी प्रतीक्षा ~{mins} मिनट" ({n} {mins}); vòng này **không** đề xuất áp vì sẽ phá con số census 24 của harness v79 mà không thêm thông tin.

## 4. `clinic.shortWait` dùng thế nào cho 2D?

`clinic.shortWait` đã có trong dict (batch2 P2; VI "Chờ ~", EN "Wait ~", HI "प्रतीक्षा ~"; hiện 3D dùng, 2D chưa có site). Nó là **fragment có sẵn dấu `~` ở cuối, không có đơn vị phút, không có dấu `·` đầu**.

| Site 2D | Chuỗi hiện tại | Dùng `shortWait` được không? | Khuyến nghị |
|---|---|---|---|
| 2257 (live region danh sách) | `· chờ ~{mins} phút` | Có thể ghép `· ${t("clinic.shortWait")}${mins} ${t("common.minutes")}` → EN "· Wait ~5 min", HI "· प्रतीक्षा ~5 मिनट" (đúng trật tự); nhược điểm: chữ W hoa giữa câu, không khớp chữ thường gốc. | Ưu tiên key mới `clinic.waitInline` (có sẵn `·` + chữ thường + đơn vị). Dùng `shortWait` + `common.minutes` là phương án không cần key mới nếu muốn tiết kiệm. |
| 1970 (status trên map SVG) | `~{n} đang chờ (minh họa)` | **Không**. `shortWait` là "Chờ ~" (đứng trước số, thiếu "(minh họa)"), ghép sẽ thành "~24 Chờ ~" sai nghĩa/vị trí. | Dùng key mới `clinic.2dWaitingInline`. Lưu ý `clinic.2dWaitSimLower` không có trong dict (A11y v88 bỏ vì trùng `waitingSim`), nên `2dWaitingInline` chính là chỗ điền khoảng trống đó cho 2D. |
| 2138 | `~{meters} m · ~{minutes} phút` | **Không** (đây là khoảng cách + thời gian đi bộ, không phải "chờ"). | Dùng key mới `clinic.walkDistance`. |

## 5. Announce / live-region còn tiếng Việt cứng

| Dòng | Vai trò | Phần đã key | Phần VI còn cứng | Key cần |
|---|---|---|---|---|
| 1471 | `role="status" aria-live="polite"` đếm kết quả + `title={activeFilterSummary}` | `t("clinic.resultsCount")`, `t("clinic.zoneLabel")`, `t("clinic.categoryLabel")` | `Từ khóa “{q}”` (1026), `Chỉ phòng đang mở` (1029) trong `activeFilterSummary` | `clinic.filterQuery` (batch2 P3), dùng lại `clinic.onlyOpen`; nhãn zone/category là dữ liệu (`ZONE_LABELS`, `CATEGORY_LABELS`) |
| 2244 | `aria-live="polite"` trạng thái sắp xếp | `clinic.listEmpty`, `clinic.sortRelevance`, `clinic.sortMapOrder`, `clinic.sortStatus` | Không có literal trong file, NHƯNG `opt.label` và `{label}` của `sortStatus` lấy từ `LIST_SORTS` (5 nhãn VI trong `lib/clinic-shared.ts`) | Xem §6 (5 key `clinic.sortOption*` hoặc map cục bộ trong 2D) |
| 2255 | `aria-live="polite"` dòng trạng thái phòng đang chọn | `selected.code` (dữ liệu), `roomStatusText(...)` gọi shared | `· chờ ~{mins} phút` (2257) + `roomStatusText` trả VI cứng (`Hiện mở cửa · ~N đang chờ (minh họa)` / `Đang mở cửa · không có người chờ` / `Ngưng tiếp nhận`) | `clinic.waitInline` + xem §6 (`clinic.statusOpenWaitingSim`, `clinic.statusOpenNoQueue`, dùng lại `clinic.closed`) |
| 1511 | `<p id="clinic2d-kb-help" className="sr-only">` mô tả bàn phím (aria-describedby của svg) | - | Toàn câu VI cứng | `clinic.kbHelp2d` (batch2 P3) |
| 1918 | `aria-label` từng phòng trên SVG | - | Toàn bộ (open/closed, số người chờ, chờ lâu/thường, không hàng chờ) | `clinic.roomAriaBusy/Wait/NoQueue` + `clinic.openNow`/`clinic.closed` |
| 1464 | sr-only nút lọc "đang mở" | - | `Chỉ hiện phòng đang mở cửa ({n} phòng)` | `clinic.openOnlySr` (batch2 P3) |
| 1437, 1452 | sr-only nút lọc zone/category | - | `{label} ({n} phòng)` | `clinic.filterOptionSr` (mới, P3) |
| 2034 | `role="img"` nhãn A/B đường đi | - | `Điểm A: ... · Điểm B: ...` | `clinic.pointsAria` (batch2 P3) |

Không có announce imperative (`announce(...)`) kiểu 3D trong 2D; toàn bộ thông báo là 3 vùng `aria-live` ở 1471, 2244, 2255 + `aria-describedby` 1511.

## 6. Chuỗi VI cứng NGOÀI file nhưng 2D đang hiển thị (`lib/clinic-shared.ts`, hash 408e1857, KHÔNG thuộc ownership lane này)

Đây không nằm trong 64 record ở §1-§2 (vì không phải literal trong `Clinic2DClient.tsx`) nhưng vẫn lọt ra UI/aria-live 2D qua 2 helper:

| Nguồn (clinic-shared) | Chuỗi VI | Nơi 2D hiển thị | Key đề xuất | EN | HI | Placeholder | Ưu tiên |
|---|---|---|---|---|---|---|---|
| `roomStatusText` | Ngưng tiếp nhận | 2051, 2257 | dùng lại `clinic.closed` | Not accepting patients | मरीज़ स्वीकार नहीं | - | - |
| `roomStatusText` (`simulationNote: true`) | Hiện mở cửa · ~{n} đang chờ (minh họa) | 2051, 2257 | `clinic.statusOpenWaitingSim` | Open now · ~{n} waiting (illustrative) | अभी खुला · ~{n} प्रतीक्षा में (उदाहरणात्मक) | {n} | P2 |
| `roomStatusText` (`simulationNote: false`) | Hiện mở cửa · ~{n} đang chờ | 2051, 2257 (nếu tắt cờ) | `clinic.statusOpenWaiting` | Open now · ~{n} waiting | अभी खुला · ~{n} प्रतीक्षा में | {n} | P2 |
| `roomStatusText` | Đang mở cửa · không có người chờ | 2051, 2257 | `clinic.statusOpenNoQueue` | Open now · no one waiting | अभी खुला · कोई प्रतीक्षा में नहीं | - | P2 |
| `LIST_SORTS` | Liên quan nhất | 2241 (option), 2249 (`sortStatus`) | `clinic.sortOptionRelevance` | Most relevant | सबसे प्रासंगिक | - | P2 |
| `LIST_SORTS` | Mã phòng A-Z | 2241, 2249 | `clinic.sortOptionCode` | Room code A-Z | कक्ष कोड A-Z | - | P2 |
| `LIST_SORTS` | Chờ ít nhất trước | 2241, 2249 | `clinic.sortOptionWaitAsc` | Shortest wait first | सबसे कम प्रतीक्षा पहले | - | P2 |
| `LIST_SORTS` | Chờ lâu nhất trước | 2241, 2249 | `clinic.sortOptionWaitDesc` | Longest wait first | सबसे लंबी प्रतीक्षा पहले | - | P2 |
| `LIST_SORTS` | Đông người chờ nhất | 2241, 2249 | `clinic.sortOptionQueueDesc` | Most people waiting first | सबसे अधिक लोग प्रतीक्षा में पहले | - | P2 |

Cách áp không cần sửa `lib/clinic-shared.ts`: trong 2D map `opt.value` → key `clinic.sortOption*` khi render `<option>` và khi truyền `{label}` cho `clinic.sortStatus`; với `roomStatusText`, thay bằng compose từ `clinic.openNow`/`clinic.closed` + `clinic.noQueue` + `clinic.2dWaitingInline`/`statusOpenWaiting*` (hoặc xin phép lane sở hữu clinic-shared tại vòng sau). Ghi chú thêm: `classic/page.tsx` metadata có 2 chuỗi VI cứng (title/description) nhưng là server metadata tĩnh, không dùng được `t()`; không tính vào census client.

## 7. Kiểm tĩnh + xác nhận không sửa gì

| Kiểm | Kết quả |
|---|---|
| Hash trước/sau | `Clinic2DClient.tsx` **d5fb163d** · `classic/page.tsx` **63143fbf** · `lib/clinic2d-data.ts` **7a8b8f75** · `lib/i18n.tsx` **83cd58c7**, không đổi |
| `tsc --noEmit` toàn project (`frontend/`) | **EXIT 0**, 0 dòng lỗi |
| `eslint` 7 file sở hữu (`app/clinic-2d/Clinic2DClient.tsx`, `app/clinic-2d/classic/page.tsx`, `lib/clinic2d-data.ts`, `app/clinic-2d/clinic3d/{scenery,furniture3d,furnitureSpec,sceneSpec}.tsx|ts`) | **EXIT 0**, 0 dòng |
| File ghi trong vòng này | Chỉ `HANDOFF_SWARM_RESET_2026-12-16/CLINIC_KEYS_BATCH3_2D.md` (báo cáo); **0** file source, **0** dòng `lib/i18n.tsx` |
| `.next/lock` | không đụng tới; không chạy `next build`; không browser |

## 8. Ghi chú cho lane A11Y khi thêm batch key

- Thêm 27 key §1.2 + §1.3 vào cuối block `clinic.*` của `en` và `hi` (parity 609 → **636**), giữ nguyên 125 key `clinic.*` hiện có. Không đổi tên key batch2 P3 nào.
- 3 key dùng lại (`onlyOpen`, `openNow`, `closed`) không cần thêm gì; chỉ 2D sửa site khi được giao vòng adopt.
- 14 key mới: 10 key có placeholder (`headerMeta2dShort` {rooms},{open}; `2dWaitingInline` {n}; `walkDistance` {meters},{minutes}; `routeSummary` {origin},{code},{meters},{minutes}; `waitInline` {mins}; `roomAriaBusy`/`roomAriaWait` {code},{name},{status},{n},{mins}; `roomAriaNoQueue` {code},{name},{status}; `filterOptionSr` {label},{n}; `viewNearestAria` {code},{name},{meters},{minutes}) và 4 key tĩnh (`viewing`, `allLabel`, `allZones`, `allCategories`). EN/HI cùng tập placeholder.
- Nếu thêm §6 (`roomStatusText` 3 key + `LIST_SORTS` 5 key) thì parity +8 nữa; các key này có thể gom cùng batch3 nếu coordinator muốn, nhưng 2D không tự áp `LIST_SORTS`/`roomStatusText` vì nằm ở `lib/clinic-shared.ts` lane khác.
- Sau khi có key, vòng adopt 2D phải cập nhật pin của `clinic2d_v82_i18n.mjs` (91 key/105 site → +?) và giữ các harness v83/v79/v85/v87/landmark xanh; census v79 dòng queue/wait cần chú ý vì 1918/2257 sẽ đổi literal thành call `t()`.
