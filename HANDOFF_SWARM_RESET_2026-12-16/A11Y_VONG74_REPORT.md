# A11Y vòng 74 — baseline 309 → 310 (`a11y.skipToContent`)

Đây là thay đổi baseline có điều phối. Chỉ sửa `lib/i18n.tsx`; `LanguageSwitcher.tsx` giữ nguyên.
Không browser; không build.

## 1. Thay đổi

Thêm **1 key, 2 locale** (đúng như quyết định; ghi chú "2 key" trong DM là typo):
```
"a11y.skipToContent": "Skip to main content",   // EN, lib/i18n.tsx:50
"a11y.skipToContent": "मुख्य सामग्री पर जाएं",     // HI, lib/i18n.tsx:421
```
Chọn bản dịch Hindi tự nhiên "मुख्य सामग्री पर जाएं" (không dùng "Nội dung chính" vì đó là tiếng Việt).
Key chưa được wire vào UI — việc gắn skip link thuộc lane sở hữu layout.

Hash: `lib/i18n.tsx 748d7e52… → **ef04f42f**…` (923 dòng), `LanguageSwitcher.tsx 74ee70dc…` (không đổi).

## 2. Hồi quy — `a11y_v74_regress.mjs` (EXIT:0, **18 assertion**, 1.14 s)

| Kiểm tra | Kết quả |
|---|---|
| parity | **EN=310 HI=310**, enOnly/hiOnly=0 |
| placeholder dictionary | 15 key, mismatch=0 |
| placeholder call site | 21 site, MISSING=EXTRA=0, noVars=0 |
| 404 | `t()`=3, hardcoded=0 |
| hostile keys | 12/12 trả key, typeof string |
| vars contract | 7/7 (`{language}` không thay lần 2, `$&`/`$1` nguyên vẹn, null/undefined → "") |
| P1 | 7/7 + throwing getItem → memory |
| listener | 2/0/1/2/0 |
| setLocale | A1 1/1/hi · A2 0/0 · A3 0/0 · A4 0/0 |
| 2x2 replica | 4 cell, 1 active/locale |
| **key mới** | EN "Skip to main content", HI "मुख्य सामग्री पर जाएं", non-empty, khác nhau |
| **string matrix** | **310 × 2 locale × 2 mode = 1240 call, 0 violation** (không non-string, không rỗng, không lộ "undefined") |
| switcher (a)-(d) | motion-reduce đúng 1 + transition còn · ring 2px/offset 2px · aria-label nêu đích · contrast 5.17:1 |

Lưu ý số học: v64 ghi "1236 call" = 309×2×2; với 310 key ma trận thành **1240**, đã assert đúng 1240.

## 3. Adoption + xung đột (ruler/scan vòng74)

- Adoption: covered 22 / **TRUE 3** / FP 4 / **control thiếu 0/81** — không đổi so với v72.
  3 TRUE vẫn là `opds:414/426/438` (Public đang chạy vòng64); không phải regression.
- Xung đột ARIA: (a)=0 (b)=0 (b2)=0 (c)=0 (d)=0 (e)=0 (f)=0; live element = 41.
  `aria_scan` self-test 7/7 PASS.

## 4. Verify

| Lệnh | Kết quả |
|---|---|
| `node --check` 3 script v74 | PASS |
| `a11y_v74_regress.mjs` | EXIT:0, failures=0, 18 assertion, 1.14 s |
| `a11y_v74_measure.mjs` | EXIT:0 |
| `a11y_v74_aria_scan.mjs` | EXIT:0, self-test 7/7 |
| `./node_modules/.bin/tsc --noEmit` | EXIT:0, 0 lỗi, **60.00 s** |
| `./node_modules/.bin/eslint lib/i18n.tsx components/LanguageSwitcher.tsx` | EXIT:0, 0 output, **72.85 s** |
| `next build` | không chạy |

**Parity mới để coordinator thông báo: EN=HI=310.** Các lane đang assert 309 cần đổi gate sang 310.
