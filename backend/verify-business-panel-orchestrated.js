const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { chromium } = require('playwright');

const PORT = 4299;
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

async function runOrchestratedVerification() {
  console.log('=== Starting Orchestrated Real Browser Verification (Legitimate Owner Flow) ===');
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kotamitra-browser-verified-'));
  const screenshotsDir = path.join(__dirname, '../docs/screenshots/business-panel-verified');
  fs.mkdirSync(screenshotsDir, { recursive: true });

  const env = {
    ...process.env,
    PORT: String(PORT),
    KOTAMITRA_DB_BACKEND: 'sqlite',
    KOTAMITRA_DB_PATH: path.join(tempDir, 'kotamitra.db'),
    KOTAMITRA_DATA_FILE: path.join(tempDir, 'businesses.json'),
    KOTAMITRA_SESSIONS_FILE: path.join(tempDir, 'sessions.json'),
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
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('requestfailed', req => {
    failedRequests.push(`${req.method()} ${req.url()} - ${req.failure()?.errorText || 'unknown'}`);
  });

  try {
    const testPhone = '9898989898';

    // Step 1: Navigate to customer site first to establish origin and session
    console.log('Step 1: Establishing owner session and registering business via API...');
    await page.goto(`${BASE}/customer-site/index.html`, { waitUntil: 'networkidle' });

    const setupResult = await page.evaluate(async ({ base, phone }) => {
      // Request OTP
      await fetch(`${base}/api/auth/request-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Origin': base, 'Referer': `${base}/customer-site/index.html` },
        body: JSON.stringify({ phone })
      });
      // Verify OTP
      const verifyRes = await fetch(`${base}/api/auth/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Origin': base, 'Referer': `${base}/customer-site/index.html` },
        body: JSON.stringify({ phone, otp: '123456' })
      });
      const verifyData = await verifyRes.json();
      const token = verifyData.accessToken;

      // Register business with Authorization header (owner auth) and proper Origin/Referer
      const bizRes = await fetch(`${base}/api/businesses`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'Origin': base,
          'Referer': `${base}/customer-site/index.html`
        },
        body: JSON.stringify({
          name: 'Verified Test Enterprises',
          category: 'Shopping & Retail',
          ownerName: 'Test Owner',
          phone: phone,
          state: 'Rajasthan',
          city: 'Kota',
          area: 'Talwandi',
          address: 'Commercial Complex 1st Floor'
        })
      });
      const bizData = await bizRes.json();
      return { verifyStatus: verifyRes.status, bizStatus: bizRes.status, bizData };
    }, { base: BASE, phone: testPhone });

    console.log('Setup result:', setupResult);
    if (setupResult.bizStatus !== 201) {
      throw new Error(`Business setup failed: ${JSON.stringify(setupResult)}`);
    }

    // Step 2: Open Business Panel
    console.log('Step 2: Opening Business Panel...');
    await page.goto(`${BASE}/business-panel/index.html`, { waitUntil: 'networkidle' });
    await page.screenshot({ path: path.join(screenshotsDir, '01-business-panel-login.png') });

    const loginVisible = await page.isVisible('#login-section:not([hidden])');
    if (!loginVisible) throw new Error('Business Panel login section is not visible');

    // Step 3: Sign in with test owner phone
    console.log('Step 3: Entering phone and requesting OTP in UI...');
    await page.fill('input[name="phone"]', testPhone);
    await page.click('#loginBtn');

    await page.waitForSelector('#otp-field:not([hidden])', { timeout: 10000 });
    await page.screenshot({ path: path.join(screenshotsDir, '02-business-panel-otp.png') });

    const otpVal = await page.inputValue('input[name="otp"]');
    if (!otpVal) {
      await page.fill('input[name="otp"]', '123456');
    }
    console.log('Submitting OTP verification...');
    await page.click('#loginBtn');

    // Step 4: Confirm dashboard visibility and owner role
    console.log('Step 4: Waiting for dashboard section to become visible...');
    await page.waitForSelector('#dashboard-section:not([hidden])', { timeout: 15000 });
    await page.screenshot({ path: path.join(screenshotsDir, '03-business-panel-dashboard.png') });

    const ownerRole = await page.evaluate(() => localStorage.getItem('zaroorat_owner_role'));
    console.log('Owner role in localStorage:', ownerRole);
    if (ownerRole !== 'owner') {
      throw new Error(`Expected owner role in localStorage, got: ${ownerRole}`);
    }

    const dashboardText = await page.locator('#dashboard-content').innerText();
    console.log('Dashboard content snippet:', dashboardText.slice(0, 200));

    // Step 5: Verify dashboard navigation (Catalog, Add Business, Billing)
    console.log('Step 5: Verifying navigation sections (Catalog, Add Business, Billing)...');

    await page.click('#navCatalog');
    await page.waitForSelector('#catalog-section:not([hidden])', { timeout: 5000 });
    await page.screenshot({ path: path.join(screenshotsDir, '04-catalog.png') });

    await page.click('#navRegister');
    await page.waitForSelector('#register-section:not([hidden])', { timeout: 5000 });
    await page.screenshot({ path: path.join(screenshotsDir, '05-add-business.png') });

    await page.click('#navBilling');
    await page.waitForSelector('#billing-section:not([hidden])', { timeout: 5000 });
    await page.screenshot({ path: path.join(screenshotsDir, '06-billing.png') });

    await page.click('#navDashboard');
    await page.waitForSelector('#dashboard-section:not([hidden])', { timeout: 5000 });

    // Step 6: Verify session persistence on reload
    console.log('Step 6: Verifying session persistence across page reload...');
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('#dashboard-section:not([hidden])', { timeout: 5000 });
    console.log('Session successfully persisted after reload.');

    // Step 7: Verify Logout
    console.log('Step 7: Verifying logout...');
    await page.click('#logoutBtn');
    await page.waitForSelector('#login-section:not([hidden])', { timeout: 5000 });
    await page.screenshot({ path: path.join(screenshotsDir, '07-logged-out.png') });
    console.log('Successfully logged out back to login screen.');

    // Step 8: Verify Mobile Resolution (375x667)
    console.log('Step 8: Verifying Business Panel at mobile resolution (375x667)...');
    const mobileContext = await browser.newContext({
      viewport: { width: 375, height: 667 },
      isMobile: true,
      hasTouch: true
    });
    const mobilePage = await mobileContext.newPage();
    mobilePage.on('console', msg => {
      if (msg.type() === 'error') consoleErrors.push(`[Mobile Console] ${msg.text()}`);
    });

    await mobilePage.goto(`${BASE}/business-panel/index.html`, { waitUntil: 'networkidle' });
    await mobilePage.screenshot({ path: path.join(screenshotsDir, '08-mobile-login.png') });

    await mobilePage.fill('input[name="phone"]', testPhone);
    await mobilePage.click('#loginBtn');
    await mobilePage.waitForSelector('#otp-field:not([hidden])', { timeout: 10000 });
    await mobilePage.screenshot({ path: path.join(screenshotsDir, '09-mobile-otp.png') });

    await mobilePage.fill('input[name="otp"]', '123456');
    await mobilePage.click('#loginBtn');
    await mobilePage.waitForSelector('#dashboard-section:not([hidden])', { timeout: 15000 });
    await mobilePage.screenshot({ path: path.join(screenshotsDir, '10-mobile-dashboard.png') });

    // Sidebar is off-canvas below 1024px; open the drawer before navigating.
    await mobilePage.click('.sidebar-toggle-btn');
    await mobilePage.waitForSelector('.sidebar.open', { timeout: 5000 });
    await mobilePage.click('#navCatalog');
    await mobilePage.waitForSelector('#catalog-section:not([hidden])', { timeout: 5000 });
    await mobilePage.screenshot({ path: path.join(screenshotsDir, '11-mobile-catalog.png') });

    await mobileContext.close();
    console.log('Mobile resolution verification completed successfully.');

    console.log('=== Orchestrated Browser Verification Completed Successfully ===');
    console.log(`Console Errors: ${consoleErrors.length}`);
    if (consoleErrors.length > 0) console.log('Errors:', consoleErrors);
    console.log(`Failed Requests: ${failedRequests.length}`);
    if (failedRequests.length > 0) console.log('Failed Requests:', failedRequests);

  } catch (err) {
    console.error('Browser verification failed with error:', err.message);
    await page.screenshot({ path: path.join(screenshotsDir, 'error-state.png') }).catch(() => {});
    throw err;
  } finally {
    await browser.close();
    serverProcess.kill();
  }
}

runOrchestratedVerification().catch(err => {
  console.error('Orchestration failed:', err);
  process.exitCode = 1;
});
