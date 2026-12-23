# SWARM ROUND 11 — VÒNG 96: DEEP 2D/3D A11Y, MOBILE PERF, SOCIAL METADATA

## 1. Swarm rule cũ
- Repo `/mnt/d/Hospital-Management-main/Hospital-Management-main`, nhánh `tien-feature`, base `a11baf2`.
- Test build đầu round `ZDmGQxG7tAIRu09Q5739T` (web 3000 + backend 8010 DB copy).
- Spawn 3 lane file-separated: `scene2d-96` (dromedary, `Clinic2DClient.tsx`), `scene3d-96` (hog,
  `clinic3d/**`), `ux3d-96` (kitten, `Clinic3DClient.tsx`).
- `kitten` hoàn tất 4 fix + gate, báo cáo đầy đủ.
- `dromedary` sửa `Clinic2DClient.tsx` + viết `gate_v96_2d.py` / `gate_v96_source.py` rồi failed provider
  trước khi chạy gate after; coordinator takeover hoàn thiện badge/bay, sửa harness vi, verify.
- `hog` sửa `clinic3d/**` + viết `gate_v96_scene3d.py` / `REPORT.md` rồi failed provider khi chờ rebuild;
  coordinator takeover thêm fix shadow cho GLB trees, verify.

## 2. Thay đổi (commit `007f354`, 7 file, i18n `6ac75579` không đổi)
sha16 before→after:
- `Clinic2DClient.tsx` `b193af4d8d7536ab` → `c7f513fd2f89fd94`
  - `<main lang={locale}>` theo locale (trước hardcoded `vi`).
  - ER bay `BÃI XE CỨU THƯƠNG` + `Lối vào cấp cứu (Đông) →` chuyển vào gap P604/P605 (y531..563),
    đủ 13px (audit SVG label), line 2 `textLength=168` chống hinted metrics 390px tràn x1190/y564.
  - Long-wait badge: width động `max(74, len*8.2)`, pill `height 15.5`, top `y+h-37`, `bottomReserve 39`
    (tên phòng dịch lên 3.5) → EN `Long wait` và HI `लंबी प्रतीक्षा` vừa pill, không đè tên/status ở 390.
- `Clinic3DClient.tsx` `165080bca70d7e47` → `13ef2c5fa966d093`
  - `<main lang={locale}>`; clear search compact không đè text (right-1); focus trả về search sau
    clear/View all/Show all; picker prev/next aria-label dùng `pickerList` (filtered) khớp phòng được chọn.
- `clinic3d/ClinicSceneR3F.tsx` `3d04d2a52952f7fe` → `d7bb86cc0e321195`
  - DPR cap 1.5 cho mobile/tablet (pointer coarse hoặc ≤640px), desktop vẫn 2.
  - Shadow map tĩnh: `gl.shadowMap.autoUpdate=false`, `needsUpdate` khi mount/mode/wall scale/context restore.
- `clinic3d/scenery.tsx` `b3aaf4357b1916cb` → `a0d71a92c4882911`
  - `useFrame` (trước `gl.render`) bật `needsUpdate` đúng lần đổi `wallHeightScale`.
- `clinic3d/furniture3d.tsx` `bca10cb68d6a4fb9` → `95eb001a4b7b2f65`
  - GLB trees async trong Suspense: sau layout effect set matrices → `shadowMap.needsUpdate=true` + `invalidate`
    để shadow overview ban đầu có cây (trước đó chỉ 3 shadow draws, thiếu 2 primitive cây).
- `clinic-2d/layout.tsx` `?` → `ea02b8a305a9c22c`, `clinic-2d/classic/page.tsx` `?` → `3463149f125d1453`
  - Metadata social route-specific: OG title/description/siteName/type + Twitter card/title/description
    cho `/clinic-2d` và `/clinic-2d/classic` (trước twitter dùng copy root generic, classic og thiếu site/desc).

## 3. Bằng chứng gates (test build cuối `feNskl5JwxqiGOm5oWwpn`; full suite trước đó `5QHwd7ilfrIBrjMt5G26r`)
- `gate_v96_2d.py` (3 locale × 2 viewport): BEFORE `37 FAIL/67` → **67/67 PASS**.
  Negative control: mutation source (`src_negctl.out`) + gate before-fix FAIL; harness vi sửa đúng vì
  `LOCALES=["en","hi"]`, stored `vi` fallback `en`.
- `gate_v96_scene3d.py`: BEFORE `6 FAIL/18` → **18/18 PASS**.
  - overview orbit: calls **29→24**, tris 21066→12234 (shadow pass không còn render mỗi frame);
    walk movement: calls **25→20**, tris 21006→12174; shadow draws khi camera-only **0** (trước 45/180
    trong 0.7s walk); initial vẫn 29/21066/shadow refresh sau khi cây GLB mount.
  - mobile canvas backing: 390@dsf2 **712x640→534x480** (1.5x), 320 **572x640→429x480** (-43.8% pixels);
    desktop dsf2 vẫn 2.0.
  - Negative control DPR `negctl_v96_dpr.py`: exit 1, ratio trở lại 2.0 khi vô hiệu mobile detection.
- `gate_v96_ux3d.py`: BEFORE `10 FAIL/23`, positive control `--sim` 23/23 → AFTER **23/23 PASS**.
- `gate_v96_meta_social.py`: BEFORE `2 FAIL/2` → **2/2 PASS**; NEGCTL mutated generic copy → 2/2 rejected.
- Regression (trên build test): v95 44/44 (NEGCTL), v90 9/9, v91 31/31, v92 6/6 + 10/10, v93 scene 6/6,
  v93 shell 4/4, verify3d 20/20, layout 41/41, text2d 8/8, polish 9/9, audit 42/42, r2features 34/34
  (full suite) rồi 33/34 lần sau chỉ flake cũ `2d fullscreen: exit button shown` (baseline before-fix
  cũng 1 FAIL cùng check; enter/exit đã verify riêng `FS OK`). tsc 0, eslint 0.
- Delivery build KHÔNG env **`_UTx09bjPqpxa4-huWfOM`** (`.next/static` + `.next/server` grep `127.0.0.1:8010` = 0;
  `.next/dev` cũ còn cache nhưng không thuộc runtime), đã pin `v132`:
  `v130_metadata` **83/83**, `v131_robots` **42/42**, `v132_build_audit` **46/46**.
  `.next` là delivery này; server 3000/8010 đã dừng; cây track sạch.

## 4. Ghi chú môi trường
- Giữa round WSL bị wedged netlink (`rtnl_dumpit`) làm `next start`/Chromium treo; coordinator dùng wrapper
  `$JCODE_SCRATCH_DIR/usertest/startnext_safe.cjs` + `netlink_shim.so` trên port 3005 để không chặn điều tra,
  sau reload môi trường netlink hồi phục; mọi gate cuối chạy trên port 3000 không shim.

## 5. Việc còn lại / rủi ro
- Không còn todo mở. Advisory: thay đổi copy 2D hardcoded `Lối vào cấp cứu (Đông) →` (ngắn hơn `phía Đông`)
  để giữ 13px; 3D shadow map tĩnh cần nhớ set `needsUpdate` nếu thêm mesh castShadow động khác sau này
  (hiện đã cover mode/wall scale, context restore, GLB trees).
