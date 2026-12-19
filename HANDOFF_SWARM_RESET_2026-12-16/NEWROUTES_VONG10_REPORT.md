# NEWROUTES vòng 10 — F2 (CancelControl labels) + F4 (network/timeout error copy)

Repo: `/mnt/d/Hospital-Management-main/Hospital-Management-main` (`frontend/`, Next 16 + React 19)
Ngày: 2026-12-19 (UTC)
Phạm vi sửa: **chỉ 3 file** — `frontend/app/journey/page.tsx`, `frontend/app/reception/page.tsx`, `frontend/app/reception/twin/page.tsx`.
Không sửa `lib/i18n.tsx`, `lib/api.ts`, `components/*`; không `next build`, không commit/push, không xoá `.next`.
Dict `lib/i18n.tsx` giữ nguyên: SHA-256 `a671b80343b40ac879acd396e964ccbdce1b9d5d60c659a931ed0bb9ce309743`, EN=838 / HI=838.

## Bảng file:line → lỗi → sửa → control âm

| File:line (sau sửa) | Lỗi | Sửa | Control âm |
|---|---|---|---|
| `app/reception/page.tsx:881` | F2: nút xác nhận trong `CancelControl` dùng `t("hospital.cancel")` ("Cancel"), trùng nút trigger | `t("queue.yesLeave")` ("Yes, cancel token"); giữ nguyên `setConfirming(false); onConfirm(visit);` | `v10_controls.mjs` F2C: đảo về `hospital.cancel` → `v10_hidden_check.mjs` exit 1, FAIL F2C |
| `app/reception/page.tsx:892` | F2: nút huỷ thao tác dùng `t("common.dismiss")` ("Dismiss"), mơ hồ với "Cancel" | `t("queue.keepWaiting")` ("Keep waiting"); giữ nguyên `setConfirming(false); requestAnimationFrame(() => triggerRef.current?.focus());` | F2K: đảo về `common.dismiss` → exit 1 FAIL F2K; F2K2: bỏ `requestAnimationFrame` → exit 1 FAIL F2K |
| `app/reception/page.tsx:859-862` (trigger) | — | Giữ `t("hospital.cancel")` cho nút trigger | F2T: đổi nhãn trigger → exit 1 FAIL F2T |
| `app/reception/page.tsx:870` (câu hỏi) | — | Giữ `reception.cancelConfirm`, không còn `common.dismiss` trong `CancelControl` | F2Q: thay câu hỏi bằng literal → exit 1 FAIL F2Q |
| `app/journey/page.tsx:16,21-25` | F4: helper map lỗi | Import `isNetworkError, isTimeoutError` từ `@/lib/api`; `describeError(err, network, timeout, fallback)`: network → label network, timeout → label timeout, còn lại `err instanceof Error ? err.message : fallback` | F4H-journey: bỏ nhánh `isNetworkError` → exit 1 FAIL F4H-journey |
| `app/journey/page.tsx:81` | F4: `setError(err instanceof Error ? err.message : ...)` hiện "Failed to fetch" | `setError(describeError(err, t("login.errorUnreachable"), t("common.errorTimeout"), t("journey.errorLoad")))` | F4S-journey: đưa lại ternary thô → exit 1 FAIL F4S-journey |
| `app/reception/page.tsx:11,51-55` | F4: helper map lỗi | Import + cùng `describeError` | F4H-reception: bỏ nhánh `isNetworkError` → exit 1 FAIL F4H-reception; F4P: bỏ passthrough `err.message` → exit 1 FAIL F4H-reception |
| `app/reception/page.tsx:121` | F4: `setLoadError` lộ "Failed to fetch" | `describeError(err, t("login.errorUnreachable"), t("common.errorTimeout"), t("reception.errorRoomQueues"))` | F4S-reception: đưa lại ternary thô → exit 1 FAIL F4S-reception |
| `app/reception/page.tsx:185` | F4: banner issue lộ "Failed to fetch" | `describeError(..., t("reception.errorIssue"))` | như trên (gate F4S-reception kiểm cả 6 site + key fallback) |
| `app/reception/page.tsx:216` | F4: banner assign | `describeError(..., t("reception.errorAssign"))` | như trên |
| `app/reception/page.tsx:237` | F4: banner cancel | `describeError(..., t("reception.errorCancel"))` | như trên |
| `app/reception/page.tsx:284` | F4: banner transfer | `describeError(..., t("reception.errorTransfer"))` | như trên |
| `app/reception/page.tsx:756` | F4: `WaitingTransfers` setError lộ "Failed to fetch" | `describeError(..., t("reception.errorRoomQueues"))` | như trên |
| `app/reception/twin/page.tsx:17,27-31` | F4: helper map lỗi | Import + cùng `describeError` | F4H-twin: bỏ nhánh `isTimeoutError` → exit 1 FAIL F4H-twin |
| `app/reception/twin/page.tsx:89` | F4: `setError` lộ "Failed to fetch" | `describeError(err, t("login.errorUnreachable"), t("common.errorTimeout"), t("twin.errorLoad"))` | F4S-twin: đổi fallback sang `twin.snapshot` → exit 1 FAIL F4S-twin |

Ghi chú hành vi:
- HTTP 4xx/5xx (`new Error(serverMessage)` từ `lib/rooms.ts`) không phải `TypeError`/`TimeoutError` → vẫn hiển thị đúng `err.message` của server; non-Error throw → fallback key cũ.
- Không đổi luồng abort/SSE/`refreshSeq`/`inFlight`.
- Không thêm/đổi key i18n; chỉ dùng 4 key sẵn có: `queue.yesLeave`, `queue.keepWaiting`, `login.errorUnreachable`, `common.errorTimeout`.

## Harness mới (scratch, không nằm trong repo)

Thư mục `/home/vuduytien/.jcode/scratch/newroutes`:
- `v10_hidden_check.mjs`: 10 check AST (F4H/F4S cho 3 file + F2T/F2C/F2K/F2Q).
- `v10_controls.mjs`: 12 control âm, mỗi control tiêm lại lỗi vào bản copy `neg_v10` rồi assert gate exit 1 và FAIL đúng check id, sau đó restore copy.
- `newroutes_i18n_verify_v10.mjs`: bản sao `newroutes_i18n_verify_v8.mjs` (v8 giữ nguyên) chỉ cập nhật `EXPECTED` theo 4 key sẵn có xuất hiện thêm ở call-site; cùng logic đọc dict thật EN+HI.

## Kết quả gate (sau sửa)

| Gate | Lệnh / file output | Kết quả | Exit |
|---|---|---|---|
| AST a11y 4 check | `node newroutes_ast_check.mjs <FE>` → `v10_after_ast.out` | 3 file, mỗi file PASS skip-first/href-target/one-main/no-nesting; `SUMMARY files=3 failed=0` | 0 |
| Palette proof | `node newroutes_palette_proof.mjs <FE>` → `v10_after_palette.out` | `FAILURES=0` | 0 |
| i18n đọc dict thật | `node newroutes_i18n_verify_v10.mjs <FE>` → `v10_after_i18n.out` | `EN=838 HI=838`, `missing_hi=0`; journey 27 site/26 key, reception 83 site/65 key, twin 38 site/38 key; `FAILURES=0` | 0 |
| v9 hidden check | `node v9_hidden_check.mjs <FE>` → `v10_after_hidden_v9.out` | `CHECKS=7 FAILURES=0` | 0 |
| v9 controls | `node v9_controls.mjs` → `v10_after_v9_controls.out` | `CONTROLS=7 BAD=0`, `RESTORED_COPY_EXIT=0` | 0 |
| v10 hidden check | `node v10_hidden_check.mjs <FE>` → `v10_after_hidden.out` | `CHECKS=10 FAILURES=0` | 0 |
| v10 controls | `node v10_controls.mjs` → `v10_controls.out` | `CONTROLS=12 BAD=0`, `RESTORED_COPY_EXIT=0` | 0 |
| Content guard 0 placeholder | `node v7_content_guard.mjs` → `v10_after_content_guard.out` | `FILES=68 STRING_LITERALS=10466 HITS=0` | 0 |
| tsc toàn project | `node node_modules/typescript/bin/tsc --noEmit` → `v10_after_tsc.out` | 0 byte output | 0 |
| eslint 3 file | `./node_modules/.bin/eslint app/journey/page.tsx app/reception/page.tsx app/reception/twin/page.tsx` → `v10_after_eslint.out` | 0 byte output | 0 |

Hash dict không đổi: `sha256sum frontend/lib/i18n.tsx` = `a671b80343b40ac879acd396e964ccbdce1b9d5d60c659a931ed0bb9ce309743`.

## SHA-256 3 file (sau sửa)

```
0f1bfe0bec986fb11014a3f613dec04b0bcf35750b624c6206682a06f557f43a  frontend/app/journey/page.tsx
672d463462cfaca607644eb325332f55f3f401629225e1356895b8630fabbc78  frontend/app/reception/page.tsx
05a8b3fd910309575729e2a7f31f32da0b6bf5b1cfcf433be5f84015013da3d3  frontend/app/reception/twin/page.tsx
```

Trước sửa (để đối chiếu):
```
2d188aa0e46f3f24bc5889c2a04ba3c5484a0d4679b145dd368dac4830ae7d3b  frontend/app/journey/page.tsx
70b87eb75e02f905ea9b3f2212d8a3993530c03583fba58e89d8f70c3e9997ce  frontend/app/reception/page.tsx
e6b7de1d6f93c5cde7b69b2d9b8e70e18f25aebcb09ef73ad5092c6363aae66c  frontend/app/reception/twin/page.tsx
```

## Giới hạn

- Không có browser trong lane; kiểm chứng là AST/regex + control âm + tsc/eslint. Coordinator cần test browser thật lại `/reception` (bấm Cancel) và mở `/reception`, `/journey?visit=1` khi backend bị kill để xác nhận copy hiển thị `login.errorUnreachable`.
