# PUBLIC lane — vòng69: TIMEOUT cho 3 network call (đo, chứng minh, hồi quy)

Owner: ui-public. Ghi 2026-12-18T03:05Z. Repo `.../Hospital-Management-main/frontend`.
Không sửa `lib/i18n.tsx` (285c2e02), không sửa `components/SkipLink.tsx` (f3dc44cb).
Không build, không browser. `.next/lock` absent đầu + cuối.

## 1. ĐO TRƯỚC — trạng thái thật của 3 call site

Brief ghi `opds:196`, `verify:72`, `verify:117` là `fetch(apiUrl(...))` không timeout.
Đo trên cây nhận bàn giao: **không còn lời gọi `fetch(` thô nào trong 4 file owned**.
Cả 3 call site đã là `fetchWithTimeout(apiUrl(...))`, lệch +1 dòng so với brief:

| File | Dòng | Đoạn code thật |
|---|---|---|
| `app/opds/page.tsx` | 197 | `const response = await fetchWithTimeout(apiUrl("/opds"), { signal: controller.signal });` |
| `app/verify/page.tsx` | 73 | `const response = await fetchWithTimeout(apiUrl("/auth/request-otp"), { … body: JSON.stringify({ phone }) });` |
| `app/verify/page.tsx` | 118 | `const response = await fetchWithTimeout(apiUrl("/auth/verify-otp"), { … body: JSON.stringify({ phone, code: otp }) });` |

- Import: `app/opds/page.tsx:5`, `app/verify/page.tsx:5` — `fetchWithTimeout` từ `@/lib/api`.
- `app/check-token/page.tsx` và `app/privacy/page.tsx`: **0** network fetch (không có gì để bọc).
- Census toàn bộ `fetch(` trong 4 file: 0 (dòng `// Error fetching live OPDs` là log, không phải call).

Helper đã có sẵn trong `lib/api.ts` (**bf2a81af**, không đổi từ mốc §20):
`API_FETCH_TIMEOUT_MS = 30_000` (:196), `AbortSignal.timeout(...)` (:210),
`AbortSignal.any([init.signal, timeout])` (:211), `return fetch(input, { ...init, signal })` (:212),
cùng `isAbortError` / `isTimeoutError` (:224-:234).

Phân biệt timeout vs abort (yêu cầu "không hiện lỗi khi unmount"):
- opds: `catch` bỏ qua `DOMException` tên `AbortError` (unmount) và set `error.offlineTitle` cho `TimeoutError`.
- verify: không truyền signal nên không có abort do unmount; timeout rơi vào `catch` → `verify.errorUnreachable`.
  Rejection sau khi unmount do React bỏ qua, không vẽ lỗi.
- Hệ quả: **không cần sửa source ở vòng này**. Hash 4 file trước = sau (mục 5).
- Ghi nhận minh bạch: bản chuyển `fetch` → `fetchWithTimeout` đã có trong cây lúc nhận
  (mtime `2026-12-17 19:43 +07` = 12:43Z, sau báo cáo v68 12:37Z) và chưa từng được báo cáo;
  hash brief (opds `17fb5639`, verify `9d088f12`, mốc v67) không còn đúng. Repo không có git nên
  không thể diff; bằng chứng là nội dung file + census ở trên. Không có edit nào của tôi.

## 2. CHỨNG MINH — `timeout69.cjs` (mới, `node --check` 0)

Đường dẫn: `/home/vuduytien/.jcode/scratch/public_loop69/timeout69.cjs`.
Dựng **HTTP server treo thật** trên loopback: nhận request, không bao giờ ghi response.
Chạy **handler thật** extract bằng TypeScript compiler API từ 2 page (`fetchOpds`,
`requestOtp`, `handleVerifyOtp`, `apiErrorMessage`) + module `lib/api.ts` transpile.
Timeout được rút ngắn **chỉ trong bản copy của harness**: `30_000 → 400ms`; file nguồn được
assert vẫn là `30_000`.

```
PASS T1.rawFetchOwned :: 0 raw fetch(
PASS T1.site.opds :: app/opds/page.tsx:197
PASS T1.site.verify-request :: app/verify/page.tsx:73
PASS T1.site.verify-verify :: app/verify/page.tsx:118
PASS T1.timeoutConstant :: 30_000 in source
PASS T1.timeoutSignal / T1.anySignal / T1.timeoutVsAbort / T1.rawFetchOnlyInWrapper
PASS T2.harnessTimeoutApplied :: 400ms (source stays 30_000)
PASS T2.parity.310 :: unique=310
PASS T2.opds.en.settles :: 423ms   errorKey "⚠️ Queue Server Offline"
PASS T2.opds.hi.settles :: 416ms   errorKey "⚠️ कतार सर्वर ऑफ़लाइन"
PASS T2.request.en/hi.settles :: 414/413ms  errorKey = dict "verify.errorUnreachable"
PASS T2.verify.en/hi.settles  :: 414/413ms  errorKey = dict "verify.errorUnreachable"
PASS T2.*.flagFalse :: sending=false verifying=false
PASS T2.opds.reachedServer :: requests=2
PASS T3.abortAvailable / T3.abortNoErrorText :: "" / T3.abortNoAnnouncement
PASS T4.rawFetch.pending :: outcome=HARNESS_TIMEOUT after 1200ms
PASS T4.rawFetch.abortCleanup :: after abort=rejected
PASS T4.rawHandler.pending :: outcome=HARNESS_TIMEOUT after 1208ms
PASS T4.rawHandler.noError :: ""   T4.rawHandler.spinnerStuck :: loading=true
TOTAL pass=48 fail=0
TIMEOUT69_EXIT:0
```

- Timeout **thật**: request tới server (đếm được), promise settle ở ~413–423ms khi timeout 400ms.
- UI hiện **đúng key**: so sánh với dict EN/HI thật, không phải literal; `noDetail` cũng pass.
- **CONTROL âm** (hành vi trước fix, `fetch` thô không timeout): vẫn pending sau 1200ms
  (`HARNESS_TIMEOUT` — timeout của harness, không phải của app); handler với raw fetch còn
  `error=""`, `loading=true` sau 1208ms → spinner vô hạn. Đây là bằng chứng control thật.
- **ABORT** (unmount): abort giữa chừng → `error=""`, không announce.
- Harness bug đã khai báo (2, sửa trước lần chạy cuối): (i) transpile một arrow đơn lẻ sinh `;`
  cuối → `Unexpected token ';'`, sửa bằng strip đúng 1 `;`; (ii) census T1 bắt false positive
  dòng JSDoc `/** … fetch() … */`, sửa bằng bỏ comment block. Lần chạy 1: 47/48, lần 3: 48/48.
  Không nới tiêu chí nào.

## 3. HỒI QUY — gate suite (`gates69b.txt`, 03:01:44–03:01:47Z)

| Harness | Exit | Kết quả |
|---|---|---|
| `loop69_replica.mjs` (MỚI, `node --check` 0, FRESH 9000000091 / OLD 9000000093) | 0 | **52/52** `{R1:9,R2:7,R3:15,R4:5,R5:16}`; cooldown cô lập trước mọi verify-otp |
| `skip68.cjs after` | 0 | **pages=4 skipFirst=4 fails=0**; control xoá `id="main"` fail đúng; component `SkipLink` + EN/HI |
| `audit55_v69.cjs` | 0 | **15/15**; 429/net/400/net → retry 2 request, flag false; control bỏ `finally` → retry 1, flag stuck |
| `audit56_timer.cjs` | 0 | 16/16; 1 timer, 30→0, unmount clear, re-arm 1, control leak |
| `audit57_post.cjs` | 0 | 5/5; `rawEnglish=0`, 8 render site |
| `audit58_v69.cjs` | 0 | **36/36**; 5 status × EN/HI = dict thật, 0 `detail`; control leaks 429 |
| `a11y61.cjs` | 0 | **21/21**, tick-driven 0 |
| `contrast62.cjs after` | 0 | 221 cặp, `TEXT_BELOW=0`, `UNRESOLVED=0` |
| `focus64.cjs after` | 0 | `TRUE_MISSING=0`, `MIN_CONTRAST=3.35` |
| `size65.cjs after` | 0 | `VIOLATION_24=0` |
| `external65.cjs after` | 0 | `LINKS=22 EXTERNAL=0 TARGET_BLANK=0 MISSING_REL=0` |

`tsc --noEmit` toàn project: **EXIT 0** (02:53:55–02:55:44Z, 109 s).
`eslint` 4 file owned: **EXIT 0** (02:55:44–02:57:28Z, 104 s). Source không đổi sau đó
(hash cuối = hash lúc chạy tsc/eslint). Không build.

### Adaptation của 2 gate cũ (khai báo, không nới tiêu chí)

`audit55` và `audit58` viết từ vòng55/58, chỉ mock `fetch`. Source giờ gọi `fetchWithTimeout`,
nên chạy nguyên bản cho **exit 1** (audit55 9/15, audit58 31/36 + control fail) vì
`fetchWithTimeout` không có trong scope → `ReferenceError` rơi vào `catch`. Đó là dấu hiệu
harness thật sự chạm code, nhưng là harness cũ. Bản chạy lại `*_v69.cjs` chỉ thêm **1 dòng**
`fetchWithTimeout: (url, opts) => scope.fetch(url, opts)` để nối về đúng mock cũ; toàn bộ
tiêu chí, control và ca đo giữ nguyên. Kết quả 15/15 và 36/36 như bảng trên.

### `skip67` — về hưu sau v68

`skip67.cjs` tìm `<a href="#main">` **inline** là focusable đầu. Vòng68 thay bằng
`<SkipLink />` (component client, locale-aware) nên `skip67.cjs after` **exit 1** (0/4 skip-first)
là đúng thiết kế: nó đo implementation cũ. Gate kế nhiệm `skip68.cjs after` giữ nguyên 4 tiêu chí
(main id, skip-first, target, control) + kiểm component/i18n: **4/4, fails=0**. Không có defect sản phẩm.

## 4. Deferral giữ nguyên

- Nav opds không `aria-label` (1 nav/trang; thêm key sẽ đổi parity 310) — theo quyết định coordinator.
- Parity i18n: **310/310**, không thêm key, `lib/i18n.tsx` không đụng.
- `verify` không có AbortController: không có abort do unmount; timeout sau unmount bị React bỏ qua.

## 5. Hash (trước = sau; không edit source)

```
8daef5989a7c3c6bd330f4e8ad66b12f03beab08aa95402ffc6b838daff15105  app/opds/page.tsx
d0ff64659eb4754d3bee2d6ce6b87b10e4a51d74c7b9adba85412ce546579dfe  app/verify/page.tsx
75339d7ae1b6fff05055241f28d2615f2e259d64b9c30b38f5afa32699a3249e  app/check-token/page.tsx
9f536977be89bd31ce6a9ba595ba68ad00d31bbe25a35c1b650ff1318aa43e54  app/privacy/page.tsx
```

Không đổi: `lib/api.ts` **bf2a81af**, `components/SkipLink.tsx` **f3dc44cb**, `lib/i18n.tsx` 285c2e02.
Artifacts: `public_loop69/{timeout69.cjs,timeout69.log,loop69_replica.mjs,audit55_v69.cjs,audit58_v69.cjs,gates69.txt,gates69b.txt,*.log}`.
