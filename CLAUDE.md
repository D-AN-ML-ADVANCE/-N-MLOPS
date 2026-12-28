# Project Instructions - QueueLess (Hospital-Management)

## Tech Stack
- **Frontend**: Next.js 16.3.5 (App Router), React 19, TypeScript 5, Tailwind CSS 4
- **Backend Python**: FastAPI 0.115+, SQLAlchemy 2.0, Pydantic 2.0, Uvicorn
- **Backend Rust**: Axum 0.7, Tokio 1.38, SQLx 0.8 (alternative backend being hardened: auth/guards/response shapes; historical benchmark figures predate hardening and are not re-measured)
- **Database**: PostgreSQL (production), SQLite (local fallback)
- **Testing**: pytest 8.0+ (182 tests collected, đo ngày 2026-12-13 via `pytest --collect-only`), TypeScript + Next.js build
- **Deployment**: Render Blueprint (render.yaml), Cloudflare Pages

## Code Style
- **Frontend**: PascalCase components, camelCase utilities, App Router conventions
- **Python**: snake_case files/functions, PascalCase classes, FastAPI patterns
- **Rust**: snake_case files/functions, PascalCase structs/enums
- **Imports**: Absolute imports from root (`from models import...`, `from lib/api`)

## Testing
- **Run tests**: `cd backend && python -m pytest tests -q`
- **Test pattern**: `test_*.py` in `backend/tests/`, 182 tests (đo ngày 2026-12-13) covering OTP, tokens, priority, queue, state transitions, doctor availability, analytics
- **Frontend check**: `cd frontend && ./node_modules/.bin/tsc --noEmit && ./node_modules/.bin/next build && ./node_modules/.bin/eslint app components lib` (use the local binaries; `npx` is unreliable in this environment)
- **Coverage**: OTP issuance/verification, duplicate registrations, full visit flow, priority dispatch, room-occupancy conflicts, requeue, daily token reset, analytics shape

## Build & Run
- **Dev Python**: `cd backend && uvicorn main:app --reload --port 8000`
- **Dev Rust**: `cd backend_rust && cargo run --release`
- **Dev Frontend**: `cd frontend && npm run dev`
- **Build Frontend**: `cd frontend && ./node_modules/.bin/next build` (production build must NOT set `NEXT_PUBLIC_API_URL`; that env is for local test builds pointing at the DB-copy backend on port 8010)
- **Ports**: Frontend 3000, Python API 8000, Rust API 8001 (DO NOT CHANGE)

## Project Structure
```
Hospital-Management/
├── backend/           # Python FastAPI (primary)
│   ├── models/        # SQLAlchemy models
│   ├── schemas/       # Pydantic schemas
│   ├── tests/         # 182 pytest tests (đo ngày 2026-12-13)
│   ├── main.py        # API routes & seeding
│   ├── auth.py        # Auth middleware
│   └── import_demo_data.py  # Historical data importer
├── backend_rust/      # Rust Axum (alternative backend being hardened)
├── frontend/          # Next.js 16 App Router
│   ├── app/           # Pages (sections, login, register, queue, admin, doctor, hospital, opds, privacy, verify, check-token, journey, reception, reception/twin, admin/rooms, doctor/room, clinic-2d, clinic-2d/classic)
│   ├── lib/           # api.ts, auth.ts, i18n.tsx, format.ts
│   └── components/    # Shared React components
├── render.yaml        # Render Blueprint
└── DEPLOY_*.md        # Deployment guides
```

## Conventions
- **Auth**: JWT tokens with role claims, double-checked on every route (`require_role`, `require_patient_token`, `claims_may_access`)
- **State machine**: `waiting` → `called` → `consulting` → `completed` / `skipped` / `cancelled` (server-enforced)
- **Day-scoping**: All live operations scoped to hospital day (IST) — stale visits cannot block today
- **Priority order**: emergency(1) > elderly/pregnant(2) > follow_up(3) > regular(4)
- **Idempotency**: Daily token reset, demo import with natural keys
- **Bilingual**: English/Hindi via `lib/i18n.tsx`, LanguageSwitcher component (on every page, public and staff consoles)

## Frontend quality bar (enforced since 2026-12-19)
- **Accessibility**: `<SkipLink />` first focusable on every page, exactly one `<main id="main">`, heading order,
  `type="button"` for non-submit buttons, `htmlFor`/`id` pairing, `aria-live` only where it helps, touch targets >= 44px,
  no native `window.confirm/alert/prompt` (inline confirmation with focus return instead).
- **Palette**: semantic tokens only (`text-ink`, `text-ink-subtle` (4.76:1), `text-ink-muted`, `bg-primary`, ...).
  Do not reintroduce `text-slate-400` (2.63:1) or `bg-emerald-600 text-white` (3.65:1); text contrast >= 4.5, UI >= 3.0.
- **i18n**: every visible string goes through `t("...")`; keys must exist in BOTH `en` and `hi` with identical
  placeholders. `lib/i18n.tsx` currently holds 843 keys (EN=HI) and is owned by the coordinator: do not add or edit
  keys from a feature change without asking.
- **Layout**: no horizontal scroll at 320/360/390/414 px in EN and HI; long unbroken user input must wrap
  (`[overflow-wrap:anywhere]` + `min-w-0` on grid/flex items); check `documentElement.scrollWidth === clientWidth`.
- **Errors**: map network/timeout failures to localized copy via `isNetworkError` / `isTimeoutError` from `lib/api.ts`
  (`login.errorUnreachable`, `common.errorTimeout`); keep server messages for real HTTP errors.
- **Metadata**: every route has its own server layout metadata (title/canonical/og) and robots coverage.
- **Verification**: browser-driven checks (Chromium + Playwright against a backend running on a COPY of `queueless.db`,
  port 8010, `OTP_DEBUG=true`) are the acceptance loop; static gates alone are not enough for UI changes.

## Default Credentials (Development)
| Section | Code | PIN |
|---------|------|-----|
| Admin | ADM-001 | 123456 |
| Hospital | HOSP-001 | 123456 |
| Staff | DR-101 | 123456 |

## Key Files for Common Changes
- **Add API endpoint**: `backend/main.py`
- **Add DB model**: `backend/models/` + `backend/schemas/`
- **Add UI page**: `frontend/app/`
- **Add React component**: `frontend/components/`
- **Change auth**: `backend/auth.py`
- **Change translations**: `frontend/lib/i18n.tsx`
- **Modify queue algorithm**: `backend/main.py` (PRIORITY_ORDER, call_next)
- **Configure deployment**: `render.yaml`, `DEPLOY_RENDER.md`, `DEPLOY_CLOUDFLARE.md`

## Verified Status
- ✅ 182 tests collected (đo ngày 2026-12-13); full suite green at last full run (coordinator-run: 181 passed / 1 skipped)
- ✅ Next.js 16 build successful (24 prerendered pages, build `MXc-YcL3GhcjBf6DaI9MK`): tsc 0, eslint 0,
  23/23 pages with skip link + `<main id="main">`; 843 i18n keys (EN=HI), 1115 `t()` call sites resolving, 0 `window.confirm`
- ✅ 4 use cases functional: Patient, Staff, Hospital, Admin
- ✅ Bilingual support (English / हिन्दी)
- ✅ Role-based access control enforced server-side
- ✅ Visit state machine enforced
- ✅ Demo dataset: 1,000 visits, 52-week analytics, 110 staff, 6,552 shifts
- ✅ Dual backend (Python primary + Rust alternative being hardened: IST day-boundary parity via `today_start_utc`, tracing warnings on DB read-path fallbacks, composite day indexes in `db.rs`, demo parity — 5 additive `demo_*` tables in `db.rs` and a real-data `demo_overview` mirroring Python incl. the shifts-only availability guard, deduped single `current_token_for_department`, `queue_status` IST ghost guard, 21 cargo tests, `cargo check` 0 warnings; known minor deviation: Rust `round1` is half-away-from-zero vs Python banker's rounding, differing only at exact .05 boundaries. Rust parity/performance figures beyond these remain historical, not re-verified)