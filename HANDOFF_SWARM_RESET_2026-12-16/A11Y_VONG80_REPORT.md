# A11Y vòng 80 — namespace `clinic.*` cho trang 3D đang route

Ngày: 2026-12-18 (+07) · Lane: UX-A11Y (chủ i18n) · Repo: `frontend/`
Chế độ: static + transpiled execution. **KHÔNG browser, KHÔNG `next build`**, không claim runtime.

## 0. Kết quả trong một khối

| Hạng mục | Trước | Sau |
|---|---|---|
| `lib/i18n.tsx` sha256 | `285c2e02…` | **`31f95585…`** |
| Parity EN / HI | 310 / 310 | **330 / 330** |
| `clinic.*` keys | 0 | **20 / 20 (EN+HI)** |
| enOnly / hiOnly / dup | 0 / 0 / 0 | **0 / 0 / 0** |
| Placeholder keys / call sites | 15 / 21 | **15 / 21 (không đổi)** |
| String matrix | 310×4 = 1240, 0 vi phạm | **330×4 = 1320, 0 vi phạm** |
| Regression assertions | 19 | **24, EXIT 0** |
| `tsc --noEmit` toàn project | 0 | **EXIT 0, 0 dòng** |
| `eslint` 2 file owned | 0 | **EXIT 0, 0 dòng** |
| `LanguageSwitcher.tsx` / `SkipLink.tsx` | `74ee70dc` / `f3dc44cb` | **không đổi** |
| `Clinic3DClient.tsx` | `861d9499` | **không đổi** (lane 3D adopt đợt sau) |

## 1. BƯỚC 1 — trích chuỗi tiếng Việt cứng (đo, không suy đoán)

Công cụ: `a11y_v80_extract.mjs` — parse bằng TypeScript AST (5.9.3), nên **comment bị loại theo cấu trúc**;
decode `\uXXXX`; phủ `JsxText`, `aria-label`, `title`, `placeholder`, string literal, template chunk,
`announce(...)`. Snapshot: `Clinic3DClient.tsx` **`861d94996c27…`**, 87 773 bytes, 1 225 dòng.

**Đo được: 226 occurrence / 198 giá trị unique / 63 JSX text unique chứa ký tự Việt.**
Danh sách đầy đủ từng dòng: `a11y_v80_inventory.txt`.

> **Đính chính số "20" trong brief/evaluation.** Trên đúng hash `861d9499`, file không có 20 chuỗi mà có
> 226 occurrence. Con số 20 trong `EVALUATION_UI_UX_3D.md §2` là đo sớm/không đầy đủ; lane 3D sau đó đã
> thêm nhiều `aria-label` + `sr-only` tiếng Việt. Vì vậy vòng này chốt **20 key cho 20 chuỗi UI-chrome
> ưu tiên** (đúng phạm vi chủ dự án duyệt), phần còn lại liệt kê ở §1.3 để đợt 2 xử lý, không giấu.

### 1.1. 20 chuỗi DỊCH-ĐƯỢC → 20 key (đã thêm)

| # | Dòng | Chuỗi nguồn (VI) | Key | EN | HI |
|---|---|---|---|---|---|
| 1 | 24, 796 | Đang tải bản đồ 3D… | `clinic.loading3d` | Loading 3D map… | 3D नक्शा लोड हो रहा है… |
| 2 | 516 | Bản đồ phòng khám 3D — Tầng 1 | `clinic.pageTitle` | 3D Clinic Map — Floor 1 | 3D क्लिनिक नक्शा — तल 1 |
| 3 | 526 | Tìm kiếm phòng khám theo tên hoặc mã | `clinic.searchLabel` | Search clinics by name or code | नाम या कोड से क्लिनिक खोजें |
| 4 | 536 | Tìm phòng… tim mach, P205, ER | `clinic.searchPlaceholder` | Search rooms… cardiology, P205, ER | कक्ष खोजें… कार्डियोलॉजी, P205, ER |
| 5 | 543 | Xóa từ khóa tìm kiếm | `clinic.clearSearch` | Clear search keywords | खोज शब्द साफ़ करें |
| 6 | 555, 556 | Xóa toàn bộ tìm kiếm và bộ lọc | `clinic.clearFilters` | Clear all search and filters | सभी खोज और फ़िल्टर साफ़ करें |
| 7 | 567 | Lọc theo khu vực | `clinic.filterZone` | Filter by zone | क्षेत्र के अनुसार फ़िल्टर करें |
| 8 | 582 | Lọc theo nhóm chuyên khoa | `clinic.filterCategory` | Filter by specialty group | विशेषज्ञता समूह के अनुसार फ़िल्टर करें |
| 9 | 597 | Lọc trạng thái mở cửa | `clinic.filterOpen` | Filter by open status | खुलने की स्थिति के अनुसार फ़िल्टर करें |
| 10 | 601, 602 | Chỉ hiện phòng đang mở cửa | `clinic.onlyOpen` | Show only open rooms | केवल खुले कक्ष दिखाएँ |
| 11 | 704 | Tổng quan | `clinic.modeOverview` | Overview | अवलोकन |
| 12 | 713 | Đi bộ | `clinic.modeWalk` | Walk | पैदल |
| 13 | 970 | Phụ trách | `clinic.detailDoctor` | In charge | प्रभारी |
| 14 | 974 | Giờ khám | `clinic.detailHours` | OPD hours | OPD समय |
| 15 | 975 | Ngoài giờ tiếp nhận | `clinic.detailOffHours` | Outside OPD hours | OPD समय के बाहर |
| 16 | 984 | Vị trí | `clinic.detailLocation` | Location | स्थान |
| 17 | 997 | Dịch vụ tại phòng | `clinic.detailServices` | Room services | कक्ष की सेवाएँ |
| 18 | 1128 | Sắp xếp | `clinic.listSort` | Sort | क्रमबद्ध करें |
| 19 | 1206 | Xem tất cả phòng | `clinic.showAllRooms` | View all rooms | सभी कक्ष देखें |
| 20 | 1142 | Không có phòng khớp | `clinic.listEmpty` | No matching rooms | कोई मिलता कक्ष नहीं |

Quy tắc chọn (nói trước, để không tranh luận): ưu tiên **chrome nhìn thấy/AT thấy ở màn hình mặc định**
(header, search, filter, chế độ xem, nhãn chi tiết, list header), **không placeholder** (để gate 15/21
không đổi), gồm đủ 4 ví dụ owner nêu (`Xem tất cả phòng`, `Phụ trách`, `Giờ khám`, `Đang tải bản đồ 3D…`).

### 1.2. KHÔNG-DỊCH — giữ nguyên tiếng Việt (tên riêng / khoa / phòng / toà / mã)

| Dòng | Chuỗi | Lý do |
|---|---|---|
| 569 | Tất cả, Cánh Tây, Tòa chính, Cấp cứu (mảng nhãn khu vực) | tên khu/toà trong campus; chờ quyết định owner |
| 584 | Khám, Cận lâm sàng, Cấp cứu, Dịch vụ, Hành chính, Đào tạo | tên nhóm chuyên khoa/khoa |
| 653 | Cổng → Tiếp đón → BHYT → Chờ → Khám → Cận lâm sàng → Nhà thuốc | lộ trình chuẩn, tên điểm đến |
| 746 | Về cổng / bãi cứu thương | địa danh (tương ứng `BÃI XE CỨU THƯƠNG` ở `scenery.tsx:515`) |
| 668, 824, 845, 941, 1035, 1158 | template chèn `CLINIC_ROOMS[].nameVi`/`code`/`ZONE_LABELS` | dữ liệu phòng/khoa, không dịch |

Lưu ý: `Clinic3DClient` không chứa `BÃI XE CỨU THƯƠNG` (literal đó ở `clinic3d/scenery.tsx`), nên ví dụ
trong brief không nằm trong file đích — đã kiểm bằng grep.

### 1.3. DỊCH-ĐƯỢC nhưng HOÃN sang đợt 2 (không thêm key vòng này)

Đủ 226 dòng trong `a11y_v80_inventory.txt`. Nhóm chính:

| Nhóm | Dòng tiêu biểu | Ghi chú |
|---|---|---|
| Banner lỗi/khôi phục 3D | 788, 792, 24, 796 | 3 chuỗi dài; cần key + placeholder-free |
| Prose sr-only dài (bàn phím, mô tả cảnh) | 757, 762, 803, 804, 861, 1216 | 6 câu rất dài; dịch HI cần hiệu đính |
| Picker bàn phím | 814, 820, 825, 835, 846, 855, 858, 869-882, 898 | 11 nhãn + title |
| Điều khiển bản đồ/zoom/fullscreen | 610, 614-640, 684-696, 724-748 | nhiều title trạng thái (`Đã phóng to tối đa`…) |
| Hành trình | 650-668, 1007-1024, 1031-1038, 1048-1052 | gồm `Bước`, `Trước:`, `Tiếp:`, `Bước cuối` |
| Chi tiết phòng | 960, 978-985, 992, 1008, 1067-1072, 1080-1090 | gồm `Chờ lâu ~`, `Đang chờ (minh họa)`, `Đăng ký khám` |
| Danh sách phòng | 1112, 1121, 1142-1153, 1180-1181, 1206 | sort labels, `(minh họa)` |
| Header meta dạng câu | 518, 521 | cần template `{rooms}`/`{open}` → đụng gate placeholder, để đợt 2 |
| Nhãn option khu vực/nhóm | 569, 584 | xem §1.2 |

## 2. BƯỚC 2 — key đã thêm (chỉ `lib/i18n.tsx`, không sửa `Clinic3DClient`)

Chèn 1 block `clinic.*` vào **cuối** dict `en` và **cuối** dict `hi` (trước `language.label`), 20 key
mỗi bên. **Không key nào chứa `{placeholder}`** → gate 15 key/21 call site giữ nguyên.
EN không còn ký tự Việt; HI dùng Devanagari thật (đã assert tự động).

## 3. BƯỚC 3 — verify (lệnh, exit, thời gian thật)

```
node --check a11y_v80_regress.mjs                     PASS
node ../HANDOFF.../a11y_v80_regress.mjs               EXIT 0, failures=0, 24 assertion, 1.31s
node /tmp/v80_matrix_control.mjs                      EXIT 0; REAL 80 call 0 vi phạm,
                                                      CONTROL (1 EN rỗng + 1 HI rỗng) 4 vi phạm
./node_modules/.bin/tsc --noEmit                      EXIT 0, 0 dòng, 63s (toàn project)
@/node_modules/.bin/eslint: exit 127 (môi trường, shebang), dùng node trực tiếp
node node_modules/eslint/bin/eslint.js lib/i18n.tsx components/LanguageSwitcher.tsx
                                                      EXIT 0, 0 dòng, 83.13s
sha256sum 3 file owned + Clinic3DClient               31f95585 / 74ee70dc / f3dc44cb / 861d9499
```

Chi tiết 24 assertion: parity 330/330; dup 0; enOnly/hiOnly 0; placeholder parity 0; placeholder
15 key/21 site MISSING=EXTRA=0; 12 hostile key trả key thô; vars 7/7; P1 7 giá trị + throw; listener
2/0/1/2/0; setLocale A1–A4; 404 3 `t()`/0 cứng; 2×2 replica; `a11y.skipToContent`; clinic 20/20;
clinic EN/HI khác nhau, EN không có ký tự Việt, HI có Devanagari; clinic 0 placeholder; mapping
spot-check 3/3; thuật ngữ huỷ token; matrix **330×2×2 = 1320 call, 0 vi phạm**; switcher (a)–(d).

**Control âm chứng minh matrix không tautology:** làm rỗng 1 value EN và 1 value HI trong bản sao →
predicate bắt 4 vi phạm; bản thật 0.

## 4. Bàn giao cho lane 3D (đợt 2)

Adopt đúng 20 key ở §1.1; giữ nguyên literal cho §1.2. Các chuỗi §1.3 cần thêm key trước khi adopt —
đề nghị coordinator cấp thêm 1 vòng `clinic.*` mở rộng (ước lượng +45 key) hoặc chấp nhận EN/HI vẫn
thấy tiếng Việt ở các nhánh đó.

Rủi ro đã biết: (1) `clinic.pageTitle` dịch "Tầng 1" thành "Floor 1"/"तल 1" nhưng số tầng là dữ liệu
campus thật — nếu toà nhà đổi tầng, sửa 2 value; (2) nhãn khu vực (`Cánh Tây`…) chưa dịch nên trang sẽ
là bản dịch một phần — đúng phạm vi được duyệt, không phải defect mới; (3) không có browser nên chưa
chứng minh layout tiếng Hindi dài hơn không tràn — cần đo runtime khi có browser.
