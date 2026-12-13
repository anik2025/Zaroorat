'use strict';
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const PORT = 4342;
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
  return fs.mkdtempSync(path.join(os.tmpdir(), 'kotamitra-proc-test-'));
}

function spawnServer(tempDir) {
  return spawn(process.execPath, [path.join(__dirname, 'server.js')], {
    env: {
      ...process.env,
      PORT: String(PORT),
      KOTAMITRA_DB_BACKEND: 'sqlite',
      KOTAMITRA_DB_PATH: path.join(tempDir, 'test.db'),
      KOTAMITRA_ADMIN_EMAIL: 'proc-admin@example.test',
      KOTAMITRA_ADMIN_PASSWORD: 'proc-admin-password',
      KOTAMITRA_OTP_DRY_RUN: 'true'
    },
    stdio: 'inherit'
  });
}

async function run() {
  console.log('\nMilestone 6: Procurement & Purchase Orders Tests');
  console.log('────────────────────────────────────────────────');

  const tempDir = makeTempDir();
  const server = spawnServer(tempDir);
  await wait(1500);

  try {
    const phone = '9400000001';
    await fetch(`${BASE}/api/auth/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone })
    });
    const otpRes = await fetch(`${BASE}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone, otp: '123456' })
    });
    const otpData = await otpRes.json();
    const ownerToken = otpData.accessToken;
    assert(ownerToken, 'Owner token missing');

    const bizRes = await fetch(`${BASE}/api/businesses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${ownerToken}` },
      body: JSON.stringify({
        name: 'Procurement Center',
        category: 'Shopping & Retail',
        ownerName: 'Proc Owner',
        phone,
        state: 'Rajasthan',
        city: 'Kota',
        address: '10 Procurement Way'
      })
    });
    const bizData = await bizRes.json();
    assert(bizRes.status === 201, `Business registration failed: ${JSON.stringify(bizData)}`);
    const businessId = bizData.business.id;

    // Create catalog product
    const itemRes = await fetch(`${BASE}/api/owner/catalog`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${ownerToken}` },
      body: JSON.stringify({
        businessId,
        name: 'Procurement Soap',
        price: 45,
        stockQuantity: 10,
        trackStock: true
      })
    });
    assert(itemRes.status === 201, 'Failed to create catalog item');
    const itemData = await itemRes.json();
    const itemId = itemData.item.id;

    // Create warehouse
    const whRes = await fetch(`${BASE}/api/owner/businesses/${businessId}/warehouses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${ownerToken}` },
      body: JSON.stringify({
        name: 'Main Procurement Whse',
        code: 'WH-MAIN',
        address: 'Sec-5 Kota',
        isDefault: true
      })
    });
    assert(whRes.status === 201, 'Warehouse creation failed');
    const whData = await whRes.json();
    const warehouseId = whData.warehouse.id;

    let supplierId = '';

    await test('Create supplier with valid fields', async () => {
      const res = await fetch(`${BASE}/api/owner/businesses/${businessId}/suppliers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${ownerToken}` },
        body: JSON.stringify({
          name: 'Superb Soap Supplier Ltd',
          contactPerson: 'Mr. Raj Soap',
          phone: '9888877777',
          email: 'raj@superbsoap.com',
          address: 'RIICO Area, Kota',
          gstin: '08AAAAA1111A1Z1',
          supplierCode: 'SUP-SOAP-01',
          notes: 'Primary supplier for soap'
        })
      });
      assert(res.status === 201, `Expected 201, got ${res.status}`);
      const data = await res.json();
      assert(data.supplier.name === 'Superb Soap Supplier Ltd', 'Supplier name match');
      assert(data.supplier.supplierCode === 'SUP-SOAP-01', 'Supplier code match');
      supplierId = data.supplier.id;
    });

    await test('Prevent duplicate supplier code', async () => {
      const res = await fetch(`${BASE}/api/owner/businesses/${businessId}/suppliers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${ownerToken}` },
        body: JSON.stringify({
          name: 'Another Soap Supplier',
          contactPerson: 'Ravi',
          phone: '9888877778',
          email: 'ravi@another.com',
          supplierCode: 'SUP-SOAP-01'
        })
      });
      assert(res.status === 409 || res.status === 400, `Expected 409 or 400, got ${res.status}`);
    });

    let poId = '';

    await test('Create draft purchase order', async () => {
      const res = await fetch(`${BASE}/api/owner/businesses/${businessId}/purchase-orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${ownerToken}` },
        body: JSON.stringify({
          supplierId,
          warehouseId,
          expectedDeliveryDate: '2026-12-30',
          supplierReference: 'REF-SOAP-100',
          notes: 'Please dispatch soon',
          items: [
            {
              itemId,
              quantity: 50,
              unitPrice: 30,
              discountPercent: 10,
              taxPercent: 18
            }
          ]
        })
      });
      const data = await res.json();
      assert(res.status === 201, `Expected 201, got ${res.status}: ${JSON.stringify(data)}`);
      assert(data.purchaseOrder.status === 'draft', 'Status should be draft');
      assert(data.purchaseOrder.totalAmount > 0, 'Total should be computed');
      poId = data.purchaseOrder.id;
    });

    await test('Lifecycle transitions: submit PO', async () => {
      const res = await fetch(`${BASE}/api/owner/purchase-orders/${poId}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${ownerToken}` }
      });
      assert(res.status === 200, `Expected 200, got ${res.status}`);
      const data = await res.json();
      assert(data.purchaseOrder.status === 'submitted', 'Status should be submitted');
    });

    await test('Lifecycle transitions: approve PO', async () => {
      const res = await fetch(`${BASE}/api/owner/purchase-orders/${poId}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${ownerToken}` }
      });
      assert(res.status === 200, `Expected 200, got ${res.status}`);
      const data = await res.json();
      assert(data.purchaseOrder.status === 'approved', 'Status should be approved');
    });

    await test('Partial Goods Receiving / GRN', async () => {
      const poFetchRes = await fetch(`${BASE}/api/owner/purchase-orders/${poId}`, {
        headers: { 'Authorization': `Bearer ${ownerToken}` }
      });
      const poFetchData = await poFetchRes.json();
      const poItemId = poFetchData.items[0].id;

      const receiveRes = await fetch(`${BASE}/api/owner/purchase-orders/${poId}/receive`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${ownerToken}`,
          'Idempotency-Key': 'grn-partial-soap-1'
        },
        body: JSON.stringify({
          challanNumber: 'CH-2026-001',
          notes: 'First batch of 20 soaps received',
          items: [
            {
              poItemId,
              quantityAccepted: 20,
              quantityDamaged: 2,
              quantityRejected: 1,
              rejectionReason: 'Damaged outer box',
              batchNumber: 'B-001',
              expiryDate: '2027-12-01'
            }
          ]
        })
      });
      assert(receiveRes.status === 201, `Expected 201, got ${receiveRes.status}`);
      const rxData = await receiveRes.json();
      assert(rxData.receipt.grnNumber.startsWith('GRN-'), 'Grn number format match');

      const updatedPoRes = await fetch(`${BASE}/api/owner/purchase-orders/${poId}`, {
        headers: { 'Authorization': `Bearer ${ownerToken}` }
      });
      const updatedPoData = await updatedPoRes.json();
      assert(updatedPoData.purchaseOrder.status === 'partially_received', 'PO status should be partially_received');
    });

  } finally {
    server.kill();
    try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch {}
    console.log(`\nTests passed: ${passed}, failed: ${failed}`);
    if (failed > 0) process.exit(1);
  }
}

run();
