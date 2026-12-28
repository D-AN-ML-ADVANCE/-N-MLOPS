# PALETTE MAPPING — lớp token semantic + lộ trình sweep (A11Y v81)

Ngày: 2026-12-18 · Lane UX-A11Y · Snapshot đo: 2026-12-18T10:41Z (tree đang được lane khác ghi đồng thời)
**Không sửa file lane khác trong vòng này**; chỉ thêm token layer vào `frontend/app/globals.css`.
**Không browser, không `next build`** ⇒ không có contrast runtime/ảnh chụp.

## 0. Trạng thái token layer (đã làm)

| Hạng mục | Trước | Sau |
|---|---|---|
| `frontend/app/globals.css` sha256 | `15f8b38d…` | **`e0d8e6ad…`** |
| Dòng trong globals.css | 70 | 95 (chỉ thêm block `@theme` + comment) |
| Token semantic | 0 | **16 biến** (14 lõi + alias `info`/`success`) |
| Utility Tailwind sinh ra | 0 (không có class nào dùng tên mới) | `bg-canvas`, `text-ink`, `border-danger`, … sẵn sàng |
| CSS compile (Tailwind 4.3.3, postcss) | 78 843 byte, sha `0976bf5f…` | **78 843 byte, sha `0976bf5f…` (byte-identical)** |
| Class trong file lane khác | — | **0 thay đổi** |
| Parity i18n | 330 / 330 | **330 / 330** (không đổi) |

Block đã thêm: `@theme { --color-canvas … --color-success }` với hex là **đúng giá trị sRGB** của swatch
Tailwind v4 đang cài (`node_modules/tailwindcss/theme.css`, oklch → sRGB, sai số 0/16). Vì chưa class nào
dùng tên mới, Tailwind prune toàn bộ biến chưa dùng ⇒ **output CSS không đổi một byte** (xem §4).
Khi một lane đổi `bg-slate-50` → `bg-canvas`, Tailwind sẽ sinh
`.bg-canvas { background-color: var(--color-canvas); }` (đã kiểm bằng `@source inline(...)`).

## 1. 16 slot → hex → contrast (tính thật từ hex khai báo)

Nguồn: `a11y_v81_token_proof.mjs` (EXIT 0, 5 assertion). Ngưỡng: chữ >= 4.5:1, focus ring >= 3:1.

| slot | Tailwind v4 | hex | slot-vs-canvas | slot-vs-surface | threshold |
|---|---|---|---:|---:|---|
| canvas | slate-50 | #f8fafc | 1.00:1 | 1.05:1 | n/a (bg/border) |
| surface | white | #ffffff | 1.05:1 | 1.00:1 | n/a (bg/border) |
| surface-muted | slate-100 | #f1f5f9 | 1.05:1 | 1.10:1 | n/a (bg/border) |
| border | slate-200 | #e2e8f0 | 1.18:1 | 1.23:1 | n/a (bg/border) |
| border-strong | slate-300 | #cad5e2 | 1.42:1 | 1.49:1 | n/a (bg/border) |
| ink | slate-900 | #0f172b | 17.04:1 | 17.83:1 | >= 4.5:1 |
| ink-muted | slate-600 | #45556c | 7.25:1 | 7.58:1 | >= 4.5:1 |
| ink-subtle | slate-500 | #62748e | 4.55:1 | 4.76:1 | >= 4.5:1 |
| primary | emerald-700 | #007a55 | 5.13:1 | 5.36:1 | >= 4.5:1 |
| primary-hover | emerald-800 | #006045 | 7.27:1 | 7.61:1 | n/a (bg/border) |
| on-primary | white | #ffffff | 1.05:1 | 1.00:1 | n/a (bg/border) |
| focus | blue-600 | #155dfc | 5.01:1 | 5.25:1 | >= 3:1 |
| danger | rose-700 | #c70036 | 5.76:1 | 6.03:1 | >= 4.5:1 |
| warning | amber-800 | #973c00 | 6.78:1 | 7.09:1 | >= 4.5:1 |
| info | blue-700 | #1447e6 | 6.53:1 | 6.83:1 | >= 4.5:1 |
| success | emerald-700 | #007a55 | 5.13:1 | 5.36:1 | >= 4.5:1 |

Cặp bắt buộc (20 cặp, **0 cặp dưới ngưỡng**):

## Required pairs
PASS  ink on surface: 17.83:1 (min 4.5:1)
PASS  ink on canvas: 17.04:1 (min 4.5:1)
PASS  ink-muted on surface: 7.58:1 (min 4.5:1)
PASS  ink-muted on canvas: 7.25:1 (min 4.5:1)
PASS  ink-subtle on surface: 4.76:1 (min 4.5:1)
PASS  ink-subtle on canvas: 4.55:1 (min 4.5:1)
PASS  on-primary on primary: 5.36:1 (min 4.5:1)
PASS  on-primary on primary-hover: 7.61:1 (min 4.5:1)
PASS  focus on surface: 5.25:1 (min 3:1)
PASS  focus on canvas: 5.01:1 (min 3:1)
PASS  danger on surface: 6.03:1 (min 4.5:1)
PASS  danger on canvas: 5.76:1 (min 4.5:1)
PASS  warning on surface: 7.09:1 (min 4.5:1)
PASS  warning on canvas: 6.78:1 (min 4.5:1)
PASS  info on surface: 6.83:1 (min 4.5:1)
PASS  info on canvas: 6.53:1 (min 4.5:1)
PASS  success on surface: 5.36:1 (min 4.5:1)
PASS  success on canvas: 5.13:1 (min 4.5:1)
PASS  primary on surface: 5.36:1 (min 4.5:1)
PASS  primary on canvas: 5.13:1 (min 4.5:1)

Ghi chú: nền body thật hiện là `--background: #f6f9fc` (giá trị custom, **không đổi**, không phải token
`canvas` #f8fafc). `ink-subtle` trên nền body thật = **4.51:1** (vẫn đạt 4.5:1, sát ngưỡng). Nếu sau này
đổi body sang `canvas` thì là 4.55:1.

## 2. 26 nhóm token cũ → slot mới (snapshot 10:41Z, 1 734 use / 18 file)

Quy tắc đọc cột **Loại thay đổi**:
- **EXACT**: hex token cũ == hex slot ⇒ đổi tên **không đổi màu render**.
- **COLLAPSE**: token cũ khác sắc độ ⇒ đổi tên **có đổi màu** (gộp về một sắc độ chuẩn). Chỉ làm sau khi
  chủ dự án/coordinator chấp nhận gộp; ưu tiên sửa defect contrast D1–D3 trước (mục 3).
- Các slot `danger-surface`, `danger-border`, `warning-surface`, `warning-border`, `success-surface`,
  `success-border`, `info-surface`, `info-border`, `accent*` **chưa được khai báo trong lớp token**
  (đúng phạm vi 14 lõi + alias); hiện vẫn dùng shade Tailwind trực tiếp. Có thể bổ sung đợt sau nếu
  coordinator duyệt mở rộng.

| # | Nhóm/slot | Token cũ (số use) | Tổng | Token layer? | Loại thay đổi |
|---:|---|---|---:|---|---|
| 1 | `canvas` | `bg-slate-50`=87 | 87 | có (`--color-canvas`) | EXACT (giữ màu) |
| 2 | `surface` | `bg-white`=166 | 166 | có (`--color-surface`) | EXACT (giữ màu) |
| 3 | `surface-muted` | `bg-slate-100`=60 · `bg-slate-200`=5 | 65 | có (`--color-surface-muted`) | EXACT + COLLAPSE |
| 4 | `border` | `border-slate-200`=132 · `border-slate-100`=24 · `border-blue-200`=10 · `border-blue-100`=5 | 171 | có (`--color-border`) | EXACT + COLLAPSE |
| 5 | `border-strong` | `border-slate-300`=51 · `border-slate-700`=2 | 53 | có (`--color-border-strong`) | EXACT + COLLAPSE |
| 6 | `ink` | `text-slate-900`=88 · `text-slate-700`=59 · `text-slate-800`=39 · `text-slate-950`=30 | 216 | có (`--color-ink`) | EXACT + COLLAPSE |
| 7 | `ink-muted` | `text-slate-600`=144 | 144 | có (`--color-ink-muted`) | EXACT (giữ màu) |
| 8 | `ink-subtle` | `text-slate-500`=144 | 144 | có (`--color-ink-subtle`) | EXACT (giữ màu) |
| 9 | `primary` | `bg-emerald-700`=26 · `bg-emerald-500`=9 · `bg-green-500`=4 · `bg-emerald-600`=2 | 41 | có (`--color-primary`) | EXACT + COLLAPSE |
| 10 | `primary-hover` | `bg-emerald-800`=13 | 13 | có (`--color-primary-hover`) | EXACT (giữ màu) |
| 11 | `focus` | `ring-blue-500`=92 · `ring-emerald-500`=59 · `ring-blue-100`=18 · `ring-emerald-600`=8 · `ring-emerald-700`=6 · `outline-blue-600`=1 | 184 | có (`--color-focus`) | EXACT + COLLAPSE |
| 12 | `danger` | `text-rose-700`=13 · `text-rose-600`=11 · `text-rose-800`=4 · `text-red-700`=4 · `text-red-800`=3 · `text-red-600`=2 · `text-red-900`=1 · `text-pink-700`=1 | 39 | có (`--color-danger`) | EXACT + COLLAPSE |
| 13 | `danger-surface` | `bg-rose-50`=14 · `bg-red-50`=3 · `bg-red-100`=1 · `bg-pink-50`=1 | 19 | chưa có (shade trực tiếp) | EXACT + COLLAPSE |
| 14 | `danger-border` | `border-rose-200`=14 · `border-red-300`=1 · `border-pink-200`=1 · `border-rose-100`=1 | 17 | chưa có (shade trực tiếp) | EXACT + COLLAPSE |
| 15 | `warning` | `text-amber-900`=13 · `text-amber-800`=11 · `text-amber-700`=5 · `text-amber-600`=3 | 32 | có (`--color-warning`) | EXACT + COLLAPSE |
| 16 | `warning-surface` | `bg-amber-50`=18 · `bg-amber-100`=8 | 26 | chưa có (shade trực tiếp) | EXACT + COLLAPSE |
| 17 | `warning-border` | `border-amber-200`=12 · `border-amber-300`=3 | 15 | chưa có (shade trực tiếp) | EXACT + COLLAPSE |
| 18 | `success` | `text-emerald-700`=27 · `text-emerald-600`=12 · `text-emerald-900`=7 · `text-emerald-800`=5 · `text-green-800`=2 · `text-emerald-500`=1 | 54 | có (`--color-success`) | EXACT + COLLAPSE |
| 19 | `success-surface` | `bg-emerald-50`=34 · `bg-emerald-100`=7 · `bg-green-100`=2 | 43 | chưa có (shade trực tiếp) | EXACT + COLLAPSE |
| 20 | `success-border` | `border-emerald-200`=16 · `border-emerald-600`=4 · `border-emerald-100`=3 | 23 | chưa có (shade trực tiếp) | EXACT + COLLAPSE |
| 21 | `info` | `text-blue-600`=68 · `text-blue-700`=27 · `text-blue-800`=2 · `text-indigo-600`=1 · `text-blue-400`=1 | 99 | có (`--color-info`) | EXACT + COLLAPSE |
| 22 | `info-surface` | `bg-blue-50`=19 · `bg-blue-100`=5 · `bg-blue-200`=1 | 25 | chưa có (shade trực tiếp) | EXACT + COLLAPSE |
| 23 | `info-border` | `border-blue-500`=19 · `border-blue-300`=6 · `border-blue-600`=4 | 29 | chưa có (shade trực tiếp) | COLLAPSE |
| 24 | `accent` | `text-violet-900`=6 · `text-violet-700`=4 · `text-violet-500`=1 | 11 | chưa có (shade trực tiếp) | EXACT + COLLAPSE |
| 25 | `accent-surface` | `bg-violet-50`=5 · `bg-violet-100`=5 | 10 | chưa có (shade trực tiếp) | EXACT + COLLAPSE |
| 26 | `accent-border` | `border-violet-200`=5 · `border-violet-300`=3 | 8 | chưa có (shade trực tiếp) | EXACT + COLLAPSE |

## 3. Thứ tự an toàn (đề xuất, KHÔNG thực hiện sweep ở vòng này)

| Bước | Việc | Rủi ro màu | File |
|---:|---|---|---|
| 0 | Sửa 3 defect đã đo ở v79: **D2** `bg-emerald-600 text-white` → `bg-emerald-700`; **D3** `bg-emerald-50 text-emerald-600` → `text-emerald-700`; **D1** `red-*` → `rose-*` trong error alert | Có chủ đích (tăng contrast) | `app/doctor/page.tsx`, `app/clinic-2d/Clinic2DClient.tsx`, `app/clinic-2d/Clinic3DClient.tsx`, `app/hospital/page.tsx`, `app/verify/page.tsx`, `app/register/page.tsx`, `app/queue/[id]/QueueClient.tsx` |
| 1 | Sweep **EXACT only** cho nhóm nền/neutral/chữ: `bg-slate-50`→`bg-canvas`, `bg-white`→`bg-surface`, `bg-slate-100`→`bg-surface-muted`, `border-slate-200`→`border-border`, `border-slate-300`→`border-border-strong`, `text-slate-900`→`text-ink`, `text-slate-600`→`text-ink-muted`, `text-slate-500`→`text-ink-subtle` | **Không đổi màu** (EXACT) | 18 file bên dưới; 5 file đậm đặc: Clinic3DClient (333), Clinic2DClient (250), admin (193), opds (185), doctor (169) |
| 2 | Sweep **EXACT** cho trạng thái: `bg-emerald-700`→`bg-primary`, `bg-emerald-800`→`bg-primary-hover`, `text-rose-700`→`text-danger`, `text-amber-800`→`text-warning`, `text-emerald-700`→`text-success`, `text-blue-700`→`text-info`, `outline-blue-600`→`outline-focus` | **Không đổi màu** (EXACT) | các file có token tương ứng trong bảng §2 |
| 3 | Quyết định **COLLAPSE** theo từng nhóm (ví dụ `text-slate-700/800/950`→`text-ink`; `ring-emerald-500`→`ring-focus`; `text-blue-600`→`text-info`; `text-amber-900`→`text-warning`) | Có đổi màu; cần coordinator duyệt từng nhóm | theo bảng §2 |
| 4 | Sau khi hết class cũ: bỏ các shade không dùng; có thể xoá `!important` cũ trong globals nếu còn (hiện không còn override `text-slate-400`) | Có kiểm soát | `app/globals.css` (A11Y), nhiều lane |

Lưu ý thứ tự: **không** sweep `text-slate-500`→`text-ink-muted` (COLLAPSE đậm hơn) nếu đang muốn giữ
4.76:1 của `ink-subtle`; mapping chuẩn là `text-slate-500` → `text-ink-subtle` (EXACT).

## 4. Bằng chứng không đổi màu / không đổi output CSS

1. **Proof script** `node HANDOFF_SWARM_RESET_2026-12-16/a11y_v81_token_proof.mjs` → **EXIT 0**, 5/5 assertion:
   16 slot đúng, không trùng, hex == swatch Tailwind v4 (0/16 lệch), 0/20 cặp contrast dưới ngưỡng,
   0 class hiện có dùng tên token mới.
2. **Control âm** (chạy trên bản copy trong scratch, không chạm repo):
   - đổi `--color-ink-subtle` thành `#94a3b8` ⇒ `mismatch=1/16`, `below=2/20`, **EXIT 1**;
   - xoá `--color-warning` ⇒ `count=15 missing=warning`, `mismatch=1/16`, `below=2/20`, **EXIT 1**.
3. **Compile CSS trước/sau** (Tailwind 4.3.3 qua `@tailwindcss/postcss`, base `frontend/`):
   trước 78 843 byte sha `0976bf5f4092ab400c11178bc0c7bbc11bb04ae59c9b42372139894048354261`,
   sau 78 843 byte **cùng sha**, `diff` rỗng ⇒ thêm `@theme` **không đổi output build hiện tại**
   (biến chưa dùng bị prune). Không cần coordinator build lại vì lý do CSS, nhưng coordinator vẫn có thể
   build kiểm như thường lệ.
4. **Emit check** (file CSS tạm trong scratch, `@source inline(...)`): `bg-canvas`,
   `text-ink`, `bg-primary`, `text-on-primary`, `border-danger`, `text-info` đều sinh utility dạng
   `color/background-color: var(--color-…)`; `--color-canvas: #f8fafc` có mặt trong `:root`.

## 5. Verify vòng 81

| Bước | Lệnh | Exit | Thời gian | Kết quả |
|---|---|---:|---:|---|
| syntax proof | `node --check HANDOFF…/a11y_v81_token_proof.mjs` | 0 | — | |
| proof | `node HANDOFF…/a11y_v81_token_proof.mjs` | **0** | 0.20 s | 5 assertion, failures=0 |
| control âm | 2 bản copy scratch | **1** / **1** | — | đều FAIL đúng kỳ vọng (3 / 2 assertion FAIL) |
| regression v80 | `cd frontend && node ../HANDOFF…/a11y_v80_regress.mjs` | **0** | 0.53 s | **24 assertion**, parity 330/330, matrix 330×2×2=1320 call 0 violation, switcher (a)-(d) pass (ring 5.17:1) |
| typecheck | `./node_modules/.bin/tsc --noEmit` | **0** | 15.29 s | 0 dòng output |
| lint 3 file owned | `./node_modules/.bin/eslint lib/i18n.tsx components/LanguageSwitcher.tsx components/SkipLink.tsx` | **0** | 25.25 s | 0 dòng output |
| hash owned | `sha256sum …` | — | — | i18n `31f95585`, switcher `74ee70dc`, SkipLink `f3dc44cb`, Clinic3DClient `d9dbe34a` **không đổi**; globals `15f8b38d` → **`e0d8e6ad`** |

## 6. File → khu vực / lane (đề xuất, coordinator xác nhận)

| Khu vực / lane | File (mapped-token uses) |
|---|---|
| 3D | `app/clinic-2d/Clinic3DClient.tsx` (333) |
| Clinic2D | `app/clinic-2d/Clinic2DClient.tsx` (250) |
| Ops | `app/admin/page.tsx` (193), `app/doctor/page.tsx` (169), `app/hospital/page.tsx` (147), `app/register/page.tsx` (61) |
| Public | `app/opds/page.tsx` (185), `app/verify/page.tsx` (43), `app/check-token/page.tsx` (39), `app/privacy/page.tsx` (15), `app/login/[section]/SectionLoginClient.tsx` (53) |
| Queue | `app/queue/[id]/QueueClient.tsx` (102) |
| Home | `app/page.tsx` (69), `app/sections/page.tsx` (63) |
| A11Y | `components/LanguageSwitcher.tsx` (6), `components/SkipLink.tsx` (1) |
| Foundation / chung | `app/not-found.tsx` (3), `app/error.tsx` (2) |

## 7. Điều KHÔNG tuyên bố

- Không có browser/contrast runtime/ảnh chụp; mọi số contrast là **tính từ hex** khai báo/theme.css.
- Không tuyên bố sweep xong: toàn bộ 1 734 use vẫn dùng class cũ; đây chỉ là lớp token + bản đồ.
- Không tuyên bố `COLLAPSE` an toàn về thẩm mỹ; chỉ nói màu sẽ đổi và cần duyệt.
- Số `file:dòng` theo snapshot 10:41Z; tree đang bị lane khác ghi nên phải chạy lại census trước khi sweep.

### Appendix — file:dòng theo slot (snapshot hiện tại)

#### `app/admin/page.tsx`

`canvas` (10): 371,396,405,617,797,808,829,877,891,930 · `surface` (20): 352,396,405,455,476,490,500,512,522,532,542,558,597,628,693,755,796,877,890,900 · `surface-muted` (4): 369,574,1069,1107 · `border` (32): 352,371,396,405,455,490,500,512,522,532,542,558-559,617,628-629,693-694,755-756,796-797,808,877,890-891,900,930,941,1003,1010,1049 · `ink` (30): 350,360,371,396,405,429,445,455,494,546,565,574,631,695,746,758,798,830,836,846,877,893,934,942,1004,1030,1050,1061,1107,1110 · `ink-muted` (15): 491,497,501,513,519,523,529,533,543,844,1033-1036,1067 · `ink-subtle` (30): 386,422,429,449,568,617,634,685,698,732,747,761,788,801,808,823,847,855,896,900,931,935,945,1005,1010,1023,1051,1056,1063,1105 · `primary` (2): 374,835 · `focus` (3): 396,405,422 · `danger` (6): 422,469,476,536,539,865 · `danger-surface` (2): 469,865 · `danger-border` (2): 469,865 · `warning` (9): 561,589,592,597,838,867,1081-1082,1096 · `warning-surface` (5): 561,584,838,867,1080 · `warning-border` (5): 584,597,838,867,1080 · `success` (4): 526,553,610,868 · `success-surface` (2): 610,868 · `success-border` (2): 610,868 · `info` (8): 363,504,507,516,638,851,858,1037 · `info-surface` (2): 638,851

#### `app/check-token/page.tsx`

`canvas` (1): 206 · `surface` (4): 79,106,151 · `border` (5): 79,106,151,193,206 · `ink` (4): 78,114,129,151 · `ink-muted` (3): 97,124,194 · `ink-subtle` (4): 87,117,151,206 · `focus` (4): 81,97,151,180 · `danger` (2): 159,171 · `danger-surface` (2): 159,171 · `danger-border` (2): 159,171 · `info` (6): 97,108,111,163,198 · `info-surface` (1): 108 · `info-border` (1): 151

#### `app/clinic-2d/Clinic2DClient.tsx`

`canvas` (22): 1363,1403,1430,1445,1457,1471,1478,1485,1493,1510,2057,2061,2065,2071,2078,2130,2147,2166,2181,2187,2233,2268 · `surface` (28): 1361,1363,1391,1430,1432,1445,1447,1457,1459,1471,1478,1485,1493,1510,2013,2037,2095,2111,2114,2119,2130,2147,2166,2177,2181,2187,2207,2233 · `surface-muted` (21): 1363,1408,1430,1432,1445,1447,1457,1459,1471,1478,1485,1493,1510,2045,2130,2147,2166,2181,2187,2250,2268 · `border` (9): 1361,1363,2037,2078,2095,2130,2147,2207-2208 · `border-strong` (17): 1391,1403,1430,1445,1457,1471,1478,1485,1493,1505,1510,2013,2166,2177,2181,2187,2233 · `ink` (28): 1327,1363,1396,1403,1408,1430,1432,1445,1447,1457,1459,2017,2022,2059,2063,2067,2073,2078,2095,2104,2132,2150,2166,2181,2187,2199,2233,2278 · `ink-muted` (30): 1372,1375,1382,1396,1408,1422,1437,1463-1464,2014,2045,2052,2058,2062,2066,2072,2092,2106,2108,2126,2133,2143,2151,2210,2226,2250,2281,2284,2300,2312 · `ink-subtle` (8): 1391,2063,2114,2119,2239,2284,2290,2294 · `primary` (11): 1328,1367,1430,1445,1457,2023,2162,2218,2275,2279,2304 · `primary-hover` (3): 2162,2218,2304 · `focus` (27): 1328,1363,1396,1408,1430,1445,1457,1471,1478,1485,1493,1510,2130,2147,2162,2166,2177,2181,2187,2218,2233,2268,2304,2316 · `danger` (4): 2067,2250,2284,2293 · `danger-surface` (1): 2250 · `warning` (6): 2048,2067,2085,2170,2250,2284 · `warning-surface` (6): 2048,2085,2170,2250 · `warning-border` (2): 2085,2170 · `success` (10): 1466,2045,2049,2177,2189,2195,2199,2250,2294,2316 · `success-surface` (8): 1466,2045,2049,2177,2194,2250,2268 · `success-border` (3): 2177,2194,2268 · `accent` (2): 2103,2111 · `accent-surface` (2): 2102,2111 · `accent-border` (2): 2102,2111

#### `app/clinic-2d/Clinic3DClient.tsx`

`canvas` (27): 515,556,583,598,610,624,631,638,646,695,709,718,730,741,751,833,854,976,980,984,990,1042,1059,1089,1095,1141,1176 · `surface` (43): 25,513,515,544,583,585,598,600,610,612,624,631,638,646,676,695,709,718,730,741,751,803,819,833,843,854,878,890,899,905,932,956,1007,1023,1026,1031,1042,1059,1085,1089,1095,1115,1141 · `surface-muted` (28): 515,561,583,585,598,600,610,612,624,631,638,646,695,709,718,730,741,751,833,854,964,1042,1059,1089,1095,1158,1176,1187 · `border` (9): 513,515,819,956,1007,1042,1059,1115-1116 · `border-strong` (27): 544,556,583,598,610,624,631,638,646,691,695,709,718,730,741,751,833,843,854,878,890,899,932,1085,1089,1095,1141 · `ink` (38): 25,479,515,549,556,561,583,585,598,600,610,612,709,718,751,803,833,843,854,878,890,905,936,941,978,982,986,992,1007,1016,1044,1062,1089,1095,1107,1141,1186-1187 · `ink-muted` (33): 524,527,534,549,561,575,590,616-617,660,827,867,933,964,971,977,981,985,991,1004,1018,1020,1038,1045,1055,1063,1118,1134,1158,1190,1193,1209,1221 · `ink-subtle` (8): 544,982,1026,1031,1147,1193,1199,1203 · `primary` (15): 480,519,583,598,610,709,718,863,901,942,1074,1126,1183,1188,1213 · `primary-hover` (4): 863,1074,1126,1213 · `focus` (38): 480,515,549,561,583,598,610,624,631,638,646,695,709,718,730,741,751,766,833,843,854,863,878,890,1042,1059,1074,1085,1089,1095,1126,1141,1176,1213,1225 · `danger` (6): 794,986,1158,1187,1193,1202 · `danger-surface` (3): 794,1158,1187 · `danger-border` (1): 794 · `warning` (8): 798,967,986,997,1078,1158,1187,1193 · `warning-surface` (8): 798,967,997,1078,1158,1187 · `warning-border` (3): 798,997,1078 · `success` (10): 619,964,968,1085,1097,1103,1107,1158,1203,1225 · `success-surface` (8): 619,964,968,1085,1102,1158,1176 · `success-border` (3): 1085,1102,1176 · `accent` (5): 659,676,681,1015,1023 · `accent-surface` (4): 657,676,1014,1023 · `accent-border` (4): 657,676,1014,1023

#### `app/doctor/page.tsx`

`canvas` (5): 576,728,763,813,858 · `surface` (11): 482,576,609,627,637,647,659,675,763,784,811 · `surface-muted` (6): 470,499,503,772,861,939 · `border` (20): 464,470,482,558,576,599,627,637,647,659,676,706,714,728,763,784,811,813,893,950 · `ink` (18): 480,490,503,559,631,684,716,729,732,775,787,819,829,848,866,870,921,925 · `ink-muted` (14): 470,547,576,617,628,634,638,648,654,660,666,763,861,939 · `ink-subtle` (19): 505,507,514,540,617,719,772,776,788,819,829,840,849,869,873,881,909,924,929 · `primary` (3): 515,531,743 · `primary-hover` (1): 743 · `focus` (12): 525,540,573,617,743,753,763,801,816,826,893,950 · `danger` (7): 446,458,540,598,609,641,644 · `danger-surface` (3): 446,458,598 · `danger-border` (3): 446,458,598 · `warning` (3): 452,528,695 · `warning-surface` (3): 452,528,695 · `warning-border` (2): 452,528 · `success` (6): 527,596,663,694,845,938 · `success-surface` (5): 527,596,694,845,938 · `success-border` (3): 527,596,938 · `info` (13): 464,493,547,599,651,678,707,710,792,818,828,893,950 · `info-surface` (8): 464,599,706,792,893,950 · `info-border` (4): 576,675,818,828

#### `app/error.tsx`

`ink` (1): 37 · `focus` (1): 44

#### `app/hospital/page.tsx`

`canvas` (2): 419,548 · `surface` (19): 252,258,279,287,309,317,324,363,367,375,433,489,556,565,575,606,616,625,635 · `surface-muted` (2): 380,387 · `border` (22): 252,258,287,309,317,324,348,363,367,375,407,433,489,521,536,556,565,575,616,625,635,659 · `border-strong` (2): 348,659 · `ink` (16): 236,252,258,309,317,324,379,433,492,556,565,575,607,616,625,635 · `ink-muted` (5): 348,407,521,536,659 · `ink-subtle` (22): 240,246,309,317,324,358,363,367,380,387,415,421,433,466,483,493,556,565,575,616,625,635 · `focus` (22): 258,294,309,317,324,342,348,407,433,452,476,521,536,556,565,575,591,616,625,635,653,659 · `danger` (3): 258,272,279 · `danger-surface` (1): 272 · `danger-border` (1): 272 · `warning` (2): 457,504 · `warning-surface` (1): 504 · `success` (2): 386,503 · `success-surface` (2): 386,503 · `info` (9): 230,252,294,407,476,521,536 · `info-border` (14): 252,309,317,324,407,433,521,536,556,565,575,616,625,635

#### `app/login/[section]/SectionLoginClient.tsx`

`surface` (4): 199,231,269,289 · `border` (5): 199-200,247,269,289 · `ink` (6): 207,247,255,269,275,289 · `ink-muted` (2): 187,238 · `ink-subtle` (3): 171,210,324 · `primary` (1): 224 · `primary-hover` (1): 224 · `focus` (10): 180,187,224,231,241,247,269,289,306,316 · `danger` (1): 294 · `danger-surface` (1): 294 · `danger-border` (1): 294 · `warning` (1): 300 · `warning-surface` (1): 300 · `warning-border` (1): 300 · `success` (2): 216,231 · `success-surface` (2): 216,231 · `success-border` (2): 216,231 · `info` (5): 187,204,247,306 · `info-surface` (1): 200 · `info-border` (3): 247,269,289

#### `app/not-found.tsx`

`ink` (1): 52 · `ink-subtle` (1): 56 · `focus` (1): 62

#### `app/opds/page.tsx`

`canvas` (11): 103,120,134,488,509,650,660,670,680,690,700 · `surface` (16): 81,294,403,412,424,436,448,466,509,592,605,618,635,738,748 · `surface-muted` (2): 69,551 · `border` (30): 69,81,103,120,134,149,294,378,403,412,424,436,448,466,488,509,551,592,605,618,635,650,660,670,680,690,700,748 · `ink` (25): 89,109,124,165,292,385,403,416,428,440,476,509,586,597,610,623,641,652,662,672,682,692,702,751,770 · `ink-muted` (14): 69,104,110,121,127,135,141,162,313,390,413,425,437,449 · `ink-subtle` (22): 303,319,325,419,431,443,457,479,488,571,600,613,626,644,655,665,675,685,695,705,752,757 · `primary` (3): 78,353,471 · `focus` (19): 297,313,319,325,331,337,347,363,397,403,509,532,732,738,758,761,764,767,770 · `danger` (2): 519,523 · `danger-surface` (1): 519 · `danger-border` (1): 519 · `warning` (1): 71 · `warning-surface` (1): 71 · `warning-border` (1): 71 · `success` (2): 72,354 · `success-surface` (2): 72,352 · `success-border` (2): 72,352 · `info` (26): 86,138,151,154,313,319,325,331,380,387,403,452,472,583,593,606,619,638,718,758,761,764,767,770 · `info-surface` (4): 112,149,373,378

#### `app/page.tsx`

`surface` (2): 118,173 · `surface-muted` (1): 70 · `border` (6): 48,118,173,229,244,262 · `border-strong` (3): 70,229,262 · `ink` (6): 70,117,155,195,229,262 · `ink-muted` (4): 135,229,244,262 · `ink-subtle` (5): 126,158,198,287,294 · `primary` (2): 221,238 · `primary-hover` (2): 221,238 · `focus` (12): 113,120,135,141,221,229,238,244,254,262,270,294 · `success` (5): 37-38,184,189,244 · `success-surface` (4): 37-38,184,189 · `success-border` (3): 37,184,189 · `info` (7): 48-49,135,141,152,294 · `info-surface` (2): 48-49 · `accent` (2): 59-60 · `accent-surface` (2): 59-60 · `accent-border` (1): 59

#### `app/privacy/page.tsx`

`surface` (1): 98 · `border` (2): 83,98 · `ink` (4): 74,83-84,100 · `ink-muted` (1): 106 · `ink-subtle` (3): 62,78,115 · `focus` (1): 62 · `info` (2): 62,70 · `info-surface` (1): 83

#### `app/queue/[id]/QueueClient.tsx`

`canvas` (7): 445,511,530,540,552,591,620 · `surface` (6): 307,430,449,476,486,511 · `border` (12): 291,430,445,449,511,562,675,700,706,715,724 · `border-strong` (1): 372 · `ink` (14): 312,359,423,449,535,557,569,597,626,701,710,719,728,737 · `ink-muted` (12): 511,531,541,553,592,621,682,689,707,716,725,734 · `ink-subtle` (5): 292,316,402,427,745 · `primary` (2): 546,576 · `focus` (9): 322,402,411,449,476,486,502,511,668 · `danger` (3): 486,494,521 · `danger-surface` (3): 486,493,521 · `danger-border` (4): 307,486,493,521 · `warning` (2): 652,660 · `warning-surface` (1): 651 · `warning-border` (1): 651 · `success` (5): 476,548,578,636,641 · `success-surface` (3): 476,575,635 · `success-border` (1): 476 · `info` (9): 402,411,419,449,565,608,613,678 · `info-surface` (2): 607,675

#### `app/register/page.tsx`

`canvas` (1): 558 · `surface` (6): 237,301,345,385,463,517 · `border` (8): 237,241,300,344,384,463,517,558 · `ink` (12): 221,255,281,301,322,345,366,385,452,463,500,517 · `ink-muted` (4): 225,488,553,558 · `ink-subtle` (5): 301,345,503,517,574 · `focus` (7): 301,345,385,463,517,544,562 · `danger` (4): 308,352,438,530 · `danger-surface` (1): 526 · `danger-border` (1): 526 · `success` (2): 245,251 · `success-surface` (2): 241,245 · `info` (3): 217,562 · `info-border` (5): 301,345,385,463,517

#### `app/sections/page.tsx`

`surface` (2): 118,173 · `surface-muted` (1): 70 · `border` (6): 48,118,173,229,244,262 · `border-strong` (3): 70,229,262 · `ink` (6): 70,117,155,195,229,262 · `ink-muted` (4): 142,229,244,262 · `ink-subtle` (4): 126,158,198,287 · `primary` (2): 221,238 · `primary-hover` (2): 221,238 · `focus` (10): 113,120,142,221,229,238,244,254,262,270 · `success` (5): 37-38,184,189,244 · `success-surface` (4): 37-38,184,189 · `success-border` (3): 37,184,189 · `info` (4): 48-49,142,152 · `info-surface` (2): 48-49 · `accent` (2): 59-60 · `accent-surface` (2): 59-60 · `accent-border` (1): 59

#### `app/verify/page.tsx`

`canvas` (1): 320 · `surface` (3): 176,192,281 · `border` (4): 176,192-193,281 · `ink` (7): 163,187,193,215,260,281,320 · `ink-muted` (3): 167,219,320 · `ink-subtle` (4): 215,281,298,340 · `focus` (6): 192,227,281,288,298,320 · `danger` (1): 329 · `danger-surface` (1): 328 · `danger-border` (1): 328 · `success` (1): 335 · `success-surface` (1): 334 · `success-border` (1): 334 · `info` (5): 159,243,248,252,298 · `info-surface` (2): 242,298 · `info-border` (2): 192,281

#### `components/LanguageSwitcher.tsx`

`surface` (1): 16 · `border` (1): 16 · `ink-subtle` (1): 33 · `focus` (1): 30 · `info` (2): 33

#### `components/SkipLink.tsx`

`focus` (1): 16
