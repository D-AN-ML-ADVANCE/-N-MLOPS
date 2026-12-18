# PUBLIC lane — vòng58 / hồi quy lần55 / fix rò `detail` backend ra UI

Status: DONE. Product edit in `app/verify/page.tsx` only. tsc green, eslint green.
Owner: ui-public. Written 2026-12-17T07:19Z.

## 1. Hồi quy lần55 (trước khi sửa)
- Script MỚI: `/home/vuduytien/.jcode/scratch/public_loop58/loop58_replica.mjs`
  - `node --check` EXIT:0; `REPLICA_EXIT:0`, **52/52 PASS**, groups `{"R1":9,"R2":7,"R3":15,"R4":5,"R5":16}`, `CHECK_EXIT:0`.
  - Isolated cooldown fresh phone BEFORE verify-otp: `[request-otp(9000000053), same 429 R-A 30, request-otp(9000000047), verify-otp(9000000047)]`.
- Audit55 re-run 15/15, audit56 re-run 16/16, audit57 5/5 (`AUDIT5x_EXIT:0`).
- Hashes before: opds 30c402d2, verify 164e3382, check-token 76b1c51c, privacy e36e175f.

## 2. Fix (diff ngắn)
`app/verify/page.tsx`:
- Thêm helper map status → key sẵn có (không thêm key i18n):
  ```ts
  function apiErrorMessage(status, translate: (key: TranslationKey) => string, invalidKey: TranslationKey) {
    if (status === 429) return translate("login.errorRateLimited");
    if (status === 400 || status === 422) return translate(invalidKey);
    return translate("verify.errorUnreachable");
  }
  ```
- `requestOtp`: bỏ `throw new Error(data.detail ...)`, thay bằng
  `setError(apiErrorMessage(response.status, t, "verify.errorPhone")); return;`
  (422 ở request-otp là lỗi số điện thoại → key ngữ cảnh `verify.errorPhone`).
- `handleVerifyOtp`: thay bằng
  `setError(apiErrorMessage(response.status, t, "verify.errorVerify")); return;`
  (422/400 ở verify-otp là OTP sai → `verify.errorVerify`).
- Hai `catch` đổi thành `catch { setError(t("verify.errorUnreachable")); }` — không còn `err.message`.
- Không render `detail` ở bất kỳ đâu; không `console.error` detail.

Lần tsc đầu đỏ 2×TS2345 vì helper khai báo `(key: string)`. Đã sửa typing tối thiểu
`import { useI18n, type TranslationKey }` + chữ ký `TranslationKey`; hành vi map giữ nguyên,
không có key mới. tsc xanh lại trước khi build.

## 3. Chứng minh 5 ca (audit58)
Harness `/home/vuduytien/.jcode/scratch/public_loop58/audit58_detail.cjs`: trích handler THẬT
(`requestOtp`, `handleVerifyOtp`, `apiErrorMessage`) bằng TypeScript compiler API, chạy với mock
response; `t` tra đúng dict EN/HI thật. `AUDIT58_EXIT:0`, **36/36 PASS** (5 ca × 2 ngôn ngữ × 3 assert).

| Ca | Key map | EN render | HI render |
|---|---|---|---|
| 429 request (detail Anh dài) | `login.errorRateLimited` | Too many attempts. Wait a minute and try again. | बहुत अधिक प्रयास। एक मिनट प्रतीक्षा कर पुनः प्रयास करें। |
| 422 verify (`Incorrect OTP...`) | `verify.errorVerify` | Verification failed. Please try again. | सत्यापन विफल रहा। कृपया पुनः प्रयास करें। |
| 403 request | `verify.errorUnreachable` | Unable to reach the QueueLess server. Please try again. | QueueLess सर्वर से संपर्क नहीं हो सका। कृपया पुनः प्रयास करें। |
| 500 verify | `verify.errorUnreachable` | Unable to reach the QueueLess server. Please try again. | QueueLess सर्वर से संपर्क नहीं हो सका। कृपया पुनः प्रयास करें। |
| network request | `verify.errorUnreachable` | Unable to reach the QueueLess server. Please try again. | QueueLess सर्वर से संपर्क नहीं हो सका। कृपया पुनः प्रयास करें। |

Mỗi ca assert: render == đúng giá trị dict (EN và HI), không chứa marker `SERVER_DETAIL_*`,
không chứa chữ "detail". Control: bỏ mapping, render `data.detail` trực tiếp → ca 429 lộ
`SERVER_DETAIL_429...` (chứng minh harness bắt được leak). Parity: **309 key duy nhất, mỗi key
đúng 2 ngôn ngữ** (không thêm key).

## 4. Verify58
- `.next/lock` absent at start and end (never deleted, no process killed).
- `tsc --noEmit`: TSC_START 07:15:27Z, END 07:16:05Z, WALL 38 s, **TSC_EXIT:0**, 0 lines.
  (Lần chạy trước/sau khi sửa typing: 07:09:27Z→07:09:58Z EXIT:1 với 2×TS2345; đã fix.)
- `eslint` 4 owned files: START 07:16:54Z, END 07:17:57Z, WALL 63 s, **ESLINT_EXIT:0**, 0 lines.
- Post-fix: replica **52/52**, audit58 **36/36**; `grep "data?.detail|err.message"` → 0 match (exit 1).
- Hashes after:
  - opds `30c402d2…7dfd` (unchanged)
  - verify **`71126fa3b9b0afb2fe0c218b06b53687c485316035479e5ca6999d8875cac2d4`** (new, for global build)
  - check-token `76b1c51c…3bdd` (unchanged)
  - privacy `e36e175f…ce6c` (unchanged)
- No build (coordinator owns build). No browser claim.
