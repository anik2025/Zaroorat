const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const { validateConfig } = require('./config');

const serverPath = path.join(__dirname, 'server.js');
const baseEnv = { ...process.env };
delete baseEnv.KOTAMITRA_ADMIN_EMAIL;
delete baseEnv.KOTAMITRA_ADMIN_PASSWORD;

function start(env, port) {
  return spawn(process.execPath, [serverPath], { env: { ...baseEnv, ...env, PORT: String(port) }, stdio: ['pipe', 'pipe', 'pipe'] });
}
function exits(server, timeout = 1500) {
  return new Promise(resolve => {
    let stderr = '';
    server.stderr.on('data', d => { stderr += d; });
    const timer = setTimeout(() => { server.kill(); resolve({ exited: false, stderr }); }, timeout);
    server.once('exit', code => {
      clearTimeout(timer);
      resolve({ exited: code !== 0, code, stderr });
    });
  });
}
async function waitForHealth(port) {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    try { const response = await fetch(`http://localhost:${port}/api/health`); if (response.ok) return true; } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  return false;
}
function withEnvironment(overrides, callback) {
  const original = { ...process.env };
  try {
    for (const key of Object.keys(process.env)) delete process.env[key];
    Object.assign(process.env, original);
    for (const [key, value] of Object.entries(overrides)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    return callback();
  } finally {
    for (const key of Object.keys(process.env)) delete process.env[key];
    Object.assign(process.env, original);
  }
}

function assertValidationRejects(overrides, expectedMessage) {
  assert.throws(() => withEnvironment(overrides, validateConfig), error => {
    assert.match(error.message, expectedMessage);
    return true;
  });
}

function runPaymentConfigChecks() {
  const checks = [];
  const readPaymentDryRun = overrides => withEnvironment(overrides, () => validateConfig().PAYMENT_DRY_RUN);

  checks.push(['payment flag unset defaults true', readPaymentDryRun({ KOTAMITRA_PAYMENT_DRY_RUN: undefined }) === true]);
  for (const value of ['true', 'TRUE', 'True']) checks.push([`payment value ${value} returns true`, readPaymentDryRun({ KOTAMITRA_PAYMENT_DRY_RUN: value }) === true]);
  for (const value of ['false', 'FALSE', 'False']) checks.push([`payment value ${value} returns false`, readPaymentDryRun({ KOTAMITRA_PAYMENT_DRY_RUN: value }) === false]);

  assert.throws(() => readPaymentDryRun({ KOTAMITRA_PAYMENT_DRY_RUN: 'invalid' }), /KOTAMITRA_PAYMENT_DRY_RUN must be "true" or "false"/);
  checks.push(['invalid payment value rejects clearly', true]);

  for (const nodeEnv of ['production', 'staging']) {
    assertValidationRejects({
      NODE_ENV: nodeEnv,
      KOTAMITRA_ADMIN_EMAIL: 'test-admin@example.test',
      KOTAMITRA_ADMIN_PASSWORD: 'test-password-only',
      KOTAMITRA_PAYMENT_DRY_RUN: 'false',
      KOTAMITRA_RAZORPAY_KEY_ID: undefined,
      KOTAMITRA_RAZORPAY_KEY_SECRET: undefined
    }, /Razorpay credentials required in production/);
    checks.push([`${nodeEnv} dry-run false requires Razorpay credentials`, true]);
  }

  const productionDryRun = withEnvironment({
    NODE_ENV: 'production',
    KOTAMITRA_ADMIN_EMAIL: 'test-admin@example.test',
    KOTAMITRA_ADMIN_PASSWORD: 'test-password-only',
    KOTAMITRA_PAYMENT_DRY_RUN: 'true',
    KOTAMITRA_RAZORPAY_KEY_ID: undefined,
    KOTAMITRA_RAZORPAY_KEY_SECRET: undefined
  }, () => validateConfig());
  checks.push(['production dry-run true accepts missing Razorpay credentials', productionDryRun.PAYMENT_DRY_RUN === true]);

  const failed = checks.filter(([, passed]) => !passed);
  if (failed.length) throw new Error(`Failed payment config checks: ${failed.map(([name]) => name).join(', ')}`);
  return checks.length;
}

async function run() {
  const paymentChecks = runPaymentConfigChecks();
  const missing = start({ NODE_ENV: 'production' }, 4211);
  const missingResult = await exits(missing);

  const unsafe = start({ NODE_ENV: 'production', KOTAMITRA_ADMIN_EMAIL: 'admin@kotamitra.local', KOTAMITRA_ADMIN_PASSWORD: 'change-this-password' }, 4212);
  const unsafeResult = await exits(unsafe);

  const valid = start({ NODE_ENV: 'production', KOTAMITRA_ADMIN_EMAIL: 'secure-admin@example.test', KOTAMITRA_ADMIN_PASSWORD: 'secure-password-1234', KOTAMITRA_PAYMENT_DRY_RUN: 'true' }, 4213);
  const validStarted = await waitForHealth(4213);
  valid.kill();

  const development = start({ NODE_ENV: 'development' }, 4214);
  const developmentStarted = await waitForHealth(4214);
  development.kill();

  const checks = [
    ['production missing credentials rejected', missingResult.exited],
    ['production default credentials rejected', unsafeResult.exited],
    ['production configured credentials accepted', validStarted],
    ['development defaults remain compatible', developmentStarted]
  ];
  const failed = checks.filter(([, passed]) => !passed);
  if (failed.length) {
    throw new Error(`Failed config validation checks: ${failed.map(([name]) => name).join(', ')}`);
  }
  console.log(`Config validation tests passed: ${checks.length + paymentChecks}`);
}
run().catch(error => { console.error(error.message); process.exitCode = 1; });
