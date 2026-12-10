# DevFlow AI — Architecture & Security Specification

## Overview
DevFlow AI is a professional, multi-tenant software development and project management SaaS platform.

## System Topology

```
┌────────────────────────────────────────────────────────┐
│            Frontend: React 19 + TypeScript             │
│        Vite • Tailwind CSS • Axios • Lucide React      │
│     In-Memory Access Token • Silent Refresh Queue      │
└──────────────────────────┬─────────────────────────────┘
                           │ HTTPS / JSON (Bearer Token + HttpOnly Cookie)
                           ▼
┌────────────────────────────────────────────────────────┐
│            Backend: Express + TypeScript API           │
│     Helmet • CORS (Credentials) • Rate Limiting (Brute)│
│       JWT Auth Middleware • Multi-Tenant RBAC Guards   │
└──────────────────────────┬─────────────────────────────┘
                           │ TCP (Port 5432)
                           ▼
┌────────────────────────────────────────────────────────┐
│         Database: PostgreSQL 16+ ('devflow_db')        │
│    Prisma ORM • Hashed Refresh & Reset Tokens • ACID   │
└────────────────────────────────────────────────────────┘
```

---

## 🔒 Security Architecture (Phase 2)

### 1. Password Storage & Hashing
- **Algorithm**: `bcryptjs` with salt work factor of **12**.
- Plaintext passwords are never persisted to disk or logged.

### 2. Token Management & Rotation
- **Access Tokens**: Short-lived (15 minutes), signed with `JWT_ACCESS_SECRET`. Transmitted exclusively via HTTP `Authorization: Bearer <token>` and stored strictly in **client memory** (never in `localStorage` or `sessionStorage` to eliminate XSS token theft).
- **Refresh Tokens**: Long-lived (7 days), signed and cryptographically stored as **SHA-256 hashes** in PostgreSQL (`refresh_tokens` table).
- **Transport**: Transmitted only via **secure, HttpOnly, SameSite=Lax (or Strict in prod)** cookies with path `/`.
- **Automatic Token Rotation & Reuse Detection**:
  - Each invocation of `POST /api/auth/refresh` revokes the incoming refresh token, marks it replaced by the new token hash, and issues a new pair.
  - If an already-revoked or replaced token is presented (potential replay attack), the backend detects the breach and **immediately revokes all active sessions** for that user account.

### 3. Password Reset Workflow
- Single-use, cryptographically secure 32-byte tokens generated via `crypto.randomBytes`.
- Only the **SHA-256 hash** of the token is stored in `password_reset_tokens` with a 1-hour expiration.
- Upon successful reset, the token is flagged as `usedAt` and all active user refresh tokens are revoked across all devices.
- Clean `EmailService` abstraction implemented: simulated in development console, ready for SMTP/Resend/SendGrid in production.

### 4. Multi-Tenant Role-Based Access Control (RBAC)
- Organizations are isolated tenant boundaries.
- Organization Membership Roles:
  - `SUPER_ADMIN`: Platform-level administrator (assigned strictly via secure administrative process; never publicly registerable).
  - `PROJECT_MANAGER`: Creator and administrator of the organization. Can create projects, invite team members, and manage sprint milestones.
  - `TEAM_LEAD`: Manages assigned project teams, assigns/reviews tasks, and tracks squad progress.
  - `DEVELOPER`: View assigned projects and manage permitted tasks.
- **Authorization Enforcement**:
  - `requireOrgMember(paramKey)`: Verifies membership before allowing access to organization scopes.
  - `requireOrgRole([allowedRoles])`: Verifies that the user's role in that specific organization has sufficient privileges.

---

## 🌐 API Specification

### Authentication (`/api/auth`)
| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `POST` | `/api/auth/register` | Register new user + optional first organization | No (Rate Limited) |
| `POST` | `/api/auth/login` | Authenticate with email/password; sets HttpOnly cookie | No (Rate Limited) |
| `POST` | `/api/auth/refresh` | Rotate refresh token & get new access token | Cookie |
| `POST` | `/api/auth/logout` | Revoke session & clear HttpOnly cookie | No |
| `POST` | `/api/auth/forgot-password` | Request password reset token | No (Rate Limited) |
| `POST` | `/api/auth/reset-password` | Execute password reset with token & new password | No (Rate Limited) |
| `GET`  | `/api/auth/me` | Fetch currently authenticated user profile & roles | Bearer Token |

### Organizations (`/api/organizations`)
| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `POST` | `/api/organizations` | Create an organization (Creator is Project Manager) | Bearer Token |
| `GET`  | `/api/organizations` | List all organizations user belongs to | Bearer Token |
| `GET`  | `/api/organizations/:id` | Get organization details, members & projects | Bearer Token + Member |

### Users (`/api/users`)
| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `GET`   | `/api/users/profile` | View profile and organization memberships | Bearer Token |
| `PATCH` | `/api/users/profile` | Update user display name and avatar URL | Bearer Token |
| `PATCH` | `/api/users/change-password` | Change password with current password verification | Bearer Token |
