# SWARM ROUND 34 — VÒNG 125: bản đồ clinic-2d localize tên phòng + lọc vào URL + gợi ý tìm kiếm thật

Ngày: 2026-12-27 · nhánh `tien-feature` · backend FROZEN · HEAD trước vòng `c71a776`.

## 0. Vì sao có vòng này

RSI (repeated systematic inspection) vòng 125 đo 4 góc chưa đo:
1. **Còn bao nhiêu chữ Việt hiển thị ở locale `en`** (đo census text + aria/title có dấu).
2. **Ngân sách nhãn trên sơ đồ** ở `en` (tên phòng tiếng Anh có dài hơn tên Việt không, có tràn ô không).
3. **Filter có vào URL không** (đã đo v124: chỉ `?room=`, filter mất khi reload/Back).
4. **Gợi ý empty-state** (“heart”, “pediatric”, “eye”) có thật ra kết quả không.

## 1. Lane và kết quả BEFORE

| hạng mục | probe | BEFORE |
|---|---|---|
| census chữ Việt (en) | `coord-104/probe_v125_vi_census.py/.out` | `/clinic-2d`: 52 span zone-hours + 47 span tên phòng + 38 span bác sĩ + 1 aria “Steps: Khám có BHYT” (locale hi gốc); `/clinic-2d/classic`: thêm 48 `<title>` tooltip, 0 attr |
| nhãn sơ đồ 13 chữ backdrop | `probe_v125_backdrop_en.py`, `probe_v125_backdrop_alts.py`, `probe_v125_westwing.py`, `probe_v125_parkinglot.py`, `probe_v125_bay2.py` | đo `getComputedTextLength` thật cho từng biến thể EN; chọn biến thể ≤ bề rộng bản Việt: WEST WING 97.28 (VI 214.59), MAIN BUILDING 127.32 (VI 128.75), EMERGENCY & SURGERY 193.13 (=) |
| biển 3D (5 area sign) | `probe_v125_area3d.py/.out` | cell 512×96, font 40px system-ui, ngân sách ≤496px: WEST WING 266.8, MAIN BUILDING 350.8, EMERGENCY · EAST, ★ MAIN GATE · P404, AMBULANCE BAY — tất cả vừa |
| filter vào URL | `probe_v124_state_url.py/.out` | URL chỉ `?room=`; filter không vào URL, reload mất filter |
| gợi ý empty-state | đối chiếu `searchRooms()` trên `catalog_vi.json` + `golden_search.json` (0 mismatch) | en: `heart` 0, `eye` 0, `cancer` 0; `pediatric` 1, `cardiac` 1; hi: `हृदय/बाल/आँख` 48 (lọc được gì) |

## 2. Quyết định phạm vi (user chọn C)

Sửa triệt để **chữ hiển thị** (list rows, detail panel, aria/title, nhãn SVG, nhãn sprite 3D, chip zone/category, header zone), thêm **URL state** và **gợi ý empty-state thật**, KHÔNG đổi key i18n (giữ parity `en` = `hi` = 843).

## 3. Thay đổi nguồn

### 3.1 Module mới `frontend/lib/clinic2d-i18n.ts` (491 dòng, sha16 `754a79b0df823c13`)

- `ROOM_LABEL_EN` — 48 mã phòng → 1–2 dòng nhãn ngắn đã soạn theo ngân sách 14 ký tự/ô.
- `TEXT_EN` — 197 chuỗi catalog (giờ, dịch vụ, mô tả hành trình, ghi chú bước đi…).
- `MAP_COPY_VI` / `MAP_COPY_EN` + kiểu `MapCopy` (13 trường: zoneWest, zoneMain, zoneEast, gate, parking, bay1, bay2, exitWest, exitEast, lift, compass, motorbikeParking, carParking).
- Helper: `isEnLocale`, `mapCopyFor`, `roomNameFor`, `roomNameAltFor`, `roomLabelLinesFor`, `doctorLabelFor` (bỏ `BS. `), `textFor`, `servicesFor`, `zoneLabelFor`, `categoryLabelFor`, `zoneShortFor`, `zoneLongFor`, `categoryShortFor`, `categoryLongFor`, `journeysFor`, `reasonFor`, `routeStepFor`, `routeOriginFor`, `floorLabelFor`, `roomFunctionFor`, `journeyChainFor`.
- Nhánh VI giữ **byte-identical** chuỗi cũ (để gate v96/v97 source vẫn so được chuỗi gốc).

### 3.2 `Clinic2DClient.tsx` (sha16 `84adcc7bf2f45d0a`)

- `const MAP_BACKDROP = (<>…</>)` → **`function mapBackdropFor(copy: MapCopy)`** + `const mapBackdrop = useMemo(() => mapBackdropFor(mapCopyFor(locale)), [locale])`; nhánh VI không đổi từng byte.
- SVG room cell: `rName`, `rLines`, `maxLen`, `lineCount` theo locale; `aria-label` + `<title>` (dạng `CODE: Name (Tên Việt) — Bác sĩ`) theo locale.
- A/B pill, route summary/aria, `routeStepFor` cho từng bước; legend `categoryShortFor`; chip zone/category `zoneShortFor/zoneLongFor/categoryShortFor/categoryLongFor`.
- Detail panel: tên phòng EN, tên phụ `<span lang={en ? "vi" : "en"}>`, zone, category, giờ (`textFor`), tầng, dịch vụ (`servicesFor`), journey prev/next/current, nearest, related (`reasonFor`).
- **URL state**: đọc `?q= ?zone= ?category= ?open=1 ?room=<id>` lúc mount; ghi URL (chip → `pushState`; gõ phím → debounce 220ms `replaceState`) + `popstate` khôi phục cả 4 filter và phòng.

### 3.3 `Clinic3DClient.tsx` (sha16 `4e2a9edc77648d35`)

- Tương tự 2D cho list row, chip, detail, journey chain (`journeyChainFor`), nhãn picker, route summary + steps (trước đây 3D còn để chuỗi Việt cho `route.steps`), tiêu đề journey trong `aria-label`/`announce`.
- URL state cùng hợp đồng với 2D.
- Truyền `locale={locale}` xuống `<ClinicScene>`.

### 3.4 Chuỗi 3D theo locale (5 file, tất cả đường sprite canvas)

- `sceneSpec.ts` (sha16 `fb68b21976e5dab8`): `labelSpecForRoom(room, locale = "vi")` dùng `roomLabelLinesFor`; `BuildSceneInput.locale?`.
- `scenery.tsx` (sha16 `c7a3a3c29dd129f8`): `props.locale`; 5 biển area lấy chuỗi EN khi `locale === "en"`; spec rebuild khi locale đổi (`[sceneLocale]`).
- `ClinicScene.tsx` (`b31ed5ef1e4340a5`) / `ClinicSceneR3F.tsx` (`e50ca8a9ba774e9c`): thêm prop `locale?` và chuyển xuống scene.

### 3.5 `lib/i18n.tsx` (sha16 `14fc3c52aec7c49a`)

- `clinic.emptySearch`: EN `…e.g. “cardiac”, “pediatric”, “emergency”` — HI `…जैसे “cardiac”, “P604”, “ICU”` (từ thật ra kết quả; HI dùng từ tiếng Anh/code phòng vì `searchRooms` không match chữ Devanagari).

Số key i18n **không đổi** (843 mỗi locale).

## 4. Gate + đo AFTER

### 4.1 Gate mới `coord-104/gate_v125_localization.py` — 39 check

| nhóm | nội dung |
|---|---|
| A (en, cả 2 route) | 0 text Việt ngoài 3 ngoại lệ có chủ đích (span `lang=vi`, `<title>` song ngữ, tên nhân viên); 0 attr Việt sau khi bỏ 2 ngoại lệ; **self-test** luôn bật: tiêm 1 chuỗi Việt → census phải thấy |
| B (hi, cả 2 route) | control: cùng census vẫn thấy >40 chuỗi Việt (274 và 401) |
| C (classic, en) | 48 phòng; 127 dòng nhãn đều nằm trong ô; `fs` nhỏ nhất **9.92** ≥ 7.5 |
| D (3D, en vs hi) | canvas `fillText`: 145 text; thấy `Internal`/`Cardiology`, 0 dòng Việt, 48 mã phòng, 5 biển EN; control hi: 92 dòng Việt |
| E (URL, 2D+3D) | gõ → `?q=`, chip → `?zone=`, thu hẹp 2→1; Back về trạng thái trước; reload khôi phục; URL chia sẻ `?q=pediatric&zone=main&category=kham&open=1` mở đúng 1 phòng với 3 chip pressed |
| F (empty-state, cả 2 route, en+hi) | thông báo liệt kê đúng từ, mỗi từ ra ≥1 phòng |

- **AFTER (test build `LPYZBrxAAKEmlgR3iD6xf`)**: **39/39**, exit 0.
- **Negative control** (`NEGCTL=1`): ghi lại 48/96 nhãn Việt vào DOM live → **A FAIL 2 check** (37/39), exit 1 ⇒ census đo đúng trang, không phải hằng số.
- Trên delivery build `Ub3Ds3lKBw1OtQRr6OxKm`: gate v125 chạy lại (xem §6).

### 4.2 Lỗi tự gây ra và đã sửa trong vòng này

| lỗi | phát hiện bởi | sửa |
|---|---|---|
| 4 nhãn EN tụt font < 11px (P105 Gastroenterology 9.9, P403 10.6, P501 10.6, P703 10.6) | `usertest/gate_v88_polish.py` FAIL | rút gọn: P105 `Digestive / Medicine`, P403 `Dental / & Facial`, P501 `Bone & Joint`, P703 `Sterile / Supply` → v88 **8/8** |
| gõ phím nặng thêm 22.51ms trung bình (ngưỡng 20) vì mỗi ký tự `pushState` | `scene2d-97/gate_v97_live.py` FAIL | debounce 220ms + `replaceState` khi gõ, `pushState` chỉ khi đổi chip → avg **15.05ms**, v97 **29/29** |
| 3D còn nhãn nhóm `aria-label` journey tiếng Việt + `route.steps` tiếng Việt | census AFTER lần 1 | `textFor(standardJourney.title, locale)`, `routeOriginFor`, `routeStepFor` ở 3D |
| `<span lang="en">` gán sai ngôn ngữ cho tên Việt phụ | tự rà i18n | `lang={isEnLocale(locale) ? "vi" : "en"}` |

### 4.3 Gate cũ phải sửa vì khóa hành vi cũ (trung thực, không nới)

| gate | vì sao fail | cách sửa |
|---|---|---|
| `scene2d-97/gate_v97_source.py` | đòi literal `const MAP_BACKDROP = (` + `{MAP_BACKDROP}` | nhận cả factory `function mapBackdropFor(copy: MapCopy)` + memo 1 element/locale; vẫn kiểm `{/* ground */}`, `PROP_LIGHTS.map`, kết thúc `</>`, 1 ground rect; thêm check chuỗi VI bay giữ nguyên trong bảng i18n |
| `scene2d-99/gate_v99_source.py` (R2) | như trên | như trên |
| `scene2d-96/gate_v96_source.py` | bay strings đã vào `lib/clinic2d-i18n.ts` | resolve copy từ `MAP_COPY_VI`/`MAP_COPY_EN` trong module; thêm check EN có `AMBULANCE BAY`/`Emergency entry`; check thứ tự vẽ dùng `{copy.bay2}` |
| `scene2d-96/gate_v96_2d.py` | regex chỉ khớp `BÃI XE CỨU THƯƠNG|Lối vào cấp cứu` | thêm `AMBULANCE BAY|Emergency entry` (vế Việt vẫn do source gate kiểm) |
| `ux3d-96/gate_v96_ux3d.py` | selector `button[title="Cánh Tây"]` (giờ là `West Wing` ở en) | selector nhận cả 2 tiêu đề |
| `usertest/gate_v88_polish.py` | `/^THANG/` + SVG text <11px | `/^(THANG|LIFT)/`; phần <11px được xử lý bằng rút gọn nhãn thật (không nới gate) |
| `usertest/gate_r2_features.py` | tên phòng tiếng Việt cứng ở en-US | nhận cả `Nội tổng quát`/`General Internal Medicine`, `Ngoại tổng quát`/`General Surgery` |

### 4.4 Regression 28 gate (build test `LPYZBrxAAKEmlgR3iD6xf`)

`coord-104/regression_v125_run3.log`: **28/28 exit 0** (v101 11/11 · v99_2d 55/55 · v97_2d 29/29 · v96_2d 67/67 · v100/v99/v97/v96_ux3d 15/18/18/23 · v99/v97/v96_scene3d 15/16/18 · v96/v97/v99_source 16/16/17 · v95_ux3d 9 · v91_walk 31 · v92_longwait 6 · v92_shell 10 · v93_scene_perf 6 · v93_shell_perf 4 · verify3d 20 · r2_layout 41 · r2_2d_text 8 · r2_polish 9 · r2_features 34 · audit_batch 97 · clinic_audit 42 · v88_polish 8).
Lưu ý: run3 có 1 lần `v96_ux3d` FAIL “search Clear focus BODY” rồi chạy lại 23/23 và **không tái hiện** ở probe riêng (`_probe_v125_clear.py`: cả 2 route focus về `#clinic-room-search` sau Enter). Chạy lại `gate_v96_ux3d.py` **3 lần liên tiếp: 23/23 · 23/23 · 23/23** ⇒ flake do tranh CPU, không phải lỗi logic.

`coord-102/run_regression.sh` đã thêm dòng `run v125_localization $S/coord-104/gate_v125_localization.py` ⇒ regression từ nay **29 gate**; verify entry mới qua đúng helper `run()` của script: `v125_localization exit=0 SUMMARY 0 failures / 39 | PASS 39`.

### 4.5 tsc / eslint

`./node_modules/.bin/tsc --noEmit -p tsconfig.json` → exit 0 (log `coord-104/tsc_v125.out` 0 dòng).
`./node_modules/.bin/eslint` trên 8 file → 0 error 0 warning (`eslint_v125.out`, `eslint_v125c.out`).

## 5. Điều user hỏi có phải bug không — trả lời thẳng

- **48 phòng / 46 đang mở** (mục B vòng trước): **KHÔNG phải bug**. Đếm lại từ `lib/clinic2d-data.ts`: 48 bản ghi, 46 `open: true`, 2 phòng `open: false` = **P406 Da liễu** và **P506 Khám tiền phẫu & Gây mê**. Số chip zone (6+36+6=48) khớp. Không sửa gì.

## 6. Delivery build + 3 audit

- Delivery build (không env API): **`Ub3Ds3lKBw1OtQRr6OxKm`**, `grep -rl ':8010' .next/static|server` = 0/0 (47 ref còn lại chỉ ở `.next/cache/turbopack` và `.next/dev` sinh từ lúc test).
- `v132_build_audit.cjs` (đã pin BUILD_ID): **46/46 PASS**, exit 0.
- `v130_metadata.cjs`: **83/83 PASS**, exit 0.
- `v131_robots.cjs`: **42/42 PASS**, exit 0.
- Gate v125 trên delivery build `Ub3Ds3lKBw1OtQRr6OxKm`: **39/39 PASS**, exit 0 (`coord-104/gate_v125_delivery.out`).

## 7. File đã đổi (sha16)

```
754a79b0df823c13  frontend/lib/clinic2d-i18n.ts        (NEW)
14fc3c52aec7c49a  frontend/lib/i18n.tsx                (emptySearch en+hi, HI hint từ v121)
84adcc7bf2f45d0a  frontend/app/clinic-2d/Clinic2DClient.tsx
4e2a9edc77648d35  frontend/app/clinic-2d/Clinic3DClient.tsx
fb68b21976e5dab8  frontend/app/clinic-2d/clinic3d/sceneSpec.ts
c7a3a3c29dd129f8  frontend/app/clinic-2d/clinic3d/scenery.tsx
b31ed5ef1e4340a5  frontend/app/clinic-2d/clinic3d/ClinicScene.tsx
e50ca8a9ba774e9c  frontend/app/clinic-2d/clinic3d/ClinicSceneR3F.tsx
```

## 8. Còn lại / chưa làm

- Tên nhân viên (bác sĩ, điều dưỡng, KTV) giữ nguyên tiếng Việt vì là tên riêng — census bỏ qua hợp lệ hoá bởi `v125_staff.json`.
- `<title>` tooltip song ngữ có chủ đích (`EN (VI) — doctor`), không phải sót.
- Máy đo / ngôn ngữ `hi`: khối chữ Latin trong bản `hi` (do người dùng chọn ngôn ngữ Ấn nhưng dữ liệu phòng không dịch) đã có; không mở rộng thêm.
