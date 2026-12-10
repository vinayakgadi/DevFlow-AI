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
  console.log(`🧪 DEVFLOW AI - ORGANIZATION INVITATION SYSTEM SUITE`);
  console.log(`======================================================\n`);

  const uniqueId = Date.now();
  const orgAdmin = {
    name: `Sarah PM ${uniqueId}`,
    email: `sarah.${uniqueId}@devflow.ai`,
    password: `DevFlow#2026Password`,
    organizationName: `Apex Cloud ${uniqueId}`,
  };

  const inviteeUser = {
    name: `Dev Dan ${uniqueId}`,
    email: `dan.${uniqueId}@devflow.ai`,
    password: `DevFlow#2026Password`,
    organizationName: `Dan Freelance ${uniqueId}`,
  };

  const outsiderUser = {
    name: `Oscar Outsider ${uniqueId}`,
    email: `oscar.${uniqueId}@devflow.ai`,
    password: `DevFlow#2026Password`,
    organizationName: `Outsider Inc ${uniqueId}`,
  };

  let tokenAdmin = '';
  let tokenInvitee = '';
  let tokenOutsider = '';
  let orgId = '';

  // 1. Setup: Register Admin
  try {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(orgAdmin),
    });
    const data = await res.json();
    tokenAdmin = data.data.accessToken;
    orgId = data.data.organization.id;
    record('Setup: Register Org Admin & Org', res.status === 201 && !!tokenAdmin);
  } catch (err: any) {
    record('Setup: Register Org Admin', false, err.message);
  }

  // 2. Setup: Register Invitee (before or after invite)
  try {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(inviteeUser),
    });
    const data = await res.json();
    tokenInvitee = data.data.accessToken;
    record('Setup: Register Invitee User', res.status === 201 && !!tokenInvitee);
  } catch (err: any) {
    record('Setup: Register Invitee', false, err.message);
  }

  // 3. Setup: Register Outsider
  try {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(outsiderUser),
    });
    const data = await res.json();
    tokenOutsider = data.data.accessToken;
    record('Setup: Register Outsider User', res.status === 201 && !!tokenOutsider);
  } catch (err: any) {
    record('Setup: Register Outsider', false, err.message);
  }

  let inviteRawToken = '';

  // ==========================================
  // SECTION 1: INVITATION CREATION & SECURITY
  // ==========================================
  console.log(`\n--- 1. INVITATION CREATION & DISPATCH ---`);

  // 1.1 Create Invitation
  try {
    const res = await fetch(`${API_BASE}/organizations/${orgId}/invitations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenAdmin}`,
      },
      body: JSON.stringify({
        email: inviteeUser.email,
        role: 'DEVELOPER',
      }),
    });
    const data = await res.json();
    inviteRawToken = data.data?.rawToken;

    record(
      'Create Invitation for Dan as DEVELOPER',
      res.status === 201 &&
        data.data?.invitation?.status === 'PENDING' &&
        !!inviteRawToken &&
        data.data?.emailResult?.sent === false, // Mock-dev provider explicit disclosure
      `Token: ${inviteRawToken?.substring(0, 8)}...`
    );
  } catch (err: any) {
    record('Create Invitation', false, err.message);
  }

  // 1.2 Prevent Duplicate Active Invitation
  try {
    const res = await fetch(`${API_BASE}/organizations/${orgId}/invitations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenAdmin}`,
      },
      body: JSON.stringify({
        email: inviteeUser.email,
        role: 'TEAM_LEAD',
      }),
    });
    const data = await res.json();
    record(
      'Prevent duplicate active invitation for same email & org',
      res.status === 409 && data.error?.code === 'APP_ERROR',
      `Status: ${res.status}`
    );
  } catch (err: any) {
    record('Prevent duplicate invitation', false, err.message);
  }

  // 1.3 Block Super Admin role assignment via public invite
  try {
    const res = await fetch(`${API_BASE}/organizations/${orgId}/invitations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenAdmin}`,
      },
      body: JSON.stringify({
        email: `vip.${uniqueId}@devflow.ai`,
        role: 'SUPER_ADMIN',
      }),
    });
    record(
      'Reject privileged SUPER_ADMIN role assignment in invitation',
      res.status === 400,
      `Status: ${res.status}`
    );
  } catch (err: any) {
    record('Reject privileged SUPER_ADMIN role', false, err.message);
  }

  // ==========================================
  // SECTION 2: UNAUTHORIZED ACCESS & BOUNDARY CONTROLS
  // ==========================================
  console.log(`\n--- 2. UNAUTHORIZED ACCESS & RBAC ---`);

  // 2.1 Outsider attempts to create invitation in Org A
  try {
    const res = await fetch(`${API_BASE}/organizations/${orgId}/invitations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenOutsider}`,
      },
      body: JSON.stringify({
        email: `hacked.${uniqueId}@devflow.ai`,
        role: 'DEVELOPER',
      }),
    });
    record(
      'RBAC: Deny outsider from creating invitations in organization',
      res.status === 403,
      `Status: ${res.status}`
    );
  } catch (err: any) {
    record('Deny outsider invitation creation', false, err.message);
  }

  // 2.2 Outsider attempts to list invitations for Org A
  try {
    const res = await fetch(`${API_BASE}/organizations/${orgId}/invitations`, {
      headers: { Authorization: `Bearer ${tokenOutsider}` },
    });
    record(
      'RBAC: Deny outsider from viewing organization invitations',
      res.status === 403,
      `Status: ${res.status}`
    );
  } catch (err: any) {
    record('Deny outsider invitation listing', false, err.message);
  }

  // 2.3 List Invitations by Admin
  try {
    const res = await fetch(`${API_BASE}/organizations/${orgId}/invitations`, {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    });
    const data = await res.json();
    record(
      'List Organization Invitations (Admin)',
      res.status === 200 && Array.isArray(data.data?.invitations) && data.data.invitations.length >= 1,
      `Count: ${data.data?.invitations?.length}`
    );
  } catch (err: any) {
    record('List Organization Invitations', false, err.message);
  }

  // ==========================================
  // SECTION 3: TOKEN INSPECTION & WRONG USER REJECTION
  // ==========================================
  console.log(`\n--- 3. TOKEN INSPECTION & ACCEPTANCE VALIDATION ---`);

  // 3.1 Public Token Inspection
  try {
    const res = await fetch(`${API_BASE}/invitations/${inviteRawToken}`);
    const data = await res.json();
    record(
      'Public inspection of valid invitation token',
      res.status === 200 &&
        data.data?.invitation?.email === inviteeUser.email &&
        data.data?.invitation?.role === 'DEVELOPER',
      `Org: ${data.data?.invitation?.organization?.name}`
    );
  } catch (err: any) {
    record('Public token inspection', false, err.message);
  }

  // 3.2 Wrong User Rejection: Outsider attempts to accept Dan's invitation
  try {
    const res = await fetch(`${API_BASE}/invitations/${inviteRawToken}/accept`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenOutsider}`,
      },
    });
    const data = await res.json();
    record(
      'Reject acceptance when logged-in email does not match invited email',
      res.status === 403,
      `Error: ${data.error?.message}`
    );
  } catch (err: any) {
    record('Reject wrong user acceptance', false, err.message);
  }

  // 3.3 Valid Acceptance: Dan accepts his invitation
  try {
    const res = await fetch(`${API_BASE}/invitations/${inviteRawToken}/accept`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenInvitee}`,
      },
    });
    const data = await res.json();
    record(
      'Accept invitation by invited user (Dan)',
      res.status === 200 &&
        data.data?.member?.role === 'DEVELOPER' &&
        data.data?.organization?.id === orgId,
      `Joined Org: ${data.data?.organization?.name}`
    );
  } catch (err: any) {
    record('Accept invitation', false, err.message);
  }

  // 3.4 Prevent Token Reuse / Double Acceptance
  try {
    const res = await fetch(`${API_BASE}/invitations/${inviteRawToken}/accept`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenInvitee}`,
      },
    });
    record(
      'Prevent token reuse: Reject second acceptance attempt',
      res.status === 400 || res.status === 409,
      `Status: ${res.status}`
    );
  } catch (err: any) {
    record('Prevent token reuse', false, err.message);
  }

  // 3.5 Prevent Inviting an Already Active Member
  try {
    const res = await fetch(`${API_BASE}/organizations/${orgId}/invitations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenAdmin}`,
      },
      body: JSON.stringify({
        email: inviteeUser.email,
        role: 'DEVELOPER',
      }),
    });
    record(
      'Prevent inviting user who is already an active organization member',
      res.status === 409,
      `Status: ${res.status}`
    );
  } catch (err: any) {
    record('Prevent inviting existing member', false, err.message);
  }

  // ==========================================
  // SECTION 4: INVITATION REVOCATION
  // ==========================================
  console.log(`\n--- 4. INVITATION REVOCATION ---`);

  let revokeRawToken = '';
  let revokeInviteId = '';

  // 4.1 Create invitation to revoke
  try {
    const res = await fetch(`${API_BASE}/organizations/${orgId}/invitations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenAdmin}`,
      },
      body: JSON.stringify({
        email: `revokable.${uniqueId}@devflow.ai`,
        role: 'TEAM_LEAD',
      }),
    });
    const data = await res.json();
    revokeRawToken = data.data?.rawToken;
    revokeInviteId = data.data?.invitation?.id;
    record('Create revocable invitation', res.status === 201 && !!revokeInviteId);
  } catch (err: any) {
    record('Create revocable invitation', false, err.message);
  }

  // 4.2 Revoke invitation by admin
  try {
    const res = await fetch(
      `${API_BASE}/organizations/${orgId}/invitations/${revokeInviteId}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${tokenAdmin}` },
      }
    );
    const data = await res.json();
    record(
      'Revoke pending invitation by Administrator',
      res.status === 200 && data.data?.status === 'REVOKED'
    );
  } catch (err: any) {
    record('Revoke pending invitation', false, err.message);
  }

  // 4.3 Verify revoked token inspection is rejected
  try {
    const res = await fetch(`${API_BASE}/invitations/${revokeRawToken}`);
    const data = await res.json();
    record(
      'Reject inspection of revoked invitation token',
      res.status === 400 && data.error?.message?.includes('revoked'),
      `Error: ${data.error?.message}`
    );
  } catch (err: any) {
    record('Reject revoked token inspection', false, err.message);
  }

  // ==========================================
  // SECTION 5: INVITATION EXPIRY
  // ==========================================
  console.log(`\n--- 5. INVITATION EXPIRY VALIDATION ---`);

  // 5.1 Invalid Token
  try {
    const res = await fetch(`${API_BASE}/invitations/invalid-nonexistent-token-12345`);
    record(
      'Reject completely invalid / random token',
      res.status === 404,
      `Status: ${res.status}`
    );
  } catch (err: any) {
    record('Reject invalid token', false, err.message);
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
