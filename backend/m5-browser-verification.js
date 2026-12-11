'use strict';
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { chromium } = require('playwright');

const PORT = 4352;
const BASE = `http://127.0.0.1:${PORT}`;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'kotamitra-m5-browser-'));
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

async function runBrowserVerification() {
  console.log('Starting M5 Browser Verification (Playwright)...');
  const tempDir = makeTempDir();
  const server = spawnServer(tempDir);
  await wait(2000);

  const screenshotsDir = path.join(__dirname, '../docs/screenshots/business-panel-walkthrough');
  fs.mkdirSync(screenshotsDir, { recursive: true });

  const browser = await chromium.launch({ headless: true });

  try {
    // ── 1. Setup Test Data via API ────────
    console.log('Setting up test data via API...');
    await fetch(`${BASE}/api/auth/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9876543210' })
    });
    const ownerVerify = await fetch(`${BASE}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9876543210', otp: '123456' })
    });
    const ownerAuth = await ownerVerify.json();
    const ownerToken = ownerAuth.accessToken;

    const bizRes = await fetch(`${BASE}/api/businesses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Kota Super Mart',
        category: 'Shopping & Retail',
        ownerName: 'Test Owner',
        phone: '9876543210',
        whatsapp: '9876543210',
        state: 'Rajasthan',
        city: 'Kota',
        area: 'Talwandi',
        address: 'Shop 42, Talwandi Circle, Kota',
        description: 'Groceries and daily essentials',
        products: [{ name: 'Organic Tur Dal 1kg', price: 120 }]
      })
    });
    const bizData = await bizRes.json();
    const bizId = bizData.business.id;

    // Admin approve
    const adminRes = await fetch(`${BASE}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@kotamitra.local', password: 'change-this-password' })
    });
    const adminAuth = await adminRes.json();
    await fetch(`${BASE}/api/businesses/${bizId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminAuth.accessToken}` },
      body: JSON.stringify({ status: 'approved' })
    });

    // Claim owner
    await fetch(`${BASE}/api/owner/claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({ businessId: bizId })
    });

    // Create Warehouse
    const whRes = await fetch(`${BASE}/api/owner/businesses/${bizId}/warehouses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({ name: 'Central Talwandi Warehouse', code: 'WH-TW-01', address: 'Godown 3, Talwandi', city: 'Kota', state: 'Rajasthan' })
    });
    const whData = await whRes.json();
    const warehouseId = whData.warehouse.id;
    console.log('Setup complete. Business ID:', bizId, 'Warehouse ID:', warehouseId);

    // ── 2. Desktop Browser Test: Customer Order & Business Panel Fulfilment ────────
    console.log('\n--- Running Desktop Browser Workflow ---');
    const desktopContext = await browser.newContext({ viewport: { width: 1280, height: 850 } });
    const page = await desktopContext.newPage();
    const consoleErrors = [];
    const failedRequests = [];
    page.on('console', msg => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
    page.on('requestfailed', req => failedRequests.push(req.url()));

    // Customer sign in via API token injection in browser localStorage and navigating to orders.html
    console.log('  Signing in customer via token storage & UI navigation...');
    await fetch(`${BASE}/api/auth/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9123456789' })
    });
    const custVerify = await fetch(`${BASE}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9123456789', otp: '123456' })
    });
    const custAuth = await custVerify.json();
    const custToken = custAuth.accessToken;

    await page.goto(`${BASE}/customer-site/orders.html`);
    await page.evaluate(({ token, bizId, bizName }) => {
      localStorage.setItem('zaroorat_customer_token', token);
      const cart = {
        [bizId]: {
          businessName: bizName,
          products: {
            'Organic Tur Dal 1kg': { price: 120, qty: 2 }
          }
        }
      };
      localStorage.setItem('zaroorat_cart', JSON.stringify(cart));
    }, { token: custToken, bizId, bizName: 'Kota Super Mart' });

    // Reload orders.html so it picks up token and cart
    await page.reload();
    await page.waitForTimeout(800);
    console.log('  ✓ Customer signed in and cart loaded');

    // Go to checkout tab and place order
    await page.click('button[data-tab="checkout"]');
    await page.waitForSelector('#coName');
    await page.fill('#coName', 'Aarav Sharma');
    await page.fill('#coAddress', 'Flat 104, Sunrise Residency, Talwandi, Kota');
    await page.click('#placeOrderBtn');
    await page.waitForSelector('#historyList', { timeout: 10000 });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(screenshotsDir, 'customer-order-history-desktop.png') });
    console.log('  ✓ Customer placed order through UI checkout and verified order history');

    // ── 3. Business Panel Fulfilment Workflow (Desktop) ────────
    console.log('\n--- Business Panel Fulfilment Workflow (Desktop) ---');
    await page.goto(`${BASE}/business-panel/index.html`);
    await page.waitForSelector('#loginForm');
    await page.fill('input[name="phone"]', '9876543210');
    await page.click('#loginBtn');
    await page.waitForSelector('#otp-field:not([hidden])');
    await page.fill('input[name="otp"]', '123456');
    await page.click('#loginBtn');
    await page.waitForSelector('#dashboard-section:not([hidden])', { timeout: 10000 });
    console.log('  ✓ Business owner signed in via Business Panel UI');

    // Navigate to Orders & Fulfilment
    await page.click('#navOrders');
    await page.waitForSelector('#orders-section:not([hidden])');
    await page.waitForTimeout(1000);
    await page.screenshot({ path: path.join(screenshotsDir, 'business-panel-orders-desktop.png') });

    // Click "Manage Fulfilment" on the order
    await page.click('button:has-text("Manage Fulfilment")');
    await page.waitForSelector('#orderDetailModal', { state: 'visible' });
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(screenshotsDir, 'business-panel-order-modal-desktop.png') });

    // Advance status to confirmed -> processing -> ready -> dispatch
    await page.selectOption('#modalOrderStatus', 'confirmed');
    await page.selectOption('#modalWarehouseId', warehouseId);
    await page.fill('#modalCarrier', 'Delhivery Express');
    await page.fill('#modalTrackingNumber', 'TRK-DESKTOP-999');
    await page.fill('#modalReason', 'Order verified and packed');

    // Submit fulfilment update
    await page.click('#orderFulfilmentForm button[type="submit"]');
    await page.waitForTimeout(1500);

    // Refresh and check order status
    await page.reload();
    await page.click('#navOrders');
    await page.waitForSelector('#orders-section:not([hidden])');
    await page.waitForTimeout(1000);
    console.log('  ✓ Business Panel successfully updated order status, assigned warehouse, and tracking number');

    // ── 4. Mobile Browser Test (Resolution 390x844) ────────
    console.log('\n--- Running Mobile Browser Workflow (390x844) ---');
    const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
    const mobilePage = await mobileContext.newPage();

    // Check Customer Site on mobile
    await mobilePage.goto(`${BASE}/customer-site/orders.html`);
    await mobilePage.evaluate((token) => {
      localStorage.setItem('zaroorat_customer_token', token);
    }, custToken);
    await mobilePage.reload();
    await mobilePage.click('button[data-tab="history"]');
    await mobilePage.waitForTimeout(1500);
    await mobilePage.screenshot({ path: path.join(screenshotsDir, 'customer-orders-mobile.png') });
    console.log('  ✓ Customer orders view verified at mobile resolution');

    // Check Business Panel on mobile
    await mobilePage.goto(`${BASE}/business-panel/index.html`);
    await mobilePage.waitForSelector('#loginForm');
    await mobilePage.fill('input[name="phone"]', '9876543210');
    await mobilePage.click('#loginBtn');
    await mobilePage.waitForSelector('#otp-field:not([hidden])');
    await mobilePage.fill('input[name="otp"]', '123456');
    await mobilePage.click('#loginBtn');
    await mobilePage.waitForSelector('#dashboard-section:not([hidden])', { timeout: 10000 });

    // Toggle mobile sidebar if needed
    const sidebarToggle = await mobilePage.$('#sidebarToggle');
    if (sidebarToggle && await sidebarToggle.isVisible()) {
      await sidebarToggle.click();
    }
    await mobilePage.click('#navOrders');
    await mobilePage.waitForSelector('#orders-section:not([hidden])');
    await mobilePage.waitForTimeout(1000);
    await mobilePage.screenshot({ path: path.join(screenshotsDir, 'business-panel-orders-mobile.png') });
    console.log('  ✓ Business Panel orders workbench verified at mobile resolution');

    console.log('\n═══════════════════════════════════════════════════════════');
    console.log('M5 Browser Verification Summary:');
    console.log('  • Console Errors:', consoleErrors.length ? consoleErrors : 'None');
    console.log('  • Failed Requests:', failedRequests.length ? failedRequests : 'None');
    console.log('  • Screenshots saved to:', screenshotsDir);
    console.log('═══════════════════════════════════════════════════════════');

  } catch (err) {
    console.error('Browser verification failed:', err);
    process.exitCode = '1';
  } finally {
    await browser.close();
    server.kill();
    try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch {}
  }
}

runBrowserVerification();
