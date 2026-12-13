const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const dbAdapter = require('./db');
const procurement = require('./procurement');

const REPOSITORY_ROOT = path.resolve(__dirname, '..');
const ROOT = path.resolve(process.env.NODE_ENV === 'test' && process.env.KOTAMITRA_TEST_ROOT
  ? process.env.KOTAMITRA_TEST_ROOT
  : REPOSITORY_ROOT);
const DATA_DIR = path.join(ROOT, 'database', 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DEFAULT_DATA_FILE = path.join(DATA_DIR, 'businesses.json');
const DEFAULT_DB_PATH = path.join(DATA_DIR, 'kotamitra.db');
const config = require('./config');
const validatedConfig = config.validateConfig();

// DB backend selection: 'sqlite' (default) or 'json' (legacy fallback)
const DB_BACKEND = validatedConfig.DB_BACKEND;
const DB_PATH = validatedConfig.DB_PATH;
// Legacy JSON path (used when DB_BACKEND=json or for demo mode JSON fallback)
const DATA_FILE = validatedConfig.DATA_FILE;
const AREAS_FILE = path.join(ROOT, 'database', 'areas.json');
const LOCATIONS_FILE = path.join(ROOT, 'database', 'locations.json');
const CATEGORIES_FILE = path.join(ROOT, 'database', 'categories.json');
const DEMO_FILE = validatedConfig.DEMO_FILE;
const PORT = validatedConfig.PORT;
const ADMIN_EMAIL = validatedConfig.ADMIN_EMAIL;
const ADMIN_PASSWORD = validatedConfig.ADMIN_PASSWORD;
// SESSIONS_FILE is kept for json-backend compatibility only
const SESSIONS_FILE = validatedConfig.SESSIONS_FILE;

// Fail-closed demo-mode database isolation guard function (testable & side-effect free).
function validateDemoIsolation(config, rootPath = ROOT) {
  if (!config.DEMO_MODE) return;

  // Step A: Lexical string validation (ZERO filesystem access on mismatch).
  const rawDbPath = config.DB_PATH;
  if (!rawDbPath || String(rawDbPath).trim() === '') {
    throw new Error('FATAL: Demo mode requires an explicit KOTAMITRA_DB_PATH pointing to database/demo/kotamitra.db');
  }
  const dbPathStr = String(rawDbPath);
  if (dbPathStr.includes('..')) {
    throw new Error('FATAL: Demo mode database path must not contain directory traversal sequences');
  }
  const resolvedDbPath = path.resolve(dbPathStr);
  const expectedCanonicalDb = path.resolve(rootPath, 'database', 'demo', 'kotamitra.db');
  const isCanonicalDb =
    process.platform === 'win32'
      ? path.relative(resolvedDbPath, expectedCanonicalDb) === ''
      : resolvedDbPath === expectedCanonicalDb;
  if (!isCanonicalDb) {
    throw new Error('FATAL: Demo mode requires isolated database at database/demo/kotamitra.db');
  }

  // Step B: Filesystem & realpath validation (only after lexical match).
  const canonicalDemoDir = path.resolve(rootPath, 'database', 'demo');
  const resolvedCanonicalDemoDir = fs.existsSync(canonicalDemoDir) ? fs.realpathSync(canonicalDemoDir) : path.resolve(canonicalDemoDir);
  const demoDbParent = path.dirname(resolvedDbPath);
  const resolvedDemoDbParent = fs.existsSync(demoDbParent)
    ? fs.realpathSync(demoDbParent)
    : path.resolve(demoDbParent);
  if (
    process.platform === 'win32'
      ? path.relative(resolvedDemoDbParent, resolvedCanonicalDemoDir) !== ''
      : resolvedDemoDbParent !== resolvedCanonicalDemoDir
  ) {
    throw new Error('FATAL: Demo mode database parent directory is not the isolated demo directory');
  }
  if (fs.existsSync(resolvedDbPath)) {
    const stat = fs.lstatSync(resolvedDbPath);
    if (stat.isSymbolicLink()) {
      throw new Error('FATAL: Demo mode database path must not be a symlink');
    }
  }

  // Step C: JSON storage isolation (lexical-first for DATA_FILE, DEMO_DATA_FILE, DEMO_FILE, SESSIONS_FILE).
  const checkJsonFile = (rawPath, expectedFileName, fileLabel) => {
    if (rawPath && String(rawPath).trim() !== '') {
      if (String(rawPath).includes('..')) {
        throw new Error(`FATAL: Demo mode ${fileLabel} must not contain directory traversal sequences`);
      }
      const resolved = path.resolve(String(rawPath));
      const expected = path.resolve(rootPath, 'database', 'demo', expectedFileName);
      const isMatch =
        process.platform === 'win32'
          ? path.relative(resolved, expected) === ''
          : resolved === expected;
      if (!isMatch) {
        throw new Error(`FATAL: Demo mode ${fileLabel} must be database/demo/${expectedFileName}`);
      }
    }
  };

  checkJsonFile(config.DATA_FILE, 'businesses.json', 'DATA_FILE');
  checkJsonFile(config.DEMO_DATA_FILE, 'businesses.json', 'DEMO_DATA_FILE');
  checkJsonFile(config.DEMO_FILE, 'businesses.json', 'DEMO_FILE');
  checkJsonFile(config.SESSIONS_FILE, 'sessions.json', 'SESSIONS_FILE');
}

validateDemoIsolation(validatedConfig, process.env.KOTAMITRA_TEST_ROOT || ROOT);

// db handle — initialised after startup dir setup below
let db = null;
const sessions = new Map();
const customerOtps = new Map();
const OTP_TTL_MS = validatedConfig.OTP_TTL_MS;
const OTP_MAX_ATTEMPTS = validatedConfig.OTP_MAX_ATTEMPTS;
const OTP_RESEND_COOLDOWN_MS = validatedConfig.OTP_RESEND_COOLDOWN_MS;
const OTP_DRY_RUN = validatedConfig.OTP_DRY_RUN;
const SESSION_CUSTOMER_TTL_MS = validatedConfig.SESSION_CUSTOMER_TTL_MS;
const SESSION_OWNER_TTL_MS = validatedConfig.SESSION_OWNER_TTL_MS;
const SESSION_ADMIN_TTL_MS = validatedConfig.SESSION_ADMIN_TTL_MS;

class MockProvider {
  constructor() { this.name = 'mock'; }
  async send(phone, code) {
    // Test-safe delivery: deliberately no network or external provider call.
    return { delivered: true, phone, code };
  }
}

class RestSmsAdapter {
  constructor() {
    this.name = 'rest-api';
    this.endpoint = validatedConfig.OTP_SMS_ENDPOINT;
    this.apiKey = validatedConfig.OTP_API_KEY;
    this.senderId = validatedConfig.OTP_SENDER_ID;
  }
  async send(phone, code) {
    if (!this.endpoint) {
      return { delivered: false, error: 'KOTAMITRA_OTP_SMS_ENDPOINT is not configured' };
    }
    try {
      const response = await fetch(this.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(this.apiKey ? { 'Authorization': `Bearer ${this.apiKey}`, 'X-API-Key': this.apiKey } : {})
        },
        body: JSON.stringify({
          phone,
          code,
          senderId: this.senderId,
          message: `Your KotaMitra verification code is ${code}. Valid for 5 minutes.`
        })
      });
      if (!response.ok) {
        return { delivered: false, error: `SMS gateway returned status ${response.status}` };
      }
      return { delivered: true };
    } catch (err) {
      return { delivered: false, error: err.message };
    }
  }
}

class UnconfiguredProvider {
  constructor() { this.name = 'unconfigured'; }
  async send() { return { delivered: false }; }
}

const SUBSCRIPTION_PLANS = [
  { id: 'plan_featured_monthly', name: 'Featured Listing', tier: 'featured', amount: 99900, currency: 'INR', interval: 'monthly', description: 'Top placement in search results and homepage spotlight.' },
  { id: 'plan_verified_annual', name: 'Verified Trust Badge', tier: 'verified', amount: 249900, currency: 'INR', interval: 'annually', description: 'Verified trust badge and priority customer support.' }
];

const PAYMENT_DRY_RUN = validatedConfig.PAYMENT_DRY_RUN;

async function createPaymentGatewayOrder(plan, businessId) {
  if (PAYMENT_DRY_RUN || !validatedConfig.RAZORPAY_KEY_ID || !validatedConfig.RAZORPAY_KEY_SECRET) {
    return { orderId: `order_mock_${crypto.randomUUID().slice(0, 12)}`, amount: plan.amount, currency: plan.currency };
  }
  const keyId = validatedConfig.RAZORPAY_KEY_ID;
  const keySecret = validatedConfig.RAZORPAY_KEY_SECRET;
  const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      'Authorization': `Basic ${auth}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      amount: plan.amount,
      currency: plan.currency,
      receipt: `rcpt_${businessId.slice(0, 8)}_${Date.now()}`
    })
  });
  if (!response.ok) {
    throw new Error(`Payment gateway error: status ${response.status}`);
  }
  const data = await response.json();
  return { orderId: data.id, amount: data.amount, currency: data.currency };
}

function verifyPaymentSignature(orderId, paymentId, signature) {
  if (PAYMENT_DRY_RUN || !validatedConfig.RAZORPAY_KEY_SECRET) {
    return true;
  }
  const keySecret = validatedConfig.RAZORPAY_KEY_SECRET;
  const generatedSignature = crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  return generatedSignature === signature;
}

function getOtpProvider() {
  const environment = validatedConfig.NODE_ENV;
  if ((environment === 'test' || environment === 'development' || environment === 'staging') && OTP_DRY_RUN) {
    return new MockProvider();
  }
  const providerType = validatedConfig.OTP_PROVIDER;
  if (providerType === 'rest-api' || providerType === 'configured') {
    const endpoint = validatedConfig.OTP_SMS_ENDPOINT;
    if (!endpoint) {
      if (environment === 'production' || environment === 'staging') {
        throw new Error('Configured OTP provider requires KOTAMITRA_OTP_SMS_ENDPOINT');
      }
      return new UnconfiguredProvider();
    }
    return new RestSmsAdapter();
  }
  if (environment === 'test' || environment === 'development') {
    return new MockProvider();
  }
  return new UnconfiguredProvider();
}

function assertOtpProviderConfiguration() {
  const environment = validatedConfig.NODE_ENV;
  const providerType = validatedConfig.OTP_PROVIDER;
  if ((environment === 'production' || environment === 'staging') && providerType && providerType !== 'mock') {
    const endpoint = validatedConfig.OTP_SMS_ENDPOINT;
    if (!endpoint) {
      throw new Error(`Production/Staging OTP provider '${providerType}' requires KOTAMITRA_OTP_SMS_ENDPOINT`);
    }
  }
}

function hashOtp(phone, otp) {
  return crypto.createHash('sha256').update(`${phone}:${otp}`).digest('hex');
}

function sessionTtl(type) {
  if (type === 'admin') return SESSION_ADMIN_TTL_MS;
  if (type === 'owner') return SESSION_OWNER_TTL_MS;
  return SESSION_CUSTOMER_TTL_MS;
}

function normalizeSession(session) {
  if (!session || typeof session !== 'object') return null;
  const type = session.type === 'admin' ? 'admin' : session.type === 'owner' ? 'owner' : 'customer';
  const parsedCreatedAt = parseTimestamp(session.createdAt);
  const createdAt = parsedCreatedAt === null ? Date.now() : parsedCreatedAt;
  const parsedExpiresAt = parseTimestamp(session.expiresAt);
  const expiresAt = parsedExpiresAt === null ? createdAt + sessionTtl(type) : parsedExpiresAt;
  return {
    ...session,
    type,
    createdAt,
    expiresAt,
    role: type,
    capabilities: Array.isArray(session.capabilities) ? session.capabilities : (type === 'admin' ? ['admin'] : [type])
  };
}

function getLiveSession(req) {
  const accessToken = token(req);
  const session = normalizeSession(sessions.get(accessToken));
  if (!session || session.expiresAt <= Date.now()) {
    if (accessToken && sessions.delete(accessToken)) saveAuthStore();
    return null;
  }
  sessions.set(accessToken, session);
  return session;
}

function loadAuthStore() {
  if (DB_BACKEND === 'sqlite' && db) {
    try {
      const { sessionsMap, otpsMap } = dbAdapter.readSessions(db);
      const now = Date.now();
      for (const [token, s] of sessionsMap.entries()) {
        if (s.expiresAt > now) sessions.set(token, normalizeSession(s));
      }
      for (const [phone, o] of otpsMap.entries()) {
        if (o.expiresAt > now && (o.attempts || 0) < OTP_MAX_ATTEMPTS) customerOtps.set(phone, o);
      }
    } catch (err) { console.error('Session load error (sqlite):', err.message); }
    return;
  }
  // json fallback
  try {
    if (fs.existsSync(SESSIONS_FILE)) {
      const raw = JSON.parse(fs.readFileSync(SESSIONS_FILE, 'utf8'));
      const now = Date.now();
      if (raw.sessions) {
        for (const [token, s] of Object.entries(raw.sessions)) {
          const type = s.type === 'admin' ? 'admin' : s.type === 'owner' ? 'owner' : 'customer';
          const createdAt = parseTimestamp(s.createdAt);
          const expiresAt = parseTimestamp(s.expiresAt);
          const effectiveExpiresAt = expiresAt === null
            ? (createdAt === null ? now : createdAt + sessionTtl(type))
            : expiresAt;
          if (effectiveExpiresAt > now) {
            sessions.set(token, normalizeSession({ ...s, createdAt: createdAt === null ? now : createdAt, expiresAt: effectiveExpiresAt }));
          }
        }
      }
      if (raw.customerOtps) {
        for (const [phone, o] of Object.entries(raw.customerOtps)) {
          if (o.expiresAt && o.expiresAt > now && (o.attempts || 0) < OTP_MAX_ATTEMPTS) {
            customerOtps.set(phone, o);
          }
        }
      }
    }
  } catch (err) { console.error('Session load error'); }
}

function saveAuthStore() {
  if (DB_BACKEND === 'sqlite' && db) {
    try { dbAdapter.writeSessions(db, sessions, customerOtps); }
    catch (err) { console.error('Session save error (sqlite):', err.message); }
    return;
  }
  // json fallback
  try {
    fs.mkdirSync(path.dirname(SESSIONS_FILE), { recursive: true });
    const sessObj = {};
    for (const [k, v] of sessions.entries()) sessObj[k] = v;
    const otpsObj = {};
    for (const [k, v] of customerOtps.entries()) otpsObj[k] = v;
    const tmpFile = `${SESSIONS_FILE}.tmp.${Date.now()}.${Math.random().toString(36).slice(2)}`;
    fs.writeFileSync(tmpFile, JSON.stringify({ sessions: sessObj, customerOtps: otpsObj }, null, 2));
    fs.renameSync(tmpFile, SESSIONS_FILE);
  } catch (err) { console.error('Session save error'); }
}

// IP-based Rate Limiter Store
const rateLimitMap = new Map();
function trustedProxyEnabled() {
  return validatedConfig.TRUSTED_PROXY;
}

function clientIp(req) {
  const socketIp = req.socket.remoteAddress || 'unknown';
  if (!trustedProxyEnabled()) return socketIp;
  const forwarded = req.headers['x-forwarded-for'];
  return (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '') || socketIp;
}

function checkRateLimit(req, res, actionKey, maxRequests, windowMs) {
  const ip = clientIp(req);
  const key = `${ip}:${actionKey}`;
  const now = Date.now();
  let record = rateLimitMap.get(key);
  if (!record || record.resetTime < now) {
    record = { count: 1, resetTime: now + windowMs };
    rateLimitMap.set(key, record);
    return true;
  }
  record.count++;
  if (record.count > maxRequests) {
    json(res, 429, { error: 'Too many requests, please try again later.' });
    return false;
  }
  return true;
}

const VALID_CATEGORIES = new Set([
  'Tiffin & Food', 'PG & Hostel', 'Laundry', 'Repairs', 'Tutors', 'Salon & Beauty', 'Printing', 'Bakery & Cakes', 'Cleaning', 'Packers & Movers', 'Tailor & Boutique', 'Shopping & Retail', 'Property: Buy/Rent/Sell', 'Land & Plots', 'Houses & Flats', 'Commercial Property', 'Vehicles', 'Agriculture', 'Travel & Tourism', 'Healthcare', 'Jobs',
  'Shopping & Retail', 'Property & Real Estate', 'Food & Restaurants', 'Grocery & Daily Needs', 'Healthcare & Medical', 'Education & Coaching', 'Jobs & Careers', 'Vehicles & Auto', 'Home Services & Repairs', 'Beauty & Wellness', 'Travel & Tourism', 'Agriculture & Farming', 'Tailoring & Laundry', 'Printing & Business Services'
]);
const PHONE_PATTERN = /^[6-9]\d{9}$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function text(value) { return typeof value === 'string' ? value.trim() : null; }
function parseTimestamp(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const numeric = Number(value);
    if (Number.isFinite(numeric)) return numeric;
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}
function normalizePhone(value) {
  if (typeof value !== 'string' || !/^[+()\-\s\d]+$/.test(value.trim())) return null;
  const digits = value.replace(/\D/g, '');
  const phone = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
  return PHONE_PATTERN.test(phone) ? phone : null;
}
function validationError(message) { const error = new Error(message); error.statusCode = 400; return error; }
function loadLocations() { return JSON.parse(fs.readFileSync(LOCATIONS_FILE, 'utf8')); }
function findLocation(input) {
  const locations = loadLocations();
  const region = (locations.regions || []).find(item => item.name === input.state);
  const city = region?.cities?.find(item => item.name === input.city);
  return { region, city };
}
function calculateDistanceKm(lat1, lon1, lat2, lon2) {
  if (lat1 === null || lon1 === null || lat2 === null || lon2 === null || lat2 === undefined || lon2 === undefined || isNaN(lat1) || isNaN(lon1) || isNaN(lat2) || isNaN(lon2)) return null;
  const toRad = x => x * Math.PI / 180;
  const R = 6371; // Earth radius in km
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}
function validateBusinessInput(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw validationError('Request body must be a JSON object');
  const name = text(input.name); const category = text(input.category); const ownerName = text(input.ownerName); const address = text(input.address); const description = input.description === undefined ? '' : text(input.description);
  const latitude = input.latitude === undefined || input.latitude === '' || input.latitude === null ? null : Number(input.latitude);
  const longitude = input.longitude === undefined || input.longitude === '' || input.longitude === null ? null : Number(input.longitude);
  if (latitude !== null && (!Number.isFinite(latitude) || latitude < -90 || latitude > 90)) throw validationError('Latitude must be between -90 and 90');
  if (longitude !== null && (!Number.isFinite(longitude) || longitude < -180 || longitude > 180)) throw validationError('Longitude must be between -180 and 180');

  if (!name || name.length < 2 || name.length > 100) throw validationError('Business name must be 2 to 100 characters');
  if (!category || !VALID_CATEGORIES.has(category)) throw validationError('Select a valid business category');
  if (!ownerName || ownerName.length < 2 || ownerName.length > 100) throw validationError('Owner name must be 2 to 100 characters');
  const phone = normalizePhone(input.phone); if (!phone) throw validationError('Enter a valid Indian 10 digit mobile number');
  const whatsapp = input.whatsapp === undefined || input.whatsapp === '' ? '' : normalizePhone(input.whatsapp); if (input.whatsapp !== undefined && input.whatsapp !== '' && !whatsapp) throw validationError('WhatsApp number must be a valid Indian 10 digit mobile number');
  const state = text(input.state); const city = text(input.city); const area = input.area === undefined || input.area === '' ? '' : text(input.area);
  const { region, city: selectedCity } = findLocation({ state, city });
  if (!region) throw validationError('Select a valid State / UT');
  if (!selectedCity) throw validationError('Select a valid city for the selected State / UT');
  if (area && !(selectedCity.areas || []).includes(area)) throw validationError('Select a valid area for the selected city');
  if (!address || address.length < 5 || address.length > 300) throw validationError('Address must be 5 to 300 characters');
  if (description === null || description.length > 1000) throw validationError('Description must be at most 1000 characters');
  const rawProducts = input.products === undefined ? [] : (Array.isArray(input.products) ? input.products : typeof input.products === 'string' ? input.products.split(',') : []);
  if (rawProducts.length > 50) throw validationError('A business can have at most 50 products');
  const products = rawProducts.map(p => {
    const product = typeof p === 'object' && p !== null ? p : { name: p, price: 0 };
    const productName = text(product.name);
    const productPrice = product.price === undefined || product.price === '' ? 0 : Number(product.price);
    if (!productName || productName.length > 200) throw validationError('Product names must be 1 to 200 characters');
    if (!Number.isFinite(productPrice) || productPrice < 0) throw validationError('Product prices must be finite and non-negative');
    return { name: productName, price: productPrice };
  });
  const pricing = input.pricing === undefined ? '' : text(input.pricing);
  const images = input.images === undefined ? [] : (Array.isArray(input.images) ? input.images.map(i => text(i)).filter(Boolean) : typeof input.images === 'string' ? input.images.split(',').map(i => i.trim()).filter(Boolean) : []);
  return { ...input, name, category, ownerName, phone, whatsapp, state, city, area, address, description, products, pricing, images, latitude, longitude };
}
function validateEnquiryInput(input, data) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw validationError('Request body must be a JSON object');
  const businessId = text(input.businessId); const customerName = text(input.customerName); const customerPhone = normalizePhone(input.customerPhone); const message = text(input.message);
  if (!businessId || !UUID_PATTERN.test(businessId)) throw validationError('Enter a valid business ID');
  const business = (Array.isArray(data.businesses) ? data.businesses : []).find(item => item.id === businessId);
  if (!business) throw validationError('Business not found');
  if (business.status !== 'approved') throw validationError('This business is not currently accepting enquiries');
  if (!customerName || customerName.length < 2 || customerName.length > 100) throw validationError('Customer name must be 2 to 100 characters');
  if (!customerPhone) throw validationError('Enter a valid Indian 10 digit mobile number');
  if (!message || message.length < 5 || message.length > 1000) throw validationError('Message must be 5 to 1000 characters');
  return { businessId, customerName, customerPhone, message };
}

function validateReviewInput(input, data) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw validationError('Request body must be a JSON object');
  const businessId = text(input.businessId);
  const rating = Number(input.rating);
  const comment = text(input.comment);

  if (!businessId || !UUID_PATTERN.test(businessId)) throw validationError('Enter a valid business ID');
  const business = (Array.isArray(data.businesses) ? data.businesses : []).find(item => item.id === businessId);
  if (!business) throw validationError('Business not found');
  if (business.status !== 'approved') throw validationError('Reviews can only be submitted for approved businesses');

  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw validationError('Rating must be an integer between 1 and 5');
  if (!comment || comment.length < 5 || comment.length > 500) throw validationError('Review comment must be 5 to 500 characters');

  return { businessId, rating, comment };
}

function validateCatalogItemInput(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw validationError('Request body must be a JSON object');
  const name = text(input.name);
  if (!name || name.length < 1 || name.length > 150) throw validationError('Item name must be 1 to 150 characters');
  const description = input.description === undefined ? '' : text(input.description);
  if (description === null || description.length > 500) throw validationError('Description must be at most 500 characters');
  const price = input.price === undefined ? 0 : Number(input.price);
  if (!Number.isFinite(price) || price < 0 || price > 10000000) throw validationError('Price must be a non-negative number up to 1,00,00,000');
  const category = input.category === undefined ? '' : text(input.category);
  if (category === null || category.length > 80) throw validationError('Category must be at most 80 characters');
  const inStock = input.inStock === undefined ? true : Boolean(input.inStock);
  const stockQuantity = input.stockQuantity === undefined ? 0 : Number(input.stockQuantity);
  if (!Number.isInteger(stockQuantity) || stockQuantity < 0 || stockQuantity > 1000000) throw validationError('Stock quantity must be a non-negative integer');
  const trackStock = input.trackStock === undefined ? false : Boolean(input.trackStock);
  const lowStockThreshold = input.lowStockThreshold === undefined ? 5 : Number(input.lowStockThreshold);
  if (!Number.isInteger(lowStockThreshold) || lowStockThreshold < 0 || lowStockThreshold > 100000) throw validationError('Low stock threshold must be a non-negative integer');
  const imageUrl = input.imageUrl === undefined ? '' : text(input.imageUrl);
  if (imageUrl === null || imageUrl.length > 500) throw validationError('Image URL must be at most 500 characters');
  if (imageUrl && !/^https?:\/\/|^\/uploads\//.test(imageUrl)) throw validationError('Image URL must start with http://, https://, or /uploads/');

  const ITEM_TYPES = new Set(['goods', 'service']);
  const ITEM_STATUSES = new Set(['draft', 'submitted', 'approved', 'published', 'rejected', 'archived']);
  const TAX_SLABS = new Set([0, 5, 12, 18, 28]);
  const type = input.type === undefined ? 'goods' : text(input.type);
  if (!ITEM_TYPES.has(type)) throw validationError('Item type must be goods or service');
  const status = input.status === undefined ? 'published' : text(input.status);
  if (!ITEM_STATUSES.has(status)) throw validationError('Invalid catalog item status');
  const sku = input.sku === undefined ? '' : text(input.sku);
  if (sku === null || sku.length > 64) throw validationError('SKU must be at most 64 characters');
  const barcode = input.barcode === undefined ? '' : text(input.barcode);
  if (barcode === null || barcode.length > 64) throw validationError('Barcode must be at most 64 characters');
  const hsnSac = input.hsnSac === undefined ? '' : text(input.hsnSac);
  if (hsnSac === null || (hsnSac && !/^\d{4,8}$/.test(hsnSac))) throw validationError('HSN/SAC must be 4 to 8 digits');
  const taxPercent = input.taxPercent === undefined ? 0 : Number(input.taxPercent);
  if (!TAX_SLABS.has(taxPercent)) throw validationError('Tax percent must be one of 0, 5, 12, 18, 28');
  const wholesalePrice = input.wholesalePrice === undefined ? 0 : Number(input.wholesalePrice);
  if (!Number.isFinite(wholesalePrice) || wholesalePrice < 0 || wholesalePrice > 10000000) throw validationError('Wholesale price must be a non-negative number up to 1,00,00,000');
  const bulkPrice = input.bulkPrice === undefined ? 0 : Number(input.bulkPrice);
  if (!Number.isFinite(bulkPrice) || bulkPrice < 0 || bulkPrice > 10000000) throw validationError('Bulk price must be a non-negative number up to 1,00,00,000');
  const moq = input.moq === undefined ? 1 : Number(input.moq);
  if (!Number.isInteger(moq) || moq < 1 || moq > 100000) throw validationError('Minimum order quantity must be an integer of at least 1');
  const branchId = input.branchId === undefined ? '' : text(input.branchId);
  if (branchId === null || (branchId && !UUID_PATTERN.test(branchId))) throw validationError('Enter a valid branch ID');

  let serviceConfig = {};
  if (type === 'service') {
    const cfg = input.serviceConfig && typeof input.serviceConfig === 'object' && !Array.isArray(input.serviceConfig) ? input.serviceConfig : {};
    const durationMinutes = cfg.durationMinutes === undefined ? 30 : Number(cfg.durationMinutes);
    if (!Number.isInteger(durationMinutes) || durationMinutes < 0 || durationMinutes > 1440) throw validationError('Service duration must be 0 to 1440 minutes');
    const locationType = cfg.locationType === undefined ? 'on_site' : text(cfg.locationType);
    if (!new Set(['on_site', 'doorstep']).has(locationType)) throw validationError('Service location must be on_site or doorstep');
    const VALID_RATE_TYPES = new Set(['fixed', 'hourly', 'per_session', 'monthly', 'on_request']);
    const rateType = cfg.rateType === undefined ? 'fixed' : text(cfg.rateType);
    if (!VALID_RATE_TYPES.has(rateType)) throw validationError('Invalid rate type');
    const rawServiceAreas = cfg.serviceAreas === undefined ? [] : (Array.isArray(cfg.serviceAreas) ? cfg.serviceAreas : typeof cfg.serviceAreas === 'string' ? cfg.serviceAreas.split(',').map(s => s.trim()).filter(Boolean) : []);
    if (rawServiceAreas.length > 20) throw validationError('At most 20 service areas allowed');
    const serviceAreas = rawServiceAreas.map(s => text(s)).filter(Boolean);
    serviceConfig = { durationMinutes, locationType, rateType, serviceAreas, bookingEnabled: Boolean(cfg.bookingEnabled ?? true), prepaymentRequired: Boolean(cfg.prepaymentRequired) };
  }

  const attributes = input.attributes && typeof input.attributes === 'object' && !Array.isArray(input.attributes) ? input.attributes : {};
  const safeAttributes = {};
  for (const [key, value] of Object.entries(attributes).slice(0, 30)) {
    const cleanKey = text(key);
    const cleanValue = text(value);
    if (cleanKey && cleanKey.length <= 40 && cleanValue !== null && cleanValue.length <= 200) safeAttributes[cleanKey] = cleanValue;
  }

  const variants = [];
  if (input.variants !== undefined) {
    if (!Array.isArray(input.variants)) throw validationError('Variants must be an array');
    if (input.variants.length > 50) throw validationError('A product can have at most 50 variants');
    const seenSku = new Set();
    for (const variant of input.variants) {
      if (!variant || typeof variant !== 'object' || Array.isArray(variant)) throw validationError('Each variant must be an object');
      const variantName = text(variant.name);
      if (!variantName || variantName.length > 150) throw validationError('Variant name must be 1 to 150 characters');
      const variantSku = variant.sku === undefined ? '' : text(variant.sku);
      if (variantSku === null || variantSku.length > 64) throw validationError('Variant SKU must be at most 64 characters');
      if (variantSku) {
        const key = variantSku.toLowerCase();
        if (seenSku.has(key)) throw validationError('Duplicate variant SKU: ' + variantSku);
        seenSku.add(key);
      }
      const variantBarcode = variant.barcode === undefined ? '' : text(variant.barcode);
      if (variantBarcode === null || variantBarcode.length > 64) throw validationError('Variant barcode must be at most 64 characters');
      const variantPrice = variant.price === undefined ? price : Number(variant.price);
      if (!Number.isFinite(variantPrice) || variantPrice < 0 || variantPrice > 10000000) throw validationError('Variant price must be a non-negative number up to 1,00,00,000');
      const variantStock = variant.stockQuantity === undefined ? 0 : Number(variant.stockQuantity);
      if (!Number.isInteger(variantStock) || variantStock < 0 || variantStock > 1000000) throw validationError('Variant stock must be a non-negative integer');
      const variantImage = variant.imageUrl === undefined ? '' : text(variant.imageUrl);
      if (variantImage === null || variantImage.length > 500) throw validationError('Variant image URL must be at most 500 characters');
      if (variantImage && !/^https?:\/\/|^\/uploads\//.test(variantImage)) throw validationError('Variant image URL must start with http://, https://, or /uploads/');
      const attributes = variant.attributes && typeof variant.attributes === 'object' && !Array.isArray(variant.attributes) ? variant.attributes : {};
      const safeAttributes = {};
      for (const [key, value] of Object.entries(attributes).slice(0, 20)) {
        const cleanKey = text(key);
        const cleanValue = text(value);
        if (cleanKey && cleanKey.length <= 40 && cleanValue !== null && cleanValue.length <= 80) safeAttributes[cleanKey] = cleanValue;
      }
      variants.push({
        id: UUID_PATTERN.test(String(variant.id || '')) ? String(variant.id) : crypto.randomUUID(),
        name: variantName, sku: variantSku, barcode: variantBarcode, price: variantPrice,
        stockQuantity: variantStock, imageUrl: variantImage, attributes: safeAttributes
      });
    }
  }

  const media = [];
  if (input.media !== undefined) {
    if (!Array.isArray(input.media)) throw validationError('Media must be an array');
    if (input.media.length > 12) throw validationError('A product can have at most 12 media items');
    for (const entry of input.media) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw validationError('Each media entry must be an object');
      const mediaType = entry.mediaType === undefined ? 'image' : text(entry.mediaType);
      if (!new Set(['image', 'video']).has(mediaType)) throw validationError('Media type must be image or video');
      const mediaUrl = text(entry.url);
      if (!mediaUrl || mediaUrl.length > 500 || !/^https?:\/\/|^\/uploads\//.test(mediaUrl)) throw validationError('Media URL must start with http://, https://, or /uploads/');
      media.push({ id: UUID_PATTERN.test(String(entry.id || '')) ? String(entry.id) : crypto.randomUUID(), mediaType, url: mediaUrl, isPrimary: Boolean(entry.isPrimary) });
    }
  }

  return {
    name, description, price, category, inStock, stockQuantity, trackStock, lowStockThreshold, imageUrl,
    type, status, sku, barcode, hsnSac, taxPercent, wholesalePrice, bulkPrice, moq, branchId, serviceConfig, variants, media, attributes: safeAttributes
  };
}

function recalculateBusinessRating(businessId, data) {
  const business = (data.businesses || []).find(b => b.id === businessId);
  if (!business) return;
  const approvedReviews = (data.reviews || []).filter(r => r.businessId === businessId && r.status === 'approved');
  const totalReviews = approvedReviews.length;
  if (totalReviews === 0) {
    business.rating = 'New';
    business.reviewCount = 0;
  } else {
    const sum = approvedReviews.reduce((acc, r) => acc + r.rating, 0);
    business.rating = Number((sum / totalReviews).toFixed(1));
    business.reviewCount = totalReviews;
  }
}

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });
fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
fs.mkdirSync(path.dirname(SESSIONS_FILE), { recursive: true });
if (!fs.existsSync(DATA_FILE)) fs.writeFileSync(DATA_FILE, JSON.stringify({ businesses: [] }, null, 2));

// Initialise the DB backend before loading sessions
if (DB_BACKEND === 'sqlite') {
  db = dbAdapter.initDb(DB_PATH);
}

loadAuthStore();

if (process.env.TEST_EXIT_ON_STARTUP === 'true') {
  process.exit(0);
}

function isDemoMode(req, url) {
  if (!req || !url) return validatedConfig.DEMO_MODE;
  return validatedConfig.DEMO_MODE ||
         req.headers['x-demo-mode'] === 'true' ||
         url.searchParams.get('demo') === 'true';
}

function getDataFilePath(req, url) {
  if (isDemoMode(req, url)) {
    if (validatedConfig.DATA_FILE_EXPLICIT && validatedConfig.DEMO_DATA_FILE) return validatedConfig.DEMO_DATA_FILE;
    if (fs.existsSync(DEMO_FILE)) return DEMO_FILE;
    throw new Error('Demo mode requires a dedicated demo data file');
  }
  return validatedConfig.DATA_FILE || DATA_FILE;
}

function readData(req, url) {
  if (DB_BACKEND === 'sqlite' && db) {
    const data = dbAdapter.readData(db);
    data.enquiries = data.enquiries || [];
    return data;
  }
  // json fallback
  const file = getDataFilePath(req, url);
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  data.enquiries = data.enquiries || [];
  return data;
}

function writeData(data, req, url) {
  if (DB_BACKEND === 'sqlite' && db) {
    dbAdapter.writeData(data, db);
    return;
  }
  // json fallback
  const file = getDataFilePath(req, url);
  if (file === DEFAULT_DATA_FILE && isDemoMode(req, url)) {
    throw new Error('SAFETY ABORT: Attempted to write to real data in Demo Mode!');
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmpFile = `${file}.tmp.${Date.now()}.${Math.random().toString(36).slice(2)}`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2));
  fs.renameSync(tmpFile, file);
}
function setSecurityHeaders(res) {
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: https:; connect-src 'self';");
  res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
}

function allowedOrigins() {
  return String(validatedConfig.ALLOWED_ORIGINS || 'http://localhost:4100')
    .split(',').map(origin => origin.trim()).filter(Boolean);
}

function applyCors(req, res) {
  const origin = req.headers.origin;
  if (!origin) return;
  if (allowedOrigins().includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-CSRF-Token');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,OPTIONS');
  }
}

function json(res, status, body, req = null) {
  if (res.headersSent) return;
  setSecurityHeaders(res);
  applyCors(req || res.__request, res);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}
function body(req) {
  return new Promise((resolve, reject) => {
    const contentType = String(req.headers['content-type'] || '').toLowerCase();
    if (req.method !== 'GET' && req.method !== 'HEAD' && contentType && !contentType.startsWith('application/json') && !contentType.startsWith('multipart/form-data')) {
      const error = validationError('Content-Type must be application/json');
      error.statusCode = 415;
      reject(error);
      return;
    }
    let raw = '';
    let tooLarge = false;
    req.on('data', chunk => {
      raw += chunk;
      if (raw.length > 1000000 && !tooLarge) {
        tooLarge = true;
        const error = validationError('Request body is too large');
        error.statusCode = 413;
        reject(error);
        req.resume();
      }
    });
    req.on('end', () => {
      if (tooLarge) return;
      try { resolve(raw ? JSON.parse(raw) : {}); } catch { reject(new Error('Invalid JSON')); }
    });
    req.on('error', reject);
  });
}
function parseCookies(req) {
  const list = {};
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return list;
  cookieHeader.split(';').forEach(cookie => {
    const parts = cookie.split('=');
    if (parts.length >= 2) {
      const name = parts[0].trim();
      const val = parts.slice(1).join('=').trim();
      list[name] = decodeURIComponent(val);
    }
  });
  return list;
}

function setSessionCookie(res, tokenValue, maxAgeMs = SESSION_CUSTOMER_TTL_MS) {
  const secureFlag = (validatedConfig.NODE_ENV === 'production' || validatedConfig.NODE_ENV === 'staging') ? '; Secure' : '';
  const maxAgeSec = Math.floor(maxAgeMs / 1000);
  res.setHeader('Set-Cookie', `kotamitra_session=${tokenValue}; HttpOnly; Path=/; SameSite=Strict; Max-Age=${maxAgeSec}${secureFlag}`);
}

function clearSessionCookie(res) {
  const secureFlag = (validatedConfig.NODE_ENV === 'production' || validatedConfig.NODE_ENV === 'staging') ? '; Secure' : '';
  res.setHeader('Set-Cookie', `kotamitra_session=; HttpOnly; Path=/; SameSite=Strict; Max-Age=0${secureFlag}`);
}

function token(req) {
  const value = req.headers.authorization || '';
  if (value.startsWith('Bearer ')) return value.slice(7);
  const cookies = parseCookies(req);
  return cookies['kotamitra_session'] || '';
}

function validateCsrfOrOrigin(req, res) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return true;
  const origin = req.headers.origin;
  const cookies = parseCookies(req);
  // If request uses cookie authentication for a state-changing method, validate Origin header
  if (cookies['kotamitra_session']) {
    if (!origin || !allowedOrigins().includes(origin)) {
      // In test mode, allow the request if it's from localhost:PORT
      if (validatedConfig.NODE_ENV === 'test' && origin && origin.startsWith('http://localhost:')) {
        return true;
      }
      json(res, 403, { error: 'CSRF validation failed: Invalid or missing Origin' });
      return false;
    }
  }
  return true;
}

function requireAdmin(req, res) { const session = getLiveSession(req); if (!session || session.role !== 'admin') { json(res, 401, { error: 'Admin login required' }); return false; } return true; }
function requireOwner(req, res) {
  const session = getLiveSession(req);
  if (!session || !session.phone || session.role !== 'owner' || session.type !== 'owner' || !Array.isArray(session.capabilities) || !session.capabilities.includes('owner')) {
    json(res, 401, { error: 'Owner login required' });
    return null;
  }
  return session;
}
function requireCustomer(req, res) { const session = getLiveSession(req); if (!session || !session.phone || !['customer', 'owner'].includes(session.role)) { json(res, 401, { error: 'Customer login required' }); return null; } return session; }
function validateOrderInput(input, data, session) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw validationError('Request body must be a JSON object');
  const businessId = text(input.businessId);
  const customerName = text(input.customerName);
  const customerPhone = session?.phone || normalizePhone(input.customerPhone);
  const items = Array.isArray(input.items) ? input.items : [];
  const deliveryAddress = text(input.deliveryAddress);

  if (items.length > 50) throw validationError('Order cannot contain more than 50 items');

  if (!businessId || !UUID_PATTERN.test(businessId)) throw validationError('Enter a valid business ID');
  const business = (Array.isArray(data.businesses) ? data.businesses : []).find(item => item.id === businessId);
  if (!business) throw validationError('Business not found');
  if (business.status !== 'approved') throw validationError('This business is not currently accepting orders');
  if (!customerName || customerName.length < 2 || customerName.length > 100) throw validationError('Customer name must be 2 to 100 characters');
  if (!customerPhone) throw validationError('Enter a valid Indian 10 digit mobile number');
  if (!deliveryAddress || deliveryAddress.length < 5 || deliveryAddress.length > 300) throw validationError('Delivery address must be 5 to 300 characters');
  if (items.length === 0) throw validationError('Order must contain at least one item');

  // Server-side trusted price calculation & item validation (Prevents price manipulation)
  let calculatedTotal = 0;
  const validatedItems = items.map(item => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw validationError('Each order item must be an object');
    const itemName = text(item.name);
    const qty = Number(item.quantity === undefined ? 1 : item.quantity);
    if (!itemName || itemName.length > 200 || !Number.isInteger(qty) || qty < 1 || qty > 100) throw validationError('Invalid item name or quantity');

    let unitPrice = Number(item.price === undefined ? 0 : item.price);
    if (!Number.isFinite(unitPrice) || unitPrice < 0) unitPrice = 0;

    if (Array.isArray(business.products) || (data.catalog && data.catalog[businessId])) {
      const bizProducts = Array.isArray(business.products) ? business.products : [];
      const catalogItems = (data.catalog && data.catalog[businessId]) ? data.catalog[businessId] : [];
      const found = [...bizProducts, ...catalogItems].find(p => {
        const catalogName = typeof p === 'object' && p !== null ? p.name : p;
        return typeof catalogName === 'string' && catalogName.toLowerCase() === itemName.toLowerCase();
      });
      if (!found) throw validationError('Order item is not available in this business catalog');
      const catalogPrice = typeof found === 'object' && found !== null ? Number(found.price) : 0;
      if (Number.isFinite(catalogPrice) && catalogPrice >= 0) unitPrice = catalogPrice;
    }

    calculatedTotal += unitPrice * qty;
    if (!Number.isFinite(calculatedTotal)) throw validationError('Order total is invalid');
    return { name: itemName, price: unitPrice, quantity: qty };
  });

  return { businessId, customerName, customerPhone, items: validatedItems, totalAmount: calculatedTotal, deliveryAddress };
}
const ORDER_STATUSES = ['pending', 'confirmed', 'processing', 'ready', 'dispatched', 'delivered', 'cancelled', 'returned'];
const ORDER_TRANSITIONS = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['processing', 'cancelled'],
  processing: ['ready', 'cancelled'],
  ready: ['dispatched', 'cancelled'],
  dispatched: ['delivered', 'returned'],
  delivered: ['returned'],
  cancelled: [],
  returned: []
};
function appendOrderStatus(order, status, actor, reason) {
  const now = new Date().toISOString();
  order.statusHistory = Array.isArray(order.statusHistory) ? order.statusHistory : [];
  order.statusHistory.push({ status, changedBy: actor, changedAt: now, reason: reason || '' });
  order.status = status;
  order.statusChangedBy = actor;
  order.statusChangedAt = now;
  order.updatedAt = now;
}
function resolveEnquiries(enquiries, businesses) {
  const byId = new Map((Array.isArray(businesses) ? businesses : []).map(business => [String(business.id), business]));
  return (Array.isArray(enquiries) ? enquiries : []).map(enquiry => {
    const business = byId.get(String(enquiry.businessId));
    return { ...enquiry, businessDetails: business ? { name: business.name || 'Unnamed business', category: business.category || '', area: business.area || '' } : null };
  });
}

const server = http.createServer(async (req, res) => {
  res.__request = req;
  if (!validateCsrfOrOrigin(req, res)) return;
  if (req.method === 'OPTIONS') {
    applyCors(req, res);
    return json(res, 204, {}, req);
  }
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    if (req.method === 'GET' && url.pathname === '/api/health') return json(res, 200, {
      ok: true,
      service: 'KotaMitra backend',
      env: validatedConfig.NODE_ENV,
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      activeSessions: sessions.size
    });
    if (req.method === 'GET' && url.pathname === '/api/areas') return json(res, 200, JSON.parse(fs.readFileSync(AREAS_FILE, 'utf8')));
    if (req.method === 'GET' && url.pathname === '/api/locations') return json(res, 200, loadLocations());
    if (req.method === 'GET' && url.pathname === '/api/locations/autocomplete') {
      const q = (url.searchParams.get('q') || '').toLowerCase().trim();
      const locs = loadLocations();
      const results = [];
      for (const region of (locs.regions || [])) {
        for (const city of (region.cities || [])) {
          if (!q || city.name.toLowerCase().includes(q) || region.name.toLowerCase().includes(q)) {
            results.push({ city: city.name, state: region.name, type: region.type });
          }
          for (const area of (city.areas || [])) {
            if (!q || area.toLowerCase().includes(q)) {
              results.push({ area, city: city.name, state: region.name, type: 'AREA' });
            }
          }
        }
      }
      return json(res, 200, { results: results.slice(0, 20) });
    }
    if (req.method === 'GET' && url.pathname === '/api/search/unified') {
      const q = (url.searchParams.get('q') || '').toLowerCase().trim();
      const state = url.searchParams.get('state') || '';
      const city = url.searchParams.get('city') || '';
      const area = url.searchParams.get('area') || '';
      const data = readData(req, url);

      const matchedBusinesses = (data.businesses || []).filter(b => {
        if (b.status !== 'approved') return false;
        if (state && b.state !== state) return false;
        if (city && b.city !== city) return false;
        if (area && b.area !== area) return false;
        if (!q) return true;
        const searchBlob = `${b.name} ${b.category} ${b.area} ${b.city || ''} ${b.state || ''} ${b.description || ''} ${JSON.stringify(b.products || '')}`.toLowerCase();
        return searchBlob.includes(q);
      });

      const matchedProducts = [];
      for (const b of matchedBusinesses) {
        if (Array.isArray(b.products)) {
          for (const p of b.products) {
            const pName = typeof p === 'object' && p !== null ? String(p.name || '') : String(p);
            const businessName = String(b.name || '');
            if (!q || pName.toLowerCase().includes(q) || businessName.toLowerCase().includes(q)) {
              matchedProducts.push({
                businessId: b.id,
                businessName: b.name,
                cityName: b.city,
                stateName: b.state,
                productName: pName,
                price: typeof p === 'object' && p !== null ? p.price : 0
              });
            }
          }
        }
      }

      const publicBusinesses = matchedBusinesses.map(({ ownerName, phone, ...bus }) => bus);
      return json(res, 200, { query: q, businesses: publicBusinesses, products: matchedProducts });
    }
    if (req.method === 'GET' && url.pathname === '/api/categories') return json(res, 200, JSON.parse(fs.readFileSync(CATEGORIES_FILE, 'utf8')));
    if (req.method === 'GET' && url.pathname === '/api/businesses') {
      const status = url.searchParams.get('status') || 'approved';
      if (status !== 'approved' && !requireAdmin(req, res)) return;
      const data = readData(req, url);
      const q = (url.searchParams.get('q') || '').toLowerCase();
      const categoryFilter = url.searchParams.get('category') || '';
      const area = url.searchParams.get('area') || 'all';
      const cityFilter = url.searchParams.get('city') || '';
      const stateFilter = url.searchParams.get('state') || '';
      const latParam = url.searchParams.get('lat');
      const lngParam = url.searchParams.get('lng');
      const radiusParam = url.searchParams.get('radius');
      const userLat = latParam !== null && latParam !== '' ? Number(latParam) : null;
      const userLng = lngParam !== null && lngParam !== '' ? Number(lngParam) : null;
      const maxRadius = radiusParam !== null && radiusParam !== '' ? Number(radiusParam) : null;

      let businesses = data.businesses.filter(b => {
        if (status !== 'all' && b.status !== status) return false;
        if (categoryFilter && b.category !== categoryFilter) return false;
        if (stateFilter && b.state !== stateFilter) return false;
        if (cityFilter && b.city !== cityFilter) return false;
        if (area !== 'all' && b.area !== area) return false;
        if (q && !`${b.name} ${b.category} ${b.area} ${b.city || ''} ${b.state || ''} ${b.description || ''}`.toLowerCase().includes(q)) return false;

        if (userLat !== null && userLng !== null && b.latitude !== undefined && b.latitude !== null && b.longitude !== undefined && b.longitude !== null) {
          const dist = calculateDistanceKm(userLat, userLng, b.latitude, b.longitude);
          b.distanceKm = dist;
          if (maxRadius !== null && dist > maxRadius) return false;
        } else {
          b.distanceKm = undefined;
        }
        return true;
      });

      if (userLat !== null && userLng !== null) {
        businesses.sort((a, b) => {
          const distA = a.distanceKm !== undefined && a.distanceKm !== null ? a.distanceKm : Infinity;
          const distB = b.distanceKm !== undefined && b.distanceKm !== null ? b.distanceKm : Infinity;
          return distA - distB;
        });
      }

      const publicBusinesses = status === 'approved' ? businesses.map(({ ownerName, phone, ...business }) => business) : businesses;
      return json(res, 200, { businesses: publicBusinesses });
    }
    if (req.method === 'POST' && url.pathname === '/api/auth/request-otp') {
      if (!checkRateLimit(req, res, 'request-otp', 10, 60000)) return;
      const input = await body(req); const phone = normalizePhone(String(input.phone || ''));
      if (!phone) return json(res, 400, { error: 'Enter a valid 10 digit mobile number' });
      const existing = customerOtps.get(phone);
      if (existing && existing.cooldownUntil > Date.now()) return json(res, 429, { error: 'Please wait before requesting another OTP' });
      const provider = getOtpProvider();
      const environment = validatedConfig.NODE_ENV;
      const development = environment === 'development' || environment === 'test';
      const otp = development ? (validatedConfig.OTP_DEV_CODE || '123456') : crypto.randomInt(100000, 999999).toString();
      const delivery = await provider.send(phone, otp);
      if (!delivery.delivered) return json(res, 503, { error: 'OTP delivery is not configured' });
      customerOtps.set(phone, {
        otpHash: hashOtp(phone, otp),
        expiresAt: Date.now() + OTP_TTL_MS,
        cooldownUntil: Date.now() + OTP_RESEND_COOLDOWN_MS,
        attempts: 0
      });
      saveAuthStore();
      return json(res, 200, { ok: true, message: 'OTP sent successfully', ...(development ? { developmentOtp: otp } : {}) });
    }
    if (req.method === 'POST' && url.pathname === '/api/auth/verify-otp') {
      const input = await body(req); const phone = normalizePhone(String(input.phone || '')); const record = customerOtps.get(phone);
      if (!phone || !record || record.expiresAt < Date.now() || record.attempts >= OTP_MAX_ATTEMPTS) return json(res, 401, { error: 'Invalid or expired OTP' });
      const suppliedOtp = String(input.otp || '');
      if (!/^\d{6}$/.test(suppliedOtp) || hashOtp(phone, suppliedOtp) !== record.otpHash) {
        record.attempts += 1;
        if (record.attempts >= OTP_MAX_ATTEMPTS) customerOtps.delete(phone);
        saveAuthStore();
        return json(res, 401, { error: 'Invalid or expired OTP' });
      }
      customerOtps.delete(phone);
      const accessToken = crypto.randomBytes(32).toString('hex');
      const authData = readData(req, url);
      const claimedBusiness = (authData.businesses || []).some(business => business.phone === phone && business.ownerClaimed === true);
      const sessionType = claimedBusiness ? 'owner' : 'customer';
      const session = normalizeSession({ phone, type: sessionType, createdAt: Date.now(), capabilities: claimedBusiness ? ['owner'] : ['customer'] });
      sessions.set(accessToken, session);
      saveAuthStore();
      setSessionCookie(res, accessToken, sessionType === 'owner' ? SESSION_OWNER_TTL_MS : SESSION_CUSTOMER_TTL_MS);
      return json(res, 200, { accessToken, customer: { phone }, role: sessionType }, req);
    }
    if (req.method === 'POST' && url.pathname === '/api/admin/login') {
      if (!checkRateLimit(req, res, 'admin-login', 10, 60000)) return;
      const input = await body(req);
      if (input.email !== ADMIN_EMAIL || input.password !== ADMIN_PASSWORD) return json(res, 401, { error: 'Invalid admin credentials' });
      const accessToken = crypto.randomBytes(32).toString('hex');
      sessions.set(accessToken, normalizeSession({ email: ADMIN_EMAIL, type: 'admin', createdAt: Date.now(), capabilities: ['admin'] }));
      saveAuthStore();
      setSessionCookie(res, accessToken, SESSION_ADMIN_TTL_MS);
      return json(res, 200, { accessToken, admin: { email: ADMIN_EMAIL } }, req);
    }
    if (req.method === 'POST' && url.pathname === '/api/auth/logout') {
      const accessToken = token(req);
      if (accessToken) {
        sessions.delete(accessToken);
        saveAuthStore();
      }
      clearSessionCookie(res);
      return json(res, 200, { ok: true }, req);
    }
    if (req.method === 'POST' && url.pathname === '/api/admin/logout') {
      sessions.delete(token(req));
      saveAuthStore();
      clearSessionCookie(res);
      return json(res, 200, { ok: true }, req);
    }
    if (req.method === 'GET' && url.pathname === '/api/admin/me') { if (!requireAdmin(req, res)) return; const session = sessions.get(token(req)); return json(res, 200, { admin: { email: session.email, type: session.type } }); }
    if (req.method === 'GET' && url.pathname === '/api/enquiries') {
      if (!requireAdmin(req, res)) return;
      const data = readData(req, url);
      return json(res, 200, { enquiries: resolveEnquiries(data.enquiries, data.businesses) });
    }
    if (req.method === 'POST' && url.pathname === '/api/enquiries') {
      if (!checkRateLimit(req, res, 'enquiries', 20, 60000)) return;
      const input = await body(req); const data = readData(req, url); data.enquiries = data.enquiries || [];
      const enquiryInput = validateEnquiryInput(input, data);
      const enquiry = { id: crypto.randomUUID(), ...enquiryInput, status: 'new', createdAt: new Date().toISOString() };
      data.enquiries.push(enquiry);

      // Also automatically upsert customer profile so CRM & Customer 360 have the customer profile record
      data.customerProfiles = data.customerProfiles || [];
      if (!data.customerProfiles.some(p => p.phone === enquiryInput.customerPhone && p.businessId === enquiryInput.businessId)) {
        data.customerProfiles.push({
          phone: enquiryInput.customerPhone,
          businessId: enquiryInput.businessId,
          name: enquiryInput.customerName,
          email: '',
          tags: [],
          preferences: {},
          createdAt: new Date().toISOString()
        });
      }

      // B5 CRM integration: auto-create pipeline item if business exists and is approved
      const business = (data.businesses || []).find(b => b.id === enquiryInput.businessId);
      if (business && business.status === 'approved') {
        data.crmPipeline = data.crmPipeline || [];
        data.crmPipeline.push({ enquiryId: enquiry.id, businessId: enquiryInput.businessId, stage: 'new', priority: 'medium', dealValue: 0, updatedAt: new Date().toISOString() });
      }

      writeData(data, req, url); return json(res, 201, { enquiry });
    }
    if (req.method === 'PATCH' && url.pathname.startsWith('/api/enquiries/')) {
      if (!requireAdmin(req, res)) return;
      const id = url.pathname.split('/').pop(); const input = await body(req); const data = readData(req, url); data.enquiries = data.enquiries || [];
      const enquiry = data.enquiries.find(item => item.id === id); if (!enquiry) return json(res, 404, { error: 'Enquiry not found' });
      if (input.status && !['new', 'contacted', 'closed'].includes(input.status)) return json(res, 400, { error: 'Invalid enquiry status' });
      if (input.status) enquiry.status = input.status; enquiry.updatedAt = new Date().toISOString(); writeData(data, req, url); return json(res, 200, { enquiry });
    }
    if (req.method === 'POST' && url.pathname === '/api/orders') {
      if (!checkRateLimit(req, res, 'orders', 20, 60000)) return;
      const session = requireCustomer(req, res);
      if (!session) return;
      const input = await body(req); const data = readData(req, url); data.orders = data.orders || [];
      let orderInput;
      try {
        orderInput = validateOrderInput(input, data, session);
      } catch (err) {
        return json(res, err.statusCode || 400, { error: err.message });
      }

      data.catalog = data.catalog || {};
      const bizCatalog = data.catalog[orderInput.businessId] || [];
      for (const orderedItem of orderInput.items) {
        const catalogItem = bizCatalog.find(ci => !ci.deleted && ci.name.toLowerCase() === orderedItem.name.toLowerCase());
        if (catalogItem && catalogItem.trackStock) {
          if (catalogItem.stockQuantity < orderedItem.quantity) {
            return json(res, 400, { error: `Item '${catalogItem.name}' is out of stock (available: ${catalogItem.stockQuantity})` });
          }
        }
      }

      for (const orderedItem of orderInput.items) {
        const catalogItem = bizCatalog.find(ci => !ci.deleted && ci.name.toLowerCase() === orderedItem.name.toLowerCase());
        if (catalogItem && catalogItem.trackStock) {
          catalogItem.stockQuantity = Math.max(0, catalogItem.stockQuantity - orderedItem.quantity);
          if (catalogItem.stockQuantity === 0) catalogItem.inStock = false;
          catalogItem.updatedAt = new Date().toISOString();
        }
      }

      const now = new Date().toISOString();
      const order = { id: crypto.randomUUID(), ...orderInput, status: 'pending', paymentStatus: 'unpaid', statusHistory: [{ status: 'pending', changedBy: session.phone, changedAt: now, reason: 'Order created' }], createdAt: now, updatedAt: now };
      data.orders.push(order); writeData(data, req, url); return json(res, 201, { order });
    }
    if (req.method === 'GET' && url.pathname === '/api/customer/orders') {
      const session = requireCustomer(req, res); if (!session) return;
      const data = readData(req, url);
      const orders = (data.orders || []).filter(o => o.customerPhone === session.phone);
      return json(res, 200, { orders });
    }
    if (req.method === 'GET' && url.pathname === '/api/owner/orders') {
      const session = requireOwner(req, res); if (!session) return;
      const data = readData(req, url);
      const ownedIds = new Set((data.businesses || []).filter(b => b.phone === session.phone).map(b => b.id));
      const orders = (data.orders || []).filter(o => ownedIds.has(o.businessId));
      return json(res, 200, { orders });
    }
    if (req.method === 'POST' && url.pathname === '/api/reviews') {
      if (!checkRateLimit(req, res, 'reviews', 10, 60000)) return;
      const session = requireCustomer(req, res);
      if (!session) return;
      const input = await body(req);
      const data = readData(req, url);
      data.reviews = data.reviews || [];
      const reviewInput = validateReviewInput(input, data);

      const existing = data.reviews.find(r => r.businessId === reviewInput.businessId && r.customerPhone === session.phone);
      if (existing) return json(res, 409, { error: 'You have already reviewed this business' });

      const review = {
        id: crypto.randomUUID(),
        businessId: reviewInput.businessId,
        customerPhone: session.phone,
        rating: reviewInput.rating,
        comment: reviewInput.comment,
        status: 'pending',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      data.reviews.push(review);
      writeData(data, req, url);
      return json(res, 201, { review });
    }
    if (req.method === 'GET' && url.pathname.match(/^\/api\/businesses\/[0-9a-fA-F-]+\/reviews$/)) {
      const parts = url.pathname.split('/');
      const businessId = parts[3];
      const data = readData(req, url);
      const business = (data.businesses || []).find(b => b.id === businessId);
      if (!business) return json(res, 404, { error: 'Business not found' });

      const approvedReviews = (data.reviews || []).filter(r => r.businessId === businessId && r.status === 'approved');
      const totalReviews = approvedReviews.length;
      let averageRating = 0;
      const starBreakdown = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };

      if (totalReviews > 0) {
        const sum = approvedReviews.reduce((acc, r) => {
          starBreakdown[r.rating] = (starBreakdown[r.rating] || 0) + 1;
          return acc + r.rating;
        }, 0);
        averageRating = Number((sum / totalReviews).toFixed(1));
      }

      const reviews = approvedReviews
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, 50)
        .map(({ customerPhone, ...r }) => ({ ...r, customerPhoneMasked: customerPhone ? `${customerPhone.slice(0, 2)}****${customerPhone.slice(6)}` : 'Anonymous' }));

      return json(res, 200, {
        summary: {
          averageRating: totalReviews > 0 ? averageRating : 'New',
          totalReviews,
          starBreakdown
        },
        reviews
      });
    }
    if (req.method === 'GET' && url.pathname === '/api/owner/reviews') {
      const session = requireOwner(req, res);
      if (!session) return;
      const data = readData(req, url);
      const ownedIds = new Set((data.businesses || []).filter(b => b.phone === session.phone).map(b => b.id));
      const reviews = (data.reviews || []).filter(r => ownedIds.has(r.businessId));
      return json(res, 200, { reviews });
    }
    if (req.method === 'GET' && url.pathname === '/api/admin/reviews') {
      if (!requireAdmin(req, res)) return;
      const statusFilter = url.searchParams.get('status') || 'all';
      const data = readData(req, url);
      const reviews = (data.reviews || []).filter(r => statusFilter === 'all' || r.status === statusFilter);
      return json(res, 200, { reviews });
    }
    if (req.method === 'PATCH' && url.pathname.startsWith('/api/admin/reviews/')) {
      if (!requireAdmin(req, res)) return;
      const id = url.pathname.split('/').pop();
      const input = await body(req);
      const data = readData(req, url);
      data.reviews = data.reviews || [];
      const review = data.reviews.find(item => item.id === id);
      if (!review) return json(res, 404, { error: 'Review not found' });
      if (input.status && !['pending', 'approved', 'rejected'].includes(input.status)) {
        return json(res, 400, { error: 'Invalid review status' });
      }
      if (input.status) review.status = input.status;
      review.updatedAt = new Date().toISOString();
      recalculateBusinessRating(review.businessId, data);
      writeData(data, req, url);
      return json(res, 200, { review });
    }
    if (req.method === 'GET' && url.pathname.match(/^\/api\/customer\/orders\/[^\/]+$/)) {
      const session = requireCustomer(req, res); if (!session) return;
      const id = url.pathname.split('/').pop();
      const data = readData(req, url);
      const order = (data.orders || []).find(item => item.id === id && item.customerPhone === session.phone);
      if (!order) return json(res, 404, { error: 'Order not found' });
      return json(res, 200, { order });
    }
    if (req.method === 'GET' && url.pathname.match(/^\/api\/owner\/orders\/[^\/]+$/)) {
      const session = requireOwner(req, res); if (!session) return;
      const id = url.pathname.split('/').pop();
      const data = readData(req, url);
      const order = (data.orders || []).find(item => item.id === id);
      if (!order) return json(res, 404, { error: 'Order not found' });
      const business = (data.businesses || []).find(item => item.id === order.businessId);
      if (!business || business.phone !== session.phone) return json(res, 403, { error: 'Access denied: Order does not belong to your business' });
      return json(res, 200, { order });
    }
    if (req.method === 'PATCH' && url.pathname.match(/^\/api\/owner\/orders\/[^\/]+$/)) {
      const session = requireOwner(req, res); if (!session) return;
      const id = url.pathname.split('/').pop();
      const input = await body(req);
      const data = readData(req, url);
      const order = (data.orders || []).find(item => item.id === id);
      if (!order) return json(res, 404, { error: 'Order not found' });
      const business = (data.businesses || []).find(item => item.id === order.businessId);
      if (!business || business.phone !== session.phone) return json(res, 403, { error: 'Access denied: Order does not belong to your business' });
      const nextStatus = text(input.status || '');
      if (!ORDER_STATUSES.includes(nextStatus)) return json(res, 400, { error: 'Invalid order status' });
      if (nextStatus === order.status) return json(res, 200, { order });
      if (!(ORDER_TRANSITIONS[order.status] || []).includes(nextStatus)) return json(res, 409, { error: `Invalid transition from ${order.status} to ${nextStatus}` });
      if (['cancelled', 'returned'].includes(nextStatus) && !text(input.reason)) return json(res, 400, { error: 'A reason is required for cancellation or return' });
      if (nextStatus === 'dispatched' && !order.fulfilmentWarehouseId) return json(res, 400, { error: 'Select a fulfilment warehouse before dispatch' });
      if (nextStatus === 'dispatched') {
        order.carrier = text(input.carrier || '');
        order.trackingNumber = text(input.trackingNumber || '');
        order.dispatchedAt = new Date().toISOString();
      }
      if (nextStatus === 'delivered') order.deliveredAt = new Date().toISOString();
      if (nextStatus === 'cancelled') order.cancellationReason = text(input.reason);
      appendOrderStatus(order, nextStatus, session.phone, text(input.reason || ''));
      writeData(data, req, url);
      return json(res, 200, { order });
    }
    if (req.method === 'PATCH' && url.pathname.match(/^\/api\/owner\/orders\/[^\/]+\/fulfilment$/)) {
      const session = requireOwner(req, res); if (!session) return;
      const parts = url.pathname.split('/');
      const id = parts[parts.length - 2];
      const input = await body(req);
      const data = readData(req, url);
      const order = (data.orders || []).find(item => item.id === id);
      if (!order) return json(res, 404, { error: 'Order not found' });
      const business = (data.businesses || []).find(item => item.id === order.businessId);
      if (!business || business.phone !== session.phone) return json(res, 403, { error: 'Access denied' });
      const warehouseId = text(input.warehouseId);
      const warehouse = (data.warehouses || []).find(w => w.id === warehouseId && w.businessId === order.businessId && w.isActive !== false);
      if (!warehouse) return json(res, 400, { error: 'Select an active fulfilment warehouse belonging to this business' });
      if (!['pending', 'confirmed', 'processing', 'ready'].includes(order.status)) return json(res, 409, { error: 'Fulfilment can only be assigned before dispatch' });
      order.fulfilmentWarehouseId = warehouseId;
      order.updatedAt = new Date().toISOString();
      writeData(data, req, url);
      return json(res, 200, { order });
    }
    if (req.method === 'GET' && url.pathname === '/api/subscriptions/plans') {
      return json(res, 200, { plans: SUBSCRIPTION_PLANS });
    }
    if (req.method === 'POST' && url.pathname === '/api/owner/subscriptions/create-order') {
      const session = requireOwner(req, res); if (!session) return;
      const input = await body(req);
      const businessId = text(input.businessId);
      const planId = text(input.planId);
      if (!businessId || !UUID_PATTERN.test(businessId)) return json(res, 400, { error: 'Enter a valid business ID' });
      const data = readData(req, url);
      const business = (data.businesses || []).find(b => b.id === businessId);
      if (!business || business.phone !== session.phone) return json(res, 403, { error: 'Access denied: Business does not belong to you' });
      const plan = SUBSCRIPTION_PLANS.find(p => p.id === planId);
      if (!plan) return json(res, 400, { error: 'Invalid subscription plan ID' });

      const gatewayOrder = await createPaymentGatewayOrder(plan, businessId);
      data.subscriptions = data.subscriptions || [];
      const subscription = {
        id: crypto.randomUUID(),
        businessId,
        ownerPhone: session.phone,
        planId: plan.id,
        tier: plan.tier,
        amount: plan.amount,
        currency: plan.currency,
        status: 'pending',
        gatewayOrderId: gatewayOrder.orderId,
        createdAt: new Date().toISOString()
      };
      data.subscriptions.push(subscription);
      writeData(data, req, url);
      return json(res, 201, { orderId: gatewayOrder.orderId, amount: gatewayOrder.amount, currency: gatewayOrder.currency, subscriptionId: subscription.id });
    }
    if (req.method === 'POST' && url.pathname === '/api/owner/subscriptions/verify') {
      const session = requireOwner(req, res); if (!session) return;
      const input = await body(req);
      const businessId = text(input.businessId);
      const orderId = text(input.orderId);
      const paymentId = text(input.paymentId);
      const signature = text(input.signature);
      if (!businessId || !orderId) return json(res, 400, { error: 'Missing businessId or orderId' });

      const data = readData(req, url);
      data.subscriptions = data.subscriptions || [];
      const subscription = data.subscriptions.find(s => s.gatewayOrderId === orderId && s.businessId === businessId);
      if (!subscription) return json(res, 404, { error: 'Subscription order not found' });

      if (!verifyPaymentSignature(orderId, paymentId || 'pay_mock', signature || 'sig_mock')) {
        subscription.status = 'failed';
        writeData(data, req, url);
        return json(res, 400, { error: 'Invalid payment signature' });
      }

      subscription.status = 'active';
      subscription.gatewayPaymentId = paymentId || 'pay_mock';
      subscription.activatedAt = new Date().toISOString();
      const expiresAt = new Date(Date.now() + (subscription.tier === 'verified' ? 365 : 30) * 86400000).toISOString();
      subscription.expiresAt = expiresAt;

      const business = (data.businesses || []).find(b => b.id === businessId);
      if (business) {
        business.isFeatured = true;
        business.subscriptionTier = subscription.tier;
        business.subscriptionExpiresAt = expiresAt;
        business.updatedAt = new Date().toISOString();
      }

      writeData(data, req, url);
      return json(res, 200, { ok: true, subscription });
    }
    if (req.method === 'GET' && url.pathname === '/api/owner/subscriptions') {
      const session = requireOwner(req, res); if (!session) return;
      const data = readData(req, url);
      const ownedIds = new Set((data.businesses || []).filter(b => b.phone === session.phone).map(b => b.id));
      const subscriptions = (data.subscriptions || []).filter(s => ownedIds.has(s.businessId));
      return json(res, 200, { subscriptions });
    }
    if (req.method === 'POST' && url.pathname === '/api/payments/webhook') {
      return json(res, 200, { received: true });
    }
    if (req.method === 'POST' && url.pathname === '/api/owner/upload') {
      const session = requireOwner(req, res); if (!session) return;
      // Accept multipart/form-data or application/json with base64 data
      const contentType = String(req.headers['content-type'] || '').toLowerCase();
      const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
      const MAX_BYTES = 3 * 1024 * 1024; // 3 MB

      if (contentType.startsWith('multipart/form-data')) {
        // Parse simple multipart body (single file field named "file")
        const boundary = contentType.split('boundary=')[1];
        if (!boundary) return json(res, 400, { error: 'Missing multipart boundary' });
        const chunks = [];
        let totalSize = 0;
        let tooLarge = false;
        await new Promise((resolve, reject) => {
          req.on('data', chunk => {
            totalSize += chunk.length;
            if (totalSize > MAX_BYTES + 65536 && !tooLarge) { tooLarge = true; req.resume(); }
            if (!tooLarge) chunks.push(chunk);
          });
          req.on('end', resolve);
          req.on('error', reject);
        });
        if (tooLarge) return json(res, 413, { error: 'Image file too large (max 3 MB)' });
        const rawBuffer = Buffer.concat(chunks);
        const rawStr = rawBuffer.toString('binary');
        const sep = `--${boundary}`;
        const parts = rawStr.split(sep).slice(1, -1);
        if (!parts.length) return json(res, 400, { error: 'No file data in multipart body' });
        const part = parts[0];
        const headerEnd = part.indexOf('\r\n\r\n');
        if (headerEnd === -1) return json(res, 400, { error: 'Malformed multipart part' });
        const headers = part.slice(0, headerEnd);
        const bodyBinary = part.slice(headerEnd + 4, part.endsWith('\r\n') ? part.length - 2 : part.length);
        const ctMatch = headers.match(/content-type:\s*([^\r\n]+)/i);
        const detectedMime = ctMatch ? ctMatch[1].trim().toLowerCase() : 'application/octet-stream';
        if (!ALLOWED_MIME.has(detectedMime)) return json(res, 400, { error: 'Only JPEG, PNG, and WebP images are allowed' });
        const ext = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' }[detectedMime];
        const fileBuffer = Buffer.from(bodyBinary, 'binary');
        if (fileBuffer.length > MAX_BYTES) return json(res, 413, { error: 'Image file too large (max 3 MB)' });
        const filename = `${crypto.randomUUID()}${ext}`;
        const destPath = path.join(UPLOADS_DIR, filename);
        fs.writeFileSync(destPath, fileBuffer);
        return json(res, 201, { url: `/uploads/${filename}` });
      } else if (contentType.startsWith('application/json')) {
        const input = await body(req);
        const dataUri = text(input.data);
        if (!dataUri) return json(res, 400, { error: 'Missing data field (base64 data URI expected)' });
        const match = dataUri.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/i);
        if (!match) return json(res, 400, { error: 'Only JPEG, PNG, and WebP images are allowed as base64 data URIs' });
        const mimeType = match[1].toLowerCase();
        if (!ALLOWED_MIME.has(mimeType)) return json(res, 400, { error: 'Only JPEG, PNG, and WebP images are allowed' });
        const fileBuffer = Buffer.from(match[2], 'base64');
        if (fileBuffer.length > MAX_BYTES) return json(res, 413, { error: 'Image file too large (max 3 MB)' });
        const ext = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' }[mimeType];
        const filename = `${crypto.randomUUID()}${ext}`;
        const destPath = path.join(UPLOADS_DIR, filename);
        fs.writeFileSync(destPath, fileBuffer);
        return json(res, 201, { url: `/uploads/${filename}` });
      } else {
        return json(res, 415, { error: 'Content-Type must be multipart/form-data or application/json' });
      }
    }
    if (req.method === 'GET' && url.pathname.match(/^\/api\/businesses\/[0-9a-fA-F-]+\/catalog$/)) {
      const businessId = url.pathname.split('/')[3];
      const data = readData(req, url);
      const business = (data.businesses || []).find(b => b.id === businessId);
      if (!business) return json(res, 404, { error: 'Business not found' });
      data.catalog = data.catalog || {};
      const items = (data.catalog[businessId] || []).filter(item => item && !item.deleted);
      return json(res, 200, { businessId, items });
    }
    if (req.method === 'POST' && url.pathname === '/api/owner/catalog') {
      const session = requireOwner(req, res); if (!session) return;
      const input = await body(req);
      const businessId = text(input.businessId);
      if (!businessId || !UUID_PATTERN.test(businessId)) return json(res, 400, { error: 'Enter a valid business ID' });
      const data = readData(req, url);
      const business = (data.businesses || []).find(b => b.id === businessId);
      if (!business || business.phone !== session.phone) return json(res, 403, { error: 'Access denied: Business does not belong to you' });
      let itemInput;
      try { itemInput = validateCatalogItemInput(input); } catch (err) { return json(res, err.statusCode || 400, { error: err.message }); }
      data.catalog = data.catalog || {};
      data.catalog[businessId] = data.catalog[businessId] || [];
      if (data.catalog[businessId].filter(i => !i.deleted).length >= 200) return json(res, 400, { error: 'A business can have at most 200 catalog items' });

      // Business-wide SKU uniqueness check
      const existingSkus = new Set();
      for (const existingItem of data.catalog[businessId]) {
        if (existingItem.deleted) continue;
        if (existingItem.sku) existingSkus.add(existingItem.sku.toLowerCase());
        for (const v of (existingItem.variants || [])) {
          if (v && v.sku) existingSkus.add(v.sku.toLowerCase());
        }
      }
      if (itemInput.sku && existingSkus.has(itemInput.sku.toLowerCase())) {
        return json(res, 400, { error: 'Duplicate item SKU: ' + itemInput.sku });
      }
      for (const v of (itemInput.variants || [])) {
        if (v && v.sku) {
          const sk = v.sku.toLowerCase();
          if (existingSkus.has(sk)) return json(res, 400, { error: 'Duplicate variant SKU: ' + v.sku });
          existingSkus.add(sk);
        }
      }

      const item = { id: crypto.randomUUID(), businessId, ...itemInput, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
      data.catalog[businessId].push(item);
      writeData(data, req, url);
      return json(res, 201, { item });
    }
    if (req.method === 'PATCH' && url.pathname.match(/^\/api\/owner\/catalog\/[0-9a-fA-F-]+$/)) {
      const session = requireOwner(req, res); if (!session) return;
      const itemId = url.pathname.split('/').pop();
      const input = await body(req);
      const data = readData(req, url);
      data.catalog = data.catalog || {};
      let foundItem = null;
      let foundBizId = null;
      for (const [bizId, items] of Object.entries(data.catalog)) {
        const match = (items || []).find(i => i.id === itemId && !i.deleted);
        if (match) { foundItem = match; foundBizId = bizId; break; }
      }
      if (!foundItem) return json(res, 404, { error: 'Catalog item not found' });
      const business = (data.businesses || []).find(b => b.id === foundBizId);
      if (!business || business.phone !== session.phone) return json(res, 403, { error: 'Access denied: Item does not belong to your business' });
      let patchInput;
      try { patchInput = validateCatalogItemInput({ ...foundItem, ...input }); } catch (err) { return json(res, err.statusCode || 400, { error: err.message }); }
      Object.assign(foundItem, patchInput, { updatedAt: new Date().toISOString() });
      writeData(data, req, url);
      return json(res, 200, { item: foundItem });
    }
    if (req.method === 'DELETE' && url.pathname.match(/^\/api\/owner\/catalog\/[0-9a-fA-F-]+$/)) {
      const session = requireOwner(req, res); if (!session) return;
      const itemId = url.pathname.split('/').pop();
      const data = readData(req, url);
      data.catalog = data.catalog || {};
      let foundItem = null;
      let foundBizId = null;
      for (const [bizId, items] of Object.entries(data.catalog)) {
        const match = (items || []).find(i => i.id === itemId && !i.deleted);
        if (match) { foundItem = match; foundBizId = bizId; break; }
      }
      if (!foundItem) return json(res, 404, { error: 'Catalog item not found' });
      const business = (data.businesses || []).find(b => b.id === foundBizId);
      if (!business || business.phone !== session.phone) return json(res, 403, { error: 'Access denied: Item does not belong to your business' });
      foundItem.deleted = true;
      foundItem.updatedAt = new Date().toISOString();
      writeData(data, req, url);
      return json(res, 200, { ok: true });
    }
    if (req.method === 'GET' && url.pathname === '/api/owner/catalog') {
      const session = requireOwner(req, res); if (!session) return;
      const businessId = url.searchParams.get('businessId');
      if (!businessId || !UUID_PATTERN.test(businessId)) return json(res, 400, { error: 'Enter a valid business ID' });
      const data = readData(req, url);
      const business = (data.businesses || []).find(b => b.id === businessId);
      if (!business || business.phone !== session.phone) return json(res, 403, { error: 'Access denied: Business does not belong to you' });
      data.catalog = data.catalog || {};
      const items = (data.catalog[businessId] || []).filter(item => item && !item.deleted);
      return json(res, 200, { businessId, items });
    }
    if (req.method === 'GET' && url.pathname === '/api/owner/onboarding/draft') {
      const session = requireCustomer(req, res); if (!session) return;
      const data = readData(req, url);
      data.onboardingDrafts = data.onboardingDrafts || {};
      const draft = data.onboardingDrafts[session.phone] || null;
      return json(res, 200, { draft });
    }
    if (req.method === 'POST' && url.pathname === '/api/owner/onboarding/draft') {
      const session = requireCustomer(req, res); if (!session) return;
      const input = await body(req);
      const data = readData(req, url);
      data.onboardingDrafts = data.onboardingDrafts || {};
      data.onboardingDrafts[session.phone] = {
        ownerPhone: session.phone,
        draftStep: Number(input.draftStep || 1),
        formData: input.formData || {},
        updatedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 7 * 86400000).toISOString()
      };
      writeData(data, req, url);
      return json(res, 200, { ok: true, draft: data.onboardingDrafts[session.phone] });
    }
    if (req.method === 'DELETE' && url.pathname === '/api/owner/onboarding/draft') {
      const session = requireCustomer(req, res); if (!session) return;
      const data = readData(req, url);
      data.onboardingDrafts = data.onboardingDrafts || {};
      delete data.onboardingDrafts[session.phone];
      writeData(data, req, url);
      return json(res, 200, { ok: true });
    }
    if (req.method === 'POST' && url.pathname === '/api/owner/upload-document') {
      const session = requireCustomer(req, res); if (!session) return;
      const contentType = String(req.headers['content-type'] || '').toLowerCase();
      const ALLOWED_MIME = new Set(['application/pdf', 'image/jpeg', 'image/png']);
      const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

      let fileBuffer;
      let filename = 'document.pdf';
      let mimeType = 'application/pdf';

      if (contentType.startsWith('application/json')) {
        const input = await body(req);
        const dataUri = text(input.data || input.base64);
        if (!dataUri) return json(res, 400, { error: 'Missing data field' });
        const match = dataUri.match(/^data:([a-zA-Z0-9]+\/[a-zA-Z0-9\-\.+]+);base64,(.+)$/i);
        if (match) {
          mimeType = match[1].toLowerCase();
          fileBuffer = Buffer.from(match[2], 'base64');
        } else {
          fileBuffer = Buffer.from(dataUri, 'base64');
        }
        if (input.filename) filename = path.basename(input.filename);
        if (input.mimeType && ALLOWED_MIME.has(input.mimeType.toLowerCase())) mimeType = input.mimeType.toLowerCase();
      } else if (contentType.startsWith('multipart/form-data')) {
        const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^\s;]+))/);
        const boundary = boundaryMatch ? (boundaryMatch[1] || boundaryMatch[2]) : null;
        if (!boundary) return json(res, 400, { error: 'Missing multipart boundary' });

        const chunks = [];
        let totalSize = 0;
        let tooLarge = false;
        await new Promise((resolve, reject) => {
          req.on('data', chunk => {
            totalSize += chunk.length;
            if (totalSize > MAX_BYTES + 65536 && !tooLarge) { tooLarge = true; req.resume(); }
            if (!tooLarge) chunks.push(chunk);
          });
          req.on('end', resolve);
          req.on('error', reject);
        });
        if (tooLarge) return json(res, 413, { error: 'Document file too large (max 5 MB)' });

        const rawBuffer = Buffer.concat(chunks);
        const rawStr = rawBuffer.toString('binary');
        const sepRegex = new RegExp(`--${boundary.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i');
        const parts = rawStr.split(sepRegex).slice(1, -1);
        if (!parts.length) return json(res, 400, { error: 'No file data in multipart body' });

        const part = parts[0];
        const headerEnd = part.indexOf('\r\n\r\n');
        if (headerEnd === -1) return json(res, 400, { error: 'Invalid multipart headers' });
        const headersStr = part.slice(0, headerEnd);
        const fileBinary = part.slice(headerEnd + 4, part.endsWith('\r\n') ? part.length - 2 : part.length);

        const filenameMatch = headersStr.match(/filename="([^"]+)"/i);
        if (filenameMatch) filename = path.basename(filenameMatch[1]);
        const typeMatch = headersStr.match(/Content-Type:\s*([^\r\n]+)/i);
        if (typeMatch) mimeType = typeMatch[1].trim().toLowerCase();
        fileBuffer = Buffer.from(fileBinary, 'binary');
      } else {
        return json(res, 415, { error: 'Content-Type must be multipart/form-data or application/json' });
      }

      if (!ALLOWED_MIME.has(mimeType)) {
        return json(res, 400, { error: 'Invalid file type. Allowed: PDF, JPEG, PNG' });
      }
      if (fileBuffer.length > MAX_BYTES) {
        return json(res, 413, { error: 'Document file exceeds 5 MB limit' });
      }

      const docId = crypto.randomUUID();
      const docsDir = path.join(DATA_DIR, 'documents');
      fs.mkdirSync(docsDir, { recursive: true });
      const savedFileName = `${docId}_${filename}`;
      const savedFilePath = path.join(docsDir, savedFileName);
      fs.writeFileSync(savedFilePath, fileBuffer);

      const data = readData(req, url);
      data.businessDocuments = data.businessDocuments || [];
      const docRecord = {
        id: docId,
        businessId: null,
        ownerPhone: session.phone,
        docType: text(url.searchParams.get('docType') || 'license'),
        fileName: filename,
        filePath: savedFilePath,
        mimeType,
        fileSize: fileBuffer.length,
        status: 'uploaded',
        createdAt: new Date().toISOString()
      };
      data.businessDocuments.push(docRecord);
      writeData(data, req, url);
      return json(res, 201, { document: docRecord, documentId: docId, fileName: filename, status: 'uploaded' });
    }
    if (req.method === 'POST' && url.pathname === '/api/businesses') {
      const input = await body(req); const businessInput = validateBusinessInput(input); const data = readData(req, url);
      const existing = (data.businesses || []).find(b => b.name.toLowerCase() === businessInput.name.toLowerCase() && b.phone === businessInput.phone);
      if (existing) {
        return json(res, 409, { error: 'A business with this name and phone number already exists', businessId: existing.id });
      }
      const session = getLiveSession(req);
      if (session?.phone && session.phone !== businessInput.phone) {
        return json(res, 403, { error: 'Business phone must match the verified account phone' });
      }
      const isOwnerAuth = Boolean(session?.phone && session.phone === businessInput.phone);
      const business = {
        id: crypto.randomUUID(),
        ...businessInput,
        status: 'pending',
        isVerified: false,
        isFeatured: false,
        ownerClaimed: isOwnerAuth,
        ownerPhone: isOwnerAuth ? session.phone : (businessInput.phone || ''),
        ownerVerifiedAt: isOwnerAuth ? new Date().toISOString() : null,
        createdAt: new Date().toISOString()
      };
      data.businesses.push(business);
      if (isOwnerAuth) {
        const ownerSession = normalizeSession({ ...session, type: 'owner', role: 'owner', capabilities: ['owner'] });
        const accessToken = token(req);
        sessions.set(accessToken, ownerSession);
        saveAuthStore();
        setSessionCookie(res, accessToken, SESSION_OWNER_TTL_MS);
      }
      writeData(data, req, url);
      return json(res, 201, { business, role: isOwnerAuth ? 'owner' : 'customer' }, req);
    }
    if (req.method === 'GET' && url.pathname === '/api/owner/businesses') {
      const session = requireOwner(req, res); if (!session) return;
      const data = readData(req, url);
      const businesses = (data.businesses || []).filter(b => b.phone === session.phone);
      return json(res, 200, { businesses });
    }
    if (req.method === 'POST' && url.pathname === '/api/owner/claim') {
      if (!checkRateLimit(req, res, 'owner-claim', 10, 60000)) return;
      const session = requireCustomer(req, res); if (!session) return;
      const input = await body(req);
      const businessId = text(input.businessId);
      if (!businessId || !UUID_PATTERN.test(businessId)) return json(res, 400, { error: 'Enter a valid business ID' });
      const data = readData(req, url);
      const business = (data.businesses || []).find(item => item.id === businessId);
      if (!business) return json(res, 404, { error: 'Business not found' });
      if (business.phone !== session.phone) return json(res, 403, { error: 'Ownership verification failed' });
      if (business.ownerClaimed === true) return json(res, 409, { error: 'Business ownership has already been claimed' });
      business.ownerClaimed = true;
      business.ownerPhone = session.phone;
      business.ownerVerifiedAt = new Date().toISOString();
      writeData(data, req, url);
      const refreshedSession = normalizeSession({ ...session, type: 'owner', role: 'owner', capabilities: ['owner'] });
      const accessToken = token(req);
      sessions.set(accessToken, refreshedSession);
      saveAuthStore();
      setSessionCookie(res, accessToken, SESSION_OWNER_TTL_MS);
      return json(res, 200, { ok: true, business: { id: business.id, ownerClaimed: true, ownerVerifiedAt: business.ownerVerifiedAt }, role: 'owner' }, req);
    }
    if (req.method === 'PATCH' && url.pathname.match(/^\/api\/owner\/businesses\/[^\/]+\/profile$/)) {
      const session = requireOwner(req, res); if (!session) return;
      const parts = url.pathname.split('/');
      const id = parts[parts.length - 2];
      const input = await body(req);
      const data = readData(req, url);
      const business = (data.businesses || []).find(item => item.id === id);
      if (!business) return json(res, 404, { error: 'Business not found' });
      if (business.phone !== session.phone) return json(res, 403, { error: 'Access denied: You do not own this business' });

      if (input.website !== undefined) business.website = text(input.website);
      if (input.socialLinks !== undefined) business.socialLinks = typeof input.socialLinks === 'object' ? input.socialLinks : {};
      if (input.logoUrl !== undefined) business.logoUrl = text(input.logoUrl);
      if (input.coverUrl !== undefined) business.coverUrl = text(input.coverUrl);

      let score = 20;
      if (business.description) score += 15;
      if (business.logoUrl) score += 15;
      if (business.coverUrl) score += 15;
      if (business.website || Object.keys(business.socialLinks || {}).length > 0) score += 15;
      if (business.operatingHours && Object.keys(business.operatingHours).length > 0) score += 20;
      business.profileCompletionScore = Math.min(100, score);
      business.updatedAt = new Date().toISOString();

      writeData(data, req, url);
      return json(res, 200, { business });
    }

    if (req.method === 'PUT' && url.pathname.match(/^\/api\/owner\/businesses\/[^\/]+\/hours$/)) {
      const session = requireOwner(req, res); if (!session) return;
      const parts = url.pathname.split('/');
      const id = parts[parts.length - 2];
      const input = await body(req);
      const data = readData(req, url);
      const business = (data.businesses || []).find(item => item.id === id);
      if (!business) return json(res, 404, { error: 'Business not found' });
      if (business.phone !== session.phone) return json(res, 403, { error: 'Access denied: You do not own this business' });

      if (input.operatingHours !== undefined) business.operatingHours = input.operatingHours;
      if (input.holidays !== undefined) business.holidays = Array.isArray(input.holidays) ? input.holidays : [];
      business.updatedAt = new Date().toISOString();

      writeData(data, req, url);
      return json(res, 200, { business });
    }

    if (req.method === 'GET' && url.pathname.match(/^\/api\/owner\/businesses\/[^\/]+\/warehouses$/)) {
      const session = requireOwner(req, res); if (!session) return;
      const parts = url.pathname.split('/');
      const id = parts[parts.length - 2];
      const data = readData(req, url);
      const business = (data.businesses || []).find(item => item.id === id);
      if (!business) return json(res, 404, { error: 'Business not found' });
      if (business.phone !== session.phone) return json(res, 403, { error: 'Access denied: You do not own this business' });

      data.warehouses = data.warehouses || [];
      const warehouses = data.warehouses.filter(w => w.businessId === id);
      return json(res, 200, { businessId: id, warehouses });
    }

    if (req.method === 'POST' && url.pathname.match(/^\/api\/owner\/businesses\/[^\/]+\/warehouses$/)) {
      const session = requireOwner(req, res); if (!session) return;
      const parts = url.pathname.split('/');
      const id = parts[parts.length - 2];
      const input = await body(req);
      const data = readData(req, url);
      const business = (data.businesses || []).find(item => item.id === id);
      if (!business) return json(res, 404, { error: 'Business not found' });
      if (business.phone !== session.phone) return json(res, 403, { error: 'Access denied: You do not own this business' });

      const name = text(input.name);
      if (!name || name.length < 2 || name.length > 100) return json(res, 400, { error: 'Warehouse name must be 2 to 100 characters' });
      const code = text(input.code || '') || '';
      const address = text(input.address || '') || '';
      const city = text(input.city || business.city) || '';
      const state = text(input.state || business.state) || '';
      const branchId = text(input.branchId || '') || '';

      data.warehouses = data.warehouses || [];
      const isDefault = input.isDefault || data.warehouses.filter(w => w.businessId === id).length === 0;

      const warehouse = {
        id: crypto.randomUUID(),
        businessId: id,
        branchId,
        name,
        code,
        address,
        city,
        state,
        isActive: true,
        isDefault: Boolean(isDefault),
        createdAt: new Date().toISOString()
      };

      data.warehouses.push(warehouse);
      writeData(data, req, url);
      return json(res, 201, { warehouse });
    }

    if (req.method === 'PATCH' && url.pathname.match(/^\/api\/owner\/warehouses\/[^\/]+$/)) {
      const session = requireOwner(req, res); if (!session) return;
      const parts = url.pathname.split('/');
      const warehouseId = parts[parts.length - 1];
      const input = await body(req);
      const data = readData(req, url);
      const warehouse = (data.warehouses || []).find(w => w.id === warehouseId);
      if (!warehouse) return json(res, 404, { error: 'Warehouse not found' });
      const business = (data.businesses || []).find(b => b.id === warehouse.businessId);
      if (!business || business.phone !== session.phone) return json(res, 403, { error: 'Access denied: You do not own this warehouse' });

      const name = text(input.name);
      if (name !== undefined && (!name || name.length < 2 || name.length > 100)) {
        return json(res, 400, { error: 'Warehouse name must be 2 to 100 characters' });
      }
      const code = text(input.code);
      if (code !== undefined) {
        data.warehouses = data.warehouses || [];
        const dup = data.warehouses.find(w => w.businessId === warehouse.businessId && w.code === code && w.id !== warehouseId);
        if (dup) return json(res, 400, { error: 'Warehouse code already in use' });
      }

      warehouse.name = name !== undefined ? name : warehouse.name;
      warehouse.code = code !== undefined ? code : warehouse.code;
      warehouse.address = text(input.address) !== undefined ? text(input.address) : warehouse.address;
      warehouse.city = text(input.city) !== undefined ? text(input.city) : warehouse.city;
      warehouse.state = text(input.state) !== undefined ? text(input.state) : warehouse.state;
      warehouse.branchId = text(input.branchId) !== undefined ? text(input.branchId) : warehouse.branchId;
      if (typeof input.isActive === 'boolean') warehouse.isActive = input.isActive;
      if (typeof input.isDefault === 'boolean') {
        warehouse.isDefault = input.isDefault;
        if (input.isDefault) {
          data.warehouses.forEach(w => { if (w.businessId === warehouse.businessId && w.id !== warehouseId) w.isDefault = false; });
        }
      }
      warehouse.updatedAt = new Date().toISOString();

      writeData(data, req, url);
      return json(res, 200, { warehouse });
    }

    if (req.method === 'DELETE' && url.pathname.match(/^\/api\/owner\/warehouses\/[^\/]+$/)) {
      const session = requireOwner(req, res); if (!session) return;
      const parts = url.pathname.split('/');
      const warehouseId = parts[parts.length - 1];
      const data = readData(req, url);
      const warehouse = (data.warehouses || []).find(w => w.id === warehouseId);
      if (!warehouse) return json(res, 404, { error: 'Warehouse not found' });
      const business = (data.businesses || []).find(b => b.id === warehouse.businessId);
      if (!business || business.phone !== session.phone) return json(res, 403, { error: 'Access denied: You do not own this warehouse' });

      data.inventoryBalances = data.inventoryBalances || [];
      const hasStock = data.inventoryBalances.some(ib => ib.warehouseId === warehouseId && (ib.onHand || 0) > 0);
      if (hasStock) {
        return json(res, 400, { error: 'Cannot deactivate warehouse with existing stock. Move or adjust stock first.' });
      }

      warehouse.isActive = false;
      warehouse.deactivatedAt = new Date().toISOString();
      writeData(data, req, url);
      return json(res, 200, { warehouse });
    }

    if (req.method === 'GET' && url.pathname.match(/^\/api\/owner\/warehouses\/[^\/]+\/locations$/)) {
      const session = requireOwner(req, res); if (!session) return;
      const parts = url.pathname.split('/');
      const warehouseId = parts[parts.length - 2];
      const data = readData(req, url);
      const warehouse = (data.warehouses || []).find(w => w.id === warehouseId);
      if (!warehouse) return json(res, 404, { error: 'Warehouse not found' });
      const business = (data.businesses || []).find(b => b.id === warehouse.businessId);
      if (!business || business.phone !== session.phone) return json(res, 403, { error: 'Access denied' });

      data.warehouseLocations = data.warehouseLocations || [];
      const locations = data.warehouseLocations.filter(l => l.warehouseId === warehouseId);
      return json(res, 200, { warehouseId, locations });
    }

    if (req.method === 'POST' && url.pathname.match(/^\/api\/owner\/warehouses\/[^\/]+\/locations$/)) {
      const session = requireOwner(req, res); if (!session) return;
      const parts = url.pathname.split('/');
      const warehouseId = parts[parts.length - 2];
      const input = await body(req);
      const data = readData(req, url);
      const warehouse = (data.warehouses || []).find(w => w.id === warehouseId);
      if (!warehouse) return json(res, 404, { error: 'Warehouse not found' });
      const business = (data.businesses || []).find(b => b.id === warehouse.businessId);
      if (!business || business.phone !== session.phone) return json(res, 403, { error: 'Access denied' });

      const name = text(input.name);
      if (!name || name.length < 1 || name.length > 50) return json(res, 400, { error: 'Location name required (1-50 chars)' });

      const location = {
        id: crypto.randomUUID(),
        warehouseId,
        name,
        zone: text(input.zone || '') || '',
        aisle: text(input.aisle || '') || '',
        rack: text(input.rack || '') || '',
        shelf: text(input.shelf || '') || '',
        bin: text(input.bin || '') || '',
        isActive: true,
        createdAt: new Date().toISOString()
      };

      data.warehouseLocations = data.warehouseLocations || [];
      data.warehouseLocations.push(location);
      writeData(data, req, url);
      return json(res, 201, { location });
    }
    if (req.method === 'GET' && url.pathname.match(/^\/api\/owner\/businesses\/[^\/]+\/inventory$/)) {
      const session = requireOwner(req, res); if (!session) return;
      const parts = url.pathname.split('/');
      const businessId = parts[parts.length - 2];
      const data = readData(req, url);
      const business = (data.businesses || []).find(item => item.id === businessId);
      if (!business) return json(res, 404, { error: 'Business not found' });
      if (business.phone !== session.phone) return json(res, 403, { error: 'Access denied' });

      data.inventoryBalances = data.inventoryBalances || [];
      const balances = data.inventoryBalances.filter(ib => ib.businessId === businessId);
      return json(res, 200, { businessId, balances });
    }

    if (req.method === 'GET' && url.pathname.match(/^\/api\/owner\/businesses\/[^\/]+\/inventory\/movements$/)) {
      const session = requireOwner(req, res); if (!session) return;
      const parts = url.pathname.split('/');
      const businessId = parts[parts.length - 3];
      const data = readData(req, url);
      const business = (data.businesses || []).find(item => item.id === businessId);
      if (!business) return json(res, 404, { error: 'Business not found' });
      if (business.phone !== session.phone) return json(res, 403, { error: 'Access denied' });
      const movements = (data.inventoryMovements || []).filter(movement => movement.businessId === businessId);
      return json(res, 200, { businessId, movements });
    }

    if (req.method === 'POST' && url.pathname.match(/^\/api\/owner\/businesses\/[^\/]+\/inventory\/movements$/)) {
      const session = requireOwner(req, res); if (!session) return;
      const parts = url.pathname.split('/');
      const businessId = parts[parts.length - 3];
      const input = await body(req);
      const data = readData(req, url);
      const business = (data.businesses || []).find(item => item.id === businessId);
      if (!business) return json(res, 404, { error: 'Business not found' });
      if (business.phone !== session.phone) return json(res, 403, { error: 'Access denied' });

      const warehouseId = text(input.warehouseId);
      const itemId = text(input.itemId);
      const variantId = text(input.variantId || '') || '';
      const movementType = text(input.movementType || 'ADJUSTMENT');
      const quantity = Number(input.quantity);
      const unitCost = Number(input.unitCost || 0);

      if (!warehouseId || !itemId || !Number.isFinite(quantity)) {
        return json(res, 400, { error: 'warehouseId, itemId, and quantity are required' });
      }

      if (!db || DB_BACKEND !== 'sqlite' || isDemoMode(req, url)) {
        return json(res, 503, { error: 'Atomic inventory operations require the SQLite backend' });
      }
      const locationId = text(input.locationId || '') || '';
      const warehouse = (data.warehouses || []).find(item => item.id === warehouseId && item.businessId === businessId);
      if (!warehouse) return json(res, 403, { error: 'Warehouse does not belong to this business' });
      if (!['PURCHASE', 'SALE', 'TRANSFER_OUT', 'TRANSFER_IN', 'ADJUSTMENT', 'RETURN_CUSTOMER', 'RETURN_SUPPLIER', 'INITIAL'].includes(movementType)) {
        return json(res, 400, { error: 'Invalid movement type' });
      }
      const signedQuantity = ['SALE', 'TRANSFER_OUT', 'RETURN_SUPPLIER'].includes(movementType)
        ? -Math.abs(quantity) : quantity;

      const idempotencyKey = text(req.headers['idempotency-key'] || req.headers['x-idempotency-key'] || input.idempotencyKey);
      if (idempotencyKey) {
        const cached = dbAdapter.getIdempotencyRecord(db, businessId, idempotencyKey);
        if (cached) return json(res, cached.statusCode, cached.body);
      }

      try {
        const result = dbAdapter.recordInventoryMovementAtomic(db, {
          businessId, warehouseId, itemId, variantId, locationId, movementType, quantity: signedQuantity,
          uom: text(input.uom || 'piece') || 'piece', unitCost,
          referenceType: text(input.referenceType || '') || '',
          referenceId: text(input.referenceId || '') || '',
          batchId: text(input.batchId || '') || '',
          serialNumber: text(input.serialNumber || '') || '',
          notes: text(input.notes || '') || '', createdBy: session.phone,
          idempotencyKey
        });
        return json(res, result.statusCode, result.body);
      } catch (err) {
        if (err.message === 'Insufficient available inventory') return json(res, 409, { error: err.message });
        throw err;
      }
    }

    if (req.method === 'GET' && url.pathname.match(/^\/api\/owner\/businesses\/[^\/]+\/transfers$/)) {
      const session = requireOwner(req, res); if (!session) return;
      const parts = url.pathname.split('/');
      const businessId = parts[parts.length - 2];
      const data = readData(req, url);
      const business = (data.businesses || []).find(item => item.id === businessId);
      if (!business || business.phone !== session.phone) return json(res, 403, { error: 'Access denied' });

      data.stockTransfers = data.stockTransfers || [];
      const transfers = data.stockTransfers.filter(st => st.businessId === businessId);
      return json(res, 200, { businessId, transfers });
    }

    if (req.method === 'POST' && url.pathname.match(/^\/api\/owner\/businesses\/[^\/]+\/transfers$/)) {
      const session = requireOwner(req, res); if (!session) return;
      const parts = url.pathname.split('/');
      const businessId = parts[parts.length - 2];
      const input = await body(req);
      const data = readData(req, url);
      const business = (data.businesses || []).find(item => item.id === businessId);
      if (!business || business.phone !== session.phone) return json(res, 403, { error: 'Access denied' });

      const sourceWarehouseId = text(input.sourceWarehouseId);
      const destinationWarehouseId = text(input.destinationWarehouseId);
      const items = Array.isArray(input.items) ? input.items : [];

      if (!sourceWarehouseId || !destinationWarehouseId || !items.length) {
        return json(res, 400, { error: 'Source warehouse, destination warehouse, and items are required' });
      }
      if (sourceWarehouseId === destinationWarehouseId) {
        return json(res, 400, { error: 'Source and destination warehouses must be different' });
      }
      const srcWh = (data.warehouses || []).find(w => w.id === sourceWarehouseId && w.businessId === businessId);
      const dstWh = (data.warehouses || []).find(w => w.id === destinationWarehouseId && w.businessId === businessId);
      if (!srcWh || !dstWh) {
        return json(res, 403, { error: 'Source and destination warehouses must belong to this business' });
      }

      const idempotencyKey = text(req.headers['idempotency-key'] || req.headers['x-idempotency-key'] || input.idempotencyKey);
      if (idempotencyKey && db && DB_BACKEND === 'sqlite' && !isDemoMode(req, url)) {
        const cached = dbAdapter.getIdempotencyRecord(db, businessId, idempotencyKey);
        if (cached) return json(res, cached.statusCode, cached.body);
      }

      const transferId = crypto.randomUUID();
      const transferNumber = `TRF-${Date.now().toString().slice(-6)}`;
      const transfer = {
        id: transferId,
        businessId,
        sourceWarehouseId,
        destinationWarehouseId,
        transferNumber,
        status: 'dispatched',
        notes: text(input.notes || ''),
        dispatchedAt: new Date().toISOString(),
        createdBy: session.phone,
        createdAt: new Date().toISOString()
      };

      data.stockTransfers = data.stockTransfers || [];
      data.stockTransfers.push(transfer);

      data.stockTransferItems = data.stockTransferItems || [];
      for (const item of items) {
        const itemId = text(item.itemId);
        const variantId = text(item.variantId || '') || '';
        const qty = Number(item.quantity) || 0;
        if (!itemId || qty <= 0) continue;

        data.stockTransferItems.push({
          id: crypto.randomUUID(),
          transferId,
          itemId,
          variantId,
          quantityDispatched: qty,
          quantityReceived: 0,
          quantityDamaged: 0,
          uom: text(item.uom || 'piece')
        });

        data.inventoryBalances = data.inventoryBalances || [];
        let srcBal = data.inventoryBalances.find(ib => ib.businessId === businessId && ib.warehouseId === sourceWarehouseId && ib.itemId === itemId && ib.variantId === variantId);
        if (srcBal) {
          srcBal.onHand = Math.max(0, srcBal.onHand - qty);
          srcBal.available = srcBal.onHand - srcBal.reserved;
          srcBal.updatedAt = new Date().toISOString();
        }

        data.inventoryMovements = data.inventoryMovements || [];
        data.inventoryMovements.push({
          id: crypto.randomUUID(),
          businessId,
          warehouseId: sourceWarehouseId,
          itemId,
          variantId,
          movementType: 'TRANSFER_OUT',
          quantity: -qty,
          referenceType: 'TRANSFER',
          referenceId: transferId,
          notes: `Transfer out to ${destinationWarehouseId}`,
          createdBy: session.phone,
          createdAt: new Date().toISOString()
        });
      }

      writeData(data, req, url);
      const transferResponse = { transfer };
      if (idempotencyKey && db && DB_BACKEND === 'sqlite' && !isDemoMode(req, url)) {
        dbAdapter.saveIdempotencyRecord(db, businessId, idempotencyKey, 201, transferResponse);
      }
      return json(res, 201, transferResponse);
    }

    if (req.method === 'PATCH' && url.pathname.match(/^\/api\/owner\/businesses\/[^\/]+\/transfers\/[^\/]+\/receive$/)) {
      const session = requireOwner(req, res); if (!session) return;
      const parts = url.pathname.split('/');
      const transferId = parts[parts.length - 2];
      const businessId = parts[parts.length - 4];
      const input = await body(req);
      const data = readData(req, url);
      const business = (data.businesses || []).find(item => item.id === businessId);
      if (!business || business.phone !== session.phone) return json(res, 403, { error: 'Access denied' });

      data.stockTransfers = data.stockTransfers || [];
      const transfer = data.stockTransfers.find(st => st.id === transferId && st.businessId === businessId);
      if (!transfer) return json(res, 404, { error: 'Transfer not found' });
      if (transfer.status === 'received' || transfer.status === 'cancelled') {
        return json(res, 400, { error: `Transfer is already ${transfer.status}` });
      }

      const receivedItems = Array.isArray(input.items) ? input.items : [];
      data.stockTransferItems = data.stockTransferItems || [];
      const transferItems = data.stockTransferItems.filter(sti => sti.transferId === transferId);

      let allFullyReceived = true;
      for (const rItem of receivedItems) {
        const itemId = text(rItem.itemId);
        const variantId = text(rItem.variantId || '') || '';
        const qtyReceived = Number(rItem.quantityReceived) || 0;
        const qtyDamaged = Number(rItem.quantityDamaged) || 0;

        const sti = transferItems.find(i => i.itemId === itemId && i.variantId === variantId);
        if (!sti) continue;

        sti.quantityReceived = qtyReceived;
        sti.quantityDamaged = qtyDamaged;

        if (qtyReceived + qtyDamaged < sti.quantityDispatched) {
          allFullyReceived = false;
        }

        if (qtyReceived > 0) {
          data.inventoryBalances = data.inventoryBalances || [];
          let destBal = data.inventoryBalances.find(ib => ib.businessId === businessId && ib.warehouseId === transfer.destinationWarehouseId && ib.itemId === itemId && ib.variantId === variantId);
          if (!destBal) {
            destBal = {
              id: crypto.randomUUID(),
              businessId,
              warehouseId: transfer.destinationWarehouseId,
              itemId,
              variantId,
              onHand: 0,
              reserved: 0,
              available: 0,
              updatedAt: new Date().toISOString()
            };
            data.inventoryBalances.push(destBal);
          }
          destBal.onHand += qtyReceived;
          destBal.damaged = (destBal.damaged || 0) + qtyDamaged;
          destBal.available = destBal.onHand - destBal.reserved;
          destBal.updatedAt = new Date().toISOString();

          data.inventoryMovements = data.inventoryMovements || [];
          data.inventoryMovements.push({
            id: crypto.randomUUID(),
            businessId,
            warehouseId: transfer.destinationWarehouseId,
            itemId,
            variantId,
            movementType: 'TRANSFER_IN',
            quantity: qtyReceived,
            referenceType: 'TRANSFER',
            referenceId: transferId,
            notes: `Transfer in from ${transfer.sourceWarehouseId}`,
            createdBy: session.phone,
            createdAt: new Date().toISOString()
          });
        }
      }

      transfer.status = allFullyReceived ? 'received' : 'partial';
      transfer.receivedAt = new Date().toISOString();
      if (input.notes) transfer.notes += ` | Received: ${text(input.notes)}`;

      writeData(data, req, url);
      return json(res, 200, { transfer, items: transferItems });
    }

    if (req.method === 'POST' && url.pathname.match(/^\/api\/owner\/businesses\/[^\/]+\/branches$/)) {
      const session = requireOwner(req, res); if (!session) return;
      const parts = url.pathname.split('/');
      const id = parts[parts.length - 2];
      const input = await body(req);
      const data = readData(req, url);
      const business = (data.businesses || []).find(item => item.id === id);
      if (!business) return json(res, 404, { error: 'Business not found' });
      if (business.phone !== session.phone) return json(res, 403, { error: 'Access denied: You do not own this business' });

      let branchInput;
      try { branchInput = validateBusinessInput(input); } catch (err) { return json(res, err.statusCode || 400, { error: err.message }); }

      const branch = {
        id: crypto.randomUUID(),
        parentBusinessId: id,
        ownerPhone: session.phone,
        name: branchInput.name,
        address: branchInput.address,
        area: branchInput.area,
        city: branchInput.city,
        state: branchInput.state,
        phone: branchInput.phone,
        whatsapp: branchInput.whatsapp || '',
        isActive: true,
        operatingHours: business.operatingHours || {},
        createdAt: new Date().toISOString()
      };

      data.branches = data.branches || [];
      data.branches.push(branch);
      writeData(data, req, url);
      return json(res, 201, { branch });
    }

    if (req.method === 'GET' && url.pathname.match(/^\/api\/owner\/businesses\/[^\/]+\/branches$/)) {
      const session = requireOwner(req, res); if (!session) return;
      const parts = url.pathname.split('/');
      const id = parts[parts.length - 2];
      const data = readData(req, url);
      const business = (data.businesses || []).find(item => item.id === id);
      if (!business) return json(res, 404, { error: 'Business not found' });
      if (business.phone !== session.phone) return json(res, 403, { error: 'Access denied: You do not own this business' });

      data.branches = data.branches || [];
      const branches = data.branches.filter(b => b.parentBusinessId === id);
      return json(res, 200, { branches });
    }

    if (req.method === 'PATCH' && url.pathname.match(/^\/api\/admin\/documents\/[^\/]+\/review$/)) {
      if (!requireAdmin(req, res)) return;
      const parts = url.pathname.split('/');
      const docId = parts[parts.length - 2];
      const input = await body(req);
      const data = readData(req, url);
      data.businessDocuments = data.businessDocuments || [];
      const doc = data.businessDocuments.find(d => d.id === docId);
      if (!doc) return json(res, 404, { error: 'Document not found' });

      const newStatus = text(input.status);
      if (!['verified', 'rejected', 'resubmission', 'under_review'].includes(newStatus)) {
        return json(res, 400, { error: 'Invalid document status' });
      }
      doc.status = newStatus;
      doc.reviewNote = text(input.reviewNote || '');
      writeData(data, req, url);
      return json(res, 200, { document: doc });
    }

    if (req.method === 'GET' && url.pathname.match(/^\/api\/owner\/businesses\/[^\/]+\/completion$/)) {
      const session = requireOwner(req, res); if (!session) return;
      const parts = url.pathname.split('/');
      const id = parts[parts.length - 2];
      const data = readData(req, url);
      const business = (data.businesses || []).find(item => item.id === id);
      if (!business) return json(res, 404, { error: 'Business not found' });
      if (business.phone !== session.phone) return json(res, 403, { error: 'Access denied: You do not own this business' });

      let score = 20;
      const missing = [];
      if (business.description) score += 15; else missing.push('Business description');
      if (business.logoUrl) score += 15; else missing.push('Logo image');
      if (business.coverUrl) score += 15; else missing.push('Cover image');
      if (business.website || Object.keys(business.socialLinks || {}).length > 0) score += 15; else missing.push('Website or social links');
      if (business.operatingHours && Object.keys(business.operatingHours).length > 0) score += 20; else missing.push('Operating hours');

      return json(res, 200, { completionScore: Math.min(100, score), missingFields: missing });
    }

    if (req.method === 'GET' && url.pathname.match(/^\/api\/owner\/businesses\/[^\/]+\/profile$/)) {
      const session = requireOwner(req, res); if (!session) return;
      const parts = url.pathname.split('/');
      const id = parts[parts.length - 2];
      const data = readData(req, url);
      const business = (data.businesses || []).find(item => item.id === id);
      if (!business) return json(res, 404, { error: 'Business not found' });
      if (business.phone !== session.phone) return json(res, 403, { error: 'Access denied: You do not own this business' });
      return json(res, 200, { business });
    }

    if (req.method === 'GET' && url.pathname.match(/^\/api\/owner\/businesses\/[^\/]+\/kyc$/)) {
      const session = requireOwner(req, res); if (!session) return;
      const parts = url.pathname.split('/');
      const id = parts[parts.length - 2];
      const data = readData(req, url);
      const business = (data.businesses || []).find(item => item.id === id);
      if (!business) return json(res, 404, { error: 'Business not found' });
      if (business.phone !== session.phone) return json(res, 403, { error: 'Access denied: You do not own this business' });
      const documents = (data.businessDocuments || []).filter(d => d.ownerPhone === session.phone && (!d.businessId || d.businessId === id));
      return json(res, 200, { documents });
    }

    if (req.method === 'PUT' && url.pathname.match(/^\/api\/owner\/businesses\/[^\/]+\/notifications$/)) {
      const session = requireOwner(req, res); if (!session) return;
      const parts = url.pathname.split('/');
      const id = parts[parts.length - 2];
      const input = await body(req);
      const data = readData(req, url);
      const business = (data.businesses || []).find(item => item.id === id);
      if (!business) return json(res, 404, { error: 'Business not found' });
      if (business.phone !== session.phone) return json(res, 403, { error: 'Access denied: You do not own this business' });

      if (input.notificationPrefs !== undefined) {
        business.notificationPrefs = {
          whatsapp: Boolean(input.notificationPrefs.whatsapp),
          sms: Boolean(input.notificationPrefs.sms),
          email: Boolean(input.notificationPrefs.email)
        };
      }
      business.updatedAt = new Date().toISOString();
      writeData(data, req, url);
      return json(res, 200, { business });
    }

    if (req.method === 'PATCH' && url.pathname.match(/^\/api\/owner\/businesses\/[0-9a-fA-F-]+\/?$/)) {
      const session = requireOwner(req, res); if (!session) return;
      const id = url.pathname.split('/').pop();
      const input = await body(req);
      const data = readData(req, url);
      const business = (data.businesses || []).find(item => item.id === id);
      if (!business) return json(res, 404, { error: 'Business not found' });
      if (business.phone !== session.phone) return json(res, 403, { error: 'Access denied: You do not own this business' });

      const mergedInput = { ...business, ...input, phone: business.phone, status: business.status };
      let validated;
      try { validated = validateBusinessInput(mergedInput); } catch (error) { return json(res, error.statusCode || 400, { error: error.message }); }
      const editableFields = ['name', 'category', 'ownerName', 'phone', 'whatsapp', 'state', 'city', 'area', 'address', 'description', 'products', 'pricing', 'images'];
      for (const field of editableFields) business[field] = validated[field];
      business.updatedAt = new Date().toISOString();
      writeData(data, req, url);
      return json(res, 200, { business });
    }
    if (req.method === 'GET' && url.pathname === '/api/owner/enquiries') {
      const session = requireOwner(req, res); if (!session) return;
      const data = readData(req, url);
      const ownedIds = new Set((data.businesses || []).filter(b => b.phone === session.phone).map(b => b.id));
      const enquiries = (data.enquiries || []).filter(e => ownedIds.has(e.businessId)).map(e => ({
        id: e.id,
        businessId: e.businessId,
        customerName: e.customerName,
        customerPhone: e.customerPhone,
        message: e.message,
        status: e.status,
        createdAt: e.createdAt
      }));
      return json(res, 200, { enquiries });
    }
    if (req.method === 'PATCH' && url.pathname.startsWith('/api/owner/enquiries/')) {
      const session = requireOwner(req, res); if (!session) return;
      const id = url.pathname.split('/').pop();
      const input = await body(req);
      const data = readData(req, url);
      const enquiry = (data.enquiries || []).find(item => item.id === id);
      if (!enquiry) return json(res, 404, { error: 'Enquiry not found' });
      const business = (data.businesses || []).find(item => item.id === enquiry.businessId);
      if (!business || business.phone !== session.phone) return json(res, 403, { error: 'Access denied: Enquiry does not belong to your business' });
      if (input.status && !['new', 'contacted', 'closed'].includes(input.status)) return json(res, 400, { error: 'Invalid enquiry status' });
      if (input.status) enquiry.status = input.status;
      enquiry.updatedAt = new Date().toISOString();
      writeData(data, req, url);
      return json(res, 200, { enquiry });
    }
    if (req.method === 'PATCH' && url.pathname.startsWith('/api/businesses/')) {
      if (!requireAdmin(req, res)) return;
      const id = url.pathname.split('/').pop(); const input = await body(req); const data = readData(req, url); const business = data.businesses.find(item => item.id === id);
      if (!business) return json(res, 404, { error: 'Business not found' });
      if (input.status && !['pending', 'approved', 'rejected'].includes(input.status)) return json(res, 400, { error: 'Invalid status' });
      if (input.status) business.status = input.status;
      if (typeof input.isVerified === 'boolean') business.isVerified = input.isVerified;
      if (typeof input.isFeatured === 'boolean') business.isFeatured = input.isFeatured;
      business.updatedAt = new Date().toISOString(); writeData(data, req, url); return json(res, 200, { business });
    }
    // B5 CRM, Customer 360, Staff & Appointments
    if (req.method === 'GET' && url.pathname.match(/^\/api\/owner\/businesses\/[^\/]+\/crm\/pipeline$/)) {
      const session = requireOwner(req, res); if (!session) return;
      const parts = url.pathname.split('/');
      const businessId = parts[parts.length - 3];
      const data = readData(req, url);
      const business = (data.businesses || []).find(item => item.id === businessId);
      if (!business || business.phone !== session.phone) return json(res, 403, { error: 'Access denied' });

      data.crmPipeline = data.crmPipeline || [];
      const pipeline = data.crmPipeline.filter(p => p.businessId === businessId);
      return json(res, 200, { pipeline });
    }

    if (req.method === 'PATCH' && url.pathname.match(/^\/api\/owner\/businesses\/[^\/]+\/crm\/pipeline\/[^\/]+$/)) {
      const session = requireOwner(req, res); if (!session) return;
      const parts = url.pathname.split('/');
      const enquiryId = parts[parts.length - 1];
      const businessId = parts[parts.length - 4];
      const input = await body(req);
      const data = readData(req, url);
      const business = (data.businesses || []).find(item => item.id === businessId);
      if (!business) {
        return json(res, 404, { error: 'Business not found' });
      }
      if (business.phone !== session.phone) return json(res, 403, { error: 'Access denied' });

      data.crmPipeline = data.crmPipeline || [];
      let pipelineItem = data.crmPipeline.find(p => p.enquiryId === enquiryId && p.businessId === businessId);
      if (!pipelineItem) {
        pipelineItem = { enquiryId, businessId, stage: 'new', priority: 'medium', dealValue: 0, updatedAt: new Date().toISOString() };
        data.crmPipeline.push(pipelineItem);
      }

      Object.assign(pipelineItem, {
        stage: input.stage || pipelineItem.stage,
        priority: input.priority || pipelineItem.priority,
        dealValue: Number(input.dealValue) ?? pipelineItem.dealValue,
        expectedCloseDate: input.expectedCloseDate ?? pipelineItem.expectedCloseDate,
        lostReason: input.lostReason ?? pipelineItem.lostReason,
        assignedStaffId: input.assignedStaffId ?? pipelineItem.assignedStaffId,
        updatedAt: new Date().toISOString()
      });
      writeData(data, req, url);
      return json(res, 200, { pipelineItem });
    }

    if (req.method === 'GET' && url.pathname.match(/^\/api\/owner\/businesses\/[^\/]+\/customers\/[^\/]+$/)) {
      const session = requireOwner(req, res); if (!session) return;
      const parts = url.pathname.split('/');
      const phone = parts[parts.length - 1];
      const businessId = parts[parts.length - 3];
      const data = readData(req, url);
      const business = (data.businesses || []).find(item => item.id === businessId);
      if (!business || business.phone !== session.phone) return json(res, 403, { error: 'Access denied' });

      const profile = (data.customerProfiles || []).find(p => p.phone === phone && p.businessId === businessId);
      const enquiries = (data.enquiries || []).filter(e => e.businessId === businessId && e.customerPhone === phone);
      const orders = (data.orders || []).filter(o => o.businessId === businessId && o.customerPhone === phone);
      const appointments = (data.appointments || []).filter(a => a.businessId === businessId && a.customerPhone === phone);
      const notes = (data.customerNotes || []).filter(n => n.businessId === businessId && n.customerPhone === phone);

      return json(res, 200, { profile, enquiries, orders, appointments, notes });
    }

    if (req.method === 'POST' && url.pathname.match(/^\/api\/owner\/businesses\/[^\/]+\/crm\/notes$/)) {
      const session = requireOwner(req, res); if (!session) return;
      const parts = url.pathname.split('/');
      const businessId = parts[parts.length - 3];
      const input = await body(req);
      const data = readData(req, url);
      const business = (data.businesses || []).find(item => item.id === businessId);
      if (!business || business.phone !== session.phone) return json(res, 403, { error: 'Access denied' });

      const note = {
        id: crypto.randomUUID(),
        businessId,
        customerPhone: input.customerPhone,
        note: input.note,
        createdBy: session.phone,
        createdAt: new Date().toISOString()
      };
      data.customerNotes = data.customerNotes || [];
      data.customerNotes.push(note);
      writeData(data, req, url);
      return json(res, 201, { note });
    }

    // Procurement routes (restricted to /api/owner/...)
    if (url.pathname.startsWith('/api/owner/') && await procurement.handleProcurementRoutes({ req, res, url, body, json, readData, writeData, db, dbAdapter, DB_BACKEND, isDemoMode, requireOwner, text })) return;

    if (req.method === 'GET' && url.pathname.match(/^\/api\/owner\/businesses\/[^\/]+\/staff$/)) {
      const session = requireOwner(req, res); if (!session) return;
      const parts = url.pathname.split('/');
      const businessId = parts[parts.length - 2];
      const data = readData(req, url);
      const business = (data.businesses || []).find(item => item.id === businessId);
      if (!business || business.phone !== session.phone) return json(res, 403, { error: 'Access denied' });

      data.staffProfiles = data.staffProfiles || [];
      const staff = data.staffProfiles.filter(s => s.businessId === businessId);
      return json(res, 200, { staff });
    }

    if (req.method === 'POST' && url.pathname.match(/^\/api\/owner\/businesses\/[^\/]+\/appointments$/)) {
      const session = requireOwner(req, res); if (!session) return;
      const parts = url.pathname.split('/');
      const businessId = parts[parts.length - 2];
      const input = await body(req);
      const data = readData(req, url);
      const business = (data.businesses || []).find(item => item.id === businessId);
      if (!business || business.phone !== session.phone) return json(res, 403, { error: 'Access denied' });

      if (!db || DB_BACKEND !== 'sqlite') {
        return json(res, 503, { error: 'Atomic appointments require SQLite' });
      }

      try {
        const appointment = dbAdapter.recordAppointmentAtomic(db, {
          businessId,
          customerPhone: input.customerPhone,
          serviceId: input.serviceId,
          staffId: input.staffId,
          slotTime: input.slotTime,
          durationMinutes: input.durationMinutes,
          bufferMinutes: input.bufferMinutes,
          status: 'requested',
          notes: input.notes
        });
        return json(res, 201, { appointment });
      } catch (err) {
        return json(res, 400, { error: err.message });
      }
    }

    // Static file serving is restricted to public portal directories only.
    if (req.method === 'GET') {
      // Serve uploaded images from /uploads/
      if (url.pathname.startsWith('/uploads/')) {
        const filename = path.basename(url.pathname);
        if (!/^[0-9a-f-]+\.(jpg|png|webp)$/i.test(filename)) return json(res, 404, { error: 'Not found' });
        const filePath = path.join(UPLOADS_DIR, filename);
        if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) return json(res, 404, { error: 'Not found' });
        const ext = path.extname(filename).toLowerCase();
        const mimeTypes = { '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
        setSecurityHeaders(res);
        res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream', 'Cache-Control': 'public, max-age=31536000, immutable' });
        fs.createReadStream(filePath).pipe(res);
        return;
      }
      let relativePath = url.pathname;
      if (relativePath === '/' || relativePath === '') relativePath = '/customer-site/index.html';
      else if (relativePath === '/business-panel' || relativePath === '/business-panel/') relativePath = '/business-panel/index.html';
      else if (relativePath === '/admin-panel' || relativePath === '/admin-panel/') relativePath = '/admin-panel/index.html';

      const publicRoots = [
        path.join(ROOT, 'customer-site'),
        path.join(ROOT, 'business-panel'),
        path.join(ROOT, 'admin-panel')
      ];
      const cleanPath = relativePath.replace(/^\/+/, '');
      const rootPublicFiles = new Set(['frontend-motion.js']);
      const candidates = rootPublicFiles.has(cleanPath)
        ? [path.join(ROOT, cleanPath)]
        : relativePath.startsWith('/customer-site/') || relativePath.startsWith('/business-panel/') || relativePath.startsWith('/admin-panel/')
          ? [path.join(ROOT, cleanPath)]
          : publicRoots.map(root => path.join(root, cleanPath));
      const targetFile = candidates.find(candidate => fs.existsSync(candidate) && fs.statSync(candidate).isFile());

      if (targetFile) {
        const ext = path.extname(targetFile);
        const mimeTypes = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
        setSecurityHeaders(res);
        res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
        fs.createReadStream(targetFile).pipe(res);
        return;
      }
    }
    return json(res, 404, { error: 'Route not found' });
  } catch (error) {
    const statusCode = error.statusCode || (error.message === 'Invalid JSON' ? 400 : 500);
    const publicMessage = statusCode >= 500 ? 'Internal server error' : error.message;
    if (statusCode >= 500) console.error('Request handling error:', error.stack || error.message);
    return json(res, statusCode, { error: publicMessage });
  }
});
assertOtpProviderConfiguration();
server.listen(PORT, '127.0.0.1', () => console.log(`KotaMitra backend running at http://127.0.0.1:${server.address().port}`));

function handleShutdown(signal) {
  server.close(() => {
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 5000).unref();
}
process.on('SIGTERM', () => handleShutdown('SIGTERM'));
process.on('SIGINT', () => handleShutdown('SIGINT'));

module.exports = { server, validateDemoIsolation };
