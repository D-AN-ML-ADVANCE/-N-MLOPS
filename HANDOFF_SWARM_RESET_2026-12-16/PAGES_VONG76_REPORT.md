# UI-PAGES vòng 76 — Báo cáo

Ngày: 2026-12-19 · Lane: UI-PAGES · Repo: `Hospital-Management-main/frontend` (Next.js 16 + React 19, FastAPI FROZEN)

## 1. Phạm vi

File trong ownership đã đọc toàn bộ: `app/page.tsx`, `app/check-token/page.tsx`, `app/opds/page.tsx`, `app/queue/[id]/page.tsx` (+ layout), `app/register/page.tsx`, `app/verify/page.tsx`, `app/sections/page.tsx`, `app/doctor/page.tsx`, `app/hospital/page.tsx`, `app/admin/page.tsx`, `app/privacy/page.tsx`, `app/login/[section]/page.tsx`, `app/login/[section]/SectionLoginClient.tsx`, các `layout.tsx` metadata.

Đã sửa 8 file: `app/page.tsx`, `app/register/page.tsx`, `app/opds/page.tsx`, `app/verify/page.tsx`, `app/doctor/page.tsx`, `app/hospital/page.tsx`, `app/admin/page.tsx`, `app/login/[section]/SectionLoginClient.tsx`.

KHÔNG sửa `lib/*`, `components/*`, `app/layout.tsx`, `app/journey/*`, `app/reception/*`, `app/admin/rooms/*`, `app/admin/RoomShifts.tsx`, `app/doctor/room/*`, `app/clinic-2d/*`, `robots.ts`, `sitemap.ts`. KHÔNG thêm/đổi key `lib/i18n.tsx`. KHÔNG `next build`, KHÔNG commit/push, KHÔNG xoá `.next`, KHÔNG chạy browser (không claim LCP/CLS/INP/FPS/a11y-tree runtime).

Không có file `.bak`/`.orig` nào được tạo.

## 2. Bảng lỗi ẩn → cách sửa → control âm

Line "gốc" là line trước khi sửa (HEAD); "sau" là line trong file hiện tại.

| # | File:line gốc → sau | Đường đi / vì sao là lỗi | Cách sửa | Control âm (mutation → gate FAIL exit 1 → restore) |
|---|---|---|---|---|
| 1 | `doctor/page.tsx:144,358,413` → `:366,423,430` | `handleToggleAvailability`/`handleCallNext`/`handleUpdateStatus` chỉ dựa vào state `actionLoading` (disabled button) — state chưa đổi trong cùng tick, nên double-click/Enter nhanh có thể gửi **2 PUT** (Call Next gọi 2 bệnh nhân, skip/complete 2 lần). | Thêm `actionInFlightRef = useRef(false)` đồng bộ: set `true` trước `setActionLoading(true)`, reset trong `finally` của cả 3 handler. | C1 bỏ guard `handleCallNext` → gate FAIL `B1 doctor callNext sets sync ref before state`, exit 1; restore → PASS |
| 2 | `opds/page.tsx:188-189` → `:194`; `admin/page.tsx:229-230` → `:238` | `fetchOpds`/`fetchData` `return` sớm khi `inFlight.current` **trước `try/finally`**. Bấm Refresh khi poll đang bay: `setIsRefreshing(true)` rồi return sớm không có `finally` → nút kẹt `disabled` "Refreshing..." tới tick poll kế (8s/5s) và không refresh thật. | Trong nhánh early-return gọi `setIsRefreshing(false)` trước khi return (poll đang bay sẽ tự settle load). Nút Retry OPDS thêm `disabled={isRefreshing}`. | C2 bỏ `setIsRefreshing(false)` trong opds → gate FAIL `B2 opds in-flight early return clears isRefreshing`, exit 1; restore → PASS |
| 3 | `hospital/page.tsx:395-405, 511-520` → `:405,522` | `await action(...)` rồi **vô điều kiện** `void load()`. Khi action fail, `action()` set error banner; `load()` chạy tiếp, thành công và `setError("")` → banner lỗi biến mất ngay, operator không bao giờ thấy vì sao lưu thất bại. | Lưu `const ok = await action(...)`; chỉ `if (ok) void load();` (deactivate + toggle doctor). Các chỗ khác đã conditional sẵn. | C5 bỏ `if (ok)` ở deactivate → gate FAIL `B3 hospital deactivate only reloads on ok`, exit 1; restore → PASS |
| 4 | `admin/page.tsx:348-376, 475` → `:362-392` | Nút "Export today (CSV)" không có guard/disabled. Double-click tạo 2 request + 2 file tải về; không có trạng thái loading. | Thêm `exportInFlight` ref đồng bộ + state `exporting`; guard đầu `handleExport`, reset trong `finally`; nút `disabled={exporting} aria-busy={exporting}`, label đổi sang `t("common.loading")`. | C3 bỏ guard export → gate FAIL `B8 admin export has sync double-submit guard + disabled UI`, exit 1; restore → PASS |
| 5 | `admin/page.tsx:262` → `:275` | Poll thành công (5s) gọi `setError("")` vô điều kiện → **xoá lỗi export CSV** vừa hiện (khi backend vẫn sống). Người dùng mất thông báo + Retry trước khi kịp đọc. | Chỉ clear khi lỗi chính là lỗi kết nối do poll set: `setError((prev) => (prev === t("admin.errorConnect") ? "" : prev))`. | C4 trả lại `setError("")` → gate FAIL `B8 admin poll success does not wipe export error`, exit 1; restore → PASS |
| 6 | `admin/page.tsx:145-148` → `:145`, `:957` | `fmtWait` hardcode `" min"` (tiếng Anh) → chế độ Hindi bảng vẫn hiện "5 min". | Thêm tham số `minutes: string`, gọi `fmtWait(opd.avg_wait_minutes, t("admin.noWait"), t("common.minutes"))` (key `common.minutes` có sẵn EN+HI). | C7 trả lại `` `${fmtMetric(value)} min` `` → gate FAIL `B6 admin wait label uses translated minutes`, exit 1; restore → PASS |
| 7 | `doctor/page.tsx:180, 379-381, 439-441`; `hospital/page.tsx:198-201` → `doctor:179-182/372-376/434-437`, `hospital:198,205` | Render trực tiếp `data?.detail` / `updated?.detail` / `detail?.detail` (chuỗi tiếng Anh thô từ backend, lệch i18n; convention ở verify/register là map status → key, không lộ internals). | Map sang key có sẵn: `doctor.errorAvailability`, `doctor.errorCallNext`, `doctor.errorUpdateStatus` (kèm `{action}`), `hospital.errorSave`. Không thêm key mới. | C13 khôi phục `updated.detail` trong doctor → gate FAIL `B4 app/doctor/page.tsx never renders raw API detail string`, exit 1; restore → PASS |
| 8 | `doctor/page.tsx:528-530` → `:528` | Trang staff console **không có `<h1>`** (heading đầu tiên là `<h3>` ở empty state) → heading order skip, thiếu tiêu đề trang. | Đổi `<p>` subtitle trong header thành `<h1>` cùng class giữ nguyên thị giác, dùng key có sẵn `doctor.subtitle`. Cây heading mới: h1 → h2 → h3 → h4. | C10 đổi lại `h1`→`p` → gate FAIL `G2 app/doctor/page.tsx default component has exactly one h1 :: hs=2,3,3,4`, exit 1; restore → PASS |
| 9 | `page.tsx:292-297`, `register/page.tsx:560-565` → `page.tsx:292-297`, `register/page.tsx:559-564` | Link nội bộ `/privacy` là `<a href>` thường → full-page reload, mất SPA navigation; register còn thiếu `import Link`. | Đổi sang `next/link` (`<Link href="/privacy">`), thêm `import Link from "next/link"` vào register. | C6 đổi home lại `<a href="/privacy">` → gate FAIL `G6 app/page.tsx no internal navigation via raw <a>`, exit 1; restore → PASS |
| 10 | 29 nút thiếu `type`: `opds:502,527`; `doctor:559,572,602,651,782,792,802,839,856,866,932,992`; `hospital:256,289,327,346,395,436,469,511,525,577,639,657`; `admin:464,475,491` | `<button>` không chỉ định `type` mặc định là `submit` (rủi ro nếu bọc form sau này; gate yêu cầu explicit `type`). | Thêm `type="button"` cho toàn bộ nút không phải submit (các form submit đã có `type="submit"`). | C14 bỏ `type="button"` nút Refresh OPDS → gate FAIL `G4 app/opds/page.tsx all <button> have type :: total=2 missing=1`, exit 1; restore → PASS |
| 11 | `hospital/page.tsx:421-427` → `:420-428`; modal `:604-607` → `:607-615` | `<label>` "OPD timing" không có `htmlFor`, input không `id` (chỉ `aria-label` trùng) → label không liên kết control. Modal Edit Doctor là `<div>` trần, thiếu `role="dialog"`/`aria-modal`/`aria-labelledby`. | Thêm `htmlFor={`timing-${dept.id}`}` + `id={`timing-${dept.id}`}` (bỏ aria-label trùng). Modal: `role="dialog" aria-modal="true" aria-labelledby="edit-doctor-title"`, `h3 id="edit-doctor-title"`. | C11 bỏ `htmlFor` → gate FAIL `G5 app/hospital/page.tsx every label htmlFor resolves to an id :: no-htmlFor`; C12 bỏ role → gate FAIL `B8 hospital edit modal is a labelled dialog`; cả 2 exit 1; restore → PASS |
| 12 | `login/[section]/SectionLoginClient.tsx:109-166` → `:74,105,128-129`; invalid branch `:168-174` → `:173-181` | `handleSubmit` không có guard đồng bộ — double submit bấm 2 lần vào rate-limit `/auth/staff-login`. Nhánh `!isValid` render thêm một `<main>` thứ hai (thiếu SkipLink/id) trong cùng file → 2 main landmarks. | Thêm `submitInFlight = useRef(false)` (check/set/reset finally), form `aria-busy={busy}`. Nhánh invalid đổi sang `<div role="status">` (đang redirect, không phải trang hoàn chỉnh). | C9 bỏ guard login → gate FAIL `B7 staff login has sync single-flight guard`, exit 1; restore → PASS. Gate G1 xác nhận 1 `<main id="main">` + SkipLink trước main. |
| 13 | `verify/page.tsx:65-66, 293-303, 310-323` → `:68, 288, 298, 314` | `requestOtp` chỉ guard `sending`; trong lúc `verifying` vẫn bấm được Resend hoặc "Change number" → request verify đang bay có thể redirect sau khi user đã đổi số/OTP bị xoá. | Guard `if (sending || verifying) return;`; Resend `disabled={sending || verifying \|\| resendIn > 0}`; Change number `disabled={verifying}`. | C8 bỏ `\|\| verifying` trong requestOtp → gate FAIL `B8 verify blocks resend/change while verifying`, exit 1; restore → PASS |
| 14 | `admin/page.tsx:1138` → `:1178` | `key={`${person.name}-${person.service}`}` có thể trùng nếu 2 nhân sự cùng tên cùng service → React duplicate key. | Thêm index vào key: `${person.name}-${person.service}-${index}`. | Không cần control riêng (thay đổi 1 dòng key list); gate không có check riêng, đã review diff. |

## 3. Gate tĩnh tự viết

File: `/home/vuduytien/.jcode/scratch/pages76/gate.mjs` (chỉ đọc, không ghi file).
Chạy: `node /home/vuduytien/.jcode/scratch/pages76/gate.mjs` → **`CHECKS: 247 FAILURES: 0 GATE_EXIT:0`** (241 PASS lần gate đầu sau khi sửa comment `<main>` trong code) — bản cuối: **247 PASS / 0 FAIL** (`gate-final.out`).

Nhóm kiểm tra:
- **G1** skip-first/main: đúng 1 `<main id="main">`/trang, SkipLink/`href="#main"` đứng trước `<main>`; 2 wrapper (`queue/[id]/page.tsx`, `login/[section]/page.tsx`) không render main/heading riêng.
- **G2** heading order: parse default-export component; đúng 1 `h1`, bắt đầu `h1`, không nhảy cấp > +1 (ví dụ doctor h1→h2→h3→h4; opds component chính h1→h2→h3; helper `OpdCard` h3 hợp lệ dưới h2).
- **G3** id trùng: mọi `id="..."` tĩnh trong từng file không trùng.
- **G4** `type="button"`: mọi `<button>` có `type=` tường minh (đã fix 29 nút).
- **G5** `htmlFor`/`id` + accessible name: mọi `<label>` có `htmlFor` trỏ tới id tồn tại (hỗ trợ template `` `timing-${dept.id}` ``); mọi `input/select/textarea` có `aria-label`/`aria-labelledby` hoặc label gắn id.
- **G6** a11y 4 check: icon-only button có `aria-label`; mọi `<img>` có `alt`; `target="_blank"` có `rel` chứa `noopener`; không link nội bộ bằng `<a href="/...">` thô.
- **G7** live region: trang có `setError/setServerError/setMessage/set(error)` phải có `role="alert|status"` hoặc `aria-live` và một alert role (doctor dynamic `role={... ? "alert" : "status"}` được chấp nhận).
- **G8** palette token: multiset hex/rgb/hsl của từng file hiện tại **phải giống hệt `git show HEAD:frontend/<file>`** → 0 literal màu mới/bị xoá; không đổi class màu chuẩn hoá.
- **G9** i18n: parse thật dict `en` + `hi` từ `lib/i18n.tsx`; kiểm EN/HI parity, không rỗng; mọi key literal (`t("...")` + hằng key trong SECTIONS/TITLE_KEYS...) trong các trang phải tồn tại ở **cả EN và HI**. Không thêm key mới.
- **G10** content guard: 0 `[PERSON_NAME]`, `[ALL_CAPS]`, `TODO`, `FIXME`, `Lorem ipsum`.
- **B1..B8** kiểm tra hành vi cho các fix vòng này (guard ref đồng bộ, clear isRefreshing, conditional load, không raw detail, Link, fmtWait, login guard, verify guard, export guard, error-wipe, dialog, label, h1).

Lưu ý trung thực: lần chạy gate đầu tiên bắt được 1 lỗi thật trong chính bản sửa (`<main>` viết trong comment làm regex đếm 2 main) và 5 false-positive của gate (`attr` không nhận `id` không có giá trị, `role={...}` động, slice quá ngắn 300 ký tự, regex B4 bắt biến `detail` của register dùng để đọc `patient_id`, B4 không bắt `updated.detail`); tất cả đã sửa (comment wording trong file + regex gate) và được chứng minh lại bằng control C13 (`/home/vuduytien/.jcode/scratch/pages76/control-C13.log`).

## 4. Control âm (mutation → gate FAIL exit 1 → restore)

Script chạy tuần tự 14 mutation, backup bản sau-sửa ở `/home/vuduytien/.jcode/scratch/pages76/after/`, restore trong `finally`:

| Control | Mutation | Kết quả |
|---|---|---|
| C1 | Bỏ guard `actionInFlightRef` ở `handleCallNext` | exit 1 — FAIL B1 callNext |
| C2 | Bỏ `setIsRefreshing(false)` early-return OPDS | exit 1 — FAIL B2 opds |
| C3 | Bỏ `if (exportInFlight.current) return false;` | exit 1 — FAIL B8 export |
| C4 | Trả `setError("")` trong poll admin | exit 1 — FAIL B8 error wipe |
| C5 | Bỏ `if (ok)` ở hospital deactivate | exit 1 — FAIL B3 deactivate |
| C6 | Home `/privacy` trở lại `<a href>` | exit 1 — FAIL G6 internal `<a>` |
| C7 | `fmtWait` hardcode `" min"` | exit 1 — FAIL B6 fmtWait |
| C8 | Bỏ `\|\| verifying` trong requestOtp | exit 1 — FAIL B8 verify |
| C9 | Bỏ guard `submitInFlight` login | exit 1 — FAIL B7 login |
| C10 | Đổi `h1` doctor lại `p` | exit 1 — FAIL G2 doctor h1 |
| C11 | Bỏ `htmlFor` label timing hospital | exit 1 — FAIL G5 htmlFor |
| C12 | Bỏ `role="dialog"` modal hospital | exit 1 — FAIL B8 dialog |
| C13 | Khôi phục `updated.detail` trong doctor | exit 1 — FAIL B4 raw detail |
| C14 | Bỏ `type="button"` nút Refresh OPDS | exit 1 — FAIL G4 button type |

**14/14 control đạt** (đều exit 1, restore về bản after, gate lại PASS 247/247).

## 5. TypeScript + ESLint

- `./node_modules/typescript/bin/tsc --noEmit` toàn project → **exit 0**, log rỗng (`scratch/pages76/tsc.log`, `tsc.exit`).
- `./node_modules/.bin/eslint app/page.tsx app/register/page.tsx app/opds/page.tsx app/verify/page.tsx app/doctor/page.tsx app/hospital/page.tsx app/admin/page.tsx "app/login/[section]/SectionLoginClient.tsx"` → **exit 0**, log rỗng (`scratch/pages76/eslint.log`, `eslint.exit`).

## 6. sha256 file sửa (sau khi sửa)

```
39cb32445395dd197c679f3edecbb07563d59aeca11b4413d3bd2b9778bdeb57  app/page.tsx
f0ad3ac08c33e00c6cbbcc9c6114b7a02d3bd5ca5b58b914bf0107fd369bf4a7  app/register/page.tsx
bdf444c047ad4822baf816d569a0ab60c82e86fe03e8b8d229a476079588eb5d  app/opds/page.tsx
b46e54c534ac0c51e2a2eb4074ef0d8a2b1ed29b5bfee74a409256bb138ccad4  app/verify/page.tsx
5de0b7dc94476a66e67a93bab2ec8595a310c7ae430c9a0b0e6bdf785e8d6d23  app/doctor/page.tsx
3c82a13d6c55863a27b04227b8794805b06027d8be0ae93c5a07ab249cabe024  app/hospital/page.tsx
f6bea907c36fd8e337e42be476d18e6d35ac640c7fba1b55f490955d48aabb7e  app/admin/page.tsx
f1cd6468baa9caf44536ad09ce353efacc159cc313790b0fa39e08688f6fcc3b  app/login/[section]/SectionLoginClient.tsx
```

File ownership KHÔNG đổi (hash tham chiếu):
```
32b9453e48efa9025ff80c5d0b2277417bf64609f7eb27cf067c21647846d209  app/check-token/page.tsx
f60387d48539236c6f0ccafd5eb4e42fc018e29f3bd2b3c1ff3c088bcd1f6274  app/queue/[id]/page.tsx
add0023f9694f998affc0407c73d9debf9975d9f7fa4938c4a67c9b020a092ae  app/sections/page.tsx
89ca7070df0396aa4758949758cd737cc70a13c34d9d01152af2545a765dff59  app/privacy/page.tsx
db92700df0db06734fed6610c8eda6d539f0e05178f6e55d52e1ccb0492e09c7  app/login/[section]/page.tsx
```

## 7. i18n keys mới cần coordinator thêm

**Không có.** Mọi chuỗi dùng key đã tồn tại trong cả EN và HI: `common.minutes`, `common.loading`, `doctor.subtitle`, `doctor.errorAvailability`, `doctor.errorCallNext`, `doctor.errorUpdateStatus`, `hospital.errorSave`, `admin.errorConnect`, `admin.noWait`, `common.retry`, `common.retrying`. `lib/i18n.tsx` không bị chạm.

## 8. Artifacts

Thư mục scratch: `/home/vuduytien/.jcode/scratch/pages76/`
- `gate.mjs` (gate tĩnh), `gate-final.out` (247 PASS / 0 FAIL)
- `tsc.log`, `tsc.exit` (0), `eslint.log`, `eslint.exit` (0)
- `control-C13.log`, `after/` (backup bản sau-sửa dùng restore control)
- `gate.out` (lần chạy đầu, ghi nhận 6 lỗi gate/comment đã xử lý)

## 9. Giới hạn

Không có browser trong lane này → **không** tuyên bố số đo LCP/CLS/INP/FPS, ảnh chụp, hay a11y-tree runtime. Mọi bằng chứng là tĩnh (AST-like regex trên source, đọc code, đọc dict i18n thật, tsc, eslint) + control âm mutation. Coordinator cần chạy `next build` và kiểm tra runtime nếu muốn xác nhận hành vi trên trình duyệt.
