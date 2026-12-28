# A11Y VÒNG 84 — palette EXACT-only (file owned) + 20 key clinic P2 đầu

Ngày: 2026-12-18 · Lane UX-A11Y · Không browser, không `next build`, không sửa file 3D/2D.

## 0. Kết quả

| Hạng mục | Trước | Sau |
|---|---|---|
| `lib/i18n.tsx` sha256 | `67b7903d…` | **`2d7e3fa4…`** |
| `components/LanguageSwitcher.tsx` sha256 | `74ee70dc…` | **`4873da8f…`** |
| `components/SkipLink.tsx` sha256 | `f3dc44cb…` | **`f3dc44cb…`** (không đổi) |
| `app/globals.css` sha256 | `e0d8e6ad…` | `e0d8e6ad…` (không đổi) |
| Parity EN / HI | 382 / 382 | **402 / 402** (+20 P2) |
| enOnly / hiOnly / duplicate | 0 / 0 / 0 | **0 / 0 / 0** |
| Placeholder keys / call sites | 18 / 24 | **18 / 26** |
| String matrix | 382×4 = 1528 | **402×2×2 = 1608 calls, 0 violation** |
| Regression v84 | 30 assertion | **31 assertion, EXIT 0** |
| `tsc --noEmit` toàn project | 0 | **EXIT 0**, 0 dòng, 45.21 s |
| `eslint` 3 file owned | 0 | **EXIT 0**, 0 dòng, 59.23 s |

## A. SWEEP PALETTE EXACT-ONLY — `SkipLink.tsx` + `LanguageSwitcher.tsx`

Tổng **12 colour utility** (4 ở SkipLink, 8 ở LanguageSwitcher): **4 thay EXACT, 8 bỏ qua** (5 unmapped, 3 COLLAPSE).

| # | File | Before | After | beforeHex | afterHex | Equal | Note |
|---:|---|---|---|---|---|---|---|
| 1 | SkipLink | `bg-blue-600` | skip | #155dfc | #155dfc | YES | unmapped (không có primary cho blue-600) |
| 2 | SkipLink | `text-white` | skip | #ffffff | #ffffff | YES | unmapped |
| 3 | SkipLink | `hover:bg-blue-700` | skip | #1447e6 | #1447e6 | YES | unmapped state variant |
| 4 | SkipLink | `focus-visible:ring-blue-500` | skip | #2b7fff | #2b7fff | YES | COLLAPSE (blue-500 != focus blue-600) |
| 5 | LanguageSwitcher | `border-slate-200` | `border-border` | #e2e8f0 | #e2e8f0 | YES | EXACT |
| 6 | LanguageSwitcher | `bg-white` | `bg-surface` | #ffffff | #ffffff | YES | EXACT |
| 7 | LanguageSwitcher | `focus-visible:outline-blue-600` | `focus-visible:outline-focus` | #155dfc | #155dfc | YES | EXACT |
| 8 | LanguageSwitcher | `bg-blue-600` | skip | #155dfc | #155dfc | YES | unmapped |
| 9 | LanguageSwitcher | `text-white` | skip | #ffffff | #ffffff | YES | unmapped |
| 10 | LanguageSwitcher | `text-slate-500` | `text-ink-subtle` | #62748e | #62748e | YES | EXACT |
| 11 | LanguageSwitcher | `hover:text-blue-600` | skip | #155dfc | #155dfc | YES | COLLAPSE (blue-600 != info blue-700) |
| 12 | LanguageSwitcher | `focus-visible:text-blue-600` | skip | #155dfc | #155dfc | YES | COLLAPSE (blue-600 != info blue-700) |

Contrast trước == sau (tính từ hex thật):
- chữ switcher trên surface: 4.76:1 → 4.76:1 (ngưỡng 4.5, đạt)
- focus outline trên surface: 5.25:1 → 5.25:1 (ngưỡng 3, đạt)
- border trên surface (trang trí, thông tin): 1.23:1 → 1.23:1

Chứng minh: `a11y_v84_palette_sweep.mjs` EXIT 0 / 4 assertion (12 utility, 4 replaced/8 skipped,
presence old gone/new present/skip intact, hex+contrast equal 12/12).
Control âm: (1) `text-ink-subtle` → `text-ink-muted`; (2) `bg-surface` → `bg-canvas`:
cả hai FAIL presence `bad=1/12`, EXIT 1.
Compile Tailwind sau sweep: 80 220 byte (tăng từ 78 843 do 4 utility + 4 token vars được dùng),
có `.border-border{border-color:var(--color-border)}`, `.bg-surface{...}`, `.text-ink-subtle{...}`,
`.focus-visible\:outline-focus:focus-visible{outline-color:var(--color-focus)}`.

## B. 20 key P2 đầu tiên (đúng thứ tự bảng P2 trong `CLINIC_KEYS_BATCH2.md`)

`clinic.searchShortcutTitle`, `clinic.fullscreenExit`, `clinic.fullscreenExitTitle`,
`clinic.fullscreenEnterTitle`, `clinic.homeViewTitle`, `clinic.zoomInTitle`, `clinic.zoomOutTitle`,
`clinic.zoomAtMax`, `clinic.zoomAtMin`, `clinic.zoomControls`, `clinic.modeGroup`, `clinic.map3dLabel`,
`clinic.map2dLabel`, `clinic.detailPanelLabel`, `clinic.roomFunction`, `clinic.waitingSim`,
`clinic.noWaitingPerson`, `clinic.noQueue`, `clinic.queueBusy`, `clinic.journeyNextTitle`.

- EN đúng nguyên văn cột EN (assert 20/20 exact); HI Devanagari thật; tất cả tĩnh, 0 placeholder.
- Parity 382 → **402**; hash i18n `67b7903d…` → **`2d7e3fa4…`**.
- Không áp key vào 3D/2D.

### Placeholder thực đo: 18 key / 26 site

Baseline 21 + 3 site Ops (`admin:508`, `doctor:431,455`) + **2 site lane 3D/2D đã áp `clinic.resultsCount`**
(`Clinic3DClient.tsx:619`, `Clinic2DClient.tsx:1467`). `noVars=0 MISSING=0 EXTRA=0`; vòng này không thêm placeholder key nào.

## C. Verify

- `a11y_v84_regress.mjs` **EXIT 0 / 31 assertion**: parity 402, dup 0, no enOnly/hiOnly,
  placeholder 18 key/26 site mismatch 0, 12 hostile, vars 7/7, P1, listener, setLocale A1–A4,
  404 3 t()/0 hard, 2×2, skipToContent, clinic.* 60/60, batch2 P1 20/20, P2 first 20 20/20,
  admin/doctor w1 32/32, reuse keys, cancel terminology, matrix 1608 call 0 violation,
  switcher (a)–(d) (outline token `focus` #155dfc, 5.25:1).
- Control âm matrix: thêm `undefined` vào EN `clinic.noQueue` ⇒ 2 MATRIX VIOLATION, EXIT 1.
- `tsc --noEmit` EXIT 0 (0 dòng, 45.21 s); `eslint` 3 file owned EXIT 0 (0 dòng, 59.23 s).
