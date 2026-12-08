'use strict';
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const PORT = 4340;
const BASE = `http://localhost:${PORT}`;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function run() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kotamitra-b4-test-'));
  const tempDb = path.join(tempDir, 'kotamitra.db');

  const server = spawn(process.execPath, [path.join(__dirname, 'server.js')], {
    env: {
      ...process.env,
      PORT: String(PORT),
      KOTAMITRA_DB_BACKEND: 'sqlite',
      KOTAMITRA_DB_PATH: tempDb,
      KOTAMITRA_ADMIN_EMAIL: 'b4-admin@example.test',
      KOTAMITRA_ADMIN_PASSWORD: 'b4-admin-password',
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
    const phone = '9555555555';
    let catalogItemId = '';
    let variantId = '';
    await test('Owner logs in and creates business', async () => {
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
          name: 'Kota Mega Warehouse & Logistics',
          category: 'Shopping & Retail',
          ownerName: 'Suresh Kumar',
          phone,
          state: 'Rajasthan',
          city: 'Kota',
          area: 'Talwandi',
          address: 'Plot 42, Industrial Area Kota'
        })
      });
      const bizData = await bizRes.json();
      assert(bizRes.status === 201, `Business creation failed: ${JSON.stringify(bizData)}`);
      global.businessId = bizData.business.id;
    });

    const auth = { Authorization: `Bearer ${token}` };
    await test('Owner seeds a catalog item with a valid variant', async () => {
      const res = await fetch(`${BASE}/api/owner/catalog`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...auth },
        body: JSON.stringify({
          businessId: global.businessId,
          name: 'Industrial Storage Crate',
          category: 'Storage',
          price: 250,
          trackStock: true,
          stockQuantity: 0,
          variants: [{ name: 'Large', sku: 'CRATE-LARGE-B4', price: 300, stockQuantity: 0 }]
        })
      });
      const data = await res.json();
      assert(res.status === 201, `Catalog item creation failed: ${JSON.stringify(data)}`);
      catalogItemId = data.item.id;
      variantId = data.item.variants[0].id;
      assert(catalogItemId && variantId, 'Catalog item or variant ID missing');
    });
    let warehouseId = '';
    let warehouse2Id = '';
    let transferId = '';
    await test('Owner creates warehouse and storage location', async () => {
      const res = await fetch(`${BASE}/api/owner/businesses/${global.businessId}/warehouses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...auth },
        body: JSON.stringify({
          name: 'Central Warehouse Kota',
          code: 'WH-KOTA-01',
          address: 'RIICO Industrial Area',
          isDefault: true
        })
      });
      const data = await res.json();
      assert(res.status === 201, `Warehouse creation failed: ${JSON.stringify(data)}`);
      warehouseId = data.warehouse.id;

      const locRes = await fetch(`${BASE}/api/owner/warehouses/${warehouseId}/locations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...auth },
        body: JSON.stringify({
          name: 'Aisle 1 Rack A Shelf 2',
          zone: 'Zone A',
          aisle: '1',
          rack: 'A',
          shelf: '2'
        })
      });
      const locData = await locRes.json();
      assert(locRes.status === 201, `Location creation failed: ${JSON.stringify(locData)}`);
    });

    await test('Owner records inventory movement and checks balance', async () => {
      const res = await fetch(`${BASE}/api/owner/businesses/${global.businessId}/inventory/movements`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...auth },
        body: JSON.stringify({
          warehouseId,
          itemId: catalogItemId,
          variantId,
          movementType: 'PURCHASE',
          quantity: 250,
          unitCost: 100,
          notes: 'Initial stock purchase'
        })
      });
      const data = await res.json();
      assert(res.status === 201, `Movement recording failed: ${JSON.stringify(data)}`);
      assert(data.balance.onHand === 250, `Expected onHand 250, got ${data.balance.onHand}`);
    });

    await test('Concurrent inbound movements are atomic and preserve both ledger entries', async () => {
      const requests = [1, 2].map(index => fetch(`${BASE}/api/owner/businesses/${global.businessId}/inventory/movements`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...auth },
        body: JSON.stringify({ warehouseId, itemId: catalogItemId, variantId, movementType: 'PURCHASE', quantity: 10, unitCost: 100, referenceId: `concurrent-${index}` })
      }));
      const responses = await Promise.all(requests);
      const payloads = await Promise.all(responses.map(response => response.json()));
      assert(responses.every(response => response.status === 201), `Concurrent requests failed: ${JSON.stringify(payloads)}`);
      const inventory = await (await fetch(`${BASE}/api/owner/businesses/${global.businessId}/inventory`, { headers: auth })).json();
      const balance = inventory.balances.find(item => item.itemId === catalogItemId && item.variantId === variantId && item.warehouseId === warehouseId);
      assert(balance && balance.onHand === 270, `Lost update detected: ${balance?.onHand}`);
    });

    await test('Concurrent outbound movements cannot oversell', async () => {
      const requests = [1, 2].map(index => fetch(`${BASE}/api/owner/businesses/${global.businessId}/inventory/movements`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...auth },
        body: JSON.stringify({ warehouseId, itemId: catalogItemId, variantId, movementType: 'SALE', quantity: 150, referenceId: `oversell-${index}` })
      }));
      const responses = await Promise.all(requests);
      const payloads = await Promise.all(responses.map(response => response.json()));
      assert(responses.filter(response => response.status === 201).length === 1, `Oversell was not prevented: ${JSON.stringify(payloads)}`);
    });

    await test('Idempotency key prevents duplicate inventory movements and stock transfers', async () => {
      const key = `idem-${Date.now()}`;
      const payload = {
        warehouseId,
        itemId: catalogItemId,
        variantId,
        movementType: 'PURCHASE',
        quantity: 10,
        unitCost: 100
      };
      const res1 = await fetch(`${BASE}/api/owner/businesses/${global.businessId}/inventory/movements`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key, ...auth },
        body: JSON.stringify(payload)
      });
      const data1 = await res1.json();
      assert(res1.status === 201, `First movement failed: ${JSON.stringify(data1)}`);

      const res2 = await fetch(`${BASE}/api/owner/businesses/${global.businessId}/inventory/movements`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key, ...auth },
        body: JSON.stringify(payload)
      });
      const data2 = await res2.json();
      assert(res2.status === 201, `Second idempotent movement failed: ${JSON.stringify(data2)}`);
      assert(data1.movement.id === data2.movement.id, 'Idempotency did not return the exact same movement ID');

      // Test transfer idempotency
      const transferKey = `idem-trf-${Date.now()}`;
      const wh2Res = await fetch(`${BASE}/api/owner/businesses/${global.businessId}/warehouses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...auth },
        body: JSON.stringify({ name: 'Idempotency Hub', code: 'WH-IDEM' })
      });
      const wh2 = await wh2Res.json();
      const transferPayload = {
        sourceWarehouseId: warehouseId,
        destinationWarehouseId: wh2.warehouse.id,
        items: [{ itemId: catalogItemId, variantId, quantity: 10 }]
      };
      const t1 = await fetch(`${BASE}/api/owner/businesses/${global.businessId}/transfers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': transferKey, ...auth },
        body: JSON.stringify(transferPayload)
      });
      const t1Data = await t1.json();
      assert(t1.status === 201, `First transfer failed: ${JSON.stringify(t1Data)}`);

      const t2 = await fetch(`${BASE}/api/owner/businesses/${global.businessId}/transfers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': transferKey, ...auth },
        body: JSON.stringify(transferPayload)
      });
      const t2Data = await t2.json();
      assert(t2.status === 201, `Second idempotent transfer failed: ${JSON.stringify(t2Data)}`);
      assert(t1Data.transfer.id === t2Data.transfer.id, 'Idempotency did not return the exact same transfer ID');
    });
    await test('Owner creates secondary warehouse and records a stock transfer', async () => {
      const wh2Res = await fetch(`${BASE}/api/owner/businesses/${global.businessId}/warehouses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...auth },
        body: JSON.stringify({
          name: 'Talwandi Retail Hub',
          code: 'WH-TAL-02',
          address: 'Talwandi Circle Kota'
        })
      });
      const wh2Data = await wh2Res.json();
      warehouse2Id = wh2Data.warehouse.id;

      const transferRes = await fetch(`${BASE}/api/owner/businesses/${global.businessId}/transfers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...auth },
        body: JSON.stringify({
          sourceWarehouseId: warehouseId,
          destinationWarehouseId: warehouse2Id,
          items: [{ itemId: catalogItemId, variantId, quantity: 50 }]
        })
      });
      const transferData = await transferRes.json();
      assert(transferRes.status === 201, `Stock transfer failed: ${JSON.stringify(transferData)}`);
      transferId = transferData.transfer.id;
    });

    await test('Owner receives dispatched stock transfer at destination warehouse', async () => {
      const res = await fetch(`${BASE}/api/owner/businesses/${global.businessId}/transfers/${transferId}/receive`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...auth },
        body: JSON.stringify({
          items: [{ itemId: catalogItemId, variantId, quantityReceived: 50, quantityDamaged: 0 }],
          notes: 'Received fully in good condition'
        })
      });
      const data = await res.json();
      assert(res.status === 200, `Transfer receiving failed: ${JSON.stringify(data)}`);
      assert(data.transfer.status === 'received', `Expected status 'received', got ${data.transfer.status}`);
    });

    await test('Owner performs partial receive with damaged reporting', async () => {
      const transferRes = await fetch(`${BASE}/api/owner/businesses/${global.businessId}/transfers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...auth },
        body: JSON.stringify({
          sourceWarehouseId: warehouseId,
          destinationWarehouseId: warehouse2Id,
          items: [{ itemId: catalogItemId, variantId, quantity: 50 }]
        })
      });
      const transferData = await transferRes.json();
      const ptId = transferData.transfer.id;

      const res = await fetch(`${BASE}/api/owner/businesses/${global.businessId}/transfers/${ptId}/receive`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...auth },
        body: JSON.stringify({
          items: [{ itemId: catalogItemId, variantId, quantityReceived: 30, quantityDamaged: 5 }],
          notes: 'Received partially, 5 damaged items reported'
        })
      });
      const data = await res.json();
      assert(res.status === 200, `Partial receive failed: ${JSON.stringify(data)}`);
      assert(data.transfer.status === 'partial', `Expected status 'partial', got ${data.transfer.status}`);
    });

    await test('Inventory state survives a fresh authenticated read', async () => {
      const res = await fetch(`${BASE}/api/owner/businesses/${global.businessId}/inventory`, { headers: auth });
      const data = await res.json();
      assert(res.status === 200, `Inventory read failed: ${JSON.stringify(data)}`);
      const balance = data.balances.find(item => item.itemId === catalogItemId && item.variantId === variantId && item.warehouseId === warehouse2Id);
      assert(balance && balance.onHand === 80, `Persisted inventory balance was not restored: ${balance?.onHand}`);
    });

    await test('Cross-owner inventory modification is forbidden (403 IDOR check)', async () => {
      // Register second owner
      const phone2 = '9666666666';
      await fetch(`${BASE}/api/auth/request-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: phone2 })
      });
      const res2 = await fetch(`${BASE}/api/auth/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: phone2, otp: '123456' })
      });
      const data2 = await res2.json();
      const token2 = data2.accessToken;
      const auth2 = { Authorization: `Bearer ${token2}` };

      // Register a business for owner 2 so they have owner role
      await fetch(`${BASE}/api/businesses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...auth2 },
        body: JSON.stringify({
          name: 'Owner Two Business',
          category: 'Shopping & Retail',
          ownerName: 'Owner Two',
          phone: phone2,
          state: 'Rajasthan',
          city: 'Kota',
          area: 'Talwandi',
          address: 'Main Road'
        })
      });

      const res = await fetch(`${BASE}/api/owner/businesses/${global.businessId}/inventory/movements`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...auth2 },
        body: JSON.stringify({
          warehouseId: 'wh_fake',
          itemId: catalogItemId,
          variantId,
          movementType: 'ADJUSTMENT',
          quantity: 10
        })
      });
      assert(res.status === 403, 'Unauthorized inventory movement should return 403');
    });

    await test('Inventory movement is idempotent', async () => {
      const idempotencyKey = crypto.randomUUID();
      const movementBody = {
        warehouseId,
        itemId: catalogItemId,
        variantId,
        movementType: 'PURCHASE',
        quantity: 10,
        unitCost: 50
      };
      const headers = { 'Content-Type': 'application/json', ...auth, 'Idempotency-Key': idempotencyKey };

      const res1 = await fetch(`${BASE}/api/owner/businesses/${global.businessId}/inventory/movements`, {
        method: 'POST',
        headers,
        body: JSON.stringify(movementBody)
      });
      assert(res1.status === 201, 'First movement failed');

      const res2 = await fetch(`${BASE}/api/owner/businesses/${global.businessId}/inventory/movements`, {
        method: 'POST',
        headers,
        body: JSON.stringify(movementBody)
      });
      assert(res2.status === 201, 'Second movement failed');

      const data1 = await res1.json();
      const data2 = await res2.json();
      assert(data2.movement.id === data1.movement.id, 'Idempotency key did not return original movement');
    });

    await test('Stock transfer is idempotent', async () => {
      const idempotencyKey = crypto.randomUUID();
      const transferBody = {
        sourceWarehouseId: warehouseId,
        destinationWarehouseId: warehouse2Id,
        items: [{ itemId: catalogItemId, variantId, quantity: 10 }]
      };
      const headers = { 'Content-Type': 'application/json', ...auth, 'Idempotency-Key': idempotencyKey };

      const res1 = await fetch(`${BASE}/api/owner/businesses/${global.businessId}/transfers`, {
        method: 'POST',
        headers,
        body: JSON.stringify(transferBody)
      });
      assert(res1.status === 201, 'First transfer failed');

      const res2 = await fetch(`${BASE}/api/owner/businesses/${global.businessId}/transfers`, {
        method: 'POST',
        headers,
        body: JSON.stringify(transferBody)
      });
      assert(res2.status === 201, 'Second transfer failed');

      const data1 = await res1.json();
      const data2 = await res2.json();
      assert(data2.transfer.id === data1.transfer.id, 'Idempotency key did not return original transfer');
    });


    console.log(`\nB4 Advanced Inventory & Warehouse Management Tests Summary: passed: ${passed}, failed: ${failed}`);
    if (failed > 0) process.exit(1);
  } catch (err) {
    console.error('B4 test suite error:', err);
    process.exit(1);
  } finally {
    server.kill();
  }
}

run();
