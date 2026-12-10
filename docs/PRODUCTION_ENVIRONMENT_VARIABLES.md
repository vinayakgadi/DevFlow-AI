# DevFlow AI — Production Environment Variables Reference

> [!CAUTION]
> Never commit real API keys, private keys, JWT secrets, database passwords, or `.env` files to source control. Generate unique cryptographic secrets for every deployment environment.

---

## 1. Backend Environment Variables (`backend`)

Set these variables in your backend host dashboard (Render, Railway, Fly.io, AWS ECS, or Docker runtime environment). Startup validation (`backend/src/config/env.ts`) will **refuse to boot** in `NODE_ENV=production` if development fallback secrets or short (`< 32` character) signing keys are detected.

| Variable | Required | Example / Default | Purpose & Security Notes |
| --- | --- | --- | --- |
| `NODE_ENV` | **Yes** | `production` | Enables strict CORS origin enforcement, JSON structured logs, HTTPS secure cookies, strict rate limits, and stack-trace suppression. |
| `PORT` | **Yes** | `5000` | HTTP port bound by Express (`app.listen`). Platforms like Render/Railway inject this automatically. |
| `CLIENT_ORIGIN` | **Yes** | `https://app.example.com` | Primary production frontend origin (no trailing slash) used for CORS and OAuth callback URLs. |
| `CLIENT_ORIGINS` | Optional | `https://preview.example.com,https://admin.example.com` | Comma-separated additional allowed origins (e.g., staging or custom domains). `localhost` is disabled automatically when `NODE_ENV=production`. |
| `TRUST_PROXY` | Optional | `1` | Express `trust proxy` hop count behind Vercel/Cloudflare/Render/Railway load balancers so rate limiting and client IPs work accurately. |
| `COOKIE_SAME_SITE` | Recommended | `none` | Refresh-token `HttpOnly` cookie policy (`none`, `lax`, or `strict`). Defaults to `none` in `production` (required when frontend & API are on different domains over HTTPS; set `strict` or `lax` if same-site). |
| `DATABASE_URL` | **Yes** | `postgresql://<user>:<password>@<host>:5432/<db>?sslmode=require&connection_limit=20` | Managed PostgreSQL connection string. Include `sslmode=require` and pool parameters (`connection_limit` or PgBouncer URL) in production. |
| `JWT_ACCESS_SECRET` | **Yes** | `<64-char random hex>` | HS256 signing key for 15-minute access tokens. Minimum 32 chars; generate with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`. |
| `JWT_REFRESH_SECRET` | **Yes** | `<64-char random hex>` | Separate HS256 signing key for 7-day rotating refresh tokens. Minimum 32 chars. |
| `JWT_ACCESS_EXPIRES_IN` | Optional | `15m` | Access token lifetime (`15m` recommended). |
| `JWT_REFRESH_EXPIRES_IN` | Optional | `7d` | Refresh token session lifetime (`7d` recommended). |
| `COOKIE_SECRET` | **Yes** | `<64-char random hex>` | Cookie signing secret. Minimum 32 chars; distinct from JWT secrets. |
| `LOG_LEVEL` | Optional | `info` | Minimum log level for structured HTTP logs in production (`debug`, `info`, `warn`, `error`). |
| `SENTRY_DSN` | Optional | `https://<key>@o0.ingest.sentry.io/<project>` | Optional Sentry DSN telemetry hook recorded in unhandled-exception error logs and `/api/health/ready`. |

### AI Assistant Integration (Backend Only — Never Expose to Frontend)

| Variable | Required | Example / Default | Purpose & Security Notes |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | Conditional | `<google-gemini-api-key>` | Server-side Google Gemini API key. Never prefix with `VITE_`. |
| `GEMINI_MODEL` | Optional | `gemini-3.5-flash-lite` | Supported model identifier (`gemini-3.5-flash-lite`, `gemini-2.5-flash`, `gemini-2.5-pro`, etc.). |
| `GEMINI_TIMEOUT_MS` | Optional | `30000` | Request timeout in milliseconds (`1000`–`120000`). |

### GitHub App & Webhook Integration (Backend Only)

| Variable | Required | Example / Default | Purpose & Security Notes |
| --- | --- | --- | --- |
| `GITHUB_APP_ID` | Conditional | `<numeric-app-id>` | GitHub App ID from GitHub Developer Settings. |
| `GITHUB_APP_SLUG` | Conditional | `your-devflow-app` | URL slug used for `/apps/<slug>/installations/new`. |
| `GITHUB_APP_PRIVATE_KEY` | Conditional | `-----BEGIN RSA PRIVATE KEY-----\n...\n-----END RSA PRIVATE KEY-----` | PEM private key (use literal `\n` escapes if pasted as a single line). |
| `GITHUB_CLIENT_ID` | Optional | `<oauth-client-id>` | GitHub App / OAuth Client ID (optional OAuth fallback). |
| `GITHUB_CLIENT_SECRET` | Optional | `<oauth-client-secret>` | GitHub App / OAuth Client Secret. |
| `GITHUB_WEBHOOK_SECRET` | **Yes** (if webhooks enabled) | `<random-webhook-secret>` | Secret used by `verifyGitHubWebhookSignature` (`X-Hub-Signature-256` HMAC-SHA256 + `timingSafeEqual`). |
| `GITHUB_TOKEN_ENCRYPTION_KEY` | **Yes** (recommended) | `<64-char random hex>` | Key material for AES-256-GCM encryption of cached installation tokens stored in PostgreSQL (`encrypted_access_token`). |
| `GITHUB_API_URL` | Optional | `https://api.github.com` | Upstream GitHub REST API base URL. |

---

## 2. Frontend Environment Variables (`frontend`)

Set these in **Vercel Project Settings -> Environment Variables** (or `frontend/.env` locally). Only variables prefixed with `VITE_` are bundled into the browser client.

| Variable | Required | Example | Purpose |
| --- | --- | --- | --- |
| `VITE_API_BASE_URL` | **Yes** | `https://api.example.com/api` | Public base URL of the deployed DevFlow AI backend REST API (must include `/api` suffix and use HTTPS in production). |

> [!IMPORTANT]
> Never create `VITE_GEMINI_API_KEY`, `VITE_GITHUB_CLIENT_SECRET`, `VITE_JWT_ACCESS_SECRET`, or `VITE_DATABASE_URL`. Any `VITE_*` variable is publicly readable inside the compiled client JavaScript bundle.
