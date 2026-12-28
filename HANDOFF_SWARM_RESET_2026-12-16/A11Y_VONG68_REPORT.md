# A11Y vòng 68 — theo dõi adoption + hồi quy (lane UX-A11Y)

Snapshot đo: **2026-12-17 08:09:51Z** (sau khi các lane bắt đầu áp backlog vòng67).
Không browser, không build. Cây vẫn đang được sửa song song; số có thể trôi tiếp.

## 1. Hồi quy (script mới `a11y_v68_regress.mjs`, EXIT:0 failures=0, 1.27 s)

| Kiểm tra | Kết quả |
|---|---|
| 404 `app/not-found.tsx` | `t()`=3, hardcoded=0 |
| parity | EN=309, HI=309, enOnly/hiOnly=0 |
| placeholder (dictionary) | 15 key, mismatch=0 |
| placeholder (call site) | 20 call site, withVars=20, **MISSING=0 EXTRA=0 UNKNOWN=0** |
| hostile keys | 12/12 `string===key` (6 key × en/hi) |
| vars contract | 7/7: `{language}` không thay lần 2, `{{x}}`/`$&`/`$1` nguyên vẹn, null/undefined → "", no-vars giữ template |
| P1 readStoredLocale | 7/7 giá trị (`en`,`hi`,`fr`,null,`""`,`EN`,`__proto__`); getItem throw → fallback `hi` (memory) |
| listener | add 2; key khác 0; đúng key 1; custom event 1 → tổng 2; cleanup còn 0 |
| setLocale | A1 đổi en→hi: 1 write/1 dispatch/memory hi; A2 idempotent 0/0; A3 `fr` bị chặn 0/0/memory en; A4 same 0/0 |
| 2x2 replica | 4 cell, đúng 1 active mỗi locale, aria-label 4/4 nêu ĐÍCH |

## 2. Adoption so baseline vòng67 (25 vùng / 47 control thiếu)

`a11y_v68_measure.mjs` — cùng định nghĩa vòng67, in bảng delta.

| Khu vực | region now | base | Δ | control now | base | Δ |
|---|---|---|---|---|---|---|
| home | 0/0 | 0 | 0 | 0/4 | 0 | 0 |
| sections | 0/0 | 0 | 0 | 0/3 | 0 | 0 |
| login | 0/1 | 0 | 0 | 0/3 | 0 | 0 |
| queue | **0/3** | 3 | **−3** | 8/8 | 8 | 0 |
| register | 4/5 | 4 | 0 | 2/2 | 2 | 0 |
| opds | 4/5 | 4 | 0 | 5/5 | 5 | 0 |
| verify | 1/2 | 1 | 0 | 4/4 | 4 | 0 |
| check-token | 1/2 | 1 | 0 | 1/1 | 1 | 0 |
| privacy | 0/0 | 0 | 0 | 0/0 | 0 | 0 |
| admin | 6/7 | 6 | 0 | **0/3** | 3 | **−3** |
| doctor | **3/4** | 4 | **−1** | **0/12** | 12 | **−12** |
| hospital | **0/2** | 2 | **−2** | **0/12** | 12 | **−12** |
| clinic-2d | 0/0 | 0 | 0 | 0/21 | 0 | 0 |
| **TỔNG** | **19** | 25 | **−6** | **20** | 47 | **−27** |

Đã adopt: queue (3 banner/loading), admin (3 control), doctor (12 control + 1 vùng), hospital (2 vùng + 12 control).
Chưa adopt: register 4, opds 4, verify 1, check-token 1, admin 6, doctor 3; control: queue 8, register 2, opds 5, verify 4, check-token 1.

**Hiệu chỉnh thủ công (heuristic, không phải defect mới):** 3 dòng residual là false positive do scanner
không đọc được `role` ở ancestor/JSX-expression — `register:511` (div cha đã `role="alert"`),
`doctor:512` và `doctor:523` (div cha đã `role={…?"alert":"status"}`). Vùng thật còn thiếu: **16**.
Đáng chú ý `verify:325` (message thành công) vẫn chưa có `role="status"`.

## 3. Switcher sau thay đổi vòng67 — (a)-(d)

| Mục | Kết quả |
|---|---|
| (a) motion-reduce | `motion-reduce:transition-none` xuất hiện **đúng 1**; base `transition` vẫn còn → user bình thường vẫn có animation, user reduced-motion thì tắt |
| (b) ring | `focus-visible:outline-2` + `focus-visible:outline-offset-2` + `outline-blue-600` |
| (c) aria-label | `t("language.switchTo", { language: LOCALE_LABELS[code] })` → 4/4 cell nêu đúng ngôn ngữ ĐÍCH (en UI: “हिन्दी”, hi UI: “English”) |
| (d) contrast | `#2563eb` trên nền trắng = **5.17:1** ≥ 3:1 (WCAG 2.4.11) |

Không sửa file nào trong vòng68 (hash giữ nguyên) — chỉ đo.

## 4. Verify

| Lệnh | Kết quả |
|---|---|
| `node --check` 2 script v68 | PASS |
| `node a11y_v68_regress.mjs` | EXIT:0 failures=0, 1.27 s |
| `node a11y_v68_measure.mjs` | EXIT:0, 0.10 s |
| `./node_modules/.bin/tsc --noEmit` | EXIT:0, 0 dòng lỗi, 42.28 s |
| `./node_modules/.bin/eslint lib/i18n.tsx components/LanguageSwitcher.tsx` | EXIT:0, 0 output, 59.93 s |
| `next build` | không chạy |

Hash: `lib/i18n.tsx 748d7e52…` (không đổi), `components/LanguageSwitcher.tsx 74ee70dc…` (không đổi).
