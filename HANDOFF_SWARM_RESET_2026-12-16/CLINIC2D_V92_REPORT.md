# CLINIC2D V92 — VERIFY INHERIT (verify-only, không sửa source/dict)

Ngày: 2026-12-18 · Lane: CLINIC2D · Repo: `frontend/` · Không browser, không `next build`.
Phạm vi: chỉ đọc source/dict; chỉ tạo/sửa harness trong `HANDOFF_SWARM_RESET_2026-12-16/`.

## 0. Hash (không đổi sau vòng này)

| File | Hash 16 | Ghi chú |
|---|---|---|
| `app/clinic-2d/Clinic2DClient.tsx` | **bcad11a3** | đúng như bàn giao; 137 site / 118 key |
| `app/clinic-2d/classic/page.tsx` | 63143fbf | không đổi |
| `lib/clinic2d-data.ts` | 7a8b8f75 | không đổi |
| `lib/i18n.tsx` (lane khác) | **bdbcb934** | parity EN=HI=674; `clinic.*` 190 |
| `lib/clinic-shared.ts` (lane khác) | **66b880e8** | `roomStatusText({t?})`, `LIST_SORTS[].labelKey` |
| `clinic3d/scenery.tsx` / `furniture3d.tsx` / `furnitureSpec.ts` / `sceneSpec.ts` | 203c29a3 / 0f59bdfb / 0ebb2d2d / dc7907bc | không đổi |
| `app/clinic-2d/Clinic3DClient.tsx` (lane 3D) | 6ad0f97b | lane 3D đã adopt batch3 (không phải lane này) |

Không tạo/sửa file source nào. Không đụng `lib/i18n.tsx`, `lib/clinic-shared.ts`, `Clinic3DClient.tsx`.

## 1. Đo TRƯỚC/SAU (kế thừa v89 → v92)

| Hạng mục | v89 (d5fb163d) | v92 hiện tại (bcad11a3) | Delta |
|---|---:|---:|---:|
| `t("clinic.*")` call sites | 105 | **137** | +32 |
| Distinct `clinic.*` keys trong 2D | 91 | **118** | +27 |
| Dict parity EN/HI | 587 | **674 / 674** | +87 (v93/v94 thêm 65, lane khác) |
| `clinic.*` keys trong dict | 125 | **190** | +65 |
| Chrome literal VI trong 2D (theo census v90) | 39 occ | **0** | −39 |
| Data/địa danh literal VI | 25 concept | **30 AST record** (= 25 concept; trùng cặp label/srLabel) | 0 |
| Marker "minh họa" (BN-2) | 8 | **8** | 0 |

27 key batch3 2D đã áp (P1 6 + P2 3 + P3 18): `headerMetaShort` (dedup từ `headerMeta2dShort` per A11Y v93), `2dWaitingInline`, `walkDistance`, `routeSummary`, `viewing`, `allLabel`, `allZones`, `allCategories`, `waitInline`, `filterQuery`, `openOnlySr`, `kbHelp2d`, `map2dDesc`, `pointsAria`, `journeySectionAria`, `journeyProgress`, `journeyPrevAria`, `journeyNextAria`, `nearestRoomsAria`, `relatedRoomsAria`, `viewRelatedAria`, `routeStepsAria`, `roomAriaBusy`, `roomAriaWait`, `roomAriaNoQueue`, `filterOptionSr`, `viewNearestAria`.

## 2. Chứng minh (a) roomStatusText

| Kiểm | Kết quả |
|---|---|
| Số call site `roomStatusText(` trong 2D | **2** (dòng 2056, 2262) |
| Cả 2 truyền `simulationNote: true` + `t` | PASS (`roomStatusText(selected, { simulationNote: true, t })`) |
| `lib/clinic-shared.ts` khai báo `simulationNote?: boolean` + `t?: ClinicTranslator`, chọn key `statusOpenWaitingSim`/`statusOpenWaiting` | PASS |
| Không truyền `t` → 48/48 chuỗi VI cũ y nguyên (identity, simNote true + false) | **PASS 48/48 (0 lệch)** |
| Truyền `t` → 48/48 = dict **EN** thật (đã thay `{n}`) | **PASS 48/48** |
| Truyền `t` → 48/48 = dict **HI** thật | **PASS 48/48** |
| `simulationNote: false` + `t` → 48/48 EN (`statusOpenWaiting`) | **PASS 48/48** |

## 3. Chứng minh (b) sortLabel / labelKey

| Kiểm | Kết quả |
|---|---|
| Call site `sortLabel(..., t)` trong 2D | **2** (dòng 2246 `<option>`, 2254 `clinic.sortStatus`) — đều truyền `t` |
| Chỗ thứ 3: `sortLabel` trong shared dùng `t(entry.labelKey)` | PASS |
| `LIST_SORTS` 5/5 có `labelKey` đúng key `sortOption*`, tồn tại EN+HI | PASS |
| Không truyền `t` → 5/5 nhãn VI cũ (Liên quan nhất, Mã phòng A-Z, …) | **PASS 5/5** |
| Truyền `t` → 5/5 = dict EN thật | **PASS 5/5** |
| Truyền `t` → 5/5 = dict HI thật | **PASS 5/5** |

## 4. Chứng minh (c) 46 P3 unique + (d) không key lạ

| Kiểm | Kết quả |
|---|---|
| 46 key P3 unique (v94 rows 1–46: 2D 18 + 3D 42 − dedup) có trong EN+HI | **PASS 46/46** (0 thiếu) |
| 2D áp đủ 18 key P3 của mình | **PASS 18/18** |
| 2D áp đủ 27 key batch3 (dedup `headerMeta2dShort→headerMetaShort`) | **PASS 27/27** |
| Alias dedup không có trong dict (`headerMeta2dShort`, `filterOpenOnly`, `filterChipAria`) | PASS |
| Mọi key `t("clinic.*")` 2D tồn tại trong EN và HI | **PASS 118/118** (0 unknown) |
| Placeholder: EN/HI cùng tập; vars mọi call site khớp placeholder dict | **PASS 137 site** |
| EN != HI mọi key đã áp; EN không dấu Việt; HI có Devanagari | PASS |

## 5. Marker "minh họa" + chrome literal còn lại

| Kiểm | Kết quả |
|---|---|
| Weighted keyed markers trong 2D: `waitingSim`×1 + `waitBusyBadge`×1 + `waitCardLine`×1 + `footerNote`×2 + `2dWaitingInline`×1 + `roomAriaBusy`×1 + `roomAriaWait`×1 | **8** |
| Literal "minh họa/mô phỏng" trong `Clinic2DClient.tsx` | **0** |
| Fallback VI literal trong `clinic-shared.ts` | **1** (identity-only; 2D luôn truyền `t` nên không render) |
| Các key marker EN đều chứa "illustrative" | PASS |
| Chrome literal VI còn lại trong 2D | **0** |
| VI literal còn lại (AST: string/template/JSXText, trừ arg `t()`) | **30 record = 25 concept data** (zone/category/signage/floor) — không có chrome |

## 6. Harness (tạo mới + cập nhật pin stale, KHÔNG nới tiêu chí)

| Harness | Kết quả | Thay đổi |
|---|---|---|
| `clinic2d_v92_inherit.mjs` (mới, 34 gate) | **34/34 PASS** | đọc dict thật EN+HI; AST sites/vars; execute `clinic-shared` + data |
| `clinic2d_v82_i18n.mjs` | **30/30 PASS** | cập nhật `openNow` 4→5, `closed` 3→4, `onlyOpen` 2→3; thêm `P3_COUNTS` 27 key; giữ 30 gate |
| `clinic2d_v83_consistency.mjs` | **33/33 PASS** | thêm 27 EXEMPT 3D-only mới + 7 PENDING 2D-only mới; "danh sách phòng" literal → key `clinic.roomListTitle` (giữ 33 gate) |
| `clinic2d_v85_parity.mjs` | **27/27 PASS** | help 2D/3D kiểm qua EN dict `kbHelp2d`/`kbHelpWalk`/`kbHelpOverview`; announcer 3D kiểm `t("clinic.announceSelected")` |
| `clinic2d_v87_shortcuts.mjs` | **79/79 PASS** | help kiểm qua EN dict `kbHelp2d`; token regex thêm wording EN; svg group regex theo `t("clinic.map2dDesc")` |
| `clinic2d_v79_regress.mjs` | **20/20 PASS** | marker weighted 8 + 0 literal client + 1 shared fallback; census 24→28 (+4 line key hoá); help 12/12 qua EN dict |
| `clinic2d_classic_landmarks_v80.mjs` | **8/8 PASS** | không đổi |

### Control âm (bản copy scratch; file gốc không đổi)

| Control | Đột biến | Kết quả |
|---|---|---|
| v92-A | bỏ `t` ở 1 site `roomStatusText` | **32/34 FAIL**: "(a) both pass t…" + shared fallback |
| v92-B | bỏ `t` ở `sortLabel(opt.value)` | **33/34 FAIL**: (b) call sites |
| v92-C | đổi key `2dWaitingInline` → key không tồn tại | **27/34 FAIL**: (d) EN/HI, placeholder, (c) 27 key, markers 7 |
| v92-D | xoá EN `clinic.roomAriaBusy` | **28/34 FAIL**: parity, (d), placeholder, (c) 46 P3, marker EN |
| v92-E | đổi fallback VI `"Ngưng tiếp nhận"` → `"Đóng cửa"` | **33/34 FAIL**: identity 48/48 (4 lệch) |
| v82-A | `t("clinic.emptyOpen")` → literal | **28/30 FAIL**: sites 136, aggregate |
| v83-A | `t("clinic.roomListTitle")` → literal | **31/33 FAIL**: concept + key set |
| v85-A | `t("clinic.filterZone")` → literal | **26/27 FAIL**: filter keys |
| v87-A | xoá `case "Enter"` | **76/79 FAIL**: Enter proof + promise enter/mapfocus |
| v79-A | `t("clinic.footerNote")` → literal không marker | **17/20 FAIL**: markers 6, census 27 |

## 7. Tĩnh / gate

| Kiểm | Kết quả |
|---|---|
| `tsc --noEmit` toàn project (`frontend/`) | **EXIT 0**, 0 dòng lỗi |
| `eslint` 7 file sở hữu | **EXIT 0**, 0 dòng |
| File source/dict bị sửa | **0** |
| `next build` / browser | không chạy / không claim |

## 8. Kết luận

- Kế thừa v92 đúng: (a) 2 site `roomStatusText` truyền `t` + `simulationNote`, 48/48 identity + 48/48 EN + 48/48 HI; (b) 3 chỗ `sortLabel/labelKey` đúng, 5/5 identity + EN + HI; (c) 46 P3 unique trong dict, 2D áp đủ 27 batch3 (18 P3); (d) 0 key lạ, placeholder parity sạch.
- Chrome literal còn lại trong 2D: **0**; data/signage giữ nguyên 25 concept (30 AST record).
- 8 marker minh họa còn nguyên; 1 fallback VI trong shared chỉ để identity, 2D không render.
- Tất cả harness xanh: v92 34/34, v82 30/30, v83 33/33, v85 27/27, v87 79/79, v79 20/20, landmark 8/8; 10 control âm fail như kỳ vọng.
- Hash `Clinic2DClient.tsx` vẫn **bcad11a3**; `lib/i18n.tsx` **bdbcb934**; `lib/clinic-shared.ts` **66b880e8**.
