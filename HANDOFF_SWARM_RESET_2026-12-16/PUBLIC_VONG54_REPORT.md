# PUBLIC lane — vòng54 / hồi quy lần51 / audit no-op & double-submit

Status: DONE. One product edit (minimal, 2 lines) in `app/verify/page.tsx`. No build run.
Owner: ui-public. Written 2026-12-17T03:43Z.

## 1. Hồi quy lần51 (before any edit)
- Script MỚI: `/home/vuduytien/.jcode/scratch/public_loop54/loop54_replica.mjs`
  - `node --check` EXIT:0 before run.
  - `REPLICA_EXIT:0`, **52/52 PASS**, `CHECK_EXIT:0`, run at 2026-12-17T03:36:38Z.
  - Groups exactly as vòng53: `{"R1":9,"R2":7,"R3":15,"R4":5,"R5":16}`.
  - Isolated cooldown on a FRESH phone strictly before any verify-otp, call log:
    `[request-otp(9000000049), request-otp(9000000049) 429 Retry-After 30, request-otp(9000000047), verify-otp(9000000047)]`.
- Hashes before == after (unmodified baseline):
  - opds `30c402d2…7dfd`, verify `69b078ff…5ce0`, check-token `76b1c51c…3bdd`, privacy `e36e175f…ce6c`.

## 2. Audit vòng54 — no-op / double-submit (execution)
Harness: `/home/vuduytien/.jcode/scratch/public_loop54/audit54_doublesubmit.cjs`.
Real handler bodies extracted from the TSX with the TypeScript compiler API and executed against
mocked fetch/state (same method as Ops loop41). Not a browser run.

Pre-fix results (`audit54_pre3.log`, `AUDIT54_EXIT:1`, pass=6 fail=6):

| Case | Pre-fix | Post-fix |
|---|---|---|
| (a) Resend while sending | **2** request-otp | **1** |
| (b) verify clicked twice | **2** verify-otp | **1** |
| (c) resend at resendIn==0 while sending | **2** (1 in flight + 1 new) | **1** (in flight only), `sending` untouched |
| (d) change number mid-cooldown, send new phone | 1 request, body new phone, resendIn 0→30 | same |
| control: guard stripped | n/a | **2** requests (proves the harness catches the class) |

Diagnosis: the buttons had `disabled={sending}` / `disabled={verifying}` /
`disabled={sending || resendIn > 0}` (lines 210/269/278), but neither async handler had an
in-handler guard, so a stale render or an Enter/`requestSubmit()` repeat could fire a second
request. This is a real double-submit defect in the lane's ownership.

Minimal fix in `app/verify/page.tsx` (2 lines):
- line 47: `if (sending) return;` at the top of `requestOtp`
- line 88: `if (verifying) return;` at the top of `handleVerifyOtp`

Post-fix audit (`audit54_post.log`): **13/13 PASS, `AUDIT54_EXIT:0`**, control still 2.

Case (d) detail: the change-number button resets `resendIn` to 0 (line 294) and the handler sends
the typed phone; a successful send then starts a fresh 30 s cooldown (`resendIn=30`), which matches
the vòng53 terminal-state contract.

## 3. Re-run + verify after the fix
- Replica re-run on the edited source: `REPLICA_EXIT:0`, **52/52 PASS**, same 5 group counts.
- `.next/lock` absent at start and end; never deleted/killed anything.
- `./node_modules/.bin/tsc --noEmit`: TSC_START 03:40:53Z, END 03:41:34Z, WALL 41 s, **TSC_EXIT:0**, 0 lines.
- `./node_modules/.bin/eslint` 4 owned files: START 03:41:44Z, END 03:42:13Z, WALL 29 s, **ESLINT_EXIT:0**, 0 lines.
- Hashes after fix:
  - opds `30c402d2…7dfd` (unchanged)
  - verify `164e3382cebd3a3d1324ea436ce28876f6d75137e1ffbd43832485cb34509ee7` (changed by the 2 guards)
  - check-token `76b1c51c…3bdd` (unchanged)
  - privacy `e36e175f…ce6c` (unchanged)
- No global build run (coordinator owns build). No browser claim.

Harness notes (declared): first audit run failed on extraction because the handlers are
`async function` declarations, not `const` arrows; second run failed because
`RESEND_COOLDOWN_SECONDS` was not injected into the executed scope. Both were harness bugs, fixed
in the harness only; the pre-fix defect counts above come from the corrected harness.
