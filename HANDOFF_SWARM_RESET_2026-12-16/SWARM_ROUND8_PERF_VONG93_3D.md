# SWARM ROUND 8 — VÒNG 93: TỐI ƯU HIỆU NĂNG 3D (DRAW CALLS 107→83)

## 1. Swarm rule cũ
- Dừng 2 worker vòng UI trước (`vole`, `dragon`, chưa sửa file) để mở lane hiệu năng.
- Spawn 2 lane hiệu năng file-separated: `perf3d-93` (`clinic3d/**`, humpback) và `perfui-93`
  (`Clinic3DClient.tsx`, guppy). Cả 2 **failed do provider** (`127.0.0.1:3001/v1/chat/completions`), không
  sửa file/report → coordinator takeover toàn bộ 2 lane theo old rule.

## 2. Thay đổi (commit `41ea274`, 3 file, i18n `6ac75579` không đổi)
| File | sha16 before → after |
|---|---|
| `app/clinic-2d/clinic3d/furniture3d.tsx` | `49f62704352b0360` → `a1ec97d0b8c94701` |
| `app/clinic-2d/clinic3d/ClinicSceneR3F.tsx` | `5d23e919b4bd1354` → `3d04d2a52952f7fe` |
| `app/clinic-2d/Clinic3DClient.tsx` | `75b85056df6100c1` → `6da8f3b9915318dd` |

- **Gộp 13 InstancedMesh màu đồ đạc thành 1 InstancedMesh duy nhất** (`setColorAt`/`instanceColor`
  + material trắng dùng chung + baked vertex AO). Cả main pass và shadow pass giảm 12+12 draw calls;
  số tam giác giữ nguyên 21066; màu đồ đạc giữ nguyên (so ảnh trước/sau).
- **`React.memo` cho `ClinicSceneR3F`** (wrap `forwardRef`) + ổn định callback truyền vào scene trong
  `Clinic3DClient` (`announce`, `selectRoom`, `handleModeChange`, `handleSceneSelect`, zoom/ready/error/
  scroll handlers) → các state phụ (toast, linkCopied...) không reconcile lại R3F scene.
- **Tách `RoomRow` memoized** cho danh sách 48 phòng: chọn phòng chỉ cập nhật 2 row thay vì reconcile
  48 row + ~17 node/row.
- Giữ nguyên: demand frameloop, keyboard, reduced-motion, dispose/listener symmetry, a11y, i18n keys.

## 3. Bằng chứng
- **Metric chính (deterministic)**: `gate_v93_scene_perf.py` (desktop 1280 + mobile 390):
  - Trước fix: draw calls **107** (budget cũ ≤200), tam giác 21066.
  - Sau fix: draw calls **83** (-24, **-22.4%**), tam giác **21066** (không đổi), 0 pageerror.
  - Before FAIL vì threshold ≤85 (107 > 85) → after **6/6 PASS EXIT 0**. Control âm = build trước fix.
  - Ảnh: `shots3d/r6_after_desk_overview.png` (trước, từ v91) vs `shots3d/v93_desk_overview.png` /
    `v93_mob_overview.png` (sau) — màu/đồ đạc/nhãn không đổi.
- **Metric tham khảo (có nhiễu CPU)**: đo CDP `ScriptDuration`/`TaskDuration` khi type search / click
  12 phòng: type median 0.1512s → 0.1463s; selection 12 click có lúc 0.3006s → 0.2844s (-5.4%) nhưng
  rerun dao động 0.28-0.44s nên KHÔNG dùng làm gate cứng; `gate_v93_shell_perf.py` chỉ còn kiểm tra
  chức năng (12 chọn phòng giữ aria-current, 0 pageerror) **4/4 PASS**.
- Regression trên test build `9Tu61wkcM7yia8sD94Xo2` (`v93_*.out`): `gate_v90` **9/9**, `gate_v91` **31/31**,
  `gate_v92_longwait_i18n` **6/6**, `gate_v92_shell` **10/10**, `verify3d` **20/20** (draw stats 83/21066),
  `gate_r2_layout` **41/41**, `gate_r2_polish` **9/9**, `gate_clinic_audit_fixes` **42/42** (tất cả EXIT 0).
- `tsc --noEmit` EXIT 0; `eslint` 3 file EXIT 0.

## 4. Build delivery + audit
- Dừng server (`stopnext.py` killed [96771], `stopback.py` killed_backend [74535]; curl F=000 B=000).
- Delivery build KHÔNG env: `BUILD_EXIT:0`, BUILD_ID **`s1v1LDc5POa7xDQuPl3Qn`**; grep `8010` trong
  `.next/static` = 0. Pin `v132_build_audit.cjs` → `v130` **83/83**, `v131` **42/42**, `v132` **46/46**
  (EXIT 0; log `v130_v93.out`, `v131_v93.out`, `v132_v93.out`).
- `.next` là delivery build `s1v1LDc5POa7xDQuPl3Qn` (gồm `41ea274`); server 3000/8010 đã dừng; cây track sạch.
- Artifact: `$USERTEST/gate_v93_scene_perf.py`, `gate_v93_shell_perf.py`, `gate_v93_scene_perf_after.out`,
  `gate_v93_shell_perf_after.out`, `v93_{gate_v90,gate_v91,gate_v92_longwait,gate_v92_shell,verify3d,layout,polish,audit}.out`,
  `build_v93_{test2,test3,delivery}.log`, `shots3d/v93_*`.
