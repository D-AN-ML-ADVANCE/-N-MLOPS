# SWARM ROUND 33 — VÒNG 124: 2D header sticky che bản đồ ở text 200% (WCAG 1.4.4) → fixed

Ngày: 2026-12-27 · nhánh `tien-feature` · backend FROZEN · RSI swarm 4 lane đo · HEAD trước vòng `a1a6881`.

## 0. Vì sao có vòng này

RSI (repeated systematic inspection) tiếp vòng: 4 lane đo-read-only góc **chưa từng đo**
(v121–v123 chưa đụng): text zoom/reflow (WCAG 1.4.4 + 1.4.10), state/URL/back, trạng thái
lỗi-rỗng-offline, và tràn chữ ở viewport nhỏ + zoom controls.

## 1. Lane và kết quả

| lane | script | kết luận |
|---|---|---|
| text zoom 200% + reflow | `coord-104/probe_v124_text_zoom.py/.out` | **1 nghi vấn: 2D header sticky 395.3/410.4px ở 320×568 text 200%** |
| overflow 280/320×480 + zoom controls | `coord-104/probe_v124_overflow_extremes.py/.out` | 0 lỗi; 2 trang zoom in 3 / out 5 clamp đúng (aria-disabled ở min); 320×480 & 280 không tràn ngang (scrollW == clientW) |
| error / empty / offline | `coord-104/probe_v124_error_empty.py/.out` | **0 API** (dữ liệu tĩnh trong bundle) ⇒ không có nhánh "API im lặng"; empty state có thông báo + nút "View all rooms"; 0 pageerror; 3D vẫn đổi hình đúng khi 0 kết quả |
| state / URL / back | `coord-104/probe_v124_state_url.py/.out` + `probe_v124_room_deeplink.py` + `probe_v124_room_with_filter.py` + `probe_v124_back_from_home.py` | **đo xong** sau khi lane chết: URL chỉ mang `?room=`, filter không vào URL; reload giữ phòng nhưng mất filter; Back rời trang ⇒ ghi nhận, không sửa (xem §6b) |

Lưu ý ngoài phạm vi: chip row `426px` ở 320 là `overflow-x-auto` (cuộn ngang có chủ đích + mask
mờ), 33/75 element "tràn" trong báo cáo lane là con của khung cuộn đó — **không phải bug**.

## 2. Finding thật — 2D header sticky che toàn bộ bản đồ ở text 200%

Đo trực tiếp (`coord-104/probe_v124_sticky_h1.py/.out`, viewport 320×568, `documentElement.style.fontSize='200%'`):

| trang | header | position | headerH | % viewport | map sau khi cuộn tới |
|---|---|---|---|---|---|
| `/clinic-2d` (3D) | `relative ... sm:sticky` | relative | 395.3 | 69.6% | visible **320/320** |
| `/clinic-2d/classic` (2D) | `sticky top-0` | **sticky** | 395.3 (en) / 410.4 (hi) | **69.6% / 72.2%** | visible **0/240** (mapTop 8.3 < hdrBottom 395.3) |

Nguyên nhân: trang 2D là trang **duy nhất** còn sticky dưới `sm`. 3D đã `relative` ở `<sm` từ v99/v107
và có rule `@media (max-height: 560px) { main > header { position: relative } }` cho rotated/zoom —
nhưng text 200% ở 320×568 vẫn `vh = 568 > 560` nên rule đó **không bắt**, và 2D thì không có class
`sm:sticky`.

## 3. Fix — 1 dòng class, đối xứng với 3D

`frontend/app/clinic-2d/Clinic2DClient.tsx:1879` (sha16 `ebd42111a5d92891` → **`8230ae310ac719de`**):

```
- <header ref={headerRef} className="sticky top-0 z-40 border-b ... backdrop-blur">
+ <header ref={headerRef} className="relative z-40 border-b ... backdrop-blur sm:sticky sm:top-0">
```

Effect `scrollPaddingTop` (v102, `:1326`) đọc **computed position** nên tự đúng cho cả 2 trạng thái
(không sticky ⇒ padding 8px). Không xoá, không thêm key i18n, không đụng `lib/i18n.tsx`.

## 4. Gate `coord-104/gate_v124_2d_sticky_occlusion.py` (12 check)

S1 header **không sticky < 640px** (en+hi, text 200%) · S2 desktop 1280 vẫn **sticky** · S3 map
visible ≥ 95% sau khi cuộn tới (en+hi) · S4 scroll 0 header **không chồng** map (en+hi) · S5 không
tràn ngang, 0 pageerror · S6 **negative control**: tiêm `position:sticky` bằng DOM trên build đã sửa
phải tái hiện số BEFORE.

- **BEFORE** (test build `or-Qzjz36KY56UaX_HcVh`): **6 FAIL / 12** — sticky, visible 0/240 (en, hi),
  S4 fail cả 2, còn lại pass (desktop sticky, 3D pass).
- **AFTER** (test build `fpe5A0DrN4BPfvr8KNFv6`): **12/12** — position `relative`, visible **240/240**
  (ratio 1.0, hdrBottom −24.8), mapTop 428.3 ≥ headerH 395.3, desktop vẫn `sticky` 225px,
  NC ép sticky → `visible 0 / mapH 240` ⇒ phép đo bám đúng CSS rule.
- Sửa 1 assertion giữa đường (trung thực): bản đầu tôi viết "header ≤ 60% viewport" — ở text 200%
  header 395px là hệ quả của font ×2, không phải lỗi sửa được ⇒ đổi thành "header không chồng map ở
  scroll 0". BEFORE vẫn fail cả 2 assertion với cùng 6/12 (bản cuối đo lại BEFORE gián tiếp qua NC).

tsc 0, eslint 0 (`coord-104/tsc_v124.out`, `eslint_v124.out`).

## 5. Regression + delivery + audit

- Regression **28/28 xanh ngay lần đầu** (`coord-104/regression_v124.out`, 1695s, RAM trống ~1.2GB;
  `audit_batch` 97/97, `r2_layout` 41/41, `v96_2d` 67/67).
- Delivery build (không env API) **`depRyDAaSwAm_B9Jg2epC`**, 0 ref `:8010`; pin `v132` cập nhật.
- Audits: **83/83 · 42/42 · 46/46** (`audit_v124_v130.out`, `v131`, `v132`).
- Cùng vòng: delivery build đã ghi đè test build nên `.next` = delivery.

## 6. Còn mở

- 2 quyết định cũ vẫn chờ user: (a) v114 HI `hintTouchShort` vs nới `gate_v99_live.py`; (b) 10 chuỗi
  VI hardcode trong SVG 2D (cần thêm key i18n).

## 6b. Lane state / URL / back — đo bù sau khi lane chết (4 script, 0 pageerror)

`probe_v124_state_url.out` (3 tổ hợp: `/clinic-2d` 1280×900, `/clinic-2d/classic` 320×568 + 1280×900):

| bước | URL | ghi chú |
|---|---|---|
| baseline → search "pharm" | **không đổi** (`/clinic-2d`) | count 48 → 1 |
| chip zone | **không đổi** | chip chọn "Cánh Tây 0" (vì search còn) |
| Walk mode | **không đổi** | mode chỉ trong state React |
| chọn phòng P101/P104 | **`?room=p101`** (`?room=p104`) | `history.length` không tăng (2) ⇒ dùng `replaceState` |
| Back (mở tab trực tiếp) | `about:blank` | không có entry riêng để lùi |
| Back (đi từ `/`) | về `/` | mất toàn bộ filter + phòng vừa chọn |
| Forward | `?room=p101` | khôi phục đúng phòng |
| reload | giữ `?room=`, **mất search/chip** | count về 48 |

`probe_v124_room_with_filter.out`: đang search "pharm" (count 1) → chọn P405 ⇒ `?room=p405` +
search "pharm" vẫn giữ; **reload** ⇒ URL giữ `?room=p405`, title đúng "Nhà thuốc bệnh viện",
nhưng `search=''` và count về `48`.

`probe_v124_room_deeplink.out` (12 lượt: 2 trang × room `p101`/`p999`/`zzz` × 1280/320): `?room=p101`
khôi phục "Nội tổng quát" cả 2 trang, 2 viewport, kể cả sau reload; id sai (`p999`, `zzz`) fallback
về "Sảnh chính & Cổng vào" không lỗi — **0 pageerror trong 12 lượt**.

⇒ Kết luận trung thực: **không phải bug vỡ** (deep-link `?room=` hoạt động đúng, thứ duy nhất vào
URL là phòng). Đây là **khoảng trống UX**: search/chip không shareable, reload mất filter, Back rời
khỏi trang thay vì gỡ filter từng bước. Muốn khác đi phải thêm `?q=`/`?zone=` + `pushState` (thay
đổi hành vi điều hướng, nhiều gate a11y/history liên quan) ⇒ **cần user quyết định**, không tự sửa.
- Ghi chú phép đo: khi search còn 1 kết quả, nút đầu trong `#clinic-room-list` là nút **"View all"**
  (empty-state) chứ không phải phòng — probe đã lọc bỏ nút này trước khi click.
