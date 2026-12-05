'use strict';
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const PORT = 4342;
const BASE = `http://localhost:${PORT}`;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function run() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kotamitra-b5-test-'));
  const tempDb = path.join(tempDir, 'kotamitra.db');

  const server = spawn(process.execPath, [path.join(__dirname, 'server.js')], {
    env: {
      ...process.env,
      PORT: String(PORT),
      KOTAMITRA_DB_BACKEND: 'sqlite',
      KOTAMITRA_DB_PATH: tempDb,
      KOTAMITRA_ADMIN_EMAIL: 'b5-admin@example.test',
      KOTAMITRA_ADMIN_PASSWORD: 'b5-admin-password',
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
    let token = '';
    const phone = '9444444444';
    const customerPhone = '9888888888';
    let businessId = '';
    let staffId = '';
    let enquiryId = '';

    await test('Owner logs in, creates business and approves it via admin', async () => {
      await fetch(`${BASE}/api/auth/request-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone })
      });
      const res = await fetch(`${BASE}/api/auth/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, otp: '123456' })
      });
      const data = await res.json();
      token = data.accessToken;
      assert(token, 'Token missing');

      const bizRes = await fetch(`${BASE}/api/businesses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          name: 'Kota Wellness & Spa',
          category: 'Healthcare & Medical',
          ownerName: 'Dr. Ramesh',
          phone,
          state: 'Rajasthan',
          city: 'Kota',
          area: 'Gumanpura',
          address: '10 Main Street Kota'
        })
      });
      const bizData = await bizRes.json();
      assert(bizRes.status === 201, `Business creation failed: ${JSON.stringify(bizData)}`);
      businessId = bizData.business.id;

      // Admin login and approve business
      const adminLoginRes = await fetch(`${BASE}/api/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'b5-admin@example.test', password: 'b5-admin-password' })
      });
      const adminLoginData = await adminLoginRes.json();
      const adminToken = adminLoginData.accessToken;

      await fetch(`${BASE}/api/businesses/${businessId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ status: 'approved', isVerified: true })
      });
    });

    const auth = { Authorization: `Bearer ${token}` };

    await test('Customer submits an enquiry and owner manages CRM pipeline', async () => {
      const enqRes = await fetch(`${BASE}/api/enquiries`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessId,
          customerName: 'Pooja Sharma',
          customerPhone,
          message: 'Interested in Ayurvedic Consultation package'
        })
      });
      const enqData = await enqRes.json();
      assert(enqRes.status === 201, `Enquiry submission failed: ${JSON.stringify(enqData)}`);
      enquiryId = enqData.enquiry.id;

      // Owner updates CRM pipeline stage
      const pipeRes = await fetch(`${BASE}/api/owner/businesses/${businessId}/crm/pipeline/${enquiryId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...auth },
        body: JSON.stringify({
          stage: 'negotiating',
          priority: 'high',
          dealValue: 1500,
          expectedCloseDate: '2026-12-31'
        })
      });
      const pipeData = await pipeRes.json();
      assert(pipeRes.status === 200, `CRM pipeline update failed: ${JSON.stringify(pipeData)}`);
      assert(pipeData.pipelineItem.stage === 'negotiating', 'Pipeline stage not updated');
    });

    await test('Owner adds customer note and views Customer 360', async () => {
      const noteRes = await fetch(`${BASE}/api/owner/businesses/${businessId}/crm/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...auth },
        body: JSON.stringify({
          customerPhone,
          note: 'Customer prefers morning slots.'
        })
      });
      const noteData = await noteRes.json();
      assert(noteRes.status === 201, `Adding customer note failed: ${JSON.stringify(noteData)}`);

      const c360Res = await fetch(`${BASE}/api/owner/businesses/${businessId}/customers/${customerPhone}`, {
        headers: auth
      });
      const c360Data = await c360Res.json();
      assert(c360Res.status === 200, 'Customer 360 fetch failed');
      assert(c360Data.enquiries.length === 1, 'Enquiries missing in Customer 360');
      assert(c360Data.notes.length === 1, 'Notes missing in Customer 360');
    });

    await test('Owner books an appointment atomically', async () => {
      staffId = 'staff-dr-ramesh';
      const slotTime = '2026-12-10T10:00:00.000Z';
      const aptRes = await fetch(`${BASE}/api/owner/businesses/${businessId}/appointments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...auth },
        body: JSON.stringify({
          customerPhone,
          staffId,
          slotTime,
          durationMinutes: 30,
          notes: 'Consultation'
        })
      });
      const aptData = await aptRes.json();
      assert(aptRes.status === 201, `Appointment booking failed: ${JSON.stringify(aptData)}`);
      assert(aptData.appointment.staffId === staffId, 'Staff ID mismatch');
    });

    await test('Concurrent atomic appointment booking prevents double-booking', async () => {
      const slotTime = '2026-12-11T11:00:00.000Z';
      const requests = [1, 2].map(() => fetch(`${BASE}/api/owner/businesses/${businessId}/appointments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...auth },
        body: JSON.stringify({
          customerPhone,
          staffId,
          slotTime,
          durationMinutes: 30,
          notes: 'Double booking test'
        })
      }));
      const responses = await Promise.all(requests);
      const statuses = responses.map(r => r.status);
      assert(statuses.includes(201) && statuses.includes(400), `Double-booking was not prevented properly: ${statuses}`);
    });

    console.log(`\nB5 CRM, Customer 360 & Appointments Tests Summary: passed: ${passed}, failed: ${failed}`);
    if (failed > 0) process.exit(1);
  } catch (err) {
    console.error('B5 test suite error:', err);
    process.exit(1);
  } finally {
    server.kill();
  }
}

run();
