# ĐÁNH GIÁ UI / UX / 3D — QueueLess (frontend)

Ngày: 2026-12-18 · Cây FROZEN (lane không ghi file) · Không có browser trong môi trường này.

## 1. FULL TEST (chạy trên cây frozen, log `/tmp/FINAL_FULLTEST.log`)

| Bước | Lệnh | Kết quả |
|---|---|---|
| Content integrity guard | `node HANDOFF.../guards/content_integrity.cjs` | **OK** — 40 file, 7783 string literal, 0 placeholder, 0 mojibake |
| ID integrity | `node coord/id_integrity.cjs .` | **0 trùng id, 0 tham chiếu treo** — 42 file, 51 id, 34 tham chiếu |
| Type check | `tsc --noEmit` | **EXIT 0** |
| Production build | `next build` | **EXIT 0** — 22 route, compile 20.1s, `BUILD_ID=FAiKIDOZCeoQ6hAKQLhgt` |
| Lint | `eslint app components lib --ext .ts,.tsx` | **EXIT 0** (toàn project) |

Cảnh báo duy nhất của build: Next suy ra workspace root do có nhiều lockfile (`turbopack.root`) — cấu hình, không phải lỗi sản phẩm.

**Giới hạn phải nói rõ:** không có browser ⇒ không có số đo LCP/CLS/INP thật, không có ảnh chụp, không có a11y tree runtime. Mọi kết luận dưới đây dựa trên (a) build/type/lint, (b) harness tĩnh của từng lane, (c) đo trực tiếp trên source. Không có tuyên bố "trông đẹp" hay "chạy mượt".

## 2. UI — 8/10

**Mạnh (đo được)**
- Hệ thống style thống nhất bằng Tailwind: 7 token `rounded-*`, 5 token `shadow-*`, 186 điểm responsive (`sm|md|lg|xl:`).
- Focus ring: 474 chỗ `focus-visible:*`, 0 control thiếu chỉ báo (đo AST của lane Public/A11y; ring ≥ 3:1).
- Contrast: 0 cặp text dưới WCAG AA sau khi sửa (Home 12→1 còn 1 là chữ trang trí "404"; Clinic2D 2→0; Public 8→0).
- Touch target: 0 control < 24px (WCAG 2.5.8); control icon-only đạt 44px.
- Trạng thái giao diện có thật trong code: 17 `role="status"`, 15 `role="alert"`, 9 `aria-busy`, 6 skeleton/pulse.
- Bảng dữ liệu: `scope` 14/14, cột số canh phải + `tabular-nums` (admin).
- Chống rung số: `tabular-nums` + `aria-live="off"` cho số cập nhật theo poll (không đọc lại mỗi 4s).

**Yếu (đo được)**
- **Palette loãng**: 46 sắc `bg-*` và 36 sắc `text-*` khác nhau cho 40 file — không có design token tập trung; sửa brand sau này sẽ phải sờ nhiều chỗ.
- **Không có dark mode**: chỉ 1 tham chiếu `dark:` toàn bộ UI.
- **2 trang EN-only**: `admin`, `doctor` (0 `useI18n`), trong khi phần còn lại song ngữ EN/HI.
- **Trang bản đồ phòng khám là tiếng Việt cứng**: đo chính xác, 44 literal tiếng Việt trong JSX nằm **toàn bộ** ở 2 file clinic — `Clinic3DClient.tsx` 20 chuỗi (đang được route, người dùng EN/HI vẫn thấy tiếng Việt: "Xem tất cả phòng", "Phụ trách", "Giờ khám", "Đang tải bản đồ 3D…"…) và `Clinic2DClient.tsx` 22 chuỗi (dead code). Phần còn lại của app **0** literal tiếng Việt chưa qua i18n — tức i18n 310 key phủ tốt, chỉ clinic là vùng chưa phủ.

## 3. UX — 7.5/10

**Mạnh (đo được)**
- Luồng chính có phục hồi: lỗi có `role="alert"`, focus chuyển tới banner khi submit lỗi (0/3→3/3 form Ops), banner có `id` cho `aria-describedby` (0/3→3/3), nút đóng có tên (1/1).
- Phân loại lỗi rõ: 429 → rate-limit, 401/403 → xoá session, 404 → "không tìm thấy", timeout/network → thông điệp riêng; **không render `detail` thô của backend** (36/36 ca, 0 leak).
- Không treo vô hạn: 30s timeout qua `fetchWithTimeout` (24 site) + abort-aware 7/7 (abort khi unmount không hiện lỗi).
- Chống double-submit: 2 click → 1 request; chống resubmit chéo khoá; polling dừng sau trạng thái kết thúc (5/5 → 0 request).
- i18n: parity EN=HI=**310** key, matrix 1240 call 0 vi phạm, switcher đúng `aria-pressed`, HI dùng chữ Devanagari thật (không phải tiếng Việt).
- Thuật ngữ nhất quán sau sửa: luồng huỷ từ "leave"(2)/"cancel"(5) → 1 thuật ngữ duy nhất; nút "Sign out" trùng tên đã được phân biệt bằng accessible name.
- `app/error.tsx` mới: lỗi render bất kỳ có UI thay thế + nút thử lại, **không lộ stack/digest/secret** (11/11 check render thật bằng react-dom/server).

**Yếu (đo được)**
- **7/14 trang thiếu skip link VÀ thiếu `<main>`**: admin, doctor, hospital, queue, register, clinic-2d, clinic-3d. Người dùng bàn phím/AT phải tab qua toàn bộ nav ở các trang này. Đây là gap a11y lớn nhất còn lại.
- Banner/contentinfo hiệu lực 0/14 (mọi `header/footer` nằm trong `<main>`) — sai cấu trúc landmark (mức P2, không phải WCAG AA).
- `nav` ở `/opds` không có nhãn (chấp nhận: chỉ 1 nav/trang; ghi nhận DEFERRED).
- Không có `global-error.tsx` ⇒ lỗi trong chính root layout vẫn rơi về trang mặc định của framework.
- 1 raw `fetch` không timeout còn lại (`app/login:110` region) — nhỏ nhưng là lỗ hổng treo.

## 4. 3D — 8/10

**Mạnh (đo được)**
- Kiến trúc render hợp lý: **~61 GPU draw call** cho cảnh bệnh viện; floor/leaf/pick/chevron/label là instanced (1 draw/nhóm), walls/corridor/outdoor merge theo material, furniture 12 ColorInstance + 10 cây glb.
- Không rò rỉ theo frame: allocations per frame **WALK 8→1, FLY 4→0**; geometry tạo lại mỗi mount **15→2**; dispose đúng 1 lần/resource (18/18 check); dependency churn **0** (có control chứng minh harness đủ nhạy).
- Texture: 8.563 MiB live, 0 texture thừa.
- Trải nghiệm: 2 chế độ camera (overview + journey/walk), fly-to khi chọn phòng, label atlas dùng chung, ribbon đường đi merge.
- Đồng bộ 2D↔3D: 48/48 mã phòng khớp; nhãn "(minh họa)" cho mọi số mô phỏng ở cả 2 bề mặt (2D 6, 3D 8) — **drift BN-2 đã đóng**; 4 helper dùng chung (`sortRooms`, `waitTone`, `LIST_SORTS`, `roomStatusText`) sau khi 3D adopt, 48/48 chuỗi identical.
- A11y 3D: canvas không phải vùng mù — có `aria-describedby` tới mô tả cảnh + hướng dẫn bàn phím, shell là focus proxy có nhãn, có link sang bản 2D.

**Yếu (đo được / đã biết)**
- Tối ưu bị **DEFER có chủ ý**: gộp 10 cây glb (20→2 draw) cần bake matrix + viết lại disposal, và **không verify được visual** trong môi trường không browser.
- Chưa có số đo GPU thật (frame time, FPS, draw call runtime) — 61 draw là ước tính từ spec, không phải counter của WebGL.
- Chưa kiểm `webglcontextrestored` (mất context GPU) và chưa có ErrorBoundary riêng cho scene.
- 2D nặng hơn về DOM: ~743–1223 SVG paint unit (48 ô phòng × glyph chi tiết) — khác bản chất với 3D nhưng là điểm cần theo dõi trên máy yếu.

## 5. Điểm tổng và việc nên làm tiếp (theo thứ tự)

| Hạng | Việc | Lý do |
|---|---|---|
| 1 | Skip link + `<main>` cho 7 trang còn lại (admin, doctor, hospital, queue, register, clinic-2d/3d) | Gap a11y lớn nhất, đã có component `SkipLink` + key sẵn, chi phí thấp |
| 2 | Gộp token màu (46 bg / 36 text → scale có tên) | Sửa brand/contrast sau này nhanh hơn nhiều |
| 3 | `global-error.tsx` + ErrorBoundary cho scene 3D | Che lỗi render/WebGL context loss |
| 4 | i18n cho `admin`/`doctor` (hoặc tuyên bố chính thức EN-only) | Hiện đang nửa vời |
| 5 | Đo runtime thật khi có browser: LCP/CLS/INP, FPS, draw call counter | Mọi đánh giá hiện tại là tĩnh |

## 6. Điều KHÔNG được tuyên bố
Không có: ảnh chụp, video, LCP/CLS/INP, FPS, a11y tree từ screen reader, hay kết luận thẩm mỹ. Điểm 8/7.5/8 là đánh giá trên các chiều **đo được** (build, type, lint, guard, harness, số đo source), không phải "nhìn thấy đẹp".

## 7. ĐÍNH CHÍNH QUAN TRỌNG (phát hiện sau khi đánh giá, đã kiểm độc lập)

**`Clinic2DClient.tsx` là dead code.** `app/clinic-2d/page.tsx` render `<Clinic3DClient />` và không
import 2D ở bất kỳ đâu:

```
$ grep -rn "Clinic2DClient" app components lib --include=*.tsx --include=*.ts
... chỉ có comment tham chiếu trong clinic3d/* và lib/clinic-shared.ts, KHÔNG có import
$ cat app/clinic-2d/page.tsx
import Clinic3DClient from "./Clinic3DClient";
export default function Clinic3DPage() { return <Clinic3DClient />; }
```

Hệ quả cho đánh giá trên:
1. Mục "2D nặng hơn về DOM ~743–1223 SVG paint unit" **không xảy ra ở runtime** — route `/clinic-2d`
   chỉ render 3D. Bỏ mục đó khỏi phần Yếu của 3D; thay bằng: "có 2316 dòng dead code cần quyết định".
2. Toàn bộ công đo trên 2D (contrast 2→0, motion-reduce, keyboard parity 8/8, 28 tổ hợp filter,
   nearest/related, BN-2 8 marker, migrate shared, content audit 161 chuỗi) là **giá trị dự phòng**,
   không phải cải thiện đang phục vụ người dùng — vì surface đó không được route.
3. Text sr-only của khung 3D **không** hứa một trang 2D (nó nói dùng danh sách phòng + bảng bên dưới),
   nên không có tuyên bố sai cho AT. Đã kiểm tại `Clinic3DClient.tsx:751-753`.
4. `lib/clinic-shared.ts` vẫn có giá trị thật: 3D đang dùng `LIST_SORTS`, `sortRooms`, `waitTone`,
   `roomStatusText` (48/48 chuỗi identical), chỉ nhánh `simulationNote` của 2D là chưa dùng.

**Hai phương án, chưa thực hiện (cần chủ dự án quyết):**
- (i) Thêm route `/clinic-2d/classic` render `Clinic2DClient` → biến dead code thành bản đồ 2D nhẹ
  (tốt cho máy yếu / AT / mạng chậm). Chi phí: 1 route file + kiểm trùng id (`clinic-room-*`, `main`).
- (ii) Xoá `Clinic2DClient.tsx` (2316 dòng) sau khi đã chốt không cần. Rủi ro: không có git để khôi phục.

Khuyến nghị: (i) — chi phí thấp, tái dùng đúng phần đã được đo kỹ, và cho người dùng lựa chọn nhẹ/nặng.

---

## 8. CẬP NHẬT SAU VÒNG CẢI THIỆN (2026-12-18 05:04Z) — build `dgwlw8-K2Nchy6iSlxU1d`

Full test cuối trên cây frozen: `CONTENT_INTEGRITY OK` (41 file / 7869 literal) · `TSC_EXIT:0` ·
`BUILD_EXIT:0` (22 route) · `ESLINT_EXIT:0` toàn project · id guard `FAIL_DUP=0, DANGLING=0`
(2 `id="main"` trong QueueClient là 3 nhánh loại trừ, lane đã chứng minh runtime = 1).

### Những gì đã đóng so với đánh giá ban đầu
| Hạng mục ban đầu | Trạng thái mới | Bằng chứng |
|---|---|---|
| 7/14 trang thiếu skip link + `<main>` | **0/14** — 12/13 trang prerender có `skip=1 main=1`; `_global-error` không có là cố ý (thay root layout, có `role=alert`) | grep HTML `.next/server/app/*.html` |
| Không có `global-error.tsx` | **Có** (9501580e, 36/36 check, không lộ stack/secret) | render thật react-dom/server |
| Contrast white-on-emerald-600 3.65–3.77:1 | **Đã sửa 9 mặt** sang emerald-700 (5.36–5.48:1): 3D ×5, doctor ×1, 2D ×3; còn 2 chỗ emerald-600 = icon trắng (non-text, ≥3:1) | grep toàn repo + palette |
| `text-slate-400` chỉ đạt nhờ `!important` | **Đã bỏ override**; 36 call site đổi sang `text-slate-500` (#64748b, 4.76:1) — hết class nói dối | globals.css + 36 file |
| Chip success `emerald-50/emerald-600` = 3.47:1 | **Đã sửa** → emerald-700 (hospital 2 chỗ) | grep |
| Retry banner không có / retry giả | Ops + Queue + Public đã có retry gọi fetch thật, chống spam, focus đúng | harness từng lane |
| Login không timeout, không autofill | `fetchWithTimeout` + 5 attribute autofill | 5 control + 7 mutation |
| 3D không xử lý mất WebGL context | reducer + banner "đang khôi phục" + restore | M1 control + W1-W6 |

### Điểm cập nhật
- **UI 8.5/10** (contrast + class trung thực + 12/13 trang có landmark).
- **UX 8/10** (skip link toàn cục, error boundary 2 tầng, retry/autofill/timeout).
- **3D 8/10** (giữ nguyên; thêm context-loss + skip/main; vẫn thiếu số đo FPS runtime).

### Việc còn lại (chưa làm, cần quyết định)
1. **Dead code `Clinic2DClient.tsx`** (2316 dòng): chọn (i) thêm route `/clinic-2d/classic` hay (ii) xoá. Chưa thực hiện.
2. **Palette 135 token màu → 14 slot** (bug đã đề xuất mapping gộp 87% usage). Cần quyết định trước khi sửa 42 file.
3. **`red` vs `rose` cho error** (D1): 4 file dùng rose, 4 file dùng red — cùng nghĩa, khác sắc.
4. **i18n cho trang clinic** (20 chuỗi VN cứng trên trang 3D đang route) và **admin/doctor** (EN-only).
5. Metadata: 14/16 route dùng title mặc định, 0 canonical, 0 OG riêng (sheep đã đo).
