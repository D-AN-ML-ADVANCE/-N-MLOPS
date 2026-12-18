# PUBLIC lane — vòng71: thống nhất màu LỖI về rose (red-* → rose-*)

Owner: ui-public. Ghi 2026-12-18T07:55Z. Repo `.../Hospital-Management-main/frontend`.
File owned: `app/opds/page.tsx`, `app/verify/page.tsx`, `app/check-token/page.tsx`, `app/privacy/page.tsx`.
Không sửa `lib/i18n.tsx` (285c2e02), không sửa `components/SkipLink.tsx` (f3dc44cb).
Không build, không browser. `.next/lock` absent đầu + cuối.

## 1. ĐO TRƯỚC — `redrose71.cjs` (mới, `node --check` 0, `REDROSE71_EXIT:0` 9/9)

Harness quét token `(bg|text|border|ring|outline|…)-(red|rose)-NN` trên cả 4 file, kèm
file:dòng:cột, phân loại theo ngữ cảnh (role="alert" / `{error}` → ERROR-BANNER; `<button>` +
cancel/delete → DESTRUCTIVE-ACTION).

| File | Dòng | Token | Ngữ cảnh | Phân loại |
|---|---|---|---|---|
| `app/verify/page.tsx` | 328 | `border-red-200` | `<div role="alert" …>` | ERROR-BANNER |
| `app/verify/page.tsx` | 328 | `bg-red-50` | cùng div | ERROR-BANNER |
| `app/verify/page.tsx` | 329 | `text-red-700` | `<p>{error}</p>` | ERROR-BANNER |

**TỔNG TRƯỚC: `RED_TOKENS=3` trên 2 dòng, 1 site duy nhất.**
`RED_KINDS={"ERROR-BANNER":3}` → **0 DESTRUCTIVE-ACTION, 0 KHÁC**.
`app/opds`, `app/check-token`, `app/privacy`: **0** token `red-*`.
Control độ nhạy regex: chuỗi tổng hợp 5 token đỏ → bắt đủ 5 (`CONTROL.regexSensitivity`).

`rose-*` đã có sẵn (12 token): opds banner `border-rose-200 bg-rose-50 text-rose-800`
(:519, :523) + nút CTA `bg-rose-600 hover:bg-rose-700` (:532); check-token
`border-rose-200 bg-rose-50 text-rose-700` (:159, :171).

## 2. SỬA (tối thiểu, cùng cấp độ, không đổi gì khác)

| File:dòng | TRƯỚC | SAU |
|---|---|---|
| `app/verify/page.tsx:328` | `border-red-200` | `border-rose-200` |
| `app/verify/page.tsx:328` | `bg-red-50` | `bg-rose-50` |
| `app/verify/page.tsx:329` | `text-red-700` | `text-rose-700` |

Không đổi text, key i18n, layout, kích thước, hay màu nào khác.

## 3. ĐO SAU — `redrose71.cjs after` (`REDROSE71_EXIT:0` 8/8)

```
RED_TOKENS=0 on 0 lines        (grep "red-" 4 file: RED_COUNT=0)
RED_CLASSES={}   RED_KINDS={}
ROSE_TOKENS=15
PASS AFTER.noRed
PASS AFTER.newRoseSameShade :: ["border-rose-200","bg-rose-50","text-rose-700"] present
PASS AFTER.verifyBannerRose  :: verify banner dùng rose-200/50/700
```

Không có ca cố ý giữ `red-*`; không còn `red-` trong 4 file.

## 4. CONTRAST các cặp rose (WCAG 2.x, Tailwind v4 sRGB hex)

| Cặp | Tỉ lệ | Ngưỡng | Kết quả |
|---|---|---|---|
| `rose-50 / rose-700` (banner verify sau sửa) | **5.72:1** | 4.5 | PASS |
| `red-50 / red-700` (banner trước sửa, tham chiếu) | 5.91:1 | 4.5 | PASS |
| `rose-50 / rose-800` (opds banner) | **7.30:1** | 4.5 | PASS |
| `rose-100 / rose-700` | **5.24:1** | 4.5 | PASS |
| `rose-100 / rose-800` | 6.68:1 | 4.5 | PASS |
| `rose-50 / rose-600` | 4.28:1 | 4.5 | dưới ngưỡng → không dùng làm text (rose-600 chỉ dùng làm **nền** nút) |
| `white / rose-600` (nút CTA) | 4.70:1 | 4.5 | PASS |
| `white / rose-700` | 6.29:1 | 4.5 | PASS |

Không hồi quy: 5.72 (rose) so với 5.91 (red) chênh 0.19, vẫn thoải mái trên 4.5.

## 5. Defect CÓ SẴN trong file owned bị gate bắt (đã sửa, khai báo rõ)

Chạy `contrast62 after` lần đầu: **exit 1**, `TEXT_BELOW=1`:

```
app/opds/page.tsx:724 <p> text-slate-500 on bg-slate-950 = 4.24:1 (need 4.5, 14px w400)
```

Đây **không phải** do sửa red→rose:
- Control chạy `contrast62_preedit.cjs` trên **bản copy trước sửa** (red khôi phục trong
  `scratch/public_loop71/tree_before`) cho kết quả **giống hệt**: `PAIRS_RESOLVED=217
  TEXT_BELOW=1 UNRESOLVED=4` — tức lỗi 4.24 đã tồn tại trước v71.
- Nguyên nhân: cây nhận bàn giao `opds = be48e22d` (brief) khác bản đã gate ở v69
  (`8daef598`); khác biệt đúng **một** class: dòng 724 dùng `text-slate-500`.
- Sửa tối thiểu đúng 1 shade: `text-slate-500` → `text-slate-400` (7.0:1 trên `bg-slate-950`,
  cùng họ với `text-blue-400` ngay trên ở :718). Sau sửa **hash opds = 8daef598**, trùng
  khít hash đã gate ở v69 — bằng chứng mạnh rằng chỉ có đúng hồi quy đó bị đảo.
- `contrast62 after` lần 2: **exit 0**, `TEXT_BELOW=0`.

## 6. Gate suite (`gates71.txt`, 07:51:59Z, lock absent)

| Harness | Exit | Kết quả |
|---|---|---|
| `redrose71 after` (mới, node --check 0) | 0 | 8/8, `RED_TOKENS=0` |
| `loop69_replica.mjs` | 0 | **52/52** `{R1:9,R2:7,R3:15,R4:5,R5:16}`, cooldown cô lập trước verify-otp |
| `skip68.cjs after` | 0 | **4/4** `pages=4 skipFirst=4 fails=0`; control nội bộ `controlWithoutIdFails` PASS ×4 |
| `audit55_v69.cjs` | 0 | 15/15 |
| `audit56_timer.cjs` | 0 | 16/16 |
| `audit57_post.cjs` | 0 | 5/5, `rawEnglish=0` |
| `audit58_v69.cjs` (`PARITY_EXPECT=310`) | 0 | 36/36 → **parity EN=HI=310** |
| `a11y61.cjs` | 0 | **21/21** |
| `contrast62.cjs after` | 0 | `PAIRS_RESOLVED=217 TEXT_BELOW=0 NON_TEXT_BELOW=0 UNRESOLVED=4` |
| `focus64.cjs after` | 0 | `TRUE_MISSING=0 MIN_CONTRAST=3.35 CONTRAST_BELOW_3=0` |
| `size65.cjs after` | 0 | `VIOLATION_24=0` |
| `external65.cjs after` | 0 | `LINKS=22 EXTERNAL=0 TARGET_BLANK=0 MISSING_REL=0 MISSING_NEWTAB_HINT=0 ICON_NOT_HIDDEN=0` |

`UNRESOLVED=4` là **giới hạn harness**, không phải defect sản phẩm: cả 4 là text trong nhánh
`VerifyFlow` (verify:159 `text-blue-600`, :163 `text-slate-950`, :167 `text-slate-600`,
:340 `text-slate-500`); harness chỉ đi ngược ancestor **trong cùng component** nên không thấy
`<main bg-[#f6f9fc]>` ở component cha. Tính tay trên nền trắng của `<body>`: 5.17 / 19+ / 7.58 /
4.76 — **tất cả ≥ 4.5**. Không có lí do sửa source; nếu muốn gate sạch 0 unresolved thì phải
nâng harness (ngoài phạm vi v71).

## 7. Kiểm tra toàn project

- `./node_modules/.bin/tsc --noEmit` TOÀN project: **EXIT 0**, 20 s (07:52Z, incremental).
- `./node_modules/.bin/eslint` 4 file owned: **EXIT 0**, 48 s, log rỗng.
- `content_integrity.cjs`: `FILES=50 STRING_LITERALS=7949` → **OK** (0 placeholder, 0 mojibake).
- Protected: `lib/i18n.tsx` 285c2e02, `components/SkipLink.tsx` f3dc44cb — **không đổi**.
- Không chạy `next build`; không claim browser; không xoá/kill `.next/lock` (absent suốt vòng).

## 8. Hash

| File | TRƯỚC (brief) | SAU |
|---|---|---|
| `app/opds/page.tsx` | `be48e22d…` | **`8daef5989a7c3c6bd330f4e8ad66b12f03beab08aa95402ffc6b838daff15105`** |
| `app/verify/page.tsx` | `420b448d…` | **`25ccaa318531f1632efa88d9062e7077ffd9545aeb86a77de1fd06992b922fa4`** |
| `app/check-token/page.tsx` | `75339d7a…` | `75339d7ae1b6fff05055241f28d2615f2e259d64b9c30b38f5afa32699a3249e` (không đổi) |
| `app/privacy/page.tsx` | `9f536977…` | `9f536977be89bd31ce6a9ba595ba68ad00d31bbe25a35c1b650ff1318aa43e54` (không đổi) |

Artifacts: `scratch/public_loop71/{redrose71.cjs, before/after log, run_gates71.sh, gates71.txt,
contrast62_preedit.cjs, tree_before/, tsc.log, eslint.log}`.
