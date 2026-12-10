import http from 'http';
import { prisma } from '../config/database';
import { createApp } from '../app';
import { setGitHubApiClientForTesting } from '../services/githubClient.service';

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

async function runPhase7Tests() {
  console.log('==========================================================');
  console.log(' DEVFLOW AI — PHASE 7 ANALYTICS & NOTIFICATIONS TEST SUITE');
  console.log('==========================================================\n');

  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const port = (server.address() as any).port;
  const API_BASE = `http://127.0.0.1:${port}/api`;

  const ts = Date.now();

  try {
    // ---------------------------------------------------------
    // 0. SETUP ORG A (ADMIN + DEV), ORG B (OUTSIDER), PROJECTS
    // ---------------------------------------------------------
    const regAdmin = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Analytics Admin',
        email: `p7.admin.${ts}@devflow.ai`,
        password: 'DevFlow#2026Password',
        organizationName: `Phase7 Org A ${ts}`,
      }),
    });
    const adminJson = await regAdmin.json();
    const tokenAdmin = adminJson.data?.accessToken;
    const adminId = adminJson.data?.user?.id;
    const orgAId = adminJson.data?.organization?.id;

    const devEmail = `p7.dev.${ts}@devflow.ai`;
    const regDev = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Devon Builder',
        email: devEmail,
        password: 'DevFlow#2026Password',
        organizationName: `Temp Org ${ts}`,
      }),
    });
    const devJson = await regDev.json();
    const tokenDev = devJson.data?.accessToken;
    const devId = devJson.data?.user?.id;

    // Invite Dev into Org A (triggers PROJECT_INVITATION notification!) + add as member
    const inviteRes = await fetch(`${API_BASE}/organizations/${orgAId}/invitations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({
        email: devEmail,
        role: 'DEVELOPER',
      }),
    });
    const inviteJson = await inviteRes.json();
    await fetch(`${API_BASE}/invitations/${inviteJson.data?.rawToken}/accept`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenDev}` },
    });

    // Outsider in Org B
    const regOutsider = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Org B Outsider',
        email: `p7.out.${ts}@devflow.ai`,
        password: 'DevFlow#2026Password',
        organizationName: `Phase7 Org B ${ts}`,
      }),
    });
    const tokenOutsider = (await regOutsider.json()).data?.accessToken;

    // Create 2 projects in Org A: P1 Active, P2 Completed
    const p1Res = await fetch(`${API_BASE}/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({ organizationId: orgAId, name: 'Platform Core', key: 'PLC', status: 'ACTIVE' }),
    });
    const p1Id = (await p1Res.json()).data?.project?.id;

    const p2Res = await fetch(`${API_BASE}/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({ organizationId: orgAId, name: 'Legacy Portal', key: 'LGP', status: 'COMPLETED' }),
    });
    const p2Id = (await p2Res.json()).data?.project?.id;

    // Add Dev to Project 1 (triggers PROJECT_MEMBER_ADDED notification!)
    await fetch(`${API_BASE}/projects/${p1Id}/members`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({ userId: devId }),
    });

    record('Setup: Two Orgs, Invited Developer, Active & Completed Projects', !!p1Id && !!p2Id && !!devId);

    // ---------------------------------------------------------
    // 1. CREATE SPRINTS, TASKS & ISSUES FOR ANALYTICS + TRIGGERS
    // ---------------------------------------------------------
    const sprintStart = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString();
    const sprintEnd = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString();

    // Sprint 1 (completed with story points -> feeds velocity)
    const s1Res = await fetch(`${API_BASE}/projects/${p1Id}/sprints`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({ name: 'Sprint 1 History', startDate: sprintStart, endDate: sprintEnd }),
    });
    const s1Id = (await s1Res.json()).data?.sprint?.id;

    // Sprint 2 (active with dates -> generates burndown)
    const s2Res = await fetch(`${API_BASE}/projects/${p1Id}/sprints`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({ name: 'Sprint 2 Active', startDate: sprintStart, endDate: sprintEnd }),
    });
    const s2Id = (await s2Res.json()).data?.sprint?.id;

    // Sprint 3 (planned with NO dates -> verifies honest insufficient burndown data message)
    const s3Res = await fetch(`${API_BASE}/projects/${p2Id}/sprints`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({ name: 'Sprint 3 Unscheduled' }),
    });
    const s3Id = (await s3Res.json()).data?.sprint?.id;

    // Complete Sprint 1 -> triggers SPRINT_STARTED & SPRINT_COMPLETED notifications
    await fetch(`${API_BASE}/sprints/${s1Id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({ status: 'ACTIVE' }),
    });
    const tS1Done = await (
      await fetch(`${API_BASE}/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
        body: JSON.stringify({
          projectId: p1Id,
          sprintId: s1Id,
          title: 'Sprint 1 Deliverable',
          status: 'DONE',
          priority: 'HIGH',
          storyPoints: 8,
          assigneeId: devId,
        }),
      })
    ).json();
    await fetch(`${API_BASE}/sprints/${s1Id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({ status: 'COMPLETED' }),
    });

    // Start Sprint 2 -> triggers SPRINT_STARTED
    await fetch(`${API_BASE}/sprints/${s2Id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({ status: 'ACTIVE' }),
    });

    // Tasks in Sprint 2:
    // - Task overdue assigned to devId (also triggers TASK_ASSIGNED + TASK_OVERDUE)
    const pastDue = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const soonDue = new Date(Date.now() + 18 * 60 * 60 * 1000).toISOString();

    const tOverdueRes = await fetch(`${API_BASE}/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({
        projectId: p1Id,
        sprintId: s2Id,
        title: 'Fix OAuth redirect latency',
        status: 'IN_PROGRESS',
        priority: 'URGENT',
        storyPoints: 5,
        dueDate: pastDue,
        assigneeId: devId,
      }),
    });
    const tOverdueId = (await tOverdueRes.json()).data?.task?.id;

    // Move task status to IN_REVIEW by Dev -> notifies Admin (creator) via TASK_STATUS_UPDATED
    await fetch(`${API_BASE}/tasks/${tOverdueId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDev}` },
      body: JSON.stringify({ status: 'IN_REVIEW' }),
    });

    // Task due soon assigned to devId
    const tDueSoonRes = await fetch(`${API_BASE}/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({
        projectId: p1Id,
        sprintId: s2Id,
        title: 'Prepare sprint demo script',
        status: 'TODO',
        priority: 'MEDIUM',
        storyPoints: 3,
        dueDate: soonDue,
        assigneeId: devId,
      }),
    });
    const tDueSoonId = (await tDueSoonRes.json()).data?.task?.id;

    // Task comment mentioning @Devon (triggers COMMENT_MENTION)
    await fetch(`${API_BASE}/tasks/${tOverdueId}/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({ content: 'Hey @Devon please check the latency trace.' }),
    });

    // Issues: 1 OPEN assigned to devId (triggers ISSUE_ASSIGNED), 1 RESOLVED
    const i1Res = await fetch(`${API_BASE}/issues`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({
        projectId: p1Id,
        title: 'Header bell clips on mobile',
        description: 'Needs responsive max width check',
        severity: 'CRITICAL',
        priority: 'URGENT',
        assigneeId: devId,
      }),
    });
    const i1Id = (await i1Res.json()).data?.issue?.id;

    const i2Res = await fetch(`${API_BASE}/issues`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({
        projectId: p1Id,
        title: 'Typo in onboarding tooltip',
        description: 'Spelling error fixed',
        severity: 'LOW',
        priority: 'LOW',
      }),
    });
    const i2Id = (await i2Res.json()).data?.issue?.id;
    await fetch(`${API_BASE}/issues/${i2Id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({
        status: 'IN_PROGRESS',
      }),
    });
    await fetch(`${API_BASE}/issues/${i2Id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({
        status: 'RESOLVED',
        resolutionDetails: 'Fixed typo in onboarding page component.',
      }),
    });

    record('Setup: Created sprints, tasks, comments, and issues', !!tS1Done?.data?.task?.id && !!tOverdueId && !!tDueSoonId && !!i1Id);

    // ---------------------------------------------------------
    // 2. MODULE 1-4: ANALYTICS ENDPOINTS & ACCESS CONTROL
    // ---------------------------------------------------------
    console.log('\n--- 1. PROJECT, SPRINT, TEAM & BUG ANALYTICS ---');

    const projAnalyticsRes = await fetch(
      `${API_BASE}/analytics/projects?organizationId=${orgAId}`,
      { headers: { Authorization: `Bearer ${tokenAdmin}` } }
    );
    const projAnalytics = (await projAnalyticsRes.json()).data;
    record(
      'Module 1: Project analytics computes exact project & task counts + completion %',
      projAnalyticsRes.status === 200 &&
        projAnalytics?.summary?.totalProjects === 2 &&
        projAnalytics?.summary?.activeProjects === 1 &&
        projAnalytics?.summary?.completedProjects === 1 &&
        projAnalytics?.summary?.totalTasks === 3 &&
        projAnalytics?.summary?.completedTasks === 1 &&
        projAnalytics?.summary?.pendingTasks === 2 &&
        projAnalytics?.summary?.overdueTasks === 1 &&
        projAnalytics?.summary?.projectCompletionPercentage === 33
    );

    // Project & future date filter check
    const filteredProjRes = await fetch(
      `${API_BASE}/analytics/projects?organizationId=${orgAId}&projectId=${p2Id}`,
      { headers: { Authorization: `Bearer ${tokenAdmin}` } }
    );
    const filteredProj = (await filteredProjRes.json()).data;
    record(
      'Module 1: Project filter scopes task counts to selected project',
      filteredProjRes.status === 200 &&
        filteredProj?.summary?.totalProjects === 1 &&
        filteredProj?.summary?.totalTasks === 0
    );

    const sprintAnalyticsRes = await fetch(
      `${API_BASE}/analytics/sprints?organizationId=${orgAId}&sprintId=${s2Id}`,
      { headers: { Authorization: `Bearer ${tokenAdmin}` } }
    );
    const sprintAnalytics = (await sprintAnalyticsRes.json()).data;
    const unschedSprintRes = await fetch(
      `${API_BASE}/analytics/sprints?organizationId=${orgAId}&sprintId=${s3Id}`,
      { headers: { Authorization: `Bearer ${tokenAdmin}` } }
    );
    const unschedSprint = (await unschedSprintRes.json()).data;
    record(
      'Module 2: Sprint analytics computes real velocity (8 pts) + burndown & flags insufficient data',
      sprintAnalyticsRes.status === 200 &&
        sprintAnalytics?.averageVelocityPoints === 8 &&
        sprintAnalytics?.selectedSprint?.burndown?.available === true &&
        sprintAnalytics?.selectedSprint?.burndown?.series?.length > 0 &&
        unschedSprint?.selectedSprint?.burndown?.available === false &&
        Boolean(unschedSprint?.selectedSprint?.burndown?.insufficientDataReason)
    );

    const teamAnalyticsRes = await fetch(
      `${API_BASE}/analytics/team?organizationId=${orgAId}`,
      { headers: { Authorization: `Bearer ${tokenAdmin}` } }
    );
    const teamAnalytics = (await teamAnalyticsRes.json()).data;
    const devRow = teamAnalytics?.members?.find((m: any) => m.userId === devId);
    record(
      'Module 3: Team analytics tracks member workload & activity without fake rankings',
      teamAnalyticsRes.status === 200 &&
        teamAnalytics?.totalMembers === 2 &&
        devRow?.assignedTasks === 3 &&
        devRow?.completedTasks === 1 &&
        devRow?.overdueTasks === 1 &&
        Boolean(teamAnalytics?.methodologyNote)
    );

    const bugAnalyticsRes = await fetch(
      `${API_BASE}/analytics/bugs?organizationId=${orgAId}`,
      { headers: { Authorization: `Bearer ${tokenAdmin}` } }
    );
    const bugAnalytics = (await bugAnalyticsRes.json()).data;
    const noBugsRes = await fetch(
      `${API_BASE}/analytics/bugs?organizationId=${orgAId}&projectId=${p2Id}`,
      { headers: { Authorization: `Bearer ${tokenAdmin}` } }
    );
    const noBugs = (await noBugsRes.json()).data;
    record(
      'Module 4: Bug analytics respects Issue workflow, severity/priority, & real resolution time',
      bugAnalyticsRes.status === 200 &&
        bugAnalytics?.summary?.totalBugs === 2 &&
        bugAnalytics?.summary?.openBugs === 1 &&
        bugAnalytics?.summary?.resolvedBugs === 1 &&
        bugAnalytics?.summary?.sufficientResolutionData === true &&
        bugAnalytics?.summary?.averageResolutionHours !== null &&
        noBugs?.summary?.sufficientResolutionData === false
    );

    // Cross-org analytics access denial
    const crossOrgAnalytics = await fetch(
      `${API_BASE}/analytics/projects?organizationId=${orgAId}`,
      { headers: { Authorization: `Bearer ${tokenOutsider}` } }
    );
    record('Analytics enforces organization boundary (403 for outsider)', crossOrgAnalytics.status === 403);

    // ---------------------------------------------------------
    // 3. GITHUB PR LINK NOTIFICATION EVENT
    // ---------------------------------------------------------
    console.log('\n--- 2. PERSISTENT NOTIFICATIONS & DEDUPLICATION ---');

    setGitHubApiClientForTesting({
      async getInstallationDetails(id) {
        return { id, account: { login: 'p7-org', type: 'Organization' }, suspended_at: null };
      },
      async createInstallationAccessToken() {
        return { token: 'ghs_p7_mock', expiresAt: new Date(Date.now() + 3600000) };
      },
      async getRepository() {
        return {
          id: '998877',
          name: 'p7-repo',
          full_name: 'p7-org/p7-repo',
          owner: { login: 'p7-org' },
          html_url: 'https://github.com/p7-org/p7-repo',
          default_branch: 'main',
          private: true,
        };
      },
      async listCommits() {
        return [];
      },
      async listPullRequests() {
        return [
          {
            id: '7001',
            number: 77,
            title: 'Add analytics endpoint',
            state: 'open',
            draft: false,
            html_url: 'https://github.com/p7-org/p7-repo/pull/77',
            created_at: new Date().toISOString(),
            user: { login: 'devon' },
            head: { ref: 'feat/analytics' },
            base: { ref: 'main' },
          },
        ];
      },
    });

    const p7Inst = await prisma.gitHubInstallation.create({
      data: {
        organizationId: orgAId,
        connectedById: adminId,
        installationExternalId: `p7-inst-${ts}`,
        accountLogin: 'p7-org',
        status: 'ACTIVE',
      },
    });
    const repoConnectRes = await fetch(`${API_BASE}/github/repositories/connect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({
        organizationId: orgAId,
        projectId: p1Id,
        installationId: p7Inst.id,
        owner: 'p7-org',
        name: 'p7-repo',
      }),
    });
    const repoId = (await repoConnectRes.json()).data?.repository?.id;
    const prsRes = await fetch(`${API_BASE}/github/repositories/${repoId}/pull-requests`, {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    });
    const pr77Id = (await prsRes.json()).data?.pullRequests?.[0]?.id;
    await fetch(`${API_BASE}/github/links`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({
        repositoryId: repoId,
        taskId: tOverdueId,
        linkType: 'PULL_REQUEST',
        pullRequestId: pr77Id,
      }),
    });

    // Fetch Dev notifications twice to confirm due-soon/overdue materialization + ZERO duplicates!
    const devNotifRes1 = await fetch(
      `${API_BASE}/notifications?page=1&limit=25`,
      { headers: { Authorization: `Bearer ${tokenDev}` } }
    );
    const devNotif1 = (await devNotifRes1.json()).data;

    const devNotifRes2 = await fetch(
      `${API_BASE}/notifications?page=1&limit=25`,
      { headers: { Authorization: `Bearer ${tokenDev}` } }
    );
    const devNotif2 = (await devNotifRes2.json()).data;

    const devTypes = new Set((devNotif1?.notifications || []).map((n: any) => n.type));
    const expectedDevTypes = [
      'PROJECT_INVITATION',
      'PROJECT_MEMBER_ADDED',
      'SPRINT_STARTED',
      'SPRINT_COMPLETED',
      'TASK_ASSIGNED',
      'TASK_OVERDUE',
      'TASK_DUE_SOON',
      'COMMENT_MENTION',
      'ISSUE_ASSIGNED',
      'GITHUB_PR_LINKED',
    ];
    const allDevTypesPresent = expectedDevTypes.every((t) => devTypes.has(t));

    const adminNotifs = (
      await (
        await fetch(`${API_BASE}/notifications?page=1&limit=25`, {
          headers: { Authorization: `Bearer ${tokenAdmin}` },
        })
      ).json()
    ).data;
    const hasTaskStatusNotif = (adminNotifs?.notifications || []).some(
      (n: any) => n.type === 'TASK_STATUS_UPDATED'
    );

    record(
      'Module 5: All 11 notification event types persisted & repeated polls produce zero duplicates',
      allDevTypesPresent &&
        hasTaskStatusNotif &&
        devNotif1?.pagination?.total === devNotif2?.pagination?.total
    );

    // Pagination & Read/Delete/Ownership checks
    const pagedRes = await fetch(`${API_BASE}/notifications?page=1&limit=3`, {
      headers: { Authorization: `Bearer ${tokenDev}` },
    });
    const pagedData = (await pagedRes.json()).data;
    const firstNotif = pagedData?.notifications?.[0];

    const outsiderReadAttempt = await fetch(`${API_BASE}/notifications/${firstNotif.id}/read`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${tokenOutsider}` },
    });

    const markOneRes = await fetch(`${API_BASE}/notifications/${firstNotif.id}/read`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${tokenDev}` },
    });
    const delOneRes = await fetch(`${API_BASE}/notifications/${firstNotif.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenDev}` },
    });
    const markAllRes = await fetch(`${API_BASE}/notifications/mark-all-read`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDev}` },
      body: JSON.stringify({ organizationId: orgAId }),
    });
    const unreadAfter = (
      await (
        await fetch(`${API_BASE}/notifications/unread-count?organizationId=${orgAId}`, {
          headers: { Authorization: `Bearer ${tokenDev}` },
        })
      ).json()
    ).data?.unreadCount;

    record(
      'Module 5: Pagination, mark read, mark all read, delete, and ownership isolation (403)',
      pagedData?.notifications?.length === 3 &&
        pagedData?.pagination?.totalPages >= 2 &&
        outsiderReadAttempt.status === 403 &&
        markOneRes.status === 200 &&
        delOneRes.status === 200 &&
        markAllRes.status === 200 &&
        unreadAfter === 0
    );

    // ---------------------------------------------------------
    // 4. MODULE 6: NOTIFICATION PREFERENCES
    // ---------------------------------------------------------
    console.log('\n--- 3. NOTIFICATION PREFERENCES ---');

    const getPrefRes = await fetch(`${API_BASE}/notifications/preferences`, {
      headers: { Authorization: `Bearer ${tokenDev}` },
    });
    const getPref = (await getPrefRes.json()).data?.preferences;

    const updatePrefRes = await fetch(`${API_BASE}/notifications/preferences`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDev}` },
      body: JSON.stringify({ taskAssigned: false, mentions: false }),
    });
    const updatedPref = (await updatePrefRes.json()).data?.preferences;

    const countBeforeSuppressed = (
      await (
        await fetch(`${API_BASE}/notifications?page=1&limit=50`, {
          headers: { Authorization: `Bearer ${tokenDev}` },
        })
      ).json()
    ).data?.pagination?.total;

    // Assign a task & mention Dev while taskAssigned=false & mentions=false -> suppressed!
    await fetch(`${API_BASE}/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({
        projectId: p1Id,
        title: 'Suppressed notification task',
        assigneeId: devId,
      }),
    });
    await fetch(`${API_BASE}/tasks/${tOverdueId}/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({ content: 'Pinging @Devon while mentions disabled.' }),
    });

    // Assign an issue (issueAssigned still true!) -> still delivered!
    await fetch(`${API_BASE}/issues`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({
        projectId: p1Id,
        title: 'Enabled category issue alert',
        description: 'Should notify even with taskAssigned off',
        severity: 'MEDIUM',
        priority: 'MEDIUM',
        assigneeId: devId,
      }),
    });

    const devAfterPref = (
      await (
        await fetch(`${API_BASE}/notifications?page=1&limit=50`, {
          headers: { Authorization: `Bearer ${tokenDev}` },
        })
      ).json()
    ).data;

    record(
      'Module 6: Notification preferences suppress disabled categories while delivering enabled ones',
      getPrefRes.status === 200 &&
        getPref?.taskAssigned === true &&
        updatePrefRes.status === 200 &&
        updatedPref?.taskAssigned === false &&
        updatedPref?.mentions === false &&
        devAfterPref?.pagination?.total === countBeforeSuppressed + 1 &&
        devAfterPref?.notifications?.[0]?.type === 'ISSUE_ASSIGNED'
    );
  } finally {
    setGitHubApiClientForTesting(null);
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

runPhase7Tests().catch((err) => {
  console.error('Fatal error running Phase 7 test suite:', err);
  process.exit(1);
});
