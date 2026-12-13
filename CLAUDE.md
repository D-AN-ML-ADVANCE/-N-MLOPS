# Project Instructions - QueueLess (Hospital-Management)

## Tech Stack
- **Frontend**: Next.js 19 (App Router), React 19, TypeScript 5, Tailwind CSS 4
- **Backend Python**: FastAPI 0.115+, SQLAlchemy 2.0, Pydantic 2.0, Uvicorn
- **Backend Rust**: Axum 0.7, Tokio 1.38, SQLx 0.8 (alternative)
- **Database**: PostgreSQL (production), SQLite (local fallback)
- **Testing**: pytest 8.0+ (56 tests), TypeScript + Next.js build
- **Deployment**: Render Blueprint (render.yaml), Cloudflare Pages

## Code Style
- **Frontend**: PascalCase components, camelCase utilities, App Router conventions
- **Python**: snake_case files/functions, PascalCase classes, FastAPI patterns
- **Rust**: snake_case files/functions, PascalCase structs/enums
- **Imports**: Absolute imports from root (`from models import...`, `from lib/api`)

## Testing
- **Run tests**: `cd backend && python -m pytest tests -q`
- **Test pattern**: `test_*.py` in `backend/tests/`, 56 tests covering OTP, tokens, priority, queue, state transitions, doctor availability, analytics
- **Frontend check**: `cd frontend && npx tsc --noEmit && npm run build`
- **Coverage**: OTP issuance/verification, duplicate registrations, full visit flow, priority dispatch, room-occupancy conflicts, requeue, daily token reset, analytics shape

## Build & Run
- **Dev Python**: `cd backend && uvicorn main:app --reload --port 8000`
- **Dev Rust**: `cd backend_rust && cargo run --release`
- **Dev Frontend**: `cd frontend && npm run dev`
- **Build Frontend**: `cd frontend && npm run build`
- **Ports**: Frontend 3000, Python API 8000, Rust API 8001 (DO NOT CHANGE)

## Project Structure
```
Hospital-Management/
├── backend/           # Python FastAPI (primary)
│   ├── models/        # SQLAlchemy models
│   ├── schemas/       # Pydantic schemas
│   ├── tests/         # 56 pytest tests
│   ├── main.py        # API routes & seeding
│   ├── auth.py        # Auth middleware
│   └── import_demo_data.py  # Historical data importer
├── backend_rust/      # Rust Axum (alternative)
├── frontend/          # Next.js 19 App Router
│   ├── app/           # Pages (sections, login, register, queue, admin, doctor, hospital, opds, privacy, verify, check-token)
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
- **Bilingual**: English/Hindi via `lib/i18n.tsx`, LanguageSwitcher component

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
- ✅ 56/56 pytest tests passing
- ✅ Next.js 19 build successful (21 static pages)
- ✅ 4 use cases functional: Patient, Staff, Hospital, Admin
- ✅ Bilingual support (English / हिन्दी)
- ✅ Role-based access control enforced server-side
- ✅ Visit state machine enforced
- ✅ Demo dataset: 1,000 visits, 52-week analytics, 110 staff, 6,552 shifts
- ✅ Dual backend (Python + Rust) compatible