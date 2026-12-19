# A11Y VÒNG 98 — Thêm P1 (72 key) cho 5 route mới, chia 3 lần ghi 24/24/24

Ngày: 2026-12-19 · Lane: **UX-A11Y** · Không browser, không `next build`, không commit/push,
không áp key vào file route (chờ lane ui-newroutes/ui-ops), không sửa file lane khác.

## 0. Kết quả theo 3 lần ghi (chỉ sửa `lib/i18n.tsx`)

| Mốc | Key thêm | Parity EN=HI | Placeholder keys (dict) | Sites | Matrix | Regress | Control âm | `lib/i18n.tsx` hash | tsc | eslint |
|---|---:|---:|---:|---:|---|---|---|---|---|---|
| v97 base | — | 668 | 90 | 130 | 668×4 = 2672 | 65 assertion (v97) | — | `0073792a…` | 0 | 0 |
| **Lần 1 (G1)** | +24 | **692** | 97 (+7) | 130 | **692×4 = 2768, 0 violation** | **68 assertion EXIT 0** | **EXIT 1 (2 FAIL)** | **`97fb8a6e…`** | **0** | **0** |
| **Lần 2 (G2)** | +24 | **716** | 102 (+5) | 130 | **716×4 = 2864, 0 violation** | **68 assertion EXIT 0** | **EXIT 1 (2 FAIL)** | **`17c1c898…`** | **0** | **0** |
| **Lần 3 (G3)** | +24 | **740** | 106 (+4) | 130 | **740×4 = 2960, 0 violation** | **68 assertion EXIT 0** | **EXIT 1 (2 FAIL)** | **`9c6deaad…`** | **0** | **0** |

Tổng P1: **72 key** = 24 + 24 + 24 (đúng thứ tự P1 trong `NEWROUTES_KEYS_PROPOSAL.md`, xem §11 file proposal).
enOnly / hiOnly / dup = **0 / 0 / 0** ở cả 3 lần. `clinic.*` giữ 186, clinic placeholder 50,
EN==HI 15, dead (theo audit v95) chưa chạy lại — các key mới sẽ là dead cho tới khi ui-newroutes/ui-ops áp.

File KHÔNG chạm: `components/LanguageSwitcher.tsx` `4873da8f…`, `components/SkipLink.tsx` `f3dc44cb…`,
`lib/clinic-shared.ts` `66b880e8…`, `app/globals.css` `e0d8e6ad…`; 6 file route mới không sửa.

## 1. Phân bổ 3 lần ghi

- **Lần 1 (24)**: 6 key shared `rooms.*` + 10 `journey.*` + 8 `reception.*` đầu
  (kicker/title/issued/errorIssue/sentTo/errorAssign/cancelConfirm/cancelled).
- **Lần 2 (24)**: 12 `reception.*` còn lại của P1 + 8 `twin.*` + 4 `roomShifts.*` đầu.
- **Lần 3 (24)**: 9 `roomShifts.*` còn lại + 15 `doctorRoom.*` P1.
- Danh sách đầy đủ từng key: `NEWROUTES_KEYS_PROPOSAL.md` §11.
- Còn lại **P2 91 key + P3 6 key** — chưa làm theo chỉ đạo.

## 2. Chứng minh mỗi lần

- `a11y_v98_regress.mjs` (env `P1_MAX=24|48|72`, mặc định 72) — 68 assertion:
  - parity gate đọc từ dict `en.length===hi.length && en.length===EXPECT` (668 + prefix);
  - enOnly/hiOnly/dup 0; 65 assertion lõi từ v97 giữ nguyên (clinic 186, 4 dead clinic vắng,
    backtick/control 0/1344, placeholder call sites, hostile keys, vars, P1 dup, 404, 2x2, skip link,
    queue.leave, matrix, switcher (a)–(d) 5.25:1);
  - 3 assertion mới cho lô P1: 24/48/72 key present + EN exact + HI exact + không rỗng/trùng/VI trong EN/
    Devanagari + placeholder parity; số key P1 tương lai chưa thêm (48/24/0); số placeholder keys
    tăng đúng 7/12/16 (tổng 97/102/106).
- **Control âm mỗi lần** (bản sao scratch `I18N_PATH`): xoá 1 key mới (EN+HI) ở mỗi bản sao
  (`rooms.navReception` / `twin.streaming` / `doctorRoom.loadingQueue`) ⇒ **EXIT 1, 2 FAIL**
  (parity lệch 1 + P1 prefix present/enExact/hiExact 23/24, 47/48, 71/72). File gốc không đổi.
- `tsc --noEmit` toàn project **EXIT 0**; `eslint lib/i18n.tsx components/LanguageSwitcher.tsx
  components/SkipLink.tsx` **EXIT 0** sau cả 3 lần.
- Placeholder call sites: 90 → 97 → 102 → **106 key** / site giữ **130**, noVars=0 MISSING=0 EXTRA=0
  (các key mới chưa có call site nên sites không đổi).

## 3. Artifact

- `a11y_v98_regress.mjs` (68 assertion, `P1_MAX` 24/48/72)
- `NEWROUTES_KEYS_PROPOSAL.md` §11 (danh sách P1 3 nhóm)
- `A11Y_VONG98_REPORT.md` (file này)
- Cập nhật cuối: parity **740**, `lib/i18n.tsx` sha256 **`9c6deaad97b8dead`**.
