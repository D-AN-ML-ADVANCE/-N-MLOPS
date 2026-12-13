@../../CLAUDE.md

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Frontend-Specific Conventions

### App Router Structure
- Pages in `app/` directory with `page.tsx` files
- Dynamic routes: `app/queue/[id]/page.tsx`, `app/login/[section]/page.tsx`
- Shared layouts: `app/layout.tsx`
- Client components: Use `"use client"` directive at top

### Key Libraries
- **API Client**: `lib/api.ts` - centralized fetch with typed endpoints
- **Auth**: `lib/auth.ts` - patient + portal session management (localStorage + JWT)
- **i18n**: `lib/i18n.tsx` - bilingual (English/Hindi) with LanguageSwitcher
- **Format**: `lib/format.ts` - formatting utilities

### Components
- Shared in `components/` (LanguageSwitcher, etc.)
- Use Tailwind CSS 4.x classes
- Lucide React icons

### State Management
- React hooks (`useState`, `useEffect`, custom hooks)
- Session persistence via localStorage (patient_token, portal_token)
- Hydration handling with `useHydrated` hook

### Build & Dev
- **Dev**: `npm run dev` (Turbopack) → `http://localhost:3000`
- **TypeCheck**: `npx tsc --noEmit`
- **Build**: `npm run build` (static export for Cloudflare Pages)
- **Port**: 3000 (DO NOT CHANGE per user requirement)

### Routes
| Route | Purpose |
|-------|---------|
| `/` | Sections Portal Hub (homepage) |
| `/sections` | Portal navigation directory |
| `/login/[section]` | Role-based auth (patient/staff/hospital/admin) |
| `/register` | Patient OPD registration |
| `/queue/[id]` | Live queue tracking & token slip |
| `/admin` | Admin analytics & dataset console |
| `/doctor` | Doctor consultation & queue mgmt |
| `/hospital` | Hospital ops & schedule manager |
| `/opds` | Public OPD transparency board |
| `/verify` | Mobile OTP verification |
| `/privacy` | Privacy policy (EN + हिन्दी) |
| `/check-token` | Token lookup by phone number |