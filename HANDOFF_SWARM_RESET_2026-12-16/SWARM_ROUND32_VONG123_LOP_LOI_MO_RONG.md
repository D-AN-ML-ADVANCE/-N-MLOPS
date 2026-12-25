# SWARM ROUND 32 — VÒNG 123: quét mở rộng 2 lớp lỗi vừa vá (focus indicator + CLS `isCompact`) — 0 bug mới, không sửa gì

Ngày: 2026-12-25 · nhánh `tien-feature` · backend FROZEN · **không sửa file nào** · HEAD = `8d01194`.

## 0. Vì sao có vòng này

V122 vá `focus:outline-none` làm mất focus ring ở svg bản đồ 2D; V121 vá CLS do `isCompact`
bật sau hydration ở trang 3D. Hai lớp lỗi này (cùng một mẫu code) rất có thể còn chỗ khác.
Vòng này chỉ **đo** để biết còn hay không — không sửa gì nếu không có bug thật.

## 1. Lớp 1 — `focus:outline-none` làm mất focus ring

Script `coord-104/audit_focus_indicator.out` (quét `frontend/app` + `frontend/components`, file
`.ts`/`.tsx`): tìm mọi dòng có `focus:outline-none` mà **không** kèm
`focus:ring` / `focus-visible:ring` / `focus-visible:outline*`.

| phạm vi | số dòng `focus:outline-none` | thiếu indicator |
|---|---|---|
| `app/clinic-2d` (2 trang đang test) | **69** | **0** (100% có `focus-visible:ring` hoặc `focus:ring` hoặc `focus-visible:outline-solid`) |
| toàn `app` + `components` | **84** | **11** |

11 dòng ngoài clinic-2d, phân loại:
- **10** dùng `focus:border-blue-500` (`app/admin/RoomShifts.tsx:218`,
  `app/doctor/room/page.tsx:322`, `app/journey/page.tsx:180`, `app/reception/page.tsx:427/444/456/479/491/527`,
  `app/reception/twin/page.tsx:220`) — đổi **màu viền** khi focus là indicator hợp lệ, không
  phải "mất ring" (chúng cố ý bỏ outline để thay bằng viền xanh).
- **1** là `app/reception/page.tsx:373` — banner `role={banner.kind === "error" ? "alert" : "status"}`
  với `tabIndex={-1}`: được focus **bằng script** khi có thông báo, **không nằm trong tab order**
  ⇒ không cần focus ring.

Kết luận: **0 element tabbable nào trong repo thiếu focus indicator**.

## 2. Lớp 2 — CLS do `isCompact` bật sau hydration (bug v121 ở 3D)

`Clinic2DClient.tsx` vẫn còn `isCompact` (`:1309` state, `:1426` effect `matchMedia`) và 2 chỗ
dùng (`:1907` `pr-12` vs `pr-[104px]`, `:1924` `hidden` vs `flex`). Đo bằng
`coord-104/probe_v123_cls_2d.py` (PerformanceObserver `layout-shift`, `hadRecentInput` lọc,
3000ms từ `domcontentloaded`) trên delivery `myQJ6dkS97sUGjqsNs8vr`:

| trang | viewport | CLS | entries |
|---|---|---|---|
| `/clinic-2d/classic` | 320×568 | **0** | 0 |
| `/clinic-2d/classic` | 1280×900 | 0.0001 | 1 (chip row x 884→876 = 6px) |
| `/clinic-2d` | 320×568 | **0** | 0 |
| `/clinic-2d` | 1280×900 | 0.0001 | 1 (y hệt) |

0 pageerror cả 4 tổ hợp.

**Vì sao 2D không bị mà 3D bị (v121 CLS 0.1353):** ở 2D `isCompact` chỉ đổi padding input và
ẩn/hiện nút clear-filters — **không đổi geometry ở 320px** nên không có gì để shift. Ở 3D nó
đổi cả nav (142→62px) và CTA (193→54px) ⇒ grid dịch 80px.

⇒ **Không sửa**: không có bug, sửa chỉ thêm rủi ro.

## 3. Trạng thái sau vòng

Không có commit code mới (chỉ docs `§88` + file này). Cây sạch, HEAD = `8d01194` =
`origin/tien-feature`, delivery `myQJ6dkS97sUGjqsNs8vr` (pin v132 khớp, audits 83/83 · 42/42 ·
46/46 từ v122), ports 3000/8010 = `000`, llama-cpp healthy.

## 4. Việc còn mở (không đổi)

1. **v114**: rút gọn chuỗi HI `clinic.hintTouchShort` hay nới `gate_v99_live.py` — chờ user.
2. **10 chuỗi VI hardcode** trong SVG bản đồ 2D (`Clinic2DClient.tsx:944-976`) — cần thêm key
   i18n, chờ user cho phép.
