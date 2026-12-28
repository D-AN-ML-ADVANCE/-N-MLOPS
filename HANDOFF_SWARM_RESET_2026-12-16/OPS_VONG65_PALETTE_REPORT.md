# OPS vòng 65 — PALETTE SWEEP EXACT-ONLY cho admin / doctor / hospital

Ngày: 2026-12-18 (+07) · Lane UI-OPS · Repo `frontend/`
Không browser, không `next build`, không sửa `lib/i18n.tsx` / `app/globals.css`.
Quy tắc: đúng 12-class MAP của pilot 2D/3D (`clinic2d_v84_palette_sweep.mjs`), chỉ thay khi hex
swatch Tailwind v4 == hex token khai báo trong `globals.css`; bỏ opacity variant, mọi COLLAPSE,
class chưa có token, và màu ngữ nghĩa rose/red/amber (trừ `text-amber-800` exact→`text-warning` đúng pilot).

## 0. Hash
| File | Trước | Sau | Thay |
|---|---|---|---:|
| app/admin/page.tsx | `58cc8461…` | **`3278966c…`** | 108 |
| app/doctor/page.tsx | `e575168b…` | **`1f1ff60a…`** | 77 |
| app/hospital/page.tsx | `4bd1c5b2…` | **`f9d6b689…`** | 89 |
| app/globals.css | `e0d8e6ad…` | không đổi | 0 |
| lib/i18n.tsx (A11y) | — | `a9285170…` (parity 452/452 lúc đo cuối) | không chạm |

Full: admin `3278966cbfcbb2be9fed509878b71cee74e106a79cde352505e579e0956e8d3c`,
doctor `1f1ff60a68ab58f6c18d22f8723362279c677da27052e842c3f84e4cdc12bfbb`,
hospital `f9d6b689b8377f7fac8b0f1010249a5ad51d251ce60380d08185c193148da26a`.
Tổng: **274 thay / 12 class**.

## 1. Bảng class → token → số lần (theo file)

Hex proof (đọc thật `node_modules/tailwindcss/theme.css` oklch→sRGB và `app/globals.css`): **12/12 YES**.
| Class cũ | Token mới | Hex cũ = token | admin | doctor | hospital | Tổng |
|---|---|---|---:|---:|---:|---:|
| `bg-slate-50` | `bg-canvas` | `#f8fafc` | 5 | 3 | 2 | 10 |
| `bg-white` | `bg-surface` | `#ffffff` | 19 | 10 | 19 | 48 |
| `bg-slate-100` | `bg-surface-muted` | `#f1f5f9` | 3 | 5 | 2 | 10 |
| `border-slate-200` | `border-border` | `#e2e8f0` | 23 | 11 | 22 | 56 |
| `border-slate-300` | `border-border-strong` | `#cad5e2` | 0 | 0 | 2 | 2 |
| `text-slate-900` | `text-ink` | `#0f172b` | 7 | 9 | 13 | 29 |
| `text-slate-600` | `text-ink-muted` | `#45556c` | 15 | 14 | 5 | 34 |
| `text-slate-500` | `text-ink-subtle` | `#62748e` | 30 | 18 | 22 | 70 |
| `bg-emerald-700` | `bg-primary` | `#007a55` | 0 | 1 | 0 | 1 |
| `bg-emerald-800` | `bg-primary-hover` | `#006045` | 0 | 1 | 0 | 1 |
| `text-amber-800` | `text-warning` | `#973c00` | 4 | 3 | 0 | 7 |
| `text-emerald-700` | `text-success` | `#007a55` | 2 | 2 | 2 | 6 |
| | | **TỔNG** | **108** | **77** | **89** | **274** |

Variant được giữ tiền tố (`hover:`, `placeholder:`, …); opacity `/NN` không khớp regex nên bỏ qua.

## 2. Bằng chứng (`proof66.cjs`, 63/63 PASS, `PROOF66_EXIT:0`)
- **Before→after byte-exact** từng file: áp đúng 12 regex lên snapshot trước → trùng byte với file sau (`diffChars=0`).
- **Pinned counts**: mỗi file 0 class cũ còn lại, token mới đúng số lần; control âm revert 1 `bg-canvas` →
  `bg-slate-50` làm byte-exact FAIL.
- **Contrast token-aware**: multiset cặp `(bgHex, fgHex, ratio)` trước == sau:
  admin 22/22, doctor 27/27, hospital 25/25 cặp. 0 cặp < 3:1.
  - Còn cặp < 4.5:1 có từ trước, không do sweep: admin 2 (`amber-600` on `amber-50` 3.09; `white` on `amber-600` 3.20);
    doctor 2 (`ink-subtle` on `surface-muted` 4.35; `emerald-600` on `emerald-50` 3.47);
    hospital 2 (`ink-subtle` on `surface-muted` 4.35; `amber-600` on `amber-50` 3.09).
- **0 class ngoài mapping bị đổi**: skipped tokens before==after; control âm đổi `--color-ink-muted` thành
  `#000000` → hex proof FAIL; opacity variant `bg-white/95` giữ nguyên.
- **Prove65 / prove65_i18n** chạy lại sau sweep: đều `EXIT:0` (56 PASS / 146 PASS; parity 452/452 lúc cuối).

## 3. Danh sách BỎ QUA (color token, không đổi)

### 3.1. Opacity variant (toàn bộ `/NN` bị bỏ)
- admin (9 distinct): `bg-slate-50/60`×2, `border-slate-200/80`, `bg-white/95`, `bg-amber-50/70`,
  `bg-emerald-50/60`, `bg-slate-50/30`, `hover:bg-slate-50/50`, `bg-slate-50/40`, `bg-amber-50/50`.
- doctor (9): `bg-blue-50/60`×2, `border-slate-200/80`, `bg-white/95`, `border-blue-600/20`,
  `shadow-blue-500/5`, `bg-blue-50/80`, `border-blue-200/60`, `bg-slate-50/70`, `hover:bg-slate-50/50`.
- hospital (1): `bg-slate-950/40`.

### 3.2. COLLAPSE / chưa có token / màu ngữ nghĩa cố ý (bỏ qua)
Tổng skipped color token: admin **47 distinct / 102 occ**, doctor **54 / 113**, hospital **25 / 76**.
- **Neutral COLLAPSE**: `text-slate-950`×12/1/1, `text-slate-700`×7/4/2, `text-slate-800`×4/2/0,
  `border-slate-100`×8/2/0, `divide-slate-100`×2/2/0, `bg-slate-200`×1/1/0, `bg-slate-950`×1/0/0.
- **State/chưa token**: `text-blue-600`×5/6/3, `text-blue-700`×2/5/0, `text-blue-800`×0/1/0,
  `bg-blue-600`×1/4/4, `hover:bg-blue-700`×1/2/4, `bg-blue-500`×1/0/0, `text-indigo-600`×1/0/0,
  `bg-blue-50`×2/3/0, `border-blue-200`×0/4/0, `focus-visible:ring-blue-500`×3/12/12,
  `focus:border-blue-500`×0/0/10, `focus:ring-blue-100`×0/0/10, `hover:border-blue-300`×0/1/4,
  `hover:text-blue-600`×0/1/4, `hover:text-blue-700`×0/0/2, `border-blue-600`×0/2/0,
  `hover:bg-blue-100`×0/2/0, `border-blue-100`×0/1/0.
- **Màu ngữ nghĩa cố ý (giữ nguyên)**: `bg-rose-50`, `border-rose-200/300`, `text-rose-600/700/800`,
  `hover:bg-rose-100`, `hover:text-rose-600`, `focus-visible:ring-rose-400`, `bg-pink-50`, `border-pink-200`,
  `text-pink-700`, `bg-amber-50/100`, `bg-amber-500/600`, `hover:bg-amber-700`, `border-amber-200`,
  `text-amber-600/700/900`, `bg-emerald-50/100/500/600`, `text-emerald-600/800`, `border-emerald-200`,
  `shadow-emerald-200`, `text-white`.

## 4. Gate Ops (source sau sweep)
- DB copy mới: `backend/queueless.db` sha `6ac57f96…` == `uiops66/test.db`.
- Backend một tiến trình port **8075**.
- `probe66.py`: EXIT 0 — 3 login, 7×401, call/consult/complete 200, double-complete 409, skip/requeue 409/409,
  overview/department-load/analytics sạch.
- `export66.py` seed "V66 Test" phone 9999999992: EXIT 0 fails=[] — ca A 173 B (9 cột, 1 row, IST,
  không cell `= + @`), ca B 91 B header-only.
- `audit51/53/54/55/56/57c/58`: tất cả EXIT 0 fails=[].
- `census61`: EXIT 0 (9 write action state+finally+401; doctor 1/1/5; hospital 6/6; admin 0).
- `measure50`: **TOTAL=17 MISSING=0**.
- `content_integrity`: **OK** (0 placeholder, 0 mojibake).
- `tsc --noEmit` toàn project: **EXIT 0**, 0 dòng, 53 s.
- `eslint` 3 file: **EXIT 0**, 0 dòng, 86 s.
- Cleanup: `kill -TERM 90182` (lệnh riêng) → `PGREP_8075_EMPTY`, `PORT_8075_HTTP:000`, `PORT_8075_DOWN`.

## 5. Artifacts
`$JCODE_SCRATCH_DIR/uiops66/`: `sweep66.out`, `proof66.out`, `prove65*.out`, `probe66.out`, `export66.out`,
`audit*.out`, `census61.out`, `measure50.out`, `content66.out`, `tsc66.log`, `eslint66.log`,
`hashes66-before.txt`, `hashes66-after.txt`, `hashes66-final.txt`, `db66-sha.txt`.
