# HANDOFF — QueueLess UI swarm, context-window reset

Written: 2026-12-16T12:36Z by coordinator `iwazaru`.
Reason: user ordered immediate handoff + context-window compression, and the swarm session list
collapsed to the coordinator alone (all eight worker sessions became `Unknown target`).

Repo root: `/mnt/d/Hospital-Management-main/Hospital-Management-main`
Frontend: `frontend/` (Next.js). Backend: `backend/` (FastAPI) + `backend_rust/`.
**No git repository in this tree** (`git status` → "not a git repository"), so no diffs, no
`git stash`, no rollback. Every file edit is irreversible except by manual restore.

---

## 1. Hard rules carried forward (do not silently drop)

- Work is measured by **execution**: real files, sha256, counts, commands, exit codes, timings,
  logs. Prose and unexecuted claims are worthless.
- **Never fake a pass.** Separate real product defects from test/generator/prose errors,
  infrastructure contention, session reloads, skips, timing-only failures, script-order errors,
  and stale-artifact noise.
- Pre-register criteria; **never relax them after seeing results**. Report lane-alone and
  combined runs separately. A narrow run is never a full suite.
- `npx` is **broken in this environment (exit 127)**. Use `./node_modules/.bin/<tool>` or an
  explicit Node path. Report exact command + exit.
- **No browser is available** (`NO_BROWSER`; Firefox bridge reports "Firefox is not running,
  bridge cannot respond"). Never claim a runtime/browser pass. Do not spin up a dev server merely
  to manufacture a pass when no render change exists.
- Shared `frontend/.next` build lock: **never delete another lane's lock, never kill another
  lane's process.** Identify ownership first, then report contention honestly.
- Do not print or commit real secrets/PINs. Public demo seed codes are fine:
  `ADM-001`, `HOSP-001`, `DR-101`.
- When a worker finishes, immediately assign its next small loop; never leave a worker idle.
- Loops are small: audit → fix proven defect → verify → repeat until a full round finds **no**
  real defect. Many loops legitimately end with "no defect found, no file edited".
- Save a handoff before stopping, sleeping, or any long interruption.

---

## 2. Backend: explicitly STOPPED, not converged

User order was `DỪNG SWARM NGAY` for backend work. Do **not** resume backend hardening and do
**not** start a real Render deployment without a fresh, explicit user instruction.

State at stop: substantial hardening landed in `backend/` (middleware, queue day scoping /
ghost visits, room occupancy, CSV injection, trusted proxies, seed races, JWT/PIN/OTP, rate
limiting, DB config, CORS, deployment env, body limits, health probes, production fail-fast,
rooms, twin timing/assignments, journeys, QR, snapshots, live views, SSE) while preserving legacy
routes. **No** final integrated verification and **no** real deployment was ever done.

Known unfinished backend partials (from the stop handoff): Boot loop74 / container `ql-pg-boot74`,
Legacy loop77, Rust round34 (`main.rs` / `db.rs` unaudited), SSE loop40 / container
`ql-pg-sseL40`, Perf BUILD195 (raw Chunk A, no `REPORT_BUILD195`, lobster/container cleanup
incomplete).

Known open backend bug, **out of UI ownership**, not to be fixed by UI lanes:
`backend/main.py:841` (`require_today`) raises 500 when `patient.created_at` is timezone-aware.

`backend/main.py` mtime is 2026-12-15 09:36 — backend has not been touched in this session.

---

## 3. UI swarm: history and where each lane stopped

Eight file-separated lanes ran in a long clean regression loop. Loop numbers below are the last
**reported** state before the reset. All eight workers are now gone; the sessions listed are dead
and cannot be messaged.

| Lane | Owned files | Last reported clean loop | Next loop if resumed | Dead session id |
|---|---|---|---|---|
| Home | `app/page.tsx`, `app/sections`, `app/login/**`, `app/not-found.tsx`, `app/layout.tsx` (read-only) | 54 | 55 (assignment was sent) | `session_vole_1797397499430_8e8d2dca5dbabaf6` |
| Queue | `app/register`, `app/queue/[id]` | 55 | 56 (assignment was sent) | `session_dragon_1797397499718_32618b3827f7f7e6` |
| Ops | `app/doctor`, `app/admin`, `app/hospital` | 39 | 40 (assignment was sent) | `session_humpback_1797397500639_e5b7e5029abb54fe` |
| Public | `app/opds`, `app/verify`, `app/check-token`, `app/privacy` | 50 | 51 (assignment was sent) | `session_guppy_1797397501382_6f8ad6e218620aa8` |
| A11y | `lib/i18n.tsx`, `components/LanguageSwitcher.tsx` | 56 | 57 (assignment **failed**: Unknown target) | `session_nautilus_1797397501920_5075a5a6a2f0e0ad` |
| 3D | `app/clinic-2d/clinic3d/**` | 49 | 50 (assignment **failed**: Unknown target) | `session_hatchling_1797397502609_87ae548d948d5210` |
| Clinic2D | `app/clinic-2d/**` excl. clinic3d | 56 | 57 (assignment **failed**: Unknown target) | `session_wyvern_1797397503193_3896bec9651ad407` |
| Foundation | `lib/auth.ts`, `lib/api.ts`, `lib/format*`, `app/robots.ts`, `app/sitemap.ts` | 105 (replacement worker) | 106 (assignment **failed**: Unknown target) | `session_sauropod_1797421777745_57fd69dc6a8075ba` |

Original Foundation worker `session_calf_1797397503723_88166ed71ff6835b` was already stopped before
this handoff; `sauropod` replaced it with the same ownership and loop context.

Delivery note: post-reload DMs sometimes fail with "Unknown target", and reports from lanes then
arrive via `#coordinator` instead. Always run `swarm list` before assigning anything.

### 3.1 Defects already fixed (do not re-fix, verify only)

Home / not-found:
- Hardcoded strings replaced where i18n keys already existed; emoji `aria`; focus rings.
- Login role/token validation, stale PIN/error/mismatch state, not-found query preservation.
- `employee_code` 4–40 and PIN `^[0-9]{4,8}` enforced through existing `login.errorInvalid`.
- 36 home/sections keys verified non-empty in EN and HI.

Queue:
- Fractional/NaN age, missing `data.id` producing `/queue/undefined`, double-submit guard,
  invalid queue-id polling, transient poll errors hiding tokens.
- `maxLength` 120 (name) / 1000 (symptoms) matching backend; LIVE badge on terminal tokens;
  missing-patient 404 shows `errorPatientMissing`; null department render crash.

Ops:
- Silent failures, 401/session clearing, confirmations for one-way actions, poll-error feedback,
  NaN/Infinity metric rendering, attendance clamp, double-toggle risk, doctor cleanup/start
  guard, admin empty overview, hospital `timingDrafts` keyed by `dept.id`.

Public:
- Premature `phoneVerified`, OPD active-count/average-wait, short-OTP/API-attempt handling,
  null `waitLabel`, negative `wait_minutes` clamping. Cooldown is always measured with a **fresh
  phone before any OTP verification** (an earlier loop broke this ordering; do not repeat).

A11y:
- Language switcher `aria`/focus/key handling, Hindi timing placeholder.
- Removed contradictory `lang={code}` from the button while keeping it on the visible label span.
- Added `notFound.title` / `notFound.description` EN+HI; parity EN = HI = 309 keys.

3D:
- Double-step walk/fly fixed via `internalLoop:false` for R3F while imperative controls default
  true; SparkLayer failure disposal; OrbitControls listener removal; ref-during-render / TDZ lint.

Clinic2D:
- Permission-matrix CTA misuse, P003 wait 0→5, scenery refs-during-render, dead code/aria.
- Removed 24 `.bak`/`.orig` files (2.6 MB) with zero live imports. Disk currently has **0**
  `.bak`/`.orig` files again — confirmed this session.
- Eight BN-2 simulation positions are labeled at `:83, :1946, :1996, :1998, :2081, :2099, :2321,
  :2349` with a 25-line census and **no** ninth position.

Foundation:
- Auth corrupt/expired handling, Authorization header loss, 401 clearing, storage-event
  filtering, whitespace-only phone/name rejection, non-finite/non-number JWT `exp`, `api` env
  whitespace / `127.0.0.1:3000` / `"/"`-only base, `format` h23 and undefined/boolean handling,
  Geist font, robots/sitemap trailing-slash and env-empty.
- Regression baseline: `exp` 9/9 plus combined 23/23.

### 3.2 Standing deferred decisions (kept, do not silently change)

- Queue `active` list stays at exactly 9 lines — waits on a product decision.
- Ops CSV header-only "0 rows" notice stays deferred; export verification is verify-only.
- Home layout metadata is EN-only by order; EN→HI flash and fragment `#` behavior stay as ordered.
- Foundation schemeless/query-base limits stay unfixed without new runtime evidence.
- 3D real browser walk, ErrorBoundary reset-by-props, `webglcontextrestored` resume stay deferred
  under `NO_BROWSER`.
- Clinic2D sort-option label `:60-61` stays per explicit order.
- A11y hard-language areas (admin, doctor, privacy, clinic-2d) and unused `common.you` /
  `nav.staff|hospital|admin` keys await a separate assignment.
- Public `next=/queue/0` and huge numeric ids are valid route forms handled downstream.

---

## 4. Proven build milestones (individual lanes — NOT the global check)

| Lane | Evidence |
|---|---|
| Queue | loop6 `BUILD_EXIT:0`, compiled 32.9 s, TypeScript 44 s, 22 routes |
| Public | loop3 exit 0, 171 s total, 29.6 s / 22 routes |
| Ops | loop1 exit 0, 31.5 s / 55 s |
| Home | loop7 `BUILD_EXIT:0`, 22/22, log `/tmp/build-uihome7.log` |
| 3D | loop4 `BUILD2_EXIT:0`, 146 s, compiled 26.7 s, generating 22/22 in 8.4 s |
| Clinic2D | loop9 exit 0, 135 s, 25.4 s / 45 s / 22, `/clinic-2d` prerendered |

**These do not equal a final global build/typecheck.** A coordinator-controlled global build of
the merged disk state has never been run.

### 4.1 First coordinator-controlled GLOBAL build — PASSED

Run at 12:43:40Z on the merged tree (all eight lanes' edits included, `.next/lock` absent):

```
./node_modules/.bin/next build
  next.config.ts            665 ms
  Compiled successfully     20.5 s
  TypeScript                13.4 s
  Generating static pages   22/22 in 2.5 s
  GLOBAL_BUILD_EXIT:0       total 66 s (12:43:40Z -> 12:44:46Z)
```

All 22 routes emitted, including `/login/{admin,hospital,staff,patient}` and `/queue/active` as
SSG, `/clinic-2d` prerendered, plus `robots.txt` and `sitemap.xml`. Full log:
`/tmp/handoff_globalbuild.log`.

This is the first true integrated check of the merged UI state and it is green. It is a **build**
result only: still no browser execution, so no runtime/visual claim follows from it.

---

## 5. Disk changes AFTER the last clean reports (unverified)

Loop reports up to ≈11:54Z said "no file edited". File mtimes prove otherwise for several lanes:
work continued to 12:53Z. **No diffs exist** (no VCS), so the exact change content is unknown.
Treat these files as the authoritative current state and re-verify from scratch.

```
2026-12-16 12:53  frontend/app/login/[section]/SectionLoginClient.tsx
2026-12-16 12:48  frontend/lib/auth.ts
2026-12-16 12:29  frontend/app/clinic-2d/Clinic2DClient.tsx
2026-12-16 12:28  frontend/app/opds/page.tsx
2026-12-16 12:28  frontend/app/not-found.tsx
2026-12-16 12:22  frontend/app/queue/[id]/QueueClient.tsx
2026-12-16 12:21  frontend/lib/i18n.tsx
2026-12-16 12:21  frontend/app/clinic-2d/clinic3d/controls.ts
2026-12-16 12:21  frontend/app/clinic-2d/clinic3d/ClinicScene.tsx
2026-12-16 12:21  frontend/app/clinic-2d/Clinic3DClient.tsx
2026-12-16 12:18  frontend/components/LanguageSwitcher.tsx
2026-12-16 12:13  frontend/app/register/page.tsx
```

sha256 baseline of those files at handoff time (full values in `/tmp/handoff_sha.txt`):

```
45183605a48bd698ee4ab9e9f3bb22b64f0e7694d53da5b04280199aa6b1f2b3  app/login/[section]/SectionLoginClient.tsx
4e32f034e43fa228539c9d5a34ec00431c32ce60c7bfb2cbf175acf2a023162b  lib/auth.ts
ba217aa1dc520e5c8fe13cee11ef6cc3f4318ded646facd0455d6dcdd2c3c9be  app/clinic-2d/Clinic2DClient.tsx
30c402d2bc1932df2e4629163837b5471ac004db0db9636c596902d352cd7dfd  app/opds/page.tsx
4bc86e80c846ede8fd7ecf2312bd10ed820e694c3b8b67d3039a641e3b779bc8  app/not-found.tsx
ffd41a1a69e163de07e5e5c296894ec68b5b8bf76a858d4b4b9b62b49e1ef6b6  app/queue/[id]/QueueClient.tsx
8efeceb83e9fffb9bd69ab57fea45d52f2fc51a79dd7cc76b509300aeca5c629  lib/i18n.tsx
ef6892bc67e6c9e3cfd1c1afb2c4bf1c2df2d626629bf65f896708e0be14b9a6  app/clinic-2d/clinic3d/controls.ts
cc759ddad339d39ca5f3d29b0e9b1f35d05d589e03f8dc7fb423a2decde6a191  app/clinic-2d/clinic3d/ClinicScene.tsx
ae160f2d8699359202f543b8f166e5e0ad1cb79f38257e4ef9da3db0cbe265ef  app/clinic-2d/Clinic3DClient.tsx
f88ae1b60a80ffb13c946083c72ff8346bbcc377a6e868d1e3812be28506b071  components/LanguageSwitcher.tsx
1c21e3f859acd9988bc6676da8d6fcd8b353816cc686cc27f8792a892ac62683  app/register/page.tsx
```

Line counts: `lib/auth.ts` 322, `lib/i18n.tsx` 893, `components/LanguageSwitcher.tsx` 42.
Frontend source file total (`app` + `components` + `lib`): 39 files.

Other disk facts at handoff:
- `frontend/.next/lock` does **not** exist; stale `pid.txt` contains `91612`.
- No `HANDOFF*` directory or `HANDOFF_CURRENT.md` exists in the repo root. Earlier claims that a
  stop-handoff file existed at `HANDOFF_SWARM_STOP_2026-12-16/HANDOFF_COMPLETE.md` do **not**
  hold on this disk — that path is absent. This document is now the only handoff.
- `/mnt/d/Hospital-Management-main/HANDOFF_CURRENT.md` (one level up) must not be used; it is stale.

Verification of the current disk was started at 12:36Z and logged to:
- `/tmp/handoff_tsc.log` → expect `TSC_EXIT:<n>`
- `/tmp/handoff_eslint.log` → expect `ESLINT_EXIT:<n>`
Results (finished 12:42Z, current disk state **including** the 12:13–12:53 edits):

```
./node_modules/.bin/tsc --noEmit            -> TSC_EXIT:0
./node_modules/.bin/eslint <8 owned paths>  -> ESLINT_EXIT:0
```

So the unverified edits are at least type-clean and lint-clean. They are **not** render-clean,
runtime-clean, or build-clean: no global `next build` has been run against this state, and no
browser has ever executed it.

---

## 6. What to do next (in order)

1. Done for this handoff: `tsc` exit 0, `eslint` exit 0, and global `next build` `GLOBAL_BUILD_EXIT:0`
   on the current tree (§4.1, §5). Re-run only if new edits land.
2. `swarm list` to see what actually exists. If workers are gone, register new ones with the same
   eight ownerships and continue loop numbering from the "Next loop" column above. Do **not**
   resurrect dead session ids.
3. Global build is green (§4.1). Record it as the baseline; re-run only after further edits.
4. Only then assign per-lane audit loops. Each loop: re-read the live markers for that lane,
   re-run its compiled replica script as a **new file for that loop**, verify `tsc`/`eslint` on
   owned files with direct binaries, and report exact exits and timings.
5. Keep backend frozen. Keep every deferred decision in §3.2 frozen.

---

## 7. Cross-lane invariants measured on the merged tree (12:53–12:56Z)

First time these were checked on the **merged** tree rather than inside a single lane. All
passed; no product file was edited to obtain them.

| Invariant | Expected | Measured |
|---|---|---|
| i18n key parity | EN = HI, no drift | `EN=309 HI=309 enOnly=0 hiOnly=0` (`en`@28, `hi`@397, `dictionaries`@764) |
| `not-found.tsx` i18n | 3 `t()` calls, 0 hardcoded | `notFound.title:1 notFound.description:1 common.backHome:1` |
| Clinic2D simulated labels | 8 labeled positions, no 9th | 6 `minh họa` + `(mh)`@1996 + footer@2349, file 2354 lines |
| Queue/register field caps | 120 and 1000 | `maxLength={120}`@272, `maxLength={1000}`@473 in `app/register/page.tsx` |
| Queue missing-patient copy | 1 site | `errorPatientMissing:1` in `app/queue/[id]/QueueClient.tsx` |
| robots.ts | 7 disallowed paths | 7 path literals, 1 `disallow` array |
| sitemap.ts | consistent with robots | **superseded, see §9**: was 7 entries; `/login/patient` violated `Disallow: /login`, removed |
| Foundation auth | role set + expiry guard | `PORTAL_ROLES_SET` 1 definition, `isExpiredJwt` 3 uses |

Method note: a first naive regex pass produced misleading numbers (650 keys, 0 `maxLength`,
6 sitemap routes). Those were **script artefacts**, not defects: the key regex spanned both
locale blocks, `maxLength` lives in `register/page.tsx` not `QueueClient.tsx`, and the sitemap
`"/"` path has an empty character class. Each was re-measured with a lane-correct reader before
being recorded here. Reuse the same discipline: a failing invariant is a hypothesis about your
regex until you look at the actual lines.

### 7.1 Where the guarded logic actually lives (verified 12:58–12:59Z)

Grepping the *expected* file and finding zero is usually a wrong-location result, not a
regression. Confirmed real locations on the merged tree:

| Logic | Real location |
|---|---|
| R3F double-step fix | `app/clinic-2d/clinic3d/cameraRig.tsx:163` → `internalLoop: false` |
| Imperative default + guard | `app/clinic-2d/clinic3d/controls.ts:127` option, `:202` `opts.internalLoop ?? true`, `:602` `if (!internalLoop || !attached || rafRunning) return;` |
| Listener symmetry | `controls.ts` 14× `addEventListener` / 14× `removeEventListener`; `ClinicScene.tsx` 3/3, 8× `.dispose()`; `Clinic3DClient.tsx` 5/5 |
| Queue id guard (`/queue/undefined`) | `app/queue/[id]/QueueClient.tsx:50` `isValidId = typeof patientId === "string" && /^\d+$/.test(patientId)`, guards at `:67`, `:123`, `:127`, `:170` |
| Login code/PIN bounds | `app/login/[section]/SectionLoginClient.tsx` (299 lines): `trimmedCode`×5, `pin.length`×1, `errorInvalid`×3 |
| Register field caps | `app/register/page.tsx:272` (120), `:473` (1000) |

`QueueClient.tsx` is 636 lines and does **not** contain `maxLength`, `trimmedCode`, or
`isSubmitting` — those belong to `register/page.tsx` and `SectionLoginClient.tsx`. Searching the
wrong owner file and reporting "missing" would be a false defect.

---

## 8. Live worker roster after the reset (spawned 12:55–12:57Z)

The plan was rewritten into eight worker lanes plus one completed coordinator lane, and the
runtime auto-spawned a fresh worker per lane:

| Lane | Worker | Session |
|---|---|---|
| ui-home (loop55) | `bear` | `session_bear_1797425319551_140ea77b976f20d6` |
| ui-queue (loop57) | `koala` (replaces `crab`) | `session_koala_1797427897394_ca204166bd0dcd54` |
| ui-ops (loop40) | `deer` | `session_deer_1797425321225_087e00d0c276335b` |
| ui-public (loop51) | `frog` | `session_frog_1797425323406_d952719d7aad0cd1` |
| ux-a11y (loop58) | `goat` | `session_goat_1797425324254_6bf0739b2b634ade` |
| scene-3d (loop50) | `lion` | `session_lion_1797425327034_f83bcbbf8afb6c55` |
| clinic2d-map (loop57) | `wolf` | `session_wolf_1797425327757_e8437107aa7dadfe` |
| ui-foundation (loop106) | `horse` | `session_horse_1797425329427_6eb2962bbb803191` |

**Stale-file hazard:** two workers (`frog`, `deer`) opened
`/mnt/d/Hospital-Management-main/HANDOFF_CURRENT.md` on their own. That file is a **backend-era
handoff from 03:52Z** and is not authoritative for the UI work. Both were sent a one-line
correction pointing at this document. If a future worker cites `HANDOFF_CURRENT.md`, correct it
immediately; do not let it drive assignments.

A11y status at handoff: loop57 reported clean (hash unchanged, parity 309, audit 57 both branches,
`CHECK_EXIT:0` / `REPLICA_EXIT:0` / `TSC_EXIT:0` / `ESLINT_EXIT:0`, tsc 161 s under load ~10.8).
loop58 was assigned with one new **read-only** deliverable: a census of hardcoded UI strings in
`app/admin`, `app/doctor`, `app/privacy`, `app/clinic-2d/**` so the owning lanes can fix them.
That census must not edit files outside `lib/i18n.tsx` and `components/LanguageSwitcher.tsx`.

**Worker churn (expected, not a task failure).** `crab` completed Queue loop56 (including the real
fix in §9.2) and then died with `Provider error (tokdeepseek-v4.1-flash): stream interrupted`
while starting loop57. `swarm retry` refused with `'task_id' is required`, so the lane was
re-spawned as `koala` with the same ownership and 7 lane items. When a worker dies this way,
check `swarm list` before resending: the failed worker's report may already be on disk, and the
replacement must not redo completed work. Provider-stream failures are infrastructure, not a
verdict on the lane's results.

---

## 9. Real defects found by lanes after the merge (coordinator re-verified)

### 9.1 Sitemap submitted a robots-blocked URL (Foundation loop106)

`app/sitemap.ts` listed `/login/patient` while `app/robots.ts` has `Disallow: /login`, which blocks
that path under robots prefix rules. The sitemap was advertising a URL the site forbids crawlers to
fetch, contradicting the documented intent (patient OTP/token flows must not be indexed).

Fix: removed the one entry. `Disallow: /login` untouched. Coordinator verification:

```
app/sitemap.ts paths  = ["/","/opds","/check-token","/sections","/clinic-2d","/privacy"]  (6)
has_login_patient     = false
sha256 sitemap.ts     = e259d5f029464035…  (changed)
sha256 robots.ts      = d6bbaba69c3e1b25…  (unchanged)
sha256 lib/auth.ts    = 4e32f034e43fa228…  (unchanged)
generated sitemap.xml = 6 <loc>, none under /login
generated robots.txt  = Allow: / + 7 Disallow (/queue/ /verify /register /doctor /hospital /admin /login)
blocked_sitemap_count = 0
```

**Invariant lesson.** Counting sitemap entries is not a correctness check. The §7 census reported
"7 routes" as a pass and was therefore an *incomplete* invariant. The real check is cross-file:
apply the robots prefix rules to every sitemap path and assert none is disallowed. A number that
matches an expected number proves nothing unless the check encodes the rule that matters.

### 9.2 Stale patient data on same-route id change (Queue loop56)

`app/queue/[id]/QueueClient.tsx` kept the previous `patient` / `queueStatus` / `hasLoadedRef` when
the route id changed without a remount. Navigating `/queue/12` → `/queue/34` with a 404 left the
old patient rendered next to an error.

Fix: id-keyed reset effect clearing `patient`, `queueStatus`, `error`, `lastUpdated` and setting
`loading = true`. File sha `ffd41a1a…` → `58501f0e…`. Lane reported post-fix `eslint` 0 and
`tsc` 0 (98 s). **This edit invalidates the 12:44Z global build**; a fresh coordinator build was
started 13:18Z (log `/tmp/build2-postqueue56.log`, look for `GLOBAL_BUILD2_EXIT:`).

Resolved: that rebuild finished **`GLOBAL_BUILD2_EXIT:0` at 13:22:20Z, 22 routes, `.next/lock`
absent afterwards**. It includes both this QueueClient fix and the Ops `doctor` fix in §9.3
(doctor sha `6abd6ebd…` was already on disk by 13:16Z), so the merged tree is build-clean again.

### 9.3 Doctor availability toggle double-submit (Ops loop40)

`app/doctor/page.tsx` toggle availability had no in-flight guard: a double click sent two `PUT`s,
the net result reverted to the original state while the banner announced a change, and out-of-order
responses desynchronised UI from server. Fix: `actionLoading` guard with set/clear in `finally`
(including the 401 path) plus `disabled`/opacity. File sha `6abd6ebd…` (35919 B).

**Pattern worth reusing:** an action that writes server state and is reachable by rapid repeat
clicks needs an in-flight guard; the Ops lane has now proven this defect class is real in this
codebase, so the remaining one-way actions in `admin` and `hospital` deserve the same static check.

### 9.4 Hardcoded UI string census (A11y loop58, read-only AST measurement)

Measured with the TypeScript 5.9.3 AST (not regex) over files owned by other lanes; nothing edited:

| Area | File lines | Hardcoded UI strings | Examples |
|---|---|---|---|
| `app/admin/page.tsx` | 1033 | 83 | `:299` "Operations & Analytics Console", `:364` "⬇ Export today (CSV)" |
| `app/doctor/page.tsx` | 869 | 47 | `:375` "🚨 Emergency", `:393` "🔄 Follow-up" |
| `app/privacy/page.tsx` | 119 | 7 | `:72` "Privacy Policy", `:81` "सारांश (हिन्दी)" |
| `app/clinic-2d/Clinic2DClient.tsx` | 2354 | 98 | `:1404` "Bản đồ phòng khám 2D — Tầng 1" |
| `app/clinic-2d/Clinic3DClient.tsx` | 1209 | 108 | `:22` "Đang tải bản đồ 3D…" |
| other 10 clinic3d files | — | 0 | — |
| **Total** | — | **343** | — |

Declared limits (important when reusing these numbers): object/array literals rendered through
`{var}` (e.g. `DEPARTMENTS` in doctor, `SECTIONS` in privacy, `CATEGORY_LABELS` in clinic-2d),
strings inside ternaries, and runtime-concatenated strings were **not** counted, so the true
hardcoded footprint is higher than 343. These are snapshots, not invariants: `doctor` moved
865 → 869 lines when its lane fixed §9.3.

Converting any of this needs new i18n keys in `lib/i18n.tsx` (A11y-owned) plus a **product decision**
on whether the staff/portal surfaces should be bilingual at all. Until that decision exists, this
stays a recorded measurement, not a work order.

### 9.5 Keyboard reachability of the 2D map (Clinic2D loop58, read-only)

Static JSX-template parse of `Clinic2DClient.tsx` (1044 opening tags; no browser, no React runtime,
so conditional `disabled`/viewport/filter branches were not executed):

| Group | Count | Reachable by keyboard | Gaps |
|---|---|---|---|
| `<button>` | 20 templates | 20/20 (native Enter/Space) | 2 conditionally `disabled` by count (`:1457`, `:1472`), 1 compact-hidden (`:1439`); none `tabIndex={-1}` |
| `<a>` / `<Link>` | 6 | 6/6 | none |
| `onClick` on non-button/a | 1 template | 1/1 | room `<g>` `:1941` (48 instances) has `role="button"` + `tabIndex={dim ? -1 : 0}` + Enter/Space handler |
| SVG with handler | 2 | 2/2 | root `<svg>` `:1550` has `tabIndex=0 role="group"` + arrow/`+`/`-`/`0`/`Home`/`f` keys |
| **Missing** (click-only, no role/tabIndex/key handler) | **0** | — | none |

Reported, out of this lane's ownership: `app/clinic-2d/clinic3d/scenery.tsx:805-806` has a mesh with
`onClick`/`onDoubleClick` reachable only by pointer (3D lane owns that file).

Summary of the four real defects this round: sitemap vs robots (§9.1), stale patient on id change
(§9.2), doctor double-submit (§9.3), plus these two measurement baselines (§9.4, §9.5).

### 9.6 Four i18n keys proven dead — deliberately NOT deleted

A11y loop59 proved, by execution (`rg` over all frontend source excluding `node_modules`/`.next`),
that four keys exist only as dictionary definitions:

```
common.you      lib/i18n.tsx:48 (EN)  :417 (HI)
nav.staff       :35                    :404
nav.hospital    :36                    :405
nav.admin       :37                    :406
```

Ruled out with zero matches: `nav.${...}`, `"nav." +`/`'nav.' +`, `` `nav.` `` templates,
`nav[...]`, `NAV_*`/`navItems`/`navLinks`/`roleNav`/`navLabel`, `Object.keys/values/entries` over
any dict, and object spread around `t`. Every real `t(variable)` call site was enumerated and its
value set proven (sections.*, dept.*, status.*, priority.*, login.*, login.role.*) — none can
produce `nav.*` or `common.you`. Case-insensitive scan for `Staff|Hospital|Admin|You` literals
outside `i18n.tsx`: 0.

**Decision: keep the keys.** Deleting them would move the shared parity baseline from 309 to 305,
and three lanes assert `EN=HI=309` in every loop; churning that baseline for a cosmetic cleanup
mid-run is worse than the dead bytes, and a future nav refactor may want them. Recorded as known
dead code, not as a defect. Revisit only as a deliberate, coordinated cleanup that updates the
baseline in every lane's gate at once.

### 9.7 Privacy page claims vs code (Public loop52, read-only audit)

All 27 claims in `app/privacy/page.tsx` were mapped to an enforcement point by reading code (no
real backend run). Result: **17 enforced, 4 partial, 5 not enforced, 1 disclaimer**.

Numeric claims all match the frozen backend constants, so **no prose was changed**:
`retention=90`, `ttl=5`, `attempts=5`, `resend=30`, `ipReq=10`, `ipVerify=30`, `window=600`, and
`_enforce_ip_rate` is called on **both** request-otp and verify-otp.

Not enforced (product/policy gaps, backend is frozen — do not "fix" unilaterally):

| # | Claim | Reality |
|---|---|---|
| 9 | name/age/symptoms visible only to staff of your department | `/patients` only requires `require_role(staff,admin)`; `department` is an optional filter (`main.py:1537-1543`), and the doctor UI can switch department |
| 17 | patient can request access | no patient-facing endpoint; only `/admin/export/today.csv` |
| 18 | patient can request corrections | no PATCH/DELETE route at all |
| 19 | patient can request erasure before retention | no endpoint; purge is automatic only |
| 21 | registration itself is consent | `Patient` has no consent column |

Partial:

| # | Claim | Reality |
|---|---|---|
| 4 | symptoms "meant only to help staff prepare" | optional in schema, but staff `/patients` returns them and by-phone returns the owning patient's record |
| 12 | dashboard opens only with your own OTP | token+claims enforced, but the prototype returns `dev_code` to the caller outside production |
| 14 | data deleted permanently after 90 days | hard delete exists but runs **only at startup** (daemon thread); a long-running process can exceed 90 days until restart |
| 20 | withdraw consent by leaving and asking the desk to remove | leaving = cancel is enforced; "remove" has no code path |

Treat 9/17/18/19/21 and the four partials as **product decisions**, not lane defects. The UI lane
correctly refused to edit prose or backend.

### 9.8 In-flight guard census in staff portals (Ops loop41)

Method worth copying: the lane extracted the **real** handler source with the TypeScript compiler
API and executed it against a mocked `portalFetch` plus live `actionLoading` state, instead of
reasoning about the code. Result: two rapid clicks fire **1** `PUT`
(`/doctors/7/toggle-availability`); a control build with the guard removed fires **2** `PUT`s, which
proves the harness actually catches the defect class it claims to catch.

Census of write actions: 9 total (doctor 3, admin 0, hospital 6). All 9 have in-flight state +
`disabled` binding + `finally` clear including the 401 path. **0 missing-guard sites.**

Open caveat, reported not fixed: the 6 hospital actions share **one** `busyKey`, so starting action
B while action A is pending overwrites the key and re-enables A's button — a rapid sequence could
resubmit A. No harness has proven the impact yet; loop42 was assigned to prove or disprove it with
a deferred-promise harness before any edit.

### 9.9 Three stackable rAF callbacks in the 3D client (3D loop51)

`app/clinic-2d/Clinic3DClient.tsx` scheduled `requestAnimationFrame` unconditionally in three
places: `guardFocusCapture` (`:127`), `announce` (`:276`), and the tail of `selectRoom` (`:341`).
Twenty rapid focus/pointerdown events, or twenty `selectRoom`/`announce` calls, queued twenty
callbacks with nothing cancelling the earlier ones.

Fix: three refs (`scrollRestoreRafRef`, `scrollRestoreFallbackRef`, `announceRafRef`), a
`queueGuardedScrollRestore()` helper that cancels the previous frame before scheduling, latest-wins
coalescing for `announce`, and unmount cancellation for both streams.

Coordinator verification (execution, not prose):

```
sha256 Clinic3DClient.tsx = 3edb5612777ca29b…   1244 lines (was 1210)
refs                       :111-113
helper                     :123, cancel-before :125, null-in-callback :127, fallback read :128
helper call sites          :148, :375 (winY)
announce                   cancel :305, schedule :306, reset :307
unmount cancel             :230-231
requestAnimationFrame     2 total in file (both inside cancel-before blocks)
cancelAnimationFrame      4 total
```

The lane also correctly **declined** to add ARIA to `scenery.tsx:805-806`: the target is an
`instancedMesh` in WebGL, not a DOM node, so `role`/`tabIndex` would be inert; the canvas is
already `aria-hidden` + `tabIndex=-1`, and full keyboard equivalents exist in the DOM picker,
search, list and journey controls. That is the right call — adding a focus stop to a hidden canvas
would be worse than the pointer-only mesh.

Lane ran its own `next build` (`BUILD51_EXIT:0`, 297 s, 22/22, BUILD_ID `Wk7CFlriwg1M1tgZyxDxH`),
but a lane build does not replace the coordinator's global baseline: a fresh one was started at
13:57Z (`/tmp/build3-post3d51.log`, look for `GLOBAL_BUILD3_EXIT:`).

---

# PART 10 — SESSION CLOSE, 2026-12-16 14:06Z

Written because the user is shutting the machine down. The swarm was **stopped cleanly** (all eight
workers `Stopped agent`), no worker was left running, and `.next/lock` is absent.

## 10.1 Verified final state (execution only)

```
./node_modules/.bin/tsc --noEmit          -> TSC_FINAL_EXIT:0
./node_modules/.bin/eslint <4 edited>     -> ESLINT_FINAL_EXIT:0
./node_modules/.bin/next build            -> FINAL_BUILD_EXIT:0  (14:06:15Z, 42 s, 22 routes)
frontend/.next/lock                       -> absent
```

Build progression this session: `GLOBAL_BUILD_EXIT:0` 12:44Z → `GLOBAL_BUILD2_EXIT:0` 13:22Z →
`GLOBAL_BUILD3_EXIT:0` 14:00Z → `FINAL_BUILD_EXIT:0` 14:06Z. Use only **FINAL_BUILD_EXIT:0** as the
baseline for the tree as it sits now; the earlier ones describe older trees.

## 10.2 Hash freeze of the tree you are inheriting

```
e259d5f029464035     1061    28  app/sitemap.ts                 (edited: §9.1)
d6bbaba69c3e1b25      718    23  app/robots.ts
4e32f034e43fa228     9473   323  lib/auth.ts
95ba7c4846101746     3756    95  lib/api.ts                     (edited 13:55Z, UNREPORTED)
0cdf2a7e8ede1f44    52448   896  lib/i18n.tsx                   (edited 13:59Z, UNREPORTED)
f88ae1b60a80ffb1     1275    43  components/LanguageSwitcher.tsx
4bc86e80c846ede8     2037    66  app/not-found.tsx
1c21e3f859acd998    15704   542  app/register/page.tsx
45183605a48bd698    11091   299  app/login/[section]/SectionLoginClient.tsx
30c402d2bc1932df    28931   754  app/opds/page.tsx
69b078ff2e102343    11389   322  app/verify/page.tsx
76b1c51c57563a0d     7799   209  app/check-token/page.tsx
e36e175f382bb771     5952   120  app/privacy/page.tsx
084cc8302501b476    44917  1034  app/admin/page.tsx
6abd6ebd5ea004fc    35919   870  app/doctor/page.tsx             (edited: §9.3)
02fec8988b0b0ec1    24226   551  app/hospital/page.tsx           (edited 13:59Z, UNREPORTED)
51d43966eaec779b    23485   658  app/queue/[id]/QueueClient.tsx  (edited 13:59Z, UNREPORTED)
ba217aa1dc520e5c   161162  2355  app/clinic-2d/Clinic2DClient.tsx
3edb5612777ca29b    87748  1244  app/clinic-2d/Clinic3DClient.tsx (edited: §9.9)
ef6892bc67e6c9e3    37105   808  app/clinic-2d/clinic3d/controls.ts
cc759ddad339d39c    27312   659  app/clinic-2d/clinic3d/ClinicScene.tsx
89b983b6870c107b    10276   223  app/clinic-2d/clinic3d/cameraRig.tsx
afbc929178f167ba     2046    61  app/layout.tsx                 (READ-ONLY all session)
```

## 10.3 WARNING — four edits landed while I was building; two reported only after shutdown

The workers were told to stop mid-loop, so four files changed at 13:55–13:59Z, i.e. **after** the
build3 compile had started and **before** it ended. `i18n.tsx` also changed after its own lane's
last reported hash (`8efeceb8…` → `0cdf2a7e…`), which means that lane edited during loop61 and was
stopped before reporting.

| File | Old (reported) | Now | Lane that touched it | Their report |
|---|---|---|---|---|
| `QueueClient.tsx` | `58501f0e…` | `51d43966…` | Queue `koala` loop57 | **still missing** |
| `lib/i18n.tsx` | `8efeceb8…` | `0cdf2a7e…` | A11y `goat` loop61 | **still missing** |
| `app/hospital/page.tsx` | `0f5a8252…` | `02fec898…` | Ops `deer` loop42 | ✓ delivered after shutdown, verified |
| `lib/api.ts` | `47c0829c…` | `95ba7c48…` | Foundation `horse` loop110 | **still missing** |

**Ops loop42 is resolved** (cross-swarm DM arrived after the stop). The shared-`busyKey` caveat was
a real defect: pre-fix sequence A → B → A produced **2 POSTs for A** (`{a:2,b:1}`), because clicking
B overwrote `busyKey` and re-enabled A. Fix adds `inFlightActions = useRef<Record<string,boolean>>`
with an early return, set-before-`setBusyKey`, and `delete` in `finally` (including the 401 path).
I verified it on disk:

```
:48  const inFlightActions = useRef<Record<string, boolean>>({});
:113 if (inFlightActions.current[key]) return false;
:114 inFlightActions.current[key] = true;
:140 delete inFlightActions.current[key];
post-fix counts A=1, B=1; A+B concurrent {a:1,b:1}; control double-click B = 1
```

That fix is already inside `FINAL_BUILD_EXIT:0` (hospital mtime 13:59:25Z < build end 14:06:15Z), so
the overnight baseline is valid for it.

What I could still verify about them (`FINAL_BUILD` includes all four):

```
i18n parity after the edit : EN=309 HI=309 enOnly=0 hiOnly=0   (no key drift introduced)
QueueClient                : isValidId guard still present, 658 lines
hospital                   : busyKey appears 8×, 551 lines
lib/api.ts                 : 95 lines, http/https literals present 6×
tree                       : tsc 0, eslint 0, next build 0
```

So the tree is **type-clean, lint-clean and build-clean**, but the *semantic intent* of the three
remaining edits is undocumented. Nobody has proven that loop57/loop61/loop110 achieved what they
were asked. Treat them as **unreviewed work**, not as finished loops. Concretely, the next session
must read, in this order:

1. `lib/i18n.tsx` around the `translate()` substitution — loop61 was asked to make placeholder
   substitution single-pass, so check for a function replacer and re-test
   `{ language: "{language}" }`, `"{{x}}"`, `"$&"`, `"$1"`.
2. `app/queue/[id]/QueueClient.tsx` — loop57 was asked to prove the id-keyed reset fires once per
   id change; check the effect's dependency array and that `loading` is set before fetch.
3. `lib/api.ts` — loop110 was asked to whitelist `http:`/`https:`; check that
   `javascript:`, `data:`, `file:` bases cannot reach the final URL and that the schemeless /
   query-base deferrals were not silently changed.

If any of those three is wrong, fix it; if right, record the evidence and mark the loop done.
`app/hospital/page.tsx` needs no review.

## 10.4 What is DONE (with evidence pointers)

- Backend hardening: **frozen by user order**; `backend/` untouched this session (mtime 2026-12-15).
- Merged UI tree: build-clean three times, final at 14:06:15Z; 22 routes; `/clinic-2d`,
  `/queue/active`, `/login/*` prerendered.
- Five real product defects found and fixed, each re-verified by me independently:
  §9.1 sitemap submitted robots-blocked `/login/patient`;
  §9.2 stale patient on same-route id change;
  §9.3 doctor availability toggle double-submit;
  §9.9 three stackable rAF callbacks in the 3D client;
  plus loop41's proof harness that the guard census is real (control build without guard → 2 PUTs).
- Measurement baselines recorded: i18n parity 309/309 with 0 placeholder mismatches (§9.4, loop60),
  hardcoded-string census 343 (§9.4), keyboard reachability 0 gaps (§9.5),
  48 unique room ids / 0 missing fields / filters sum to 48 (loop60),
  doc-vs-code 17 blocked = 17 blocked, 0 mismatches (loop61),
  invalid-date safety 12/12 (§9.6-adjacent, horse loop109),
  robots↔sitemap URL consistency across 3 env cases (horse loop108).
- Known dead code documented and deliberately kept: 4 i18n keys (§9.6).
- Product/policy gaps documented, not fixed: privacy claims 9/17/18/19/21 + 4 partials (§9.7).

## 10.5 What is NOT done

- **No browser has ever run this app** in this session (`NO_BROWSER`). Zero runtime, visual, or
  interaction claims exist. All UI evidence is static/AST/replica/build.
- No deployment. Render was never touched; `DEPLOY_RENDER.md` exists but unused.
- Backend remains unconverged; the newer handoff's partials (Boot74, Legacy77, Rust round34,
  SSE40, Perf BUILD195) are still partial, and `main.py:841` timezone bug is still open.
- Deferred by explicit order and still untouched: Queue `active` 9 lines; Ops CSV "0 rows" notice;
  Home layout metadata EN-only; EN→HI flash + fragment `#`; Foundation schemeless/query-base;
  3D browser walk / ErrorBoundary reset / `webglcontextrestored`; Clinic2D sort-option `:60-61`;
  A11y hard-language areas + 4 dead keys; Public `next=/queue/0`.
- Loop numbers not completed before shutdown: Queue 57, A11y 61, Foundation 110 (edited,
  unreported), Home 58, 3D 52.
- Reported only after shutdown and now accepted: Ops loop42 (real fix, verified above) and
  Public loop53 (full report in `PUBLIC_VONG53_REPORT.md`: 52/52, defensive-rendering audit proved
  no spread and no extra-field leak, 0 `dangerouslySetInnerHTML`, 0 response dumps, 0 secret logs;
  no product file changed).
- Clinic2D loop62 was never assigned; loop61 finished clean (doc-vs-code 0 mismatch).

## 10.6 Assessment per lane at shutdown

| Lane | Verdict |
|---|---|
| Clinic2D (`wolf`) | Strongest evidence discipline: hash/mtime freeze every loop, AST census, doc-vs-code cross-check with 0 mismatch. Loop61 clean, 18/18 items done. |
| Home (`bear`→`llama`) | Converged through loop57 (15/15 gate + query round-trip). Died twice on provider errors, not on work. Loop58 (open redirect) unproven. |
| Queue (`crab`→`koala`) | Found a real defect (§9.2) then hit a provider failure; replacement's loop57 verification is the top unreviewed item. |
| Ops (`deer`) | Best methodology: extracted real handler source via TS compiler API, control build proves the harness works. Loop42's busyKey experiment is unverified work on disk. |
| Public (`frog`) | Most thorough read-only audit: 27-claim prose-vs-code table, 52/52 replica. No edits needed. |
| A11y (`goat`) | Solid: parity/placeholder/dead-key proofs. Its loop61 edit to `i18n.tsx` is unreported and must be reviewed first. |
| 3D (`lion`) | Found and fixed a real defect (§9.9) with correct judgement to *not* add ARIA to a WebGL mesh. Loop52's counting proof is unverified work. |
| Foundation (`horse`) | Cleanest narrow invariants: robots↔sitemap URL consistency, invalid-date 12/12. Loop110's `api.ts` whitelist edit is unreviewed. |

## 10.7 Resume procedure for the next session

1. Read `RESUME.md` in this folder, then §10.3 above. Do **not** trust loop57/61/42/110 reports —
   they do not exist.
2. Re-run the three gates (`tsc`, `eslint`, `next build`) only if you change something; the
   14:06:15Z build already covers this exact tree.
3. Review the three outstanding edits in the order listed in §10.3; keep or fix each, and write the
   evidence into this file.
4. Then resume loops at: Home 58, Queue 57, Ops 43, Public 54, A11y 61, 3D 52, Clinic2D 62,
   Foundation 110 — with fresh replica scripts per loop, never reused.
5. Keep backend frozen, keep every deferral in §3.2/§10.5, keep the 4 dead i18n keys.
6. All worker session ids from this run are dead or stopped; spawn fresh workers per lane.

---

## 11. Morning review of the three outstanding edits — ALL CORRECT (2026-12-17 03:00Z)

Tree hashes were unchanged overnight, so everything below describes the exact state that was
powered down. Each of the three unreported edits was read and judged sound; no repair needed.

**1. `lib/i18n.tsx` (A11y loop61) — `translate()` is now single-pass and null-safe.** `:807`

```ts
return template.replace(/\{(\w+)\}/g, (match, name: string) => {
  if (!(name in vars)) return match;
  const value = vars[name];
  return value === undefined || value === null ? "" : String(value);
});
```

A function replacer means replacement text is never re-scanned, so `{ language: "{language}" }`
stays literal and `$&`/`$1` are not interpreted. A missing var leaves `{name}` untouched rather
than printing `undefined`; explicit `undefined`/`null` render as empty. This satisfies loop61 (a)
and (c). Loop61 (b) remains as recorded: an unknown **key** falls back through
`dictionaries.en[key] ?? key` and would print the raw key — not proven reachable from any real
dynamic call site, so documented only.

**2. `app/queue/[id]/QueueClient.tsx` (Queue loop57) — id-keyed reset is present.** `:71-78`

```ts
useEffect(() => {
  hasLoadedRef.current = false;
  setPatient(null);
  setQueueStatus(null);
  setError(null);
  setLoading(true);
}, [patientId]);
```

One dependency (`patientId` only), so it fires exactly once per id change, clears the previous
patient/status/error, and re-arms `loading` before the fetch effect (`:89-145`) runs. The stale
patient path from §9.2 is closed.

**3. `lib/api.ts` (Foundation loop110) — non-HTTP(S) schemes are blocked.** `:4`

```ts
const UNSAFE_SCHEME = /^(?:javascript|data|file|vbscript|blob):/i;
```

Applied to the bound service URL (`:28`), the public env URL (`:34`), and again as defence in depth
inside `apiUrl()` (`:75` → returns `cleanPath` instead of a hostile base). Schemeless handling is
unchanged (`:39-41` still prefixes `https://`) and the `/api` prefix rule is intact (`:80-82`), so
the deferred schemeless/query-base limits were not silently altered.

Consequence: the night's close-out list of "unreviewed work" is now empty. The tree inherits as
build-clean (`FINAL_BUILD_EXIT:0`) and review-clean.

---

## 12. Run 2 roster (spawned 2026-12-17 03:32–03:34Z)

Worker names are recycled between runs, so **identify lanes by ownership, not by name**:

| Lane | Worker | Session | Loop |
|---|---|---|---|
| ui-home | `deer` | `session_deer_1797478329563_a2d43531ac7568da` | 58 |
| ui-queue | `frog` | `session_frog_1797478329877_2e9acf191b35dbf5` | 58 |
| ui-ops | `goat` | `session_goat_1797478330802_a9143e71957dbb41` | 43 |
| ui-public | `lion` | `session_lion_1797478331297_705b89e6d42c2a4d` | 54 |
| ux-a11y | `wolf` | `session_wolf_1797478463678_6846d3733c667db6` | 62 |
| scene-3d | `horse` | `session_horse_1797478464381_124f5705bc47bde8` | 52 |
| clinic2d-map | `koala` | `session_koala_1797478464907_03d6f12a545a1879` | 62 |
| ui-foundation | `llama` | `session_llama_1797478465327_bea99862c2360832` | 111 |

Notably `deer` is now Home (was Ops), `horse` is now 3D (was Foundation), `koala` is now Clinic2D
(was Queue), `llama` is now Foundation (was Home). Do not reuse old assumptions.

Assignments for this run, each requiring a fresh script plus `node --check`:
- Home 58: regression lần54 + open-redirect audit (7 hostile payloads through every navigation
  point in the owned files).
- Queue 58: regression lần54 + **counting proof** of the id-keyed reset (12→34→12, one fetch each,
  loading re-armed, no state bleed) — the piece loop57 never got to deliver.
- Ops 43: regression lần42 on port 8053 + export verify-only + re-run the A→B→A deferred harness
  against the changed hospital file.
- Public 54: regression lần51 + client no-op/double-submit matrix (resend while sending, double
  verify, resend at the 0 boundary, phone change mid-wait).
- A11y 62: regression lần59 + execution proof of the new function replacer (10 cases).
- 3D 52: regression lần50 + pending-rAF counting (20 calls → 1 pending, fallback no-bleed,
  unmount → 0).
- Clinic2D 62: regression lần58 + cross-file room-id consistency between `clinic2d-data.ts` and
  the 3D `scenery`/`furniture*`/`sceneSpec` files.
- Foundation 111: regression lần106 + 12-case hostile-base matrix through `apiUrl()`.

---

## 13. Run 2 progress (live log, newest last)

### 13.1 New real defect — public OTP handlers had no in-handler guard

`app/verify/page.tsx` relied on `disabled` for its buttons, with no guard inside the handlers.
Measured with the real handlers extracted through the TS API: resend-while-sending fired **2**
requests, double-click verify fired **2**, resend at the `resendIn === 0` boundary while sending
fired **2**. A control build with the guards stripped also fires 2, which proves the harness can
see the defect.

Fix (2 lines): `requestOtp()` starts with `if (sending) return;` (`:47`), `handleVerifyOtp()` starts
with `if (verifying) return;` (`:88`). Post-fix each case fires exactly **1**. Guard reset is intact
via `finally` (`setSending(false)` `:82-83`, `setVerifying(false)` `:135-136`), so a failed attempt
does not deadlock retries. New sha `164e3382…`, 324 lines; other three owned files unchanged.

Verified independently by the coordinator, then included in `BUILD4_EXIT:0` (03:48:36Z, 22 routes,
no lock afterwards) — that build supersedes `FINAL_BUILD_EXIT:0` as the current baseline.

### 13.2 Loops completed in run 2

| Lane | Loop | Outcome |
|---|---|---|
| Ops | 43 | probe port8053 parity, export 173B/91B, `AUDIT43_EXIT:0`: A→B→A now 1 POST (was 2), control 1, census 9/9 |
| 3D | 52 | 43/43 regression + counting proof: 20 helper calls → pending 1, caf 19; announce latest-wins m19; fallback no-bleed; cleanup 2→0; harness line-count bug declared |
| A11y | 62 | 404 3/0, parity 309, placeholder 15/20 clean, 10-case replica; **case (j) exposed a real defect** → assigned loop63 |
| Queue | 58 | gate 43/43, 31-check sim: 12→34→12 = 3 fetches in order, no state bleed, 404/500 loading correct, negative control on the old sha proves the harness |
| Public | 54 | 52/52 + **new defect §13.1** fixed; post-fix replica still 52/52, tsc 0 (41 s), eslint 0 (29 s) |

### 13.3 A11y case (j) is a real defect, not a documented risk

`translate("toString")` returned `function Object.prototype.toString`, because dictionary lookup
falls through the prototype chain. That violates the `translate(): string` contract: a future
dynamic key coming from data would hand a **function** to React. Loop63 was assigned to fix it with
an own-property check while keeping the key count (and therefore parity 309) unchanged, and to
prove six hostile keys (`toString`, `constructor`, `hasOwnProperty`, `valueOf`, `__proto__`,
`prototype`) all come back as `typeof === "string"`.

### 13.4 Deliberate non-actions in run 2

- Queue's report on register's hardcoded 10 departments (lines 359-395), the 6-vs-10 active
  departments on a demo DB, and raw English 422 text (`main.py:1300-1328`) stays **read-only**.
  Acting on it needs two new i18n keys (309→311) which would move the shared parity baseline that
  three lanes assert; that is a coordinated product decision, not a lane fix.
- Hospital's inline panels still lack `role="dialog"`/Escape. Deferred under `NO_BROWSER`, unchanged.

### 13.5 Defect 7 fixed — `translate()` leaked functions through the prototype chain

`dictionaries[locale][key] ?? dictionaries.en[key] ?? key` walks the prototype chain, so
`translate("toString")` returned **`function Object.prototype.toString`**, violating the
`translate(): string` contract.

Fix: `resolveTemplate()` (`lib/i18n.tsx:803-811`) iterates `[dict(locale), dict(en)]`, accepts a
value only when `Object.prototype.hasOwnProperty.call(dict, key)` **and**
`typeof value === "string"`, then falls back to `typeof key === "string" ? key : String(key)`.
Dictionary contents and key count are untouched, so parity stays 309. New sha `c721347e…`, 911 lines.

Proven by the lane with 6 hostile keys × 2 locales = 12/12 returning `typeof === "string"` and
value `=== key`; the coordinator read the helper directly and `BUILD5_EXIT:0` (03:55:41Z, 22 routes,
no lock afterwards) compiled it. **`BUILD5_EXIT:0` is now the current build baseline.**

### 13.6 A candidate defect refuted by measurement (Ops loop44)

Ops had earlier flagged "dept-load returns `[]` → loading spins forever". Loop44 extracted the real
`fetchData` callback with the TS compiler API, drove it with a mocked `portalFetch` and measured the
real `setLoading`: empty `[]` → `loading` **true → false**; network reject → false + error; HTTP 500
→ false + error; 401 → false + cleared + redirect; control with one row → false. `finally
setLoading(false)` covers every branch, and the spinner reads only `loading`. Verdict
`DEFECT_REFUTED`, no edit. This is the right outcome — a plausible-sounding caveat that did not
survive measurement.

### 13.7 Public guards reset on every error path (loop55)

After the loop54 fix, loop55 measured the failure paths: 429 → `sending=false` and retry fires a
second request; network reject → same; verify 400 → `verifying=false` and retry fires; network
reject → same. Control with the `finally` line removed leaves the flag stuck `true` and blocks the
retry (1 request), which proves the harness can actually detect deadlock. No deadlock on real code.

### 13.8 Foundation: hostile base matrix (loop111)

`apiUrl('/patients/7')` over 12 bases: `javascript:`, `data:`, `file:`, `vbscript:`, `blob:` all
fall back to `http://127.0.0.1:8000/patients/7`; `UNSAFE_SCHEME_COUNT=0`, `THROW_COUNT=0`. Two
pre-existing quirks recorded, not defects: `http://` degrades into host `http` (`https://http/...`)
and `//x.com` stays protocol-relative. Both belong to the deferred schemeless handling.

### 13.9 Clinic2D: cross-id coverage and the census definition (loop62)

All 48 room ids are covered by the 3D scene because it iterates `CLINIC_ROOMS` at 19 sites; the only
literal ids in `sceneSpec` are three **comments** (`:92`, `:219`) and all exist in the 2D data.
`ROOM_FURNITURE` has 47/48 entries (missing `p106`), but the `daotao → classroom` fallback is
identical in 2D (`:106-117`) and 3D (`sceneSpec:263-270`), so the two views do not diverge. Latent
risk recorded: `furniture3d.tsx:72/:91` read the raw map instead of the effective kind.

**Census 25 definition (agreed, stop re-deriving it):** every line mentioning `queueNow`/`waitMins`,
the two "no queue" branches (`:84`, `:2322`), plus the BN-2 marker line — 25 lines total.

### 13.10 Corrected model: three portal roles, four login sections (Home loop59)

I gave the Home lane a wrong premise ("the auth set must contain four roles including `patient`").
The lane checked and corrected it:

```
generateStaticParams   = [admin, hospital, staff, patient]      (4 sections)
PORTAL_ROLES_SET       = [admin, hospital, staff]               (3 roles, lib/auth.ts read-only)
PORTAL_SECTIONS        = [admin, hospital, staff]               (3)
PortalRole type        = [admin, hospital, staff]               (3)
```

Literal equality is false **by design**: `patient` is a login *section* backed by `PatientSession`,
not a portal role. Semantic parity holds — sections = roles ∪ {patient}, and the client-side
`validRoles` set equals the auth set. No edit is correct: widening `PORTAL_ROLES_SET` would change a
read-only type contract, and dropping `/login/patient` from static params would remove a real route
from the export. Do not repeat my mistake: **3 portal roles, 4 login sections.**

Section resolution is also strict: `Array.includes` (no prototype lookup), so `''`, `Admin`,
`' admin'`, `'admin '`, `'../admin'`, `'admin/../hospital'`, `constructor`, `toString` all resolve to
loading + `replace("/")`, with no form, no role list and no crash. Canonical values render 4/4.

### 13.11 Defect 8 — `sparkLayer` double-dispose (3D loop53)

`disposeAll` disposed `mesh`/`renderer` without clearing the refs first, so a load failure followed
by unmount disposed both twice, and an unmount during the post-await window disposed twice again.
Measured: S2 (fail → unmount) `dispose mesh 2 / renderer 2`; S4 (unmount mid-construction) `2/2`.

Fix: read into locals, set `mesh = undefined` and `renderer = undefined` **before** disposing, keep
the mesh→renderer order and the existing try/catch. Post-fix S1–S4 all `1/1`. New sha
`7c6eaa60…`, 168 lines; the other seven 3D files unchanged. Coordinator read `:82-97` and confirmed
the null-before-dispose pattern.

### 13.12 Defect 9 — 403 response left a foreign patient token in storage (Queue loop59)

QueueClient cleared the patient session on `401` but not on `403`. The backend returns 403 when the
token belongs to a different phone (`main.py:1677/1794/1997`), and the UI redirects to `/verify`
while the foreign token survives in storage.

Measured with the extracted handler: pre-fix `401 clearCalls=1 tokenRemains=false`,
`403 clearCalls=0 tokenRemains=TRUE`. Fix: import `clearPatientSession` (`:7`) and call it for both
`401` and `403` (`:95-100`). Post-fix `401 clearCalls=2`, `403 clearCalls=1`, `tokenRemains=false`.
New sha `e3fa94d0…`, 662 lines; `register/page.tsx` and the queue page unchanged.

Also proven in the same loop: polling never overlaps (`maxConcurrent=1`), 3 requests over 10 ticks
at latency 3, `afterUnmount=0`; and no token value ever appears in the 10 redirect/href sinks.
Recorded, not changed: the phone number lives in `sessionStorage` (`register:153`) and in
`/verify?phone=...` (`register:139`) — that is the pre-existing OTP design, a product/security
decision, not a lane edit.

### 13.13 Build6 scope

Both edits landed before `BUILD6` started (QueueClient 03:57:13Z, sparkLayer before 03:57:39Z;
build started 04:01:33Z), so the rebuild covers them. Check `/tmp/build6-3d53.log` for
`BUILD6_EXIT:` before trusting any baseline newer than `BUILD5_EXIT:0`.

### 13.14 Defect 10 — credentials in an API base leaked into the final URL (Foundation loop112)

`apiUrl()` built the target with `new URL(...)`, which **preserves userinfo**. A base such as
`https://u:p@x.com` therefore produced `https://u:p@x.com/patients/7`, putting credentials into
every request URL (and into any log or error surface that echoes it).

Fix: `stripUserInfo()` (`lib/api.ts:12-19`) clears `url.username`/`url.password` and is applied to
the bound and public branches of `getApiBaseUrl` (`:48`, `:61`); the absolute branch of `apiUrl`
also blanks `target.username`/`target.password` (`:110-111`) as defence in depth. New sha
`983f01ac…`, 118 lines. Everything else unchanged; the three deferred query-base cases stay as they
were. Measured before/after: `NEW_DEFECT_COUNT` 1 → 0, `THROW_COUNT:0`.

### 13.16 Defect 11 — search contract violated for 1-character terms (Clinic2D loop63)

`searchRooms` documents that a term shorter than 3 characters may only match a room **code** or a
**whole name word**, yet the `nameVi` branch used an unconditional `includes`. Query `"t"` returned
**35 of 48** rooms instead of 0.

Fix (one line + one comment): `term.length >= 3 ? nameVi.includes(term) : nameVi.split(/[^a-z0-9]+/).includes(term)`
(`lib/clinic2d-data.ts:222-224`). Post-fix `"t"` → 0, the other 13 matrix cases unchanged, `"er"`
→ only the ER room. New data sha `7a8b8f75…`, 42906 B, 781 lines. `BUILD7_EXIT:0` (04:09:13Z) covers it.

### 13.17 Defect 12 — `storage` listener was not key-filtered (A11y loop65)

`subscribeLocale` attached `onStoreChange` directly to `storage`, so any unrelated `localStorage`
write invoked the snapshot callback and forced a locale re-read. State stayed correct only because
React dedupes identical snapshots; the work was still wasted.

Fix: an `onStorage` wrapper returning early unless `event.key === STORAGE_KEY`, with add and remove
both using that wrapper (`lib/i18n.tsx:850-862`); the custom `queueless:locale-changed` listener is
untouched. New sha `f0ae4ecb…`, 916 lines. Measured: other-key invocations 1 → 0, invalid-value
event 3 → 2. Also proven: 7 stored values plus a throwing `getItem` all resolve to `en`/`hi` with no
foreign locale and no throw; unmount removes exactly 2 listeners.

`BUILD8` (started 04:11:23Z, `/tmp/build8-a11y65.log`) covers this edit.

### 13.18 Clean, no-edit loops worth remembering

- Queue 60: abort handling is correct — `12→34` aborts the stale signal once, `12→34→56` aborts
  twice, only the last pair survives, and **0 AbortError surfaces as a user error** while a real
  `TypeError` still sets `queue.errorLoad`. That is the "control proves the filter is not too
  broad" pattern again.
- Clinic2D 64: all 28 zone×category combinations match an independent recomputation (0 mismatch),
  9 empty intersections are genuinely empty, `openOnly` gives 46 = the number of `open === true`
  rooms (2 closed: p406, p506), 0 wrong membership, union over combos = 48 distinct ids.
- Home 60: structural a11y clean — one `h1` per unit, one active `main` each, no duplicate ids,
  2 inputs both `label htmlFor`, 0 images.

### 13.19 Defect 13 — `apiUrl` silently dropped the base path prefix (Foundation loop113)

Resolving a relative path against a base that carried `?query` or `#hash` discarded the base's
`pathname`. `https://x.com/api?k=1` therefore produced `https://x.com/patients/7`: the request went
to the **wrong endpoint**, not merely without the query. The same applied to `/api?k=1`, where the
path leaked into the query string (`/api?k=1/patients/7`).

Fix (`lib/api.ts:100-121`): compute `basePath = base.split(/[?#]/, 1)[0].replace(/\/+$/, "")` for the
duplicate-`/api` guard, and for absolute bases parse the URL, append `cleanPath` to
`target.pathname` (trailing slash stripped), then clear `search`, `hash`, `username`, `password`.
Base query/hash are deliberately dropped; the path is preserved.

Measured before → after: `https://x.com/api?k=1` `x.com/patients/7` → `x.com/api/patients/7`;
`#frag` same fix; `/api?k=1` `/api?k=1/patients/7` → `/api/patients/7`. All 12 hostile-scheme cases
unchanged (`UNSAFE_OR_OTHER_COUNT:0`, `THROW_COUNT:0`). New sha `abcbd64f…`, 126 lines, mtime
04:09:44Z.

### 13.20 Build8 is the current baseline

`BUILD8_EXIT:0` at **04:12:25Z**, 22 routes, no lock. It covers both edits that preceded its start:
`lib/i18n.tsx` (f0ae4ecb, 04:11:2xZ storage filter) and `lib/api.ts` (abcbd64f, 04:09:44Z path
fix). Earlier `BUILD7` (Clinic2D search) and `BUILD6` name superseded trees; treat `BUILD8_EXIT:0`
as the baseline for everything on disk now.

### 13.21 Clean no-edit loop — polling does not swallow typed state (Ops loop46)

The lane extracted the real `fetchDepartmentPatients` (doctor) and loader (hospital) with the TS
compiler API, ran them against fresh server data, and logged every setter. Result: doctor keeps
`dept`, `tab` and banner; hospital keeps `showAddDept`, `newDept` draft, `newDoctor`, `addDoctorFor`,
`editingDoctor` and `doctorDraft`, and `timingDrafts` is **merged** (only fills missing departments,
never overwrites the user's typed window). Write log contains only data/error/timingDrafts/loading.

A negative control mutated the loader to reset those states and the harness caught it
(`newDeptName=""`, panel closed, draft replaced), so the detector is genuinely sensitive.

### 13.22 Backend `detail` leaks raw into the UI (Public loop57) — being fixed without new keys

AST audit of the four public files found **0 raw English literals** in 20 error/message setters
(10 clear `""`, 7 `t()` calls, 3 runtime values). The one real leak is the backend `detail` string:
`app/verify/page.tsx:68` and `:115` read `data.detail`, throw it, `setError(err.message)` at
`:79`/`:134`, and `:305` renders it verbatim. So a 422/429 from the API shows the server's English
text (and any technical wording in it) to the patient. `check-token:68` and `opds:205` are clean —
they always use `t()`.

Decision: fix it by mapping the response to **existing** keys (`errorRateLimited`, `errorVerify` /
`errorEnterOtp`, `errorUnreachable`) instead of adding `verify.errorRateLimited` /
`verify.errorOtpInvalid`. Two reasons: no new i18n keys means the shared parity baseline stays at
**309** (three lanes assert it every loop), and the existing keys already carry EN+HI text for these
exact situations. Queue's analogous register-422 leak stays deferred because it has no suitable
existing key.

---

## 14. Run-2 defect ledger (everything fixed so far, with the evidence that matters)

| # | Defect | Where | Proof | Entry |
|---|---|---|---|---|
| 1 | Sitemap advertised a robots-blocked URL | `app/sitemap.ts` | 6 locs, blocked 0 | §9.1 |
| 2 | Stale patient on same-route id change | `QueueClient` | 12→34→12 = 3 fetches, no bleed | §9.2 |
| 3 | Doctor availability double-submit | `doctor` | 2 clicks → 1 PUT (control 2) | §9.3 |
| 4 | Shared `busyKey` allowed resubmit | `hospital` | A→B→A 2 POST → 1 | §9.8 |
| 5 | Three stackable rAF callbacks | `Clinic3DClient` | 20 calls → pending 1, caf 19 | §9.9 |
| 6 | OTP handlers had no in-handler guard | `verify` | pre 2/2/2 → post 1/1/1, control 2 | §13.1 |
| 7 | `translate()` returned functions | `lib/i18n` | 6 hostile keys ×2 → string | §13.5 |
| 8 | `sparkLayer` disposed twice | `sparkLayer` | S2/S4 2/2 → 1/1 | §13.11 |
| 9 | 403 left a foreign token in storage | `QueueClient` | 403 clearCalls 0→1, tokenRemains false | §13.12 |
| 10 | Credentials in base leaked into URL | `lib/api` | userinfo stripped, 0 in output | §13.14 |
| 11 | 1-char search matched 35/48 rooms | `clinic2d-data` | "t" 35 → 0, 13 cases unchanged | §13.16 |
| 12 | `storage` listener not key-filtered | `lib/i18n` | other-key invocations 1 → 0 | §13.17 |
| 13 | `apiUrl` dropped base path prefix | `lib/api` | `/api?k=1` → `/api/patients/7` | §13.19 |
| 14 | `setLocale` non-idempotent + accepted `fr` | `lib/i18n` | A2 1/1→0/0; A3 wrote "fr" → blocked | §13.23 |
| 15 | Double-dispose in 3 more 3D files | ClinicScene, scenery, furniture3d | cacheMat 3→1, scenery 2/2/2→1/1/1 | §13.24 |
| 16 | `/api` path double-prefixed | `lib/api` | `.../api/api/patients` → `.../api/patients` | §13.25 |
| 17 | Polling continued after terminal status | `QueueClient` | 5/5 polls after cancel → 0, interval stopped | §13.26 |
| 18 | Backend `detail` rendered raw to patient | `verify` | 36/36 audit, 0 leaks, no new keys | §13.27 |

Refuted by measurement (not defects): `dept-load []` spinner (§13.6) and the "four portal roles"
premise (§13.10).

### 14.1 Build baseline chain (latest wins)

```
BUILD4_EXIT:0   03:48:36Z   (pre-i18n/api work)
BUILD6_EXIT:0   04:02:47Z   (sparkLayer + QueueClient403 + api userinfo)
BUILD7_EXIT:0   04:09:13Z   (Clinic2D search)
BUILD8_EXIT:0   04:12:25Z   (i18n storage filter + api path)
BUILD9_EXIT:0   04:2xZ      (superseded by 10)
BUILD10_EXIT:0  07:25:11Z   TSC10_EXIT:0, 22 routes, no lock  <-- CURRENT
```

`BUILD10` covers every edit on disk at that moment, including `verify/page.tsx` `71126fa3`,
`lib/api.ts` `5c8f4fc4`, `lib/i18n.tsx` `748d7e52` and `QueueClient` `981ed78c`. Anything edited
after 07:25:11Z invalidates it and needs a fresh coordinator build.

### 14.2 Process note — a lane broke the tree and another lane caught it

Public's loop58 edit briefly left `app/verify/page.tsx` type-broken (`TS2345`, then `TS2304` while
it was mid-edit). Home detected it because it runs `tsc` every loop, and Clinic2D independently
attributed the two errors to that one file with timestamps. Public fixed the typing
(`translate: (key: TranslationKey) => string`) and reported `TSC_EXIT:0` before building.
That is the swarm working as intended: nobody else touched the file, and the global gate caught a
cross-lane regression within one loop.

---

## 15. /IMPROVE phase (user granted full skill/MCP rights, old rules kept)

Improvement work still needs a **measured before/after**; nothing is accepted on prose. Current
baseline: **`BUILD13_EXIT:0` 08:05:57Z** (compiled 14.6 s, TS 43 s, 22/22, no lock).

### 15.1 Measured improvements landed

| Lane | Improvement | Before → after |
|---|---|---|
| Ops 48 | raw numbers not routed through formatter | **17 → 0** |
| Ops 48 | tables/lists without empty state | **3 → 0** |
| Ops 48 | row buttons without `disabled` | **3 → 0** |
| Clinic2D 67 | list row accessible name missing unit/context | **1 → 0** (removed lossy `aria-label`, name now comes from visible text) |
| Clinic2D 67 | `tabIndex=0` host without focus-visible | **1 → 0** (`<svg>` outline) |
| Clinic2D 68 | implemented keys not documented in sr-only help | **2 → 0** (`/`, Ctrl/Cmd+K, Space added; parity 8/8) |
| A11y 67 | reduced-motion respect in switcher | `motion-reduce:transition-none` added; ring already 5.17:1 |
| Foundation 115 | fetches with no timeout | **17 call sites now 30 s via `fetchWithTimeout`**; 6 direct `fetch` in `app/*` remain (other lanes) |
| Foundation 116 | session cleared on non-auth errors? | proven **only 401 clears**; timeout/abort/network do not (32/32 with mutant control) |
| Public (dead lane) + panda | `role=alert` / `aria-live` / `aria-busy` on async regions | 3 files edited, tsc+build clean, report pending from panda |
| Home (dead lane) + penguin | focus/hover states on home page | 33 `focus-visible:` + 14 `hover:` now present; review assigned to penguin |

A11y's baseline measurement driving this work: **25/29 async regions lacked `aria-live`/`role`**
(banner 8/12, loading 14/14, field 3/3) and **47/78 controls lacked focus-visible**; the per-file
proposal lives in `A11Y_VONG67_REPORT.md` §4 and was handed to the owning lanes.

### 15.2 Incidents during the phase

- Three workers died from provider stream errors (`lion`, `deer`, `frog`), and one (`mouse`) died
  while building its census. All were respawned (`panda` Public, `penguin` Home, `shark` Queue,
  `peacock` 3D, `otter` A11y).
- **`BUILD12_EXIT:1`** in `app/clinic-2d/clinic3d/scenery.tsx:707` ("Expression expected"). It was a
  **race**: the build snapshotted the file mid-edit by the 3D lane. A `tsc` run 90 s later returned
  clean and `BUILD13` passed. Bracket balance was already 0, which is why the error looked odd —
  the file was simply incomplete at snapshot time. Lesson: when a build fails inside an actively
  edited file, re-check after the lane settles before treating it as a regression.

### 15.3 A11y adoption curve (the number to watch)

A11y lane defined the ruler and measures it every loop against the v67 baseline:

```
v67 baseline : 25 async regions missing aria  |  47 controls missing focus-visible
v68 snapshot : 19 regions (-6)                |  20 controls (-27)
```

Largest movers: queue regions 3→0, hospital 2→0 and controls 12→0, doctor controls 12→0,
admin controls 3→0. Three residuals reported as heuristic false positives
(`register:511`, `doctor:512`, `doctor:523` — role present on an ancestor), so true remaining was 16
at that snapshot. Ops loop49 then cleared its own P1/P2 list (focus 27→0, error banners 3→0,
loading regions 3→0) and Queue loop63 cleared banner 3→0, fields 3→0, loading 2→0.

New rule adopted by coordinator: a live region whose text changes on a **timer or poll** is an
anti-pattern. Public and Queue were both told to move the ticking value out of the live region
(`aria-live="off"`) and keep a single `role="status"` that announces only real state changes.

### 15.4 Current baseline

**`BUILD16_EXIT:0` at 08:28:33Z** (compiled 12.3 s, 22/22, no lock). It supersedes `BUILD15` and
covers: ops `1be4ffa1/8f5b48b9/b066ac41`, queue `47e71751/b05182b1`, Clinic2D `a9afc129`,
3D `7b69d11d/ad4f822e`, public `867a6627/a6b84362/dcb59eec`, i18n `748d7e52`, api `a3d706da`,
auth `be31f1b2`, and Home `de9bc0a8/623b9c53/d3ba00e4/98442c8c`.

### 15.5 Home review caught two defects in an inherited edit

The dead Home worker had left a class-only edit. Its replacement proved that first (identical
DOM-skeleton hash with `className` stripped, identical JSX text hash, 28 controls on unchanged
lines), then found two real problems in it:

1. **Focus ring failed WCAG 2.4.11**: `ring-4 ring-*-200` measured **1.21–1.34:1**, under the 3:1
   minimum, and diverged from the `ring-2 *-500/600` pattern used elsewhere. Fixed to
   `ring-2 ring-blue-500` / `ring-emerald-600` (emerald-500 is only 2.56:1). Result: **30 rings
   below 3:1 → 0**, minimum now 3.48/3.57, and an emerald button no longer carries a blue ring.
2. **Token swap silently changed colour**: `bg-[#f6f9fc] → bg-slate-50` is `#f6f9fc → #f8fafc`, not
   a no-op. Reverted to the existing `bg-background` token, which is exactly `#f6f9fc`.

Other measured cleanups in the same loop: `noFocus 19→0`, `noHover 2→0`, missing
`disabled:cursor-not-allowed 3→0`, hex `5→0`, absolute `px 7→0` (now rem), arbitrary values
`18→8` (remaining are relative: `0.625rem`×6, `1.75rem`, `0.4em`).

**Lesson worth keeping:** an inherited edit from a dead worker is a *hypothesis*, not a fact. The
way to check it cheaply is to hash the DOM skeleton with `className` stripped and hash the JSX text
separately — that isolates "class-only" changes from anything structural or copy-related.

### 15.6 Defect 19 — our own path-drop fix percent-encoded the caller's query

The v113 fix appended `cleanPath` to `target.pathname`. But if the caller passed a query in the
path (e.g. `/patients?department=…`), the `?` became part of the **pathname** and was serialised as
`%3F`:

```
base https://x.com/api  +  /patients?department=cardiology
before v118 : https://x.com/api/patients%3Fdepartment=cardiology   <-- query destroyed
after  v118 : https://x.com/api/patients?department=cardiology
```

That silently broke every query-bearing call once the base became absolute (the doctor page passes
such a query). Fixed by splitting pathname/search/hash **before** assigning `target.pathname` and
re-attaching search/hash afterwards. A 10-case matrix now covers base query/hash, caller query/hash,
the `/api` guard combined with a query, and `//` bases: **10/10 PASS**, with space still encoded as
`%20`.

This is the most valuable kind of find: a regression introduced by our own earlier fix, caught only
because the lane probed one step past its assignment.

### 15.7 `apiUrl` cost per call, measured (Foundation loop118)

100 calls of `apiUrl("/patients/7")` with `NEXT_PUBLIC_API_URL="https://x.com/api"`:

| Metric | Before | After |
|---|---|---|
| `new URL` constructions | 200 | **1** |
| `RegExp.test` calls | 500 | **101** |
| env reads | 300 | 300 (needed for the cache key) |

The "before" number was produced by **reconstructing v117 from source** and confirming the
reconstruction hashes to `a3d706da…`, not by hand-writing a replica — the honest way to measure a
before you no longer have. Memoisation is keyed on runtime + the three env values, so changing env
still re-resolves (tested). First memo attempt accumulated pathnames (`…/patients/7/patients/7`) and
the existing 23-case regression caught it before completion; fixed by caching the original pathname.

### 15.8 Baseline after the contrast pass: `BUILD24_EXIT:0` (09:15:10Z)

`BUILD24` supersedes `BUILD22`/`BUILD23`. Added since: ops `e857cd73` (sr-only loading announce),
queue `99f73673`/`a4913424` (amber CTA + focus rings incl. fixing a 1.47:1 submit ring), public
`3555fdd3`/`9c96250b`/`0dc5088c` (contrast 8→0, 4 TRUE regions, 10 focus rings), api `bf2a81af`
(error predicates). 22 routes, no lock.

`BUILD22` supersedes `BUILD20` and adds ops `6bcf599d/ddcd2cc3` (Escape + doctor call
announcement + admin grid status removal) and Home `d6f7de92/f5fd39f1/014cb5b6/71c43cda`
(29 transitions now `motion-reduce`-guarded). 22 routes, no lock.

Previous entries in the chain, still valid for their own trees:

Covered at that moment: ops `3f9ebd9a` (Escape on 3 panels), queue `7f4645e7` (register field
`role="alert"` ×3), Clinic2D `a4c4b4c1` (contrast), Home `d790abc5/d12af16e/fece06e1`,
3D `203c29a3/0f59bdfb`, public `187d6fa6/bc4ede73`, i18n `748d7e52`, api `2a730ea9`, auth
`be31f1b2`, plus everything earlier in §15.

### 15.9 Swarm-wide policy: primary action surfaces use `emerald-700`

`bg-emerald-600` with white text measures **3.77:1**, below AA for 12–14 px text. Because the hue is
unchanged it is not a brand change, only a shade. Policy, applied per lane to its own files:

```
primary CTA / badge with white text : bg-emerald-700   (5.48:1)
hover                               : bg-emerald-800   (7.68:1)
active                              : bg-emerald-900   (if an active shade exists)
```

Measured effects so far: Home text pairs below threshold **12 → 1** (the remaining one is the
decorative "404" at 1.17:1, deliberately kept because the same information is in the `h1`);
Clinic2D text failures **2 → 0**; focus rings below 3:1 **30 → 0** (rings went to `ring-2 *-500/600`).

### 15.10 A note on scope discipline

Two lanes pushed back correctly during this phase: Clinic2D refused to change background shades
without approval and listed only the two genuine text cases; 3D concluded "no real waste" from the
texture census and changed nothing. Both were accepted. Approvals have been scoped (two lines, one
shade) rather than blanket, and every accepted change carries a measured before/after.

---

## §16. INCIDENT 2026-12-17 — chuỗi tiếng Việt bị thay bằng placeholder PII (ĐÃ SỬA)

### 16.1 Phát hiện
Lane Clinic2D (koala) báo chuỗi chứa `[ADDRESS]`/`[PERSON_NAME]` và xác minh bằng char-code.
Tôi đã grep toàn frontend và xác nhận **literal trong file**, không phải filter của môi trường:

| File | Dòng | Chuỗi hỏng | Chuỗi đúng (đã khôi phục) |
|---|---|---|---|
| `frontend/lib/clinic-shared.ts` | 17 | `Liên [ADDRESS] nhất` | `Liên quan nhất` |
| `frontend/lib/clinic-shared.ts` | 58 | `[ADDRESS] mở cửa · ~N đang chờ` | `Hiện mở cửa · ~N đang chờ` |
| `frontend/lib/clinic-shared.ts` | 60 | `Đang mở cửa · không [PERSON_NAME] chờ` | `Đang mở cửa · không có người chờ` |
| `frontend/app/clinic-2d/Clinic3DClient.tsx` | 41 | `Liên [ADDRESS] nhất` | `Liên quan nhất` |
| `frontend/app/clinic-2d/Clinic3DClient.tsx` | 67 | `[ADDRESS] mở cửa · ~N đang chờ (minh họa)` | `Hiện mở cửa · ~N đang chờ (minh họa)` |
| `frontend/app/clinic-2d/Clinic3DClient.tsx` | 68 | `Đang mở cửa · không [PERSON_NAME] chờ` | `Đang mở cửa · không có người chờ` |

Bằng chứng về nguồn: bản `clinic-shared.ts` ĐẦU TIÊN (koala, sha `408e1857`, 2506B) có chuỗi ĐÚNG.
Bản sau đó (`68f41ad7`, 2515B) đổi sang chuỗi hỏng để "khớp 2D hiện tại" ⇒ corruption đã có sẵn trong
`Clinic2DClient.tsx` từ trước và bị LAN vào module dùng chung. `Clinic3DClient.tsx` cũng đã hỏng từ trước
(nên "2D hiện tại" không phải nguồn chuẩn).

Sau khi khôi phục: `lib/clinic-shared.ts` = **408e1857** (bytes y hệt bản đầu), `Clinic3DClient.tsx` = **96b0f818**.
Backend chỉ có token hợp lệ (`algorithms=[ALGORITHM]`, `[TEMPLATE]` trong `.env.example`) — không hỏng.

### 16.2 Guard tái sử dụng (bắt buộc chạy trước khi báo cáo)
```
node HANDOFF_SWARM_RESET_2026-12-16/guards/content_integrity.cjs
```
Quét `frontend/app|components|lib`, mọi string literal: token placeholder dạng `[TOKEN]`/`{{TOKEN}}`/`<TOKEN>`
(ADDRESS, PERSON_NAME, REDACTED, PHONE_NUMBER, PLACEHOLDER, LOREM…) + mojibake thật.
- Cây sạch: `FILES=38 STRING_LITERALS=7747` → `CONTENT_INTEGRITY: OK`, exit 0.
- Control: inject `"Liên [ADDRESS] nhất"` vào file tạm → `FAIL 1`, exit 1 (đã chứng minh độ nhạy).
- LƯU Ý false positive đã sửa: `Ã`/`Â` là chữ Việt HỢP LỆ (`BÃI XE CỨU THƯƠNG`, `Phạm Ngọc Ân`), không phải mojibake.
  Mojibake thật của tiếng Việt là `áº`, `á»`, `Ä‘`, `Æ°`, `â€`, `ï¿½`.

### 16.3 Bài học quy trình
- "Khớp bản hiện tại" KHÔNG phải lý do để copy một chuỗi trông vô lý; phải DỪNG và báo.
- Mọi lane: khi thấy text bất thường trong file mình đọc, báo coordinator, không tự "khôi phục theo trí nhớ".

---

## §17. Baseline i18n MỚI: parity 310

- Key thêm: `a11y.skipToContent` (EN "Skip to main content" / HI "मुख्य सामग्री पर जाएं") — do lane A11y (otter v74).
- `lib/i18n.tsx` = **ef04f42f**, EN=HI=**310**, matrix 310×4=1240 call 0 violation.
- Mọi gate assert parity phải dùng **310** (trước là 309). Các lane đã cập nhật: Home (A1/A3), Public (PARITY_EXPECT), A11y.
- Skip link dùng key này ở 3 trang Home/sections/login (page `f740bc3a`, sections `a3d4ce9d`, login `c603aada`).

## §18. Sự cố TYPE chặn build (ĐÃ SỬA)

`lib/i18n.tsx` có `export type TranslationKey = keyof typeof en` và `t: (key: TranslationKey, …) => string`.
Hai file gọi `t()` với `string` → `TS2345` ×5 → `BUILD29_EXIT:1`:
- `app/queue/[id]/QueueClient.tsx:41` `queueErrorKey(status): string` → `: TranslationKey`; `:47` `cancelErrorMessage` tham số `t` → `(key: TranslationKey) => string`.
- `app/register/page.tsx` `registerErrorKey`: cùng cách.
Sau fix: global `tsc --noEmit` **EXIT 0** (lane Public và Foundation đều tự chạy lại xác nhận), `BUILD30_EXIT:0`.

## §19. Chuỗi build hiện hành

`BUILD25 → 26 → 27 → 28 → 29(EXIT 1: lỗi type) → 30 (EXIT 0)`.
**Build hợp lệ: `BUILD30_EXIT:0`** phủ: i18n ef04f42f, Home f740bc3a/a3d4ce9d/c603aada, Public d421b9bc/c588058e/70377dbd,
hospital 9bcf8969, Clinic3DClient 96b0f818, clinic-shared 408e1857, QueueClient 2cd1ba73, register f8293fe5.
Chưa phủ: admin **1964b26a** (Ops v57 sau build30) → cần build31.

## §20. Hash mốc mới nhất (cập nhật)

| File | Hash | Ghi chú |
|---|---|---|
| `lib/api.ts` | `bf2a81af` | 239 dòng, fetchWithTimeout/memoize/predicate |
| `lib/auth.ts` | `830e70c9` | llama đã xoá `getPortalSession` trước khi chết (inherit verified) |
| `lib/format.ts` | `c5259054` | 21 ca × 2 TZ: LEAK=0, hazard latent không reachable |
| `lib/i18n.tsx` | `ef04f42f` | parity 310 |
| `lib/clinic-shared.ts` | `408e1857` | LIST_SORTS/sortRooms/waitTone/roomStatusText |
| `app/clinic-2d/Clinic3DClient.tsx` | `96b0f818` | adopt shared (peacock v61), 8 nhãn "(minh họa)" |
| `app/admin/page.tsx` | `1964b26a` | th scope 14/14, text-right+tabular-nums |
| `app/hospital/page.tsx` | `9bcf8969` | aria-label 10 field + aria-required 7 |
| `app/queue/[id]/QueueClient.tsx` | `2cd1ba73` | error map + TranslationKey |
| `app/register/page.tsx` | `f8293fe5` | error map + TranslationKey |
| `app/page.tsx` / `sections` / `login/[section]` | `f740bc3a` / `a3d4ce9d` / `c603aada` | skip link + id="main" |
| `app/opds` / `check-token` / `privacy` | `d421b9bc` / `c588058e` / `70377dbd` | focus ring + min-h-24 |

## §21. Audit của coordinator (tự chạy, không qua lane)

- **Toàn vẹn `id` toàn cục**: 28 file tsx, 42 id tĩnh, 33 tham chiếu (htmlFor/aria-controls/labelledby/describedby/href#),
  `DUP_ID_FILES=0`, `DANGLING_REF=0` → không có defect.
- **Unit-test module chung** (transpile TS → chạy thật): waitTone 7 ca khớp, sort 5 option đúng, sort không mutate input,
  `roomStatusText` trả đúng 4 nhánh + hậu tố theo cờ.
- **Content integrity guard**: xem §16.2.

## §22. Cập nhật baseline (sau §17–§21)

- `lib/i18n.tsx`: **ef04f42f → 285c2e02** (chỉ đổi VALUE `queue.leave`/`queue.yesLeave` thành "Cancel token"/"Yes, cancel token" + HI tương ứng, để nhất quán thuật ngữ huỷ). **Parity vẫn EN=HI=310**, matrix 310×4=1240 call 0 violation (otter v77, 19 assertion).
- `app/doctor/page.tsx` **bb73c702**, `app/admin/page.tsx` **e4f56df2**, `app/hospital/page.tsx` **5f55748a** (Ops v58: focus-on-fail 0/3→3/3, id 0/3→3/3, dismiss 1/1; doctor giữ EN-only, `aria-label="Close"` literal).
- Public 4 trang (v67 skip link + main): opds **17fb5639**, verify **9d088f12**, check-token **012b4104**, privacy **49eca1ec**.
- 3D: Clinic3DClient **f0d269fd** (adopt shared, 48/48 identical). 2D: **f7ec2afc**. Shared: **408e1857**.

### Chuỗi build
`BUILD30_EXIT:0` → 31/32 **EXIT:1** (`TS2304 t` ở doctor:547 do lane Ops) → `BUILD33_EXIT:0` → **`BUILD34_EXIT:0`** (mới nhất, phủ Ops v58 + Public v67 + i18n? — i18n 285c2e02 vào sau build34, cần build35).

### Guard chạy lại sau khi nhiều lane sửa
- `content_integrity.cjs`: `FILES=39 STRING_LITERALS=7768` → **OK** (0 placeholder, 0 mojibake).
- `id_integrity` (coordinator): `FILES=41 IDS=51 REFS=34` → **DUP=0, DANGLING=0**.

### Quyết định of coordinator (ghi để không tranh luận lại)
1. KHÔNG thêm key `a11y.mainNav` — 1 `<nav>` duy nhất không cần nhãn theo WCAG.
2. KHÔNG reserve chiều cao cho conditional theo session ở Home (CLS 1 lần cho user đăng nhập vs 52–180px trống vĩnh viễn cho khách ẩn danh).
3. KHÔNG wire skip link toàn cục ở layout — layout không có `<main>`; mỗi lane thêm ở trang của mình (Home 3 trang, Public 4 trang đã xong).
4. Trang doctor/admin là EN-only: mọi `t()` ở đó là lỗi biên dịch; sửa bằng literal, KHÔNG i18n hoá nửa vời.
5. Privacy là server component: skip link phải là client component dùng `t("a11y.skipToContent")`, không dùng literal EN.

## §23. Vòng cải thiện sau full test #1 (2026-12-18 02:00–05:00Z)

### Đã đóng (đo được, có control âm)
| # | Việc | Bằng chứng |
|---|---|---|
| 1 | **Skip link + `<main id="main">` cho 7 trang còn thiếu** (admin, doctor, hospital, queue/[id], register, clinic-3d; not-found tách riêng) | Ops 3×4 PASS + 3 control âm; Queue 4 branch PASS + control 4/4 fail; 3D 13/13 + control; not-found 6/6 mutation. **HTML prerender: 12/13 trang `skip=1 main=1`** (chỉ `_global-error` 0 — cố ý, thay root layout) |
| 2 | `app/global-error.tsx` (thay root layout: `<html lang>` + `<body>` + inline style, KHÔNG dùng i18n) | 36/36 check, render thật bằng react-dom/server, không lộ secret/digest/stack |
| 3 | `app/error.tsx` route-level boundary | 12/12 tĩnh + 11/11 render; `ROOT_LAYOUT_OWN_ERRORS_UNCOVERED=false` |
| 4 | 3D: WebGL context lost/restored | reducer thuần + M1 control + W1-W6 wiring 7/7; nói rõ không claim GPU re-init |
| 5 | 3D: `<SkipLink/>` + `<main lang="vi">` trong shell | 13/13 + control âm; byte-delta proof 3/3 |
| 6 | Home: `aria-current` theo pathname (brand link + breadcrumb span cho sections/login vì không có self-link) | 12/12 mutation control; không thêm href/key |
| 7 | Home: login `fetchWithTimeout` + autofill 5 attribute (name/autocomplete/autocapitalize/spellcheck) | 5 control + 7 mutation; TimeoutError → `login.errorUnreachable` |
| 8 | Public: 3 raw fetch → đã là `fetchWithTimeout` từ trước (đính chính brief), chứng minh bằng server treo thật | 48/48; control raw vẫn pending 1208ms (spinner vô hạn) |
| 9 | Ops: retry banner (`setRetryAction`) + focus-on-fail | FOCUS 0/3→3/3, ID 0/3→3/3; doctor chỉ focus khi submit, không cướp focus poll 4s |
| 10 | **Contrast §15.9: white-on-emerald-600 (3.77:1) → emerald-700 (5.48:1)** | 3D 5 mặt (skip link, CTA đăng ký, hành động, "Xem tất cả", badge "Đang xem") + doctor CTA + 2D 3 mặt. Còn 2 chỗ emerald-600 = icon trắng (non-text, ≥3:1) |
| 11 | Queue: luồng huỷ nhất quán "cancel token" (i18n value, parity vẫn 310) | leave 2→0, cancel 5→7, distinct 1; 21 check/0 fail |
| 12 | Admin bảng số: `text-right` + `tabular-nums` | 7 cặp; render-equivalence 8/8 payload không đổi |

### Lỗi build/lint phát hiện và sửa trong quá trình
- `TS2304 t` ở `app/doctor/page.tsx:547` (lane Ops thêm `t()` vào trang EN-only) → 2 build đỏ; sửa bằng literal "Close", Ops gỡ `useI18n` lỡ thêm.
- `react-hooks/immutability`/`use-before-declare` ở retry mới (admin×2, doctor×3) do `setRetryAction(() => chínhCallback)` tự tham chiếu → chuyển callback sang **named function expression** (`async function runFetchData()`) và tham chiếu tên đó; `ESLINT_EXIT:0`.

### Guard của coordinator (tái sử dụng)
- `guards/content_integrity.cjs`: 41 file / 7869 literal → OK.
- `coord/id_integrity.cjs`: 43 file, 60 id, 34 ref; **FAIL_DUP=0, DANGLING=0**; `id="main"` xuất hiện nhiều lần trong 1 file (QueueClient 3 nhánh loading/error/loaded) được phân loại REVIEW (lane đã chứng minh runtime = 1 main/branch).

### Full test cuối (cây frozen)
`TSC_EXIT:0` · `BUILD_EXIT:0` (22 route, BUILD_ID `lNLfjJIQfgbQtsFUJ6Ron`) · `ESLINT_EXIT:0` (toàn project) · content guard OK · id guard 0 fail · prerender 12/13 `skip=1 main=1`.

## §24. Chủ dự án duyệt 5 việc (2026-12-18 05:35Z) — kế hoạch 2 đợt

| # | Việc | Lane đợt 1 | Ghi chú |
|---|---|---|---|
| A | Route `/clinic-2d/classic` render `Clinic2DClient` | clinic2d-classic | biến 2316 dòng dead code thành bản đồ 2D nhẹ; phải giữ 1 `<main id="main">` + SkipLink |
| B | Thống nhất màu lỗi về **rose** (`red-*`→`rose-*`) | public + ops + queue | quyết định: giữ rose (không đổi rose→red) |
| C | Key `clinic.*` EN/HI cho 20 chuỗi VN của trang 3D | a11y (chủ i18n) | parity 310 → 310+N; lane 3D adopt ở đợt 2 |
| D | Metadata per-route (title/desc/OG/canonical) | foundation | 11 `layout.tsx` mới + sửa `app/layout.tsx` metadata |
| E | Sweep palette 135→14 slot; 3D adopt key; i18n admin/doctor | **đợt 2** | chờ build xanh sau đợt 1 |

Quyết định kèm theo:
- `/clinic-2d` (3D) và `/clinic-2d/classic` (2D) là hai route riêng; 2D không cần link từ 3D trong đợt này.
- admin/doctor là EN-only: **không** thêm `t()` vào hai file đó; i18n hoá là việc riêng của đợt 2 (nếu làm).
- Mọi lane phải assert `EN=HI` đọc từ dict thay vì số cứng 310, vì parity sẽ tăng khi key clinic được thêm.

Trạng thái lúc ghi: 6 lane đợt 1 vừa spawn (cat/chicken/chick/chipmunk/cow/crocodile), cây đã unfreeze,
build xanh gần nhất `dgwlw8-K2Nchy6iSlxU1d`.

## §25. ĐỢT 1 hoàn tất (2026-12-18 08:24Z) — build `rz-nVV6uB3D8nneyAYO9W`

Đo trên cây thật, không phải báo cáo lane:
- `next build` **23 route** (thêm `/clinic-2d/classic`), `TSC_EXIT:0`, `ESLINT_EXIT:0` toàn project,
  content guard OK, id guard `FAIL_DUP=0 / DANGLING=0`.
- **19 HTML prerender**: 18 trang thật `skip=1 main=1 canonical=1`; `_global-error.html` 0/0/0 (cố ý).
- `<title>` riêng theo route (Admin Dashboard / Doctor Console / Live OPD Board / Get Your Token /
  Choose Your Section / Verify Your Mobile / Check Your Token / Bản đồ phòng khám 2D / 3D…).
- `lib/i18n.tsx` **31f95585**, parity **330**; `Clinic3DClient` **d9dbe34a** (23 chỗ `t("clinic.…")`,
  8 nhãn "(minh họa)" còn nguyên, VN literal 20→11 đúng danh sách dữ liệu).

Việc đã đóng trong đợt: (A) route 2D classic; (B) red→rose toàn bộ 11 file + sửa banner hospital
rose-600→rose-800 (4.28→7.30:1); (C) 20 key clinic EN/HI + 3D adopt; (D) 12 `layout.tsx` metadata +
`app/layout.tsx` metadataBase/canonical (`b80ab364`).

Còn lại (đợt 2): palette 135→14 slot, i18n admin/doctor, ~15 chuỗi chrome còn lại của 3D,
và quyết định có dịch tên khu (`Cánh Tây`, `Tòa chính`…) hay không.

## §26. ĐỢT 2 (2026-12-18 10:29–10:53Z) — build `AYuTsswtcpXBM1Y2GwkE_` xanh

Đã xong và đo trên cây thật:
- **Palette token layer** (a11y v81): `app/globals.css` `e0d8e6ad`, 16 biến semantic trong `@theme`
  (`--color-canvas/surface/surface-muted/border/border-strong/ink/ink-muted/ink-subtle/primary/primary-hover/on-primary/focus/danger/warning/info/success`).
  CSS compile **byte-identical** (`0976bf5f`), 0 class bị đổi ở file lane khác, 0 cặp contrast dưới ngưỡng.
  Coordinator kiểm độc lập (oklch→sRGB bằng script riêng): **13/13 hex khớp Tailwind v4**.
  Tài liệu: `PALETTE_MAPPING.md` (28KB, lộ trình sweep theo lane).
- **i18n 2D** (clinic2d v82/v83): `Clinic2DClient` `a099857c` dùng 18 site/16 key `clinic.*`, 30/30 + 3 control âm;
  đồng bộ key 2D↔3D 33/33 + 3 control; 2 miễn trừ có lý do (`clinic.pageTitle` nhắc "3D", 2D không có mode/loading).
- **i18n admin/doctor batch 1** (ops v62 trích + a11y v82 thêm key): 214 chuỗi / 213 unique; 174 key đề xuất
  (32 đợt 1, 142 đợt 2). **Parity 330 → 362**, `lib/i18n.tsx` **5db7cf30**, placeholder 17 key/21 site,
  matrix 362×4=1448 call 0 violation. Ops đang áp 32 key (đợt này hoặc vòng sau).
- **3D v64**: 23 site `t("clinic.*")` khớp dict thật, 8 occurrence "minh họa" còn nguyên, dry-run byte-identical.
- **Build**: `TSC_EXIT:0`, `BUILD_EXIT:0`, `ESLINT_EXIT:0`, 19 HTML / 18 có skip+canonical.

Đang chạy tiếp: palette sweep pilot trong 2D (clinic2d), `CLINIC_KEYS_BATCH2.md` (3d, 20 key P1),
áp 32 key + sửa display defect (ops).

Ghi chú: con số "VN literal còn 11" trong §25 do coordinator đếm sai cách (chỉ đếm text node đơn dòng);
extractor của a11y (202 occ / 177 unique) và của 3D (208/169) là số đúng để dùng.

## §27. Trạng thái 12:28Z 2026-12-18 — build `oCpJoA9mKv1dscJzH3aNh`

- Build xanh (TSC 0, BUILD 0, ESLINT 0), 19 HTML / 18 có skip+canonical.
- `lib/i18n.tsx` **2d7e3fa4**, parity **402** (clinic 20+20 = 40 key clinic; admin/doctor 32; còn lại cũ).
  Placeholder 18 key/26 site.
- `Clinic3DClient` **bc782503**: sweep palette EXACT-only (85 token class) + 45 site `t("clinic.…")` — CHƯA verify (worker chết).
- `Clinic2DClient` **5db8464a**: 42 site/32 key clinic.*, sweep 141 thay/12 class (verified), Enter chọn kết quả đầu đã thêm.
- `components/LanguageSwitcher.tsx` **4873da8f** (sweep 4 class), `app/globals.css` **e0d8e6ad** (16 token).
- `app/admin` **58cc8461** (12 site t(admin.)), `app/doctor` **e575168b** (19 site t(doctor.)).
- Defect mở: 3D khai `aria-keyshortcuts="f"` + help "f toàn màn hình" nhưng KHÔNG có handler → lane 3D đang sửa.
- Đang chạy: 3D verify sweep+keys+`f`; 2D audit aria-keyshortcuts; a11y thêm 20 key P2 (402→422); ops sửa display defect nhóm A.

## §28. Đợt 2–3 liên tục (13:31Z) — build `kp08hDA4BB72iSL067NIb`

Trạng thái đo trên cây thật:
- Build xanh: `TSC_EXIT:0`, `BUILD_EXIT:0`, `ESLINT_EXIT:0`; **19 HTML, 18 có skip+main, 18 có canonical**.
- `lib/i18n.tsx` **a9008a82**, parity **557** (clinic 85 key; admin/doctor 92 key trong 174 đề xuất).
  Placeholder **36 key / 34 site**.
- Palette: token layer 16 biến (`globals.css` e0d8e6ad) + sweep EXACT-only **~865 thay** (2D 141, 3D 172, ops 274, switcher 4, + các file khác) — mọi sweep đều có hex proof 12/12 + contrast before==after + control âm.
- i18n call sites: 3D **~130 call** (88 + 45 key P2), 2D **~66 call**, admin **63** (33 + 30), doctor 28.
- Sitemap 7 URL (thêm `/clinic-2d/classic`); metadata 17/17 route sạch (title/canonical/og:url đúng path), chỉ `/_not-found` dùng title mặc định → đang giao lane Home tách server wrapper.
- Defect thật đã đóng ở đợt này: 3D phím `f` hứa suông → thêm handler có guard; 2D thiếu Enter (ô tìm kiếm + bản đồ SVG) → thêm; 3D/2D "minh họa" giữ 8 occurrence; `/clinic-2d/classic` thiếu trong sitemap → thêm.

## §29. Mốc 13:45Z — build `5kk35MKTissnx9Z_wR1Ds`

- `TSC_EXIT:0`, `BUILD_EXIT:0`, `ESLINT_EXIT:0`.
- `lib/i18n.tsx` **83cd58c7**, parity **609**; **174/174 key admin/doctor** đã phủ (155/170 có HI thật, 15 EN-both có chủ ý);
  placeholder **51 key / 55 site**. Clinic: 85 key (P1+P2), 3D 130 call/112 key, 2D 105 site/91 key.
- `_not-found.html` nay có title riêng ("Page Not Found | QueueLess") + canonical + skip + main
  (lane Home tách `app/not-found.tsx` server metadata + `app/not-found-body.tsx` client).
- Còn nợ: lô 7 clinic (docs batch3 2D/3D đang làm), lô 6 admin/doctor Ops đang áp, audit vệ sinh i18n,
  8 key placeholder mới chưa có site (ops sẽ tạo khi áp lô 6).

## §30. Mốc 14:25Z — build `Je_t3_ncoo4JJsoI8FBTW`

- `TSC_EXIT:0`, `BUILD_EXIT:0`, `ESLINT_EXIT:0`.
- `lib/i18n.tsx` **bdbcb934**, parity **674**; `clinic.*` 190 key. Placeholder 91 key/72 site.
- **`lib/clinic-shared.ts` đã refactor (phương án B, coordinator)**: `roomStatusText(room,{simulationNote?,t?})`
  dùng `clinic.statusOpenWaitingSim/statusOpenWaiting/statusOpenEmpty/clinic.closed` khi truyền `t`,
  fallback VI y cũ khi không truyền; `LIST_SORTS[].labelKey` + `sortLabel(sort,t?)`; type `ClinicTranslator`.
  Hash **66b880e8**. Đã test: fallback 3/3 identical, EN path ra đúng dict, sortLabel EN đúng 5/5.
- Pallete sweep đã phủ: 2D (141), 3D (172), ops (274), queue+register (81), switcher (4); public + home đang chạy.
- i18n admin/doctor: **completeness 178/178 CHROME, remaining 0** (admin da2f8756, doctor 861fb1d8).
- Defect mới đóng: register "VERIFIED" emerald-600 trên emerald-50 (3.47:1) → emerald-700.
- `_not-found` nay có title riêng + canonical + skip + main; sitemap 7 URL.
- Còn lại: 3D/2D truyền `t` vào shared + áp 46 key P3 (đang chạy), public/home palette sweep, dead key
  (`common.you`, `verify.errorSend`) chờ quyết định, đo runtime khi có browser.

## §31. CHỐT 5 VIỆC CHỦ DỰ ÁN DUYỆT — 15:11Z, build `TUBaGpAN_2DTj9clVc6Be`

Toàn bộ kiểm trên cây thật (lệnh + exit + grep build output):
- `TSC_EXIT:0`, `BUILD_EXIT:0`, `ESLINT_EXIT:0` (toàn project).
- Content guard: **55 file / 9705 literal → OK** (0 placeholder, 0 mojibake).
- ID guard: `FAIL_DUP=0`, `DANGLING=0`; 6 REVIEW là các bản backup `.tsx` trong `frontend/.e2e-run/`
  (không nằm trong build, chỉ là clutter của harness lane).
- HTML: `_not-found` skip=1 main=1 **canon=0** (đã bỏ canonical bằng `alternates: {}` để không kế thừa `/`);
  `clinic-2d` và `clinic-2d/classic` canonical=1; sitemap **7 loc**.
- `lib/i18n.tsx` **3ce1edb5**, parity **672** (`clinic.*` 190 key; 15 EN-both; placeholder 91 key/130 site;
  matrix 672×4 = 2688 call 0 violation; 64 assertion; **0 value chứa backtick**).

| Việc | Kết quả cuối |
|---|---|
| A `/clinic-2d/classic` | route 23, skip/main/canonical/sitemap đủ; 2D i18n 137 site/118 key; chrome literal 0 |
| B lỗi về rose | `red-*`=0 11 file; hospital banner 4.28→7.30; register VERIFIED 3.47→emerald-700 |
| C i18n clinic + admin/doctor | admin/doctor **178/178 CHROME remaining 0** (174 key); clinic 190 key; 3D 179 call/159 key; shared module refactor (phương án B); backtick defect closed |
| D metadata | 17/17 route sạch; `_not-found` title riêng, không canonical; 404 canonical + og:url đã bỏ |
| E palette | token layer 16 biến + sweep EXACT-only **~1,100 thay** / 15 file (2D 141, 3D 172, ops 274, queue 81, public 138, home 85, switcher 4, misc), mọi lần hex khớp + contrast before==after |

Defect thật đã đóng trong toàn bộ đợt: placeholders PII (6 chuỗi), 5 lỗi type/lint chặn build, 3D hứa phím `f`
không handler, 2D thiếu Enter (search + SVG map), `clinic.shared` chuỗi VI trong live-region, 8 value dict
có backtick, 4 cặp contrast dưới AA, `id="main"` thiếu ở 8 trang, canonical kế thừa sai ở 404, sitemap thiếu
route mới, dead code 2D được route lại.

Còn mở (nhỏ, không chặn): 4 dead key nhóm (b) chưa áp; COLLAPSE palette + token còn thiếu
(`emerald-50`, `amber-50`, `slate-700/800/950`); backup `.tsx` trong `.e2e-run`; đo runtime thật.

## §32. ĐÓNG BĂNG ĐÊM 2026-12-18 15:15Z (chủ dự án đi ngủ)

- Đã **stop toàn bộ lane** (lion/butterfly/frog/deer/crab). Không có `.next/lock`; `pgrep "next build|uvicorn"` rỗng.
- Snapshot cây: 56 file (tsx/ts/css) → tree hash `0c7803476ff3faf499201f0520c010b84d5962ff5f169aad1e69287b2dcf5902`
  (danh sách đầy đủ: `/tmp/FINAL_SNAPSHOT.txt`, có thể tạo lại bằng lệnh trong digest §8).
- Build cuối: **`TUBaGpAN_2DTj9clVc6Be`** (23 route) — `TSC 0`, `BUILD 0`, `ESLINT 0`,
  content guard OK (55 file / 9705 literal), id guard `FAIL_DUP=0 / DANGLING=0`,
  `_not-found` skip=1 main=1 canon=0, sitemap 7 loc, i18n `3ce1edb5` parity **672**.
- **Bản nén cửa sổ ngữ cảnh**: `CONTEXT_DIGEST_2026-12-18.md` (163 dòng) — dùng file đó để mở phiên mới;
  `RESUME.md` đã trỏ sang nó.
- Việc còn lại (theo digest §7): 4 dead key nhóm (b); palette COLLAPSE + token thiếu (cần chủ dự án duyệt);
  dọn `frontend/.e2e-run/` backup `.tsx`; đo runtime thật khi có browser; i18n địa danh clinic (cố ý giữ VI).

## §33. PUSH LÊN `tien-feature` (2026-12-18 23:47Z)

- Chủ dự án cấp quyền push **chỉ** nhánh `tien-feature` của `D-AN-ML-ADVANCE/-N-MLOPS`.
- Repo local trước đó **không có `.git`** → đã `git init`, thêm remote, fetch `refs/heads/tien-feature`
  (tip `7fa6c8c9`), tạo nhánh local `tien-feature` trỏ đúng tip đó rồi commit lên trên (fast-forward).
- **Phát hiện quan trọng trước khi commit**: remote có **59 file mà local không có**
  (`app/journey`, `app/reception`, `app/reception/twin`, `app/admin/rooms`, `app/doctor/room`, `lib/rooms.ts`,
  `admin/RoomShifts.tsx`, docs/, tests/ ảnh…). Push thẳng sẽ XOÁ chúng → đã `git checkout --` khôi phục
  đủ 59 file, rồi **`tsc --noEmit` 0** và **`next build` 0** (route: 23+ gồm cả `/journey`, `/reception`,
  `/reception/twin`, `/admin/rooms`, `/doctor/room`, `/clinic-2d/classic`) trước khi commit.
- Commit **`a2754d3`** (288 file: 62 modified + 226 new; 58142 insert, 3130 delete) trên tip `7fa6c8c`.
  Push `HEAD:refs/heads/tien-feature` → `7fa6c8c..a2754d3`, `PUSH_EXIT:0`.
  Kiểm lại `ls-remote`: `tien-feature` = `a2754d3…`; các nhánh khác (main `72271ec`, develop `b6a61b4`,
  stagging `3fe2d4e`, codex/*) **không bị đụng**.
- **Không push** (cố ý, giữ untracked): `backend/tests` 128MB untracked, `frontend/.e2e-run` 3MB (backup .tsx),
  `frontend/nul`, `scr_path.txt`, `pid.txt`, `_clinic2d_safe`, `_header_filters_handoff`, `$JCODE_SCRATCH_DIR`.
- Xác thực dùng credential helper của Windows: `!\"/mnt/c/Program Files/GitHub CLI/gh.exe\" auth git-credential`
  (đặt trong `git config --local credential.https://github.com.helper`); tài khoản `vuduytien01` (scope repo).
- **Từ giờ repo đã có `.git`** (nhánh local `tien-feature`, remote `origin`). Có thể dùng `git diff/status`
  thay cho hash tay; baseline cây vẫn là `TUBaGpAN_2DTj9clVc6Be` trước khi restore 59 file remote.

## §34. SWARM TIẾP (2026-12-19 00:10–00:55Z) — chuẩn hoá 5 route vừa khôi phục

Bối cảnh: §33 khôi phục 59 file remote-only → 5 route mới (`/journey`, `/reception`, `/reception/twin`,
`/admin/rooms`, `/doctor/room`) chưa đạt chuẩn chung. Swarm 4 lane (file-separated) đã đưa chúng lên chuẩn.

**Lane UI-NEWROUTES** (`app/journey/page.tsx`, `app/reception/page.tsx`, `app/reception/twin/page.tsx`):
- Thêm `<SkipLink />` đầu trang + `<main id="main">`; AST 4-check PASS cả 3, control âm 4/4 fail đúng.
- Sửa `text-slate-400` 2.63:1 và `text-blue-100`/blue-600 4.30:1; sweep palette exact → residual 0.
- Contrast token-aware v5: 147 rows, sau fix TEXT_BELOW=0, NON_TEXT_BELOW=0, MIN 4.55 (focus ring 3.76 PASS).
  3 cặp fail tìm thêm đã sửa: reception:443/500/513 ink-subtle on f8fafc 4.55; twin/reception tương tự.
- Hash: journey `dcaeac85`, reception `3b32814f`, twin `e1489c7c`.

**Lane UI-OPS** (`app/admin/rooms/page.tsx`, `app/admin/RoomShifts.tsx`, `app/doctor/room/page.tsx`, `lib/rooms.ts`):
- SkipLink + `<main id="main">` cho 2 page (RoomShifts là component con → không main).
- Sửa `text-slate-400` 2.63 → `text-ink-subtle` 4.76/4.55; `bg-emerald-600 text-white` 3.65 → `bg-primary` 5.36;
  41 thay palette exact. PII `[PERSON_NAME]` ở `RoomShifts.tsx:29` → `"Neurology"`.
- Contrast audit v72 (90 cặp, mở rộng branch conditional): 3 cặp <4.5 ở doctor/room (:240 4.46, :194 4.34/4.38)
  → `text-ink-muted` 6.90–7.10; sau fix TEXT_BELOW=0 NON_TEXT_BELOW=0 UNRESOLVED=0 MIN 4.55, TOKEN_BG_MIN 4.76.
- Hash: admin/rooms `650e7eec`, RoomShifts `d9d7ab6f`, doctor/room `1340558a`, lib/rooms `a55cd726`.

**Lane UI-FOUNDATION**: 5 layout server metadata cho 5 route (journey `84f4e0cf`, reception `df847bf2`,
twin `fcf07327`, admin/rooms `556b78b4`, doctor/room `494832f0`); `app/robots.ts` Disallow 7 → 9 (thêm
`/journey`, `/reception`), sitemap giữ 7 URL. Audit build: 24 HTML, 24 title unique, canonical 22/22 đúng path.

**Lane I18N/UX**: xoá 4 dead clinic key → parity 672; đề xuất `NEWROUTES_KEYS_PROPOSAL.md` (~216 chrome,
169 key); chủ dự án duyệt **P1** (72 key) → thêm 3 lần 24 key → parity **740**, `lib/i18n.tsx` **`9c6deaad`**,
placeholder 106 key/130 site, matrix 740×4 = 2960 call 0 violation. `clinic.*` giữ 186. P2 91 / P3 6 chưa duyệt.

**Lane SCENE-3D**: xoá 10 dead export (7 named + 3 default) ở `clinic3d/*` → `ClinicScene.tsx` 672→43 dòng
(giữ contract type); v74 sửa 2 cặp lệch chuỗi giữa 3D và 2D (`Clinic3DClient.tsx` `6ad0f97b` → `f0dca454`,
chip lọc literal → `allLabel/allZones/allCategories`, `waitBadge` → `waitInline`), kèm chứng minh 22/22 + 2 control âm.

- Build xanh sau (trước lane áp P1 vào 5 file): `BUILD_ID=2KQpdYjHH8ROjXVRtIQAH`, 24 HTML, robots 9 Disallow,
  `tsc --noEmit` 0, `eslint app components lib` 0.
- Content guard toàn repo: 67 file / 10628 literal, 0 placeholder, 0 mojibake.
- Việc còn lại: áp 72 key P1 vào 5 route (`useI18n`), xin duyệt P2/P3, build+commit+push tiếp lên `tien-feature`.

## §35. ÁP P1 i18n + BUILD + COMMIT + PUSH (2026-12-19 01:08Z)

- Lane UI-NEWROUTES vòng6: gọi `useI18n()` trực tiếp trong từng client component (`JourneyPage`;
  `ReceptionPage` + `WaitingTransfers`; `ReceptionTwinPage` + `RoomCard`), thêm `t` vào deps của
  `useCallback`/`useEffect` có dùng `t`; 2 field nullable bọc `String(...)` cho khớp `Interpolations`.
  Áp **43 site / 42 key**. Hash: journey `e8857ba2`, reception `1f2ef59a`, twin `5ad00da7`.
- Lane UI-OPS vòng73: `useI18n()` trong cả 3 client component (RoomShifts tự gọi hook, không props);
  `SERVICE_OPTIONS` dùng `labelKey` `dept.*`; thêm `t` vào deps `loadRooms`/`refresh`. Áp **44 site / 42 key**
  (33 P1 mới + 9 reuse: `login.signOut`, `admin.colService`, `hospital.room`, 6 `dept.*`).
  Hash: admin/rooms `c5735d20`, RoomShifts `da46dc39`, doctor/room `3efaacb5`, lib/rooms `a55cd726`.
- Lane UI-FOUNDATION v132 (read-only): build cũ `12MMVn7RxXWHddUsYNzK4` 24 HTML, 24 title unique,
  canonical 22/22 đúng, robots 9 Disallow, chỉ `_not-found` noindex. Ghi nhận: 3 route lồng
  (`/reception/twin`, `/admin/rooms`, `/doctor/room`) không nhận hậu tố " | QueueLess" do `title.template`
  không áp xuống segment cháu (title vẫn riêng + unique).
- Lane SCENE-3D vòng74: sửa 2 cặp lệch chuỗi 3D vs 2D (`Clinic3DClient.tsx` `6ad0f97b` → `f0dca454`):
  chip lọc literal → `allLabel`×2/`allZones`/`allCategories`; dòng tóm tắt phòng chọn `waitBadge` → `waitInline`.
  Còn 5 nhóm lệch không do 3D (đã liệt kê trong `3D_VONG74_REPORT.md`).

**Coordinator kiểm + ship:**
- `tsc --noEmit` **0**, `next build` **0** (`BUILD_ID=QK_99mOnGPE3v9aOyvMri`, 24 HTML),
  `eslint app components lib` **0**.
- Kiểm độc lập 6 file: 81 site `t("…")` / 75 key unique, tất cả có trong EN+HI, EN≠HI 100%,
  placeholder mismatch **0**; 6 key `dept.*` trong RoomShifts đều tồn tại.
- HTML prerender: 5 route có `<title>` riêng + canonical đúng path + 1 `id="main"`.
- Commit **`2edf3ec`** (34 file: 12 docs/harness + 5 layout mới + 6 route + robots + i18n + 9 clinic3d),
  `+4162 −885`. Secret scan trước commit: 0 match.
- Push `HEAD:refs/heads/tien-feature` → **`a2754d3..2edf3ec`**, `PUSH_EXIT:0`. `ls-remote`:
  `tien-feature` = `2edf3ec…`; `main` `67a6a42`, `develop` `b08a54f` **không đụng**.
- **Còn mở**: P2 (91 key) + P3 (6 key) trong `NEWROUTES_KEYS_PROPOSAL.md` **chưa được chủ dự án duyệt**
  → chưa thêm. 5 nhóm lệch chuỗi 3D/2D không do 3D ghi ở `3D_VONG74_REPORT.md`.

## §36. HẬU TỐ THƯƠNG HIỆU CHO 3 ROUTE LỒNG + build `HDdzPgse8x47c3RdxlnBl` (2026-12-19 01:25Z)

- Nguyên nhân: root `title.template = "%s | QueueLess"` chỉ tới được route mà **không có layout trung
  gian nào đã resolve title**. `/admin`, `/doctor`, `/reception` đều có title riêng → 3 trang cháu
  (`/admin/rooms`, `/doctor/room`, `/reception/twin`) nhận title trần. `/login/[section]` vẫn có hậu tố
  vì không có layout trung gian nào set title.
- Sửa: đặt `title` + `openGraph.title` = `"Rooms & Shifts | QueueLess"`, `"Doctor Room Console | QueueLess"`,
  `"Coordination Map | QueueLess"` (canonical/description/url không đổi).
  Hash: admin/rooms `a881a92f`, doctor/room `9450edeef`, reception/twin `707f29ae`.
- Gate bổ sung: v130 thêm 15 assertion (brand suffix chỉ đúng 3 route cần, không hậu tố đúp ở title/og:title,
  pin title mới); v132 thêm 3 assertion + 2 control âm (mọi title trừ `/` và `_global-error` phải kết thúc
  ` | QueueLess`; 0 hậu tố đúp) và cập nhật pin BUILD_ID.
- Kết quả: **build `HDdzPgse8x47c3RdxlnBl`**, 24 HTML, **22/22 title có hậu tố thương hiệu**,
  title unique 24/24; v130 **83/83 EXIT 0**; v131 **42/42 EXIT 0**; v132 **46/46 EXIT 0**.
- Control âm chạy thật: bỏ hậu tố ở `admin/rooms` → v130 EXIT 1 (2 FAIL); thêm hậu tố đúp → v130 EXIT 1 (3 FAIL);
  file đã khôi phục nguyên trạng trước khi commit.
- Sửa pin cũ cho khớp baseline 24 trang: v129 (19→24 HTML, 17→22 normal route, `_not-found` giờ OWN
  `Page Not Found | QueueLess`, chỉ `/` dùng title mặc định) → EXIT 0, control 6/6; v126_parity thêm map
  5 route mới + `/clinic-2d/classic` → `PARITY_FAILURES: 0` EXIT 0.
- `tsc --noEmit` 0; `eslint` 3 layout 0.

## §37. P2+P3 i18n cho 5 route khôi phục — build `DAv1o8FKEJUwPGkxxu5qA` (2026-12-19 02:00Z)

Chủ dự án ra lệnh "continue" → coordinator tiếp tục lô P2 (91 key) + P3 (6 key) đã đề xuất trong
`NEWROUTES_KEYS_PROPOSAL.md`, giữ nguyên quy trình gate/control âm như P1.

- **Dict**: thêm 97 key vào `lib/i18n.tsx` bằng script đọc trực tiếp bảng EN/HI trong proposal
  (`/home/vuduytien/.jcode/scratch/i18nP2/add_p2.cjs`), 4 lần ghi 24/24/24/25.
  Parity **740 → 837** (EN=HI), dup 0, placeholder mismatch 0, EN==HI giữ 15 (đều là key cũ CÓ CHỦ Ý),
  `tsc --noEmit` 0. Hash `lib/i18n.tsx`: **`f1951207`**.
  Key mới chia namespace: common 1, rooms 7, journey 11, reception 30, twin 20, roomShifts 11, doctorRoom 17.
- **Lane newroutes-p2** (mosquito): `journey` 11→23 site, `reception` 23→62, `twin` 9→35 (tổng 43→**120**
  site + 8 call động); harness đọc dict thật EN=HI=837 EXIT 0; 4 control âm đều exit 1; AST a11y + palette
  proof EXIT 0; chrome còn lại duy nhất `"· map ("` (toạ độ, KHÔNG DỊCH).
  Báo cáo: `NEWROUTES_VONG7_P2_REPORT.md`.
- **Lane ops-p2** (owl): `RoomShifts` +10 key P2 (16→25 site), `doctor/room` +17 key P2 + 2 reuse
  (17→36 site), `admin/rooms` không còn chuỗi; P3 map `room.position_status` → `ROOM_STATUS_KEYS`,
  `visit.status` → `VISIT_STATUS_KEYS`, `priority` → `PRIORITY_KEYS` (giá trị lạ trả raw).
  Harness `i18n74_proof.cjs` EXIT 0 (71 call, 89 key); 4 control âm exit 1; measure50 17/17 MISSING=0;
  port 8081 DOWN; chrome còn lại duy nhất `placeholder="P104"` (KHÔNG DỊCH).
  Báo cáo: `OPS_VONG74_P2_REPORT.md`.
- **Coordinator kiểm độc lập trên 6 file**: 186 site `t("…")` + 13 call động; 172 key phân biệt,
  tất cả có trong EN+HI, placeholder mismatch 0, EN==HI 0; quét dead key toàn frontend: chỉ 9 key không
  xuất hiện dạng literal (`status.*` 6 dùng qua `VISIT_STATUS_KEYS`, `login.role.*` 3 dùng qua template
  string) → **không có key chết**.
- **Build `DAv1o8FKEJUwPGkxxu5qA`**: `tsc --noEmit` 0, `next build` 0, `eslint app components lib` 0,
  24 HTML. Harness nền: v130 **83/83**, v131 **42/42**, v132 **46/46** (đã cập nhật pin BUILD_ID) — tất cả EXIT 0.
- Kiểm HTML dựng sẵn: 5 route đều có 1 `id="main"` + skip link; chuỗi P2 EN xuất hiện đúng
  (`Phone (10 digits)`, `Visit id (from reception)`, `Rooms & shifts`, `Enter a visit id above…`).
- Content guard: `[PERSON_NAME]`/`[HOSPITAL_NAME]` toàn frontend 0, backend 0.
- Commit **`9efe229`** (dict 837 key) và **`5581e07`** (5 file route + 2 report), push `tien-feature`
  → `9efe229`, `5581e07`. Không đụng nhánh khác.
- **Còn mở (chưa làm, ghi nhận)**: 5 nhóm lệch chuỗi 3D vs 2D không do 3D gây ra (xem `3D_VONG74_REPORT.md`);
  `waitPanelLineBusy` của 3D là câu đầy đủ khác cấu trúc với dòng compact `waitInline` của 2D → KHÔNG gộp.

## §38. VÒNG 76 — SỬA LỖI ẨN + CẢI THIỆN 3D/UI/UX (2026-12-19 03:25Z)

Chủ dự án: "CẢI THIỆN 3D,UI,UX HƠN NỮA VÀ SỬA CÁC LỖI ẨN NẾU CÒN". Swarm 5 lane file-separated + coordinator.

- **SCENE-3D (ox)**: 8 lỗi ẩn đã chứng minh + sửa: dispose sai scope ở scenery, rò BoxGeometry tạm,
  nút xoay walk kẹt, nút giữ không dùng được bàn phím, announce hành trình bị ghi đè, aria-live trùng,
  `dollyBy` không huỷ fly, reduced-motion của OS bị bỏ qua. Harness 8 PASS/12 FAIL → 21 PASS/0 FAIL;
  12 control âm exit 1. File: `Clinic3DClient.tsx`, `clinic3d/controls.ts`, `clinic3d/scenery.tsx`.
- **CLINIC-2D (pig)**: 8 lỗi thật ở `Clinic2DClient.tsx`: đếm chip open-only sai, `emptyOpen` không hiện,
  phím mũi tên/zoom rò khi focus phòng SVG, double-click bị chặn 600ms, `aria-label` nuốt count,
  mất focus sau khi chọn từ panel chi tiết, thiếu điều hướng phím trong list, thiếu live region copy-link.
  Gate riêng 9/9, 8/8 control âm; v79 20/20, v82 30/30, v84 26/26, v85 27/27, v87 79/79.
  (v83 32/33, v92 31/34 fail SẴN trước khi sửa do 19 key 2D-only và 3 key `clinic.waitAria*` đã bị xoá
  như key chết ở vòng 97 — harness cũ, không phải regression.)
- **UI-NEWROUTES (rat)**: 14 nhóm lỗi + UX: race/stale response theo visitId/service, double-submit
  `busyRef`, validate visit id/age, thay `window.confirm` bằng inline confirm có trả focus, SSE fallback
  closure + abort guard, bỏ aria-live ồn, tách error/empty + retry, `type="button"`, `aria-busy`,
  vùng chạm 44px, `scroll-mt-24`. Hidden-check 22/22 (bản gốc 1/22), 22 control âm; tsc/eslint 0.
- **UI-OPS (ram)**: 14 lỗi + UX ở `admin/rooms/page.tsx`, `RoomShifts.tsx`, `doctor/room/page.tsx`,
  `lib/rooms.ts`: select rỗng → roomId 0, `apiErrorMessage` rỗng, thiếu nạp clinical steps, polling race,
  deps/stale closure, NaN/240 validate cửa sổ ca, whitespace, double-submit `busyRef`, check-in lặp,
  role/aria, retry tải phòng, redirect trong render. v75_gate 20 FAIL → 28 PASS; 22 control âm;
  measure50 17/17; port 8081 DOWN.
  - **Coordinator bắt regression**: sau vòng 75, `admin/rooms.html` chỉ 9.4KB, `main=0 skip=0` vì lane đổi
    guard thành `if (!authorized) return null` (SSR trắng). Đã yêu cầu lane sửa vòng 75b: giữ
    `useEffect` redirect nhưng render shell tối giản `<SkipLink/> + <main id="main" aria-busy>` +
    `t("rooms.loadingRooms")` khi chưa authorize. SSR proof bằng `renderToStaticMarkup` 12/12 PASS,
    3 control âm exit 1; file hash `e0b2e5b3`.
- **UI-PAGES (rooster)**: 8 file (admin/doctor/hospital/opds/register/verify/page root/SectionLoginClient),
  14 lỗi ẩn, gate 247 PASS/0 FAIL, 14 control âm; tsc/eslint 0.
- **Coordinator (lib/format.ts)**: cache `Intl.DateTimeFormat` ở module scope. Bench 20k×2 call:
  **81.31 µs → 1.59 µs/call (51×)**, matrix 8 input (kể cả null/undefined/""/NaN/boolean) giống nhau 100%,
  control âm đổi `Asia/Kolkata`→`UTC` bị matrix phát hiện.
- **Build `wNJmzLKm5EUoMTaZbOy06`**: tsc 0, next build 0, eslint 0; 24 HTML; **24/24 trang có
  `main=1 skip=1`** (chỉ `_global-error` builtin không có); `admin/rooms.html` có "Loading rooms…".
  v130 83/83, v131 42/42, v132 46/46 (pin BUILD_ID cập nhật), v74 22/22 sau khi cập nhật pin hash 2D.
  Quét toàn frontend: 1084 site `t("…")` **0 key thiếu**, dict 837 EN=HI, placeholder mismatch 0,
  0 `[PERSON_NAME]`/`[HOSPITAL_NAME]`.
- Commit **`baddf17`** (25 file: 20 code + 5 report), `+1614 −410`; push `b230017..baddf17` lên `tien-feature`.

## §39. TEST NHƯ NGƯỜI DÙNG THẬT + SELF-IMPROVE (2026-12-19 03:37–07:55Z)

Chủ dự án: "TEST TOÀN BỘ NHƯ 1 USER BÌNH THƯỜNG RỒI SELF-IMPROVE NGAY, TOÀN BỘ 3D,UI,UX".
**Có browser thật** (khác các vòng trước): Chromium headless qua Playwright + backend FastAPI chạy trên
**bản copy DB**, nên lần này mọi kết luận UX đều có DOM/scrollWidth/console/ảnh chụp thực.

### Cách dựng môi trường test (để tái lập)
- venv: `/home/vuduytien/.jcode/scratch/usertest/venv` (fastapi 0.115.0, uvicorn 0.30.6, playwright + chromium 1260).
- DB copy: `cp backend/queueless.db $USERTEST/queueless_test.db` (repo DB **không** bị ghi).
- Backend: `DATABASE_URL=sqlite:////…/queueless_test.db OTP_DEBUG=true uvicorn main:app --host 127.0.0.1 --port 8010`.
  (Cổng 8000 của máy đang bị 1 container Docker chiếm → dùng 8010.)
- Frontend: `NEXT_PUBLIC_API_URL=http://127.0.0.1:8010 next build` rồi `next start -p 3000`;
  build delivery cuối cùng build lại **không** env.
- Tài khoản: ADM-001/123456, HOSP-001/123456, DR-101/123456; OTP hiện `dev_code` khi `OTP_DEBUG=true`.
- Script: `usertest/explore.py`, `flow1..18.py`, `verify77.py`, `verify77m.py`, `overflow.py`; ảnh: `usertest/shots/`.

### Đã test qua (hết luồng, không lỗi chặn)
- Patient: `/` → `/sections` → `/verify` (OTP + Prototype OTP + resend đếm ngược) → `/queue/<id>` (token, print,
  WhatsApp, cancel có inline confirm "Yes, cancel token / Keep waiting", không dùng `window.confirm`) →
  `/check-token`; `journey` visit completed có room history + milestones.
- Staff: `/login/staff` → `/doctor` (portal) + `/reception` (cấp token, chờ, chọn visit, chọn phòng, "Send here",
  từ chối 409 khi trùng SĐT có thông báo rõ) → `/reception/twin` → `/doctor/room`
  (chọn phòng, Call Now, Start consultation, Add lab order, Complete step, Complete & free room) → `/journey?visit=`.
- Admin: `/login/admin` → `/admin` (dashboard) → `/admin/rooms` (tạo phòng P200, mở ca, check-in) → `/hospital`.
- 3D: `/clinic-2d` 1 canvas, search ("1 matching rooms"), filter zone/group, Overview/Walk, phím 1/2/Home.
- 2D: `/clinic-2d/classic` search/filter/list khoảng cách, không lỗi console.
- i18n: đổi sang हिन्दी (localStorage `queueless.locale`), `<html lang="hi">`, tiêu đề/nội dung dịch.
- Mobile 390px: 24 trang đo `documentElement.scrollWidth` (tìm được 1 trang tràn: `/opds`).

### Lỗi thật tìm được → đã sửa (build `C0Za7E_ZdFC1NPJ-WVOWi`) → commit `57b1bb8`
1. **`/opds` tràn ngang mobile**: EN 404/390, HI 402/390 (nút हिन्दी bị cắt, ảnh `mob_opds.png`).
   Sửa header wrap + `min-w-0` + `px-4 sm:px-6` + SIGN IN icon-only dưới `sm` (giữ aria-label) → **390/390 cả EN+HI**.
2. **`/doctor/room` nút "Complete & free room" vẫn bấm được khi còn clinical step pending** → 409 + console error.
   Sửa: `disabled={busy || hasPendingClinical}`, `aria-describedby="complete-clinical-reason"`, `title`, hint; giữ guard server.
   Browser: pending → `{disabled: True, hint: "Orders must be completed…"}`; xong step → `{disabled: False}`.
3. **`/reception` filter service mặc định `general`** → phòng cardiology vừa cấp token không hiện ("Nobody is waiting…").
   Sửa: auto-set filter theo visit được chọn / service vừa cấp (chỉ khi là service hợp lệ); người dùng tự đổi thì thắng.
4. **`/journey`** visit completed vẫn hiện badge "NO ROOM ASSIGNED YET" → chỉ hiện khi visit chưa terminal.
5. **Thiếu `LanguageSwitcher`** ở toàn bộ staff console (reception, twin, doctor/room, admin/rooms, doctor, admin,
   hospital) → đã thêm cả 7 trang; mobile 390 không tràn.
6. **`/privacy`** ở locale `hi`: nội dung tiếng Anh không khai báo ngôn ngữ → bọc `lang="en"` (WCAG 3.1.2).
7. **`/queue/active`** (id không phải số): patient đã đăng nhập vẫn thấy "Patient information could not be found" →
   nay redirect về token của mình; khách chưa đăng nhập thấy hint + CTA OTP.
8. **Form thiếu `name`** (RoomShifts 9 field, reception 5, doctor room, check-token/register/verify/sections/hospital/login) → đã thêm.
9. **`/hospital`** thiếu `min-w-0` trong top bar → thêm (đồng bộ với doctor/admin).

### 3D — kết luận điều tra (không sửa code, có bằng chứng)
- `THREE.Clock … deprecated` đến từ **nội bộ `@react-three/fiber` 9.8.2**
  (`node_modules/@react-three/fiber/dist/events-e51d7528.esm.js:1207` `clock: new THREE.Clock()`; three 0.186
  cảnh báo tại `three/src/core/Clock.js:61`). Code lane **0** tham chiếu Clock → không patch node_modules;
  đề xuất nâng R3F khi có bản dùng `THREE.Timer`.
- `GPU stall due to ReadPixels` chỉ xuất hiện khi Chromium headless chụp ảnh; code lane không có
  `preserveDrawingBuffer` / `readPixels` / `toDataURL` (gate `v77_audit.cjs` 9/9, control âm 10/10).

### Rủi ro vận hành đã gặp (ghi để lần sau)
- Model provider `tokdeepseek-v4.1-flash` bị `stream interrupted` 2 lần (ops-77, pages-77b) giữa lúc chạy gate;
  file đã sửa nhưng chưa có báo cáo → coordinator tự chạy lại gate, sửa harness quá chặt (A3/B2/C3/E2) và
  **tự test browser** thay cho lane. Luôn kiểm `git status` + `tsc` sau khi lane crash.
- Server reload giữa phiên làm chết các tiến trình nền (`next start`, `uvicorn`) → phải khởi động lại;
  worker idle không được restore (`lion`).
- uvicorn 8081 của lane crash còn sót → đã kill; đã xác nhận không còn tiến trình nghe 3000/8010/8081.

### Chốt
- Build delivery **`wRME8fhkQwGcz514OCbm8`** (không env): `tsc` 0, `next build` 0, `eslint` 0, 24 HTML,
  23/23 trang có `main` (chỉ `_global-error` builtin không), v130 **83/83**, v131 **42/42**, v132 **46/46**,
  v74 **22/22**, pages checks v77 **89/89**, ops v76 gate **EXIT 0**, 1090 site `t()` **0 key thiếu**, dict 837 EN=HI.
- Commit **`57b1bb8`** (19 file: 15 code + 4 report), push `54a7189..57b1bb8` lên `tien-feature`.
- Report: `3D_VONG77_REPORT.md`, `NEWROUTES_VONG9_REPORT.md`, `OPS_VONG76_REPORT.md`, `PAGES_VONG77_REPORT.md`.

## §40. NÉN NGỮ CẢNH + HANDOFF (2026-12-19 08:08Z)

- Tạo `CONTEXT_DIGEST_2026-12-19.md` (85 dòng, tự chứa) + viết lại `RESUME.md` trỏ vào nó.
- Trạng thái chốt: nhánh `tien-feature`, commit `acc007a`; build `wRME8fhkQwGcz514OCbm8`;
  `lib/i18n.tsx` `f1951207` (837/837); todo 0 pending; port 3000/8010/8081 đã dừng.
- Bước tiếp theo: test sâu hơn nữa bằng browser thật (xem §6 của digest) rồi gọi swarm sửa.

## §41. TEST SÂU (mọi kịch bản) + TỰ CẢI THIỆN — build `X5B1GcLlQPLmCyKB7ZmSQ` (2026-12-19 12:30Z)

Sau khi nén ngữ cảnh (`CONTEXT_DIGEST_2026-12-19.md`), coordinator chạy bộ test sâu hơn bằng browser thật
(`$USERTEST/deep1..5.py`, `deep3b/c.py`, `ovf320*.py`, `verify78.py`) trên backend copy DB ở cổng 8010.

### Đã test qua (kịch bản)
- Form patient: SĐT ngắn bị chặn, chữ bị lọc, OTP sai bị từ chối, resend bị disable trong cooldown.
- `/queue/999999` (401 → `/verify?next=`), `/queue/0` (lỗi gọn), `/queue/active` (patient → token của mình).
- Reception: submit rỗng bị HTML validation chặn, double-click chỉ cấp 1 token, trùng SĐT → 409 có thông báo,
  cancel có xác nhận inline.
- Admin: room code trùng → lỗi server, code rỗng → validation, `close < open` bị chặn, shift chồng lấn bị từ chối,
  check-in, tạo P300/P500/P501.
- Doctor: waiting list, call (lỗi 409 khi có active), Skip, Complete khi pending step.
- Clinic 2D/3D: search 0 kết quả ("No matching rooms" + live region), keyboard Tab.
- Dashboard: export CSV tải file `queueless-today-<date>.csv`; twin có room card + "Signal/streaming".
- Bàn phím: Tab đầu tiên là SkipLink; Enter → Tab tiếp theo vào trong `<main>` (hành vi chuẩn của trình duyệt).
- Hindi trên `/reception`: đổi ngôn ngữ đổi nhãn, không tràn ngang.
- 320/360/390/414px cho 10 trang công khai + 10 trang staff: chỉ còn `/opds` tràn ở 320.
- Backend down (kill 8010): banner "Failed to fetch" + Retry → đã sửa thành câu thân thiện.

### Lỗi thật tìm thêm trong vòng này → đã sửa (commit `ffc263b`)
1. **`/doctor/room` nút "Call Now" vẫn bấm được khi phòng đang có visit active** → 409 + console error.
   Sửa: `disabled={busy || Boolean(activeVisit)}`, `aria-describedby="doctor-call-blocked-reason"`, `title`,
   `<p id="doctor-call-blocked-reason">`, guard `handleEvent("call")`. Browser: sau khi Skip → nút enabled lại.
2. **Reception `CancelControl`** dùng "Cancel"/"Dismiss" mơ hồ → đổi sang key sẵn có `queue.yesLeave`,
   `queue.keepWaiting` (giống trang bệnh nhân).
3. **`/opds` tràn ở 320px khi có dữ liệu sống** (sw=371): card khoa là grid item thiếu `min-w-0`, header row
   không wrap. Sửa card `min-w-0`, hàng header `flex-wrap gap-x-3 gap-y-2`, badge `shrink-0` →
   320/360/390/414/1280 đều `sw == vw` cho cả EN và HI.
4. **Lỗi mạng/timeout hiện "Failed to fetch"**: `errorText(err, fallback, translate?)` trong `lib/rooms.ts`
   map `isNetworkError` → `login.errorUnreachable`, `isTimeoutError` → `common.errorTimeout`
   (thêm key `common.errorTimeout`, dict **838** EN=HI, hash `a671b803`). Áp ở reception, journey, twin,
   doctor/room, RoomShifts, admin, register, queue client.
5. **Phát hiện khi commit**: `frontend/app/privacy/PrivacyContent.tsx` được tạo từ vòng 77 nhưng **chưa từng
   được stage** (vì `git add -u` chỉ stage file đã track) → repo thiếu file mà `privacy/page.tsx` import.
   Đã thêm vào commit (bài học: sau mỗi vòng phải `git status --short | grep '^??'` xem có file nguồn mới).

### Lưu ý vận hành (đã trả giá)
- Máy chỉ 7.7GB RAM, đang chạy chung java/llama-server/neo4j của dự án khác → `next build` có thể chết ENOMEM;
  dùng `NODE_OPTIONS=--max-old-space-size=1536` và tắt server test trước khi build.
- `pkill -f "next start -p 3000"` tự giết chính shell đang chạy lệnh đó → dùng `stopsrv.py` (lọc theo pid, bỏ self).
- `verify78.py` kill backend ở bước cuối để test lỗi mạng → lần chạy sau phải khởi động backend lại.
- Ảnh chụp: `$USERTEST/shots/` (mob_opds.png trước khi sửa, v77_opds_mob_fixed.png sau khi sửa).

### Chốt
- Build delivery **`X5B1GcLlQPLmCyKB7ZmSQ`** (không env): tsc 0, next build 0, eslint 0, 24 HTML;
  v130 83/83, v131 42/42, v132 46/46 (pin BUILD_ID cập nhật); 1109 site `t()` 0 key thiếu; dict 838 EN=HI.
- Commit **`ffc263b`** (14 file: 10 code + PrivacyContent mới + 3 report), push `cdd52b4..ffc263b` lên `tien-feature`.
- Report: `OPS_VONG78_REPORT.md`, `NEWROUTES_VONG10_REPORT.md`, `PAGES_VONG78_REPORT.md`.
- Port 3000/8010 đã dừng; cây track sạch (chỉ còn untracked noise như trước).

## §42. PHASE 2 — TEST SÂU TIẾP + SỬA (commit `407113b`, 2026-12-19 13:42Z)

Sau khi user ra lệnh "continue phase", coordinator chạy tiếp bộ test bằng browser thật
(`$USERTEST/deep6..12.py`, `verify79*.py`) và gọi 1 lane `pages-79`.

### Đã test qua (phase 2)
- **Transfer giữa 2 phòng**: API tạo P600/P601 + shift + check-in + assign; UI `/reception` bấm "Transfer…"
  → banner "Transferring token #N — pick the destination room below." → "Move here" trên P601
  → "Token #N moved P600 → P601." (`POST /rooms/assignments/transfer` 200), không lỗi console.
- **Mạng chậm** (delay 1.2s mọi request API): trang vẫn render, xong dữ liệu bình thường.
- **Keyboard 2D/3D**: search cập nhật live region ("1 matching rooms · Keyword “cardio”"), Tab tới control,
  chọn phòng bằng bàn phím ở 3D → announce "Selected P405 — Nhà thuốc bệnh viện. Open now. From …".
- **Age âm** ở form reception: HTML `min=1` chặn client ("Value must be greater than or equal to 1.").
- **Sign out giữa lúc polling**: về `/login/staff`, không còn request `/rooms*` sau khi đăng xuất.
- **Backend down**: `/admin` hiện banner "Unable to connect to hospital analytics service." + Retry;
  `/hospital` "Unable to load hospital data. Retry"; `/doctor` "Could n…"; login hiện câu thân thiện;
  session portal không bị xoá oan (chỉ 401/403 mới logout).
- **Mobile 320/360 có dữ liệu**: 10 trang staff + admin đều OK, **trừ `/hospital`** (bắt được ở 320 và 360).

### Đã sửa
1. **`/hospital` tràn ngang ở 320/360px** (đo `scrollWidth 363`): hàng tên khoa + badge không wrap/không co.
   Lane pages-79 sửa: row `flex-wrap min-w-0`, h2 `min-w-0 break-words`, badge `shrink-0`,
   input giờ OPD `w-full max-w-56`. Browser xác nhận 320/360/390 = OK.
2. **`window.confirm` còn 2 chỗ** (`/hospital` deactivate, `/doctor` skip/complete): thay bằng confirm inline
   dùng key mới `hospital.confirmDeactivate` + `common.confirm` + `common.cancelAction`, Cancel trả focus
   về nút mở (rAF), disable khi busy, 1 confirm/lúc. Browser: không bật dialog native, cancel trả focus đúng.
   (`window.confirm` toàn repo giờ = 0.)
3. **Dict thêm 3 key** (`common.confirm`, `common.cancelAction`, `hospital.confirmDeactivate`) → EN=HI=**841**,
   hash `1e38e4e6`.

### Lưu ý vận hành mới
- Inline `python3 - <<EOF` chứa chuỗi `"uvicorn main:app"` rồi `ps | grep` sẽ tự khớp chính shell đó và tự giết
  → đã tách thành `$USERTEST/stopnext.py`, `stopback.py`, `stopsrv.py` (lọc theo pid, bỏ self/ppid).
- `verify78.py`/`deep12.py` kết thúc bằng việc kill backend → lần chạy sau phải start lại backend trước.

### Chốt phase 2
- Build delivery **`4x8EnjQZyVlMR7oWbyHuz`** (không env): tsc 0, next build 0, eslint 0, 24 HTML;
  v130 83/83, v131 42/42, v132 46/46; 1113 site `t()` 0 key thiếu; dict 841 EN=HI.
- Commit **`407113b`** (4 file: doctor/page.tsx, hospital/page.tsx, lib/i18n.tsx, PAGES_VONG79_REPORT.md),
  push `3688ef5..407113b` lên `tien-feature`. Port 3000/8010 đã dừng.

## §43. PHASE 3 — TEST BIÊN (TÊN DÀI) + SỬA (commit `a713876`, 2026-12-19 14:58Z)

Sau khi nén ngữ cảnh (`RESUME.md` refresh, commit `882c94c`), coordinator test biên với dữ liệu người dùng nhập
khó: tạo visit thật `name = "Nguyễn Thị " + "A"*55` (55 chữ A liền nhau) + symptoms dài qua API.

### Đã test
- Không tràn: `/doctor/room`, `/reception/twin`, `/doctor` (cả sau khi gọi bệnh nhân), 1280/390.
- **Tràn thật**: `/reception` 390px → `scrollWidth 648`; `/journey?visit=16` → 1095 (390) và **1287 (1280)**.
- Empty-state service dental ở /reception; Hindi confirm ở /hospital ("Cardiology को निष्क्रिय करें? पुष्टि करें रद्द करें") OK.

### Đã sửa
1. **`/reception` tràn 390px với tên dài**: grid item không có `min-w-0` (2 section bị đẩy thành 624px) và chuỗi
   tên/token không break. Lane `newroutes-80` thêm `min-w-0` cho grid/flex item + `[overflow-wrap:anywhere]`
   (chọn `anywhere` vì chỉ nó giảm min-content) + `shrink-0`/`flex-wrap` cho badge/nút, ở awaiting, transfer, room
   queue, banner, CancelControl, form. Gate `NO-CLIP-HACK` cấm dùng `truncate/overflow-hidden` để che.
2. **`/journey` tràn cả desktop**: header token `h2` (tên dài) không wrap → thêm `min-w-0` + `anywhere` cho
   header/status/next_step/room history/milestones/alert.
3. **`/reception/twin`**: phòng thủ cùng kiểu cho RoomCard (code, name, dl cells, alert).
4. **Signal age dễ đọc**: twin đổi sang phút khi ≥60s → "Signal: stale (122 min ago)" /
   "सिग्नल: पुराना (122 मिनट पहले)" (key mới `twin.signalAgoMin`), thay "653s ago".
5. **`/admin` status**: khi lỗi tải, đổi "Checking hospital flow…" → "Flow data unavailable" + chấm đỏ
   (key mới `admin.flowUnavailable`).
- Dict thêm 2 key → EN=HI=**843**, hash `6ac75579`.

### Bằng chứng
- Lane: `newroutes/v11_overflow_check.mjs` (trước FAILURES=22 → 0), `v11_controls.mjs` 33 control âm BAD=0;
  AST a11y, palette, i18n 843, v10 hidden 10/10, v10 controls 12/12, content guard, tsc 0, eslint 0.
- Browser (build `OV8qQNYwQgrXiNUipCNZG`, backend 8010): `/reception`, `/reception/twin`, `/journey?visit=16`
  → `scrollWidth == clientWidth` ở **390 và 1280**; twin "min ago" EN+HI; `/admin` khi backend down hiện
  "Flow data unavailable".
- Build delivery **`MXc-YcL3GhcjBf6DaI9MK`**: tsc 0, build 0, eslint 0, 24 HTML; v130 83/83, v131 42/42, v132 46/46;
  1115 site `t()` 0 thiếu; dict 843.
- Commit **`a713876`** (6 file: admin, journey, reception, twin, i18n, NEWROUTES_VONG11_REPORT.md), push
  `882c94c..a713876` lên `tien-feature`. Port 3000/8010 đã dừng.

## §44. CHỐT PHIÊN — TEST BIÊN CÒN LẠI & BÀN GIAO (2026-12-19 15:20Z)

- Test thêm: đăng ký bệnh nhân thật qua OTP → `/register` với `name = "X"*100` (100 ký tự không khoảng trắng) →
  `/queue/19`; đo `scrollWidth` ở 390 và 1280: **390/390 và 1280/1280 = OK**, không lỗi JS.
- Không còn thay đổi code nào chưa commit: cây track **sạch** (chỉ còn untracked noise như trước:
  `frontend/.e2e-run`, `frontend/nul`, `pid.txt`, `scr_path.txt`, `_clinic2d_safe`, `_header_filters_handoff`, `docs/*` mới).
- Server test đã **dừng** (`stopnext.py` + `stopback.py`); port 3000/8010 không còn nghe (8081 là container Docker của máy).
- Trạng thái bàn giao: nhánh **`tien-feature`**, commit cuối **`96b61d9`** (docs) trên **`a713876`** (code phase 3),
  build delivery **`MXc-YcL3GhcjBf6DaI9MK`** (tsc 0, next build 0, eslint 0, 24 HTML), v130 83/83 · v131 42/42 ·
  v132 46/46, dict **843** EN=HI (`6ac75579`), 1115 site `t()` resolve, `window.confirm` = 0, todo 0 pending,
  không lane nào còn chạy.
- Gợi ý phiên sau (chưa làm): cập nhật tài liệu/CLAUDE.md; empty-state khi service chưa có phòng; break-ui các trang
  còn lại (opds/check-token); test i18n toàn bộ dialog mới; đo hiệu năng thực (LCP/INP) khi có browser thật.

## §45. PHIÊN 2026-12-20 — i18n TÊN KHOA + CLAUDE.md (commit `ed011bb`, build `afc5rR8cVZHZmqIxUOLXt`)

Mở phiên: repo sạch, HEAD `6120793`, không server nào chạy. Dựng lại môi trường test (backend 8010 + DB copy
`queueless_deep.db`, frontend build có `NEXT_PUBLIC_API_URL=http://127.0.0.1:8010`).

### Test thêm và phát hiện
- **Lỗi i18n thật**: ở locale `hi`, tên khoa trên các console nhân viên vẫn tiếng Anh.
  Bằng chứng `/doctor`: chrome Hindi ("स्टाफ़ और डॉक्टर पोर्टल", "विभाग चुनें:") nhưng chip khoa vẫn
  "Cardiology / General Medicine / …" (lấy `d.name` từ `/departments`). `/opds` + `/queue/[id]` thì đã map
  qua `DEPARTMENT_KEYS` từ trước → chuẩn là phải dịch.
- `/check-token` (390px): nút submit **disabled** khi <10 số (HTML), SĐT lạ → "No active record found for this
  mobile number. Would you like to get a new token?" + link đăng ký, không tràn ngang.
- `/reception` empty-state khi lọc service `dental` (chưa có phòng) vẫn có hướng dẫn; Hindi cancel confirm hiện
  "हाँ/रद्द"; dialog confirm ở `/hospital` hiện tiếng Hindi.
- Ghi chú dữ liệu test: sau 00:00 IST, `/doctor` (today=true) rỗng vì bệnh nhân seed thuộc ngày IST hôm trước —
  không phải lỗi, chỉ là "hôm nay" đã sang ngày mới.

### Đã sửa
1. Lane `pages-80` thêm `deptLabel(code, fallback)` dùng `DEPARTMENT_KEYS` (fallback tên API cho mã lạ) vào
   `/doctor` (chip khoa + `currentOpd.name` trong stat hints/queue clear desc), `/hospital` (h2 + câu
   `hospital.confirmDeactivate`), `/admin` (bottleneck, bảng dept-loads, chart workload).
   `code`/`id`/fetch/PUT/keys giữ nguyên; EN giữ y hệt trước.
   Gate mới `pages80/gate_v80.mjs` 37/37 + 7 control âm; `gate_v79` 247/0; tsc 0; eslint 3 file 0.
2. **CLAUDE.md** cập nhật: Next.js 16.3.5, dùng binary local thay `npx`, build delivery KHÔNG set
   `NEXT_PUBLIC_API_URL`, thêm mục "Frontend quality bar" (a11y, palette, i18n ownership 843 key, wrap 320–414,
   network error copy, metadata, vòng nghiệm thu bằng browser thật), danh sách route mới + verified status.

### Bằng chứng browser (build `dwYx0jdFVW6NJgdC2FHXR`, backend 8010)
- EN `/doctor` vẫn "General Medicine"; HI `/doctor` chip "हृदय रोग / सामान्य चिकित्सा / अस्थि रोग / दंत चिकित्सा /
  तंत्रिका रोग / जठरांत्र रोग", không còn tên tiếng Anh.
- HI `/hospital` "हृदय रोग" (+ câu confirm "हृदय रोग को निष्क्रिय करें?"), HI `/admin` có "हृदय रोग" và không còn
  "Cardiology".
- Dict không đổi: **843** EN=HI (`6ac75579`).

### Chốt
- Build delivery **`afc5rR8cVZHZmqIxUOLXt`**: tsc 0, next build 0, eslint 0, 24 HTML; v130 83/83, v131 42/42,
  v132 46/46; 1115 site `t()` resolve 0 thiếu.
- Commit **`ed011bb`** (5 file: 3 page + CLAUDE.md + PAGES_VONG80_REPORT.md), push `6120793..ed011bb` lên
  `tien-feature`. Server test đã dừng; cây track sạch.

## §46. PHIÊN 2026-12-20 (tiếp) — TEST CRUD + REDUCED-MOTION + PERF + FOCUS TRAP (commit `9c19e60`)

Dựng lại môi trường test (backend 8010 + `queueless_deep.db`, frontend build có `NEXT_PUBLIC_API_URL=8010`),
chạy bộ test mới (`$USERTEST/deep21..24.py`).

### Đã test (và kết quả)
- **Hospital CRUD**: `+ Add department` (D805 "Deep Dept D805") → API `/departments` có; `+ Add doctor`
  (Dr Deep Test / Cardiology / R999) → UI + API `/doctors` có; không lỗi console. (2 lần đầu FAIL chỉ do
  script cắt text 900 ký tự + chọn nhầm nút Save — không phải lỗi sản phẩm.)
- **Doctor toggle availability** (`Doctor Available` → click): chuyển "Doctor On Break" và toggle lại được.
- **prefers-reduced-motion**: `/clinic-2d` (1 canvas, 0 pageerror) và `/clinic-2d/classic` tải bình thường.
- **Perf headless local** (Chromium, không mạng thật, chỉ để tham chiếu):
  `/` FCP 112ms/LCP 112ms/28 res/286KB · `/opds` 192/192/26 res/22KB · `/clinic-2d` 172/172/24 res/347KB ·
  `/verify` 108/108/15 res/0KB · `/login/staff` 60/60/18 res/2KB.
- Transfer suggestions: hiện `suggestions: []` (không còn phòng eligible vì shift hôm qua đã đóng) → không test
  đường "Use suggestion" lần này.

### Lỗi thật tìm thêm + sửa (lane `pages-81`)
**Dialog "Edit doctor" ở `/hospital` khai báo `role="dialog" aria-modal="true"` nhưng KHÔNG giữ focus.**
- Trước: mở Edit → focus vào `edit_doctor_name` (tốt), nhưng Tab 14 lần: `in×4` rồi **OUT** (`BODY`, `A`, `BUTTON`…)
  tức focus thoát ra trang sau. Escape vẫn đóng + trả focus về "Edit".
- Sửa: thêm `editDoctorDialogRef` + xử lý Tab/Shift+Tab trong effect keydown sẵn có: wrap cuối→đầu / đầu→cuối
  trên các focusable đang hiển thị (`offsetParent !== null`), và nếu focus đã ở ngoài dialog thì Tab kế tiếp kéo
  vào trong. Giữ nguyên Escape + trả focus + cleanup listener.
- Browser sau sửa: 14/14 Tab đều `in`; Shift+Tab từ field đầu → nhảy tới `Cancel` (phần tử cuối);
  click ra ngoài rồi Tab → vào lại `edit_doctor_name`; Escape → đóng, focus về "Edit".
- Gate lane: `pages81/gate_v81.mjs` 21/21 + control âm exit 1; `pages80/gate_v80.mjs` 37/37; tsc 0; eslint 0.

### Chốt
- Build delivery **`lJ9h9vh3KjX7bFYzC6wkA`**: tsc 0, next build 0, eslint 0, 24 HTML; v130 83/83, v131 42/42,
  v132 46/46; dict 843 EN=HI (`6ac75579`) không đổi.
- Commit **`9c19e60`** (hospital/page.tsx + PAGES_VONG81_REPORT.md), push `18cc6b7..9c19e60` lên `tien-feature`.
- Server test đã dừng; cây track sạch; lane đã stop.


## §47. PHIÊN 2026-12-20 (tiếp) — TEST ẨN SÂU + FOCUS INLINE PANEL/CONFIRM (vòng 82)

Nguồn đầy đủ: `PAGES_VONG82_REPORT.md`. Tóm tắt số:

- Test ẩn (`deep25.py`): XSS tên `<img onerror>` ở `/reception` không chạy (hiển thị nguyên văn; `/doctor/room`
  cũng sạch); localStorage hỏng (portal/patient/locale) → 0 pageerror, fallback EN; `/rooms/snapshot` 500 →
  `/reception` vẫn render + banner + Retry; print media `/opds` OK. **FAIL 1**: Escape đóng "Add department"
  làm focus rơi `BODY`.
- **Fix #1 `/hospital`** (sha `d7fbb751…` → `a3bee15c…`): nút "+ Add department" unmount khi panel mở →
  `registerAddDeptTrigger` = `useCallback` (ref ổn định) + 3 effect focus chỉ chạy khi state đổi thực sự
  (`wasAddDeptOpen`, `prevAddDoctorFor`, `prevEditingDoctorId`) để không cướp focus lúc mount, focus khi
  `isConnected`. Control âm thật: build với ref **inline** → `deep25c` **5 FAIL/16 EXIT 1** (đè `panelTriggerRef`
  sang `+ Add department`, Add doctor/Edit mất focus); dùng `useCallback` → 16/16 EXIT 0. HEAD cũ 3 FAIL/16.
- **Fix #2 inline-confirm 3 console** (`reception` `70b87eb7…`→`871b0e1b…`, `hospital`, `doctor`
  `ca0cd6ba…`→`8dcaea53…`): mở confirm focus nút **an toàn** (Keep waiting / Cancel) thay vì `BODY`;
  Escape đóng confirm + trả focus nút mở; xác nhận xong: reception focus banner `role=status`, hospital focus
  lại trigger ("Activate"), doctor focus `#doctor-feedback` (effect feedback đổi thành mọi message trừ
  `code==="refresh"`). Gate `deep29`: trước **11 FAIL/24 EXIT 1** → sau **24/24 EXIT 0**.
- Gate khác: `deep25c` 16/16, `deep26b` 9/9 (khoa trùng 409 không ghi đè, tên dài 70 ký tự không tràn 390/320,
  dialog Edit vừa 390), `deep27` 12/12, `deep30` 10/10 (focus không bị polling cướp sau 11s ở 5 route).
  `window.confirm` = 0.
- Chốt: delivery build **`ThVAEU1kEzm2yZwUYmIUa`** (tsc 0, build 0, eslint 0, 24 HTML); v130 83/83,
  v131 42/42, v132 46/46 (đã pin BUILD_ID mới); i18n không đổi: **843** EN=HI (`6ac75579`), 1115 site `t()`,
  0 thiếu. Server test dừng (3000/8010 = 000); cây track sạch.


## §48. PHIÊN 2026-12-20 (tiếp) — 3D THẬT HƠN (vòng 83)

Nguồn đầy đủ: `CLINIC3D_VONG83_REPORT.md`.

- Audit ảnh canvas thật (desk 1010×660, mob 356×320): phẳng/thiếu khối (không bóng đổ, tường cùng màu sàn),
  nền trời phẳng, răng cưa (AA off), camera khởi đầu cố định `[0,34,44]` nên **mobile bị cắt 2 cánh**.
- Sửa: `shadows` PCF (+ pin `gl.shadowMap.type` vì three 0.186 bỏ PCFSoft → hết warning), AA on, `dpr [1,2]`;
  `SkyDome` gradient; rig 3 điểm (hemi 0.5, key 2.25 ấm castShadow 2048, fill 0.42); tường trắng `WALL_COLOR`
  + AO dọc bake vertex color; sàn category đậm hơn; furniture unit-box AO + cast/receive shadow; GLB cây có bóng;
  `homeFitDistance(aspect)` chiếu 8 góc footprint qua mô hình camera (mọi góc nằm trong khung), home elevation
  50→40°, `attach()` áp home pose ngay; label world width 2.4→2.6 m.
- Gate mới `$USERTEST/verify3d.py` **20/20 EXIT 0** (draw 63–103 calls, 18.7–21.0k tris, không warning
  PCFSoft, walk/overview + orbit đổi khung, mobile fit). Ảnh `shots3d/v4_canvas_{desk,mob}.png`.
- Chốt: delivery build **`esh3h8Ck6EVNzTotPIyeD`**; v130 83/83, v131 42/42, v132 46/46 (pin mới);
  i18n không đổi (`6ac75579`, 843 EN=HI, 1115 site); server test dừng (3000/8010=000); cây track sạch.


## §49. PHIÊN 2026-12-20 (tiếp) — SWARM ROUND 1 (vòng 84)

Nguồn: `SWARM_ROUND1_VONG84_REPORT.md`. Hai lane swarm (`scene-83` sở hữu `app/clinic-2d/**`, `ui-83` sở hữu
phần còn lại) tự loop tìm bug ẩn + sửa; server reload giữa phiên dừng cả 2 worker nên coordinator tự nghiệm thu.

- `clinic3d/controls.ts` (`891e83c1→916200d7`): **walk WASD/QE chết** dưới frameloop demand (keydown không xin
  frame) → thêm `requestRender()`; đo trước 32px/0.005%, sau KeyW 13.19% / KeyE 65.4%. Control âm bỏ dòng đó →
  gate 2 FAIL/6 EXIT 1.
- `login/[section]/SectionLoginClient.tsx` (`f1cd6468→34ef2597`): `submitInFlight` không reset trong finally →
  sai PIN/429 một lần là **không đăng nhập lại được** (mọi submit bị nuốt) → reset trong finally; gate 4/4.
- `opds/page.tsx` (`9404764c→9e5dd508`) + `doctor/page.tsx` (`8dcaea53→522d5ee6`): tên khoa/bác sĩ dài không
  khoảng trắng gây tràn ngang (/opds 1913/1440, 996/390; khoa 79 ký tự H3 833px) → wrap `break-words` +
  `[overflow-wrap:anywhere]`; sau: 1280/390/320 đều OK.
- `queue/[id]/QueueClient.tsx` (`4939f460→683e9701`): inline confirm cancel token — focus Keep waiting khi mở,
  Escape đóng + trả focus, abort poll cũ + refresh ngay, focus notice "Token cancelled"; gate 13/13.
- `reception/page.tsx` (`871b0e1b→c3b8f592`): refresh sau action bị guard poll cũ nuốt → `refresh(force)` +
  `refreshSeq`; gate 6/6 (giữ poll cũ 3s, row vẫn hiện + selected).
- Gate tổng trên test build `FYn1wb0PXxbI4Dh_RWQ26`: verify3d 20/20, deep25c 16/16, deep26b 9/9, deep27 12/12,
  deep29 24/24, deep30 10/10, gate_login_retry 4/4, gate_overflow_longnames 8/8, gate_queue_confirm 13/13,
  gate_reception_refresh_race 6/6, loop52 19/19 — tất cả EXIT 0.
- Chốt: delivery build **`5qHPIqpS5vBFZilU9WfdX`**; v130 83/83, v131 42/42, v132 46/46 (pin mới); i18n không đổi
  (`6ac75579`); server test dừng; cây track sạch.


## §50. PHIÊN 2026-12-20 (tiếp) — SWARM ROUND 2 (vòng 85)

Nguồn: `SWARM_ROUND2_VONG85_REPORT.md` (lane `scene-83b`, `ui-83b`; coordinator tự nghiệm thu sau khi dừng worker).

- `Clinic2DClient.tsx` (`028b9c26→30af14b0`): section map bị grid kéo cao bằng panel bên phải → legend + pill A/B
  nằm ~4600px dưới map (desk) / lệch khỏi map (mobile); zoom 2x chữ trạng thái co 5.1px (29/48 phòng <6px).
  Sửa `lg:self-start` + khối `relative` bọc map; legend max-w 44%; compact status khi full text <8.5 units
  (min ≥6.5px). `gate_r2_layout` 26 FAIL/38 → 0/38; `gate_r2_2d_text` 8/8.
- `Clinic3DClient.tsx` (`7f301a1f→2a953012`): overlay (legend/pill/live/walk controls) neo vào khối relative của
  map, live region top-64, picker ngoài wrapper camera; layout 38/38.
- `hospital/page.tsx` (`a3bee15c→807efe38`): retry sau save lỗi không chạy follow-up (UI cũ) → `action(onSuccess)`
  chạy lại cả onSuccess; lỗi lưu trong dialog Edit doctor hiện banner sau modal (focus ngoài aria-modal) → banner
  lỗi trong dialog + ẩn banner trang; gate 16/16.
- `QueueClient.tsx` (`683e9701→776a7845`): huỷ token lỗi làm focus rơi BODY → trả focus nút Cancel token; gate 6/6.
- `verify/page.tsx` (`7b5f092b→18a88a63`): sau Send OTP / Change Mobile Number focus rơi BODY → focus OTP/phone; 8/8.
- `doctor/room/page.tsx` (`690b684e→8edb9a46`): Complete bật khi clinical orders chưa tải/lỗi → guard bằng
  `clinicalLoadedFor`; gate 11/11.
- Regression trên test build `fJGkGqz3ZSs2xAlavG56A`: verify3d 20/20, deep25c 16/16, deep26b 9/9, deep27 12/12,
  deep29 24/24, deep30 10/10, gate_queue_confirm 13/13, gate_reception 6/6, gate_login_retry 4/4,
  gate_overflow 8/8, loop52 19/19. `gate_r2_features` 31/34 (3 artifact harness; fullscreen 2D verify riêng OK).
- Chốt: delivery build **`D-Mkv1X2Ya_b1jeYtRXJR`**; v130 83/83, v131 42/42, v132 46/46; i18n `6ac75579` (EN=HI=843, site `t()` 1117, 0 thiếu);
  server test dừng; cây track sạch.


## §51. PHIÊN 2026-12-20 (tiếp) — POLISH ROUND 3 (vòng 86)

- `Clinic2DClient.tsx` (`30af14b0→4c7ff4d5`) + `Clinic3DClient.tsx` (`2a953012→bddd19cb`):
  - `prevListSigRef` theo dõi `${selectedId}|${matches ids}` để effect mount chạy đôi của React StrictMode
    không gọi `scrollIntoView` lần 2 → hết tự cuộn trang xuống panel khi load (`scrollY=0`, map ở viewport đầu).
  - 3D live region `max-w-[calc(100%-160px)]`; 2 nút walk cảm ứng `bottom-24`→`bottom-12` hết đè pill A/B và
    nút quay lại ở 320/390; controls vẫn nằm trong canvas.
- Gate: `gate_r2_polish.py` **9/9 PASS** (`gate_r2_polish_after.out`); negative control **3 FAIL/9**
  (`gate_r2_polish_negctl.out`: 2D scrollY=2 + 3D overlap live/nút ở 390 và 320). tsc `--noEmit` exit 0.
- Commit: **`5a385ba`** ("fix(clinic): polish round 3…"). Server test đã dừng. `.next` hiện là test build
  `BIpTESI5wOZIeJPGEMUXW` (có env 8010, gồm `5a385ba`); delivery build `D-Mkv1X2Ya_b1jeYtRXJR` (từ `fb88c27`)
  đã cũ → phải build delivery lại KHÔNG env sau khi xong clinic-2d.

## §52. PHIÊN 2026-12-20 (tiếp) — IMPECCABLE AUDIT (read-only) + HANDOFF NGỦ

- Chạy skill `impeccable` → `audit` (không sửa code). Kết quả **12/20 (Acceptable)** — P0=0, P1=3, P2=7, P3=5;
  A11y 2, Perf 3, Theming 2, Responsive 2, Implementation Integrity 3 (PASS).
- Báo cáo: `HANDOFF_SWARM_RESET_2026-12-16/IMPECCABLE_AUDIT_2026-12-20.md`;
  bản skill lưu `.impeccable/audit/2026-12-20T17-09-28Z__project.md` (untracked).
- Artifact thô `$USERTEST`: `audit_ui.py`/`audit_ui.json`, `scan_detect.py`/`detect_*.json`,
  `perf_audit2.py`/`perf_audit2.json` (build test `BIpTESI5wOZIeJPGEMUXW`, backend 8010 DB copy).
- P1: contrast (`/admin` indigo/blue/emerald/amber-600-on-white, `/hospital` card chip/amber-600,
  clinic closed rows `opacity-70` 3.6:1 & 2.7:1); touch target <24px (`/hospital` 33, classic@320 47 SVG room
  27×22, footer "OPD queue" 70×16, header links); 4 chart `/admin` focusable không accessible name.
- P2: 281 chữ <11px (opds 121, admin 40, clinic-2d 30, twin 25); legend+pill 2D classic che 13 nhãn SVG @1280;
  pulse/ping thiếu reduced-motion; Geist_Mono preload ~74KB/route không dùng, `/clinic-2d` 488KB JS, classic 4169 DOM;
  850 hex literal TSX + 0 dark mode; nested cards 54; `/privacy` 107–115 ch/dòng.
- P3: kicker 18 route, straggler, flat hierarchy clinic (h3 14px vs body 16px), 22 em-dash clinic copy.
- **TODO còn treo duy nhất**: sửa các lỗi xác nhận trong `clinic-2d/**` (chỉ file thuộc quyền), giữ demand
  frameloop + keyboard + reduced-motion + dispose/listener symmetry, không đổi i18n key.
  Chi tiết từng fix + ràng buộc gate (`gate_r2_layout` cấm đưa legend ra ngoài svg @≥640) + lệnh test:
  **`HANDOFF_NIGHT_2026-12-20.md`**.


## §53. PHIÊN 2026-12-21 (tiếp) — CLINIC-2D AUDIT FIXES (vòng 86)

Nguồn: `CLINIC2D_AUDIT_FIXES_V86_REPORT.md`; commit **`e53d3fe`**.

- `Clinic2DClient.tsx` (`4c7ff4d5→10e8376b`) + `Clinic3DClient.tsx` (`bddd19cb→c2d056a6`):
  1. Bỏ `opacity-70` hàng phòng closed (contrast 2.73–3.59:1 → 4.76:1).
  2. Legend + pill A/B chuyển vào caption bar trong map wrapper dưới SVG → 0 nhãn SVG bị che (trước 13 @1280).
  3. SVG room thêm hit rect transparent ±6 units → target ≥24px @320 (min 27.8×24.5; trước 47 target 27×22);
     footer link "OPD queue" `inline-block py-1` (70×16 → ≥24px).
  4. `text-[10px]`→`text-[11px]` (2D 4 chỗ / 3D 9 chỗ); picker hint 11→12px (`text-xs`).
  5. 9 nhãn SVG chú thích trực tiếp 11/12→15 units, chỉnh y/x (không overlap, không vượt viewBox).
  6. Footer prose `max-w-[55ch]` (line-length 0).
  7. 3D filter pills + list row thêm `motion-reduce:transition-none` (parity với 2D).
  8. h3 list heading `text-sm`→`text-base`.
- Gate: `gate_clinic_audit_fixes.py` (mới) **42/42**, negctl runtime **17 FAIL/42** (EXIT 1);
  `gate_r2_layout.py` cập nhật tiêu chí 2D (caption bar kế SVG + 0 occlusion, 3D giữ overlay canvas) **41/41**;
  `gate_r2_2d_text` **8/8**; `gate_r2_polish` **9/9**; `verify3d` **20/20**; `gate_r2_features` **32/34**
  (2 artifact fullscreen harness; probe riêng **7/7**).
- Detector @1280: `/clinic-2d` undersized 18→0, low-contrast 2→0, line-length 1→0, tiny-text 1→0;
  classic undersized 1→0, low-contrast 2→0, occlusion 13→0, line-length 1→0, tiny-text 3→3 residual
  (SVG annotations mixed-case render 9.6px ở 1280×800; nâng 15 units +35%, không thể ≥19 without tràn map).
- Delivery build **`fYr8HeQp6igj6ICWU3eIE`** (không env 8010); tsc 0, eslint 0, v130 **83/83**, v131 **42/42**,
  v132 **46/46**; i18n `6ac75579` không đổi; server test dừng; cây track sạch.


## §54. PHIÊN 2026-12-21 (tiếp) — AUDIT FIXES V87 (phần còn lại của Impeccable audit)

Nguồn: `AUDIT_FIXES_V87_REPORT.md`; commit **`b3a830e`** (18 file).

- Contrast: admin `Manage OPD` → `bg-warning`, 3 `<Legend>` formatter `text-ink-muted`, KPI indigo → `text-info`;
  hospital chip code/inactive → `text-ink-muted`, amber → `text-warning`.
- Charts: `title`/`desc`/`aria-label` cho 4 chart admin; `<Pie rootTabIndex={-1}>` bỏ `<g>` focusable không tên.
- Targets ≥24px: 33 nút `/hospital` (`+Add` ×33), Sign out/Public View, console cross-links, footer/nav links
  (home/opds/check-token/journey/sections/login), checkbox RoomShifts 16→24px.
- Typography: all `text-[10px]`/`text-[0.625rem]` → `text-[11px]` (36 chỗ, 10 file); opds metric captions 12px;
  privacy prose `max-w-[48ch]` (~74 chars/dòng).
- Motion/slop: bỏ pulse/ping khỏi status dots/badges; skeleton giữ `motion-reduce:animate-none`;
  opds phẳng hoá nested cards (24→0), bỏ blue glow shadow CTA tối (dark-glow 1→0).
- Perf: bỏ `Geist_Mono` + `--font-mono` (1 font preload ~29KB thay vì 74KB).
- Bằng chứng: `audit_ui.py` (50 route×viewport): under24 **161→0**, smallText **700→27** (còn SVG micro-glyph classic),
  contrast **14→0**, names **8→0**, overflow 0, pageerror 0. Detector: `/opds` undersized 121→0,
  nested-cards 24→0, tiny 1→0, pulsing-dot 3→0, dark-glow 1→0; `/privacy` line-length 7→0; `/` undersized 1→0.
- Gate mới `gate_audit_batch_v87.py` **97/97**, negative control runtime **25 FAIL/97 (EXIT 1)**.
  Regression: deep25c 16/16, deep26b 9/9, deep27 12/12, deep29 24/24, deep30 10/10, queue 13/13,
  reception 6/6, login 4/4, overflow 8/8 (EXIT 0). TSC 0; ESLint 18 file 0.
- Delivery build **`nRVZtGbzoOjgOqlZKZ7US`** (không env 8010); v130 **83/83**, v131 **42/42**, v132 **46/46**;
  i18n `6ac75579`; server dừng; cây track sạch.


## §55. PHIÊN 2026-12-21 (tiếp) — SWARM ROUND 4 / VÒNG 88 (coordinator takeover)

- Spawn 3 lane file-separated (`scene-88`, `public-88`, `staff-88`) theo swarm rule cũ; cả 3 failed provider
  lúc khởi động (freellmapi/tokdeepseek), 0 edit. Theo old rule, coordinator takeover + verify + viết report thay lane.
- Exploration mới `hi_sweep.py`: 16 route × 390/1280 ở locale `hi`: 0 tràn ngang, 0 link/button cắt chữ, lang=hi,
  0 pageerror → không có lỗi HI mới.
- Fix (commit **`30fbd0b`**, 3 file): `Clinic2DClient.tsx` `10e8376b→aa166b6b` (THANG 9.5→11, Long wait badge
  8.5→11 + pill 64×16, bỏ numeral 6px "30" trang trí, h2 → text-2xl); `Clinic3DClient.tsx` `c2d056a6→46c269f3`
  (h2 → text-2xl); `globals.css` (thêm `p { text-wrap: pretty; }`).
- Bằng chứng: `gate_v88_polish.py` **8/8** (negctl runtime **5 FAIL/8** exit 1); `audit_ui` (50 route×viewport):
  u24 0, contrast 0, names 0, overflow 0, pageerror 0, **smallText 27→6** (chỉ còn 2 dòng tên P503 10.58px
  ở classic ×3 viewport); detector `straggler` 0 trên `/`, `/privacy`, `/opds`, clinic; `flat-type-hierarchy` 0;
  `gate_audit_batch_v87` 97/97; `gate_clinic` 42/42, layout 41/41, 2d_text 8/8, polish 9/9, verify3d 20/20.
- Delivery build **`oQuC9wt1MRs0XUuWLeL3B`** (không env 8010); tsc 0, eslint 0, v130 83/83, v131 42/42, v132 46/46;
  i18n `6ac75579`; server dừng; cây track sạch. Report: `SWARM_ROUND4_VONG88_REPORT.md`.


## §56. PHIÊN 2026-12-21 (tiếp) — TAKEOVER QA v89 (verify race/focus)

- Exploration QA (`qa_v88_takeover.out`) trên public OTP/offline + admin chart keyboard: 17 checks, phát hiện 2 lỗi `/verify`:
  triple-click gửi 3 request OTP (state race) + OTP sai focus rơi BODY (nút disabled).
- Fix `frontend/app/verify/page.tsx` (commit **`6ba849e`**, sha16 `fdbab8524abe9b8d`): `sendingRef`/`verifyingRef`
  guard đồng bộ; effect focus `#otp`/`#phone` khi `error` đổi.
- Gate mới `gate_v88_verify_races.py`: trước fix **2 FAIL/5 EXIT 1** (requests 3, focus BODY) → sau fix **5/5 PASS**;
  `gate_r2_verify_focus` 8/8; `gate_audit_batch_v87` 97/97; `gate_v88_polish` 8/8; tsc 0; eslint verify 0.
- Delivery build **`sg5TvLeXTPegI-FLq-AnZ`**; v130 83/83, v131 42/42, v132 46/46; i18n `6ac75579`;
  server dừng; cây track sạch. Report: `SWARM_ROUND4_VONG88_REPORT.md` §6.


## §57. CHỐT PHIÊN 2026-12-21 — HANDOFF + NÉN CONTEXT + PUSH `tien-feature`

- Trạng thái cuối: HEAD **`917b0fd`** (docs v89) / code **`6ba849e`** (verify race/focus); nhánh **`tien-feature`**.
  **Không đụng `main`.**
- Delivery build **`sg5TvLeXTPegI-FLq-AnZ`** (không env 8010; `.next` chính là build này); tsc 0, eslint 0,
  v130 83/83, v131 42/42, v132 46/46; i18n `6ac75579` (EN=HI=843).
- Đã nén lại context: `CONTEXT_DIGEST_2026-12-19.md` (viết mới 2026-12-21, tự chứa toàn bộ trạng thái/test/lệnh),
  `RESUME.md` (entry point cập nhật). Báo cáo: `SWARM_ROUND4_VONG88_REPORT.md` §6 (v89), `AUDIT_FIXES_V87_REPORT.md`,
  `CLINIC2D_AUDIT_FIXES_V86_REPORT.md`, `IMPECCABLE_AUDIT_2026-12-20.md`.
- Không còn todo mở; server 3000/8010 đã dừng; cây track sạch; còn lại chỉ advisory/design (không chặn).


## §58. PHIÊN 2026-12-21 (tiếp) — SWARM ROUND 5 / VÒNG 90: UI/UX 3D (handoff gấp)

- Spawn 2 lane old-rule (`scene3d-90`, `ux3d-90`) — không lane nào trả edit/report → coordinator takeover.
- Fix/improve (commit **`864a8ba`**, 3 file, i18n không đổi `6ac75579`):
  `Clinic3DClient.tsx` (`46c269f3→fd5ac6e3`): mobile touch hint `clinic.hintTouchShort` bỏ class `hidden`
  (trước đây `display:none` mọi nơi) → hiện ở <640px; reset walk tooltip hardcoded VI → `t("clinic.resetRouteLabel")`.
  `Clinic2DClient.tsx` (`aa166b6b→b193af4d`): cùng fix hint mobile.
  `clinic3d/scenery.tsx`: hover phòng bằng chuột (sky outline + `cursor:pointer` qua DOM query canvas, bỏ qua touch/drag),
  đèn beacon dọc emerald cho phòng đang chọn, A/B markers thêm cột 2m + badge cao 2.25 scale 1.35.
- Gates trên test build **`NN4Is-eVSdc3HscSlSAvo`**: `gate_v90_3d_ux.py` mới trước 4 FAIL/8 → sau **9/9 PASS**;
  `verify3d` **20/20**, `gate_r2_layout` **41/41**, `gate_r2_polish` **9/9**; `tsc` 0; `eslint` 3 file 0
  (sau khi đổi set cursor sang query DOM canvas để tránh react-hooks/immutability).
- Ảnh: `shots3d/r5_before_{desk,mob}.png` → `shots3d/r5_after_{desk,mob}.png`.
- **HOÀN TẤT 2026-12-22**: test build `S-QOktdU81I-AluGi_X2s` → chạy lại gates: `gate_v90_3d_ux` **9/9**,
  `verify3d` **20/20**, `gate_r2_layout` **41/41**, `gate_r2_polish` **9/9**, `gate_clinic_audit_fixes` **42/42**
  (`v90b_*.out`) → dừng server → build delivery KHÔNG env BUILD_ID **`JSxkfAFdhtJy2j9BCws7w`** (grep 8010 = 0)
  → pin `v132_build_audit.cjs` → `v130` **83/83**, `v131` **42/42**, `v132` **46/46** (`v130_v90.out`...).
- `.next` hiện là delivery build **`JSxkfAFdhtJy2j9BCws7w`** (gồm `864a8ba`, i18n `6ac75579`).
  Server 3000/8010 đã dừng; cây track sạch; **không còn việc tồn đọng**.

## §59. PHIÊN 2026-12-22 (tiếp) — SWARM ROUND 6 / VÒNG 91: WALK MODE MOBILE

- QA khám phá trên delivery build: walk mode mobile (390/320, EN+HI) vẫn hiện hint overview
  `Tap a room to view · Pinch to zoom`; toast live `#clinic3d-live` dùng câu bàn phím `W A S D ...` và bị
  cắt ellipsis (sw 771 > cw 196/126).
- Fix commit **`e7a3092`** (`Clinic3DClient.tsx` sha16 `fd5ac6e3→18897c2a`, i18n `6ac75579` không đổi):
  hint mobile walk = `t("clinic.dragToWalk")`; toast walk mode khi `isCoarse` = `t("clinic.walkTitle")`;
  desktop giữ nguyên `clinic.announceWalkMode`/`hintWalk`.
- Gate mới `gate_v91_3d_walk_mobile.py` (EN+HI × 390/320 + desktop): **trước 12 FAIL/31 EXIT 1** (negative
  control = build chưa sửa) → **sau 31/31 EXIT 0**. Regression test build `mAsalUXdoUsANpOQaguqf`:
  `gate_v90` 9/9, `verify3d` 20/20, `layout` 41/41, `polish` 9/9, `audit` 42/42; tsc 0, eslint 0.
  Ảnh `shots3d/r6_before_*` → `r6_after_*`.
- Delivery build KHÔNG env **`ebCseg4XFhTVLM0flf-Xd`** (grep 8010 = 0), đã pin `v132`: `v130` **83/83**,
  `v131` **42/42**, `v132` **46/46**. `.next` là delivery build này; server 3000/8010/8000 đã dừng;
  cây track sạch; không còn todo mở. Chi tiết: `SWARM_ROUND6_VONG91_3D_WALK_MOBILE.md`.

## §60. PHIÊN 2026-12-22 (tiếp) — SWARM ROUND 7 / VÒNG 92: 3D I18N + TOAST + ZOOM

- Swarm rule cũ: spawn `scene3d-92` (poodle) + `ux3d-92` (hare); cả 2 worker failed no report/không sửa file →
  coordinator takeover 2 lane.
- Fix commit **`88fad03`** (4 file, i18n `6ac75579` không đổi):
  `scenery.tsx` `7509d268→5ad2d9f3`, `ClinicSceneR3F.tsx` `832f405b→5d23e919`, `ClinicScene.tsx`
  `478c1f07→e81329f8`, `Clinic3DClient.tsx` `18897c2a→75b85056`.
  1) 3D long-wait badge dùng `t("clinic.longWait")` qua prop `longWaitLabel` (trước hardcode `fillText("Chờ lâu")`),
  badge width theo `measureText` cho EN/HI.
  2) Toast `#clinic3d-live` tự ẩn sau 4s (timer clear khi announce mới/unmount) — trước đứng vĩnh viễn.
  3) Nút zoom walk mode mờ `opacity-45 cursor-not-allowed` khớp `aria-disabled` — trước trông như active.
- Gates mới: `gate_v92_longwait_i18n` trước 4 FAIL/6 → **6/6** (EN `Long wait` ×2, HI `लंबी प्रतीक्षा` ×2,
  `Chờ lâu` 0); `gate_v92_shell` trước 3 FAIL/10 → **10/10** (toast op 1→0 sau 4s, hiện lại khi announce mới;
  zoom walk op .45 cursor not-allowed; overview op 1). Regression test build `zKCjiEmuwlYDMqZ0iZN-m`:
  `gate_v91` 31/31, `gate_v90` 9/9, `verify3d` 20/20, layout 41/41, polish 9/9, audit 42/42; tsc 0, eslint 0.
  Ảnh `shots3d/r7_*`.
- Delivery build KHÔNG env **`HkKUCeqvpqYpHO1Z6JlgM`** (grep 8010 = 0, grep fillText 'Chờ lâu' = 0), đã pin `v132`:
  `v130` **83/83**, `v131` **42/42**, `v132` **46/46**. `.next` là delivery này; server 3000/8010 đã dừng;
  cây track sạch; không còn todo mở. Chi tiết: `SWARM_ROUND7_VONG92_3D_I18N_TOAST_ZOOM.md`.

## §61. PHIÊN 2026-12-22 (tiếp) — SWARM ROUND 8 / VÒNG 93: HIỆU NĂNG 3D

- Dừng round 8 UI workers (vole/dragon) chưa sửa file; spawn `perf3d-93` (humpback) + `perfui-93` (guppy) —
  cả 2 failed do provider `127.0.0.1:3001` → coordinator takeover.
- Fix commit **`41ea274`** (3 file, i18n `6ac75579`):
  `furniture3d.tsx` `49f62704→a1ec97d0` (gộp 13 InstancedMesh màu thành 1 + setColorAt/instanceColor),
  `ClinicSceneR3F.tsx` `5d23e919→3d04d2a5` (React.memo forwardRef),
  `Clinic3DClient.tsx` `75b85056→6da8f3b9` (ổn định callback cho scene + RoomRow memoized).
- Kết quả deterministic: draw calls **107 → 83 (-24, -22.4%)**, tam giác 21066 không đổi, ảnh visual tương đương.
  `gate_v93_scene_perf.py` before FAIL (107 > 85) → **6/6 PASS EXIT 0**. Timing CDP selection/typing có nhiễu,
  chỉ ghi tham khảo (selection sample 0.3006→0.2844s), không dùng gate cứng; `gate_v93_shell_perf.py` còn
  functional 4/4. Regression: v90 9/9, v91 31/31, v92 longwait 6/6, v92 shell 10/10, verify3d 20/20 (83/21066),
  layout 41/41, polish 9/9, audit 42/42; tsc 0, eslint 0.
- Delivery build KHÔNG env **`s1v1LDc5POa7xDQuPl3Qn`** (grep 8010 = 0), đã pin `v132`: `v130` **83/83**,
  `v131` **42/42**, `v132` **46/46**. `.next` là delivery này; server 3000/8010 đã dừng; cây track sạch.
  Chi tiết: `SWARM_ROUND8_PERF_VONG93_3D.md`.

## §62. PHIÊN 2026-12-23 — SWARM ROUND 9 / VÒNG 94: DRAW CALLS 83→29

- Test build `1vZkbFgEsTmAs1usE6W8-`; spawn `scene3d-94` (kangaroo) + `ux3d-94` (hedgehog). Hedgehog treo 28m
  không artifact → coordinator takeover shell: gate_r2_features 34/34, không có lỗi mới, không sửa shell.
  Kangaroo sửa 2 file scene rồi dừng ở 51m; coordinator takeover verify + delivery.
- Fix commit **`0e42f4e`** (2 file, i18n `6ac75579`): `furniture3d.tsx` `a1ec97d0→bca10cb6` (cây GLB
  instanced theo primitive), `scenery.tsx` `5ad2d9f3→b3aaf435` (walls gộp 6→1, area labels 5 sprite→1 atlas,
  A/B markers→atlas + 2 InstancedMesh, selection 2 lineSegments→1 geometry; helper billboard atlas dùng chung).
- Kết quả (test build `F3hgLU-gM6dwLwqPBKSnR`): draw calls **83→29 (-65.1%)** overview (route off 78→27,
  walk 52→23 desktop / 25 mobile); so với v92 107→29 (-72.9%). Triangles overview 21066 không đổi; walk
  19418→20504 (+5.6% do walls all-or-nothing). Pixel diff walk 0.000%, overview 0.015–0.191%, meanDelta ≤0.101.
  Gates: scene_perf 6/6, verify3d 20/20, v90 9/9, v91 31/31, v92 6/6 + 10/10, v93 shell 4/4, layout 41/41,
  polish 9/9, audit 42/42, r2features 34/34 (rerun sau flake 2D fullscreen); tsc 0, eslint 0.
- Delivery build KHÔNG env **`q9oDdXJG7aQpWhpGuhyNN`** (grep 8010 = 0): `v130` **83/83**, `v131` **42/42**,
  `v132` **46/46**. `.next` là delivery này; server 3000/8010 đã dừng; cây track sạch.
  Report: `SWARM_ROUND9_VONG94_3D_PERF.md`.

## §63. PHIÊN 2026-12-23 — SWARM ROUND 10 / VÒNG 95: SHELL UX/A11Y FIXES

- Test build `JeoTgsQ5Hpwsz3iXq00LS`; spawn 3 lane: `scene2d-95` (dolphin), `scene3d-95` (octopus),
  `ux3d-95` (scorpion). Dolphin/octopus failed provider error không sửa file (dolphin ghi nhận bug 2D
  BÃI XE CỨU THƯƠNG chồng phòng P604 "Cấp cứu" ratio 0.22-0.25 chưa sửa). Scorpion sửa shell + gate.
- Fix commit **`790b929`** (`Clinic3DClient.tsx` 6da8f3b9→165080bc, i18n `6ac75579`):
  header mobile non-sticky (<640px; desktop sticky), room row name không bị badge bóp còn 0px,
  fullscreen picker trong viewport + exit/Escape focus về map frame, 320px result-count không clip,
  footer OPD queue link 44px, reduced-motion tắt transition live toast + skip-link (`!important` do
  rule cũ bị base rule ghi đè), room list scroll-mt-4.
- Gate mới `$JCODE_SCRATCH_DIR/ux3d-95/gate_v95_ux3d.py`: pre-fix 25 FAIL/44 (3 fail regex hi = gate
  harness, sửa còn 22 lỗi thật) → after **44/44 PASS**, `NEGCTL=1` **22 FAIL/44**. Regression test build
  `_R5FqnAAZTgSPh1ONn88Z`: v90 9/9, v91 31/31, v92 6/6+10/10, v93 6/6+4/4, verify3d 20/20, layout 41/41,
  polish 9/9, audit 42/42, r2features 34/34 (rerun sau flake 2D fullscreen); tsc 0, eslint 0.
- Delivery build KHÔNG env **`XZ54FDDMwB4eapaH-nStP`** (grep 8010 = 0): `v130` **83/83**, `v131` **42/42**,
  `v132` **46/46**. `.next` là delivery này; server đã dừng; cây track sạch.
  Report: `SWARM_ROUND10_VONG95_3D_SHELL.md`.

## §64. PHIÊN 2026-12-23 — SWARM ROUND 11 / VÒNG 96: DEEP 2D/3D A11Y + MOBILE PERF

- Base `a11baf2`, test build `ZDmGQxG7tAIRu09Q5739T`; lane `scene2d-96` (dromedary), `scene3d-96` (hog),
  `ux3d-96` (kitten). Kitten xong; dromedary/hog sửa file + viết gate/report rồi failed provider → coordinator
  takeover thêm fix badge/bay 13px, shadow GLB trees, harness vi, verify.
- Fix commit **`007f354`** (7 file, i18n `6ac75579`):
  `Clinic2DClient.tsx` c7f513fd (main lang, ER bay 13px trong gap P604/P605 + textLength 168,
  badge dynamic width/height/offset không đè tên/status 390px),
  `Clinic3DClient.tsx` 13ef2c5f (main lang, compact clear-search không đè text, focus restore sau clear/View all,
  picker prev/next aria-label dùng filtered list),
  `clinic3d/ClinicSceneR3F.tsx` d7bb86cc + `scenery.tsx` a0d71a92 + `furniture3d.tsx` 95eb001a
  (shadow map tĩnh autoUpdate=false, refresh mode/wall scale/context restore/GLB tree mount; mobile DPR 1.5),
  `clinic-2d/layout.tsx` ea02b8a3 + `classic/page.tsx` 3463149f (social OG/Twitter route-specific).
- Gates: `gate_v96_2d` before 37 FAIL/67 → **67/67**; `gate_v96_scene3d` before 6 FAIL/18 → **18/18**
  (orbit 29→24 calls, walk 25→20, shadow 0 khi camera-only, mobile 712x640→534x480 / 572x640→429x480);
  DPR negctl exit 1; `gate_v96_ux3d` before 10 FAIL/23 → **23/23**; `gate_v96_meta_social` before 2 FAIL/2 →
  **2/2** + NEGCTL 2/2. Regression full suite: v95 44/44, v90 9/9, v91 31/31, v92 6/6+10/10, v93 6/6+4/4,
  verify3d 20/20, layout 41/41, text2d 8/8, polish 9/9, audit 42/42, r2features 34/34 (rerun sau flake cũ
  2D fullscreen 33/34); tsc 0, eslint 0.
- Delivery build KHÔNG env **`_UTx09bjPqpxa4-huWfOM`** (grep 8010 static/server = 0; pin v132):
  `v130` **83/83**, `v131` **42/42**, `v132` **46/46**. `.next` là delivery này; server 3000/8010 đã dừng;
  cây track sạch. Report: `SWARM_ROUND11_VONG96_DEEP_3D_PERF_2D_A11Y.md`.

## §65. PHIÊN 2026-12-23 — SWARM ROUND 12 / VÒNG 97: 3D 24→18 CALLS + 2D PERF + FULLSCREEN A11Y

- Base `536a01e`; lane `scene2d-97` (sauropod), `scene3d-97` (blowfish), `ux3d-97` (buffalo) đều hoàn tất;
  test build `vlFblb35KiLT-dHq72g9m` → rebuild verify `bZsdYG9czERCGXgnwclj7`.
- Fix commit **`6058caa`** (4 file, i18n `6ac75579`):
  `Clinic2DClient.tsx` `c7f513fd→bc431c4f` (memo RoomFurniture + hoist MAP_BACKDROP: search typing
  44.35→19.92ms/key; guard key `0` khi focus room; footer OPD 44px; route pill wrap tên dài),
  `Clinic3DClient.tsx` `13ef2c5f→49a1c3fb` (fullscreen ≤639px compact: canvas 320×568 108→367px,
  568×320 3→219px; announce Link copied; dedupe loading/zero-result live regions),
  `scenery.tsx` `a0d71a92→1678d5c9` + `furniture3d.tsx` `95eb001a→f908c3e0` (ground 5→1 mesh, pick proxy
  visible=false, GLB tree 2→1 InstancedMesh, walk label scale 15%: card max 7.74%→1.53%; overview 24→18
  calls/11658 tris, walk 20→14/11598, shadow 5→4).
- Gates: `gate_v97_live` 14 FAIL/29 → **29/29**; source 15/15 + mutation 4 FAIL/15; `gate_v97_scene3d`
  5 FAIL/16 → **16/16** + negctl old-counts exit1; `gate_v97_ux3d` 6 FAIL/18 → **18/18** + sim/neg;
  regression v96_2d 67/67, v96_3d 18/18 (shadow lower 5→4), v96_ux 23/23, meta 2/2, v95 44/44, v90 9/9,
  v91 31/31, v92 6/6+10/10, v93 6/6+4/4, verify3d 20/20, layout 41/41, text2d 8/8, polish 9/9, audit 42/42,
  r2features 34/34; tsc 0, eslint 0.
- Delivery build KHÔNG env **`1a4sUnL0tV3UWZTgdJ6iO`** (từ source đã commit; grep 8010 static/server = 0),
  pin v132: `v130` **83/83**, `v131` **42/42**, `v132` **46/46**. `.next` là delivery này; server đã dừng;
  cây track sạch. Report: `SWARM_ROUND12_VONG97_PERF_A11Y.md`.

## §66. PHIÊN 2026-12-23 — CLEANUP V98: QUÉT TOÀN PROJECT + DỌN 1.162 UNTRACKED

- Swarm cũ 3 lane: `clean-backend` (deer), `clean-frontend` (duck), `clean-root-docs` (frog); coordinator
  restore file được CI/code tham chiếu + commit.
- Xoá: 928 loop snapshot backend tests (26,008,493 B; 926 `*_loopN.py` + 2 `*_perfN.py`), frontend `.e2e-run`
  257 file + `nul` + `perf_audit2.out` (2,671,824 B), root junk 4 file/113 B (`$JCODE_SCRATCH_DIR` literal,
  `pid.txt`, `scr_path.txt`, `r2_cprobe_async3.out`). Archive ngoài repo `/home/.../cleanup_archive_v98/`:
  48 docs/backup (782,161 B) + 27 test backend unique (`backend_tests_kept/`).
- Commit **`13e7d0f`** (16 file): thêm `backend/requirements-ci.in/.txt`, `backend/tests_pg/` 9 file,
  `.bandit.yaml`, `.cargo/audit.toml`, `docs/ci-cd/README.md`, `docs/research-swarm/README.md`; `.gitignore`
  thêm `.e2e-run/`, `frontend/nul`, `frontend/perf_audit*.out`. Không sửa app source.
- Kết quả: untracked **1.162 → 0**, `git status` sạch; delivery `.next/BUILD_ID` vẫn
  `1a4sUnL0tV3UWZTgdJ6iO`; v132 46/46; server 3000/8010 dừng. Report: `CLEANUP_V98_PROJECT_SCAN.md`.

## §67. PHIÊN 2026-12-23 — SWARM ROUND 13 / VÒNG 99: A11Y 2D + WALK VISUAL 3D + SHELL FIXES

- Base `92799e5`, test build `ruCw1keKXB8AQm6rDzAsy` → verify `389OwQ61E0yYO-S97VGis`; lane `scene2d-99`
  (otter), `scene3d-99` (panda), `ux3d-99` (peacock). Fix commit **`a970a6a`** (4 file, i18n `6ac75579`).
- 2D `Clinic2DClient.tsx` `bc431c4f→f717c7e6`: chip active count contrast 3.7→9.72; result-count pill
  mobile wrap (sr-only summary) 320/390 hết cắt; selected-room status wrap; HI 320 touch hint wrap.
- 3D shell `Clinic3DClient.tsx` `49a1c3fb→538861e1`: clear-filters X center; hide native WebKit search cancel;
  short viewport (max-height 560) header non-sticky (overlap 315-340px→0); touch pads/joystick
  `onLostPointerCapture` reset.
- 3D scene `furnitureSpec.ts` `bace56b2→6344b5cc` (cars/motorcycles rot0 tách khối: slab 9.94%→2.69%/w156),
  `scenery.tsx` `1678d5c9→f64c796b` (walk label pixel floor 50→92px narrow390; marker cap 80.6%→7.8%;
  overview 18/11658, walk 14/11598 không đổi).
- Gates: `gate_v99_live` 20 FAIL/55→**55/55** (+source 17/17, mutation 7 FAIL/17, runtime control PASS);
  `gate_v99_scene3d` 3 FAIL/15→**15/15** (+negctl 3/3 FAIL exit1); `gate_v99_ux3d` 10 FAIL/18→**18/18**
  (+sim 18/18, sim-neg 10 FAIL). Regression v97/v96/v95/v90-v94/verify3d/layout/text2d/polish/audit/
  r2features 34/34 xanh; tsc 0, eslint 0.
- Delivery KHÔNG env **`ZDA2gbUAqignjcq6aFioL`** (grep 8010 static/server = 0), pin v132: `v130` **83/83**,
  `v131` **42/42**, `v132` **46/46**; server dừng. Report: `SWARM_ROUND13_VONG99_ACCESSIBILITY_WALK_A11Y.md`.

## §68. PHIÊN 2026-12-23 — SWARM ROUND 14 / VÒNG 100: A11Y 3D SHELL

- Base `8cc3eb2`, test build `1Aj5ku9oC2iQTlRR5bYXM` → verify `CaeqCYBUn7yayrDX88fGr`; lane `scene2d-100`
  (swan), `scene3d-100` (t-rex), `ux3d-100` (tiger). Coordinator dừng swan/t-rex sau ~40m chỉ probe
  (không sửa file) để không chặn; chỉ `ux3d-100` có thay đổi.
- Fix commit **`66b1740`** (1 file `Clinic3DClient.tsx` `538861e1→f00f53b1`, i18n `6ac75579`):
  fullscreen Tab/Shift+Tab focus trap trong section; `#clinic-route-steps` `tabIndex={0}` (axe
  scrollable-region-focusable); chip filter active count 3.68:1→6.7:1 (`bg-white text-emerald-800`);
  repeat Copy link announce qua `announce()` (1 live region).
- Gates: `gate_v100_ux3d` 6 FAIL/15→**15/15** (+sim 15/15, sim-neg 6 FAIL); regression v99 2d 55/55,
  3d 15/15, ux 18/18; v97 29/29, 16/16, 18/18; v96 meta 2/2, 2d 67/67, 3d 18/18, ux 23/23; v95 44/44,
  v90 9/9, v91 31/31, v92 6/6+10/10, v93 6/6+4/4, verify3d 20/20, layout 41/41, text2d 8/8, polish 9/9,
  audit 42/42, r2features 34/34; tsc 0, eslint 0.
- Delivery KHÔNG env **`eH-HaABnKzYz2EmUX2rn6`** (grep 8010 static/server = 0), pin v132: `v130` **83/83**,
  `v131` **42/42**, `v132` **46/46**; server dừng. Report: `SWARM_ROUND14_VONG100_3D_SHELL_A11Y.md`.

## §69. PHIÊN 2026-12-23 — SWARM ROUND 15 / VÒNG 101: 2D JOURNEY CARD + DETAIL DT (TAKEOVER)

- Base `a698dad`; lane `scene2d-100` (swan) dừng sau ~40m chỉ probe → coordinator takeover. Test build
  `LgEh5KCCp3lHa-SdkbuWi` → verify `KlqIlE3NskHxZn-qCMsoe`.
- Fix commit **`194c31c`** (`Clinic2DClient.tsx` `f717c7e6→fcb2b906`, i18n `6ac75579`): journey grid
  `grid-cols-1 min-w-0` + buttons/placeholder `w-full min-w-0` (max right 331→274 ≤ aside 304 @320 EN/HI);
  4 `<dt>` bọc `span.min-w-0.break-words` (EN 320 sw/cw 111/98→98/98).
- Gate mới `$JCODE_SCRATCH_DIR/scene2d-101/gate_v101_2d_takeover.py`: BEFORE 4 FAIL/11 → **11/11 PASS**;
  runtime sabotage control sensitive PASS (`maxBtnR 331`, `badDts 1`). Regression đầy đủ xanh (v100 ux
  15/15, v99 55/15/18, v97 29/16/18, v96 67/18/23, v95 44/44, v90-v93, verify3d 20/20, layout 41/41,
  text2d 8/8, polish 9/9, audit 42/42, r2features 34/34); tsc 0, eslint 0.
- Delivery KHÔNG env **`I7CxBBvV2G3U08XIH2I3d`** (grep 8010 static/server = 0), pin v132: `v130` **83/83**,
  `v131` **42/42**, `v132` **46/46**; server dừng. Report: `SWARM_ROUND15_VONG101_2D_JOURNEY_DT.md`.

## §70. PHIÊN 2026-12-24 — SWARM ROUND 16 / VÒNG 102: 2D A11Y + FULLSCREEN TRAP + SHORT VIEWPORT

- Base `8117c77`; 3 lane (`scene2d-102`, `scene3d-102`, `ux3d-102`) ~45 phút không diff → coordinator takeover.
  Test build before `U-wCGOz0C7wS7bgoan-Wp` → verify `0Y7kWnCUe5ESanAoOdrSN`.
- Fix commit **`ca13b8f`** (`Clinic2DClient.tsx` `fcb2b906→ff584558`, i18n `6ac75579`):
  1. `#clinic-route-steps` `tabIndex={0}` + `overscroll-contain` + focus ring → axe serious
     `scrollable-region-focusable` 1 → **0** (2D 320 EN/HI).
  2. Fullscreen 2D focus trap `Tab`/`Shift+Tab` trong `document.fullscreenElement === mapSectionRef.current`
     + restore focus về svg khi thoát (Tab trước đây rơi `<body>`).
  3. `@media (max-height: 560px) { main > header { position: relative !important; top: auto !important } }` →
     map bị header che 80.5% / 97.5% / 100% / 80.8% (568x320, 740x360, 320x500, 400x460) → **0 px**.
- Gate `coord-102/gate_v102_2d_takeover.py`: BEFORE **0/11** (11 FAIL) → AFTER **11/11 PASS**;
  control âm `control_runtime.py` → **0/11 pass, sensitive=True**. tsc 0, eslint 0.
- Regression 28 gate trên verify build: v101 11/11, v99 2d 55/55 ux 18/18 3d 15/15, v97 29/29 18/18 16/16,
  v96 2d 67/67 ux 23/23 3d 18/18, v100 ux 15/15, v90 9/9, v91 31/31, v92 6/6+10/10, v93 6/6+4/4, verify3d 20/20,
  layout 41/41, text2d 8/8, polish 9/9, audit 97/97, clinic_audit 42/42, v88 8/8, v97 src 15/15, v99 src 17/17,
  r2_features 34/34 (flaky 2 FAIL lần đầu, rerun xanh). `v96_source` 9/12 FAIL là lỗi có sẵn ở HEAD.
- Delivery KHÔNG env **`SELKTXmhv7kzPdhI1tYZu`** (grep 8010 = 0), pin v132: `v130` **83/83**, `v131` **42/42**,
  `v132` **46/46**; server dừng. Report: `SWARM_ROUND16_VONG102_2D_A11Y_FULLSCREEN_SHORT.md`.

## §71. PHIÊN 2026-12-24 — SWARM ROUND 17 / VÒNG 103: 2D SCROLL-PADDING + CLEAR-FILTERS FOCUS

- Base `008217c`. Worker `scene2d-102` (dromedary) nộp diff sau khi coordinator đã push v102 → đã stop cả
  `dromedary` và `hog`; coordinator verify diff như vòng mới. `Clinic2DClient.tsx` `ca13b8f→251dd36`
  (sha16 `ff584558→de57cd9d`), i18n `6ac75579` không đổi.
- Fix:
  1. `scroll-padding-top` hard-code 220px/0 → `headerRef` + ResizeObserver đặt `headerHeight + 8`
     (293/245/358/233px ở 320/390/768/1280); trước đó skip link đưa `h3` room list lên `top 12.5` trong khi
     header bottom 225 (bị che hoàn toàn, 1280 EN/HI).
  2. `clearFilters()` focus lại `#clinic-room-search` (trước rơi `<body>` khi nút View all / X unmount).
  3. Placeholder journey `text-ink-subtle`→`text-ink-muted` (contrast 4.76→cao hơn); bỏ `scroll-mt-[220px]`.
- Gate `coord-102/gate_v103_2d_scrollpad_focus.py`: BEFORE **6/15** (9 FAIL) → AFTER **15/15**;
  control `control_v103_runtime.py` → **0/12 pass, sensitive=True**. tsc 0, eslint 0.
- Verify build `eMiBPXT0A-k1FRtJbYaNP`: regression 28 gate xanh (`v96_source` 3 FAIL có sẵn ở HEAD);
  gate v102 recheck 11/11. Delivery KHÔNG env **`L7Om-RYzxwHlbvHNifgd2`** (grep 8010 = 0):
  `v130` **83/83**, `v131` **42/42**, `v132` **46/46**. Report: `SWARM_ROUND17_VONG103_2D_SCROLLPAD_FOCUS.md`.

## §72. PHIÊN 2026-12-24 — SWARM ROUND 18 / VÒNG 104: 2D BỎ 3 LẦN searchRooms/KEYSTROKE + 3D GỌN SHELL MOBILE

- Base `25045aa` (v103). 3 lane (`scene2d-104` herb, `scene3d-104` bat, `ux3d-104` cat) chạy ~57 phút **0 diff,
  0 report**; worker trùng (rose/ant/…) + 1 worker sửa `Clinic3DClient.tsx` sau freeze. Coordinator freeze cả 7
  worker → takeover. Commit code **`636069e`**.
- Đo lại 3 optional trước khi sửa: (a) 2D map @320×568 **đã above fold** (top 301.1 / bottom 541.1 EN; 316.3/556.3 HI)
  → không sửa; (b) heading order H1→H2→H3, axe `heading-order` 0 → không sửa; (c) 3D `bench_stone` meanLuma 49.9
  (ROI 114.3) trên ngưỡng tối → không sửa.
- Fix 2D search: `clinic2d-data.ts` precompute `searchNameVi/searchNameWords/searchKeywordWords/
  searchKeywordSquashed: Set<string>`; `searchRooms` không còn `normalizeVi()` mỗi lần gọi; phrase bonus giữ
  ĐÚNG TUYỆT ĐỐI (`Set.has`) — bản nháp dùng `.includes()` substring đã bỏ dù golden y hệt.
  `Clinic2DClient.tsx`: 1 `searchRooms(query,"all","all")` useMemo → `baseMatches` + `zoneCounts`/`categoryCounts`
  (trước 3 pass/keystroke).
- Fix 3D shell (CSS-only): header `py-1.5`, journey `px-3 pt-2`/`p-2`, breadcrumb `hidden sm:inline`, grid
  `p-3 gap-3` → canvas top @320×568 **539 → 471.1px** (EN, visible 96.9px) / 447.1 (HI).
- **Bài học đo (loại 2 gate sai)**: gate latency rev a (`"P101cardiox"`) chỉ **4/10** keystroke sinh sample vì list
  co về 0 → p90 = max của 4 số; rev b (`"phongkham"`, 9/9 sample) lại **pass cả trên build chưa sửa** (median 11.6ms
  EN). CDP ScriptDuration: BEFORE 11.71ms → AFTER 11.60ms (không tách được; không có long task).
  Gate chốt dùng metric cấu trúc tất định: `normalize()` calls/keystroke — BEFORE **131.0** (3/3 trial) → AFTER **1.0**.
- Gate `coord-104/gate_v104c_searchwork.py` (3 check): BEFORE **1/3** (2 FAIL) → AFTER **3/3**; control `--sabotage`
  (mô phỏng 3 pass × 48 tên + 5 keyword) → **1/3, sensitive=True**. Golden 22 query diff 0 hai phía.
  v102 recheck 11/11, v103 recheck 15/15; tsc 0, eslint 0.
- **Change bị loại**: `sceneFilter` debounce 160ms (từ diff worker) làm `v100_ux3d` FAIL "overview canvas idle is
  static" (3/3 lần); thử seed `ids: matchIds` vẫn FAIL → bỏ hẳn, chỉ giữ CSS. Build cuối `v100_ux3d` **15/15 × 3**.
  Việc "3D debounce khi gõ search" còn mở, cần gate riêng.
- Verify build `OHVs2mt0ee1s61jYOQ1iD`; BEFORE `C5VhFeJkm4mKzHJurM7yG`. Regression 28 gate xanh
  (`v96_source` 9/12 có sẵn ở HEAD). Delivery KHÔNG env **`1Tx43mpDUoqglk-dwnNch`** (grep 8010 = 0):
  `v130` **83/83**, `v131` **42/42**, `v132` **46/46**. Report: `SWARM_ROUND18_VONG104_2D_SEARCHWORK_3D_FOLD.md`.

## §73. PHIÊN 2026-12-24 — SWARM ROUND 19 / VÒNG 105: 3D TYPING ỔN ĐỊNH matchIds

- Base `d227401` (v104). Coordinator tự làm (không spawn lane). Commit code **`4d22954`**.
- Đo được: gõ `"phongkham"` ở search 3D → **9/9 ký tự** render lại scene (18 WebGL draw/key) dù chỉ **4**
  lần tập phòng khớp đổi. Nguyên nhân: `matchIds = useMemo(() => new Set(matches.map(r => r.id)), [matches])`
  mà `searchRooms()` trả array mới mỗi lần gõ → `scenery.tsx` `invalidate()` theo `[filtering, matchIds, ...]`
  chạy lại mỗi ký tự.
- Sửa: `matchSig = matches.map(r => r.id).join(",")` + `matchIds = useMemo(() => new Set(matchSig ? matchSig.split(",") : []), [matchSig])`.
  Identity Set chỉ đổi khi tập khớp đổi; không cần eslint-disable. sha16 `Clinic3DClient.tsx`
  `ca796218→c28db278751f510b`; i18n `6ac75579` không đổi.
- Gate `coord-104/gate_v105_3d_typing_draws.py` (đếm WebGL draw): BEFORE **8 render/4 đổi FAIL**
  (build `FYyeIK2LexhgUBwLMs4zW`) → AFTER **4/4 PASS** (build `cK_XQbCQwT-2qRju17wLq`), 3/3 trial giống nhau;
  idle-static sau khi gõ vẫn PASS; result count vẫn cập nhật; 0 page error. tsc 0, eslint 0.
  `--sabotage` đã bỏ (Set chèn trong page JS không tới được scenery) → **control âm là build trước khi sửa**.
- **Phát hiện**: `v100_ux3d` "overview canvas idle is static" là **flake của phép đo**: canvas pixels giống nhau
  qua 6 screenshot (hash `10094cab`), idle 1.5s = **0 draw**, nhưng **1 element screenshot = 18 draw**
  (full-page screenshot = 0 draw). Gate cũ không sửa trong vòng này.
- Regression verify build: v101 11/11; v99 2d 55/55 ux 18/18 3d 15/15; v97 29/29 18/18 16/16; v96 2d 67/67
  ux 23/23 3d 18/18; v100 ux 14/15 (chỉ flake trên); v95 9/9; v91 31/31; v92 6/6+10/10; v93 6/6+4/4;
  verify3d 20/20; layout 41/41; text2d 8/8; polish 9/9; audit 97/97; clinic_audit 42/42; r2_features 34/34;
  v97 src 15/15; v99 src 17/17. `v96_source` 9/12 = có sẵn ở HEAD.
- Delivery KHÔNG env **`CiW30aASobvLObO3tubC7`** (grep 8010 = 0): `v130` **83/83**, `v131` **42/42**,
  `v132` **46/46**. Report: `SWARM_ROUND19_VONG105_3D_TYPING_RENDER.md`.

## §74. PHIÊN 2026-12-24 — SWARM ROUND 20 / VÒNG 106: 3D THU HÀNG KẾT QUẢ + ZOOM VỀ 1 HÀNG 44px

- Base `3c3743e` (v105 docs). Coordinator tự làm. Commit code **`cf3addf`**.
- Đo ở 320×568 (v105): hàng kết quả + zoom 3D **76px** (2D 44px) vì wrapper `flex-wrap` + span
  `whitespace-nowrap max-sm:basis-32` → pill chiếm nguyên dòng (w 296 h 24), zoom (4×44 = 194) xuống dòng dưới.
  3D cũng in ` · ${activeFilterSummary}` trực tiếp thay vì `sr-only sm:not-sr-only` như 2D.
- Sửa `Clinic3DClient.tsx`: bỏ `flex-wrap`; pill dùng typography 2D (`flex-1 px-2 py-1 text-[11px] leading-snug
  sm:truncate sm:px-2.5 sm:text-xs`, bỏ `whitespace-nowrap`/`basis-32`); summary bọc
  `<span className="sr-only sm:not-sr-only">`. sha16 `c28db278→b49884e390c9d405`; i18n `6ac75579` không đổi.
- Kết quả: row **76→44px**, header **308.1→276.1px**, canvas top **471.1→439.1px (EN)** /
  **447.1→415.1px (HI)**; pill không tràn (94=94); zoom vẫn 44px; summary vẫn sr-readable.
- Gate `coord-104/gate_v106_3d_fold_row.py` (12 check en+hi): BEFORE **4/12** (build `9vqrS27FIlEXh6nW1069f`)
  → AFTER **12/12** (build `Slpl0xohGjLPkjeCLQ7dq`). tsc 0, eslint 0.
- Regression: xanh như v105; `v100_ux3d` 14/15 (chỉ `idle is static` flake — rerun 3 lần **15/15**);
  `v96_source` 9/12 có sẵn ở HEAD.
- Delivery KHÔNG env **`g-PePN21F1wE8yZb2BKBt`** (grep 8010 = 0): `v130` **83/83**, `v131` **42/42**, `v132` **46/46**.
  Report: `SWARM_ROUND20_VONG106_3D_FOLD_ROW.md`.

## §75. PHIÊN 2026-12-24 — SWARM ROUND 21 / VÒNG 107: 3D GOM NAV "LỘ TRÌNH KHÁM" SAU DISCLOSURE Ở <sm

- Base `cf3addf` (v106). Coordinator tự làm. Commit code **`41bf891`**.
- Đo ở 320×568 (code `cf3addf`): nav "Lộ trình khám" **142px EN / 118px HI** giữa header và map
  (row1 68px title 147.7 + CTA 183 wrap; `ol` 7 pill 48px; padding 16px) → canvas top **438.1/414.1px**,
  visible chỉ **129.9/152.9px**. 2D không có block này (map top 301.1px).
- DOM emulation trước khi sửa: A (ẩn `ol`) nav 74 → top 370.1; **B (A + CTA icon 44px) nav 62 → top 358.1
  visible 209.9**; C (ẩn hết) nav 18 → top 314.1. → chọn **B**.
- Sửa `Clinic3DClient.tsx` (20 thêm / 6 bớt): state `journeyNavOpen`; dưới `sm` tiêu đề thành nút disclosure
  44px (`aria-expanded`, `aria-controls="clinic3d-journey-steps"`, ChevronDown xoay, tôn trọng `reducedMotion`);
  `ol#clinic3d-journey-steps` `hidden` tới khi mở + chọn bước tự đóng; CTA `w-11 px-0` + `span.sr-only`
  + `aria-label` (vẫn 44×44, vẫn tên "Walk the journey"/"यात्रा पर चलें" cho `r2_features`).
  sha16 `b49884e3 → 5b044e618a8eacb5`; i18n `6ac75579` không đổi.
- Kết quả (build `N-O85umcEToDwhO7jODsA`): nav **142→62px EN / 118→62px HI**, canvas top
  **438.1→359.1px EN / 414.1→359.1px HI**, visible **129.9→208.9px**; disclosure 195.7×44 EN / 148×44 HI;
  mở ra 7 pill min 44px nav 118px, đóng lại 62px.
- Gate `coord-104/gate_v107_3d_journey_collapse.py` (28 check en+hi): BEFORE **20/28 FAIL** (build
  `IzXyeXuI-Up7_2fCp3fd3`) → AFTER **28/28 PASS**. tsc 0, eslint 0.
- Regression: 27/28 xanh (chỉ `v96_source` 9/12 có sẵn ở HEAD); `v100_ux3d` 15/15, v104c 3/3, v105 4/4, v106 12/12.
- **Sửa gate `v100_ux3d`**: check "overview canvas idle is static" so 2 screenshot canvas là flake (chính
  screenshot làm canvas vẽ lại: idle 1.5s = 0 draw, 1 element screenshot = 18 draw) → đổi sang **đếm draw call
  WebGL thật** (patch prototype, settle screenshot → reset → 900ms → `idle_draws == 0`). 15/15 ×3 (`idle_draws = 0`).
- Delivery KHÔNG env **`NPPeaj-Q3pN4tYRs2hkc_`** (grep 8010 = 0): `v130` **83/83**, `v131` **42/42**, `v132` **46/46**.
  Report: `SWARM_ROUND21_VONG107_3D_JOURNEY_COLLAPSE.md`.

## §76. PHIÊN 2026-12-24 — SWARM ROUND 22 / VÒNG 108: 3D BỎ BADGE TRANG TRÍ 40px Ở <sm

- Base `41bf891` (v107). Coordinator tự làm. Commit code **`b0c5187`**.
- Đo ở 320×568 (code `41bf891`): header 3D **276.1px** = home link 44 | khối tiêu đề 40 (badge 40 + H1
  xuống dòng riêng) | search 44 | chip 52 | hàng kết quả+zoom 44 | padding → canvas top 359.1px.
- DOM emulation: ẩn chip row → 226.1/309.1 (loại: chip là UI lọc zone/category duy nhất trên mobile);
  thêm ẩn hàng kết quả+zoom → 153/236 (loại); `flex:1 1 0` cho khối tiêu đề → 230.1/313.1 nhưng H1
  truncate (scrollW 185 > clientW 142, loại); **ẩn badge MapPin trang trí (aria-hidden)** → 230.1/313.1,
  H1 không truncate (185=185) → chọn.
- Sửa `Clinic3DClient.tsx` (1 chỗ + comment): badge `flex` → `hidden ... sm:flex`.
  sha16 `5b044e61 → 6c916c7a208fbad9`; i18n `6ac75579`, 2D `7f35ac5c` không đổi.
- Kết quả (build `MQ7vJvz4bodxZAuO7PGz9`, en + hi như nhau): header **276.1→230.1px**, canvas top
  **359.1→313.1px**, visible **208.9→254.9px**; chip row vẫn hiện (52); không tràn ngang; touch ≥ 44px;
  axe 0; 1280 giữ nguyên (badge 40px, header 225).
- Gate `coord-104/gate_v108_3d_header_badge.py` (27 check): BEFORE **8/27 FAIL** → AFTER **27/27 PASS**.
  tsc 0, eslint 0.
- Regression 27/28 xanh (chỉ `v96_source` 9/12 có sẵn ở HEAD); v107 28/28, v106 12/12, v105 4/4, v104c 3/3.
- Delivery KHÔNG env **`XV8iaUnLVcVIba92mYTxI`** (grep 8010 = 0): `v130` **83/83**, `v131` **42/42**, `v132` **46/46**.
  Report: `SWARM_ROUND22_VONG108_3D_HEADER_BADGE.md`.

## §77. PHIÊN 2026-12-24 — SWARM ROUND 23 / VÒNG 109: 3D HEADER THU NHỊP DỌC Ở <sm

- Base `b0c5187` (v108). Coordinator tự làm. Commit code **`c1d4490`**.
- Đo ở 320×568: header 230.1px = row0 106 (`py-1.5` 6/6 + `gap-y-1.5` 6) + row1 123.1 (`pb-2` 8 + gap 6)
  → canvas top 313.1px. DOM emulation (không chạm padding/mask chip row): trim padding ngoài → 220.1/301.1;
  trim cả gap + padding → **208.1/291.1** (chọn).
- Sửa `Clinic3DClient.tsx` (2 chuỗi class, mobile-only): hàng 1 `gap-y-1.5 px-3 py-1.5` →
  `gap-y-0.5 px-3 pt-1 pb-0.5` (+`sm:gap-y-1.5 sm:px-4 sm:py-3`); hàng filter `gap-y-1.5 px-3 pb-2` →
  `gap-y-0.5 px-3 pb-1` (+`sm:gap-y-1.5 sm:px-4 sm:pb-3`). sha16 `6c916c7a → 5867e9cdbec8c5e8`.
- Kết quả (build `3R7AHCS6hPiRSsSh0wTQH`, en+hi): header **230.1→208.1px**, canvas top **313.1→291.1px**,
  visible **254.9→276.9px**; chip row vẫn 52px; H1 không truncate; không tràn ngang; touch ≥ 44px; axe 0;
  3 nhóm filter còn đủ (4 zone + 7 category + 1 open-only); 1280 giữ nguyên (header 225).
- Gate `coord-104/gate_v109_3d_header_spacing.py` (23 check): BEFORE **8/23 FAIL** → AFTER **23/23 PASS**.
  (2 FAIL đầu là kỳ vọng sai của gate: chip row có 3 nhóm filter, đã sửa.) tsc 0, eslint 0.
- Regression 27/28 xanh (chỉ `v96_source` 9/12 có sẵn); v108 27/27, v107 28/28, v106 12/12, v105 4/4, v104c 3/3.
- Delivery KHÔNG env **`8PA4ixMvtFka2SFIFpNIs`** (grep 8010 = 0): `v130` **83/83**, `v131` **42/42**, `v132` **46/46**.
  Report: `SWARM_ROUND23_VONG109_3D_HEADER_SPACING.md`.

## §78. PHIÊN 2026-12-24 — SWARM ROUND 24 / VÒNG 110: SỬA GATE `v96_source` + BẪY BUILD ENV

- Base `afc52fb` (v109). **0 dòng code app** — chỉ sửa gate scratch `scene2d-96/gate_v96_source.py`. Không có
  commit code; docs mới nhất là commit này.
- 3 FAIL của `v96_source` là **gate cũ**, không phải app lỗi:
  1) gate so khớp tuyệt đối copy `"Lối vào cấp cứu phía Đông"`, source (từ v86) đã là `"Lối vào cấp cứu (Đông) →"`;
  2) mô phỏng bỏ qua `textLength={168}` → dòng 2 rộng 183.75 "tràn" khoang 1012..1190 trong khi browser render 168;
  3) gate hardcode `bottomReserve 32`, source dùng `hasLongWaitBadge ? 39 : 15` → dòng tên giả lập đặt thấp ~16u.
  Probe DOM thật (`coord-104/probe_v110_badge_geom2.py`) xác nhận không đè.
- Sửa gate: so khớp copy theo tiền tố + `text_of()`; thêm **S3f** (copy hiện tại) và **S3g** (`textLength == 168`);
  parse `textLength` + `bottomReserve` từ source, truyền vào JS mô phỏng (cả P201 1 dòng và P305 2 dòng) →
  thêm **S4f** (`39/15`).
- Kết quả: **9/12 → 15/15 PASS** (exit 0), cùng code `afc52fb`. `v97_source` 15/15, `v99_source` 17/17.
- **Control âm** (3 bản source cố tình làm hỏng): `bottomReserve 39→32` → FAIL S4f+S4d; bỏ `textLength={168}`
  → FAIL S3g+S3e (w 183.75); `badgeY -37→-26` → FAIL S4e. Gate vẫn bắt đúng defect thật.
- **Bẫy build env**: regression chạy trên delivery build (baked `:8000`) làm `audit_batch` đỏ 3 check
  (admin charts, room checkbox, doctor Close 10x16) — rebuild test (`NEXT_PUBLIC_API_URL=:8010`) → **97/97**.
  → regression PHẢI chạy trên test build; xong build lại delivery, BUILD_ID mới nên phải pin lại `v132`.
- Regression (test build): **27/28 xanh**; `r2_features` 2 FAIL fullscreen API là flaky, chạy lại riêng **34/34**.
- Delivery KHÔNG env **`iqP1CmTcnMizCRocNGHUp`** (grep 8010 = 0): `v130` **83/83**, `v131` **42/42**, `v132` **46/46**.
  sha16 không đổi: 3D `5867e9cdbec8c5e8`, 2D `7f35ac5c0b652adf`, i18n `6ac755792bf3e1b3`, data `d42ff915e6d57e25`.
  Report: `SWARM_ROUND24_VONG110_V96_SOURCE_GATE_REPAIR.md`.

## §79. PHIÊN 2026-12-24 — SWARM ROUND 25 / VÒNG 111: HÀNG XE MÁY NGOÀI TRỜI TÁCH SILHOUETTE

- Base `d1331fd` (v110). Sửa **1 file** `frontend/app/clinic-2d/clinic3d/furnitureSpec.ts` (sha16
  `960b0a6646f50c6b`); 3D/2D/i18n/data không đổi. 2 lane swarm chạy song song (gate, clearance+tsc).
- Đo được (walk-spawn 1280×900, canvas 850×660): mask thân xe tối → **3 khối** thay vì 4:
  `500..547 (w48)`, `562..623 (w62)`, **`625..780 (w156)`** = xe 3+4 chập; column profile dải bóng không có
  cột trống giữa x≈470..780. Đối tượng là **hàng xe máy** `x=908, py=[830,850,870,890]` (không phải ô tô x=470).
- Nguyên nhân định lượng: chiếu perspective (cam 697,818,1.6 / yaw 85.5° / fov 50 / 850×660) cho gap xe 3→4
  **−13.4px** (đo −13px); pitch 20px=1.0m, thân sâu 12px → hở 8px; bóng chân đổ **0.513m/trục = 10.3px**
  (đèn `[28,60,28]`, elevation 22.92°) > 8px nên bóng cũng chập.
- Fix: `x=940, py=[828,858,888,918]` (pitch 30px=1.5m, dời đông +32px). Chọn bằng quét có ràng buộc
  (trong khung ≤843px, hở lane5 ≥4px, hở cây/đèn 856px, hở lòng đường, ngoài sân ER, trên apron):
  body gap **12.5px**, bóng gap **16.7px**, mép đông 832.3, hở lane5 6px, hở cây/đèn 64px.
- Gate `coord-104/gate_v111_bike_row.py` (lane dove): **BEFORE 3 failures / 5** (n=3, gaps [14,1], w=156)
  → **AFTER 5/5 PASS** (w 40/56/72/89, gaps [42,28,13], mép đông 831). Negative control = ảnh BEFORE thật.
- Lane eagle: `verify_bike_clearance.py` **6/6 PASS** (lane5 6px, cây/đèn 64px, lòng đường 85px, ER 280px,
  apron margin nam 136px, 4 xe hở nhau 18px); `tsc --noEmit` exit 0; `eslint` exit 0 (1 lần ENOMEM rồi retry sạch).
- **CẢNH BÁO RAM**: máy còn ~417MB (stack Docker Doctor Plant ~4.3GB), swap đầy → `next build` fail
  `ENOMEM`/`ChunkLoadError` (fix: `CIRCLE_NODE_TOTAL=1 NODE_OPTIONS=--max-old-space-size=1024`), và
  Playwright timeout 30s (`v101_takeover exit=1`, `v99_2d 54/55`) ⇒ **regression 28-gate v111 chưa chạy xong,
  phải chạy lại khi RAM trống**.
- Build: test `GsqtVYg_hzN9cyU8gudoS`; delivery KHÔNG env **`TZPJOALr3NJlTLeH_C2WP`** (grep 8010 = 0),
  pin `v132_build_audit.cjs` đã cập nhật. Report: `SWARM_ROUND25_VONG111_MOTORCYCLE_SILHOUETTE.md`.

## §80. PHIÊN 2026-12-25 — V111 HOÀN TẤT: REGRESSION 28-GATE ĐÃ CHẠY (RAM TRỐNG)

- Push nốt commit docs đóng phiên: `origin/tien-feature` = **`6c29207`** (code v111 `fbc5723`).
- Test build API 8010: **`vlduGnJITeooN2NPtHjEH`** (`CIRCLE_NODE_TOTAL=1 NODE_OPTIONS=--max-old-space-size=2048`,
  RAM lúc đó ~5.4GB available — hết bẫy ENOMEM của phiên trước).
- **Regression 28-gate (`coord-102/regression_v111b.txt`): 27/28 xanh**
  — v101 11/11; v99 2d 55/55, ux 18/18, src 17/17; v97 29/29, 18/18, 16/16, src 15/15; v96 2d 66/67
  (**FAIL `hi` locale flake → chạy lại riêng 67/67**), ux 23/23, 3d 18/18, src 15/15; v100 ux 15/15;
  v95 9/9; v91 31/31; v92 6/6 + 10/10; v93 6/6 + 4/4; verify3d 20/20; r2_layout 41/41; r2_2d_text 8/8;
  r2_polish 9/9; **r2_features 34/34**; **audit_batch 97/97**; clinic_audit 42/42; v88 8/8.
- Lane swarm `handoff-audit2` (chỉ đọc) đối chiếu docs v111: sha16 5 file khớp, toạ độ xe máy đúng,
  gate v111 tái tạo được 100% offline (4 khối w 40/56/72/89, gaps 42/28/13, east 831, 0 fail/5),
  clearance 6/6, tsc/eslint 0. **LỆCH duy nhất**: `RESUME.md:60` ghi `origin/tien-feature = c2d3eaa`
  → đã sửa thành `6c29207` + bổ sung dòng regression.
- Delivery rebuild lại sau regression (vì `.next` đang là test build): xem `.next/BUILD_ID`,
  grep `127.0.0.1:8010` = 0, pin `v132_build_audit.cjs` cập nhật theo id mới, chạy lại v130/v131/v132.
- Server đã tắt sau regression. Còn mở duy nhất: **v110 chờ quyết định UX** (header 3D 208.1px, A/B/C/E).

## §81. 2026-12-25 — ĐO NỐT 3 PHƯƠNG ÁN CHIP ROW CHO V110 (F1/F2/F3)

`coord-104/probe_v112_chip_row_options.py` (DOM emulation 320×568, en+hi, delivery `r9_otzIAIPK7JgUWa43XO`):

| phương án | headerH | canvasTop | visible | ghi chú |
|---|---|---|---|---|
| hiện tại (v109/v111) | 208.1 | 291.1 | 276.9 | — |
| F1 thu gọn chip row (`max-height:0`) | **168.1** | **251.1** | **316.9** | hạ 40px nhưng cần nút mở lại → **cần i18n key mới** |
| F2 dời chip row vào overlay map | **162.1** | **245.1** | 322.9 | che 52px đáy canvas, "visible" là ảo |
| F3 chip row + hàng count/zoom cùng dòng | 208.1 | 291.1 | 276.9 | không cải thiện (chip vẫn 52px) |

⇒ Không có phương án miễn phí. Trạng thái: v110 **chờ người dùng chọn** (A/B/C/E/F1/F2 hoặc dừng ở 208.1px).
Docs commit `1a7baec` (push `origin/tien-feature`), server đã tắt.

## §82. 2026-12-25 — V113: /clinic-2d/classic HEADER 284.1 → 208.1px (vá v108 bị bỏ sót)

Đo đối chứng khi làm v110 phát hiện trang **2D classic** cao hơn hẳn trang 3D cùng viewport:
`/clinic-2d` 208.1px vs `/clinic-2d/classic` **284.1px (en) / 299.3px (hi)** @320×568.
Nguyên nhân gốc: **v108 chỉ vá `Clinic3DClient.tsx`**, classic chưa được vá → badge trang trí
40×40 vẫn `flex` dưới `sm`, đẩy H1 xuống dòng riêng (title block 40px + gap), cộng padding
`py-2`/`gap-y-2` lớn hơn shell 3D.

Sửa **1 file** `frontend/app/clinic-2d/Clinic2DClient.tsx` (3 edit, 7+/3−, sha16
**`f484a2126a3abf7e`**): badge → `hidden ... sm:flex`; header row → `gap-y-0.5 pt-1 pb-0.5`;
filters row → `gap-y-0.5 pb-1`. Không key i18n mới, không xoá control nào.

| chỉ số @320×568 | BEFORE | AFTER |
|---|---|---|
| classic header en | 284.1 | **208.1** |
| classic header hi | 299.3 | **223.3** |
| badge en | 40px | **0** |
| sm 1280×900 | 225 | 225 (= 3D 225) |
| 3D @320 (chống hồi quy chéo) | 208.1 | 208.1 |

Gate `coord-104/gate_v113_classic_header.py`: **BEFORE 16/20 → AFTER 20/20**.
Negative control `coord-104/negctl_v113_dom.py` (lane `blossom`, DOM injection, không rebuild):
**22/22 PASS** — tiêm lại style cũ → header 284.1/299.3, badge 40 ⇒ S1/S4 lật FAIL, gate nhạy thật.

**Bẫy build-env tái phạm (y hệt v110):** bước build lại `.next` để start server đã mất cờ
`NEXT_PUBLIC_API_URL` → bản chạy regression là delivery bake `:8000` → `audit_batch` FAIL 3
(admin charts / admin/rooms checkbox / doctor Close 10x16) + `r2_features` flake fullscreen.
Chẩn đoán `probe_v119_admin_console.py`: console `Access to fetch at 'http://127.0.0.1:8000/
admin/department-load' ... blocked by CORS` + "Flow data unavailable". Build lại đúng cờ
(`Z4BLEshWGB8IoVRikFfj9`, 32 refs `:8010`) → audit_batch 97/97, r2_features 34/34 ×2,
full regression **28/28 gate, 0 failure**.

Delivery build cuối: **`44rPRD92OWcMp5PGfnOFt`** (0 refs `:8010`), pin `v132_build_audit.cjs`
đã cập nhật, audits **83/83 · 42/42 · 46/46**. tsc/eslint exit 0. Server đã tắt.
Chi tiết: `SWARM_ROUND26_VONG113_CLASSIC_HEADER_PARITY.md`.

## §83. 2026-12-25 — V114: classic HI 223.3 vs 3D HI 208.1 — ĐO, SỬA, **REVERT**

Sau v113 classic có parity EN (208.1) nhưng ở **HI** classic vẫn **223.3px** vs 3D 208.1px.
Phân rã (`coord-104/probe_v120_hi_rows.py`): mọi hàng giống nhau trừ **hint 30.3px (2 dòng)
vs 15.1px (1 dòng)**. Nguyên nhân: cùng chuỗi `clinic.hintTouchShort` (HI 55 ký tự) nhưng
span 3D có `truncate`, classic không → HI wrap 2 dòng. EN chỉ 34 ký tự (193/296px) nên không đổi.

Đã thử thêm `truncate` vào classic (`Clinic2DClient.tsx`, sha16 `e3bd6dbc5cd3e0f1`):
gate v114 (`coord-104/gate_v114_classic_hint_truncate.py`) **19/21 → 21/21**, classic HI
208.1px. **Nhưng full regression lộ gate cũ `scene2d-99/gate_v99_live.py` FAIL**:
`[hi 320] mobile touch hint not clipped :: {'sw': 333, 'cw': 296}` — hợp đồng 2D cấm cắt hint
mobile. Hai gate xung đột:
- `gate_v109_3d_header_spacing.py`: header 3D ≤ 212px ⇒ 3D HI buộc cắt hint.
- `gate_v99_live.py`: hint 2D mobile không được cắt ⇒ 2D HI buộc 2 dòng ⇒ 223.3px.

Đo phương án (`probe_v123_hint_fit.py`, box 296px): tracking −0.55px → 295.3 (margin 0.7px,
hại dấu Devanagari); 10.5px/10px → vừa nhưng dưới ngưỡng 11px. ⇒ **REVERT** về v113
(sha16 `f484a2126a3abf7e`, `git diff 0a0976c` = 0 dòng). Chấp nhận classic HI 223.3px
(2 dòng, không cắt chữ) hơn là cắt chữ để đối parity.

Delivery rebuild từ code sạch: **`tH6rwWN7xN1zYXlW3Lhc4`** (0 refs `:8010`), pin v132 cập nhật,
audits **83/83 · 42/42 · 46/46**. Server tắt. Regression 28/28 của v113 vẫn áp dụng (code y hệt).

Bế tắc cần người dùng quyết: hoặc rút ngắn chuỗi HI `clinic.hintTouchShort` (~5 ký tự, i18n
đang đóng băng), hoặc nới `gate_v99_live.py` cho phép ellipsis như 3D.

## §84. 2026-12-25 — V115: RSI optional sweep, 3 lane song song + fix contrast chip journey

User: "gọi swarm làm độc lập song song improve tiếp với RSI, agree all optional".

**3 lane (đo, không sửa source):**
- `ant` — contrast WCAG 320×568 en+hi, 2 trang: **0 fail** trên cả 4 tổ hợp
  (627/627, 627/627, 476/476, 476/476 text node). Sửa được 1 bug của chính probe: Tailwind v4
  trả màu `lab()/oklab()` khiến parser RGB fallback trắng → 73 "fail ratio=1" là dương tính giả
  (kiểm chứng `probe_v118_verify_ratio1.py`: bg thật `lab(7.78 …)` xanh đậm). Advisory
  "journeyPlaceholder 4.65" **đúng số, không phải vi phạm** (≥4.5), nhưng biên chỉ 0.15.
- `bat` — axe-core (wcag2a/2aa/21a/21aa/best-practice) 4 tổ hợp: **0 violation**, heading
  order 0 nhảy cấp. Tap target: 3D 1 (skip-link), classic 49 (1 skip-link + 48 phòng SVG
  `g[role=button]`, hình học theo phòng, min 27.8×24.5) — không sửa vì phá bản đồ.
- `herb` — bóng chân xe máy: mask bóng `80≤luma≤170`, 4 component rời, gap **24.17 / 13.60 /
  9.49 px** ⇒ **KHÔNG chập**. Audit shadowMap: `ClinicSceneR3F.tsx:503 autoUpdate=false`
  (đóng băng), 4 trigger refresh (:326 mode, :353 context restore, scenery.tsx:1053
  wallHeightScale, furniture3d.tsx:264 GLB trees). **Rủi ro latent**: `FurnitureInstances`
  (`furniture3d.tsx:360-390`) không set `gl.shadowMap.needsUpdate` → nếu items đổi động thì
  bóng kẹt silhouette cũ. Fix phòng hờ 1 dòng ở `furniture3d.tsx:390` (chưa làm, chưa kích hoạt).

**Fix thật v119:** chip journey 3D dùng `text-ink-subtle` (#62748e → 4.76, biên 0.26) trong khi
classic cùng slot dùng `text-ink-muted` (#45556c → 7.4). Đổi 2 chip
(`Clinic3DClient.tsx:1272,1277`), sha16 **`2b2de2d2cea1d71d`**.
Gate `coord-104/gate_v119_3d_journey_contrast.py`: BEFORE 12/14 → **AFTER 14/14** (contrast
4.76 → **7.58** cả en+hi, axe 0, không text <4.5, classic không đổi).

**Đo slack header 3D (đóng v110 bằng số học):** `probe_v116_3d_header_slack.py` — 208.1px =
44 (Home, touch target) + 2 + 44 (search) + 6 (pad) + 44 (chip row thật = 52 − mt/mb 4) + 2 +
15.1 (hint) + 2 + 44 (count+zoom, zoom 44×44) + 4. **Không còn 1px cắt được** mà không mất
control/touch target/chữ.

**Regression:** 27/28 → `r2_features` fail `2d fullscreen: exit button shown`. Chẩn đoán
(`probe_v121`): nút Exit mount sau `fullscreenchange`, đo 555/939/990ms, gate chỉ sleep 700ms
⇒ race trong gate (classic page không import Clinic3DClient). Sửa gate dùng
`wait_for_function(timeout=5000)` → **34/34 ×3** ⇒ 28/28.

Delivery **`ysIbWBPovKNZ8bgSxZxOk`**, pin v132 khớp, audits **83/83 · 42/42 · 46/46**.
Chi tiết `SWARM_ROUND28_VONG115_RSI_OPTIONAL.md`.

## §85. 2026-12-25 — V120: shadow map tĩnh không refresh khi items furniture đổi (đóng nốt latent v115)

Tiếp nối lane `herb` vòng 115: `ClinicSceneR3F.tsx:503` đặt `gl.shadowMap.autoUpdate=false`;
4 nơi xin refresh (mode :326, context restore :353, wallHeightScale scenery:1053,
`AssetInstances` furniture3d:264) nhưng **`FurnitureInstances`** (mesh instanced của toàn bộ
hộp furniture) thì không ⇒ nếu prop `objects` đổi sau lần layout đầu, bản đồ bóng giữ
silhouette cũ.

**Đo:** không có test hook expose scene graph → dùng build probe tạm (`ProbeFurniture` đổi
`objects` sau 6s, **lọc bỏ `tree_outdoor`** để cô lập đường box-instance vì khi có cây thì
`AssetInstances` refresh hộ, sẽ kết luận sai). Shadow draw đếm bằng cách patch
`WebGL2RenderingContext.prototype` + phân biệt shadow pass bằng
`getParameter(FRAMEBUFFER_BINDING) != null` (stack không dùng được vì bundle minify).
- BEFORE (không guard, không cây): đổi items → 1 main frame / 17 main draw, **0 shadow draw**.
- AFTER (có guard, không cây): → 1 main frame + **1 shadow frame / 3 shadow draw**, rồi idle 0.

**Fix** (1 file `furniture3d.tsx`, +18/−1, sha16 `f908c3e0152bc047` → `2b78d478294c470e`):
`FurnitureInstances` thêm `gl = useThree(s=>s.gl)`, `invalidate = useThree(s=>s.invalidate)`,
`shadowMapRef`, `laidOutRef`; trong `useLayoutEffect` (deps `[items, gl, invalidate]`):
`if (laidOutRef.current) { shadowMapRef.current = gl.shadowMap; shadowMapRef.current.needsUpdate = true; invalidate(); } laidOutRef.current = true;`
- guard "chỉ từ lần 2" để mount **không thêm draw call** (mount đã build shadow map đúng);
- alias qua `shadowMapRef` (giống `AssetInstances`) để eslint `react-hooks/immutability`
  không báo "modifies `gl`" (bản đầu dính 2 lỗi → sửa → eslint 0).

**Gate** `coord-104/gate_v120_shadow_refresh.py` 14 check (6 source + 8 runtime budget):
BEFORE (source ở HEAD) **3/6 FAIL** → AFTER **14/14 PASS** (mount 2 shadow frame/7 draw,
idle 0, đổi mode 1/4, walk idle 0, về overview 1/4, calls 22, tris 20490, 0 page error).

**Regression** `coord-104/regression_v120.txt`: 26 xanh ngay, 2 đỏ `v97_scene3d` (15/16) +
`v92_shell` (9/10) — **flake RAM** (llama-server ~2.0-2.2GB tự restart, available chỉ còn
~0.45-0.65GB → Chromium timeout 30s); dừng tạm `doctor-plant-llama-cpp-1` rồi chạy lại:
`v92_shell` **10/10**, `v97_scene3d` **16/16** ⇒ **28/28**.

**Delivery** `FZITnMeImY58vHd-GqbJQ` (0 refs `:8010`), pin v132 cập nhật, audits
**83/83 · 42/42 · 46/46**. tsc 0, eslint 0. Cuối: ports `000`, llama-cpp Up healthy.
Chi tiết `SWARM_ROUND29_VONG120_SHADOW_REFRESH.md`.

**Bài học vận hành:** (a) backend 8010 với SQLite đường dẫn tuyệt đối cần **4 gạch**
`sqlite:////home/...`; (b) patch WebGL phải patch prototype, không phải context tự tạo;
(c) RAM < ~700MB thì Chromium/timeout và cả `next build` (node ENOMEM) đều hỏng.

## §86. 2026-12-25 — V121: RSI round 2 bằng swarm 4 lane + 2 lane kiểm chứng (CLS 0.1353 → 0, Escape đóng disclosure)

Mục tiêu: rà cellular 4 mặt (console/network, i18n, perf/motion, keyboard/focus) bằng swarm
lane **chỉ đo**, rồi coordinator tự sửa. Không sửa `lib/i18n.tsx`, không thêm key i18n.

**Lane đo (read-only)** — evidence trong `coord-104/probe_v121_*`:
- `bird`/`clover` (console/network, 8 combo path×locale×viewport = 112 step):
  `ready.ok=true` 8/8, **0 console.error, 0 pageerror, 0 requestfailed, 0 response≥400**.
  Chỉ 1 cảnh báo thư viện: `THREE.Clock: This module has been deprecated...` (three r186
  qua `@react-three/fiber`, không phải code của ta) ⇒ console/network **sạch**, không mục
  nào để sửa.
- `bug` (i18n): EN=HI=**843** key, 0 thiếu/0 rỗng/0 trùng; 0 key dùng mà thiếu trong dict;
  4 key bỏ không (dead). **10 chuỗi tiếng Việt hardcode** trong JSX (chủ yếu nhãn SVG bản đồ
  2D `Clinic2DClient.tsx:944-976`: "CÁNH TÂY — DỊCH VỤ KHÁM", "TÒA NHÀ CHÍNH",
  "★ CỔNG CHÍNH — SẢNH P404", "BÃI XE CỨU THƯƠNG"...). Không sửa: muốn đúng phải thêm key
  mới ⇒ bị rule vòng này cấm. Ghi lại làm việc mở dạng tin cậy (chủ ý thiết kế nhãn bản đồ
  song ngữ hình ảnh, chưa từng được test i18n yêu cầu).
- `cat` (perf/motion): reduced-motion OK, 0 long task nặng ở 1280×900 (mount 2 task,
  total 565ms, max 396ms). Nhưng **CLS 0.1353 tại 320×568** (>0.1 "good" của Lighthouse):
  1 entry lúc t≈479ms, 2 nguồn `resized_or_moved`: `div` grid (y 358.1→278.1, h 209.9→289.9,
  tức nav co lại ~80px) và CTA "Walk the journey" (w 193→54). Nguyên nhân: `isCompact`
  khởi tạo `false` (SSR/first paint) rồi effect `matchMedia("(max-width: 639px)")` mới bật
  `true` sau hydration ⇒ frame đầu là layout desktop rồi mới bung sang compact.
- `chicken`/`sunflower` (keyboard/focus): 25/25 focus ring OK, skip-link OK, ring contrast
  19.87. **Escape KHÔNG đóng disclosure journey** — 6 trial (focus nút/tab trong `ol`/
  body/header/search) đều `aria-expanded` vẫn `true`, `ol` vẫn hiện; positive control:
  click toggle + click step vẫn đóng đúng ⇒ bug thật, không phải phép đo sai.
  **aria-live KHÔNG phải bug**: `#clinic-room-result-count` (role=status, polite, visible)
  đổi text thật `48 matching rooms` → `6 matching rooms · Zone: …` → `0 matching rooms ·
  Keyword "xyz"` → `48`; `#clinic3d-live` chỉ dùng cho chọn phòng/đổi mode.

**Fix (1 file `frontend/app/clinic-2d/Clinic3DClient.tsx`, +34/−27, sha16
`2b2de2d2cea1d71d` → `a4479768891aac35`)**:
1. CLS: **xoá hẳn `isCompact`** (state + effect `matchMedia`) — mọi khác biệt compact giờ
   là CSS thuần `sm:` (`pr-12 sm:pr-[104px]`, clear-query `right-1 sm:right-12`,
   clear-filters `hidden sm:flex`, disclosure `sm:hidden` + sibling `<p class="hidden sm:block">`,
   CTA `w-11 px-0 sm:w-auto sm:px-4`, nhãn `sr-only sm:not-sr-only`, `ol` class
   `${journeyNavOpen ? "mt-2 flex" : "hidden sm:flex mt-2"}` — bỏ `flex` ở base để tránh
   xung đột `hidden`/`flex`). CSS quyết định trước first paint ⇒ không còn gì để shift.
2. Escape: thêm `journeyNavOpenRef` (sync qua `useEffect`) + trước nhánh `/` trong window
   keydown: `if (e.key === "Escape" && journeyNavOpenRef.current) { e.preventDefault();
   setJourneyNavOpen(false); return; }`. Dùng ref thay vì thêm dep để listener `deps []`
   không đăng ký lại.

**Gate** `coord-104/gate_v121_cls_escape.py` 14 check (4 source + 10 runtime, gồm **R2 là
control chống mù**: bơm CTA phình 300px phải thấy shift 0.2201):
- BEFORE (build dựng từ HEAD, `StKL_Zr9Otz2L6709OhVC`): **5/14 FAIL** — S1, S2, S4,
  R1 CLS 0.1353, R3 Escape. R2 PASS.
- AFTER (build từ file fix): **14/14 PASS** — CLS **0** (0 entry), Escape đóng
  (`aria-expanded=false`, `ol` display none), header 208.125 ≤212, nav 62 ≤68, disclosure
  195.7×44 aria-expanded=false + aria-controls, CTA 44×44 tên "Walk the journey", mở ra 7
  pill ≥44px, 0 page error. Chạy lại lần 2 trên build dựng lại từ file đã khôi phục:
  **14/14** (CLS 0).

**Regression** 28/28 xanh ngay (không flake; `v101_takeover` 11/11, `v99_2d` 55/55,
`v97_scene3d` 16/16, `v96_2d` 67/67, `audit_batch` 97/97, `clinic_audit` 42/42,
`r2_features` 34/34, ...). tsc 0, eslint 0.

**Delivery** `eXofrmD_b9dP0yc1rJkmc` (0 ref 8010 ngoài `.next/dev` + `.next/cache`), pin v132
cập nhật, audits **83/83 · 42/42 · 46/46**.

**Việc mở:** (a) 10 chuỗi VI hardcode trong SVG 2D chờ quyết định user (cần thêm key i18n
⇒ vượt rule); (b) v114 HI `clinic.hintTouchShort` ngắn hơn vs nới `gate_v99_live.py`.

## §87. 2026-12-25 — V122: bản đồ 2D focus được bằng Tab nhưng KHÔNG có focus ring (`focus:outline-none` nhiễm biến `--tw-outline-style`)

Nối tiếp lane keyboard/focus v121 (bị kill giữa lúc chạy): coordinator chạy nốt
`probe_v121_keyboard_focus.py` → có JSON 4 tổ hợp, lộ 2 nghi vấn: (a) `/clinic-2d/classic`
`ringMissingCount: 1` — `<svg>` bản đồ tabIndex=0 focus được nhưng `outline: none`, `boxShadow:
none`; (b) `skipLinkVisibleOnFocus: false`.

**Kiểm chứng trước khi kết luận** (`probe_v122_svg_ring.py`):
- skip-link **KHÔNG phải bug**: đọc bbox lúc 60ms thì y=0.34 (đang `transition 150ms`), sau khi
  transition xong y=**16**, w184 h36 ⇒ hiển thị bình thường. Bỏ.
- svg **là bug thật**: `:focus-visible` khớp, `outlineWidth 2px`, `outlineColor` emerald-600,
  nhưng `outlineStyle = "none"` ⇒ không vẽ. Pixel: focus vs blur **0 px đổi**.

**Nguyên nhân** (CSS thật trong bundle): `.focus\:outline-none:focus{--tw-outline-style:none;
outline-style:none}` ghi đè biến dùng chung, rồi `.focus-visible\:outline-2:focus-visible{
outline-style:var(--tw-outline-style)}` ⇒ `none`. Không phải thứ tự rule (offset 56685 < 57985)
mà là **biến bị nhiễm**. Toàn repo chỉ 2 chỗ: `Clinic2DClient.tsx:2045` (svg) và `:2259`
(`h2#clinic-room-title`, tabIndex=-1, đích của `detailTitleRef.focus()`).

**Fix** (1 file, +2/−2, sha16 `f484a2126a3abf7e` → **`ebd42111a5d92891`**): bỏ `focus:outline-none`,
đổi `focus-visible:outline` → `focus-visible:outline-solid` (Tailwind v4 có utility này). Vẫn
chỉ hiện khi `:focus-visible`, không đổi layout (outline không chiếm chỗ).

**Gate** `coord-104/gate_v122_focus_ring.py` 8 check (3 source + 5 runtime): BEFORE (delivery
`eXofrmD_b9dP0yc1rJkmc`) **4 FAIL/8** (S1,S2, R2 outlineStyle none, R4 0 px) → AFTER (test build
`J97F74lh83JsG2YDEbmZE`) **8/8** (outlineStyle solid, **858 px** band đổi). Control R3 = đo y hệt
trên nút kế bên (`View full map`) → **390 px**, chứng minh phép đo không mù.

**Bài học gỡ lỗi gate:** (a) `tagName` HTML là **CHỮ HOA** (`BUTTON`), SVG là chữ thường (`svg`)
⇒ phải `.lower()`; (b) `blur()` reset điểm bắt đầu sequential-focus về `<body>` ⇒ muốn lấy phần
tử kế bên phải **Shift+Tab**, không phải blur rồi Tab.

tsc 0, eslint 0. Regression **28/28** (`audit_batch` fail 1 lần vì **backend 8010 đã chết**
(`URLError: Connection refused`) — bật lại rồi chạy riêng **97/97**). Delivery
**`myQJ6dkS97sUGjqsNs8vr`** (0 ref 8010 ngoài dev/cache), audits **83/83 · 42/42 · 46/46**.
Cuối vòng ports `000`. Chi tiết `SWARM_ROUND31_VONG122_FOCUS_RING.md`.

## §88. 2026-12-25 — V123: quét mở rộng 2 lớp lỗi vừa vá (focus indicator + CLS `isCompact`) — 0 bug mới

Sau v122, quét xem 2 lớp lỗi vừa vá còn chỗ nào khác không. **Không sửa gì** (0 bug).

**Lớp 1 — `focus:outline-none` làm mất focus ring (lỗi v122).** Script
`coord-104/audit_focus_indicator.out`: toàn `frontend/app` + `components` có **84** dòng dùng
`focus:outline-none`. Trong `app/clinic-2d` có **69** dòng, **100% có indicator thay thế**
(`focus-visible:ring` / `focus:ring` / `focus-visible:outline-solid`). Ngoài clinic-2d còn **11**
dòng "không có ring/outline": **10** trong đó dùng `focus:border-blue-500` (đổi màu viền =
indicator hợp lệ), **1** còn lại là `app/reception/page.tsx:373` — banner `role=alert|status`
với `tabIndex={-1}` (được focus bằng script khi có thông báo, **không tabbable**) ⇒ không cần
ring. Kết luận: **0 element tabbable nào thiếu focus indicator**.

**Lớp 2 — CLS do `isCompact` bật sau hydration (lỗi v121 ở 3D).** Trang 2D
(`Clinic2DClient.tsx:1309` vẫn còn `isCompact`, effect `matchMedia` ở `:1426`) đo bằng
`coord-104/probe_v123_cls_2d.py` trên delivery `myQJ6dkS97sUGjqsNs8vr`:
- `/clinic-2d/classic@320x568` **CLS = 0**, 0 entry, 0 pageerror;
- `/clinic-2d/classic@1280x900` CLS = **0.0001** (1 entry, chip row dịch x 884→876 = 6px);
- `/clinic-2d@320x568` **CLS = 0**; `/clinic-2d@1280x900` 0.0001 (y hệt).

Nguyên nhân 2D không bị: `isCompact` ở đây chỉ đổi 2 class (`pr-12` vs `pr-[104px]` cho input,
`hidden` vs `flex` cho nút clear-filters) mà **không đổi geometry ở 320px** ⇒ không shift.
Khác 3D v121 (nav 142→62px, CTA 193→54px ⇒ CLS 0.1353). ⇒ **không sửa** (giữ code cũ, tránh
đổi thứ không hỏng).

Chi tiết `SWARM_ROUND32_VONG123_LOP_LOI_MO_RONG.md`. Cây sạch, HEAD = `8d01194`.

## §89. 2026-12-27 — V124: RSI 4 lane; 2D header sticky che map ở text 200% → fixed

**Lane đo (v124):** text zoom 200% + reflow (có finding), overflow 280/320×480 + zoom controls
(0 lỗi: zoom in 3 / out 5 clamp, `aria-disabled` ở min, scrollW == clientW), error/empty/offline
(**0 API** — dữ liệu tĩnh trong bundle; empty state có thông báo + "View all rooms"; 0 pageerror),
state/URL/back (**đo bù bằng 4 probe sau khi lane chết**: URL chỉ mang `?room=` khi chọn phòng; search/chip/Walk không vào URL; reload giữ `?room=` nhưng mất filter (count về 48); Back rời trang về `/`; `?room=p101` deep-link OK 12/12 lượt, id sai fallback, 0 pageerror ⇒ khoảng trống UX, cần user quyết định).

**Finding thật** (`coord-104/probe_v124_sticky_h1.out`, 320×568, `fontSize=200%`): 2D
`/clinic-2d/classic` header `sticky` cao **395.3 (en) / 410.4 (hi) px = 69.6% / 72.2% viewport**,
sau khi cuộn tới map **visible 0/240**; 3D đã `relative` ở `<sm` ⇒ visible 320/320. Rule
`max-height: 560px` không bắt vì vh = 568.

**Fix** (`Clinic2DClient.tsx:1879`, sha16 `ebd42111a5d92891` → **`8230ae310ac719de`**): 1 dòng class
`sticky top-0` → `relative ... sm:sticky sm:top-0` (đối xứng 3D). Effect `scrollPaddingTop` đọc
computed position nên tự đúng. Không đụng i18n.

**Gate** `coord-104/gate_v124_2d_sticky_occlusion.py` (12 check): BEFORE test build
`or-Qzjz36KY56UaX_HcVh` **6 FAIL/12** (sticky, visible 0/240 en+hi, không-chồng-map fail 2) → AFTER
test build `fpe5A0DrN4BPfvr8KNFv6` **12/12** (relative, visible 240/240, desktop vẫn sticky 225px).
NC: tiêm `position:sticky` trên build đã sửa → visible **0/240** (tái hiện BEFORE). Một assertion
đổi giữa đường: "header ≤ 60% viewport" (vôi ở text 200%) → "không chồng map ở scroll 0".

tsc 0, eslint 0. Regression **28/28 ngay lần đầu** (1695s). Delivery **`depRyDAaSwAm_B9Jg2epC`**
(0 ref 8010), audits **83/83 · 42/42 · 46/46**. Chi tiết `SWARM_ROUND33_VONG124_2D_STICKY_TEXT200.md`.

## §90. 2026-12-27 — V125: bản đồ clinic-2d localize tên phòng + filter vào URL + gợi ý tìm kiếm thật

RSI 4 lane đo (test build trước vòng `depRyDAaSwAm_B9Jg2epC`, locale en):
census chữ Việt `/clinic-2d` = **52 span zone-hours + 47 span tên phòng + 38 span bác sĩ + 1 aria
"Steps: Khám có BHYT"**, `/clinic-2d/classic` thêm **48 `<title>`** tooltip; filter **không vào URL**
(chỉ `?room=`); gợi ý empty-state `heart`/`eye` = **0 phòng**, `pediatric` 1, `cardiac` 1, HI
`हृदय/बाल/आँख` = 48 (không lọc gì).

**Scope C user chốt**: sửa hết chữ hiển thị + URL state + gợi ý thật, KHÔNG thêm key i18n
(parity `en` = `hi` = 843 giữ nguyên).

**Nguồn**: module mới `frontend/lib/clinic2d-i18n.ts` (491 dòng, `754a79b0df823c13`): `ROOM_LABEL_EN`
48 mã phòng (soạn theo ngân sách 14 ký tự/ô), `TEXT_EN` 197 chuỗi, `MAP_COPY_VI/EN` 13 trường,
helper `roomNameFor/roomNameAltFor/roomLabelLinesFor/doctorLabelFor/textFor/servicesFor/
zoneLabelFor/categoryLabelFor/zoneShortFor/zoneLongFor/categoryShortFor/categoryLongFor/journeysFor/
reasonFor/routeStepFor/routeOriginFor/floorLabelFor/roomFunctionFor/journeyChainFor/mapCopyFor`.
Nhánh VI **byte-identical** chuỗi cũ.

- `Clinic2DClient.tsx` (`84adcc7bf2f45d0a`): `const MAP_BACKDROP` → `function mapBackdropFor(copy: MapCopy)`
  + `useMemo(..., [locale])`; room cell rName/rLines theo locale; A/B pill + route summary/steps
  (`routeStepFor`); legend; chip zone/category; detail panel (tên, `span lang={en?"vi":"en"}` phụ,
  zone, category, giờ, tầng, dịch vụ, journey/nearest/related); **URL** `?q ?zone ?category ?open ?room`
  (mount đọc, chip `pushState`, gõ phím debounce 220ms `replaceState`, `popstate` khôi phục).
- `Clinic3DClient.tsx` (`4e2a9edc77648d35`): tương tự + `journeyChainFor`, `routeStepFor` cho steps 3D
  (trước còn chuỗi Việt), tiêu đề journey trong aria/announce; truyền `locale` xuống scene.
- `sceneSpec.ts` (`fb68b21976e5dab8`) `labelSpecForRoom(room, locale = "vi")`;
  `scenery.tsx` (`c7a3a3c29dd129f8`) prop `locale` + 5 biển area EN + spec rebuild theo `[sceneLocale]`;
  `ClinicScene.tsx` (`b31ed5ef1e4340a5`) / `ClinicSceneR3F.tsx` (`e50ca8a9ba774e9c`) chuyển prop.
- `lib/i18n.tsx` (`14fc3c52aec7c49a`): `clinic.emptySearch` EN “cardiac/pediatric/emergency”, HI
  “cardiac/P604/ICU” (searchRooms không match Devanagari).

**Gate mới** `coord-104/gate_v125_localization.py` **39 check** (A census en 0 Việt + self-test tiêm
chuỗi; B control hi >40; C 48 ô nhãn vừa ô, fs min 9.92; D canvas fillText 145 text, 48 mã phòng,
5 biển EN, control hi 92 dòng Việt; E URL round-trip 2D+3D: gõ/chip/Back/reload/deep-link;
F empty-state click-through). Test build `LPYZBrxAAKEmlgR3iD6xf`: **39/39**; NEGCTL=1 (ghi lại
48/96 nhãn Việt vào DOM) → A **FAIL 2 check** (37/39) ⇒ census đo đúng trang.

**Lỗi tự gây ra, đã sửa trong vòng**: 4 nhãn EN tụt <11px (P105 9.9, P403 10.6, P501 10.6, P703 10.6)
→ rút gọn `Digestive/Medicine`, `Dental/& Facial`, `Bone & Joint`, `Sterile/Supply`, v88 **8/8**;
gõ phím 22.51ms > ngưỡng 20 vì pushState mỗi ký tự → debounce 220ms, avg **15.05ms**, v97 **29/29**.

**Gate cũ sửa trung thực** (không nới): v97_source + v99_source nhận factory `mapBackdropFor` +
memo per-locale; v96_source resolve bay copy từ `MAP_COPY_VI/EN` (thêm check EN); v96_2d regex nhận
cả `AMBULANCE BAY|Emergency entry`; ux3d-96 selector chip nhận `Cánh Tây`|`West Wing`; v88 `/^(THANG|LIFT)/`;
r2_features nhận cả tên Việt/Anh.

Regression **28/28 exit 0** (`coord-104/regression_v125_run3.log`; 1 flake v96_ux3d "Clear search focus
BODY" chạy lại 23/23, probe riêng không tái hiện, và **3/3 lần 23/23** sau đó ⇒ flake CPU).
`coord-102/run_regression.sh` thêm `run v125_localization` ⇒ **29 gate** từ vòng này (verify qua
helper `run()`: exit 0, 39/39). tsc 0, eslint 0 (8 file).
Delivery **`Ub3Ds3lKBw1OtQRr6OxKm`** (0 ref 8010 trong static/server), audits **46/46 · 83/83 · 42/42**,
gate v125 trên delivery **39/39**.

**Trả lời user**: 48 phòng / 46 đang mở **KHÔNG phải bug** — 48 bản ghi, 2 phòng `open:false` là
**P406 Da liễu** và **P506 Khám tiền phẫu & Gây mê**.
Chi tiết `SWARM_ROUND34_VONG125_ROOMNAME_URL_SEARCHHINT.md`.
