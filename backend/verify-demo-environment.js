const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');

const PORT = 4299;
const BASE_URL = `http://127.0.0.1:${PORT}`;

async function runVerification() {
  console.log('=== Starting Demo Environment & 14 Categories Verification ===');

  // 1. Verify categories.json has exactly 14 categories matching the blueprint
  const categoriesPath = path.join(__dirname, '..', 'database', 'categories.json');
  const categoriesData = JSON.parse(fs.readFileSync(categoriesPath, 'utf8'));
  const categories = categoriesData.categories;

  console.log(`Found ${categories.length} categories in database/categories.json`);
  if (categories.length !== 14) {
    throw new Error(`Expected exactly 14 categories, found ${categories.length}`);
  }

  const expectedCategoryIds = [
    'shopping-retail', 'property', 'food-dining', 'grocery', 'healthcare',
    'education', 'jobs', 'vehicles', 'home-services', 'beauty', 'travel',
    'agriculture', 'fashion-laundry', 'business-services'
  ];

  for (const catId of expectedCategoryIds) {
    const found = categories.find(c => c.id === catId);
    if (!found) {
      throw new Error(`Missing expected category ID: ${catId}`);
    }
  }
  console.log('✓ All 14 categories verified against master blueprint.');

  // 2. Ensure demo businesses file exists and contains rich listings
  const demoFile = path.join(__dirname, '..', 'database', 'demo', 'businesses.json');
  if (!fs.existsSync(demoFile)) {
    throw new Error(`Demo businesses file missing at ${demoFile}`);
  }
  const demoData = JSON.parse(fs.readFileSync(demoFile, 'utf8'));
  console.log(`Loaded demo database with ${demoData.businesses.length} total listings.`);
  if (demoData.businesses.length < 50) {
    throw new Error('Demo database does not have sufficient rich listings.');
  }

  // Check that every category ID is represented in the demo businesses
  const demoCategoryIds = new Set(demoData.businesses.map(b => b.categoryId));
  for (const catId of expectedCategoryIds) {
    if (!demoCategoryIds.has(catId)) {
      throw new Error(`Demo businesses are missing listings for category ID: ${catId}`);
    }
  }
  console.log('✓ Demo listings cover all 14 categories.');

  // Record initial state / mtime of production database
  const realDataFile = path.join(__dirname, '..', 'database', 'data', 'businesses.json');
  let realDataMtimeBefore = null;
  let realDataContentBefore = null;
  if (fs.existsSync(realDataFile)) {
    realDataMtimeBefore = fs.statSync(realDataFile).mtimeMs;
    realDataContentBefore = fs.readFileSync(realDataFile, 'utf8');
  }

  // 3. Launch server in demo mode on isolated port 4299
  console.log(`Launching server in demo mode on port ${PORT}...`);
  const serverScript = path.join(__dirname, 'server.js');
  const serverProcess = spawn(process.execPath, [serverScript], {
    env: {
      ...process.env,
      PORT: String(PORT),
      KOTAMITRA_DEMO_MODE: 'true',
      KOTAMITRA_DB_PATH: 'database/demo/kotamitra.db',
      KOTAMITRA_DATA_FILE: 'database/demo/businesses.json',
      KOTAMITRA_SESSIONS_FILE: 'database/demo/sessions.json',
      NODE_ENV: 'test'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  let serverStarted = false;

  // Wait for server to start
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  for (let i = 0; i < 20; i++) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) {
        serverStarted = true;
        break;
      }
    } catch {
      await wait(250);
    }
  }

  if (!serverStarted) {
    serverProcess.kill();
    throw new Error('Server failed to start on port 4299 in demo mode.');
  }
  console.log('✓ Server successfully running in demo mode on port 4299.');

  try {
    // A. Test fetching categories via API
    const catRes = await fetch(`${BASE_URL}/api/categories`, { headers: { 'x-demo-mode': 'true' } });
    const catJson = await catRes.json();
    if (!catJson.categories || catJson.categories.length !== 14) {
      throw new Error('API /api/categories did not return 14 categories');
    }
    console.log('✓ API /api/categories verified.');

    // B. Test fetching businesses in demo mode
    const bizRes = await fetch(`${BASE_URL}/api/businesses?status=approved`, { headers: { 'x-demo-mode': 'true' } });
    const bizJson = await bizRes.json();
    console.log(`Fetched ${bizJson.businesses.length} approved businesses from demo server.`);
    if (bizJson.businesses.length === 0) {
      throw new Error('Demo businesses endpoint returned empty list');
    }

    // C. Test Owner OTP Flow & Claim Flow in Demo Mode
    const targetDemoBiz = demoData.businesses[0];
    const testPhone = targetDemoBiz.phone;
    const testBizId = targetDemoBiz.id;
    console.log(`Testing owner OTP flow for demo business: "${targetDemoBiz.name}" (Phone: ${testPhone})`);

    // Request OTP
    const otpReq = await fetch(`${BASE_URL}/api/auth/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-demo-mode': 'true' },
      body: JSON.stringify({ phone: testPhone })
    });
    const otpJson = await otpReq.json();
    if (!otpReq.ok) {
      throw new Error(`Request OTP failed: ${otpJson.error}`);
    }
    const devOtp = otpJson.developmentOtp || '123456';
    console.log(`✓ OTP requested successfully (Dev OTP: ${devOtp}).`);

    // Verify OTP
    const verifyReq = await fetch(`${BASE_URL}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-demo-mode': 'true' },
      body: JSON.stringify({ phone: testPhone, otp: devOtp })
    });
    const verifyJson = await verifyReq.json();
    if (!verifyReq.ok) {
      throw new Error(`Verify OTP failed: ${verifyJson.error}`);
    }
    const token = verifyJson.accessToken;
    console.log(`✓ OTP verified successfully. Role: ${verifyJson.role}`);

    // If role is customer, claim the business
    let ownerToken = token;
    if (verifyJson.role === 'customer') {
      const claimReq = await fetch(`${BASE_URL}/api/owner/claim`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'x-demo-mode': 'true'
        },
        body: JSON.stringify({ businessId: testBizId })
      });
      const claimJson = await claimReq.json();
      if (!claimReq.ok && claimReq.status !== 409) {
        throw new Error(`Claim business failed: ${claimJson.error}`);
      }
      console.log('✓ Business claimed or verified as owner.');
    }

    // Check owner access to listings
    const ownerBizReq = await fetch(`${BASE_URL}/api/owner/businesses`, {
      headers: {
        'Authorization': `Bearer ${ownerToken}`,
        'x-demo-mode': 'true'
      }
    });
    const ownerBizJson = await ownerBizReq.json();
    if (!ownerBizReq.ok) {
      throw new Error(`Owner businesses fetch failed: ${ownerBizJson.error}`);
    }
    console.log(`✓ Owner authenticated successfully, retrieved ${ownerBizJson.businesses.length} owned listing(s).`);

    // D. Test submitting an enquiry in demo mode
    const enquiryReq = await fetch(`${BASE_URL}/api/enquiries`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-demo-mode': 'true'
      },
      body: JSON.stringify({
        businessId: testBizId,
        customerName: 'Demo Tester',
        customerPhone: '9899998888',
        message: 'Hello, this is a test lead for demo isolation verification.'
      })
    });
    const enquiryJson = await enquiryReq.json();
    if (!enquiryReq.ok) {
      throw new Error(`Demo enquiry creation failed: ${enquiryJson.error}`);
    }
    console.log(`✓ Demo enquiry created successfully (ID: ${enquiryJson.enquiry.id}).`);

    // E. Verify Production Data Isolation
    if (fs.existsSync(realDataFile)) {
      const realDataMtimeAfter = fs.statSync(realDataFile).mtimeMs;
      const realDataContentAfter = fs.readFileSync(realDataFile, 'utf8');
      if (realDataContentBefore !== realDataContentAfter || realDataMtimeBefore !== realDataMtimeAfter) {
        throw new Error('CRITICAL SAFETY FAILURE: Production database was modified during demo operations!');
      }
    }
    console.log('✓ Production database (database/data/businesses.json) remained completely untouched.');

    console.log('\n=============================================================');
    console.log('🎉 ALL 14 CATEGORIES AND DEMO ENVIRONMENT CHECKS PASSED 100%');
    console.log('=============================================================');
  } finally {
    serverProcess.kill();
  }
}

runVerification().catch((err) => {
  console.error('\n❌ Verification failed:', err);
  process.exit(1);
});
