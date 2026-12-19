# 3D lane vòng74 — KIỂM NHẤT QUÁN KEY 2D↔3D (hậu P1/P2/P3)

Ngày: 2026-12-19 · Lane **SCENE-3D** · Repo `frontend/`
Chỉ sửa **`app/clinic-2d/Clinic3DClient.tsx`**. Không sửa `Clinic2DClient.tsx` (`bcad11a3`), `lib/i18n.tsx` (`9c6deaad`), `lib/clinic-shared.ts`, `components/**`, `app/globals.css`. Không git commit/push, không `next build`, không browser, không claim GPU.

## 0. Kết quả

- Census 2D (`bcad11a3`): 137 call / 118 key; 3D trước: 179 call / 159 key. Sau sửa 3D: **183 call / 163 key** (+4 key mượn từ 2D: `allLabel`×2, `allZones`, `allCategories`, `waitInline`; `waitBadge` vẫn còn 1 site ở chip hàng).
- **Đã sửa 2 cặp lệch do 3D**:
  1. Chip "All / All zones / All groups": 3D hardcode tiếng Việt `Tất cả / Tất cả khu vực / Tất cả nhóm` (`Clinic3DClient.tsx:601,616`) → dùng key 2D `allLabel/allZones/allCategories`.
  2. Dòng tóm tắt phòng đang chọn (wait): 3D dùng `waitBadge` (`:1184`, value có thêm "(illustrative)") → dùng key 2D `waitInline` ("· wait ~{mins} min") giống hệt 2D (`Clinic2DClient.tsx:2262`).
- **Còn lại 5 nhóm lệch** (không do 3D / 2D chưa adopt / đặc thù medium) + 1 nhóm tính năng riêng 3D — liệt kê §3, không sửa.
- Common key 2D∩3D: **99 → 103**; 2D-only **19 → 15**; 3D-only **60** (không đổi, đều là control/announce/feature 3D).
- `Clinic3DClient.tsx` hash `6ad0f97b` → **`f0dca454485334e8`** (1261 wc / 1262 editor dòng, dòng không đổi).

## 1. Hash TRƯỚC / SAU

| File | Trước | Sau |
|---|---|---|
| `app/clinic-2d/Clinic3DClient.tsx` | `6ad0f97bc385a9db` | **`f0dca454485334e8bbf9685196ac94a2a4e8c753ce47ad6d55a3a5538aac483a`** (`f0dca454485334e8`) |
| `app/clinic-2d/Clinic2DClient.tsx` | `bcad11a34c4d13ae` | `bcad11a34c4d13ae` (không đổi) |
| `lib/i18n.tsx` | `9c6deaad97b8dead` | `9c6deaad97b8dead` (không đổi) |
| `lib/clinic-shared.ts` | `66b880e83cf57169` | `66b880e83cf57169` (không đổi) |
| `app/clinic-2d/clinic3d/*` (9 file) | v73 | nguyên vẹn |

## 2. Bảng khái niệm P2/P3 — key 2D ↔ key 3D

### 2.1 Đã sửa (2 cặp)

| Khái niệm | 2D (file:dòng) | 3D TRƯỚC | 3D SAU | Trạng thái |
|---|---|---|---|---|
| Chip lọc "All" (nhãn hiển thị) ×2 | `Clinic2DClient.tsx:1428,1443` `t("clinic.allLabel")` | literal `'\u0054\u1ea5t c\u1ea3'` (`Clinic3DClient.tsx:601,616`) | `Clinic3DClient.tsx:601,616` `t("clinic.allLabel")` | **FIXED**, trùng key + cùng số site (2/2) |
| Chip lọc "All zones" (sr/title) | `Clinic2DClient.tsx:1428` `allZones` | literal `'Tất cả khu vực'` (`:601`) | `:601` `t("clinic.allZones")` | **FIXED**, trùng key 1/1 |
| Chip lọc "All groups" (sr/title) | `Clinic2DClient.tsx:1443` `allCategories` | literal `'Tất cả nhóm'` (`:616`) | `:616` `t("clinic.allCategories")` | **FIXED**, trùng key 1/1 |
| Dòng tóm tắt phòng chọn — chờ | `Clinic2DClient.tsx:2262` `waitInline` (`· wait ~{mins} min`) | `waitBadge` (`· Wait ~{mins} min (illustrative)`) `:1184` | `:1184` `` ` ${t("clinic.waitInline", { mins: selected.waitMins })}` `` | **FIXED**, trùng key 1/1, output giống 2D |

### 2.2 Đã trùng sẵn (không sửa)

| Khái niệm | 2D key (dòng) | 3D key (dòng) | Trùng? |
|---|---|---|---|
| Busy badge chi tiết | `waitBusyBadge` 2058 | `waitBusyBadge` 991 (chi tiết), 1219 (chip row) | ✅ (3D thêm chip row) |
| Wait panel dòng thường | `waitPanelLine` 2078 | `waitPanelLine` 1012 (khi <20') | ✅ |
| Wait card dòng list | `waitCardLine` 2298 | `waitCardLine` 1229 | ✅ |
| No queue | `noQueue` 2299 | `noQueue` 1230 | ✅ |
| No one waiting | `noWaitingPerson` 2079 | `noWaitingPerson` 1012 | ✅ |
| Waiting (illustrative) | `waitingSim` 2076 | `waitingSim` 1009 | ✅ |
| Room aria busy/wait/noqueue | `roomAriaBusy/Wait/NoQueue` 1921-1923 | 1198-1200 | ✅ (3 site mỗi bên) |
| Sort label/sort status | `listSort` 2237, `listEmpty` 2251, `sortStatus` 2254, `sortRelevance`/`sortMapOrder` 2253 | `listSort` 1159, `listEmpty` 1173, `sortStatus` 1176, `sortRelevance`/`sortMapOrder` 1175 | ✅ |
| Sort option labels | `sortLabel(opt.value, t)` 2245 | `sortLabel(opt.value, t)` 1171 | ✅ (qua shared, giống hệt) |
| Header meta ngắn | `headerMetaShort` 1380 | `headerMetaShort` 553 | ✅ |
| Results count | `resultsCount` 1471 | `resultsCount` 644 | ✅ |
| Fullscreen (enter/exit/title) | 1491, 1492, 1516, 1517 | 664, 665, 722, 723 | ✅ |
| Zoom (in/out/atMin/atMax/controls/title) | 1473, 1477, 1484 | 646, 650, 657 | ✅ |
| Legend | `legendTitle` 2024 | `legendTitle` 957 | ✅ |
| Hint touch ngắn | `hintTouchShort` 1468 | `hintTouchShort` 641 | ✅ |
| Filter group/query/open-only/SR | `filterZone/Category/Open`, `filterQuery`, `filterNoneTitle`, `onlyOpen`, `openOnlySr`, `filterOptionSr`, `zoneLabel`, `categoryLabel` | cùng key (599-637, 272-275) | ✅ |
| Detail panel/doctor/hours/location/services | `detailPanelLabel` 2045, `detailDoctor` 2068, `detailHours` 2072, `detailLocation` 2082, `detailServices` 2102 | 978, 1001, 1005, 1015, 1028 | ✅ |
| Journey khối phòng | `journeySectionAria`, `journeyProgress`, `journeyPrev/NextAria`, `journeyPrev/NextLabel`, `journeyPrev/NextTitle`, `journeyFirst/LastStep*` | 1038-1055 | ✅ |
| Nearest/related rooms | `nearestRooms*`, `relatedRooms*`, `viewNearestAria`, `walkDistance`, `viewRelatedAria` | 1061-1083 | ✅ |
| Route summary/steps/from | `routeSummary`, `routeStepsAria`, `routeFromGate/Ambulance`, `hideRoute`, `showRoute`? | 1111, 1129, 1131 | ✅ |
| Actions | `registerTitle/Now`, `bookAhead*`, `opdQueue`, `copyLink*`, `linkCopied` | 1098-1121 | ✅ |
| Phòng đóng | `2dClosedNotice` 2097 | `2dClosedNotice` 1023 | ✅ (dùng chung key 2d) |
| Search/empty/showAll | `clearSearch`, `clearFilters`, `searchLabel`, `searchPlaceholder`, `searchShortcutTitle`, `emptyOpen`, `emptySearch`, `showAllRooms`, `viewAll`, `listCount`, `skipRoomList`, `home`, `closed`, `openNow`, `queueBusy`, `viewing`, `pointsAria`, `footerNote` | cùng key | ✅ |

## 3. Các cặp CÒN LỆCH (không sửa ở 3D — ghi rõ lý do)

| # | Khái niệm | 2D | 3D | Đánh giá |
|---|---|---|---|---|
| 1 | Active filter summary (zone/category) | `Clinic2DClient.tsx:1027-1028`: `${t("clinic.zoneLabel")} ${ZONE_LABELS[zone]}` / `${t("clinic.categoryLabel")} ${CATEGORY_LABELS[category]}` | `Clinic3DClient.tsx:273-274`: `filterZoneActive` / `filterCategoryActive` | **Cùng output** EN `"Zone: Cánh Tây"/"Group: Khám"` và HI `"क्षेत्र: Cánh Tây"/"समूह: Khám"` (đã chứng minh bằng dict thật). 3D dùng template chuyên dụng; nếu đổi 3D sang ghép key 2D thì `filterZoneActive/filterCategoryActive` thành dead key. Giữ 3D; đề xuất lane 2D adopt `filter*Active` sau. |
| 2 | Dòng wait panel khi quầy busy (≥20') | chỉ `waitPanelLine` 2078 | `waitPanelLineBusy` 1011 (≥20'), `waitPanelLine` 1012 | 3D có nhánh busy (đã duyệt v71 P2); 2D chưa adopt. Giữ 3D (2D lag). |
| 3 | Luồng phòng không nhận đăng ký online | `2dBookingNotice` 2090, `2dNoOnline` 2176, `2dReceptionTitle` 2176, `2dReceptionNote` 2177 (+ `canRegisterOnline`) | 3D không có luồng này: phòng mở luôn link `/register` (`:1092-1096`) | Khác biệt tính năng (3D chưa có reception redirect flow), không phải lệch key/chuỗi. Không sửa UI 3D vòng này; báo coordinator. |
| 4 | Nhãn compact trên bản đồ SVG 2D | `2dBadgeOpenShort`/`2dBadgeClosedShort`/`2dWaitShort`/`2dWaitingInline` 1973-1975, `longWait` 1948 | 3D không có SVG map (dùng `openNow`/`closed`/`waitBadge`/`waitBusyBadge` chip) | Đặc thù medium; giữ nguyên. |
| 5 | Nhãn phụ thuộc chiều/hiển thị | `headerMeta2d` 1377, `pageTitle2d` 1375, `map2dLabel` 1510, `map2dDesc` 1535, `hint2d` 1469, `kbHelp2d` 1511 | `headerMeta3d` 550, `pageTitle` 548, `map3dLabel` 717, `sceneDesc3d` 795, `hintOverview/hintWalk` 642, `kbHelpWalk/kbHelpOverview` 835 | Value 2D nhắc "2D"/tap-kéo 2D, value 3D nhắc "3D"/WASD/rotate/picker → **cố ý khác**, giữ 3D. |
| 6 | Control/announce/picker/journey-bar 3D | không có | `picker*` (15), `mode*`/`modeAria*`/`viewportAria`, `orbitLeft/Right`, `turnLeft/Right*`, `holdForward/Back`, `dragToWalk`, `resetRoute*`, `walkTitle`, `loading3d`, `webglError/Recovering`, 6 `announce*`, `journeyNavAria/journeyCta/journeyTitle/journeyStepsAria/journeyStepAria/journeyRouteError`, `walkTitle` | Tính năng riêng 3D (bàn phím/chuột/announce/standard journey bar) — 2D không có khái niệm tương ứng. |

## 4. Chứng minh

`v74_consistency_audit.cjs` (đọc dict THẬT EN+HI): **22/22 PASS, FAIL=0** (`v74-consistency.log`)
- `H1/H2` hash mới + 2D untouched; `A_*` 4 key chip trùng 2D/3D cùng số site; `A_literal` 0 literal `Tất cả` trong 3D; `A_arr` 2 mảng filter dùng key; `B_*` `waitInline` 1/1 và pattern cũ `waitBadge` ở summary đã bỏ, `waitBadge` còn đúng 1 chip row; `D1` mọi key dùng ở cả 2 file có EN+HI.
- `F_*` `filterZoneActive/filterCategoryActive` render EN/HI **bằng đúng** cách 2D ghép `zoneLabel/categoryLabel`; `R_*` ghi nhận 2D-only set đúng 15 key (dimension/SVG/booking), không còn key generic; `C1/C2` control âm (chèn lại literal `Tất cả` / bỏ call `allZones`) bị bắt.
- Log: `NEW_ADOPTED_KEYS=4`, `COMMON_KEYS_BEFORE=99 COMMON_KEYS_AFTER=103`, `MISMATCH_FIXED_PAIRS=2`, `MISMATCH_REMAINING_GROUPS=5`.

### Gate (tất cả EXIT 0)

| Suite | Kết quả |
|---|---|
| 43/43 regression (`v71_regress_3d.js`, hash pin cập nhật `f0dca454…`) | **43/43 PASS** |
| Context loss/restore latch (`v70_context_handlers.js`) | **FAIL=0** |
| rAF coalescing (`v62_raf-harness.mjs`) | **PASS** |
| Allocation probes (`v62_alloc_audit_AFTER.js`) | **FAILURES=0** |
| Dispose idempotency (`v62_dispose_audit.js`) | **FAIL=0** |
| Cross-id 2D↔3D (`v71_crossid.js`) | **FAIL=0** (S5 cập nhật `waitBadge`→`waitInline` cho summary) |
| Shared equivalence (`v71_shared_equivalence.js`) | **FAIL=0** (S4 8→7 điểm illustrative do summary chuyển `waitInline`; illustrative vẫn còn qua `roomStatusText` `simulationNote:true`) |
| Canvas a11y census (`v71_canvas_a11y.js`) | **26/26 PASS** |
| SkipLink + main (`v63_skip_main.js`) | **FAIL=0** |
| Palette EXACT-only (`v69_palette_proof.mjs`) | **34/34 PASS** |
| `f`/Esc fullscreen (`v71_f_fullscreen_harness.js`) | **9/9 PASS** |
| Export audit (`v73_final_audit.cjs`; hash/count cập nhật 183/163) | **16/16 PASS** |
| Consistency audit (`v74_consistency_audit.cjs`) | **22/22 PASS** |
| `tsc --noEmit` toàn project | **EXIT 0, 0 dòng** |
| `eslint` 10 file lane 3D | **EXIT 0, 0 dòng** |

Ghi chú: `v71_i18n_verify.js` vẫn 26/27 (V14c assert 4 dead key cũ còn trong dict) vì lane i18n đã xoá chúng — đã khai báo từ v73, không phải regression vòng này.

## 5. Chờ coordinator quyết

- Không còn lệch key nào do phía 3D (2 cặp đã sửa).
- Nếu muốn 2D hết lệch theo nhóm #1/#2: giao lane 2D adopt `filterZoneActive/filterCategoryActive` (hoặc giữ nguyên vì output bằng nhau) và `waitPanelLineBusy`; nhóm #3 (booking/reception flow) cần quyết định tính năng của 3D nếu muốn.
