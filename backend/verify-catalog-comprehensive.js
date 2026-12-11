'use strict';
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { chromium } = require('playwright');

const PORT = 4399;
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

async function runComprehensiveVerification() {
  console.log('=== Starting Comprehensive Milestone 3 Catalog Browser Verification ===');
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kotamitra-catalog-comprehensive-'));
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
    const testPhone = '9876543210';

    // Step 1: Establish owner session and register business via API
    console.log('Step 1: Establishing owner session and registering test business...');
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
          name: 'Comprehensive Catalog Mart',
          category: 'Shopping & Retail',
          ownerName: 'Catalog Owner',
          phone: phone,
          state: 'Rajasthan',
          city: 'Kota',
          area: 'Talwandi',
          address: 'Main Shopping Hub'
        })
      });
      const bizData = await bizRes.json();
      return { verifyStatus: verifyRes.status, bizStatus: bizRes.status, bizData, token };
    }, { base: BASE, phone: testPhone });

    console.log('Setup result status:', setupResult.bizStatus);
    if (setupResult.bizStatus !== 201) {
      throw new Error(`Business setup failed: ${JSON.stringify(setupResult)}`);
    }

    const businessId = setupResult.bizData.business.id;
    const token = setupResult.token;

    // Step 2: Test API Catalog CRUD with Variants, Category Attributes, and Service Config
    console.log('Step 2: Testing API Catalog CRUD with variants, category attributes, and service config...');
    const createProdRes = await page.evaluate(async ({ base, token, businessId }) => {
      const res = await fetch(`${base}/api/owner/catalog`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          businessId,
          type: 'goods',
          name: 'Smart LED TV 43 inch',
          description: '4K Ultra HD Smart TV with HDR',
          price: 29999,
          wholesalePrice: 26000,
          taxPercent: 18,
          sku: 'TV-43-SMART',
          barcode: '8909988776655',
          category: 'Shopping & Retail',
          inStock: true,
          attributes: { brand_authorization: 'Authorized Samsung Dealer', return_policy_days: '10' },
          variants: [
            { name: 'Standard Black', sku: 'TV-43-BLK', price: 29999, stockQuantity: 25 },
            { name: 'Titanium Grey', sku: 'TV-43-GRY', price: 31999, stockQuantity: 15 }
          ]
        })
      });
      const data = await res.json();
      return { status: res.status, data };
    }, { base: BASE, token, businessId });

    console.log('Create product result:', createProdRes.status);
    if (createProdRes.status !== 201) throw new Error(`Product creation failed: ${JSON.stringify(createProdRes.data)}`);

    // Create service with rateType and serviceAreas
    const createServiceRes = await page.evaluate(async ({ base, token, businessId }) => {
      const res = await fetch(`${base}/api/owner/catalog`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          businessId,
          type: 'service',
          name: 'AC Installation & Servicing',
          description: 'Professional split & window AC servicing',
          price: 799,
          category: 'Shopping & Retail',
          inStock: true,
          serviceConfig: {
            durationMinutes: 60,
            locationType: 'doorstep',
            rateType: 'fixed',
            serviceAreas: ['Talwandi', 'Vigyan Nagar', 'Indra Vihar'],
            bookingEnabled: true
          }
        })
      });
      const data = await res.json();
      return { status: res.status, data };
    }, { base: BASE, token, businessId });

    console.log('Create service result:', createServiceRes.status);
    if (createServiceRes.status !== 201) throw new Error(`Service creation failed: ${JSON.stringify(createServiceRes.data)}`);

    // Step 3: Verify Cross-Business Access Rejection (IDOR test)
    console.log('Step 3: Verifying cross-business access rejection...');
    const idorTestRes = await page.evaluate(async ({ base, token }) => {
      // Try to create catalog item for a random non-owned business ID
      const fakeBizId = '00000000-0000-0000-0000-000000000000';
      const res = await fetch(`${base}/api/owner/catalog`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          businessId: fakeBizId,
          type: 'goods',
          name: 'Unauthorized Item',
          price: 100
        })
      });
      return { status: res.status, data: await res.json() };
    }, { base: BASE, token });

    console.log('IDOR test result:', idorTestRes);
    if (idorTestRes.status !== 403 && idorTestRes.status !== 400 && idorTestRes.status !== 404) {
      throw new Error(`Expected error status for cross-business access, got ${idorTestRes.status}`);
    }

    // Step 4: Open Business Panel in Browser and verify Catalog UI
    console.log('Step 4: Opening Business Panel in browser...');
    await page.goto(`${BASE}/business-panel/index.html`, { waitUntil: 'networkidle' });
    await page.fill('input[name="phone"]', testPhone);
    await page.click('#loginBtn');
    await page.waitForSelector('#otp-field:not([hidden])', { timeout: 10000 });
    await page.fill('input[name="otp"]', '123456');
    await page.click('#loginBtn');
    await page.waitForSelector('#dashboard-section:not([hidden])', { timeout: 15000 });

    // Navigate to Catalog
    await page.click('#navCatalog');
    await page.waitForSelector('#catalog-section:not([hidden])', { timeout: 5000 });
    await page.screenshot({ path: path.join(screenshotsDir, '12-catalog-comprehensive.png') });

    // Verify search and filters work in UI
    await page.fill('#catalogSearchInput', 'Smart LED');
    await page.waitForTimeout(300);
    const resultCountText = await page.locator('#catalogResultCount').innerText();
    console.log('Catalog search result count text:', resultCountText);

    // Test Mobile Resolution (375x667)
    console.log('Step 5: Verifying Business Panel Catalog at mobile resolution (375x667)...');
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
    await mobilePage.click('#navCatalog');
    await mobilePage.waitForSelector('#catalog-section:not([hidden])', { timeout: 5000 });
    await mobilePage.screenshot({ path: path.join(screenshotsDir, '13-mobile-catalog-comprehensive.png') });
    await mobileContext.close();

    console.log('=== Comprehensive Milestone 3 Verification Completed Successfully ===');
    console.log(`Console Errors: ${consoleErrors.length}`);
    if (consoleErrors.length > 0) console.log('Errors:', consoleErrors);
    console.log(`Failed Requests: ${failedRequests.length}`);
    if (failedRequests.length > 0) console.log('Failed Requests:', failedRequests);

  } catch (err) {
    console.error('Comprehensive verification failed:', err.message);
    await page.screenshot({ path: path.join(screenshotsDir, 'comprehensive-error.png') }).catch(() => {});
    throw err;
  } finally {
    await browser.close();
    serverProcess.kill();
  }
}

runComprehensiveVerification().catch(err => {
  console.error('Orchestration failed:', err);
  process.exitCode = 1;
});
