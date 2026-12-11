const path = require('node:path');

const REPOSITORY_ROOT = path.resolve(__dirname, '..');
const ROOT = path.resolve(process.env.NODE_ENV === 'test' && process.env.KOTAMITRA_TEST_ROOT
  ? process.env.KOTAMITRA_TEST_ROOT
  : REPOSITORY_ROOT);
const DATA_DIR = path.join(ROOT, 'database', 'data');
const DEFAULT_DATA_FILE = path.join(DATA_DIR, 'businesses.json');
const DEFAULT_DB_PATH = path.join(DATA_DIR, 'kotamitra.db');
const DEMO_FILE = path.join(ROOT, 'database', 'demo', 'businesses.json');

function parseBooleanEnv(value, defaultValue, variableName) {
  if (value === undefined || value === null || value.trim() === '') return defaultValue;
  const normalized = value.trim().toLowerCase();
  if (normalized === 'true') return true;
  if (normalized === 'false') return false;
  throw new Error(`${variableName} must be "true" or "false"`);
}

const DEFAULT_CONFIG = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: Number(process.env.PORT || 4100),
  DB_BACKEND: process.env.KOTAMITRA_DB_BACKEND || (process.env.KOTAMITRA_DATA_FILE ? 'json' : 'sqlite'),
  DB_PATH: process.env.KOTAMITRA_DB_PATH || DEFAULT_DB_PATH,
  DATA_FILE: process.env.KOTAMITRA_DATA_FILE || DEFAULT_DATA_FILE,
  DEMO_DATA_FILE: process.env.KOTAMITRA_DEMO_DATA_FILE || '',
  DEMO_FILE: DEMO_FILE,
  SESSIONS_FILE: process.env.KOTAMITRA_SESSIONS_FILE || path.join(DATA_DIR, 'sessions.json'),
  OTP_TTL_MS: Number(process.env.KOTAMITRA_OTP_TTL_MS || 300000),
  OTP_MAX_ATTEMPTS: Number(process.env.KOTAMITRA_OTP_MAX_ATTEMPTS || 5),
  OTP_RESEND_COOLDOWN_MS: Number(process.env.KOTAMITRA_OTP_RESEND_COOLDOWN_MS || 30000),
  OTP_DRY_RUN: process.env.KOTAMITRA_OTP_DRY_RUN === 'true' || process.env.DRY_RUN === 'true',
  OTP_PROVIDER: process.env.KOTAMITRA_OTP_PROVIDER || '',
  OTP_SMS_ENDPOINT: process.env.KOTAMITRA_OTP_SMS_ENDPOINT || '',
  OTP_API_KEY: process.env.KOTAMITRA_OTP_API_KEY || '',
  OTP_SENDER_ID: process.env.KOTAMITRA_OTP_SENDER_ID || 'KOTAMITRA',
  OTP_DEV_CODE: process.env.KOTAMITRA_OTP_DEV_CODE || '123456',
  SESSION_CUSTOMER_TTL_MS: Number(process.env.KOTAMITRA_SESSION_CUSTOMER_TTL_MS || 7 * 86400000),
  SESSION_OWNER_TTL_MS: Number(process.env.KOTAMITRA_SESSION_OWNER_TTL_MS || 7 * 86400000),
  SESSION_ADMIN_TTL_MS: Number(process.env.KOTAMITRA_SESSION_ADMIN_TTL_MS || 86400000),
  PAYMENT_DRY_RUN: true,
  RAZORPAY_KEY_ID: process.env.KOTAMITRA_RAZORPAY_KEY_ID || '',
  RAZORPAY_KEY_SECRET: process.env.KOTAMITRA_RAZORPAY_KEY_SECRET || '',
  TRUSTED_PROXY: process.env.KOTAMITRA_TRUSTED_PROXY === 'true',
  DEMO_MODE: process.env.KOTAMITRA_DEMO_MODE === 'true',
  ALLOWED_ORIGINS: process.env.KOTAMITRA_ALLOWED_ORIGINS || 'http://localhost:4100',
  ADMIN_EMAIL: process.env.KOTAMITRA_ADMIN_EMAIL || 'admin@kotamitra.local',
  ADMIN_PASSWORD: process.env.KOTAMITRA_ADMIN_PASSWORD || 'change-this-password',
  DATA_FILE_EXPLICIT: Boolean(process.env.KOTAMITRA_DATA_FILE)
};

function validateConfig() {
  const env = process.env;
  const nodeEnv = env.NODE_ENV || 'development';
  const isProd = nodeEnv === 'production' || nodeEnv === 'staging';

  const adminEmail = env.KOTAMITRA_ADMIN_EMAIL;
  const adminPassword = env.KOTAMITRA_ADMIN_PASSWORD;

  // Admin Credentials validation in production/staging
  if (isProd) {
    if (!adminEmail || adminEmail.trim() === '' || adminEmail === 'admin@kotamitra.local') {
      throw new Error('Invalid or default KOTAMITRA_ADMIN_EMAIL in production');
    }
    if (!adminPassword || adminPassword.trim() === '' || adminPassword === 'change-this-password') {
      throw new Error('Invalid or default KOTAMITRA_ADMIN_PASSWORD in production');
    }
  }

  const config = {
    NODE_ENV: nodeEnv,
    PORT: Number(env.PORT || DEFAULT_CONFIG.PORT),
    DB_BACKEND: env.KOTAMITRA_DB_BACKEND || (env.KOTAMITRA_DATA_FILE ? 'json' : DEFAULT_CONFIG.DB_BACKEND),
    DB_PATH: env.KOTAMITRA_DB_PATH !== undefined ? env.KOTAMITRA_DB_PATH : DEFAULT_CONFIG.DB_PATH,
    DATA_FILE: env.KOTAMITRA_DATA_FILE || DEFAULT_CONFIG.DATA_FILE,
    DEMO_DATA_FILE: env.KOTAMITRA_DEMO_DATA_FILE || DEFAULT_CONFIG.DEMO_DATA_FILE,
    DEMO_FILE: DEFAULT_CONFIG.DEMO_FILE,
    SESSIONS_FILE: env.KOTAMITRA_SESSIONS_FILE || DEFAULT_CONFIG.SESSIONS_FILE,
    OTP_TTL_MS: Number(env.KOTAMITRA_OTP_TTL_MS || DEFAULT_CONFIG.OTP_TTL_MS),
    OTP_MAX_ATTEMPTS: Number(env.KOTAMITRA_OTP_MAX_ATTEMPTS || DEFAULT_CONFIG.OTP_MAX_ATTEMPTS),
    OTP_RESEND_COOLDOWN_MS: Number(env.KOTAMITRA_OTP_RESEND_COOLDOWN_MS || DEFAULT_CONFIG.OTP_RESEND_COOLDOWN_MS),
    OTP_DRY_RUN: env.KOTAMITRA_OTP_DRY_RUN === 'true' || env.DRY_RUN === 'true' || DEFAULT_CONFIG.OTP_DRY_RUN,
    OTP_PROVIDER: env.KOTAMITRA_OTP_PROVIDER || DEFAULT_CONFIG.OTP_PROVIDER,
    OTP_SMS_ENDPOINT: env.KOTAMITRA_OTP_SMS_ENDPOINT || DEFAULT_CONFIG.OTP_SMS_ENDPOINT,
    OTP_API_KEY: env.KOTAMITRA_OTP_API_KEY || DEFAULT_CONFIG.OTP_API_KEY,
    OTP_SENDER_ID: env.KOTAMITRA_OTP_SENDER_ID || DEFAULT_CONFIG.OTP_SENDER_ID,
    OTP_DEV_CODE: env.KOTAMITRA_OTP_DEV_CODE || DEFAULT_CONFIG.OTP_DEV_CODE,
    SESSION_CUSTOMER_TTL_MS: Number(env.KOTAMITRA_SESSION_CUSTOMER_TTL_MS || DEFAULT_CONFIG.SESSION_CUSTOMER_TTL_MS),
    SESSION_OWNER_TTL_MS: Number(env.KOTAMITRA_SESSION_OWNER_TTL_MS || DEFAULT_CONFIG.SESSION_OWNER_TTL_MS),
    SESSION_ADMIN_TTL_MS: Number(env.KOTAMITRA_SESSION_ADMIN_TTL_MS || DEFAULT_CONFIG.SESSION_ADMIN_TTL_MS),
    PAYMENT_DRY_RUN: parseBooleanEnv(env.KOTAMITRA_PAYMENT_DRY_RUN, true, 'KOTAMITRA_PAYMENT_DRY_RUN'),
    RAZORPAY_KEY_ID: env.KOTAMITRA_RAZORPAY_KEY_ID || DEFAULT_CONFIG.RAZORPAY_KEY_ID,
    RAZORPAY_KEY_SECRET: env.KOTAMITRA_RAZORPAY_KEY_SECRET || DEFAULT_CONFIG.RAZORPAY_KEY_SECRET,
    TRUSTED_PROXY: env.KOTAMITRA_TRUSTED_PROXY === 'true' || DEFAULT_CONFIG.TRUSTED_PROXY,
    DEMO_MODE: env.KOTAMITRA_DEMO_MODE === 'true' || DEFAULT_CONFIG.DEMO_MODE,
    ALLOWED_ORIGINS: env.KOTAMITRA_ALLOWED_ORIGINS || DEFAULT_CONFIG.ALLOWED_ORIGINS,
    ADMIN_EMAIL: adminEmail || DEFAULT_CONFIG.ADMIN_EMAIL,
    ADMIN_PASSWORD: adminPassword || DEFAULT_CONFIG.ADMIN_PASSWORD,
    DATA_FILE_EXPLICIT: Boolean(env.KOTAMITRA_DATA_FILE)
  };

  // OTP Provider
  if (isProd && config.OTP_PROVIDER && config.OTP_PROVIDER !== 'mock') {
    if (!config.OTP_SMS_ENDPOINT) throw new Error('KOTAMITRA_OTP_SMS_ENDPOINT required in production');
    if (!config.OTP_API_KEY) throw new Error('KOTAMITRA_OTP_API_KEY required in production');
  }

  // Razorpay
  if (isProd && !config.PAYMENT_DRY_RUN) {
    if (!config.RAZORPAY_KEY_ID || !config.RAZORPAY_KEY_SECRET) {
      throw new Error('Razorpay credentials required in production');
    }
  }

  return config;
}

module.exports = { validateConfig };
