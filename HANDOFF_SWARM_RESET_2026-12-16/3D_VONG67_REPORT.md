# 3D lane vòng67 — ADOPT 40 KEY `clinic.*` P2 (39 key / 41 site trên 3D)

Ngày: 2026-12-18 · Lane **SCENE-3D** · Repo `frontend/`
Chỉ sửa **`app/clinic-2d/Clinic3DClient.tsx`** (+ harness/report). Không sửa `lib/i18n.tsx`, `lib/clinic-shared.ts`, `Clinic2DClient.tsx`, `components/**`, `app/globals.css`.
Không browser, không `next build`, không xoá `.next/lock`, không claim GPU runtime.

## 0. Hash

| Thời điểm | `Clinic3DClient.tsx` | Dòng/bytes | `lib/i18n.tsx` (live) |
|---|---|---|---|
| Trước vòng67 | `fabbe70855a42868` | 1255 editor / 1254 wc · 87026 chars | `a9285170…` (đầu vòng) |
| Sau vòng67 | **`476950e44fe7cdd1`** | 1255 / 1254 · 87291 chars | **`2be5a3d3…`** (lane A11y đổi song song; verify lại vẫn PASS) |

## 1. Kết quả adopt

| Hạng mục | Trước | Sau |
|---|---:|---:|
| `t("clinic.…")` calls | 47 | **88** (+41) |
| Key unique | 38 | **77** (+39) |
| P2 key đã có trong dict & áp vào 3D | 0 | **39 key / 41 site** |
| P2 key có trong dict nhưng 2D-only | — | **1** (`clinic.map2dLabel`, không dùng ở 3D) |
| P2 key còn thiếu trong dict (không tự thêm) | 46 | **46** |
| Occurrence nguồn "minh họa" | 8 | **7** (+1 qua key `clinic.waitingSim` = vẫn đủ **8 nhãn minh họa**) |
| VI literal của 39 key đã áp | 41 site | **0 còn sót** |

Trong 40 P2 key đã có trong dict (20 v84 + 20 v85, parity 452):
- **39 key áp vào 3D / 41 site** (2 key có 2 site: `fullscreenExit`, `fullscreenExitTitle`).
- **`clinic.map2dLabel`** chỉ có site 2D (`2D:1505`) → **không áp** vào 3D.

### 39 key đã áp (site count)

`searchShortcutTitle`(1), `fullscreenExit`(2), `fullscreenExitTitle`(2), `fullscreenEnterTitle`(1),
`homeViewTitle`(1), `zoomInTitle`(1), `zoomOutTitle`(1), `zoomAtMax`(1), `zoomAtMin`(1), `zoomControls`(1),
`modeGroup`(1), `map3dLabel`(1), `detailPanelLabel`(1), `roomFunction`(1), `waitingSim`(1),
`noWaitingPerson`(1), `noQueue`(1), `queueBusy`(1), `journeyNextTitle`(1), `journeyFirstStep`(1),
`journeyLastStep`(1), `journeyFirstStepLabel`(1), `journeyLastStepLabel`(1), `journeyPrevLabel`(1), `journeyNextLabel`(1),
`pickerPrev`(1), `nearestRooms`(1), `relatedRooms`(1), `bookAhead`(1), `routeFromGate`(1),
`routeFromAmbulance`(1), `hideRoute`(1), `copyLink`(1), `linkCopied`(1), `pickerSelect`(1),
`pickerGroup`(1), `pickerCurrent`(1), `dragToWalk`(1), `viewAll`(1). Tổng 39 key / 41 site.

- Không áp vào dữ liệu/địa danh: `Cánh Tây`, `Tòa chính`, `Cổng → Tiếp đón → BHYT…`, `Tầng 1`, tên khoa/phòng, `ZONE_LABELS`, `CATEGORY_LABELS`, `selected.hours`, `step.role`… giữ nguyên.
- Không có key P2 nào cần placeholder ngoài `{n}` của `clinic.resultsCount` (đã có); các key P2 đã áp đều không placeholder.
- `clinic.resultsCount` vẫn dùng đúng 1 lần với `{ n: matches.length }`.

### 46 P2 key còn thiếu trong dict (để lại, KHÔNG tự thêm)

`roomListTitle`, `sortRelevance`, `sortMapOrder`, `emptyOpen`, `emptySearch`, `filterNoneTitle`, `hintTouchShort`,
`walkTitle`, `resetRouteLabel`, `resetRouteText`, `orbitLeft`, `orbitRight`, `turnLeftHold`, `turnRightHold`,
`turnLeftTitle`, `turnRightTitle`, `turnLeftHoldTitle`, `turnRightHoldTitle`, `holdForward`, `holdBack`, `footerNote`,
`webglError`, `webglRecovering`, `journeyRouteError`, `registerTitle`, `bookAheadTitle`, `copyLinkTitle`, `sortStatus`,
`listCount`, `headerMeta3d`, `headerMeta2d`, `waitBusyBadge`, `waitBadge`, `waitCardLine`, `waitPanelLine`,
`2dNoOnline`, `2dReceptionTitle`, `2dReceptionNote`, `2dBookingNotice`, `2dClosedNotice`, `2dBadgeOpenShort`,
`2dBadgeClosedShort`, `2dWaitShort`, `2dWaitSimLower`, `shortWait`, `longWait` (đều prefix `clinic.`).

## 2. Chứng minh (harness đọc dict THẬT)

`v69_i18n_verify.js` — load `en`/`hi` thật từ `lib/i18n.tsx` bằng TypeScript sandbox, đối chiếu từng call `t("clinic.…")`:

- V1 88 call; V2 77 key unique; V3 key set khớp đúng (38 P1 + 39 P2); V4 đủ 20 batch2 + 40 P2 trong cả `en` và `hi`.
- V5 mọi key đã dùng có trong cả 2 dict; V6 EN không dấu tiếng Việt; V7 HI != EN; V8 `translate()` == dict.
- V9/V10 `resultsCount` + interpolate `48 matching rooms` / `48 मेल खाते कक्ष`.
- V15 site count từng key P2 đúng (39 key / 41 site).
- V11 8 nhãn minh họa = 7 occurrence nguồn + 1 site `t("clinic.waitingSim")` (EN `"Waiting (illustrative)"`, HI `"प्रतीक्षा में (उदाहरणात्मक)"`).
- V12 0 literal P1/P2 đã mapping còn sót (kiểm cả pattern cụ thể).
- V13 data literal còn nguyên; V14 46 key thiếu không bị dùng; V14b `map2dLabel` không dùng ở 3D.
- In bảng đầy đủ 88 dòng `dòng → key → EN → HI` trong log `v69-i18n.log`.
- **16/16 PASS, FAIL=0; control âm 4/4** (C1 key sai, C2 sai biểu thức interpolate, C3 EN lẫn tiếng Việt, C4 dùng key P2 chưa có trong dict đều bị bắt).
- Chạy lại trên `lib/i18n.tsx` `2be5a3d3` sau khi lane khác đổi: vẫn **16/16 PASS + 4/4 control**.

## 3. Gate sau adopt (tất cả EXIT 0)

| Suite | Kết quả | Log |
|---|---|---|
| 43/43 regression (baseline `476950e4`, 1255/1254 dòng) | **43/43 PASS** | `v69-regress.log` |
| Context loss/restore latch (L1–L5, M1, W1–W6) | **12/12 PASS** | `v69-latch.log` |
| rAF coalescing | **19/19 PASS** | `v69-raf.log` |
| Allocation probes | **12/12 PASS** | `v69-alloc.log` |
| Dispose idempotency | **18/18 PASS** | `v69-dispose.log` |
| Cross-id 2D↔3D (48/48 phòng) | **12/12 PASS** | `v69-crossid.log` |
| Shared equivalence (S4: 7 source + 1 keyed = 8) | **8/8 PASS** | `v69-equiv.log` |
| Canvas a11y census | **26/26 PASS** | `v69-canvas.log` |
| SkipLink + main | **13/13 PASS** | `v69-skip.log` |
| i18n dict THẬT EN+HI | **16/16 PASS + 4/4 control** | `v69-i18n-final.log` |
| Palette EXACT-only + controls (token multiset map(before)==current) | **34/34 PASS** | `v69-proof.log` |
| `f`/Esc fullscreen harness | **9/9 PASS** | `v69-fkey.log` |
| `tsc --noEmit` toàn project | **EXIT 0, 0 dòng** | `v69-tsc.log` |
| `eslint` 10 file lane 3D (8 lõi + 2 spec) | **EXIT 0, 0 dòng** | `v69-eslint.log` |

Ghi chú harness: cập nhật `v69_regress_3d` (hash mới), `v69_shared_equivalence` + `v69_crossid` (S4 nay là `t("clinic.waitingSim")`),
`v69_palette_proof` (bỏ so dòng interim mà chứng minh bất biến class bằng multiset token `map(before)==current`),
`v69_i18n_verify` (88 call/77 key). Harness/script nằm trong `$JCODE_SCRATCH_DIR`; report này là file duy nhất ghi vào HANDOFF.
