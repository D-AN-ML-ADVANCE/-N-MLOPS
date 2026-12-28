# SWARM ROUND 19 — VÒNG 105: 3D TYPING CHỈ RENDER LẠI SCENE KHI TẬP PHÒNG KHỚP ĐỔI (COORDINATOR)

- Base `d227401` (v104). Không spawn lane (2 vòng liền 3 lane idle/fail); coordinator tự làm.
- Vấn đề đo được (v104 build): gõ `"phongkham"` vào search 3D → **9/9 ký tự** đều render lại toàn scene
  (18 WebGL draw/ký tự) dù chỉ **4** lần tập phòng khớp thật sự đổi.
- Nguyên nhân: `Clinic3DClient.tsx`
  `const matchIds = useMemo(() => new Set(matches.map((r) => r.id)), [matches])`.
  `searchRooms()` trả array mới mỗi lần gõ → `Set` mới → `scenery.tsx` có
  `useEffect(() => { invalidate() }, [filtering, matchIds, selectedId, labelCulling, invalidate])`
  nên demand loop bị đánh thức mỗi ký tự.
- Sửa (1 file, 9 dòng thêm): tính `matchSig = matches.map(r => r.id).join(",")` rồi
  `matchIds = useMemo(() => new Set(matchSig ? matchSig.split(",") : []), [matchSig])`
  → identity của Set chỉ đổi khi tập phòng khớp đổi; không cần eslint-disable.

## Gate + control
`$JCODE_SCRATCH_DIR/coord-104/gate_v105_3d_typing_draws.py` (4 check, đếm WebGL draw bằng cách
patch `drawElements/drawArrays/drawElementsInstanced/drawArraysInstanced`, 3 trial):
1. `keys 2..9: scene re-renders <= match-set changes`
   - BEFORE (build `FYyeIK2LexhgUBwLMs4zW`, code `d227401`): **8 render / 4 đổi** → **FAIL**.
   - AFTER (build `cK_XQbCQwT-2qRju17wLq`, code `4d22954`): **4 render / 4 đổi** → **PASS**.
   - 3 trial đều như nhau: renders `[8,8,8]` → `[4,4,4]`, changes `[4,4,4]`.
2. `idle canvas stays static after typing` — PASS cả hai (demand loop giữ nguyên).
3. `result count still updates while typing` (10 text khác nhau) — PASS.
4. `no page errors while typing` — PASS.
- BEFORE **1/4 FAIL** → AFTER **4/4 PASS**. tsc 0, eslint 0 (`tsc_v105b.out`/`eslint_v105b.out` rỗng).
- **Ghi chú về control**: flag `--sabotage` của gate đã bị bỏ. Bản nháp chèn một `Set` mới trong page JS
  nhưng nó không đi vào `scenery` nên không thể chứng minh độ nhạy; **control âm thật là build trước khi sửa**
  (cùng gate, cùng máy, 8 render/4 đổi → FAIL). Gate cố ý bỏ ký tự đầu (k0) vì `filtering` false→true
  hợp lệ đánh thức scene, không liên quan `matchIds`.

## Phát hiện phụ: `v100_ux3d` "overview canvas idle is static" là flake của phép đo, KHÔNG phải hồi quy
- Trên build v105, gate đó fail 2/5 lần (và 1 lần trong regression).
- `probe_idle_stability.py`: 6 screenshot canvas cách nhau 650ms → **cùng 1 hash** (`10094cab`), pixels không đổi.
- `probe_screenshot_triggers_frame.py`: idle 1.5s = **0 draw**; ngay sau **1 screenshot element** = **18 draw**;
  full-page screenshot = **0 draw**. Tức chính lệnh screenshot element làm Chromium vẽ lại canvas.
- Vì vậy `canvas_static()` (2 screenshot canvas so sánh) có thể bắt được frame đang vẽ → fail ngẫu nhiên.
  Không sửa gate cũ trong vòng này (không thuộc phạm vi), chỉ ghi bằng chứng.

## Regression (verify build `cK_XQbCQwT-2qRju17wLq`)
v101 11/11; v99 2d 55/55 ux 18/18 3d 15/15; v97 29/29 18/18 16/16; v96 2d 67/67 ux 23/23 3d 18/18;
v100 ux 14/15 (chỉ `idle is static` — flake đã chứng minh ở trên); v95 9/9; v91 31/31; v92 6/6+10/10;
v93 6/6+4/4; verify3d 20/20; layout 41/41; text2d 8/8; polish 9/9; audit 97/97; clinic_audit 42/42;
r2_features 34/34; v97 src 15/15; v99 src 17/17. `v96_source` 9/12 FAIL = có sẵn ở HEAD.

## Build / delivery
- Verify build (env 8010): `cK_XQbCQwT-2qRju17wLq` (sau sửa); BEFORE để so: `FYyeIK2LexhgUBwLMs4zW`.
- Delivery KHÔNG env **`CiW30aASobvLObO3tubC7`** (grep `127.0.0.1:8010` trong `.next/static .next/server` = rỗng);
  pin `v132_build_audit.cjs` cập nhật: `v130` **83/83**, `v131` **42/42**, `v132` **46/46**.
- sha16 `Clinic3DClient.tsx` `ca796218→c28db278751f510b`; i18n `6ac75579` không đổi (0 key mới).

## Việc còn mở (đã đo, chưa sửa)
- **3D canvas top @320×568 = 471px** (visible 96.9px EN / 120.9px HI). Thành phần chiếm chỗ:
  header 308.1px = row1 152px (Home 44 + title 40 + search 44 + padding) + row2 155.1px
  (chip row 52 + hint 15.1 + **hàng kết quả+zoom 76px**); nav lộ trình 142px (title+CTA 68 + OL 48 + padding);
  grid padding 3px + gap.
  - 2D cùng viewport: header 284.1px, hàng kết quả+zoom **44px**, không có nav lộ trình, map above fold.
  - Hàng kết quả 3D cao 76px vì `span` basis-full (296px wide) + zoom row 44px xuống dòng;
    2D dùng chung 1 hàng 44px. Thu về 1 hàng sẽ tiết kiệm **32px** (471 → ~439px).
  - Muốn hơn nữa phải gom nav lộ trình (142px) — cần quyết định UX, chưa làm.
