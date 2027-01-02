# 3D lane vòng64 — hoàn tất adopt `clinic.*` (việc worker chết), verify, gate, mapping + đề xuất

Session: scene-3d · 2026-12-18 17:29 → 17:55 +07 · repo `frontend/`
Chế độ: static + transpiled execution. **KHÔNG browser, KHÔNG GPU runtime**, không `next build`,
`.next/lock` absent. Không sửa file lane khác; **0 file source bị ghi** trong vòng này.

## 0. Trạng thái nhận bàn giao (đo thật)

| File | sha256 (16) | Ghi chú |
|---|---|---|
| `app/clinic-2d/Clinic3DClient.tsx` | **d9dbe34a30c6a6e1** | 1232 editor lines / 1231 wc-l, 87828 bytes; 23 chỗ `t("clinic.…")`, 20 key; 8 occurrence "minh họa" còn nguyên |
| `lib/i18n.tsx` | **31f95585** lúc verify → **5db7cf30** cuối vòng | lane A11y thêm key khác song song (parity 330 → 362); 20 key `clinic.*` vẫn đủ EN+HI |
| 7 file `clinic3d/*` owned | 4e6ba0e7 / 9c62c29b / 203c29a3 / 0f59bdfb / 7c6eaa60 / 89b983b6 / 7b69d11d | không đổi trong vòng này |

Worker trước đã áp 20 key (23 call site) đúng mapping A11Y v80 rồi chết trước khi cập nhật baseline
hash/line-count của gate và viết report. Vòng này cập nhật gate lên `d9dbe34a` và chạy lại toàn bộ.

## 1. Bảng 23 call site → key → EN → HI (đọc từ dict THẬT, không hardcode)

Harness `v64b_i18n_verify.js` parse `lib/i18n.tsx` + `Clinic3DClient.tsx` bằng TypeScript AST,
transpile và **thực thi** `en`, `hi`, `resolveTemplate`, `translate` trong sandbox. Không chuỗi nào
được gõ lại bằng tay. Kết quả: `V64B_I18N_VERIFY_PASS=10 FAIL=0`, `CALL_SITES=23 UNIQUE_KEYS=20`
(log `$JCODE_SCRATCH_DIR/v64b-i18n-verify-final.log`).

| # | Dòng | Ngữ cảnh | Chuỗi VN gốc | Key | EN | HI |
|---:|---:|---|---|---|---|---|
| 1 | 25 | text (SceneLoading) | Đang tải bản đồ 3D… | `clinic.loading3d` | Loading 3D map… | 3D नक्शा लोड हो रहा है… |
| 2 | 523 | h1 text | Bản đồ phòng khám 3D — Tầng 1 | `clinic.pageTitle` | 3D Clinic Map — Floor 1 | 3D क्लिनिक नक्शा — तल 1 |
| 3 | 533 | label sr-only | Tìm kiếm phòng khám theo tên hoặc mã | `clinic.searchLabel` | Search clinics by name or code | नाम या कोड से क्लिनिक खोजें |
| 4 | 543 | placeholder | Tìm phòng… tim mach, P205, ER | `clinic.searchPlaceholder` | Search rooms… cardiology, P205, ER | कक्ष खोजें… कार्डियोलॉजी, P205, ER |
| 5 | 550 | aria-label | Xóa từ khóa tìm kiếm | `clinic.clearSearch` | Clear search keywords | खोज शब्द साफ़ करें |
| 6 | 562 | aria-label | Xóa toàn bộ tìm kiếm và bộ lọc | `clinic.clearFilters` | Clear all search and filters | सभी खोज और फ़िल्टर साफ़ करें |
| 7 | 563 | title | Xóa toàn bộ tìm kiếm và bộ lọc | `clinic.clearFilters` | Clear all search and filters | सभी खोज और फ़िल्टर साफ़ करें |
| 8 | 574 | group aria-label | Lọc theo khu vực | `clinic.filterZone` | Filter by zone | क्षेत्र के अनुसार फ़िल्टर करें |
| 9 | 589 | group aria-label | Lọc theo nhóm chuyên khoa | `clinic.filterCategory` | Filter by specialty group | विशेषज्ञता समूह के अनुसार फ़िल्टर करें |
| 10 | 604 | group aria-label | Lọc trạng thái mở cửa | `clinic.filterOpen` | Filter by open status | खुलने की स्थिति के अनुसार फ़िल्टर करें |
| 11 | 608 | aria-label | Chỉ hiện phòng đang mở cửa | `clinic.onlyOpen` | Show only open rooms | केवल खुले कक्ष दिखाएँ |
| 12 | 609 | title | Chỉ hiện phòng đang mở cửa | `clinic.onlyOpen` | Show only open rooms | केवल खुले कक्ष दिखाएँ |
| 13 | 711 | button text | Tổng quan | `clinic.modeOverview` | Overview | अवलोकन |
| 14 | 720 | button text | Đi bộ | `clinic.modeWalk` | Walk | पैदल |
| 15 | 803 | overlay text | Đang tải bản đồ 3D… | `clinic.loading3d` | Loading 3D map… | 3D नक्शा लोड हो रहा है… |
| 16 | 977 | dt text | Phụ trách | `clinic.detailDoctor` | In charge | प्रभारी |
| 17 | 981 | dt text | Giờ khám | `clinic.detailHours` | OPD hours | OPD समय |
| 18 | 982 | span text | Ngoài giờ tiếp nhận | `clinic.detailOffHours` | Outside OPD hours | OPD समय के बाहर |
| 19 | 991 | dt text | Vị trí | `clinic.detailLocation` | Location | स्थान |
| 20 | 1004 | p text | Dịch vụ tại phòng | `clinic.detailServices` | Room services | कक्ष की सेवाएँ |
| 21 | 1135 | button text | Sắp xếp | `clinic.listSort` | Sort | क्रमबद्ध करें |
| 22 | 1149 | ternary text | Không có phòng khớp | `clinic.listEmpty` | No matching rooms | कोई मिलता कक्ष नहीं |
| 23 | 1213 | button text | Xem tất cả phòng | `clinic.showAllRooms` | View all rooms | सभी कक्ष देखें |

Assertions: V1 23 sites, V2 20 unique keys, V3 key có trong cả 2 dict (non-empty), V4 EN không chứa
dấu tiếng Việt, V5 HI khác EN, V6 `translate("en"/"hi", k) === dict[k]` cho 20/20, V7 mọi site trong
`Clinic3DClient`/`SceneLoading`, V8 đúng 20 key chính thức A11Y v80, V9 đếm occurrence `minh họa` = 8,
V10 không nhãn `minh họa` nào bị bọc trong `t()`.

## 2. Dry-run AST adoption (KHÔNG ghi file)

Script `$JCODE_SCRATCH_DIR/v64b_i18n_adopt_dryrun.js` (read-only, không có `fs.write*`):
- check 20/20 key tồn tại trong `lib/i18n.tsx` (nếu thiếu in BLOCKED, exit 2);
- dựng **synthetic BEFORE** bằng cách đảo 23 site trong bộ nhớ về literal VN gốc;
- chạy transform AST (attr `"..."` → `{t("…")}`, JSX text `{"..."}` → `{t("…")}`, expr `"..."` → `t("…")`);
- in diff 46 dòng đổi; kết quả `sha256(after) = d9dbe34a30c6a6e1`, **byte-identical với file LIVE**;
- `EDITS=23 KEYS_APPLIED=20/20 FILES_WRITTEN=0 READ_ONLY=1`, exit 0.
Log: `$JCODE_SCRATCH_DIR/v64b-adopt-dryrun.log`.

Lưu ý: script dry-run cũ `v64_i18n_adopt_dryrun.js` (15:11) vẫn mang 20 key **đề xuất cũ** khác tên
so với mapping chính thức A11y (ví dụ `clinic.title` thay vì `clinic.pageTitle`), nên không dùng làm
gate; bản `v64b_*` dùng đúng 20 key chính thức.

## 3. Gate sau khi cập nhật baseline (đo trên d9dbe34a)

| Gate | Kết quả | Log |
|---|---|---|
| 43/43 static regression (baseline hash mới + 1232/1231 lines) | **43/43 PASS, EXIT 0** | `v64b-regress-final.log` |
| WebGL context latch + control + wiring | **12 PASS (L1–L5 = 5/5, M1 control, W1–W6), EXIT 0** | `v64b-latch.log` |
| rAF coalescing / unmount cancel | **19/19 PASS, EXIT 0** | `v64b-raf.log` |
| Allocation probes | **12/12 PASS, 0 failures, EXIT 0** | `v64b-alloc.log` |
| Dispose idempotency | **18/18 PASS, EXIT 0** | `v64b-dispose.log` |
| Cross-id 2D↔3D + status labels | **12 checks (X1 48/48 + U1–U3), EXIT 0** | `v64b-crossid.log` |
| Shared adoption equivalence | **8/8 PASS (S4 occurrences=8), EXIT 0** | `v64b-equivalence-final.log` |
| Canvas a11y census | **26/26 PASS, EXIT 0** | `v64b-canvas-final.log` |
| SkipLink + main#main | **13/13 PASS, EXIT 0** | `v64b-skip-final.log` |
| i18n verify (dict thật) + controls | **10/10 PASS, controls 3/3 PASS, EXIT 0** | `v64b-i18n-verify-final.log` |
| `tsc --noEmit` toàn project | **EXIT 0, 0 dòng** | `v64b-tsc.log` |
| eslint 8 file owned | **EXIT 0, 0 dòng** | `v64b-eslint.log` |
| content integrity guard | **OK, FILES=54, STRING_LITERALS=8081, 0 token/mojibake** | `v64b-content.log` |
| `.next/lock` | **absent** | - |

Control âm i18n (cùng predicate, chạy trên bản sao trong bộ nhớ):
- C1: đổi 1 site thành `clinic.detailDoctr` → V3 fail (không có trong dict) + V8 fail (tập key khác)
- C2: đặt EN của `clinic.listEmpty` thành chữ Việt → V4 fail
- C3: đặt HI của `clinic.listSort` bằng EN → V5 fail
=> `CONTROL_PASS=3 CONTROL_FAIL=0`.

### Quan sát đa lane khi chạy cuối vòng
`lib/i18n.tsx` được lane A11y sửa song song trong lúc verify: `31f95585` → `5db7cf30`,
parity đo lại **EN=362 HI=362**, enOnly/hiOnly=0, `clinic.*` vẫn 20/20 cả hai bảng. Vì parity tăng,
`a11y_v80_regress.mjs` (file lane khác) có 2 fail do hardcode 330 và 15 key/21 site placeholder (giờ
17 key/21 site). Không sửa vì không thuộc ownership; đã báo trong report này. Verify của lane 3D
chạy lại trên `5db7cf30` vẫn PASS 10/10.

## 4. 8 nhãn "(minh họa)" còn nguyên

Đếm **occurrence**, không đếm dòng: `grep -o "minh họa" ... | wc -l` = **8**
(trên 7 dòng: 967, 985, 1160, 1175, 1187 x2, 1197, 1225). Không occurrence nào nằm trong `t(...)`.
Đã kiểm sau các thay đổi class contrast của coordinator (`2c2d0724 → 861d9499`) và sau adoption
(`861d9499 → d9dbe34a`); `v61` equivalence S4 cũng assert `occurrences=8`.

## 5. VN literal còn lại: đính chính số "11" + danh sách dữ liệu / đề xuất key

### 5.1 Đo thật (không tái lập được "11")
- Trên `861d9499`, A11Y v80 đo 226 occurrence / 198 unique. Trên `d9dbe34a`, **cùng extractor A11Y
  (`a11y_v80_extract.mjs`)** cho **202 occurrence / 177 unique** (giảm 24 ≈ 23 call site đã bọc +
  1 occurrence do tách `SceneLoading`).
- Census AST riêng của lane (`v64_census_strings.js`): **208 literal node / 169 unique value**.
- Không có metric nào trong hai cách đo cho ra số **11**. Số "20→11" trong §25 vì vậy không kiểm
  chứng được; báo cáo dùng số đo trên và phân loại dưới đây.

### 5.2 Dữ liệu: đề nghị KHÔNG dịch (không đưa vào key)
| Dòng | Chuỗi / nguồn | Loại |
|---|---|---|
| 576 | `Tất cả`, `Tất cả khu vực`, `Cánh Tây`, `Tòa chính`, `Tòa nhà chính`, `Cấp cứu`, `Cấp cứu và phẫu thuật` | nhãn khu/toà trong campus (tên địa điểm) |
| 591 | `Khám`, `Cận lâm sàng`, `Cấp cứu`, `Dịch vụ`, `Hành chính`, `Đào tạo` + sr-label | tên nhóm chuyên khoa |
| 660 | `Cổng → Tiếp đón → BHYT → Chờ → Khám → Cận lâm sàng → Nhà thuốc` | tên điểm đến lộ trình chuẩn |
| 753, 755 | `Về cổng / bãi cứu thương`, `Về cổng` | địa danh |
| 691, 992 | `Tầng 1` | số/tên tầng toà |
| 528, 941, 968, 971, 1037, 1054, 1160, 1213… | `{room.nameVi}`, `{room.nameEn}`, `{room.code}`, `ZONE_LABELS`, `CATEGORY_LABELS`, `step.role`, `step.note`, `journey.title`, `originLabel` | dữ liệu từ `lib/clinic2d-data` (không phải literal trong file này) |
| 576/591 | `P205`, `P404`, `P303`, `ER`, `ICU`, `BHYT`, `OPD`, `W A S D` | mã/khoa viết tắt |

Đề nghị: giữ nguyên các chuỗi trên (khớp bảng loại trừ A11Y v80 §1.2). Riêng nhãn `minh họa`/`số
minh họa` (8 occurrence) là ghi chú mô phỏng gắn với dữ liệu chờ số liệu thật; có thể key hoá sau với
placeholder nếu owner muốn, hiện để nguyên theo quyết định A11Y.

### 5.3 ~15 nhóm chrome còn lại cần key (đợt 2)
| Dòng | Chuỗi (rút gọn) | Ngữ cảnh | Key đề xuất |
|---:|---|---|---|
| 480 | Bỏ qua đến danh sách phòng | skip link nội bộ `<a href="#clinic-room-list">` | `clinic.skipRoomList` |
| 516 | Trang chủ | link header | `clinic.home` |
| 525 | `{n} khoa phòng · {n} đang mở · Bấm vào phòng để xem chi tiết · chọn Tổng quan hoặc Đi bộ để tham quan 3D` | meta header (cần 2 placeholder) | `clinic.headerMeta` |
| 556 | Nhấn / để tìm phòng | title kbd `/` | `clinic.searchShortcutTitle` |
| 575, 590 | Khu vực:, Nhóm: | nhãn filter | `clinic.zoneLabel`, `clinic.categoryLabel` |
| 617 | `Kéo để xoay góc nhìn · Cuộn chuột để phóng to · Phím 1/2 đổi chế độ · Home xem toàn cảnh` và bản walk | hint hiển thị | `clinic.hintOverview`, `clinic.hintWalk` |
| 621-647 | Điều khiển phóng to / Phóng to sơ đồ / Thu nhỏ / toàn màn hình / toàn cảnh | aria-label + title các nút zoom | `clinic.zoomControls`, `clinic.zoomIn`, `clinic.zoomOut`, `clinic.fullscreen*`, `clinic.resetView` |
| 659 | Khám bệnh chuẩn | tiêu đề nav hành trình | `clinic.standardJourneyTitle` |
| 662 | Đi bộ theo hành trình | nút CTA | `clinic.startJourneyWalk` |
| 752-755 | Về điểm xuất phát của lộ trình / Về cổng | nút respawn route | `clinic.resetRouteLabel`, `clinic.resetRouteTitle` |
| 810-811 | Bàn phím: chọn khung bản đồ, … (2 câu dài) | sr-only `clinic3d-kb-help` | `clinic.kbHelpWalk`, `clinic.kbHelpOverview` |
| 821 | Chọn phòng bằng bàn phím | aria-label picker group | `clinic.pickerGroupLabel` |
| 832-889 | Phòng trước / Phòng sau / Bay tới phòng đang xem / Giữ để tiến / Giữ để lùi | nút picker bàn phím | `clinic.prevRoom`, `clinic.nextRoom`, `clinic.flyToRoom`, `clinic.holdForward`, `clinic.holdBack` |
| 905 | Kéo để đi | joystick walk | `clinic.dragToWalk` |
| 954-1004 | Chi tiết phòng và danh sách phòng / Phòng chức năng / Không có người chờ / Đang chờ (minh họa) | panel chi tiết | `clinic.detailPanelLabel`, `clinic.roomFunction`, `clinic.noWaiting`, `clinic.waitingSim` |
| 1015 | Đi tiếp theo hành trình | tiêu đề section | `clinic.journeyNextTitle` |
| 1026, 1031 | Bước đầu tiên / Đây là bước đầu tiên của hành trình / Bước cuối / Đây là bước cuối của hành trình | trạng thái đầu/cuối | `clinic.firstStep`, `clinic.firstStepLabel`, `clinic.lastStep`, `clinic.lastStepLabel` |
| 1042-1055 | Phòng gần nhất / Phòng liên quan / Xem phòng liên quan … | section R3 | `clinic.nearestRooms`, `clinic.relatedRooms`, `clinic.viewRelated` |
| 1087 | Ẩn đường đi / Tìm đường từ bãi xe cứu thương / Tìm đường từ cổng chính | nút route toggle | `clinic.hideRoute`, `clinic.routeFromAmbulance`, `clinic.routeFromGate` |
| 1090 | Hàng chờ OPD | link sang `/opds` | `clinic.opdQueue` |
| 1097 | Sao chép liên kết / Đã sao chép liên kết | copy link | `clinic.copyLink`, `clinic.linkCopied` |
| 1151 | Theo mức liên quan / Theo thứ tự sơ đồ | option sort | `clinic.sortRelevance`, `clinic.sortMapOrder` |
| 1211-1212 | Không có phòng đang mở nào khớp bộ lọc hiện tại. / Không tìm thấy phòng nào. Thử từ khóa khác, ví dụ “tim”, “nhi”, “mắt”. | empty state | `clinic.emptyOpen`, `clinic.emptySearch` |
| 1223-1225 | Ghi chú đi lại: …; Hàng chờ OPD | footer (dài, chứa `<Link>`) | `clinic.footerNote` + `clinic.opdQueue` |
| 290, 292 | Chế độ Đi bộ. Dùng W A S D … / Chế độ Tổng quan. | announce mode (template chèn `selected.code/nameVi`) | `clinic.announceWalkMode`, `clinic.announceOverviewMode` |
| 302, 244, 368 | Đã chọn … / Chỉ phòng đang mở / Không tạo được lộ trình hành trình. | announce/filter/error | `clinic.announceSelected`, `clinic.filterOpenOnly`, `clinic.journeyRouteError` |
| 795, 799 | Không tải được bản đồ 3D… / Đồ họa 3D bị gián đoạn… | banner lỗi/khôi phục | `clinic.webglError`, `clinic.webglRecovering` |

Các chuỗi trên thuộc đợt 2: cần lane A11y thêm key (ước lượng ~45 key, khớp A11Y v80 §4) rồi lane 3D
áp bằng AST transform tương tự `v64b_i18n_adopt_dryrun.js`.

## 6. Hash cuối (để coordinator build)

```
d9dbe34a30c6a6e1  app/clinic-2d/Clinic3DClient.tsx       (adopt 23 site + keep 8 minh họa)
4e6ba0e7f1cb7a9d  app/clinic-2d/clinic3d/ClinicScene.tsx
9c62c29b42eecf64  app/clinic-2d/clinic3d/ClinicSceneR3F.tsx
203c29a31596ada3  app/clinic-2d/clinic3d/scenery.tsx
0f59bdfb9468d324  app/clinic-2d/clinic3d/furniture3d.tsx
7c6eaa60e6c94b08  app/clinic-2d/clinic3d/sparkLayer.tsx
89b983b6870c107b  app/clinic-2d/clinic3d/cameraRig.tsx
7b69d11df66c8679  app/clinic-2d/clinic3d/controls.ts
5db7cf30          lib/i18n.tsx  (lane A11y, parity 362; lúc verify 31f95585 parity 330)
408e1857b4b86a28  lib/clinic-shared.ts (không đổi)
f3dc44cbbcdbedc5  components/SkipLink.tsx (không đổi)
```

## 7. Giới hạn

- Không có browser/GPU: mọi kết luận là static + thực thi reducer/harness bằng mock; không claim
  render tiếng Hindi không tràn, không claim WebGL re-init thật.
- Không `next build` (coordinator sở hữu); `.next/lock` không tồn tại và không bị xoá.
- Đa lane: `lib/i18n.tsx` và `Clinic2DClient.tsx` được lane khác sửa trong vòng này; lane 3D không
  ghi file nào của họ.
- Số "VN literal còn 11" trong HANDOFF §25 không tái lập được; số đo thay thế ở §5.1.
