# A11Y vòng 75 — ARIA state semantics, đo toàn cục (lane UX-A11Y)

Snapshot: **2026-12-17 10:46Z**. Read-only toàn bộ `app/` + `components/`; không browser; không build.
Không thêm key, parity giữ **310**.

## 1. Phạm vi đo

Thuộc tính quét: `aria-pressed`, `aria-expanded`, `aria-selected`, `aria-checked`, `aria-current`,
`aria-controls`, `aria-owns`, `aria-activedescendant`, `aria-haspopup`.

| Thuộc tính | Số occurrence |
|---|---|
| aria-pressed | 12 |
| aria-current | 5 |
| aria-expanded / selected / checked / controls / owns / activedescendant / haspopup | **0** |

Không có widget phức tạp (tablist/listbox/combobox/menu) trong cây hiện tại, nên nhóm
MISSING-TARGET không thể phát sinh từ `aria-controls/owns/activedescendant` vòng này.

## 2. Kết quả phân loại — 17 attribute occurrence / 17 element

| Nhóm | Số ca |
|---|---|
| **OK** (state thật, phần tử/role hợp lệ) | **15** |
| **OK-static** (`aria-current="step"` là hằng ngữ nghĩa, không phải state bật/tắt) | **2** |
| MISSING-TARGET | **0** |
| HARDCODED | **0** |
| ROLE-MISMATCH | **0** |
| UNVERIFIABLE | **0** |

Chi tiết (file:dòng · element · attr):
| file:dòng | element | attr | phân loại |
|---|---|---|---|
| `components/LanguageSwitcher.tsx:22` | button | `aria-pressed={active}` (`active = locale === code`) | OK |
| `app/clinic-2d/Clinic2DClient.tsx:1419` | button | `aria-pressed={zone === v}` | OK |
| `…/Clinic2DClient.tsx:1434` | button | `aria-pressed={category === v}` | OK |
| `…/Clinic2DClient.tsx:1447` | button | `aria-pressed={openOnly}` | OK |
| `…/Clinic2DClient.tsx:1903` | **`<g>` role="button"** | `aria-pressed={isSel}` | OK (SVG + role button hợp lệ) |
| `…/Clinic2DClient.tsx:2101` | span | `aria-current="step"` | OK-static |
| `…/Clinic2DClient.tsx:2169` | button | `aria-pressed={showRoute}` | OK |
| `…/Clinic2DClient.tsx:2261` | button | `aria-current={isSel ? "true" : undefined}` | OK |
| `…/Clinic3DClient.tsx:599` | button | `aria-pressed={zone === v}` | OK |
| `…/Clinic3DClient.tsx:614` | button | `aria-pressed={category === v}` | OK |
| `…/Clinic3DClient.tsx:627` | button | `aria-pressed={openOnly}` | OK |
| `…/Clinic3DClient.tsx:693` | button | `aria-current={isCurrent ? "step" : undefined}` | OK |
| `…/Clinic3DClient.tsx:726` | button | `aria-pressed={mode === "overview"}` | OK |
| `…/Clinic3DClient.tsx:735` | button | `aria-pressed={mode === "walk"}` | OK |
| `…/Clinic3DClient.tsx:1031` | span | `aria-current="step"` | OK-static |
| `…/Clinic3DClient.tsx:1095` | button | `aria-pressed={showRoute}` | OK |
| `…/Clinic3DClient.tsx:1184` | button | `aria-current={isSel ? "true" : undefined}` | OK |

Mọi `aria-pressed` đều là biểu thức trên state/prop thật (`zone`, `category`, `openOnly`, `isSel`,
`showRoute`, `mode`, `active`) — không có literal `"true"/"false"`.

Ghi chú harness: bản audit đầu bỏ sót `Clinic2DClient.tsx:2261` vì tokenizer coi dấu `'` trong comment `// ... row's ...` nằm trong tag là mở string. Đã sửa scanner để bỏ qua comment trong opening tag; chạy lại đủ 17 occurrence. Đây là bug của harness, không phải defect app.

## 3. Sửa

**Không sửa gì.** Không có MISSING-TARGET, HARDCODED hay ROLE-MISMATCH là defect thật; 2 file owned
không có ca nào thuộc 3 nhóm lỗi (switcher: `aria-pressed={active}`, `<button>`, state thật → OK).
Không thay state/hành vi/layout; không đổi key.

## 4. Chứng minh sau đo

| Lệnh | Kết quả |
|---|---|
| `node --check a11y_v75_state_audit.mjs` | PASS |
| `a11y_v75_state_audit.mjs` | EXIT:0 — OK 15, OK-static 2, lỗi 0/0/0 (17 occurrence) |
| `a11y_v74_regress.mjs` | EXIT:0, **18 assertion** (parity 310, matrix 1240 call 0 violation, switcher a-d) |
| `./node_modules/.bin/tsc --noEmit` | EXIT:0, 0 lỗi, **49.35 s** |
| `./node_modules/.bin/eslint lib/i18n.tsx components/LanguageSwitcher.tsx` | EXIT:0, 0 output, **76.47 s** |
| `next build` | không chạy |

Hash không đổi: `lib/i18n.tsx ef04f42f…`, `components/LanguageSwitcher.tsx 74ee70dc…`.
