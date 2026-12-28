# RESUME — QueueLess UI/UX/3D (đọc file này trước)

> **Đọc tiếp: `CONTEXT_DIGEST_2026-12-18.md`** (bản nén cửa sổ ngữ cảnh, 163 dòng, tự chứa: state, hash,
> quyết định, việc còn lại, cách gọi lại swarm). File này chỉ là điểm vào ngắn.

**Cây đã đóng băng lúc 15:15Z ngày 2026-12-18**: mọi lane đã stop, không có `.next/lock`, không process nào chạy
(`pgrep next build|uvicorn` rỗng). Sáng mở phiên: `git` không có ⇒ không có gì để revert, đừng xoá gì.

Cập nhật: 2026-12-18 15:12Z — 5 việc chủ dự án duyệt đã xong; build xanh `TUBaGpAN_2DTj9clVc6Be`.

## 0. Mốc mới nhất (thay §1)
- `BUILD_ID=TUBaGpAN_2DTj9clVc6Be`: `TSC 0`, `BUILD 0`, `ESLINT 0`; content guard 55 file/9705 literal OK;
  id guard FAIL_DUP=0; `_not-found` skip=1 main=1 **canon=0**; `clinic-2d` + `classic` canon=1; sitemap 7 loc.
- `lib/i18n.tsx` **3ce1edb5**, parity **672** (`clinic.*` 190 key, 15 EN-both, placeholder 91 key/130 site,
  0 value chứa backtick). `lib/clinic-shared.ts` **66b880e8**. `app/globals.css` **e0d8e6ad**.
- Chi tiết + số đo: `HANDOFF_CONTEXT_COMPRESS.md` §31.

## 1. Build xanh (mốc mới nhất)
- **`BUILD_ID=Je_t3_ncoo4JJsoI8FBTW`** — 23 route; `TSC_EXIT:0`, `BUILD_EXIT:0`, `ESLINT_EXIT:0`.
- 19 HTML prerender: 18 trang thật có `skip=1 main=1 canonical=1`; `_not-found` đã có title riêng; `_global-error` không (cố ý).
- Sitemap **7 URL** (có `/clinic-2d/classic`). Content guard OK. ID guard `FAIL_DUP=0 / DANGLING=0`.
- Không browser ⇒ **không** có LCP/CLS/INP/FPS/ảnh chụp.

## 2. Baseline hash
| File | Hash | Ghi chú |
|---|---|---|
| lib/i18n.tsx | **bdbcb934** | parity EN=HI=**674**; `clinic.*` 190 key; placeholder 91 key/72 site |
| lib/clinic-shared.ts | **66b880e8** | refactor phương án B: `roomStatusText({t?})`, `sortLabel(sort,t?)`, `LIST_SORTS[].labelKey` |
| app/globals.css | **e0d8e6ad** | 16 token semantic (hex khớp Tailwind v4 13/13) |
| app/clinic-2d/Clinic2DClient.tsx | d5fb163d → (đang sửa) | 105 site/91 key; sweep 141 thay |
| app/clinic-2d/Clinic3DClient.tsx | **0b8ad7e7** → (đang sửa) | 130 call/112 key; sweep 172 thay; handler `f`; context-loss |
| app/admin/page.tsx | **da2f8756** | i18n xong 100% chrome (178/178), sweep 274 nhóm |
| app/doctor/page.tsx | **861fb1d8** | như trên |
| app/hospital/page.tsx | **f9d6b689** | sweep; banner rose-800 |
| app/queue/[id]/QueueClient.tsx | **769805d3** | sweep 81 (queue+register) |
| app/register/page.tsx | 3b01534c + fix contrast | "VERIFIED" emerald-700 |
| app/opds / verify / check-token / privacy | 8daef598 / 25ccaa31 / 75339d7a / 9f536977 | sweep public đang chạy |
| app/not-found.tsx / not-found-body.tsx | 7807a0ae / 04b2230b | server metadata + client body |
| components/LanguageSwitcher.tsx | 4873da8f | sweep 4 class |

## 3. Trạng thái 5 việc chủ dự án duyệt
| # | Việc | Trạng thái |
|---|---|---|
| A | `/clinic-2d/classic` | ✅ xong (route + skip/main/canonical + sitemap) |
| B | Lỗi về **rose** | ✅ xong (`red-*`=0, 11 file) |
| C | i18n clinic + admin/doctor | ✅ admin/doctor 174/174 chrome; clinic 190 key (3D/2D đang áp P3 + truyền `t` vào shared) |
| D | Metadata per-route | ✅ xong (17/17 route sạch, `_not-found` xong) |
| E | Palette 135→14 slot | 🟡 token layer + sweep 2D/3D/ops/queue/register/switcher xong; public + home đang chạy; COLLAPSE + token còn thiếu (`emerald-50`, `amber-50`…) để sau khi owner duyệt |

## 4. Luật swarm
- File-separated ownership; không sửa file lane khác; không .bak/.orig.
- Đo bằng thực thi (lệnh + exit + số TRƯỚC/SAU + hash 16 ký tự); mỗi fix có **control âm**.
- `tsc --noEmit` toàn project 0; eslint file mình 0; ai đổi parity phải báo NGAY.
- KHÔNG `next build` (coordinator sở hữu), KHÔNG xoá `.next/lock`, KHÔNG claim browser.
- Gate assert parity phải đọc từ dict (`en.length===hi.length && >=N`), không hardcode.
- Backend FROZEN: chỉ copy DB test, dừng uvicorn lệnh riêng + verify port down.

## 5. Đang mở
1. 3D + 2D: truyền `t` vào `lib/clinic-shared.ts` + áp 46 key P3 (2 lane).
2. Palette sweep: public (4 file) + home (5 file).
3. Dead key `common.you`, `verify.errorSend` — chờ quyết định xoá.
4. `app/not-found.tsx` canonical `/404` — cân nhắc bỏ canonical cho trang 404.
5. Đo runtime thật (LCP/CLS/FPS/draw-call counter) khi có browser.

## 6. Tài liệu
`HANDOFF_CONTEXT_COMPRESS.md` (§1–§30) · `EVALUATION_UI_UX_3D.md` · `guards/content_integrity.cjs` ·
`PALETTE_MAPPING.md` · `CLINIC_KEYS_BATCH2.md`, `CLINIC_KEYS_BATCH3_2D.md`, `CLINIC_KEYS_BATCH3_3D.md` ·
`SHARED_I18N_PROPOSAL.md` · `A11Y_VONG*.md`, `OPS_VONG*.md`, `PUBLIC_VONG*.md`, `CLINIC2D_*.md`, `3D_VONG*.md`.
