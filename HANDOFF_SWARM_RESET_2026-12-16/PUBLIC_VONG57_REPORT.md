# PUBLIC lane — vòng57 / hồi quy lần54 / audit sâu57 (raw-English UI strings)

Status: DONE. No product file edited. Hashes identical to vòng56.
Owner: ui-public. Written 2026-12-17T04:15Z.

## 1. Hồi quy lần54
- Script MỚI: `/home/vuduytien/.jcode/scratch/public_loop57/loop57_replica.mjs`
  - `node --check` EXIT:0; `REPLICA_EXIT:0`, **52/52 PASS**, `CHECK_EXIT:0` at 2026-12-17T04:10:54Z.
  - Groups: `{"R1":9,"R2":7,"R3":15,"R4":5,"R5":16}`.
  - Isolated cooldown on a FRESH phone before any verify-otp:
    `[request-otp(9000000052), request-otp(9000000052) 429 Retry-After 30, request-otp(9000000047), verify-otp(9000000047)]`.
- Audit vòng55 re-run: **15/15 PASS**, `AUDIT55_EXIT:0`.
- Audit vòng56 re-run: **16/16 PASS**, `AUDIT56_EXIT:0`.
- Hashes before == after:
  - opds `30c402d2bc1932df2e4629163837b5471ac004db0db9636c596902d352cd7dfd`
  - verify `164e3382cebd3a3d1324ea436ce28876f6d75137e1ffbd43832485cb34509ee7`
  - check-token `76b1c51c57563a0d4e4f166f468a6de0b36d3fdfb6fdcbae151a6f603a613bdd`
  - privacy `e36e175f382bb771443a1f5036b751c02929d5a6a3a4bdf1503bbce29a20ce6c`

## 2. Audit sâu57 — raw English in the UI (AST enumeration)
Harness: `/home/vuduytien/.jcode/scratch/public_loop57/audit57_strings.cjs` (TypeScript compiler
API over the 4 owned files; full list in `audit57.log`). `AUDIT57_EXIT:0`, 5/5.

Counts: **20** setter calls total — 10 `""` clears, **7** `t("key")`, **3** runtime/conditional
(`err.message`, `data.dev_code`), **0 raw English literals**. 8 JSX render sites. All t() keys
exist in both EN and HI locale dicts (parity untouched).

10 non-empty examples (all ownership files):

| Site | Argument | Class |
|---|---|---|
| app/opds/page.tsx:205 | `t("error.offlineTitle")` | t() |
| app/verify/page.tsx:52 | `t("verify.errorPhone")` | t() |
| app/verify/page.tsx:75 | `typeof data?.dev_code === "string" ? data.dev_code : ""` | backend field |
| app/verify/page.tsx:76 | `t("verify.sentNotice")` | t() |
| app/verify/page.tsx:79 | `err instanceof Error ? err.message : t("verify.errorUnreachable")` | runtime / t() |
| app/verify/page.tsx:93 | `t("verify.errorEnterOtp")` | t() |
| app/verify/page.tsx:100 | `t("verify.errorEnterOtp")` | t() |
| app/verify/page.tsx:134 | `err instanceof Error ? err.message : t("verify.errorVerify")` | runtime / t() |
| app/check-token/page.tsx:27 | `t("verify.errorPhone")` | t() |
| app/check-token/page.tsx:68 | `t("verify.errorUnreachable")` | t() |

Render sites: `opds:497` error block (renders `t()` copy, not the `error` var); `verify:230`
devCode (inside `t("verify.devOtp")`), `verify:303/305` error, `verify:309/311` message;
`check-token:167/169` error.

**No raw English literal in ownership → no edit.** (Harness note declared: first run missed
conditional renders `{error && (`; fixed the render regex, product untouched.)

## 3. Backend `detail` leak (reported, not fixed)
- `app/verify/page.tsx:68` and `:115`:
  `typeof data?.detail === "string" ? data.detail : t(...)` — the English `detail` from
  422/429/403 is thrown, caught at `:79` / `:134` via `err.message`, and rendered verbatim at
  `:305` (`<p ...>{error}</p>`). **Backend English string reaches the UI.**
- `app/check-token/page.tsx:68` does **not** leak: catch always sets
  `t("verify.errorUnreachable")`.
- `app/opds/page.tsx:205` does not leak: catch always sets `t("error.offlineTitle")` and the
  block renders its own t() copy.
- Suggested keys (report only, do NOT add: parity is 309): `verify.errorRateLimited`
  ("Please wait {seconds}s before requesting another OTP.") and `verify.errorOtpInvalid`
  ("Incorrect OTP. Please try again."). Cheaper alternative without new keys: map non-ok
  responses to the existing `verify.errorSend` / `verify.errorVerify`.

## 4. Verify57
- `.next/lock` absent at start and end (never deleted, no process killed).
- `./node_modules/.bin/tsc --noEmit`: TSC_START 04:12:50Z, END 04:13:41Z, WALL 51 s, **TSC_EXIT:0**, 0 lines.
- `./node_modules/.bin/eslint` 4 owned files: START 04:13:52Z, END 04:14:16Z, WALL 24 s, **ESLINT_EXIT:0**, 0 lines.
- Hashes after: identical to §1 (verify stays `164e3382…09ee7`).
- No build (coordinator owns build). No browser claim.
