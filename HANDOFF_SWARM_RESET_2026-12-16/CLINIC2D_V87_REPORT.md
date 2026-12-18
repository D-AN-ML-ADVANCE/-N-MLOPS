# CLINIC2D V87 — AUDIT TRUNG THỰC `aria-keyshortcuts` (KHAI BÁO ↔ HANDLER)

Ngày: 2026-12-18 · Lane: CLINIC2D · Repo: `frontend/`
Phạm vi sửa: `app/clinic-2d/Clinic2DClient.tsx` + harness `HANDOFF.../clinic2d_v87_shortcuts.mjs`.
Không sửa `lib/i18n.tsx`, `lib/clinic-shared.ts`, `Clinic3DClient.tsx`, `components/**`, `app/globals.css`.
Không `next build`, không browser (mọi kết luận là static/AST + transpile-execute).

## 0. Hash (sha256, 16 ký tự đầu)

| File | TRƯỚC | SAU |
|---|---|---|
| `app/clinic-2d/Clinic2DClient.tsx` | **5db8464a** | **1bbec7c8** |
| `clinic2d_v87_shortcuts.mjs` (harness) | bản cũ 201 dòng/49 test (không ghi hash trước khi ghi đè) | **03aca834** (bản mới 341 dòng/79 test) |
| `lib/i18n.tsx` (lane khác, chỉ đọc) | 2d7e3fa4 → d9de4e26 (lane i18n batch2 trong lúc chạy) | d9de4e26 |
| `Clinic3DClient.tsx` (lane 3D, chỉ đọc) | bc782503 → fabbe708 (lane 3D) | fabbe708 |

(`classic/page.tsx` **63143fbf**, `lib/clinic2d-data.ts` **7a8b8f75** — không đổi.)

## 1. Bảng kiểm trung thực: KHAI BÁO → HANDLER THẬT → CHẶN KHI GÕ → PHẠM VI

| Khai báo (nguồn) | Phím hứa | Handler thật (chứng minh) | Chặn khi gõ trong input? | Phạm vi | Trung thực? |
|---|---|---|---|---|---|
| `onKey` `window.addEventListener("keydown")` (dòng ~967) | `/` | `searchRef.focus()+select()` + `preventDefault` — execute test | CÓ: `INPUT/TEXTAREA/SELECT/contentEditable` → return | toàn trang | ✅ |
| `onKey` (window) | `Ctrl+K` / `Cmd+K` (`toLowerCase`) | như trên — execute test (Ctrl, Cmd, Ctrl+Shift+K) | CÓ (INPUT bị bỏ qua) | toàn trang | ✅ |
| `aria-keyshortcuts="f"` + title `(f, Esc để thoát)` | `f` | `handleSvgKeyDown` case `"f"/"F"` → `toggleFullscreen()` | n/a (map focus; input ngoài `<svg>`) | focus `<svg>` | ✅ (guard chặn bubble từ `<g>` phòng) |
| `aria-keyshortcuts="+"` + title `(+)` | `+` (và `=`) | case `"+"`/`"="` → `zoomCentered(0.75)` | n/a | focus `<svg>` | ✅ |
| `aria-keyshortcuts="-"` + title `(-)` | `-` (và `_`) | case `"-"`/`"_"` → `zoomCentered(1.33)` | n/a | focus `<svg>` | ✅ |
| `aria-keyshortcuts="0"` + title `(0)` | `0` (và `Home`) | case `"0"`/`"Home"` → `setView(FULL_VIEW)` | n/a | focus `<svg>` | ✅ |
| `#clinic2d-kb-help` + aria-label svg | mũi tên | case `ArrowLeft/Right/Up/Down` → `panBy` | n/a | focus `<svg>` | ✅ |
| `#clinic2d-kb-help` | phím cách (Space) | `handleRoomKeyDown` `" "` → `selectRoom` | n/a | focus phòng `<g role=button>` | ✅ |
| `#clinic2d-kb-help` | Enter (phòng) | `handleRoomKeyDown` `"Enter"` → `selectRoom` | n/a | focus phòng `<g>` | ✅ |
| **aria-label svg** `…Enter để chọn phòng.` + **i18n `clinic.hint2d` EN/HI** `Enter selects a room when the map is focused` | **Enter (bản đồ)** | **TRƯỚC: KHÔNG CÓ case "Enter" trong `handleSvgKeyDown` → hứa suông.** SAU: case `"Enter"` → `selectRoom(sortedMatches[0].id)` (+ `preventDefault`, guard chặn bubble từ `<g>`) | n/a | focus `<svg>` | ✅ SAU SỬA |
| title `Thoát toàn màn hình (Esc)`, `(f, Esc để thoát)` | Esc | **Browser-native** (fullscreen trên `mapSectionRef`); không có JS Escape handler (cố ý, đã assert) | n/a | chỉ khi đang fullscreen | ✅ (ghi rõ là browser-native, không test browser được) |
| title `Nhấn / để tìm phòng` (kbd) | `/` | `onKey` window `/` | CÓ | toàn trang | ✅ |
| `#clinic2d-kb-help` | nhấp đúp / chạm hai lần | `onDoubleClick` (execute: `zoomAt 0.6` tại điểm, chặn double sau double-tap 600ms) + nhánh double-tap trong `onPointerUp` (300ms/40px) | n/a | `<svg>` | ✅ (double-click execute; double-tap static) |
| `#clinic2d-kb-help` | Tab đến phòng | phòng `<g role="button" tabIndex={dim ? -1 : 0} onKeyDown>` | n/a | native | ✅ (static) |
| `#clinic2d-kb-help` | danh sách phòng bằng bàn phím | `<li><button type="button" onClick={() => selectRoom(room.id)}>` | n/a | native | ✅ (static) |
| `clinic.hint2d` EN/HI | hai ngón / cuộn chuột | `onPointerMove` pinch (2 pointer, dist ratio) + wheel listener `{passive:false}` → `zoomAt` | n/a | `<svg>` | ✅ (static) |
| `clinic.hint2d` EN/HI | chạm phòng | `<g onClick>` (guard `dragRef.moved`) | n/a | `<svg>` | ✅ (static + room handler execute) |

**Kết luận audit:** 1 phím hứa suông duy nhất: **Enter khi bản đồ (svg) đang focus** (khai báo ở `aria-label` svg VI + `clinic.hint2d` EN/HI). Các phím `/`, Ctrl/Cmd+K, `f`, `+`/`-`, `0`/`Home`, mũi tên, Enter/Space ở phòng, Tab, Esc đều có đường chạy thật như bảng. Esc là hành vi browser-native, không phải handler JS.

## 2. Sửa (chỉ thêm handler cho phím đã hứa, không đổi hành vi khác)

`app/clinic-2d/Clinic2DClient.tsx` — `handleSvgKeyDown`:
- guard bubble: `(f/F/Home/Enter) && tagName !== "svg"` → return (chặn Enter từ phòng `<g>` bị svg xử lý trùng, giữ nguyên hành vi phòng).
- thêm `case "Enter": if (sortedMatches[0]) { e.preventDefault(); selectRoom(sortedMatches[0].id); } break;`
  cùng quy ước với Enter trong ô tìm kiếm (`selectRoom(sortedMatches[0].id)`); 0 kết quả → no-op.

## 3. Đo TRƯỚC / SAU

| Đo | Trước | Sau |
|---|---|---|
| v87 harness (bản cũ 201 dòng, 49 test) | 49/49 PASS (không có test Enter) | — |
| v87 harness (bản mới, 79 test, thêm Enter + cổng "mọi token hứa phải có proof") | **bản clone y hệt pre-fix (`ctrl_A`) → 76/79 FAIL** | **79/79 PASS**, exit 0 |
| Token hứa được phân tích từ source+i18n | 16 | 16, tất cả có proof PASS |
| `tsc --noEmit` toàn project | — | **0** (`TSC_EXIT=0`) |
| eslint 7 file sở hữu (`Clinic2DClient.tsx`, `classic/page.tsx`, `lib/clinic2d-data.ts`, `clinic3d/scenery.tsx`, `furniture3d.tsx`, `furnitureSpec.ts`, `sceneSpec.ts`) | — | **0** (`ESLINT_EXIT=0`) |

Hồi quy sau sửa (đều đọc source thật, chạy sau khi sửa):

| Harness | Kết quả | exit |
|---|---|---|
| `clinic2d_v82_i18n.mjs` | 30/30 PASS | 0 |
| `clinic2d_v83_consistency.mjs` | 33/33 PASS | 0 |
| `clinic2d_v79_regress.mjs` | 20/20 PASS | 0 |
| `clinic2d_v85_parity.mjs` | 27/27 PASS | 0 |
| `clinic2d_classic_landmarks_v80.mjs` | 8/8 PASS | 0 |
| `a11y_v85_regress.mjs` | assertions 32, failures 0 | 0 |

## 4. Control âm (mutation, file copy trong scratch, repo không đổi)

| Control | Mutation | Kết quả |
|---|---|---|
| A | xoá `case "Enter"` (tương đương bản pre-fix) | **76/79 — FAIL** (`svg Enter: selectRoom...`, `promise "enter"`, `promise "mapfocus"`), exit 1 |
| B | bỏ typing guard (`if (typing) return`) | **72/79 — FAIL** (4 phím `/` trong input/textarea/select/contentEditable + Ctrl+K input + static guard + `promise "search"`), exit 1 |
| C | xoá `case "f"` | **76/79 — FAIL** (`svg 'f'/'F'`, `promise "fullscreen"`), exit 1 |
| D | khai báo thừa `aria-keyshortcuts="0 Escape"` (không có handler/proof) | **74/80 — FAIL** (`unclassified aria-keyshortcuts value "0 Escape"` + exact-set + proof tokens), exit 1 |

## 5. Ghi chú trung thực khác

- Harness tự nó từng **mù** với phím Enter: bản cũ 49/49 nhưng không test Enter. Bản mới thêm 30 test (Enter map, Enter guard, Enter no-match, double-click execute, wiring chuột/cảm ứng/Tab/list, cổng token→proof) nên lỗi không thể tái lặp âm thầm.
- `clinic.hint2d` (i18n, lane khác sở hữu) KHÔNG bị sửa; câu chữ giữ nguyên và nay đã có handler thật. Nếu sau này sửa câu chữ hint2d cần chạy lại `clinic2d_v87_shortcuts.mjs`.
- `aria-keyshortcuts` trên nút zoom/fullscreen/home gắn với shortcut toàn cục theo spec; ở 2D chúng chỉ chạy khi `<svg>` focus (help text nói rõ "chọn bản đồ"). Đây là phạm vi đã ghi nhận, không phải hứa suông.
- Không có browser: Esc-to-exit-fullscreen, double-tap thực tế, screen-reader announcement không đo được; chỉ chứng minh bằng code path + spec browser.

## 6. Lệnh tái lập

```
cd frontend
node ../HANDOFF_SWARM_RESET_2026-12-16/clinic2d_v87_shortcuts.mjs                     # 79/79
node node_modules/typescript/bin/tsc --noEmit                                          # 0
node node_modules/eslint/bin/eslint.js app/clinic-2d/Clinic2DClient.tsx app/clinic-2d/classic/page.tsx lib/clinic2d-data.ts app/clinic-2d/clinic3d/{scenery.tsx,furniture3d.tsx,furnitureSpec.ts,sceneSpec.ts}  # 0
```
