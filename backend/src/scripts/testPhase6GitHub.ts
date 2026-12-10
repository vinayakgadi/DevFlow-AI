import crypto from 'crypto';
import http from 'http';
import { prisma } from '../config/database';
import { env } from '../config/env';
import { createApp } from '../app';
import { AppError } from '../middlewares/errorHandler';
import {
  GitHubApiAuthError,
  setGitHubApiClientForTesting,
} from '../services/githubClient.service';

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

function signWebhookPayload(payloadObj: unknown, secret: string): { body: string; signature: string } {
  const body = JSON.stringify(payloadObj);
  const signature =
    'sha256=' + crypto.createHmac('sha256', secret).update(Buffer.from(body, 'utf8')).digest('hex');
  return { body, signature };
}

async function runPhase6Tests() {
  console.log('==========================================================');
  console.log(' DEVFLOW AI — PHASE 6 GITHUB INTEGRATION TEST SUITE');
  console.log('==========================================================\n');

  const origEnvSnapshot = {
    GITHUB_APP_ID: env.GITHUB_APP_ID,
    GITHUB_APP_SLUG: env.GITHUB_APP_SLUG,
    GITHUB_APP_PRIVATE_KEY: env.GITHUB_APP_PRIVATE_KEY,
    GITHUB_WEBHOOK_SECRET: env.GITHUB_WEBHOOK_SECRET,
  };

  const TEST_WEBHOOK_SECRET = 'test_webhook_secret_phase6_devflow_2026';
  const TEST_PLAIN_INSTALL_TOKEN = 'ghs_mock_installation_token_phase6_secret_999';

  const mutableEnv = env as any;
  mutableEnv.GITHUB_APP_ID = '990011';
  mutableEnv.GITHUB_APP_SLUG = 'devflow-ai-test-app';
  mutableEnv.GITHUB_APP_PRIVATE_KEY =
    '-----BEGIN RSA PRIVATE KEY-----\nMIIE_MOCK_KEY_FOR_TESTING\n-----END RSA PRIVATE KEY-----';
  mutableEnv.GITHUB_WEBHOOK_SECRET = TEST_WEBHOOK_SECRET;

  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const port = (server.address() as any).port;
  const API_BASE = `http://127.0.0.1:${port}/api`;

  const ts = Date.now();

  try {
    // ---------------------------------------------------------
    // 0. SETUP TWO ORGS, DEVELOPER MEMBER, PROJECTS, TASK, ISSUE
    // ---------------------------------------------------------
    const regAdmin = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'GitHub Admin',
        email: `gh.admin.${ts}@devflow.ai`,
        password: 'DevFlow#2026Password',
        organizationName: `GitHub Org A ${ts}`,
      }),
    });
    const adminData = await regAdmin.json();
    const tokenAdmin = adminData.data?.accessToken;
    const orgAId = adminData.data?.organization?.id;
    record('Setup: Register Admin & Org A', regAdmin.status === 201 && !!tokenAdmin);

    // Register a second user for Org B (cross-org isolation tests)
    const regOutsider = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Outsider User',
        email: `gh.outsider.${ts}@devflow.ai`,
        password: 'DevFlow#2026Password',
        organizationName: `GitHub Org B ${ts}`,
      }),
    });
    const outsiderData = await regOutsider.json();
    const tokenOutsider = outsiderData.data?.accessToken;
    const orgBId = outsiderData.data?.organization?.id;
    record('Setup: Register Outsider & Org B', regOutsider.status === 201 && !!tokenOutsider);

    // Register & add a DEVELOPER member inside Org A via invitation flow or direct member setup
    const regDev = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'OrgA Developer',
        email: `gh.dev.${ts}@devflow.ai`,
        password: 'DevFlow#2026Password',
        organizationName: `Dev Temp Org ${ts}`,
      }),
    });
    const devData = await regDev.json();
    const tokenDev = devData.data?.accessToken;
    const devUserId = devData.data?.user?.id;
    await prisma.organizationMember.create({
      data: { organizationId: orgAId, userId: devUserId, role: 'DEVELOPER' },
    });

    // Create two projects in Org A (Project 1 & Project 2)
    const proj1Res = await fetch(`${API_BASE}/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({
        organizationId: orgAId,
        name: 'Core Backend Service',
        key: 'CBS',
        description: 'Backend API repo testing',
      }),
    });
    const proj1Id = (await proj1Res.json()).data?.project?.id;

    const proj2Res = await fetch(`${API_BASE}/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({
        organizationId: orgAId,
        name: 'Mobile Client',
        key: 'MOB',
      }),
    });
    const proj2Id = (await proj2Res.json()).data?.project?.id;

    // Create task and issue inside Project 1
    const taskRes = await fetch(`${API_BASE}/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({
        projectId: proj1Id,
        title: 'Implement OAuth callback validation',
        status: 'IN_PROGRESS',
        priority: 'HIGH',
      }),
    });
    const task1 = (await taskRes.json()).data?.task;

    const issueRes = await fetch(`${API_BASE}/issues`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({
        projectId: proj1Id,
        title: 'Webhook signature fails on trailing newline',
        description: 'Investigate raw body HMAC calculation',
        severity: 'HIGH',
        priority: 'HIGH',
      }),
    });
    const issue1 = (await issueRes.json()).data?.issue;
    record('Setup: Projects, Task & Issue created', !!proj1Id && !!proj2Id && !!task1?.id && !!issue1?.id);

    // ---------------------------------------------------------
    // CONFIGURE DETERMINISTIC MOCK GITHUB API CLIENT
    // ---------------------------------------------------------
    const MOCK_REPO = {
      id: '77001122',
      name: 'devflow-core',
      full_name: 'acme-org/devflow-core',
      owner: { login: 'acme-org', avatar_url: 'https://avatars.githubusercontent.com/u/1?v=4' },
      description: 'Core engineering service repository',
      html_url: 'https://github.com/acme-org/devflow-core',
      default_branch: 'main',
      private: true,
      visibility: 'private',
    };

    const MOCK_REPO_2 = {
      id: '77001199',
      name: 'devflow-docs',
      full_name: 'acme-org/devflow-docs',
      owner: { login: 'acme-org', avatar_url: null },
      description: 'Documentation site',
      html_url: 'https://github.com/acme-org/devflow-docs',
      default_branch: 'main',
      private: false,
      visibility: 'public',
    };

    setGitHubApiClientForTesting({
      async getInstallationDetails(extId) {
        return {
          id: extId,
          account: {
            login: 'acme-org',
            type: 'Organization',
            avatar_url: 'https://avatars.githubusercontent.com/u/1?v=4',
            html_url: 'https://github.com/acme-org',
          },
          permissions: { contents: 'read', pull_requests: 'read' },
          suspended_at: null,
        };
      },
      async createInstallationAccessToken() {
        return {
          token: TEST_PLAIN_INSTALL_TOKEN,
          expiresAt: new Date(Date.now() + 55 * 60 * 1000),
        };
      },
      async listInstallationRepositories(_token, search) {
        const all = [MOCK_REPO, MOCK_REPO_2];
        if (!search) return all;
        const q = search.toLowerCase();
        return all.filter((r) => r.full_name.toLowerCase().includes(q));
      },
      async getRepository(_token, owner, repo) {
        if (`${owner}/${repo}` === MOCK_REPO.full_name) return MOCK_REPO;
        return MOCK_REPO_2;
      },
      async listCommits() {
        return [
          {
            sha: 'abc1234567890def1234567890abcdef12345678',
            html_url: 'https://github.com/acme-org/devflow-core/commit/abc1234567890def',
            commit: {
              message: 'feat(auth): validate installation state signature',
              author: {
                name: 'Alice Dev',
                email: 'alice@acme.org',
                date: new Date(Date.now() - 3600000).toISOString(),
              },
            },
            author: { login: 'alicedev', avatar_url: null },
          },
        ];
      },
      async listPullRequests(_token, _owner, _repo, state) {
        const prs = [
          {
            id: '5001',
            number: 42,
            title: 'Add OAuth state verification',
            body: 'Verifies HMAC state parameter on callback.',
            state: 'open' as const,
            draft: false,
            html_url: 'https://github.com/acme-org/devflow-core/pull/42',
            merged_at: null,
            closed_at: null,
            created_at: new Date(Date.now() - 7200000).toISOString(),
            updated_at: new Date().toISOString(),
            user: { login: 'alicedev', avatar_url: null },
            head: { ref: 'feat/oauth-state' },
            base: { ref: 'main' },
          },
          {
            id: '5002',
            number: 41,
            title: 'Fix raw body webhook parsing',
            body: null,
            state: 'closed' as const,
            draft: false,
            html_url: 'https://github.com/acme-org/devflow-core/pull/41',
            merged_at: new Date(Date.now() - 1800000).toISOString(),
            closed_at: new Date(Date.now() - 1800000).toISOString(),
            created_at: new Date(Date.now() - 10800000).toISOString(),
            updated_at: new Date(Date.now() - 1800000).toISOString(),
            user: { login: 'bobqa', avatar_url: null },
            head: { ref: 'fix/raw-body' },
            base: { ref: 'main' },
          },
          {
            id: '5003',
            number: 40,
            title: 'Experimental WIP patch',
            body: null,
            state: 'closed' as const,
            draft: false,
            html_url: 'https://github.com/acme-org/devflow-core/pull/40',
            merged_at: null,
            closed_at: new Date(Date.now() - 3600000).toISOString(),
            created_at: new Date(Date.now() - 14400000).toISOString(),
            updated_at: new Date(Date.now() - 3600000).toISOString(),
            user: { login: 'bobqa', avatar_url: null },
            head: { ref: 'exp/wip' },
            base: { ref: 'main' },
          },
        ];
        if (!state || state === 'all') return prs;
        return prs.filter((p) => p.state === state);
      },
      async listBranches() {
        return [
          { name: 'main', protected: true },
          { name: 'feat/oauth-state', protected: false },
        ];
      },
    });

    // ---------------------------------------------------------
    // 1. ACCOUNT AUTHORIZATION & CALLBACK + ENCRYPTION CHECK
    // ---------------------------------------------------------
    console.log('\n--- 1. GITHUB ACCOUNT CONNECTION & CREDENTIAL SECURITY ---');

    // Verify placeholder GitHub App values produce clear 503 diagnostics without leaking secrets
    mutableEnv.GITHUB_APP_ID = 'your_github_app_id';
    mutableEnv.GITHUB_APP_SLUG = 'your_github_app_slug';
    const placeholderAuthRes = await fetch(`${API_BASE}/github/authorize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({ organizationId: orgAId }),
    });
    const placeholderAuthJson = await placeholderAuthRes.json();
    const placeholderMsg = String(placeholderAuthJson.error?.message || '');
    record(
      'Placeholder GitHub App env values return 503 with clear field diagnostics',
      placeholderAuthRes.status === 503 &&
        placeholderMsg.includes('GITHUB_APP_ID') &&
        placeholderMsg.includes('GITHUB_APP_SLUG') &&
        !placeholderMsg.includes('your_github_app_id') &&
        !placeholderMsg.includes('your_github_app_slug')
    );
    mutableEnv.GITHUB_APP_ID = '990011';
    mutableEnv.GITHUB_APP_SLUG = 'devflow-ai-test-app';

    const authInitRes = await fetch(`${API_BASE}/github/authorize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({ organizationId: orgAId }),
    });
    const authInitJson = await authInitRes.json();
    const oauthState = authInitJson.data?.state;
    record(
      'Initiate GitHub authorization returns signed URL & state',
      authInitRes.status === 200 &&
        authInitJson.data?.authorizeUrl?.includes('devflow-ai-test-app') &&
        !!oauthState
    );

    const callbackRes = await fetch(`${API_BASE}/github/callback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({ state: oauthState, installationId: '881234' }),
    });
    const callbackJson = await callbackRes.json();
    const installationDbId = callbackJson.data?.installation?.id;
    const callbackStr = JSON.stringify(callbackJson);
    record(
      'GitHub callback stores installation without exposing token or secrets',
      callbackRes.status === 200 &&
        !!installationDbId &&
        !callbackStr.includes(TEST_PLAIN_INSTALL_TOKEN) &&
        !callbackStr.includes('encryptedAccessToken')
    );

    // Verify encrypted token in PostgreSQL is actually encrypted (not plaintext)
    const dbInst = await prisma.gitHubInstallation.findUnique({ where: { id: installationDbId } });
    record(
      'Stored installation token in PostgreSQL is AES-256-GCM encrypted',
      Boolean(dbInst?.encryptedAccessToken) &&
        !dbInst!.encryptedAccessToken!.includes(TEST_PLAIN_INSTALL_TOKEN) &&
        dbInst!.encryptedAccessToken!.split(':').length === 3
    );

    const statusRes = await fetch(`${API_BASE}/github/status?organizationId=${orgAId}`, {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    });
    const statusJson = await statusRes.json();
    const statusStr = JSON.stringify(statusJson);
    record(
      'GET /api/github/status reports active account cleanly without leaking secrets',
      statusRes.status === 200 &&
        statusJson.data?.connected === true &&
        !statusStr.includes(TEST_WEBHOOK_SECRET) &&
        !statusStr.includes(TEST_PLAIN_INSTALL_TOKEN)
    );

    // Regression tests: repeated callbacks, concurrent callbacks, updates, multi-installation & multi-org
    const repeatCallbackRes = await fetch(`${API_BASE}/github/callback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({ state: oauthState, installationId: '881234' }),
    });
    const repeatCallbackJson = await repeatCallbackRes.json();
    const orgACountAfterRepeat = await prisma.gitHubInstallation.count({
      where: { organizationId: orgAId, installationExternalId: '881234' },
    });
    record(
      'Repeated callback for same installation is idempotent and preserves ID',
      repeatCallbackRes.status === 200 &&
        repeatCallbackJson.data?.installation?.id === installationDbId &&
        orgACountAfterRepeat === 1
    );

    // Concurrent simultaneous callbacks for the same installation (React StrictMode / parallel retry scenario)
    const concurrentLogin = 'acme-org-renamed';
    setGitHubApiClientForTesting({
      async getInstallationDetails(extId) {
        return {
          id: extId,
          account: {
            login: extId === '881234' ? concurrentLogin : 'acme-secondary',
            type: 'Organization',
            avatar_url: 'https://avatars.githubusercontent.com/u/1?v=4',
            html_url: 'https://github.com/acme-org',
          },
          permissions: { contents: 'read', pull_requests: 'read' },
          suspended_at: null,
        };
      },
      async createInstallationAccessToken() {
        return {
          token: TEST_PLAIN_INSTALL_TOKEN,
          expiresAt: new Date(Date.now() + 55 * 60 * 1000),
        };
      },
      async listInstallationRepositories(_token, search) {
        const all = [MOCK_REPO, MOCK_REPO_2];
        if (!search) return all;
        const q = search.toLowerCase();
        return all.filter((r) => r.full_name.toLowerCase().includes(q));
      },
      async getRepository(_token, owner, repo) {
        if (`${owner}/${repo}` === MOCK_REPO.full_name) return MOCK_REPO;
        return MOCK_REPO_2;
      },
      async listCommits() {
        return [
          {
            sha: 'abc1234567890def1234567890abcdef12345678',
            html_url: 'https://github.com/acme-org/devflow-core/commit/abc1234567890def',
            commit: {
              message: 'feat(auth): validate installation state signature',
              author: {
                name: 'Alice Dev',
                email: 'alice@acme.org',
                date: new Date(Date.now() - 3600000).toISOString(),
              },
            },
            author: { login: 'alicedev', avatar_url: null },
          },
        ];
      },
      async listPullRequests(_token, _owner, _repo, state) {
        const prs = [
          {
            id: '5001',
            number: 42,
            title: 'Add OAuth state verification',
            body: 'Verifies HMAC state parameter on callback.',
            state: 'open' as const,
            draft: false,
            html_url: 'https://github.com/acme-org/devflow-core/pull/42',
            merged_at: null,
            closed_at: null,
            created_at: new Date(Date.now() - 7200000).toISOString(),
            updated_at: new Date().toISOString(),
            user: { login: 'alicedev', avatar_url: null },
            head: { ref: 'feat/oauth-state' },
            base: { ref: 'main' },
          },
          {
            id: '5002',
            number: 41,
            title: 'Fix raw body webhook parsing',
            body: null,
            state: 'closed' as const,
            draft: false,
            html_url: 'https://github.com/acme-org/devflow-core/pull/41',
            merged_at: new Date(Date.now() - 1800000).toISOString(),
            closed_at: new Date(Date.now() - 1800000).toISOString(),
            created_at: new Date(Date.now() - 10800000).toISOString(),
            updated_at: new Date(Date.now() - 1800000).toISOString(),
            user: { login: 'bobqa', avatar_url: null },
            head: { ref: 'fix/raw-body' },
            base: { ref: 'main' },
          },
          {
            id: '5003',
            number: 40,
            title: 'Experimental WIP patch',
            body: null,
            state: 'closed' as const,
            draft: false,
            html_url: 'https://github.com/acme-org/devflow-core/pull/40',
            merged_at: null,
            closed_at: new Date(Date.now() - 3600000).toISOString(),
            created_at: new Date(Date.now() - 14400000).toISOString(),
            updated_at: new Date(Date.now() - 3600000).toISOString(),
            user: { login: 'bobqa', avatar_url: null },
            head: { ref: 'exp/wip' },
            base: { ref: 'main' },
          },
        ];
        if (!state || state === 'all') return prs;
        return prs.filter((p) => p.state === state);
      },
      async listBranches() {
        return [
          { name: 'main', protected: true },
          { name: 'feat/oauth-state', protected: false },
        ];
      },
    });

    // Test concurrent callbacks on a brand new installation ID ('881235') so INSERT race is exercised directly!
    const concurrentResList = await Promise.all(
      [1, 2, 3].map(() =>
        fetch(`${API_BASE}/github/callback`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
          body: JSON.stringify({ state: oauthState, installationId: '881235' }),
        })
      )
    );
    const concurrentCount = await prisma.gitHubInstallation.count({
      where: { organizationId: orgAId, installationExternalId: '881235' },
    });

    // Also verify updating existing installation '881234' updates metadata cleanly
    const updateExistingRes = await fetch(`${API_BASE}/github/callback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({ state: oauthState, installationId: '881234' }),
    });
    const updateExistingJson = await updateExistingRes.json();

    // Verify another organization (Org B) can connect installation '881234' cleanly without collision
    const authInitOrgBRes = await fetch(`${API_BASE}/github/authorize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenOutsider}` },
      body: JSON.stringify({ organizationId: orgBId }),
    });
    const stateOrgB = (await authInitOrgBRes.json()).data?.state;
    const callbackOrgBRes = await fetch(`${API_BASE}/github/callback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenOutsider}` },
      body: JSON.stringify({ state: stateOrgB, installationId: '881234' }),
    });
    const callbackOrgBJson = await callbackOrgBRes.json();

    record(
      'Concurrent callbacks, metadata update, different installation & different org isolation succeed cleanly',
      concurrentResList.every((r) => r.status === 200) &&
        concurrentCount === 1 &&
        updateExistingRes.status === 200 &&
        updateExistingJson.data?.installation?.accountLogin === concurrentLogin &&
        updateExistingJson.data?.installation?.id === installationDbId &&
        callbackOrgBRes.status === 200 &&
        callbackOrgBJson.data?.installation?.id !== installationDbId
    );

    // Disconnect secondary test installation cleanly so later listAvailableRepositories selects primary installation
    const secInst = await prisma.gitHubInstallation.findUnique({
      where: {
        organizationId_installationExternalId: {
          organizationId: orgAId,
          installationExternalId: '881235',
        },
      },
    });
    if (secInst) {
      await fetch(`${API_BASE}/github/disconnect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
        body: JSON.stringify({ organizationId: orgAId, installationId: secInst.id }),
      });
    }

    // ---------------------------------------------------------
    // 2. REPOSITORY AUTHORIZATION & CONNECTION / DISCONNECTION
    // ---------------------------------------------------------
    console.log('\n--- 2. REPOSITORY AUTHORIZATION, SEARCH & MANAGEMENT ---');

    const devConnectAttempt = await fetch(`${API_BASE}/github/repositories/connect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDev}` },
      body: JSON.stringify({
        organizationId: orgAId,
        projectId: proj1Id,
        installationId: installationDbId,
        owner: 'acme-org',
        name: 'devflow-core',
      }),
    });
    record(
      'Authorization: Developer cannot connect GitHub repo to project (403)',
      devConnectAttempt.status === 403
    );

    const availRes = await fetch(
      `${API_BASE}/github/repositories/available?organizationId=${orgAId}&search=core`,
      { headers: { Authorization: `Bearer ${tokenAdmin}` } }
    );
    const availJson = await availRes.json();
    record(
      'Search available GitHub repositories returns filtered list',
      availRes.status === 200 &&
        availJson.data?.repositories?.length === 1 &&
        availJson.data?.repositories?.[0]?.fullName === 'acme-org/devflow-core'
    );

    const connectRepoRes = await fetch(`${API_BASE}/github/repositories/connect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({
        organizationId: orgAId,
        projectId: proj1Id,
        installationId: installationDbId,
        owner: 'acme-org',
        name: 'devflow-core',
      }),
    });
    const connectRepoJson = await connectRepoRes.json();
    const repo1Id = connectRepoJson.data?.repository?.id;
    record(
      'Admin connects repository to Project 1 (201)',
      connectRepoRes.status === 201 &&
        connectRepoJson.data?.repository?.fullName === 'acme-org/devflow-core'
    );

    const dupRepoRes = await fetch(`${API_BASE}/github/repositories/connect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({
        organizationId: orgAId,
        projectId: proj2Id,
        installationId: installationDbId,
        owner: 'acme-org',
        name: 'devflow-core',
      }),
    });
    record('Prevent duplicate repository connection in organization (409)', dupRepoRes.status === 409);

    // Connect & disconnect repo 2 cleanly
    const connectRepo2Res = await fetch(`${API_BASE}/github/repositories/connect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({
        organizationId: orgAId,
        projectId: proj2Id,
        installationId: installationDbId,
        owner: 'acme-org',
        name: 'devflow-docs',
      }),
    });
    const repo2Id = (await connectRepo2Res.json()).data?.repository?.id;
    const disconnectRepo2Res = await fetch(`${API_BASE}/github/repositories/${repo2Id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    });
    record(
      'Disconnect repository removes repository cleanly (200)',
      connectRepo2Res.status === 201 && disconnectRepo2Res.status === 200
    );

    // ---------------------------------------------------------
    // 3. COMMITS, PULL REQUESTS & STATUS FILTERING
    // ---------------------------------------------------------
    console.log('\n--- 3. COMMITS & PULL REQUEST FILTERING ---');

    const commitsRes = await fetch(`${API_BASE}/github/repositories/${repo1Id}/commits`, {
      headers: { Authorization: `Bearer ${tokenDev}` },
    });
    const commitsJson = await commitsRes.json();
    record(
      'Retrieve synced commits for connected repository',
      commitsRes.status === 200 &&
        commitsJson.data?.commits?.length === 1 &&
        commitsJson.data?.commits?.[0]?.sha.startsWith('abc1234')
    );

    const allPrRes = await fetch(`${API_BASE}/github/repositories/${repo1Id}/pull-requests`, {
      headers: { Authorization: `Bearer ${tokenDev}` },
    });
    const allPrJson = await allPrRes.json();
    const mergedPrRes = await fetch(
      `${API_BASE}/github/repositories/${repo1Id}/pull-requests?status=MERGED`,
      { headers: { Authorization: `Bearer ${tokenDev}` } }
    );
    const mergedPrJson = await mergedPrRes.json();
    const openPr = allPrJson.data?.pullRequests?.find((p: any) => p.status === 'OPEN');
    const mergedPr = mergedPrJson.data?.pullRequests?.[0];

    record(
      'Retrieve pull requests & filter by MERGED status',
      allPrRes.status === 200 &&
        allPrJson.data?.pullRequests?.length === 3 &&
        mergedPrRes.status === 200 &&
        mergedPrJson.data?.pullRequests?.length === 1 &&
        mergedPr?.number === 41
    );

    // ---------------------------------------------------------
    // 4. TASK & ISSUE LINKING + CROSS-ORG ISOLATION
    // ---------------------------------------------------------
    console.log('\n--- 4. TASK & ISSUE LINKING + CROSS-ORG ISOLATION ---');

    const branchLinkRes = await fetch(`${API_BASE}/github/links`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDev}` },
      body: JSON.stringify({
        repositoryId: repo1Id,
        taskId: task1.id,
        linkType: 'BRANCH',
        branchName: 'feat/oauth-state',
      }),
    });
    const branchLinkId = (await branchLinkRes.json()).data?.link?.id;

    const prTaskLinkRes = await fetch(`${API_BASE}/github/links`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDev}` },
      body: JSON.stringify({
        repositoryId: repo1Id,
        taskId: task1.id,
        linkType: 'PULL_REQUEST',
        pullRequestId: openPr.id,
      }),
    });

    const prIssueLinkRes = await fetch(`${API_BASE}/github/links`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDev}` },
      body: JSON.stringify({
        repositoryId: repo1Id,
        issueId: issue1.id,
        linkType: 'PULL_REQUEST',
        pullRequestId: mergedPr.id,
      }),
    });

    const dupLinkRes = await fetch(`${API_BASE}/github/links`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDev}` },
      body: JSON.stringify({
        repositoryId: repo1Id,
        taskId: task1.id,
        linkType: 'BRANCH',
        branchName: 'feat/oauth-state',
      }),
    });

    record(
      'Link branch/PR to task & PR to issue, reject duplicate link (409)',
      branchLinkRes.status === 201 &&
        prTaskLinkRes.status === 201 &&
        prIssueLinkRes.status === 201 &&
        dupLinkRes.status === 409
    );

    // Verify cross-org isolation (Org B outsider rejected with 403)
    const crossOrgStatus = await fetch(`${API_BASE}/github/status?organizationId=${orgAId}`, {
      headers: { Authorization: `Bearer ${tokenOutsider}` },
    });
    const crossOrgCommits = await fetch(`${API_BASE}/github/repositories/${repo1Id}/commits`, {
      headers: { Authorization: `Bearer ${tokenOutsider}` },
    });
    const crossOrgLink = await fetch(`${API_BASE}/github/links`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenOutsider}` },
      body: JSON.stringify({
        repositoryId: repo1Id,
        taskId: task1.id,
        linkType: 'BRANCH',
        branchName: 'evil/branch',
      }),
    });
    record(
      'Cross-organization isolation: outsider rejected with 403 on all endpoints',
      crossOrgStatus.status === 403 &&
        crossOrgCommits.status === 403 &&
        crossOrgLink.status === 403
    );

    // Verify link removal works and task/issue statuses were NOT mutated automatically
    const delLinkRes = await fetch(`${API_BASE}/github/links/${branchLinkId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenDev}` },
    });
    const taskCheck = await prisma.task.findUnique({ where: { id: task1.id } });
    const issueCheck = await prisma.issue.findUnique({ where: { id: issue1.id } });
    record(
      'Remove GitHub link cleanly without mutating task/issue status',
      delLinkRes.status === 200 &&
        taskCheck?.status === 'IN_PROGRESS' &&
        issueCheck?.status === 'OPEN'
    );

    // ---------------------------------------------------------
    // 5. WEBHOOK SIGNATURE VERIFICATION, EVENTS & DEDUPLICATION
    // ---------------------------------------------------------
    console.log('\n--- 5. WEBHOOK HMAC VERIFICATION & IDEMPOTENCY ---');

    const pushPayload = {
      ref: 'refs/heads/main',
      repository: { full_name: 'acme-org/devflow-core' },
      commits: [
        {
          id: 'def999888777666555444333222111000aaabbb1',
          message: 'chore: add webhook retry audit log',
          timestamp: new Date().toISOString(),
          url: 'https://github.com/acme-org/devflow-core/commit/def999888777',
          author: { name: 'Alice Dev', email: 'alice@acme.org', username: 'alicedev' },
        },
      ],
    };

    const badSigRes = await fetch(`${API_BASE}/github/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-GitHub-Event': 'push',
        'X-GitHub-Delivery': `deliv-bad-${ts}`,
        'X-Hub-Signature-256': 'sha256=0000000000000000000000000000000000000000000000000000000000000000',
      },
      body: JSON.stringify(pushPayload),
    });
    record('Reject webhook with invalid HMAC-SHA256 signature (401)', badSigRes.status === 401);

    const { body: signedPushBody, signature: pushSig } = signWebhookPayload(
      pushPayload,
      TEST_WEBHOOK_SECRET
    );
    const pushDeliveryId = `deliv-push-${ts}`;

    const validPushRes = await fetch(`${API_BASE}/github/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-GitHub-Event': 'push',
        'X-GitHub-Delivery': pushDeliveryId,
        'X-Hub-Signature-256': pushSig,
      },
      body: signedPushBody,
    });
    const validPushJson = await validPushRes.json();

    const dupPushRes = await fetch(`${API_BASE}/github/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-GitHub-Event': 'push',
        'X-GitHub-Delivery': pushDeliveryId,
        'X-Hub-Signature-256': pushSig,
      },
      body: signedPushBody,
    });
    const dupPushJson = await dupPushRes.json();

    const pushedCommitInDb = await prisma.gitHubCommit.findUnique({
      where: {
        repositoryId_sha: {
          repositoryId: repo1Id,
          sha: 'def999888777666555444333222111000aaabbb1',
        },
      },
    });
    record(
      'Valid push webhook persists commit & duplicate delivery is safely skipped',
      validPushRes.status === 200 &&
        validPushJson.data?.processed === true &&
        !!pushedCommitInDb &&
        dupPushRes.status === 200 &&
        dupPushJson.data?.duplicate === true
    );

    const prMergedPayload = {
      action: 'closed',
      repository: { full_name: 'acme-org/devflow-core' },
      pull_request: {
        id: 5001,
        number: 42,
        title: 'Add OAuth state verification',
        state: 'closed',
        merged: true,
        merged_at: new Date().toISOString(),
        closed_at: new Date().toISOString(),
        created_at: new Date(Date.now() - 7200000).toISOString(),
        updated_at: new Date().toISOString(),
        html_url: 'https://github.com/acme-org/devflow-core/pull/42',
        user: { login: 'alicedev' },
        head: { ref: 'feat/oauth-state' },
        base: { ref: 'main' },
      },
    };
    const { body: prBody, signature: prSig } = signWebhookPayload(
      prMergedPayload,
      TEST_WEBHOOK_SECRET
    );
    const prWebhookRes = await fetch(`${API_BASE}/github/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-GitHub-Event': 'pull_request',
        'X-GitHub-Delivery': `deliv-pr-${ts}`,
        'X-Hub-Signature-256': prSig,
      },
      body: prBody,
    });
    const updatedPr42 = await prisma.gitHubPullRequest.findUnique({
      where: { repositoryId_number: { repositoryId: repo1Id, number: 42 } },
    });
    const taskAfterPrMerge = await prisma.task.findUnique({ where: { id: task1.id } });
    record(
      'Pull request merged webhook updates PR status to MERGED without changing task status',
      prWebhookRes.status === 200 &&
        updatedPr42?.status === 'MERGED' &&
        taskAfterPrMerge?.status === 'IN_PROGRESS'
    );

    // ---------------------------------------------------------
    // 6. RATE LIMITS, INVALID CREDENTIALS & DISCONNECT
    // ---------------------------------------------------------
    console.log('\n--- 6. RATE LIMITING, REVOKED ACCESS & DISCONNECT ---');

    setGitHubApiClientForTesting({
      async listInstallationRepositories() {
        throw new AppError('GitHub API rate limit exceeded. Please wait before retrying.', 429);
      },
    });
    const rateLimitRes = await fetch(
      `${API_BASE}/github/repositories/available?organizationId=${orgAId}`,
      { headers: { Authorization: `Bearer ${tokenAdmin}` } }
    );
    record('Handle GitHub API rate limit gracefully (429)', rateLimitRes.status === 429);

    // Missing scope 403 ("Resource not accessible by integration") must NOT revoke active installation
    const originalFetch6 = globalThis.fetch;
    setGitHubApiClientForTesting({
      async listInstallationRepositories(token) {
        // Call real client path through mocked fetch 403
        setGitHubApiClientForTesting(null);
        try {
          globalThis.fetch = (async () =>
            new Response(JSON.stringify({ message: 'Resource not accessible by integration' }), {
              status: 403,
              headers: { 'Content-Type': 'application/json' },
            })) as typeof fetch;
          return await (await import('../services/githubClient.service')).getGitHubClient().listInstallationRepositories(token);
        } finally {
          globalThis.fetch = originalFetch6;
        }
      },
    });
    const missingScopeRes = await fetch(
      `${API_BASE}/github/repositories/available?organizationId=${orgAId}`,
      { headers: { Authorization: `Bearer ${tokenAdmin}` } }
    );
    const instAfterMissingScope = await prisma.gitHubInstallation.findUnique({
      where: { id: installationDbId },
    });
    record(
      'Missing endpoint scope 403 returns 403 without revoking active GitHub installation',
      missingScopeRes.status === 403 && instAfterMissingScope?.status === 'ACTIVE'
    );

    // Suspended installation webhook & refresh check
    setGitHubApiClientForTesting({
      async getInstallationDetails(extId) {
        return {
          id: extId,
          account: { login: 'acme-org-renamed', type: 'Organization' },
          permissions: { metadata: 'read', contents: 'read', pull_requests: 'read' },
          suspended_at: null,
        };
      },
      async createInstallationAccessToken() {
        return { token: TEST_PLAIN_INSTALL_TOKEN, expiresAt: new Date(Date.now() + 3600_000) };
      },
    });
    const refreshRes = await fetch(
      `${API_BASE}/github/installations/${installationDbId}/refresh`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
        body: JSON.stringify({ organizationId: orgAId }),
      }
    );
    const refreshJson = await refreshRes.json();
    const aliasReposRes = await fetch(`${API_BASE}/github/repos?organizationId=${orgAId}`, {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    });
    record(
      'Refresh installation endpoint updates permissions & /api/github/repos alias responds 200',
      refreshRes.status === 200 &&
        refreshJson.data?.installation?.permissions?.contents === 'read' &&
        aliasReposRes.status === 200
    );

    const unknownNoStateRes = await fetch(`${API_BASE}/github/callback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({ organizationId: orgAId, installationId: '999999999', setupAction: 'update' }),
    });
    record(
      'Stateless callback rejected (400) for unlinked installation IDs (CSRF guard)',
      unknownNoStateRes.status === 400
    );

    setGitHubApiClientForTesting({
      async listInstallationRepositories() {
        throw new GitHubApiAuthError('GitHub token revoked', 'REVOKED');
      },
    });
    const revokedRes = await fetch(
      `${API_BASE}/github/repositories/available?organizationId=${orgAId}`,
      { headers: { Authorization: `Bearer ${tokenAdmin}` } }
    );
    const revokedInst = await prisma.gitHubInstallation.findUnique({
      where: { id: installationDbId },
    });
    record(
      'Handle revoked/invalid credentials: returns 401 and marks installation REVOKED',
      revokedRes.status === 401 &&
        revokedInst?.status === 'REVOKED' &&
        revokedInst?.encryptedAccessToken === null
    );

    // Reconnect and test explicit disconnect
    await prisma.gitHubInstallation.update({
      where: { id: installationDbId },
      data: { status: 'ACTIVE', encryptedAccessToken: 'temp' },
    });
    const disconnectRes = await fetch(`${API_BASE}/github/disconnect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({ organizationId: orgAId, installationId: installationDbId }),
    });
    const disconnectedInst = await prisma.gitHubInstallation.findUnique({
      where: { id: installationDbId },
    });
    record(
      'Disconnect GitHub installation clears stored credentials cleanly',
      disconnectRes.status === 200 &&
        disconnectedInst?.status === 'DISCONNECTED' &&
        disconnectedInst?.encryptedAccessToken === null
    );

    // Unused variable guard check
    void orgBId;
  } finally {
    setGitHubApiClientForTesting(null);
    mutableEnv.GITHUB_APP_ID = origEnvSnapshot.GITHUB_APP_ID;
    mutableEnv.GITHUB_APP_SLUG = origEnvSnapshot.GITHUB_APP_SLUG;
    mutableEnv.GITHUB_APP_PRIVATE_KEY = origEnvSnapshot.GITHUB_APP_PRIVATE_KEY;
    mutableEnv.GITHUB_WEBHOOK_SECRET = origEnvSnapshot.GITHUB_WEBHOOK_SECRET;
    server.close();
    await prisma.$disconnect();
  }

  console.log('\n==========================================================');
  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  console.log(` TEST SUMMARY: Total ${results.length} | Passed ${passed} | Failed ${failed}`);
  console.log('==========================================================');
  if (failed > 0) process.exitCode = 1;
}

runPhase6Tests().catch((err) => {
  console.error('Fatal error running Phase 6 test suite:', err);
  process.exit(1);
});
