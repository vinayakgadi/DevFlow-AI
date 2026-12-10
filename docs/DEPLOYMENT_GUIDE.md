# DevFlow AI — Production Deployment Guide

This guide covers deploying **DevFlow AI** cleanly across managed PostgreSQL, a containerized Node.js backend (`backend/Dockerfile`), and Vercel SPA hosting (`frontend/vercel.json`), plus local Windows development verification.

---

## Architecture Topology

- **Frontend (SPA):** React 19 + TypeScript + Vite 8 + Tailwind CSS v4 hosted on **Vercel** (`frontend/`).
- **Backend (REST API):** Node.js + Express + TypeScript + Prisma ORM hosted on **Render / Railway / Fly.io / AWS ECS** via `backend/Dockerfile` (`backend/`).
- **Database:** Managed **PostgreSQL 16** (Neon, Supabase, RDS, Render Postgres, or Railway Postgres) with Prisma Migrations (`backend/prisma/migrations/`).
- **Persistent Attachment Storage:** Bug attachments default to local disk (`backend/uploads/attachments`). Mount a persistent disk volume at `/app/uploads` (or swap `storage.service.ts` to S3/R2 for multi-instance horizontal scaling).

---

## 1. Local Verification on Windows (PowerShell)

Run the full pre-deployment checks on Windows PowerShell before tagging a release:

```powershell
# 1. Start local PostgreSQL daemon (terminal 1)
Set-Location backend
npm run db:start

# 2. Verify schema, migration history, TypeScript, and backend build (terminal 2)
Set-Location backend
npx prisma validate
npx prisma migrate status
npm run typecheck
npm run build

# 3. Run backend automated test suites (unit, security, E2E)
npm test

# 4. Verify frontend TypeScript, production bundle, and component unit tests
Set-Location ..\frontend
npx tsc --noEmit
npm run build
npm test
```

> [!NOTE]
> On Windows, stop any running `node dist/server.js` backend process before running `npx prisma generate` or `npm run build` so the Prisma native query engine DLL (`query_engine-windows.dll.node`) is not locked (`EPERM`).

---

## 2. Database Provisioning & Migrations

1. Provision a PostgreSQL 16 database with TLS enabled (`sslmode=require`) and automated daily backups + point-in-time recovery (PITR).
2. Configure `DATABASE_URL` with connection pooling enabled:
   ```text
   postgresql://<USER>:<PASSWORD>@<HOST>:5432/<DB>?sslmode=require&connection_limit=20
   ```
3. Apply tracked Prisma migrations safely (never use `prisma migrate reset` or `--force-reset` in production):
   ```bash
   cd backend
   npx prisma migrate deploy
   ```
4. **Backup / Restore Verification:**
   ```bash
   # Encrypted backup snapshot
   pg_dump "$DATABASE_URL" --format=custom --file=devflow_backup_$(date +%Y%m%d).dump

   # Verification restore to a staging database
   pg_restore --dbname="$STAGING_DATABASE_URL" --no-owner devflow_backup_YYYYMMDD.dump
   ```

---

## 3. Backend Deployment (Docker / Render / Railway)

1. Point your platform at `backend/` using `backend/Dockerfile`.
2. Configure all required production environment variables listed in [PRODUCTION_ENVIRONMENT_VARIABLES.md](file:///d:/DevFlow%20AI/DevFlow-AI/docs/PRODUCTION_ENVIRONMENT_VARIABLES.md), including:
   - `NODE_ENV=production`
   - Strong 32+ char `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `COOKIE_SECRET`, `GITHUB_TOKEN_ENCRYPTION_KEY`
   - `CLIENT_ORIGIN=https://<your-vercel-domain>`
   - `COOKIE_SAME_SITE=none` (for cross-origin Vercel + API domain cookie refresh)
   - `TRUST_PROXY=1`
3. Attach a persistent volume mounted at `/app/uploads` so bug report attachments survive container restarts.
4. Set the platform health check path to:
   - Liveness: `GET /api/health`
   - Readiness: `GET /api/health/ready`
5. The Docker entrypoint automatically runs `npx prisma migrate deploy && node dist/server.js` as a non-root user (`devflow`).

---

## 4. Frontend Deployment (Vercel)

1. Import the repository in Vercel with **Root Directory** set to `frontend`.
2. Build settings:
   - **Framework Preset:** Vite
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Set `VITE_API_BASE_URL=https://<your-backend-domain>/api` in Vercel Environment Variables.
4. `frontend/vercel.json` automatically configures:
   - Client-side SPA fallback (`/(.*) -> /index.html`) so deep links (`/projects/:id`, `/github/callback`, `/analytics`, `/invite/:token`) never 404.
   - Immutable long-term caching on `/assets/*`.
   - Security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`).

---

## 5. GitHub App Production Cutover Checklist

1. Update your GitHub App **Callback URL** and **Setup URL** to `https://<your-vercel-domain>/github/callback`.
2. Update your GitHub App **Webhook URL** to `https://<your-backend-domain>/api/github/webhook` and set `GITHUB_WEBHOOK_SECRET` to match.
3. Verify `/api/health/ready` returns:
   - `status: "ready"`
   - `database.status: "connected"`
   - `integrations.githubAppConfigured: true`
   - `integrations.githubWebhookConfigured: true`
   - `integrations.geminiConfigured: true`

---

## 6. Post-Deployment Smoke Checks

1. `curl -i https://<your-backend-domain>/api/health` -> `200 OK` + `X-Request-Id` header.
2. `curl -i https://<your-backend-domain>/api/health/ready` -> `200 OK` + database latency metric.
3. Open `https://<your-vercel-domain>/login`, sign in, verify `/api/auth/refresh` succeeds across origins, create a test task, inspect `/analytics`, and export a CSV report.
