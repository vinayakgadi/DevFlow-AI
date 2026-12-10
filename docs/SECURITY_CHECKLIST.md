# DevFlow AI — Production Security Audit & Verification Checklist

Every item below corresponds to controls implemented and verified in the DevFlow AI codebase prior to production release.

---

## 1. Authentication, Sessions & Cryptography

- [x] **Password Hashing:** `bcryptjs` with 12 salt rounds (`hashPassword` / `verifyPassword` in [crypto.ts](file:///d:/DevFlow%20AI/DevFlow-AI/backend/src/utils/crypto.ts)). Weak/short passwords rejected by Zod validation schemas.
- [x] **JWT Access & Refresh Tokens:** Separate signing keys (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`), short-lived access tokens (`15m`), 7-day refresh tokens (`7d`).
- [x] **Refresh Token Rotation & Replay Detection:** Refresh tokens stored hashed (SHA-256) in PostgreSQL `RefreshToken`; rotation revokes the predecessor token and revokes all user sessions if replay is detected.
- [x] **HttpOnly Refresh Cookies:** Delivered via `HttpOnly` cookie (`devflow_refresh_token`) with `secure: NODE_ENV === 'production'` and configurable `COOKIE_SAME_SITE` (`none` default in cross-origin HTTPS production, `lax` in development) in [cookie.ts](file:///d:/DevFlow%20AI/DevFlow-AI/backend/src/utils/cookie.ts).
- [x] **Sensitive Integration Token Encryption:** GitHub installation tokens encrypted at rest in PostgreSQL using AES-256-GCM with random 12-byte IVs and authentication tags (`encryptSecret` / `decryptSecret`).
- [x] **Production Startup Secret Enforcement:** `validateProductionSecrets` in [env.ts](file:///d:/DevFlow%20AI/DevFlow-AI/backend/src/config/env.ts) aborts startup when `NODE_ENV=production` if development fallback strings or secrets shorter than 32 characters are supplied.

---

## 2. Authorization, Multi-Tenancy & Input Validation

- [x] **Strict Authentication Default:** Protected API routers enforce `authenticate` middleware (`401` on missing/expired/invalid JWT).
- [x] **Tenant & Organization Isolation:** Service-layer checks (`verifyOrgAccess`, `verifyOrganizationAccess`, `verifyProjectAccess`) scope queries by authenticated `userId` and organization membership, returning `403` on cross-organization access attempts (verified across tasks, sprints, bugs, AI, GitHub, notifications, analytics, and CSV exports).
- [x] **Role-Based Access Control (RBAC):** Privileged administrative operations (organization invitations, member management, GitHub authorization/disconnect) enforce `SUPER_ADMIN` / `PROJECT_MANAGER` / `TEAM_LEAD` roles as required.
- [x] **Schema Validation:** All request bodies, query filters, and webhook/GitHub API payloads validated via **Zod** schemas (`addOrgMemberHandler` validated via `addOrgMemberSchema` as well).
- [x] **SQL Injection Prevention:** All database queries use parameterized Prisma Client operations; zero unparameterized raw SQL string concatenation.

---

## 3. HTTP Hardening, CORS, Rate Limiting & Uploads

- [x] **Security Headers (`helmet`):** Configured globally on Express (`X-Content-Type-Options: nosniff`, `X-Frame-Options`, `Strict-Transport-Security` over HTTPS, etc.) and on Vercel static routes in [vercel.json](file:///d:/DevFlow%20AI/DevFlow-AI/frontend/vercel.json).
- [x] **Strict CORS Origin Allowlist:** `parseAllowedCorsOrigins` validates `Origin` headers dynamically in [app.ts](file:///d:/DevFlow%20AI/DevFlow-AI/backend/src/app.ts). Development localhost origins are automatically excluded when `NODE_ENV=production`.
- [x] **Reverse Proxy Awareness:** `app.set('trust proxy', env.TRUST_PROXY)` ensures accurate client IP attribution behind CDN/load balancers.
- [x] **Multi-Tier Rate Limiting:**
  - Global `/api` limiter (`600` req / 15 min in production; skips `/api/health*` and `/api/github/webhook`).
  - Brute-force auth limiter on `/api/auth/register`, `/login`, `/forgot-password`, `/reset-password` (`15` req / 15 min in production).
  - Gemini quota limiter on `/api/ai/*` (`40` req / 15 min in production).
- [x] **Payload Size Caps:**
  - Global `1MB` JSON limit on standard API routes (`413 PAYLOAD_TOO_LARGE` when exceeded).
  - Strict `64KB` payload cap enforced on `/api/ai/*` routes.
  - Up to `15MB` JSON permitted exclusively on `/api/issues/:issueId/attachments` (enforcing `10MB` decoded binary cap in `storageService`).
- [x] **File Upload & Download Security:** MIME allowlist (`PNG`, `JPEG`, `GIF`, `WEBP`, `PDF`, `TXT`, `MD`, `CSV`, `JSON`, `ZIP`), UUID storage keys immune to path traversal (`path.basename`), and `X-Content-Type-Options: nosniff` + `Cache-Control: private, no-store` + sanitized `Content-Disposition` headers in [issueAttachment.controller.ts](file:///d:/DevFlow%20AI/DevFlow-AI/backend/src/controllers/issueAttachment.controller.ts).
- [x] **CSV Formula Injection Neutralization:** `escapeCsvCell` in [csv.ts](file:///d:/DevFlow%20AI/DevFlow-AI/backend/src/utils/csv.ts) prefixes leading `=`, `+`, `\t`, `@` spreadsheet triggers with `'`.

---

## 4. External Integrations & Secret Hygiene

- [x] **GitHub Webhook HMAC Verification:** Raw request buffer retained in `req.rawBody` before JSON parsing; `verifyGitHubWebhookSignature` verifies `X-Hub-Signature-256` with `crypto.timingSafeEqual`.
- [x] **Google Gemini Key Protection & Prompt Scrubbing:** `GEMINI_API_KEY` stays server-only in `backend/.env`; `sanitizeTextForAI` scrubs Google keys (`AIza*`, `AQ.*`), `Bearer` tokens, JWTs, `ghp_*` PATs, and password fields before forwarding prompts or logging errors.
- [x] **Error Leakage Prevention & Log Redaction:** Production error responses suppress stack traces and internal exception details; `requestLogger` redacts sensitive query string parameters (`?key=`, `?token=`, `?secret=`, `?password=`) and emits correlation IDs (`X-Request-Id`).
- [x] **Non-Root Container Execution:** [Dockerfile](file:///d:/DevFlow%20AI/DevFlow-AI/backend/Dockerfile) runs the API server as unprivileged user `devflow` (`nodejs` group), excluding `.env` files via `.dockerignore`.
