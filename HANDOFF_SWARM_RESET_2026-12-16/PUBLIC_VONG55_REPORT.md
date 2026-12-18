# PUBLIC lane — vòng55 / hồi quy lần52 / audit sâu55 (guard reset on error paths)

Status: DONE. No product file edited. Hashes identical to the vòng54 post-fix state.
Owner: ui-public. Written 2026-12-17T03:55Z.

## 1. Hồi quy lần52
- Script RIÊNG MỚI: `/home/vuduytien/.jcode/scratch/public_loop55/loop55_replica.mjs`
  - `node --check` EXIT:0 before run.
  - `REPLICA_EXIT:0`, **52/52 PASS**, `CHECK_EXIT:0`, run at 2026-12-17T03:51:31Z.
  - Groups exactly vòng54: `{"R1":9,"R2":7,"R3":15,"R4":5,"R5":16}`.
  - Isolated cooldown on a FRESH phone strictly before any verify-otp:
    `[request-otp(9000000050), request-otp(9000000050) 429 Retry-After 30, request-otp(9000000047), verify-otp(9000000047)]`.
- Hashes before == after (unchanged, as expected; no edit this round):
  - opds `30c402d2bc1932df2e4629163837b5471ac004db0db9636c596902d352cd7dfd`
  - verify `164e3382cebd3a3d1324ea436ce28876f6d75137e1ffbd43832485cb34509ee7`
  - check-token `76b1c51c57563a0d4e4f166f468a6de0b36d3fdfb6fdcbae151a6f603a613bdd`
  - privacy `e36e175f382bb771443a1f5036b751c02929d5a6a3a4bdf1503bbce29a20ce6c`

## 2. Audit sâu55 — error-path guard reset (execution)
Harness: `/home/vuduytien/.jcode/scratch/public_loop55/audit55_errorpaths.cjs`.
Real `requestOtp` / `handleVerifyOtp` bodies extracted from the TSX with the TypeScript compiler API
and executed against a mocked fetch/state adapter (same method as vòng54). Not a browser run.
`AUDIT55_EXIT:0`, **15/15 PASS**.

| Case | flag after error | requests after retry | control (finally reset removed) |
|---|---|---|---|
| (a) request-otp 429 | `sending=false` | 2 (second request sent) | `sending=true`, retry blocked (1) |
| (b) request-otp network reject | `sending=false` | 2 | `sending=true`, retry blocked (1) |
| (c) verify-otp 400 (wrong OTP) | `verifying=false` | 2 | `verifying=true`, retry blocked (1) |
| (d) verify-otp network reject | `verifying=false` | 2 | `verifying=true`, retry blocked (1) |

Control (e) proves the harness measures deadlock: deleting `setSending(false);` / `setVerifying(false);`
leaves the flag stuck `true` and the retry is swallowed by the vòng54 guard (total 1 request).
No deadlock and no stuck guard found on the real code; no fix needed.

## 3. Verify55
- `.next/lock` absent at start and end (never deleted, no process killed).
- `./node_modules/.bin/tsc --noEmit`: TSC_START 03:53:12Z, END 03:53:30Z, WALL 18 s, **TSC_EXIT:0**, 0 lines.
- `./node_modules/.bin/eslint` 4 owned files: START 03:53:40Z, END 03:54:24Z, WALL 44 s, **ESLINT_EXIT:0**, 0 lines.
- Hashes after: identical to §1 (verify stays `164e3382…09ee7`).
- No build (coordinator owns build). No browser claim.
