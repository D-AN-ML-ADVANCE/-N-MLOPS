# Migration Guide: ZCode → OMP + JCode

**Project:** Hospital Management System (QueueLess)  
**Date:** 2026-12-01  
**Current ZCode location:** `C:\Users\tien2004\.zcode` (~1.2 GB)  
**OMP binary:** `D:\ScoopApps\scoop\persist\bun\bin\omp.exe` (already installed)  
**JCode binary:** Not installed separately — JCode IS OMP desktop (same binary, `jcode` symlink would point to `omp`)

---

## ⚡ TL;DR Quick Start

```bash
# 1. Backup ZCode data you want to keep
cp -r ~/.zcode/cli/memories ~/zcode-memories-backup

# 2. Remove ZCode
rm -rf ~/.zcode
# (Optional) Remove ZCode CLI if installed via scoop/npm
# scoop uninstall zcode  OR  npm uninstall -g @zcode/cli

# 3. OMP is already installed at: D:\ScoopApps\scoop\persist\bun\bin\omp.exe
# Verify:
omp --version

# 4. Add OMP to PATH permanently (if not already)
# Scoop should have done this. If not:
# setx PATH "%PATH%;D:\ScoopApps\scoop\persist\bun\bin"

# 5. Run OMP desktop (this IS JCode):
omp
# or if you want a jcode alias:
# New-Item -ItemType SymbolicLink -Path "D:\ScoopApps\scoop\persist\bun\bin\jcode.exe" -Target "D:\ScoopApps\scoop\persist\bun\bin\omp.exe"

# 6. Open project in OMP:
omp D:\Hospital-Management-main\Hospital-Management-main
```

---

## 1. What You're Removing (ZCode)

### Directories to Delete
| Path | Size | Contents |
|------|------|----------|
| `C:\Users\tien2004\.zcode\` | ~1.2 GB | All ZCode config, skills, cache, memories, plugins |
| `C:\Users\tien2004\.claude\skills\` | — | ZCode-installed skills (some overlap with OMP) |

### What You'll Lose (Backup First!)
```bash
# Backup these BEFORE deleting:
~/zcode-backup/
├── memories/           # Project memories, checkpoints, session history
├── skills/             # Any custom skills you wrote
├── plugins/            # Local plugin installations
└── cli/memories/       # Agent-memory plugin data (if used)
```

### What Stays (Project Files)
- `D:\Hospital-Management-main\Hospital-Management-main\` — **untouched**
- All source code, tests, configs, checkpoints

---

## 2. OMP + JCode Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    OMP (Open Model Platform)                │
│  Single binary: omp.exe  ←  JCode desktop IS this binary   │
├─────────────────────────────────────────────────────────────┤
│  Config:     ~/.omp/                    (auto-created)     │
│  Skills:     ~/.omp/plugins/cache/        (marketplace)    │
│  Agents:     ~/.omp/agent/                (agent DB)       │
│  Marketplace: ~/.omp/marketplaces.json    (37 sources)     │
├─────────────────────────────────────────────────────────────┤
│  JCode Config: ~/.jcode/                (already exists)   │
│  JCode Skills: ~/.jcode/skills/         (synced from OMP)  │
└─────────────────────────────────────────────────────────────┘
```

**Key Insight:** OMP and JCode share the same binary. JCode is the desktop app wrapper; OMP is the CLI. Running `omp` launches the TUI; running `omp <path>` opens the project in the desktop UI (JCode).

---

## 3. Step-by-Step Migration

### Step 1: Backup ZCode Data (5 min)

```powershell
# PowerShell (Run as Admin for symlinks)
$backup = "$env:USERPROFILE\zcode-backup-$(Get-Date -Format 'yyyyMMdd')"
New-Item -ItemType Directory -Path $backup

# Memories & checkpoints
Copy-Item "~\.zcode\cli\memories" "$backup\memories" -Recurse -Force

# Custom skills (if any)
Copy-Item "~\.zcode\skills" "$backup\skills" -Recurse -Force -ErrorAction SilentlyContinue

# Agent-memory plugin data (if used agent-memory plugin)
Copy-Item "~\.zcode\cli\plugins\cache\agentmemory" "$backup\agentmemory" -Recurse -Force -ErrorAction SilentlyContinue

Write-Host "Backup saved to: $backup"
```

### Step 2: Uninstall ZCode CLI

```powershell
# If installed via Scoop
scoop uninstall zcode

# If installed via npm
npm uninstall -g @zcode/cli

# If installed via standalone installer
# Check "Add/Remove Programs" for "ZCode" or "zcode"
```

### Step 3: Remove ZCode Config Directory

```powershell
# THIS IS IRREVERSIBLE - confirm backup first!
Remove-Item "~\.zcode" -Recurse -Force

# Also clean up ZCode skills from .claude (if you used ZCode with Claude Code)
Remove-Item "~\.claude\skills" -Recurse -Force -ErrorAction SilentlyContinue
```

### Step 4: Verify OMP Installation

```powershell
# Check binary
omp --version
# Should show something like: omp 0.6.5 (or newer)

# Check config directory exists
ls ~/.omp

# Check marketplace sync (37 marketplaces already configured)
cat ~/.omp/marketplaces.json | jq '.marketplaces | length'
# Should output: 37
```

### Step 5: Sync Skills from ZCode → OMP

**Option A: Re-install from Marketplace (Recommended — cleanest)**

```bash
# Core skills you used in this project:
omp skill install e2e
omp skill install playwright-best-practices
omp skill install agent-browser
omp skill install find-docs
omp skill install codebase-onboarding
omp skill install qodo-codebase-wisdom
omp skill install debugging-toolkit
omp skill install performance-optimization
omp skill install planning-and-task-breakdown
omp skill install chief-of-staff

# Healthcare-specific (from ecc marketplace)
omp skill install healthcare-cdss-patterns
omp skill install healthcare-emr-patterns
omp skill install healthcare-phi-compliance

# Next.js / React skills
omp skill install nextjs-turbopack
omp skill install react-patterns
omp skill install typescript-patterns
```

**Option B: Copy from backup (if you had custom skills)**

```bash
# Only for skills NOT in marketplace
cp -r ~/zcode-backup-YYYYMMDD/skills/* ~/.omp/plugins/cache/
# Then restart OMP to re-index
```

### Step 6: Configure OMP for This Project

```bash
cd "D:\Hospital-Management-main\Hospital-Management-main"

# Create OMP project config (optional but recommended)
cat > .omp-project.yml << 'EOF'
project:
  name: "hospital-management"
  type: "typescript"
  framework: "nextjs"
  
scripts:
  dev: "cd frontend && NEXT_PUBLIC_API_URL=http://127.0.0.1:8001 pnpm dev --port 3000"
  backend: "cd backend && python -m uvicorn main:app --host 127.0.0.1 --port 8001"
  edge: '"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --remote-debugging-port=9223 --headless --disable-gpu'
  test:e2e: "npx e2e run tests/patient-registration.e2e.ts --headed --action-timeout 15000 --retries 0"
  test:all: "npx e2e run tests/ --headed --action-timeout 15000 --retries 0"

ports:
  frontend: 3000
  backend: 8001
  edge-cdp: 9223

env:
  NEXT_PUBLIC_API_URL: "http://127.0.0.1:8001"
EOF
```

### Step 7: Open Project in OMP (JCode Desktop)

```bash
# Terminal mode (TUI)
omp "D:\Hospital-Management-main\Hospital-Management-main"

# Desktop mode (JCode UI) — same command, detects GUI context
# Or explicitly:
omp --desktop "D:\Hospital-Management-main\Hospital-Management-main"
```

---

## 4. Running E2E Tests on OMP/JCode

### Prerequisites (same as before)
```bash
# 1. Start backend (port 8001)
cd backend && python -m uvicorn main:app --host 127.0.0.1 --port 8001

# 2. Start frontend (port 3000 - REQUIRED for API detection)
cd frontend && NEXT_PUBLIC_API_URL=http://127.0.0.1:8001 pnpm dev --port 3000

# 3. Start Edge CDP (port 9223)
"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --remote-debugging-port=9223 --headless --disable-gpu
```

### Run Tests via OMP

```bash
# In project root
omp run test:e2e

# Or directly (same as before)
npx e2e run tests/patient-registration.e2e.ts --headed --action-timeout 15000 --retries 0

# Run all 4 portal tests
npx e2e run tests/ --headed --action-timeout 15000 --retries 0
```

### Using OMP Skills for E2E

```bash
# Install e2e skill (if not already)
omp skill install e2e

# Use skill commands
/e2e          # Opens e2e skill UI
/e2e run      # Run tests
/e2e debug    # Debug with traces
/e2e explore  # Bug bash mode
```

---

## 5. Configuration Mapping: ZCode → OMP/JCode

| ZCode | OMP/JCode | Notes |
|-------|-----------|-------|
| `~/.zcode/` | `~/.omp/` + `~/.jcode/` | Split: CLI config + Desktop config |
| `~/.zcode/skills/` | `~/.omp/plugins/cache/` | Marketplace-managed |
| `~/.zcode/cli/memories/` | `~/.omp/agent/` + `~/.jcode/sessions/` | Agent DB + session history |
| `~/.zcode/plugins/` | `~/.omp/plugins/` | Unified plugin system |
| `AGENTS.md` | `AGENTS.md` | **Same file — works in both** |
| `CLAUDE.md` | `CLAUDE.md` | **Same file — works in both** |
| `.zcode/AGENTS.md` | `.omp/AGENTS.md` | Project-level instructions |
| `e2e.config.ts` | `e2e.config.ts` | **Unchanged — standard Playwright/e2e** |
| `package.json` scripts | `.omp-project.yml` scripts | Optional OMP project config |

### Key Config Files to Keep (Unchanged)
```
D:\Hospital-Management-main\Hospital-Management-main\
├── e2e.config.ts          ← Edge CDP config, port 3000
├── package.json           ← npm scripts
├── tests/                 ← All 7 E2E tests
├── E2E_CHECKPOINT.md      ← Your checkpoint
├── frontend/
│   ├── lib/api.ts         ← Port 3000 detection logic
│   └── next.config.ts     ← Turbopack config
└── backend/
    └── main.py            ← FastAPI, PORTAL_SEEDS
```

---

## 6. OMP/JCode Specific Advantages for This Project

### 1. Agent Memory Persistence (ruflol/agentmemory)
```bash
omp skill install agentmemory
# Provides: persistent memory across sessions, semantic search
# Replaces: ZCode's agent-memory plugin
```

### 2. Built-in E2E Skill (Vercel's @e2e-dev/web)
```bash
omp skill install e2e
# Native integration with Edge CDP, traces, screenshots
# Replaces: Manual npx e2e calls
```

### 3. Swarm/Parallel Testing
```bash
# Run tests in parallel across agents
omp swarm "run all e2e tests and compare results"
```

### 4. Marketplace with 37 Sources (already configured)
- `claude-code-skills` — 200+ skills
- `ecc` — Everything Claude Code (healthcare, patterns, etc.)
- `trailofbits` — Security, FP-check, mutation testing
- `ruflo` — Agent memory, DAA, swarm, goals
- `agentmemory` — Persistent memory
- And 32 more...

---

## 7. Verification Checklist

After migration, verify each item:

### Infrastructure
- [ ] `omp --version` shows version ≥ 0.6.5
- [ ] `ls ~/.omp/plugins/cache/ | grep -E "e2e|playwright|healthcare"` shows skills
- [ ] Backend starts on 8001: `curl http://127.0.0.1:8001/health`
- [ ] Frontend starts on 3000: `curl http://localhost:3000`
- [ ] Edge CDP responds: `curl http://127.0.0.1:9223/json/version`

### E2E Tests
- [ ] `npx e2e run tests/patient-registration.e2e.ts --headed --action-timeout 15000 --retries 0` → PASS
- [ ] `npx e2e run tests/staff-portal.e2e.ts --headed --action-timeout 15000 --retries 0` → PASS
- [ ] `npx e2e run tests/hospital-portal.e2e.ts --headed --action-timeout 15000 --retries 0` → PASS
- [ ] `npx e2e run tests/admin-portal.e2e.ts --headed --action-timeout 15000 --retries 0` → PASS

### Project Integration
- [ ] `omp "D:\Hospital-Management-main\Hospital-Management-main"` opens project
- [ ] Skills work: `/e2e`, `/find-docs`, `/codebase-onboarding`
- [ ] AGENTS.md instructions apply (test with a simple task)
- [ ] Memory persists across OMP restarts

---

## 8. Rollback Plan (If Needed)

```bash
# Restore ZCode config
rm -rf ~/.zcode
cp -r ~/zcode-backup-YYYYMMDD ~/.zcode

# Reinstall ZCode CLI
scoop install zcode
# OR
npm install -g @zcode/cli

# ZCode will pick up existing ~/.zcode config
```

---

## 9. Daily Workflow on OMP/JCode

```bash
# Morning: Start infrastructure
omp run dev          # Starts frontend + backend via .omp-project.yml
omp run edge         # Starts Edge CDP

# In another terminal / OMP tab:
omp run test:e2e     # Run patient registration test

# During development:
omp                  # Opens JCode desktop on project
# Use skills via slash commands: /e2e, /find-docs, /planning-and-task-breakdown

# Evening: Clean shutdown
omp run stop         # Kills all project processes (add to .omp-project.yml)
```

### Add to `.omp-project.yml` for Clean Shutdown:
```yaml
scripts:
  stop: |
    taskkill /F /IM msedge.exe /FI "WINDOWTITLE eq *remote-debugging-port=9223*" 2>nul
    taskkill /F /IM node.exe /FI "WINDOWTITLE eq *pnpm dev*" 2>nul
    taskkill /F /IM python.exe /FI "WINDOWTITLE eq *uvicorn*" 2>nul
    if exist "frontend\.next\dev\lock" del "frontend\.next\dev\lock"
```

---

## 10. Troubleshooting

| Issue | Solution |
|-------|----------|
| `omp` not found in PATH | Restart terminal; or `setx PATH "%PATH%;D:\ScoopApps\scoop\persist\bun\bin"` |
| Skills not loading | `omp skill refresh` then restart OMP |
| Edge CDP 404 | Ensure `--remote-debugging-port=9223` flag; check `e2e.config.ts` dynamic endpoint |
| Frontend API 404 | Must run on port 3000 with `NEXT_PUBLIC_API_URL=http://127.0.0.1:8001` |
| Port 3000 in use | `taskkill /F /IM node.exe` then restart |
| Next.js lock file | `del "frontend\.next\dev\lock"` before dev start |

---

## Appendix: Complete Skill List for This Project

```bash
# Core workflow
omp skill install e2e
omp skill install planning-and-task-breakdown
omp skill install chief-of-staff
omp skill install incremental-implementation

# Code quality
omp skill install typescript-patterns
omp skill install react-patterns
omp skill install nextjs-turbopack
omp skill install debugging-toolkit
omp skill install performance-optimization

# Testing
omp skill install playwright-best-practices
omp skill install agent-browser
omp skill install test-stories

# Research/Onboarding
omp skill install find-docs
omp skill install codebase-onboarding
omp skill install qodo-codebase-wisdom

# Healthcare domain
omp skill install healthcare-cdss-patterns
omp skill install healthcare-emr-patterns
omp skill install healthcare-phi-compliance
omp skill install healthcare-eval-harness

# Memory/Agents
omp skill install agentmemory
omp skill install ruflo-core
omp skill install ruflo-goals
omp skill install ruflo-swarm
```

---

**End of Migration Guide**  
*Generated for Hospital Management System (QueueLess) — 2026-12-01*

**Next Action:** Run Step 1 (Backup) → Step 2 (Uninstall) → Step 3 (Remove) → Step 4 (Verify OMP) → Step 5 (Install Skills) → Step 6 (Test E2E)