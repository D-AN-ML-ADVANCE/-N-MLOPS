# NEWROUTES vòng 9 — Báo cáo

Ngày: 2026-12-19 (UTC 04:54–05:32)
Lane: UI-NEWROUTES (vòng 9), repo `Hospital-Management-main/frontend` (Next 16 + React 19)
Chỉ sửa 3 file: `app/journey/page.tsx`, `app/reception/page.tsx`, `app/reception/twin/page.tsx`.
Không sửa `lib/i18n.tsx` (sha256 vẫn `f1951207e62b415cd28867c488adfb0a97cf424eed0f7b0ffcd194cf80091e2d`, EN=837 HI=837), không sửa `components/*`.
Không `next build`, không commit/push, không xoá `.next`, không browser, không `.bak/.orig`.

## 1. Bảng fix → control âm

| file:line | Lỗi | Sửa | Control âm |
|---|---|---|---|
| `app/journey/page.tsx:129` + `:223-231` | Visit đã `completed`/`cancelled` vẫn hiện badge "NO ROOM ASSIGNED YET" (sai nghĩa vì đã kết thúc/trả phòng) | Thêm `visitIsTerminal = status === "completed" \|\| status === "cancelled"`. Chỉ render `journey.noRoom` khi `!visitIsTerminal`; nếu còn `current_room_code` vẫn render `journey.atRoom`. Không thêm/đổi key i18n (dùng key sẵn có). | V1: đổi `visitIsTerminal = false` → `v9_hidden_check` exit 1, FAIL V1. Khôi phục → exit 0. |
| `app/journey/page.tsx:255-258` | Visit đã kết thúc mà chưa có room history thì câu "No room assigned yet — waiting at reception." cũng sai | Bỏ render `journey.roomHistoryEmpty` khi `visitIsTerminal` (vẫn giữ key, chỉ ẩn dòng sai ngữ cảnh) | Nằm trong cùng nhánh V1 (mutate `visitIsTerminal` gây FAIL V1). |
| `app/reception/page.tsx:7`, `:311`, `:318`, `:328` | `/reception` không có `LanguageSwitcher`, nhân viên không đổi được EN/हिन्दी | Import `LanguageSwitcher` từ `@/components/LanguageSwitcher` (không sửa component), render `<LanguageSwitcher className="shrink-0" />` trong header; header container thêm `flex-wrap ... gap-x-4 gap-y-2`, title block `min-w-0`, right group `min-w-0 flex-wrap justify-end` | V2R: xoá `<LanguageSwitcher ... />` → exit 1 FAIL V2R. V2W: đổi `flex-wrap` → `flex-nowrap` ở header container → exit 1 FAIL V2W. Khôi phục → exit 0. |
| `app/reception/twin/page.tsx:13`, `:173`, `:180`, `:187` | `/reception/twin` không có `LanguageSwitcher` | Tương tự reception: import + `<LanguageSwitcher className="shrink-0" />` + header `flex-wrap`, `min-w-0` hai phía | V2T: xoá switcher → exit 1 FAIL V2T. Khôi phục → exit 0. |
| `app/reception/page.tsx:397`, `:411`, `:427`, `:446`, `:462` | 5 field form intake thiếu `name` (autofill/password manager yếu) | Thêm `name="name"`, `name="age"`, `name="priority"`, `name="phone"`, `name="service"` tương ứng id `reception-*`; không đổi id/label/hành vi | V3: xoá `name="age"` → exit 1 FAIL V3. Khôi phục → exit 0. |
| `app/reception/page.tsx:45`, `:171`, `:525-530` | Bộ lọc service mặc định `general`; chọn/cấp token dịch vụ khác (vd `cardiology`) thì panel phòng vẫn lọc `general` → hiện sai "Nobody is waiting…" và thiếu phòng dịch vụ đó | Thêm `isKnownService()` (type guard `code is string`, chỉ nhận service có trong `SERVICE_OPTIONS`). Khi chọn visit đang chờ: `setSelectedVisitId(visit.id)` + `if (isKnownService(visit.service)) setService(visit.service)`. Ngay sau `createVisit`: `if (isKnownService(created.service)) setService(created.service)`. | V4: xoá auto-set ở onClick chọn visit → exit 1 FAIL V4. V4b: xoá auto-set sau `createVisit` → exit 1 FAIL V4b. Khôi phục → exit 0. |

### State flow bộ lọc service (vì sao "state người dùng thắng")

- `service` là một state duy nhất dùng cho: dropdown dịch vụ form cấp token, `getSnapshot(service)`, `getTransferSuggestions(service)` và select "Service filter".
- Auto-set chỉ xảy ra ở 2 sự kiện người dùng: (1) bấm chọn 1 visit trong danh sách "Awaiting assignment" (`onClick`), (2) ngay sau khi cấp token thành công (`created.service`). Giá trị chỉ được set khi `isKnownService(...)` đúng (nằm trong `SERVICE_OPTIONS`: general, orthopedics, cardiology, dental, neurology, gastro); `null`/lạ không đổi filter.
- Người dùng tự đổi select filter: `onChange={(e) => setService(e.target.value)}` — không có effect nào khác ghi đè `service`. `refresh()` (polling 5s + visibilitychange) không gọi `setService` (harness V4 kiểm tra `refresh` không chứa `setService`), nên lựa chọn của người dùng không bị reset.
- Đổi `service` kích hoạt `useEffect([..., refresh])` với `refresh` phụ thuộc `[service, t]` → tự fetch snapshot/rooms/suggestions cho service mới; stale-response được chặn bằng `seq` + `inFlight` sẵn có.

### Chứng minh mobile 390px (không tràn ngang)

- Header container (cả 2 trang): `flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2` → khi tổng bề rộng title + nav > viewport, nhóm phải xuống dòng thay vì đẩy tràn.
- Nhóm phải: `flex min-w-0 flex-wrap items-center justify-end gap-x-4 gap-y-2` → được phép co (`min-w-0`) và tự wrap từng item (link, switcher, Sign out); title block cũng `min-w-0`.
- `<LanguageSwitcher className="shrink-0" />`: chiều rộng tối thiểu 2 nút `min-w-11` = 2×44px + padding container `p-0.5` (4px) + border (2px) = **94px ≤ 390px**, không có `w-[...]` / `min-w-[...]` cứng nào trong 3 file vượt 390px (harness V2W quét regex → `bigWidths=[]`, `switcherMinPx=94`).
- Trên mobile `<span className="hidden sm:inline">` (Live refreshed / Streaming) vẫn ẩn như cũ, giảm thêm chiều rộng.

## 2. Bằng chứng gate (exit code + số trước/sau)

Scratch: `/home/vuduytien/.jcode/scratch/newroutes/`

| Gate | Lệnh | Trước | Sau | Exit sau |
|---|---|---|---|---|
| AST a11y 4 check (skip-first/href-target/one-main/no-nesting) | `node newroutes_ast_check.mjs <FE>` | `SUMMARY files=3 failed=0` | `SUMMARY files=3 failed=0` | 0 |
| Palette proof + contrast | `node newroutes_palette_proof.mjs <FE>` | `FAILURES=0` | `FAILURES=0` | 0 |
| i18n đọc dict thật EN+HI | `node newroutes_i18n_verify_v8.mjs <FE>` | `EN=837 HI=837`, `FAILURES=0` | `EN=837 HI=837`, `missing_hi=0`, `FAILURES=0` | 0 |
| v8 hidden check | `node v8_hidden_check.mjs <FE>` | `CHECKS=22 FAILURES=0` | `CHECKS=22 FAILURES=0` | 0 |
| v9 hidden check (mới) | `node v9_hidden_check.mjs <FE>` | — | `CHECKS=7 FAILURES=0` | 0 |
| v9 negative controls | `node v9_controls.mjs` | — | `CONTROLS=7 BAD=0`, `RESTORED_COPY_EXIT=0` | 0 |
| Content guard `[PERSON_NAME]` … | `node v7_content_guard.mjs` | `FILES=67 ... HITS=0` | `FILES=68 STRING_LITERALS=10437 HITS=0` | 0 |
| TypeScript toàn project | `./node_modules/typescript/bin/tsc --noEmit` | `TSC_EXIT=0` | `TSC_EXIT=0` (output rỗng) | 0 |
| ESLint 3 file | `./node_modules/.bin/eslint app/journey/page.tsx app/reception/page.tsx app/reception/twin/page.tsx` | (exit 0) | `ESLINT_EXIT=0` (0 warning/error) | 0 |

Lưu ý: lần chạy đồng thời eslint + tsc từng gặp `ENOMEM` của ESLint trên máy 7.6 GiB; đã chạy lại tuần tự riêng từng lệnh và cả hai đều exit 0 (tsc output 0 dòng).

### v9 hidden check chi tiết (sau sửa)

```
PASS V1 :: journey no-room badge hidden for completed/cancelled visits :: flag=true guarded=true noRoomLine=229
PASS V2R :: reception header imports + renders LanguageSwitcher with shrink-0
PASS V2T :: twin header imports + renders LanguageSwitcher with shrink-0
PASS V2W :: reception/twin headers wrap with min-w-0 and no fixed width > 390px :: headerWrap=true rightWrap=true rightMinW0=true bigWidths=[] switcherMinPx=94
PASS V3 :: reception intake form inputs have matching name attributes :: found={"reception-name":"name","reception-age":"age","reception-priority":"priority","reception-phone":"phone","reception-service":"service"} missing=[]
PASS V4 :: reception auto-sets service filter from selected visit; refresh never resets user filter :: helper=true clickAutoSet=true clickLine=525 refreshResets=false
PASS V4b :: reception auto-sets service filter from newly created visit :: helper=true createdAutoSet=true
CHECKS=7 FAILURES=0
```

### v9 control âm chi tiết

```
PASS control V1  -> gate exit=1 flagged=true
PASS control V2R -> gate exit=1 flagged=true
PASS control V2T -> gate exit=1 flagged=true
PASS control V2W -> gate exit=1 flagged=true
PASS control V3  -> gate exit=1 flagged=true
PASS control V4  -> gate exit=1 flagged=true
PASS control V4b -> gate exit=1 flagged=true
RESTORED_COPY_EXIT=0
CONTROLS=7 BAD=0
```

## 3. sha256

| File | Trước | Sau |
|---|---|---|
| `frontend/app/journey/page.tsx` | `ba63c718e5f1bbcec54f163c2b3aa104a26c4d4613b1c80f1714d9a3524e484b` | `2d188aa0e46f3f24bc5889c2a04ba3c5484a0d4679b145dd368dac4830ae7d3b` |
| `frontend/app/reception/page.tsx` | `fb3f2b781ff2b2c7eddc77c4512ae7d380022ce0bd5db894f33505b95658b089` | `70b87eb75e02f905ea9b3f2212d8a3993530c03583fba58e89d8f70c3e9997ce` |
| `frontend/app/reception/twin/page.tsx` | `a65ff92053ac6544db2df4dd3c4ddf85643c4ab97cc43366888cad15ef95858c` | `e6b7de1d6f93c5cde7b69b2d9b8e70e18f25aebcb09ef73ad5092c6363aae66c` |
| `frontend/lib/i18n.tsx` (không sửa) | `f1951207e62b415cd28867c488adfb0a97cf424eed0f7b0ffcd194cf80091e2d` | `f1951207e62b415cd28867c488adfb0a97cf424eed0f7b0ffcd194cf80091e2d` |

## 4. Key i18n

Không thêm/đổi key nào. Không cần coordinator thêm key: các trạng thái completed/cancelled dùng `VISIT_STATUS_KEYS` + label sẵn có, badge "no room" chỉ ẩn khi terminal; cảnh báo rỗng room history cũng ẩn khi terminal. `LanguageSwitcher` tự dùng các key `language.*` đã có trong dict.
