# Deploy QueueLess on Render

The repository includes a Render Blueprint at `render.yaml`. It defines a FastAPI backend, a Next.js frontend, and a PostgreSQL database in Singapore. The services are configured for Render's free tier for demonstration use.

## Current deployment

Cloudflare Pages serves https://queueless-3pi.pages.dev. The Singapore Render API uses the backend directory on tien-feature, one worker, manual deploys and private PostgreSQL. Check GET /health, /ready and /auth/otp-options after each release. The free database expires on 2027-01-28 UTC. Back up or migrate before expiry. Do not store real patient data in this demo.

## Alternative: new Blueprint deployment

1. Push this repository to GitHub. Confirm that `backend/.env`, `frontend/.env.local`, and other credential files are not committed.
2. Sign in to Render and choose **New + → Blueprint**.
3. Connect the GitHub repository and select the branch to deploy.
4. Review the Blueprint resources (`queueless-api`, `queueless-web`, and `queueless-db`) and approve their creation.
5. Wait for the database and both services to finish deploying.
6. Open the web service URL returned by the Blueprint and verify NEXT_PUBLIC_API_URL points at its paired API.
7. Check /health on that API and confirm the database is reachable.

If you change either service's public Render URL in its settings, update `NEXT_PUBLIC_API_URL` and `FRONTEND_ORIGINS` in `render.yaml` to match, then redeploy.

## Patient verification

Install backend/requirements.txt, including the Twilio SDK and phonenumberslite. Configure the backend only (not Pages) using [the verification runbook](docs/verify-flow.md). Check GET /auth/otp-options before testing an authorized number. A listed prefix indicates server configuration, not carrier delivery. Keep OTP_DEBUG=false in production.

## Notes

- The free PostgreSQL database is temporary and may expire after Render's free database period. Use a paid database plan and configure backups for persistent data.
- Free web services may sleep when idle and take time to wake on the next request.
- There is no fixed patient OTP. Do not enter real patient data into demo environments.
- This deploy configuration does not commit database credentials. Render supplies the database connection string through the `DATABASE_URL` environment variable.
- Backend-only notes: `queueless-api` health-checks `GET /health` (verifies DB with `SELECT 1`). `render.yaml` sets `AUTH_SECRET` (generated), `OTP_DEBUG=false` (fail-safe in code: `dev_code` is only exposed when the env is explicitly `true/1/yes`, so local runs that omit it will not see a dev OTP code; the example also defaults to false), `OTP_REQUEST_IP_LIMIT=10`, `OTP_VERIFY_IP_LIMIT=30`, and `PATIENT_RETENTION_DAYS=90` (live visits older than 90 days are purged on startup; demo tables are unaffected; set `0` to disable), and `TRUST_PROXY_HEADERS=true` on Render (Render edge terminates in front of the API and rewrites/appends X-Forwarded-For; keep `false` for local dev without a trusted proxy). Demo import is idempotent by natural keys: re-running `python backend/import_demo_data.py` adds no duplicates.
