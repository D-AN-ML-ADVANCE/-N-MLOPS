# A11Y VÒNG 97 — Đề xuất i18n 5 route mới + xoá 4 dead key clinic (parity 672 → 668)

Ngày: 2026-12-19 · Lane: **UX-A11Y** · Không browser, không `next build`, không commit/push,
không sửa file lane khác.

## 0. Kết quả cuối

| Hạng mục | v96 | v97 |
|---|---|---|
| `lib/i18n.tsx` sha256 (16 ký tự) | `3ce1edb5…` | **`0073792a…`** |
| Parity EN / HI | 672 / 672 | **668 / 668** |
| enOnly / hiOnly / dup | 0 / 0 / 0 | **0 / 0 / 0** |
| `clinic.*` key | 190 | **186** |
| Placeholder keys toàn dict | 91 | **90** (mất `clinic.waitAria`, có `{code} {name} {mins}`) |
| Placeholder call sites | 91 key / 130 site | **90 key / 130 site**, noVars=0 MISSING=0 EXTRA=0 |
| String matrix | 672×4 = 2688 | **668×4 = 2672 call, 0 violation** |
| Regression | 64 assertion | **65 assertion, EXIT 0** |
| Audit vệ sinh | dead=4 | **dead=0** (a=0, b=0, c=9 dynamic) |
| `tsc --noEmit` toàn project | 0 | **EXIT 0** |
| `eslint` 3 file owned | 0 | **EXIT 0** |
| Control âm | EXIT 1 | **EXIT 1 (3 FAIL)** |

File KHÔNG chạm: `components/LanguageSwitcher.tsx` `4873da8f…`, `components/SkipLink.tsx`
`f3dc44cb…`, `lib/clinic-shared.ts` `66b880e8…`, `app/globals.css` `e0d8e6ad…`.

## 1. Xoá 4 dead key clinic (coordinator duyệt)

Xoá đúng 8 dòng (EN + HI) trong `lib/i18n.tsx`:

| Key | EN đã xoá | HI đã xoá | Placeholder |
|---|---|---|---|
| `clinic.shortWait` | `Wait ~` | `प्रतीक्षा ~` | không |
| `clinic.waitAria` | `{code} — {name}, estimated wait about {mins} min (illustrative figures)` | `{code} — {name}, अनुमानित प्रतीक्षा लगभग {mins} मिनट (उदाहरणात्मक)` | `{code} {name} {mins}` |
| `clinic.waitAriaBusySuffix` | `, long queue` | `, लंबी कतार` | không |
| `clinic.waitAriaNoQueueSuffix` | `, no queue` | `, कोई कतार नहीं` | không |

Bằng chứng 0 site (đọc-only, 66 file live): grep `shortWait|waitAria|roomAria` trong `app/ components/ lib/`
chỉ thấy định nghĩa trong `lib/i18n.tsx`; 2D/3D đều dùng câu trọn `clinic.roomAriaBusy/Wait/NoQueue`
(`Clinic2DClient.tsx:1921–1923`, `Clinic3DClient.tsx:1198–1200`). `audit`: dead=0 sau xoá.

### Regression v97 (65 assertion, EXIT 0)

- Parity 668/668 (gate đọc từ dict: `EXPECT=620+54-6=668`), dup 0/0, no enOnly/hiOnly.
- Guard mới: 4 key clinic vắng EN+HI+source; `clinic.*` 186; clinic placeholder 50 (17+33);
  P3+shared còn 51/51 exact EN+HI; P2 remaining bỏ `clinic.shortWait` còn 44/44 exact.
- Placeholder call sites 90 key / 130 site, noVars=0 MISSING=0 EXTRA=0.
- Matrix 668×2×2 = 2672 call, 0 violation.
- Switcher (a) motion-reduce 1 + transition giữ; (b) outline 2px + offset 2px; (c) aria-label target;
  (d) contrast focus `#155dfc` 5.25:1.
- Backtick/control guard 0/1344 value; 12 hostile keys; vars 7/7; listener/setLocale/404/2×2/skip-link giữ nguyên.

### Control âm

Chèn lại `clinic.shortWait` (EN+HI) vào bản sao scratch `$JCODE_SCRATCH_DIR/i18n_ctrl_v97.tsx`
(`I18N_PATH=…`) ⇒ **3 FAIL** (parity 669≠668; dead-4 absent; clinic 187≠186), **EXIT 1**.
File gốc không đổi (`0073792a…`).

### Typecheck / lint / audit

- `./node_modules/typescript/bin/tsc --noEmit` toàn project: **EXIT 0** (0 dòng).
- `./node_modules/.bin/eslint lib/i18n.tsx components/LanguageSwitcher.tsx components/SkipLink.tsx`: **EXIT 0**.
- `a11y_v95_audit.mjs`: `keys=668 EN=668 HI=668 dup=0`, `usedLiteral=659 dynamic=9 dead=0`,
  EN==HI 15, clinic 186, placeholder 90 key, mismatch 0, **EXIT 0**.

## 2. Đề xuất key 5 route mới (read-only) — `NEWROUTES_KEYS_PROPOSAL.md`

Đã đọc 6 file: `app/journey/page.tsx`, `app/reception/page.tsx`, `app/reception/twin/page.tsx`,
`app/admin/rooms/page.tsx`, `app/admin/RoomShifts.tsx`, `app/doctor/room/page.tsx`. Tất cả **0 `useI18n`**.

- **~216 CHROME occurrence**; **169 key mới đề xuất** (gồm 6 key P3 `rooms.status.*`; nếu bỏ P3 còn 163):
  `journey.*` 21, `reception.*` 50, `twin.*` 28, `roomShifts.*` 24, `doctorRoom.*` 32,
  `rooms.*` 13 (5 shared + 6 status + 2 admin rooms), `common.dismiss` 1.
- **47 key mới có placeholder**; dự kiến parity sau duyệt **837** (hoặc 831 bỏ P3).
- **REUSE** không thêm key: `dept.*` 6, `priority.*` 5, `status.*` 6, `login.signOut`, `hospital.cancel`,
  `hospital.room`, `admin.colService`, `admin.colWaiting`, `card.estWait`, `queue.age`, `queue.priority`,
  `doctor.btnCallNow`, `common.loadingEllipsis`, `common.minutes`.
- Chia lô P1 (tiêu đề/nút/lỗi/trạng thái, ~70 key), P2 (form/aria/empty/banner/hint, ~74 key),
  P3 (map enum `position_status`, 6 key tùy chọn). **Chưa thêm key nào** — chờ duyệt lô.
- Defect ghi nhận: `[PERSON_NAME]` ở `RoomShifts.tsx:29` đã được lane khác sửa thành `Neurology` lúc
  06:59Z; các file đang được lane khác thêm `SkipLink`/palette đồng thời nên số dòng lệch ~+3/+4.

## 3. Artifact

- `a11y_v97_regress.mjs` (65 assertion) · `A11Y_VONG97_REPORT.md` · `NEWROUTES_KEYS_PROPOSAL.md`
- Chỉ `lib/i18n.tsx` bị sửa trong dict; báo parity + hash NGAY: **668 / `0073792a`**.
