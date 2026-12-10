import http from 'http';
import path from 'path';
import { prisma } from '../config/database';
import {
  env,
  parseAllowedCorsOrigins,
  validateProductionSecrets,
} from '../config/env';
import { createApp } from '../app';
import {
  decryptSecret,
  encryptSecret,
  generateAccessToken,
  generateRandomToken,
  generateRefreshToken,
  hashPassword,
  hashToken,
  verifyAccessToken,
  verifyPassword,
  verifyRefreshToken,
} from '../utils/crypto';
import { buildCsv, escapeCsvCell } from '../utils/csv';
import { sanitizeTextForAI } from '../services/gemini.service';
import { storageService } from '../services/storage.service';
import { resolveCookieSameSite } from '../utils/cookie';
import { getGitHubClient, setGitHubApiClientForTesting } from '../services/githubClient.service';

interface TestResult {
  name: string;
  passed: boolean;
  details?: string;
}

const results: TestResult[] = [];

function record(name: string, passed: boolean, details?: string) {
  results.push({ name, passed, details });
  const icon = passed ? '✅ PASS' : '❌ FAIL';
  console.log(`${icon} | ${name}${details ? ` -> ${details}` : ''}`);
}

async function runPhase8SecurityAndUnitTests() {
  console.log('===============================================================');
  console.log(' DEVFLOW AI — PHASE 8 UNIT & SECURITY VERIFICATION SUITE');
  console.log('===============================================================\n');

  // =========================================================
  // PART 1: CRYPTO, ENV, CSV, AI SANITIZER & STORAGE UNIT TESTS
  // =========================================================

  const pwHash = await hashPassword('StrongPass#2026!');
  const pwValid = await verifyPassword('StrongPass#2026!', pwHash);
  const pwInvalid = await verifyPassword('WrongPass#2026!', pwHash);
  record('Unit 1: bcrypt password hashing & verification (12 rounds)', pwHash.startsWith('$2') && pwValid && !pwInvalid);

  const rawTok = generateRandomToken(32);
  const hashedTok = hashToken(rawTok);
  record('Unit 2: SHA-256 token hashing deterministic & 64 hex chars', rawTok.length === 64 && hashedTok.length === 64 && hashedTok === hashToken(rawTok));

  const accessTok = generateAccessToken({ userId: 'u-1', email: 'a@b.com', isSuperAdmin: false });
  const refreshTok = generateRefreshToken({ userId: 'u-1', tokenId: 't-1' });
  const verifiedAccess = verifyAccessToken(accessTok);
  const verifiedRefresh = verifyRefreshToken(refreshTok);
  let tamperedRejected = false;
  try {
    verifyAccessToken(accessTok.slice(0, -4) + 'xxxx');
  } catch {
    tamperedRejected = true;
  }
  record(
    'Unit 3: JWT sign, verify, and tampered signature rejection',
    verifiedAccess.userId === 'u-1' && verifiedRefresh.tokenId === 't-1' && tamperedRejected
  );

  const cipher = encryptSecret('ghs_super_secret_token_value');
  const plain = decryptSecret(cipher);
  let cipherTamperRejected = false;
  try {
    const parts = cipher.split(':');
    parts[2] = parts[2].slice(0, -2) + (parts[2].endsWith('aa') ? 'bb' : 'aa');
    decryptSecret(parts.join(':'));
  } catch {
    cipherTamperRejected = true;
  }
  record(
    'Unit 4: AES-256-GCM encryption/decryption & auth-tag tamper rejection',
    plain === 'ghs_super_secret_token_value' && !cipher.includes('ghs_super') && cipherTamperRejected
  );

  const csvCellFormula = escapeCsvCell('=CMD("calc")');
  const csvCellQuotes = escapeCsvCell('Line 1\n"Quoted", value');
  const csvDoc = buildCsv(['Name', 'Notes'], [['Alice', '=SUM(1,2)'], ['Bob', 'a, "b"']]);
  record(
    'Unit 5: RFC-4180 CSV escaping & formula-injection prefixing',
    !csvCellFormula.startsWith('=CMD') &&
      csvCellFormula.includes("'=CMD") &&
      csvCellQuotes === '"Line 1\n""Quoted"", value"' &&
      csvDoc.includes("'=SUM(1,2)") &&
      csvDoc.includes('"a, ""b"""')
  );

  const scrubbed = sanitizeTextForAI(
    'Bearer eyJhbGciOiJIUzI1NiJ9.payload12345.sig67890?key=AIzaSyDummyGoogleKey1234567890abcdef token=ghp_12345678901234567890123456'
  );
  record(
    'Unit 6: Gemini AI prompt/error secret scrubbing',
    !scrubbed.includes('AIzaSyDummy') &&
      !scrubbed.includes('ghp_123456') &&
      !scrubbed.includes('eyJhbGci')
  );

  let badMimeRejected = false;
  try {
    storageService.validateFile('application/x-msdownload', 1024);
  } catch {
    badMimeRejected = true;
  }
  let oversizeRejected = false;
  try {
    storageService.validateFile('image/png', 11 * 1024 * 1024);
  } catch {
    oversizeRejected = true;
  }
  const stored = await storageService.saveFile(Buffer.from('PNG_SAFE_TEST'), '../../evil/../../payload.png', 'image/png');
  const resolvedStoredPath = storageService.getFilePath(stored.storageKey);
  const pathInsideUploads = resolvedStoredPath.startsWith(path.resolve(process.cwd(), 'uploads', 'attachments'));
  let traversalBlocked = false;
  try {
    storageService.getFilePath('../../package.json');
  } catch {
    traversalBlocked = true;
  }
  await storageService.deleteFile(stored.storageKey);
  record(
    'Unit 7: Storage MIME allowlist, 10MB cap, UUID key & path-traversal defense',
    badMimeRejected && oversizeRejected && pathInsideUploads && traversalBlocked && !stored.storageKey.includes('..')
  );

  const weakProdErrors = validateProductionSecrets({
    NODE_ENV: 'production',
    JWT_ACCESS_SECRET: 'devflow_super_secret_jwt_access_key_2026_xyz',
    JWT_REFRESH_SECRET: 'short',
    COOKIE_SECRET: 'valid_production_cookie_secret_at_least_32_characters_long',
  });
  const strongProdErrors = validateProductionSecrets({
    NODE_ENV: 'production',
    JWT_ACCESS_SECRET: 'prod_access_secret_min_32_chars_hex_9f8e7d6c5b4a3210',
    JWT_REFRESH_SECRET: 'prod_refresh_secret_min_32_chars_hex_0123456789abcdef',
    COOKIE_SECRET: 'prod_cookie_secret_min_32_chars_hex_abcdef0123456789',
  });
  const prodOrigins = parseAllowedCorsOrigins('https://app.devflow.ai/', 'https://staging.devflow.ai', 'production');
  record(
    'Unit 8: Production secret validation & strict CORS origin parsing',
    weakProdErrors.length === 2 &&
      strongProdErrors.length === 0 &&
      prodOrigins.includes('https://app.devflow.ai') &&
      prodOrigins.includes('https://staging.devflow.ai') &&
      !prodOrigins.some((o) => o.includes('localhost'))
  );

  record(
    'Unit 9: Cookie SameSite resolver defaults cleanly for dev',
    resolveCookieSameSite() === 'lax' || resolveCookieSameSite() === 'none'
  );

  // Unit 10: GitHub API client multi-page pagination & empty-repository handling
  const originalFetch = globalThis.fetch;
  try {
    setGitHubApiClientForTesting(null);
    const makeRepo = (idx: number) => ({
      id: idx,
      name: `repo-${idx}`,
      full_name: `acme/repo-${idx}`,
      owner: { login: 'acme', avatar_url: null },
      description: `Repository ${idx}`,
      html_url: `https://github.com/acme/repo-${idx}`,
      default_branch: 'main',
      private: false,
      visibility: 'public',
    });
    const repoPagesRequested: string[] = [];
    globalThis.fetch = (async (input: any) => {
      const url = String(input);
      if (url.includes('/installation/repositories')) {
        repoPagesRequested.push(url);
        const page = url.includes('page=2') ? 2 : 1;
        const batch =
          page === 1
            ? Array.from({ length: 100 }, (_, i) => makeRepo(i + 1))
            : Array.from({ length: 15 }, (_, i) => makeRepo(101 + i));
        return new Response(
          JSON.stringify({ total_count: 115, repositories: batch }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/branches')) {
        const page = url.includes('page=2') ? 2 : 1;
        const batch =
          page === 1
            ? Array.from({ length: 100 }, (_, i) => ({ name: `branch-${i + 1}`, protected: false }))
            : Array.from({ length: 5 }, (_, i) => ({ name: `branch-${101 + i}`, protected: false }));
        return new Response(JSON.stringify(batch), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new Error(`Unexpected URL in Unit 10 fetch stub: ${url}`);
    }) as typeof fetch;

    const client = getGitHubClient();
    const pagedRepos = await client.listInstallationRepositories('stub-token');
    const filteredRepos = await client.listInstallationRepositories('stub-token', 'repo-114');
    const pagedBranches = await client.listBranches('stub-token', 'acme', 'repo-1');

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ total_count: 0, repositories: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;
    const emptyRepos = await client.listInstallationRepositories('stub-token');

    record(
      'Unit 10: GitHub client paginates >100 repositories & branches cleanly and handles empty datasets',
      pagedRepos.length === 115 &&
        repoPagesRequested.some((u) => u.includes('page=2')) &&
        filteredRepos.length === 1 &&
        filteredRepos[0].full_name === 'acme/repo-114' &&
        pagedBranches.length === 105 &&
        emptyRepos.length === 0
    );
  } finally {
    globalThis.fetch = originalFetch;
    setGitHubApiClientForTesting(null);
  }

  // =========================================================
  // PART 2: EXPRESS SECURITY HEADERS, CORS, AUTH, PAYLOAD & READINESS
  // =========================================================

  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as any).port;
  const API_BASE = `http://127.0.0.1:${port}/api`;

  const ts = Date.now();
  const createdUserIds: string[] = [];
  const createdOrgIds: string[] = [];

  try {
    const healthRes = await fetch(`${API_BASE}/health?token=should_redact`);
    const readyRes = await fetch(`${API_BASE}/health/ready`);
    const readyJson = await readyRes.json();
    const hasHelmetNoSniff = healthRes.headers.get('x-content-type-options') === 'nosniff';
    const hasRequestId = Boolean(healthRes.headers.get('x-request-id'));
    record(
      'Security 1: Helmet headers, X-Request-Id correlation & /api/health/ready readiness probe',
      healthRes.status === 200 &&
        readyRes.status === 200 &&
        readyJson.status === 'ready' &&
        readyJson.database?.status === 'connected' &&
        typeof readyJson.integrations?.geminiConfigured === 'boolean' &&
        hasHelmetNoSniff &&
        hasRequestId
    );

    const corsAllowed = await fetch(`${API_BASE}/health`, {
      headers: { Origin: 'http://localhost:5173' },
    });
    const corsBlocked = await fetch(`${API_BASE}/health`, {
      headers: { Origin: 'https://evil-attacker.example.com' },
    });
    record(
      'Security 2: CORS allowlist permits configured origin and blocks untrusted origins',
      corsAllowed.headers.get('access-control-allow-origin') === 'http://localhost:5173' &&
        corsBlocked.headers.get('access-control-allow-origin') === null
    );

    const unauthRes = await fetch(`${API_BASE}/projects`);
    record('Security 3: Unauthenticated protected endpoint denied with 401', unauthRes.status === 401);

    // Register test user and check cookie + refresh rotation
    const regRes = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Sec Auditor',
        email: `sec.audit.${ts}@devflow.ai`,
        password: 'StrongAudit#2026Password',
        organizationName: `SecAudit Org ${ts}`,
      }),
    });
    const regJson = await regRes.json();
    const setCookieHeader = regRes.headers.get('set-cookie') || '';
    const accessToken = regJson.data?.accessToken as string;
    if (regJson.data?.user?.id) createdUserIds.push(regJson.data.user.id);
    if (regJson.data?.organization?.id) createdOrgIds.push(regJson.data.organization.id);

    const refreshCookie = setCookieHeader.split(';')[0];
    const refresh1 = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { Cookie: refreshCookie },
    });
    const refresh1Cookie = (refresh1.headers.get('set-cookie') || '').split(';')[0];
    // Reusing the rotated-out refresh token must fail (401)!
    const reuseAttempt = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { Cookie: refreshCookie },
    });
    record(
      'Security 4: HttpOnly refresh token rotation revokes prior token against replay',
      regRes.status === 201 &&
        setCookieHeader.toLowerCase().includes('httponly') &&
        refresh1.status === 200 &&
        Boolean(refresh1Cookie) &&
        reuseAttempt.status === 401
    );

    // Non-attachment >1MB payload guard
    const bigBody = JSON.stringify({ name: 'X'.repeat(1024 * 1024 + 2048) });
    const bigRes = await fetch(`${API_BASE}/projects`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: bigBody,
    });
    record('Security 5: Non-attachment >1MB JSON payload rejected with 413', bigRes.status === 413);

    // AI >64KB payload guard
    const bigAiRes = await fetch(`${API_BASE}/ai/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        organizationId: regJson.data?.organization?.id,
        message: 'A'.repeat(70 * 1024),
      }),
    });
    record('Security 6: AI endpoint >64KB payload rejected with 413', bigAiRes.status === 413);

    // Invalid GitHub webhook HMAC rejected
    const badWebhook = await fetch(`${API_BASE}/github/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-GitHub-Event': 'push',
        'X-Hub-Signature-256': 'sha256=' + '0'.repeat(64),
      },
      body: JSON.stringify({ repository: { id: 1 } }),
    });
    record(
      'Security 7: GitHub webhook invalid HMAC signature rejected (400/401/500 guard)',
      badWebhook.status >= 400 && badWebhook.status < 500
    );

    // Attachment upload + safe download headers check
    const projRes = await fetch(`${API_BASE}/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({
        name: 'Sec Attachment Project',
        key: `SEC${String(ts).slice(-4)}`,
        organizationId: regJson.data?.organization?.id,
      }),
    });
    const projJson = await projRes.json();
    const projectId = projJson.data?.project?.id;
    const issueRes = await fetch(`${API_BASE}/issues`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({
        projectId,
        title: 'Header security attachment test bug',
        description: 'Verifying download security headers.',
      }),
    });
    const issueJson = await issueRes.json();
    const issueId = issueJson.data?.issue?.id;

    const uploadRes = await fetch(`${API_BASE}/issues/${issueId}/attachments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({
        fileName: 'evil"quote.txt',
        mimeType: 'text/plain',
        fileData: Buffer.from('safe attachment bytes').toString('base64'),
      }),
    });
    const uploadJson = await uploadRes.json();
    const attachmentId = uploadJson.data?.attachment?.id;
    const downloadRes = await fetch(`${API_BASE}/issues/${issueId}/attachments/${attachmentId}/download`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const dlNoSniff = downloadRes.headers.get('x-content-type-options') === 'nosniff';
    const dlDisp = downloadRes.headers.get('content-disposition') || '';
    if (attachmentId) {
      await fetch(`${API_BASE}/issues/${issueId}/attachments/${attachmentId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
    }
    record(
      'Security 8: Bug attachment upload/download enforces nosniff & sanitized Content-Disposition',
      uploadRes.status === 201 &&
        downloadRes.status === 200 &&
        dlNoSniff &&
        !dlDisp.includes('evil"quote')
    );

    // Ensure no secret value leaks anywhere in readyJson
    const serializedReady = JSON.stringify(readyJson);
    const noSecretsLeaked =
      !serializedReady.includes(env.JWT_ACCESS_SECRET) &&
      !serializedReady.includes(env.COOKIE_SECRET) &&
      (!env.GEMINI_API_KEY || !serializedReady.includes(env.GEMINI_API_KEY));
    record('Security 9: Readiness/API responses expose zero raw environment secrets', noSecretsLeaked);
  } finally {
    // Cleanup synthetic audit user & org so local database stays tidy
    if (createdOrgIds.length > 0) {
      await prisma.organization.deleteMany({ where: { id: { in: createdOrgIds } } }).catch(() => undefined);
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } }).catch(() => undefined);
    }
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await prisma.$disconnect();
  }

  const passed = results.filter((r) => r.passed).length;
  console.log(`\nSUMMARY: ${passed}/${results.length} Phase 8 Security & Unit checks passed.`);
  if (passed !== results.length) {
    process.exit(1);
  }
}

runPhase8SecurityAndUnitTests().catch((err) => {
  console.error('Fatal error running Phase 8 security/unit tests:', err);
  process.exit(1);
});
