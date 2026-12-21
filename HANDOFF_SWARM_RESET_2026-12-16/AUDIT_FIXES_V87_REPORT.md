# AUDIT FIXES V87 — phần còn lại của Impeccable audit (commit `b3a830e`, nhánh `tien-feature`)

Phạm vi: các lỗi audit xác nhận ngoài `clinic-2d/**` (đã xong ở `e53d3fe`), không đổi `lib/i18n.tsx`
(`6ac75579`, EN=HI=843), không sửa backend.

## 1. Thay đổi theo nhóm

| Nhóm | File | Sửa |
|---|---|---|
| Contrast | `admin/page.tsx` | `Manage OPD` link `bg-amber-600` 3.2:1 → `bg-warning` (~9:1); KPI `text-indigo-600` → `text-info` (bỏ màu AI-palette); 3 `<Legend>` thêm `formatter` dùng `text-ink-muted` (7.4:1) thay vì màu series (#3b82f6 3.68 / #10b981 2.54 / #94a3b8 2.56) |
| Contrast | `hospital/page.tsx` | chip code + inactive chip `text-ink-subtle` trên `bg-surface-muted` 4.35:1 → `text-ink-muted`; `text-amber-600` → `text-warning` (need-doctor 3.06:1, Doctor-on-Break 3.09:1) |
| Charts a11y | `admin/page.tsx` | `title` + `desc` + `aria-label` cho 3 chart live (Area/Pie/Bar) và Area demo; `<Pie rootTabIndex={-1}>` bỏ `<g>` focusable không tên (svg `role=application` có tên qua aria-label/title) |
| Touch target ≥24px | `hospital/page.tsx` | `+ Add department`, 32 nút `+ Add doctor` (82×16 → ≥24px), nút Mark break/Edit (qua `inline-flex min-h-6`) |
| Touch target | `admin/page.tsx`, `doctor/page.tsx`, `reception/page.tsx`, `reception/twin/page.tsx`, `journey/page.tsx`, `opds/page.tsx`, `page.tsx`, `check-token/page.tsx`, `sections/page.tsx`, `login/[section]/SectionLoginClient.tsx` | Sign out/Public View/console cross-links `inline-flex min-h-6`; link public/footer `py-1` hoặc `inline-block py-1`; |
| Touch target | `admin/RoomShifts.tsx` | checkbox `accepts_new` 16×16 → `h-6 w-6` (24px) |
| Typography | 11 file (`opds`, `admin`, `hospital`, `reception`, `twin`, `doctor`, `doctor/room`, `journey`, `check-token`, `sections`, `admin/rooms`, `page`) | toàn bộ `text-[10px]`/`text-[0.625rem]` (36 chỗ) → `text-[11px]`; 4 metric captions `/opds` 11→12px; `/privacy` prose `max-w-[48ch]` (~74 ký tự/dòng) |
| Motion/slop | `opds/page.tsx`, `doctor/page.tsx`, `admin/page.tsx`, `queue/[id]/QueueClient.tsx` | bỏ `animate-pulse`/`animate-ping` khỏi chấm trạng thái/badge (tĩnh + nhãn chữ); skeleton loading giữ `animate-pulse motion-reduce:animate-none` |
| Perf | `layout.tsx`, `globals.css` | bỏ `Geist_Mono` (0 `font-mono` dùng) + `--font-mono`; mỗi route còn 1 font preload (~29KB thay vì 74KB) |
| OPDS layout | `opds/page.tsx` | phẳng hoá card lồng: Doctor box / 2 stat box / serving strip chuyển sang `border-t` + padding (detector nested-cards 24 → 0); bỏ `shadow-blue-500/30` trên CTA tối (dark-glow 1 → 0) |

## 2. Bằng chứng trước → sau

### Render audit toàn app (`audit_ui.py`, 50 route×viewport, DB copy, test build)
| Chỉ số | Trước (v85) | Sau (v87) |
|---|---|---|
| Interactive target <24px | **161** | **0** |
| Chữ <11px (audit_ui đếm cả SVG) | **700** | **27** (chỉ còn SVG micro-glyph của map classic ×3 viewport) |
| Chữ <11px ngoài SVG | 0 trên mọi route (sau v86 clinic + v87) | **0** |
| Contrast fail (sampled) | **14** | **0** |
| Control thiếu accessible name | **8** | **0** |
| Tràn ngang 320/390/1280 | 0 | **0** |
| Page errors | 0 | **0** |

### Impeccable detector (URL scan 1280×800)
| Route | Trước | Sau |
|---|---|---|
| `/` | undersized 1 | **0** (chỉ còn straggler/overused-font/kicker) |
| `/opds` | undersized 121, nested-cards 24, tiny 1, pulsing-dot 3, dark-glow 1 | **0/0/0/0** (còn straggler/kicker/overused-font) |
| `/privacy` | line-length 7 | **0** |
| `/sections`, `/verify`, `/login/staff` | undersized 1 (sections) | **0** |
| `/clinic-2d` | undersized 18, low-contrast 2, line-length 1, tiny 1 | **0** (còn tiny 3 SVG annotation sau v86) |
| `/clinic-2d/classic` | occlusion 13, low-contrast 2, undersized 1, line-length 1, tiny 3 | **0,0,0,0, tiny 3 residual** |

### Gate & negative control
- `gate_audit_batch_v87.py` (mới): **97/97 PASS** trên 15 route (public + staff auth). Negative control runtime
  (`NEGCTL=1`: trả bg/text contrast xấu, xoá aria/title chart, kéo nút Add về 16px, bỏ padding link, thêm nested card,
  đặt font 10px, bỏ max-width privacy, checkbox 16px): **25 FAIL / 97, EXIT 1**.
- `audit_ui.py`: 50/50 route render xong, các tổng trên.
- Regression: `deep25c` 16/16, `deep26b` 9/9, `deep27` 12/12, `deep29` 24/24, `deep30` 10/10,
  `gate_queue_confirm` 13/13, `gate_reception_refresh_race` 6/6, `gate_login_retry` 4/4,
  `gate_overflow_longnames` 8/8 — tất cả EXIT 0.
- `verify3d` 20/20, `gate_clinic` 42/42, `gate_r2_layout` 41/41, `gate_r2_2d_text` 8/8, `gate_r2_polish` 9/9
  (từ vòng 86, không đổi code clinic trong vòng này).
- TSC `--noEmit`: EXIT 0; ESLint 18 file đã sửa: EXIT 0.

## 3. Build delivery
- **`nRVZtGbzoOjgOqlZKZ7US`** (KHÔNG `NEXT_PUBLIC_API_URL`; grep `127.0.0.1:8010` trong `.next/static` = 0).
- `v130_metadata.cjs` **83/83**; `v131_robots.cjs` **42/42**; `v132_build_audit.cjs` **46/46** (đã pin BUILD_ID).
- Detector trên delivery build: `/opds` {straggler 3, overused-font, kicker 4}; `/privacy` {straggler 1, overused-font, kicker 1}
  → xác nhận dark-glow và line-length đã sạch trên bản delivery.
- Commit `b3a830e` (trên `114a2a1`/`e53d3fe`); nhánh `tien-feature`; server test 3000/8010 đã dừng.

## 4. Còn mở (advisory/craft, không chặn)
- 27 SVG micro-glyph trong map classic (THANG ↑↓ 9.5px, "30" 6px, ...) — nhãn trang trí trong bản đồ.
- `straggler` (vài chữ cuối dòng), `kicker-above-heading` 18 route, `overused-font` Geist (quyết định thiết kế),
  `flat-type-hierarchy` (h1 18 < h2 20), `em-dash-overuse` clinic copy (phần lớn chuỗi i18n — không sửa),
  `nested-cards` 1 clinic, `dark-glow` đã xử lý opds.
- `overused-font`/font branding nếu muốn đổi font hệ thống cần quyết định thiết kế riêng.
