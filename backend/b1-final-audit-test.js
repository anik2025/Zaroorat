'use strict';
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const PORT = 4337;
const BASE = `http://localhost:${PORT}`;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function run() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kotamitra-audit-'));
  const tempDb = path.join(tempDir, 'kotamitra.db');

  const server = spawn(process.execPath, [path.join(__dirname, 'server.js')], {
    env: {
      ...process.env,
      PORT: String(PORT),
      KOTAMITRA_DB_BACKEND: 'sqlite',
      KOTAMITRA_DB_PATH: tempDb,
      KOTAMITRA_ADMIN_EMAIL: 'admin@example.test',
      KOTAMITRA_ADMIN_PASSWORD: 'password',
      KOTAMITRA_OTP_DRY_RUN: 'true'
    },
    stdio: 'ignore'
  });
  await wait(1500);

  let passed = 0;
  let failed = 0;

  function assert(cond, msg) {
    if (!cond) throw new Error(msg);
  }

  async function test(label, fn) {
    try {
      await fn();
      passed++;
      console.log(`  ✓ ${label}`);
    } catch (err) {
      failed++;
      console.error(`  ✗ ${label}: ${err.message}`);
    }
  }

  try {
    // 1. Customer authentication & Owner endpoint access test
    let customerToken = '';
    await test('Customer session receives 401/403 on owner endpoints', async () => {
      const phone = '9999988888';
      await fetch(`${BASE}/api/auth/request-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone })
      });
      const verify = await fetch(`${BASE}/api/auth/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, otp: '123456' })
      });
      const data = await verify.json();
      customerToken = data.accessToken;

      const custAuth = { Authorization: `Bearer ${customerToken}` };
      const res = await fetch(`${BASE}/api/owner/businesses`, { headers: custAuth });
      assert(res.status === 401 || res.status === 403, `Expected 401/403 for customer on owner endpoint, got ${res.status}`);
    });

    // 2. SQLite Draft persistence across server restart
    let ownerToken = '';
    const ownerPhone = '9876500000';
    await test('SQLite draft persists across server restart', async () => {
      await fetch(`${BASE}/api/auth/request-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: ownerPhone })
      });
      const v = await fetch(`${BASE}/api/auth/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: ownerPhone, otp: '123456' })
      });
      const vd = await v.json();
      ownerToken = vd.accessToken;
      const ownerAuth = { Authorization: `Bearer ${ownerToken}` };

      const saveRes = await fetch(`${BASE}/api/owner/onboarding/draft`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...ownerAuth },
        body: JSON.stringify({ draftStep: 3, formData: { name: 'Restart Store', category: 'Grocery & Daily Needs' } })
      });
      assert(saveRes.status === 200, 'Failed to save draft');

      server.kill();
      await wait(1500);

      const server2 = spawn(process.execPath, [path.join(__dirname, 'server.js')], {
        env: {
          ...process.env,
          PORT: String(PORT),
          KOTAMITRA_DB_BACKEND: 'sqlite',
          KOTAMITRA_DB_PATH: tempDb,
          KOTAMITRA_ADMIN_EMAIL: 'admin@example.test',
          KOTAMITRA_ADMIN_PASSWORD: 'password',
          KOTAMITRA_OTP_DRY_RUN: 'true'
        },
        stdio: 'ignore'
      });
      await wait(1500);

      try {
        const getRes = await fetch(`${BASE}/api/owner/onboarding/draft`, {
          headers: ownerAuth
        });
        assert(getRes.status === 200, 'Failed to get draft after restart');
        const getData = await getRes.json();
        assert(getData.draft && getData.draft.formData.name === 'Restart Store', 'Draft not recovered after restart');
        server2.kill();
      } catch (err) {
        server2.kill();
        throw err;
      }
    });

  } catch (e) {
    console.error('Audit test error:', e);
  } finally {
    try { server.kill(); } catch {}
    try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch {}
  }

  console.log(`\nAudit Tests Summary: passed: ${passed}, failed: ${failed}`);
  if (failed > 0) process.exit(1);
}

run();
