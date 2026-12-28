# SWARM ROUND 9 — VÒNG 94: TỐI ƯU SCENE 3D (DRAW CALLS 83→29, -65%)

## 1. Swarm rule cũ
- Test env dựng lại: test build `1vZkbFgEsTmAs1usE6W8-` (web 3000 + backend 8010).
- Spawn `scene3d-94` (kangaroo) + `ux3d-94` (hedgehog).
- `hedgehog` treo 28 phút không edit/artifact → coordinator dừng và takeover lane shell: chạy `gate_r2_features.py`
  34/34 + v90–v93/layout/polish/audit xanh, không xác nhận lỗi shell mới nên **không sửa** `Clinic3DClient.tsx`.
- `kangaroo` sửa `furniture3d.tsx` + `scenery.tsx`, dừng ở 51 phút sau khi hoàn tất code (chưa kịp báo cáo);
  coordinator takeover kiểm chứng: tsc/eslint, rebuild test, gate/control âm, pixel diff, delivery.

## 2. Thay đổi (commit `0e42f4e`, 2 file, i18n `6ac75579` không đổi)
| File | sha16 before → after |
|---|---|
| `app/clinic-2d/clinic3d/furniture3d.tsx` | `a1ec97d0b8c94701` → `bca10cb68d6a4fb9` |
| `app/clinic-2d/clinic3d/scenery.tsx` | `5ad2d9f339db9b12` → `b3aaf4357b1916cb` |

- **Cây GLB instanced** (`furniture3d.tsx`): 8 cây × 2 primitive × 2 pass (clone `gltf.scene` từng cây) → 1
  `InstancedMesh`/primitive (matrix `itemGroup * itemChild * part.matrix`, raycast off, geometry/material dùng
  chung từ gltf cache, chỉ dispose instance buffer).
- **Gộp toàn bộ walls 6 category → 1 mesh** (shade bake từng category trước rồi merge; giảm 5 call main + 5 call shadow).
- **5 area-label sprites → 1 atlas billboard** 512×480 (1 draw call, 1 texture).
- **A/B markers**: 2 sprite texture → 1 atlas billboard 256×128; 2 base + 2 pole mesh → 2 `InstancedMesh`
  dùng `instanceColor` (tổng 3 draw call thay vì 6).
- **Selection**: 2 `lineSegments` (volume + floor) → 1 geometry gộp có vertexColors.
- Thêm helper dùng chung `createBillboardAtlasMaterial`, `buildBillboardAtlas`; dispose/listener symmetry giữ nguyên.

## 3. Bằng chứng (test build `F3hgLU-gM6dwLwqPBKSnR`)
- **Draw calls** (desktop + mobile, đo qua `data-draw-calls`):
  | Trạng thái | v93 | v94 | Δ |
  |---|---|---|---|
  | overview route on | 83 | **29** | **-54 (-65.1%)** |
  | overview route off | 78 | **27** | -51 |
  | walk desktop | 52 | **23** | -29 |
  | walk mobile 390/320 | 52 | **25** | -27 |
  So với đầu chuỗi tối ưu (v92: 107 call) → **107 → 29 (-72.9%)**.
- **Triangles**: overview 21066 không đổi; route off 20564 không đổi; walk 19418 → 20504 (+5.6%, do walls gộp
  thành 1 mesh không còn cull theo category; vẫn << budget 90000); mobile walk 19676 → 21006.
- **Visual parity** (`pixdiff.py` baseline `scene3d-94/base_*.png` vs `scene3d-94/after/base_*.png`):
  desk overview diff 0.191% (meanDelta 0.101), route-off 0.171%, walk **0.000%**; m390 overview 0.054%,
  walk 0.000%; m320 overview 0.015%, walk 0.000% — chỉ lệch AA dưới pixel; đã xem ảnh sau.
- `gate_v93_scene_perf.py`: 6/6 PASS EXIT 0 (threshold cũ ≤85; giờ 29). `verify3d.py`: **20/20**.
- Regression (`v94_*.out`): `gate_v90` 9/9, `gate_v91` 31/31, `gate_v92_longwait_i18n` 6/6,
  `gate_v92_shell` 10/10, `gate_v93_shell_perf` 4/4, `gate_r2_layout` 41/41, `gate_r2_polish` 9/9,
  `gate_clinic_audit_fixes` 42/42; `gate_r2_features` 34/34 (lần đầu flake 2D fullscreen, rerun 34/34).
- `tsc --noEmit` EXIT 0; `eslint` 2 file EXIT 0.
- Ảnh: `scene3d-94/base_*` (trước) và `scene3d-94/after/base_*` (sau).

## 4. Build delivery + audit
- Dừng server (`stopnext.py` killed [22849], `stopback.py` killed_backend [3713]; curl F=000 B=000).
- Delivery build KHÔNG env: `BUILD_EXIT:0`, BUILD_ID **`q9oDdXJG7aQpWhpGuhyNN`**; grep `8010` trong
  `.next/static` = 0. Pin `v132_build_audit.cjs` → `v130` **83/83**, `v131` **42/42**, `v132` **46/46**.
- `.next` là delivery build `q9oDdXJG7aQpWhpGuhyNN` (gồm `0e42f4e`); server 3000/8010 đã dừng; cây track sạch.
- Artifact: `$USERTEST/gate_v93_scene_perf.py`, `v94_*.out`, `build_v94_{test,test2,delivery}.log`,
  `$JCODE_SCRATCH_DIR/scene3d-94/{base_*,after/*,pixdiff.py,baseline_stats.out,after_stats.out}`.
