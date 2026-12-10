export {};

const API_BASE = 'http://localhost:5000/api';

interface TestResult {
  title: string;
  passed: boolean;
  details?: string;
}

const results: TestResult[] = [];

function record(title: string, passed: boolean, details?: string) {
  results.push({ title, passed, details });
  const statusIcon = passed ? '✅ PASS' : '❌ FAIL';
  console.log(`${statusIcon} - ${title} ${details ? `(${details})` : ''}`);
}

async function runTestSuite() {
  console.log(`\n======================================================`);
  console.log(`🧪 DEVFLOW AI - PHASE 3 PROJECT, TASK, KANBAN & SPRINT SUITE`);
  console.log(`======================================================\n`);

  const uniqueId = Date.now();
  const user1 = {
    name: `Alice Lead ${uniqueId}`,
    email: `alice.${uniqueId}@devflow.ai`,
    password: `DevFlow#2026Password`,
    organizationName: `Acme Corp ${uniqueId}`,
  };

  const user2 = {
    name: `Bob Dev ${uniqueId}`,
    email: `bob.${uniqueId}@devflow.ai`,
    password: `DevFlow#2026Password`,
    organizationName: `Bob Org ${uniqueId}`,
  };

  const outsider = {
    name: `Charlie Hacker ${uniqueId}`,
    email: `charlie.${uniqueId}@devflow.ai`,
    password: `DevFlow#2026Password`,
    organizationName: `Outsider Org ${uniqueId}`,
  };

  let token1 = '';
  let token2 = '';
  let tokenOutsider = '';
  let orgId1 = '';
  let orgIdOutsider = '';
  let user2Id = '';

  // Setup: Register User 1
  try {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(user1),
    });
    const data = await res.json();
    if (!res.ok) {
      console.error('Register failed:', res.status, data);
    }
    token1 = data.data.accessToken;
    orgId1 = data.data.organization.id;
    record('Setup: Register User 1 & Org 1', res.status === 201 && !!token1);
  } catch (err: any) {
    record('Setup: Register User 1', false, err.message);
  }

  // Setup: Register User 2
  try {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(user2),
    });
    const data = await res.json();
    token2 = data.data.accessToken;
    user2Id = data.data.user.id;
    record('Setup: Register User 2', res.status === 201 && !!token2);
  } catch (err: any) {
    record('Setup: Register User 2', false, err.message);
  }

  // Setup: Register Outsider
  try {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(outsider),
    });
    const data = await res.json();
    tokenOutsider = data.data.accessToken;
    orgIdOutsider = data.data.organization.id;
    record('Setup: Register Outsider User', res.status === 201 && !!tokenOutsider);
  } catch (err: any) {
    record('Setup: Register Outsider', false, err.message);
  }

  let projectId1 = '';

  // ==========================================
  // SECTION 1: PROJECT MANAGEMENT
  // ==========================================
  console.log(`\n--- 1. PROJECT MANAGEMENT ---`);

  // 1.1 Create Project
  try {
    const res = await fetch(`${API_BASE}/projects`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token1}`,
      },
      body: JSON.stringify({
        name: 'DevFlow Core Engine',
        key: 'CORE',
        description: 'Next-gen workflow orchestration engine',
        organizationId: orgId1,
        startDate: new Date().toISOString(),
        dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        status: 'PLANNING',
      }),
    });
    const data = await res.json();
    projectId1 = data.data?.project?.id;
    record(
      'Create Project with key "CORE"',
      res.status === 201 && data.data?.project?.key === 'CORE',
      `ID: ${projectId1}`
    );
  } catch (err: any) {
    record('Create Project', false, err.message);
  }

  // 1.2 Reject duplicate project key in the same organization
  try {
    const res = await fetch(`${API_BASE}/projects`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token1}`,
      },
      body: JSON.stringify({
        name: 'Duplicate Core Project',
        key: 'core', // case-insensitive check
        description: 'Should fail due to duplicate key',
        organizationId: orgId1,
      }),
    });
    record(
      'Reject duplicate project key in same org',
      res.status === 409,
      `Status: ${res.status}`
    );
  } catch (err: any) {
    record('Reject duplicate project key', false, err.message);
  }

  // 1.3 Allow same project key in a different organization
  try {
    const res = await fetch(`${API_BASE}/projects`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenOutsider}`,
      },
      body: JSON.stringify({
        name: 'Outsider Core Project',
        key: 'CORE',
        description: 'Should succeed in different org',
        organizationId: orgIdOutsider,
      }),
    });
    const data = await res.json();
    record(
      'Allow same project key in different organization',
      res.status === 201 && data.data?.project?.key === 'CORE'
    );
  } catch (err: any) {
    record('Allow same key in different org', false, err.message);
  }

  // 1.4 Get Organization Projects
  try {
    const res = await fetch(`${API_BASE}/projects?organizationId=${orgId1}`, {
      headers: { Authorization: `Bearer ${token1}` },
    });
    const data = await res.json();
    record(
      'Get Organization Projects list',
      res.status === 200 && Array.isArray(data.data?.projects) && data.data.projects.length >= 1,
      `Found ${data.data?.projects?.length} projects`
    );
  } catch (err: any) {
    record('Get Organization Projects', false, err.message);
  }

  // 1.5 Get Project by ID
  try {
    const res = await fetch(`${API_BASE}/projects/${projectId1}`, {
      headers: { Authorization: `Bearer ${token1}` },
    });
    const data = await res.json();
    record(
      'Get Project Details by ID',
      res.status === 200 && data.data?.project?.id === projectId1,
      `Name: ${data.data?.project?.name}`
    );
  } catch (err: any) {
    record('Get Project Details', false, err.message);
  }

  // 1.6 Update Project
  try {
    const res = await fetch(`${API_BASE}/projects/${projectId1}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token1}`,
      },
      body: JSON.stringify({
        status: 'ACTIVE',
        description: 'Updated production engine description',
      }),
    });
    const data = await res.json();
    record(
      'Update Project Status to ACTIVE',
      res.status === 200 && data.data?.project?.status === 'ACTIVE'
    );
  } catch (err: any) {
    record('Update Project Status', false, err.message);
  }

  // 1.7 Add Project Member (First add User 2 to Org 1 to satisfy membership check)
  try {
    // Add User 2 to Org 1
    const orgMemberRes = await fetch(`${API_BASE}/organizations/${orgId1}/members`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token1}`,
      },
      body: JSON.stringify({
        userId: user2Id,
        role: 'DEVELOPER',
      }),
    });
    record('Add User 2 to Org 1', orgMemberRes.status === 201);

    // Add User 2 to project
    const res = await fetch(`${API_BASE}/projects/${projectId1}/members`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token1}`,
      },
      body: JSON.stringify({
        userId: user2Id,
      }),
    });
    const data = await res.json();
    record(
      'Add Project Member (Bob)',
      res.status === 201 && data.data?.member?.userId === user2Id
    );
  } catch (err: any) {
    record('Add Project Member', false, err.message);
  }

  // 1.8 List Project Members
  try {
    const res = await fetch(`${API_BASE}/projects/${projectId1}/members`, {
      headers: { Authorization: `Bearer ${token1}` },
    });
    const data = await res.json();
    record(
      'List Project Members',
      res.status === 200 && Array.isArray(data.data?.members) && data.data.members.length >= 1
    );
  } catch (err: any) {
    record('List Project Members', false, err.message);
  }

  // ==========================================
  // SECTION 2: TASK MANAGEMENT
  // ==========================================
  console.log(`\n--- 2. TASK MANAGEMENT ---`);

  let taskId1 = '';
  let taskId2 = '';
  let taskId3 = '';

  // 2.1 Create Task 1 (should be auto-keyed CORE-1)
  try {
    const res = await fetch(`${API_BASE}/tasks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token1}`,
      },
      body: JSON.stringify({
        title: 'Design distributed job queue architecture',
        description: 'Evaluate Redis Streams vs RabbitMQ for asynchronous tasks',
        projectId: projectId1,
        priority: 'HIGH',
        status: 'TODO',
      }),
    });
    const data = await res.json();
    taskId1 = data.data?.task?.id;
    record(
      'Create Task 1 with auto-generated key CORE-1',
      res.status === 201 && data.data?.task?.taskKey === 'CORE-1',
      `Key: ${data.data?.task?.taskKey}`
    );
  } catch (err: any) {
    record('Create Task 1', false, err.message);
  }

  // 2.2 Create Task 2 (should be CORE-2)
  try {
    const res = await fetch(`${API_BASE}/tasks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token1}`,
      },
      body: JSON.stringify({
        title: 'Implement JWT refresh token rotation',
        description: 'Set up HttpOnly cookies and database hash verification',
        projectId: projectId1,
        priority: 'URGENT',
        status: 'IN_PROGRESS',
        assigneeId: user2Id,
      }),
    });
    const data = await res.json();
    taskId2 = data.data?.task?.id;
    record(
      'Create Task 2 with auto-generated key CORE-2',
      res.status === 201 &&
        data.data?.task?.taskKey === 'CORE-2' &&
        data.data?.task?.assigneeId === user2Id,
      `Key: ${data.data?.task?.taskKey}`
    );
  } catch (err: any) {
    record('Create Task 2', false, err.message);
  }

  // 2.3 Create Task 3 (should be CORE-3 in BACKLOG)
  try {
    const res = await fetch(`${API_BASE}/tasks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token1}`,
      },
      body: JSON.stringify({
        title: 'Add dark mode theme toggler',
        description: 'Frontend Tailwind CSS dark variant support',
        projectId: projectId1,
        priority: 'LOW',
        status: 'BACKLOG',
      }),
    });
    const data = await res.json();
    taskId3 = data.data?.task?.id;
    record(
      'Create Task 3 with auto-generated key CORE-3 in BACKLOG',
      res.status === 201 && data.data?.task?.taskKey === 'CORE-3' && data.data?.task?.status === 'BACKLOG'
    );
  } catch (err: any) {
    record('Create Task 3', false, err.message);
  }

  // 2.4 Update Task (Change assignee, status, due date)
  try {
    const res = await fetch(`${API_BASE}/tasks/${taskId1}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token1}`,
      },
      body: JSON.stringify({
        status: 'IN_REVIEW',
        priority: 'MEDIUM',
        dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      }),
    });
    const data = await res.json();
    record(
      'Update Task 1 status to IN_REVIEW & priority to MEDIUM',
      res.status === 200 && data.data?.task?.status === 'IN_REVIEW' && data.data?.task?.priority === 'MEDIUM'
    );
  } catch (err: any) {
    record('Update Task 1', false, err.message);
  }

  // 2.5 Filter Tasks by status
  try {
    const res = await fetch(`${API_BASE}/tasks?projectId=${projectId1}&status=IN_REVIEW`, {
      headers: { Authorization: `Bearer ${token1}` },
    });
    const data = await res.json();
    record(
      'Filter Tasks by Status (IN_REVIEW)',
      res.status === 200 && data.data?.tasks?.length === 1 && data.data?.tasks[0]?.id === taskId1
    );
  } catch (err: any) {
    record('Filter Tasks by Status', false, err.message);
  }

  // 2.6 Search Tasks by keyword
  try {
    const res = await fetch(`${API_BASE}/tasks?projectId=${projectId1}&search=dark+mode`, {
      headers: { Authorization: `Bearer ${token1}` },
    });
    const data = await res.json();
    record(
      'Search Tasks by text query ("dark mode")',
      res.status === 200 && data.data?.tasks?.length === 1 && data.data?.tasks[0]?.id === taskId3
    );
  } catch (err: any) {
    record('Search Tasks by query', false, err.message);
  }

  // ==========================================
  // SECTION 3: KANBAN BOARD DRAG & DROP
  // ==========================================
  console.log(`\n--- 3. KANBAN BOARD DRAG & DROP ---`);

  // 3.1 Move Task 1 to DONE with order 0
  try {
    const res = await fetch(`${API_BASE}/tasks/${taskId1}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token1}`,
      },
      body: JSON.stringify({
        status: 'DONE',
        order: 0,
      }),
    });
    const data = await res.json();
    record(
      'Move Task to DONE column with order 0',
      res.status === 200 && data.data?.task?.status === 'DONE' && data.data?.task?.order === 0
    );
  } catch (err: any) {
    record('Move Task to DONE', false, err.message);
  }

  // 3.2 Move Task 2 to IN_REVIEW with order 1
  try {
    const res = await fetch(`${API_BASE}/tasks/${taskId2}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token1}`,
      },
      body: JSON.stringify({
        status: 'IN_REVIEW',
        order: 1,
      }),
    });
    const data = await res.json();
    record(
      'Move Task 2 to IN_REVIEW column with order 1',
      res.status === 200 && data.data?.task?.status === 'IN_REVIEW' && data.data?.task?.order === 1
    );
  } catch (err: any) {
    record('Move Task 2 to IN_REVIEW', false, err.message);
  }

  // ==========================================
  // SECTION 4: SPRINT MANAGEMENT
  // ==========================================
  console.log(`\n--- 4. SPRINT MANAGEMENT ---`);

  let sprint1Id = '';
  let sprint2Id = '';

  // 4.1 Create Sprint 1
  try {
    const res = await fetch(`${API_BASE}/projects/${projectId1}/sprints`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token1}`,
      },
      body: JSON.stringify({
        name: 'Sprint 1 - Core Foundations',
        goal: 'Complete architecture designs and auth rotation',
        startDate: new Date().toISOString(),
        endDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
      }),
    });
    const data = await res.json();
    sprint1Id = data.data?.sprint?.id;
    record(
      'Create Sprint 1 (Status: PLANNED)',
      res.status === 201 && data.data?.sprint?.status === 'PLANNED',
      `ID: ${sprint1Id}`
    );
  } catch (err: any) {
    record('Create Sprint 1', false, err.message);
  }

  // 4.2 Assign Tasks to Sprint 1
  try {
    const res = await fetch(`${API_BASE}/sprints/${sprint1Id}/tasks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token1}`,
      },
      body: JSON.stringify({
        taskIds: [taskId1, taskId2],
      }),
    });
    const data = await res.json();
    record(
      'Assign Tasks (CORE-1, CORE-2) to Sprint 1',
      res.status === 200 && data.data?.count === 2
    );
  } catch (err: any) {
    record('Assign Tasks to Sprint 1', false, err.message);
  }

  // 4.3 Start Sprint 1 (Change status to ACTIVE)
  try {
    const res = await fetch(`${API_BASE}/sprints/${sprint1Id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token1}`,
      },
      body: JSON.stringify({
        status: 'ACTIVE',
      }),
    });
    const data = await res.json();
    record(
      'Start Sprint 1 (Status -> ACTIVE)',
      res.status === 200 && data.data?.sprint?.status === 'ACTIVE'
    );
  } catch (err: any) {
    record('Start Sprint 1', false, err.message);
  }

  // 4.4 Create Sprint 2
  try {
    const res = await fetch(`${API_BASE}/projects/${projectId1}/sprints`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token1}`,
      },
      body: JSON.stringify({
        name: 'Sprint 2 - Frontend UI',
        goal: 'Dark mode and interactive dashboard widgets',
        startDate: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString(),
        endDate: new Date(Date.now() + 29 * 24 * 60 * 60 * 1000).toISOString(),
      }),
    });
    const data = await res.json();
    sprint2Id = data.data?.sprint?.id;
    record(
      'Create Sprint 2',
      res.status === 201 && data.data?.sprint?.name === 'Sprint 2 - Frontend UI'
    );
  } catch (err: any) {
    record('Create Sprint 2', false, err.message);
  }

  // 4.5 Enforce rule: Only ONE active sprint per project at a time
  try {
    const res = await fetch(`${API_BASE}/sprints/${sprint2Id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token1}`,
      },
      body: JSON.stringify({
        status: 'ACTIVE',
      }),
    });
    const data = await res.json();
    const errorMessage = data.error?.message || data.message || '';
    record(
      'Enforce rule: Reject second active sprint on project',
      res.status === 400 && errorMessage.includes('already active'),
      `Error: ${errorMessage}`
    );
  } catch (err: any) {
    record('Enforce single active sprint rule', false, err.message);
  }

  // 4.6 Complete Sprint 1
  try {
    const res = await fetch(`${API_BASE}/sprints/${sprint1Id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token1}`,
      },
      body: JSON.stringify({
        status: 'COMPLETED',
      }),
    });
    const data = await res.json();
    record(
      'Complete Sprint 1 (Status -> COMPLETED)',
      res.status === 200 && data.data?.sprint?.status === 'COMPLETED'
    );
  } catch (err: any) {
    record('Complete Sprint 1', false, err.message);
  }

  // 4.7 Now activate Sprint 2 (should succeed now that Sprint 1 is completed)
  try {
    const res = await fetch(`${API_BASE}/sprints/${sprint2Id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token1}`,
      },
      body: JSON.stringify({
        status: 'ACTIVE',
      }),
    });
    const data = await res.json();
    record(
      'Activate Sprint 2 after Sprint 1 completion',
      res.status === 200 && data.data?.sprint?.status === 'ACTIVE'
    );
  } catch (err: any) {
    record('Activate Sprint 2', false, err.message);
  }

  // ==========================================
  // SECTION 5: COMMENTS & ACTIVITY TRACKING
  // ==========================================
  console.log(`\n--- 5. COMMENTS & ACTIVITY TRACKING ---`);

  let commentId = '';

  // 5.1 Add comment to Task 1
  try {
    const res = await fetch(`${API_BASE}/tasks/${taskId1}/comments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token1}`,
      },
      body: JSON.stringify({
        content: 'Benchmarked Redis Streams: latency is sub-millisecond, highly recommended!',
      }),
    });
    const data = await res.json();
    commentId = data.data?.comment?.id;
    record(
      'Add Comment to Task 1',
      res.status === 201 && !!commentId,
      `Comment ID: ${commentId}`
    );
  } catch (err: any) {
    record('Add Comment', false, err.message);
  }

  // 5.2 List comments for Task 1
  try {
    const res = await fetch(`${API_BASE}/tasks/${taskId1}/comments`, {
      headers: { Authorization: `Bearer ${token1}` },
    });
    const data = await res.json();
    record(
      'List Task Comments',
      res.status === 200 && Array.isArray(data.data?.comments) && data.data.comments.length >= 1
    );
  } catch (err: any) {
    record('List Task Comments', false, err.message);
  }

  // 5.3 Fetch Activity Log for Project 1
  try {
    const res = await fetch(`${API_BASE}/activities?projectId=${projectId1}`, {
      headers: { Authorization: `Bearer ${token1}` },
    });
    const data = await res.json();
    record(
      'Fetch Activity Log for Project',
      res.status === 200 && Array.isArray(data.data?.activities) && data.data.activities.length > 0,
      `Recorded ${data.data?.activities?.length} activity events`
    );
  } catch (err: any) {
    record('Fetch Activity Log', false, err.message);
  }

  // ==========================================
  // SECTION 6: MULTI-TENANT ISOLATION
  // ==========================================
  console.log(`\n--- 6. MULTI-TENANT ISOLATION ---`);

  // 6.1 Outsider tries to access Project 1 -> 404/403
  try {
    const res = await fetch(`${API_BASE}/projects/${projectId1}`, {
      headers: { Authorization: `Bearer ${tokenOutsider}` },
    });
    record(
      'Multi-tenant: Block outsider from accessing Project 1',
      res.status === 404 || res.status === 403,
      `Status: ${res.status}`
    );
  } catch (err: any) {
    record('Block outsider project access', false, err.message);
  }

  // 6.2 Outsider tries to access Task 1 -> 404/403
  try {
    const res = await fetch(`${API_BASE}/tasks/${taskId1}`, {
      headers: { Authorization: `Bearer ${tokenOutsider}` },
    });
    record(
      'Multi-tenant: Block outsider from accessing Task 1',
      res.status === 404 || res.status === 403,
      `Status: ${res.status}`
    );
  } catch (err: any) {
    record('Block outsider task access', false, err.message);
  }

  // 6.3 Outsider tries to fetch project sprints -> 404/403
  try {
    const res = await fetch(`${API_BASE}/projects/${projectId1}/sprints`, {
      headers: { Authorization: `Bearer ${tokenOutsider}` },
    });
    record(
      'Multi-tenant: Block outsider from accessing Sprints',
      res.status === 404 || res.status === 403,
      `Status: ${res.status}`
    );
  } catch (err: any) {
    record('Block outsider sprint access', false, err.message);
  }

  // SUMMARY
  const passedCount = results.filter((r) => r.passed).length;
  const failedCount = results.filter((r) => !r.passed).length;
  console.log(`\n======================================================`);
  console.log(`🏁 TEST SUMMARY: ${passedCount} PASSED, ${failedCount} FAILED out of ${results.length}`);
  console.log(`======================================================\n`);

  if (failedCount > 0) {
    process.exit(1);
  }
}

runTestSuite().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
