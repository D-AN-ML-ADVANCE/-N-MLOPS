# 3D lane vòng66 — PALETTE SWEEP EXACT-ONLY cho `Clinic3DClient.tsx`

Ngày: 2026-12-18 · Lane scene-3d · Repo `frontend/`
Chế độ: static + execution harness. Không browser, không `next build`, `.next/lock` absent.
Chỉ sửa **`app/clinic-2d/Clinic3DClient.tsx`**; 7 file `clinic3d/*` còn lại đã census: **0 class màu cũ** → 0 thay đổi.

## 0. Kết quả

| Hạng mục | Trước | Sau |
|---|---|---|
| `Clinic3DClient.tsx` sha256 | `d9dbe34a30c6a6e1` | **`ae9a051da81f2745`** |
| Dòng / bytes | 1232 editor / 1231 wc · 85759 UTF-16 chars · 87828 bytes | 1232 / 1231 · 85889 chars · 87958 bytes |
| Class cũ đã thay | 0 | **172 thay / 12 class** (đúng bảng dưới) |
| Class không mapping bị đổi | 0 | **0** (byte-exact proof) |
| Hex đối chiếu `theme.css` ↔ `globals.css` | — | **12/12 khớp tuyệt đối** |
| Contrast pair multiset (token-aware) | 55 cặp | **55 cặp y hệt** (0 cặp < 3:1; 1 cặp < 4.5:1 là `white on emerald-600` 3.65:1, có từ trước, không thuộc mapping) |
| Proof harness | — | **31/31 PASS + 3 control âm PASS** |
| Gate hồi quy | — | 43/43; latch 12 (L1–L5 5/5); rAF 19/19; alloc 12/12; dispose 18/18; cross-id 48/48; equivalence 8/8; canvas 26/26; skip/main 13/13 |
| `tsc --noEmit` toàn project | — | **EXIT 0, 0 dòng** |
| `eslint` 8 file lane 3D | — | **EXIT 0, 0 dòng** |

## 1. Bảng class → token → số lần (EXACT)

| Class cũ | Token mới | Hex cũ | Hex token | Khớp | Số lần |
|---|---|---|---|---:|---:|
| `bg-slate-50` | `bg-canvas` | `#f8fafc` | `#f8fafc` | YES | 27 |
| `bg-white` | `bg-surface` | `#ffffff` | `#ffffff` | YES | 24 |
| `bg-slate-100` | `bg-surface-muted` | `#f1f5f9` | `#f1f5f9` | YES | 26 |
| `border-slate-200` | `border-border` | `#e2e8f0` | `#e2e8f0` | YES | 8 |
| `border-slate-300` | `border-border-strong` | `#cad5e2` | `#cad5e2` | YES | 26 |
| `text-slate-900` | `text-ink` | `#0f172b` | `#0f172b` | YES | 1 |
| `text-slate-600` | `text-ink-muted` | `#45556c` | `#45556c` | YES | 33 |
| `text-slate-500` | `text-ink-subtle` | `#62748e` | `#62748e` | YES | 8 |
| `bg-emerald-700` | `bg-primary` | `#007a55` | `#007a55` | YES | 11 |
| `bg-emerald-800` | `bg-primary-hover` | `#006045` | `#006045` | YES | 4 |
| `text-amber-800` | `text-warning` | `#973c00` | `#973c00` | YES | 1 |
| `text-emerald-700` | `text-success` | `#007a55` | `#007a55` | YES | 3 |
| | | | | **TỔNG** | **172** |

Áp bằng regex token-boundary `(?<![\w-])OLD(?![\w/-])` nên variant (`hover:`, `focus-visible:`…) được giữ
tiền tố, còn opacity `/95` bị loại khỏi match.

## 2. Bằng chứng (harness `v66_palette_proof.mjs`, log `$JCODE_SCRATCH_DIR/v66-proof.log`)

1. **Hex proof**: đọc `node_modules/tailwindcss/theme.css` thật (oklch→sRGB cùng công thức A11Y v81) và
   `app/globals.css`; 12/12 cặp hex cũ == hex token khai báo.
2. **Before→after byte-exact**: lấy snapshot `v66-before-Clinic3DClient.tsx` (`d9dbe34a`), áp đúng 12
   regex mapping → chuỗi kết quả **trùng byte-for-byte** với file hiện tại (`ae9a051d`).
3. **Pinned counts**: mỗi class cũ còn 0 occurrence; token mới đúng số lần (27/24/26/8/26/1/33/8/11/4/1/3).
4. **Không class nào khác bị đổi**: 10 token mẫu unmapped/opacity/COLLAPSE (vd `text-slate-700`=19,
   `text-slate-800`=16, `bg-white/95`=10, `text-amber-900`=6, `bg-slate-900`=5, `bg-amber-50`=4,
   `bg-emerald-50`=4, `text-red-800`=2, `border-amber-300`=2, `focus-visible:ring-emerald-500`=27)
   before == after; cộng với byte-exact ở trên.
5. **Contrast token-aware**: 55 cặp bg/text trích từ `className`; before resolve qua `theme.css`,
   after resolve qua token `globals.css`; multiset `(bgHex,fgHex,ratio)` **khớp hoàn toàn**.
6. **Control âm**:
   - A: revert 1 `bg-canvas` → `bg-slate-50` trong bản sao → predicate byte-exact **FAIL**.
   - B: đổi `--color-ink-muted` thành `#000000` trong bản sao globals → hex proof **mismatch=1 FAIL**.
   - C: `bg-white/95` (10) không bị match bởi `bg-white`, opacity variant giữ nguyên.

## 3. Danh sách BỎ QUA (không đổi)

Tổng: **69 token màu distinct / 225 occurrence** (không tính class kích thước chữ/shadow).

- **Opacity variant (bỏ qua toàn bộ)**: `bg-white/95`=10, `bg-white/90`=3, `bg-white/20`=3,
  `bg-violet-50/70`=2, `bg-slate-900/85`=2, `bg-white/60`=2, `bg-white/25`… (mọi `/NN`).
- **COLLAPSE (khác sắc độ, chưa duyệt)**: `text-slate-700`=19, `text-slate-800`=16, `text-amber-900`=6,
  `bg-slate-900`=5, `text-violet-900`=4, `active:bg-emerald-900`=4, `ring-emerald-700`=3,
  `text-emerald-900`=3, `bg-violet-700`=3, `hover:bg-violet-800`=2, `active:bg-violet-900`=2,
  `active:bg-violet-200`=2, `bg-slate-900/85`=2, `bg-green-500`=2, `bg-slate-500`=2, `bg-slate-200`=2,
  `ring-amber-300`=2, `text-red-700`=2, `border-emerald-600`=2, `text-emerald-600`=2, `text-red-800`=2,
  `hover:text-slate-800`=2, `bg-emerald-600`=1, `bg-emerald-500`=1, `text-amber-700`… .
- **Class chưa có token**: `bg-emerald-50`=4, `bg-amber-50`=4, `bg-violet-50`/`text-violet-*`,
  `bg-red-50`=2, `border-violet-200/300`, `bg-amber-100`=2, `border-amber-300`=2, `ring-*-violet-600`=4,
  `bg-emerald-600`, `bg-slate-900`, `bg-slate-500`, v.v.
- **Ring/outline focus (COLLAPSE, không exact)**: `focus-visible:ring-emerald-500`=27,
  `focus:ring-emerald-500`=8, `focus-visible:ring-violet-600`=4, `ring-emerald-700`=3, `ring-amber-300`=2,
  `focus-visible:ring-offset-*` không phải màu token (giữ nguyên).
- **Màu khác không có slot exact**: `text-white`=27, `text-amber-900`, `bg-red-50`, `bg-amber-50`,
  `text-red-700/800`, `bg-emerald-50/100`, `border-amber-300`, `text-emerald-600/900`, v.v.

## 4. Gate sau sweep (trên `ae9a051d`)

| Suite | Kết quả | Log |
|---|---|---|
| 43/43 regression (baseline hash mới) | **43/43 PASS, EXIT 0** | `v66-regress.log` |
| Latch context loss/restore | **12 PASS (L1–L5 5/5), EXIT 0** | `v66-latch.log` |
| rAF coalescing | **19/19 PASS, EXIT 0** | `v66-raf.log` |
| Allocation probes | **12/12 PASS, EXIT 0** | `v66-alloc.log` |
| Dispose idempotency | **18/18 PASS, EXIT 0** | `v66-dispose.log` |
| Cross-id 2D↔3D | **48/48 PASS, EXIT 0** | `v66-crossid.log` |
| Shared equivalence | **8/8 PASS (minh họa=8), EXIT 0** | `v66-equivalence.log` |
| Canvas a11y census | **26/26 PASS, EXIT 0** | `v66-canvas.log` |
| SkipLink + main | **13/13 PASS, EXIT 0** | `v66-skip.log` |
| Palette proof + controls | **31/31 PASS + 3/3 controls, EXIT 0** | `v66-proof.log` |
| `tsc --noEmit` toàn project | **EXIT 0, 0 dòng** | `v66-tsc.log` |
| `eslint` 8 file owned | **EXIT 0, 0 dòng** | `v66-eslint.log` |

## 5. Hash sau sweep

```
ae9a051da81f2745  app/clinic-2d/Clinic3DClient.tsx  (172 thay / 12 class)
4e6ba0e7f1cb7a9d  app/clinic-2d/clinic3d/ClinicScene.tsx
9c62c29b42eecf64  app/clinic-2d/clinic3d/ClinicSceneR3F.tsx
203c29a31596ada3  app/clinic-2d/clinic3d/scenery.tsx
0f59bdfb9468d324  app/clinic-2d/clinic3d/furniture3d.tsx
7c6eaa60e6c94b08  app/clinic-2d/clinic3d/sparkLayer.tsx
89b983b6870c107b  app/clinic-2d/clinic3d/cameraRig.tsx
7b69d11df66c8679  app/clinic-2d/clinic3d/controls.ts
```

Ghi chú: `clinic3d/furnitureSpec.ts` và `sceneSpec.ts` không chứa class màu (hash không đổi).
Không claim browser/contrast runtime; contrast là tính từ hex thật trong `theme.css`/`globals.css`.
