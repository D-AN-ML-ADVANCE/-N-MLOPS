# A11Y vòng 76 — landmark census theo route (lane UX-A11Y)

Snapshot: **2026-12-17 11:19Z**. Read-only toàn bộ `app/`; không browser; không build.
Không sửa file nào; parity giữ 310.

## 0. Phạm vi route

Nguồn: `.next/types/routes.d.ts` — **13 page route** + `/_not-found` = 14 route có HTML.
Metadata route (`robots.txt`, `sitemap.xml`, `opengraph-image`, `favicon.ico`) và 2 route nội bộ
(`_not-found/page`, `_global-error/page` trong manifest) không render landmark → loại khỏi bảng.
Con số "22 route" của build là bảng route nội bộ, không phải 22 trang có landmark.

## 1. Bảng route × 7 landmark (source-level, có scope HTML-AAM)

`header`/`footer` nằm trong `main/article/section/aside` **không phải** banner/contentinfo;
cột banner/contentinfo ghi `effective/scoped`.

| route | main (raw/nested) | nav (nhãn) | banner (eff/scoped) | contentinfo (eff/scoped) | aside | search | skip link |
|---|---|---|---|---|---|---|---|
| `/` | 1/0 | 0 | 0/1 | 0/0 | 0 | 0 | no |
| `/sections` | 1/0 | 0 | 0/1 | 0/0 | 0 | 0 | no |
| `/login/[section]` | 2/0 | 0 | 0/0 | 0/0 | 0 | 0 | no |
| `/queue/[id]` | 3/0 | 0 | 0/0 | 0/0 | 0 | 0 | no |
| `/register` | 1/0 | 0 | 0/0 | 0/0 | 0 | 0 | no |
| `/opds` | 1/0 | 1 (**NO-LABEL** @:314) | 0/1 | 0/1 | 0 | 0 | no |
| `/verify` | 2/0 | 0 | 0/0 | 0/0 | 0 | 0 | no |
| `/check-token` | 1/0 | 0 | 0/1 | 0/0 | 0 | 0 | no |
| `/privacy` | 1/0 | 0 | 0/0 | 0/0 | 0 | 0 | no |
| `/admin` | 1/0 | 0 | 0/1 | 0/0 | 0 | 0 | no |
| `/doctor` | 1/0 | 0 | 0/1 | 0/0 | 0 | 0 | no |
| `/hospital` | 1/0 | 0 | 0/0 | 0/0 | 0 | 0 | no |
| `/clinic-2d` | 2/0 | 1 ("Hành trình khám bệnh chuẩn") | 0/2 | 0/2 | 2 (labeled) | 0 | **yes** (local, VI) |
| `/_not-found` | 1/0 | 0 | 0/0 | 0/0 | 0 | 0 | no |

Không có `main` nằm trong landmark khác (`nested=0` toàn bộ) và không có nav lồng nav.

## 2. Nhiều `<main>` trong source — KHÔNG phải defect runtime

4 route có >1 `<main>` ở source, nhưng tất cả nằm trong nhánh loại trừ lẫn nhau:

| route | các main | nhánh |
|---|---|---|
| `/login/[section]` | `SectionLoginClient.tsx:155`, `:169` | loading return vs nội dung return |
| `/queue/[id]` | `QueueClient.tsx:286`, `:299`, `:348` | loading return / error return / nội dung return |
| `/verify` | `page.tsx:150` + fallback `:27` (main trong attribute `fallback={…}`) | Suspense fallback vs nội dung |
| `/clinic-2d` | `Clinic2DClient.tsx:1322`, `Clinic3DClient.tsx:462` | 2D client vs 3D client (mode toggle) |

Mỗi thời điểm render đúng 1 `<main>`; **không có defect HTML-AAM "multiple main"**.
(Scanner bắt thêm main trong attribute bằng regex bổ sung; main đó là fallback của Suspense.)

## 3. Phát hiện + mức nghiêm trọng

1. **Không route nào có banner/contentinfo hiệu lực (14/14)** — mọi `<header>`/`<footer>` đang nằm
   *trong* `<main>` (`app/page.tsx:117`, `opds:291`, `check-token:76`, `admin:287`, `doctor:413`,
   `clinic-2d:1356` / `clinic-3d:496`, footer `opds:745`, `clinic2d:2307`, `clinic3d:1195`).
   Theo HTML-AAM chúng bị scope, nên danh sách landmark của screen reader chỉ có `main` (+ nav/aside ở
   opds/clinic). **Mức: P2 cấu trúc** (không phải lỗi WCAG AA). Cách sửa: đưa header/footer ra ngoài
   `<main>` ở layout/page tương ứng (lane Home/Public/Ops/Clinic quyết định).
2. **Không có skip link toàn cục (13/14 route)** — chỉ clinic có skip link nội bộ
   ("Bỏ qua đến danh sách phòng", VI). Key `a11y.skipToContent` đã có (EN/HI) nhưng chưa được wire.
   **Mức: P2** (bypass blocks, layout lane).
3. **`/opds` có 1 nav không nhãn** (`app/opds/page.tsx:314`). Một nav duy nhất vẫn hợp lệ
   (`<nav>` tự có role navigation), nhưng nên thêm `aria-label` để phân biệt khi sau này có nav thứ 2.
   **Mức: P3 advisory.** Clinic nav đã có nhãn; không route nào có >1 nav.
4. **Không có `role="search"`/`<search>` ở bất kỳ route nào** — phù hợp vì UI chưa có search toàn cục;
   nếu thêm ô tìm phòng (clinic đã có input) thì cân nhắc bọc `role="search"`.
5. **aside**: chỉ clinic 2D (`:2030`) và 3D (`:928`), cả hai đều `aria-label`; conditional theo mode.
6. Không có nav/landmark trùng lặp không nhãn, không có main lồng landmark.

## 4. Defect ngoài ownership phát hiện trong lúc verify

`./node_modules/.bin/tsc --noEmit` **EXIT 2** (11:34:34Z, chạy lại sau 90 s):
```
app/doctor/page.tsx(547,27): error TS2304: Cannot find name 't'.
```
Nguyên nhân đọc được: bản sửa mới thêm `aria-label={t("hospital.cancel")}` ở `:547` nhưng
`DoctorPortalPage` (`:50`) **không gọi** `useI18n`/không có `t` trong scope. Key `hospital.cancel`
tồn tại (EN/HI). Cách sửa (lane Ops): thêm `import { useI18n } from "@/lib/i18n"` và
`const { t } = useI18n();` trong component, hoặc dùng literal tiếng Anh cho `aria-label`.
Không sửa vì ngoài ownership.

## 5. Quét `[IN HOA]` (yêu cầu riêng của coordinator)

`grep -rnoE '\[[A-Z][A-Z_ ]{2,}\]' app components lib` → **0 match**. Không thấy placeholder
`[ADDRESS]`/`[PERSON_NAME]` trong literal hiển thị.
Hash kiểm: `lib/clinic-shared.ts 408e1857…` (khớp), `Clinic3DClient.tsx` quan sát **f0d269fd…**
(khác `96b0f818` trong DM — file đã bị lane khác sửa tiếp sau tin nhắn; không phải tôi).

## 6. Verify

| Lệnh | Kết quả |
|---|---|
| `node --check a11y_v76_landmark_census.mjs` | PASS |
| `a11y_v76_landmark_census.mjs` | EXIT:0 |
| `a11y_v74_regress.mjs` | EXIT:0, 18 assertion (parity 310, matrix 1240 call 0 violation, switcher a-d) |
| `./node_modules/.bin/tsc --noEmit` | **EXIT:2** — 1 lỗi duy nhất `app/doctor/page.tsx:547` (ngoài ownership, lane Ops đang sửa); 0 lỗi trong 2 file owned |
| `./node_modules/.bin/eslint lib/i18n.tsx components/LanguageSwitcher.tsx` | EXIT:0, 0 output, 64.33 s |
| `next build` | không chạy |

Hash owned không đổi: `lib/i18n.tsx ef04f42f…`, `components/LanguageSwitcher.tsx 74ee70dc…`.
