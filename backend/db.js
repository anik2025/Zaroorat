'use strict';
const fs = require('node:fs');
const path = require('node:path');

const MIGRATIONS_DIR = path.join(__dirname, '..', 'database', 'migrations');

// ─── Helpers ─────────────────────────────────────────────────────────────────

function j(value) {
  return value === undefined || value === null ? null : JSON.stringify(value);
}
function p(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') {
    try { return JSON.parse(value); } catch { return value; }
  }
  return value;
}
function bool(value) { return value ? 1 : 0; }
function unbool(value) { return value === 1 || value === true; }

// ─── Migration runner ─────────────────────────────────────────────────────────

function runMigrations(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    filename TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL
  )`);
  db.exec(`CREATE TABLE IF NOT EXISTS idempotency_records (
    key TEXT NOT NULL,
    business_id TEXT NOT NULL,
    status_code INTEGER NOT NULL,
    response_body TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (business_id, key)
  )`);
  const applied = new Set(
    db.prepare('SELECT filename FROM schema_migrations').all().map(r => r.filename)
  );
  const files = fs.readdirSync(MIGRATIONS_DIR)
    .filter(f => f.endsWith('.sql'))
    .sort();
  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
    const statements = sql.split(';').map(s => s.trim()).filter(Boolean);
    for (const stmt of statements) {
      try {
        db.exec(stmt);
      } catch (err) {
        if (!String(err.message).includes('duplicate column') && !String(err.message).includes('already exists')) {
          throw err;
        }
      }
    }
    db.prepare('INSERT INTO schema_migrations (filename, applied_at) VALUES (?, ?)').run(file, new Date().toISOString());
  }
}

// ─── initDb ───────────────────────────────────────────────────────────────────

function initDb(dbPath) {
  const { DatabaseSync } = require('node:sqlite');
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  // WAL mode for better concurrent read performance
  db.exec('PRAGMA journal_mode=WAL');
  db.exec('PRAGMA foreign_keys=ON');
  runMigrations(db);
  return db;
}

// ─── readData ─────────────────────────────────────────────────────────────────
// Returns the same shape as the JSON store: { businesses[], enquiries[], orders[],
// reviews[], subscriptions[], catalog{} }

function readData(db) {
  const businesses = db.prepare('SELECT * FROM businesses').all().map(rowToBusiness);

  const enquiries = db.prepare('SELECT * FROM enquiries').all().map(r => ({
    id: r.id,
    businessId: r.business_id,
    customerName: r.customer_name,
    customerPhone: r.customer_phone,
    message: r.message,
    status: r.status,
    createdAt: r.created_at,
    updatedAt: r.updated_at || undefined
  }));

  const orders = db.prepare('SELECT * FROM orders').all().map(r => ({
    id: r.id,
    businessId: r.business_id,
    customerName: r.customer_name,
    customerPhone: r.customer_phone,
    items: p(r.items) || [],
    totalAmount: r.total_amount,
    deliveryAddress: r.delivery_address,
    status: r.status,
    paymentStatus: r.payment_status || 'unpaid',
    statusHistory: p(r.status_history) || [],
    fulfilmentWarehouseId: r.fulfilment_warehouse_id || undefined,
    carrier: r.carrier || undefined,
    trackingNumber: r.tracking_number || undefined,
    dispatchedAt: r.dispatched_at || undefined,
    deliveredAt: r.delivered_at || undefined,
    cancellationReason: r.cancellation_reason || undefined,
    statusChangedBy: r.status_changed_by || undefined,
    statusChangedAt: r.status_changed_at || undefined,
    createdAt: r.created_at,
    updatedAt: r.updated_at || undefined
  }));

  const reviews = db.prepare('SELECT * FROM reviews').all().map(r => ({
    id: r.id,
    businessId: r.business_id,
    customerPhone: r.customer_phone,
    rating: r.rating,
    comment: r.comment,
    status: r.status,
    createdAt: r.created_at,
    updatedAt: r.updated_at || undefined
  }));

  const subscriptions = db.prepare('SELECT * FROM subscriptions').all().map(r => ({
    id: r.id,
    businessId: r.business_id,
    ownerPhone: r.owner_phone,
    planId: r.plan_id,
    tier: r.tier,
    amount: r.amount,
    currency: r.currency,
    status: r.status,
    gatewayOrderId: r.gateway_order_id || undefined,
    gatewayPaymentId: r.gateway_payment_id || undefined,
    activatedAt: r.activated_at || undefined,
    expiresAt: r.expires_at || undefined,
    createdAt: r.created_at
  }));

  const catalogRows = db.prepare('SELECT * FROM catalog_items').all();
  const catalog = {};
  for (const r of catalogRows) {
    if (!catalog[r.business_id]) catalog[r.business_id] = [];
    catalog[r.business_id].push({
      id: r.id,
      businessId: r.business_id,
      name: r.name,
      description: r.description,
      price: r.price,
      category: r.category,
      inStock: unbool(r.in_stock),
      stockQuantity: r.stock_quantity !== undefined && r.stock_quantity !== null ? Number(r.stock_quantity) : 0,
      trackStock: unbool(r.track_stock),
      lowStockThreshold: r.low_stock_threshold !== undefined && r.low_stock_threshold !== null ? Number(r.low_stock_threshold) : 5,
      imageUrl: r.image_url,
      type: r.type || 'goods',
      status: r.status || 'published',
      sku: r.sku || '',
      barcode: r.barcode || '',
      hsnSac: r.hsn_sac || '',
      taxPercent: r.tax_percent !== undefined && r.tax_percent !== null ? Number(r.tax_percent) : 0,
      wholesalePrice: r.wholesale_price !== undefined && r.wholesale_price !== null ? Number(r.wholesale_price) : 0,
      bulkPrice: r.bulk_price !== undefined && r.bulk_price !== null ? Number(r.bulk_price) : 0,
      moq: r.moq !== undefined && r.moq !== null ? Number(r.moq) : 1,
      serviceConfig: p(r.service_config) || {},
      variants: p(r.variants) || [],
      media: p(r.media) || [],
      branchId: r.branch_id || '',
      deleted: unbool(r.deleted),
      createdAt: r.created_at,
      updatedAt: r.updated_at || undefined
    });
  }

  const onboardingDraftsRows = db.prepare('SELECT * FROM onboarding_drafts').all();
  const onboardingDrafts = {};
  for (const r of onboardingDraftsRows) {
    onboardingDrafts[r.owner_phone] = {
      ownerPhone: r.owner_phone,
      draftStep: r.draft_step,
      formData: p(r.form_data) || {},
      updatedAt: r.updated_at,
      expiresAt: r.expires_at
    };
  }

  const businessDocuments = db.prepare('SELECT * FROM business_documents').all().map(r => ({
    id: r.id,
    businessId: r.business_id,
    ownerPhone: r.owner_phone,
    docType: r.doc_type,
    fileName: r.file_name,
    filePath: r.file_path,
    mimeType: r.mime_type,
    fileSize: r.file_size,
    status: r.status,
    createdAt: r.created_at
  }));

  const warehouses = db.prepare('SELECT * FROM warehouses').all().map(r => ({
    id: r.id,
    businessId: r.business_id,
    branchId: r.branch_id || '',
    name: r.name,
    code: r.code || '',
    address: r.address || '',
    city: r.city || '',
    state: r.state || '',
    isActive: unbool(r.is_active),
    isDefault: unbool(r.is_default),
    createdAt: r.created_at,
    updatedAt: r.updated_at || undefined
  }));

  const warehouseLocations = db.prepare('SELECT * FROM warehouse_locations').all().map(r => ({
    id: r.id,
    warehouseId: r.warehouse_id,
    name: r.name,
    zone: r.zone || '',
    aisle: r.aisle || '',
    rack: r.rack || '',
    shelf: r.shelf || '',
    bin: r.bin || '',
    isActive: unbool(r.is_active),
    createdAt: r.created_at
  }));

  const inventoryBalances = db.prepare('SELECT * FROM inventory_balances').all().map(r => ({
    id: r.id,
    businessId: r.business_id,
    warehouseId: r.warehouse_id,
    itemId: r.item_id,
    variantId: r.variant_id || '',
    locationId: r.location_id || '',
    onHand: Number(r.on_hand) || 0,
    reserved: Number(r.reserved) || 0,
    available: Number(r.available) || 0,
    incoming: Number(r.incoming) || 0,
    inTransit: Number(r.in_transit) || 0,
    damaged: Number(r.damaged) || 0,
    quarantined: Number(r.quarantined) || 0,
    minStock: Number(r.min_stock) || 0,
    maxStock: Number(r.max_stock) || 0,
    reorderPoint: Number(r.reorder_point) || 0,
    safetyStock: Number(r.safety_stock) || 0,
    updatedAt: r.updated_at
  }));

  const inventoryMovements = db.prepare('SELECT * FROM inventory_movements').all().map(r => ({
    id: r.id,
    businessId: r.business_id,
    warehouseId: r.warehouse_id,
    itemId: r.item_id,
    variantId: r.variant_id || '',
    locationId: r.location_id || '',
    movementType: r.movement_type,
    quantity: Number(r.quantity) || 0,
    uom: r.uom || 'piece',
    unitCost: Number(r.unit_cost) || 0,
    totalCost: Number(r.total_cost) || 0,
    referenceType: r.reference_type || '',
    referenceId: r.reference_id || '',
    batchId: r.batch_id || '',
    serialNumber: r.serial_number || '',
    notes: r.notes || '',
    createdBy: r.created_by || '',
    createdAt: r.created_at
  }));

  const stockTransfers = db.prepare('SELECT * FROM stock_transfers').all().map(r => ({
    id: r.id,
    businessId: r.business_id,
    sourceWarehouseId: r.source_warehouse_id,
    destinationWarehouseId: r.destination_warehouse_id,
    transferNumber: r.transfer_number,
    status: r.status || 'draft',
    notes: r.notes || '',
    dispatchedAt: r.dispatched_at || undefined,
    receivedAt: r.received_at || undefined,
    createdBy: r.created_by || '',
    createdAt: r.created_at,
    updatedAt: r.updated_at || undefined
  }));

  const stockTransferItems = db.prepare('SELECT * FROM stock_transfer_items').all().map(r => ({
    id: r.id,
    transferId: r.transfer_id,
    itemId: r.item_id,
    variantId: r.variant_id || '',
    quantityDispatched: Number(r.quantity_dispatched) || 0,
    quantityReceived: Number(r.quantity_received) || 0,
    quantityDamaged: Number(r.quantity_damaged) || 0,
    uom: r.uom || 'piece'
  }));

  const suppliers = db.prepare('SELECT * FROM suppliers').all().map(r => ({
    id: r.id,
    businessId: r.business_id,
    name: r.name,
    contactPerson: r.contact_person || '',
    phone: r.phone || '',
    email: r.email || '',
    address: r.address || '',
    gstin: r.gstin || '',
    supplierCode: r.supplier_code || '',
    notes: r.notes || '',
    isActive: r.is_active === undefined || r.is_active === null ? true : unbool(r.is_active),
    createdAt: r.created_at,
    updatedAt: r.updated_at || undefined,
    deactivatedAt: r.deactivated_at || undefined
  }));

  const purchaseOrders = db.prepare('SELECT * FROM purchase_orders').all().map(r => ({
    id: r.id,
    businessId: r.business_id,
    supplierId: r.supplier_id,
    warehouseId: r.warehouse_id,
    poNumber: r.po_number,
    status: r.status || 'draft',
    subtotal: Number(r.subtotal) || 0,
    discountTotal: Number(r.discount_total) || 0,
    taxTotal: Number(r.tax_total) || 0,
    totalAmount: Number(r.total_amount) || 0,
    expectedDeliveryDate: r.expected_delivery_date || '',
    supplierReference: r.supplier_reference || '',
    notes: r.notes || '',
    supplierSnapshot: p(r.supplier_snapshot) || {},
    warehouseSnapshot: p(r.warehouse_snapshot) || {},
    statusHistory: p(r.status_history) || [],
    submittedAt: r.submitted_at || undefined,
    approvedAt: r.approved_at || undefined,
    cancelledAt: r.cancelled_at || undefined,
    cancellationReason: r.cancellation_reason || '',
    createdBy: r.created_by || '',
    createdAt: r.created_at,
    updatedAt: r.updated_at || undefined
  }));

  const purchaseOrderItems = db.prepare('SELECT * FROM purchase_order_items').all().map(r => ({
    id: r.id,
    poId: r.po_id,
    itemId: r.item_id,
    variantId: r.variant_id || '',
    itemName: r.item_name || '',
    variantName: r.variant_name || '',
    sku: r.sku || '',
    quantityOrdered: Number(r.quantity_ordered) || 0,
    quantityReceived: Number(r.quantity_received) || 0,
    quantityDamaged: Number(r.quantity_damaged) || 0,
    quantityRejected: Number(r.quantity_rejected) || 0,
    unitPrice: Number(r.unit_price) || 0,
    discountPercent: Number(r.discount_percent) || 0,
    discountAmount: Number(r.discount_amount) || 0,
    taxPercent: Number(r.tax_percent) || 0,
    taxAmount: Number(r.tax_amount) || 0,
    totalPrice: Number(r.total_price) || 0,
    uom: r.uom || 'piece'
  }));

  const goodsReceipts = db.prepare('SELECT * FROM goods_receipts').all().map(r => ({
    id: r.id,
    businessId: r.business_id,
    poId: r.po_id || '',
    supplierId: r.supplier_id || '',
    warehouseId: r.warehouse_id,
    grnNumber: r.grn_number,
    challanNumber: r.challan_number || '',
    status: r.status || 'posted',
    idempotencyKey: r.idempotency_key || '',
    receivedBy: r.received_by || '',
    notes: r.notes || '',
    createdAt: r.created_at
  }));

  const goodsReceiptItems = db.prepare('SELECT * FROM goods_receipt_items').all().map(r => ({
    id: r.id,
    grnId: r.grn_id,
    poItemId: r.po_item_id || '',
    itemId: r.item_id,
    variantId: r.variant_id || '',
    itemName: r.item_name || '',
    variantName: r.variant_name || '',
    quantityAccepted: Number(r.quantity_accepted) || 0,
    quantityDamaged: Number(r.quantity_damaged) || 0,
    quantityRejected: Number(r.quantity_rejected) || 0,
    rejectionReason: r.rejection_reason || '',
    unitCost: Number(r.unit_cost) || 0,
    batchNumber: r.batch_number || '',
    expiryDate: r.expiry_date || '',
    movementId: r.movement_id || '',
    uom: r.uom || 'piece'
  }));

  const inventoryBatches = db.prepare('SELECT * FROM inventory_batches').all().map(r => ({
    id: r.id,
    businessId: r.business_id,
    itemId: r.item_id,
    variantId: r.variant_id || '',
    batchNumber: r.batch_number,
    manufactureDate: r.manufacture_date || '',
    expiryDate: r.expiry_date || '',
    initialQuantity: Number(r.initial_quantity) || 0,
    currentQuantity: Number(r.current_quantity) || 0,
    createdAt: r.created_at
  }));

  const inventorySerials = db.prepare('SELECT * FROM inventory_serials').all().map(r => ({
    id: r.id,
    businessId: r.business_id,
    itemId: r.item_id,
    variantId: r.variant_id || '',
    serialNumber: r.serial_number,
    status: r.status || 'in_stock',
    warehouseId: r.warehouse_id,
    createdAt: r.created_at
  }));

  const stockAdjustments = db.prepare('SELECT * FROM stock_adjustments').all().map(r => ({
    id: r.id,
    businessId: r.business_id,
    warehouseId: r.warehouse_id,
    adjustmentNumber: r.adjustment_number,
    reason: r.reason,
    status: r.status || 'approved',
    notes: r.notes || '',
    createdBy: r.created_by || '',
    createdAt: r.created_at
  }));

  const stockCounts = db.prepare('SELECT * FROM stock_counts').all().map(r => ({
    id: r.id,
    businessId: r.business_id,
    warehouseId: r.warehouse_id,
    countNumber: r.count_number,
    status: r.status || 'in_progress',
    notes: r.notes || '',
    createdAt: r.created_at,
    completedAt: r.completed_at || undefined
  }));

  const stockCountItems = db.prepare('SELECT * FROM stock_count_items').all().map(r => ({
    id: r.id,
    countId: r.count_id,
    itemId: r.item_id,
    variantId: r.variant_id || '',
    systemQuantity: Number(r.system_quantity) || 0,
    countedQuantity: Number(r.counted_quantity) || 0,
    discrepancy: Number(r.discrepancy) || 0,
    status: r.status || 'pending'
  }));

  const customerProfiles = db.prepare('SELECT * FROM customer_profiles').all().map(r => ({
    phone: r.phone,
    businessId: r.business_id,
    name: r.name,
    email: r.email,
    tags: p(r.tags) || [],
    preferences: p(r.preferences) || {},
    createdAt: r.created_at
  }));

  const crmPipeline = db.prepare('SELECT * FROM crm_pipeline').all().map(r => ({
    enquiryId: r.enquiry_id,
    businessId: r.business_id,
    stage: r.stage,
    priority: r.priority,
    dealValue: r.deal_value,
    expectedCloseDate: r.expected_close_date || undefined,
    lostReason: r.lost_reason || undefined,
    assignedStaffId: r.assigned_staff_id || undefined,
    updatedAt: r.updated_at
  }));

  const customerNotes = db.prepare('SELECT * FROM customer_notes').all().map(r => ({
    id: r.id,
    businessId: r.business_id,
    customerPhone: r.customer_phone,
    note: r.note,
    createdBy: r.created_by,
    createdAt: r.created_at
  }));

  const followUps = db.prepare('SELECT * FROM follow_ups').all().map(r => ({
    id: r.id,
    businessId: r.business_id,
    enquiryId: r.enquiry_id || undefined,
    title: r.title,
    dueAt: r.due_at,
    status: r.status,
    createdAt: r.created_at
  }));

  const staffProfiles = db.prepare('SELECT * FROM staff_profiles').all().map(r => ({
    id: r.id,
    businessId: r.business_id,
    name: r.name,
    phone: r.phone,
    email: r.email,
    role: r.role,
    permissions: p(r.permissions) || [],
    workingHours: p(r.working_hours) || {},
    createdAt: r.created_at
  }));

  const staffLeaves = db.prepare('SELECT * FROM staff_leaves').all().map(r => ({
    id: r.id,
    staffId: r.staff_id,
    startDate: r.start_date,
    endDate: r.end_date,
    reason: r.reason || undefined
  }));

  const appointments = db.prepare('SELECT * FROM appointments').all().map(r => ({
    id: r.id,
    businessId: r.business_id,
    customerPhone: r.customer_phone,
    serviceId: r.service_id || undefined,
    staffId: r.staff_id || undefined,
    slotTime: r.slot_time,
    durationMinutes: r.duration_minutes,
    bufferMinutes: r.buffer_minutes,
    status: r.status,
    notes: r.notes || undefined,
    createdAt: r.created_at,
    updatedAt: r.updated_at || undefined
  }));

  const notificationOutbox = db.prepare('SELECT * FROM notification_outbox').all().map(r => ({
    id: r.id,
    businessId: r.business_id,
    channel: r.channel,
    recipient: r.recipient,
    payload: p(r.payload) || {},
    status: r.status,
    attempts: r.attempts,
    lastError: r.last_error || undefined,
    createdAt: r.created_at,
    sentAt: r.sent_at || undefined
  }));

  const branches = db.prepare('SELECT * FROM business_branches').all().map(r => ({
    id: r.id,
    parentBusinessId: r.parent_business_id,
    ownerPhone: r.owner_phone,
    name: r.name,
    address: r.address,
    area: r.area,
    city: r.city,
    state: r.state,
    phone: r.phone,
    whatsapp: r.whatsapp || '',
    isActive: unbool(r.is_active),
    operatingHours: p(r.operating_hours) || {},
    createdAt: r.created_at
  }));

  return { businesses, enquiries, orders, reviews, subscriptions, catalog, onboardingDrafts, businessDocuments, branches, warehouses, warehouseLocations, inventoryBalances, inventoryMovements, stockTransfers, stockTransferItems, suppliers, purchaseOrders, purchaseOrderItems, goodsReceipts, goodsReceiptItems, inventoryBatches, inventorySerials, stockAdjustments, stockCounts, stockCountItems, customerProfiles, crmPipeline, customerNotes, followUps, staffProfiles, staffLeaves, appointments, notificationOutbox };
}

function rowToBusiness(r) {
  return {
    id: r.id,
    name: r.name,
    category: r.category,
    ownerName: r.owner_name,
    phone: r.phone,
    whatsapp: r.whatsapp || '',
    state: r.state,
    city: r.city,
    area: r.area || '',
    address: r.address,
    description: r.description || '',
    products: p(r.products) || [],
    pricing: r.pricing || '',
    images: p(r.images) || [],
    logoUrl: r.logo_url || '',
    coverUrl: r.cover_url || '',
    website: r.website || '',
    socialLinks: p(r.social_links) || {},
    operatingHours: p(r.operating_hours) || {},
    holidays: p(r.holidays) || [],
    parentBusinessId: r.parent_business_id || '',
    isPrimary: unbool(r.is_primary),
    isActive: unbool(r.is_active),
    notificationPrefs: p(r.notification_prefs) || { whatsapp: true, sms: true, email: false },
    profileCompletionScore: r.profile_completion_score || 0,
    status: r.status,
    isVerified: unbool(r.is_verified),
    isFeatured: unbool(r.is_featured),
    ownerClaimed: unbool(r.owner_claimed),
    ownerPhone: r.owner_phone || '',
    ownerVerifiedAt: r.owner_verified_at || null,
    subscriptionTier: r.subscription_tier || undefined,
    subscriptionExpiresAt: r.subscription_expires_at || undefined,
    latitude: r.latitude !== null && r.latitude !== undefined ? Number(r.latitude) : undefined,
    longitude: r.longitude !== null && r.longitude !== undefined ? Number(r.longitude) : undefined,
    availabilityStatus: r.availability_status || 'open',
    rating: r.rating === null || r.rating === undefined ? undefined : (r.rating === 'New' ? 'New' : Number(r.rating)),
    reviewCount: r.review_count || 0,
    createdAt: r.created_at,
    updatedAt: r.updated_at || undefined
  };
}

// ─── writeData ────────────────────────────────────────────────────────────────
// Accepts the mutated in-memory object and upserts all collections.

function writeData(data, db) {
  const upsertBusiness = db.prepare(`INSERT OR REPLACE INTO businesses
    (id, name, category, owner_name, phone, whatsapp, state, city, area, address,
     description, products, pricing, images, status, is_verified, is_featured,
     owner_claimed, owner_phone, owner_verified_at, subscription_tier,
     subscription_expires_at, rating, review_count, latitude, longitude,
     availability_status, operating_hours, logo_url, cover_url, website, social_links,
     holidays, parent_business_id, is_primary, is_active, notification_prefs, profile_completion_score, created_at, updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);

  const upsertBranch = db.prepare(`INSERT OR REPLACE INTO business_branches
    (id, parent_business_id, owner_phone, name, address, area, city, state, phone, whatsapp, is_active, operating_hours, created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`);

  const upsertEnquiry = db.prepare(`INSERT OR REPLACE INTO enquiries
    (id, business_id, customer_name, customer_phone, message, status, created_at, updated_at)
    VALUES (?,?,?,?,?,?,?,?)`);

  const upsertOrder = db.prepare(`INSERT OR REPLACE INTO orders
    (id, business_id, customer_name, customer_phone, items, total_amount,
     delivery_address, status, payment_status, status_history, fulfilment_warehouse_id,
     carrier, tracking_number, dispatched_at, delivered_at, cancellation_reason,
     status_changed_by, status_changed_at, created_at, updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);

  const upsertReview = db.prepare(`INSERT OR REPLACE INTO reviews
    (id, business_id, customer_phone, rating, comment, status, created_at, updated_at)
    VALUES (?,?,?,?,?,?,?,?)`);

  const upsertSubscription = db.prepare(`INSERT OR REPLACE INTO subscriptions
    (id, business_id, owner_phone, plan_id, tier, amount, currency, status,
     gateway_order_id, gateway_payment_id, activated_at, expires_at, created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`);

  const upsertCatalogItem = db.prepare(`INSERT OR REPLACE INTO catalog_items
    (id, business_id, name, description, price, category, in_stock,
     stock_quantity, track_stock, low_stock_threshold, image_url,
     deleted, created_at, updated_at,
     type, status, sku, barcode, hsn_sac, tax_percent,
     wholesale_price, bulk_price, moq, service_config, variants, media, branch_id)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);

  const upsertDraft = db.prepare(`INSERT OR REPLACE INTO onboarding_drafts
    (owner_phone, draft_step, form_data, updated_at, expires_at)
    VALUES (?,?,?,?,?)`);

  const upsertDoc = db.prepare(`INSERT OR REPLACE INTO business_documents
    (id, business_id, owner_phone, doc_type, file_name, file_path, mime_type, file_size, status, created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?)`);

  const upsertWarehouse = db.prepare(`INSERT OR REPLACE INTO warehouses
    (id, business_id, branch_id, name, code, address, city, state, is_active, is_default, created_at, updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`);

  const upsertWarehouseLocation = db.prepare(`INSERT OR REPLACE INTO warehouse_locations
    (id, warehouse_id, name, zone, aisle, rack, shelf, bin, is_active, created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?)`);

  const upsertInventoryBalance = db.prepare(`INSERT OR REPLACE INTO inventory_balances
    (id, business_id, warehouse_id, item_id, variant_id, location_id, on_hand, reserved, available, incoming, in_transit, damaged, quarantined, min_stock, max_stock, reorder_point, safety_stock, updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);

  const upsertInventoryMovement = db.prepare(`INSERT OR REPLACE INTO inventory_movements
    (id, business_id, warehouse_id, item_id, variant_id, location_id, movement_type, quantity, uom, unit_cost, total_cost, reference_type, reference_id, batch_id, serial_number, notes, created_by, created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);

  db.exec('BEGIN');
  try {
    for (const b of (data.businesses || [])) {
      upsertBusiness.run(
        b.id, b.name, b.category, b.ownerName, b.phone, b.whatsapp || '',
        b.state, b.city, b.area || '', b.address, b.description || '',
        j(b.products || []), b.pricing || '', j(b.images || []),
        b.status, bool(b.isVerified), bool(b.isFeatured),
        bool(b.ownerClaimed), b.ownerPhone || '',
        b.ownerVerifiedAt || null, b.subscriptionTier || null,
        b.subscriptionExpiresAt || null,
        b.rating === undefined ? null : String(b.rating),
        b.reviewCount || 0,
        b.latitude !== undefined && b.latitude !== null ? Number(b.latitude) : null,
        b.longitude !== undefined && b.longitude !== null ? Number(b.longitude) : null,
        b.availabilityStatus || 'open',
        j(b.operatingHours || {}),
        b.logoUrl || '', b.coverUrl || '', b.website || '', j(b.socialLinks || {}),
        j(b.holidays || []), b.parentBusinessId || '', bool(b.isPrimary !== false), bool(b.isActive !== false),
        j(b.notificationPrefs || {whatsapp:true,sms:true,email:false}), b.profileCompletionScore || 0,
        b.createdAt, b.updatedAt || null
      );
    }
    for (const br of (data.branches || [])) {
      upsertBranch.run(
        br.id, br.parentBusinessId, br.ownerPhone, br.name, br.address,
        br.area || '', br.city, br.state, br.phone, br.whatsapp || '',
        bool(br.isActive !== false), j(br.operatingHours || {}), br.createdAt
      );
    }
    for (const w of (data.warehouses || [])) {
      upsertWarehouse.run(
        w.id, w.businessId, w.branchId || '', w.name, w.code || '',
        w.address || '', w.city || '', w.state || '',
        bool(w.isActive !== false), bool(w.isDefault),
        w.createdAt, w.updatedAt || null
      );
    }
    for (const l of (data.warehouseLocations || [])) {
      upsertWarehouseLocation.run(
        l.id, l.warehouseId, l.name, l.zone || '', l.aisle || '',
        l.rack || '', l.shelf || '', l.bin || '',
        bool(l.isActive !== false), l.createdAt
      );
    }
    for (const ib of (data.inventoryBalances || [])) {
      upsertInventoryBalance.run(
        ib.id, ib.businessId, ib.warehouseId, ib.itemId, ib.variantId || '', ib.locationId || '',
        ib.onHand || 0, ib.reserved || 0, ib.available || 0, ib.incoming || 0, ib.inTransit || 0,
        ib.damaged || 0, ib.quarantined || 0, ib.minStock || 0, ib.maxStock || 0, ib.reorderPoint || 0, ib.safetyStock || 0,
        ib.updatedAt || new Date().toISOString()
      );
    }
    for (const im of (data.inventoryMovements || [])) {
      upsertInventoryMovement.run(
        im.id, im.businessId, im.warehouseId, im.itemId, im.variantId || '', im.locationId || '',
        im.movementType, im.quantity || 0, im.uom || 'piece', im.unitCost || 0, im.totalCost || 0,
        im.referenceType || '', im.referenceId || '', im.batchId || '', im.serialNumber || '',
        im.notes || '', im.createdBy || '', im.createdAt
      );
    }

    const upsertStockTransfer = db.prepare(`INSERT OR REPLACE INTO stock_transfers
      (id, business_id, source_warehouse_id, destination_warehouse_id, transfer_number, status, notes, dispatched_at, received_at, created_by, created_at, updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`);

    const upsertStockTransferItem = db.prepare(`INSERT OR REPLACE INTO stock_transfer_items
      (id, transfer_id, item_id, variant_id, quantity_dispatched, quantity_received, quantity_damaged, uom)
      VALUES (?,?,?,?,?,?,?,?)`);

    for (const st of (data.stockTransfers || [])) {
      upsertStockTransfer.run(
        st.id, st.businessId, st.sourceWarehouseId, st.destinationWarehouseId, st.transferNumber,
        st.status || 'draft', st.notes || '', st.dispatchedAt || null, st.receivedAt || null,
        st.createdBy || '', st.createdAt, st.updatedAt || null
      );
    }
    for (const sti of (data.stockTransferItems || [])) {
      upsertStockTransferItem.run(
        sti.id, sti.transferId, sti.itemId, sti.variantId || '',
        sti.quantityDispatched || 0, sti.quantityReceived || 0, sti.quantityDamaged || 0, sti.uom || 'piece'
      );
    }

    const upsertSupplier = db.prepare(`INSERT OR REPLACE INTO suppliers
      (id, business_id, name, contact_person, phone, email, address, gstin, supplier_code, notes, is_active, created_at, updated_at, deactivated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);

    const upsertPO = db.prepare(`INSERT OR REPLACE INTO purchase_orders
      (id, business_id, supplier_id, warehouse_id, po_number, status, total_amount, expected_delivery_date, notes, created_by, created_at, updated_at,
       supplier_reference, subtotal, discount_total, tax_total, supplier_snapshot, warehouse_snapshot, status_history, submitted_at, approved_at, cancelled_at, cancellation_reason)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);

    const upsertPOItem = db.prepare(`INSERT OR REPLACE INTO purchase_order_items
      (id, po_id, item_id, variant_id, quantity_ordered, quantity_received, unit_price, total_price, uom,
       item_name, variant_name, sku, discount_percent, discount_amount, tax_percent, tax_amount, quantity_damaged, quantity_rejected)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);

    const upsertGRN = db.prepare(`INSERT OR REPLACE INTO goods_receipts
      (id, business_id, po_id, warehouse_id, grn_number, challan_number, received_by, notes, created_at, supplier_id, status, idempotency_key)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`);

    const upsertGRNItem = db.prepare(`INSERT OR REPLACE INTO goods_receipt_items
      (id, grn_id, item_id, variant_id, quantity_accepted, quantity_rejected, unit_cost, batch_number, expiry_date, uom,
       po_item_id, item_name, variant_name, quantity_damaged, rejection_reason, movement_id)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);

    for (const sup of (data.suppliers || [])) {
      upsertSupplier.run(
        sup.id, sup.businessId, sup.name, sup.contactPerson || '', sup.phone || '', sup.email || '',
        sup.address || '', sup.gstin || '', sup.supplierCode || '', sup.notes || '',
        sup.isActive === false ? 0 : 1, sup.createdAt, sup.updatedAt || null, sup.deactivatedAt || null
      );
    }
    for (const po of (data.purchaseOrders || [])) {
      upsertPO.run(
        po.id, po.businessId, po.supplierId, po.warehouseId, po.poNumber, po.status || 'draft',
        po.totalAmount || 0, po.expectedDeliveryDate || '', po.notes || '', po.createdBy || '',
        po.createdAt, po.updatedAt || null, po.supplierReference || '', po.subtotal || 0,
        po.discountTotal || 0, po.taxTotal || 0, j(po.supplierSnapshot || {}), j(po.warehouseSnapshot || {}),
        j(po.statusHistory || []), po.submittedAt || null, po.approvedAt || null, po.cancelledAt || null,
        po.cancellationReason || ''
      );
    }
    for (const poi of (data.purchaseOrderItems || [])) {
      upsertPOItem.run(
        poi.id, poi.poId, poi.itemId, poi.variantId || '', poi.quantityOrdered || 0, poi.quantityReceived || 0,
        poi.unitPrice || 0, poi.totalPrice || 0, poi.uom || 'piece', poi.itemName || '', poi.variantName || '',
        poi.sku || '', poi.discountPercent || 0, poi.discountAmount || 0, poi.taxPercent || 0, poi.taxAmount || 0,
        poi.quantityDamaged || 0, poi.quantityRejected || 0
      );
    }
    for (const grn of (data.goodsReceipts || [])) {
      upsertGRN.run(
        grn.id, grn.businessId, grn.poId || '', grn.warehouseId, grn.grnNumber, grn.challanNumber || '',
        grn.receivedBy || '', grn.notes || '', grn.createdAt, grn.supplierId || '', grn.status || 'posted',
        grn.idempotencyKey || ''
      );
    }
    for (const gi of (data.goodsReceiptItems || [])) {
      upsertGRNItem.run(
        gi.id, gi.grnId, gi.itemId, gi.variantId || '', gi.quantityAccepted || 0, gi.quantityRejected || 0,
        gi.unitCost || 0, gi.batchNumber || '', gi.expiryDate || '', gi.uom || 'piece', gi.poItemId || '',
        gi.itemName || '', gi.variantName || '', gi.quantityDamaged || 0, gi.rejectionReason || '', gi.movementId || ''
      );
    }

    const upsertBatch = db.prepare(`INSERT OR REPLACE INTO inventory_batches
      (id, business_id, item_id, variant_id, batch_number, manufacture_date, expiry_date, initial_quantity, current_quantity, created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?)`);
    const upsertSerial = db.prepare(`INSERT OR REPLACE INTO inventory_serials
      (id, business_id, item_id, variant_id, serial_number, status, warehouse_id, created_at)
      VALUES (?,?,?,?,?,?,?,?)`);
    const upsertAdjustment = db.prepare(`INSERT OR REPLACE INTO stock_adjustments
      (id, business_id, warehouse_id, adjustment_number, reason, status, notes, created_by, created_at)
      VALUES (?,?,?,?,?,?,?,?,?)`);
    const upsertCount = db.prepare(`INSERT OR REPLACE INTO stock_counts
      (id, business_id, warehouse_id, count_number, status, notes, created_at, completed_at)
      VALUES (?,?,?,?,?,?,?,?)`);
    const upsertCountItem = db.prepare(`INSERT OR REPLACE INTO stock_count_items
      (id, count_id, item_id, variant_id, system_quantity, counted_quantity, discrepancy, status)
      VALUES (?,?,?,?,?,?,?,?)`);

    for (const batch of (data.inventoryBatches || [])) {
      upsertBatch.run(batch.id, batch.businessId, batch.itemId, batch.variantId || '', batch.batchNumber,
        batch.manufactureDate || '', batch.expiryDate || '', batch.initialQuantity || 0,
        batch.currentQuantity || 0, batch.createdAt);
    }
    for (const serial of (data.inventorySerials || [])) {
      upsertSerial.run(serial.id, serial.businessId, serial.itemId, serial.variantId || '', serial.serialNumber,
        serial.status || 'in_stock', serial.warehouseId, serial.createdAt);
    }
    for (const adjustment of (data.stockAdjustments || [])) {
      upsertAdjustment.run(adjustment.id, adjustment.businessId, adjustment.warehouseId, adjustment.adjustmentNumber,
        adjustment.reason, adjustment.status || 'approved', adjustment.notes || '', adjustment.createdBy || '', adjustment.createdAt);
    }
    for (const count of (data.stockCounts || [])) {
      upsertCount.run(count.id, count.businessId, count.warehouseId, count.countNumber, count.status || 'in_progress',
        count.notes || '', count.createdAt, count.completedAt || null);
    }
    for (const item of (data.stockCountItems || [])) {
      upsertCountItem.run(item.id, item.countId, item.itemId, item.variantId || '', item.systemQuantity || 0,
        item.countedQuantity || 0, item.discrepancy || 0, item.status || 'pending');
    }

    const upsertCustomerProfile = db.prepare(`INSERT OR REPLACE INTO customer_profiles
      (phone, business_id, name, email, tags, preferences, created_at)
      VALUES (?,?,?,?,?,?,?)`);
    const upsertCrmPipeline = db.prepare(`INSERT OR REPLACE INTO crm_pipeline
      (enquiry_id, business_id, stage, priority, deal_value, expected_close_date, lost_reason, assigned_staff_id, updated_at)
      VALUES (?,?,?,?,?,?,?,?,?)`);
    const upsertCustomerNote = db.prepare(`INSERT OR REPLACE INTO customer_notes
      (id, business_id, customer_phone, note, created_by, created_at)
      VALUES (?,?,?,?,?,?)`);
    const upsertFollowUp = db.prepare(`INSERT OR REPLACE INTO follow_ups
      (id, business_id, enquiry_id, title, due_at, status, created_at)
      VALUES (?,?,?,?,?,?,?)`);
    const upsertStaffProfile = db.prepare(`INSERT OR REPLACE INTO staff_profiles
      (id, business_id, name, phone, email, role, permissions, working_hours, created_at)
      VALUES (?,?,?,?,?,?,?,?,?)`);
    const upsertStaffLeave = db.prepare(`INSERT OR REPLACE INTO staff_leaves
      (id, staff_id, start_date, end_date, reason)
      VALUES (?,?,?,?,?)`);
    const upsertAppointment = db.prepare(`INSERT OR REPLACE INTO appointments
      (id, business_id, customer_phone, service_id, staff_id, slot_time, duration_minutes, buffer_minutes, status, notes, created_at, updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`);
    const upsertNotificationOutbox = db.prepare(`INSERT OR REPLACE INTO notification_outbox
      (id, business_id, channel, recipient, payload, status, attempts, last_error, created_at, sent_at)
      VALUES (?,?,?,?,?,?,?,?,?,?)`);

    for (const e of (data.enquiries || [])) {
      upsertEnquiry.run(e.id, e.businessId, e.customerName, e.customerPhone,
        e.message, e.status, e.createdAt, e.updatedAt || null);
    }
    for (const cp of (data.customerProfiles || [])) {
      upsertCustomerProfile.run(cp.phone, cp.businessId, cp.name, cp.email || '', j(cp.tags || []), j(cp.preferences || {}), cp.createdAt);
    }
    for (const cp of (data.crmPipeline || [])) {
      upsertCrmPipeline.run(cp.enquiryId, cp.businessId, cp.stage || 'new', cp.priority || 'medium', cp.dealValue || 0, cp.expectedCloseDate || null, cp.lostReason || '', cp.assignedStaffId || '', cp.updatedAt);
    }
    for (const cn of (data.customerNotes || [])) {
      upsertCustomerNote.run(cn.id, cn.businessId, cn.customerPhone, cn.note, cn.createdBy || '', cn.createdAt);
    }
    for (const o of (data.orders || [])) {
      upsertOrder.run(o.id, o.businessId, o.customerName, o.customerPhone,
        j(o.items || []), o.totalAmount, o.deliveryAddress, o.status,
        o.paymentStatus || 'unpaid', j(o.statusHistory || []), o.fulfilmentWarehouseId || null,
        o.carrier || null, o.trackingNumber || null, o.dispatchedAt || null, o.deliveredAt || null,
        o.cancellationReason || null, o.statusChangedBy || null, o.statusChangedAt || null,
        o.createdAt, o.updatedAt || null);
    }
    for (const r of (data.reviews || [])) {
      upsertReview.run(r.id, r.businessId, r.customerPhone, r.rating,
        r.comment, r.status, r.createdAt, r.updatedAt || null);
    }
    for (const s of (data.subscriptions || [])) {
      upsertSubscription.run(s.id, s.businessId, s.ownerPhone, s.planId,
        s.tier, s.amount, s.currency, s.status,
        s.gatewayOrderId || null, s.gatewayPaymentId || null,
        s.activatedAt || null, s.expiresAt || null, s.createdAt);
    }
    for (const [bizId, items] of Object.entries(data.catalog || {})) {
      for (const item of (items || [])) {
        upsertCatalogItem.run(item.id, bizId, item.name, item.description || '',
          item.price || 0, item.category || '', bool(item.inStock !== false),
          item.stockQuantity || 0, bool(item.trackStock),
          item.lowStockThreshold || 5, item.imageUrl || '', bool(item.deleted),
          item.createdAt, item.updatedAt || null,
          item.type || 'goods', item.status || 'published', item.sku || '', item.barcode || '',
          item.hsnSac || '', Number(item.taxPercent) || 0,
          Number(item.wholesalePrice) || 0, Number(item.bulkPrice) || 0, Number(item.moq) || 1,
          j(item.serviceConfig || {}), j(item.variants || []), j(item.media || []), item.branchId || '');
      }
    }
    if (data.onboardingDrafts) {
      for (const [phone, d] of Object.entries(data.onboardingDrafts)) {
        if (d) {
          upsertDraft.run(d.ownerPhone || phone, d.draftStep || 1, j(d.formData || {}), d.updatedAt || new Date().toISOString(), d.expiresAt || new Date(Date.now() + 7*86400000).toISOString());
        }
      }
    }
    if (data.businessDocuments) {
      for (const doc of (data.businessDocuments || [])) {
        if (doc) {
          upsertDoc.run(doc.id, doc.businessId || null, doc.ownerPhone, doc.docType, doc.fileName, doc.filePath, doc.mimeType, doc.fileSize, doc.status || 'uploaded', doc.createdAt);
        }
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch {}
    throw err;
  }
}

// ─── Session store ─────────────────────────────────────────────────────────────

function readSessions(db) {
  const now = Date.now();
  const sessionsMap = new Map();
  for (const r of db.prepare('SELECT * FROM sessions WHERE expires_at > ?').all(now)) {
    sessionsMap.set(r.token, {
      type: r.type,
      phone: r.phone || undefined,
      email: r.email || undefined,
      createdAt: r.created_at,
      expiresAt: r.expires_at,
      capabilities: p(r.capabilities) || [r.type]
    });
  }
  const otpsMap = new Map();
  for (const r of db.prepare('SELECT * FROM customer_otps WHERE expires_at > ?').all(now)) {
    otpsMap.set(r.phone, {
      otpHash: r.otp_hash,
      expiresAt: r.expires_at,
      cooldownUntil: r.cooldown_until,
      attempts: r.attempts
    });
  }
  return { sessionsMap, otpsMap };
}

function writeSessions(db, sessionsMap, otpsMap) {
  const upsertSession = db.prepare(`INSERT OR REPLACE INTO sessions
    (token, type, phone, email, created_at, expires_at, capabilities)
    VALUES (?,?,?,?,?,?,?)`);
  const upsertOtp = db.prepare(`INSERT OR REPLACE INTO customer_otps
    (phone, otp_hash, expires_at, cooldown_until, attempts)
    VALUES (?,?,?,?,?)`);

  const now = Date.now();
  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
    db.prepare('DELETE FROM customer_otps WHERE expires_at <= ?').run(now);
    for (const [token, s] of sessionsMap.entries()) {
      upsertSession.run(token, s.type, s.phone || null, s.email || null,
        s.createdAt, s.expiresAt, j(s.capabilities || [s.type]));
    }
    for (const [phone, o] of otpsMap.entries()) {
      upsertOtp.run(phone, o.otpHash, o.expiresAt, o.cooldownUntil || 0, o.attempts || 0);
    }
    db.exec('COMMIT');
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch {}
    throw err;
  }
}

function getIdempotencyRecord(db, businessId, key) {
  if (!db || !key || !businessId) return null;
  const r = db.prepare('SELECT status_code, response_body FROM idempotency_records WHERE business_id = ? AND key = ?')
    .get(businessId, key);
  if (!r) return null;
  try { return { statusCode: r.status_code, body: JSON.parse(r.response_body) }; } catch { return null; }
}

function saveIdempotencyRecord(db, businessId, key, statusCode, body) {
  if (!db || !key || !businessId) return;
  const now = new Date().toISOString();
  db.prepare(`INSERT OR REPLACE INTO idempotency_records
    (key, business_id, status_code, response_body, created_at)
    VALUES (?, ?, ?, ?, ?)`)
    .run(key, businessId, statusCode, JSON.stringify(body), now);
}

// Atomically apply one inventory movement and its ledger entry. This deliberately
// bypasses the full-state readData/writeData path so concurrent requests cannot
// overwrite each other's balances.
function recordInventoryMovementAtomic(db, input) {
  const now = input.createdAt || new Date().toISOString();
  const locationId = input.locationId || '';
  const quantity = Number(input.quantity);
  if (!Number.isFinite(quantity) || quantity === 0) throw new Error('Inventory quantity must be a non-zero number');

  const balanceId = input.balanceId || require('node:crypto').randomUUID();
  const movementId = input.movementId || require('node:crypto').randomUUID();
  db.exec('BEGIN IMMEDIATE');
  try {
    if (input.idempotencyKey) {
      const existing = db.prepare('SELECT status_code, response_body FROM idempotency_records WHERE business_id = ? AND key = ?')
        .get(input.businessId, input.idempotencyKey);
      if (existing) {
        db.exec('COMMIT');
        return { cached: true, statusCode: existing.status_code, body: JSON.parse(existing.response_body) };
      }
    }

    db.prepare(`INSERT OR IGNORE INTO inventory_balances
      (id, business_id, warehouse_id, item_id, variant_id, location_id, on_hand, reserved, available,
       incoming, in_transit, damaged, quarantined, min_stock, max_stock, reorder_point, safety_stock, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ?)`)
      .run(balanceId, input.businessId, input.warehouseId, input.itemId, input.variantId || '', locationId, now);

    const update = db.prepare(`UPDATE inventory_balances
      SET on_hand = on_hand + ?,
          available = on_hand + ? - reserved,
          updated_at = ?
      WHERE business_id = ? AND warehouse_id = ? AND item_id = ? AND variant_id = ? AND location_id = ?
        AND on_hand + ? >= reserved`)
      .run(quantity, quantity, now, input.businessId, input.warehouseId, input.itemId, input.variantId || '', locationId, quantity);
    if (update.changes !== 1) throw new Error('Insufficient available inventory');

    db.prepare(`INSERT INTO inventory_movements
      (id, business_id, warehouse_id, item_id, variant_id, location_id, movement_type, quantity, uom,
       unit_cost, total_cost, reference_type, reference_id, batch_id, serial_number, notes, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(movementId, input.businessId, input.warehouseId, input.itemId, input.variantId || '', locationId,
        input.movementType, quantity, input.uom || 'piece', Number(input.unitCost) || 0,
        Number(input.totalCost ?? quantity * (Number(input.unitCost) || 0)), input.referenceType || '',
        input.referenceId || '', input.batchId || '', input.serialNumber || '', input.notes || '', input.createdBy || '', now);

    const balanceRow = db.prepare(`SELECT * FROM inventory_balances
      WHERE business_id = ? AND warehouse_id = ? AND item_id = ? AND variant_id = ? AND location_id = ?`)
      .get(input.businessId, input.warehouseId, input.itemId, input.variantId || '', locationId);

    const formattedBalance = {
      id: balanceRow.id,
      businessId: balanceRow.business_id,
      warehouseId: balanceRow.warehouse_id,
      itemId: balanceRow.item_id,
      variantId: balanceRow.variant_id || '',
      locationId: balanceRow.location_id || '',
      onHand: Number(balanceRow.on_hand),
      reserved: Number(balanceRow.reserved),
      available: Number(balanceRow.available),
      incoming: Number(balanceRow.incoming),
      inTransit: Number(balanceRow.in_transit),
      damaged: Number(balanceRow.damaged),
      quarantined: Number(balanceRow.quarantined),
      minStock: Number(balanceRow.min_stock),
      maxStock: Number(balanceRow.max_stock),
      reorderPoint: Number(balanceRow.reorder_point),
      safetyStock: Number(balanceRow.safety_stock),
      updatedAt: balanceRow.updated_at
    };

    const uom = input.uom || 'piece';
    const unitCostNum = Number(input.unitCost) || 0;
    const totalCostNum = Number(input.totalCost ?? quantity * unitCostNum);
    const formattedMovement = {
      id: movementId,
      businessId: input.businessId,
      warehouseId: input.warehouseId,
      itemId: input.itemId,
      variantId: input.variantId || '',
      locationId,
      movementType: input.movementType,
      quantity,
      uom,
      unitCost: unitCostNum,
      totalCost: totalCostNum,
      referenceType: input.referenceType || '',
      referenceId: input.referenceId || '',
      batchId: input.batchId || '',
      serialNumber: input.serialNumber || '',
      notes: input.notes || '',
      createdBy: input.createdBy || '',
      createdAt: now
    };

    const payload = { movement: formattedMovement, balance: formattedBalance };
    if (input.idempotencyKey) {
      db.prepare(`INSERT OR REPLACE INTO idempotency_records
        (key, business_id, status_code, response_body, created_at)
        VALUES (?, ?, ?, ?, ?)`)
        .run(input.idempotencyKey, input.businessId, 201, JSON.stringify(payload), now);
    }

    db.exec('COMMIT');
    return { cached: false, statusCode: 201, body: payload, balance: balanceRow, movementId };
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch {}
    throw err;
  }
}

function receivePurchaseOrderAtomic(db, input) {
  const { businessId, order, receipt, receiptItems, movements, idempotencyKey } = input;
  const now = new Date().toISOString();
  db.exec('BEGIN IMMEDIATE');
  try {
    if (idempotencyKey) {
      const existing = db.prepare('SELECT status_code, response_body FROM idempotency_records WHERE business_id = ? AND key = ?')
        .get(businessId, `grn:${idempotencyKey}`);
      if (existing) {
        db.exec('COMMIT');
        return { cached: true, statusCode: existing.status_code, body: JSON.parse(existing.response_body) };
      }
    }

    db.prepare(`INSERT INTO goods_receipts
      (id, business_id, po_id, supplier_id, warehouse_id, grn_number, challan_number, status, idempotency_key, received_by, notes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(receipt.id, receipt.businessId, receipt.poId, receipt.supplierId, receipt.warehouseId, receipt.grnNumber,
           receipt.challanNumber, receipt.status, idempotencyKey, receipt.receivedBy, receipt.notes, receipt.createdAt);

    const insertGrnItem = db.prepare(`INSERT INTO goods_receipt_items
        (id, grn_id, po_item_id, item_id, variant_id, item_name, variant_name, quantity_accepted, quantity_damaged, quantity_rejected, rejection_reason, unit_cost, batch_number, expiry_date, movement_id, uom)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const item of receiptItems) {
        insertGrnItem.run(item.id, item.grnId, item.poItemId, item.itemId, item.variantId, item.itemName, item.variantName,
            item.quantityAccepted, item.quantityDamaged, item.quantityRejected, item.rejectionReason, item.unitCost, item.batchNumber, item.expiryDate, item.movementId, item.uom);
    }

    const updatePoItem = db.prepare(`UPDATE purchase_order_items
        SET quantity_received = quantity_received + ?,
            quantity_damaged = quantity_damaged + ?,
            quantity_rejected = quantity_rejected + ?
        WHERE id = ?`);
    for (const item of receiptItems) {
        updatePoItem.run(item.quantityAccepted, item.quantityDamaged, item.quantityRejected, item.poItemId);
    }

    const allItems = db.prepare('SELECT quantity_ordered, quantity_received, quantity_damaged, quantity_rejected FROM purchase_order_items WHERE po_id = ?').all(order.id);
    const fullyReceived = allItems.every(item => item.quantity_ordered <= item.quantity_received + item.quantity_damaged + item.quantity_rejected);
    db.prepare('UPDATE purchase_orders SET status = ? WHERE id = ?').run(fullyReceived ? 'received' : 'partially_received', order.id);

    // Apply movements
    for (const m of movements) {
        db.prepare(`INSERT INTO inventory_movements
          (id, business_id, warehouse_id, item_id, variant_id, location_id, movement_type, quantity, uom,
           unit_cost, total_cost, reference_type, reference_id, notes, created_by, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
          .run(m.movementId, m.businessId, m.warehouseId, m.itemId, m.variantId || '', m.locationId || '',
            m.movementType, m.quantity, m.uom || 'piece', m.unitCost || 0,
            (m.quantity || 0) * (m.unitCost || 0), 'GOODS_RECEIPT', receipt.id, m.notes || '', m.createdBy || '', now);

        db.prepare(`INSERT OR IGNORE INTO inventory_balances
          (id, business_id, warehouse_id, item_id, variant_id, location_id, on_hand, reserved, available,
           incoming, in_transit, damaged, quarantined, min_stock, max_stock, reorder_point, safety_stock, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ?)`)
          .run(require('node:crypto').randomUUID(), m.businessId, m.warehouseId, m.itemId, m.variantId || '', m.locationId || '', now);
        db.prepare(`UPDATE inventory_balances
          SET on_hand = on_hand + ?,
              available = available + ?,
              updated_at = ?
          WHERE business_id = ? AND warehouse_id = ? AND item_id = ? AND variant_id = ? AND location_id = ?`)
          .run(m.quantity, m.quantity, now, m.businessId, m.warehouseId, m.itemId, m.variantId || '', m.locationId || '');
    }

    const res = { statusCode: 201, body: { receipt, items: receiptItems } };
    if (idempotencyKey) {
      db.prepare(`INSERT INTO idempotency_records
        (key, business_id, status_code, response_body, created_at)
        VALUES (?, ?, ?, ?, ?)`)
        .run(`grn:${idempotencyKey}`, businessId, res.statusCode, JSON.stringify(res.body), now);
    }

    db.exec('COMMIT');
    return res;
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch {}
    throw err;
  }
}

function recordAppointmentAtomic(db, input) {
  const now = new Date().toISOString();
  const appointmentId = input.appointmentId || require('node:crypto').randomUUID();
  db.exec('BEGIN IMMEDIATE');
  try {
    if (input.customerPhone) {
      db.prepare(`
        INSERT OR IGNORE INTO customer_profiles (phone, business_id, name, created_at)
        VALUES (?, ?, ?, ?)
      `).run(input.customerPhone, input.businessId, 'Customer ' + input.customerPhone, now);
    }
    if (input.staffId) {
      console.error('Auto-creating staff profile for:', input.staffId);
      db.prepare(`
        INSERT OR IGNORE INTO staff_profiles (id, business_id, name, phone, role, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(input.staffId, input.businessId, 'Staff ' + input.staffId, '', 'staff', now);
    }

    if (input.staffId && input.slotTime) {
      const conflict = db.prepare(`
        SELECT id FROM appointments
        WHERE staff_id = ? AND slot_time = ? AND status != 'cancelled'
      `).get(input.staffId, input.slotTime);
      if (conflict) {
        throw new Error('Staff is already booked for this time slot');
      }
    }

    db.prepare(`
      INSERT INTO appointments
      (id, business_id, customer_phone, service_id, staff_id, slot_time, duration_minutes, buffer_minutes, status, notes, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      appointmentId,
      input.businessId,
      input.customerPhone,
      input.serviceId || '',
      input.staffId || '',
      input.slotTime,
      input.durationMinutes || 30,
      input.bufferMinutes || 0,
      input.status || 'requested',
      input.notes || '',
      now,
      now
    );

    const created = db.prepare('SELECT * FROM appointments WHERE id = ?').get(appointmentId);
    const formatted = {
      id: created.id,
      businessId: created.business_id,
      customerPhone: created.customer_phone,
      serviceId: created.service_id || undefined,
      staffId: created.staff_id || undefined,
      slotTime: created.slot_time,
      durationMinutes: created.duration_minutes,
      bufferMinutes: created.buffer_minutes,
      status: created.status,
      notes: created.notes || undefined,
      createdAt: created.created_at,
      updatedAt: created.updated_at || undefined
    };
    db.exec('COMMIT');
    return formatted;
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch {}
    throw err;
  }
}

module.exports = { initDb, readData, writeData, readSessions, writeSessions, recordInventoryMovementAtomic, receivePurchaseOrderAtomic, recordAppointmentAtomic, getIdempotencyRecord, saveIdempotencyRecord };
