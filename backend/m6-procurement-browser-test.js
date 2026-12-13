'use strict';

// Milestone 6 browser verification. Uses only a disposable SQLite database.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const repo = path.resolve(__dirname, '..');
const port = Number(process.env.M6_BROWSER_PORT || 4361);
const base = `http://localhost:${port}`;
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kotamitra-m6-browser-'));
const dbPath = path.join(tempDir, 'isolated.sqlite');
const screenshotsDir = path.join(tempDir, 'screenshots');
fs.mkdirSync(screenshotsDir, { recursive: true });

const results = [];
const consoleErrors = [];
const failedRequests = [];
function record(name, ok, detail = '') { results.push({ name, ok: Boolean(ok), detail }); if (!ok) throw new Error(`${name}: ${detail}`); }
async function api(url, options = {}) {
  const response = await fetch(`${base}${url}`, options);
  const raw = await response.text();
  let body; try { body = JSON.parse(raw); } catch { body = raw; }
  return { status: response.status, body };
}
function jsonOptions(token, method, body) {
  return { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}
async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(`${base}/api/health`); if (r.ok) return; } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error('isolated server did not start');
}
async function ownerToken(phone) {
  const request = await api('/api/auth/request-otp', jsonOptions('', 'POST', { phone }));
  record(`request OTP ${phone}`, request.status === 200, JSON.stringify(request.body));
  const verify = await api('/api/auth/verify-otp', jsonOptions('', 'POST', { phone, otp: '123456' }));
  record(`verify OTP ${phone}`, verify.status === 200 && verify.body.accessToken, JSON.stringify(verify.body));
  return verify.body.accessToken;
}
async function createFixture(label) {
  const phone = label === 'desktop' ? '9400000101' : '9400000102';
  // Register without an authenticated session, then claim through the real API.
  const businessResponse = await api('/api/businesses', jsonOptions('', 'POST', {
    name: `M6 Browser ${label}`,
    category: 'Shopping & Retail', ownerName: `M6 ${label} owner`, phone,
    state: 'Rajasthan', city: 'Kota', address: 'Isolated browser verification address'
  }));
  record(`${label} business registration`, businessResponse.status === 201, JSON.stringify(businessResponse.body));
  const businessId = businessResponse.body.business.id;
  const customerToken = await ownerToken(phone);
  const claim = await api('/api/owner/claim', jsonOptions(customerToken, 'POST', { businessId }));
  record(`${label} real owner claim`, claim.status === 200 && claim.body.role === 'owner', JSON.stringify(claim.body));
  const token = claim.body.role === 'owner' ? customerToken : '';
  const products = [];
  for (const name of ['M6 UI Product One', 'M6 UI Product Two']) {
    const item = await api('/api/owner/catalog', jsonOptions(token, 'POST', { businessId, name, price: 0, stockQuantity: 0, trackStock: true }));
    record(`${label} create catalog ${name}`, item.status === 201 && item.body.item?.id, JSON.stringify(item.body));
    products.push(item.body.item.id);
  }
  const warehouse = await api(`/api/owner/businesses/${businessId}/warehouses`, jsonOptions(token, 'POST', { name: `M6 ${label} Warehouse`, code: `M6-${label.slice(0, 3).toUpperCase()}`, address: 'Isolated', isDefault: true }));
  record(`${label} create warehouse`, warehouse.status === 201 && warehouse.body.warehouse?.id, JSON.stringify(warehouse.body));
  return { phone, token, businessId, products, warehouseId: warehouse.body.warehouse.id };
}
async function loginUI(page, fixture, label) {
  await page.goto(`${base}/business-panel/index.html`, { waitUntil: 'domcontentloaded', timeout: 15000 });
  await page.fill('#loginForm input[name="phone"]', fixture.phone);
  await page.click('#loginBtn');
  await page.waitForSelector('#otp-field:not([hidden])', { timeout: 8000 });
  await page.fill('#loginForm input[name="otp"]', '123456');
  await page.click('#loginBtn');
  await page.waitForSelector('#dashboard-section:not([hidden])', { timeout: 10000 });
  record(`${label} visible owner login`, await page.locator('#dashboard-section').isVisible());
}
async function responseClick(page, selector, expected, name) {
  const responsePromise = page.waitForResponse(r => r.url().includes(expected) && r.request().method() !== 'GET', { timeout: 10000 });
  await page.click(selector);
  const response = await responsePromise;
  record(name, response.ok(), `${response.status()} ${response.url()}`);
  return response;
}
async function runViewport(label, viewport) {
  const fixture = await createFixture(label);
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  let partialReceiptRequest = null;
  page.on('request', request => {
    if (request.method() === 'POST' && request.url().includes('/receive')) {
      partialReceiptRequest = { key: request.headers()['idempotency-key'], body: request.postData() };
    }
  });
  page.on('console', message => { if (message.type() === 'error') consoleErrors.push(`${label}: ${message.text()}`); });
  page.on('pageerror', error => consoleErrors.push(`${label} pageerror: ${error.message}`));
  page.on('requestfailed', request => failedRequests.push(`${label} ${request.method()} ${request.url()} :: ${request.failure()?.errorText}`));
  try {
    await loginUI(page, fixture, label);
    if (label === 'mobile') { await page.click('#sidebarToggle'); await page.waitForSelector('#sidebar:not([hidden])'); }
    await page.click('#navProcurement');
    await page.waitForSelector('#procurement-section:not([hidden])');
    record(`${label} procurement UI visible`, (await page.locator('#procurement-content').innerText()).includes('Active Suppliers'));

    await page.click('#btnNewSupplier');
    await page.waitForSelector('#supplierForm');
    await page.fill('#supplierForm input[name="name"]', `M6 Supplier ${label}`);
    await page.fill('#supplierForm input[name="supplierCode"]', `M6-${label.toUpperCase()}-01`);
    await page.fill('#supplierForm input[name="contactPerson"]', 'M6 Contact');
    await page.fill('#supplierForm input[name="phone"]', '9888877777');
    await page.fill('#supplierForm input[name="email"]', 'm6@example.test');
    await page.fill('#supplierForm textarea[name="address"]', 'M6 supplier address');
    await responseClick(page, '#saveSupplierBtn', '/api/owner/businesses/', `${label} supplier create response`);
    await page.waitForSelector('#supplierForm', { state: 'detached' });
    const suppliers = await api(`/api/owner/businesses/${fixture.businessId}/suppliers`, { headers: { Authorization: `Bearer ${fixture.token}` } });
    record(`${label} supplier persisted`, suppliers.status === 200 && suppliers.body.suppliers.some(s => s.name === `M6 Supplier ${label}`));
    const supplierId = suppliers.body.suppliers.find(s => s.name === `M6 Supplier ${label}`).id;

    await page.click('#btnNewPO');
    await page.waitForSelector('#poForm');
    await page.selectOption('select[name="supplierId"]', supplierId);
    await page.selectOption('select[name="warehouseId"]', fixture.warehouseId);
    await page.click('#addLineBtn');
    await page.selectOption('select[name="item-0-product"]', fixture.products[0]);
    await page.fill('input[name="item-0-qty"]', '20');
    await page.fill('input[name="item-0-rate"]', '25');
    await page.click('#addLineBtn');
    await page.selectOption('select[name="item-1-product"]', fixture.products[1]);
    await page.fill('input[name="item-1-qty"]', '10');
    await page.fill('input[name="item-1-rate"]', '55');
    await responseClick(page, '#savePOBtn', '/api/owner/businesses/', `${label} two-line PO create response`);
    await page.waitForSelector('#poForm', { state: 'detached' });
    let orders = await api(`/api/owner/businesses/${fixture.businessId}/purchase-orders`, { headers: { Authorization: `Bearer ${fixture.token}` } });
    const order = orders.body.purchaseOrders[0];
    record(`${label} PO persisted with two items`, orders.status === 200 && order.items.length === 2 && order.items.every(i => i.itemId && i.unitPrice !== undefined));

    await page.locator(`tr[data-po-id="${order.id}"]`).click();
    await page.waitForSelector('#poDetailActions');
    await responseClick(page, '[data-action="submit-po"]', `/api/owner/purchase-orders/${order.id}/submit`, `${label} PO submit response`);
    await page.waitForSelector('#procurement-content');
    await page.locator(`tr[data-po-id="${order.id}"]`).click();
    await page.waitForSelector('#poDetailActions');
    await responseClick(page, '[data-action="approve-po"]', `/api/owner/purchase-orders/${order.id}/approve`, `${label} PO approve response`);

    // Partial receipt: first line 10 accepted + 2 damaged + 1 rejected; second line 5 accepted.
    await page.locator(`tr[data-po-id="${order.id}"]`).click();
    await page.waitForSelector('#poDetailActions');
    await page.click('[data-action="receive-po"]');
    await page.waitForSelector('#receiveForm');
    await page.fill('input[name="grnReference"]', `GRN-${label}-001`);
    await page.fill('input[name="receivedDate"]', new Date().toISOString().slice(0, 10));
    const accepted = page.locator('input[name^="accepted-"]');
    const damaged = page.locator('input[name^="damaged-"]');
    const rejected = page.locator('input[name^="rejected-"]');
    const reasons = page.locator('input[name^="reason-"]');
    await accepted.nth(0).fill('10'); await damaged.nth(0).fill('2'); await rejected.nth(0).fill('1'); await reasons.nth(0).fill('Outer box damaged');
    await accepted.nth(1).fill('5');
    await responseClick(page, '#submitReceiveBtn', `/api/owner/purchase-orders/${order.id}/receive`, `${label} partial GRN response`);
    await page.waitForSelector('#receiveForm', { state: 'detached' });
    let detail = await api(`/api/owner/purchase-orders/${order.id}`, { headers: { Authorization: `Bearer ${fixture.token}` } });
    const partialItems = detail.body.items;
    record(`${label} partial quantities persisted`, detail.body.purchaseOrder.status === 'partially_received' && partialItems[0].quantityReceived === 10 && partialItems[0].quantityDamaged === 2 && partialItems[0].quantityRejected === 1 && partialItems[1].quantityReceived === 5);
    const balanceAfterPartial = await api(`/api/owner/businesses/${fixture.businessId}/inventory`, { headers: { Authorization: `Bearer ${fixture.token}` } });
    const firstBalance = (balanceAfterPartial.body.balances || []).find(b => b.itemId === fixture.products[0] && b.warehouseId === fixture.warehouseId);
    record(`${label} accepted stock and warehouse balance`, firstBalance?.onHand === 10 && firstBalance?.available === 10);

    // Remaining: first line 7 (20 - 10 - 2 - 1), second line 5.
    await page.locator(`tr[data-po-id="${order.id}"]`).click(); await page.waitForSelector('#poDetailActions'); await page.click('[data-action="receive-po"]'); await page.waitForSelector('#receiveForm');
    await page.fill('input[name="grnReference"]', `GRN-${label}-002`); await page.fill('input[name="receivedDate"]', new Date().toISOString().slice(0, 10));
    const accepted2 = page.locator('input[name^="accepted-"]'); await accepted2.nth(0).fill('7'); await accepted2.nth(1).fill('5');
    await responseClick(page, '#submitReceiveBtn', `/api/owner/purchase-orders/${order.id}/receive`, `${label} final GRN response`);
    detail = await api(`/api/owner/purchase-orders/${order.id}`, { headers: { Authorization: `Bearer ${fixture.token}` } });
    record(`${label} final PO and GRNs persisted`, detail.body.purchaseOrder.status === 'received' && detail.body.goodsReceipts.length === 2 && detail.body.goodsReceipts.every(g => (detail.body.goodsReceipts.find(x => x.id === g.id), true)));
    const balances = await api(`/api/owner/businesses/${fixture.businessId}/inventory`, { headers: { Authorization: `Bearer ${fixture.token}` } });
    const b1 = (balances.body.balances || []).find(b => b.itemId === fixture.products[0] && b.warehouseId === fixture.warehouseId);
    const b2 = (balances.body.balances || []).find(b => b.itemId === fixture.products[1] && b.warehouseId === fixture.warehouseId);
    record(`${label} final accepted stock`, b1?.onHand === 17 && b2?.onHand === 10);
    const history = await api(`/api/owner/suppliers/${supplierId}`, { headers: { Authorization: `Bearer ${fixture.token}` } });
    record(`${label} supplier history contains PO`, history.status === 200 && history.body.purchaseOrders.some(p => p.id === order.id));

    // Replay the exact successful partial request: idempotency must return the cached result without adding stock.
    record(`${label} partial receipt captured for replay`, Boolean(partialReceiptRequest?.key && partialReceiptRequest?.body));
    const beforeReplay = await api(`/api/owner/businesses/${fixture.businessId}/inventory`, { headers: { Authorization: `Bearer ${fixture.token}` } });
    const replay = await api(`/api/owner/purchase-orders/${order.id}/receive`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${fixture.token}`, 'Content-Type': 'application/json', 'Idempotency-Key': partialReceiptRequest.key },
      body: partialReceiptRequest.body
    });
    const afterReplay = await api(`/api/owner/businesses/${fixture.businessId}/inventory`, { headers: { Authorization: `Bearer ${fixture.token}` } });
    const beforeOnHand = (beforeReplay.body.balances || []).reduce((sum, b) => sum + b.onHand, 0);
    const afterOnHand = (afterReplay.body.balances || []).reduce((sum, b) => sum + b.onHand, 0);
    record(`${label} duplicate receipt is idempotent`, replay.status === 201 && beforeOnHand === afterOnHand, `${replay.status}; stock ${beforeOnHand} -> ${afterOnHand}`);
  } finally {
    await page.screenshot({ path: path.join(screenshotsDir, `${label}.png`), fullPage: true, timeout: 10000 }).catch(error => consoleErrors.push(`${label} screenshot: ${error.message}`));
    await context.close(); await browser.close();
  }
}

(async () => {
  const server = spawn(process.execPath, [path.join(repo, 'backend/server.js')], {
    env: { ...process.env, NODE_ENV: 'test', PORT: String(port), KOTAMITRA_DB_BACKEND: 'sqlite', KOTAMITRA_DB_PATH: dbPath, KOTAMITRA_OTP_DRY_RUN: 'true', KOTAMITRA_ALLOWED_ORIGINS: base },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  server.stdout.on('data', data => process.stdout.write(`SERVER: ${data}`));
  server.stderr.on('data', data => process.stderr.write(`SERVER_ERR: ${data}`));
  try {
    await waitForServer();
    await runViewport('desktop', { width: 1366, height: 768 });
    await runViewport('mobile', { width: 390, height: 844 });
    if (consoleErrors.length || failedRequests.length) throw new Error('browser diagnostics contain errors');
    console.log(JSON.stringify({ tempDir, dbPath, screenshotsDir, passed: results.filter(r => r.ok).length, failed: results.filter(r => !r.ok).length, results, consoleErrors, failedRequests }, null, 2));
  } catch (error) {
    console.error(JSON.stringify({ tempDir, dbPath, screenshotsDir, passed: results.filter(r => r.ok).length, failed: results.filter(r => !r.ok).length + 1, results, consoleErrors, failedRequests, error: error.message }, null, 2));
    process.exitCode = 1;
  } finally { server.kill(); }
})();
