# 3D lane vòng71 — TRUYỀN `t` VÀO SHARED + ÁP 47 KEY P3/BATCH3 (46 P3 + 5 P1 + 1 P2)

Ngày: 2026-12-18 · Lane **SCENE-3D** · Repo `frontend/`
Chỉ sửa **`app/clinic-2d/Clinic3DClient.tsx`** (+ harness/report). Không sửa `lib/i18n.tsx` (`bdbcb934`), `lib/clinic-shared.ts` (`66b880e8`), `Clinic2DClient.tsx`, `components/**`, `app/globals.css`.
Không browser, không `next build`, không `.next/lock`, không claim GPU runtime.

## 0. Hash

| Thời điểm | `Clinic3DClient.tsx` | Dòng/bytes | `lib/i18n.tsx` | `lib/clinic-shared.ts` |
|---|---|---|---|---|
| Trước vòng71 | `0b8ad7e71c158462` | 1253 editor / 1252 wc | `bdbcb934` (parity 674, theo coordinator) | `66b880e8` (coordinator vừa sửa) |
| Sau vòng71 | **`6ad0f97bc385a9db`** | **1262 editor / 1261 wc · 86677 bytes** | `bdbcb934` (không đổi) | `66b880e8` (không đổi) |

Ghi chú: baseline trước v71 đọc từ `3D_VONG68_REPORT.md` / `CLINIC_KEYS_BATCH3_3D.md` (0b8ad7e7, 1253/1252). File sau khi sửa: `sha256sum` = `6ad0f97bc385a9db3d5c720ab5295e20d0c42105531f04e3fad9bfc672f04ef4`, `split("\n").length` = 1262, `wc -l` = 1261, bytes = 86677.
`Clinic2DClient.tsx` đổi `d5fb163d → bcad11a3` do lane 2D sửa song song (mtime 21:27, ngoài lane này). `clinic3d/*` 9 file giữ nguyên hash v68.

## 1. Kết quả adopt

| Hạng mục | Trước v71 | Sau v71 |
|---|---:|---:|
| `t("clinic.…")` calls | 130 | **179** (+49: 48 site cho key mới + 1 site `onlyOpen` trong summary) |
| Key unique | 112 | **159** (+47) |
| Key mới/đổi tên áp vào 3D | 0 | **47 key / 48 site** |
| Trong đó: P1 | — | **5** (`headerMetaShort`, `pickerNext`, `walkDistance`, `routeSummary`, `viewing`) |
| Trong đó: P2 | — | **1** (`waitPanelLineBusy`) |
| Trong đó: P3 mới (41) + dedup `filterOpenOnly→onlyOpen` (site +1, key đã có) | — | **42 item P3** |
| Key 2D-only không dùng ở 3D | 9 (P2) | **19** (+ `pageTitle2d`, `hint2d`, `map2dLabel`, `2dWaitingInline`, `allLabel`, `allZones`, `allCategories`, `waitInline`, `kbHelp2d`, `map2dDesc`) |
| Key dict không gọi trực tiếp ở 3D, dùng gián tiếp qua shared | 0 | **8** (`statusOpenWaiting`, `statusOpenWaitingSim`, `statusOpenEmpty`, `sortOptionRelevance/Code/WaitAsc/WaitDesc/QueueDesc`) |
| Key dict không dùng ở đâu trong 3D | `shortWait`, `longWait` | **`shortWait`, `waitAria`, `waitAriaBusySuffix`, `waitAriaNoQueueSuffix`** |
| Occurrence nguồn "minh họa" | 1 literal + 7 keyed | **0 literal + 8 điểm nhãn (7 keyed cũ + 1 nhóm aria roomAriaBusy/Wait = 9 keyed site)** |
| Literal VN chrome còn cứng | 68 occurrence | **0** (chỉ còn 20 data/địa danh + 3 JSX data) |
| `tsc` toàn project | 0 | **EXIT 0, 0 dòng** |
| `eslint` 10 file lane | 0 | **EXIT 0, 0 dòng** |

### Đổi tên key so với `CLINIC_KEYS_BATCH3_3D.md` (dict A11Y đặt tên khác; 3D dùng tên THẬT trong `lib/i18n.tsx`, không thêm key)

| BATCH3 đề xuất | Key dict thật (đã dùng) | Ghi chú |
|---|---|---|
| `clinic.nearestItemDistance` (P1) | `clinic.walkDistance` | `~{meters} m · ~{minutes} min` |
| `clinic.viewingBadge` (P1) | `clinic.viewing` | `Viewing` |
| `clinic.filterOpenOnly` (P3) | `clinic.onlyOpen` (dedup, đã có) | dùng cho `activeFilterSummary` → key này có 3 site |
| `clinic.filterChipAria` (P3) | `clinic.filterOptionSr` | dedup với 2D; 2 site (zone + category) |
| `clinic.viewNearestAria` | `clinic.viewNearestAria` (bản 2D) | dedup, 1 site |
| (census §5.1) `waitPanelLineBusy` | `clinic.waitPanelLineBusy` | nhánh `waitMins >= 20` trong panel chi tiết |
| (census §5.4) aria-label list row | `clinic.roomAriaBusy` / `roomAriaWait` / `roomAriaNoQueue` | template trọn câu của A11Y (có `{status}`), thay cho `waitAria` + 2 suffix |

### Placeholder đã truyền (đúng tên, harness V16b đối chiếu từng call với placeholder của dict EN)

| Key | Biểu thức | Site |
|---|---|---|
| `headerMetaShort` | `{ rooms: CLINIC_ROOMS.length, open: openCount }` | header mobile |
| `filterQuery` | `{ q: query.trim() }` | activeFilterSummary |
| `filterZoneActive` | `{ zone: ZONE_LABELS[zone] }` | activeFilterSummary |
| `filterCategoryActive` | `{ category: CATEGORY_LABELS[category] }` | activeFilterSummary |
| `announceWalkMode` | `{ code: selected.code, name: selected.nameVi }` | effect mode |
| `announceRoute` | `{ origin, code: r.code, meters, minutes }` | effect selected |
| `announceSelected` | `{ code: r.code, name: r.nameVi, status: t(openNow/closed) }` | effect selected |
| `announceJourneyStart` | `{ title: standardJourney.title, n: ids.length, meters: through.totalMeters }` | startJourneyWalk |
| `filterOptionSr` | `{ label: srLabel, n: zoneCounts[v] / categoryCounts[v] }` | 2 chip sr-only |
| `openOnlySr` | `{ n: openCount }` | chip open-only sr-only |
| `journeyStepsAria` | `{ title: standardJourney.title }` | `<ol>` |
| `journeyStepAria` | `{ n: i + 1, role: step.role, code: room?.code ?? step.roomId, name: room?.nameVi ?? "" }` + `. ${step.note}` (data) nối ngoài | `<li>` button |
| `sceneDesc3d` | `{ n: CLINIC_ROOMS.length }` (bỏ hardcode `48`) | `#clinic3d-scene-desc` |
| `pickerPrevAria` | `{ code: kbPrevRoom.code, name: kbPrevRoom.nameVi }` | nút Trước |
| `pickerCurrentAria` | `{ code: selected.code, name: selected.nameVi }` | `<select>` |
| `pickerNextAria` | `{ code: kbNextRoom.code, name: kbNextRoom.nameVi }` | nút Sau |
| `announceViewing` | `{ code: selected.code, name: selected.nameVi }` | nút Chọn phòng hiện tại |
| `pickerFlyAria` | `{ code: selected.code, name: selected.nameVi }` | aria-label nút fly |
| `pointsAria` | `{ a: routeOriginLabel(selected), b: \`${selected.code} — ${selected.nameVi}\` }` | role=img badge |
| `waitPanelLineBusy` | `{ n: selected.queueNow, mins: selected.waitMins }` | panel chi tiết |
| `journeySectionAria` | `{ title: roomJourney.journey.title }` | section |
| `journeyProgress` | `{ n: roomJourney.index + 1, total: roomJourney.journey.steps.length }` | dòng tiến độ |
| `journeyPrevAria` / `journeyNextAria` | `{ title, code, name }` | 2 nút hành trình |
| `nearestRoomsAria` / `relatedRoomsAria` | `{ code: selected.code }` | 2 section |
| `viewNearestAria` | `{ code, name: room.nameVi, meters, minutes }` | nút phòng gần |
| `walkDistance` | `{ meters, minutes }` | khoảng cách phòng gần |
| `viewRelatedAria` | `{ code, name: room.nameVi }` + `: reasons.join("; ")` (data) | nút phòng liên quan |
| `routeSummary` | `{ origin: route.originLabel, code: selected.code, meters, minutes }` | p tổng lộ trình |
| `routeStepsAria` | `{ from: route.originLabel, to: selected.code }` | `<ol>` lộ trình |
| `roomAriaBusy` / `roomAriaWait` | `{ code, name, status: statusText, n: room.queueNow, mins: room.waitMins }` | aria-label row phòng |
| `roomAriaNoQueue` | `{ code, name, status: statusText }` | aria-label row phòng |
| `sortStatus` (đã có) | `{ label: sortLabel(listSort, t) }` | aria-live |
| `resultsCount` (đã có) | `{ n: matches.length }` | không đổi |

Key tĩnh: `onlyOpen`, `announceOverviewMode`, `filter*` (tĩnh), `journeyNavAria`, `pickerPrevTitle`, `pickerNextTitle`, `pickerNext`, `pickerFlyTitle`, `pickerHint`, `kbHelpWalk`, `kbHelpOverview`, `viewportAria`, `modeAriaWalk`, `modeAriaOverview`, `viewing`, `roomListTitle`… (không đổi).

### Truyền `t` vào shared (khớp 2D)

- `roomStatusText(selected|room, { simulationNote: true, t })`: 3 site (badge chi tiết, dòng summary list, row phòng trong map). Không còn call nào thiếu `t`.
- `sortLabel(opt.value, t)` cho `<option>` và `sortLabel(listSort, t)` trong `sortStatus` (2 site; không còn `opt.label` / `LIST_SORTS.find(...).label`).
- `import { LIST_SORTS, roomStatusText, sortLabel, sortRooms, waitTone, type ListSort } from "@/lib/clinic-shared";`
- Không sửa `lib/clinic-shared.ts`.

## 2. ĐẶC BIỆT

### 2.1 `waitPanelLineBusy`
Nhánh busy (`selected.waitMins >= 20`) đổi từ literal sang `t("clinic.waitPanelLineBusy", { n: selected.queueNow, mins: selected.waitMins })`; nhánh thường giữ `clinic.waitPanelLine`. Không thêm "minh họa".

### 2.2 `shortWait`
**Không dùng** (giữ nguyên khuyến nghị v68). `waitAria` + `waitAriaBusySuffix` + `waitAriaNoQueueSuffix` cũng không dùng vì A11Y đã có `roomAriaBusy/Wait/NoQueue` dạng trọn câu (có `{status}`) — tránh ghép fragment và tránh backtick bug (xem §4).

### 2.3 Announce (6 occurrence cũ → keyed)
`announceWalkMode`, `announceOverviewMode`, `announceRoute`, `announceSelected`, `announceJourneyStart`, `announceViewing`. `status` của `announceSelected` = `t("clinic.openNow") / t("clinic.closed")`; route text ghép sau bằng khoảng trắng như cũ.

### 2.4 8 nhãn "minh họa"
- 0 literal nguồn (trước: 1 "số minh họa" ở aria-label list row).
- 7 keyed site cũ giữ nguyên: `waitingSim`×1, `waitBusyBadge`×2, `waitBadge`×2, `waitCardLine`×1, `footerNote`×1.
- Nhóm aria-label row phòng dùng `roomAriaBusy` hoặc `roomAriaWait` (cả 2 đều chứa "illustrative"/"उदाहरणात्मक"); đây là **1 điểm nhãn** nhưng 2 key branch → tổng keyed site có chữ minh họa = 9 (7 + 2), điểm nhãn = 8. `roomAriaNoQueue` cố ý không có "illustrative".

## 3. Chứng minh (harness đọc dict THẬT EN+HI)

`v71_i18n_verify.js` (mới, dựa trên v70): **27/27 PASS, FAIL=0 + 6/6 control âm** (`v71-i18n-final.log`).

- V1 **179 call**; V2 **159 key**; V3 key set khớp đúng (112 cũ + 47 mới); V4 mọi key đích có trong cả EN+HI (chỉ `clinic.2dWaitSimLower` vắng).
- V5-V8 key own/string cả 2 dict, EN không dấu VN, HI≠EN, `translate()==dict`.
- V9/V10 `resultsCount` {n: matches.length} → EN "48 matching rooms".
- V11 8 điểm nhãn minh họa (0 literal + 7 keyed + 1 nhóm roomAria), EN/HI đều illustrative.
- V15 74 key P2 cũ vẫn đúng 83 site; V17 **47 key mới / 48 site** đúng từng site; V17b `onlyOpen` 3 site.
- V16 **44 key có placeholder** resolve EN+HI với dict live, placeholder EN==HI, không còn `{}`; V16b **mọi 179 call** truyền đúng tập placeholder của dict EN.
- V12 48 literal chrome đã map không còn sót; V13 AST: chỉ còn đúng allowlist 16 giá trị data (zone/category/place title), không còn `Sau`; V13b JSX text VN chỉ còn 3 data site (`Cổng → …→ Nhà thuốc`, `· Tầng 1`, title `Về cổng / bãi cứu thương`).
- V14 19 key 2D-only không dùng ở 3D; V14c `shortWait`/`waitAria`+2 suffix không dùng.
- V19 `sortLabel(sort, t)` = dict EN/HI (5 sort), không t = label VI; V19b `roomStatusText(...,{simulationNote:true,t})` = dict EN/HI cho **48/48 phòng** (có `{n}`); V19c **không truyền `t` → identity 48/48**.
- V21 `t` vào `roomStatusText` 3 site; V22 `sortLabel` 2 site.
- Controls C1 key sai, C2 sai biểu thức, C3 VN lọt EN, C4 key thiếu, C5 truyền arg thừa, C6 chèn lại VN chrome JSX — bắt đủ 6/6.
- Bảng đầy đủ 179 dòng `dòng → key → EN → HI` trong `v71-i18n-final.log`.

## 4. Dict defect (ngoài lane 3D — báo coordinator, KHÔNG tự sửa `lib/i18n.tsx`)

4 key trong `lib/i18n.tsx` có **dấu backtick literal** trong cả EN và HI (cả chuỗi bị bọc `` ` ``):
- `clinic.announceViewing` (đang dùng), `clinic.pickerFlyAria` (đang dùng), `clinic.waitAriaBusySuffix` (3D không dùng), `clinic.waitAriaNoQueueSuffix` (3D không dùng).

Hệ quả runtime khi locale EN: announce/nút fly sẽ đọc cả backtick (ví dụ announce `` `Viewing P404 — ...` ``). Harness in `NOTE_DICT_BACKTICK` (không fail vì ngoài lane); cần lane A11Y/i18n bỏ 2 backtick hai đầu 4 value này. Sau fix, không cần đổi gì ở 3D.

## 5. Gate sau vòng71 (tất cả EXIT 0)

| Suite | Kết quả | Log |
|---|---|---|
| 43/43 regression (baseline `6ad0f97b`, 1262/1261 dòng) | **43/43 PASS** | `v71-final-regress.log` |
| Context loss/restore latch | **12/12 PASS** (`V63_CONTEXT_FAIL=0`) | `v71-final-latch.log` |
| rAF coalescing | **19/19 PASS** | `v71-final-raf.log` |
| Allocation probes | **FAILURES=0** | `v71-final-alloc.log` |
| Dispose idempotency | **18/18 PASS** | `v71-final-dispose.log` |
| Cross-id 2D↔3D (48/48; S1/S2/S2b keyed) | **13/13 PASS** | `v71-final-crossid.log` |
| Shared equivalence (E1-E6: identity 48/48 không `t`; có `t` = dict EN+HI) | **10/10 PASS** | `v71-final-equiv.log` |
| Canvas a11y census (W4/F2/F3/F4 đọc dict thật) | **26/26 PASS** | `v71-final-canvas.log` |
| SkipLink + main | **13/13 PASS** | `v71-final-skip.log` |
| i18n dict THẬT EN+HI | **27/27 PASS + 6/6 control** | `v71-i18n-final.log` |
| Palette EXACT-only + controls | **34/34 PASS** | `v71-final-proof.log` |
| `f`/Esc fullscreen harness (F7 đọc key dict) | **9/9 PASS** | `v71-final-fkey.log` |
| `tsc --noEmit` toàn project | **EXIT 0, 0 dòng** | `v71-tsc.log` |
| `eslint` 10 file lane 3D (Clinic3DClient + 9 `clinic3d/*`) | **EXIT 0, 0 dòng** | `v71-eslint.log` |

Harness mới cập nhật trong `$JCODE_SCRATCH_DIR`: `v71_i18n_verify.js`, `v71_regress_3d.js` (hash 6ad0f97b/1262/1261), `v71_shared_equivalence.js` (E1 value+label, S3+S4, E5/E6 dict), `v71_crossid.js` (S1/S2/S2b), `v71_canvas_a11y.js` (W4/F2/F3/F4 dict), `v71_f_fullscreen_harness.js` (F7 dict). Các harness khác (`v62_raf-harness.mjs`, `v62_alloc_audit_AFTER.js`, `v62_dispose_audit.js`, `v63_skip_main.js`, `v69_palette_proof.mjs`, `v70_context_handlers.js`) chạy nguyên trên source mới, không cần sửa.

## 6. Ghi chú còn lại

- `clinic.waitAria` + 2 suffix: dict vẫn còn nhưng 3D đã dùng `roomAriaBusy/Wait/NoQueue` (trọn câu) → 3 key này thành unused (có thể bỏ ở đợt dọn dict sau; không thuộc lane 3D).
- `statusOpen*` và `sortOption*` (8 key) không gọi `t()` trực tiếp trong 3D nhưng được gọi qua `roomStatusText`/`sortLabel`; V19/V19b chứng minh chúng resolve đúng dict.
- `clinic3d/ClinicSceneR3F.tsx:513` announce `Lớp splat 3D không tải được` (census §6) vẫn giữ nguyên, ngoài phạm vi 48 key vòng này.
