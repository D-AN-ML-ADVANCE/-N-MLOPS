# FOUND v127 — metadata per route (title / description / openGraph / canonical)

Lane UI-FOUNDATION · 2026-12-18 15:0x +07:00 · repo `frontend/` (no git, no browser, no build)

## Authorized scope, and what was actually found

The brief said "14/16 page-route dùng title mặc định, 0 canonical, 0 OG riêng". Measured on the
real tree: **14 page routes** (not 16) — `app/clinic-2d/classic` was added by another lane after
the brief was written. BEFORE: **3 own titles** (`/clinic-2d`, `/clinic-2d/classic`, `/privacy`),
**11 default**, **1 canonical**, **1 own og:url**. `/queue/active` in the brief does not exist as a
folder; it is the single static param of `/queue/[id]`.

## What was changed (12 new files + 1 metadata-only edit)

New `layout.tsx` (server, metadata only, `return children`) for:
`admin, check-token, doctor, hospital, opds, register, sections, verify` (static metadata),
`login/[section]` and `queue/[id]` (async `generateMetadata` from `params`, per role / per id),
plus `privacy` and `clinic-2d` (canonical + og only; those pages own their title/description).

`app/layout.tsx`: added `alternates: { canonical: "/" }` only. Nothing else touched
(hash `afbc9291` → `b80ab364`). No page.tsx of any other lane was edited. No i18n key added, no
`next build`, `.next/lock` absent throughout.

Why nested layouts: every one of those pages is a `"use client"` component, so it cannot export
`metadata`. A parent server layout is the only legal place.

Why canonical in every segment: Next replaces `alternates` and `openGraph` wholesale (verified in
`next/dist/lib/metadata/resolve-metadata.js:177`), so a child that defines them never inherits the
root's `/`. Every route therefore declares its own; only `app/not-found.tsx` inherits `/` (it is a
404, and `robots.ts` keeps error URLs out of crawl paths).

## Proof

`HANDOFF_SWARM_RESET_2026-12-16/found_v127_meta.mjs` — resolves the chain root layout → nested
layouts → page with Next's real merge rules, and for dynamic segments **transpiles the layout with
the project TypeScript and calls the real `generateMetadata`** for every param in the page's
`generateStaticParams`.

`found_v127_meta_exec.mjs` — same execution path, with assertions: **123/123 PASS**
(10 static layouts + 4 login sections + 1 queue id + root source assertions), all titles unique,
all canonicals unique, every og:url equal to its own route.

`found_v127_control.mjs` (source audit) **5/5 PASS**, `found_v127_exec_control.mjs`
(harness sensitivity, tampered tree copies) **4/4 PASS** — duplicate title, dropped canonical and
wrong og:url each turn the harness red.

| metric | BEFORE | AFTER |
|---|---|---|
| own title | 3/14 | 16/17 rendered (only `/` keeps the site default) |
| own description | 3 | 16 |
| canonical | 1 | 17/17 |
| own og:url | 1 | 16 |
| duplicate titles | 17× the same default | none |

`tsc --noEmit` whole project **EXIT 0** (48 s) · `eslint` on the 13 touched files **EXIT 0** (57 s)
· content guard `FILES=54 STRING_LITERALS=8059` **OK**.

## Hashes

| file | hash |
|---|---|
| `app/layout.tsx` | `afbc9291` → **`b80ab364`** (metadata only) |
| `app/admin/layout.tsx` | `53453bf3` |
| `app/check-token/layout.tsx` | `ffd9db50` |
| `app/clinic-2d/layout.tsx` | `d8832a68` |
| `app/doctor/layout.tsx` | `dcb0b806` |
| `app/hospital/layout.tsx` | `18a255f5` |
| `app/login/[section]/layout.tsx` | `fb6440f4` |
| `app/opds/layout.tsx` | `07685bab` |
| `app/privacy/layout.tsx` | `f5b158be` |
| `app/queue/[id]/layout.tsx` | `cc3e14d3` |
| `app/register/layout.tsx` | `56d2c5e1` |
| `app/sections/layout.tsx` | `04c01e7d` |
| `app/verify/layout.tsx` | `77de0aa5` |

Owned lib files unchanged: `lib/api.ts` `bf2a81af`, `lib/auth.ts` `830e70c9`, `lib/format.ts`
`c5259054`, `app/robots.ts` `d6bbaba6`, `app/sitemap.ts` `e259d5f0`, `app/error.tsx` `76205b89`,
`app/global-error.tsx` `9501580e`.

## For the coordinator to confirm in the build (not claimed by this lane)

1. Emitted HTML per route: `<title>` differs, one `<link rel="canonical">` with the route's own URL,
   `og:url` = route. `/login/*` and `/queue/active` are static params, so 6 HTML files.
2. Known limitation, declared not fixed: metadata copy is English for all routes (the app switches
   language client-side; there is no per-route `hreflang` to emit).
3. `lib/i18n.tsx` changed under this lane at **15:04:26** (`285c2e02` → `31f95585`) by another lane;
   I did not touch it. The tsc/eslint runs above happened after that edit (15:05) and were clean.
