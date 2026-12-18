# A11Y VÒNG 93 — Clinic batch3 P1+P2 (15 đề xuất → 11 key unique, parity 609 → 620)

Ngày: 2026-12-18 · Lane: UX-A11Y · Không browser, không `next build`, không sửa file 3D/2D.

## 0. Kết quả

| Hạng mục | Trước | Sau |
|---|---|---|
| `lib/i18n.tsx` sha256 | `83cd58c7…` | **`c42d5d62…`** |
| `components/LanguageSwitcher.tsx` | `4873da8f…` | `4873da8f…` (không đổi) |
| `components/SkipLink.tsx` | `f3dc44cb…` | `f3dc44cb…` (không đổi) |
| `app/globals.css` | `e0d8e6ad…` | `e0d8e6ad…` (không đổi) |
| Parity EN / HI | 609 / 609 | **620 / 620** (+11 unique clinic.*) |
| enOnly / hiOnly / duplicate | 0 / 0 / 0 | **0 / 0 / 0** |
| Placeholder keys / call sites | 51 / 55 | **57 / 72** (+6 key; +17 site lane 3D/2D áp song song) |
| Placeholder mismatch | 0 | **0** (noVars=0 MISSING=0 EXTRA=0) |
| String matrix | 609×2×2 | **620×2×2 = 2480 calls, 0 violation** |
| Regression v93 | 55 assertion | **58 assertion, EXIT 0** (0.8s) |
| `tsc --noEmit` toàn project | 0 | **EXIT 0**, 0 dòng, 17.74s |
| `eslint` 3 file owned | 0 | **EXIT 0**, 0 dòng, 21.18s |

## 1. Dedup 2 doc (P1+P2: 2D 9 key + 3D 6 key = 15 → 11 unique)

| # | Đề xuất 2D | Đề xuất 3D | Chuỗi VI chung | Key chuẩn chọn | Lý do |
|---:|---|---|---|---|---|
| 1 | `clinic.headerMeta2dShort` | `clinic.headerMetaShort` | {rooms} khoa phòng · {open} đang mở | **`clinic.headerMetaShort`** | cùng VI/EN/HI, cùng vai trò (mobile short header) |
| 2 | `clinic.walkDistance` | `clinic.nearestItemDistance` | ~{meters} m · ~{minutes} phút | **`clinic.walkDistance`** | cùng VI/EN, cùng nghĩa khoảng cách + thời gian đi bộ |
| 3 | `clinic.routeSummary` | `clinic.routeSummary` | Từ {origin} đến {code}: ~{meters} m · đi bộ ~{minutes} phút | **`clinic.routeSummary`** | trùng tên + nghĩa; EN chọn bản 2D "… min walk", HI bản 2D "… पैदल ~{minutes} मिनट" |
| 4 | `clinic.viewing` | `clinic.viewingBadge` | Đang xem | **`clinic.viewing`** | cùng VI/EN "Viewing"; HI chọn "देख रहे हैं" |

Alias KHÔNG thêm vào dict: `clinic.headerMeta2dShort`, `clinic.nearestItemDistance`,
`clinic.viewingBadge`. Đề nghị lane 2D và 3D cùng dùng key chuẩn tương ứng.

## 2. Bảng 11 key đã thêm (EN + HI)

| # | Key | EN | HI | Placeholder | Nguồn |
|---:|---|---|---|---|---|
| 1 | `clinic.headerMetaShort` | {rooms} rooms · {open} open | {rooms} कक्ष · {open} खुले | `{rooms}` `{open}` | 2D P1 + 3D P1 |
| 2 | `clinic.2dWaitingInline` | ~{n} waiting (illustrative) | ~{n} प्रतीक्षा में (उदाहरणात्मक) | `{n}` | 2D P1 |
| 3 | `clinic.walkDistance` | ~{meters} m · ~{minutes} min | ~{meters} मीटर · ~{minutes} मिनट | `{meters}` `{minutes}` | 2D P1 + 3D P1 |
| 4 | `clinic.routeSummary` | From {origin} to {code}: ~{meters} m · ~{minutes} min walk | {origin} से {code} तक: ~{meters} मीटर · पैदल ~{minutes} मिनट | `{origin}` `{code}` `{meters}` `{minutes}` | 2D P1 + 3D P1 |
| 5 | `clinic.viewing` | Viewing | देख रहे हैं | - | 2D P1 + 3D P1 |
| 6 | `clinic.allLabel` | All | सभी | - | 2D P1 |
| 7 | `clinic.allZones` | All zones | सभी क्षेत्र | - | 2D P2 |
| 8 | `clinic.allCategories` | All groups | सभी समूह | - | 2D P2 |
| 9 | `clinic.waitInline` | · wait ~{mins} min | · प्रतीक्षा ~{mins} मिनट | `{mins}` | 2D P2 |
| 10 | `clinic.pickerNext` | Next | अगला | - | 3D P1 |
| 11 | `clinic.waitPanelLineBusy` | ~{n} people · long wait expected ~{mins} min | ~{n} लोग · लंबी प्रतीक्षा अपेक्षित ~{mins} मिनट | `{n}` `{mins}` | 3D P2 |

- 11/11 EN khớp nguyên văn; HI Devanagari thật; 0 key EN-both (không có chuỗi lâm sàng).
- 6 placeholder key mới (tổng placeholder keys 51 → 57): `headerMetaShort`, `2dWaitingInline`,
  `walkDistance`, `routeSummary`, `waitInline`, `waitPanelLineBusy`; EN/HI cùng tập placeholder.
- Call sites 55 → 72 (+17 do lane 3D/2D áp key song song), noVars=0 MISSING=0 EXTRA=0.

## 3. Ghi chú phạm vi

- **Không thêm** 8 key §6 của 2D (`clinic.statusOpenWaitingSim`, `clinic.statusOpenWaiting`,
  `clinic.statusOpenNoQueue`, `clinic.sortOptionRelevance`, `clinic.sortOptionCode`,
  `clinic.sortOptionWaitAsc`, `clinic.sortOptionWaitDesc`, `clinic.sortOptionQueueDesc`): các key này
  note "ngoài file / chưa từng nằm trong census 27", cần coordinator quyết riêng (nếu thêm sẽ +8 → 628).
- P3 (2D 18 + 3D 42) để lô sau.

## 4. Verify

- `a11y_v93_regress.mjs` **EXIT 0 / 58 assertion** (0.8s): parity 620/620, dup 0, no enOnly/hiOnly,
  placeholder parity mismatch 0, placeholder call sites 57 keys/72 sites noVars=0 MISSING=0 EXTRA=0,
  12 hostile, vars 7/7, P1 7/7+throw, listener 2/0/1/2/0, setLocale A1–A4, 404 3 t()/0 hard
  (đọc `not-found-body.tsx`), 2x2 4/4, skipToContent, clinic.* 136/136 (17 placeholder keys),
  batch1/P1/P2 60/60, remaining 45/45, admin/doctor w1 32 + lô1..6 + common 4 + completeness 174/174,
  batch3 11/11 EN exact + HI valid + 6 placeholder + dedup aliases absent,
  reuse keys, cancel terminology, matrix 620×2×2 = 2480 call 0 violation, switcher (a)–(d) 5.25:1.
- Control âm: bỏ `{minutes}` trong EN `clinic.routeSummary` ở bản copy scratch (I18N_PATH) ⇒
  FAIL (enExact=10/11), **EXIT 1**. File gốc không đổi.
- `tsc --noEmit` EXIT 0 (0 dòng, 17.74s); `eslint` 3 file owned EXIT 0 (0 dòng, 21.18s).
