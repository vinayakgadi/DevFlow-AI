import { PrismaClient } from '@prisma/client';

const API_BASE = 'http://localhost:5000/api';
const prisma = new PrismaClient();

interface TestResult {
  name: string;
  passed: boolean;
  details?: string;
}

const results: TestResult[] = [];

function record(name: string, passed: boolean, details?: string) {
  results.push({ name, passed, details });
  const status = passed ? '✅ PASS' : '❌ FAIL';
  console.log(`${status} | ${name}${details ? ` -> ${details}` : ''}`);
}

async function runIssueTests() {
  console.log('====================================================');
  console.log(' DEVFLOW AI — PHASE 4 ISSUE & BUG TRACKING TEST SUITE');
  console.log('====================================================\n');

  const timestamp = Date.now();
  const adminUser = {
    email: `phase4.admin.${timestamp}@devflow.io`,
    password: 'DevFlow#2026Password',
    name: 'Phase 4 Admin',
    organizationName: `Phase4 Org ${timestamp}`,
  };

  const devUser = {
    email: `phase4.dev.${timestamp}@devflow.io`,
    password: 'DevFlow#2026Password',
    name: 'Dev Contributor',
  };

  const outsiderUser = {
    email: `phase4.outsider.${timestamp}@devflow.io`,
    password: 'DevFlow#2026Password',
    name: 'Outsider User',
    organizationName: `Outsider Org ${timestamp}`,
  };

  let tokenAdmin = '';
  let tokenDev = '';
  let tokenOutsider = '';
  let orgId = '';
  let adminId = '';
  let devId = '';
  let projectId = '';
  let projectKey = 'P4TEST';
  let issue1Id = '';
  let issue1Key = '';
  let issue2Id = '';
  let commentId = '';
  let attachmentId = '';

  // Setup: Register Admin
  try {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(adminUser),
    });
    const data = await res.json();
    tokenAdmin = data.data?.accessToken;
    orgId = data.data?.organization?.id;
    adminId = data.data?.user?.id;
    record('Setup: Register Org Admin', !!tokenAdmin && !!orgId, `Org ID: ${orgId}`);
  } catch (err: any) {
    record('Setup: Register Org Admin', false, err.message);
  }

  // Setup: Register Dev and add to Organization
  try {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: devUser.email,
        password: devUser.password,
        name: devUser.name,
      }),
    });
    const data = await res.json();
    tokenDev = data.data?.accessToken;
    devId = data.data?.user?.id;

    // Add dev to organization via Prisma
    await prisma.organizationMember.create({
      data: {
        organizationId: orgId,
        userId: devId,
        role: 'DEVELOPER',
      },
    });

    record('Setup: Register and Add Dev to Org', !!tokenDev && !!devId);
  } catch (err: any) {
    record('Setup: Register and Add Dev to Org', false, err.message);
  }

  // Setup: Register Outsider
  try {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(outsiderUser),
    });
    const data = await res.json();
    tokenOutsider = data.data?.accessToken;
    record('Setup: Register Outsider User', !!tokenOutsider);
  } catch (err: any) {
    record('Setup: Register Outsider User', false, err.message);
  }

  // Setup: Create Project
  try {
    const res = await fetch(`${API_BASE}/projects`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenAdmin}`,
      },
      body: JSON.stringify({
        name: 'Phase 4 Core App',
        key: projectKey,
        description: 'Core application for testing issue management and lifecycle',
        organizationId: orgId,
      }),
    });
    const data = await res.json();
    projectId = data.data?.project?.id;
    record('Setup: Create Project', res.status === 201 && !!projectId, `Project: ${projectKey} (ID: ${projectId})`);
  } catch (err: any) {
    record('Setup: Create Project', false, err.message);
  }

  // Setup: Add Dev to Project
  try {
    const res = await fetch(`${API_BASE}/projects/${projectId}/members`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenAdmin}`,
      },
      body: JSON.stringify({
        userId: devId,
      }),
    });
    record('Setup: Add Dev as Project Member', res.status === 201);
  } catch (err: any) {
    record('Setup: Add Dev as Project Member', false, err.message);
  }

  // ==========================================
  // SECTION 1: BUG REPORTING & KEY GENERATION
  // ==========================================
  console.log(`\n--- 1. BUG REPORTING & ATOMIC ISSUE KEYS ---`);

  // 1.1 Create Bug 1 (Comprehensive Fields)
  try {
    const res = await fetch(`${API_BASE}/issues`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenAdmin}`,
      },
      body: JSON.stringify({
        title: 'Auth token fails to refresh on concurrent API requests',
        description: 'When multiple background requests fire simultaneously upon access token expiration, token refresh produces race condition.',
        projectId: projectId,
        assigneeId: devId,
        severity: 'CRITICAL',
        priority: 'URGENT',
        environment: 'Staging / Kubernetes Cluster',
        browser: 'Chrome 122.0.6261.128',
        operatingSystem: 'Windows 11 Enterprise',
        stepsToReproduce: '1. Log into portal\n2. Open 5 dashboard tabs simultaneously\n3. Wait 15 minutes for access token expiration\n4. Trigger simultaneous fetches',
        expectedResult: 'First request initiates token rotation, subsequent requests queue until fresh token is ready.',
        actualResult: 'Multiple refresh calls fire concurrently; rotated token causes 401 INVALID_REFRESH_TOKEN logout.',
      }),
    });
    const data = await res.json();
    const issue = data.data?.issue;
    issue1Id = issue?.id;
    issue1Key = issue?.issueKey;

    record(
      'Create Comprehensive Bug Report (CORE-BUG-1)',
      res.status === 201 &&
        issue1Key === `${projectKey}-BUG-1` &&
        issue?.status === 'OPEN' &&
        issue?.severity === 'CRITICAL' &&
        issue?.priority === 'URGENT' &&
        issue?.assigneeId === devId,
      `Generated Key: ${issue1Key}`
    );
  } catch (err: any) {
    record('Create Comprehensive Bug Report', false, err.message);
  }

  // 1.2 Create Bug 2 (Sequential Key Increment)
  try {
    const res = await fetch(`${API_BASE}/issues`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenDev}`,
      },
      body: JSON.stringify({
        title: 'Kanban column scrollbar overlaps task cards',
        description: 'In Firefox under low display scaling, vertical scrollbar overlaps task card context menu.',
        projectId: projectId,
        severity: 'LOW',
        priority: 'LOW',
        environment: 'Production Web',
        browser: 'Firefox 123.0',
        operatingSystem: 'macOS Sonoma',
        stepsToReproduce: '1. Open Kanban board\n2. Populate column with 20 tasks\n3. Hover over right border of cards',
        expectedResult: '12px gutter padding separates cards from scrollbar.',
        actualResult: 'Cards clipped by 8px beneath scrollbar thumb.',
      }),
    });
    const data = await res.json();
    const issue = data.data?.issue;
    issue2Id = issue?.id;
    const issue2Key = issue?.issueKey;

    record(
      'Sequential Issue Key Increment (CORE-BUG-2)',
      res.status === 201 && issue2Key === `${projectKey}-BUG-2`,
      `Generated Key: ${issue2Key}`
    );
  } catch (err: any) {
    record('Sequential Issue Key Increment', false, err.message);
  }

  // ==========================================
  // SECTION 2: ISSUE DETAILS & UPDATES
  // ==========================================
  console.log(`\n--- 2. ISSUE DETAILS, REASSIGNMENT & UPDATES ---`);

  // 2.1 Get Issue Details
  try {
    const res = await fetch(`${API_BASE}/issues/${issue1Id}`, {
      headers: { Authorization: `Bearer ${tokenDev}` },
    });
    const data = await res.json();
    const issue = data.data?.issue;
    record(
      'Fetch Issue Details by ID',
      res.status === 200 &&
        issue?.issueKey === issue1Key &&
        issue?.project?.id === projectId &&
        issue?.reporter?.id === adminId &&
        issue?.assignee?.id === devId
    );
  } catch (err: any) {
    record('Fetch Issue Details by ID', false, err.message);
  }

  // 2.2 Update Issue Details
  try {
    const res = await fetch(`${API_BASE}/issues/${issue1Id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenAdmin}`,
      },
      body: JSON.stringify({
        priority: 'HIGH', // downgraded from URGENT
        environment: 'Staging & QA Clusters',
      }),
    });
    const data = await res.json();
    const issue = data.data?.issue;
    record(
      'Update Issue Fields (Priority & Environment)',
      res.status === 200 &&
        issue?.priority === 'HIGH' &&
        issue?.environment === 'Staging & QA Clusters'
    );
  } catch (err: any) {
    record('Update Issue Fields', false, err.message);
  }

  // 2.3 Reassign Issue Assignee
  try {
    const res = await fetch(`${API_BASE}/issues/${issue1Id}/assignee`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenAdmin}`,
      },
      body: JSON.stringify({
        assigneeId: adminId,
      }),
    });
    const data = await res.json();
    const issue = data.data?.issue;
    record(
      'Reassign Developer to Admin',
      res.status === 200 && issue?.assigneeId === adminId
    );
  } catch (err: any) {
    record('Reassign Developer', false, err.message);
  }

  // Reassign back to dev for workflow testing
  await fetch(`${API_BASE}/issues/${issue1Id}/assignee`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${tokenAdmin}`,
    },
    body: JSON.stringify({ assigneeId: devId }),
  });

  // ==========================================
  // SECTION 3: BUG LIFECYCLE & STATE MACHINE
  // ==========================================
  console.log(`\n--- 3. BUG LIFECYCLE & STATE MACHINE VALIDATION ---`);

  // 3.1 Invalid Transition: OPEN -> REOPENED (should fail)
  try {
    const res = await fetch(`${API_BASE}/issues/${issue1Id}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenDev}`,
      },
      body: JSON.stringify({
        status: 'REOPENED',
        reason: 'Direct reopen attempt',
      }),
    });
    record(
      'Reject Invalid Transition (OPEN -> REOPENED)',
      res.status === 400,
      `Status: ${res.status}`
    );
  } catch (err: any) {
    record('Reject Invalid Transition (OPEN -> REOPENED)', false, err.message);
  }

  // 3.2 Valid Transition: OPEN -> IN_PROGRESS
  try {
    const res = await fetch(`${API_BASE}/issues/${issue1Id}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenDev}`,
      },
      body: JSON.stringify({
        status: 'IN_PROGRESS',
        reason: 'Investigating auth refresh mutex pattern',
      }),
    });
    const data = await res.json();
    const issue = data.data?.issue;
    record(
      'Transition: OPEN -> IN_PROGRESS',
      res.status === 200 && issue?.status === 'IN_PROGRESS'
    );
  } catch (err: any) {
    record('Transition: OPEN -> IN_PROGRESS', false, err.message);
  }

  // 3.3 Valid Transition: IN_PROGRESS -> IN_REVIEW
  try {
    const res = await fetch(`${API_BASE}/issues/${issue1Id}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenDev}`,
      },
      body: JSON.stringify({
        status: 'IN_REVIEW',
        reason: 'PR #102 submitted with Axios interceptor mutex',
      }),
    });
    const data = await res.json();
    const issue = data.data?.issue;
    record(
      'Transition: IN_PROGRESS -> IN_REVIEW',
      res.status === 200 && issue?.status === 'IN_REVIEW'
    );
  } catch (err: any) {
    record('Transition: IN_PROGRESS -> IN_REVIEW', false, err.message);
  }

  // 3.4 Valid Transition: IN_REVIEW -> RESOLVED
  try {
    const res = await fetch(`${API_BASE}/issues/${issue1Id}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenAdmin}`,
      },
      body: JSON.stringify({
        status: 'RESOLVED',
        reason: 'Merged PR #102 and verified on staging cluster',
        resolutionDetails: 'Implemented single-flight promise deduplication for token refresh in axios client.',
      }),
    });
    const data = await res.json();
    const issue = data.data?.issue;
    record(
      'Transition: IN_REVIEW -> RESOLVED (with resolution details)',
      res.status === 200 &&
        issue?.status === 'RESOLVED' &&
        !!issue?.resolutionDetails
    );
  } catch (err: any) {
    record('Transition: IN_REVIEW -> RESOLVED', false, err.message);
  }

  // 3.5 Reopening Bug: RESOLVED -> REOPENED
  try {
    const res = await fetch(`${API_BASE}/issues/${issue1Id}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenDev}`,
      },
      body: JSON.stringify({
        status: 'REOPENED',
        reason: 'Edge case still reproduces when network latency exceeds 5000ms',
      }),
    });
    const data = await res.json();
    const issue = data.data?.issue;
    record(
      'Transition: RESOLVED -> REOPENED',
      res.status === 200 && issue?.status === 'REOPENED'
    );
  } catch (err: any) {
    record('Transition: RESOLVED -> REOPENED', false, err.message);
  }

  // 3.6 Transition REOPENED -> IN_PROGRESS -> RESOLVED -> CLOSED
  try {
    await fetch(`${API_BASE}/issues/${issue1Id}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenDev}`,
      },
      body: JSON.stringify({ status: 'IN_PROGRESS' }),
    });

    await fetch(`${API_BASE}/issues/${issue1Id}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenAdmin}`,
      },
      body: JSON.stringify({
        status: 'RESOLVED',
        resolutionDetails: 'Increased lock timeout and added retry backoff.',
      }),
    });

    const resClosed = await fetch(`${API_BASE}/issues/${issue1Id}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenAdmin}`,
      },
      body: JSON.stringify({
        status: 'CLOSED',
        reason: 'QA verified regression suite passes 100%',
      }),
    });
    const dataClosed = await resClosed.json();
    const issueClosed = dataClosed.data?.issue;
    record(
      'Full Closure Cycle (REOPENED -> IN_PROGRESS -> RESOLVED -> CLOSED)',
      resClosed.status === 200 && issueClosed?.status === 'CLOSED'
    );
  } catch (err: any) {
    record('Full Closure Cycle', false, err.message);
  }

  // ==========================================
  // SECTION 4: COMMENTS & INVESTIGATION NOTES
  // ==========================================
  console.log(`\n--- 4. COMMENTS & INVESTIGATION NOTES ---`);

  // 4.1 Add Regular Comment
  try {
    const res = await fetch(`${API_BASE}/issues/${issue1Id}/comments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenDev}`,
      },
      body: JSON.stringify({
        content: 'I was able to reproduce this on local Docker container as well.',
        isInvestigationNote: false,
      }),
    });
    const data = await res.json();
    const comment = data.data?.comment;
    commentId = comment?.id;
    record(
      'Add Standard Issue Comment',
      res.status === 201 && comment?.isInvestigationNote === false
    );
  } catch (err: any) {
    record('Add Standard Issue Comment', false, err.message);
  }

  // 4.2 Add Investigation Note
  try {
    const res = await fetch(`${API_BASE}/issues/${issue1Id}/comments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenDev}`,
      },
      body: JSON.stringify({
        content: 'INVESTIGATION FINDINGS:\nInspected Network tab. Two concurrent 401 triggers cause refreshClient.post() twice before token is set in memory.',
        isInvestigationNote: true,
      }),
    });
    const data = await res.json();
    const comment = data.data?.comment;
    record(
      'Add Investigation Note (Flagged)',
      res.status === 201 && comment?.isInvestigationNote === true
    );
  } catch (err: any) {
    record('Add Investigation Note', false, err.message);
  }

  // 4.3 List Comments for Issue
  try {
    const res = await fetch(`${API_BASE}/issues/${issue1Id}/comments`, {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    });
    const data = await res.json();
    const comments = data.data?.comments;
    record(
      'List Issue Comments and Notes',
      res.status === 200 && Array.isArray(comments) && comments.length >= 2,
      `Count: ${comments?.length}`
    );
  } catch (err: any) {
    record('List Issue Comments', false, err.message);
  }

  // 4.4 Delete Comment
  try {
    const res = await fetch(`${API_BASE}/issues/${issue1Id}/comments/${commentId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenDev}` },
    });
    record('Delete Issue Comment by Author', res.status === 200);
  } catch (err: any) {
    record('Delete Issue Comment', false, err.message);
  }

  // ==========================================
  // SECTION 5: ATTACHMENTS (STORAGE ABSTRACTION)
  // ==========================================
  console.log(`\n--- 5. ISSUE ATTACHMENTS & SECURE RETRIEVAL ---`);

  // 5.1 Upload valid attachment (Base64 mock PNG)
  const mockPngBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  try {
    const res = await fetch(`${API_BASE}/issues/${issue1Id}/attachments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenDev}`,
      },
      body: JSON.stringify({
        fileName: 'reproduce_network_waterfall.png',
        mimeType: 'image/png',
        fileData: mockPngBase64,
      }),
    });
    const data = await res.json();
    const attachment = data.data?.attachment;
    attachmentId = attachment?.id;
    record(
      'Upload Issue Attachment (PNG)',
      res.status === 201 && !!attachmentId && attachment?.fileName === 'reproduce_network_waterfall.png'
    );
  } catch (err: any) {
    record('Upload Issue Attachment', false, err.message);
  }

  // 5.2 Reject Invalid File Type (e.g. .exe / application/x-msdownload)
  try {
    const res = await fetch(`${API_BASE}/issues/${issue1Id}/attachments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenDev}`,
      },
      body: JSON.stringify({
        fileName: 'malicious_script.exe',
        mimeType: 'application/x-msdownload',
        fileData: 'TVqQAAMAAAAEAAAA//8AALgAAAAAAAAAQAA=',
      }),
    });
    record('Reject Disallowed MIME Type (.exe)', res.status === 400);
  } catch (err: any) {
    record('Reject Disallowed MIME Type', false, err.message);
  }

  // 5.3 Download Attachment
  try {
    const res = await fetch(`${API_BASE}/issues/${issue1Id}/attachments/${attachmentId}/download`, {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    });
    const buffer = await res.arrayBuffer();
    record(
      'Authenticated Attachment Download',
      res.status === 200 &&
        res.headers.get('content-type') === 'image/png' &&
        buffer.byteLength > 0,
      `Bytes: ${buffer.byteLength}`
    );
  } catch (err: any) {
    record('Authenticated Attachment Download', false, err.message);
  }

  // 5.4 Delete Attachment
  try {
    const res = await fetch(`${API_BASE}/issues/${issue1Id}/attachments/${attachmentId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    });
    record('Delete Issue Attachment', res.status === 200);
  } catch (err: any) {
    record('Delete Issue Attachment', false, err.message);
  }

  // ==========================================
  // SECTION 6: SEARCH, FILTERING & ANALYTICS
  // ==========================================
  console.log(`\n--- 6. SEARCH, FILTERING & ANALYTICS ---`);

  // 6.1 Search by text / issueKey
  try {
    const res = await fetch(`${API_BASE}/issues?projectId=${projectId}&search=concurrent`, {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    });
    const data = await res.json();
    record(
      'Search Issues by Keyword ("concurrent")',
      res.status === 200 && data.data?.issues?.length === 1 && data.data?.issues[0]?.id === issue1Id
    );
  } catch (err: any) {
    record('Search Issues by Keyword', false, err.message);
  }

  // 6.2 Filter by Status and Severity
  try {
    const res = await fetch(`${API_BASE}/issues?projectId=${projectId}&status=OPEN&severity=LOW`, {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    });
    const data = await res.json();
    record(
      'Filter Issues by Status (OPEN) & Severity (LOW)',
      res.status === 200 && data.data?.issues?.length === 1 && data.data?.issues[0]?.id === issue2Id
    );
  } catch (err: any) {
    record('Filter Issues by Status & Severity', false, err.message);
  }

  // 6.3 Issue Analytics Summary
  try {
    const res = await fetch(`${API_BASE}/issues/analytics/summary?projectId=${projectId}`, {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    });
    const data = await res.json();
    const metrics = data.data?.analytics;

    record(
      'Issue Analytics Summary Aggregation',
      res.status === 200 &&
        metrics?.total === 2 &&
        metrics?.closed === 1 &&
        metrics?.open === 1 &&
        typeof metrics?.bySeverity === 'object' &&
        typeof metrics?.byPriority === 'object' &&
        typeof metrics?.byStatus === 'object',
      `Total: ${metrics?.total}, Open: ${metrics?.open}, Closed: ${metrics?.closed}`
    );
  } catch (err: any) {
    record('Issue Analytics Summary Aggregation', false, err.message);
  }

  // ==========================================
  // SECTION 7: CROSS-TENANT SECURITY ISOLATION
  // ==========================================
  console.log(`\n--- 7. CROSS-TENANT SECURITY ISOLATION ---`);

  // 7.1 Outsider cannot view issue
  try {
    const res = await fetch(`${API_BASE}/issues/${issue1Id}`, {
      headers: { Authorization: `Bearer ${tokenOutsider}` },
    });
    record(
      'Reject Outsider Access to Issue (403 Forbidden)',
      res.status === 403,
      `Status: ${res.status}`
    );
  } catch (err: any) {
    record('Reject Outsider Access to Issue', false, err.message);
  }

  // 7.2 Outsider cannot change status
  try {
    const res = await fetch(`${API_BASE}/issues/${issue1Id}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenOutsider}`,
      },
      body: JSON.stringify({ status: 'OPEN' }),
    });
    record(
      'Reject Outsider Status Modification (403 Forbidden)',
      res.status === 403,
      `Status: ${res.status}`
    );
  } catch (err: any) {
    record('Reject Outsider Status Modification', false, err.message);
  }

  // ==========================================
  // SECTION 8: VERIFY ACTIVITY LOGS TIMELINE
  // ==========================================
  console.log(`\n--- 8. AUDIT TRAILS & ACTIVITY LOGGING ---`);

  try {
    const res = await fetch(`${API_BASE}/issues/${issue1Id}/activities`, {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    });
    const data = await res.json();
    const activities = data.data?.activities;

    record(
      'Issue Activity Timeline Audit Trail',
      res.status === 200 &&
        Array.isArray(activities) &&
        activities.length >= 4 &&
        activities.some((a: any) => a.action === 'ISSUE_STATUS_CHANGED') &&
        activities.some((a: any) => a.action === 'ISSUE_CREATED'),
      `Recorded Activities: ${activities?.length}`
    );
  } catch (err: any) {
    record('Issue Activity Timeline Audit Trail', false, err.message);
  }

  console.log('\n====================================================');
  console.log(' TEST SUMMARY');
  console.log('====================================================');
  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  console.log(`Total: ${results.length} | Passed: ${passed} | Failed: ${failed}`);

  await prisma.$disconnect();

  if (failed > 0) {
    process.exit(1);
  }
}

runIssueTests().catch((err) => {
  console.error('Fatal Test Suite Error:', err);
  process.exit(1);
});
