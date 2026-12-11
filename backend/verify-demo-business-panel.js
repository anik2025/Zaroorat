const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');

const PORT = 4200;
const BASE = `http://127.0.0.1:${PORT}`;
const PHONE = '9800001000';
const SCREENSHOTS_DIR = path.join(__dirname, '../docs/screenshots/business-panel-demo');

async function verifyDemoBusinessPanel() {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
  console.log('Starting demo server for browser verification...');
  const server = spawn(process.execPath, [path.join(__dirname, 'server.js')], {
    env: {
      ...process.env,
      PORT: String(PORT),
      KOTAMITRA_DEMO_MODE: 'true',
      KOTAMITRA_DB_PATH: 'database/demo/kotamitra.db',
      KOTAMITRA_DATA_FILE: 'database/demo/businesses.json',
      KOTAMITRA_SESSIONS_FILE: 'database/demo/sessions.json'
    },
    stdio: 'ignore'
  });

  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  await wait(800);

  console.log('Starting isolated demo browser verification on', BASE);
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errors = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(`console: ${msg.text()}`); });
  page.on('pageerror', err => errors.push(`page: ${err.message}`));

  try {
    await page.goto(`${BASE}/business-panel/index.html`, { waitUntil: 'networkidle' });
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '01-login-screen.png') });
    if (!(await page.isVisible('#login-section:not([hidden])'))) throw new Error('Login section not visible');

    await page.fill('input[name="phone"]', PHONE);
    await page.click('#loginBtn');
    await page.waitForSelector('#otp-field:not([hidden])', { timeout: 10000 });
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '02-otp-section.png') });

    await page.fill('input[name="otp"]', '123456');
    await page.click('#loginBtn');
    await page.waitForSelector('#dashboard-section:not([hidden])', { timeout: 10000 });
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '03-owner-dashboard.png') });

    const dashboardText = await page.locator('#dashboard-content').innerText();
    if (!dashboardText.toUpperCase().includes('MY LISTINGS')) throw new Error('Owner dashboard content did not render');

    // Navigate to catalog
    await page.click('#navCatalog');
    await page.waitForSelector('#catalog-section:not([hidden])');
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '04-catalog.png') });

    // Business switcher - select a business
    const bizSelect = await page.locator('#businessSwitchSelect');
    const count = await bizSelect.locator('option').count();
    console.log('Business switcher options:', count);
    if (count > 1) {
      await bizSelect.selectOption({ index: 1 });
      await page.waitForTimeout(1000);
      await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '05-business-switcher.png') });
    }

    // Inventory
    await page.click('#navInventory');
    await page.waitForSelector('#inventory-section:not([hidden])');
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '06-inventory.png') });

    // Appointments
    await page.click('#navAppointments');
    await page.waitForSelector('#appointments-section:not([hidden])');
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '07-appointments.png') });

    // CRM
    await page.click('#navCrm');
    await page.waitForSelector('#crm-section:not([hidden])');
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '08-crm-customer360.png') });

    if (errors.length) throw new Error(`Browser errors: ${errors.join(' | ')}`);
    console.log('Demo business panel browser verification completed successfully.');
    console.log(`Screenshots saved to: ${SCREENSHOTS_DIR}`);
  } catch (err) {
    console.error('Browser verification failed:', err.message);
    if (errors.length) console.error('Browser errors:', errors.join(' | '));
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'error-state.png') }).catch(() => {});
    process.exitCode = 1;
  } finally {
    await browser.close();
    server.kill();
  }
}

verifyDemoBusinessPanel();
