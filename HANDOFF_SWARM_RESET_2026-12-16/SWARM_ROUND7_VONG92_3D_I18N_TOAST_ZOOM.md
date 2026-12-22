# SWARM ROUND 7 — VÒNG 92: 3D LONG-WAIT I18N + TOAST AUTO-HIDE + ZOOM DISABLED

## 1. Swarm rule cũ
- Spawn 2 lane file-separated: `scene3d-92` (`clinic3d/**`) → session_poodle, `ux3d-92` (`Clinic3DClient.tsx`)
  → session_hare, với prompt old-rule (ownership, cấm build/dev/commit/server, bằng chứng trước/sau + control âm).
- Cả 2 worker **failed, no report captured** (poodle fail ngay; hare fail sau vài phút, scratch rỗng) → coordinator
  takeover toàn bộ 2 lane theo old rule. Không worker nào sửa file.

## 2. Phát hiện (trên test build `ICEVGv8XFmHOkEVo7tSrI`, trước fix)
- **3D long-wait badge hardcoded tiếng Việt**: `scenery.tsx` vẽ `fillText("Chờ lâu")` trong texture nhãn 3D,
  trong khi 2D dùng `t("clinic.longWait")` ("Long wait" / "लंबी प्रतीक्षा"). Ở EN/HI atlas 3D vẫn vẽ "Chờ lâu".
- **Toast trạng thái `#clinic3d-live` tồn tại vĩnh viễn**: sau khi đổi mode/select, `announce()` set state nhưng
  không có timeout clear; đo ở 1s/3s/6s+ vẫn opacity 1 (rộng 690px) phủ lên canvas.
- **Nút zoom trong walk mode không có disabled visual**: `aria-disabled="true"` + click no-op nhưng computed
  opacity vẫn 1, cursor default → trông như bật.

## 3. Sửa (commit `88fad03`, 4 file, i18n `6ac75579` không đổi)
| File | sha16 before → after |
|---|---|
| `app/clinic-2d/clinic3d/scenery.tsx` | `7509d268360aeebd` → `5ad2d9f339db9b12` |
| `app/clinic-2d/clinic3d/ClinicSceneR3F.tsx` | `832f405b0879a5f0` → `5d23e919b4bd1354` |
| `app/clinic-2d/clinic3d/ClinicScene.tsx` | `478c1f07170ff488` → `e81329f852c1efc2` |
| `app/clinic-2d/Clinic3DClient.tsx` | `18897c2a6424b072` → `75b85056df6100c1` |

- Thêm prop `longWaitLabel: string` (ClinicScene → ClinicSceneR3F → ClinicScenery), shell truyền
  `t("clinic.longWait")`; `drawLabelCell` nhận `longWaitLabel`, bỏ chuỗi hardcoded; badge width =
  `clamp(measureText + 24, 104, 216)` để EN/HI không tràn. `labelAtlas` memo thêm dep `longWaitLabel`.
- `announce()` thêm `setTimeout` 4s tự clear `announcement`; clear timer cũ khi announce mới và khi unmount
  (`announceTimerRef`). Toast fade theo class có sẵn.
- `zoomInDisabled = zoomLimits.atMin || mode !== "overview"`, `zoomOutDisabled = ...atMax...`; class thêm
  `cursor-not-allowed opacity-45` khi disabled (bỏ hover/active), `aria-disabled` dùng biến.

## 4. Bằng chứng
- Gate mới `$USERTEST/gate_v92_longwait_i18n.py` (harvest `CanvasRenderingContext2D.fillText`, EN + HI):
  **trước: 4 FAIL/6 EXIT 1** (`Chờ lâu` xuất hiện 2 lần, không có `Long wait`/`लंबी प्रतीक्षा`) →
  **sau: 6/6 EXIT 0** (`Long wait` count 2 / `लंबी प्रतीक्षा` count 2, `Chờ lâu` = 0, 0 pageerror).
- Gate mới `$USERTEST/gate_v92_shell.py` (ops theo thời gian thực):
  **trước: 3 FAIL/10 EXIT 1** (zoom walk op=1 cur=default; toast sau 5.5s vẫn op=1) →
  **sau: 10/10 EXIT 0** (walk zoom op=0.45 cursor not-allowed; toast 1s op=1 → sau 5.5s op=0;
  click Overview → toast hiện lại `Overview mode.` op=1; zoom overview trở lại op=1).
- Regression trên test build `zKCjiEmuwlYDMqZ0iZN-m` (`v92_*.out`): `gate_v91` **31/31**, `gate_v90` **9/9**,
  `verify3d` **20/20**, `gate_r2_layout` **41/41**, `gate_r2_polish` **9/9**, `gate_clinic_audit_fixes` **42/42**
  (tất cả EXIT 0).
- `tsc --noEmit` EXIT 0; `eslint` 4 file EXIT 0.
- Ảnh: `shots3d/r7_{desk,mob}_walk_after_timeout.png` (toast đã ẩn, zoom +/− mờ).

## 5. Build delivery + audit
- Dừng server (`stopnext.py` killed [65937], `stopback.py` killed_backend [28660]; curl F=000 B=000).
- Delivery build KHÔNG env: `BUILD_EXIT:0`, BUILD_ID **`HkKUCeqvpqYpHO1Z6JlgM`**;
  `grep 127.0.0.1:8010`/`localhost:8010` trong `.next/static` = **0/0**;
  `grep 'fillText("Chờ lâu"'` trong `.next/static` = **0**.
- Pin `v132_build_audit.cjs` = `HkKUCeqvpqYpHO1Z6JlgM`: `v130` **83/83**, `v131` **42/42**, `v132` **46/46**
  (EXIT 0; log `v130_v92.out`, `v131_v92.out`, `v132_v92.out`).
- `.next` hiện là delivery build `HkKUCeqvpqYpHO1Z6JlgM` (gồm `88fad03`). Server 3000/8010 đã dừng;
  cây track sạch sau commit docs; không còn todo mở.
- Artifact: `$USERTEST/gate_v92_longwait_i18n.py`, `gate_v92_shell.py`, `gate_v92_{longwait,shell}_{before,after}.out`,
  `v92_{gate_v91,gate_v90,verify3d,layout,polish,audit}.out`, `build_v92_{test2,delivery}.log`,
  `shots3d/r7_*`.
