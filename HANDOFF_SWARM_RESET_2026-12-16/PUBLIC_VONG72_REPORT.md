# PUBLIC lane — vòng72: PALETTE SWEEP EXACT-ONLY (4 file owned)

Owner: ui-public. Ghi 2026-12-18T14:26Z. Repo `.../Hospital-Management-main/frontend`.
File owned: `app/opds/page.tsx`, `app/verify/page.tsx`, `app/check-token/page.tsx`, `app/privacy/page.tsx`.
Không sửa `lib/i18n.tsx`, `components/SkipLink.tsx`, `app/globals.css`. Không `next build`, không browser.
`.next/lock` absent suốt vòng (đầu 14:21Z, cuối 14:25Z).

## 0. Hash

| File | Trước (v71) | Sau (v72) | Thay |
|---|---|---|---:|
| `app/opds/page.tsx` | `8daef598…` | **`816b25c2…`** | 95 |
| `app/verify/page.tsx` | `25ccaa31…` | **`6cdef7f4…`** | 21 |
| `app/check-token/page.tsx` | `75339d7a…` | **`32b9453e…`** | 14 |
| `app/privacy/page.tsx` | `9f536977…` | **`89ca7070…`** | 8 |
| | | **TỔNG** | **138** |

Full: opds `816b25c23c69a379abbffa169b9f177224d5f245ae83904d82ea0e616c58bb43`,
verify `6cdef7f44e5daf8ef8955cda20fd9ba34f1cac5ae46320790cd5d00fd2a06c68`,
check-token `32b9453e48efa9025ff80c5d0b2277417bf64609f7eb27cf067c21647846d209`,
privacy `89ca7070df0396aa4758949758cd737cc70a13c34d9d01152af2545a765dff59`.

Protected (không sửa): `app/globals.css` `e0d8e6ad…`, `components/SkipLink.tsx` `f3dc44cb…`.
`lib/i18n.tsx`: đầu vòng `c42d5d62…` (parity 620 theo brief); trong lúc chạy gate lane khác ghi thành
`bdbcb934…` (parity **674**). Không phải thay đổi của lane này; audit58 chạy với `PARITY_EXPECT=674`
và pass 36/36.

## 1. ĐO TRƯỚC — `v72_palette_sweep.cjs` (mới, `node --check` 0)

Quy tắc pilot (2D 141 / 3D 172 / ops 274 / switcher 4): chỉ thay 12 cặp class→token có
swatch Tailwind v4 **trùng hex tuyệt đối** với token khai báo trong `globals.css`; regex token-boundary
`(?<![\w-])OLD(?![\w/-])` (giữ variant `hover:`/`focus-visible:`; loại opacity `/NN`).

Hex proof đọc thật `node_modules/tailwindcss/theme.css` (oklch→sRGB) + `app/globals.css`: **12/12 YES**.

### Bảng class → token → số lần

| Class cũ | Token mới | Hex cũ = token | opds | verify | check-token | privacy | Tổng |
|---|---|---|---:|---:|---:|---:|---:|
| `bg-slate-50` | `bg-canvas` | `#f8fafc` | 3 | 1 | 0 | 0 | 4 |
| `bg-white` | `bg-surface` | `#ffffff` | 13 | 3 | 3 | 1 | 20 |
| `bg-slate-100` | `bg-surface-muted` | `#f1f5f9` | 1 | 0 | 0 | 0 | 1 |
| `border-slate-200` | `border-border` | `#e2e8f0` | 22 | 4 | 2 | 1 | 29 |
| `border-slate-300` | `border-border-strong` | `#cad5e2` | 0 | 0 | 0 | 0 | 0 |
| `text-slate-900` | `text-ink` | `#0f172b` | 18 | 5 | 2 | 2 | 27 |
| `text-slate-600` | `text-ink-muted` | `#45556c` | 14 | 3 | 3 | 1 | 21 |
| `text-slate-500` | `text-ink-subtle` | `#62748e` | 22 | 4 | 4 | 3 | 33 |
| `bg-emerald-700` | `bg-primary` | `#007a55` | 0 | 0 | 0 | 0 | 0 |
| `bg-emerald-800` | `bg-primary-hover` | `#006045` | 0 | 0 | 0 | 0 | 0 |
| `text-amber-800` | `text-warning` | `#973c00` | 0 | 0 | 0 | 0 | 0 |
| `text-emerald-700` | `text-success` | `#007a55` | 2 | 1 | 0 | 0 | 3 |
| | | **TỔNG** | **95** | **21** | **14** | **8** | **138** |

Ghi chú `opds:724`: giữ nguyên `text-slate-400` trên `bg-slate-950` — `slate-400` không nằm trong
12 mapping (không có token exact); không bị đổi.

## 2. Danh sách BỎ QUA (không đổi; proof multiset before==after)

Tổng skipped: **57 token màu distinct / 197 occ** + **25 occ opacity variant** (nằm trong 57 distinct).

- **Opacity `/NN` (bỏ toàn bộ, 25 occ)**: `bg-slate-50/50`=8, `border-slate-200/70`=2, `bg-white/90`=2,
  `shadow-slate-200/50`=2, `bg-blue-100/70`, `bg-blue-50/70`, `bg-blue-200/30`, `bg-cyan-200/30`,
  `bg-slate-100/70`, `shadow-blue-500/30`, `bg-white/10`, `border-white/20`, `bg-white/20`,
  `border-slate-200/80`, `bg-slate-50/80`.
- **COLLAPSE / chưa có token**: `text-slate-950`=7, `text-slate-700`=5, `text-slate-800`=1,
  `border-slate-100`=4, `bg-slate-900`=2, `bg-slate-800`=2, `bg-slate-400`=1, `bg-slate-950`=1,
  `text-slate-400`=1 (chính là opds:724), `text-blue-600`=28, `ring-blue-500`=27, `text-blue-700`=9,
  `bg-blue-600`=9, `bg-blue-700`=5, `bg-blue-50`=5, `shadow-blue-200`=5, `border-blue-100`=3,
  `ring-blue-100`=3, `border-blue-200`=2, `border-blue-500`=2, `ring-blue-200`=2, `outline-blue-500`=2,
  `bg-blue-100` variants, `border-blue-600`=1, `bg-blue-500`=1, `text-blue-800`=1, `text-blue-400`=1,
  `bg-cyan-200/30`.
- **Màu ngữ nghĩa cố ý (rose/red/amber/emerald/white)**: `text-white`=13, `border-rose-200`=4,
  `bg-rose-50`=4, `text-rose-700`=4, `text-rose-800`=1, `bg-rose-600`=1, `bg-rose-700`=1,
  `bg-emerald-50`=3, `bg-emerald-500`=3, `border-emerald-200`=2, `border-emerald-100`=1,
  `bg-amber-50`=1, `text-amber-700`=1, `border-amber-200`=1, `bg-amber-500`=1,
  `border-white`=1.

Không có `red-*` (đã đổi rose ở v71) và không có `text-amber-800` trong 4 file.

## 3. Bằng chứng — `v72_palette_proof.cjs` (mới, `node --check` 0, `PROOF72_EXIT:0` 10/10)

1. **Hex proof 12/12**: swatch Tailwind v4 từ `theme.css` thật (oklch→sRGB) == token trong `globals.css`;
   `mismatch=0/12`.
2. **Before→after byte-exact**: áp đúng 12 regex mapping lên snapshot `tree_before72/` → trùng byte
   với 4 file hiện tại: `diffChars=0` (opds, verify, check-token, privacy).
3. **Pinned counts**: old mapped classes còn 0; token mới đúng số lần:
   `bg-canvas=4, bg-surface=20, bg-surface-muted=1, border-border=29, text-ink=27, text-ink-muted=21,
   text-ink-subtle=33, text-success=3` (4 token còn lại 0). `mismatch=0`.
4. **0 class ngoài mapping bị đổi**: multiset skipped token before==after, `distinctSkipped=57 diff=0`
   (cộng byte-exact ở trên).
5. **Contrast token-aware before==after** (`contrast62_v72.cjs`, AST + hex thật v4/token):
   before `PAIRS_RESOLVED=217 TEXT_BELOW=0 NON_TEXT_BELOW=0 UNRESOLVED=4` == after **y hệt**;
   file ratios 217 dòng before == after byte-identical. `UNRESOLVED=4` là giới hạn harness đã ghi ở v71
   (text trong `VerifyFlow` không thấy `<main>` cha; tính tay trên nền trắng đều ≥ 4.5).
6. **Control âm 2 ca**:
   - A: revert 1 `bg-canvas` → `bg-slate-50` trong bản sao → byte-exact **FAIL** (`diffChars=21966`).
   - B: đổi `--color-ink-muted` thành `#000000` trong bản sao token → hex proof **FAIL**
     (`mismatch=1/12`, đúng 1 như kỳ vọng).

## 4. Gate suite (`gates72.txt`, 14:20Z, lock absent)

Harness token-aware mới (copy sửa tối thiểu trong scratch, không sửa harness cũ): `contrast62_v72.cjs`
(resolve token từ `globals.css` + swatch v4 thật), `focus64_v72.cjs` (resolve token cho bg/ring),
`a11y61_v72.cjs` (marker ticker opds đổi sang `border-border bg-canvas`).

| Harness | Exit | Kết quả |
|---|---:|---|
| `v72_palette_proof.cjs` (mới, node --check 0) | 0 | **10/10** |
| `loop69_replica.mjs` | 0 | **52/52** `{R1:9,R2:7,R3:15,R4:5,R5:16}`, cooldown cô lập trước verify-otp |
| `skip68.cjs after` | 0 | **4/4** `pages=4 skipFirst=4 fails=0` (kèm control `controlWithoutIdFails` PASS ×4) |
| `skip68.cjs control` | 0 | 4/4 |
| `audit55_v69.cjs` | 0 | 15/15 |
| `audit56_timer.cjs` | 0 | 16/16 |
| `audit57_post.cjs` | 0 | 5/5, `rawEnglish=0` |
| `audit58_v69.cjs` (`PARITY_EXPECT=674`) | 0 | **36/36** (lần đầu 1 FAIL `D.parity.620` vì i18n lane khác đã lên 674; chạy lại với 674 → 36/36) |
| `a11y61_v72.cjs` | 0 | **21/21**, `TICK_DRIVEN=0` |
| `contrast62_v72.cjs after` | 0 | `PAIRS_RESOLVED=217 TEXT_BELOW=0 NON_TEXT_BELOW=0 UNRESOLVED=4` |
| `focus64_v72.cjs after` | 0 | `TRUE_MISSING=0 MIN_CONTRAST=3.35 CONTRAST_BELOW_3=0` |
| `size65.cjs after` | 0 | `VIOLATION_24=0` |
| `external65.cjs after` | 0 | `LINKS=22 EXTERNAL=0 TARGET_BLANK=0 MISSING_REL=0 MISSING_NEWTAB_HINT=0 ICON_NOT_HIDDEN=0` |

## 5. Kiểm tra toàn project

- `./node_modules/.bin/tsc --noEmit` TOÀN project: **EXIT 0**, 0 dòng, **14 s** (14:25Z).
- `./node_modules/.bin/eslint` 4 file owned: **EXIT 0**, 0 dòng, **31 s** (14:25Z).
- `.next/lock`: absent trước và sau (14:21Z / 14:25Z).
- Không chạy `next build`; không claim browser; không xóa/kill lock.

## 6. Artifacts (`$JCODE_SCRATCH_DIR/public_loop72/`)

`v72_palette_sweep.cjs`, `v72_palette_proof.cjs`, `contrast62_v72.cjs`, `focus64_v72.cjs`,
`a11y61_v72.cjs`, `run_gates72.sh`, `tree_before72/`, `census_before.log`, `hexproof_before.log`,
`apply.log`, `proof72.log`, `ratios_before.txt`, `ratios_after.txt`, `gates72.txt`, `*.log`,
`hashes_before.txt`, `hashes_after.txt`, `tsc.log`, `eslint.log`.
