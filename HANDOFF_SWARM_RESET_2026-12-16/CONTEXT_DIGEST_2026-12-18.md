# CONTEXT DIGEST — QueueLess UI/UX/3D (bản nén để mở phiên mới)

Viết 2026-12-18 15:15Z · **cây đã đóng băng** (mọi lane đã stop, không có `.next/lock`, không process nào chạy).
Đây là cửa sổ ngữ cảnh đã nén: chỉ cần đọc file này là tiếp tục được; chi tiết dài ở các file cuối mục 9.

---

## 1. Dự án & ràng buộc cứng

- Repo: `/mnt/d/Hospital-Management-main/Hospital-Management-main` — FastAPI backend + Next.js **16.3.5** (App Router, React 19) frontend ở `frontend/`.
- **KHÔNG có git** → mọi sửa đổi không thể revert. Không tạo `.bak/.orig`.
- **Backend FROZEN** theo lệnh chủ dự án (`DỪNG SWARM NGAY`): không sửa backend, không deploy Render.
- **Không có browser** (`NO_BROWSER`) ⇒ không có LCP/CLS/INP/FPS/ảnh chụp/a11y-tree runtime. Không được claim.
- `npx` hỏng (exit 127) ⇒ dùng `./node_modules/.bin/<tool>` hoặc `node <path>`.
- Coordinator sở hữu `next build`; lane **không** được chạy build, không xoá `.next/lock`, không kill process lane khác.

## 2. Trạng thái hiện tại (đã verify trên cây thật)

| Mục | Giá trị |
|---|---|
| Build cuối | **`BUILD_ID=TUBaGpAN_2DTj9clVc6Be`** — 23 route |
| `tsc --noEmit` | **EXIT 0** |
| `next build` | **EXIT 0** |
| `eslint app components lib --ext .ts,.tsx` | **EXIT 0** (toàn project) |
| Content guard | **OK** — 55 file / 9705 string literal, 0 placeholder PII, 0 mojibake |
| ID guard | `FAIL_DUP=0`, `DANGLING=0` (6 REVIEW = bản backup `.tsx` trong `frontend/.e2e-run/`) |
| Prerender | 19 HTML: 18 trang thật `skip=1 main=1 canonical=1`; `_not-found` skip/main =1, **canonical=0**; `_global-error` 0/0/0 (cố ý) |
| Sitemap | **7 URL** (`/`, `/opds`, `/check-token`, `/sections`, `/clinic-2d`, `/clinic-2d/classic`, `/privacy`) |
| i18n | `lib/i18n.tsx` **3ce1edb5**, parity EN=HI=**672**; `clinic.*` 190 key; 15 EN-both (có chủ ý); placeholder 91 key/130 site; matrix 672×4=2688 call 0 violation; **0 value chứa backtick** |
| Palette | 16 token semantic trong `app/globals.css` (**e0d8e6ad**), hex khớp Tailwind v4 13/13 |
| Tree hash | 56 file (tsx/ts/css) → `0c7803476ff3faf499201f0520c010b84d5962ff5f169aad1e69287b2dcf5902` (snapshot `/tmp/FINAL_SNAPSHOT.txt`) |

## 3. Hash các file chính (16 ký tự đầu)

```
3ce1edb582c24a6a lib/i18n.tsx            66b880e83cf57169 lib/clinic-shared.ts
e0d8e6ad4d8ad2ee app/globals.css         bcad11a34c4d13ae app/clinic-2d/Clinic2DClient.tsx
6ad0f97bc385a9db app/clinic-2d/Clinic3DClient.tsx        63143fbfb40960bf app/clinic-2d/classic/page.tsx
f3dc44cbbcdbedc5 components/SkipLink.tsx 4873da8f6deb3a91 components/LanguageSwitcher.tsx
b80ab36431dfb508 app/layout.tsx          44f12c736d61c252 app/not-found.tsx
24ef0f54d1afb481 app/not-found-body.tsx  b2e42f0e2bf8d551 app/page.tsx
add0023f9694f998 app/sections/page.tsx   c9142a13a329349e app/login/[section]/SectionLoginClient.tsx
da2f8756235caeb4 app/admin/page.tsx      861fb1d809b41160 app/doctor/page.tsx
f9d6b689b8377f7f app/hospital/page.tsx   769805d350a592cd app/queue/[id]/QueueClient.tsx
e2bfd3533234b12c app/register/page.tsx   816b25c23c69a379 app/opds/page.tsx
6cdef7f44e5daf8e app/verify/page.tsx     32b9453e48efa902 app/check-token/page.tsx
89ca7070df0396aa app/privacy/page.tsx    a127596cb69114bb app/sitemap.ts
d6bbaba69c3e1b25 app/robots.ts           76205b89981b887f app/error.tsx
9501580ef79bc352 app/global-error.tsx
```

## 4. Đã hoàn thành (5 việc chủ dự án duyệt + nền trước đó)

**A. `/clinic-2d/classic`** — biến `Clinic2DClient.tsx` (2316 dòng dead code, 0 importer) thành route thật:
skip link + `<main id="main">`, metadata riêng (`Bản đồ phòng khám 2D | QueueLess`), canonical đúng, có trong sitemap.
2D i18n: **137 site / 118 key**, chrome tiếng Việt cứng còn **0**.

**B. Thống nhất màu lỗi về rose** — `red-*` = 0 trong 11 file; sửa contrast kèm theo: hospital banner
rose-600→rose-800 (4.28→7.30:1), register "VERIFIED" emerald-600→700 (3.47→5.4:1).

**C. i18n** —
- clinic: 190 key (`clinic.*`), 3D **179 call/159 key**, 2D **137 site/118 key**.
- `lib/clinic-shared.ts` refactor **phương án B**: `roomStatusText(room,{simulationNote?,t?})`,
  `LIST_SORTS[].labelKey`, `sortLabel(sort,t?)`, type `ClinicTranslator`; không truyền `t` → chuỗi VI y cũ
  (identity 48/48 giữ nguyên), có `t` → dict EN/HI.
- admin/doctor: **178/178 CHROME có key, remaining 0** (174 key đề xuất đã phủ; 15 EN-both có chủ ý).
- Defect dict: 8 value (4 key × EN+HI) có **backtick literal** → đã bỏ; thêm gate "no backtick in values".

**D. Metadata per-route** — 12 `layout.tsx` mới + `generateMetadata` cho `login/[section]`, `queue/[id]`;
`app/layout.tsx` thêm `metadataBase` + canonical `/`. 17/17 route có title/desc/og:url/canonical đúng path.
`_not-found` có title riêng, **bỏ canonical** bằng `alternates: {}` (nếu xoá hẳn key sẽ kế thừa canonical `/`).

**E. Palette 135→14 slot** — token layer 16 biến (`--color-canvas/surface/surface-muted/border/border-strong/
ink/ink-muted/ink-subtle/primary/primary-hover/on-primary/focus/danger/warning/info/success`).
Sweep **EXACT-only** (chỉ thay khi hex khớp tuyệt đối) **~1.100 thay / 15 file**: 2D 141, 3D 172, ops 274,
queue+register 81, public 138, home 85, switcher 4. Mỗi đợt: hex proof 12/12 + contrast before==after + 2 control âm.
`PALETTE_MAPPING.md` có lộ trình; COLLAPSE + token còn thiếu (`emerald-50`, `amber-50`, `slate-700/800/950`) chưa làm.

**Nền đã có từ trước (không lặp lại):** skip link + `<main>` cho 8 trang còn thiếu, `app/error.tsx` +
`app/global-error.tsx` (không lộ stack/secret), WebGL context lost/restored, `aria-current` theo pathname,
`fetchWithTimeout` 30s toàn bộ, chống double-submit, polling dừng sau terminal, không render `detail` thô,
touch target ≥24px, contrast 0 cặp dưới AA, `text-slate-400` override đã bỏ (36 site → slate-500).

## 5. Defect THẬT đã đóng (đáng nhớ, để không tái phát)

1. Chuỗi VI bị thay bằng placeholder PII (`[ADDRESS]`, `[PERSON_NAME]`) — 6 chỗ, đã khôi phục + guard.
2. `app/doctor/page.tsx` thêm `t()` vào trang EN-only → TS2304 làm đỏ 2 build.
3. `TranslationKey` chặt hơn → 5 lỗi TS2345 ở queue/register.
4. `react-hooks/immutability` + `use-before-declare` ở retry mới → chuyển callback sang named function expression.
5. 3D khai `aria-keyshortcuts="f"` + help "f toàn màn hình" nhưng **không có handler** → thêm handler có guard.
6. 2D thiếu Enter (ô tìm kiếm + khi SVG map focus) → thêm; 79 test + 4 control âm.
7. `lib/clinic-shared.ts` sinh chuỗi VI trong live-region → refactor có translator.
8. 8 value i18n có backtick → screen reader đọc backtick.
9. 4 cặp contrast dưới AA (banner hospital, chip hospital, register VERIFIED, emerald-600/white 9 mặt).
10. `id="main"` thiếu ở 8 trang; canonical kế thừa sai ở 404; sitemap thiếu `/clinic-2d/classic`.
11. Dead code 2D 2316 dòng → được route lại thay vì xoá.

## 6. Quyết định đã chốt (đừng mở lại)

- Palette: `bg-emerald-700` (5.48:1) cho CTA/badge chữ trắng; hover 800, active 900.
- Màu lỗi thống nhất **rose** (không phải red).
- Live-region: số cập nhật theo poll dùng `aria-live="off"`; chỉ 1 `role="status"` ở chỗ đổi trạng thái thật.
- KHÔNG thêm key `a11y.mainNav` (1 nav duy nhất không cần nhãn).
- KHÔNG reserve chiều cao cho khối conditional theo session ở Home (đổi 52–180px trống vĩnh viễn cho khách).
- KHÔNG wire skip link toàn cục ở layout (layout không có `<main>`) — mỗi trang tự có.
- `admin`/`doctor` i18n: 15 key lâm sàng/điều phối giữ **EN cả 2 locale** (không đoán nghĩa y khoa).
- Dead key `common.you`, `verify.errorSend` **đã xoá**; còn 4 key nhóm (b) chờ lane áp: `clinic.shortWait`,
  `clinic.waitAria`, `clinic.waitAriaBusySuffix`, `clinic.waitAriaNoQueueSuffix`.
- `_not-found`: không canonical, có `robots noindex` (Next tự thêm).

## 7. Việc còn lại (ưu tiên giảm dần)

1. **4 dead key nhóm (b)**: hoặc 3D/2D áp, hoặc xoá (parity 672 → 668).
2. **Palette COLLAPSE**: cần chủ dự án duyệt trước khi đổi sắc độ (`slate-700/800/950`, `emerald-50/200`,
   `amber-50`, `blue-600/700` hover…) và thêm token còn thiếu; mapping đã có trong `PALETTE_MAPPING.md`.
3. **Dọn `frontend/.e2e-run/`**: có bản backup `.tsx` (không vào build) — nguồn 6 REVIEW của id guard.
4. **Đo runtime thật** khi có browser: LCP/CLS/INP, FPS/frame-time, `renderer.info.render.calls`,
   kiểm context-loss bằng `WEBGL_lose_context` (harness đã chuẩn bị, chưa chạy).
5. i18n cho địa danh clinic (`Cánh Tây`, `Tòa chính`…) — hiện cố ý giữ tiếng Việt (dữ liệu).

## 8. Cách chạy lại kiểm chứng (3 lệnh, ~3 phút)

```bash
cd /mnt/d/Hospital-Management-main/Hospital-Management-main/frontend
node ../HANDOFF_SWARM_RESET_2026-12-16/guards/content_integrity.cjs     # OK, exit 0
node "$JCODE_SCRATCH_DIR/coord/id_integrity.cjs" .                      # FAIL_DUP=0, DANGLING=0
./node_modules/typescript/bin/tsc --noEmit && ./node_modules/.bin/next build && ./node_modules/.bin/eslint app components lib --ext .ts,.tsx
```
Kỳ vọng: tsc/build/eslint EXIT 0; `BUILD_ID` mới; `find .next/server/app -name '*.html'` = 19 file;
`grep -c '<loc>' .next/server/app/sitemap.xml.body` = 7; `_not-found.html` canon=0, skip=1, main=1.

## 9. Bản đồ tài liệu

| File (trong `HANDOFF_SWARM_RESET_2026-12-16/`) | Nội dung |
|---|---|
| `RESUME.md` | điểm vào ngắn (build, hash, luật) |
| `CONTEXT_DIGEST_2026-12-18.md` | **file này** — bản nén cửa sổ ngữ cảnh |
| `HANDOFF_CONTEXT_COMPRESS.md` | §1–§31 lịch sử đầy đủ, 19 defect đầu, incident PII, quyết định |
| `EVALUATION_UI_UX_3D.md` | đánh giá UI 8.5 / UX 8 / 3D 8 + §7 đính chính dead code + §8 cập nhật |
| `guards/content_integrity.cjs` | chặn text bị thay placeholder/mojibake (exit 1 nếu có) |
| `PALETTE_MAPPING.md` | 26 nhóm token cũ → 14 slot, lộ trình sweep theo lane |
| `CLINIC_KEYS_BATCH2.md`, `CLINIC_KEYS_BATCH3_2D.md`, `CLINIC_KEYS_BATCH3_3D.md` | đề xuất key clinic (đã phủ 190 key) |
| `SHARED_I18N_PROPOSAL.md` | so sánh phương án A/B cho `lib/clinic-shared.ts` (đã chọn B) |
| `A11Y_VONG72..96*.md`, `OPS_VONG59..70*.md`, `PUBLIC_VONG62..73*.md`, `CLINIC2D_*.md`, `3D_VONG*.md`, `FOUND_V127/128.md` | báo cáo từng vòng của lane |
| `/home/vuduytien/.jcode/scratch/**` | harness của lane (đọc dict thật, có control âm) |

## 10. Cách gọi lại swarm khi thức dậy

Luật bất biến của swarm: **file-separated ownership**, **đo bằng thực thi** (lệnh + exit + số TRƯỚC/SAU +
hash 16 ký tự), **mọi fix phải có control âm**, `tsc` toàn project 0, eslint file mình 0, **không tự
`next build`**, không xoá `.next/lock`, ai đổi parity i18n phải **báo ngay**, gate phải đọc parity từ dict
(`en.length===hi.length && >=N`) chứ không hardcode, không claim browser.

Tên session bị tái chế liên tục (provider hay cắt stream) ⇒ **lane xác định bằng ownership file**, không bằng tên.
Khi một lane chết giữa vòng: hash file sẽ khác baseline → lane mới phải "kiểm inherit" trước khi làm tiếp
(ví dụ chuẩn: đảo ngược đúng các sửa đổi để tái tạo hash cũ = chứng minh byte-delta).

Thứ tự gọi lại gợi ý:
1. `ux-a11y` (owner `lib/i18n.tsx`, parity 672) — để xử 4 dead key + batch key mới nếu cần.
2. `scene-3d` (owner `Clinic3DClient.tsx` + `clinic3d/**`) và `clinic2d` (owner `Clinic2DClient.tsx`,
   `classic/**`, `clinic2d-data.ts`) — cho palette COLLAPSE nếu chủ dự án duyệt.
3. `ui-foundation` (owner `lib/api|auth|format`, `robots/sitemap`, `layout.tsx` metadata) — vệ sinh metadata/robots.
4. `ui-ops` (admin/doctor/hospital), `ui-public` (opds/verify/check-token/privacy), `ui-queue` (queue/register).
