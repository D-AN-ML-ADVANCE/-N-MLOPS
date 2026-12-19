# OPS vòng 71 — SKIP LINK + MAIN + CONTRAST/PALETTE cho 4 file rooms

Ngày: 2026-12-19 · Lane UI-OPS · Không browser, không `next build`, không commit/push.
Ownership: `app/admin/rooms/page.tsx`, `app/admin/RoomShifts.tsx`, `app/doctor/room/page.tsx`, `lib/rooms.ts`.
Không sửa `app/admin/page.tsx` hay `app/doctor/page.tsx` (hash giữ nguyên `da2f8756` / `861fb1d8`).

## 0. Hash trước/sau

| File | Trước (git HEAD) | Sau |
|---|---|---|
| app/admin/rooms/page.tsx | `c1bbb0a0` | **`650e7eec`** |
| app/admin/RoomShifts.tsx | `07906e90` | **`d9d7ab6f`** |
| app/doctor/room/page.tsx | `d5bd4382` | **`df7743fe`** |
| lib/rooms.ts | `a55cd726` | `a55cd726` (không đổi, 0 class màu) |

## 1. A11Y — SkipLink + `<main id="main">`

- Thêm `import SkipLink from "@/components/SkipLink"`, bọc `<> <SkipLink /> <main id="main" …> … </main> </>` cho 2 page.
- `RoomShifts.tsx` là component con (render trong `admin/rooms/page.tsx`) ⇒ KHÔNG thêm `<main>`/SkipLink.
- Đo TRƯỚC: skip=0, main=1 nhưng **id=null** (cả 2 trang).
- Đo SAU: skip=1, main=1, id=`main` (cả 2 trang).

Harness AST `a11y_v71_skipmain.mjs` (4 check/trang + 2 check child):

| Trang | (a) SkipLink đầu tiên | (b) href target id tồn tại | (c) đúng 1 main | (d) không lồng main |
|---|---|---|---|---|
| admin/rooms | PASS (skip=1, first=SkipLink, focusables=4) | PASS (`mainIds=["main"]`) | PASS (1) | PASS (0) |
| doctor/room | PASS (skip=1, first=SkipLink, focusables=10) | PASS (`mainIds=["main"]`) | PASS (1) | PASS (0) |
| RoomShifts (child) | — | — | PASS 0 main | PASS 0 SkipLink |

Control âm: bỏ `id="main"` trong bản sao 2 trang → check (b) FAIL ở cả 2 trang, EXIT 1.
`BEFORE` EXIT 1 (4 FAIL: thiếu skip + thiếu id), `AFTER` EXIT 0. SkipLink component href vẫn `#main`.

## 2. Contrast + palette sweep

### 2.1 Defect contrast đã sửa

| Defect | Trước | Sau | Ngưỡng |
|---|---|---|---|
| `text-slate-400` (4 site: 3 doctor/room, 1 RoomShifts) | 2.63:1 trên surface | `text-ink-subtle` (slate-500) **4.76:1** surface / 4.55:1 canvas | ≥4.5 PASS |
| D2 `bg-emerald-600 text-white` (nút Start consultation) | 3.65:1 | `bg-primary` (emerald-700) **5.36:1**; hover `bg-primary-hover` | ≥4.5 PASS |

### 2.2 Bảng class→token (EXACT-only, 8 mapping áp dụng / 37 thay)

| class cũ | token mới | before | after cũ | after token | hex cũ | hex token |
|---|---|---:|---:|---:|---|---|
| `bg-white` | `bg-surface` | 5 | 0 | 5 | #ffffff | #ffffff |
| `border-slate-200` | `border-border` | 8 | 0 | 8 | #e2e8f0 | #e2e8f0 |
| `border-slate-300` | `border-border-strong` | 1 | 0 | 1 | #cad5e2 | #cad5e2 |
| `text-slate-900` | `text-ink` | 5 | 0 | 5 | #0f172b | #0f172b |
| `text-slate-600` | `text-ink-muted` | 1 | 0 | 1 | #45556c | #45556c |
| `text-slate-500` | `text-ink-subtle` | 11 (+4 từ slate-400) | 0 | 15 | #62748e | #62748e |
| `text-emerald-700` | `text-success` | 1 | 0 | 1 | #007a55 | #007a55 |
| `text-blue-700` | `text-info` | 1 | 0 | 1 | #1447e6 | #1447e6 |

Tổng thay thế: 41 (4 contrast slate-400→slate-500 + 37 EXACT) + 2 token D2 (`bg-emerald-600`→`bg-primary`, `hover:bg-emerald-700`→`hover:bg-primary-hover`).
`text-slate-400` còn lại: **0**. `lib/rooms.ts`: 0 colour class / 0 hex.

Contrast token-aware before==after (6 cặp text): ink 17.83==17.83, ink-muted 7.58==7.58,
ink-subtle 4.76==4.76 (surface) / 4.55==4.55 (canvas), success 5.36==5.36, info 6.83==6.83. 0 dưới ngưỡng.

### 2.3 Bỏ qua (không phải EXACT, theo PALETTE_MAPPING)

- State variant / opacity: 17 occ (`border-slate-200/80`×2, `hover:text-blue-600`×3, `hover:text-rose-600`×2, `focus:border-blue-500`×2, `hover:bg-blue-700`×3, `hover:bg-emerald-100`×1, `hover:text-slate-600`×1, `bg-blue-50/80`×1, `hover:bg-slate-50`×1, `hover:bg-blue-100`×1).
- COLLAPSE sắc độ khác: 26 occ (`text-slate-700`×10, `text-slate-950`×6, `text-blue-600`×3, `text-emerald-800`×3, `text-rose-800`×2, `text-slate-800`×1, `text-blue-800`×1).
- Không có token trong 16-slot layer: 23 occ (surface/border/accent: `bg-emerald-50`×4, `border-emerald-200`×4, `bg-blue-600`×3, `bg-rose-50`×2, `border-rose-200`×2, `bg-blue-50`×2, `border-blue-200`×2, `border-slate-100`×1, `border-blue-100`×1, `bg-slate-900`×1, `divide-slate-100`×1).
- `bg-[#f8fafc]` giữ nguyên (arbitrary value, ngoài mapping; khớp pattern `admin/page.tsx`).

### 2.4 Proof + control âm

- `palette71_proof.mjs --label AFTER`: **EXIT 0** (0 failure; hex, contrast, presence, skip, lib).
- CTRL1 (đổi `--color-ink-subtle` thành #90a1b9 trong bản sao globals): **EXIT 1** (hex mismatch 1/8, 2 pair < 4.5).
- CTRL2 (chạy trên 4 bản sao trước sửa): **EXIT 1** (old classes còn, slate-400=4, D2 còn).

## 3. Defect phụ phát hiện & sửa (PII placeholder)

`app/admin/RoomShifts.tsx:29` `label: "[PERSON_NAME]"` (SERVICE_OPTIONS, option neurology) là placeholder PII
(cùng loại incident cũ), content guard FAIL trước sửa. Đã sửa thành `"Neurology"` (giữ key `neurology`).
Content guard toàn repo sau sửa: **OK** (67 file / 10 435 literal, 0 placeholder, 0 mojibake).

## 4. Gate hồi quy (port 8079, DB copy)

- DB copy `$JCODE_SCRATCH_DIR/uiops71/test.db` từ `backend/queueless.db` sha `6ac57f96` (== nguồn).
- Backend 1 chuỗi nền `uvicorn main:app --host 127.0.0.1 --port 8079` (pid 8795).
- `probe71.py`: **EXIT 0** — parity đầy đủ như vòng 70 (login 3 role, 401×7, call/consult/complete 200/200/200, 409×3, export 174/91 B, overview 0, dept-load 6 rows bottleneck False, analytics 4 lens).
- `export71.py`: **EXIT 0** — A: 173 B, header 9 cột, 1 row "V71 Test", phone 9999999991, no cell =+@; B: 91 B header-only, 0 rows.
- `census61.cjs`: **EXIT 0** (9 write action, pair doctor 1/1/5, hospital 6/6, admin 0).
- `audit51/53/54/55/56/57c/58`: tất cả **EXIT 0**.
- `measure50.cjs`: **TOTAL=17 MISSING=0**.
- `tsc --noEmit` toàn project: **EXIT 0** (0 dòng, 79.8 s — chạy dưới tải disk của lane khác).
- `eslint` 4 file owned: **EXIT 0** (0 dòng, 51.0 s dưới tải).
- Dừng 8079 lệnh riêng: `PGREP_8079_EMPTY=YES`, `PORT_8079_HTTP:000`, `PORT_8079_DOWN:YES`.

## 5. Chrome string hardcoded còn lại (cho i18n sau)

- 50 unique / 52 occurrences JSX text + attr (placeholder/aria-label) trong 3 file `.tsx`.
- 8 error-fallback literal ("Could not load rooms.", "Could not load this room.", …).
- 6 success template message ("Room X created.", "Shift #… opened.", "Clinical step #… created.", …).
- 6 SERVICE_OPTIONS labels (General Medicine … Gastroenterology; coi là dữ liệu/domain).
- 1 aria-label `Dismiss`; dynamic fragments trong option room ("waiting", ", ").
- Chi tiết bảng: `$JCODE_SCRATCH_DIR/uiops71/chrome71.out`.

## 6. Artifacts

`$JCODE_SCRATCH_DIR/uiops71/`: `a11y_v71_skipmain.mjs`, `palette71_sweep.mjs`, `palette71_proof.mjs`,
`proof71.out`, `ctrl1.out`, `ctrl2.out`, `probe71.py/out`, `export71.py/out`, `audit5x.out`,
`census61.out`, `measure50.out`, `tsc71.log`, `eslint71.log`, `hashes71-final.txt`, `chrome71.out`,
`db71-sha.txt`, `backend.log`, `before/`.
