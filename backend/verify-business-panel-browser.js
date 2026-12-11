const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');

const BASE = process.env.BROWSER_BASE || 'http://127.0.0.1:4110';
const PHONE = '9800001000';

async function verifyBusinessPanel() {
  console.log('Starting isolated browser verification on', BASE);
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errors = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(`console: ${msg.text()}`); });
  page.on('pageerror', err => errors.push(`page: ${err.message}`));

  const screenshotsDir = path.join(__dirname, '../docs/screenshots/business-panel');
  fs.mkdirSync(screenshotsDir, { recursive: true });

  try {
    await page.goto(`${BASE}/business-panel/index.html`, { waitUntil: 'networkidle' });
    await page.screenshot({ path: path.join(screenshotsDir, '01-login-screen.png') });
    if (!(await page.isVisible('#login-section:not([hidden])'))) throw new Error('Login section not visible');

    await page.fill('input[name="phone"]', PHONE);
    await page.click('#loginBtn');
    await page.waitForSelector('#otp-field:not([hidden])', { timeout: 10000 });
    await page.screenshot({ path: path.join(screenshotsDir, '02-otp-section.png') });

    await page.fill('input[name="otp"]', '123456');
    await page.click('#loginBtn');
    await page.waitForSelector('#dashboard-section:not([hidden])', { timeout: 10000 });
    await page.screenshot({ path: path.join(screenshotsDir, '03-owner-dashboard.png') });

    const dashboardText = await page.locator('#dashboard-content').innerText();
    if (!dashboardText.includes('My Listings')) throw new Error('Owner dashboard content did not render');
    await page.click('#navCatalog');
    await page.waitForSelector('#catalog-section:not([hidden])');
    await page.screenshot({ path: path.join(screenshotsDir, '04-catalog.png') });
    await page.click('#navRegister');
    await page.waitForSelector('#register-section:not([hidden])');
    await page.screenshot({ path: path.join(screenshotsDir, '05-add-business.png') });
    await page.click('#navBilling');
    await page.waitForSelector('#billing-section:not([hidden])');
    await page.screenshot({ path: path.join(screenshotsDir, '06-billing.png') });

    if (errors.length) throw new Error(`Browser errors: ${errors.join(' | ')}`);
    console.log('Browser verification completed successfully; owner dashboard and all navigation sections rendered.');
  } catch (err) {
    console.error('Browser verification failed:', err.message);
    if (errors.length) console.error('Browser errors:', errors.join(' | '));
    await page.screenshot({ path: path.join(screenshotsDir, 'error-state.png') });
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

verifyBusinessPanel();
