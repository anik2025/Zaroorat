'use strict';
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const PORT = 4326;
const BASE = `http://localhost:${PORT}`;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function run() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kotamitra-b1-test-'));
  const tempDb = path.join(tempDir, 'kotamitra.db');

  const server = spawn(process.execPath, [path.join(__dirname, 'server.js')], {
    env: {
      ...process.env,
      PORT: String(PORT),
      KOTAMITRA_DB_BACKEND: 'sqlite',
      KOTAMITRA_DB_PATH: tempDb,
      KOTAMITRA_ADMIN_EMAIL: 'b1-admin@example.test',
      KOTAMITRA_ADMIN_PASSWORD: 'b1-admin-password',
      KOTAMITRA_OTP_DRY_RUN: 'true'
    },
    stdio: 'inherit'
  });
  await wait(1500);

  let passed = 0;
  let failed = 0;

  function assert(cond, msg) {
    if (!cond) throw new Error(msg);
  }

  function pass(label) {
    passed++;
    console.log(`  ✓ ${label}`);
  }

  async function test(label, fn) {
    try {
      await fn();
      pass(label);
    } catch (err) {
      failed++;
      console.error(`  ✗ ${label}: ${err.message}`);
    }
  }

  try {
    const categoriesJson = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'database', 'categories.json'), 'utf8'));
    const categories = categoriesJson.categories;

    // 1. Owner OTP Login
    let ownerToken = '';
    const phone = '9876543210';
    await test('Owner requests and verifies OTP', async () => {
      const reqOtp = await fetch(`${BASE}/api/auth/request-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone })
      });
      assert(reqOtp.status === 200, 'Request OTP failed');
      const otpData = await reqOtp.json();
      const code = otpData.code || '123456';

      const verifyOtp = await fetch(`${BASE}/api/auth/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, otp: code })
      });
      assert(verifyOtp.status === 200, 'Verify OTP failed');
      const verifyData = await verifyOtp.json();
      ownerToken = verifyData.accessToken;
      assert(ownerToken, 'Access token missing from verify-otp');
    });

    const ownerAuth = { Authorization: `Bearer ${ownerToken}` };

    // 2. Onboarding Draft Backend Persistence
    await test('Backend onboarding draft save, get, delete', async () => {
      const saveRes = await fetch(`${BASE}/api/owner/onboarding/draft`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...ownerAuth },
        body: JSON.stringify({ draftStep: 2, formData: { name: 'Draft Store', category: 'Shopping & Retail' } })
      });
      assert(saveRes.status === 200, `Save draft failed with status ${saveRes.status}`);
      const saveData = await saveRes.json();
      assert(saveData.draft.draftStep === 2, 'Draft step should be 2');

      const getRes = await fetch(`${BASE}/api/owner/onboarding/draft`, {
        headers: ownerAuth
      });
      assert(getRes.status === 200, 'Get draft failed');
      const getData = await getRes.json();
      assert(getData.draft.formData.name === 'Draft Store', 'Draft form data not preserved');

      const delRes = await fetch(`${BASE}/api/owner/onboarding/draft`, {
        method: 'DELETE',
        headers: ownerAuth
      });
      assert(delRes.status === 200, 'Delete draft failed');
    });

    // 3. Register across all 19 master categories
    await test('Register businesses across all master categories', async () => {
      let idx = 0;
      for (const cat of categories) {
        idx++;
        const bizRes = await fetch(`${BASE}/api/businesses`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...ownerAuth },
          body: JSON.stringify({
            name: `Test ${cat.name} ${idx}`,
            category: cat.name,
            ownerName: `Owner ${idx}`,
            phone: phone,
            whatsapp: phone,
            state: 'Rajasthan',
            city: 'Kota',
            area: 'Talwandi',
            address: 'Main Road',
            description: `Testing category ${cat.name}`
          })
        });
        assert(bizRes.status === 201, `Failed to register category ${cat.name} (status ${bizRes.status})`);
      }
    });

    // 4. Duplicate business submission prevention (409 Conflict)
    await test('Duplicate business submission is prevented', async () => {
      const dupRes = await fetch(`${BASE}/api/businesses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...ownerAuth },
        body: JSON.stringify({
          name: `Test Shopping & Retail 1`,
          category: 'Shopping & Retail',
          ownerName: `Owner 1`,
          phone: phone,
          whatsapp: phone,
          state: 'Rajasthan',
          city: 'Kota',
          area: 'Talwandi',
          address: 'Main Road',
          description: 'Duplicate test'
        })
      });
      assert(dupRes.status === 409, 'Expected 409 Conflict for duplicate business');
    });

    // 5. Secure document upload
    await test('Secure KYC document upload', async () => {
      const boundary = '----WebKitFormBoundary7MA4YWxkTrZu0gW';
      const fileContent = Buffer.from('mock pdf content');
      const bodyBuffer = Buffer.concat([
        Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="license.pdf"\r\nContent-Type: application/pdf\r\n\r\n`),
        fileContent,
        Buffer.from(`\r\n--${boundary}--\r\n`)
      ]);

      const uploadRes = await fetch(`${BASE}/api/owner/upload-document?docType=gstin`, {
        method: 'POST',
        headers: {
          'Content-Type': `multipart/form-data; boundary=${boundary}`,
          ...ownerAuth
        },
        body: bodyBuffer
      });
      if (uploadRes.status !== 201) {
        console.error('Upload error text:', await uploadRes.text());
      }
      assert(uploadRes.status === 201, `Document upload failed with status ${uploadRes.status}`);
      const uploadData = await uploadRes.json();
      assert(uploadData.documentId, 'Expected documentId in upload response');
    });

  } finally {
    server.kill();
  }

  console.log(`\nB1 Onboarding Tests Summary: passed: ${passed}, failed: ${failed}`);
  if (failed > 0) process.exit(1);
}

run().catch(err => {
  console.error('Test runner error:', err);
  process.exit(1);
});
