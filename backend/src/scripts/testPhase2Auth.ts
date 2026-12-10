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
  console.log(`🧪 DEVFLOW AI - PHASE 2 AUTHENTICATION & RBAC TEST SUITE`);
  console.log(`======================================================\n`);

  const uniqueId = Date.now();
  const testUser = {
    name: `Elena Rostova`,
    email: `elena.${uniqueId}@devflow.ai`,
    password: `DevFlow#2026Password`,
    orgName: `Starlight Labs ${uniqueId}`,
  };

  let accessToken = '';
  let refreshTokenCookie = '';
  let createdOrgId = '';

  // 1. Health Check
  try {
    const res = await fetch(`${API_BASE}/health`);
    const data = await res.json();
    record('Health Check: GET /api/health', res.status === 200 && data.status === 'healthy', `latency: ${data.database?.latencyMs}ms`);
  } catch (err: any) {
    record('Health Check: GET /api/health', false, err.message);
  }

  // 2. Successful User Registration
  try {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: testUser.name,
        email: testUser.email,
        password: testUser.password,
        organizationName: testUser.orgName,
      }),
    });
    const data = await res.json();

    const passed =
      res.status === 201 &&
      data.success === true &&
      data.data?.user?.email === testUser.email &&
      !data.data?.user?.passwordHash &&
      data.data?.user?.isSuperAdmin === false &&
      Boolean(data.data?.organization);

    accessToken = data.data?.accessToken || '';
    createdOrgId = data.data?.organization?.id || '';

    // Extract cookie
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) {
      refreshTokenCookie = setCookie.split(';')[0];
    }

    record('User Registration: POST /api/auth/register', passed, `Org: ${data.data?.organization?.name}`);
  } catch (err: any) {
    record('User Registration: POST /api/auth/register', false, err.message);
  }

  // 3. Duplicate Email Registration
  try {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Duplicate Elena',
        email: testUser.email,
        password: testUser.password,
      }),
    });
    const isConflict = res.status === 409;
    record('Duplicate Email Check: Should reject with 409', isConflict, `Status: ${res.status}`);
  } catch (err: any) {
    record('Duplicate Email Check: Should reject with 409', false, err.message);
  }

  // 4. Weak Password Rejection
  try {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Weak User',
        email: `weak.${uniqueId}@devflow.ai`,
        password: 'weak',
      }),
    });
    const isValidationError = res.status === 400;
    record('Input Validation: Reject weak password', isValidationError, `Status: ${res.status}`);
  } catch (err: any) {
    record('Input Validation: Reject weak password', false, err.message);
  }

  // 5. Successful User Login
  try {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: testUser.email,
        password: testUser.password,
      }),
    });
    const data = await res.json();

    const passed =
      res.status === 200 &&
      data.success === true &&
      Boolean(data.data?.accessToken) &&
      data.data?.user?.email === testUser.email;

    accessToken = data.data?.accessToken || '';
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) {
      refreshTokenCookie = setCookie.split(';')[0];
    }

    record('User Login: POST /api/auth/login', passed, `Returned JWT Access Token`);
  } catch (err: any) {
    record('User Login: POST /api/auth/login', false, err.message);
  }

  // 6. Invalid Password Login
  try {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: testUser.email,
        password: 'WrongPassword#123',
      }),
    });
    const data = await res.json();
    const isUnauthorized = res.status === 401;
    const genericMsg = data.error?.message === 'Invalid email or password';
    record('Invalid Password Check: Should reject with 401', isUnauthorized && genericMsg, `Generic msg: ${genericMsg}`);
  } catch (err: any) {
    record('Invalid Password Check: Should reject with 401', false, err.message);
  }

  // 7. Non-Existent Email Login
  try {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `unknown.${uniqueId}@devflow.ai`,
        password: testUser.password,
      }),
    });
    const data = await res.json();
    const isUnauthorized = res.status === 401;
    const genericMsg = data.error?.message === 'Invalid email or password';
    record('Email Enumeration Defense: Generic 401 for unknown user', isUnauthorized && genericMsg, `Generic msg: ${genericMsg}`);
  } catch (err: any) {
    record('Email Enumeration Defense: Generic 401 for unknown user', false, err.message);
  }

  // 8. Protected Route Access Without Token
  try {
    const res = await fetch(`${API_BASE}/auth/me`);
    const isUnauthorized = res.status === 401;
    record('Protected Route: Deny unauthenticated request', isUnauthorized, `Status: ${res.status}`);
  } catch (err: any) {
    record('Protected Route: Deny unauthenticated request', false, err.message);
  }

  // 9. Protected Route Access With Invalid Token
  try {
    const res = await fetch(`${API_BASE}/auth/me`, {
      headers: { Authorization: `Bearer invalid.corrupted.jwt` },
    });
    const isUnauthorized = res.status === 401;
    record('Protected Route: Deny invalid token', isUnauthorized, `Status: ${res.status}`);
  } catch (err: any) {
    record('Protected Route: Deny invalid token', false, err.message);
  }

  // 10. Protected Route Access With Valid Token
  try {
    const res = await fetch(`${API_BASE}/auth/me`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const data = await res.json();

    const passed =
      res.status === 200 &&
      data.success === true &&
      data.data?.user?.email === testUser.email &&
      data.data?.user?.memberships?.length > 0;

    record('Protected Route: Allow valid token (GET /api/auth/me)', passed, `Memberships: ${data.data?.user?.memberships?.length}`);
  } catch (err: any) {
    record('Protected Route: Allow valid token (GET /api/auth/me)', false, err.message);
  }

  // 11. Create Organization
  try {
    const res = await fetch(`${API_BASE}/organizations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        name: `DevFlow AI Squad 2 - ${uniqueId}`,
        description: 'Secondary engineering pod for microservice workers',
      }),
    });
    const data = await res.json();
    const passed = res.status === 201 && data.success === true && Boolean(data.data?.organization?.id);
    record('Organization Creation: POST /api/organizations', passed, `Org: ${data.data?.organization?.name}`);
  } catch (err: any) {
    record('Organization Creation: POST /api/organizations', false, err.message);
  }

  // 12. List User Organizations
  try {
    const res = await fetch(`${API_BASE}/organizations`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const data = await res.json();
    const passed = res.status === 200 && Array.isArray(data.data?.organizations) && data.data?.organizations.length >= 2;
    record('List Organizations: GET /api/organizations', passed, `Found ${data.data?.organizations?.length} organizations`);
  } catch (err: any) {
    record('List Organizations: GET /api/organizations', false, err.message);
  }

  // 13. Organization Access Boundary Check (Outsider check)
  try {
    const outsiderRes = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Outsider Hacker',
        email: `outsider.${uniqueId}@devflow.ai`,
        password: `DevFlow#2026Password`,
      }),
    });
    const outsiderData = await outsiderRes.json();
    const outsiderToken = outsiderData.data?.accessToken;

    const accessRes = await fetch(`${API_BASE}/organizations/${createdOrgId}`, {
      headers: { Authorization: `Bearer ${outsiderToken}` },
    });
    const isForbidden = accessRes.status === 403;
    record('RBAC Boundary: Deny non-member access to organization', isForbidden, `Status: ${accessRes.status} Forbidden`);
  } catch (err: any) {
    record('RBAC Boundary: Deny non-member access to organization', false, err.message);
  }

  // 14. User Profile Retrieval
  try {
    const res = await fetch(`${API_BASE}/users/profile`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const data = await res.json();
    const passed = res.status === 200 && data.data?.profile?.email === testUser.email;
    record('User Profile: GET /api/users/profile', passed, `Name: ${data.data?.profile?.name}`);
  } catch (err: any) {
    record('User Profile: GET /api/users/profile', false, err.message);
  }

  // 15. User Profile Update
  try {
    const updatedName = 'Elena Rostova, Lead Architect';
    const res = await fetch(`${API_BASE}/users/profile`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ name: updatedName }),
    });
    const data = await res.json();
    const passed = res.status === 200 && data.data?.profile?.name === updatedName;
    record('User Profile Update: PATCH /api/users/profile', passed, `Updated Name: ${updatedName}`);
  } catch (err: any) {
    record('User Profile Update: PATCH /api/users/profile', false, err.message);
  }

  // 16. Refresh Token Rotation
  try {
    const res = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { Cookie: refreshTokenCookie },
    });
    const data = await res.json();
    const passed = res.status === 200 && Boolean(data.data?.accessToken);

    const setCookie = res.headers.get('set-cookie');
    if (setCookie) {
      refreshTokenCookie = setCookie.split(';')[0];
    }

    record('Token Rotation: POST /api/auth/refresh', passed, 'Rotated new access token & HttpOnly cookie');
  } catch (err: any) {
    record('Token Rotation: POST /api/auth/refresh', false, err.message);
  }

  // 17. Password Reset Workflow (Request + Token Reset)
  try {
    // 17a. Request reset token
    const forgotRes = await fetch(`${API_BASE}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testUser.email }),
    });
    const forgotData = await forgotRes.json();
    const debugToken = forgotData.debugToken;

    // 17b. Execute password reset
    const newPassword = 'NewSecretPassword#2026';
    const resetRes = await fetch(`${API_BASE}/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: debugToken,
        newPassword,
      }),
    });
    const resetData = await resetRes.json();
    const passed = resetRes.status === 200 && resetData.success === true;
    record('Password Reset Workflow: forgot-password & reset-password', passed, 'Password successfully reset');

    // 17c. Verify login with new password
    const newLoginRes = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: testUser.email,
        password: newPassword,
      }),
    });
    const newLoginData = await newLoginRes.json();
    const loginWithNewPassed = newLoginRes.status === 200 && Boolean(newLoginData.data?.accessToken);
    record('Verification: Login with New Password', loginWithNewPassed, 'Authenticated with updated password');
  } catch (err: any) {
    record('Password Reset Workflow', false, err.message);
  }

  // 18. Logout
  try {
    const res = await fetch(`${API_BASE}/auth/logout`, {
      method: 'POST',
      headers: { Cookie: refreshTokenCookie },
    });
    const data = await res.json();
    const passed = res.status === 200 && data.success === true;
    record('User Logout: POST /api/auth/logout', passed, 'Revoked active session token');
  } catch (err: any) {
    record('User Logout: POST /api/auth/logout', false, err.message);
  }

  // Summary
  console.log(`\n======================================================`);
  const total = results.length;
  const passedCount = results.filter((r) => r.passed).length;
  const failedCount = total - passedCount;

  console.log(`📊 TEST SUITE SUMMARY: ${passedCount}/${total} PASSED`);
  if (failedCount === 0) {
    console.log(`🎉 ALL PHASE 2 SECURITY & AUTH TESTS PASSED 100%!`);
  } else {
    console.log(`⚠️ ${failedCount} tests failed.`);
  }
  console.log(`======================================================\n`);

  if (failedCount > 0) {
    process.exit(1);
  }
}

runTestSuite();
