# PUBLIC lane — vòng53 / hồi quy lần50 / audit sâu53

Status: DONE. No product file edited. No leak path proven.
Owner: frog (ui-public). Written 2026-12-16T14:05Z (coordinator session was gone at report time; channel #coordinator + this file).

## 1. Hồi quy lần50 (execution)
- Script mới: `/home/vuduytien/.jcode/scratch/public_loop53/loop53_replica.mjs`
- `node --check` EXIT:0 before run; `REPLICA_EXIT:0`; 52/52 PASS; `CHECK_EXIT:0` at 2026-12-16T13:44:55Z.
- Baseline compared: vòng52 52/52. Isolated cooldown strictly before any verify-otp preserved: call log `[request-otp(9000000048), request-otp(9000000048) 429 Retry-After 30, request-otp(9000000047), verify-otp(9000000047)]`.
- Group counts: R1 9, R2 7, R3 15, R4 5, R5 16.
- Hashes before == after:
  - app/opds/page.tsx `30c402d2bc1932df2e4629163837b5471ac004db0db9636c596902d352cd7dfd`
  - app/verify/page.tsx `69b078ff2e102343b51648093fbaaafe15b12437bf3efafc712352ac16a65ce0`
  - app/check-token/page.tsx `76b1c51c57563a0d4e4f166f468a6de0b36d3fdfb6fdcbae151a6f603a613bdd`
  - app/privacy/page.tsx `e36e175f382bb771443a1f5036b751c02929d5a6a3a4bdf1503bbce29a20ce6c`

## 2. Audit sâu53 — defensive rendering
### (a) app/opds — explicit whitelist, no spread
- `OpdCard` destructures exactly 10 named props: `app/opds/page.tsx:24-35` (department, code, doctor, room, status, status_code, waiting, wait_minutes, current_token, timing).
- Parent passes each prop explicitly: `app/opds/page.tsx:530-543`; no `{...opd}` / `{...row}` / `{...item}` / `{...data}` anywhere (grep 0).
- State holds the raw JSON (`const data: OpdData[] = await response.json(); setOpds(data)` at 198-199), but every access is a named whitelisted field. Script-enumerated readFields: code, current_token, department, doctor, room, status, status_code, timing, wait_minutes, waiting. Aggregate reads only status_code/status/wait_minutes/waiting (260-276).

### (b) check-token / verify — extra server fields ignored
Replica injected `name/phone/symptoms` markers (`LEAK_NAME_53`, `LEAK_PHONE_53`, `LEAK_SYMPTOMS_53`):
- check-token reads only `patient.requires_verification` (59) and `patient.id` (60,65); no `setPatient`; destination built from the typed phone (`/verify?phone=<typed>&next=/queue/42`), never the server phone. No marker reached UI/state/navigation.
- verify reads only `data.detail`, `data.dev_code`, `data.patient_token` (68,74,115,121); no `setData`; success renders `checkMessages`, stores `verifiedPhone` from the typed input and the token in session only (not rendered); `detail` object falls back to `t(verify.errorVerify)`; `detail` string is rendered as the string. No marker reached UI/state.
- Safety greps: dangerouslySetInnerHTML 0/0/0/0; `JSON.stringify(response|data|json)` into UI 0/0/0/0 (the only two `JSON.stringify` calls are request bodies at verify:61 and 108); console secret logging 0/0/0/0. Existing console lines log `err` only (opds:204, check-token:67; the word "token" at 67 is a static label).

### (c) Conclusion
No spread/generic-render leak and no extra-field leak. No fix applied; hashes unchanged.
Harness note (declared): first audit run had 1 FAIL `A.opds.readOnlyWhitelisted` because the regex also matched i18n keys like `hero.badge`; fixed with an identifier-boundary lookbehind. Not a product defect. Final run 21/21 PASS, `AUDIT53_EXIT:0`.

## 3. Verify53 (clean)
- `.next/lock` absent at start.
- `./node_modules/.bin/tsc --noEmit`: TSC_START 2026-12-16T13:57:06Z, TSC_END 13:58:36Z, TSC_WALL 90s, TSC_EXIT:0, 0 lines.
- `./node_modules/.bin/eslint` 4 owned files: ESLINT_START 13:58:36Z, ESLINT_END 14:00:22Z, ESLINT_WALL 106s, ESLINT_EXIT:0, 0 lines.
- Hashes after unchanged (above).
- A `.next/lock` from another lane appeared immediately after completion; not deleted, no process killed, no impact.
- No build (BUILD2 milestone 13:22:20Z applies), no browser claim.

Standing by for vòng54.
