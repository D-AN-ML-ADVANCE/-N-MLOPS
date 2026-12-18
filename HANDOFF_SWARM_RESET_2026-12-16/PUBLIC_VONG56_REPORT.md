# PUBLIC lane — vòng56 / hồi quy lần53 / audit sâu56 (timer lifecycle) + devCode gating

Status: DONE. No product file edited. Hashes identical to vòng55.
Owner: ui-public. Written 2026-12-17T04:06Z.

## 1. Hồi quy lần53
- Script MỚI: `/home/vuduytien/.jcode/scratch/public_loop56/loop56_replica.mjs`
  - `node --check` EXIT:0 before run; `REPLICA_EXIT:0`, **52/52 PASS**, `CHECK_EXIT:0` at 2026-12-17T04:01:24Z.
  - Groups: `{"R1":9,"R2":7,"R3":15,"R4":5,"R5":16}`.
  - Isolated cooldown on a FRESH phone strictly before any verify-otp:
    `[request-otp(9000000051), request-otp(9000000051) 429 Retry-After 30, request-otp(9000000047), verify-otp(9000000047)]`.
- Audit vòng55 re-run as the milestone comparison (`audit55_errorpaths.cjs`): **15/15 PASS**, `AUDIT55_EXIT:0`.
- Hashes before == after:
  - opds `30c402d2bc1932df2e4629163837b5471ac004db0db9636c596902d352cd7dfd`
  - verify `164e3382cebd3a3d1324ea436ce28876f6d75137e1ffbd43832485cb34509ee7`
  - check-token `76b1c51c57563a0d4e4f166f468a6de0b36d3fdfb6fdcbae151a6f603a613bdd`
  - privacy `e36e175f382bb771443a1f5036b751c02929d5a6a3a4bdf1503bbce29a20ce6c`

## 2. Audit sâu56 — countdown timer lifecycle (execution)
Harness: `/home/vuduytien/.jcode/scratch/public_loop56/audit56_timer.cjs`.
The real `useEffect` callback (`app/verify/page.tsx:39-44`) is extracted with the TypeScript
compiler API and run under fake timers with a minimal React effect/re-render model (cleanup runs
before each new effect pass; a timer callback applies the functional state update and re-renders).
Not a browser run. `AUDIT56_EXIT:0`, **16/16 PASS**.

| Case | Measurement |
|---|---|
| (a) mount resendIn=30 | pending timers = **1**, created = **1** |
| (b) advance 30 s | trace length 31, 30→0 monotonic; pending at 0 = **0**; created = **30**; extra 10 s → state still 0, 0 new renders, never negative |
| (c) unmount at 25 | pending after unmount = **0**; advance 10 s → state stays 25, 0 new renders |
| (d) re-arm resendIn=30 after 0 | pending = **1** (not 2); created 31 at arm; after 1 tick state 29, pending 1 |
| (e) control (clearTimeout removed) | pending after unmount = **1**; advance 10 s → state moves 25→15, proving the harness catches a missing cleanup |

Conclusion: timer lifecycle correct — one live timeout per tick, no accumulation, no negative
value, cleanup on unmount and on re-run. No deadlock/leak; no fix needed.

Harness bugs declared: initial run (i) used `require` in an `.mjs` regression file, (ii) the
`setTimeout` regex stopped at the inner `)`, (iii) re-arm was modeled as a render instead of a
state update. All three were harness-only, fixed before the reported run; product source untouched.

## 3. devCode gating (read-only)
- Frontend displays it unconditionally when the backend returns a string:
  - `app/verify/page.tsx:75` `setDevCode(typeof data?.dev_code === "string" ? data.dev_code : "")`
  - `app/verify/page.tsx:230-232` `{devCode ? (... t("verify.devOtp", { code: devCode })) : ...}`
  - No `NODE_ENV` / `NEXT_PUBLIC_*` gate exists in this file (grep: only `lib/api.ts:33` uses
    `NEXT_PUBLIC_API_URL` for the API base URL, unrelated).
- Backend owns the gate (`backend/main.py`):
  - `:926` `OTP_DEBUG = os.getenv("OTP_DEBUG", "").strip().lower() in {"true","1","yes"}` (default off)
  - `:927-928` raises `RuntimeError` when `IS_PRODUCTION and OTP_DEBUG`
  - `:1180` `"dev_code": code if OTP_DEBUG else None`
- Conclusion: display is unconditional in the frontend and intentionally depends on the backend
  guard, which is fail-safe (missing/other value = no code) and hard-fails in production. No edit.

## 4. Verify56
- `.next/lock` absent at start and end (never deleted, no process killed).
- `./node_modules/.bin/tsc --noEmit`: TSC_START 04:03:46Z, END 04:04:17Z, WALL 31 s, **TSC_EXIT:0**, 0 lines.
- `./node_modules/.bin/eslint` 4 owned files: START 04:04:31Z, END 04:05:06Z, WALL 35 s, **ESLINT_EXIT:0**, 0 lines.
- Hashes after: identical to §1 (verify stays `164e3382…09ee7`).
- No build (coordinator owns build). No browser claim.
