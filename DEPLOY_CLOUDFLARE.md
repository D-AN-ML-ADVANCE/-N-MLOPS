# Deploy QueueLess Frontend on Cloudflare Pages ⛅

This guide explains how to deploy the **QueueLess Next.js frontend** on **Cloudflare Pages** and connect it to your hosted FastAPI backend (e.g., on Render).

---

## 🌐 Architecture Overview

- **Frontend:** Hosted on Cloudflare Pages' global edge network (`https://queueless-3pi.pages.dev` or your custom domain).
- **Backend API & Database:** Hosted on Render (`https://queueless-api-tpwt.onrender.com`) running FastAPI and PostgreSQL.
- **Connection:** The frontend communicates with the backend via `NEXT_PUBLIC_API_URL`.

---

## Production: queueless-3pi (Direct Upload)

Use **Method 2** for the existing project. There is no connected Git provider. `--branch tien-feature` updates a preview only; `--branch main` publishes to the main domain without switching your local Git branch. Verify your source and deployment target first.

## Method 1: Automated Git Deployment (separate Git-connected project)

Connecting your GitHub repository to Cloudflare Pages enables automatic builds and deployments on every `git push origin main`.

### Steps:

1. **Sign in to Cloudflare Dashboard:**
   - Go to [dash.cloudflare.com](https://dash.cloudflare.com).
2. **Create Pages Application:**
   - In the sidebar, navigate to **Compute (Workers & Pages)** → **Create application** → **Pages** tab.
   - Click **Connect to Git**.
3. **Select Repository:**
   - Authorize Cloudflare with your GitHub account (`WARRIORXR`).
   - Select the repository: `WARRIORXR/Hospital-Management`.
4. **Configure Build Settings:**
   - **Project name:** `queueless-hospital` (or custom name e.g., `queueless-live`).
   - **Production branch:** `main`
   - **Framework preset:** `Next.js (Static HTML Export)` or `None`
   - **Root directory:** `frontend`
   - **Build command:** `npm run build`
   - **Build output directory:** `out`
5. **Set Environment Variables:**
   Under **Environment variables (advanced)**, add:
   - `NEXT_PUBLIC_API_URL`: `https://queueless-api-tpwt.onrender.com` (or your Render API URL)
   - `NODE_VERSION`: match `frontend/.nvmrc`
   - `STATIC_EXPORT`: `true`
   - `NEXT_PUBLIC_REQUIRE_STAFF_MFA`: `true`
   - `NEXT_PUBLIC_EMAIL_FIRST`: `true`
   - `NEXT_PUBLIC_EMAIL_ONLY`: `true`
   - `NEXT_PUBLIC_SITE_URL`: the public origin of this project
6. **Deploy:**
   - Click **Save and Deploy**.
   - Cloudflare will build the Next.js frontend and provide your live URL:  
     👉 **`https://queueless-hospital.pages.dev`**

---

## Method 2: Deploy via Wrangler CLI

You can also deploy directly from your local terminal using Cloudflare's Wrangler CLI:

```bash
# 1. Navigate to the frontend directory
cd frontend

# 2. Authenticate Wrangler with Cloudflare
npx wrangler login
# (Or set CLOUDFLARE_API_TOKEN environment variable)

# 3. Build and verify. Public flags are not credentials or server enforcement.
set -e
nvm use
npm ci
unset GITHUB_PAGES
STATIC_EXPORT=true NEXT_PUBLIC_SITE_URL=https://queueless-3pi.pages.dev \
NEXT_PUBLIC_API_URL=https://queueless-api-tpwt.onrender.com \
NEXT_PUBLIC_REQUIRE_STAFF_MFA=true NEXT_PUBLIC_EMAIL_FIRST=true NEXT_PUBLIC_EMAIL_ONLY=true npm run build
python3 ../tests/initial-js.py out --check

# 4. Production (only after reviewing the build). Confirm the main origin, not just the deployment URL.
npx wrangler pages deploy out --project-name queueless-3pi --branch main
npx wrangler pages deployment list --project-name queueless-3pi --environment production
```

---

## Email-only deployment requirements

- On Render set PATIENT_EMAIL_ONLY=true and a persistent random PATIENT_MAILBOX_KEY (at least 32 bytes, secret manager only). Preserve this key across deploys, backups and JWT rotation: changing it changes visit ownership identifiers. Never expose it in the public bundle.
- Set RESEND_FROM to a sender on a verified domain for public use; resend.dev is for the account owner's tests only. Check /auth/otp-options for email_only=true and email=true; these flags do not prove delivery.
- The legacy phone field in the API and patient records carries a non-dialable em_ owner key after email OTP. No old phone records are automatically claimed. Verify identity before any manual reconciliation. Staff, hospital managers and admins retain employee credentials and TOTP. Enroll TOTP before switching from SMS.
- Test on an isolated static export with QA_EMAIL_ONLY=1 and tests/email-login-browser.py. Do not test OTP delivery against random recipients.

## 🔄 Updating Backend CORS for Cloudflare

Ensure your backend accepts requests from your Cloudflare Pages domain:
1. In `render.yaml` or Render Environment Settings for `queueless-api`:
2. Add your Cloudflare domain to `FRONTEND_ORIGINS`:
   ```env
   FRONTEND_ORIGINS=https://queueless-3pi.pages.dev,https://queueless-web-4i0a.onrender.com
   ```
3. Redeploy the backend so cross-origin requests are permitted.

---

## 🤖 Cloudflare AI Agent & MCP Setup

This repository is configured according to the official Cloudflare Agent Developer guidelines ([developers.cloudflare.com/agent-setup](https://developers.cloudflare.com/agent-setup/prompt.md)):
- **Cloudflare Skills:** Installed globally across agents (`~/.agents/skills/`) covering Workers, Pages, Durable Objects, and Wrangler workflows.
- **Model Context Protocol (MCP):** Configured in `.vscode/mcp.json` connecting directly to `https://mcp.cloudflare.com/mcp` for edge administration and automated tooling.
