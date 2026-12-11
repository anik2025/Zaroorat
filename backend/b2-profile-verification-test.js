'use strict';
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const PORT = 4338;
const BASE = `http://localhost:${PORT}`;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function run() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kotamitra-b2-test-'));
  const tempDb = path.join(tempDir, 'kotamitra.db');

  const server = spawn(process.execPath, [path.join(__dirname, 'server.js')], {
    env: {
      ...process.env,
      PORT: String(PORT),
      KOTAMITR_DB_BACKEND: 'sqlite',
      KOTAMITRA_DB_PATH: tempDb,
      KOTAMITRA_ADMIN_EMAIL: 'b2-admin@example.test',
      KOTAMITRA_ADMIN_PASSWORD: 'b2-admin-password',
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
    // 1. Owner 1 Login & Registration
    let token1 = '';
    const phone1 = '9111111111';
    await test('Owner 1 requests and verifies OTP', async () => {
      await fetch(`${BASE}/api/auth/request-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: phone1 })
      });
      const res = await fetch(`${BASE}/api/auth/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: phone1, otp: '123456' })
      });
      const data = await res.json();
      token1 = data.accessToken;
      assert(token1, 'Token 1 missing');
    });

    const auth1 = { Authorization: `Bearer ${token1}` };

    let businessId = '';
    await test('Owner 1 registers a business', async () => {
      const res = await fetch(`${BASE}/api/businesses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...auth1 },
        body: JSON.stringify({
          name: 'Grand Tiffin House',
          category: 'Tiffin & Food',
          ownerName: 'Ramesh Kumar',
          phone: phone1,
          state: 'Rajasthan',
          city: 'Kota',
          area: 'Talwandi',
          address: 'Main Road Talwandi'
        })
      });
      const data = await res.json();
      assert(res.status === 201, `Business creation failed: ${JSON.stringify(data)}`);
      businessId = data.business.id;
      assert(businessId, 'Business ID missing');
    });

    // 2. Advanced Profile Management & Branding Upload
    await test('Owner 1 uploads logo and cover image successfully', async () => {
      const pngBase64 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
      const logoRes = await fetch(`${BASE}/api/owner/upload`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...auth1 },
        body: JSON.stringify({ data: pngBase64 })
      });
      const logoData = await logoRes.json();
      assert(logoRes.status === 201 && logoData.url, 'Logo upload failed');

      const coverRes = await fetch(`${BASE}/api/owner/upload`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...auth1 },
        body: JSON.stringify({ data: pngBase64 })
      });
      const coverData = await coverRes.json();
      assert(coverRes.status === 201 && coverData.url, 'Cover upload failed');

      // Update profile with branding and website
      const patchRes = await fetch(`${BASE}/api/owner/businesses/${businessId}/profile`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...auth1 },
        body: JSON.stringify({
          website: 'https://grandtiffin.example.com',
          socialLinks: { instagram: 'grandtiffin', facebook: 'grandtiffin' },
          logoUrl: logoData.url,
          coverUrl: coverData.url
        })
      });
      const patchData = await patchRes.json();
      assert(patchRes.status === 200 && patchData.business.logoUrl === logoData.url, 'Profile branding update failed');
    });

    // 3. Operating Hours & Holiday Exceptions
    await test('Owner 1 sets structured operating hours and holidays', async () => {
      const hours = {
        monday: { open: '08:00', close: '22:00', closed: false },
        tuesday: { open: '08:00', close: '22:00', closed: false },
        sunday: { closed: true }
      };
      const holidays = ['2026-12-25'];

      const res = await fetch(`${BASE}/api/owner/businesses/${businessId}/hours`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...auth1 },
        body: JSON.stringify({ operatingHours: hours, holidays })
      });
      const data = await res.json();
      assert(res.status === 200 && data.business.operatingHours.monday.open === '08:00', 'Operating hours update failed');
      assert(data.business.holidays.includes('2026-12-25'), 'Holidays update failed');
    });

    // 4. Multiple Branch Management & IDOR Protection
    let branchId = '';
    await test('Owner 1 creates a secondary branch outlet', async () => {
      const res = await fetch(`${BASE}/api/owner/businesses/${businessId}/branches`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...auth1 },
        body: JSON.stringify({
          name: 'Grand Tiffin - Vigyan Nagar Branch',
          category: 'Tiffin & Food',
          ownerName: 'Ramesh Kumar',
          phone: phone1,
          state: 'Rajasthan',
          city: 'Kota',
          area: 'Vigyan Nagar',
          address: 'Shop 12 Vigyan Nagar'
        })
      });
      const data = await res.json();
      assert(res.status === 201 && data.branch.parentBusinessId === businessId, 'Branch creation failed');
      branchId = data.branch.id;
    });

    await test('List branches returns branch outlet', async () => {
      const res = await fetch(`${BASE}/api/owner/businesses/${businessId}/branches`, {
        headers: auth1
      });
      const data = await res.json();
      assert(res.status === 200 && data.branches.length === 1, 'Branch listing failed');
    });

    // Cross-owner IDOR test
    let token2 = '';
    const phone2 = '9222222222';
    await test('Owner 2 requests OTP and tries to access Owner 1 branch (Forbidden)', async () => {
      await fetch(`${BASE}/api/auth/request-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: phone2 })
      });
      const res = await fetch(`${BASE}/api/auth/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: phone2, otp: '123456' })
      });
      const data = await res.json();
      token2 = data.accessToken;

      // Register a business for Owner 2 so they have 'owner' role
      const biz2Res = await fetch(`${BASE}/api/businesses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token2}` },
        body: JSON.stringify({
          name: 'Owner 2 Bakery',
          category: 'Bakery & Cakes',
          ownerName: 'Suresh',
          phone: phone2,
          state: 'Rajasthan',
          city: 'Kota',
          area: 'Talwandi',
          address: 'Shop 5 Talwandi'
        })
      });
      assert(biz2Res.status === 201, 'Owner 2 business creation failed');

      const idorRes = await fetch(`${BASE}/api/owner/businesses/${businessId}/branches`, {
        headers: { Authorization: `Bearer ${token2}` }
      });
      assert(idorRes.status === 403, `Cross-owner branch access should be forbidden (403), got ${idorRes.status}`);
    });

    // 5. Verification Lifecycle & Admin Review
    await test('Verification lifecycle: document submit, admin review, verification', async () => {
      // Owner submits KYC document
      const docRes = await fetch(`${BASE}/api/owner/upload-document?docType=gstin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...auth1 },
        body: JSON.stringify({ data: 'data:application/pdf;base64,JVBERi0xLjEKJcTl8uXrp/...', filename: 'gstin.pdf' })
      });
      const docData = await docRes.json();
      if (docRes.status !== 201) {
        console.error('Doc upload failed response:', docRes.status, docData);
      }
      assert(docRes.status === 201, `Document upload failed: ${JSON.stringify(docData)}`);
      const docId = docData.document.id;

      // Admin login
      const adminLogin = await fetch(`${BASE}/api/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'b2-admin@example.test', password: 'b2-admin-password' })
      });
      const adminData = await adminLogin.json();
      const adminAuth = { Authorization: `Bearer ${adminData.accessToken}` };

      // Admin reviews document (verify)
      const reviewRes = await fetch(`${BASE}/api/admin/documents/${docId}/review`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...adminAuth },
        body: JSON.stringify({ status: 'verified', reviewNote: 'All documents verified successfully.' })
      });
      const reviewData = await reviewRes.json();
      assert(reviewRes.status === 200 && reviewData.document.status === 'verified', 'Admin document verification failed');
    });

    // 6. Profile Completion & Notification Preferences
    await test('Profile completion score and notification preferences update', async () => {
      const compRes = await fetch(`${BASE}/api/owner/businesses/${businessId}/completion`, {
        headers: auth1
      });
      const compData = await compRes.json();
      assert(compRes.status === 200 && typeof compData.completionScore === 'number', 'Completion score calculation failed');

      const notifRes = await fetch(`${BASE}/api/owner/businesses/${businessId}/notifications`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...auth1 },
        body: JSON.stringify({ notificationPrefs: { whatsapp: true, sms: false, email: true } })
      });
      const notifData = await notifRes.json();
      assert(notifRes.status === 200 && notifData.business.notificationPrefs.email === true, 'Notification prefs update failed');
    });

    console.log(`\nB2 Profile & Verification Tests Summary: passed: ${passed}, failed: ${failed}`);
    if (failed > 0) process.exit(1);
  } catch (err) {
    console.error('B2 test suite error:', err);
    process.exit(1);
  } finally {
    server.kill();
  }
}

run();
