'use strict';
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const PORT = 4339;
const BASE = `http://localhost:${PORT}`;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function run() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kotamitra-b3-test-'));
  const tempDb = path.join(tempDir, 'kotamitra.db');

  const server = spawn(process.execPath, [path.join(__dirname, 'server.js')], {
    env: {
      ...process.env,
      PORT: String(PORT),
      KOTAMITR_DB_BACKEND: 'sqlite',
      KOTAMITRA_DB_PATH: tempDb,
      KOTAMITRA_ADMIN_EMAIL: 'b3-admin@example.test',
      KOTAMITRA_ADMIN_PASSWORD: 'b3-admin-password',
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
    const phone = '9333333333';
    await test('Owner requests OTP and logs in', async () => {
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
    });

    const auth = { Authorization: `Bearer ${token}` };
    let businessId = '';
    await test('Owner registers business', async () => {
      const res = await fetch(`${BASE}/api/businesses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...auth },
        body: JSON.stringify({
          name: 'Kota Super Mart & Services',
          category: 'Shopping & Retail',
          ownerName: 'Vijay Sharma',
          phone,
          state: 'Rajasthan',
          city: 'Kota',
          area: 'Gumanpura',
          address: 'Main Market Gumanpura'
        })
      });
      const data = await res.json();
      assert(res.status === 201, `Business creation failed: ${JSON.stringify(data)}`);
      businessId = data.business.id;
    });

    let itemId = '';
    await test('Owner creates product with variants, SKUs, barcode, tax, wholesale pricing, and media', async () => {
      const res = await fetch(`${BASE}/api/owner/catalog`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...auth },
        body: JSON.stringify({
          businessId,
          name: 'Organic Basmati Rice 5kg',
          description: 'Premium aged organic basmati rice',
          price: 650,
          category: 'Grocery & Staples',
          type: 'goods',
          status: 'published',
          sku: 'RICE-5KG',
          barcode: '8901234567890',
          hsnSac: '1006',
          taxPercent: 5,
          wholesalePrice: 580,
          bulkPrice: 550,
          moq: 2,
          variants: [
            { name: '5kg Pack', sku: 'RICE-5KG-REG', barcode: '8901234567891', price: 650, stockQuantity: 100, attributes: { weight: '5kg', pack: 'Standard' } },
            { name: '10kg Pack', sku: 'RICE-10KG-REG', barcode: '8901234567892', price: 1250, stockQuantity: 50, attributes: { weight: '10kg', pack: 'Family' } }
          ],
          media: [
            { mediaType: 'image', url: 'https://example.com/rice.jpg', isPrimary: true }
          ]
        })
      });
      const data = await res.json();
      assert(res.status === 201, `Catalog item creation failed: ${JSON.stringify(data)}`);
      itemId = data.item.id;
      assert(data.item.variants.length === 2, 'Variants not persisted correctly');
      assert(data.item.taxPercent === 5, 'Tax percent not stored');
    });

    await test('Duplicate variant SKU within business scope is rejected with 400', async () => {
      const res = await fetch(`${BASE}/api/owner/catalog`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...auth },
        body: JSON.stringify({
          businessId,
          name: 'Duplicate SKU Item',
          price: 100,
          variants: [
            { name: 'Variant A', sku: 'RICE-5KG-REG', price: 100 }
          ]
        })
      });
      assert(res.status === 400, 'Duplicate variant SKU should be rejected');
    });

    let serviceId = '';
    await test('Owner creates service with duration and booking configuration', async () => {
      const res = await fetch(`${BASE}/api/owner/catalog`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...auth },
        body: JSON.stringify({
          businessId,
          name: 'AC Repair & Servicing',
          description: 'Complete split/window AC servicing',
          price: 499,
          category: 'Home Services',
          type: 'service',
          status: 'published',
          serviceConfig: {
            durationMinutes: 60,
            locationType: 'doorstep',
            bookingEnabled: true,
            prepaymentRequired: false
          }
        })
      });
      const data = await res.json();
      assert(res.status === 201, `Service creation failed: ${JSON.stringify(data)}`);
      serviceId = data.item.id;
      assert(data.item.type === 'service', 'Service type missing');
      assert(data.item.serviceConfig.durationMinutes === 60, 'Service config duration missing');
    });

    let token2 = '';
    const phone2 = '9444444444';
    let businessId2 = '';
    await test('Owner 2 registers second business', async () => {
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

      const bizRes = await fetch(`${BASE}/api/businesses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token2}` },
        body: JSON.stringify({
          name: 'Kota Services Center',
          category: 'Shopping & Retail',
          ownerName: 'Manoj Gupta',
          phone: phone2,
          state: 'Rajasthan',
          city: 'Kota',
          area: 'Talwandi',
          address: 'Main Road Talwandi'
        })
      });
      const bizData = await bizRes.json();
      businessId2 = bizData.business.id;
    });

    await test('Cross-owner catalog modification is forbidden (403 IDOR check)', async () => {
      const res = await fetch(`${BASE}/api/owner/catalog`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token2}` },
        body: JSON.stringify({
          businessId,
          name: 'Unauthorized Item',
          price: 100
        })
      });
      assert(res.status === 403, 'Cross-owner catalog addition should be forbidden with 403');
    });

    console.log(`\nB3 Catalog & Variant Management Tests Summary: passed: ${passed}, failed: ${failed}`);
    if (failed > 0) process.exit(1);
  } catch (err) {
    console.error('B3 test suite error:', err);
    process.exit(1);
  } finally {
    server.kill();
  }
}

run();
