# A11Y VÒNG 95 — Audit vệ sinh dict + xoá 2 dead key (parity 674 → 672) + Vòng 96 bỏ backtick

Ngày: 2026-12-18 · Lane: UX-A11Y · Không browser, không `next build`, không sửa file lane khác.

## 0. Kết quả cuối

| Hạng mục | Trước v95 | Sau v95 (xoá 2 key) | Sau v96 (bỏ backtick) |
|---|---|---|---|
| `lib/i18n.tsx` sha256 | `bdbcb934…` | `1ed17d56…` | **`3ce1edb5…`** |
| Parity EN / HI | 674 / 674 | **672 / 672** | **672 / 672** |
| enOnly / hiOnly / dup | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 |
| `clinic.*` key | 190 | 190 | 190 |
| Placeholder keys | 91 | 91 | 91 |
| String matrix | 674×4 = 2696 | 672×4 = 2688 | 672×4 = 2688, 0 violation |
| Regression | 62 assertion | 63 assertion, EXIT 0 | **64 assertion, EXIT 0** |
| `tsc --noEmit` toàn project | 0 | 0 | **0** |
| `eslint` 3 file owned | 0 | 0 | **0** |

File KHÔNG chạm: `LanguageSwitcher.tsx` `4873da8f…`, `SkipLink.tsx` `f3dc44cb…`,
`lib/clinic-shared.ts` `66b880e8…`, `app/globals.css` `e0d8e6ad…`.

## 1. Audit vệ sinh (a11y_v95_audit.mjs) — snapshot trước xoá

`keys=674 EN=674 HI=674 dup=0 · files=54 usedLiteral=659 dynamic=9 dead=6`

- **(a) key cũ không ai dùng = 2**: `common.you`, `verify.errorSend` (đã được coordinator duyệt xoá).
- **(b) key mới thêm lane chưa áp = 4** (clinic): `clinic.shortWait`, `clinic.waitAria`,
  `clinic.waitAriaBusySuffix`, `clinic.waitAriaNoQueueSuffix` — **GIỮ**, không xoá.
- **(c) dùng động = 9**: `status.waiting/called/consulting/completed/skipped/cancelled` (6) +
  `login.role.admin/hospital/staff` (3) — map/template, không phải dead.
- EN==HI = 15 (giữ nguyên danh sách EN-both đã biết), placeholder parity mismatch = 0.

## 2. Xoá dead key (v95)

Xoá đúng 4 dòng trong `lib/i18n.tsx` (EN + HI của `common.you`, `verify.errorSend`). Không xoá (b)/(c).
Sau xoá: audit `dead=4`, **(a)=0**, (b)=4 clinic như trên, (c)=9. `a11y_v95_audit.mjs` EXIT 0.

- `a11y_v95_regress.mjs`: **EXIT 0, 63 assertion**; parity 672/672; matrix 672×4 = 2688 call, 0 violation;
  switcher (a)–(d) giữ nguyên (focus `#155dfc` 5.25:1); placeholder 91 key; clinic 190; EN==HI 15;
  guard mới: `common.you` + `verify.errorSend` vắng cả EN+HI+source.
- **Control âm**: chèn lại `common.you` (EN+HI) vào bản sao scratch (`I18N_PATH`) ⇒
  2 FAIL (parity 673≠672; dead-keys-removed), **EXIT 1**. File gốc không đổi.
- `tsc --noEmit` toàn project: **EXIT 0**; `eslint` 3 file owned: **EXIT 0**.

## 3. Vòng 96 — bỏ backtick literal trong 8 giá trị (chỉ sửa value, key giữ nguyên)

Defect 3D v71 phát hiện: 4 key × EN+HI bọc chuỗi bằng backtick literal:

| Key | EN (sau) | HI (sau) |
|---|---|---|
| `clinic.announceViewing` | `Viewing {code} — {name}.` | `{code} — {name} देख रहे हैं।` |
| `clinic.pickerFlyAria` | `Fly to the current room {code} — {name} and return focus to the 3D map frame` | `वर्तमान कक्ष {code} — {name} पर उड़ें और फ़ोकस 3D नक्शा फ़्रेम पर लौटाएँ` |
| `clinic.waitAriaBusySuffix` | `, long queue` | `, लंबी कतार` |
| `clinic.waitAriaNoQueueSuffix` | `, no queue` | `, कोई कतार नहीं` |

Grep lại toàn dict: **0 value còn backtick** (1 backtick duy nhất còn trong file là comment dòng 1554).
Không value nào khác chứa backtick/ký tự điều khiển.

- `a11y_v96_regress.mjs`: **EXIT 0, 64 assertion** (thêm guard `no dict value contains backtick or control chars`:
  0/1344 giá trị). Parity 672/672; enOnly/hiOnly/dup 0; placeholder **91 key / 130 site** (2D/3D đang áp P3
  tại snapshot), noVars=0 MISSING=0 EXTRA=0; matrix 672×4 = 2688, 0 violation; P3+shared 54/54 EN+HI exact.
- **Control âm**: thêm lại backtick vào `clinic.waitAriaBusySuffix` (EN) bản sao scratch ⇒
  2 FAIL (backtick guard; EN exact 53/54), **EXIT 1**. File gốc không đổi.
- `tsc --noEmit` toàn project: **EXIT 0**; `eslint` 3 file owned: **EXIT 0**.

## 4. Tổng kết

- Tổng key: **672** (EN=HI); `clinic.*` **190**; placeholder **91 key / 130 site** (snapshot 15:05Z);
  EN-both **15**; dead còn lại **4** (đều clinic nhóm (b), giữ chờ 2D/3D); dynamic **9**.
- Chỉ `lib/i18n.tsx` bị sửa; không file lane khác bị chạm.
- Artifact: `a11y_v95_audit.mjs`, `a11y_v95_audit_pre.txt`, `a11y_v95_audit_post.txt`,
  `a11y_v95_regress.mjs`, `a11y_v96_regress.mjs`.
