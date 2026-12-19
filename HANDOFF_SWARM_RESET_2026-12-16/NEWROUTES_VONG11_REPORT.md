# NEWROUTES vòng 11 — tràn ngang do tên bệnh nhân dài không khoảng trắng (F1/F2/F3)

Repo: `/mnt/d/Hospital-Management-main/Hospital-Management-main` (`frontend/`, Next 16 + React 19)
Ngày: 2026-12-19 (UTC)
Phạm vi sửa: **chỉ 3 file** — `frontend/app/journey/page.tsx`, `frontend/app/reception/page.tsx`, `frontend/app/reception/twin/page.tsx`.
Không sửa `lib/i18n.tsx`, `lib/api.ts`, `components/*`; không `next build`, không commit/push, không xoá `.next`; không `.bak/.orig`.

Ghi chú dữ liệu ngoài lane: `lib/i18n.tsx` bị một lane khác sửa giữa phiên (mtime 21:12:39 +07:00, `+4` dòng: thêm `admin.flowUnavailable`, `twin.signalAgoMin`). Baseline của lane lúc 14:11Z là EN=841/HI=841; sau đó là EN=843/HI=843. Lane **không** chạm file này (`git diff` chỉ 3 file lane + i18n do người khác); harness i18n đọc dict thật vẫn PASS: `EN=843 HI=843 missing_hi=0`.

## Nguyên nhân chung và cách sửa

- Grid/flex item mặc định `min-width: auto` → min-content của chuỗi không có khoảng trắng (55 chữ `A`) đẩy cả cột/ô rộng ra; cần `min-w-0` trên item để nó được phép co.
- `overflow-wrap: break-word` **không** tham gia tính intrinsic size; chỉ `overflow-wrap: anywhere` mới làm min-content của từ dài co về 1 ký tự. Vì vậy dùng `[overflow-wrap:anywhere]` (Tailwind 4.3.3 arbitrary property) thay vì chỉ `break-words`.
- Không dùng `overflow-hidden`/`truncate` để che lỗi (gate `NO-CLIP-HACK` kiểm tra điều này).
- Nội dung, thứ tự, aria (`aria-pressed`, `aria-live`, `role="alert"/"status"/"group"`), nhãn nút và key i18n giữ nguyên; chỉ thêm class.

## Bảng file:line → lỗi → sửa → control âm

Control âm chạy bằng `node v11_controls.mjs`: copy 3 file sang `neg_v11`, tiêm lại lỗi (bỏ class), gate `v11_overflow_check.mjs --sources neg_v11` phải exit 1 và FAIL đúng check id; sau đó khôi phục copy, sha256 khớp, `RESTORED_COPY_EXIT=0`. Kết quả: **CONTROLS=33 BAD=0**.

### F1 — `/reception` tràn ngang 390px (grid item 624px, `scrollWidth=648`), tên/token/symptom dài

| File:line (sau sửa) | Lỗi | Sửa | Control âm |
|---|---|---|---|
| `app/reception/page.tsx:393` | Grid item `lg:col-span-4` (form "Issue a token") bị danh sách chờ đẩy rộng 624px | Thêm `min-w-0` cho `<section>` | `F1-GRID4` (bỏ `min-w-0`) → exit 1, FAIL `F1-GRID-ITEMS` |
| `app/reception/page.tsx:492` | Grid item `lg:col-span-8` (Awaiting/Choose room) không co được theo min-content | Thêm `min-w-0` cho `<section>` | `F1-GRID8` → exit 1, FAIL `F1-GRID-ITEMS` |
| `app/reception/page.tsx:363` | Banner `reception.issued` chứa tên dài (55 chữ A) trong `<span>` không break | `<span className="min-w-0 [overflow-wrap:anywhere]">`, thêm `gap-2` cho container | `F1-BANNER` → exit 1, FAIL `F1-BANNER` |
| `app/reception/page.tsx:380` | `loadError` (có thể là message server dài) trong flex alert | `<span className="min-w-0 [overflow-wrap:anywhere]">` | `F1-LOADERR` → exit 1, FAIL `F1-LOADERR` |
| `app/reception/page.tsx:532` | `<li>` hàng "Awaiting assignment" không `min-w-0` | `flex min-w-0 flex-wrap ...` | `F1-AWAIT-META` (bỏ `min-w-0` ở li) → exit 1, FAIL `F1-AWAITING-META` |
| `app/reception/page.tsx:540` | Nút chọn visit (`aria-pressed`) chứa `#token name` không break → đẩy cột | `min-w-0 max-w-full` + `[overflow-wrap:anywhere]` (giữ `aria-pressed`, onClick) | `F1-AWAIT-BTN-W` (bỏ `min-w-0`) và `F1-AWAIT-BTN-B` (bỏ anywhere) → exit 1, FAIL `F1-AWAITING-BTN` |
| `app/reception/page.tsx:552` | Cụm meta + CancelControl cạnh tên dài | `flex min-w-0 flex-wrap items-center gap-2 ...` | `F1-AWAIT-META` → exit 1, FAIL `F1-AWAITING-META` |
| `app/reception/page.tsx:570` | Dòng "For token … {name}" (chọn visit/transfer) không break | `min-w-0` + `[overflow-wrap:anywhere]` trên `<p>` | `F1-FORTOKEN` → exit 1, FAIL `F1-FOR-TOKEN` |
| `app/reception/page.tsx:596` | Card phòng trong `grid gap-3 sm:grid-cols-2` không `min-w-0` | Thêm `min-w-0` vào div card (+ `min-w-0` wrap class template) | `F1-ROOMCARD` → exit 1, FAIL `F1-ROOM-CARDS` |
| `app/reception/page.tsx:602-611` | Hàng mã phòng/tên phòng/meta phòng không wrap; badge trạng thái bị ép | Header `flex min-w-0 ... gap-2`; `<p>` code `min-w-0 [overflow-wrap:anywhere]`; `<p>` roomMeta `min-w-0 [overflow-wrap:anywhere]`; badge `shrink-0` | `F1-ROOMCODE`, `F1-ROOMMETA` → exit 1, FAIL `F1-ROOM-TEXT` |
| `app/reception/page.tsx:669` | Dòng gợi ý transfer (mã phòng) trong li flex | `min-w-0` + `[overflow-wrap:anywhere]` trên `<span>` | `F1-SUGGESTION` → exit 1, FAIL `F1-SUGGESTION` |
| `app/reception/page.tsx:809` | Card "Transfer a waiting visit" (grid item) không `min-w-0` | Thêm `min-w-0` | `F1-WAITCARD` → exit 1, FAIL `F1-ROOM-CARDS` |
| `app/reception/page.tsx:820-824` | Hàng queue phòng `#token name` không wrap, nút bị bóp | `<li>` `flex min-w-0 flex-wrap`; span tên `min-w-0 [overflow-wrap:anywhere]`; span nút `shrink-0` | `F1-WAITLI` (bỏ min-w-0/flex-wrap), `F1-WAITNAME`, `F1-WAITACTIONS` → exit 1, FAIL `F1-WAIT-LI` |
| `app/reception/page.tsx:868-869` | `CancelControl` khi xác nhận: câu hỏi `reception.cancelConfirm` chứa tên dài trong `role="group"` | Group `flex min-w-0 flex-wrap`; câu hỏi `min-w-0 [overflow-wrap:anywhere]` (giữ `role="group"`, 3 nút, nhãn key) | `F1-CANCEL-GRP`, `F1-CANCEL-Q` → exit 1, FAIL `F1-CANCEL-CONFIRM` |

### F2 — `/journey?visit=<id>` tràn ngang cả 390px và 1280px (`scrollWidth=1095/1287`), h2 token rộng 1045px

| File:line (sau sửa) | Lỗi | Sửa | Control âm |
|---|---|---|---|
| `app/journey/page.tsx:228` | Section card header không `min-w-0` | Thêm `min-w-0` cho `<section>` | (cùng F2-TOKEN-HEADER/F2-GRID-ITEMS) |
| `app/journey/page.tsx:229-230` | Flex header `flex-wrap` nhưng div con không `min-w-0` nên min-content tên dài đẩy tràn | Flex div `flex min-w-0 flex-wrap ...`; div con `className="min-w-0"` | `F2-TOKEN-WRAPDIV` (bỏ `min-w-0` div con) → exit 1, FAIL `F2-TOKEN-HEADER` |
| `app/journey/page.tsx:240` | **Offender chính**: `<h2>Token #15 · Nguyễn Thị AAAA…</h2>` không wrap | `min-w-0` + `[overflow-wrap:anywhere]` trên h2 (giữ nguyên key `journey.tokenHeader`) | `F2-TOKEN-H2` → exit 1, FAIL `F2-TOKEN-HEADER` |
| `app/journey/page.tsx:243` | Dòng status + refreshed có thể chứa chuỗi dài | `min-w-0` + `[overflow-wrap:anywhere]` | `F2-STATUS-LINE` → exit 1, FAIL `F2-STATUS-LINE` |
| `app/journey/page.tsx:251` | Badge trạng thái bị ép co khi header dài | Thêm `shrink-0` | `F2-STATUS-BADGE` → exit 1, FAIL `F2-STATUS-LINE` |
| `app/journey/page.tsx:255` | `journey.next_step` (aria-live) có thể chứa tên/mã dài | `min-w-0` + `[overflow-wrap:anywhere]` (giữ `aria-live="polite"`) | `F2-NEXT-STEP` → exit 1, FAIL `F2-NEXT-STEP` |
| `app/journey/page.tsx:261,286` | 2 section trong `grid gap-6 md:grid-cols-2` không `min-w-0` | Thêm `min-w-0` cả 2 | `F2-GRID-SECTION` (bỏ ở section roomHistory) → exit 1, FAIL `F2-GRID-ITEMS` |
| `app/journey/page.tsx:270-274` | Room history row: room_code/room_name/reason không break | `<li>` `min-w-0 ... [overflow-wrap:anywhere]`; 2 `<p>` `min-w-0` + `[overflow-wrap:anywhere]` | `F2-HISTORY` → exit 1, FAIL `F2-HISTORY` |
| `app/journey/page.tsx:293-298` | Milestone row: event type/room_code không co; giờ bị đẩy | `<li>` `flex min-w-0 ...`; span event `min-w-0 [overflow-wrap:anywhere]`; span giờ `shrink-0` | `F2-MILESTONE` → exit 1, FAIL `F2-MILESTONES` |
| `app/journey/page.tsx:200` | Alert span `inputError ?? error` không wrap | `min-w-0 [overflow-wrap:anywhere]` | `F2-ALERT` → exit 1, FAIL `F2-ALERT` |
| `app/journey/page.tsx:145-153` | Header: `signedInAs` (tên/role/phone) có thể dài, flex không wrap | Container `gap-3`; div trái `min-w-0`; div phải `flex min-w-0 flex-wrap justify-end`; span `min-w-0 [overflow-wrap:anywhere]` (giữ `hidden sm:inline`) | `F2-HEADER` → exit 1, FAIL `F2-HEADER` |

### F3 — `/reception/twin`: rà tên phòng/mã phòng/token (đo coordinator hiện OK nhưng thêm phòng thủ)

| File:line (sau sửa) | Lỗi tiềm ẩn | Sửa | Control âm |
|---|---|---|---|
| `app/reception/twin/page.tsx:295-298` | `RoomCard` là grid item (`lg:grid-cols-3`), article + 2 lớp div header không `min-w-0`; h2 `room.code` không wrap | article `min-w-0`; flex header `min-w-0`; div con `min-w-0`; h2 `min-w-0 [overflow-wrap:anywhere]` | `F3-ARTICLE` → exit 1, FAIL `F3-ARTICLE` |
| `app/reception/twin/page.tsx:302` | Tên phòng `room.name` không break | `min-w-0` + `[overflow-wrap:anywhere]` | `F3-NAME` → exit 1, FAIL `F3-ARTICLE` |
| `app/reception/twin/page.tsx:304` | Badge trạng thái bị ép | `shrink-0` | (cùng F3-ARTICLE) |
| `app/reception/twin/page.tsx:310,314,321` | 3 ô `dl grid-cols-3` không `min-w-0` | Thêm `min-w-0` cả 3 | `F3-DLCELL` → exit 1, FAIL `F3-ARTICLE-PARAS` |
| `app/reception/twin/page.tsx:327,332,337` | 3 dòng info (signal/calling/shift) không wrap | `min-w-0` + `[overflow-wrap:anywhere]` | (cùng F3-ARTICLE-PARAS/F3-ALERT) |
| `app/reception/twin/page.tsx:230` | Dòng snapshot + recommended_room_code | `min-w-0` + `[overflow-wrap:anywhere]` | (cùng F3-ALERT) |
| `app/reception/twin/page.tsx:247` | Alert span `error` có thể chứa message dài | `min-w-0` + `[overflow-wrap:anywhere]` | `F3-ERROR` → exit 1, FAIL `F3-ALERT` |

Ghi chú: F3 hiện coordinator đo OK ở 390/1280 vì dữ liệu twin chỉ là mã/tên phòng ngắn; các class trên là phòng thủ khi tên phòng/mã do admin nhập dài.

## Harness mới (scratch, không nằm trong repo)

Thư mục `/home/vuduytien/.jcode/scratch/newroutes`:
- `v11_overflow_check.mjs`: 23 check AST (F1 11, F2 8, F3 3, `NO-CLIP-HACK` 1). Kiểm tra `min-w-0`, `[overflow-wrap:anywhere]`, `shrink-0`, `flex-wrap` trên đúng element/flex/grid cha, có cả kiểm tra không dùng `overflow-hidden/overflow-x-hidden/truncate/whitespace-nowrap`.
- `v11_controls.mjs`: 33 control âm (mỗi class quan trọng bị bỏ hoặc thêm clip hack → gate exit 1 + FAIL đúng id → restore + sha khớp).
- `pre_v11/`: 3 file lấy từ `git show HEAD:…` (sha trùng baseline `0f1bfe0b`/`672d4634`/`05a8b3fd`) để chứng minh gate FAIL trước sửa.

## Kết quả gate (trước → sau)

| Gate | Lệnh / file output | Trước | Sau | Exit sau |
|---|---|---|---|---|
| Overflow v11 (mới) | `node v11_overflow_check.mjs <FE>` → `v11/before_overflow.out`, `v11/after_overflow.out` | `CHECKS=23 FAILURES=22` (exit 1) | `CHECKS=23 FAILURES=0` (23 PASS) | 0 |
| Overflow v11 controls | `node v11_controls.mjs` → `v11/after_controls.out` | — | `CONTROLS=33 BAD=0`, `RESTORED_COPY_EXIT=0` | 0 |
| AST a11y 4 check | `node newroutes_ast_check.mjs <FE>` → `v11/after_ast.out` | `SUMMARY files=3 failed=0` | `SUMMARY files=3 failed=0` (skip-first/href-target/one-main/no-nesting) | 0 |
| Palette proof | `node newroutes_palette_proof.mjs <FE>` → `v11/after_palette.out` | `FAILURES=0` | `FAILURES=0` | 0 |
| i18n đọc dict thật | `node newroutes_i18n_verify_v10.mjs <FE>` → `v11/after_i18n.out` | EN=841 HI=841 (14:11Z) | EN=843 HI=843 (dict do lane khác thêm 2 key), `missing_hi=0`, `FAILURES=0` | 0 |
| v10 hidden check | `node v10_hidden_check.mjs <FE>` → `v11/after_hidden.out` | `CHECKS=10 FAILURES=0` | `CHECKS=10 FAILURES=0` | 0 |
| v10 controls | `node v10_controls.mjs` → `v11/after_v10_controls.out` | `CONTROLS=12 BAD=0` | `CONTROLS=12 BAD=0`, `RESTORED_COPY_EXIT=0` | 0 |
| Content guard | `node v7_content_guard.mjs` → `v11/after_guard.out` | `FILES=68 STRING_LITERALS=10466 HITS=0` | `FILES=68 STRING_LITERALS=10519 HITS=0` | 0 |
| TypeScript | `./node_modules/typescript/bin/tsc --noEmit` (toàn project) → `v11/after_tsc.out` | 0 dòng lỗi | 0 dòng lỗi | 0 |
| ESLint 3 file | `./node_modules/.bin/eslint app/journey/page.tsx app/reception/page.tsx app/reception/twin/page.tsx` → `v11/after_eslint.out` | 0 dòng | 0 dòng | 0 |

Không có browser trong lane này: bằng chứng layout là static/AST + lý do CSS ở trên; coordinator cần chạy lại test browser thật 390×844 và 1280×900 với `name = "Nguyễn Thị " + "A"*55` (kỳ vọng `/reception` `scrollWidth == 390` tại 390px; `/journey?visit=<id>` `scrollWidth == viewport` cả 390 và 1280).

## sha256 (sau sửa)

| File | sha256 |
|---|---|
| `frontend/app/journey/page.tsx` | `320239afe190ae12e065ad23609b839bbc07b89570be192e4c6d7c1bcc1e32e5` |
| `frontend/app/reception/page.tsx` | `3e5de205314d1a847e7f2b1c8189618d180f84c956a9ea73775eabef7b248845` |
| `frontend/app/reception/twin/page.tsx` | `c077c8cc70bc9192b222ce315a605a01bb7093abb7db4fc629514c9f93823eb1` |

`lib/i18n.tsx` (không do lane sửa, thay đổi ngoài lane): `6ac755792bf3e1b3115be17305f7d1c56eb1073908771ba2f7a268c3c32549ca`.

Diff: 3 file, `55 insertions(+), 55 deletions(-)` (chỉ class Tailwind; không đổi nội dung/aria/nút/thứ tự).
