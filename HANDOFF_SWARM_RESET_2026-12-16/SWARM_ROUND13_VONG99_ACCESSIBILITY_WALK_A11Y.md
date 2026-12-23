# SWARM ROUND 13 — VÒNG 99: A11Y/OVERLAP 2D + WALK VISUAL 3D + TOUCH/SHORT VIEWPORT SHELL

## 1. Swarm rule cũ
- Base `92799e5` (docs snapshot), nhánh `tien-feature`; test build đầu round `ruCw1keKXB8AQm6rDzAsy`
  (web 3000 + backend 8010 DB copy); verify build `389OwQ61E0yYO-S97VGis`.
- Lane file-separated: `scene2d-99` (otter, `Clinic2DClient.tsx`), `scene3d-99` (panda, `clinic3d/**`),
  `ux3d-99` (peacock, `Clinic3DClient.tsx`). Cả 3 lane hoàn tất + báo cáo; coordinator rebuild, chạy
  gate/negctl/regression, delivery, commit/push, docs.

## 2. Thay đổi (commit `a970a6a`, 4 file, i18n `6ac75579` không đổi)
- `Clinic2DClient.tsx` `bc431c4fb113f59d` → `f717c7e6d084d35a`:
  - Chip filter active count badge `bg-white/20 text-white` (3.7:1) → `bg-white text-emerald-900` (9.72:1).
  - Result-count pill mobile wrap (`sm:` giữ truncate; filter summary `sr-only sm:not-sr-only` + title);
    320/390 hết cắt (`sw=cw`, pill h 38-41 ≤44).
  - Selected-room status line bỏ `truncate`, wrap `leading-snug` (EN `329/214` → `214/214`; HI `416/214` → `214/214`).
  - Mobile touch hint HI 320 bỏ `truncate` (333/296 → 296/296).
- `Clinic3DClient.tsx` `49a1c3fb2b70807e` → `538861e1356b1556`:
  - Search clear-filters X thêm `-translate-y-1/2` (center y 56→34, hết spill 22px).
  - Ẩn native WebKit search cancel X (`::-webkit-search-cancel-button/-decoration`) vì đã có custom 44px clear.
  - Short viewport `@media (max-height:560px)` header `relative !important`: 667×375/844×390/640×450
    overlap 315/340/315px → 0; desktop 1280×900 vẫn sticky.
  - Touch walk pads forward/back + joystick thêm `onLostPointerCapture` reset (hết kẹt di chuyển khi mất capture).
- `clinic3d/furnitureSpec.ts` `bace56b27c2e85f8` → `6344b5ccbae7a69a`:
  - Ô tô bãi Nam + xe máy đổi rot 0, khoảng cách > chiều dài (44px/20px) → 4 khối rời thay vì dải tối
    chồng nhau (walk spawn dark slab 9.94% → 2.69%, bbox 397→156px).
- `clinic3d/scenery.tsx` `1678d5c9544ca6e8` → `f64c796bdee3c303`:
  - Walk label pixel floor từ `clientWidth` (narrow390 card 50→92 CSS px; desktop 850 giữ 120px).
  - Area signs floor 110 CSS px; marker A/B walk cap 15% + floor 72px + ẩn <0.45m (80.6% → 7.8% width).
  - Không đổi draw calls/tris (overview 18/11658, walk 14/11598), overview pixels không đổi.

## 3. Gates + control âm (verify build `389OwQ61E0yYO-S97VGis`)
- `scene2d-99/gate_v99_live.py`: BEFORE 20 FAIL/55 → **55/55 PASS**; `gate_v99_source.py` 17/17;
  mutation source `mut_v99.tsx` **7 FAIL/17** exit1; runtime DOM control sensitive PASS (badge 3.7→9.72,
  pill/status/hint clipped → unclipped).
- `scene3d-99/gate_v99_scene3d.py`: BEFORE 3 FAIL/15 → **15/15 PASS** (slab 2.69%/w156; marker 7.8%;
  narrow390 label 92px; desktop 120px; overview 18/11658, walk 14/11598; shadow orbit 0).
  Negative control `negctl_v99_overlay.py`: **EXIT 1, 3/3 FAIL** (slab 0.1126, marker 0.64, label 50px).
- `ux3d-99/gate_v99_ux3d.py`: BEFORE 10 FAIL/18 → **18/18 PASS**; `--sim` 18/18; `--sim-neg` 10 FAIL/18.
- Regression: v97 2d 29/29, 3d 16/16, ux 18/18; v96 meta 2/2, 2d 67/67, 3d 18/18, ux 23/23;
  v95 44/44; v90 9/9; v91 31/31; v92 6/6 + 10/10; v93 scene 6/6, shell 4/4; verify3d 20/20;
  layout 41/41; text2d 8/8; polish 9/9; audit 42/42; r2features 34/34; tsc 0, eslint 0 (worker logs).
- Delivery build KHÔNG env **`ZDA2gbUAqignjcq6aFioL`** (grep 8010 static/server = 0), pin v132:
  `v130` **83/83**, `v131` **42/42**, `v132` **46/46**. `.next` là delivery này; server 3000/8010 đã dừng.

## 4. Việc còn lại / rủi ro
- 320×568 non-fullscreen vẫn header 316px + journey card trước map (map dưới fold, tradeoff cũ).
- 2D overview SVG text phòng ~2-3px ở 320 (overview + zoom; design).
- 3D spawn còn bench_stone mặt tây tối ở góc phải dưới; bóng chân 2 xe cuối chập silhouette nhẹ từ góc spawn.
- Shadow map 3D tĩnh: thêm mesh castShadow động phải set `needsUpdate`.
