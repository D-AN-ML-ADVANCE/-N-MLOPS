# SWARM ROUND 4 — VÒNG 88: coordinator takeover + typography/map polish

## 1. Swarm rule cũ + trạng thái lane
- Đã spawn 3 lane file-separated: `scene-88` (clinic-2d/**), `public-88` (public/patient/queue + components),
  `staff-88` (admin/hospital/doctor/reception/queue).
- Cả 3 lane **failed ngay lúc khởi động** do lỗi provider (`freellmapi/tokdeepseek-v4.1-flash`,
  failover openrouter→cursor) — 0 edit, 0 report.
- Theo swarm rule cũ (lane lỗi provider → coordinator kiểm `git status` + tsc, tự chạy gate, viết report thay lane):
  coordinator takeover cả 3 lane, tự thực hiện + verify + chốt.

## 2. Exploration mới: Hindi locale sweep (`hi_sweep.py`)
- 16 route × 2 viewport (390/1280) với `queueless.locale=hi` + token staff/admin:
  **0 tràn ngang, 0 link/button bị cắt chữ, lang="hi" đúng, 0 pageerror** → không phát hiện lỗi HI mới.

## 3. Fix v88 (commit `30fbd0b`, 3 file)
| File | Trước | Sau |
|---|---|---|
| `frontend/app/clinic-2d/Clinic2DClient.tsx` | `10e8376b` | `aa166b6bc73d6d89` |
| `frontend/app/clinic-2d/Clinic3DClient.tsx` | `c2d056a6` | `46c269f33754ff5c` |
| `frontend/app/globals.css` | (v87) | `4d98c1386a80481c` |

- **Map micro-glyph legibility**: `THANG ↑↓` 9.5 → 11 units (3 marker, vẫn nằm gọn trong pill 58×20);
  badge `Long wait` 8.5 → 11px + pill rộng 64×16 (đo `getBBox` nằm gọn trong pill, `fits=True`);
  bỏ 2 numeral `30` 6px trong biển báo trang trí `aria-hidden` (không còn chữ 6px trong map).
- **Heading hierarchy**: `#clinic-room-title` `text-xl` → `text-2xl` (24px) ở cả 2D và 3D
  → h2 24 / h1 18 = 1.33×, xoá `flat-type-hierarchy` trên `/clinic-2d` + `/clinic-2d/classic`.
- **Orphan control**: `globals.css` thêm `p { text-wrap: pretty; }` → xoá toàn bộ `straggler` trên các route đã quét.

## 4. Bằng chứng
- `gate_v88_polish.py` (mới): **8/8 PASS**; negative control runtime (`NEGCTL=1`: hạ THANG 9.5,
  badge 8.5, h2 20px, text-wrap wrap): **5 FAIL/8, EXIT 1**.
  - classic: DOM text ≥11px; SVG <11px chỉ còn ≤2 dòng tên phòng P503 bị ép (10.58px); THANG=11×3;
    không còn "30"; Long wait 11px fits; h2=24px; 0 pageerror. Home: `text-wrap: pretty`.
- `audit_ui.py` (50 route×viewport): under24 **0**, contrast **0**, names **0**, overflow **0**, pageerrors **0**,
  smallText **27 → 6** (chỉ còn `Y học cổ truyền` / `Vật lý trị liệu` của phòng P503 ở classic ×3 viewport;
  trước v85 là 700, v87 là 27).
- `gate_audit_batch_v87.py`: **97/97** (không hồi quy sau text-wrap/đổi h2).
- `gate_clinic_audit_fixes.py` **42/42**, `gate_r2_layout.py` **41/41**, `gate_r2_2d_text.py` **8/8**,
  `gate_r2_polish.py` **9/9**, `verify3d.py` **20/20**.
- Detector (1280×800): `straggler` **0** trên `/`, `/privacy`, `/opds`, `/clinic-2d`, `/clinic-2d/classic`;
  `flat-type-hierarchy` **0** trên 2 route clinic; `/opds` & `/privacy` sạch undersized/line-length/nested/dark-glow.
- Còn lại (advisory/không chặn): `overused-font` (Geist — quyết định thiết kế), `kicker-above-heading` 18 route
  (pattern thiết kế), `tiny-text` 3 SVG annotation mixed-case trên classic (15 units render 9.6px ở 1280×800;
  muốn hết phải ≥19 units gây tràn map), `em-dash-overuse` clinic (chuỗi i18n — không sửa),
  `nested-cards` 1 ở note chi tiết clinic, `first-viewport-column-overflow` false-positive.
- TSC `--noEmit`: EXIT 0; ESLint 2 file clinic: EXIT 0. `lib/i18n.tsx` không đổi (`6ac75579`).

## 5. Build delivery
- **`oQuC9wt1MRs0XUuWLeL3B`** (KHÔNG `NEXT_PUBLIC_API_URL`; grep `127.0.0.1:8010` `.next/static` = 0).
- `v130_metadata.cjs` **83/83**; `v131_robots.cjs` **42/42**; `v132_build_audit.cjs` **46/46** (đã pin).
- Commit `30fbd0b` trên `9e6eceb`; nhánh `tien-feature`; server 3000/8010 đã dừng; cây track sạch.
- Artifact: `$USERTEST/gate_v88_polish.py`, `gate_v88_positive.out`, `gate_v88_negctl.out`,
  `audit_ui_v88.out`, `detect_v88_*.json`, `hi_sweep.py`, `hi_sweep.out`,
  `v88_gate_clinic_audit_fixes.out`, `v88_gate_r2_layout.out`, `v88_gate_r2_2d_text.out`,
  `v88_gate_r2_polish.out`, `v88_verify3d.out`, `gate_audit_batch_v88.out`,
  `tsc_v88.log`, `eslint_v88.log`.


## 6. Bổ sung takeover QA (v89, commit `6ba849e`)

Exploration QA cho public/patient/queue + admin chart keyboard (`qa_v88_takeover.out`) tìm 2 lỗi thật ở `/verify`:
1. **Rapid triple-click Send OTP gửi 3 request** `/auth/request-otp` (React state `sending` còn false trong cùng tick);
2. **OTP sai làm focus rơi BODY** (nút submit bị disabled khi verifying → mất focus, lỗi chỉ hiện role=alert).

Sửa `frontend/app/verify/page.tsx` (`10e8376b`? verify trước đó không đổi từ repo base → sha sau `fdbab8524abe9b8d`):
- thêm `sendingRef`/`verifyingRef` guard đồng bộ → triple-click chỉ gửi 1 request (đo 3→1);
- effect khi `error` đổi: focus `#otp` (hoặc `#phone` nếu lỗi ở bước gửi) → activeElement `INPUT:otp` thay vì `BODY`.

Bằng chứng:
- `gate_v88_verify_races.py` (mới): **trước fix 2 FAIL/5, EXIT 1** (`gate_v88_verify_races_before.out`:
  requests=3, focus BODY); **sau fix 5/5 PASS, EXIT 0** (`gate_v88_verify_races_after.out`:
  requests=1, role=alert, focus INPUT:otp). Negative control = chạy chính gate trên build trước fix.
- `gate_r2_verify_focus.py` 8/8; `gate_audit_batch_v87.py` 97/97; `gate_v88_polish.py` 8/8;
  `tsc` 0; `eslint app/verify/page.tsx` 0.
- Delivery build **`sg5TvLeXTPegI-FLq-AnZ`** (không env 8010); v130 83/83, v131 42/42, v132 46/46;
  i18n `6ac75579`; server 3000/8010 đã dừng; cây track sạch.
- Còn lại (advisory, không chặn): overused-font Geist, kicker-above-heading, tiny-text 3 SVG annotation map,
  em-dash clinic (i18n), nested-cards 1 clinic, 2 dòng tên phòng P503 10.58px trong map.
