# SWARM ROUND 6 — VÒNG 91: HINT + TOAST WALK MODE TRÊN MOBILE (`/clinic-2d`)

## 1. Phát hiện (QA khám phá trên delivery build, trước khi sửa)
- Ở walk mode trên mobile (390/320, EN + HI), hint dưới header vẫn là hint overview
  `Tap a room to view · Pinch to zoom` (HI: `देखने के लिए कक्ष पर टैप करें · ...`) — sai ngữ cảnh,
  trong khi joystick lại ghi `Drag to walk`.
- Toast live `#clinic3d-live` khi vào walk mode dùng chuỗi bàn phím
  `Walk mode. Use W A S D or the buttons to move, Q E to turn, Esc for Overview...` (HI tương tự):
  vừa sai cho cảm ứng, vừa bị cắt `text-overflow: ellipsis` (scrollWidth 771 vs clientWidth 196 @390,
  126 @320), nên người dùng chỉ thấy `Walk mode. Use W A S D o…`.
- Desktop không bị: hint + toast bàn phím là đúng ngữ cảnh.

## 2. Sửa (commit `e7a3092`, 1 file, i18n không đổi `6ac75579`)
- `frontend/app/clinic-2d/Clinic3DClient.tsx`: sha16 `fd5ac6e30acef9a5` → `18897c2a6424b072`
  (4 dòng thêm, 2 dòng bớt, không thêm key i18n).
  1. Hint mobile: `mode === "walk" ? t("clinic.dragToWalk") : t("clinic.hintTouchShort")`.
  2. Live toast walk mode: khi `isCoarse` (pointer: coarse) announce `t("clinic.walkTitle")`
     ("In walk mode" / "वॉक मोड में हैं") — ngắn, đúng cảm ứng, không cắt; desktop giữ nguyên
     `clinic.announceWalkMode`.
- Giữ nguyên: demand frameloop, keyboard, reduced-motion, dispose/listener symmetry, aria labels.

## 3. Bằng chứng
- Gate mới `$USERTEST/gate_v91_3d_walk_mobile.py` (EN + HI × 390/320 + desktop regression):
  - **Trước fix** (`gate_v91_before.out`): **12 FAIL / 31, EXIT 1** — mỗi viewport (4 trường hợp) fail 3:
    hint còn overview, toast chứa `W A S D`, toast bị cắt (`sw 771 > cw 196/126`). Negative control =
    chính gate chạy trên build chưa sửa.
  - **Sau fix** (`gate_v91_after.out`): **31/31 PASS, EXIT 0** — overview hint giữ nguyên; walk hint
    `Drag to walk` / `चलने के लिए खींचें`; toast `In walk mode` / `वॉक मोड में हैं` không chứa W A S D,
    `sw <= cw+1`; không tràn ngang; 0 pageerror; desktop vẫn có `Walk mode ... W A S D` và hint bàn phím.
- Regression trên test build `mAsalUXdoUsANpOQaguqf` (`v91_*.out`): `gate_v90_3d_ux` **9/9**,
  `verify3d` **20/20**, `gate_r2_layout` **41/41**, `gate_r2_polish` **9/9**,
  `gate_clinic_audit_fixes` **42/42** (tất cả EXIT 0).
- `tsc --noEmit`: EXIT 0; `eslint app/clinic-2d/Clinic3DClient.tsx`: EXIT 0.
- Ảnh: `shots3d/r6_before_{mob,sm,desk}_{overview,walk}.png` → `shots3d/r6_after_{...}.png`.
  Trong ảnh after 390: hint `Drag to walk`, toast `In walk mode`, joystick `Drag to walk`.

## 4. Build delivery + audit
- Dừng server (`stopnext.py` killed [22699], `stopback.py` killed_backend [21592]; curl F=000 B=000).
- Delivery build KHÔNG env: `BUILD_EXIT:0`, BUILD_ID **`ebCseg4XFhTVLM0flf-Xd`**;
  `grep 127.0.0.1:8010` / `localhost:8010` trong `.next/static` = **0/0**.
- Pin `v132_build_audit.cjs` = `ebCseg4XFhTVLM0flf-Xd`: `v130` **83/83**, `v131` **42/42**,
  `v132` **46/46** (EXIT 0; log `v130_v91.out`, `v131_v91.out`, `v132_v91.out`).
- `.next` hiện là delivery build `ebCseg4XFhTVLM0flf-Xd` (gồm `e7a3092`). Server 3000/8010/8000 đã dừng;
  cây track sạch sau commit docs; **không còn todo mở**.
- Artifact: `$USERTEST/gate_v91_3d_walk_mobile.py`, `gate_v91_before.out`, `gate_v91_after.out`,
  `v91_{gate_v90,verify3d,layout,polish,audit}.out`, `build_v91_{test,delivery}.log`,
  `explore_v91_after.out`, `shots3d/r6_{before,after}_*`.
