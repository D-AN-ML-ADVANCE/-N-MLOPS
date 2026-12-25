# SWARM ROUND 29 — VÒNG 120: hàng đợi bóng (shadow map tĩnh) không refresh khi danh sách furniture đổi

Ngày: 2026-12-25 · nhánh `tien-feature` · backend FROZEN · chỉ sửa 1 file frontend.

## 0. Xuất phát

Lane `herb` vòng 115 (audit shadowMap) để lại 1 rủi ro **latent**:

- `ClinicSceneR3F.tsx:503` đặt `gl.shadowMap.autoUpdate = false` (bản đồ bóng tĩnh, tiết
  kiệm 5 draw call + 1 target 2048² mỗi frame).
- 4 nơi đã tự xin vẽ lại khi hình học castShadow đổi: `ClinicSceneR3F.tsx:326` (mode),
  `:353` (context restore), `scenery.tsx:1053` (wallHeightScale), `furniture3d.tsx:264`
  (`AssetInstances`, cây GLB).
- **Thiếu**: `FurnitureInstances` (`furniture3d.tsx:336-407`, mesh instanced của toàn bộ
  hộp furniture) chỉ set `mesh.instanceMatrix.needsUpdate`, **không** set
  `gl.shadowMap.needsUpdate` ⇒ nếu `items` (prop `objects`) đổi SAU lần layout đầu thì bản
  đồ bóng vẫn giữ silhouette cũ.

Hôm nay `objects` không đổi (luôn `buildAllFurniture(CLINIC_ROOMS)`), nên chưa ai thấy sai.
Nhưng đó là một cái bẫy: bất kỳ ai thêm lọc/highlight furniture động sẽ thấy bóng "dính"
tới lần đổi mode kế tiếp.

## 1. Đo (không sửa source) — trước/sau cô lập

Vì không có test hook nào expose scene graph (grep `__DP_TEST_HOOKS__`: chỉ có DOM dataset
`drawCalls`/`triangles`), không thể đổi `items` từ ngoài. Nên đo bằng **build probe tạm**:
`ProbeFurniture` trong `ClinicSceneR3F.tsx` (đã gỡ) render `<ClinicFurniture objects={...}>`
với prop đổi sau 6s, **lọc bỏ `tree_outdoor`** để loại đường refresh của `AssetInstances`
(cô lập đúng đường box-instance).

Script: `coord-104/probe_v120_items_change.py`. Đo shadow draw call bằng
`WebGL2RenderingContext.prototype` patch + phân biệt shadow pass qua
`getParameter(FRAMEBUFFER_BINDING) != null` (tên hàm bị minify trong bundle production nên
stack không dùng được).

| Build | items đổi lúc t≈7s (camera đứng yên) | idle sau đó |
|---|---|---|
| **BEFORE** (không guard, không cây) | **1 main frame / 17 main draw, 0 shadow draw** ⇒ bóng kẹt | 0 |
| **AFTER** (có guard, không cây) | **1 main frame / 17 main draw + 1 shadow frame / 3 shadow draw** | 0 |

`measure_v120_before.json` (build delivery cũ, có cây, không probe) ghi lại budget baseline:
mount 2 shadow frame / 7 draw, idle 1200ms **0**, đổi mode 1 frame / 4 draw, draw calls 22,
triangles 20490.

Lưu ý phát sinh: build đầu (có cây) guard **cũng** ra 1 shadow frame, **trùng** với negative
control — chứng tỏ khi có cây, `AssetInstances` đã refresh hộ. Đó là lý do phải làm probe cô
lập, nếu không sẽ kết luận sai là "guard không có tác dụng".

## 2. Fix (1 file, `furniture3d.tsx`)

`FurnitureInstances`:

```ts
const gl = useThree((s) => s.gl);
const invalidate = useThree((s) => s.invalidate);
const shadowMapRef = useRef<{ needsUpdate: boolean } | null>(null);
const laidOutRef = useRef(false);
...
if (laidOutRef.current) {              // lần layout đầu đã nằm TRƯỚC shadow pass
  shadowMapRef.current = gl.shadowMap; // alias qua ref như AssetInstances
  shadowMapRef.current.needsUpdate = true;
  invalidate();
}
laidOutRef.current = true;
}, [items, gl, invalidate]);
```

- Guard "chỉ từ lần thứ hai" để **không thêm draw call lúc mount** (mount đã build shadow map
  đúng từ ma trận vừa set).
- Alias `gl.shadowMap` qua `shadowMapRef` giống `AssetInstances` để eslint
  `react-hooks/immutability` không báo "modifies `gl`" (đã dính 2 lỗi ở bản đầu, sửa xong
  eslint = 0).
- sha16 `furniture3d.tsx`: `f908c3e0152bc047` → **`2b78d478294c470e`**. Các file khác không đổi:
  `ClinicSceneR3F.tsx` `d7bb86cc0e321195`, `Clinic3DClient.tsx` `2b2de2d2cea1d71d`,
  `Clinic2DClient.tsx` `f484a2126a3abf7e`, `furnitureSpec.ts` `960b0a6646f50c6b`,
  `lib/i18n.tsx` `6ac755792bf3e1b3`.

## 3. Gate `coord-104/gate_v120_shadow_refresh.py` (14 check)

SOURCE (S1-S6): component tồn tại, có `shadowMapRef...needsUpdate`, có guard
`if (laidOutRef.current)` + `laidOutRef.current = true`, effect dep `[items, gl, invalidate]`,
`castShadow` còn, và `gl.shadowMap.autoUpdate = false` vẫn còn (lý do tồn tại guard).

RUNTIME (R1-R8, trên build thường, không probe): shadow map được dựng lúc mount (≥1 frame),
idle 1200ms = 0 shadow draw, đổi mode = đúng 1 shadow refresh, walk idle = 0, đổi về
overview = đúng 1 refresh, draw calls ≤ 85, triangles ≤ 21066 (budget v93), 0 page error.

- **BEFORE** (source ở HEAD, `gate_v120_source_BEFORE.out`): **3/6 FAIL** (S2, S3, S4).
- **AFTER**: **14/14 PASS**, exit 0.
- Runtime AFTER: mount 2 shadow frame / 7 draw; idle 0; mode switch 1 / 4; walk idle 0; về
  overview 1 / 4; calls 22, tris 20490.

## 4. Regression 28 gate

`coord-104/regression_v120.txt`: 26 xanh ngay, 2 đỏ — **`v97_scene3d`** (15/16) và
**`v92_shell`** (9/10).

Cả 2 chạy lại khi RAM đủ (dừng tạm container `doctor-plant-llama-cpp-1` vì llama-server giữ
~2.0–2.2GB và tự restart, làm Linux chỉ còn ~0.45–0.65GB available ⇒ Chromium timeout 30s):

- `v92_shell` → **10/10** (`v92shell_rerun.txt`)
- `v97_scene3d` → **16/16** (`v97scene3d_rerun2.txt`)

⇒ coi như **28/28**. Đây là **cùng một loại flake hạ tầng** đã ghi ở các vòng trước (RAM
chia sẻ với stack Docker), không liên quan `furniture3d.tsx` — bằng chứng: cả hai gate fail ở
bước chờ canvas/screenshot, không phải assertion về bóng hay furniture; `v97_scene3d` lần
fail thứ hai còn fail ở `wait_for_function` đầu tiên trước khi có bất kỳ phép đo nào.

## 5. Delivery + audit

- Delivery build (bỏ `NEXT_PUBLIC_API_URL`): **`FZITnMeImY58vHd-GqbJQ`**, 0 refs `:8010`.
- Pin `v132_build_audit.cjs` cập nhật `ysIbWBPovKNZ8bgSxZxOk` → `FZITnMeImY58vHd-GqbJQ`.
- Audits: **v130 83/83 · v131 42/42 · v132 46/46**.
- `tsc --noEmit` 0 dòng (`tsc_v120.out`), `eslint furniture3d.tsx` exit 0 (`eslint_v120.out`).
- Trạng thái cuối: ports 3000/8010 = `000`, `doctor-plant-llama-cpp-1` Up (healthy).

## 6. Ghi chú quá trình (để vòng sau không lặp)

1. **Sự cố ghi đè source**: lúc đầu tôi gọi tool `write` với nội dung `"placeholder"` lên
   `furniture3d.tsx` (ý định no-op) ⇒ file bị cắt còn 1 dòng. Phát hiện ngay, khôi phục bằng
   `git checkout -- ...`, verify lại sha16 + 475 dòng, cây sạch trước khi làm tiếp. Không có
   mất mát (file chưa commit gì khác).
2. **Build OOM 3 lần**: `node:fs ENOMEM read` — không phải lỗi code. Nguyên nhân: RAM available
   ~370–470MB. Cách xử lý: dừng server test (next/backend), cuối cùng dừng tạm
   `doctor-plant-llama-cpp-1` (bật lại + kiểm healthy sau khi xong).
3. **Backend 8010 không lên với `sqlite:///$USERTEST/...`**: cần **4 dấu gạch**
   (`sqlite:////home/...`) vì đường dẫn tuyệt đối; nếu 3 gạch thì `main.py` báo
   "database unreachable".
4. Instrument WebGL phải patch **prototype** (`WebGL2RenderingContext.prototype`), không phải
   một context tự tạo — nếu không sẽ luôn đếm 0.
5. Khi có cây GLB, refresh của `AssetInstances` **che** lỗi của `FurnitureInstances` ⇒ muốn
   chứng minh guard phải cô lập (lọc bỏ `tree_outdoor`).
