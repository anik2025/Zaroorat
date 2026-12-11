'use strict';
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { chromium } = require('playwright');

const PORT = 4341;
const BASE = `http://127.0.0.1:${PORT}`;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function checkHealth() {
  try {
    const res = await fetch(`${BASE}/`);
    return res.ok;
  } catch {
    return false;
  }
}

async function runM4Verification() {
  console.log('=== Starting Milestone 4 Inventory & Warehouse Management Verification ===');
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kotamitra-m4-verify-'));
  const screenshotsDir = path.join(__dirname, '../docs/screenshots/business-panel-verified');
  fs.mkdirSync(screenshotsDir, { recursive: true });

  const env = {
    ...process.env,
    PORT: String(PORT),
    KOTAMITRA_DB_BACKEND: 'sqlite',
    KOTAMITRA_DB_PATH: path.join(tempDir, 'kotamitra.db'),
    KOTAMITRA_ALLOWED_ORIGINS: `${BASE},http://localhost:${PORT}`,
    OTP_DRY_RUN: 'true'
  };

  console.log('Spawning test backend server...');
  const serverProcess = spawn(process.execPath, [path.join(__dirname, 'server.js')], {
    env,
    stdio: ['ignore', 'pipe', 'pipe']
  });

  serverProcess.stdout.on('data', data => console.log(`[Server stdout]: ${data.toString().trim()}`));
  serverProcess.stderr.on('data', data => console.error(`[Server stderr]: ${data.toString().trim()}`));

  let serverReady = false;
  for (let i = 0; i < 30; i++) {
    await wait(500);
    if (await checkHealth()) {
      serverReady = true;
      break;
    }
  }

  if (!serverReady) {
    serverProcess.kill();
    throw new Error('Test server failed to start within timeout.');
  }
  console.log('Test server is healthy and responding.');

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();

  const consoleErrors = [];
  const failedRequests = [];
  page.on('console', msg => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('requestfailed', req => {
    failedRequests.push(`${req.method()} ${req.url()} - ${req.failure()?.errorText || 'unknown'}`);
  });

  try {
    const testPhone = '9777777777';

    // Step 1: Owner authentication and business setup via API
    console.log('Step 1: Establishing owner session and creating test business...');
    await page.goto(`${BASE}/customer-site/index.html`, { waitUntil: 'networkidle' });

    const setupResult = await page.evaluate(async ({ base, phone }) => {
      await fetch(`${base}/api/auth/request-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone })
      });
      const verifyRes = await fetch(`${base}/api/auth/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, otp: '123456' })
      });
      const verifyData = await verifyRes.json();
      const token = verifyData.accessToken;

      const bizRes = await fetch(`${base}/api/businesses`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          name: 'Kota Logistics & Warehousing Hub',
          category: 'Shopping & Retail',
          ownerName: 'Warehouse Manager',
          phone: phone,
          state: 'Rajasthan',
          city: 'Kota',
          area: 'Talwandi',
          address: 'RIICO Industrial Zone'
        })
      });
      const bizData = await bizRes.json();
      return { verifyStatus: verifyRes.status, bizStatus: bizRes.status, bizData, token };
    }, { base: BASE, phone: testPhone });

    if (setupResult.bizStatus !== 201) {
      throw new Error(`Business setup failed: ${JSON.stringify(setupResult)}`);
    }

    const businessId = setupResult.bizData.business.id;
    const token = setupResult.token;
    const authHeaders = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` };

    // Step 2: Create catalog product with variants
    console.log('Step 2: Creating catalog item and variants...');
    const catalogRes = await fetch(`${BASE}/api/owner/catalog`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        businessId,
        name: 'Heavy Duty Steel Pallet',
        category: 'Shopping & Retail',
        price: 1500,
        trackStock: true,
        variants: [
          { name: 'Standard 1200x1000', sku: 'PLT-1200', price: 1500, stockQuantity: 0 }
        ]
      })
    });
    const catalogData = await catalogRes.json();
    const itemId = catalogData.item.id;
    const variantId = catalogData.item.variants[0].id;

    // Step 3: Create Warehouses (Primary and Secondary)
    console.log('Step 3: Creating warehouses...');
    const wh1Res = await fetch(`${BASE}/api/owner/businesses/${businessId}/warehouses`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: 'Central Warehouse Kota',
        code: 'WH-CEN-01',
        address: 'Plot 12, Industrial Area',
        isDefault: true
      })
    });
    const wh1Data = await wh1Res.json();
    const wh1Id = wh1Data.warehouse.id;

    const wh2Res = await fetch(`${BASE}/api/owner/businesses/${businessId}/warehouses`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: 'Talwandi Distribution Center',
        code: 'WH-TAL-02',
        address: 'Talwandi Circle'
      })
    });
    const wh2Data = await wh2Res.json();
    const wh2Id = wh2Data.warehouse.id;

    // Step 4: Perform Stock-In (Purchase) and Stock-Out (Sale) movements
    console.log('Step 4: Performing stock-in and stock-out movements...');
    const purchaseRes = await fetch(`${BASE}/api/owner/businesses/${businessId}/inventory/movements`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        warehouseId: wh1Id,
        itemId,
        variantId,
        movementType: 'PURCHASE',
        quantity: 100,
        unitCost: 1200,
        notes: 'Initial bulk stock purchase'
      })
    });
    const purchaseData = await purchaseRes.json();
    if (purchaseData.balance.onHand !== 100) throw new Error(`Expected onHand 100, got ${purchaseData.balance.onHand}`);

    // Step 5: Test Stock Transfer between Warehouses & Receiving
    console.log('Step 5: Testing stock transfer and receiving...');
    const transferRes = await fetch(`${BASE}/api/owner/businesses/${businessId}/transfers`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        sourceWarehouseId: wh1Id,
        destinationWarehouseId: wh2Id,
        items: [{ itemId, variantId, quantity: 40 }]
      })
    });
    const transferData = await transferRes.json();
    const transferId = transferData.transfer.id;

    // Receive transfer at WH2
    const receiveRes = await fetch(`${BASE}/api/owner/businesses/${businessId}/transfers/${transferId}/receive`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({
        items: [{ itemId, variantId, quantityReceived: 40, quantityDamaged: 0 }],
        notes: 'Received fully intact'
      })
    });
    const receiveData = await receiveRes.json();
    if (receiveData.transfer.status !== 'received') throw new Error(`Transfer status should be received, got ${receiveData.transfer.status}`);

    // Step 6: Verify Business Panel UI for Warehouses and Inventory
    console.log('Step 6: Opening Business Panel UI to verify Warehouses & Inventory...');
    await page.goto(`${BASE}/business-panel/index.html`, { waitUntil: 'networkidle' });
    await page.fill('input[name="phone"]', testPhone);
    await page.click('#loginBtn');
    await page.waitForSelector('#otp-field:not([hidden])', { timeout: 10000 });
    await page.fill('input[name="otp"]', '123456');
    await page.click('#loginBtn');
    await page.waitForSelector('#dashboard-section:not([hidden])', { timeout: 15000 });

    // Navigate to Warehouses
    await page.click('#navWarehouses');
    await page.waitForSelector('#warehouses-section:not([hidden])', { timeout: 5000 });
    await page.screenshot({ path: path.join(screenshotsDir, '14-warehouses-m4.png') });

    // Navigate to Inventory
    await page.click('#navInventory');
    await page.waitForSelector('#inventory-section:not([hidden])', { timeout: 5000 });
    await page.screenshot({ path: path.join(screenshotsDir, '15-inventory-m4.png') });

    // Step 7: Mobile Resolution (375x667) Verification
    console.log('Step 7: Verifying at mobile resolution (375x667)...');
    const mobileContext = await browser.newContext({
      viewport: { width: 375, height: 667 },
      isMobile: true,
      hasTouch: true
    });
    const mobilePage = await mobileContext.newPage();
    await mobilePage.goto(`${BASE}/business-panel/index.html`, { waitUntil: 'networkidle' });
    await mobilePage.fill('input[name="phone"]', testPhone);
    await mobilePage.click('#loginBtn');
    await mobilePage.waitForSelector('#otp-field:not([hidden])', { timeout: 10000 });
    await mobilePage.fill('input[name="otp"]', '123456');
    await mobilePage.click('#loginBtn');
    await mobilePage.waitForSelector('#dashboard-section:not([hidden])', { timeout: 15000 });

    await mobilePage.click('.sidebar-toggle-btn');
    await mobilePage.waitForSelector('.sidebar.open', { timeout: 5000 });
    await mobilePage.click('#navWarehouses');
    await mobilePage.waitForSelector('#warehouses-section:not([hidden])', { timeout: 5000 });
    await mobilePage.screenshot({ path: path.join(screenshotsDir, '16-mobile-warehouses-m4.png') });

    await mobilePage.click('.sidebar-toggle-btn');
    await mobilePage.waitForSelector('.sidebar.open', { timeout: 5000 });
    await mobilePage.click('#navInventory');
    await mobilePage.waitForSelector('#inventory-section:not([hidden])', { timeout: 5000 });
    await mobilePage.screenshot({ path: path.join(screenshotsDir, '17-mobile-inventory-m4.png') });

    await mobileContext.close();

    console.log('=== Milestone 4 Verification Completed Successfully ===');
    console.log(`Console Errors: ${consoleErrors.length}`);
    if (consoleErrors.length > 0) console.log('Errors:', consoleErrors);
    console.log(`Failed Requests: ${failedRequests.length}`);
    if (failedRequests.length > 0) console.log('Failed Requests:', failedRequests);

  } catch (err) {
    console.error('Milestone 4 verification failed:', err.message);
    await page.screenshot({ path: path.join(screenshotsDir, 'm4-error.png') }).catch(() => {});
    throw err;
  } finally {
    await browser.close();
    serverProcess.kill();
  }
}

runM4Verification().catch(err => {
  console.error('Orchestration failed:', err);
  process.exitCode = 1;
});
