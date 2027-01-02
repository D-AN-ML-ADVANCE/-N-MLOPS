# NEWROUTES vòng 8 — Săn lỗi ẩn + cải thiện UI/UX (journey / reception / reception twin)

Ngày: 2026-12-19 · Lane: **UI-NEWROUTES** · Repo: `/mnt/d/Hospital-Management-main/Hospital-Management-main`

## 0. Phạm vi & quy tắc

- Chỉ sửa 3 file:
  - `frontend/app/journey/page.tsx`
  - `frontend/app/reception/page.tsx`
  - `frontend/app/reception/twin/page.tsx`
- KHÔNG sửa `frontend/lib/i18n.tsx` (sha256 giữ nguyên `f1951207…`, EN=837, HI=837), KHÔNG sửa `components/*`, `clinic-2d/*`, KHÔNG `next build`, KHÔNG commit/push, KHÔNG xoá `.next`, KHÔNG kill process khác.
- KHÔNG tạo `.bak/.orig` (`find frontend -name '*.bak' -o -name '*.orig'` → rỗng).
- KHÔNG có browser → không claim LCP/CLS/INP/FPS/ảnh chụp/a11y-tree runtime. Toàn bộ bằng chứng là tĩnh: AST/harness, source invariant, số đo palette/contrast, sha256.
- Không thêm/đổi key dict. Chỉ **tái dùng** key sẵn có: `common.retry`, `common.loadingEllipsis`, `common.dismiss` (EN+HI đã có trong dict 837 key). Không cần coordinator thêm key mới.
- Bản gốc trước sửa lưu tại scratch `newroutes/v8_before/` để chạy gate trước/sau.

## 1. Bảng lỗi ẩn (đã chứng minh bằng code + gate trước/sau + control âm)

Ký hiệu control âm: `C-<ID>` ứng với check `<ID>` trong `v8_hidden_check.mjs`; mutation tái tạo lỗi trên bản copy → gate FAIL exit 1 → khôi phục. Chi tiết ở mục 3.

### A. `frontend/app/journey/page.tsx`

| # | Vị trí trước sửa | Đường đi / vì sao là lỗi thật | Sửa | Control âm |
|---|---|---|---|---|
| J1 | 50–66 (`refresh`), 68–80 (effect) | `inFlight` bool toàn cục: khi đổi `visitId` lúc request cũ đang bay, effect gọi `refresh()` mới nhưng bị `if (inFlight.current) return` chặn → không fetch visit mới; response cũ về sau vẫn `setJourney(data)` của visit cũ dù URL đã là visit mới (dữ liệu bệnh nhân sai/lộ chéo). Không có invalidate khi cleanup/unmount; response về muộn vẫn setState. | `refresh(targetId)` + `refreshSeq` monotonic; bỏ qua response khi `seq !== refreshSeq.current`; `inFlight` theo `{id, seq}` nên visit mới không bị chặn; cleanup tăng `refreshSeq` + xoá `inFlight` của visit cũ. | `C-J1` |
| J2 | 19–25, 82–88 | `Number(raw)` / `Number(visitInput)` nhận chuỗi không phải số nguyên dương thuần: `"1e3"`→1000, `"0x10"`→16, `"12.0"`→12; `visitIdFromLocation` cũng dùng cùng logic lỏng. | `parseVisitId(raw)`: `trim()`, chỉ chấp nhận `/^\d+$/`, `Number.isSafeInteger && > 0`; dùng cho cả URL lẫn form. | `C-J2` |
| J3 | 82–93, 158–171 | `error` dùng chung cho lỗi validate và lỗi fetch: sau khi submit visit id sai, poll thành công ≤8s gọi `setError(null)` xoá mất thông báo lỗi validate; lỗi fetch không có nút thử lại; lúc `loading && visitId !== null` không có trạng thái loading riêng; submit lại cùng `visitId` là no-op (`setVisitId` không đổi → effect không chạy) nên không thể retry sau lỗi. | Tách `inputError` khỏi `error` (poll chỉ xoá `error`); thêm nút `common.retry` gọi `refresh(visitId)`; thêm vùng loading (`common.loadingEllipsis`) độc quyền với empty/error; lookup cùng id gọi `refresh(parsed)` trực tiếp; xoá `lastRefreshed` khi lookup mới. | `C-J3` |
| J4 | 110, 137–151, 210, 233 | Thiếu `aria-describedby` cho hint input; vùng chạm input/nút <44px; main không có `scroll-margin` (skip link/focus bị sticky header che); thiếu `aria-busy`; `key={index}` cho assignment/event (khi chèn/đảo phần tử React tái dùng node sai). | `input` + hint id `journey-visit-hint`; `min-h-11` cho input/button/retry; `scroll-mt-24` trên `<main>`; `aria-busy={loading}`; key ghép `${room_code}-${assigned_at}-${index}` / `${type}-${at}-${index}`. | `C-J4` |

### B. `frontend/app/reception/page.tsx`

| # | Vị trí trước sửa | Đường đi / vì sao là lỗi thật | Sửa | Control âm |
|---|---|---|---|---|
| R1 | 126–248 | Không có guard đồng bộ trong handler: nút `disabled={busy}` chỉ tác dụng sau re-render; 2 click liên tiếp trong cùng tick (double-submit) vẫn gọi API 2 lần (issue token/assign/cancel/transfer). | `busyRef` chặn đồng bộ ở đầu cả 4 handler (`handleIntake/Assign/Cancel/Transfer`), set `true` trước `await`, `false` trong `finally`; giữ `disabled={busy}` trên UI. | `C-R1` |
| R2 | 79–102 | `inFlight` bool toàn cục: đổi `service` khi request cũ đang bay → effect mới gọi `refresh()` nhưng bị chặn, phải chờ tới 5s; response cũ (service cũ) về vẫn ghi đè `snapshot/rooms/awaiting/suggestions` cho service mới; không invalidate khi unmount. | `refresh` chụp `svc = service`, `refreshSeq` monotonic; `inFlight` theo `{service, seq}`; bỏ qua kết quả nếu `seq !== refreshSeq.current`; cleanup effect tăng `refreshSeq` + xoá `inFlight`. | `C-R2` |
| R3 | 96–101, 305, 447–453, 505–508, 570–573 | `catch` của refresh nuốt lỗi, không có `loadError`; khi load lần đầu thất bại, `loading=false`, `snapshot=null` → không có thông báo lỗi, lại hiện đồng thời các empty state "No rooms / No one waiting / No suggestion" (trạng thái rỗng gây hiểu nhầm). | Thêm `loadError` + alert `role="alert"` chỉ hiển thị khi `!snapshot` kèm nút `common.retry`; điều kiện loading/error/empty tách bạch (`loading && !snapshot`, `loadError && !snapshot ? null`, rồi mới empty). | `C-R3`, `C-R7`, `C-R7b` |
| R4 | 306–322 | Banner lỗi thao tác (`kind: "error"`) vẫn đặt `role="status"` (polite) → screen reader báo lỗi chậm/nhẹ; nút dismiss `✕` và nút sign-out thiếu `type="button"`. | `role={banner.kind === "error" ? "alert" : "status"}`; thêm `type="button"` cho sign-out/dismiss; dismiss có vùng chạm `min-h-11 min-w-11`. | `C-R4`, `C-A1` |
| R5 | 186–188, 481–484, 700–703 | `handleCancel` dùng `window.confirm` native: chặn main thread, không nhất quán UI/ngôn ngữ, không kiểm soát focus; nút cancel nhỏ (<44px) và không có cơ chế inline xác nhận. | Bỏ `window.confirm`; thêm component `CancelControl` nội tuyến (`role="group"`): bước xác nhận dùng lại `reception.cancelConfirm`, nút xác nhận `hospital.cancel`, huỷ `common.dismiss`; khi huỷ trả focus về nút gốc qua `requestAnimationFrame(() => triggerRef.current?.focus())`; vùng chạm `min-h-11`. | `C-R5` |
| R6 | 643–669, 696–703 | `WaitingTransfers`: `error` không bao giờ được `setError(null)` ở lần fetch thành công → lỗi cũ treo vĩnh viễn; catch từng phòng trả `[]` nên khi tất cả phòng lỗi vẫn hiện "No waiting anywhere" (che lỗi); khi `!snapshot` luôn hiện "Loading rooms..." kể cả khi load đã lỗi/xong; thiếu loading state cho queues ban đầu; nút transfer/cancel không disable khi `busy`. | Phân biệt `ok` từng phòng, nếu tất cả fail → `error`; thành công → `setError(null)`; thêm `queuesLoaded` + `common.loadingEllipsis`; retry riêng (`attempt`) + `role="alert"`; `!snapshot` phân biệt `loading` hay lỗi (`reception.errorRoomQueues`); truyền `busy` để disable nút. | `C-R6` |
| R7 | 126–137 | `age: Number(age)` gửi thẳng: chuỗi rỗng/không hợp lệ → `0`/`NaN` (JSON `NaN`→`null`) tùy fallback trình duyệt; không kiểm tra biên 1..120 ở code. | `const ageNumber = Number(age)`; chặn `!Number.isInteger || <1 || >120` trước khi gọi API (báo banner lỗi `reception.errorIssue`), gửi `age: ageNumber`. | `C-R8` |
| R8 | 292, 318, 430–444, 459–489, 538–545, 603–609 | Nhiều control tương tác <44px (nút cancel/use suggestion/send/dropdown filter); `awaiting` count thay đổi trong heading không được công bố; thiếu `aria-busy` khi đang tải/bận. | `min-h-11` cho các nút/select chính, `min-w-11` nút dismiss; `aria-live="polite"` trên `<h2>` đếm awaiting (chỉ đổi DOM khi số đổi, không spam mỗi poll); `aria-busy={busy || loading}` trên container; `scroll-mt-24` trên `<main>`. | `C-R9` |

### C. `frontend/app/reception/twin/page.tsx`

| # | Vị trí trước sửa | Đường đi / vì sao là lỗi thật | Sửa | Control âm |
|---|---|---|---|---|
| T1 | 94–125, 131–137 | `fallbackTimer` đọc biến state `streaming` từ closure của render đầu (effect cố tình không depend `streaming`) → luôn thấy `false`; tại 6s nó luôn `startPolling()` dù SSE đã chạy → **vừa SSE vừa polling 5s** (double traffic) và `pollTimer` không bao giờ dừng khi có frame. | `streamingRef` phản ánh trạng thái thật (setter helper `setStreamingState`); `onFrame` dừng polling (`stopPolling`) + set ref true; fallback kiểm tra `!streamingRef.current && !abort.signal.aborted` trước khi poll. | `C-T1` |
| T2 | 99–119, 127–137 | Callback `onError`/`onClose`/`onFrame` không kiểm tra `abort.signal.aborted`: sau cleanup/abort vẫn có thể `setState` và `startPolling()` tạo interval mới sau khi đã cleanup → timer rò rỉ; `startPolling` không tự chặn khi aborted. | Guard `if (abort.signal.aborted) return;` ở `onFrame/onError/onClose`; `startPolling` chặn `pollTimer || abort.signal.aborted`. | `C-T2` |
| T3 | 64–78, 131–137 | Cùng lỗi R2: `inFlight` bool toàn cục, đổi `service` lúc request cũ đang bay → bỏ lần fetch mới + snapshot service cũ về sau ghi đè snapshot service mới; cleanup không invalidate. | `refresh` chụp `svc`, `refreshSeq` monotonic, `inFlight` theo `{service, seq}`; bỏ qua kết quả cũ; cleanup tăng `refreshSeq` + xoá `inFlight`. | `C-T3` |
| T4 | 195 | `aria-live="polite"` đặt trên dòng "Snapshot {time} …" cập nhật **mỗi frame SSE** → screen reader đọc lại timestamp liên tục gây ồn. | Bỏ `aria-live` khỏi dòng snapshot; giữ `role="alert"` cho lỗi. | `C-T4` |
| T5 | 207–219 | Khi load lần đầu lỗi: hiện đồng thời `role="alert"` lỗi **và** `twin.empty` (double state); không có nút retry. | `loading && !snapshot` → loading; `error && !snapshot` → chỉ alert (có nút `common.retry` gọi `refresh()`); còn lại mới tới empty/grid. | `C-T5` |
| T6 | 146, 162, 181–186, 207–219 | Sign-out thiếu `type="button"`; select/retry nhỏ; main thiếu scroll-margin; thiếu `aria-busy`. | `type="button"`, `min-h-11`, `scroll-mt-24`, `aria-busy={loading}`. | `C-T6`, `C-A1` |

### D. Quan sát không sửa (ngoài mức chắc chắn, ghi nhận cho coordinator)

- `reception/page.tsx` `applySuggestion()` (trước sửa dòng 250–265) đặt `transferFrom` nhưng đồng thời xoá `transferVisitRow` và `selectedVisitId`; nút "Send here" cần `selectedVisit` nên sau khi bấm suggestion, luồng gợi ý chưa rõ người bệnh nào sẽ được chuyển. Cần spec/backend rõ ràng trước khi đổi hành vi; vòng 8 không tự ý đổi semantic.
- `reception/page.tsx` `handleAssign/handleTransfer` gọi `await refresh()` trong lúc poll cùng service có thể đang bay → `refresh()` bị skip theo thiết kế single-flight, dữ liệu sẽ cập nhật ở nhịp poll ≤5s; không gây sai dữ liệu.

## 2. Bằng chứng gate sau sửa

| Gate | Lệnh | Exit | Kết quả |
|---|---|---:|---|
| Hidden-bug gate (mới) | `node scratch/newroutes/v8_hidden_check.mjs frontend` | **0** | `CHECKS=22 FAILURES=0` (`scratch/newroutes/v8_after_check.out`) |
| Hidden-bug gate trên bản gốc | `node scratch/newroutes/v8_hidden_check.mjs frontend --sources scratch/newroutes/v8_before` | **1** | `CHECKS=22 FAILURES=21` (chỉ `A2` pass: bản gốc không có tabIndex dương) (`v8_before_check.out`) |
| AST a11y 4 check | `node scratch/newroutes/newroutes_ast_check.mjs frontend` | **0** | 3/3 PASS: skip-first/href-target/one-main/no-nesting=true (`v8_ast.out`) |
| Palette proof | `node scratch/newroutes/newroutes_palette_proof.mjs frontend` | **0** | `FAILURES=0`; residual mapped old classes 0 (`v8_palette.out`) |
| i18n đọc dict thật EN+HI (v8) | `node scratch/newroutes/newroutes_i18n_verify_v8.mjs frontend` | **0** | `EN=837 HI=837 missing_hi=0`; journey 25/25, reception 71/71, twin 36/36; `TOTAL_SITES BEFORE=43 AFTER=132 UNIQUE_KEYS=114`; `reason: "reception transfer"` giữ nguyên; `FAILURES=0` (`v8_i18n.out`) |
| Content guard | `node scratch/newroutes/v7_content_guard.mjs` | **0** | `FILES=67 STRING_LITERALS=10349 HITS=0` (`v8_content_guard.out`) |
| Chrome strings | `node scratch/newroutes/newroutes_chrome_strings.mjs frontend` | **0** | `GRAND_TOTAL=1` — chỉ còn `"· map ("` (toạ độ kỹ thuật, phân loại KHÔNG-DỊCH) (`v8_chrome.out`) |
| `tsc --noEmit` toàn project | `cd frontend && ./node_modules/typescript/bin/tsc --noEmit` | **0** | output rỗng (`v8_tsc.out`, task log `TSC_EXIT=0`) |
| eslint 3 file | `cd frontend && ./node_modules/.bin/eslint app/journey/page.tsx app/reception/page.tsx app/reception/twin/page.tsx` | **0** | output rỗng, 0 error 0 warning (`v8_eslint.out`, task log `ESLINT_EXIT=0`) |

Ghi chú i18n: `newroutes_i18n_verify_v8.mjs` = bản v7 cập nhật expected set/count cho 3 key tái dùng mới (`common.retry` × journey/reception×2/twin, `common.loadingEllipsis` × reception; bỏ `rooms.loadingRooms` không còn dùng). Dict `lib/i18n.tsx` không đổi.

## 3. Control âm

### 3.1 Control âm 22 fix lỗi ẩn

Script: `/home/vuduytien/.jcode/scratch/newroutes/v8_controls.mjs` → `v8_controls.out`, process exit 0:

```
PASS control J1  -> gate exit=1 flagged=true
PASS control J2  -> gate exit=1 flagged=true
PASS control J3  -> gate exit=1 flagged=true
PASS control J4  -> gate exit=1 flagged=true
PASS control R1  -> gate exit=1 flagged=true
PASS control R2  -> gate exit=1 flagged=true
PASS control R3  -> gate exit=1 flagged=true
PASS control R4  -> gate exit=1 flagged=true
PASS control R5  -> gate exit=1 flagged=true
PASS control R6  -> gate exit=1 flagged=true
PASS control R7  -> gate exit=1 flagged=true
PASS control R7b -> gate exit=1 flagged=true
PASS control R8  -> gate exit=1 flagged=true
PASS control R9  -> gate exit=1 flagged=true
PASS control T1  -> gate exit=1 flagged=true
PASS control T2  -> gate exit=1 flagged=true
PASS control T3  -> gate exit=1 flagged=true
PASS control T4  -> gate exit=1 flagged=true
PASS control T5  -> gate exit=1 flagged=true
PASS control T6  -> gate exit=1 flagged=true
PASS control A1  -> gate exit=1 flagged=true
PASS control A2  -> gate exit=1 flagged=true
RESTORED_COPY_EXIT=0
CONTROLS=22 BAD=0
```

Mỗi control: copy bản sửa tươi → mutate đúng 1 vị trí tái tạo lỗi → chạy `v8_hidden_check.mjs --sources neg_v8` → xác nhận exit 1 và check tương ứng `FAIL` → khôi phục bản sửa; cuối cùng chạy lại bản khôi phục exit 0.

### 3.2 Control âm i18n v8

- Mutation key sai trên bản copy: `t("common.retry")` → `t("common.retryX")` → exit **1**, `FAIL key "common.retryX" missing in EN dict`, `MISSING=common.retry EXTRA=common.retryX` (`v8_i18n_control.out`).
- Xoá 1 dòng HI `reception.patientName` khỏi bản copy dict → exit **1**, `FAIL dict parity EN=837 != HI=836`, `FAIL HI missing key reception.patientName` (`v8_i18n_control2.out`).
- Chạy lại bản thật sau control: exit **0**, `FAILURES=0` (`v8_i18n.out`).

## 4. sha256

| File | Trước sửa | Sau sửa |
|---|---|---|
| `frontend/app/journey/page.tsx` | `93424e6beea6dde7e8bc7d3e09398ed26587abee94258665d686f3270899c5d3` | `ba63c718e5f1bbcec54f163c2b3aa104a26c4d4613b1c80f1714d9a3524e484b` |
| `frontend/app/reception/page.tsx` | `9b6e77e71920dcc055933f1ee00178f5a975be220135d52bfe5739b183643ad5` | `fb3f2b781ff2b2c7eddc77c4512ae7d380022ce0bd5db894f33505b95658b089` |
| `frontend/app/reception/twin/page.tsx` | `a72dceec4097cc0c59a7f466d7c96f67fc75e49925e5bda56735764dabbfdb03` | `a65ff92053ac6544db2df4dd3c4ddf85643c4ab97cc43366888cad15ef95858c` |
| `frontend/lib/i18n.tsx` (không đổi) | `f1951207e62b415cd28867c488adfb0a97cf424eed0f7b0ffcd194cf80091e2d` | `f1951207e62b415cd28867c488adfb0a97cf424eed0f7b0ffcd194cf80091e2d` |

## 5. Tổng kết i18n sau vòng 8

- Literal `t("…")`: **132** (journey 25, reception 71, twin 36); unique literal key: **114** (không tăng key mới; chỉ tái dùng `common.retry` x4 tổng cộng 3 file, `common.loadingEllipsis` thêm ở reception, `common.dismiss` thêm ở `CancelControl`).
- Dynamic `t()`: 8 (giữ nguyên: journey 1 `visitStatusKey`; reception 5 `o.labelKey`×3, `priorityKey`, `statusKey`; twin 2 `o.labelKey`, `statusKey`).
- Component mới `CancelControl` có `const { t } = useI18n()` riêng (harness scope check pass).
- Không cần key mới từ coordinator.
