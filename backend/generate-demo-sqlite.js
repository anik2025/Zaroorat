const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const dbAdapter = require('./db');

const DEMO_DB_PATH = path.join(__dirname, '..', 'database', 'demo', 'kotamitra.db');
const CATEGORIES_FILE = path.join(__dirname, '..', 'database', 'categories.json');

function j(val) {
  return val === undefined || val === null ? null : JSON.stringify(val);
}

function generateDemoSqlite() {
  fs.mkdirSync(path.dirname(DEMO_DB_PATH), { recursive: true });
  if (fs.existsSync(DEMO_DB_PATH)) {
    fs.unlinkSync(DEMO_DB_PATH);
  }

  const db = dbAdapter.initDb(DEMO_DB_PATH);
  const categoriesData = JSON.parse(fs.readFileSync(CATEGORIES_FILE, 'utf8'));

  const ownerPhone = '9800001000';
  const ownerName = 'Demo Master Owner';

  const insertBizStmt = db.prepare(`
    INSERT INTO businesses (
      id, name, category, owner_name, phone, whatsapp, state, city, area, address,
      description, products, pricing, images, logo_url, cover_url, website, social_links,
      operating_hours, holidays, parent_business_id, is_primary, is_active, notification_prefs,
      profile_completion_score, status, is_verified, is_featured, owner_claimed, owner_phone, owner_verified_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertCatalogStmt = db.prepare(`
    INSERT INTO catalog_items (
      id, business_id, name, description, price, category, in_stock, stock_quantity,
      track_stock, low_stock_threshold, image_url, type, status, sku, barcode, hsn_sac,
      tax_percent, wholesale_price, bulk_price, moq, service_config, variants, media, branch_id, deleted, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertWarehouseStmt = db.prepare(`
    INSERT INTO warehouses (id, business_id, name, code, address, city, state, is_active, is_default, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertInventoryBalStmt = db.prepare(`
    INSERT INTO inventory_balances (id, business_id, warehouse_id, item_id, variant_id, on_hand, available, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertEnquiryStmt = db.prepare(`
    INSERT INTO enquiries (id, business_id, customer_name, customer_phone, message, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const insertOrderStmt = db.prepare(`
    INSERT INTO orders (id, business_id, customer_name, customer_phone, items, total_amount, delivery_address, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertCustomerProfileStmt = db.prepare(`
    INSERT INTO customer_profiles (phone, business_id, name, email, tags, preferences, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const insertStaffProfileStmt = db.prepare(`
    INSERT INTO staff_profiles (id, business_id, name, phone, email, role, permissions, working_hours, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertAppointmentStmt = db.prepare(`
    INSERT INTO appointments (id, business_id, customer_phone, staff_id, slot_time, duration_minutes, status, notes, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  let idCounter = 1;

  for (const cat of categoriesData.categories) {
    const bizId = crypto.randomUUID();
    const name = `[DEMO] ${cat.name} Hub`;
    const sub = cat.subcategories[0] || cat.name;

    insertBizStmt.run(
      bizId,
      name,
      cat.name,
      ownerName,
      ownerPhone,
      ownerPhone,
      'Rajasthan',
      'Kota',
      'Talwandi',
      `Shop #${idCounter}, Commercial Plaza, Talwandi, Kota`,
      `Comprehensive demo listing for ${cat.name}. Fully featured with catalog, variants, inventory, CRM and appointments.`,
      j([{ name: `${cat.name} Standard Service`, price: 499 }]),
      '₹499 onwards',
      j(['https://images.unsplash.com/photo-1560518883-ce09059eeffa?auto=format&fit=crop&w=600&q=80']),
      'https://images.unsplash.com/photo-1560518883-ce09059eeffa?auto=format&fit=crop&w=600&q=80',
      '',
      'https://kotamitra.local',
      j({ whatsapp: ownerPhone }),
      j({ open: '09:00', close: '20:00' }),
      j([]),
      '',
      1,
      1,
      j({ whatsapp: true, sms: true, email: true }),
      95,
      'approved',
      1,
      1,
      1,
      ownerPhone,
      new Date().toISOString(),
      new Date().toISOString()
    );

    // Create warehouse for this business
    const whId = crypto.randomUUID();
    insertWarehouseStmt.run(whId, bizId, `${cat.name} Main Warehouse`, `WH-${cat.id.toUpperCase()}-01`, 'RIICO Industrial Area', 'Kota', 'Rajasthan', 1, 1, new Date().toISOString());

    // Create catalog items with variants & inventory
    const itemId = crypto.randomUUID();
    const variantId = crypto.randomUUID();
    const variants = [
      { id: variantId, name: `${sub} Standard Edition`, sku: `SKU-${cat.id}-STD`, barcode: `890000000${idCounter}`, price: 499, stockQuantity: 150, attributes: { type: 'Standard' } }
    ];

    insertCatalogStmt.run(
      itemId,
      bizId,
      `${sub} Premium Package`,
      `High quality ${sub.toLowerCase()} package with full warranty and support.`,
      499,
      sub,
      1,
      150,
      1,
      5,
      'https://images.unsplash.com/photo-1560518883-ce09059eeffa?auto=format&fit=crop&w=600&q=80',
      'goods',
      'published',
      `SKU-${cat.id}-MAIN`,
      `890000000${idCounter}`,
      '9988',
      18,
      450,
      400,
      2,
      j({ durationMinutes: 60, locationType: 'doorstep' }),
      j(variants),
      j([{ mediaType: 'image', url: 'https://images.unsplash.com/photo-1560518883-ce09059eeffa?auto=format&fit=crop&w=600&q=80', isPrimary: true }]),
      '',
      0,
      new Date().toISOString()
    );

    insertInventoryBalStmt.run(crypto.randomUUID(), bizId, whId, itemId, variantId, 150, 150, new Date().toISOString());

    // Customer profile needed for appointment FK (phone is PK globally, so unique per biz)
    const customerPhone = `9811112${String(idCounter).padStart(4, '0')}`;
    insertCustomerProfileStmt.run(customerPhone, bizId, 'Rahul Customer', '', '[]', '{}', new Date().toISOString());

    // Staff profile needed for appointment FK
    const staffId = `staff-demo-${idCounter}`;
    insertStaffProfileStmt.run(staffId, bizId, 'Demo Staff', ownerPhone, '', 'staff', '[]', '{}', new Date().toISOString());

    // Enquiries & Orders
    const enqId = crypto.randomUUID();
    insertEnquiryStmt.run(enqId, bizId, 'Rahul Customer', customerPhone, `Interested in ${cat.name} services. Please share quotation.`, 'new', new Date().toISOString());

    const orderId = crypto.randomUUID();
    insertOrderStmt.run(orderId, bizId, 'Rahul Customer', customerPhone, j([{ name: `${sub} Premium Package`, quantity: 2, price: 499 }]), 998, 'Talwandi Kota', 'pending', new Date().toISOString());

    // Appointment
    const aptId = crypto.randomUUID();
    insertAppointmentStmt.run(aptId, bizId, customerPhone, staffId, new Date(Date.now() + 86400000).toISOString(), 30, 'requested', 'Consultation slot', new Date().toISOString());

    idCounter++;
  }

  console.log(`Successfully generated demo SQLite database at ${DEMO_DB_PATH} with 14 claimed demo businesses.`);
}

if (require.main === module) {
  generateDemoSqlite();
}

module.exports = { generateDemoSqlite };
