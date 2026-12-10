# DevFlow AI — AI-Powered Project Management & Development Platform

DevFlow AI is a full-stack multi-tenant engineering workspace that brings together project planning, agile sprints, Kanban task execution, bug tracking, real-time delivery analytics, CSV reporting, Google Gemini AI workflows, and GitHub App repository synchronization in a single platform.

---

## Project Overview

Built for software teams managing multiple workspaces and products, DevFlow AI isolates organization data with role-based access control (RBAC), secures sessions with rotating HttpOnly refresh tokens, encrypts third-party GitHub credentials with AES-256-GCM at rest, and runs AI operations strictly on the backend so provider keys never reach browser clients.

---

## Key Features

- **Authentication & Security:** JWT access tokens held in memory, rotating SHA-256 hashed refresh tokens in HttpOnly cookies with reuse detection, `bcryptjs` password hashing, Helmet headers, strict CORS allowlists, and tiered rate limiting.
- **Multi-Tenant Organizations & RBAC:** Organization switcher, email invitation tokens with onboarding, and role permissions (`SUPER_ADMIN`, `PROJECT_MANAGER`, `TEAM_LEAD`, `DEVELOPER`).
- **Project, Sprint & Kanban Management:** Project creation with lifecycle tracking (`targetDate`), backlog and sprint planning, drag-and-drop Kanban columns (`BACKLOG`, `TODO`, `IN_PROGRESS`, `IN_REVIEW`, `DONE`), task assignments, and comments.
- **Issue & Bug Tracking:** Detailed bug reports, severity/priority workflows, authenticated attachment uploads/downloads with path-traversal and MIME validation, and resolution notes.
- **Google Gemini AI Workflows:** Backend-orchestrated AI chat, requirement-to-task generation, bug root-cause analysis, test-case generation, sprint summaries, and project risk analysis with secret redaction.
- **GitHub App Integration (`devflow-i`):** GitHub App installation flow (JWT auth + installation access tokens), multi-page repository & branch listing, repository connection to projects, commit & pull request sync, task/issue linking, and HMAC-SHA256 verified webhooks.
- **Analytics, Notifications & CSV Exports:** Project, task, sprint, team workload, and bug analytics dashboards; RFC-4180 formula-safe CSV exports for all five analytics modules; and configurable in-app notifications with deep links.

---

## Technology Stack

### Frontend
- **Framework & Language:** React 19, TypeScript 5.8
- **Build & Dev Server:** Vite 8, Tailwind CSS v4
- **Routing & HTTP:** React Router v7, Axios (with automatic 401 refresh queuing & error normalization)
- **Icons & Testing:** Lucide React, Vitest, React Testing Library, jsdom

### Backend
- **Runtime & Framework:** Node.js, Express 4, TypeScript 5.8
- **Database & ORM:** PostgreSQL 16+, Prisma ORM v6 (`@prisma/client`)
- **Validation & Security:** Zod, `helmet`, `cors`, `express-rate-limit`, `bcryptjs`, `jsonwebtoken`, `cookie-parser`, AES-256-GCM utility encryption
- **AI SDK:** `@google/genai` (Google Gemini API)
- **Integrations:** GitHub REST API & GitHub App Webhooks

---

## Architecture

### Repository Layout

```text
DevFlow-AI/
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma          # Multi-tenant data models & indexes
│   │   └── migrations/            # Production Prisma migrations
│   ├── src/
│   │   ├── app.ts                 # Express middleware, CORS, Helmet, routes
│   │   ├── server.ts              # HTTP server & graceful shutdown
│   │   ├── config/                # Zod env validation & Prisma client
│   │   ├── controllers/           # Route request handlers
│   │   ├── middlewares/           # Auth, RBAC, rate limits, error handling
│   │   ├── routes/                # REST API endpoints (/api/*)
│   │   ├── services/              # Core domain, GitHub, Gemini & analytics logic
│   │   ├── utils/                 # Crypto, cookies, CSV builder, logger
│   │   ├── validations/           # Zod payload schemas
│   │   └── scripts/               # Local DB runner & automated test suites
│   ├── Dockerfile
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── App.tsx                # Lazy-loaded routes & layout shell
│   │   ├── context/               # AuthContext (session & active organization)
│   │   ├── components/            # Kanban, forms, analytics, GitHub & AI panels
│   │   ├── pages/                 # Dashboard, Projects, Tasks, Issues, GitHub, AI, Analytics
│   │   ├── services/              # Typed API clients
│   │   └── __tests__/             # Vitest component & regression tests
│   ├── vercel.json                # SPA rewrites & security headers
│   ├── .env.example
│   └── package.json
├── docs/                          # Phase reports, audit, deployment & security docs
├── docker-compose.yml             # Local PostgreSQL container definition
├── .gitignore
└── README.md
```

### Runtime Request Flow

```text
Browser (React 19 + Vite SPA)
   │  Authorization: Bearer <in-memory JWT> + HttpOnly Refresh Cookie
   ▼
Express API Server (backend/src/app.ts)
   ├── Security Middleware: Helmet, Strict CORS, Rate Limiters, Zod Validation
   ├── Multi-Tenant Guards: Organization Membership & Project RBAC
   ├── External Integrations (Server-side only): Google Gemini API + GitHub App API
   ▼
PostgreSQL ('devflow_db') via Prisma ORM
```

---

## Installation Instructions

### Prerequisites
- Node.js 20+ (LTS) and npm
- PostgreSQL 16+ (or Docker Desktop; optional built-in `npm run db:start` runner included for local development)

### 1. Clone the Repository

```bash
git clone https://github.com/vinayakgadi/DevFlow-AI.git
cd DevFlow-AI
```

### 2. Install Dependencies

```bash
# Backend dependencies
cd backend
npm install

# Frontend dependencies
cd ../frontend
npm install
```

---

## Environment Variable Configuration

Copy each `.env.example` file to `.env` and populate values locally. Never commit `.env` files or real credentials.

### Backend (`backend/.env`)

```env
PORT=5000
NODE_ENV=development
CLIENT_ORIGIN=http://localhost:5173
CLIENT_ORIGINS=
TRUST_PROXY=1
COOKIE_SAME_SITE=
LOG_LEVEL=info
SENTRY_DSN=

DATABASE_URL="postgresql://postgres:postgres@localhost:5432/devflow_db?schema=public"

JWT_ACCESS_SECRET="replace_with_a_secure_random_access_secret_min_32_chars"
JWT_REFRESH_SECRET="replace_with_a_secure_random_refresh_secret_min_32_chars"
JWT_ACCESS_EXPIRES_IN="15m"
JWT_REFRESH_EXPIRES_IN="7d"
COOKIE_SECRET="replace_with_a_secure_cookie_secret_min_32_chars"

# Google Gemini AI (Backend Only)
GEMINI_API_KEY=""
GEMINI_MODEL="gemini-3.5-flash-lite"
GEMINI_TIMEOUT_MS=30000

# GitHub App & Webhook Configuration (Backend Only)
GITHUB_APP_ID=""
GITHUB_APP_SLUG=""
GITHUB_APP_PRIVATE_KEY=""
GITHUB_CLIENT_ID=""
GITHUB_CLIENT_SECRET=""
GITHUB_WEBHOOK_SECRET=""
GITHUB_TOKEN_ENCRYPTION_KEY=""
GITHUB_API_URL="https://api.github.com"
```

### Frontend (`frontend/.env`)

```env
VITE_API_BASE_URL=http://localhost:5000/api
```

---

## Database Setup Using Prisma

### Option A: Docker Compose PostgreSQL

```bash
docker compose up -d
```

### Option B: Built-In Local PostgreSQL Runner

```bash
cd backend
npm run db:start
```

### Apply Schema & Generate Client

```bash
cd backend
npx prisma generate
npx prisma migrate deploy
# Or for local prototype sync:
npx prisma db push
```

---

## Development & Test Commands

### Backend (`backend/`)
- `npm run dev` — Start Express API in watch mode (`http://localhost:5000`)
- `npm run typecheck` — Run strict TypeScript check (`tsc --noEmit`)
- `npm run build` — Generate Prisma Client and compile TypeScript to `dist/`
- `npm start` — Run compiled production server (`node dist/server.js`)
- `npm test` — Run Phase 8 Security/Unit & E2E verification suites
- `npx tsx src/scripts/testPhase6GitHub.ts` — Run GitHub integration regression suite
- `npx tsx src/scripts/testPhase7.ts` — Run Analytics, Notifications & CSV export suite

### Frontend (`frontend/`)
- `npm run dev` — Start Vite dev server (`http://localhost:5173`)
- `npm test` — Run Vitest component & regression test suite
- `npm run build` — Typecheck and bundle production assets into `dist/`

---

## GitHub Integration Setup

1. Create a GitHub App in **GitHub Settings → Developer settings → GitHub Apps**.
2. Set the **Callback URL** to `<CLIENT_ORIGIN>/github/callback` (for local development: `http://localhost:5173/github/callback`) and enable webhook delivery pointing to `<API_URL>/api/github/webhook`.
3. Under **Permissions & events → Repository permissions**, enable:
   - **Metadata:** `Read-only` (required for repository listing)
   - **Contents:** `Read-only` (required for commit and branch synchronization)
   - **Pull requests:** `Read-only` (required for PR synchronization and linking)
4. Subscribe to events: **Push**, **Pull request**, and **Installation** (optional).
5. Add `GITHUB_APP_ID`, `GITHUB_APP_SLUG`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_WEBHOOK_SECRET`, and a 32+ character `GITHUB_TOKEN_ENCRYPTION_KEY` into `backend/.env`.
6. Restart the backend, install the App on your target GitHub account/organization, approve repository access (**All repositories** or selected repositories), and connect repositories inside DevFlow AI's **GitHub Integration** page.

---

## Gemini AI Configuration

1. Generate an API key in [Google AI Studio](https://aistudio.google.com/).
2. Configure `GEMINI_API_KEY` and `GEMINI_MODEL` (for example `gemini-3.5-flash-lite`) inside `backend/.env`.
3. `GEMINI_API_KEY` is validated and accessed exclusively on the backend (`backend/src/services/gemini.service.ts`), with automatic secret scrubbing before persisting interactions or logging errors.

---

## Screenshots

Add application screenshots under `docs/screenshots/` and link them below:

| Module | Preview |
|---|---|
| Workspace Dashboard | `docs/screenshots/dashboard.png` *(Executive KPIs, project progress, and recent activity)* |
| Agile Kanban & Sprints | `docs/screenshots/kanban-board.png` *(Interactive Kanban columns, sprint planning, and filters)* |
| GitHub Integration | `docs/screenshots/github-integration.png` *(Connected installations, repositories, commits, and PR links)* |
| Google Gemini AI Assistant | `docs/screenshots/ai-assistant.png` *(Task generation, bug diagnosis, and risk analysis)* |
| Analytics & CSV Reports | `docs/screenshots/analytics.png` *(Charts and RFC-4180 CSV downloads across 5 datasets)* |

---

## Future Enhancements

- Object storage adapter (S3 / Cloudflare R2) for serverless attachment persistence beyond local disk
- Real-time collaborative WebSocket board updates for Kanban transitions and notifications
- Automated CI/CD pipeline status checks synced directly alongside GitHub Pull Requests
- PlayWright / Cypress scheduled browser smoke suite in GitHub Actions
