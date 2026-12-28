# Onboarding Guide: QueueLess (Hospital-Management)

## Overview
QueueLess is an intelligent hospital outpatient department (OPD) queue and patient flow management system. It solves long waiting room bottlenecks, chaotic queuing, and lack of operational transparency in outpatient healthcare facilities. The system provides four role-based portals (Patient, Staff, Hospital, Admin) with real-time queue tracking, priority-aware triage, and bilingual support (English/Hindi).

## Tech Stack

| Layer | Technology | Version |
|-------|-----------|---------|
| **Frontend** | Next.js (App Router) | 19.x |
| | React | 19.x |
| | TypeScript | 5.x |
| | Tailwind CSS | 4.x |
| **Backend (Python)** | FastAPI | 0.115+ |
| | SQLAlchemy | 2.0+ |
| | Pydantic | 2.0+ |
| | Uvicorn | 0.34+ |
| | PostgreSQL (prod) / SQLite (dev) | - |
| **Backend (Rust)** | Axum | 0.7 |
| | Tokio | 1.38 |
| | SQLx | 0.8 |
| | PBKDF2-HMAC-SHA256 + JWT | - |
| **Testing** | pytest | 8.0+ |
| | httpx | 0.27+ |
| **Deployment** | Render Blueprint | render.yaml |
| | Cloudflare Pages | Next.js static export |

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                      QueueLess System                           │
├─────────────────────────────────────────────────────────────────┤
│  Frontend (Next.js 19) - Cloudflare Pages                      │
│  ├── /sections          → Portal Hub (Patient/Staff/Hospital/Admin) │
│  ├── /login/[section]   → Role-based authentication             │
│  ├── /register          → Patient OPD registration              │
│  ├── /queue/[id]        → Live queue tracking & token slip      │
│  ├── /opds              → Public OPD transparency board         │
│  ├── /admin             → Admin analytics & dataset console     │
│  ├── /doctor            → Doctor consultation & queue mgmt      │
│  ├── /hospital          → Hospital ops & department schedule    │
│  ├── /verify            → Mobile OTP verification               │
│  ├── /privacy           → Privacy policy (EN + हिन्दी)         │
│  └── /check-token       → Token lookup by phone number          │
├─────────────────────────────────────────────────────────────────┤
│  Backend (Choose One)                                           │
│  ├── Python FastAPI (Primary) - :8000                          │
│  │   ├── REST API with OpenAPI/Swagger docs                    │
│  │   ├── SQLAlchemy 2.0 ORM + Pydantic validation              │
│  │   ├── 56 automated pytest tests                             │
│  │   └── PostgreSQL (prod) / SQLite (local fallback)           │
│  └── Rust Axum (Alternative) - :8001                           │
│      ├── ~12MB RAM, 19ms cold boot, 5.9MB binary               │
│      ├── PBKDF2 password hashing + HS256 JWT                   │
│      └── Compile-time verified SQLx queries                    │
├─────────────────────────────────────────────────────────────────┤
│  Database                                                       │
│  ├── Live tables: patients, departments, doctors, users,       │
│  │   opd_schedules (scoped to hospital day)                    │
│  └── Demo tables: demo_visits, service_weekly, staff_members,  │
│      staff_shifts, demo_import_meta (historical analytics)     │
└─────────────────────────────────────────────────────────────────┘
```

## Key Directories

```
Hospital-Management/
├── backend/                    # 🐍 Python FastAPI service
│   ├── models/                 # SQLAlchemy database models
│   ├── schemas/                # Pydantic request/response schemas
│   ├── demo_data/              # Historical CSV datasets (checked in)
│   ├── tests/                  # Pytest suite (56 tests)
│   ├── main.py                 # FastAPI routes, endpoints & seeding
│   ├── auth.py                 # Auth middleware (OTP, PIN, JWT, roles)
│   ├── database.py             # DB connection & session management
│   ├── import_demo_data.py     # Idempotent historical dataset importer
│   ├── requirements.txt        # Python dependencies
│   └── .env.example            # Backend env vars template
├── backend_rust/               # ⚡ Rust Axum service
│   ├── src/
│   │   ├── auth.rs             # PBKDF2 hashing & JWT tokens
│   │   ├── db.rs               # Database pooling, migrations, seeding
│   │   ├── handlers.rs         # Complete REST endpoints
│   │   ├── models.rs           # Data models & DTOs
│   │   └── main.rs             # Axum router, CORS, server listener
│   ├── Cargo.toml              # Rust crate dependencies
│   ├── Dockerfile              # Multi-stage optimized Docker build
│   └── README.md               # Rust backend guide & benchmarks
├── frontend/                   # 🌐 Next.js Bilingual Web App
│   ├── app/                    # App Router pages & layouts
│   │   ├── page.tsx            # Sections Portal Hub (homepage)
│   │   ├── sections/           # Portal navigation directory
│   │   ├── login/[section]/    # Role-based portal authentication
│   │   ├── register/           # Patient OPD registration
│   │   ├── queue/[id]/         # Live queue tracking & token slip
│   │   ├── verify/             # Mobile OTP verification
│   │   ├── admin/              # Admin analytics & dataset console
│   │   ├── doctor/             # Doctor consultation & queue mgmt
│   │   ├── hospital/           # Hospital ops & schedule manager
│   │   ├── opds/               # Live OPD transparency board
│   │   ├── privacy/            # Privacy policy (EN + हिन्दी)
│   │   └── check-token/        # Token lookup by phone
│   ├── lib/                    # Shared utilities & API client
│   │   ├── api.ts              # API client with typed endpoints
│   │   ├── auth.ts             # Session management (patient + portal)
│   │   ├── format.ts           # Formatting utilities
│   │   └── i18n.tsx            # Bilingual i18n (English + Hindi)
│   ├── components/             # Shared React components
│   ├── package.json            # Node dependencies
│   └── .env.local.example      # Frontend env vars template
├── render.yaml                 # Render Blueprint deployment definition
├── DEPLOY_RENDER.md            # Render deployment instructions
├── DEPLOY_CLOUDFLARE.md        # Cloudflare Pages deployment guide
├── PROJECT_SYNOPSIS.md         # Academic synopsis & architecture doc
├── README.md                   # Main project documentation
└── COMPARISON_REPORT.md        # Local vs GitHub comparison report
```

## Request Lifecycle (Patient Registration Flow)

```
1. Patient opens /sections → clicks "Patient" card
   ↓
2. /login/patient → enters 10-digit mobile number
   ↓
3. POST /auth/request-otp → receives 6-digit OTP (5 min TTL)
   ↓
4. POST /auth/verify-otp → verifies OTP (5 attempts max)
   ↓
5. Receives patient_token (JWT) → session established
   ↓
6. /register → selects department & priority category
   ↓
7. POST /patients → issues daily token # (restarts at 1/day/dept)
   ↓
8. /queue/[id] → live position + estimated wait time
   ↓
9. Staff console → "Call Next" → "Start Consultation" → "Complete"
   ↓
10. Patient status: waiting → called → consulting → completed
```

## Conventions

### File Naming
- **Frontend**: PascalCase for components (`LanguageSwitcher.tsx`), camelCase for utilities (`api.ts`, `auth.ts`), kebab-case for pages (`page.tsx` in route directories)
- **Backend Python**: snake_case for files (`main.py`, `auth.py`, `database.py`), PascalCase for classes (`Patient`, `Department`), snake_case for functions
- **Backend Rust**: snake_case for files (`auth.rs`, `handlers.rs`), PascalCase for structs/enums, snake_case for functions

### Code Patterns
- **Error handling**: FastAPI HTTPException with status codes (401, 403, 404, 409, 422, 429)
- **Auth**: JWT tokens with role claims, double-check on every protected route (`require_role`, `require_patient_token`, `claims_may_access`)
- **State machine**: Visit status transitions enforced server-side (`waiting` → `called` → `consulting` → `completed` / `skipped` / `cancelled`)
- **Idempotency**: Daily token reset, demo data import with natural keys
- **Day-scoping**: All live queue operations scoped to hospital day (IST) — stale visits cannot block today

### Async Patterns
- **Python**: FastAPI async/await with SQLAlchemy sync (thread pool for DB)
- **Rust**: Axum + Tokio async/await with SQLx compile-time verified queries
- **Frontend**: React hooks + fetch API with centralized `api.ts` client

### Test Patterns
- **Backend**: pytest with throwaway SQLite database, 56 tests covering OTP, tokens, priority, queue, state transitions, doctor availability, analytics
- **Frontend**: TypeScript check (`npx tsc --noEmit`) + production build (`npm run build`)

### Git Conventions
- No git history locally (local is not a git repo)
- Remote: GitHub WARRIORXR/Hospital-Management, commit `ef01731` "Update live deployment URLs in README and configs"
- Line endings: Local CRLF, Remote LF (no content differences)

## Common Tasks

| Task | Command |
|------|---------|
| **Run Python Backend** | `cd backend && python -m venv venv && source venv/bin/activate && pip install -r requirements.txt && uvicorn main:app --reload --port 8000` |
| **Run Rust Backend** | `cd backend_rust && cargo run --release` |
| **Run Frontend** | `cd frontend && npm install && npm run dev` |
| **Run Tests (Python)** | `cd backend && pip install -r requirements-dev.txt && python -m pytest tests -q` |
| **TypeScript Check** | `cd frontend && npx tsc --noEmit` |
| **Build Frontend** | `cd frontend && npm run build` |
| **Import Demo Data** | `cd backend && python import_demo_data.py` |
| **Import Demo Data (reset)** | `cd backend && python import_demo_data.py --reset` |
| **Check Health** | `curl http://127.0.0.1:8000/health` |
| **Swagger Docs** | `http://127.0.0.1:8000/docs` |

## Where to Look

| I want to... | Look at... |
|--------------|------------|
| Add an API endpoint | `backend/main.py` |
| Add a database model | `backend/models/` + `backend/schemas/` |
| Add a UI page | `frontend/app/` (App Router) |
| Add a React component | `frontend/components/` |
| Add a test | `backend/tests/` (matching source path) |
| Change auth logic | `backend/auth.py` |
| Change i18n translations | `frontend/lib/i18n.tsx` |
| Modify queue algorithm | `backend/main.py` (PRIORITY_ORDER, call_next) |
| Configure deployment | `render.yaml`, `DEPLOY_RENDER.md`, `DEPLOY_CLOUDFLARE.md` |
| Add demo data | `backend/demo_data/*.csv` + `import_demo_data.py` |

## Ports (Do Not Change - Per User Requirement)
- **Frontend**: `http://localhost:3000` (Next.js dev server)
- **Python Backend**: `http://127.0.0.1:8000` (FastAPI + Uvicorn)
- **Rust Backend**: `http://127.0.0.1:8001` (Axum, if running)
- **Swagger**: `http://127.0.0.1:8000/docs`

## Default Credentials (Development)
| Section | Code | PIN |
|---------|------|-----|
| Admin | ADM-001 | 123456 |
| Hospital | HOSP-001 | 123456 |
| Staff | DR-101 | 123456 |

## Key Features Verified
- ✅ 56 pytest tests passing
- ✅ Next.js 19 build successful (21 static pages)
- ✅ 4 use cases functional: Patient, Staff, Hospital, Admin
- ✅ Bilingual support (English / हिन्दी)
- ✅ Role-based access control (double-checked server-side)
- ✅ Visit state machine enforced
- ✅ Demo dataset: 1,000 visits, 52-week analytics, 110 staff, 6,552 shifts
- ✅ Dual backend (Python + Rust) compatible