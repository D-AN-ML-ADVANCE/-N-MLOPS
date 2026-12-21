# CLINIC-2D AUDIT FIXES — vòng 86 (commit `e53d3fe`, nhánh `tien-feature`)

Mục đích: xử lý các lỗi đã xác nhận bởi Impeccable audit + detector trong phạm vi `clinic-2d/**`
(chỉ `Clinic2DClient.tsx`, `Clinic3DClient.tsx`), giữ demand frameloop + keyboard + reduced-motion +
dispose/listener symmetry, không đổi i18n key.

## 1. Thay đổi (sha16 trước → sau)

| File | Trước | Sau |
|---|---|---|
| `frontend/app/clinic-2d/Clinic2DClient.tsx` | `4c7ff4d5250bd9aa` | `10e8376be4451c0f` |
| `frontend/app/clinic-2d/Clinic3DClient.tsx` | `bddd19cb32391d27` | `c2d056a67e75438a` |

| # | Lỗi (audit/detector) | Sửa |
|---|---|---|
| 1 | **P1 contrast**: hàng phòng closed `opacity-70` → text 3.6:1 / 2.7:1 (detector `low-contrast` 2 mỗi route @1280) | Bỏ `opacity-70` ở 2D:2355 và 3D:1234; token `text-ink-muted`/`text-ink-subtle` đạt ≥4.5:1 (đo 4.76:1) |
| 2 | **P2 occlusion**: legend + pill A/B che 13 nhãn SVG @1280 (`text-occlusion` 13) | Chuyển legend + pill vào caption bar nằm trong map wrapper ngay dưới SVG (flex: desktop 1 hàng, mobile xếp dọc); không còn đè nhãn (0) |
| 3 | **P1 target**: 47 SVG room 27×22 <24px @320 (`phòng` là `role=button`), "OPD queue" footer 70×16 | Thêm `<rect fill="transparent" pointerEvents="all">` đệm ±6 đơn vị (hit bbox ≥24px: min 27.8×24.5 @320, 32.5×28.6 @390); footer link `inline-block py-1` (≥24px) |
| 4 | **P2 undersized text**: `text-[10px]` 2D 4 chỗ (render 15) + 3D 9 chỗ (render 30); picker hint 11px (`tiny-text`) | Đổi toàn bộ sang `text-[11px]`; hint `#clinic-room-picker-hint` → `text-xs` (12px) |
| 5 | **P2 tiny-text SVG**: 3 nhãn SVG trực tiếp 11/11/12px | Nâng 9 nhãn chú thích trực tiếp (zone/cổng/bãi xe/lối thoát) lên `fontSize={15}`, tinh chỉnh y/ x (CỔNG CHÍNH y 810, Bãi xe y 834; ER title 474, subtitle 500, x 1095) → không overlap, không vượt viewBox |
| 6 | **P2 line-length**: footer `<p>` ~214 chars / 2 dòng | `max-w-[55ch]` (cả 2 file) → detector `line-length` 0 |
| 7 | **P2 reduced-motion parity**: 3D thiếu `motion-reduce:transition-none` ở filter pills + list rows | Thêm class vào 3 nút filter (618/633/645) + hàng list (1234) |
| 8 | **P3 flat hierarchy**: h3 list heading 14px < body 16px | `text-sm` → `text-base` ở 2D/3D `h3` |
| 9 | Dọn 1 `<div className="relative">` lồng dư ở map 2D | Cấu trúc lại còn outer wrapper (relative/flex fullscreen) + inner map wrapper |

**Không làm (có lý do):**
- `first-viewport-column-overflow`, `overused-font`, `em-dash-overuse` (22–25, chủ yếu chuỗi i18n/data — cấm đổi i18n),
  `nested-cards` 1, `straggler` 1: false-positive/advisory ngoài phạm vi hoặc không sửa được nếu không đổi i18n.
- `flat-type-hierarchy` vẫn advisory (h1 18px < h2 20px; h3 đã = body 16px).
- `tiny-text` classic còn **3** findings trên SVG annotations (mixed-case): ở 1280×800 map scale 0.642 nên
  `15px` SVG units render ~9.6px trên màn hình (<12px detector). Muốn hết phải ≥19 units → tràn viewBox/đè nhãn;
  đây là chú thích bản đồ (đã có legend/list/aria-label tương đương), không phải body text. Đã tăng từ 11/12→15
  (+35% kích thước hiển thị) và giữ không chồng nhãn.

## 2. Bằng chứng trước → sau (test build `LlnO16ASWPceTA3DweL46`, backend 8010 DB copy)

| Chỉ số | Trước (audit) | Sau |
|---|---|---|
| `/clinic-2d` smallText <11px (@1280/390/320) | 30 | **0** |
| `/clinic-2d/classic` smallText <11px | 15 | **0** |
| detector `undersized-ui-text` @1280 | 18 (2d) / 1 (classic) | **0 / 0** |
| detector `low-contrast` @1280 | 2 / 2 | **0 / 0** |
| detector `text-occlusion` @1280 classic | 13 | **0** |
| detector `line-length` @1280 | 1 / 1 | **0 / 0** |
| detector `tiny-text` @1280 | 1 (2d hint) / 3 (classic) | **0 / 3 residual** (SVG annotations) |
| closed rows contrast | 2.73–3.59:1 (`opacity 0.7`) | **4.76:1** (`opacity 1`) |
| SVG rooms <24px @320 | 47 | **0** (min 27.8×24.5) |
| interactive <24px map/footer (@320/390/1280) | OPD link 70×16 + rooms | **0** |
| legend/pill che nhãn SVG @1280 | 13 | **0** |
| SVG annotation bbox ngoài viewBox / chồng nhau | 0 / 0 | **0 / 0** (sau khi nâng 15 + chỉnh y) |

### Gate & negative control (đều chạy browser thật, EXIT 0 trừ negctl)
- `gate_clinic_audit_fixes.py` (mới): **42/42 PASS**; negative control (`NEGCTL=1`, mutation runtime:
  trả `opacity-70`, bỏ hit rects, đưa legend/pill absolute đè map, hint 11px, SVG labels 11px):
  **17 FAIL / 42, EXIT 1**.
- `gate_r2_layout.py` (cập nhật có chủ đích: 2D legend/pill phải nằm trong caption bar kế SVG trong section,
  không che `<text>`; 3D giữ contract overlay trong canvas): **41/41 PASS**
  (trước cập nhật 2 FAIL do tiêu chí pill 3D bị viết nhầm trong lúc sửa gate, đã fix lại đúng contract gốc).
- `gate_r2_2d_text.py`: **8/8** (overview status ≥6.5px, không overflow, zoom tăng chữ).
- `gate_r2_polish.py`: **9/9** (StrictMode scroll guard + 3D touch controls).
- `verify3d.py`: **20/20**.
- `gate_r2_features.py`: **32/34** — 2 FAIL là artifact harness fullscreen 2D đã biết; probe riêng
  fresh-context (`/clinic-2d/classic`, click Open fullscreen): **7/7 PASS** (fullscreenElement=SECTION,
  Exit button hiện, map 1278×825, legend/pill hiển thị, Escape thoát, 0 pageerror).
- TSC `--noEmit`: EXIT 0; ESLint trên 2 file clinic: EXIT 0.
- i18n `lib/i18n.tsx` không đổi (`6ac75579`, EN=HI=843); chỉ dùng key sẵn có.

## 3. Build delivery

- **`fYr8HeQp6igj6ICWU3eIE`** (KHÔNG `NEXT_PUBLIC_API_URL`; `grep 127.0.0.1:8010 .next/static` = 0 file).
- `v130_metadata.cjs`: **83/83**; `v131_robots.cjs`: **42/42**; `v132_build_audit.cjs`: **46/46** (đã pin BUILD_ID mới).
- Commit `e53d3fe` trên `5a385ba`/`b24b287`; nhánh `tien-feature`; server test 3000/8010 đã dừng.
- Artifact scratch: `$USERTEST/gate_clinic_audit_fixes.py`, `gate_clinic_final.out`, `gate_clinic_negctl_final.out`,
  `gate_r2_layout_final.out`, `gate_r2_2d_text_final.out`, `gate_r2_polish_final.out`, `verify3d_v86.out`,
  `gate_r2_features_v86.out`, `detect_v86*.json`, `tsc_final_v86.log`, `eslint_final_v86.log`.

## 4. Còn mở (ngoài phạm vi clinic-2d, ứng viên vòng sau)
- Các P1 khác từ audit: contrast `/admin`, `/hospital`; touch targets `/hospital` (33); accessible name cho
  4 chart `/admin`; 281 chữ <11px ở `/opds` 121, `/admin` 40, `/reception/twin` 25; Geist_Mono preload 74KB/route;
  850 hex literal + 0 dark mode; `/privacy` line length; reduced-motion pulse/ping toàn app; nested cards `/opds`.
