# 3D lane vòng68 — ADOPT 45 key `clinic.*` P2 đợt 2

Ngày: 2026-12-18 · Lane **SCENE-3D** · Repo `frontend/`
Chỉ sửa **`app/clinic-2d/Clinic3DClient.tsx`** (+ harness/report). Không sửa `lib/i18n.tsx`, `lib/clinic-shared.ts`, `Clinic2DClient.tsx`, `components/**`, `app/globals.css`.
Không browser, không `next build`, không xoá `.next/lock`, không claim GPU runtime.

## 0. Hash

| Thời điểm | `Clinic3DClient.tsx` | Dòng/bytes | `lib/i18n.tsx` (live) |
|---|---|---|---|
| Trước vòng68 | `476950e44fe7cdd1` | 1255 editor / 1254 wc · 87291 chars | `d1a3c4c5…` (coordinator báo) |
| Sau vòng68 | **`0b8ad7e71c158462`** | **1253 / 1252** · 86763 chars | **`a9008a82…`** (lane khác đổi song song trong lúc làm; verify lại vẫn PASS) |

## 1. Kết quả adopt

| Hạng mục | Trước | Sau |
|---|---:|---:|
| `t("clinic.…")` calls | 88 | **130** (+42) |
| Key unique | 77 | **112** (+35) |
| P2 key live mới đã áp vào 3D | 0 | **35 key / 42 site** |
| P2 key live nhưng 2D-only (không áp 3D) | — | **9** (`headerMeta2d`, `2dNoOnline`, `2dReceptionTitle`, `2dReceptionNote`, `2dBookingNotice`, `2dBadgeOpenShort`, `2dBadgeClosedShort`, `2dWaitShort`, `longWait`) |
| Key trùng nghĩa / fragment không có site đứng riêng | — | **1** (`clinic.shortWait` = "Chờ ~", đã bị `waitBadge` bọc trọn) |
| P2 key còn thiếu trong dict | 1 (`2dWaitSimLower`) | **1** (`clinic.2dWaitSimLower`, 2D-only, lane A11y không thêm) |
| Occurrence nguồn "minh họa" | 7 (+1 keyed) | **1 source + 7 keyed sites = vẫn đủ 8 nhãn minh họa** |
| VI literal của 35 key đã áp | 42 site | **0 còn sót** (trừ chuỗi dữ liệu/địa danh cố ý) |

Tổng P2 đã dùng ở 3D sau 2 đợt: **74 key / 83 site** (v67: 39 key/41 site; v68: 35 key/42 site). 112 key unique = 38 P1 + 74 P2.

### Placeholder đã truyền (đúng tên, giữ nguyên biểu thức tính)

| Key | Biểu thức truyền | Site |
|---|---|---|
| `headerMeta3d` | `{ rooms: CLINIC_ROOMS.length, open: openCount }` | header meta |
| `copyLinkTitle` | `{ code: selected.code, name: selected.nameVi }` | title nút copy |
| `sortStatus` | `{ label: LIST_SORTS.find((o) => o.value === listSort)?.label ?? "" }` | aria-live sort |
| `listCount` | `{ n: `${sortedMatches.length}${...matches.length ? `/${matches.length}` : ""}` }` và `{ n: sortedMatches.length }` | h3 danh sách + aria-label ul |
| `waitBusyBadge` | `{ mins: selected.waitMins }` / `{ mins: room.waitMins }` | badge chi tiết + badge list |
| `waitBadge` | `{ mins: selected.waitMins }` / `{ mins: room.waitMins }` | summary đang xem + badge warn list |
| `waitCardLine` | `{ n: room.queueNow, mins: room.waitMins }` | dòng chờ trong list |
| `waitPanelLine` | `{ n: selected.queueNow, mins: selected.waitMins }` | panel dòng chờ thường (nhánh "chờ lâu" không có key khớp nên giữ literal) |
| `2dClosedNotice` | `{ hours: selected.hours }` | ghi chú phòng ngưng tiếp nhận |
| `resultsCount` (cũ) | `{ n: matches.length }` | không đổi |

Các key không placeholder: `registerTitle`/`bookAheadTitle` ghép `${t(key)} ${code} — ${name}` giữ đúng câu chữ hiện có;
`roomListTitle` dùng aria-label cho `<section id="clinic-room-list">`; `listCount` dùng cho h3 + aria-label ul.
Không đổi cách tính/định dạng số; dữ liệu và địa danh (`Cánh Tây`, `Tòa chính`, `Cổng → …`, `Về cổng / bãi cứu thương`, `Tầng 1`, tên khoa/phòng…) giữ nguyên.

### 2 key/điểm cần ghi chú

- `clinic.shortWait` ("Chờ ~", EN "Wait ~") là fragment trùng với `clinic.waitBadge` ("Chờ ~{mins} phút (minh họa)"); 3D không có site "Chờ ~" đứng riêng nên **không dùng** (tránh ghép chuỗi làm mất phần dịch của badge); báo lại để lane A11y/2D quyết định.
- `waitPanelLine` nhánh busy `~n người · dự kiến chờ lâu ~m phút` không có template key tương ứng (key thiếu chữ "lâu") → giữ literal, không đổi nghĩa.

## 2. Chứng minh (harness đọc dict THẬT EN+HI)

`v70_i18n_verify.js` — load `en`/`hi` thật từ `lib/i18n.tsx`, đối chiếu từng call:

- V1 **130 call**; V2 **112 key unique**; V3 key set khớp đúng 38 P1 + 74 P2.
- V4 toàn bộ 85 P2 key live có trong cả `en`+`hi`; chỉ còn thiếu `clinic.2dWaitSimLower` (2D-only).
- V5 mọi key dùng có trong cả 2 dict; V6 EN không dấu tiếng Việt; V7 HI != EN; V8 `translate()` == dict.
- V15 site count từng key P2 đúng: 74 key / 83 site (v67 41 + v68 42).
- V16 cả **10 key có placeholder** resolve EN+HI với dict live, không còn `{...}` (resultsCount, copyLinkTitle, sortStatus, listCount, headerMeta3d, waitBusyBadge, waitBadge, waitCardLine, waitPanelLine, 2dClosedNotice).
- V11 **8 nhãn minh họa = 1 source literal + 7 keyed sites** (`waitingSim` 1, `waitBusyBadge` 2, `waitBadge` 2, `waitCardLine` 1, `footerNote` 1) — cả 5 key đều có "illustrative"/"उदाहरणात्मक" trong dict.
- V12 0 literal P1/P2 đã mapping còn sót; V13 data literal còn nguyên; V14 9 key 2D-only + key thiếu không bị dùng; V14b/14c ghi nhận `shortWait`.
- Bảng đầy đủ 130 dòng `dòng → key → EN → HI` trong `v70-i18n-final.log`.
- **18/18 PASS, FAIL=0 + 4/4 control âm** (key sai, sai biểu thức interpolate, EN lẫn tiếng Việt, dùng key chưa có trong dict).

## 3. Gate sau vòng68 (tất cả EXIT 0)

| Suite | Kết quả | Log |
|---|---|---|
| 43/43 regression (baseline `0b8ad7e7`, 1253/1252 dòng) | **43/43 PASS** | `v70-final-regress.log` |
| Context loss/restore latch (W5 nay kiểm 2 key `webglError`/`webglRecovering`) | **12/12 PASS** | `v70-final-latch.log` |
| rAF coalescing | **19/19 PASS** | `v70-final-raf.log` |
| Allocation probes | **12/12 PASS** | `v70-final-alloc.log` |
| Dispose idempotency | **18/18 PASS** | `v70-final-dispose.log` |
| Cross-id 2D↔3D (48/48 phòng; S3–S8 kiểm key) | **12/12 PASS** | `v70-final-crossid.log` |
| Shared equivalence (S4: 1 source + 7 keyed = 8) | **8/8 PASS** | `v70-final-equiv.log` |
| Canvas a11y census | **26/26 PASS** | `v70-final-canvas.log` |
| SkipLink + main | **13/13 PASS** | `v70-final-skip.log` |
| i18n dict THẬT EN+HI | **18/18 PASS + 4/4 control** | `v70-i18n-final.log` |
| Palette EXACT-only + controls | **34/34 PASS** | `v70-final-proof.log` |
| `f`/Esc fullscreen harness | **9/9 PASS** | `v70-final-fkey.log` |
| `tsc --noEmit` toàn project | **EXIT 0, 0 dòng** | `v70-tsc.log` |
| `eslint` 10 file lane 3D (8 lõi + 2 spec) | **EXIT 0, 0 dòng** | `v70-eslint.log` |

Harness cập nhật: `v70_i18n_verify`, `v70_regress_3d` (hash/dòng), `v70_shared_equivalence` (S4), `v70_crossid` (S3–S8), `v70_context_handlers` (W5).
Các harness khác (`v62_raf-harness`, `v62_alloc_audit_AFTER`, `v62_dispose_audit`, `v67_canvas_a11y`, `v63_skip_main`, `v69_palette_proof`, `v68_f_fullscreen_harness`) chạy nguyên trên source mới.
