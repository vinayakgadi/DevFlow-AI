# DevFlow AI — GitHub Repository Access Investigation & Fix Report

**Date:** 2026-12-07  
**App Slug:** `devflow-i` (App Name: `devflow@i`)  
**Status:** Root Cause Confirmed Against Live GitHub API + Code-Level Fixes Implemented & Verified  

---

## 1. Executive Summary

Live testing against the real GitHub REST API and PostgreSQL confirmed that **DevFlow AI's GitHub App JWT authentication, installation token exchange, database association, and `GET /installation/repositories` integration are all functioning**, returning `HTTP 200 OK`.

GitHub returned **`total_count: 0` (`repositories: []`)** for installation `188599337` because:

1. **GitHub App `devflow-i` currently has no repository permissions configured (`permissions: {}`)** on GitHub Developer Settings. Without `Metadata: Read-only`, `Contents: Read-only`, and `Pull requests: Read-only`, GitHub issues an empty-scoped installation access token and exposes `0` repositories.
2. **GitHub Installation `188599337` on `@forgood8055-dev` has `repository_selection: "selected"` with 0 repositories selected** on GitHub.

In addition to the external GitHub App configuration gap, three real code defects were discovered and fixed in DevFlow AI:

1. **Missing API Pagination (`backend/src/services/githubClient.service.ts`):** `listInstallationRepositories` and `listBranches` only fetched page 1 (`per_page=100`), silently truncating accounts with more than 100 repositories or repositories with more than 100 branches.
2. **Empty-Permission / Zero-Repository Diagnostic Blindness (`frontend/src/pages/GitHubIntegrationPage.tsx` & `frontend/src/services/github.service.ts`):** When an active GitHub App installation had empty permissions (`permissions: {}`) or `0` accessible repositories, the UI showed only `"No matching repositories found."` without explaining the missing GitHub App permissions or linking to GitHub's installation settings.
3. **Cross-Organization Stale State (`frontend/src/pages/GitHubIntegrationPage.tsx`):** Switching the active DevFlow organization did not clear `availableRepos` / modal state or reset `selectedProjectId` if it held a project UUID from the previous organization.

---

## 2. 10-Point Diagnostic Checklist (Live Evidence)

All live checks below were executed cleanly against GitHub's production API (`https://api.github.com`) and DevFlow AI's PostgreSQL database without exposing private keys, access tokens, or secrets.

| # | Check Area | Observed Status & Live Evidence | Result |
|---|------------|--------------------------------|--------|
| 1 | GitHub App installation status & ID | `GET /app` returned `200 OK` (`slug: "devflow-i"`, `name: "devflow@i"`, `installations_count: 1`). `GET /app/installations` returned active installation `id: 188599337` (`suspended_at: null`). | Verified |
| 2 | Installed on user account / organization | Installed on `@forgood8055-dev` (`accountType: "User"`, `target_type: "User"`). | Verified |
| 3 | Repository access permissions on GitHub | Both `GET /app` and `GET /app/installations` show `permissions: {}` and `events: []`. Installation `188599337` uses `repository_selection: "selected"` with `0` repos selected. | **Root Cause Identified** |
| 4 | Installation access token generation | `POST /app/installations/188599337/access_tokens` succeeded (`HTTP 201`), returning a valid installation token (`expiresAt: 2026-12-07T12:42:12.000Z`, `permissions: {}`, `repository_selection: "selected"`). | Working |
| 5 | Calling `GET /installation/repositories` | `realGitHubClient.listInstallationRepositories` calls `GET /installation/repositories?per_page=100&page=1` with `Bearer <installation_token>`. Direct call returned `HTTP 200`. | Working |
| 6 | GitHub API response payload | `GET /installation/repositories` returned `HTTP 200` with `total_count: 0`, `repositories: []`, `repository_selection: "selected"`. | Confirmed Empty by GitHub |
| 7 | Pagination implementation | Previously missing (`per_page=100` single request). Fixed to iterate `page=1..10` using `total_count` and page size exhaustion, with duplicate-ID protection, OAuth `/user/repos` fallback pagination, and `listBranches` pagination. | Fixed |
| 8 | Installation <-> DevFlow Organization mapping | PostgreSQL `GitHubInstallation` row `8e31ca31-890c-4d3d-9ae1-ce224b599fc6` (`status: "ACTIVE"`, `installationExternalId: "188599337"`, `permissions: {}`) is accurately associated with organization `Dataman` (`id: 81a27c2c-0547-434b-b0c0-0eea914d5218`, `slug: "dataman-heyf"`). (An older disconnected record `188555672` is marked `DISCONNECTED`.) | Verified |
| 9 | Backend repository listing response | `listAvailableRepositories` for org `Dataman` executed cleanly via PostgreSQL + live GitHub API and returned `[]` (no spurious error, matching GitHub's `total_count: 0`). | Verified |
| 10 | Frontend loading, org selection & error handling | Fixed stale `selectedProjectId` and stale modal/`availableRepos` state when switching organizations; added clear empty-permission warning banner and installation settings link (`https://github.com/settings/installations/188599337`). | Fixed |

---

## 3. Code Changes Implemented

1. **`backend/src/services/githubClient.service.ts`**
   - Updated `realGitHubClient.listInstallationRepositories` to paginate across `page=1..10` (`per_page=100`) for both `GET /installation/repositories` (respecting `total_count`) and the OAuth `GET /user/repos` fallback, deduplicating repository IDs safely.
   - Updated `realGitHubClient.listBranches` to paginate across `page=1..10` (`per_page=100`).
2. **`frontend/src/services/github.service.ts`**
   - Added optional `permissions?: Record<string, string> | null` to the `GitHubInstallation` interface so frontend UI inspects the safe permission map returned by `GET /api/github/status`.
3. **`frontend/src/pages/GitHubIntegrationPage.tsx`**
   - Fixed `loadWorkspace` and added an `activeOrg?.id` reset effect so `selectedProjectId`, `availableRepos`, `connectModalOpen`, `repoSearch`, `commits`, `pullRequests`, and `repoLinks` stay scoped cleanly to the currently selected organization (also clearing modal/list state on disconnect).
   - Added actionable warning callouts in both the GitHub connection card and repository selector modal when an active installation has `permissions: {}` or returns `0` repositories, including a direct external link to `https://github.com/settings/installations/<id>` for numeric GitHub App installation IDs.
4. **`backend/src/scripts/testPhase8SecurityAndUnit.ts`**
   - Added `Unit 10` testing multi-page pagination (>100 repositories and >100 branches) and empty (`total_count: 0`) repository handling in `realGitHubClient`.

---

## 4. Verification Results (Run After Final Edits)

- **Backend Typecheck & Build:** `npm run typecheck && npm run build` (`prisma generate && tsc`) — Passed (exit code `0`).
- **Frontend Typecheck, Unit Tests & Build:**
  - `npx tsc --noEmit` — Passed (exit code `0`).
  - `npm test` (Vitest) — Passed: `2 test files, 12/12 tests passed`.
  - `npm run build` (Vite) — Passed (exit code `0`).
- **Phase 8 Security & Unit Suite (`backend/src/scripts/testPhase8SecurityAndUnit.ts`):** Passed `19/19` checks (including new `Unit 10` pagination check).
- **Phase 6 GitHub Integration Suite (`backend/src/scripts/testPhase6GitHub.ts`):** Passed `26/26` checks.
- **Phase 8 E2E Suite (`backend/src/scripts/testPhase8E2E.ts`):** Passed `13/13` workflows.
- **Live Non-Mocked GitHub API + PostgreSQL Diagnostic (after final build):**
  - `getInstallationDetails('188599337')` -> `accountLogin: "forgood8055-dev"`, `permissions: {}`, `suspended_at: null`
  - `createInstallationAccessToken('188599337')` -> Token acquired cleanly (`tokenReceived: true`)
  - `GET /installation/repositories?per_page=100&page=1` -> `HTTP 200`, `total_count: 0`, `repositories_length: 0`, `repository_selection: "selected"`
  - `listAvailableRepositories` for org `Dataman` (`81a27c2c-0547-434b-b0c0-0eea914d5218`) -> `0` repositories (accurate reflection of GitHub API response)

---

## 5. Required GitHub App Configuration Action (User Steps)

Code fixes alone cannot override GitHub's external App permissions or repository grant. To see repositories in DevFlow AI:

1. **Configure GitHub App Permissions for `devflow-i`:**
   - Open GitHub **Settings -> Developer settings -> GitHub Apps -> `devflow@i` (`devflow-i`) -> Permissions & events -> Repository permissions**.
   - Grant:
     - **Metadata:** `Read-only` (required by GitHub for installation repository listing)
     - **Contents:** `Read-only` (required for branches and commits)
     - **Pull requests:** `Read-only` (required for pull request sync)
   - Save changes.
2. **Approve Permissions & Grant Repository Access on `@forgood8055-dev`:**
   - Open https://github.com/settings/installations/188599337 (while signed in as `@forgood8055-dev`).
   - Review and **Accept new permissions** if prompted by GitHub after Step 1.
   - Under **Repository access**, select either **All repositories** or choose the specific repositories you want DevFlow AI to access, then click **Save**.
3. **Refresh DevFlow AI:**
   - Re-click **Connect GitHub** (optional if permissions refresh is needed in DB metadata) or open **Connect Repository** on the GitHub Integration page inside organization **Dataman**. Your repositories will appear immediately.
