# UI-HOME vòng70 — heading outline + link/button names

2026-12-17 11:12–11:19Z. Static inspection only (**NO_BROWSER**): no rendering,
no accessibility tree.

Harness (new): `$JCODE_SCRATCH_DIR/home70/home70_headings.cjs` — `node --check`
OK, exit 0 after the fix.

## 1. Measured before

| file | h1 | outline | level skips | empty/icon headings |
|---|---|---|---|---|
| app/page.tsx | 1 | h1(sections.title)@154 → h2(card title)@194 | 0 | 0 |
| app/sections/page.tsx | 1 | h1(sections.title)@148 → h2(card title)@188 | 0 | 0 |
| app/login/[section]/page.tsx | 0 | none (pass-through, renders `<SectionLoginClient />`) | 0 | 0 |
| SectionLoginClient.tsx | 1 | h1(TITLE_KEYS[section])@186 | 0 | 0 |
| app/not-found.tsx | 1 | h1(notFound.title)@49 | 0 | 0 |

- One `h1` per **rendered** page (4 pages); the login wrapper has none by design
  and must stay at 0, otherwise the page would have two `h1`s.
- The `h2` at page:194 / sections:188 sits inside `SECTIONS.map(...)`, so it
  renders 4 times, always level 2 — no skip.
- No heading is empty and none is icon-only; the "404" numeral is a `<p>`, not a
  heading.

Duplicate control names (WCAG 2.4.4 / 2.5.3):

| file | name | count | positions |
|---|---|---|---|
| app/page.tsx | "Sign out" (`login.signOut`) | 2 | 224 (patient card), 256 (portal card) |
| app/sections/page.tsx | "Sign out" | 2 | 218 (patient card), 250 (portal card) |

This is reachable: portal session and patient session live in separate storage,
so a user can hold both at once and see two identical "Sign out" buttons that do
**different** things (`clearPatientSession` vs `clearPortalSession`).

## 2. Fix (4 attributes, visible text untouched)

Each sign-out button now carries a contextual accessible name built only from
existing keys:

```
patient card: aria-label={`${t("login.signOut")}: ${t("sections.patient.title")}`}
portal card:  aria-label={`${t("login.signOut")}: ${t(section.titleKey)}`}
```

- Names become "Sign out: Patient queue" / "Sign out: Staff portal" (per card).
- WCAG 2.5.3 still holds: the visible text "Sign out" is the prefix of the
  accessible name.
- No i18n key added: `login.signOut`, `sections.patient.title` and the
  `section.titleKey` values already exist (parity stays 310; the home/sections
  literal set stays 37 because `sections.patient.title` was already a literal in
  the `SECTIONS` array).
- No visible text, class, DOM structure or behaviour changed.

## 3. Measured after

| check | before | after |
|---|---|---|
| h1 per rendered page | 1 | 1 |
| heading level skips | 0 | 0 |
| empty / icon-only headings | 0 | 0 |
| indistinguishable duplicate names | 2 files (2 each) | **0** |

`PROBLEMS: none → RESULT:PASS`.

## 4. Harness fixes recorded

- Accessible names now honour `aria-label` (literal or template) instead of only
  the element's children; without that the fix would have been invisible to the
  census.
- The pass-through wrapper `app/login/[section]/page.tsx` is declared explicitly
  as "0 h1 by design" in the script (and asserted to stay 0) rather than being
  silently exempted.

## 5. Verification

- `home70_headings.cjs` → PASS (0 problems).
- `home68_skiplink.cjs` → 15/15 checks + 15/15 mutation controls, exit 0.
- `home69_cls.cjs` → `missingDimensions=0 missingAlt=0 unreservedAsyncBlocks=0`.
- `home68-regression.cjs` → `GATE_EXIT:0`: `REGRESSION 15/15`, `AUDIT57 5/5`,
  `AUDIT58 6/6` (31 sinks, href 22), `AUDIT59 7/7`, `AUDIT61 6/6` (47 entries,
  0 dead), `A1` en=hi=310, `A3` 37, `A13` 0 hardcoded text.
- `./node_modules/.bin/tsc --noEmit` → **0**, 43.12 s.
- `./node_modules/.bin/eslint` (5 owned files) → **0**, 34.06 s.
- `.next/lock` absent; no `next build` run by this lane.

## 6. Hashes

| file | v69 | v70 |
|---|---|---|
| app/page.tsx | f740bc3a | **71173454** |
| app/sections/page.tsx | a3d4ce9d | **a2d46939** |
| app/login/[section]/page.tsx | db92700d | db92700d (untouched) |
| SectionLoginClient.tsx | c603aada | c603aada (untouched) |
| app/not-found.tsx | 71c43cda | 71c43cda (untouched) |
| app/layout.tsx | afbc9291 | afbc9291 (read-only) |
| lib/i18n.tsx | ef04f42f | ef04f42f (A11y's file) |

**Build:** 2 files changed — `app/page.tsx`, `app/sections/page.tsx` (one
`aria-label` attribute added to each of the two sign-out buttons per file).
