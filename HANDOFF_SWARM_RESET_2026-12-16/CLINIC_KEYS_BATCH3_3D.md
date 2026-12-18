# CLINIC_KEYS_BATCH3_3D — Census chuỗi chrome VN còn cứng trong Clinic3DClient.tsx

Ngày: 2026-12-18 · Lane **SCENE-3D** · Repo `frontend/`
**Chỉ đọc. KHÔNG sửa source, KHÔNG sửa `lib/i18n.tsx`, KHÔNG thêm key.** Không browser, không `next build`.

## 0. Tóm tắt đo được

| Hạng mục | Số đo |
|---|---|
| Hash lúc đo (không đổi sau vòng này) | `Clinic3DClient.tsx` **0b8ad7e71c158462** (1252 dòng wc / 1253 editor, 87915 bytes) |
| Hash file ngoài lane (chỉ đọc) | `lib/i18n.tsx` **83cd58c771f65d8a** (parity EN=HI=**609**), `lib/clinic-shared.ts` **408e1857b4b86a28**, `Clinic2DClient.tsx` **d5fb163d04692c42** |
| `t("clinic.…")` calls / key unique đã dùng | **130 call / 112 key** (không đổi) |
| Dict `clinic.*` hiện có | **125 key** (112 đang dùng + 13 không dùng: 11 key 2D-only + `shortWait` + `longWait`) |
| VN literal còn cứng (AST, bỏ comment, decode `\uXXXX`, dedup line+ctx+value) | **87 occurrence / 79 giá trị unique** |
| Trong đó: **DỮ LIỆU/địa danh** (đề nghị KHÔNG dịch) | **20 occurrence** (L599 ×7, L614 ×10, L683 ×1, L776 ×1, L1015 ×1) |
| Trong đó: **CHROME** (cần key) | **67 occurrence** (có dấu) **+ 1 occurrence ASCII-only "Sau"** (L879, regex dấu không bắt) = **68 occurrence** |
| Chuỗi chrome còn lại cần key | **48 key**: **36 key đã đề xuất ở BATCH2 P3 nhưng CHƯA có trong dict** + **12 key MỚI** chưa từng đề xuất |
| Ưu tiên | **P1 = 5** (đều là key mới), **P2 = 1** (mới), **P3 = 42** (36 pending BATCH2 + 6 mới) |
| Literal còn cứng nào khớp key `clinic.*` ĐÃ CÓ trong dict (site bỏ sót)? | **0** (đã đối chiếu cả 125 key; 112 key đã dùng, 13 key còn lại là 2D-only/unused) |
| Key cần placeholder (trong 48) | 12 NEW: 9 key có placeholder + 3 key tĩnh; 36 pending BATCH2: 19 key có placeholder (xem BATCH2 §5), phần còn lại tĩnh |
| `minh họa` | **1 literal nguồn (L1198 "số minh họa") + 7 keyed site = 8 nhãn** (không đổi so với v68) |
| Parity dự kiến khi A11Y thêm đủ 48 key | **609 → 657** (+48, EN=HI) |

Phương pháp: AST TypeScript (`typescript` trong `frontend/node_modules`) giống extractor `a11y_v80_extract.mjs`, chạy lại trên bản `0b8ad7e7`; lọc theo dấu tiếng Việt + tách theo dòng, đã kiểm tay toàn bộ 87 dòng. Chú ý: extractor dedup `line+ctx+value` nên mảng zone/category L614 (14 chuỗi thực tế, có 4 cặp label===srLabel) chỉ đếm 10 occurrence; đếm theo literal thực tế thì data L614 là 14 chứ không phải 10 (xem §5). Script kiểm: `HANDOFF_SWARM_RESET_2026-12-16/v69_census_3d.mjs` (19/19 PASS, có control âm).

## 1. Quy ước ưu tiên

- **P1**: chữ hiển thị mặc định trên màn 3D chính hoặc control bật mặc định (không sr-only, không title/aria/announce).
- **P2**: chữ hiển thị nhưng chỉ trong trạng thái/điều kiện (ví dụ phòng đang busy).
- **P3**: sr-only / aria-label / title / announce / hint bàn phím / edge.

## 2. 36 key ĐÃ ĐỀ XUẤT ở BATCH2 P3, vẫn CHƯA có trong dict (site còn literal)

Đối chiếu tự động: `CLINIC_KEYS_BATCH2.md` có 144 key; 39 key chưa có trong dict (`clinic.2dWaitSimLower`, `clinic.kbHelp2d`, `clinic.map2dDesc` là 2D-only + 36 key dưới đây). **Toàn bộ 36 key này đều còn literal site thật trong 3D** (line hiện tại, đã dịch do v67/v68 thêm key phía trên). EN/HI giữ nguyên BATCH2 §4 (đã kiểm khớp câu chữ với literal hiện tại, trừ 3 ghi chú ở §4).

| # | Key (BATCH2) | Dòng hiện tại | VI gốc (hiện tại) | Placeholder | P |
|---:|---|---|---|---|---|
| 1 | `clinic.filterQuery` | 270 | `Từ khóa “{q}”` | `{q}` | P3 |
| 2 | `clinic.filterZoneActive` | 271 | `Khu vực: {zone}` | `{zone}` | P3 |
| 3 | `clinic.filterCategoryActive` | 272 | `Nhóm: {category}` | `{category}` | P3 |
| 4 | `clinic.filterOpenOnly` | 273 | `Chỉ phòng đang mở` | - | P3 |
| 5 | `clinic.announceWalkMode` | 319 | `Chế độ Đi bộ. Dùng W A S D hoặc các nút để di chuyển, Q E để xoay, Esc về Tổng quan. Đang xem {code} — {name}.` | `{code} {name}` | P3 |
| 6 | `clinic.announceOverviewMode` | 321 | `Chế độ Tổng quan.` | - | P3 |
| 7 | `clinic.announceRoute` | 330 | `Từ {origin} đến {code} khoảng {meters} mét, đi bộ khoảng {minutes} phút.` | `{origin} {code} {meters} {minutes}` | P3 |
| 8 | `clinic.announceSelected` | 331 | `Đã chọn {code} — {name}. {status}.` | `{code} {name} {status}` | P3 |
| 9 | `clinic.announceJourneyStart` | 413 | `Bắt đầu hành trình {title}: {n} bước, tổng khoảng {meters} mét.` | `{title} {n} {meters}` | P3 |
| 10 | `clinic.openOnlySr` | 635 | `Chỉ hiện phòng đang mở cửa ({n} phòng)` | `{n}` | P3 |
| 11 | `clinic.journeyNavAria` | 680 | `Hành trình khám bệnh chuẩn` | - | P3 |
| 12 | `clinic.journeyStepsAria` | 688 | `Các bước: {title}` | `{title}` | P3 |
| 13 | `clinic.journeyStepAria` | 698 | `Bước {n}: {role} — {code} {name}` (+ `. {note}` data, xem §4) | `{n} {role} {code} {name}` | P3 |
| 14 | `clinic.viewportAria` | 787 | `Khung nhìn 3D tầng 1.` | - | P3 |
| 15 | `clinic.modeAriaWalk` | 787 | `Chế độ đi bộ: dùng W A S D hoặc các nút để di chuyển, Q E để xoay, Esc về tổng quan.` | - | P3 |
| 16 | `clinic.modeAriaOverview` | 787 | `Chế độ tổng quan: kéo để xoay, cuộn chuột để phóng to, mũi tên để di chuyển điểm nhìn.` | - | P3 |
| 17 | `clinic.sceneDesc3d` | 792 | `Đây là bản đồ 3D tầng 1 của bệnh viện, gồm {n} khoa phòng. …` (hiện hardcode `48`, xem §4) | `{n}` | P3 |
| 18 | `clinic.kbHelpWalk` | 833 | `Bàn phím: chọn khung bản đồ, W A S D hoặc phím mũi tên …` (đầy đủ BATCH2 §4) | - | P3 |
| 19 | `clinic.kbHelpOverview` | 834 | `Bàn phím: chọn khung bản đồ, phím mũi tên để di chuyển điểm nhìn, …` (đầy đủ BATCH2 §4) | - | P3 |
| 20 | `clinic.pickerPrevAria` | 854 | `Phòng trước: {code} — {name}` | `{code} {name}` | P3 |
| 21 | `clinic.pickerPrevTitle` | 855 | `Phòng trước (mũi tên trái khi cụm này đang được chọn)` | - | P3 |
| 22 | `clinic.pickerCurrentAria` | 865 | `Chọn phòng theo danh sách, hiện đang xem {code} — {name}` | `{code} {name}` | P3 |
| 23 | `clinic.pickerNextAria` | 875 | `Phòng sau: {code} — {name}` | `{code} {name}` | P3 |
| 24 | `clinic.pickerNextTitle` | 876 | `Phòng sau (mũi tên phải khi cụm này đang được chọn)` | - | P3 |
| 25 | `clinic.pickerFlyTitle` | 885 | `Bay tới phòng đang xem, rồi dùng W A S D / phím mũi tên điều khiển camera` | - | P3 |
| 26 | `clinic.pickerHint` | 891 | `Mũi tên trái/phải đổi phòng kề theo danh sách · Home/End về phòng đầu/cuối · Enter bay tới phòng hiện tại. Khi khung bản đồ được chọn, phím mũi tên vẫn điều khiển camera như cũ.` | - | P3 |
| 27 | `clinic.pointsAria` | 971 | `Điểm A: {a} · Điểm B: {b}` | `{a} {b}` | P3 |
| 28 | `clinic.journeySectionAria` | 1037 | `Hành trình: {title}` | `{title}` | P3 |
| 29 | `clinic.journeyProgress` | 1041 | `Bước {n}/{total} · Hiện tại:` | `{n} {total}` | P3 |
| 30 | `clinic.journeyPrevAria` | 1046 | `Quay lại bước trước trong hành trình {title}: {code} — {name}` | `{title} {code} {name}` | P3 |
| 31 | `clinic.journeyNextAria` | 1051 | `Đi tiếp bước tiếp theo trong hành trình {title}: {code} — {name}` | `{title} {code} {name}` | P3 |
| 32 | `clinic.nearestRoomsAria` | 1060 | `Phòng gần nhất với {code}` | `{code}` | P3 |
| 33 | `clinic.relatedRoomsAria` | 1077 | `Phòng liên quan đến {code}` | `{code}` | P3 |
| 34 | `clinic.viewRelatedAria` | 1082 | `Xem phòng liên quan {code} — {name}` | `{code} {name}` | P3 |
| 35 | `clinic.routeStepsAria` | 1130 | `Các bước đi từ {from} đến {to}` | `{from} {to}` | P3 |
| 36 | `clinic.waitAria` | 1198 | `{code} — {name}, dự kiến chờ khoảng {mins} phút (số minh họa)` (chỉ là đoạn chờ; xem §4/§5) | `{code} {name} {mins}` | P3 |

## 3. 12 key MỚI (chưa từng đề xuất, chưa có trong dict)

| # | Key đề xuất | Dòng | VI gốc | EN | HI | Placeholder | P |
|---:|---|---:|---|---|---|---|---|
| 1 | `clinic.headerMetaShort` | 551 | `{rooms} khoa phòng · {open} đang mở` | `{rooms} rooms · {open} open` | `{rooms} कक्ष · {open} खुले` | `{rooms} {open}` | **P1** |
| 2 | `clinic.pickerNext` | 879 | `Sau` | `Next` | `अगला` | - | **P1** |
| 3 | `clinic.nearestItemDistance` | 1068 | `~{meters} m · ~{minutes} phút` | `~{meters} m · ~{minutes} min` | `~{meters} m · ~{minutes} मिनट` | `{meters} {minutes}` | **P1** |
| 4 | `clinic.routeSummary` | 1128 | `Từ {origin} đến {code}: ~{meters} m · đi bộ ~{minutes} phút` | `From {origin} to {code}: ~{meters} m · ~{minutes} min on foot` | `{origin} से {code} तक: ~{meters} m · पैदल ~{minutes} मिनट` | `{origin} {code} {meters} {minutes}` | **P1** |
| 5 | `clinic.viewingBadge` | 1211 | `Đang xem` | `Viewing` | `देख रहे हैं` | - | **P1** |
| 6 | `clinic.waitPanelLineBusy` | 1010 | `~{n} người · dự kiến chờ lâu ~{mins} phút` | `~{n} people · long wait expected ~{mins} min` | `~{n} लोग · लंबी प्रतीक्षा अपेक्षित ~{mins} मिनट` | `{n} {mins}` | **P2** |
| 7 | `clinic.filterChipAria` | 608, 623 | `{label} ({n} phòng)` | `{label} ({n} rooms)` | `{label} ({n} कक्ष)` | `{label} {n}` | P3 |
| 8 | `clinic.announceViewing` | 883 | `Đang xem {code} — {name}.` | `Viewing {code} — {name}.` | `{code} — {name} देख रहे हैं।` | `{code} {name}` | P3 |
| 9 | `clinic.pickerFlyAria` | 884 | `Bay tới phòng hiện tại {code} — {name} và đưa focus về khung bản đồ 3D` | `Fly to the current room {code} — {name} and return focus to the 3D map frame` | `वर्तमान कक्ष {code} — {name} पर उड़ें और फ़ोकस 3D नक्शा फ़्रेम पर लौटाएँ` | `{code} {name}` | P3 |
| 10 | `clinic.viewNearestAria` | 1065 | `Xem {code} — {name}, cách khoảng {meters} mét, đi bộ khoảng {minutes} phút` | `View {code} — {name}, about {meters} metres away, roughly {minutes} minutes on foot` | `{code} — {name} देखें, लगभग {meters} मीटर दूर, पैदल लगभग {minutes} मिनट` | `{code} {name} {meters} {minutes}` | P3 |
| 11 | `clinic.waitAriaBusySuffix` | 1198 | `, hàng chờ lâu` | `, long queue` | `, लंबी कतार` | - | P3 |
| 12 | `clinic.waitAriaNoQueueSuffix` | 1198 | `, không có hàng chờ` | `, no queue` | `, कोई कतार नहीं` | - | P3 |

Ghi chú cho 12 key mới:
- `clinic.pickerNext` là lỗ hổng của batch2: nút trước dùng key `clinic.pickerPrev` ("Trước"), nút sau bị bỏ sót vì chữ `Sau` không có dấu (extractor lọc theo dấu đã miss). Cần thêm key này để khớp cặp.
- `clinic.headerMetaShort` là bản rút gọn mobile (`sm:hidden`, `aria-hidden="true"`) của `clinic.headerMeta3d` (khác câu chữ, không thay thế được); phải truyền `{ rooms: CLINIC_ROOMS.length, open: openCount }`.
- `clinic.filterChipAria`: `{label}` là srLabel dữ liệu (tên khu/nhóm), `{n}` là `zoneCounts[v]` / `categoryCounts[v]`; thay hai fragment L608/L623 `… ({n} phòng)`.
- `clinic.viewNearestAria` khác `clinic.viewRelatedAria` (có thêm meters/minutes); `clinic.pickerFlyAria` là aria-label của nút `clinic.pickerCurrent`, khác `clinic.pickerFlyTitle` (title, đã có trong BATCH2).
- `clinic.waitAriaBusySuffix` / `clinic.waitAriaNoQueueSuffix` cần vì `clinic.queueBusy` ("Long queue") và `clinic.noQueue` ("No queue") đã có nhưng viết hoa + không dấu phẩy; ghép `", " + t(...)` sẽ ra ", Long queue" (sai chính tả EN) và không an toàn cho locale khác. Nếu lane A11Y không muốn fragment: thay `clinic.waitAria` bằng 2 template trọn câu (`waitAriaWaiting`, `waitAriaNoQueue`) và bỏ 2 suffix.
- Tất cả EN của 12 key không chứa dấu tiếng Việt, EN != HI, tập placeholder EN==HI (script kiểm).

## 4. Các điều chỉnh/hiểu cho key đã đề xuất ở BATCH2

| Key BATCH2 | Vấn đề ở source hiện tại | Đề nghị |
|---|---|---|
| `clinic.sceneDesc3d` | Source hardcode `gồm 48 khoa phòng` (L792) | Truyền `{ n: CLINIC_ROOMS.length }` (48). Không để literal 48 trong key. |
| `clinic.journeyStepAria` | Source nối thêm `${step.note ? ". " + step.note : ""}` sau `{code} {name}` (L698) | Giữ `. ${step.note}` nối ngoài sau khi resolve template (note là dữ liệu), hoặc thêm placeholder `{note}` vào EN=VI=HI; đừng nhét note vào key. |
| `clinic.waitAria` | Source: `${code} — ${name}, ${roomStatusText(room,{simulationNote:true})}` rồi mới tới đoạn chờ; có nhánh busy `, hàng chờ lâu` và nhánh `, không có hàng chờ` (L1198) | `waitAria` chỉ bọc đoạn `, dự kiến chờ khoảng {mins} phút (số minh họa)`; phần `{status}` từ `lib/clinic-shared.ts` (ngoài lane, xem §7) và 2 suffix mới ở §3. |
| `clinic.pickerPrev` | Đã có trong dict, đang dùng ở L858 | Giữ; cặp với `clinic.pickerNext` mới. |
| `clinic.openOnlySr` | L635 cần truyền `{ n: openCount }` | Khớp BATCH2, không đổi. |
| `clinic.pointsAria` | Chỉ dùng cho aria-label; `title` cùng phần tử là `A: … · B: …` (không có chữ VN) | Giữ nguyên `title` literal; không cần key. |

## 5. ĐẶC BIỆT

### 5.1 Nhánh busy `waitPanelLine` (L1010)

Source (L1009-1011):
```
{selected.queueNow > 0 ? selected.waitMins >= 20
  ? `~${selected.queueNow} người · dự kiến chờ lâu ~${selected.waitMins} phút`
  : t("clinic.waitPanelLine", { n: selected.queueNow, mins: selected.waitMins }) : t("clinic.noWaitingPerson")}
```
- `clinic.waitPanelLine` (đã có) = `~{n} người · dự kiến chờ ~{mins} phút` (không có chữ "lâu"), nên nhánh này **không thể** dùng lại.
- Cần key mới **`clinic.waitPanelLineBusy`** (§3 #6), P2, placeholder `{n} {mins}`. Không thêm "minh họa" (literal hiện tại không có, giữ đúng nghĩa).
- Sau khi thêm: nhánh busy dùng `t("clinic.waitPanelLineBusy", { n: selected.queueNow, mins: selected.waitMins })`; nhánh thường giữ `t("clinic.waitPanelLine", …)`.

### 5.2 `clinic.shortWait` (fragment)

- Dict hiện có `clinic.shortWait` = EN "Wait ~" / HI "प्रतीक्षा ~" (VI gốc "Chờ ~"), **0 site dùng trong 3D hiện tại** (grep `t("clinic.shortWait")` = 0). Batch2 từng đề xuất nó cho site badge L1187 cũ, nhưng site đó đã được bọc trọn bởi `clinic.waitBadge` (`Chờ ~{mins} phút (minh họa)`), và cặp badge busy bởi `clinic.waitBusyBadge`.
- Đề nghị: **KHÔNG dùng `clinic.shortWait` trong 3D**; không ghép fragment (`t(shortWait) + mins` sẽ mất phần "(minh họa)" và khác cấu trúc EN/HI). Nếu muốn dọn: đánh dấu key này 2D-only/unused; nếu 2D cũng không dùng thì có thể bỏ ở đợt dọn dict sau (không thuộc lane 3D).
- Tương tự `clinic.longWait` (2D-only, 0 site 3D).

### 5.3 Announce còn tiếng Việt cứng (6 occurrence)

| Dòng | Announce VI | Key |
|---:|---|---|
| 319 | `Chế độ Đi bộ. … Đang xem ${code} — ${nameVi}.` | `clinic.announceWalkMode` (pending BATCH2) |
| 321 | `Chế độ Tổng quan.` | `clinic.announceOverviewMode` (pending BATCH2) |
| 330 | ` Từ ${originLabel} đến ${code} khoảng ${meters} mét, đi bộ khoảng ${minutes} phút.` | `clinic.announceRoute` (pending BATCH2) |
| 331 | `Đã chọn ${code} — ${nameVi}. ${open ? openNow : closed}.` | `clinic.announceSelected` (pending BATCH2; `{status}` = `t("clinic.openNow")`/`t("clinic.closed")`) |
| 413 | `Bắt đầu hành trình ${title}: ${n} bước, tổng khoảng ${meters} mét.` | `clinic.announceJourneyStart` (pending BATCH2) |
| 883 | `Đang xem ${code} — ${nameVi}.` (khi bấm nút "Chọn phòng hiện tại") | **NEW** `clinic.announceViewing` (§3 #8) |

### 5.4 8 nhãn "minh họa": hiện gồm key nào + literal nào

- **1 literal nguồn**: L1198 `… phút (số minh họa)` trong aria-label list row. Sau khi adopt `clinic.waitAria`, chữ này nằm trong giá trị key (EN "illustrative", HI "उदाहरणात्मक").
- **7 keyed site** (đếm occurrence t()):
  | Key | Sites (dòng) | Khan key VI (nguồn) |
  |---|---:|---|
  | `clinic.waitingSim` | 1 (L1008) | `Đang chờ (minh họa)` |
  | `clinic.waitBusyBadge` | 2 (L990, L1210) | `Chờ lâu ~{mins} phút (minh họa)` |
  | `clinic.waitBadge` | 2 (L1183, L1210) | `Chờ ~{mins} phút (minh họa)` |
  | `clinic.waitCardLine` | 1 (L1220) | `~{n} người đang chờ · dự kiến ~{mins} phút (minh họa)` |
  | `clinic.footerNote` | 1 (L1246) | `… Số người chờ trên sơ đồ là số liệu mô phỏng để minh họa; …` |
- Tổng = 1 + 1 + 2 + 2 + 1 + 1 = **8** (khớp v68). Sau khi adopt toàn bộ 48 key, sẽ là **8 keyed / 0 literal**.

## 6. Dữ liệu / địa danh: đề nghị KHÔNG tạo key (20 occurrence theo extractor)

| Dòng | Chuỗi / nguồn | Lý do |
|---:|---|---|
| 599 | `Tất cả`, `Tất cả khu vực`, `Cánh Tây`, `Tòa chính`, `Tòa nhà chính`, `Cấp cứu`, `Cấp cứu và phẫu thuật` (7) | tên khu/tòa campus; BATCH2 §6 đã xếp data |
| 614 | 7 cặp label+srLabel: `Tất cả`/`Tất cả nhóm`, `Khám`/`Khám chuyên khoa`, `Cận lâm sàng`/`Cận lâm sàng`, `Cấp cứu`/`Cấp cứu (nhóm)`, `Dịch vụ`/`Dịch vụ`, `Hành chính`/`Hành chính`, `Đào tạo`/`Đào tạo` (14 literal, extractor dedup còn 10) | tên nhóm chuyên khoa; phần `({n} phòng)` mới là chrome, đã có key `clinic.filterChipAria` |
| 683 | `Cổng → Tiếp đón → BHYT → Chờ → Khám → Cận lâm sàng → Nhà thuốc` | chuỗi tên điểm đến lộ trình |
| 776 | title `Về cổng / bãi cứu thương` | địa danh (BATCH2 §6); nếu chủ dự án muốn dịch thì thành key mới P3, không chặn |
| 1015 | `· Tầng 1` | tên tầng tòa |

Ngoài ra (không phải literal VN trong file này nhưng render ra chữ VN tại runtime, thuộc file ngoài lane):
- `lib/clinic-shared.ts` **408e1857**: `roomStatusText()` trả `Ngưng tiếp nhận`, `Hiện mở cửa · ~{n} đang chờ (minh họa)`, `Đang mở cửa · không có người chờ` (dùng ở L988, L1183, L1198); `LIST_SORTS` label `Liên quan nhất`, `Mã phòng A-Z`, `Chờ ít nhất trước`, `Chờ lâu nhất trước`, `Đông người chờ nhất` (dùng ở L1167). Lane 3D không được sửa; báo để coordinator/lane sở hữu quyết định key riêng.
- `lib/clinic2d-data.ts`: `ZONE_LABELS`, `CATEGORY_LABELS`, `step.role`, `step.note`, `journey.title/description`, `originLabel`, `reasons` (dữ liệu, giữ nguyên theo BATCH2 §6).
- `app/clinic-2d/clinic3d/` (trong ownership nhưng ngoài scope file v69): `ClinicSceneR3F.tsx:513` announce `Lớp splat 3D không tải được: …` (chữ VN người dùng nghe được khi Spark lỗi, P3, cần key nếu muốn i18n); `cameraRig.tsx:115,119` `console.warn` chữ VN (không phải UI). Chưa đưa vào 48 key ở trên.

## 7. Kiểm chứng (read-only)

| Kiểm | Lệnh | Kết quả |
|---|---|---|
| Census script (AST + phân loại data/chrome + đối chiếu dict/BATCH2 + parity placeholder 12 key mới) | `node HANDOFF_SWARM_RESET_2026-12-16/v69_census_3d.mjs` | **EXIT 0, 19/19 PASS, FAIL=0** (`AST=87`, `data=20`, `chrome=67 +Sau`, `pending36=36`, `new12=12`, `total=48`, `P1=5`) |
| Control âm | copy tạm đổi `rows.length === 87` → `86` | **FAIL=1** (bắt đúng), file tạm đã xoá |
| `tsc --noEmit` TOÀN project | `frontend/node_modules/.bin/tsc --noEmit` | **EXIT 0, 0 dòng** |
| `eslint` 10 file lane 3D (Clinic3DClient + 9 file `clinic3d/*`) | `frontend/node_modules/.bin/eslint …` | **EXIT 0, 0 dòng** |
| Hash `Clinic3DClient.tsx` | `sha256sum` | **0b8ad7e71c158462…** (không đổi) |
| Hash `lib/i18n.tsx` / `lib/clinic-shared.ts` / `Clinic2DClient.tsx` | `sha256sum` | 83cd58c7 / 408e1857 / d5fb163d (không đổi) |
| File source/dict bị ghi | - | **0**; chỉ thêm `CLINIC_KEYS_BATCH3_3D.md` + script `v69_census_3d.mjs` |
| `.next/lock` | không đụng | - |
| Browser/GPU | không chạy | chỉ verify tĩnh (AST + tsc + eslint) |

## 8. Đề nghị cho lane A11Y (đợt 3)

- Thêm **48 key** `clinic.*`: 36 key P3 đã có trong `CLINIC_KEYS_BATCH2.md` §4 (không đổi tên) + 12 key mới §3. Parity 609 → **657**.
- Thứ tự ưu tiên: **P1 (5 key mới)**: `headerMetaShort`, `pickerNext`, `nearestItemDistance`, `routeSummary`, `viewingBadge`; sau đó P2 `waitPanelLineBusy`; P3 còn lại (42).
- Nếu muốn giảm fragment: gộp `waitAria` + 2 suffix thành 2 template trọn câu (`waitAriaWaiting`, `waitAriaNoQueue`), report này không chốt thay lane A11Y; mọi tên khác giữ như đề xuất để bước adopt 3D chạy tự động.
- `clinic.shortWait` và `clinic.longWait`: không dùng ở 3D; quyết định giữ/xoá thuộc lane A11Y/2D.
- Sau khi key lên dict, 3D chỉ cần thay literal tại đúng 45 dòng (bảng §2/§3), truyền đúng biểu thức placeholder đã ghi, và chạy lại `v69_census_3d.mjs` sao cho chrome occurrence → 0 (trừ data 20 + `Sau` nếu chưa thay).
