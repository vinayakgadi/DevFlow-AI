# DevFlow AI — Phase 6 Report: GitHub Integration

## 1. Overview & Features Implemented

Phase 6 introduces multi-tenant GitHub integration into **DevFlow AI**, linking GitHub App / OAuth installations, repositories, commits, pull requests, task/defect branch & PR links, and signed webhook processing while preserving all Phases 1–5 functionality and maintaining the **Deep Navy (`#101C2C`) + Teal (`#14B8A6`) + White (`#FFFFFF` / `#F8FAFC`)** design system.

### Key Capabilities Delivered
1. **GitHub Account Connection & Lifecycle**
   - Initiates secure GitHub App installation (`https://github.com/apps/<slug>/installations/new?state=...`) or OAuth code exchange using short-lived HMAC/JWT-signed state tokens (`signOAuthState` / `verifyOAuthState`).
   - Encrypts stored installation/OAuth tokens using AES-256-GCM (`encryptSecret` / `decryptSecret`) in PostgreSQL and clears tokens automatically on disconnect, revocation, or expiration.
   - Detects `401` / suspended installations (`GitHubApiAuthError`) and transitions `GitHubInstallation.status` to `REVOKED` or `EXPIRED`.
2. **Repository Management**
   - Lists and searches repositories accessible to the organization's active GitHub installation.
   - Connects repositories to DevFlow AI projects (with owner, name, description, URL, default branch, and visibility) while preventing duplicate repository connections inside an organization or project (`409 Conflict`).
   - Enforces organization-admin / Project Manager / Team Lead / Project Owner authorization for account and repository connection/disconnection (`403 Forbidden` for plain Developers and cross-organization users).
3. **Commit & Pull Request Tracking**
   - Syncs and displays recent commits (message, 7-character SHA badge, author name/login, branch, timestamp, external commit URL).
   - Syncs and displays pull requests (PR `#number`, title, `OPEN` / `MERGED` / `CLOSED` status, author, `sourceBranch -> targetBranch`, creation date, external PR URL) with status filtering.
   - Strictly read-only: DevFlow AI never merges pull requests, pushes commits, or executes repository code.
4. **Task & Issue Integration**
   - Associates DevFlow AI tasks and defect issues with GitHub branches (`BRANCH`) or pull requests (`PULL_REQUEST`).
   - Validates same-organization and same-project ownership before linking (`403` on cross-project/cross-org targets) and prevents duplicate links (`409`).
   - Never mutates task or issue statuses automatically when PRs or links change.
5. **Secure Webhook Processing (`POST /api/github/webhook`)**
   - Captures exact raw request bytes (`req.rawBody`) in `app.ts` and verifies `X-Hub-Signature-256` against `GITHUB_WEBHOOK_SECRET` using `crypto.timingSafeEqual`.
   - Enforces idempotency via unique `X-GitHub-Delivery` tracking in `GitHubWebhookEvent`, safely ignoring duplicate deliveries/retries without duplicating database rows.
   - Handles `push`, `pull_request` (`opened`, `synchronize`, `reopened`, `edited`, `closed` / `merged`), and `installation` (`deleted`, `suspend`) events and logs organization/project activity in `ActivityLog`.

---

## 2. Architecture & Integration Flow

1. **Authorization Flow:**
   - Authorized admin/manager invokes `POST /api/github/authorize` → backend returns a signed URL containing `state` (JWT-signed `userId`, `organizationId`, nonce, 15m TTL).
   - After GitHub redirects back to `/github/callback`, frontend passes `state` + `installationId` (or `code`) to `POST /api/github/callback`.
   - Backend validates `state`, calls GitHub API (RS256 App JWT → `POST /app/installations/:id/access_tokens`), validates responses via Zod schemas, encrypts the token with AES-256-GCM, and saves `GitHubInstallation`.
2. **Sync & Inspection Flow:**
   - Repository listing, commits, pull requests, and branches decrypt the installation token on the backend (refreshing App installation tokens automatically when expired), validate external GitHub responses with Zod, and persist normalized metadata in PostgreSQL.
3. **Webhook Ingestion Flow:**
   - `POST /api/github/webhook` verifies `X-Hub-Signature-256` over `rawBody`, checks `X-GitHub-Delivery` for replay protection, updates `GitHubCommit` / `GitHubPullRequest` / `GitHubInstallation`, and creates an `ActivityLog` entry.

---

## 3. Database Changes

Added enums & models in `backend/prisma/schema.prisma` (applied via `npx prisma db push` without losing existing data):
- **Enums:** `GitHubInstallationStatus` (`ACTIVE`, `DISCONNECTED`, `REVOKED`, `EXPIRED`), `GitHubPRStatus` (`OPEN`, `MERGED`, `CLOSED`), `GitHubLinkType` (`BRANCH`, `PULL_REQUEST`).
- **`GitHubInstallation` (`github_installations`):** stores `organizationId`, `connectedById`, `installationExternalId`, `accountLogin`, `accountType`, `encryptedAccessToken`, `tokenExpiresAt`, `status`, unique on `[organizationId, installationExternalId]`.
- **`GitHubRepository` (`github_repositories`):** links `organizationId`, `projectId`, `installationId`, `githubRepoId`, `fullName`, `defaultBranch`, `visibility`, unique on `[projectId, githubRepoId]` and `[organizationId, githubRepoId]`.
- **`GitHubCommit` (`github_commits`):** stores `repositoryId`, `sha`, `message`, `authorName`, `authorLogin`, `branch`, `htmlUrl`, `committedAt`, unique on `[repositoryId, sha]`.
- **`GitHubPullRequest` (`github_pull_requests`):** stores `repositoryId`, `githubPrId`, `number`, `title`, `status`, `authorLogin`, `sourceBranch`, `targetBranch`, `htmlUrl`, timestamps, unique on `[repositoryId, number]`.
- **`GitHubTaskLink` (`github_task_links`):** links `taskId` or `issueId` to `repositoryId` + optional `pullRequestId` / `branchName`, unique on `[taskId, repositoryId, linkType, branchName]`, `[taskId, pullRequestId]`, and `[issueId, pullRequestId]`.
- **`GitHubWebhookEvent` (`github_webhook_events`):** deduplicates deliveries with unique `deliveryId` and stores `eventType`, `action`, `payloadHash`, `status`.

---

## 4. Backend API Endpoints

All user-facing routes under `/api/github/*` require JWT `authenticate` (except `POST /api/github/webhook`, which requires valid HMAC-SHA256 `X-Hub-Signature-256`):

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/github/status?organizationId=...` | Safe account & config status (never returns tokens/secrets) |
| `POST` | `/api/github/authorize` | Generates signed GitHub App / OAuth authorization URL |
| `GET`/`POST` | `/api/github/callback` | Validates state & stores encrypted GitHub installation |
| `POST` | `/api/github/disconnect` | Disconnects installation and clears encrypted token |
| `GET` | `/api/github/repositories/available` | Lists & searches repositories accessible to installation |
| `GET` | `/api/github/repositories` | Lists connected repositories for organization/project |
| `POST` | `/api/github/repositories/connect` | Connects a repository to a DevFlow AI project & syncs metadata |
| `DELETE` | `/api/github/repositories/:repositoryId` | Disconnects repository from project |
| `POST` | `/api/github/repositories/:repositoryId/sync` | Syncs latest commits & pull requests from GitHub |
| `GET` | `/api/github/repositories/:repositoryId/commits` | Lists commits (optional `?branch=` & `?sync=true`) |
| `GET` | `/api/github/repositories/:repositoryId/pull-requests` | Lists PRs (optional `?status=OPEN\|MERGED\|CLOSED` & `?sync=true`) |
| `GET` | `/api/github/repositories/:repositoryId/branches` | Lists repository branches |
| `GET` | `/api/github/links` | Lists branch/PR links filtered by org, project, task, or issue |
| `POST` | `/api/github/links` | Links a task or issue to a branch or pull request |
| `DELETE` | `/api/github/links/:linkId` | Removes a GitHub link |
| `POST` | `/api/github/webhook` | Verifies HMAC signature, deduplicates & processes GitHub webhooks |

---

## 5. Frontend UI Components & Routes

- **`frontend/src/pages/GitHubIntegrationPage.tsx`** (`/github`, `/repos`, `/github/callback`): Connection status card, Connect/Disconnect actions, searchable repository selector modal, connected repositories list, commit feed, PR feed with status filters (`ALL`, `OPEN`, `MERGED`, `CLOSED`), and linked tasks/issues tab.
- **`frontend/src/components/github/ProjectGitHubTab.tsx`**: Dedicated `"GitHub"` tab inside `ProjectDetailsPage.tsx` showing connected project repos, sync button, commits, PRs, and task/issue links.
- **`frontend/src/components/github/GitHubLinksSection.tsx`**: Embedded inside both `TaskDetailModal.tsx` and `IssueDetailsPage.tsx` to attach/view/remove branch and PR links directly from tasks and bug reports.
- **`frontend/src/components/layout/Sidebar.tsx`**: Updated navigation link to `/github` (`GitHub & Repos`, `Phase 6` badge) in Deep Navy + Teal.

---

## 6. Environment Variables & GitHub App Setup

Configure these variables in `backend/.env` (**never** in frontend `.env`):

```env
GITHUB_APP_ID=""
GITHUB_APP_SLUG=""
GITHUB_APP_PRIVATE_KEY=""        # PEM private key (\n escaped for single-line .env)
GITHUB_CLIENT_ID=""              # Optional OAuth fallback
GITHUB_CLIENT_SECRET=""          # Optional OAuth fallback
GITHUB_WEBHOOK_SECRET=""         # Webhook HMAC-SHA256 signing secret
GITHUB_TOKEN_ENCRYPTION_KEY=""   # Dedicated secret for AES-256-GCM token encryption
GITHUB_API_URL="https://api.github.com"
```

### GitHub App Setup Instructions
1. Go to **GitHub → Settings → Developer settings → GitHub Apps → New GitHub App**.
2. Set **Callback URL** to `http://localhost:5173/github/callback` (or your production frontend URL) and **Setup URL** to `http://localhost:5173/github/callback`.
3. Enable **Webhook** and point **Webhook URL** to your backend endpoint `https://<your-domain>/api/github/webhook` with a strong **Webhook secret** (`GITHUB_WEBHOOK_SECRET`).
4. Grant Read-only **Repository permissions**:
   - **Contents:** Read-only
   - **Metadata:** Read-only
   - **Pull requests:** Read-only
5. Subscribe to events: **Push** and **Pull request** (and Installation events).
6. Generate a **Private key (.pem)** and copy the App ID, slug, private key, and webhook secret into `backend/.env`.

---

## 7. Security Implementation

- Private keys, client secrets, webhook secrets, and installation access tokens are never returned by API endpoints, written to logs, or exposed to the frontend.
- OAuth/App installation tokens are encrypted at rest with **AES-256-GCM** (`encryptSecret`) and cleared immediately when disconnected or revoked.
- Webhook payloads are verified using `crypto.timingSafeEqual` over raw bytes (`req.rawBody`), and replays are blocked by unique `X-GitHub-Delivery` tracking.
- Cross-organization and cross-project access checks prevent unauthorized users from viewing repos or linking tasks/issues across tenants.
- GitHub API responses are validated with **Zod** schemas before database persistence.

---

## 8. Test Results

Verified after final edits:
- **Prisma Validation (`npx prisma validate`):** Passed.
- **Backend TypeScript & Build (`npx tsc --noEmit && npm run build`):** Passed (0 errors).
- **Frontend TypeScript & Build (`tsc -b && vite build`):** Passed (0 errors; 1,701 modules built cleanly).
- **Phase 6 GitHub Suite (`node dist/scripts/testPhase6GitHub.js`, mocked GitHub API client):** **23 / 23 passed, 0 failed**:
  - GitHub authorization state URL generation, callback storage, AES-256-GCM DB token encryption check, and non-exposure of secrets.
  - Role-based authorization (`403` for Developer repo connection) and cross-organization isolation (`403` across endpoints).
  - Repository search, connection, duplicate connection rejection (`409`), and disconnection.
  - Commit listing, PR listing, and `MERGED` status filtering.
  - Branch & PR linking on tasks/issues, duplicate link rejection (`409`), link deletion, and verification that task/issue statuses remain unchanged.
  - Invalid webhook signature rejection (`401`), valid `push` and `pull_request` merged webhook processing, and duplicate `X-GitHub-Delivery` deduplication.
  - Rate limit (`429`) and revoked credential (`401` + DB status updated to `REVOKED`) handling + clean disconnect.
- **Phase 5 Regression Check (`node dist/scripts/testPhase5AI.js`):** **27 / 27 passed, 0 failed**.
- **Design Check:** `0` purple/violet/fuchsia/indigo utility classes in new Phase 6 frontend components.

---

## 9. Known Limitations & Manual Testing Notes

- **External Live GitHub Verification:** Automated Phase 6 tests mocked the GitHub HTTP client deterministically via `setGitHubApiClientForTesting` because no real GitHub App credentials are currently configured in `backend/.env`. Live GitHub App authorization, real repo syncing, and live github.com webhook deliveries have **not** yet been tested against a live GitHub App configuration.
- **Manual Testing Steps:**
  1. Populate `GITHUB_APP_ID`, `GITHUB_APP_SLUG`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_WEBHOOK_SECRET`, and `GITHUB_TOKEN_ENCRYPTION_KEY` in `backend/.env`.
  2. Start PostgreSQL (`npm run db:start` in `backend`), backend (`npm run dev` or `node dist/server.js`), and frontend (`npm run dev` in `frontend`).
  3. Log in as an Organization Admin or Project Manager, navigate to **GitHub & Repos** (`/github`), click **Connect GitHub**, approve the installation on GitHub, and connect a repository to a DevFlow AI project.
  4. Inspect synced Commits and Pull Requests in `/github` and inside the project's **GitHub** tab, then open any Task or Issue to attach a branch or PR link.
