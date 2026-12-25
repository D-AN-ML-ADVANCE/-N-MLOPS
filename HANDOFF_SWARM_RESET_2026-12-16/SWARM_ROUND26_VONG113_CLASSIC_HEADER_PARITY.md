# VÒNG 113 — /clinic-2d/classic: header 284.1 → 208.1px (vá fix v108 bị bỏ sót)

## 1. Vấn đề đo được

Trong lúc đo tiếp v110 (header 3D @320×568 = 208.1px — chờ quyết định UX), tôi đo trang
anh em cùng viewport làm đối chứng:

| trang | headerH (en) | headerH (hi) | chips | H1 truncate |
|---|---|---|---|---|
| `/clinic-2d` (3D) | **208.1** | 208.1 | 52 | không |
| `/clinic-2d/classic` (2D) | **284.1** | **299.3** | 52 | không |

Phân rã (`probe_v113_header_rows.py`, `probe_v116_classic_rows.py`): block tiêu đề classic
cao **40px** thay vì 35.1 vì badge trang trí 40×40 (`MapPin` trong `bg-emerald-600`) vẫn
`flex` dưới `sm`, đẩy H1 xuống dòng riêng → title block 40px + gap; cộng thêm padding
`py-2` / `gap-y-2` lớn hơn shell 3D (`pt-1 pb-0.5` / `gap-y-0.5`).

Nguyên nhân gốc: **v108 chỉ vá `Clinic3DClient.tsx`**, `Clinic2DClient.tsx` không được vá.

## 2. Đo trước khi sửa (probe v117, DOM emulation, delivery build)

| phương án | en | hi |
|---|---|---|
| G0 hiện tại | 284.1 | 299.3 |
| G1 ẩn badge <sm (đúng fix v108) | 236.1 | 251.3 |
| **G2 G1 + padding shell 3D** | **208.1** | **223.3** |

H1 không truncate ở cả 3 (184.8 / 197.8 ≤ clientW), không tràn ngang (scrollW 320/320).

## 3. Thay đổi source (1 file)

`frontend/app/clinic-2d/Clinic2DClient.tsx` — 3 edit, 7+/3−, sha16 **`f484a2126a3abf7e`**:
1. `header > div` : `gap-y-2 px-3 py-2` → `gap-y-0.5 px-3 pt-1 pb-0.5` (khớp shell 3D, giữ `sm:` như cũ)
2. badge trang trí : `flex h-10 w-10 ...` → `hidden h-10 w-10 ... sm:flex` + comment v113
3. `div` Filters : `gap-y-1.5 ... pb-2` → `gap-y-0.5 ... pb-1` (khớp shell 3D)

Không key i18n mới, không xoá control nào, `lib/i18n.tsx` không đổi (sha16 `6ac755792bf3e1b3`).

## 4. Gate v113 (`coord-104/gate_v113_classic_header.py`, 20 checks)

BEFORE (build cũ, `.next` delivery `r9_otzIAIPK7JgUWa43XO`): **16/20**, fail `S1[en]` 284.1,
`S1[hi]` 299.3, `S4[en]` badgeW 40, `S4[hi]` badgeW 40.
AFTER (test build `YdjtJlIYH0RXygxoC6jnX`): **20/20 PASS**.

| chỉ số | BEFORE | AFTER |
|---|---|---|
| classic header en @320×568 | 284.1 | **208.1** |
| classic header hi @320×568 | 299.3 | **223.3** |
| badge @320 (en) | 40px | **0** |
| first content top (en) | 284.1 | **208.1** |
| H1 truncate | không | không |
| chips row | 52px, hiện | 52px, hiện |
| tràn ngang | 320/320 | 320/320 |
| touch target <44px | 0 | 0 |
| sm 1280×900 | 225 = 3D 225 | 225 = 3D 225 |
| 3D @320×568 (chống hồi quy chéo) | 208.1 | 208.1 |

chống hồi quy chéo: S10 khẳng định trang 3D vẫn 208.1 (không bị ảnh hưởng).
Negative control = chính build cũ (16/20, fail S1×2 + S4×2).

## 5. Cổng chất lượng

- `tsc --noEmit`: exit 0
- `eslint app/clinic-2d/Clinic2DClient.tsx`: exit 0
- Full regression 28 gate: xem `coord-104/regression_v113.txt`
- Build audit 3 bộ (v130 83 / v131 42 / v132 46): xem phần kết

## 6. Negative control (lane swarm `blossom`, DOM injection, không rebuild)

`coord-104/negctl_v113_dom.py` — 22/22 PASS. Trên build đã fix, tiêm lại style trước fix
(badge `display:flex`, header row `rowGap 8px / pad 8px`, filters `rowGap 6px / pb 8px`):

| locale | baseline headerH | injected headerH | injected badge |
|---|---|---|---|
| en | 208.1 | **284.1** | 40×40 |
| hi | 223.3 | **299.3** | 40×40 |

Gate S1 (284.1 > 212 en, 299.3 > 228 hi) và S4 (badge 40 > 0.5) đều lật sang FAIL ⇒ gate
đúng là nhạy với đúng thủ phạm, không phải xanh giả.

## 7. Bẫy build-env (tái phạm y hệt v110) — đã xử lý

Giữa vòng, bước build lại `.next` để khởi động server đã **mất cờ `NEXT_PUBLIC_API_URL`** →
bản chạy regression là delivery build bake `:8000`, nên `audit_batch` FAIL 3
(admin charts, admin/rooms checkbox, doctor Close 10x16) và `r2_features` flake fullscreen.
Chẩn đoán bằng `probe_v119_admin_console.py`: console ghi
`Access to fetch at 'http://127.0.0.1:8000/admin/department-load' ... blocked by CORS`,
`Flow data unavailable` — đúng dấu hiệu build sai env chứ không phải hồi quy.
Build lại với `NEXT_PUBLIC_API_URL=http://127.0.0.1:8010` (BUILD_ID `Z4BLEshWGB8IoVRikFfj9`,
32 refs `:8010`) → `audit_batch` 97/97, `r2_features` 34/34 (2 lần), full regression 28/28.

## 8. Kết quả cuối

- Full regression (`coord-104/regression_v113b.txt`): **28/28 gate exit 0, 0 failure**
  - `audit_batch` 97/97 · `r2_features` 34/34 · `clinic_audit` 42/42 · `v96_source` 15/15 ·
    `v97_source` 15/15 · `v99_source` 17/17
- Gate v113: BEFORE 16/20 → **AFTER 20/20**
- Negative control: 22/22
- `tsc --noEmit` exit 0 · `eslint` exit 0
- sha16: `Clinic3DClient.tsx` `5867e9cdbec8c5e8` (không đổi) · `clinic3d/furnitureSpec.ts`
  `960b0a6646f50c6b` (không đổi) · `lib/i18n.tsx` `6ac755792bf3e1b3` (không đổi) ·
  `Clinic2DClient.tsx` **`f484a2126a3abf7e`**
