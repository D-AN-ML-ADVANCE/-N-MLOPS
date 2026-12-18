# Clinic2D v79 — PARITY 2 đường render + DEAD-CODE + VERIFY (2026-12-18, +07)

Lane CLINIC2D · `/IMPROVE` · read-only except one in-lane contrast fix.
Repo: `Hospital-Management-main/frontend` · **no git** · **no browser** · **no `next build`** run by this loop.

> **Surface này hiện KHÔNG được route.** `app/clinic-2d/page.tsx` (hash `dfd4fa5b`) chỉ import và
> render `Clinic3DClient`. Mọi số đo 2D dưới đây là static/AST + transpiled execution, không phải
> ảnh chụp hay a11y tree runtime.

## 0. Concurrency / inherit check

| File | Start | End | Ai đổi |
|---|---|---|---|
| `app/clinic-2d/Clinic2DClient.tsx` | `f7ec2afc` | **`b98625fd`** | lane này: 3 dòng class (contrast, §3) |
| `lib/clinic-shared.ts` | `408e1857` | `408e1857` | không chạm |
| `app/clinic-2d/page.tsx` | `dfd4fa5b` | `dfd4fa5b` | không chạm |
| `lib/clinic2d-data.ts` | `7a8b8f75` | `7a8b8f75` | không chạm |
| `app/clinic-2d/Clinic3DClient.tsx` | `f0d269fd` | `2c2d0724` | **lane 3D**, ngoài lane này (1224 dòng / 87 751 B) |
| `clinic3d/scenery|furniture3d|furnitureSpec|sceneSpec` | `203c29a3`/`0f59bdfb`/`0ebb2d2d`/`dc7907bc` | y nguyên | — |

## 1. PARITY 2 đường render — bảng FIELD × nhánh

Nhánh: **A** = hàng trong danh sách phòng (`<ul>`), **B** = panel chi tiết (`<aside>`),
**C** = ô phòng trên SVG. Biểu thức lấy **trực tiếp từ AST** rồi thực thi với data/shared thật
(v2; bản v1 chép tay đã bị control âm bác bỏ, xem §5).

| Field | A list row | B detail | C map cell | Kết luận |
|---|---|---|---|---|
| mã | `room.code` | `selected.code` | `room.code` + title | khớp 48/48 |
| tên VI | `room.nameVi` | `selected.nameVi` | `labelLines` | 36/48 khớp nguyên văn; 12/48 là **viết tắt thiết kế** (P302,P304,P502,P503,P704,P705,P005,P006,P601,P602,P605,P606). Aria/tooltip/list/detail giữ tên đầy đủ ⇒ không gây hiểu sai |
| tên EN | — | `selected.nameEn` (lang=en) | `<title>` | rút gọn thiết kế |
| tầng | — | `… · Tầng 1` | — (cả sơ đồ là tầng 1) | rút gọn; H1 nói "Tầng 1" |
| trạng thái | 3 nhánh tường minh | `roomStatusText(…,{simulationNote:true})` | `statusText` (compact/full) | trạng thái mở/đóng khớp **48/48**; câu chữ khác nhau có chủ đích |
| đang chờ (N) | `~N người đang chờ` | `~N người` | `~N đang chờ` / `~N chờ (mh)` | **N khớp 48/48** ở mọi surface có số |
| chờ phút | `dự kiến ~X phút` | `dự kiến chờ ~X phút` / `chờ lâu` | aria-label + badge "Chờ lâu" | **X khớp 48/48**; ngưỡng "chờ lâu" = `waitMins>=20` + `queue>0` = `waitTone==="busy"` ở **cả 3 nhánh** |
| bác sĩ | có, **bỏ qua** khi `"—"` | `"—" → "Phòng chức năng"` | `<title>` in raw `—` | 10 phòng `—`: A bỏ, B đổi nghĩa, C in gạch. Chỉ C là cosmetic (tooltip), không sửa |
| giờ mở | `room.hours` | `selected.hours` (+ "Ngoài giờ tiếp nhận") | — | rút gọn theo bề rộng ô |
| khoa/zone | `ZONE_LABELS` | badge + `ZONE · Tầng 1` | màu vùng | text đầy đủ ở A/B; C dùng hình học |
| nhóm | dải màu | `CATEGORY_LABELS` | màu fill | rút gọn thiết kế |
| ghi chú "(minh họa)" | trong chuỗi có số | `dt "Đang chờ (minh họa)"` + chip busy | `(minh họa)` / `(mh)` + aria `(số minh họa)` | mọi surface có số mô phỏng đều có nhãn (29 ô hẹp dùng `(mh)`, aria vẫn đủ) |

**0 lệch số/đơn vị/trạng thái.** 12 nhãn viết tắt + 4 trường chỉ có một nhánh = rút gọn thiết kế,
không phải thiếu sót gây hiểu sai ⇒ **không sửa**.

### Mobile vs desktop (branch theo class)

| Mục | Mobile (<640) | Desktop | Ghi chú |
|---|---|---|---|
| dòng đếm header | `48 khoa phòng · 46 đang mở`, `aria-hidden="true"` | cùng số + CTA "Bấm vào phòng…" | số khớp; bản mobile bị `aria-hidden` ⇒ AT không nhận dòng đếm (thông tin vẫn có ở chips/`role=status`). Không sửa, ghi nhận |
| gợi ý thao tác | `className="hidden … sm:hidden"` ⇒ **không bao giờ hiện** | `hidden … md:block` (chỉ ≥768px) | 640–767px không có gợi ý nhìn thấy; hướng dẫn vẫn có trong `#clinic2d-kb-help` (sr-only). Không sửa |

## 2. DEAD-CODE decision report (read-only)

### (a) Importer thật
Quét 42 file nguồn (`app|components|lib|tests` + config), regex import/require/import():
`IMPORTS_OF_Clinic2DClient = 0` (5 file chỉ **nhắc trong comment**: controls.ts, sceneSpec.ts, scenery.tsx, clinic-shared.ts, chính nó).
`IMPORTS_OF_Clinic3DClient = 1` — `app/clinic-2d/page.tsx:2`.

Bằng chứng build hiện có (`.next`, BUILD_ID `oR86H7Yt…`, 11:16 +07):
`"Bản đồ phòng khám 2D"` = **0 hit**; `"Bản đồ phòng khám 3D"` = **9 hit**. Route manifest: chỉ `/clinic-2d/page`.

### (b) Cần gì để 2D render như route độc lập
- Import ngoài: `react` (hooks), `next/link`, `lucide-react` — đều đã có trong project.
- Data/helper: `@/lib/clinic2d-data`, `@/lib/clinic-shared` (thuần, không side effect).
- Props: **không** (`export default function Clinic2DClient()`).
- Metadata: **không export** ⇒ page mới phải tự khai báo `metadata`.
- CSS/assets: inline `<style>` (`.skip-link`, `.svg-room`, `.clinic-chip-row`, `@media`), 0 asset ngoài.
- i18n: không dùng (`useI18n` vắng mặt; literal tiếng Việt).
- **Đã có sẵn**: `<main lang="vi">` + skip link nội bộ `href="#clinic-room-list"` (không dùng `components/SkipLink.tsx`).
- Trùng id với 3D: **7** (`clinic-closed-note`, `clinic-room-list`, `clinic-room-result-count`, `clinic-room-search`, `clinic-room-sort`, `clinic-room-title`, `clinic-route-steps`). Chỉ va chạm nếu render **cùng trang**; route riêng thì không. 2D không có `id="main"`.

### (c) Hai phương án (chưa thực hiện)
| | (i) thêm `/clinic-2d/classic` | (ii) xoá file |
|---|---|---|
| Chi phí | ~12 dòng page mới + metadata; 0 dependency mới; cần link 2D↔3D | 0 dòng, nhưng **không có git** ⇒ không khôi phục được |
| Lợi | mở lại bản đồ 2D (nhẹ hơn 3D về GPU, nặng hơn về DOM ~743–1223 paint unit); đường dự phòng khi WebGL lỗi | bỏ 2 316 dòng / 160 012 B dead code |
| Rủi ro | thêm URL công khai trùng nội dung (SEO/duy trì 2 bề mặt), phải giữ parity 2D↔3D thủ công; build route mới chưa test | mất **nguồn chuẩn** cho labelLines/CAT_STYLE/furniture/route steps/journey mà 3D đang tham chiếu trong comment; mất bản dự phòng; **không thể undo** |

Đề xuất ghi nhận (coordinator quyết): **giữ nguyên, không xoá trong run này**; nếu muốn dùng lại thì
phương án (i) với page metadata + test route riêng. Không có hành động nào được thực hiện.

## 3. Fix trong lane: 3 surface trắng-trên-emerald-600 (AA fail)

Đo bằng bảng palette thật: `text-white` trên `bg-emerald-600` = **3.77:1** (< 4.5), trên `emerald-700` = **5.48:1**.
Đây đúng policy swarm §15.9 ("primary action surfaces use emerald-700") và là hồi quy so với các fix
vòng 70b/71 đã được duyệt. Sửa đúng 3 dòng (diff 6 dòng):

| Dòng | Thành phần | Trước | Sau |
|---|---|---|---|
| 1323 | skip link nội bộ | `bg-emerald-600` | `bg-emerald-700` |
| 2157 | CTA "Đăng ký khám" | `bg-emerald-600 hover:700 active:700` | `bg-emerald-700 hover:800 active:900` |
| 2299 | nút "Xem tất cả phòng" | `bg-emerald-600 hover:700` | `bg-emerald-700 hover:800` |

Còn 1 cặp <4.5: icon `MapPin` trắng trên `emerald-600` (3.77) — **non-text**, ngưỡng 3:1, giữ nguyên.

## 4. Verification (sau fix)

| Gate | Kết quả |
|---|---|
| **PARITY v2** (5 surface × 48 phòng) | **0 violation**; 12 label-abbrev (thiết kế) |
| Control âm parity | đổi list branch `"Ngưng tiếp nhận"→"Tạm đóng"` trong bản copy: exit **1**, đúng **2** vi phạm `status.state` (P406, P506) |
| BN-2 | **8** occurrence (7 dòng), **census 25** (23 dòng queue/wait + 1 nhánh no-queue + 1 dòng footer), không có marker thứ 9 |
| Identity | status **48/48**, sort **25/25** (5 option × 5 tập), waitTone **186/186**, search **14/14** |
| 28 tổ hợp lọc | **28/28** cell, 48 id phân biệt |
| nearest/related | 48/48 phòng, 0 rỗng, 0 trùng, 0 self, meters không giảm, related 5–6 |
| refs | 9 id, 0 trùng, 8 tham chiếu, **0 treo**; `role="group"` có nhãn **5/5** |
| keyboard vs sr-help | **12/12** nhóm phím được mô tả |
| motion | transition **6/6**, animate 0/0, smooth **1/1** guarded |
| contrast | 22 cặp opaque; **1** cặp <4.5 = icon (3.77 ≥ 3); **0 text fail** |
| hover trùng nền | **0** |
| i18n | EN=HI=**310**, enOnly/hiOnly 0/0, dup 0/0 |
| `tsc --noEmit` toàn project | **exit 0** (25.7 s) |
| `eslint` 9 file (owned + 3D + shared) | **exit 0** (56.8 s) |
| content_integrity | `FILES=41 STRING_LITERALS=7868` → **OK** (0 placeholder, 0 mojibake) |
| `.next/lock` | absent trước và sau; không build |

## 5. Harness notes

- `clinic2d_v79_parity2.mjs` (mới thay `…parity.mjs` v1): AST-extract 5 biểu thức, chạy với data thật.
  v1 (chép tay) **không** phát hiện mutation nguồn — control âm đã chứng minh, nên v1 bị bỏ.
- `clinic2d_v79_regress.mjs`: 20 gate, exit 0.
- `clinic2d_v79_deadcode.mjs`: importer/id/route evidence.
- JSON: `clinic2d_v79_parity2.json`.

## 6. Giới hạn

Static + transpiled execution. Không có browser ⇒ không có ảnh chụp, LCP/CLS/INP, a11y tree runtime,
hay kết luận thẩm mỹ. Hành vi branch (disabled/hidden) được suy từ class và dữ liệu, không từ layout thật.
