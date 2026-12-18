# A11Y VÒNG 81 — PALETTE TOKEN LAYER (bước 1 của việc E)

Ngày: 2026-12-18 · Lane UX-A11Y · Repo `frontend/` · **Không browser, không `next build`**.
Chỉ sửa `frontend/app/globals.css` (thuộc ownership) + tạo script/tài liệu trong HANDOFF.

## 0. Kết quả trong một khối

| Hạng mục | Trước | Sau |
|---|---|---|
| `frontend/app/globals.css` sha256 | `15f8b38d…` | **`e0d8e6ad…`** |
| Dòng globals.css | 70 | 95 |
| Token semantic trong `@theme` | 0 | **16** (14 lõi + alias `info`/`success`) |
| Class trong file lane khác bị sửa | — | **0** |
| Output CSS compile (Tailwind 4.3.3) | 78 843 B, sha `0976bf5f…` | **78 843 B, cùng sha (byte-identical)** |
| `a11y_v81_token_proof.mjs` | — | **EXIT 0, 5/5 assertion** |
| Control âm (2 ca) | — | **EXIT 1 / EXIT 1** (đúng kỳ vọng) |
| Regression v80 | 24 assertion EXIT 0 | **24 assertion EXIT 0**, parity 330/330, matrix 1320 call, switcher (a)-(d) |
| `tsc --noEmit` toàn project | 0 | **EXIT 0**, 0 dòng (15.29 s) |
| `eslint` 3 file owned | 0 | **EXIT 0**, 0 dòng (25.25 s) |
| i18n / switcher / SkipLink / Clinic3DClient | — | `31f95585` / `74ee70dc` / `f3dc44cb` / `d9dbe34a` **không đổi** |

## 1. Token layer đã thêm (`frontend/app/globals.css`)

`@theme` block mới, hex = đúng sRGB của swatch Tailwind v4 đang cài (`node_modules/tailwindcss/theme.css`):

`canvas #f8fafc`, `surface #ffffff`, `surface-muted #f1f5f9`, `border #e2e8f0`,
`border-strong #cad5e2`, `ink #0f172b`, `ink-muted #45556c`, `ink-subtle #62748e`,
`primary #007a55`, `primary-hover #006045`, `on-primary #ffffff`, `focus #155dfc`,
`danger #c70036`, `warning #973c00`, `info #1447e6`, `success #007a55`.

- 16 slot = 14 quyết định lõi + 2 alias `info`/`success` (theo v79 §4).
- Utility Tailwind (`bg-canvas`, `text-ink`, `border-danger`, …) sinh dạng
  `var(--color-…)` khi có class dùng (đã kiểm bằng `@source inline(...)` trong file tạm).
- Chưa class nào trong `app/components/lib` dùng tên token mới (0 hit, đã trừ comment).

## 2. Chứng minh hex + contrast

- `a11y_v81_token_proof.mjs`: 16 slot khai báo đúng, không trùng, hex == oklch→sRGB của swatch (0/16 lệch).
- 20 cặp bắt buộc: **0 cặp dưới ngưỡng**. Thấp nhất: `ink-subtle` trên `canvas` 4.55:1 (surface 4.76:1);
  `focus` trên canvas 5.01:1 / surface 5.25:1 (ngưỡng 3); `on-primary` trên `primary` 5.36:1.
- Nền body thật `--background: #f6f9fc` không đổi; `ink-subtle` trên nền đó = 4.51:1 (vẫn đạt).
- Control âm: (1) đổi `ink-subtle` → `#94a3b8`: lệch hex 1/16 + 2 cặp <ngưỡng, EXIT 1;
  (2) xoá `warning`: count 15, missing=warning, EXIT 1.

## 3. Không đổi màu đang render

Compile `app/globals.css` bằng Tailwind 4.3.3 (`@tailwindcss/postcss`) trước/sau:
**78 843 byte, sha `0976bf5f4092ab400c11178bc0c7bbc11bb04ae59c9b42372139894048354261`, `diff` rỗng**.
Vì chưa utility nào tham chiếu biến mới, Tailwind prune toàn bộ token khỏi output; khi lane adopt thì
utility mới xuất hiện. Do đó không có thay đổi build output ở thời điểm này.

## 4. Tài liệu mapping

`HANDOFF_SWARM_RESET_2026-12-16/PALETTE_MAPPING.md`:
- 26 nhóm token cũ → slot mới (snapshot 10:41Z: 1 734 use / 18 file), có cột EXACT vs COLLAPSE.
- Appendix `file:dòng` theo từng slot cho từng file (18 file) để mỗi lane sweep phần mình.
- Thứ tự an toàn: sửa D1–D3 trước → EXACT-only → duyệt COLLAPSE → dọn shade.
- Chưa sweep; 1 734 use vẫn dùng class cũ.

## 5. Lệnh đã chạy

| Lệnh | Exit | Thời gian |
|---|---:|---:|
| `node --check …/a11y_v81_token_proof.mjs` | 0 | — |
| `node …/a11y_v81_token_proof.mjs` | 0 | 0.20 s |
| control âm 2 ca (copy scratch) | 1 / 1 | — |
| `cd frontend && node ../HANDOFF…/a11y_v80_regress.mjs` | 0 | 0.53 s |
| `./node_modules/.bin/tsc --noEmit` | 0 | 15.29 s |
| `./node_modules/.bin/eslint lib/i18n.tsx components/LanguageSwitcher.tsx components/SkipLink.tsx` | 0 | 25.25 s |

Không chạy `next build`. Không có browser. Không tuyên bố contrast runtime/ảnh chụp.
