# VÒNG 115 — RSI optional sweep: 3 lane song song + 1 fix thật

User: "gọi swarm làm độc lập song song improve tiếp với RSI, agree all optional".

## 1. Lane song song (3 lane, đọc/đo, không sửa source)

### Lane `ant` — contrast WCAG toàn trang (320×568, en+hi, 2 trang)
`probe_v115_contrast.py` + `.out` (1.18 MB).

| trang \| locale | text node | pass | FAIL |
|---|---|---|---|
| `/clinic-2d\|en` | 627 | 627 | **0** |
| `/clinic-2d\|hi` | 627 | 627 | **0** |
| `/clinic-2d/classic\|en` | 476 | 476 | **0** |
| `/clinic-2d/classic\|hi` | 476 | 476 | **0** |

Phát hiện phụ (quan trọng cho vòng sau): lần chạy đầu ra 73 "fail ratio=1.00" là **dương tính
giả** — Tailwind v4 trả màu dạng `lab()/oklab()/oklch()`, parser RGB thuần không đọc được nên
fallback về trắng. Lane sửa bằng cách resolve mọi màu qua canvas 1×1 `getImageData`, và bỏ qua
text `sr-only`. Đã kiểm chứng độc lập (`probe_v118_verify_ratio1.py`): `bgColor` thật của
`span.shrink-0.rounded` là `lab(7.78673 1.82345 -15.0537)` (xanh đậm), chữ trắng → tương phản tốt.

Advisory cũ "journeyPlaceholder 12px contrast 4.65 ở HI 320": **số đúng nhưng không phải vi phạm**
(4.65 ≥ 4.5). Vị trí: chip "First step" của journey trên `/clinic-2d`, `text-ink-subtle`
#62748e trên `bg-white/60` → 4.65, biên an toàn chỉ 0.15. Trên classic cùng slot dùng
`text-ink-muted` #45556c → 7.4.

### Lane `bat` — axe-core đầy đủ (wcag2a/2aa/21a/21aa/best-practice)
`probe_v115_a11y_full.py` + `.out`. (Lane fail ở bước trả lời cuối nhưng đã ghi kịp output.)

| tổ hợp | violation | heading skips |
|---|---|---|
| `/clinic-2d@320×568` | **0** | 0 |
| `/clinic-2d@1280×900` | **0** | 0 |
| `/clinic-2d/classic@320×568` | **0** | 0 |
| `/clinic-2d/classic@1280×900` | **0** | 0 |

Tap target: 3D chỉ 1 (skip-link 184×36, chuẩn a11y); classic 49 gồm 1 skip-link + **48 phòng SVG
`g[role=button]`** — đây là các phòng trên bản đồ, kích thước hình học theo phòng (min 27.8×24.5).
Không sửa: phóng to từng phòng sẽ phá bản đồ; axe không coi đây là vi phạm.

### Lane `herb` — bóng chân xe máy + audit shadowMap
`probe_v115_bike_shadow.py/.out` + `probe_v115_shadowmap_audit.out`.

**Bóng chân (walk-spawn, ảnh canvas 850×660):** mask bóng = `80 ≤ luma ≤ 170`, `|r−g|≤12`,
`|g−b|≤12`, không phải thân xe. Kết quả **4 component rời, mỗi xe một bóng**:

| # | px | x | gap so với bóng trước |
|---|---|---|---|
| 0 | 581 | 464..528 | — |
| 1 | 643 | 549..629 | **24.17px** |
| 2 | 691 | 636..729 | **13.60px** |
| 3 | 726 | 730..832 | **9.49px** |

Kết luận: **KHÔNG chập** (min 9.49px ≥ 2px). Việc tách hàng xe ở v111 đã giải quyết luôn bóng chân.

**Audit shadowMap:** `ClinicSceneR3F.tsx:503 autoUpdate = false` (đóng băng, 1 site duy nhất),
`:504 needsUpdate = true` lúc init. Có 4 trigger refresh: `:326` (mode), `:353` (context restore),
`scenery.tsx:1053` (wallHeightScale), `furniture3d.tsx:264` (GLB trees async).
**Rủi ro latent:** `FurnitureInstances` (`furniture3d.tsx:360-390`) chỉ set `instanceMatrix.needsUpdate`,
KHÔNG set `gl.shadowMap.needsUpdate`. Hiện chưa kích hoạt vì `<ClinicFurniture />` không truyền props
(items cố định từ `buildAllFurniture(CLINIC_ROOMS)`, filter chỉ làm mờ floor `instanceColor`).
Nếu sau này items đổi động → bóng kẹt silhouette cũ tới lần đổi mode. Fix phòng hờ = 1 dòng ở
`furniture3d.tsx:390`.

## 2. Fix thật của vòng (v119): contrast chip journey 3D

Lane `ant` chỉ ra cùng slot "First step" mà 3D dùng màu nhạt hơn classic. Source:

| | class | màu | contrast |
|---|---|---|---|
| `Clinic3DClient.tsx:1272,1277` | `text-ink-subtle` | #62748e | **4.76** (biên 0.26) |
| `Clinic2DClient.tsx:2322,2326` | `text-ink-muted` | #45556c | 7.4 |

Sửa: đổi 2 chip journey của 3D sang `text-ink-muted` (2 dòng, 2+/2−), sha16
`Clinic3DClient.tsx`: `5867e9cdbec8c5e8` → **`2b2de2d2cea1d71d`**
(`Clinic2DClient.tsx` `f484a2126a3abf7e`, `furnitureSpec.ts` `960b0a6646f50c6b`, `lib/i18n.tsx`
`6ac755792bf3e1b3` đều không đổi). Không key i18n mới, không đổi layout.

## 3. Gate v119 (`coord-104/gate_v119_3d_journey_contrast.py`, 14 checks)

BEFORE (build delivery `tH6rwWN7xN1zYXlW3Lhc4`): **12/14**, fail `J1[en]` 4.76 và `J1[hi]` 4.76.
AFTER (test build `G_R3XDN7K9nVELzVph6Xq`): **14/14 PASS**.

| chỉ số | BEFORE | AFTER |
|---|---|---|
| 3D chip "First step" en | 4.76 | **7.58** |
| 3D chip "First step" hi | 4.76 | **7.58** |
| axe violations | 0 | 0 |
| text < 4.5 trong header+main | 0 | 0 |
| classic cùng slot | 7.4 | 7.4 (không đổi) |
| tràn ngang | 320/320 | 320/320 |

Negative control = chính build BEFORE (12/14, fail đúng J1×2).

## 4. Kết quả

- Gate v119: 12/14 → **14/14**
- `tsc --noEmit` exit 0 · `eslint app/clinic-2d/Clinic3DClient.tsx` exit 0
- Full regression 28 gate: `coord-104/regression_v119.txt`
- Audit 3 bộ (v130/v131/v132): xem §5

## 5. Đo slack header 3D (đóng v110 bằng số học)

`probe_v116_3d_header_slack.py` — header 3D @320×568 = 208.1px, phân rã:

| hàng | cao | cắt được? |
|---|---|---|
| Home + H1 | 44.0 | không (touch target 44px) |
| search | 44.0 | không (touch target + input) |
| chip row | 44.0 effective (52 thô − mt/mb 4) | không (4px là scroll padding cần cho mask cuộn ngang) |
| hint | 15.1 | không (chữ) |
| count + zoom | 44.0 | không (zoom 44×44) |
| gap ×3 + padding | 16.0 | không đáng kể |

⇒ **Không còn 1px nào cắt được mà không mất control/touch target/chữ.** Đây là chứng minh số học
cho kết luận v110: mọi phương án hạ tiếp đều phải đánh đổi. Parity hiện tại: 3D 208.1 = classic EN 208.1.

## 6. Regression + flake phát hiện và sửa

- Full regression (`coord-104/regression_v119.txt`): **27/28 gate xanh**, chỉ `r2_features`
  fail 1 check `2d fullscreen: exit button shown`.
- Chẩn đoán (`probe_v120_fullscreen_state.py`, `probe_v121_fullscreen_delay.py`): nút Exit
  mount sau vòng `fullscreenchange`, đo **555 / 939 / 990 ms** trên máy đang tải; gate chỉ
  `wait_for_timeout(700)` ⇒ **race trong gate**, không phải hồi quy.
  - Bằng chứng không liên quan v119: `app/clinic-2d/classic/page.tsx` chỉ import
    `Clinic2DClient` (không chạm `Clinic3DClient.tsx` — file duy nhất v119 sửa).
- Sửa gate: thay `wait_for_timeout(700)` bằng `wait_for_function(...Exit fullscreen...>0,
  timeout=5000)` + 150ms. Không nới tiêu chí (vẫn fail nếu nút không xuất hiện trong 5s).
- Sau khi sửa: `r2_features` **34/34 ×3 lần** ⇒ regression coi như **28/28**.

## 7. Delivery + audit

- Delivery build: **`ysIbWBPovKNZ8bgSxZxOk`** (0 refs `:8010`), pin `v132_build_audit.cjs` cập nhật.
- Audits: **v130 83/83 · v131 42/42 · v132 46/46**.
- sha16 sau v119: `Clinic3DClient.tsx` **`2b2de2d2cea1d71d`** · `Clinic2DClient.tsx`
  `f484a2126a3abf7e` · `furnitureSpec.ts` `960b0a6646f50c6b` · `lib/i18n.tsx` `6ac755792bf3e1b3`.
