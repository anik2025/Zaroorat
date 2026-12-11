const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const PORT = 4300;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const SCREENSHOT_DIR = path.join(__dirname, '..', 'docs', 'screenshots', 'business-panel-demo');
const DEMO_OWNER_PHONE = '9800001000';
const DEV_OTP = '123456';

async function runVerification() {
  console.log('--- Phase 6: Final Verification Walkthrough ---');

  if (!fs.existsSync(SCREENSHOT_DIR)) {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  }

  // 1. Start backend in isolated demo mode
  console.log(`Starting backend on port ${PORT}...`);
  const server = spawn(process.execPath, [path.join(__dirname, 'server.js')], {
    env: {
      ...process.env,
      PORT: String(PORT),
      KOTAMITRA_DEMO_MODE: 'true',
      KOTAMITRA_OTP_DRY_RUN: 'true',
      KOTAMITRA_DB_PATH: path.join(__dirname, '..', 'database', 'demo', 'kotamitra.db')
    },
    stdio: 'ignore',
    detached: false
  });

  // Wait for server to be ready
  await new Promise(r => setTimeout(r, 2000));

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 }
  });
  const page = await context.newPage();

  try {
    // 2. Login Flow
    console.log('Step 1: Logging in as Demo Owner...');
    await page.goto(`${BASE_URL}/business-panel/index.html`);
    await page.waitForSelector('input[name="phone"]');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '01-login-screen.png') });

    await page.fill('input[name="phone"]', DEMO_OWNER_PHONE);
    await page.click('#loginBtn');

    await page.waitForSelector('#otp-field:not([hidden])');
    await page.fill('input[name="otp"]', DEV_OTP);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '02-otp-entry.png') });
    await page.click('#loginBtn');

    // 3. Dashboard Verification
    console.log('Step 2: Verifying Dashboard Metrics...');
    await page.waitForSelector('#dashboard-section:not([hidden])');
    await page.waitForSelector('.metric-card');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '03-dashboard-overview.png'), fullPage: true });

    // 4. Catalog Verification
    console.log('Step 3: Verifying Multi-Category Catalog...');
    await page.click('#navCatalog');
    await page.waitForSelector('#catalog-section:not([hidden])');
    await page.waitForSelector('#catalogBizSelect');

    // Select first business (Shopping & Retail Flagship)
    await page.selectOption('#catalogBizSelect', { index: 1 });
    await page.waitForSelector('.catalog-edit-btn');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '04-catalog-retail.png') });

    // Select another business (Property)
    await page.selectOption('#catalogBizSelect', { index: 2 });
    await page.waitForSelector('.catalog-edit-btn');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '05-catalog-property.png') });

    // 5. Onboarding Wizard Verification
    console.log('Step 4: Verifying Onboarding Wizard Steps...');
    await page.click('#navRegister');
    await page.waitForSelector('#register-section:not([hidden])');

    // Step 1
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '06-onboarding-step1.png') });
    await page.fill('input[name="ownerName"]', 'Verification Test');
    await page.fill('#register-section input[name="phone"]', '9811100099');
    await page.click('#wizardNextBtn');

    // Step 2
    await page.waitForSelector('.wizard-step-content[data-step="2"].active');
    await page.fill('input[name="name"]', 'Walkthrough Cafe');
    await page.click('#wizardNextBtn');

    // Step 3
    await page.waitForSelector('.wizard-step-content[data-step="3"].active');
    await page.selectOption('#wizardCategorySelect', { value: 'Food & Restaurants' });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '07-onboarding-category.png') });
    await page.click('#wizardNextBtn');

    // Step 4 (Dynamic Attributes)
    await page.waitForSelector('.wizard-step-content[data-step="4"].active');
    await page.waitForSelector('select[name="attr_dietary_type"]');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '08-onboarding-dynamic-attributes.png') });

    // 6. Billing Verification
    console.log('Step 5: Verifying Billing Section...');
    await page.click('#navBilling');
    await page.waitForSelector('#billing-section:not([hidden])');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '09-billing-plans.png') });

    console.log('Verification Walkthrough Complete!');
    console.log(`Screenshots saved to: ${SCREENSHOT_DIR}`);

  } catch (err) {
    console.error('Verification failed:', err);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'error-state.png') });
  } finally {
    await browser.close();
    server.kill();
  }
}

runVerification().catch(console.error);
