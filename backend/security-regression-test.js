const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const PORT = 4289;
const BASE = `http://localhost:${PORT}`;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

function createEnv(tempDir) {
  return {
    ...process.env,
    PORT: String(PORT),
    KOTAMITRA_DATA_FILE: path.join(tempDir, 'businesses.json'),
    KOTAMITRA_SESSIONS_FILE: path.join(tempDir, 'sessions.json'),
    KOTAMITRA_ADMIN_EMAIL: 'security-admin@example.test',
    KOTAMITRA_ADMIN_PASSWORD: 'security-admin-password'
  };
}

async function request(route, options = {}) {
  const resp = await fetch(`${BASE}${route}`, options);
  const text = await resp.text();
  let body;
  try { body = text ? JSON.parse(text) : {}; } catch { body = { raw: text }; }
  return { status: resp.status, body };
}

function jsonOptions(value, headers = {}) {
  return { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(value) };
}

async function startServer(tempDir) {
  const env = createEnv(tempDir);
  const server = spawn(process.execPath, [path.join(__dirname, 'server.js')], { env, stdio: 'ignore' });
  await wait(500);
  return server;
}

function assertCondition(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function run() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kotamitra-security-regression-'));
  const server = await startServer(tempDir);

  try {
    const freshPhone = '9999000011';
    const unclaimedPhone = '9999000022';
    const claimedPhone = '9999000033';

    // 1. Create a business with unclaimedPhone (ownerClaimed is false by default)
    const createRes = await request('/api/businesses', jsonOptions({
      name: 'Unclaimed Biz',
      category: 'Repairs',
      ownerName: 'Owner',
      phone: unclaimedPhone,
      state: 'Rajasthan',
      city: 'Kota',
      area: 'Talwandi',
      address: '12 Road'
    }));
    assertCondition(createRes.status === 201, 'Business creation failed');
    const businessId = createRes.body.business.id;

    // 2. OTP login with no business (freshPhone) -> must return role: 'customer'
    await request('/api/auth/request-otp', jsonOptions({ phone: freshPhone }));
    const freshVerify = await request('/api/auth/verify-otp', jsonOptions({ phone: freshPhone, otp: '123456' }));
    assertCondition(freshVerify.status === 200 && freshVerify.body.role === 'customer', 'OTP login with no business must return customer role');

    // 3. OTP login with an unclaimed business -> must not return owner role (role must be 'customer')
    await request('/api/auth/request-otp', jsonOptions({ phone: unclaimedPhone }));
    const unclaimedVerify = await request('/api/auth/verify-otp', jsonOptions({ phone: unclaimedPhone, otp: '123456' }));
    assertCondition(unclaimedVerify.status === 200 && unclaimedVerify.body.role === 'customer', 'OTP login with an unclaimed business must return customer role');

    // Customer token must not access owner-only APIs
    const customerToken = unclaimedVerify.body.accessToken;
    const ownerApiRes = await request('/api/owner/businesses', { headers: { Authorization: `Bearer ${customerToken}` } });
    assertCondition(ownerApiRes.status === 401, 'Customer token unexpectedly accessed owner-only API');

    // 4. Claim the business legitimately via /api/owner/claim. The already-issued
    // customer token is upgraded only by this explicit ownership verification.
    const claimRes = await request('/api/owner/claim', {
      method: 'POST',
      headers: { Authorization: `Bearer ${customerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ businessId })
    });
    assertCondition(claimRes.status === 200 && claimRes.body.role === 'owner', 'Legitimate business claim failed');

    // The customer token must now be owner-capable only because the claim succeeded.
    const claimedOwnerApi = await request('/api/owner/businesses', { headers: { Authorization: `Bearer ${customerToken}` } });
    assertCondition(claimedOwnerApi.status === 200, 'Claimed customer session was not upgraded to owner');

    // 5. OTP login with a legitimately claimed business -> must return owner role
    // Create an unclaimed business for claimedPhone, then claim it.
    const cBizRes = await request('/api/businesses', jsonOptions({
      name: 'Pre-claimed Biz',
      category: 'Repairs',
      ownerName: 'Owner',
      phone: claimedPhone,
      state: 'Rajasthan',
      city: 'Kota',
      area: 'Talwandi',
      address: '12 Road'
    }));
    const cBizId = cBizRes.body.business.id;

    await request('/api/auth/request-otp', jsonOptions({ phone: claimedPhone }));
    const cTokenRes = await request('/api/auth/verify-otp', jsonOptions({ phone: claimedPhone, otp: '123456' }));
    const cToken = cTokenRes.body.accessToken;

    await request('/api/owner/claim', {
      method: 'POST',
      headers: { Authorization: `Bearer ${cToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ businessId: cBizId })
    });

    // Now re-verify login for claimedPhone -> since it's now claimed, verify-otp returns owner
    await request('/api/auth/request-otp', jsonOptions({ phone: claimedPhone }));
    const claimedVerify = await request('/api/auth/verify-otp', jsonOptions({ phone: claimedPhone, otp: '123456' }));
    assertCondition(claimedVerify.status === 200 && claimedVerify.body.role === 'owner', 'OTP login with a legitimately claimed business must return owner role');

    // 6. Unauthorized users must not be able to claim another person's business (Phone mismatch / 403)
    const attackerPhone = '9999000044';
    await request('/api/auth/request-otp', jsonOptions({ phone: attackerPhone }));
    const attackerVerify = await request('/api/auth/verify-otp', jsonOptions({ phone: attackerPhone, otp: '123456' }));
    const attackerToken = attackerVerify.body.accessToken;

    const attackClaim = await request('/api/owner/claim', {
      method: 'POST',
      headers: { Authorization: `Bearer ${attackerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ businessId })
    });
    assertCondition(attackClaim.status === 403, 'Unauthorized user successfully claimed another person business');

    console.log('All security regression tests passed successfully!');
  } finally {
    server.kill();
  }
}

run().catch(err => {
  console.error('Security regression test failed:', err.message);
  process.exitCode = 1;
});
