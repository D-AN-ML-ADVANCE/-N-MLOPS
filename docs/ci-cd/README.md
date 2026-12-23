# QueueLess CI/CD, Automation & Security

Everything here is **additive**: no application code was modified. Workflows live in
`.github/workflows/`, reusable composites in `.github/actions/`, and this guide explains
what runs, what to enable in GitHub Settings, and what intentionally stays manual.

## Architecture at a glance

```mermaid
flowchart LR
    PR["Pull request<br/>(to main)"] --> CI["ci.yml<br/>lint · type · test · build"]
    PR --> SEC["security.yml<br/>gitleaks · CodeQL · dep-review · zizmor · Trivy"]
    PUSH["Push to main"] --> CI
    PUSH --> SEC
    TAG["Tag vX.Y.Z"] --> REL["release.yml<br/>GHCR multi-arch · cosign · SBOM · attest"]
    SCHED["Weekly schedule"] --> SEC
    SCHED --> AUTO["automation.yml<br/>stale triage"]
    MANUAL["workflow_dispatch"] --> E2E["e2e.yml (browser, optional)"]
    MANUAL --> DEP["deploy.yml (Render API, gated)"]
    DEPND["Dependabot"] --> PRS["Grouped dependency PRs<br/>(never auto-merged)"]
    CI --> GATE["CI Gate"]
    SEC --> SGATE["Security Gate"]
```

## Workflows

| File | Trigger | What it does | Blocking? |
| --- | --- | --- | --- |
| `.github/workflows/ci.yml` | PR + push to `main` | Python pytest (3.11/3.12) + smoke `/health` (blocking); ruff/mypy/bandit/pip-audit, frontend eslint/npm-audit (advisory, see Baseline below); frontend tsc/build, Rust fmt/clippy/test (blocking) | **Yes** — via `CI Gate` aggregator job |
| `.github/workflows/security.yml` | PR + push + weekly | gitleaks (full history), dependency-review (PR), CodeQL python/JS-TS/Rust, zizmor+actionlint, Trivy image scan | **Yes** — via `Security Gate` (secret-scan + workflow-lint required; CodeQL/Trivy advisory until baseline clean) |
| `.github/workflows/release.yml` | semver tag `v*.*.*` | Verify tag → multi-arch GHCR image (provenance+SBOM buildx attest) → cosign keyless sign → anchore SBOM → GitHub Release with checksums | Release only |
| `.github/workflows/dependency-update.yml` | weekly + manual | Points at Dependabot config (discoverability stub) | No |
| `.github/workflows/automation.yml` | PR/issue opened, weekly | Path labeler, first-time welcome, stale triage (issues 60d, PRs 14d) | No |
| `.github/workflows/e2e.yml` | manual + weekly | Boots backend+frontend, runs `e2e` browser suite, uploads reports | No (flaky-prone, needs LLM budget) |
| `.github/workflows/deploy.yml` | manual dispatch | Triggers Render API deploy for `queueless-api`, waits on `/health`. **Environment-gated** (`production` approval) | No |

## Security posture (all workflows)

- **SHA-pinned actions** — every `uses:` is a full 40-char commit SHA with a `# vX.Y.Z`
  comment, verified live against GitHub tags on 2026-12-13. Dependabot's
  `github-actions` ecosystem keeps them current. `zizmor` + `actionlint` lint the
  workflows themselves on every PR.
- **Least-privilege `GITHUB_TOKEN`** — top-level `permissions: contents: read`;
  jobs that push images / comment / write SARIF opt into exactly one extra scope.
- **`persist-credentials: false`** on every checkout (no token left in `.git/config`).
- **`step-security/harden-runner` first step** (`egress-policy: audit`, `disable-sudo`)
  on every job that touches the network or code.
- **Concurrency guards** — PR workflows cancel superseded runs; release/deploy never
  cancel in-flight production work.
- **No secrets in CI** except: `GITHUB_TOKEN` (auto-scoped), optional Render deploy
  secrets for `deploy.yml`. Test credentials are the documented demo values already
  in `backend/.env.example` / `conftest.py` — gitleaks allowlists exactly those.
- **Python deps hash-locked** — `backend/requirements-ci.txt` is generated with
  `uv pip compile --generate-hashes` and installed with `--require-hashes`.
- **Supply chain** — `dependency-review` fails PRs adding moderate+ CVEs or banned
  licenses; `pip-audit --strict`, `npm audit --omit=dev --audit-level=high`,
  `cargo audit` + `cargo deny` gate the lockfiles.
- **Release signing** — keyless cosign (Sigstore OIDC, no long-lived keys) +
  buildx provenance/SBOM attestations + GitHub artifact attestations.

## Supplied config files

| File | Purpose |
| --- | --- |
| `.github/dependabot.yml` | Grouped weekly npm/pip/action PRs, monthly cargo/docker |
| `.github/labeler.yml` | Path labels: backend/frontend/rust/ci/docs/dependencies/security |
| `.github/CODEOWNERS` | Placeholder ownership — **replace `@your-org/...` with real teams** |
| `.github/pull_request_template.md`, `ISSUE_TEMPLATE/` | PR/issue hygiene |
| `.ruff.toml` | Ruff lint+format config (line-length 120, py312 target) |
| `.bandit.yaml` | Bandit SAST, skips tests/venv |
| `.gitleaks.toml` | Secret scanning, allowlists documented demo creds only |
| `.cargo/audit.toml` | cargo-audit policy (deny vulnerabilities) |
| `backend/requirements-ci.in` | Pinned CI tool inputs → compile to hash-locked `requirements-ci.txt` |
| `.github/actions/setup-frontend`, `setup-python` | Reusable composites (Node cache / uv+hash-verified Python) |

## One-time GitHub Settings (maintainer, ~10 minutes)

1. **Branches → `main` rule**: require status checks `CI Gate` and `Security Gate`;
   require PR + 1 approval; dismiss stale approvals on new commits; require
   conversation resolution; block force-pushes.
2. **Actions → General**: set Workflow permissions to **Read repository contents
   only**; allow GitHub Actions to create PRs (needed by Dependabot) selectively.
3. **Code scanning**: enable CodeQL default setup *or* leave it to `security.yml`
   (advanced setup via workflow). Don't enable both — pick advanced (this repo).
4. **Secret scanning + push protection**: enable in Settings → Security (free for
   public repos; also enable Dependabot alerts/fixes).
5. **Environments → `production`**: add required reviewers (used by `deploy.yml`).
6. **CODEOWNERS**: replace `@your-org/...` placeholders with real usernames/teams,
   then enable "Require review from Code Owners".
7. **Tags/releases**: protect `v*` tags if your org requires signed release tags.

## Secrets reference (only if you enable `deploy.yml`)

| Secret | Where to get it |
| --- | --- |
| `RENDER_API_KEY` | Render dashboard → Account Settings → API Keys |
| `RENDER_API_SERVICE_ID` | Render service → Settings → Service ID (`srv-...`) |
| Variable `RENDER_API_HEALTH_URL` (optional) | Defaults to the live `/health` URL in `render.yaml` |

App runtime secrets live on Render, not in GitHub Actions: `DATABASE_URL` (via `fromDatabase`), `AUTH_SECRET` (`generateValue`), and `ADMIN_PIN` / `HOSPITAL_PIN` / `STAFF_PIN` (`sync: false` in `render.yaml` — operator enters the real value in the Render dashboard at Blueprint sync; never commit a sample PIN). `APP_ENV=production`, `OTP_DEBUG=false`, and `TRUST_PROXY_HEADERS=true` (Render edge only; keep `false` for local dev) are likewise declared in `render.yaml`. The API runs a single uvicorn worker there because OTP, IP/login rate-limits, and fallback QR signing are per-process.

No other secrets are needed. `GITHUB_TOKEN` is provisioned automatically with the
per-workflow `permissions:` above.

## Local validation (before you push)

```bash
# YAML syntax + workflow lint (needs network once for actionlint)
python3 -c "import yaml,glob; [yaml.safe_load(open(f)) for f in glob.glob('.github/**/*.yml', recursive=True)]; print('YAML OK')"
bash <(curl -s https://raw.githubusercontent.com/rhysd/actionlint/main/scripts/download-actionlint.bash)
./actionlint -color

# Python gates exactly as CI runs them
cd backend
pip install -r requirements-dev.txt   # or uv pip install --require-hashes -r requirements-ci.txt
python -m pytest tests -q

# Frontend gates
cd ../frontend && npm ci && npm run lint && npx tsc --noEmit && npm run build

# Rust gates
cd ../backend_rust && cargo fmt --all -- --check && cargo clippy --locked --all-targets -- -D warnings && cargo test --locked
```

## Recompiling the Python hash lockfile

```bash
uv pip compile backend/requirements-ci.in --generate-hashes -o backend/requirements-ci.txt
# then bump the pins in requirements-ci.in and commit both files together
```

## Design decisions & trade-offs

- **No auto-deploy from GitHub Actions by default.** Production deploys stay with
  Render Blueprint + Cloudflare Pages git integration (already documented in
  `DEPLOY_RENDER.md` / `DEPLOY_CLOUDFLARE.md`). `deploy.yml` exists for teams that
  later disable auto-deploy and want an API-triggered, approval-gated path.
- **No auto-merge of dependency PRs.** Grouped weekly PRs through normal review
  are the safe default for a hospital system; add auto-merge per-repo later if desired.
- **E2E is manual/scheduled, not a PR gate.** The `e2e` suite needs a live
  browser + LLM calls and is inherently flaky-prone; gating every PR on it would
  train contributors to ignore red builds.
- **mypy + cargo-deny are advisory (`continue-on-error`).** The codebase predates
  typing annotations and a cargo-deny policy; they surface findings without
  blocking merges until a baseline exists. Ratchet them to required once clean.
- **Ruff, Bandit, pip-audit, ESLint, npm-audit are advisory at first push**
  because their baselines are red today and this change may not edit app code
  or lockfiles. Measured locally on 2026-12-13 (Python 3.12.3, Node via
  existing `node_modules`): pytest **181 passed / 1 skipped**; ruff **163
  errors**; bandit **1 medium** (B108, `database.py:55`); pip-audit **14
  advisories in starlette 0.38.6** (transitive via fastapi 0.115.0; fix by
  bumping fastapi/starlette); eslint **0 errors / 7 warnings**; `npm audit
  --omit=dev` **3 vulns (2 high, 1 critical)** incl. `sharp <0.35.5`.
  Ratchet each to blocking in `ci.yml` (remove `continue-on-error`) only
  after its baseline is fixed in a separate PR.
- **CodeQL Rust uses `build-mode: manual`** because Axum needs a real
  `cargo build` for tracing; Python/JS-TS use `none` (no build step needed).
