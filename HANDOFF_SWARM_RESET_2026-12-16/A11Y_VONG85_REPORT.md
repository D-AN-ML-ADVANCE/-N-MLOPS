# A11Y VÒNG 85 — 20 key clinic P2 kế tiếp (parity 402 → 422) + kiểm lại palette

Ngày: 2026-12-18 · Lane: UX-A11Y · Không browser, không `next build`, không sửa file 3D/2D.

## 0. Kết quả

| Hạng mục | Trước | Sau |
|---|---|---|
| `lib/i18n.tsx` sha256 | `2d7e3fa4…` | **`d9de4e26…`** |
| `components/LanguageSwitcher.tsx` sha256 | `4873da8f…` | `4873da8f…` (không đổi) |
| `components/SkipLink.tsx` sha256 | `f3dc44cb…` | `f3dc44cb…` (không đổi) |
| `app/globals.css` sha256 | `e0d8e6ad…` | `e0d8e6ad…` (không đổi) |
| Parity EN / HI | 402 / 402 | **422 / 422** (+20 P2) |
| enOnly / hiOnly / duplicate | 0 / 0 / 0 | **0 / 0 / 0** |
| Placeholder keys / call sites | 18 / 26 | **18 / 26** (không đổi; mismatch 0) |
| String matrix | 402×4 = 1608 | **422×2×2 = 1688 calls, 0 violation** |
| Regression v85 | 31 assertion | **32 assertion, EXIT 0** (3.32 s) |
| `tsc --noEmit` toàn project | 0 | **EXIT 0**, 0 dòng, 2m15.83s |
| `eslint` 3 file owned | 0 | **EXIT 0**, 0 dòng, 189.60s |

## A. 20 key P2 kế tiếp (đúng thứ tự bảng P2 trong `CLINIC_KEYS_BATCH2.md`, hàng 21–40)

`clinic.journeyFirstStep`, `clinic.journeyLastStep`, `clinic.journeyFirstStepLabel`,
`clinic.journeyLastStepLabel`, `clinic.journeyPrevLabel`, `clinic.journeyNextLabel`,
`clinic.pickerPrev`, `clinic.nearestRooms`, `clinic.relatedRooms`, `clinic.bookAhead`,
`clinic.routeFromGate`, `clinic.routeFromAmbulance`, `clinic.hideRoute`, `clinic.copyLink`,
`clinic.linkCopied`, `clinic.pickerSelect`, `clinic.pickerGroup`, `clinic.pickerCurrent`,
`clinic.dragToWalk`, `clinic.viewAll`.

- EN đúng nguyên văn cột EN (assert 20/20 exact); HI Devanagari thật (20/20); tất cả tĩnh, 0 placeholder.
- Không áp key vào file 3D/2D.
- Parity 402 → **422**; clinic.* = 80 key EN + 80 HI; enOnly/hiOnly/dup = 0/0/0.

## B. Verify

- `a11y_v85_regress.mjs` **EXIT 0 / 32 assertion** (3.32s): parity 422/422, dup 0, no enOnly/hiOnly,
  placeholder parity mismatch 0, placeholder call sites 18 key/26 site noVars=0 MISSING=0 EXTRA=0,
  12 hostile, vars 7/7, P1 7/7+throw, listener 2/0/1/2/0, setLocale A1–A4, 404 3 t()/0 hard, 2x2 4/4,
  skipToContent, clinic.* 80/80, batch1 spot-check, batch2 P1 20/20, P2 first 20 20/20,
  P2 next 20 20/20, admin/doctor w1 32/32, reuse keys, cancel terminology,
  matrix 422×2×2 = 1688 call 0 violation, switcher (a)–(d) (focus `#155dfc` 5.25:1).
- Control âm: đổi EN `clinic.viewAll` thành `undefined` trong bản copy scratch (I18N_PATH) ⇒
  2 FAIL (clinic empty=1; P2 next20 present=19/20), **EXIT 1**. Không ghi vào file gốc.
- `tsc --noEmit` EXIT 0 (0 dòng, 2m15.83s); `eslint` 3 file owned EXIT 0 (0 dòng, 189.60s).

## C. Palette — kiểm lại 4 class đã sweep ở LanguageSwitcher

`a11y_v84_palette_sweep.mjs` chạy lại (read-only) **EXIT 0 / 4 assertion**:
- `border-slate-200` → `border-border` #e2e8f0 == #e2e8f0
- `bg-white` → `bg-surface` #ffffff == #ffffff
- `focus-visible:outline-blue-600` → `focus-visible:outline-focus` #155dfc == #155dfc
- `text-slate-500` → `text-ink-subtle` #62748e == #62748e
- 12/12 utility hex/contrast equal; contrast: body text vs surface 4.76:1, focus outline vs surface 5.25:1, border vs surface 1.23:1 (không đổi so v84).
- `app/globals.css` sha256 **`e0d8e6ad…`** không bị sửa; các token `--color-border/surface/ink-subtle/focus` còn nguyên.
