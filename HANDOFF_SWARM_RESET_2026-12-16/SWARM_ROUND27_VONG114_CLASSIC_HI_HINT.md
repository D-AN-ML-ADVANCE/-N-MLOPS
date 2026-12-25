# VÒNG 114 — classic HI 223.3px vs 3D HI 208.1px: ĐO, SỬA, RỒI **REVERT** (2 gate xung đột)

## 1. Vấn đề đo được (sau v113)

v113 đưa classic EN về parity với 3D (208.1px). Nhưng ở locale **HI**, classic vẫn
**223.3px** so với 3D **208.1px** — chênh 15.2px.

Phân rã (`coord-104/probe_v120_hi_rows.py`, 320×568, HI):

| hàng | classic HI | 3D HI |
|---|---|---|
| home link | 44.0 | 44.0 |
| title block | 35.1 | 35.1 |
| search | 44.0 | 44.0 |
| chip row | 52.0 | 52.0 |
| **hint** | **30.3** | **15.1** |
| count + zoom | 44.0 | 44.0 |

Nguyên nhân (`probe_v121_hint_text.py`): cùng chuỗi `clinic.hintTouchShort` (HI 55 ký tự),
cùng font 11px/15.125px, nhưng span hint của 3D có `truncate` còn classic **không** →
HI gấp thành 2 dòng (+15.2px). EN chỉ 34 ký tự (193px/296px) nên vừa 1 dòng ⇒ EN không đổi.

## 2. Thay đổi đã thử

`Clinic2DClient.tsx` thêm `truncate` cho span hint mobile (sha16 `e3bd6dbc5cd3e0f1`).
- Gate v114 (`coord-104/gate_v114_classic_hint_truncate.py`): **BEFORE 19/21 → AFTER 21/21**
  - classic HI 223.3 → **208.1**, hint 30.3 → 15.1, ws nowrap; full text vẫn trong DOM
  - 3D HI vẫn 208.1, sm 225 = 225

## 3. Vì sao REVERT

Full regression phát hiện gate cũ **`v99_2d`** (scene2d-99, hợp đồng 2D) FAIL:

```
FAIL [hi 320] mobile touch hint not clipped :: {'sw': 333, 'cw': 296, 'sh': 15, 'ch': 15, 'h': 15.1}
```

Gate này khẳng định hint mobile của trang **2D** không được bị cắt (`scrollWidth <= clientWidth`).
`truncate` cắt 5/55 ký tự HI ⇒ vi phạm hợp đồng đó. Hai gate xung đột:

| gate | yêu cầu | hệ quả |
|---|---|---|
| `coord-104/gate_v109_3d_header_spacing.py` | header 3D @320 ≤ **212px** | 3D HI buộc phải cắt hint (hoặc chữ ngắn hơn) |
| `scene2d-99/gate_v99_live.py` | hint 2D mobile **không được cắt** | 2D HI buộc phải 2 dòng ⇒ header 223.3px |

Đo phương án thay thế (`probe_v123_hint_fit.py`, box 296px, HI 55 ký tự):

| biến thể | width | vừa? |
|---|---|---|
| semibold 11px, letter-spacing 0 (hiện tại) | 316.2 | không |
| semibold 11px, tracking −0.275px | 305.8 | không |
| semibold 11px, tracking −0.55px | 295.3 | vừa (margin 0.7px — mong manh, hại dấu Devanagari) |
| semibold 10.5px | 291.6 | vừa nhưng phá ngưỡng ≥11px |
| semibold 10px | 279.0 | vừa nhưng 10px vi phạm ngưỡng chữ tối thiểu |

⇒ Không có cách vừa 1 dòng, vừa ≥11px, vừa không cắt, vừa đủ margin. **Revert** về v113
(`Clinic2DClient.tsx` sha16 `f484a2126a3abf7e`, cây sạch), tức chấp nhận classic HI 223.3px
(2 dòng, không cắt chữ) hơn là cắt chữ để đối parity.

## 4. Hướng còn lại (cần quyết định, không tự làm)

Chênh 15.2px HI chỉ có thể bỏ bằng một trong hai thứ bị đóng băng:
- **Sửa chuỗi HI** `clinic.hintTouchShort` ngắn hơn ~5 ký tự (i18n đang đóng băng — cần
  người dùng duyệt), hoặc
- **Nới hợp đồng `v99_2d`**: cho phép hint 2D mobile cắt ellipsis như 3D (cần người dùng duyệt
  vì đó là nới tiêu chí a11y "không cắt chữ").

## 5. Trạng thái

- Code = v113 (không đổi gì so với commit `3051f46`/`0a0976c`), cây sạch.
- Gate v114 hữu ích như tài liệu đo: nếu sau này chuỗi HI được rút ngắn, chạy lại gate này
  để xác nhận parity HI đạt mà không cắt chữ.
