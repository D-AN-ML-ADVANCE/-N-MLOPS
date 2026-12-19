# OPS vòng 72 — CONTRAST AUDIT token-aware sau sweep (4 file rooms)

Ngày: 2026-12-19 · Lane UI-OPS · Không browser, không `next build`, không commit/push.
Ownership: `app/admin/rooms/page.tsx`, `app/admin/RoomShifts.tsx`, `app/doctor/room/page.tsx`, `lib/rooms.ts`.
Ruler: cùng chuẩn Public v73 (TSX AST ancestor-aware, `globals.css` token + `tailwindcss/theme.css` v4
oklch→sRGB, alpha `/NN` composite, ngưỡng text 4.5:1 / large 3:1 / non-text 3:1), **mở rộng thêm**:
className dạng template có conditional (`${kind === ... ? "..." : "..."}`) được expand thành từng branch
để đo đủ mọi nền thật (banner emerald/rose/blue), không gán sai về nền ngoài.

## 0. Hash

| File | v71 | v72 |
|---|---|---|
| app/admin/rooms/page.tsx | `650e7eec` | `650e7eec` (không đổi) |
| app/admin/RoomShifts.tsx | `d9d7ab6f` | `d9d7ab6f` (không đổi) |
| app/doctor/room/page.tsx | `df7743fe` | **`1340558a`** (2 chỗ class, xem §3) |
| lib/rooms.ts | `a55cd726` | `a55cd726` (không đổi) |

## 1. Kết quả audit SAU fix (`contrast72.cjs after`, EXIT 0)

```
PAIRS_RESOLVED=90 TEXT_BELOW=0 NON_TEXT_BELOW=0 UNRESOLVED=0
LITERAL_TEXT_LT_4.5=0 LITERAL_NON_TEXT_LT_3=0 MIN_RATIO=4.55
TOKEN_BG_PAIRS=41 TOKEN_BG_MIN=4.76
```

- **0 cặp text < 4.5** (kể cả nền token `bg-surface`/`bg-canvas`/`bg-surface-muted` và nền alpha như `bg-blue-50/80`, `bg-white/95`).
- **0 cặp non-text < 3** (ruler non-text = icon/svg `aria-hidden` mang màu riêng, như Public v73; trong 4 file không có icon `aria-hidden`; nút dismiss dùng ký tự ✕ là text node nên tính ở text).
- **UNRESOLVED = 0**: mọi element đều có nền resolve được từ ancestor (page root `<main class="bg-[#f8fafc]">` hoặc `section bg-surface`); không có phần tử nào mồ côi nền.
- `bg-[#f8fafc]` là arbitrary value (không phải token), vẫn được resolve từ hex thật #f8fafc.
- Nền token: 41 cặp dùng `bg-surface` (chủ yếu), min **4.76** (`text-ink-subtle` on `bg-surface`).

### Cặp gần ngưỡng (tất cả PASS)

| file:dòng | cặp | ratio |
|---|---|---:|
| doctor/room:223, :228 | `text-ink-subtle` on `bg-[#f8fafc]` | 4.55:1 |
| admin/rooms:36,37,40,43; RoomShifts:157,248,250,338; doctor/room:161,162,165,168,275,299,311,315,322 | `text-ink-subtle` on `bg-surface` (hoặc `bg-white/95`) | 4.76:1 |

## 2. Audit TRƯỚC fix — các cặp dưới ngưỡng tìm được

| file:dòng | element | cặp (TRƯỚC) | ratio | | cặp (SAU) | ratio |
|---|---|---|---|---|---:|---|---:|
| doctor/room:240 | `<p>` priority/status trong card | `text-ink-subtle` on `bg-blue-50/80` | **4.46:1** | → | `text-ink-muted` on `bg-blue-50/80` | **7.10:1** |
| doctor/room:194 | `<button>` dismiss ✕ của banner | `text-ink-subtle` on `bg-rose-50` | **4.34:1** | → | `text-ink-muted` on `bg-rose-50` | **6.90:1** |
| doctor/room:194 | `<button>` dismiss ✕ của banner | `text-ink-subtle` on `bg-blue-50` | **4.38:1** | → | `text-ink-muted` on `bg-blue-50` | **6.97:1** |
| doctor/room:194 | `<button>` dismiss ✕ của banner | `text-ink-subtle` on `bg-emerald-50` | 4.52:1 (pass) | → | `text-ink-muted` on `bg-emerald-50` | **7.20:1** |

Ghi chú phương pháp: chạy ruler gốc (chưa expand template conditional) chỉ thấy 1 cặp (doctor/room:240
4.46). Sau khi expand branch của banner mới lộ 2 cặp nữa ở nút dismiss (:194) — trước đó nó bị resolve
sai về nền ngoài `bg-[#f8fafc]` (4.55) thay vì nền banner thật; đã sửa harness để đo đúng branch.
Các cặp banner khác: text banner `text-emerald-800` on `bg-emerald-50` 7.23, `text-rose-800` on
`bg-rose-50` 7.21, `text-blue-800` on `bg-blue-50` 8.11; RoomShifts banner 7.23 / 7.21 — đều pass.

## 3. Sửa (tối thiểu, 1 shade, chỉ 1 file / 2 dòng)

`app/doctor/room/page.tsx`:
- line 194: `text-ink-subtle` → `text-ink-muted` (nút dismiss banner)
- line 240: `text-ink-subtle` → `text-ink-muted` (dòng priority/status trong card)

Không đổi text/key/layout/màu khác. Không sửa file nào khác.

## 4. Gate Ops (port 8080)

- DB copy `$JCODE_SCRATCH_DIR/uiops72/test.db` từ `backend/queueless.db` sha `6ac57f96` (== nguồn).
- Backend 1 chuỗi nền port 8080 (pid 15544), `/health` 200.
- `probe72.py` **EXIT 0** (parity đầy đủ vòng 71: login 3 role, 401×7, call/consult/complete 200/200/200, 409×3, export 174/91 B, overview 0, dept-load 6 rows bottleneck False, analytics 4 lens).
- `export72.py` **EXIT 0** (A 173 B / 9 cột / 1 row "V72 Test" / phone 9999999992 / no =+@; B 91 B header-only).
- `audit51/53/54/55/56/57c/58`: tất cả **EXIT 0** (`fails=[]`).
- `census61.cjs`: **EXIT 0** (9 write action, pair doctor 1/1/5, hospital 6/6, admin 0).
- `measure50.cjs`: **TOTAL=17 MISSING=0**.
- Content guard: **OK** (67 file / 10 628 literal, 0 placeholder, 0 mojibake).
- `tsc --noEmit` toàn project: **EXIT 0** (0 dòng, 18.8 s).
- `eslint` 4 file owned: **EXIT 0** (0 dòng, 20.2 s).
- Dừng 8080 lệnh riêng: `PGREP_8080_EMPTY=YES`, `PORT_8080_HTTP:000`, `PORT_8080_DOWN:YES`.

## 5. Artifacts

`$JCODE_SCRATCH_DIR/uiops72/`: `contrast72.cjs`, `contrast_before.log`, `contrast_before_resolved.log`,
`contrast_after.log`, `ratios_after.txt`, `probe72.py/out`, `export72.py/out`, `audit5x.out`,
`census61.out`, `measure50.out`, `tsc72.log`, `eslint72.log`, `hashes72-final.txt`, `db72-sha.txt`,
`backend.log`.
