# SWARM ROUND 1 — VÒNG 84: 2 lane (scene-83, ui-83) tìm bug ẩn + sửa, coordinator chốt

Hai lane chạy song song bằng swarm (file ownership tách biệt). Server reload giữa phiên đã dừng 2 worker
(microbe dừng, sabertooth failed không kịp gửi report); coordinator đọc lại bằng chứng trên đĩa, chạy lại
toàn bộ gate và chốt. Môi trường: backend 8010 trên bản copy DB, frontend test build `NEXT_PUBLIC_API_URL=8010`,
Chromium headless (SwiftShader).

## 1. Lỗi ẩn đã xác nhận + sửa (sha16 trước → sau)
| File | Trước | Sau | Lỗi | Sửa |
|---|---|---|---|---|
| `clinic3d/controls.ts` | `891e83c1` | `916200d7` | **Walk mode WASD/QE không di chuyển** dưới R3F `frameloop="demand"`: keydown chỉ thêm vào `keys` + `ensureLoop()` (no-op khi `internalLoop=false`) mà không xin frame nào. Đo trước: giữ W 1.2s chỉ đổi 32/647k px (0.005%) | thêm `requestRender()` sau `ensureLoop()` trong nhánh phím walk. Đo sau: KeyW **87947 px (13.19%)**, KeyE **436191 px (65.4%)** |
| `app/login/[section]/SectionLoginClient.tsx` | `f1cd6468` | `34ef2597` | **Không thể đăng nhập lại sau 1 lần sai**: `submitInFlight.current = true` không được reset khi 429/PIN sai/role lệch/lỗi mạng → mọi submit sau bị nuốt im lặng cho tới khi reload | reset `submitInFlight.current = false` trong `finally`. Gate: sai PIN lần 1 → 1 request; submit lần 2 → 2 request; Enter retry → 3 request |
| `app/opds/page.tsx` | `9404764c` | `9e5dd508` | **Tràn ngang khi tên khoa/bác sĩ dài không khoảng trắng**: 1913/1440 (desk), 996/390 (mob); khoa `OvLLLL…79 ký tự` đẩy H3 rộng 833px trong card 292px | `min-w-0 break-words` cho doctor/room; `break-words [overflow-wrap:anywhere]` cho H3 tên khoa. Sau: **1280/1280, 390/390, 320/320** |
| `app/doctor/page.tsx` | `8dcaea53` | `522d5ee6` | Chip khoa dài tràn 320/390 (sw 635) | `min-w-0 max-w-full whitespace-normal break-words text-left` cho chip. Sau: 320/320, 390/390, 1280/1280 |
| `app/queue/[id]/QueueClient.tsx` | `4939f460` | `683e9701` | Inline confirm "Cancel token": trigger unmount → focus rơi `BODY`; Escape không đóng; poll cũ in-flight đè trạng thái sau khi huỷ; tên/khoa dài không wrap | `keepWaitingRef` focus khi mở, Escape đóng + trả focus, abort poll cũ + force refresh + focus notice terminal (`Token cancelled`), `break-words` + `min-h-11` |
| `app/reception/page.tsx` | `871b0e1b` | `c3b8f592` | Sau action (issue/assign/cancel/transfer), `refresh()` bị guard `inFlight` của poll cũ nuốt → danh sách chờ hiện chậm tới 5s | `refresh(force=false)` + `refresh(true)` sau action (tăng `refreshSeq` để bỏ response cũ). Gate: giữ poll cũ 3s, issue token → row xuất hiện ngay + được select (`aria-pressed=true`) |

## 2. Gate (tất cả trên test build `FYn1wb0PXxbI4Dh_RWQ26`, DB copy)
- `verify3d.py` **20/20 EXIT 0** (draw 63–103 calls, 18.7–21.0k tris, không warning PCFSoft, orbit/walk OK)
- `deep25c` **16/16**, `deep26b` **9/9**, `deep27` **12/12**, `deep29` **24/24**, `deep30` **10/10** — EXIT 0
- `gate_login_retry.py` **4/4**, `gate_overflow_longnames.py` **8/8**, `gate_queue_confirm.py` **13/13**,
  `gate_reception_refresh_race.py` **6/6** — EXIT 0
- `3d-loop52-raf-harness.mjs` **19/19 EXIT 0**
- Control âm: `gate_mut.out` (bỏ `requestRender()` ở controls.ts) → **2 FAIL/6 EXIT 1** (`keydown KeyE … renders=0`).
  Baseline trước sửa: `/opds` sw 996/1833, `/doctor` sw 635; login gate trước sửa fail; queue gate trước sửa fail 2/13.
- Ghi chú flake: `gate_queue_confirm` fail 2 check khi 2 lane chạy song song (CPU nghẽn, chờ 2.5s không đủ) —
  chạy lại riêng **13/13**; `gate_reception_refresh_race` đổi check "Send here enabled" → "row aria-pressed"
  vì ngoài giờ OPD mọi Send here bị disable đúng thiết kế (không phải lỗi).
- Không sửa `lib/i18n.tsx` (hash `6ac75579`, EN=HI=843, 1115 site `t()`, 0 thiếu).

## 3. Chốt
- Commit trên `tien-feature` (6 file code + report + handoff + digest).
- Delivery build **`5qHPIqpS5vBFZilU9WfdX`** (không `NEXT_PUBLIC_API_URL`): tsc 0, eslint 0, next build 0, 24 HTML;
  v130 **83/83**, v131 **42/42**, v132 **46/46** (đã pin BUILD_ID mới) — EXIT 0.
- Server test đã dừng (3000/8010 = 000); `window.confirm` = 0; cây track sạch.
