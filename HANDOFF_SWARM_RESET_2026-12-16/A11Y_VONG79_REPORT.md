# A11Y VÒNG 79 — CENSUS MÀU + ĐỀ XUẤT TOKEN (READ-ONLY)

Ngày: 2026-12-18 · Lane UX-A11Y · **Không sửa file nào ngoài 2 script đo mới** · Không build.

Snapshot đo cuối: **2026-12-18T04:13:05Z** (census + proposal chạy liền nhau trong 1.4 s).
Cây đang bị các lane khác ghi đồng thời, nên **số đếm và số dòng có thể xê dịch** giữa các lần chạy.
Đã ghi nhận 3 lần xê dịch trong chính phiên này (admin 02:14Z, verify 03:16Z, doctor 03:41Z — xem §5.2).
Mọi kết luận dưới đây là **tĩnh trên source**, không có browser ⇒ không có contrast runtime, không có ảnh chụp.

## 0. File đo mới (chỉ 2 file này được tạo)

| File | Vai trò | sha256 (đầu) |
|---|---|---|
| `a11y_v79_color_census.mjs` | đếm + phân vai trò toàn bộ utility màu | `06014d80…` |
| `a11y_v79_token_proposal.mjs` | palette 14 slot + mapping + contrast từ palette đã cài | `84051aba…` |

Hai script **chỉ đọc** `frontend/app|components|lib` và `node_modules/tailwindcss/theme.css`.

Owned files (hash không đổi suốt phiên):

| File | sha256 |
|---|---|
| `frontend/lib/i18n.tsx` | `285c2e026787f1fa…` |
| `frontend/components/LanguageSwitcher.tsx` | `74ee70dc67e83647…` |
| `frontend/components/SkipLink.tsx` | `f3dc44cbbcdbedc5…` |

---

## 1. Định nghĩa đo (để không tranh luận lại)

- Quét mọi utility có **họ màu**: `bg- text- ring- border- from- via- to- fill- stroke- outline- decoration- divide- accent- caret- placeholder- shadow-`.
- Hue = 26 tên (slate…rose + white/black/current/transparent/inherit). Shade = `-50…-950`, opacity `/60` được tách riêng.
- **Prefix được tính**: `hover:`, `focus-visible:`, `sm:`, `group-hover:`, `aria-[…]:`. Nếu bỏ prefix, 182 hover + 220 focus + 55 active sẽ vô hình (bản đầu của tôi bị đúng lỗi này, đã sửa và ghi lại).
- **Base vs state tách riêng**: `sm:` coi là base (cùng vai trò), `hover/active/focus/disabled/aria` là state. Phân tích "cùng vai trò khác sắc độ" chỉ dùng **base**, nên hover tối hơn không bị báo oan.
- Bỏ token nằm trong **comment** (cùng luật với `content_integrity`), nên `globals.css` chỉ còn 1 selector thật (`.text-slate-400`).
- Đối chiếu với bản đánh giá (`EVALUATION_UI_UX_3D.md` ghi 46 `bg-*` / 36 `text-*`): đo được **49 bg / 37 text**; trừ `bg-white`+`bg-transparent` = **46** và trừ `text-white` = **36** ⇒ hai con số khớp nhau, chỉ khác quy ước đếm.

---

## 2. Hiện trạng đo được (snapshot 04:13:05Z)

```
files 42 · colour occurrences 2048 · distinct tokens 135 · distinct hues 13
bg 49 · text 37 · ring 13 · border 28 · outline 3 · divide 1 · shadow 4
dark: prefixed 0 · base-state 1564 · hover 185 · focus 223 · active 55 · pseudo 18
multi-variant roles 32 · hard-coded hex in CSS 12 (đều nằm trong globals.css)
```

### 2.1 Nhóm vai trò chính (base-state)

| Vai trò | Biến thể đang dùng (token=count) | Tổng |
|---|---|---|
| text main | `slate-900`=82 · `slate-700`=59 · `slate-800`=33 · `slate-950`=30 | 216 |
| text secondary | `slate-600`=143 · `slate-500`=101 | 253 |
| text muted/disabled | `slate-400`=26 · `slate-200`=2 | 39 |
| page/card surface | `slate-50`=39 · `slate-100`=22 | 147 |
| surface | `white`=163 · `transparent`=1 | 167 |
| border | `slate-200`=132 · `slate-300`=45 | 183 |
| primary filled action | `blue-600`=37 · `blue-500`=1 | 67 |
| success/primary filled | `emerald-700`=17 · `emerald-600`=11 · `emerald-500`=9 · `green-500`=4 | 59 |
| error text | `rose-700`=11 · `red-700`=5 · `red-800`=3 · `rose-800`=3 · `red-900`=1 · `pink-700`=1* | 23 |
| error border | `rose-200`=11 · `red-200`=3 · `red-400`=3 · `rose-300`=3 · `red-300`=1 · `rose-100`=1 · `pink-200`=1* | 23 |
| error surface | `rose-50`=11 · `red-50`=5 · `red-100`=1 · `pink-50`=1* | 21 |
| warning text | `amber-900`=13 · `amber-800`=11 · `amber-700`=5 · `amber-600`=3 | 32 |
| success surface | `emerald-50`=30 · `emerald-100`=5 · `green-100`=2 | 43 |
| success text | `emerald-700`=21 · `emerald-900`=7 · `emerald-800`=5 · `green-800`=2 | 39 |
| info/link text | `blue-700`=17 · `blue-800`=2 | 29 |
| accent (violet) | `violet-700`=4 · `violet-900`=6 · `violet-500`=1 | 11 |

\* `pink-*` là **false positive của heuristic**: `doctor:454` là badge thai kỳ (`🤰 Pregnant`), không phải trạng thái lỗi. Không tính vào defect.

### 2.2 Tập trung theo file (định tuyến việc sửa — top 10)

| File | distinct tokens | uses |
|---|---:|---:|
| `app/clinic-2d/Clinic3DClient.tsx` | 68 | 396 |
| `app/clinic-2d/Clinic2DClient.tsx` | 64 | 295 |
| `app/doctor/page.tsx` | 56 | 193 |
| `app/opds/page.tsx` | 48 | 218 |
| `app/admin/page.tsx` | 47 | 210 |
| `app/queue/[id]/QueueClient.tsx` | 45 | 119 |
| `app/page.tsx` | 33 | 87 |
| `app/sections/page.tsx` | 33 | 81 |
| `app/hospital/page.tsx` | 32 | 165 |
| `app/login/[section]/SectionLoginClient.tsx` | 32 | 69 |

Năm file đầu chiếm **1312/2048 use (64%)** và 283 lượt token khác nhau ⇒ sửa 5 file này là đòn bẩy lớn nhất.

---

## 3. Ba chỗ CÙNG vai trò nhưng KHÁC sắc độ (defect nhất quán thật)

Số dòng theo snapshot 04:13Z; tôi đã đọc lại ngữ cảnh từng dòng (không chỉ regex).

### D1. Thông báo lỗi dùng 2 họ màu rose vs red cho cùng một vai trò

| Họ | Bằng chứng |
|---|---|
| rose | `admin:469` `border-rose-200 bg-rose-50 text-rose-800`; `check-token:159` và `:171` `border-rose-200 bg-rose-50 text-rose-700`; `opds:519` `border-rose-200 bg-rose-50 text-rose-800`; `hospital:272` `border-rose-200 bg-rose-50 text-rose-600` |
| red | `verify:326-328` `border-red-200 bg-red-50 text-red-700`; `register:526` `border-red-200 bg-red-50`; `queue:307` `border-red-200`; `register:299/343/383` `border-red-400` |

Cùng một component "error alert" nhưng rose và red lẫn lộn, và **shade text 600/700/800** khác nhau. Không phải lỗi WCAG (rose-600 4.53:1 và rose-700 6.03:1 đều đạt, đo bằng harness) nhưng là lỗi nhất quán: 2 banner lỗi cạnh nhau trông khác màu. `register:299/343/383` dùng `border-red-400` (đậm hơn hẳn `border-rose-200`).

### D2. Nút hành động chính: emerald-600 lẫn emerald-700, và emerald-600 KHÔNG đạt AA với chữ trắng

| Sắc độ | Bằng chứng |
|---|---|
| `bg-emerald-700` + `text-white` (đúng policy §15.9) | `clinic-2d:1425`, `:1440`, `:1452`, `:2213` — 17 use / 5 file |
| `bg-emerald-600` + `text-white` | `doctor:739` (nút "Start Consultation"), `clinic-2d:2157` (link Đăng ký khám), `clinic-2d:2299` (nút Xoá lọc), `clinic-3d` tương ứng — 11 use / 3 file |

Contrast tính từ palette v4 đã cài: **trắng trên emerald-600 = 3.65:1 (< 4.5)**, trắng trên emerald-700 = **5.36:1 (đạt)**.
Đây vừa là defect nhất quán vừa là defect AA thật, và **đã từng được chốt policy** ở §15.9 nhưng chưa được áp hết.

### D3. Chip "thành công": 3 tổ hợp nền/chữ khác nhau

| Tổ hợp | Contrast | Bằng chứng |
|---|---|---|
| `bg-emerald-50 text-emerald-600` | **3.47:1 (FAIL)** | `hospital:386`, `hospital:503` |
| `bg-emerald-100 text-emerald-700` | 4.9:1 (đạt) | `page:38`, `sections:38` (cùng object `badge`) |
| `bg-green-100 text-green-800` | 6.49:1 (đạt) | `clinic-2d:2040`, `clinic-3d:957` |

Cùng nghĩa "đang hoạt động / thành công" nhưng 3 tổ hợp; tổ hợp ở hospital là **dưới AA thật**.

Các nhóm khác cũng đa biến thể (`text main` 4 shade, `border` 2 shade, `warning text` 4 shade) nhưng đọc ngữ cảnh thì phần lớn là phân cấp thị giác hợp lý (heading vs body vs caption). Tôi **không** liệt kê chúng là defect; bảng đầy đủ nằm trong output của script (32 nhóm đa biến thể).

---

## 4. Đề xuất palette (14 slot, tên + giá trị + contrast)

Palette dựng trên đúng palette Tailwind v4 đang cài (`node_modules/tailwindcss/theme.css`, 288 swatch được parse từ oklch → sRGB). Vì vậy các số dưới đây **khác bản v3** một chút (emerald-700 = `#007a55`, trắng/emerald-700 = **5.36:1**, không phải 5.48).

| # | slot | value | hex | vai trò |
|---:|---|---|---|---|
| 1 | `canvas` | `slate-50` | #f8fafc | nền trang |
| 2 | `surface` | `white` | #ffffff | card / panel / input |
| 3 | `surface-muted` | `slate-100` | #f1f5f9 | thead, chip mờ, hover |
| 4 | `border` | `slate-200` | #e2e8f0 | viền card + input |
| 5 | `border-strong` | `slate-300` | #cad5e2 | viền focus/selected |
| 6 | `ink` | `slate-900` | #0f172b | chữ chính |
| 7 | `ink-muted` | `slate-600` | #45556c | chữ phụ |
| 8 | `ink-subtle` | `slate-500` | #62748e | chữ cấp 3 (4.76:1 trên surface) |
| 9 | `primary` | `emerald-700` | #007a55 | CTA chính / badge thành công |
| 10 | `primary-hover` | `emerald-800` | #006045 | hover/active của CTA |
| 11 | `on-primary` | `white` | #ffffff | chữ/icon trên primary |
| 12 | `focus` | `blue-600` | #155dfc | focus ring |
| 13 | `danger` | `rose-700` | #c70036 | chữ lỗi (surface rose-50, border rose-200) |
| 14 | `warning` | `amber-800` | #973c00 | chữ cảnh báo (surface amber-50, border amber-200) |
| + | `info/link` | `blue-700` | #1447e6 | link, chữ info (surface blue-50) |
| + | `success` | `emerald-700` | #007a55 | alias của primary |

Quy ước đếm: **14 slot**; slot trạng thái sở hữu 3 shade (text/surface/border) nhưng là **một quyết định**.
`info` và `success` là alias khai báo thêm, không tính vào 14.

### 4.1 Contrast các cặp chính (tính từ palette đã cài)

| Cặp | Ratio | Ngưỡng | Kết |
|---|---:|---:|---|
| ink trên surface | 17.83:1 | 4.5 | PASS |
| ink trên canvas | 17.04:1 | 4.5 | PASS |
| ink-muted trên surface / canvas | 7.58 / 7.25 | 4.5 | PASS |
| ink-subtle trên surface / canvas | 4.76 / 4.55 | 4.5 | PASS (sát ngưỡng) |
| trắng trên primary | 5.36:1 | 4.5 | PASS |
| trắng trên primary-hover | 7.61:1 | 4.5 | PASS |
| focus ring trên surface / canvas | 5.25 / 5.01 | 3 | PASS |
| danger trên surface / danger-surface | 6.03 / 5.49 | 4.5 | PASS |
| warning trên warning-surface / surface | 6.84 / 7.09 | 4.5 | PASS |
| success trên success-surface / surface | 5.09 / 5.36 | 4.5 | PASS |
| info/link trên surface / info-surface | 6.83 / 6.28 | 4.5 | PASS |
| accent trên accent-surface | 6.65:1 | 4.5 | PASS |
| `danger-border` (rose-200) trên surface | 1.42:1 | — | **n/a**: viền trang trí, không phải chỉ báo duy nhất (1.4.11 không áp dụng) |

**Cặp dưới ngưỡng trong palette đề xuất: 0.** Ngưỡng sát nhất là `ink-subtle` trên canvas 4.55:1 (chỉ dùng cho chữ ≥ 14 px; nếu cần chữ nhỏ hơn, dùng `ink-muted`).

### 4.2 Mapping cũ → mới (26 nhóm; số use đo trong snapshot)

| Slot mới | Token cũ bị gộp | Use |
|---|---|---:|
| canvas | bg-slate-50 | 87 |
| surface | bg-white | 163 |
| surface-muted | bg-slate-100, bg-slate-200 | 65 |
| border | border-slate-200, -100, blue-100, blue-200 | 171 |
| border-strong | border-slate-300, -700 | 53 |
| ink | text-slate-900, -950, -800, -700 | 218 |
| ink-muted | text-slate-600, -500 | 253 |
| ink-subtle | text-slate-400 | 36 |
| primary | bg-emerald-700, -600, -500, bg-green-500 | 49 |
| primary-hover | bg-emerald-800, hover:bg-emerald-800/-700 | 8 |
| focus | ring-blue-500, ring-blue-100, ring-emerald-500/-600/-700, outline-blue-600 | 184 |
| danger | text-rose-700/-800/-600, text-red-700/-800/-600/-500/-900 | 36 |
| danger-surface | bg-rose-50, bg-red-50, bg-red-100 | 19 |
| danger-border | border-rose-200/-100, border-red-200/-300/-400 | 20 |
| warning | text-amber-800/-900/-700/-600 | 32 |
| warning-surface | bg-amber-50, bg-amber-100 | 26 |
| success | text-emerald-700/-800/-900/-600/-500, text-green-800 | 54 |
| success-surface | bg-emerald-50, bg-emerald-100, bg-green-100 | 43 |
| info/link | text-blue-700/-600/-800/-400, text-indigo-600 | 99 |
| info-surface | bg-blue-50/-100/-200 | 25 |
| accent (+surface/border) | text-violet-*, bg-violet-50/100, border-violet-200/300 | 29 |

**Hiệu quả gộp: 85 / 135 token màu (63%) và 1784 / 2047 use (87%)** đi qua 26 dòng mapping.
Ngoài mapping còn ring/shadow/neutral-mid/white-border — cố ý giữ nguyên.

### 4.3 Cặp cũ đang dưới ngưỡng (13 cặp, đo trên palette thật)

| Cặp cũ | Ratio | Ghi chú |
|---|---:|---|
| white trên emerald-600 | 3.65 | **D2**, 11 use |
| white trên emerald-500 | 2.47 | chỉ dùng làm chấm trạng thái, không chữ |
| white trên green-500 | 2.22 | chỉ dùng làm chấm trạng thái |
| emerald-600 trên emerald-50 | 3.47 | **D3**, hospital:386/503 |
| emerald-600 trên white | 3.65 | text-emerald-600 (14 use) |
| emerald-500 trên white | 2.47 | 1 use (`QueueClient:636`) |
| red-500 trên white | 3.81 | 1 use (`register:438`) |
| blue-400 trên white | 2.64 | 1 use (`opds:718`) |
| blue-100 trên blue-600 | 4.30 | 2 use (`QueueClient:432/440`) |
| amber-600 trên white | 3.20 | 3 use (admin/hospital) |
| violet-500 trên white | 4.40 | 1 use (`Clinic3DClient:674`) |
| slate-400 trên white (không có override) | 2.63 | **được cứu bởi** `.text-slate-400{color:#64748b!important}` = 4.76 |
| slate-200 trên white | 1.23 | `text-slate-200` ở `error.tsx`/`not-found.tsx` (chữ trang trí) |

Ghi chú quan trọng: `text-slate-400` đạt AA **nhờ một override `!important` trong globals.css**, không nhờ token. Đây là nợ ngầm: đổi token màu là mất luôn lá chắn. Đề xuất thay bằng `ink-subtle` (slate-500) và xoá override.

---

## 5. VERIFY

### 5.1 Kết quả

| Bước | Lệnh | Exit | Thời gian | Ghi chú |
|---|---|---:|---:|---|
| syntax census | `node --check a11y_v79_color_census.mjs` | 0 | — | |
| syntax proposal | `node --check a11y_v79_token_proposal.mjs` | 0 | — | |
| census | `node a11y_v79_color_census.mjs` | 0 | 0.65 s | 42 file / 2048 occurrence |
| proposal | `node a11y_v79_token_proposal.mjs` | 0 | 0.7 s | 2047 + 1 CSS = **2048**, khớp census cùng snapshot |
| regression | `cd frontend && node ../HANDOFF…/a11y_v77_regress.mjs` | 0 | 1.13 s | **19 assertion, failures=0** |
| typecheck | `./node_modules/.bin/tsc --noEmit` | **0** | 55.07 s | 0 dòng output |
| lint | `./node_modules/.bin/eslint lib/i18n.tsx components/LanguageSwitcher.tsx components/SkipLink.tsx` | **0** | 65.72 s | 0 dòng output |
| hash owned | `sha256sum …` | — | — | i18n `285c2e02`, switcher `74ee70dc`, SkipLink `f3dc44cb` — **không đổi** |

Regression 19 assertion gồm: parity 310/310, enOnly/hiOnly=0, placeholder 15 key/21 site (MISSING=EXTRA=0), 12 hostile key, vars 7/7, P1 7+throw, listener 2/0/1/2/0, setLocale A1–A4, 404 3 t()/0 cứng, 2×2 replica, `a11y.skipToContent`, thuật ngữ cancel, matrix **310×2×2=1240 call 0 violation**, switcher (a) motion-reduce 1 + transition còn, (b) outline 2 px + offset 2 px, (c) aria-label nêu đích, (d) ring 5.17:1.

### 5.2 Sự cố đồng thời (khai báo, không giấu)

1. **03:16:04Z `tsc` fail `TS1109 app/verify/page.tsx(156,3)`** — lane khác đang ghi file; mtime cuối của file là **03:16:24Z**, tức bản tôi đọc nằm giữa lúc ghi. Chạy lại sau khi ghi xong: **EXIT 0**. Không phải defect sản phẩm, là snapshot giữa ghi.
2. Trong phiên, `admin/page.tsx` được lane khác sửa (03:14Z) ⇒ tổng use 2043 → 2048 và bg token 48 → 49 giữa hai lần đo. Số cuối trong báo cáo là snapshot **04:13:05Z**.
3. `doctor/page.tsx`, `hospital/page.tsx`, `register/page.tsx`, `SectionLoginClient.tsx`, `ClinicSceneR3F.tsx`, `sections/page.tsx` cũng đổi trong khoảng 02:57–03:41Z. **Số dòng file:dòng ở §3 có thể đã xê dịch**; trước khi sửa phải chạy lại census và grep token, đừng tin số dòng tuyệt đối.

### 5.3 Self-check sau khi viết báo cáo (04:54:46Z)

Chạy lại toàn bộ script sau khi báo cáo được ghi: `node --check` 2/2 PASS; census và proposal vẫn khớp tuyệt đối ở **2049** occurrence (một lane vừa thêm 1 use sau snapshot 04:13Z); regression vẫn **19 assertion / failures=0**; hash 3 file owned vẫn `285c2e02 / 74ee70dc / f3dc44cb`. Con số trong báo cáo giữ nguyên theo snapshot 04:13:05Z để mọi bảng khớp nhau; khi hành động, hãy dùng lần chạy mới nhất.

---

## 6. Việc coordinator cần điều phối (không nằm trong ownership của lane này)

| Ưu tiên | Việc | File cần đổi | Chủ sở hữu |
|---|---|---|---|
| 1 | D2: `bg-emerald-600 text-white` → `bg-emerald-700` (11 use) | `app/doctor/page.tsx`, `app/clinic-2d/Clinic2DClient.tsx`, `app/clinic-2d/Clinic3DClient.tsx` | Ops + Clinic2D |
| 2 | D3: `bg-emerald-50 text-emerald-600` → `bg-emerald-50 text-emerald-700` (2 use) | `app/hospital/page.tsx` | Ops |
| 3 | D1: chọn rose làm họ lỗi chuẩn, đổi red-* → rose-* (5 use) | `app/verify/page.tsx`, `app/register/page.tsx`, `app/queue/[id]/QueueClient.tsx` | Public + Queue |
| 4 | Thay `text-slate-400` bằng `text-slate-500` rồi xoá override `!important` trong globals.css (26 use) | toàn bộ + `app/globals.css` | nhiều lane + Foundation |
| 5 | Nhận palette 14 slot vào `@theme` (`--color-canvas`…`--color-warning`) và đổi dần theo mapping §4.2 | `app/globals.css` + 5 file đậm đặc nhất | Foundation điều phối, từng lane áp file mình |

Không có đề xuất nào yêu cầu thêm i18n key, không đổi parity 310, không sửa file của lane khác trong vòng này.

---

## 7. Điều KHÔNG được tuyên bố

- Không có ảnh chụp, không có đo contrast runtime, không có LCP/CLS/INP.
- "Defect nhất quán" ở §3 là **đọc ngữ cảnh source**, không phải đánh giá thẩm mỹ.
- Không tuyên bố palette mới "đẹp hơn"; chỉ tuyên bố: phủ đủ vai trò, mapping được, và **0 cặp chữ dưới ngưỡng** trong các cặp chính.
- Không tuyên bố toàn bộ 2048 use đã được phân loại đúng 100%: heuristic có 3 false positive đã khai báo (pink badge, emerald-500/green-500 chấm trạng thái, text-slate-200 trang trí).
