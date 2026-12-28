# SWARM ROUND 12 — VÒNG 97: 3D DRAW CALLS 24→18, 2D RENDER PERF, FULLSCREEN A11Y

## 1. Swarm rule cũ
- Base `536a01e`, nhánh `tien-feature`; test build đầu round `vlFblb35KiLT-dHq72g9m` (web 3000 + backend 8010 DB copy).
- Spawn 3 lane file-separated: `scene2d-97` (sauropod, `Clinic2DClient.tsx`), `scene3d-97` (blowfish,
  `clinic3d/**`), `ux3d-97` (buffalo, `Clinic3DClient.tsx`). Cả 3 lane tự hoàn tất + báo cáo; coordinator
  rebuild test, chạy gate/negctl/regression, delivery, commit/push, docs.

## 2. Thay đổi (commit `6058caa`, 4 file, i18n `6ac75579` không đổi)
- `Clinic2DClient.tsx` `c7f513fd2f89fd94` → `bc431c4fb113f59d` (worker báo `82054e1ec1ee5c09`; coordinator
  chỉ bỏ 1 dòng whitespace thừa để `git diff --check` sạch trước commit):
  - `memo(RoomFurniture)` + hoist static map backdrop (~470 node) thành module `MAP_BACKDROP` → search
    typing sync avg **44.35 → 19.92 ms/key** (max 154.8 → 92.7 ms), 48 room group/2327 furniture node không
    reconcile lại mỗi lần chọn/gõ.
  - Guard key `0` khi focus room (chỉ reset view khi SVG itself focused; `Home` vẫn không reset trong room).
  - Footer OPD link `/opds` min-h 44px (27.5 → 44).
  - A/B route pill bỏ `truncate`, wrap `whitespace-normal break-words` (tên phòng dài không bị cắt; pill
    28 → 45px ở 320/390, không tràn ngang, không đè legend).
- `Clinic3DClient.tsx` `13ef2c5fa966d093` → `49a1c3fb2b70807e`:
  - Fullscreen ≤639px compact (legend 1 hàng scroll + ẩn title, picker label/hint sr-only, select co lại):
    canvas 320×568 **108 → 367px (19% → 65%)**, 568×320 **3 → 219px (1% → 68%)**, 390×844 **471 → 693px (56% → 82%)**.
  - Thêm sr-only `role=status` announce `Link copied`.
  - Bỏ duplicate live region: `SceneLoading` `aria-hidden` (loading chỉ còn 1 status), bỏ `aria-live`
    trên sort/empty status (zero-result chỉ còn 1 live region).
- `clinic3d/scenery.tsx` `a0d71a92c4882911` → `1678d5c9544ca6e8`:
  - Ground: outdoor+corridor+48 thresholds 5 mesh → 1 vertex-colored mesh (`mergeColoredBoxes`).
  - Pick proxy `visible={false}` (Raycaster r186 không test visible; still raycast, −1 main call).
  - Walk label scale cap 15% viewport width (area signs 26%, ẩn <0.5m/0.8m); overview trả factor 1 → pixel
    overview không đổi; walk label card max **7.74% → 1.53%** viewport (ảnh P704 đọc rõ).
- `clinic3d/furniture3d.tsx` `95eb001a4b7b2f65` → `f908c3e0152bc047`:
  - GLB tree 2 primitive cùng PBR → bake part matrix + vertex color, merge 1 InstancedMesh (−1 main, −1 shadow);
    có fallback nhiều mesh nếu GLB khác tham số/texture; dispose merged geometry/material bằng `disposeOnce`.
- Kết quả đo: overview **24 → 18 draw calls**, walk **20 → 14**, shadow pass **5 → 4**, triangles 12234 → 11658
  (pick proxy 48×12 tris không còn vẽ), 12174 → 11598; `orbit`/`walk movement` shadow draws vẫn 0.

## 3. Gates + control âm (test build `bZsdYG9czERCGXgnwclj7`)
- `scene2d-97/gate_v97_live.py`: BEFORE 14 FAIL/29 (perf avg 44.35ms, pill clipped 480>262/332/368, footer
  27.5px, `0` reset view trong room) → AFTER **29/29 PASS**; `gate_v97_source.py` 15/15;
  mutation source `mut_v97.tsx` **4 FAIL/15** exit1; runtime DOM control PASS (pill clipped false, footer 44).
- `scene3d-97/gate_v97_scene3d.py`: BEFORE 5 FAIL/16 → AFTER **16/16 PASS** (overview 18/11658, walk 14/11598,
  entry shadow 4, pick canvas P101 PASS, label 1.53% ≤4.5, mobile 18/14, no errors).
  Negative control `negctl_v97_oldcounts.py` (shim poll host ghi đè dataset về 24/20) → **exit 1, 2/2 FAIL**.
- `ux3d-97/gate_v97_ux3d.py`: BEFORE 6 FAIL/18 → AFTER **18/18 PASS**; `--sim` 18/18; `--sim-neg` 3 FAIL/18.
- Regression: `gate_v96_2d` 67/67, `gate_v96_scene3d` 18/18 (nâng ngưỡng shadow `5<=` → `4<=` vì tree merge
  shadow 2→1, có ghi trong report lane), `gate_v96_ux3d` 23/23, `gate_v96_meta_social` 2/2, `gate_v95` 44/44,
  v90 9/9, v91 31/31, v92 6/6 + 10/10, v93 scene 6/6, v93 shell 4/4, verify3d 20/20, layout 41/41,
  text2d 8/8, polish 9/9, audit 42/42, r2features 34/34; tsc 0, eslint 0 (worker logs).
- Delivery build KHÔNG env **`1a4sUnL0tV3UWZTgdJ6iO`** (rebuild từ source đã commit; `.next/static` +
  `.next/server` grep `127.0.0.1:8010` = 0), pin `v132`: `v130` **83/83**, `v131` **42/42**, `v132` **46/46**.
  `.next` là delivery này; server 3000/8010 đã dừng; cây track sạch.
- Lưu ý: test build `bZsd...` được build trước khi coordinator xóa 1 dòng whitespace JSX (không đổi runtime);
  delivery `1a4s...` build từ HEAD `6058caa`.

## 4. Việc còn lại / rủi ro
- Perf search typing 19.92ms sát ngưỡng 20ms; nếu cần margin tiếp theo: memo thêm room rows/list rows.
- `lib/i18n.tsx` ngoài ownership: probe 2D ghi nhận thỉnh thoảng `main/html` ra `en` dù `localStorage='hi'`
  ngay sau load (stored vẫn hi); chưa sửa, cần theo dõi vòng sau.
- Shadow map 3D tĩnh: nếu thêm mesh castShadow động phải set `needsUpdate`; label scale walk có thể nâng
  0.30 → 0.34 (18%) nếu mobile thấy nhỏ, khi đó cập nhật ngưỡng gate tương ứng.
