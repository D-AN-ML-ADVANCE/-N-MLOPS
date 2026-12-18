# 3D lane v66 (hoàn tất) — inherit verify + defect `f` + gate/report

Ngày: 2026-12-18 · Lane **SCENE-3D** · Repo `frontend/`
Chỉ sửa **`app/clinic-2d/Clinic3DClient.tsx`** (cộng file harness/report trong scratch & HANDOFF).
Không sửa `lib/i18n.tsx`, `lib/clinic-shared.ts`, `Clinic2DClient.tsx`, `components/**`, `app/globals.css`.
Không browser, không `next build`, không xoá `.next/lock`, không claim GPU runtime.

## 0. Hash / kích thước

| File | Trước (v66 inherit) | Sau (v68 final) |
|---|---|---|
| `app/clinic-2d/Clinic3DClient.tsx` | `bc782503998ff597…` (1231 wc / 1232 editor, 85911 chars) | **`fabbe70855a42868…`** (1254 wc / 1255 editor, 87026 chars) |
| 7 file `clinic3d/*` (cameraRig, ClinicScene, ClinicSceneR3F, scenery, furniture3d, sparkLayer, controls) | — | không đổi (xem §5) |
| `lib/i18n.tsx` | `2d7e3fa4…` lúc nhận lane | **`d9de4e26…`** (lane khác đang sửa song song; không phải do lane 3D) |
| `app/globals.css` | `e0d8e6ad4d8ad2ee` | `e0d8e6ad4d8ad2ee` |
| `lib/clinic-shared.ts` | `408e1857b4b86a28` | `408e1857b4b86a28` |
| `app/clinic-2d/Clinic2DClient.tsx` | `5db8464a…` lúc nhận lane | `1bbec7c8…` (lane 2D sửa song song) |

## 1. KIỂM INHERIT (bước 1) — TRƯỚC khi sửa `f`

### 1.1 Sweep palette (EXACT-only) — proof `v68_palette_proof.mjs`

- **Hex thật** đọc từ `node_modules/tailwindcss/theme.css` + `app/globals.css`: **12/12 cặp khớp tuyệt đối**.
- **Before → interim byte-exact**: `v66-before-Clinic3DClient.tsx` (`d9dbe34a`, 85759 chars) + 12 regex mapping
  = `ae9a051da81f2745…` (85889 chars) — đúng hash sweep đã báo ở v66.
- **Interim → preF**: chỉ khác **22 cặp dòng i18n** (`t("clinic.…")`), 0 dòng lạ.
- **Token counts sau sweep** (old = 0 hết): `bg-canvas` 27 · `bg-surface` 24 · `bg-surface-muted` 26 ·
  `border-border` 8 · `border-border-strong` 26 · `text-ink` 1 · `text-ink-muted` 33 · `text-ink-subtle` 8 ·
  `bg-primary` 11 · `bg-primary-hover` 4 · `text-warning` 1 · `text-success` 3 — tổng **172 thay / 12 class**.
- **Không class ngoài mapping bị đổi**: multiset token màu `map(before) == current` (109 token), gồm cả
  opacity variant (`bg-white/95`=10), COLLAPSE (`text-slate-700`=19, `text-slate-800`=16…),
  `focus-visible:ring-emerald-500`=27, `text-white`=27… **69 distinct / 225 occurrence bỏ qua, giữ nguyên**.
- **Contrast token-aware**: 55 cặp before == after y hệt; 0 cặp < 3:1; 1 cặp < 4.5:1 có từ trước
  (`white #ffffff` trên `emerald-600 #009966` = 3.65:1, không thuộc mapping).
- **Control âm**: A revert 1 class → pinned-count FAIL; A2 sửa class ngoài i18n → i18n-only diff FAIL;
  B đổi `--color-ink-muted` → hex FAIL; C opacity variant không bị match.
- Proof: **35/35 PASS, EXIT 0**.

### 1.2 Keys `clinic.*` — verify trên dict THẬT (`v68_i18n_verify.js`)

- **45 dòng / 47 call** `t("clinic.…")`, **38 key unique** (20 batch1 + 18 batch2) — mọi key tồn tại trong
  cả `en` + `hi`, `translate()` == dict, EN không có dấu tiếng Việt, HI != EN.
- `clinic.resultsCount` dùng đúng 1 lần với `{ n: matches.length }`; interpolate ra `48 matching rooms` / `48 मेल खाते कक्ष`.
- **8 occurrence "minh họa"** còn nguyên; 0 literal P1 nguồn còn sót; data literal (`Cánh Tây`…) vẫn không key.
- Chạy lại sau khi `lib/i18n.tsx` đổi do lane khác (`d9de4e26`): vẫn **13/13 PASS + 3/3 control PASS**.

## 2. SỬA DEFECT `f` (chọn phương án THÊM HANDLER, giữ `aria-keyshortcuts="f"`)

Thay vì bỏ thuộc tính/help, thêm handler đúng ngữ cảnh giống 2D:

1. Tách helper module-scope `toggleMapFullscreen(section, wrapper)` dùng chung cho nút fullscreen và phím.
2. Trong effect `keydown` toàn cục (đã có typing guard INPUT/TEXTAREA/SELECT/contentEditable):
   - `Escape` khi `document.fullscreenElement` → `exitFullscreen()` (browser vẫn tự thoát native; có handler tường minh).
   - `f`/`F` (không Alt/Ctrl/Meta) → chỉ toggle khi `mapSectionRef.current` chứa `e.target` hoặc
     `document.activeElement` (hoặc chính section đang fullscreen). Header search / body / room list ngoài map
     → không cướp phím.
3. `toggleFullscreen()` của nút map gọi helper chung (hành vi nút không đổi).

**Harness** `v68_f_fullscreen_harness.js` (extract REAL handler + helper, transpile bằng TypeScript repo,
chạy trên mock focus/fullscreen — không browser):

| Case | Kỳ vọng | Kết quả |
|---|---|---|
| F1 `f` khi `target=INPUT` (đang gõ) | không toggle | requestFullscreen=0, preventDefault=0 |
| F2 `F` khi wrapper được focus | toggle vào | preventDefault=1, requestFullscreen=1, vào fullscreen |
| F3 `f` khi đang fullscreen + focus trong map | toggle ra | preventDefault=1, exitFullscreen=1 |
| F4 `f` khi focus ở body (ngoài map) | không toggle | 0 |
| F5 `Ctrl+f` khi map focus | không toggle (chừa chord browser) | 0 |
| F6 `Escape` khi fullscreen | thoát fullscreen | exitFullscreen=1 |
| F7 static wiring | còn `aria-keyshortcuts="f"`, help "f toàn màn hình", `onClick={toggleFullscreen}` | PASS |
| N1 control âm: bỏ khối handler `f` | F2 predicate FAIL | requestFullscreen=0 |
| N2 control âm: bỏ khối `Escape` | F6 predicate FAIL | exitFullscreen=0 |

**9/9 PASS, EXIT 0**. Phần verify tĩnh: wiring/aria/help; phần chạy: chỉ handler trích xuất, không claim browser.

## 3. Gate sau sửa (tất cả EXIT 0)

| Suite | Kết quả | Log |
|---|---|---|
| 43/43 regression (baseline hash mới `fabbe708`, 1255/1254 dòng) | **43/43 PASS** | `v68-final-regress.log` |
| Context loss/restore latch (L1–L5, M1, W1–W6) | **12 PASS, FAIL=0** | `v68-final-latch.log` |
| rAF coalescing | **19/19 PASS** | `v68-final-raf.log` |
| Allocation probes | **12/12 PASS** | `v68-final-alloc.log` |
| Dispose idempotency | **18/18 PASS** | `v68-final-dispose.log` |
| Cross-id 2D↔3D (48/48 phòng, 12 check) | **12/12 PASS** | `v68-final-crossid.log` |
| Shared equivalence (minh họa=8) | **8/8 PASS** | `v68-final-equiv.log` |
| Canvas a11y census | **26/26 PASS** | `v68-final-canvas.log` |
| SkipLink + main | **13/13 PASS** | `v68-final-skip.log` |
| i18n keys (live dict) | **13/13 PASS + 3/3 control** | `v67-i18n-final.log` |
| Palette EXACT-only + controls | **35/35 PASS** | `v68-final-proof.log` |
| `f`/Esc fullscreen harness + controls | **9/9 PASS** | `v68-final-fkey.log` |
| `tsc --noEmit` toàn project | **EXIT 0, 0 dòng** | `v68-tsc.log` |
| `eslint` 10 file lane 3D (8 file lõi + 2 spec) | **EXIT 0, 0 dòng** | `v68-eslint.log` |

## 4. Bảng class → token & danh sách bỏ qua (tóm tắt; đầy đủ ở `3D_VONG66_PALETTE_REPORT.md`)

| Class cũ | Token | Số lần |
|---|---|---:|
| `bg-slate-50` | `bg-canvas` | 27 |
| `bg-white` | `bg-surface` | 24 |
| `bg-slate-100` | `bg-surface-muted` | 26 |
| `border-slate-200` | `border-border` | 8 |
| `border-slate-300` | `border-border-strong` | 26 |
| `text-slate-900` | `text-ink` | 1 |
| `text-slate-600` | `text-ink-muted` | 33 |
| `text-slate-500` | `text-ink-subtle` | 8 |
| `bg-emerald-700` | `bg-primary` | 11 |
| `bg-emerald-800` | `bg-primary-hover` | 4 |
| `text-amber-800` | `text-warning` | 1 |
| `text-emerald-700` | `text-success` | 3 |

Bỏ qua (không đổi): toàn bộ opacity variant (`bg-white/95`, `bg-white/90`, `bg-violet-50/70`…),
COLLAPSE khác sắc độ (`text-slate-700`=19, `text-slate-800`=16, `text-amber-900`=6, `bg-slate-900`=5,
`text-violet-900`=4, `active:bg-emerald-900`=4…), ring/focus chưa exact (`focus-visible:ring-emerald-500`=27,
`focus:ring-emerald-500`=8, `focus-visible:ring-violet-600`=4…), class chưa có token (`bg-emerald-50`=4,
`bg-amber-50`=4, `bg-red-50`=2, `border-amber-300`=2…), `text-white`=27, v.v. — **69 distinct / 225 occ**.

## 5. Hash 8 file lane 3D sau cùng

```
fabbe70855a42868  app/clinic-2d/Clinic3DClient.tsx   (sửa `f`; sweep + i18n giữ nguyên từ inherit)
4e6ba0e7f1cb7a9d  app/clinic-2d/clinic3d/ClinicScene.tsx
9c62c29b42eecf64  app/clinic-2d/clinic3d/ClinicSceneR3F.tsx
203c29a31596ada3  app/clinic-2d/clinic3d/scenery.tsx
0f59bdfb9468d324  app/clinic-2d/clinic3d/furniture3d.tsx
7c6eaa60e6c94b08  app/clinic-2d/clinic3d/sparkLayer.tsx
89b983b6870c107b  app/clinic-2d/clinic3d/cameraRig.tsx
7b69d11df66c8679  app/clinic-2d/clinic3d/controls.ts
```

Ghi chú: `clinic3d/furnitureSpec.ts`, `sceneSpec.ts` không chứa class màu, hash không đổi.
Không claim browser/GPU runtime; contrast tính từ hex thật trong `theme.css`/`globals.css`.
