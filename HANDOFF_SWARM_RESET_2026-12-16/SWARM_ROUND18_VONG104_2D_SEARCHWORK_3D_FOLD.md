# SWARM ROUND 18 — VÒNG 104: 2D BỎ 3 LẦN searchRooms/KEYSTROKE + 3D GỌN SHELL MOBILE (COORDINATOR TAKEOVER)

- Base `25045aa` (v103). 3 lane (`scene2d-104` herb, `scene3d-104` bat, `ux3d-104` cat) spawn 2 lần, chạy ~57 phút,
  **0 diff, 0 report**; worker trùng (rose/ant/…) xuất hiện và 1 worker sửa `Clinic3DClient.tsx` sau khi bị freeze.
  Coordinator freeze toàn bộ (palmtree, herb, maple, rose, bat, ant, cat) → **takeover**.
- 3 "optional" còn treo từ v103 đã ĐO LẠI trước khi sửa (không giả định):
  1. **2D map dưới fold @320×568** → KHÔNG còn đúng: map top 301.1 / bottom 541.1 (EN), 316.3 / 556.3 (HI).
     Đo lại trong `probe_before.py` (mapTop 301.1, mapH 240, vh 568). Không sửa gì thêm cho 2D.
  2. **2D heading order H1→H2(detail)→H3(list)** → axe `heading-order` 0 violations, không nhảy cấp
     (`probe_headings.py`: H1→H2→H3). Chỉ còn là nhận xét ngữ nghĩa, không phải lỗi a11y. Không sửa.
  3. **3D `bench_stone` west tối** → luminance meanLuma 49.9 (ROI 114.3), trên ngưỡng tối; chỉ là thẩm mỹ. Không sửa.
  4. **2D search latency @320** → có vấn đề thật nhưng KHÔNG phải ở đâu tôi tưởng ban đầu (xem "bài học đo").

## Việc đã sửa (3 file, chưa commit)

### 1. `frontend/lib/clinic2d-data.ts` — precompute folded search fields
`ClinicRoom` thêm `searchNameVi`, `searchNameWords`, `searchKeywordWords`, `searchKeywordSquashed: Set<string>`;
`toRoom` tính 1 lần khi dựng dữ liệu; `searchRooms` dùng trường đã fold thay vì `normalizeVi()` mỗi lần gọi,
`phraseSquashed` tính 1 lần cho mỗi query. **Ngữ nghĩa phrase bonus giữ nguyên** dạng ĐÚNG TUYỆT ĐỐI
(`searchKeywordSquashed.has(phraseSquashed)`) sau khi bản nháp dùng `.includes(...)` (substring) đã bị bỏ
dù golden 22 query y hệt — không đổi semantics khi không cần.

### 2. `frontend/app/clinic-2d/Clinic2DClient.tsx` — 3 lần searchRooms → 1 lần
`queryMatches = useMemo(() => searchRooms(query, "all", "all"), [query])`, rồi `baseMatches` lọc zone/category
(giữ thứ tự), `zoneCounts`/`categoryCounts` dẫn xuất từ `queryMatches` với đúng logic lọc chéo/openOnly cũ.

### 3. `frontend/app/clinic-2d/Clinic3DClient.tsx` — diff của worker bị freeze (đã verify, giữ)
- `sceneFilter` state + `setTimeout 160ms`: per-keystroke không còn bắt 3D scene re-tint 48 instanced floors +
  label-atlas culling + demand render; list/count/live-region vẫn cập nhật tức thì.
- Shell mobile gọn: header `py-1.5`/`gap-y-1.5`, journey `px-3 pt-2`/`p-2`, bỏ dòng breadcrumb chữ ở <sm
  (`hidden sm:inline`), grid `p-3 gap-3`.
- **Đo được**: canvas top @320×568 **539 → 471.1px (EN, visible 96.9px) / 447.1 (HI, visible 120.9px)**,
  header 308.1px. `probe_3d_fold.py`.

## Bài học đo (quan trọng, đã ghi vào gate)
Gate latency đầu tiên (`gate_v104_2d_searchperf.py`) **sai**:
- Chuỗi gõ `"P101cardiox"` làm list co về 0 phòng sau 4 ký tự → chỉ **4/10 keystroke** sinh sample,
  "p90" thực chất là max của 4 số. Sửa bằng `probe_samples.py`: `"phongkham"` cho **9/9** sample
  (mỗi ký tự đổi live-region result-count).
- Gate rev b (`gate_v104b_searchperf.py`, 9/9 sample) **cũng pass trên build v103 chưa sửa**
  (median 11.6ms EN) → latency bị chi phối bởi React render/paint trên SwiftShader, không phân biệt được.
- CDP `Performance.getMetrics`: ScriptDuration/keystroke BEFORE **11.71ms** → AFTER **11.60ms** (không tách được).
  `probe_spacing.py` (gap 70 vs 250ms) và long-task observer (`[]`) xác nhận không có long task.

Vì vậy gate cuối dùng **metric cấu trúc, tất định**: số lần gọi `String.prototype.normalize()` mỗi keystroke.
- BEFORE: **131** calls/keystroke (3 trial đều 131.0) — 3 pass × (48 tên + bác sĩ + services).
- AFTER: **1.0** calls/keystroke (3 trial đều 1.0).

## Gate + control âm
`$JCODE_SCRATCH_DIR/coord-104/gate_v104c_searchwork.py` (3 check):
1. `[en] normalize()/keystroke ≤ 3` — BEFORE 131.0 FAIL → AFTER 1.0 PASS.
2. `[hi] normalize()/keystroke ≤ 3` — BEFORE 131.0 FAIL → AFTER 1.0 PASS.
3. `golden ranking identical cho 22 query` (so với `golden_search.json` chụp trên build BEFORE) — PASS cả hai
   (diff 0) ⇒ sửa perf không đổi kết quả xếp hạng tìm kiếm.
- BEFORE **1/3 PASS (2 FAIL)** → AFTER **3/3 PASS**.
- Control âm `--sabotage` (tái tạo đúng hình dạng code v103: 3 pass × 48 tên + 5 keyword normalize mỗi input)
  → **1/3 PASS (2 FAIL), sensitive=True** ⇒ counter phản ứng thật.
- Gate cũ v102 recheck **11/11**, v103 recheck **15/15** trên build v104.
- tsc **0**, eslint **0** (`tsc_v104b.out`/`eslint_v104b.out` rỗng, exit 0).

## Build / verify / kết quả
- Commit code **`636069e`** (HEAD = origin/tien-feature, chỉ nhánh `tien-feature`); sha16:
  `Clinic2DClient.tsx` `de57cd9d→7f35ac5c0b652adf`, `clinic2d-data.ts` `→d42ff915e6d57e25`,
  `Clinic3DClient.tsx` `f00f53b1→ca79621805d363fa`; i18n `lib/i18n.tsx` `6ac75579` **không đổi** (0 key mới).
- Verify build (có env 8010): `OHVs2mt0ee1s61jYOQ1iD` (CSS-only 3D); BEFORE build để đo: `C5VhFeJkm4mKzHJurM7yG`.
- Regression 28 gate trên build cuối (`regression_v104_final.log`): v101 11/11, v99 2d 55/55 ux 18/18 3d 15/15,
  v97 29/29 18/18 16/16, v96 2d 67/67 ux 23/23 3d 18/18, v100 ux 15/15, v90 9/9, v91 31/31, v92 6/6+10/10,
  v93 6/6+4/4, verify3d 20/20, layout 41/41, text2d 8/8, polish 9/9, audit 97/97, clinic_audit 42/42, v88 8/8,
  v97 src 15/15, v99 src 17/17, r2_features 34/34. `v96_source` 9/12 FAIL = có sẵn ở HEAD (không phải hồi quy).
  v102 recheck 11/11, v103 recheck 15/15.
- Delivery KHÔNG env **`1Tx43mpDUoqglk-dwnNch`** (grep `127.0.0.1:8010` trong `.next/static .next/server` = rỗng);
  pin `v132_build_audit.cjs` đã cập nhật: `v130` **83/83**, `v131` **42/42**, `v132` **46/46**.

## Change bị loại (bằng chứng hồi quy) — `sceneFilter` debounce trong 3D
Diff worker có thêm `sceneFilter` state + `setTimeout 160ms` (giữ scene 3D không re-tint mỗi ký tự).
- Lần build đầu (`ICZPzMU3MRQiBN5X0d2Ez`): regression `v100_ux3d` **FAIL** "regression: overview canvas idle is
  static (demand loop preserved)" (14/15), 3 lần chạy lại đều FAIL.
- Isolate: revert `sceneFilter` → build `q-hBSXds1ZaQvQI1m8UbP` cho kết quả **lẫn lộn** (1 PASS / 1 FAIL) ⇒
  đây là hồi quy thật do identity `Set` mới ở lần render đầu làm timer 160ms setState sau khi load → repaint canvas.
- Thử sửa seed (`ids: matchIds, filtering`) → vẫn FAIL 3/3 ⇒ **bỏ hẳn `sceneFilter`**, chỉ giữ phần CSS layout
  (thuần class, không chạm state/render path). Build cuối (`OHVs2mt0ee1s61jYOQ1iD`): `v100_ux3d` **15/15 × 3 lần**.
- Vì vậy "3D scene debounce khi gõ search" là việc **còn mở**, cần gate riêng (đo idle-static sau khi gõ) trước khi làm.
