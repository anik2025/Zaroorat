'use strict';
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const PORT = 4319;
const BASE = `http://localhost:${PORT}`;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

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

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'kotamitra-mobile-test-'));
}

function spawnServer(tempDir) {
  return spawn(process.execPath, [path.join(__dirname, 'server.js')], {
    env: {
      ...process.env,
      PORT: String(PORT),
      KOTAMITRA_DB_BACKEND: 'sqlite',
      KOTAMITRA_DB_PATH: path.join(tempDir, 'test.db'),
      KOTAMITRA_ADMIN_EMAIL: 'mobile-admin@example.test',
      KOTAMITRA_ADMIN_PASSWORD: 'mobile-admin-password',
      KOTAMITRA_PAYMENT_DRY_RUN: 'true'
    },
    stdio: 'ignore'
  });
}

async function run() {
  console.log('\nMobile App Client Compatibility Tests');
  console.log('──────────────────────────────────────');

  const tempDir = makeTempDir();
  const server = spawnServer(tempDir);
  await wait(1400);

  try {
    // 1. Mobile discovery endpoint check
    await test('GET /api/businesses works for mobile discovery', async () => {
      const res = await fetch(`${BASE}/api/businesses?status=approved`);
      assert(res.ok, 'Failed to fetch businesses');
      const data = await res.json();
      assert(Array.isArray(data.businesses), 'businesses should be an array');
    });

    // 2. Mobile OTP request flow
    await test('POST /api/auth/request-otp works for mobile auth', async () => {
      const res = await fetch(`${BASE}/api/auth/request-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: '9400000001' })
      });
      assert(res.ok, 'Failed to request OTP');
      const data = await res.json();
      assert(data.ok === true, 'Response should contain ok: true');
    });

    // 3. Mobile OTP verify flow
    await test('POST /api/auth/verify-otp returns token for mobile authorization', async () => {
      const res = await fetch(`${BASE}/api/auth/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: '9400000001', otp: '123456' })
      });
      assert(res.ok, 'Failed to verify OTP');
      const data = await res.json();
      assert(typeof data.accessToken === 'string', 'Should return accessToken');
    });

  } finally {
    server.kill();
    try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch {}
    console.log(`\nTests passed: ${passed}, failed: ${failed}`);
    if (failed > 0) process.exit(1);
  }
}

run();
