import http from 'http';
import { prisma } from '../config/database';
import { createApp } from '../app';
import { SUPPORTED_GEMINI_MODELS } from '../config/env';
import {
  isGeminiConfigured,
  sanitizeTextForAI,
  setGeminiExecutorForTesting,
} from '../services/gemini.service';
import { AppError } from '../middlewares/errorHandler';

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

async function runPhase5AITests() {
  console.log('==========================================================');
  console.log(' DEVFLOW AI — PHASE 5 AI ENGINEERING ASSISTANT TEST SUITE');
  console.log('==========================================================\n');

  // Spin up an in-process Express server bound to ephemeral port so we can
  // deterministically test both HTTP middleware (auth, rate-limit, 64KB limit)
  // and injected Gemini mock executors / error simulations.
  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  const API_BASE = `http://127.0.0.1:${addr.port}/api`;

  const ts = Date.now();
  const adminUser = {
    name: 'Phase5 Admin',
    email: `phase5.admin.${ts}@devflow.ai`,
    password: 'DevFlow#2026Password',
    organizationName: `Phase5 Org ${ts}`,
  };
  const outsiderUser = {
    name: 'Phase5 Outsider',
    email: `phase5.outsider.${ts}@devflow.ai`,
    password: 'DevFlow#2026Password',
    organizationName: `Outsider Org ${ts}`,
  };

  let tokenAdmin = '';
  let tokenOutsider = '';
  let orgId = '';
  let adminId = '';
  let projectId = '';
  let sprintId = '';
  let taskId = '';
  let issueId = '';
  let conversationId = '';

  try {
    // ---------------------------------------------------------
    // SETUP USERS, ORG, PROJECT, SPRINT, TASK, ISSUE
    // ---------------------------------------------------------
    const regAdmin = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(adminUser),
    });
    const adminData = await regAdmin.json();
    tokenAdmin = adminData.data?.accessToken;
    orgId = adminData.data?.organization?.id;
    adminId = adminData.data?.user?.id;
    record('Setup: Register Admin & Organization', regAdmin.status === 201 && !!tokenAdmin && !!orgId);

    const regOutsider = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(outsiderUser),
    });
    const outsiderData = await regOutsider.json();
    tokenOutsider = outsiderData.data?.accessToken;
    record('Setup: Register Outsider User', regOutsider.status === 201 && !!tokenOutsider);

    const projRes = await fetch(`${API_BASE}/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({
        name: 'AI Core Platform',
        key: 'AICP',
        description: 'Multi-tenant platform engineering core',
        organizationId: orgId,
      }),
    });
    const projData = await projRes.json();
    projectId = projData.data?.project?.id;
    record('Setup: Create Project (AICP)', projRes.status === 201 && !!projectId);

    const sprintRes = await fetch(`${API_BASE}/projects/${projectId}/sprints`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({
        name: 'Sprint Alpha',
        goal: 'Deliver OAuth & Task Engine',
        startDate: new Date(Date.now() - 7 * 86400000).toISOString(),
        endDate: new Date(Date.now() + 7 * 86400000).toISOString(),
      }),
    });
    const sprintData = await sprintRes.json();
    sprintId = sprintData.data?.sprint?.id;
    record('Setup: Create Sprint', sprintRes.status === 201 && !!sprintId);

    // Create 1 completed task and 1 overdue pending task
    const task1Res = await fetch(`${API_BASE}/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({
        projectId,
        sprintId,
        title: 'Implement refresh token rotation',
        description: 'Rotate HttpOnly refresh cookie on each refresh call',
        status: 'DONE',
        priority: 'HIGH',
        assigneeId: adminId,
      }),
    });
    const task1Data = await task1Res.json();
    taskId = task1Data.data?.task?.id;

    await fetch(`${API_BASE}/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({
        projectId,
        sprintId,
        title: 'Add webhook signature validator',
        status: 'IN_PROGRESS',
        priority: 'URGENT',
        dueDate: new Date(Date.now() - 2 * 86400000).toISOString(), // overdue
        assigneeId: adminId,
      }),
    });
    record('Setup: Create Completed & Overdue Tasks', task1Res.status === 201 && !!taskId);

    const issueRes = await fetch(`${API_BASE}/issues`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({
        projectId,
        title: 'Race condition during parallel token refresh',
        description: 'Two concurrent API requests trigger duplicate /auth/refresh calls.',
        severity: 'CRITICAL',
        priority: 'URGENT',
        environment: 'Production',
        browser: 'Chrome 122',
        operatingSystem: 'Windows 11',
        stepsToReproduce: '1. Wait for JWT expiry\n2. Fire 2 simultaneous API requests',
        expectedResult: 'Single refresh lock resolves both requests',
        actualResult: 'Second call receives 401 and logs user out',
      }),
    });
    const issueData = await issueRes.json();
    issueId = issueData.data?.issue?.id;
    record('Setup: Create Issue for AI Analysis', issueRes.status === 201 && !!issueId);

    // ---------------------------------------------------------
    // 1. CONFIGURATION, SECRET PROTECTION & SCRUBBING
    // ---------------------------------------------------------
    console.log('\n--- 1. CONFIGURATION, KEY PROTECTION & SANITIZATION ---');

    const statusRes = await fetch(`${API_BASE}/ai/status`, {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    });
    const statusJson = await statusRes.json();
    const statusBodyStr = JSON.stringify(statusJson);
    record(
      'GET /api/ai/status returns model config without exposing API key',
      statusRes.status === 200 &&
        (SUPPORTED_GEMINI_MODELS as readonly string[]).includes(statusJson.data?.status?.model) &&
        !statusBodyStr.includes('GEMINI_API_KEY') &&
        !statusBodyStr.includes('AIza') &&
        !statusBodyStr.includes('AQ.'),
      `configured=${statusJson.data?.status?.configured}, model=${statusJson.data?.status?.model}`
    );

    const unauthRes = await fetch(`${API_BASE}/ai/status`);
    record('Reject unauthenticated access to /api/ai/status (401)', unauthRes.status === 401);

    const scrubbed = sanitizeTextForAI(
      'Authorization: Bearer abc.def.ghi AIzaSyTestFakeGoogleKey1234567890 password=MySecret123!'
    );
    record(
      'Scrub Bearer tokens, Google API keys, and passwords before Gemini prompt',
      !scrubbed.includes('abc.def.ghi') &&
        !scrubbed.includes('AIzaSyTestFakeGoogleKey') &&
        !scrubbed.includes('MySecret123!') &&
        scrubbed.includes('[REDACTED]')
    );

    // Verify 503 when no API key configured & no mock active
    if (!isGeminiConfigured()) {
      setGeminiExecutorForTesting(null);
      const noKeyRes = await fetch(`${API_BASE}/ai/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
        body: JSON.stringify({
          organizationId: orgId,
          message: 'Hello AI',
        }),
      });
      record(
        'Gracefully return 503 when GEMINI_API_KEY is not configured',
        noKeyRes.status === 503,
        `Status: ${noKeyRes.status}`
      );
    } else {
      // Real API connectivity verification if key is actually configured
      setGeminiExecutorForTesting(null);
      const liveRes = await fetch(`${API_BASE}/ai/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
        body: JSON.stringify({
          organizationId: orgId,
          projectId,
          message: 'Reply with OK and a 1-sentence engineering tip.',
        }),
      });
      const liveJson = await liveRes.json();
      record(
        'Real Gemini API live connectivity check',
        liveRes.status === 200 && !!liveJson.data?.reply,
        `Model: ${liveJson.data?.model}`
      );
    }

    // ---------------------------------------------------------
    // 2. AUTHORIZATION, PAYLOAD LIMITS & INPUT VALIDATION
    // ---------------------------------------------------------
    console.log('\n--- 2. AUTHORIZATION, CROSS-ORG ISOLATION & VALIDATION ---');

    // Cross-org isolation checks
    const crossChat = await fetch(`${API_BASE}/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenOutsider}` },
      body: JSON.stringify({ organizationId: orgId, message: 'Leak project data' }),
    });
    record('Reject outsider chat in target organization (403)', crossChat.status === 403);

    const crossIssue = await fetch(`${API_BASE}/ai/analyze-issue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenOutsider}` },
      body: JSON.stringify({ issueId }),
    });
    record('Reject outsider AI bug analysis (403)', crossIssue.status === 403);

    const crossSprint = await fetch(`${API_BASE}/ai/summarize-sprint`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenOutsider}` },
      body: JSON.stringify({ sprintId }),
    });
    record('Reject outsider AI sprint summary (403)', crossSprint.status === 403);

    const crossRisk = await fetch(`${API_BASE}/ai/analyze-project-risks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenOutsider}` },
      body: JSON.stringify({ projectId }),
    });
    record('Reject outsider AI project risk check (403)', crossRisk.status === 403);

    // Input validation & payload size limit
    const badReqRes = await fetch(`${API_BASE}/ai/generate-tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({ organizationId: orgId, requirement: 'short' }),
    });
    record('Reject short/invalid task requirement (400)', badReqRes.status === 400);

    const hugePayloadRes = await fetch(`${API_BASE}/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({ organizationId: orgId, message: 'x'.repeat(80 * 1024) }),
    });
    record('Enforce 64KB request payload size limit (413)', hugePayloadRes.status === 413);

    // ---------------------------------------------------------
    // 3. DETERMINISTIC MOCKED AI WORKFLOWS & DB PERSISTENCE
    // ---------------------------------------------------------
    console.log('\n--- 3. DETERMINISTIC AI WORKFLOWS (MOCKED GEMINI) ---');

    // 3.1 Chat & Conversation History
    setGeminiExecutorForTesting(async () => ({
      text: 'Use a single-flight Promise lock in your Axios response interceptor to serialize refresh calls.',
      model: 'gemini-2.5-flash',
      usage: { promptTokens: 120, completionTokens: 25, totalTokens: 145 },
    }));

    const chatRes = await fetch(`${API_BASE}/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({
        organizationId: orgId,
        projectId,
        message: 'How should we handle concurrent JWT refresh requests?',
      }),
    });
    const chatJson = await chatRes.json();
    conversationId = chatJson.data?.conversationId;
    record(
      'POST /api/ai/chat persists conversation and returns reply',
      chatRes.status === 200 && !!conversationId && chatJson.data?.usage?.totalTokens === 145,
      `Conv ID: ${conversationId}`
    );

    const convListRes = await fetch(`${API_BASE}/ai/conversations?organizationId=${orgId}`, {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    });
    const convListJson = await convListRes.json();
    record(
      'GET /api/ai/conversations returns user conversation history',
      convListRes.status === 200 && convListJson.data?.conversations?.length >= 1
    );

    // 3.2 Requirement-to-Task Generator (Must NOT auto-save to tasks table)
    const taskCountBefore = await prisma.task.count({ where: { projectId } });
    setGeminiExecutorForTesting(async () => ({
      text: JSON.stringify({
        summary: 'Breakdown for Audit CSV Export module',
        tasks: [
          {
            title: 'Create RBAC-protected export endpoint',
            description: 'Add GET /api/exports/tasks with Project Manager role validation.',
            acceptanceCriteria: ['Returns CSV with UTF-8 BOM', 'Rejects developers with 403'],
            suggestedPriority: 'HIGH',
            estimatedComplexity: 'M',
            suggestedSubtasks: ['Define Zod query schema', 'Stream CSV rows'],
            implementationSteps: ['Create export service', 'Mount route with requireOrgRole'],
          },
        ],
      }),
      model: 'gemini-2.5-flash',
      usage: { promptTokens: 180, completionTokens: 90, totalTokens: 270 },
    }));

    const genTaskRes = await fetch(`${API_BASE}/ai/generate-tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({
        organizationId: orgId,
        projectId,
        requirement: 'Build an RBAC-protected CSV export module for sprint tasks and bugs.',
        count: 1,
      }),
    });
    const genTaskJson = await genTaskRes.json();
    const taskCountAfter = await prisma.task.count({ where: { projectId } });
    record(
      'POST /api/ai/generate-tasks returns preview without auto-saving to DB',
      genTaskRes.status === 200 &&
        genTaskJson.data?.savedToDatabase === false &&
        genTaskJson.data?.requiresUserConfirmation === true &&
        genTaskJson.data?.tasks?.length === 1 &&
        taskCountBefore === taskCountAfter
    );

    // 3.3 AI Bug Analyzer (Must NOT auto-modify bug record)
    setGeminiExecutorForTesting(async () => ({
      text: JSON.stringify({
        possibleRootCauses: ['Concurrent 401 responses fire multiple uncoordinated /auth/refresh requests'],
        investigationSteps: ['Inspect browser network waterfall for overlapping refresh calls'],
        affectedComponents: ['frontend/src/services/api.ts', 'backend/src/services/auth.service.ts'],
        debuggingApproach: 'Introduce a shared refreshingPromise queue and assert single token rotation.',
        suggestedSeverity: 'CRITICAL',
        severityReasoning: 'Causes unexpected session termination for active users.',
        suggestedPriority: 'URGENT',
        priorityReasoning: 'Impacts core authentication stability.',
        potentialFixes: ['Deduplicate refresh requests using a singleton promise'],
      }),
      model: 'gemini-2.5-flash',
      usage: { promptTokens: 200, completionTokens: 110, totalTokens: 310 },
    }));

    const bugAnalyzeRes = await fetch(`${API_BASE}/ai/analyze-issue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({ issueId }),
    });
    const bugAnalyzeJson = await bugAnalyzeRes.json();
    const issueAfter = await prisma.issue.findUnique({ where: { id: issueId } });
    record(
      'POST /api/ai/analyze-issue returns diagnostic suggestions & leaves issue unchanged',
      bugAnalyzeRes.status === 200 &&
        bugAnalyzeJson.data?.isAIGeneratedSuggestion === true &&
        !!bugAnalyzeJson.data?.disclaimer &&
        issueAfter?.status === 'OPEN'
    );

    // 3.4 AI Test Case Generator
    setGeminiExecutorForTesting(async () => ({
      text: JSON.stringify({
        overview: 'Comprehensive test matrix for refresh token rotation',
        positiveTestCases: [
          {
            id: 'TC-POS-1',
            title: 'Valid refresh token issues new access and rotated refresh cookie',
            preconditions: 'User logged in with active session',
            steps: ['Call POST /api/auth/refresh'],
            expectedResult: '200 OK with new accessToken',
          },
        ],
        negativeTestCases: [
          {
            id: 'TC-NEG-1',
            title: 'Reused rotated refresh token revokes session',
            preconditions: 'Token already rotated once',
            steps: ['Replay old cookie'],
            expectedResult: '401 Unauthorized',
          },
        ],
        boundaryTestCases: [
          {
            id: 'TC-BND-1',
            title: 'Refresh invoked 1ms before expiry',
            preconditions: 'Clock near expiry',
            steps: ['Call refresh'],
            expectedResult: 'Succeeds cleanly',
          },
        ],
        validationScenarios: [
          {
            id: 'TC-VAL-1',
            title: 'Missing refresh cookie rejected',
            preconditions: 'No cookies attached',
            steps: ['Call POST /api/auth/refresh'],
            expectedResult: '401 Missing refresh token',
          },
        ],
        automationScenarios: [
          {
            framework: 'Vitest',
            testName: 'should rotate refresh token atomically',
            description: 'Verifies token hash replacement in DB',
            codeSnippet: 'expect(res.status).toBe(200);',
          },
        ],
      }),
      model: 'gemini-2.5-flash',
      usage: { promptTokens: 160, completionTokens: 140, totalTokens: 300 },
    }));

    const tcRes = await fetch(`${API_BASE}/ai/generate-test-cases`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({ organizationId: orgId, taskId, includeAutomation: true }),
    });
    const tcJson = await tcRes.json();
    record(
      'POST /api/ai/generate-test-cases generates structured QA suite from existing task',
      tcRes.status === 200 &&
        tcJson.data?.positiveTestCases?.length === 1 &&
        tcJson.data?.negativeTestCases?.length === 1 &&
        tcJson.data?.automationScenarios?.length === 1
    );

    // 3.5 AI Sprint Summarizer (Actual DB metrics check)
    setGeminiExecutorForTesting(async () => ({
      text: JSON.stringify({
        executiveSummary: 'Sprint Alpha is 50% complete (1 of 2 tasks done), with 1 overdue task.',
        deliveryRisks: ['1 urgent task is currently overdue past its due date.'],
        suggestedNextActions: ['Prioritize resolving the overdue webhook validator task.'],
      }),
      model: 'gemini-2.5-flash',
      usage: { promptTokens: 210, completionTokens: 60, totalTokens: 270 },
    }));

    const sprintSumRes = await fetch(`${API_BASE}/ai/summarize-sprint`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({ sprintId }),
    });
    const sprintSumJson = await sprintSumRes.json();
    record(
      'POST /api/ai/summarize-sprint computes real DB metrics (50% progress, 1 overdue)',
      sprintSumRes.status === 200 &&
        sprintSumJson.data?.metrics?.totalTasks === 2 &&
        sprintSumJson.data?.metrics?.completedCount === 1 &&
        sprintSumJson.data?.metrics?.overdueCount === 1 &&
        sprintSumJson.data?.metrics?.progressPercentage === 50
    );

    // 3.6 AI Project Risk Detector
    setGeminiExecutorForTesting(async () => ({
      text: JSON.stringify({
        overallAssessment: 'Observed indicators show 1 overdue urgent task and 1 critical open bug.',
        risks: [
          {
            category: 'OVERDUE_TASKS',
            severity: 'HIGH',
            title: 'Overdue urgent webhook task',
            reason: 'Task is 2 days past due date.',
            recommendation: 'Rebalance sprint scope or pair on completion.',
          },
        ],
        potentialDelayReasons: ['Unresolved critical auth bug may block release verification.'],
        mitigationRecommendations: ['Resolve critical issue AICP-BUG-1 first.'],
      }),
      model: 'gemini-2.5-flash',
      usage: { promptTokens: 240, completionTokens: 85, totalTokens: 325 },
    }));

    const riskRes = await fetch(`${API_BASE}/ai/analyze-project-risks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({ projectId }),
    });
    const riskJson = await riskRes.json();
    record(
      'POST /api/ai/analyze-project-risks surfaces factual risks with disclaimer',
      riskRes.status === 200 &&
        riskJson.data?.isAdvisoryOnly === true &&
        riskJson.data?.projectFacts?.overdueTasksCount === 1 &&
        riskJson.data?.projectFacts?.highPriorityUnresolvedBugsCount === 1 &&
        riskJson.data?.riskAnalysis?.risks?.length === 1
    );

    // Verify AIInteraction logs stored in PostgreSQL
    const dbInteractions = await prisma.aIInteraction.findMany({
      where: { userId: adminId, organizationId: orgId },
    });
    record(
      'PostgreSQL AIInteraction audit log persisted all 6 operation types',
      dbInteractions.length >= 6,
      `Logged interactions: ${dbInteractions.length}`
    );

    // ---------------------------------------------------------
    // 4. ERROR RESILIENCE: INVALID JSON, RATE LIMIT, TIMEOUT
    // ---------------------------------------------------------
    console.log('\n--- 4. INVALID RESPONSES, RATE LIMITS & TIMEOUT HANDLING ---');

    // Invalid JSON from AI
    setGeminiExecutorForTesting(async () => ({
      text: 'This is not valid JSON output from AI',
      model: 'gemini-2.5-flash',
      usage: {},
    }));
    const invalidJsonRes = await fetch(`${API_BASE}/ai/generate-tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({
        organizationId: orgId,
        requirement: 'Create a notification preferences center.',
      }),
    });
    record('Handle invalid non-JSON AI response safely (502)', invalidJsonRes.status === 502);

    // Rate limit from Gemini
    setGeminiExecutorForTesting(async () => {
      const err: any = new Error('429 RESOURCE_EXHAUSTED');
      err.status = 429;
      throw err;
    });
    const rateLimitRes = await fetch(`${API_BASE}/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({ organizationId: orgId, message: 'Test rate limit' }),
    });
    record('Handle upstream Gemini rate limit safely (429)', rateLimitRes.status === 429);

    // Timeout simulation
    setGeminiExecutorForTesting(async () => {
      throw new AppError('AI request timed out while waiting for Google Gemini.', 504);
    });
    const timeoutRes = await fetch(`${API_BASE}/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
      body: JSON.stringify({ organizationId: orgId, message: 'Test timeout' }),
    });
    record('Handle AI timeout error safely (504)', timeoutRes.status === 504);
  } finally {
    setGeminiExecutorForTesting(null);
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await prisma.$disconnect();
  }

  console.log('\n==========================================================');
  console.log(' TEST SUMMARY');
  console.log('==========================================================');
  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  console.log(`Total: ${results.length} | Passed: ${passed} | Failed: ${failed}`);

  if (failed > 0) {
    process.exit(1);
  }
}

runPhase5AITests().catch((err) => {
  console.error('Fatal Phase 5 Test Error:', err);
  process.exit(1);
});
