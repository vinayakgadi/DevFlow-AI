# DevFlow AI — Vercel Deployment Readiness Report

**Assessment Date:** 2026-12-07  
**Repository:** `d:\DevFlow AI\DevFlow-AI`  
**Scope:** Full inspection of `frontend/`, `backend/`, Prisma + PostgreSQL, file attachment storage, environment variables, GitHub App & Gemini integrations, and Vercel deployment compatibility. Zero source files modified; zero secrets printed; no deployment executed.

---

## 1. Executive Classification Matrix

Every component below uses the four required readiness states:
- **READY** — Verified compatible as-is.
- **NEEDS CONFIGURATION** — Code works as-is; requires cloud provisioning, DNS, dashboard settings, or production env vars.
- **NEEDS CODE CHANGE** — Cannot run safely/correctly in the target Vercel topology without explicit code modifications.
- **NOT VERIFIED** — Not yet tested live against the deployed Vercel / external cloud environment.

| Area / Component | Deploying **Frontend on Vercel + Backend on Container Host (Recommended)** | Deploying **Both Frontend & Backend on Vercel Functions** | Exact Files / Evidence |
| --- | --- | --- | --- |
| **1. Frontend Vite & React Production Build** | **READY** | **READY** | [frontend/package.json](file:///d:/DevFlow%20AI/DevFlow-AI/frontend/package.json), [vite.config.ts](file:///d:/DevFlow%20AI/DevFlow-AI/frontend/vite.config.ts) (`dist/`, `1.70s` build, 0 warnings) |
| **1. Vercel SPA Routing & Security Headers** | **READY** *(Set Root Directory = `frontend`)* | **READY** | [frontend/vercel.json](file:///d:/DevFlow%20AI/DevFlow-AI/frontend/vercel.json) (`/(.*) -> /index.html`, `/assets/*` immutable cache, `nosniff`, `DENY`) |
| **1. Frontend API URL (`VITE_API_BASE_URL`)** | **NEEDS CONFIGURATION** | **NEEDS CONFIGURATION** | [frontend/.env](file:///d:/DevFlow%20AI/DevFlow-AI/frontend/.env) currently points to `http://localhost:5000/api` |
| **1. SPA Refresh & Cross-Origin Session Cookies** | **NEEDS CONFIGURATION** *(Prefer subdomains or verify `SameSite=None`)* | **READY** *(Same-origin if on one Vercel domain)* | [api.ts](file:///d:/DevFlow%20AI/DevFlow-AI/frontend/src/services/api.ts), [cookie.ts](file:///d:/DevFlow%20AI/DevFlow-AI/backend/src/utils/cookie.ts) (`httpOnly`, `secure`, `COOKIE_SAME_SITE`) |
| **2. Backend Express Server Entry (`server.ts` vs Function)** | **READY** ([backend/Dockerfile](file:///d:/DevFlow%20AI/DevFlow-AI/backend/Dockerfile)) | **NEEDS CODE CHANGE** | [server.ts](file:///d:/DevFlow%20AI/DevFlow-AI/backend/src/server.ts) calls `app.listen(env.PORT)`; no `api/index.ts` Vercel handler export |
| **2. Backend Serverless Bundle Size (`embedded-postgres`)** | **READY** *(excluded/unused if external DB URL)* | **NEEDS CODE CHANGE** | [backend/package.json](file:///d:/DevFlow%20AI/DevFlow-AI/backend/package.json) places `embedded-postgres` in `dependencies` + lacks `postinstall: prisma generate` |
| **2. Rate Limiting Across Serverless Cold Starts** | **READY** *(single container `MemoryStore`)* | **NEEDS CODE CHANGE** | [app.ts](file:///d:/DevFlow%20AI/DevFlow-AI/backend/src/app.ts), [auth.routes.ts](file:///d:/DevFlow%20AI/DevFlow-AI/backend/src/routes/auth.routes.ts), [ai.routes.ts](file:///d:/DevFlow%20AI/DevFlow-AI/backend/src/routes/ai.routes.ts) use in-memory `express-rate-limit` |
| **2. AI Execution Timeout vs Serverless Timeout** | **READY** | **NEEDS CODE CHANGE / CONFIGURATION** | [env.ts](file:///d:/DevFlow%20AI/DevFlow-AI/backend/src/config/env.ts) defaults `GEMINI_TIMEOUT_MS=30000` (exceeds Vercel Hobby 10s limit) |
| **3. Prisma Schema & Migrations (`prisma migrate deploy`)** | **READY** | **READY** | [schema.prisma](file:///d:/DevFlow%20AI/DevFlow-AI/backend/prisma/schema.prisma), [migration.sql](file:///d:/DevFlow%20AI/DevFlow-AI/backend/prisma/migrations/00000000000000_init/migration.sql) |
| **3. Production PostgreSQL & Connection Pooling** | **NEEDS CONFIGURATION** | **NEEDS CODE CHANGE / CONFIGURATION** | [database.ts](file:///d:/DevFlow%20AI/DevFlow-AI/backend/src/config/database.ts) relies on `DATABASE_URL` pool params; serverless needs PgBouncer (`pgbouncer=true`) |
| **4. Issue Attachment File Storage** | **NEEDS CONFIGURATION** *(Mount persistent disk `/app/uploads`)* | **NEEDS CODE CHANGE** *(S3 / R2 / Vercel Blob)* | [storage.service.ts](file:///d:/DevFlow%20AI/DevFlow-AI/backend/src/services/storage.service.ts) calls `fs.mkdirSync` on import + disk write; `res.sendFile` in controller; 15MB base64 exceeds Vercel's 4.5MB payload cap |
| **5. Production Env Vars (JWT, Cookie, CORS, DB)** | **NEEDS CONFIGURATION** | **NEEDS CONFIGURATION** | [env.ts](file:///d:/DevFlow%20AI/DevFlow-AI/backend/src/config/env.ts) `validateProductionSecrets` rejects dev defaults/short secrets |
| **6. Email Dispatch (`invite` & `password reset`)** | **NEEDS CODE CHANGE / CONFIGURATION** | **NEEDS CODE CHANGE / CONFIGURATION** | [email.service.ts](file:///d:/DevFlow%20AI/DevFlow-AI/backend/src/services/email.service.ts) only logs links to stdout; no real SMTP/API transport wired |
| **6. GitHub App Callbacks, Webhooks & Live Repo Sync** | **NEEDS CONFIGURATION** & **NOT VERIFIED** | **NEEDS CONFIGURATION** & **NOT VERIFIED** | [github.service.ts](file:///d:/DevFlow%20AI/DevFlow-AI/backend/src/services/github.service.ts); App JWT `/app` live `200`, live repo install/webhook delivery **NOT VERIFIED** |
| **6. Gemini AI Integration** | **NEEDS CONFIGURATION** *(Set prod `GEMINI_API_KEY`)* | **NEEDS CONFIGURATION** | Live connectivity (`472ms`, `gemini-3.5-flash-lite`) and chat verified; production host quota **NOT VERIFIED** |
| **7. End-to-End Vercel Cloud Runtime Verification** | **NOT VERIFIED** | **NOT VERIFIED** | Local build & tests pass; live Vercel + cloud DB smoke test not yet executed |

---

## 2. Detailed Area Inspection

### 1. Frontend Inspection (`frontend/`)
- **Build & TypeScript (`READY`):** `frontend/package.json` runs `tsc -b && vite build` outputting static assets to `frontend/dist`. All routes in [App.tsx](file:///d:/DevFlow%20AI/DevFlow-AI/frontend/src/App.tsx) are lazy-loaded via `React.lazy()` + `<Suspense>`, and [vite.config.ts](file:///d:/DevFlow%20AI/DevFlow-AI/frontend/vite.config.ts) splits `react-vendor`, `lucide-icons`, and `http-client`. Local production build succeeded in `1.70s` with zero chunk warnings.
- **Vercel Configuration (`READY`):** There is **no** root `vercel.json`; [frontend/vercel.json](file:///d:/DevFlow%20AI/DevFlow-AI/frontend/vercel.json) handles SPA fallback rewrites (`"source": "/(.*)", "destination": "/index.html"`), immutable asset caching (`/assets/(.*)`), and security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`). Therefore, Vercel **Root Directory MUST be set to `frontend`**.
- **API URL Configuration (`NEEDS CONFIGURATION`):** `frontend/.env` currently holds `VITE_API_BASE_URL=http://localhost:5000/api`. For production, Vercel's Environment Variables must set `VITE_API_BASE_URL` to your HTTPS backend `/api` URL. Note: `resolveApiBaseUrl()` in [api.ts](file:///d:/DevFlow%20AI/DevFlow-AI/frontend/src/services/api.ts) only remaps `localhost` ↔ `127.0.0.1` loopback hosts and returns production `https://...` URLs verbatim.
- **SPA Refresh & Auth Cookies (`NEEDS CONFIGURATION`):** Deep-link page refreshes hit `index.html` cleanly via `vercel.json`, then `AuthContext` silently calls `POST /api/auth/refresh` with `withCredentials: true` using the `devflow_refresh_token` `HttpOnly` cookie.
  - Because `vercel.app` and an external backend domain (e.g. `onrender.com` / `railway.app`) are cross-site, Safari/Firefox/strict privacy browsers may block `SameSite=None` third-party cookies across completely different root domains. **Best practice:** attach custom subdomains on the same apex domain (e.g. `app.yourdomain.com` on Vercel + `api.yourdomain.com` on your API host) so cookies are first-party/same-site!

### 2. Backend Inspection (`backend/`) — Can Express Run Unchanged on Vercel Functions?
**Verdict: NO (`NEEDS CODE CHANGE` to run on Vercel Functions; `READY` on Docker/Render/Railway).**

Exact incompatibilities observed in the codebase:
1. **Persistent Server Bootstrap ([backend/src/server.ts](file:///d:/DevFlow%20AI/DevFlow-AI/backend/src/server.ts)):** Calls `app.listen(env.PORT)` directly instead of exporting a serverless handler `(req, res)`. Running on Vercel requires adding an entrypoint (e.g. `backend/api/index.ts` exporting `createApp()`) and a `backend/vercel.json` routing config, while keeping `server.ts` strictly for local/Docker runtime.
2. **Module-Load Filesystem Write ([backend/src/services/storage.service.ts](file:///d:/DevFlow%20AI/DevFlow-AI/backend/src/services/storage.service.ts#L6-L40)):** `new StorageService()` runs `fs.mkdirSync(path.resolve(process.cwd(), 'uploads', 'attachments'), { recursive: true })` at import time. Vercel Serverless deploys `/var/task` as a **read-only filesystem** (only `/tmp` is writable and ephemeral per lambda), causing immediate startup failure or permanent data loss across invocations.
3. **4.5 MB Vercel Payload Cap vs 15 MB Attachment JSON ([backend/src/app.ts](file:///d:/DevFlow%20AI/DevFlow-AI/backend/src/app.ts), [issueAttachment.controller.ts](file:///d:/DevFlow%20AI/DevFlow-AI/backend/src/controllers/issueAttachment.controller.ts)):** Bug attachments upload as base64 JSON up to 15 MB (`10 MB` file size limit) and download via `res.sendFile()`. Vercel Functions reject payloads > **4.5 MB** (`FUNCTION_PAYLOAD_TOO_LARGE`).
4. **Heavy `embedded-postgres` Dependency & Missing `postinstall` ([backend/package.json](file:///d:/DevFlow%20AI/DevFlow-AI/backend/package.json)):** `embedded-postgres` (~hundreds of MB native Postgres binaries) is listed under `dependencies` rather than `devDependencies`, risking Vercel's 250 MB unzipped serverless bundle limit. `package.json` also lacks `"postinstall": "prisma generate"`.
5. **Non-Shared Rate Limiters ([app.ts](file:///d:/DevFlow%20AI/DevFlow-AI/backend/src/app.ts), [auth.routes.ts](file:///d:/DevFlow%20AI/DevFlow-AI/backend/src/routes/auth.routes.ts), [ai.routes.ts](file:///d:/DevFlow%20AI/DevFlow-AI/backend/src/routes/ai.routes.ts)):** `express-rate-limit` defaults to `MemoryStore`, which does not share counters across horizontally scaled Vercel lambdas (requires Redis/Upstash store on serverless).
6. **Timeouts ([env.ts](file:///d:/DevFlow%20AI/DevFlow-AI/backend/src/config/env.ts)):** `GEMINI_TIMEOUT_MS=30000` exceeds Vercel Hobby's 10-second max function duration (requires Vercel Pro `maxDuration` config or container hosting).
7. **Webhook Raw Body Verification ([app.ts](file:///d:/DevFlow%20AI/DevFlow-AI/backend/src/app.ts), [github.service.ts](file:///d:/DevFlow%20AI/DevFlow-AI/backend/src/services/github.service.ts)):** `express.json({ verify })` preserves `req.rawBody` for HMAC-SHA256 verification. On Express container hosts this is verified working (`testPhase6GitHub`, `testPhase8SecurityAndUnit`); on Vercel Functions raw stream preservation has **NOT VERIFIED** live.
8. **Email Delivery ([email.service.ts](file:///d:/DevFlow%20AI/DevFlow-AI/backend/src/services/email.service.ts)):** Both `sendInvitationEmail` and `sendPasswordResetEmail` currently log links to stdout only — no real SMTP/Resend/SendGrid transport is implemented yet, even if `SMTP_HOST` is populated (`debugToken` is rightly suppressed when `NODE_ENV=production`).

> [!IMPORTANT]
> **Recommended Architecture:** Deploy **`frontend/` on Vercel** and **`backend/` via [backend/Dockerfile](file:///d:/DevFlow%20AI/DevFlow-AI/backend/Dockerfile)** on a container platform (Render / Railway / Fly.io) with a persistent volume at `/app/uploads`, paired with managed PostgreSQL (Neon / Supabase / Render Postgres). This preserves 100% of existing Express, rate-limiting, `30s` Gemini requests, `10MB` attachments, and webhook verification **with zero backend rewrite**.

### 3. Database Inspection (`PostgreSQL` + `Prisma`)
- **Compatibility & Migrations (`READY`):** [schema.prisma](file:///d:/DevFlow%20AI/DevFlow-AI/backend/prisma/schema.prisma) uses PostgreSQL with tracked baseline migration [00000000000000_init/migration.sql](file:///d:/DevFlow%20AI/DevFlow-AI/backend/prisma/migrations/00000000000000_init/migration.sql) and composite indexes verified cleanly (`npx prisma validate`, `npx prisma migrate status` up to date).
- **Production Migration Command (Non-Destructive):**
  ```bash
  cd backend
  npx prisma migrate deploy
  ```
  Never run `prisma migrate reset`, `prisma db push --force-reset`, or `prisma migrate dev` against production.
- **Connection Pooling (`NEEDS CONFIGURATION`):** [database.ts](file:///d:/DevFlow%20AI/DevFlow-AI/backend/src/config/database.ts) uses a singleton `PrismaClient`. Configure `DATABASE_URL` in production with TLS and pooling parameters (e.g. `?sslmode=require&connection_limit=20` for container hosting, or Neon/Supabase PgBouncer pooled URL `?pgbouncer=true&sslmode=require` + `DIRECT_URL` if moving backend to serverless).

### 4. File Storage Inspection
- **Current Implementation (`storage.service.ts` + `issueAttachment.controller.ts`):** Stores uploaded issue attachments on local disk at `<cwd>/uploads/attachments/<uuid>.<ext>`.
- **Implications:**
  - **Container Host (Render/Railway):** **NEEDS CONFIGURATION** — attach a persistent disk volume mounted at `/app/uploads` so container rebuilds do not orphan existing DB attachment rows.
  - **Vercel Serverless Functions:** **NEEDS CODE CHANGE** — persistent object storage (Vercel Blob, AWS S3, or Cloudflare R2) with pre-signed uploads/downloads is mandatory before running backend routes on Vercel.

### 5. Environment Variables Inspection

#### Present in Local `.env` vs Required for Production (`NEEDS CONFIGURATION`)
*Actual secret values are never read or printed; status checks presence of keys in local dev `.env` only.*

**Frontend (`frontend` in Vercel Project Settings):**
- `VITE_API_BASE_URL` — Present locally as `http://localhost:5000/api`. **Must change** in Vercel to `https://<your-backend-domain>/api`.

**Backend (`backend` in API Host / `.env`):**
- Core keys currently `SET` locally: `PORT`, `NODE_ENV`, `CLIENT_ORIGIN`, `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN`, `COOKIE_SECRET`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_TIMEOUT_MS`, `GITHUB_APP_ID`, `GITHUB_APP_SLUG`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_WEBHOOK_SECRET`, `GITHUB_TOKEN_ENCRYPTION_KEY`, `GITHUB_API_URL`.
- **Missing from local `backend/.env` (optional/recommended for production in [env.ts](file:///d:/DevFlow%20AI/DevFlow-AI/backend/src/config/env.ts)):**
  - `CLIENT_ORIGINS` (comma-separated additional Vercel preview/custom domain origins)
  - `COOKIE_SAME_SITE` (set `none` for cross-origin Vercel <-> API HTTPS refresh cookies, or `lax`/`strict` on same apex domain/proxy)
  - `TRUST_PROXY` (defaults to `1`, verify matches your reverse proxy hop count)
  - `LOG_LEVEL` (defaults to `info`)
  - `SENTRY_DSN` (optional error tracking hook)
- **Important Production Secret Rule:** [env.ts](file:///d:/DevFlow%20AI/DevFlow-AI/backend/src/config/env.ts) runs `validateProductionSecrets()` at startup when `NODE_ENV=production`, **aborting boot (`process.exit(1)`)** if `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, or `COOKIE_SECRET` use dev defaults or are `< 32` characters. Generate fresh 64+ hex secrets for production; do not reuse local dev secrets.

### 6. GitHub & Gemini Production Inspection
- **GitHub App Production URLs (`NEEDS CONFIGURATION` / Live Sync `NOT VERIFIED`):**
  - Frontend callback route in [App.tsx](file:///d:/DevFlow%20AI/DevFlow-AI/frontend/src/App.tsx): `https://<your-vercel-domain>/github/callback`
  - GitHub App **Callback URL** & **Setup URL** (in GitHub Developer Settings): `https://<your-vercel-domain>/github/callback`
  - GitHub App **Webhook URL**: `https://<your-backend-domain>/api/github/webhook`
  - **CORS & Auth:** Backend `parseAllowedCorsOrigins()` automatically **excludes** `http://localhost:5173` and `http://127.0.0.1:5173` when `NODE_ENV=production`, allowing ONLY `CLIENT_ORIGIN` + `CLIENT_ORIGINS` with `credentials: true`.
- **Google Gemini (`NEEDS CONFIGURATION`):**
  - Keep `GEMINI_API_KEY` exclusively on the backend (never prefix with `VITE_`). Ensure `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-3.5-flash-lite`, and `GEMINI_TIMEOUT_MS=30000` are copied into production backend env settings.

---

## 3. Step-by-Step Deployment Procedure (Do Not Execute Until Approved)

### Phase A — Provision Managed PostgreSQL
1. Create a managed **PostgreSQL 16** database (Neon, Supabase, RDS, or Render Postgres) with TLS enabled (`sslmode=require`) and automated daily backups.
2. Copy the pooled connection string (`DATABASE_URL="postgresql://<user>:<pass>@<host>:5432/<db>?sslmode=require&connection_limit=20"`).
3. Run non-destructive production migration from local or CI before traffic cutover:
   ```bash
   cd backend
   npx prisma migrate deploy
   ```

### Phase B — Deploy Backend Container (Recommended Host: Render / Railway / Fly.io)
1. Create a new Web Service / Container Service pointing to repo subdirectory `backend` using `backend/Dockerfile`.
2. Attach a persistent volume mounted at `/app/uploads` (so bug attachments persist across deploys).
3. Configure production environment variables (`NODE_ENV=production`, new 64-char `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `COOKIE_SECRET`, `GITHUB_TOKEN_ENCRYPTION_KEY`, `DATABASE_URL`, `CLIENT_ORIGIN=https://<your-vercel-domain>`, `CLIENT_ORIGINS=`, `COOKIE_SAME_SITE=none`, `TRUST_PROXY=1`, `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-3.5-flash-lite`, `GITHUB_APP_ID`, `GITHUB_APP_SLUG`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_WEBHOOK_SECRET`).
4. Set health check path to `/api/health` (and verify `/api/health/ready` returns `status: "ready"`, `database.status: "connected"`).

### Phase C — Deploy Frontend on Vercel
1. In Vercel Dashboard -> **Add New Project**, import this repository.
2. Set **Root Directory** to `frontend`.
3. Confirm Build & Output settings:
   - Framework Preset: **Vite**
   - Build Command: `npm run build`
   - Output Directory: `dist`
4. Add Vercel Environment Variable:
   - `VITE_API_BASE_URL` = `https://<your-backend-domain>/api`
5. Deploy. (`frontend/vercel.json` automatically configures SPA rewrites and security headers.)
6. Once Vercel assigns the production URL (`https://<your-vercel-domain>`), verify backend `CLIENT_ORIGIN` matches it identically (no trailing slash).

### Phase D — Update GitHub App & Run Post-Deploy Smoke Checks
1. In GitHub App settings (`devflow-i`):
   - Set **Callback URL** & **Setup URL** to `https://<your-vercel-domain>/github/callback`.
   - Set **Webhook URL** to `https://<your-backend-domain>/api/github/webhook` (matching `GITHUB_WEBHOOK_SECRET`).
2. Verify live checks:
   - `GET https://<your-backend-domain>/api/health/ready` -> `200 OK` (`database: connected`, `geminiConfigured: true`, `githubAppConfigured: true`).
   - Open `https://<your-vercel-domain>/login`, sign in, hard-refresh (`F5`) on `/projects` and `/tasks` to confirm cookie refresh persistence, test `/ai-assistant`, export a CSV from `/analytics`, and run one end-to-end GitHub App installation on a test repo.

*(Note: If you later want the backend itself hosted inside Vercel Functions rather than Docker/Render/Railway, implement the Phase 2 serverless adaptations listed in Section 2 first—specifically Vercel handler entrypoint, S3/R2/Vercel Blob storage replacing local `uploads/`, moving `embedded-postgres` to `devDependencies`, Redis-backed rate limiting, and `postinstall: prisma generate`.)*
