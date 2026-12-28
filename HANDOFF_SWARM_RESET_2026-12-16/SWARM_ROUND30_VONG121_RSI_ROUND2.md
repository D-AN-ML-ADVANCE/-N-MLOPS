# SWARM ROUND 30 — VÒNG 121: RSI round 2 (4 lane đo song song) — CLS 0.1353 → 0 và Escape đóng disclosure journey

Ngày: 2026-12-25 · nhánh `tien-feature` · backend FROZEN · chỉ sửa **1 file** frontend
(`frontend/app/clinic-2d/Clinic3DClient.tsx`, +34/−27).

## 0. Cách làm

Yêu cầu: "gọi swarm rule cũ làm tiếp với RSI". Nên vòng này chạy **swarm 4 lane đo song
song** (read-only), rồi coordinator tự quyết định và tự sửa:

| lane | mặt rà | kết quả |
|---|---|---|
| `bird` → `clover` (rerun sau khi server restart) | console / network | **sạch** |
| `bug` | i18n completeness | 0 key thiếu, 10 chuỗi VI hardcode |
| `cat` | perf / motion | **CLS 0.1353 tại 320×568** |
| `chicken` → `sunflower` (verify) | keyboard / focus | **Escape không đóng disclosure** |

Quy ước lane: **chỉ đo**, không build/dev/commit/push/kill/restart, không sửa repo. Toàn bộ
server, build, gate, commit do coordinator làm.

## 1. Lane đo — kết quả (evidence `coord-104/probe_v121_*`)

### 1.1 Console / network (`probe_v121_console_net.out`, `…summary.md`)

8 combo (path `/clinic-2d` + `/clinic-2d/classic` × locale en/hi × viewport 320×568 /
1280×900) = **112 step**, 0 step fail:

| combo | ready | ms | console.error | console.warn | pageerror | requestfailed | response≥400 |
|---|---|---|---|---|---|---|---|
| /clinic-2d en 320×568 | true | 3544 | 0 | 1 | 0 | 0 | 0 |
| /clinic-2d en 1280×900 | true | 2643 | 0 | 1 | 0 | 0 | 0 |
| /clinic-2d hi 320×568 | true | 1874 | 0 | 1 | 0 | 0 | 0 |
| /clinic-2d hi 1280×900 | true | 1332 | 0 | 1 | 0 | 0 | 0 |
| /clinic-2d/classic ×4 | true | 549-821 | 0 | 0 | 0 | 0 | 0 |

Sự kiện duy nhất quan sát được (cả 4 combo 3D): cảnh báo
`THREE.Clock: This module has been deprecated. Please use THREE.Timer instead.`
từ chunk thư viện (`three` r186 qua `@react-three/fiber`). **Không phải code của ta** ⇒
không sửa. Kết luận: console/network **sạch**, không có việc để làm.

### 1.2 i18n (`probe_v121_i18n_complete.out`)

- EN = HI = **843** key; 0 thiếu (a), 0 rỗng (b), 0 trùng (d); 0 key dùng mà không có trong
  dict (e); 186 key `clinic.*`; 15 key HI trùng EN (chấp nhận: tên riêng/thuật ngữ);
  4 key dead (`clinic.waitBadge`, `login.role.admin/hospital/staff`).
- **10 chuỗi tiếng Việt hardcode trong JSX** (g), chủ yếu nhãn SVG bản đồ 2D
  `Clinic2DClient.tsx` dòng 944-976: "CÁNH TÂY — DỊCH VỤ KHÁM", "TÒA NHÀ CHÍNH",
  "★ CỔNG CHÍNH — SẢNH P404", "Bãi xe phía trước · Xe máy / ô tô", "BÃI XE CỨU THƯƠNG",
  "Lối vào cấp cứu (Đông) →", "⇤ Lối thoát hiểm Tây", "⇥ Lối thoát hiểm Đông"…
- **Không sửa** — sửa đúng cách phải thêm key vào `lib/i18n.tsx`, mà rule vòng này là
  không thêm key i18n. Ghi lại thành việc mở chờ quyết định user.
- `lib/i18n.tsx` không bị chạm (sha 6ac75579, vẫn 843 key).

### 1.3 Performance / motion — CLS (`probe_v121_perf_motion.out`)

- 1280×900: 0 long task nặng; mount 2 task (169 + 396ms), idle 0, walk 0; reduced-motion OK.
- **320×568: CLS = 0.1353** (ngưỡng "good" là ≤0.1), 1 entry lúc t≈479ms, 2 nguồn
  `resized_or_moved`:
  - `div` grid `max-w-[1500px] grid-cols-1 …`: y **358.1 → 278.1** (−80px), h 209.9 → 289.9;
  - `button` CTA "Walk the journey": w **193 → 54** (bỏ chữ thành icon tròn).
- Nguyên nhân gốc: `isCompact` khởi tạo `false` (SSR + first paint), rồi một `useEffect` +
  `window.matchMedia("(max-width: 639px)")` mới bật `true` sau hydration ⇒ frame đầu vẽ
  layout desktop rồi 80px sau mới co lại thành compact.

### 1.4 Keyboard / focus (`probe_v121_escape_live.out`)

- 25/25 focus ring đạt, skip-link OK, ring contrast 19.87.
- **Escape không đóng disclosure journey** (bug thật). 6 trial: focus ở nút toggle, trong
  `ol` (step đầu), `body`, `header/main`, focus nút + Escape ×2, focus search input — lần
  nào `aria-expanded` vẫn `true` và `ol` vẫn hiện. Negative control: click toggle và click
  step vẫn đóng đúng ⇒ phép đo không sai, code thiếu thật.
- **aria-live KHÔNG phải bug**: `#clinic-room-result-count` (role=status, polite, hiển thị)
  đổi text thật `48 matching rooms` → `6 matching rooms · Zone: Cánh Tây — Dịch vụ khám` →
  `0 matching rooms · Keyword "xyz" · Zone: …` → `48`. `#clinic3d-live` chỉ dùng cho chọn
  phòng / đổi mode (control: mode toggle → text đổi). ⇒ không cần đổi code, không cần route
  thêm thông báo filter vào `#clinic3d-live`.

## 2. Fix (1 file, `Clinic3DClient.tsx`)

sha16 `2b2de2d2cea1d71d` → **`a4479768891aac35`**; +34/−27.

### 2.1 CLS: xoá `isCompact`, chuyển sang CSS `sm:`

```diff
-  const [isCompact, setIsCompact] = useState(false);
...
-  useEffect(() => { const mq = window.matchMedia("(max-width: 639px)"); onChange...; }, []  // matchMedia + setIsCompact
```

Mọi khác biệt compact trở thành CSS thuần, quyết định **trước first paint** nên không còn
gì để shift:

- search input: `pl-9 pr-12 sm:pr-[104px]` (thay `isCompact ? "pr-12" : "pr-[104px]"`);
- clear-query: `absolute right-1 top-1/2 sm:right-12`;
- clear-filters: `absolute right-1 top-1/2 hidden … sm:flex`;
- disclosure: thêm `sm:hidden`, thêm sibling `<p className="hidden … sm:block">`;
- CTA: `aria-label` luôn có, class `w-11 px-0 sm:w-auto sm:px-4`, nhãn
  `<span className="sr-only sm:not-sr-only">`;
- `ol`: `${journeyNavOpen ? "mt-2 flex" : "hidden sm:flex mt-2"}` — bỏ `flex` ở base để tránh
  xung đột `hidden`/`flex` cùng mức breakpoint.

### 2.2 Escape đóng disclosure

```diff
+  const journeyNavOpenRef = useRef(false);
+  useEffect(() => { journeyNavOpenRef.current = journeyNavOpen; }, [journeyNavOpen]);
...
+      if (e.key === "Escape" && journeyNavOpenRef.current) {
+        e.preventDefault();
+        setJourneyNavOpen(false);
+        return;
+      }
```

Đặt trước nhánh `/` trong window keydown. Dùng ref (không thêm dependency) để listener
`deps []` không phải đăng ký lại mỗi lần mở/đóng.

## 3. Gate `coord-104/gate_v121_cls_escape.py` (14 check)

4 source check (S1 `isCompact` state đã xoá, S2 không còn ternary `isCompact`, S3 `ol` dùng
`sm:flex`, S4 keydown có nhánh Escape) + 10 runtime:

| check | BEFORE (HEAD) | AFTER (fix) |
|---|---|---|
| S1 / S2 / S4 | FAIL ×3 | PASS |
| S3 | PASS | PASS |
| R1 CLS ≤0.05 trong 3000ms @320×568 | **0.1353 FAIL** | **0 PASS** (0 entry) |
| R2 (control chống mù) bơm CTA phình 300px | 0.2201 PASS | 0.2201 PASS |
| R3 Escape đóng disclosure | **aria-expanded=true FAIL** | `aria-expanded=false`, `ol` display none |
| R4a header ≤212px | 208.125 PASS | 208.125 PASS |
| R4b nav collapsed ≤68px | 62 PASS | 62 PASS |
| R4c disclosure ≥44px + aria-expanded=false + aria-controls | PASS | PASS |
| R4d `ol` không render khi collapsed | PASS | PASS |
| R4e CTA ≥44×44 + tên "Walk the journey" | PASS | PASS |
| R4f mở ra 7 pill ≥44px | PASS | PASS |
| R5 0 page error | PASS | PASS |
| **Tổng** | **9 PASS / 5 FAIL** | **14/14 PASS** |

Bằng chứng: `coord-104/gate_v121_before.out` (build dựng lại từ source HEAD,
BUILD_ID `StKL_Zr9Otz2L6709OhVC`), `coord-104/gate_v121_after.out`,
`coord-104/gate_v121_after2.out` (chạy lại trên build dựng từ file fix đã khôi phục:
**14/14**, CLS 0).

Negative control kép:
1. **Gỡ fix** (git checkout HEAD file) → gate đỏ đúng 5 check, R2 vẫn xanh (instrument thấy
   shift thật).
2. **R2 trong gate**: tự bơm phình CTA 300px phải ghi được shift 0.2201 ⇒ nếu CLS=0 thì
   không phải do observer mù.

## 4. Regression 28/28

`coord-104/regression_v121.out` — **28/28 xanh ngay lần đầu** (không flake RAM lần này vì
đã dừng `doctor-plant-llama-cpp-1` trước khi chạy): `v101_takeover` 11/11, `v99_2d` 55/55,
`v97_2d` 29/29, `v96_2d` 67/67, `v100_ux3d` 15/15, `v99_ux3d` 18/18, `v97_ux3d` 18/18,
`v96_ux3d` 23/23, `v99_scene3d` 15/15, `v97_scene3d` 16/16, `v96_scene3d` 18/18,
`v96_source` 15/15, `v97_source` 15/15, `v99_source` 17/17, `v95_ux3d` 9/9,
`v91_walk` 31/31, `v92_longwait` 6/6, `v92_shell` 10/10, `v93_scene_perf` 6/6,
`v93_shell_perf` 4/4, `verify3d` 20/20, `r2_layout` 41/41, `r2_2d_text` 8/8,
`r2_polish` 9/9, `r2_features` 34/34, `audit_batch` 97/97, `clinic_audit` 42/42,
`v88_polish` 8/8.

`tsc --noEmit` 0 dòng (`coord-104/tsc_v121.out`), `eslint` 0 (`coord-104/eslint_v121.out`).

## 5. Delivery

Build delivery (không `NEXT_PUBLIC_API_URL`): **`eXofrmD_b9dP0yc1rJkmc`**,
`grep -rl 127.0.0.1:8010 .next --exclude-dir=dev --exclude-dir=cache` = **0**
(refs còn lại chỉ ở `.next/dev` + `.next/cache` của build dev).

Pin `v132_build_audit.cjs` `BUILD_EXPECTED` cập nhật → chạy 3 audit:
**v130 metadata 83/83 · v131 robots 42/42 · v132 build audit 46/46**
(`coord-104/audit_v13{0,1,2}_final.out`).

Cuối vòng: tsc 0, eslint 0, ports 3000/8010 = `000`, `doctor-plant-llama-cpp-1`
`Up (healthy)`.

## 6. Việc còn mở

1. **10 chuỗi VI hardcode** trong SVG bản đồ 2D (`Clinic2DClient.tsx:944-976`) — cần thêm
   key i18n ⇒ vượt rule vòng này, chờ quyết định user (có thể chấp nhận là nhãn bản đồ).
2. **v114**: HI `clinic.hintTouchShort` dài hơn EN → hoặc rút ngắn chuỗi HI, hoặc nới
   `gate_v99_live.py`; chờ user chọn.
3. `aria-live` filter: **không cần làm gì** — `#clinic-room-result-count` đã thông báo đúng
   (đo được 4 bước text). Nếu sau này muốn gộp vào `#clinic3d-live` thì là việc mỹ phẩm.
