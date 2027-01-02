# CLINIC2D V88–V89 — ADOPT P2 `clinic.*` (40 key kiếp trước + 45 key mới live)

Ngày: 2026-12-18 · Lane: CLINIC2D · Repo: `frontend/`
Phạm vi sửa: `app/clinic-2d/Clinic2DClient.tsx` + harness `clinic2d_v82_i18n.mjs`, `clinic2d_v83_consistency.mjs`,
`clinic2d_v79_regress.mjs`, `clinic2d_v85_parity.mjs`, `clinic2d_v87_shortcuts.mjs` (cập nhật pin stale, không nới tiêu chí).
KHÔNG sửa `lib/i18n.tsx`, `lib/clinic-shared.ts`, `Clinic3DClient.tsx`, `components/**`, `app/globals.css`.
KHÔNG `next build`, KHÔNG browser.

## 0. Hash (sha256, 16 ký tự đầu)

| File | Trước v88 (1bbec7c8 era) | Sau v89 |
|---|---|---|
| `app/clinic-2d/Clinic2DClient.tsx` | 74022e3d (sau v88 trước khi v89) · 1bbec7c8 (đầu v88) | **d5fb163d** |
| `clinic2d_v82_i18n.mjs` | pinned 32 key/42 site | pinned 91 key/105 site |
| `clinic2d_v83_consistency.mjs` | 33 gate | 33 gate (nhiều exempt/pending hơn) |
| `clinic2d_v79_regress.mjs` | 20 gate | 20 gate (census 25→24 có ghi chú) |
| `clinic2d_v85_parity.mjs` | 27 gate | 27 gate (copy-link kiểm key) |
| `clinic2d_v87_shortcuts.mjs` | 79 gate | 79 gate (title kiểm key + EN value) |
| `lib/i18n.tsx` (lane khác, chỉ đọc) | 2be5a3d3 (482) → **d1a3c4c5 (527)** theo DM v89 | lúc đo cuối **1183ec2b (587/587; clinic.* vẫn 125)** |

## 1. Đếm site/key TRƯỚC → SAU (đo bằng AST trên source thật)

| Mốc | 2D `t("clinic.*")` sites | distinct keys | Ghi chú |
|---|---|---|---|
| Đầu v88 | **42** | **32** | 16 batch1 + 16 P1 |
| Sau v88 (40 P2 đầu, 33 key có site 2D) | **77** | **65** | +35 site / +33 key |
| Sau v89 (45 P2 mới, 26 key có site 2D) | **105** | **91** | +28 site / +26 key |

Trong 40 key P2 đầu: 7 key 3D-only (modeGroup, map3dLabel, pickerPrev, pickerSelect, pickerGroup, pickerCurrent, dragToWalk) — 2D không có UI tương ứng.
Trong 45 key P2 mới: 19 key không có site 2D (waitBadge, shortWait, walkTitle, resetRouteLabel, resetRouteText, orbitLeft, orbitRight, turnLeftHold/Title/HoldTitle, turnRightHold/Title/HoldTitle, holdForward, holdBack, webglError, webglRecovering, journeyRouteError, headerMeta3d) — 3D-only. `clinic.2dWaitSimLower` **không có trong dict** (A11y v88 bỏ vì trùng `clinic.waitingSim`); 2D dùng `clinic.waitingSim` như DM.
**Số key P2 còn thiếu trong 2D = 0** (mọi P2 có site 2D đều đã áp; 26 key P2 còn lại thuộc 3D).

## 2. Site đã áp (v89: 26 key / 28 site)

| Key | Site 2D (dòng sau sửa) | Biểu thức truyền |
|---|---|---|
| `clinic.headerMeta2d` | 1377 | `{ rooms: CLINIC_ROOMS.length, open: openCount }` |
| `clinic.filterNoneTitle` | 1434, 1449 | - |
| `clinic.hintTouchShort` | 1468 | - (bỏ literal `\u` escaped) |
| `clinic.longWait` | 1943 | - |
| `clinic.2dWaitShort` / `2dBadgeOpenShort` / `2dBadgeClosedShort` | 1968 | template `~${room.queueNow} ${t("clinic.2dWaitShort")}` |
| `clinic.waitBusyBadge` | 2053 | `{ mins: selected.waitMins }` |
| `clinic.waitPanelLine` | 2073 | `{ n: selected.queueNow, mins: selected.waitMins }` |
| `clinic.2dBookingNotice` | 2085 | - (thay `<p>` có `<strong>`) |
| `clinic.2dClosedNotice` | 2092 | `{ hours: selected.hours }` |
| `clinic.registerTitle` | 2167 | template `${t(...)} ${code} — ${name}` |
| `clinic.2dReceptionTitle` + `2dNoOnline` | 2171 | template title |
| `clinic.2dReceptionNote` | 2172 | - |
| `clinic.bookAheadTitle` | 2175 | template `${t(...)} ${code} — ${name}` |
| `clinic.copyLinkTitle` | 2191 | `{ code: selected.code, name: selected.nameVi }` |
| `clinic.roomListTitle` | 2212 | `aria-label` của `section#clinic-room-list` |
| `clinic.listCount` | 2215 (h3), 2262 (ul aria-label) | `{ n: count hoặc "n/total" }` |
| `clinic.sortRelevance` / `sortMapOrder` / `sortStatus` | 2248-2249 | `{ label: LIST_SORTS…label }` |
| `clinic.waitCardLine` | 2293 | `{ n: room.queueNow, mins: room.waitMins }` |
| `clinic.emptyOpen` / `emptySearch` | 2307-2308 | - |
| `clinic.footerNote` | 2319 | - (Link `clinic.opdQueue` giữ nguyên sau) |

Ghi chú câu chữ (trung thực):
- `waitPanelLine`: 2 nhánh literal (busy "chờ lâu ~M phút" / thường "chờ ~M phút") gộp còn 1 call `waitPanelLine` đúng như bảng batch2 (2D:2068,2069 → 1 template). Ý "chờ lâu" vẫn còn: badge `waitBusyBadge` ngay trên + màu đỏ của `waitTone`. Vì vậy v79 census dòng queue/wait 25→24 (ghi chú trong harness).
- `2dBookingNotice` / `2dClosedNotice`: thay `<p>` có `<strong>` bằng key phẳng (mất thẻ nhấn mạnh; nội dung câu đầy đủ giữ nguyên).
- `roomListTitle` dùng làm `aria-label` cho section danh sách phòng (trước đó section không có nhãn); `listCount` dùng cho heading + `aria-label` của `<ul>`.
- `2dNoOnline` dùng trong title nút Tiếp đón (site 2171; batch2 ghi 2D:2080,2166 — 2080 nay là `2dBookingNotice` trọn câu).
- Không áp key vào dữ liệu/địa danh: tên khoa/phòng, `ZONE_LABELS`, `CATEGORY_LABELS`, `Công thức` giữ nguyên.

## 3. Chứng minh (đọc dict thật EN+HI từng site)

| Harness | Kết quả | exit |
|---|---|---|
| `clinic2d_v82_i18n.mjs` (đọc dict thật, in từng site/key/EN/HI; pin 91 key/105 site; không nới tiêu chí) | **30/30 PASS** — `APPLIED_SITES=105 DISTINCT_KEYS=91`, missing EN/HI=0, EN≠HI, EN no VI, HI Devanagari | 0 |
| `clinic2d_v83_consistency.mjs` (key 2D↔3D; 3D lane cũng vừa adopt 45 key nên cập nhật EXEMPT/PENDING) | **33/33 PASS** | 0 |
| `clinic2d_v79_regress.mjs` (BN-2 markers key hoá, census 24) | **20/20 PASS** (markers=8, census=24) | 0 |
| `clinic2d_v85_parity.mjs` (copy-link kiểm key thay literal) | **27/27 PASS** | 0 |
| `clinic2d_classic_landmarks_v80.mjs` | **8/8 PASS** | 0 |
| `clinic2d_v87_shortcuts.mjs` (title kiểm key+EN value; token pool từ i18n) | **79/79 PASS** | 0 |
| `tsc --noEmit` toàn project | **0** (`TSC_EXIT=0`) | 0 |
| eslint 7 file sở hữu (`Clinic2DClient.tsx`, `classic/page.tsx`, `clinic2d-data.ts`, `clinic3d/{scenery,furniture3d,furnitureSpec,sceneSpec}`) | **0** (`ESLINT_EXIT=0`) | 0 |

## 4. Control âm (mutation file copy scratch, repo không đổi)

| Control | Mutation | Kết quả |
|---|---|---|
| v82-A | `t("clinic.emptyOpen")` → literal | **28/30 FAIL**: sites 104≠105, aggregate `emptyOpen:0` | exit 1 |
| v82-B | bỏ EN `clinic.emptyOpen` trong i18n copy | **26/30 FAIL**: missing EN=1, parity lệch | exit 1 |
| v83-A | `{t("clinic.2dReceptionNote")}` → literal | **31/33 FAIL**: missing key + 2D-only gate | exit 1 |
| v79-A | `{t("clinic.footerNote")}` → literal không marker | **17/20 FAIL**: markers=6≠8, census=23≠24 | exit 1 |
| v85-A | `t("clinic.filterZone")` → literal | **26/27 FAIL**: filter keys gate | exit 1 |
| v87-A | xoá `case "Enter"` | **76/79 FAIL**: Enter proof + promise enter/mapfocus | exit 1 |

## 5. Lệnh tái lập

```
cd frontend
node ../HANDOFF_SWARM_RESET_2026-12-16/clinic2d_v82_i18n.mjs       # 30/30 (105 site / 91 key)
node ../HANDOFF_SWARM_RESET_2026-12-16/clinic2d_v83_consistency.mjs # 33/33
node ../HANDOFF_SWARM_RESET_2026-12-16/clinic2d_v79_regress.mjs     # 20/20
node ../HANDOFF_SWARM_RESET_2026-12-16/clinic2d_v85_parity.mjs      # 27/27
node ../HANDOFF_SWARM_RESET_2026-12-16/clinic2d_classic_landmarks_v80.mjs # 8/8
node ../HANDOFF_SWARM_RESET_2026-12-16/clinic2d_v87_shortcuts.mjs   # 79/79
node node_modules/typescript/bin/tsc --noEmit                        # 0
node node_modules/eslint/bin/eslint.js app/clinic-2d/Clinic2DClient.tsx app/clinic-2d/classic/page.tsx lib/clinic2d-data.ts app/clinic-2d/clinic3d/{scenery.tsx,furniture3d.tsx,furnitureSpec.ts,sceneSpec.ts} # 0
```
