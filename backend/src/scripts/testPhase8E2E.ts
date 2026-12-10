import http from 'http';
import { prisma } from '../config/database';
import { env } from '../config/env';
import { createApp } from '../app';
import { setGeminiExecutorForTesting } from '../services/gemini.service';
import { setGitHubApiClientForTesting } from '../services/githubClient.service';

interface WorkflowResult {
  name: string;
  passed: boolean;
  details?: string;
}

const results: WorkflowResult[] = [];

function record(name: string, passed: boolean, details?: string) {
  results.push({ name, passed, details });
  const icon = passed ? '✅ PASS' : '❌ FAIL';
  console.log(`${icon} | ${name}${details ? ` -> ${details}` : ''}`);
}

async function runPhase8E2E() {
  console.log('===============================================================');
  console.log(' DEVFLOW AI — PHASE 8 FULL 13-WORKFLOW E2E INTEGRATION SUITE');
  console.log('===============================================================\n');

  const origGitHubEnv = {
    GITHUB_APP_ID: env.GITHUB_APP_ID,
    GITHUB_APP_SLUG: env.GITHUB_APP_SLUG,
    GITHUB_APP_PRIVATE_KEY: env.GITHUB_APP_PRIVATE_KEY,
  };
  const mutableEnv = env as any;
  mutableEnv.GITHUB_APP_ID = '880011';
  mutableEnv.GITHUB_APP_SLUG = 'devflow-ai-e2e-app';
  mutableEnv.GITHUB_APP_PRIVATE_KEY =
    '-----BEGIN RSA PRIVATE KEY-----\nMOCK_E2E_KEY\n-----END RSA PRIVATE KEY-----';

  setGeminiExecutorForTesting(async () => ({
    model: 'gemini-3.5-flash-lite',
    usage: { promptTokens: 120, completionTokens: 160, totalTokens: 280 },
    text: JSON.stringify({
      summary: 'Generated release readiness tasks cleanly.',
      tasks: [
        {
          title: 'Harden production webhook verification',
          description: 'Ensure HMAC-SHA256 verification runs before JSON processing.',
          acceptanceCriteria: ['Reject unauthenticated webhook payloads with 401'],
          suggestedPriority: 'HIGH',
          estimatedComplexity: 'M',
          suggestedSubtasks: ['Verify signature header', 'Add webhook HMAC unit test'],
          implementationSteps: ['Capture rawBody', 'Compare HMAC digest with timingSafeEqual'],
        },
        {
          title: 'Configure Vercel SPA fallback',
          description: 'Verify client-side routes resolve cleanly on refresh.',
          acceptanceCriteria: ['Deep links serve index.html cleanly'],
          suggestedPriority: 'MEDIUM',
          estimatedComplexity: 'S',
          suggestedSubtasks: ['Add vercel.json rewrite rule'],
          implementationSteps: ['Configure rewrites and immutable asset caching'],
        },
      ],
    }),
  }));

  const ts = Date.now();
  const mockExternalInstallId = String(9100000 + (ts % 100000));
  const mockRepoExternalId = String(7700000 + (ts % 100000));

  setGitHubApiClientForTesting({
    async getInstallationDetails(installationExternalId) {
      return {
        id: installationExternalId,
        account: {
          login: 'devflow-e2e-org',
          type: 'Organization',
          avatar_url: 'https://avatars.githubusercontent.com/u/1?v=4',
          html_url: 'https://github.com/devflow-e2e-org',
        },
      };
    },
    async createInstallationAccessToken() {
      return {
        token: 'ghs_e2e_mock_install_token_safe',
        expiresAt: new Date(Date.now() + 3600 * 1000),
      };
    },
    async listInstallationRepositories() {
      return [
        {
          id: mockRepoExternalId,
          name: 'devflow-web',
          full_name: 'devflow-e2e-org/devflow-web',
          owner: { login: 'devflow-e2e-org', avatar_url: null },
          description: 'Primary DevFlow repository',
          html_url: 'https://github.com/devflow-e2e-org/devflow-web',
          default_branch: 'main',
          private: false,
        },
      ];
    },
    async getRepository(_token, owner, repo) {
      return {
        id: mockRepoExternalId,
        name: repo,
        full_name: `${owner}/${repo}`,
        owner: { login: owner, avatar_url: null },
        description: 'Primary DevFlow repository',
        html_url: `https://github.com/${owner}/${repo}`,
        default_branch: 'main',
        private: false,
      };
    },
    async listCommits() {
      return [
        {
          sha: `abc1234def5678${String(ts).slice(-4)}`,
          html_url: 'https://github.com/devflow-e2e-org/devflow-web/commit/abc1234',
          commit: {
            message: 'feat(core): wire production analytics telemetry',
            author: { name: 'E2E Engineer', email: 'eng@devflow.ai', date: new Date().toISOString() },
          },
          author: { login: 'e2e-eng', avatar_url: null },
        },
      ];
    },
    async listPullRequests() {
      return [
        {
          id: String(550000 + (ts % 10000)),
          number: 42,
          title: 'feat: add Phase 8 readiness probe',
          body: 'Adds /api/health/ready endpoint',
          state: 'open',
          draft: false,
          html_url: 'https://github.com/devflow-e2e-org/devflow-web/pull/42',
          merged_at: null,
          closed_at: null,
          created_at: new Date().toISOString(),
          user: { login: 'e2e-eng', avatar_url: null },
          head: { ref: 'feat/phase8-readiness' },
          base: { ref: 'main' },
        },
      ];
    },
    async listBranches() {
      return [
        { name: 'main', protected: true },
        { name: 'feat/phase8-readiness', protected: false },
      ];
    },
  });

  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as any).port;
  const API_BASE = `http://127.0.0.1:${port}/api`;

  const createdOrgIds: string[] = [];
  const createdUserIds: string[] = [];

  try {
    // 1. Register & Login
    const adminEmail = `e2e.admin.${ts}@devflow.ai`;
    const password = 'E2EPassword#2026!';
    const regAdmin = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'E2E Admin',
        email: adminEmail,
        password,
        organizationName: `E2E Default Org ${ts}`,
      }),
    });
    const regAdminJson = await regAdmin.json();
    if (regAdminJson.data?.user?.id) createdUserIds.push(regAdminJson.data.user.id);
    if (regAdminJson.data?.organization?.id) createdOrgIds.push(regAdminJson.data.organization.id);

    const loginAdmin = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: adminEmail, password }),
    });
    const loginJson = await loginAdmin.json();
    const adminToken = loginJson.data?.accessToken as string;

    const devEmail = `e2e.dev.${ts}@devflow.ai`;
    const regDev = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'E2E Developer',
        email: devEmail,
        password,
        organizationName: `Dev Scratch Org ${ts}`,
      }),
    });
    const regDevJson = await regDev.json();
    const devToken = regDevJson.data?.accessToken as string;
    const devId = regDevJson.data?.user?.id as string;
    if (devId) createdUserIds.push(devId);
    if (regDevJson.data?.organization?.id) createdOrgIds.push(regDevJson.data.organization.id);

    const outsiderRes = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'E2E Outsider',
        email: `e2e.outsider.${ts}@devflow.ai`,
        password,
        organizationName: `Outsider Org ${ts}`,
      }),
    });
    const outsiderJson = await outsiderRes.json();
    const outsiderToken = outsiderJson.data?.accessToken as string;
    if (outsiderJson.data?.user?.id) createdUserIds.push(outsiderJson.data.user.id);
    if (outsiderJson.data?.organization?.id) createdOrgIds.push(outsiderJson.data.organization.id);

    record(
      'Workflow 1: Register & Login users with JWT session',
      regAdmin.status === 201 && loginAdmin.status === 200 && Boolean(adminToken) && Boolean(devToken)
    );

    // 2. Create Organization
    const orgRes = await fetch(`${API_BASE}/organizations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        name: `E2E Workspace ${ts}`,
        description: 'Phase 8 E2E Verification Org',
      }),
    });
    const orgJson = await orgRes.json();
    const orgId = orgJson.data?.organization?.id as string;
    if (orgId) createdOrgIds.push(orgId);
    record('Workflow 2: Create workspace organization', orgRes.status === 201 && Boolean(orgId));

    // 3. Invite & Add Member
    const inviteRes = await fetch(`${API_BASE}/organizations/${orgId}/invitations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ email: devEmail, role: 'DEVELOPER' }),
    });
    const inviteJson = await inviteRes.json();
    const rawInviteToken = inviteJson.data?.rawToken || '';
    let acceptedMember = false;
    if (rawInviteToken) {
      const inspectRes = await fetch(`${API_BASE}/invitations/${rawInviteToken}`);
      const acceptRes = await fetch(`${API_BASE}/invitations/${rawInviteToken}/accept`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${devToken}` },
      });
      acceptedMember = inspectRes.status === 200 && acceptRes.status === 200;
    }
    record('Workflow 3: Invite & onboard member into organization', inviteRes.status === 201 && acceptedMember);

    // 4. Create Project + assign developer + verify targetDate persistence (BUG-02)
    const targetProjectDate = new Date(Date.now() + 30 * 86400000).toISOString();
    const projRes = await fetch(`${API_BASE}/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        organizationId: orgId,
        name: 'DevFlow Production Platform',
        key: `E2E${String(ts).slice(-3)}`,
        description: 'End-to-end production validation project',
        startDate: new Date().toISOString(),
        targetDate: targetProjectDate,
      }),
    });
    const projJson = await projRes.json();
    const projectId = projJson.data?.project?.id as string;
    const addProjMemRes = await fetch(`${API_BASE}/projects/${projectId}/members`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ userId: devId }),
    });
    record(
      'Workflow 4: Create project (with targetDate) & add project member',
      projRes.status === 201 &&
        Boolean(projectId) &&
        Boolean(projJson.data?.project?.targetDate) &&
        (addProjMemRes.status === 201 || addProjMemRes.status === 200)
    );

    // 5. Create & Assign Tasks + verify assigneeId filter & active organizationId scoping (BUG-01 & BUG-03)
    const defaultOrgId = regAdminJson.data?.organization?.id as string;
    const otherOrgProjRes = await fetch(`${API_BASE}/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        organizationId: defaultOrgId,
        name: 'Default Org Side Project',
        key: `DEF${String(ts).slice(-3)}`,
      }),
    });
    const otherOrgProjJson = await otherOrgProjRes.json();
    if (otherOrgProjJson.data?.project?.id) {
      await fetch(`${API_BASE}/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          projectId: otherOrgProjJson.data.project.id,
          title: 'Other Org Task Should Be Isolated',
        }),
      });
    }

    const taskRes = await fetch(`${API_BASE}/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        projectId,
        title: 'Implement readiness monitoring check',
        description: 'Verify PostgreSQL connectivity and uptime telemetry.',
        priority: 'HIGH',
        storyPoints: 5,
        assigneeId: devId,
        dueDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      }),
    });
    const taskJson = await taskRes.json();
    const taskId = taskJson.data?.task?.id as string;

    await fetch(`${API_BASE}/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        projectId,
        title: 'Unassigned backlog check',
      }),
    });

    const filteredOrgTasksRes = await fetch(`${API_BASE}/tasks?organizationId=${orgId}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const filteredOrgTasksJson = await filteredOrgTasksRes.json();
    const orgTaskTitles = (filteredOrgTasksJson.data?.tasks || []).map((t: any) => t.title);

    const assignedFilterRes = await fetch(
      `${API_BASE}/tasks?organizationId=${orgId}&assigneeId=${devId}`,
      { headers: { Authorization: `Bearer ${devToken}` } }
    );
    const assignedFilterJson = await assignedFilterRes.json();
    const assignedTasks = assignedFilterJson.data?.tasks || [];

    record(
      'Workflow 5: Create & assign task, filter by assigneeId, and isolate tasks by active organizationId',
      taskRes.status === 201 &&
        taskJson.data?.task?.assigneeId === devId &&
        !orgTaskTitles.includes('Other Org Task Should Be Isolated') &&
        assignedTasks.length === 1 &&
        assignedTasks[0].id === taskId
    );

    // 6. Move Task through Kanban
    const m1 = await fetch(`${API_BASE}/tasks/${taskId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${devToken}` },
      body: JSON.stringify({ status: 'IN_PROGRESS', order: 1 }),
    });
    const m2 = await fetch(`${API_BASE}/tasks/${taskId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${devToken}` },
      body: JSON.stringify({ status: 'IN_REVIEW', order: 2 }),
    });
    const m3 = await fetch(`${API_BASE}/tasks/${taskId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${devToken}` },
      body: JSON.stringify({ status: 'DONE', order: 3 }),
    });
    const m3Json = await m3.json();
    record(
      'Workflow 6: Move task across Kanban columns (IN_PROGRESS -> IN_REVIEW -> DONE)',
      m1.status === 200 && m2.status === 200 && m3.status === 200 && m3Json.data?.task?.status === 'DONE'
    );

    // 7. Create & Complete Sprint
    const sprintRes = await fetch(`${API_BASE}/projects/${projectId}/sprints`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        name: 'Sprint 8 Production Release',
        goal: 'Ship verified Phase 8 deployment',
        startDate: new Date().toISOString(),
        endDate: new Date(Date.now() + 14 * 86400000).toISOString(),
      }),
    });
    const sprintJson = await sprintRes.json();
    const sprintId = sprintJson.data?.sprint?.id as string;
    const addSprintTask = await fetch(`${API_BASE}/sprints/${sprintId}/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ taskIds: [taskId] }),
    });
    const startSprint = await fetch(`${API_BASE}/sprints/${sprintId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'ACTIVE' }),
    });
    const completeSprint = await fetch(`${API_BASE}/sprints/${sprintId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'COMPLETED' }),
    });
    const completeSprintJson = await completeSprint.json();
    record(
      'Workflow 7: Create sprint, assign tasks, start & complete sprint',
      sprintRes.status === 201 &&
        addSprintTask.status === 200 &&
        startSprint.status === 200 &&
        completeSprint.status === 200 &&
        completeSprintJson.data?.sprint?.status === 'COMPLETED'
    );

    // 8. Create & Resolve Bug
    const bugRes = await fetch(`${API_BASE}/issues`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${devToken}` },
      body: JSON.stringify({
        projectId,
        title: 'Cookie SameSite blocks cross-origin refresh',
        description: 'Refresh token cookie requires SameSite=None when frontend/backend origins differ.',
        severity: 'HIGH',
        priority: 'HIGH',
        environment: 'Production',
      }),
    });
    const bugJson = await bugRes.json();
    const issueId = bugJson.data?.issue?.id as string;
    const bugProgress = await fetch(`${API_BASE}/issues/${issueId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'IN_PROGRESS' }),
    });
    const bugResolved = await fetch(`${API_BASE}/issues/${issueId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        status: 'RESOLVED',
        resolutionDetails: 'Added COOKIE_SAME_SITE env configuration.',
      }),
    });
    const bugResolvedJson = await bugResolved.json();
    record(
      'Workflow 8: Create & resolve bug issue with resolution notes',
      bugRes.status === 201 &&
        bugProgress.status === 200 &&
        bugResolved.status === 200 &&
        bugResolvedJson.data?.issue?.status === 'RESOLVED'
    );

    // 9. Generate AI Tasks (mocked Gemini executor)
    const aiRes = await fetch(`${API_BASE}/ai/generate-tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        organizationId: orgId,
        projectId,
        requirement: 'Build production deployment monitoring and automated health probe telemetry.',
        count: 2,
      }),
    });
    const aiJson = await aiRes.json();
    record(
      'Workflow 9: Generate AI tasks via Gemini integration (deterministic mock)',
      aiRes.status === 200 && Array.isArray(aiJson.data?.tasks) && aiJson.data.tasks.length === 2
    );

    // 10. Connect GitHub & View Repos
    const authGh = await fetch(`${API_BASE}/github/authorize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ organizationId: orgId }),
    });
    const authGhJson = await authGh.json();
    const state =
      authGhJson.data?.state ||
      new URL(authGhJson.data.authorizeUrl).searchParams.get('state') ||
      '';
    const cbGh = await fetch(`${API_BASE}/github/callback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        state,
        installationId: mockExternalInstallId,
        setupAction: 'install',
      }),
    });
    const cbGhJson = await cbGh.json();
    const installationId = cbGhJson.data?.installation?.id as string;

    const availRepos = await fetch(
      `${API_BASE}/github/repositories/available?organizationId=${orgId}`,
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    const connectRepo = await fetch(`${API_BASE}/github/repositories/connect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        organizationId: orgId,
        projectId,
        installationId,
        owner: 'devflow-e2e-org',
        name: 'devflow-web',
        githubRepoId: mockRepoExternalId,
      }),
    });
    const connectRepoJson = await connectRepo.json();
    const repositoryId = connectRepoJson.data?.repository?.id as string;
    const listRepos = await fetch(`${API_BASE}/github/repositories?organizationId=${orgId}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const listReposJson = await listRepos.json();
    record(
      'Workflow 10: Authorize GitHub installation, discover & connect repository',
      authGh.status === 200 &&
        cbGh.status === 200 &&
        availRepos.status === 200 &&
        connectRepo.status === 201 &&
        listRepos.status === 200 &&
        (listReposJson.data?.repositories?.length || 0) >= 1
    );

    // 11. View Commits & PRs
    const commitsRes = await fetch(`${API_BASE}/github/repositories/${repositoryId}/commits`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const commitsJson = await commitsRes.json();
    const prsRes = await fetch(`${API_BASE}/github/repositories/${repositoryId}/pull-requests`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const prsJson = await prsRes.json();
    const linkRes = await fetch(`${API_BASE}/github/links`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        repositoryId,
        taskId,
        linkType: 'BRANCH',
        branchName: 'feat/phase8-readiness',
      }),
    });
    record(
      'Workflow 11: Fetch repository commits & pull requests and link branch to task',
      commitsRes.status === 200 &&
        (commitsJson.data?.commits?.length || 0) >= 1 &&
        prsRes.status === 200 &&
        (prsJson.data?.pullRequests?.length || 0) >= 1 &&
        linkRes.status === 201
    );

    // 12. Receive & Manage Notifications
    const notifListRes = await fetch(`${API_BASE}/notifications?organizationId=${orgId}`, {
      headers: { Authorization: `Bearer ${devToken}` },
    });
    const notifListJson = await notifListRes.json();
    const notifications = notifListJson.data?.notifications || [];
    const firstNotifId = notifications[0]?.id;
    let markReadOk = false;
    if (firstNotifId) {
      const markRes = await fetch(`${API_BASE}/notifications/${firstNotifId}/read`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${devToken}` },
      });
      markReadOk = markRes.status === 200;
    }
    const prefRes = await fetch(`${API_BASE}/notifications/preferences`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${devToken}` },
      body: JSON.stringify({ taskDueReminder: true, githubPrLinked: true }),
    });
    record(
      'Workflow 12: Receive task/sprint notifications, mark read & update preferences',
      notifListRes.status === 200 && notifications.length >= 1 && markReadOk && prefRes.status === 200
    );

    // 13. View Analytics & Export CSV Reports + Verify Outsider Cross-Org Isolation
    const [aProj, aSprint, aTeam, aBug, cProj, cTask, cSprint, cTeam, cBug, outsiderDenied] =
      await Promise.all([
        fetch(`${API_BASE}/analytics/projects?organizationId=${orgId}`, {
          headers: { Authorization: `Bearer ${adminToken}` },
        }),
        fetch(`${API_BASE}/analytics/sprints?organizationId=${orgId}`, {
          headers: { Authorization: `Bearer ${adminToken}` },
        }),
        fetch(`${API_BASE}/analytics/team?organizationId=${orgId}`, {
          headers: { Authorization: `Bearer ${adminToken}` },
        }),
        fetch(`${API_BASE}/analytics/bugs?organizationId=${orgId}`, {
          headers: { Authorization: `Bearer ${adminToken}` },
        }),
        fetch(`${API_BASE}/analytics/export/projects?organizationId=${orgId}`, {
          headers: { Authorization: `Bearer ${adminToken}` },
        }),
        fetch(`${API_BASE}/analytics/export/tasks?organizationId=${orgId}`, {
          headers: { Authorization: `Bearer ${adminToken}` },
        }),
        fetch(`${API_BASE}/analytics/export/sprints?organizationId=${orgId}`, {
          headers: { Authorization: `Bearer ${adminToken}` },
        }),
        fetch(`${API_BASE}/analytics/export/team?organizationId=${orgId}`, {
          headers: { Authorization: `Bearer ${adminToken}` },
        }),
        fetch(`${API_BASE}/analytics/export/bugs?organizationId=${orgId}`, {
          headers: { Authorization: `Bearer ${adminToken}` },
        }),
        fetch(`${API_BASE}/analytics/export/projects?organizationId=${orgId}`, {
          headers: { Authorization: `Bearer ${outsiderToken}` },
        }),
      ]);

    const csvText = await cProj.text();
    const allAnalyticsOk =
      aProj.status === 200 &&
      aSprint.status === 200 &&
      aTeam.status === 200 &&
      aBug.status === 200 &&
      cProj.status === 200 &&
      cTask.status === 200 &&
      cSprint.status === 200 &&
      cTeam.status === 200 &&
      cBug.status === 200 &&
      csvText.includes('DevFlow Production Platform') &&
      outsiderDenied.status === 403;

    record(
      'Workflow 13: View all analytics dashboards, export 5 CSV reports & block cross-org access',
      allAnalyticsOk
    );
  } finally {
    setGeminiExecutorForTesting(null);
    setGitHubApiClientForTesting(null);
    mutableEnv.GITHUB_APP_ID = origGitHubEnv.GITHUB_APP_ID;
    mutableEnv.GITHUB_APP_SLUG = origGitHubEnv.GITHUB_APP_SLUG;
    mutableEnv.GITHUB_APP_PRIVATE_KEY = origGitHubEnv.GITHUB_APP_PRIVATE_KEY;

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
  console.log(`\nSUMMARY: ${passed}/${results.length} Phase 8 E2E Workflows passed.`);
  if (passed !== results.length) {
    process.exit(1);
  }
}

runPhase8E2E().catch((err) => {
  console.error('Fatal error running Phase 8 E2E suite:', err);
  process.exit(1);
});
