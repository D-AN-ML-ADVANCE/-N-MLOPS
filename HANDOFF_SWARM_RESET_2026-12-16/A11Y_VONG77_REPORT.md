# A11Y vòng 77 — sửa thuật ngữ luồng huỷ (lane UX-A11Y)

Chỉ sửa giá trị trong `lib/i18n.tsx`; **không thêm/bớt key**, parity giữ **310**.
Không browser; không build.

## 1. ĐO trước — trùng giá trị & nghĩa

| Kiểm tra | Kết quả |
|---|---|
| `"Leave queue"` xuất hiện ở key khác | **0** (chỉ `queue.leave`, EN dòng 267) |
| `"Yes, leave queue"` ở key khác | **0** (chỉ `queue.yesLeave`, EN 269) |
| `"कतार छोड़ें"` là giá trị của key khác | **0** exact match (chỉ `queue.leave`, HI 638). Chuỗi này là *substring* của `cta.kicker` ("शारीरिक कतार छोड़ें") và `sections.patient.description` ("…कतार छोड़ें।") — hai câu khác nghĩa (bỏ qua hàng vật lý / đi lấy token), không phải trùng value |
| `"टोकन रद्द करें"` / `"हाँ, टोकन रद्द करें"` đã tồn tại | **0** trước khi sửa; sau sửa đúng 1 mỗi chuỗi |
| Ngữ cảnh dùng | `QueueClient.tsx:479` nút mở hộp xác nhận → `:486` "Cancel this token?" → `:495` nút xác nhận gọi `handleCancelVisit` (API cancel). Nút "Leave queue" thực chất **huỷ token**, nên đổi sang "Cancel token" là đúng nghĩa, không phải rời hàng mà giữ token |

Không có xung đột giá trị; không cần DỪNG.

## 2. Sửa (4 giá trị)

| key | trước (EN / HI) | sau (EN / HI) |
|---|---|---|
| `queue.leave` | Leave queue / कतार छोड़ें | **Cancel token / टोकन रद्द करें** |
| `queue.yesLeave` | Yes, leave queue / हाँ, कतार छोड़ें | **Yes, cancel token / हाँ, टोकन रद्द करें** |

Vị trí: `lib/i18n.tsx:267,269` (EN), `:638,640` (HI). Số key không đổi → parity 310.

## 3. Verify — `a11y_v77_regress.mjs` (EXIT:0, **19 assertion**, 0.97 s)

12 assertion lõi + key mới + matrix + switcher đều PASS, thêm assertion thuật ngữ:
- `queue.leave` = "Cancel token" / "टोकन रद्द करें"; `queue.yesLeave` = "Yes, cancel token" / "हाँ, टोकन रद्द करें" — non-empty, EN≠HI.
- parity **EN=310 HI=310**, enOnly/hiOnly=0.
- placeholder 15 key / 21 call site, MISSING=EXTRA=0.
- hostile 12/12; vars 7/7; P1 7/7 + throw; listener 2/0/1/2/0; setLocale A1-A4; 404 3/0; 2x2 4/4.
- matrix **310×2×2 = 1240 call, 0 violation**.
- switcher (a) motion-reduce đúng 1 + transition còn; (b) ring 2px/offset 2px; (c) aria-label nêu đích; (d) contrast 5.17:1.

| Lệnh | Kết quả |
|---|---|
| `node --check a11y_v77_regress.mjs` | PASS |
| `a11y_v77_regress.mjs` | EXIT:0, failures=0, 19 assertion |
| `./node_modules/.bin/tsc --noEmit` (toàn project) | EXIT:0, **0 lỗi**, 52.20 s (lỗi `doctor:547` của vòng76 đã được Ops sửa) |
| `./node_modules/.bin/eslint lib/i18n.tsx components/LanguageSwitcher.tsx` | EXIT:0, 0 output, 69.34 s |
| `next build` | không chạy |

Hash mới: `lib/i18n.tsx ef04f42f… → **285c2e02**…`. `LanguageSwitcher.tsx 74ee70dc…` không đổi.

## 4. Bàn giao

Lane Queue (snake) cần chạy lại harness luồng huỷ để chứng minh 2 nút + confirm dùng cùng thuật ngữ
"cancel token" ở cả EN/HI (không còn "leave" trong flow huỷ).
