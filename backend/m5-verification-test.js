'use strict';
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const PORT = 4329;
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
  return fs.mkdtempSync(path.join(os.tmpdir(), 'kotamitra-m5-test-'));
}

function spawnServer(tempDir) {
  return spawn(process.execPath, [path.join(__dirname, 'server.js')], {
    env: {
      ...process.env,
      PORT: String(PORT),
      KOTAMITRA_DB_BACKEND: 'sqlite',
      KOTAMITRA_DB_PATH: path.join(tempDir, 'test.db'),
      KOTAMITRA_ADMIN_EMAIL: 'admin@kotamitra.local',
      KOTAMITRA_ADMIN_PASSWORD: 'change-this-password',
      KOTAMITRA_PAYMENT_DRY_RUN: 'true'
    },
    stdio: 'ignore'
  });
}

async function run() {
  console.log('\nMilestone 5 Order Fulfilment & Business Panel Tests');
  console.log('─────────────────────────────────────────────────');
  const tempDir = makeTempDir();
  const server = spawnServer(tempDir);
  await wait(1800);

  let ownerToken = '';
  let custToken = '';
  let bizId = '';
  let warehouseId = '';
  let orderId = '';

  try {
    await test('1. Owner OTP login & business registration', async () => {
      let res = await fetch(`${BASE}/api/auth/request-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: '9876543210' })
      });
      assert(res.ok, 'Owner OTP request failed');

      res = await fetch(`${BASE}/api/auth/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: '9876543210', otp: '123456' })
      });
      const authData = await res.json();
      assert(res.ok && authData.accessToken, 'Owner login failed');
      ownerToken = authData.accessToken;

      res = await fetch(`${BASE}/api/businesses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Kota Mart & Provisions',
          category: 'Tiffin & Food',
          ownerName: 'Test Owner',
          phone: '9876543210',
          whatsapp: '9876543210',
          state: 'Rajasthan',
          city: 'Kota',
          area: 'Talwandi',
          address: 'Shop 12, Talwandi Main Road, Kota',
          description: 'Daily provisions and grocery delivery',
          products: [{ name: 'Basmati Rice 5kg', price: 450 }]
        })
      });
      const bizData = await res.json();
      assert(res.ok && bizData.business, `Business registration failed: ${JSON.stringify(bizData)}`);
      bizId = bizData.business.id;

      // Approve business via admin
      res = await fetch(`${BASE}/api/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'admin@kotamitra.local', password: 'change-this-password' })
      });
      const adminAuth = await res.json();
      const adminToken = adminAuth.accessToken;

      res = await fetch(`${BASE}/api/businesses/${bizId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ status: 'approved' })
      });
      assert(res.ok, 'Admin business approval failed');

      // Claim business as owner
      res = await fetch(`${BASE}/api/owner/claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({ businessId: bizId })
      });
      assert(res.ok, 'Owner claim failed');
    });

    await test('2. Create fulfilment warehouse for business', async () => {
      const res = await fetch(`${BASE}/api/owner/businesses/${bizId}/warehouses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({
          name: 'Main Indra Vihar Warehouse',
          code: 'WH-IV-01',
          address: 'Backyard Godown, Shop 12',
          city: 'Kota',
          state: 'Rajasthan'
        })
      });
      const whData = await res.json();
      assert(res.ok && whData.warehouse, 'Warehouse creation failed');
      warehouseId = whData.warehouse.id;
    });

    await test('3. Customer login & place order', async () => {
      await fetch(`${BASE}/api/auth/request-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: '9123456789' })
      });
      let res = await fetch(`${BASE}/api/auth/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: '9123456789', otp: '123456' })
      });
      const custAuth = await res.json();
      custToken = custAuth.accessToken;

      res = await fetch(`${BASE}/api/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custToken}` },
        body: JSON.stringify({
          businessId: bizId,
          items: [{ name: 'Basmati Rice 5kg', price: 450, quantity: 2 }],
          totalAmount: 900,
          customerName: 'Aarav Sharma',
          customerPhone: '9123456789',
          deliveryAddress: 'Flat 402, Sunshine Apartments, Kota'
        })
      });
      const orderData = await res.json();
      assert(res.ok && orderData.order, 'Order placement failed');
      orderId = orderData.order.id;
      assert(orderData.order.status === 'pending', 'Order initial status should be pending');
    });

    await test('4. Enforce invalid transitions & rules', async () => {
      // Cannot jump directly from pending -> dispatched
      let res = await fetch(`${BASE}/api/owner/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({ status: 'dispatched' })
      });
      assert(res.status === 409, 'Should reject invalid jump pending -> dispatched');

      // Cannot cancel without reason
      res = await fetch(`${BASE}/api/owner/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({ status: 'cancelled' })
      });
      assert(res.status === 400, 'Should reject cancellation without reason');
    });

    await test('5. Full fulfilment lifecycle (pending -> confirmed -> processing -> ready -> dispatched -> delivered)', async () => {
      // Confirm
      let res = await fetch(`${BASE}/api/owner/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({ status: 'confirmed' })
      });
      assert(res.ok, 'Transition to confirmed failed');

      // Processing
      res = await fetch(`${BASE}/api/owner/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({ status: 'processing' })
      });
      assert(res.ok, 'Transition to processing failed');

      // Ready
      res = await fetch(`${BASE}/api/owner/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({ status: 'ready' })
      });
      assert(res.ok, 'Transition to ready failed');

      // Cannot dispatch without fulfilmentWarehouseId
      res = await fetch(`${BASE}/api/owner/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({ status: 'dispatched', carrier: 'Delhivery', trackingNumber: 'TRK999888' })
      });
      assert(res.status === 400, 'Should reject dispatch without fulfilment warehouse');

      // Assign warehouse
      res = await fetch(`${BASE}/api/owner/orders/${orderId}/fulfilment`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({ warehouseId })
      });
      const fulData = await res.json();
      assert(res.ok && fulData.order.fulfilmentWarehouseId === warehouseId, 'Warehouse assignment failed');

      // Dispatch with carrier & tracking
      res = await fetch(`${BASE}/api/owner/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({ status: 'dispatched', carrier: 'Delhivery', trackingNumber: 'TRK999888' })
      });
      const dispData = await res.json();
      assert(res.ok && dispData.order.status === 'dispatched' && dispData.order.trackingNumber === 'TRK999888', 'Dispatch failed');

      // Delivered
      res = await fetch(`${BASE}/api/owner/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({ status: 'delivered' })
      });
      const delData = await res.json();
      assert(res.ok && delData.order.status === 'delivered' && delData.order.statusHistory.length >= 6, 'Delivery failed or status history missing');
    });

    await test('6. Customer sees delivered status & tracking info in history', async () => {
      const res = await fetch(`${BASE}/api/customer/orders`, {
        headers: { Authorization: `Bearer ${custToken}` }
      });
      const data = await res.json();
      const order = data.orders.find(o => o.id === orderId);
      assert(order && order.status === 'delivered' && order.trackingNumber === 'TRK999888', 'Customer order history missing delivered status or tracking info');
    });

    console.log(`\nResults: ${passed} passed, ${failed} failed\n`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    server.kill();
    try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch {}
  }
}

run();
