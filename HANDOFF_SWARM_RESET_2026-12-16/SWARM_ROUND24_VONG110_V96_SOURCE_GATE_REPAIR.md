# SWARM ROUND 24 — VÒNG 110: SỬA GATE `v96_source` (GATE CŨ, KHÔNG PHẢI LỖI APP) + BẪY BUILD ENV KHI REGRESSION (COORDINATOR)

- Base `afc52fb` (v109). Coordinator tự làm. **Không sửa source app** (0 dòng code) — chỉ sửa gate trong scratch.
- Trạng thái đầu vào: 9/12 → 3 FAIL của `scene2d-96/gate_v96_source.py` là **gate cũ**, không phải app lỗi.

## 1. Vì sao 3 check đỏ
1. **S3 / S3e copy cũ**: gate so khớp tuyệt đối chuỗi `"Lối vào cấp cứu phía Đông"`, nhưng source (từ v86 audit)
   đã là `"Lối vào cấp cứu (Đông) →"` để vừa khoang 178px giữa 2 phòng. Gate không biết → FAIL.
2. **S3e tràn khoang**: bản mô phỏng bỏ qua `textLength={168}` (cap bề rộng chữ trên dòng 2 của source).
   Chữ mô phỏng rộng 183.75 → "rơi ra ngoài" 1012..1190, còn browser render đúng 168 → nằm trong.
3. **S4d badge đè tên phòng**: gate hardcode `bottomReserve 32`, source dùng
   `const bottomReserve = hasLongWaitBadge ? 39 : 15;` → dòng tên giả lập bị đặt thấp hơn thực tế ~16u.
   Probe DOM thật (`coord-104/probe_v110_badge_geom.py`, `probe_v110_badge_geom2.py`) xác nhận **không đè**.

## 2. Sửa gate (chỉ file scratch `scene2d-96/gate_v96_source.py`)
- So khớp copy theo tiền tố + helper `text_of()` (không phụ thuộc dấu câu/đuôi mũi tên).
- Thêm **S3f**: kiểm có đúng copy hiện tại (`BÃI XE CỨU THƯƠNG` + `Đông`) — để copy đổi lần nữa vẫn báo.
- Parse `textLength={N}` từ source → **S3g** kiểm `== 168`, và truyền vào JS mô phỏng
  (`a.textLength = t.tl; a.lengthAdjust='spacingAndGlyphs'`).
- Parse `bottomReserve` (badge/plain) từ source → **S4f** kiểm `39 / 15`, và dùng đúng giá trị đó cho cả
  P201 (1 dòng) và P305 (2 dòng) trong mô phỏng (`availH`, `fsByHeight` theo `lineCount`, `cy`, baseline dòng cuối).

## 3. Kết quả
- Trước sửa gate (code `afc52fb`): **9/12 PASS, 3 FAIL**.
- Sau sửa gate (cùng code `afc52fb`, **không đổi app**): **15/15 PASS**, exit 0.
  `S3d/S3e`: dòng 2 = x 1017, w 168.1 → nằm trong khoang 1012..1190, không đè P604.
- `v97_source` 15/15, `v99_source` 17/15 → 17/17 (không hồi quy).

## 4. Control âm (bắt buộc) — 3 bản source bị cố tình làm hỏng
| sabotage | gate báo |
|---|---|
| `bottomReserve 39 → 32` (tái hiện bug cũ) | **FAIL S4f + S4d** (P305 vi/en/hi) → 13/15 |
| bỏ `textLength={168}` trên dòng 2 bãi ER | **FAIL S3g + S3e** (w 183.75 tràn khoang) → 13/15 |
| `badgeY -37 → -26` (pill đè lên dòng tên) | **FAIL S4e** (P201/P305 vi/en/hi) → 14/15 |
→ Gate sửa xong vẫn đỏ đúng chỗ khi defect thật quay lại; không phải "nới gate cho xanh".

## 5. Bẫy build env phát hiện trong lúc regression
- Regression chạy trên **delivery build** (không env, base baked `127.0.0.1:8000`) → `audit_batch`
  3 FAIL: `admin labeled charts render`, `room checkbox >= 24px`, `doctor no interactive target under 24px
  ['Close 10x16']` (chart/room list không có dữ liệu vì bundle gọi :8000, gate login vào :8010).
- Rebuild **test** (`NEXT_PUBLIC_API_URL=http://127.0.0.1:8010`) → `audit_batch` **97/97**.
  → Quy tắc: regression PHẢI chạy trên test build; delivery build chỉ dùng cho audit delivery.
- Sau khi xong phải build lại delivery (`env -u NEXT_PUBLIC_API_URL`); Next 16 sinh BUILD_ID mới mỗi build
  nên pin `v132_build_audit.cjs` phải cập nhật lại.

## 6. Regression (test build `NEXT_PUBLIC_API_URL=:8010`, `coord-102/regression_v110_testbuild.txt`)
**27/28 xanh**, chỉ `r2_features` 2 FAIL (`2d fullscreen: enters fullscreen`, `exit button shown`) —
chạy lại riêng: **34/34 PASS** → flaky (fullscreen API), không liên quan vòng này.
Còn lại: v101 11/11; v99 2d 55 / ux 18 / src 17; v97 29/18/16 + src 15; v96 2d 67 / ux 23 / 3d 18 /
**src 15/15**; v100 ux 15/15; v95 9/9; v91 31/31; v92 6/6 + 10/10; v93 6/6 + 4/4; verify3d 20/20;
r2_layout 41/41; r2_2d_text 8/8; r2_polish 9/9; audit_batch **97/97**; clinic_audit 42/42; v88 8/8.

## 7. Build / delivery
- Không có commit code (app không đổi): sha16 giữ nguyên `Clinic3DClient.tsx` `5867e9cdbec8c5e8`,
  `Clinic2DClient.tsx` `7f35ac5c0b652adf`, `lib/i18n.tsx` `6ac755792bf3e1b3`, `clinic2d-data.ts` `d42ff915e6d57e25`.
- Delivery KHÔNG env: BUILD_ID **`iqP1CmTcnMizCRocNGHUp`** (grep `127.0.0.1:8010` `.next/static` = **0**);
  pin `v132_build_audit.cjs` cập nhật → `v130` **83/83**, `v131` **42/42**, `v132` **46/46**.
- Server đã tắt: `3000:000`, `8010:000`.

## 8. Việc còn mở (chưa làm vì cần quyết định UX)
- **v110 header 3D @320×568 = 208.1px** (canvas top 291.1, visible 276.9). Mọi phương án đo được đều
  mất thứ gì đó: A ẩn chip row (162.1/245.1 — mất UI lọc duy nhất trên mobile); B chip row sau nút
  disclosure (cùng lợi ích nhưng `lib/i18n.tsx` không có key generic "Bộ lọc" và i18n bị đóng băng);
  C gom search cùng hàng tiêu đề (168.4 EN / 162.1 HI nhưng H1 truncate 185>94, search còn 86px);
  E ẩn dòng hint 15.1px (191.0/274.0 — mất hướng dẫn cử chỉ). → chờ quyết định, không tự chọn.
- 3D bóng chân 2 xe cuối chập silhouette + `shadowMap.needsUpdate` cho mesh castShadow động.
- `journeyPlaceholder` 12px contrast 4.65 ở HI 320 (advisory).

## 9. BỔ SUNG v112 — ĐO 3 PHƯƠNG ÁN CHIP ROW CHƯA TỪNG ĐO

`coord-104/probe_v112_chip_row_options.py` (DOM emulation, 320×568, en + hi, delivery build):

| phương án | headerH | canvasTop | visible | chips | H1 truncate | tràn ngang | mất gì |
|---|---|---|---|---|---|---|---|
| hiện tại (v109) | 208.1 | 291.1 | 276.9 | 296×52 | không | không | — |
| **F1** thu gọn chip row (`max-height:0`) | **168.1** | **251.1** | **316.9** | 296×8 | không | không | cần nút mở lại → **cần i18n key mới** |
| **F2** dời chip row vào overlay map | **162.1** | **245.1** | 322.9 | (rời header) | không | không | che 52px đáy canvas (visible đo được là ảo) |
| F3 chip row + hàng count/zoom cùng dòng | 208.1 | 291.1 | 276.9 | 308×52 | không | không | không cải thiện gì |

Kết luận: không có phương án nào vừa hạ header vừa **không** mất gì. F1 hạ 40px nhưng cần
label cho trigger (i18n đóng băng, không có key generic "Bộ lọc"/"Filters" — chỉ có
`clinic.filterZone` = "Filter by zone", lệch nghĩa). F2 hạ 46px nhưng chỉ dời chi phí
sang việc che canvas. ⇒ v110 **vẫn là quyết định UX**, cần người dùng chọn.
