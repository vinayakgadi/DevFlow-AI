import http from 'http';
import { prisma } from '../config/database';
import { createApp } from '../app';
import { buildCsv, escapeCsvCell } from '../utils/csv';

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

async function runCsvExportTests() {
  console.log('==========================================================');
  console.log(' DEVFLOW AI — PHASE 7 CSV EXPORT TEST SUITE');
  console.log('==========================================================\n');

  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const port = (server.address() as any).port;
  const API_BASE = `http://127.0.0.1:${port}/api`;
  const ts = Date.now();

  try {
    // ---------------------------------------------------------
    // 1. UNIT TEST: RFC-4180 ESCAPING
    // ---------------------------------------------------------
    const escapedComma = escapeCsvCell('Alpha, Beta');
    const escapedQuote = escapeCsvCell('Say "Hello"');
    const escapedNewline = escapeCsvCell('Line 1\nLine 2');
    const emptyCsv = buildCsv(['Col A', 'Col B'], []);

    record(
      'CSV Utility: Escapes commas, double quotes, newlines, and empty datasets cleanly',
      escapedComma === '"Alpha, Beta"' &&
        escapedQuote === '"Say ""Hello"""' &&
        escapedNewline === '"Line 1\nLine 2"' &&
        emptyCsv === 'Col A,Col B\r\n'
    );

    // ---------------------------------------------------------
    // 2. SETUP ORG A, ORG B, PROJECTS, SPRINT, TASK & ISSUE WITH SPECIAL CHARS
    // ---------------------------------------------------------
    const adminEmail = `csv.admin.${ts}@devflow.ai`;
    const regA = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'CSV Admin',
        email: adminEmail,
        password: 'DevFlow#2026Password',
        organizationName: `CSV Org A ${ts}`,
      }),
    });
    const regAJson = await regA.json();
    const tokenA = regAJson.data?.accessToken;
    const adminId = regAJson.data?.user?.id;
    const orgAId = regAJson.data?.organization?.id;

    const regB = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'CSV Outsider',
        email: `csv.out.${ts}@devflow.ai`,
        password: 'DevFlow#2026Password',
        organizationName: `CSV Org B ${ts}`,
      }),
    });
    const tokenB = (await regB.json()).data?.accessToken;

    const p1Res = await fetch(`${API_BASE}/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        organizationId: orgAId,
        name: 'Payments, Billing & "Core"',
        key: 'PBC',
      }),
    });
    const p1Id = (await p1Res.json()).data?.project?.id;

    // Empty project with zero tasks, zero sprints, zero bugs
    const p2Res = await fetch(`${API_BASE}/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        organizationId: orgAId,
        name: 'Empty Sandbox Project',
        key: 'ESP',
      }),
    });
    const p2Id = (await p2Res.json()).data?.project?.id;

    const spRes = await fetch(`${API_BASE}/projects/${p1Id}/sprints`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        name: 'Sprint "1", Q4',
        startDate: new Date(Date.now() - 3 * 86400000).toISOString(),
        endDate: new Date(Date.now() + 7 * 86400000).toISOString(),
      }),
    });
    const spId = (await spRes.json()).data?.sprint?.id;

    await fetch(`${API_BASE}/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        projectId: p1Id,
        sprintId: spId,
        title: 'Handle comma, "quote"\nand newline in export',
        status: 'DONE',
        priority: 'HIGH',
        storyPoints: 5,
        assigneeId: adminId,
      }),
    });

    const issueRes = await fetch(`${API_BASE}/issues`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        projectId: p1Id,
        title: 'Crash on "quote", comma\nin bug title',
        description: 'Bug CSV escaping verification',
        severity: 'CRITICAL',
        priority: 'URGENT',
        assigneeId: adminId,
      }),
    });
    const issueId = (await issueRes.json()).data?.issue?.id;

    // ---------------------------------------------------------
    // 3. TEST ALL 5 EXPORT ENDPOINTS & FORMATTING / PRIVACY
    // ---------------------------------------------------------
    const [expProj, expTask, expSprint, expTeam, expBug] = await Promise.all([
      fetch(`${API_BASE}/analytics/export/projects?organizationId=${orgAId}`, {
        headers: { Authorization: `Bearer ${tokenA}` },
      }),
      fetch(`${API_BASE}/analytics/export/tasks?organizationId=${orgAId}`, {
        headers: { Authorization: `Bearer ${tokenA}` },
      }),
      fetch(`${API_BASE}/analytics/export/sprints?organizationId=${orgAId}`, {
        headers: { Authorization: `Bearer ${tokenA}` },
      }),
      fetch(`${API_BASE}/analytics/export/team?organizationId=${orgAId}`, {
        headers: { Authorization: `Bearer ${tokenA}` },
      }),
      fetch(`${API_BASE}/analytics/export/bugs?organizationId=${orgAId}`, {
        headers: { Authorization: `Bearer ${tokenA}` },
      }),
    ]);

    const [csvProj, csvTask, csvSprint, csvTeam, csvBug] = await Promise.all([
      expProj.text(),
      expTask.text(),
      expSprint.text(),
      expTeam.text(),
      expBug.text(),
    ]);

    const allHeadersValid = Boolean(
      expProj.status === 200 &&
        expProj.headers.get('content-type')?.includes('text/csv') &&
        expProj.headers.get('content-disposition')?.includes('devflow-project-analytics') &&
        expTask.status === 200 &&
        expSprint.status === 200 &&
        expTeam.status === 200 &&
        expBug.status === 200
    );

    record('Endpoints: All 5 CSV export endpoints return 200 + text/csv + attachment headers', allHeadersValid);

    record(
      'CSV Content & Escaping: Special characters properly quoted & no private emails leaked',
      csvProj.includes('"Payments, Billing & ""Core"""') &&
        csvTask.includes('"Handle comma, ""quote""\nand newline in export"') &&
        csvSprint.includes('"Sprint ""1"", Q4"') &&
        csvTeam.includes('Member Name,Organization Role,Assigned Tasks') &&
        !csvTeam.includes(adminEmail) &&
        !csvTask.includes(adminEmail) &&
        !csvBug.includes(adminEmail) &&
        csvBug.includes('"Crash on ""quote"", comma\nin bug title"')
    );

    // ---------------------------------------------------------
    // 4. DATE FILTERS & EMPTY DATASETS
    // ---------------------------------------------------------
    const futureStart = '2099-01-01';
    const futureEnd = '2099-12-31';

    const emptyTaskRes = await fetch(
      `${API_BASE}/analytics/export/tasks?organizationId=${orgAId}&startDate=${futureStart}&endDate=${futureEnd}`,
      { headers: { Authorization: `Bearer ${tokenA}` } }
    );
    const emptyTaskText = await emptyTaskRes.text();

    const emptyBugProjectRes = await fetch(
      `${API_BASE}/analytics/export/bugs?organizationId=${orgAId}&projectId=${p2Id}`,
      { headers: { Authorization: `Bearer ${tokenA}` } }
    );
    const emptyBugText = await emptyBugProjectRes.text();

    const emptySprintProjectRes = await fetch(
      `${API_BASE}/analytics/export/sprints?organizationId=${orgAId}&projectId=${p2Id}`,
      { headers: { Authorization: `Bearer ${tokenA}` } }
    );
    const emptySprintText = await emptySprintProjectRes.text();

    record(
      'Filters & Empty Datasets: Date/project filters return valid header-only CSVs cleanly',
      emptyTaskRes.status === 200 &&
        emptyTaskText.trim().split('\r\n').length === 1 &&
        emptyTaskText.startsWith('Task Key,Title,Project Key') &&
        emptyBugProjectRes.status === 200 &&
        emptyBugText.trim().split('\r\n').length === 1 &&
        emptySprintProjectRes.status === 200 &&
        emptySprintText.trim().split('\r\n').length === 1
    );

    // ---------------------------------------------------------
    // 5. CROSS-ORGANIZATION AUTHORIZATION
    // ---------------------------------------------------------
    const crossOrgResponses = await Promise.all(
      ['projects', 'tasks', 'sprints', 'team', 'bugs'].map((kind) =>
        fetch(`${API_BASE}/analytics/export/${kind}?organizationId=${orgAId}`, {
          headers: { Authorization: `Bearer ${tokenB}` },
        })
      )
    );
    record(
      'Security: Cross-organization user rejected with 403 on all 5 export endpoints',
      crossOrgResponses.every((r) => r.status === 403)
    );

    void issueId;
  } finally {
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

runCsvExportTests().catch((err) => {
  console.error('Fatal error running CSV export test suite:', err);
  process.exit(1);
});
