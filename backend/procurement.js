'use strict';

const crypto = require('node:crypto');

const PO_STATUSES = ['draft', 'submitted', 'approved', 'partially_received', 'received', 'cancelled'];
const PO_TRANSITIONS = {
  draft: ['submitted', 'cancelled'],
  submitted: ['approved', 'cancelled'],
  approved: ['partially_received', 'received', 'cancelled'],
  partially_received: ['received', 'cancelled'],
  received: [],
  cancelled: []
};
const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PAGE_SIZE = 20;

function money(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function integerQuantity(value, label) {
  const quantity = Number(value);
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 1000000) {
    throw Object.assign(new Error(`${label} must be a whole number from 0 to 1,000,000`), { statusCode: 400 });
  }
  return quantity;
}

function rate(value, label, max = 100000000) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0 || amount > max) {
    throw Object.assign(new Error(`${label} must be a finite non-negative amount`), { statusCode: 400 });
  }
  return money(amount);
}

function percent(value, label) {
  const amount = value === undefined || value === null || value === '' ? 0 : Number(value);
  if (!Number.isFinite(amount) || amount < 0 || amount > 100) {
    throw Object.assign(new Error(`${label} must be between 0 and 100`), { statusCode: 400 });
  }
  return money(amount);
}

function dateOnly(value) {
  if (value === undefined || value === null || value === '') return '';
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) {
    throw Object.assign(new Error('Expected delivery date must use YYYY-MM-DD'), { statusCode: 400 });
  }
  return value;
}

function boundedText(value, label, max, required = false) {
  const text = value === undefined || value === null ? '' : String(value).trim();
  if (required && !text) throw Object.assign(new Error(`${label} is required`), { statusCode: 400 });
  if (text.length > max) throw Object.assign(new Error(`${label} must be at most ${max} characters`), { statusCode: 400 });
  return text;
}

function supplierSnapshot(supplier) {
  return {
    id: supplier.id,
    name: supplier.name,
    supplierCode: supplier.supplierCode || '',
    contactPerson: supplier.contactPerson || '',
    phone: supplier.phone || '',
    email: supplier.email || '',
    gstin: supplier.gstin || '',
    address: supplier.address || ''
  };
}

function warehouseSnapshot(warehouse) {
  return { id: warehouse.id, name: warehouse.name, code: warehouse.code || '', address: warehouse.address || '' };
}

function appendStatus(record, status, actor, reason) {
  const now = new Date().toISOString();
  record.statusHistory = Array.isArray(record.statusHistory) ? record.statusHistory : [];
  record.statusHistory.push({ status, actor, changedAt: now, reason: reason || '' });
  record.status = status;
  record.updatedAt = now;
  if (status === 'submitted') record.submittedAt = now;
  if (status === 'approved') record.approvedAt = now;
  if (status === 'cancelled') {
    record.cancelledAt = now;
    record.cancellationReason = reason || '';
  }
}

function nextDocumentNumber(records, businessId, field, prefix) {
  const year = new Date().getUTCFullYear();
  const pattern = new RegExp(`^${prefix}-${year}-(\\d+)$`);
  const highest = (records || [])
    .filter(record => record.businessId === businessId)
    .reduce((max, record) => {
      const match = pattern.exec(record[field] || '');
      return match ? Math.max(max, Number(match[1])) : max;
    }, 0);
  return `${prefix}-${year}-${String(highest + 1).padStart(5, '0')}`;
}

function normalizeSupplier(input, existing = {}) {
  const name = boundedText(input.name === undefined ? existing.name : input.name, 'Supplier name', 120, true);
  const contactPerson = boundedText(input.contactPerson === undefined ? existing.contactPerson : input.contactPerson, 'Contact person', 100);
  const phone = boundedText(input.phone === undefined ? existing.phone : input.phone, 'Supplier phone', 20);
  if (phone && !/^[0-9+\-\s()]{7,20}$/.test(phone)) {
    throw Object.assign(new Error('Supplier phone contains invalid characters'), { statusCode: 400 });
  }
  const email = boundedText(input.email === undefined ? existing.email : input.email, 'Supplier email', 160);
  if (email && !EMAIL_PATTERN.test(email)) throw Object.assign(new Error('Enter a valid supplier email'), { statusCode: 400 });
  const address = boundedText(input.address === undefined ? existing.address : input.address, 'Supplier address', 400);
  const gstin = boundedText(input.gstin === undefined ? existing.gstin : input.gstin, 'GSTIN', 15).toUpperCase();
  if (gstin && !GSTIN_PATTERN.test(gstin)) throw Object.assign(new Error('Enter a valid 15-character GSTIN'), { statusCode: 400 });
  const supplierCode = boundedText(input.supplierCode === undefined ? existing.supplierCode : input.supplierCode, 'Supplier code', 32).toUpperCase();
  if (supplierCode && !CODE_PATTERN.test(supplierCode)) {
    throw Object.assign(new Error('Supplier code may contain letters, numbers, hyphens, and underscores'), { statusCode: 400 });
  }
  const notes = boundedText(input.notes === undefined ? existing.notes : input.notes, 'Supplier notes', 1000);
  return { name, contactPerson, phone, email, address, gstin, supplierCode, notes };
}

function ensureUniqueSupplierCode(data, businessId, supplierCode, supplierId) {
  if (!supplierCode) return;
  const duplicate = (data.suppliers || []).find(supplier =>
    supplier.businessId === businessId &&
    supplier.supplierCode.toUpperCase() === supplierCode.toUpperCase() &&
    supplier.id !== supplierId
  );
  if (duplicate) throw Object.assign(new Error('Supplier code is already used by this business'), { statusCode: 409 });
}

function priceLine(input, catalogItem, variant) {
  const quantityOrdered = integerQuantity(input.quantity, 'Ordered quantity');
  if (quantityOrdered < 1) throw Object.assign(new Error('Each purchase line needs a quantity of at least 1'), { statusCode: 400 });
  const unitPrice = rate(input.unitPrice, 'Purchase rate');
  const discountPercent = percent(input.discountPercent, 'Discount percent');
  const taxPercent = percent(input.taxPercent === undefined ? catalogItem.taxPercent : input.taxPercent, 'Tax percent');
  const gross = money(quantityOrdered * unitPrice);
  const discountAmount = money(gross * discountPercent / 100);
  const taxable = money(gross - discountAmount);
  const taxAmount = money(taxable * taxPercent / 100);
  return {
    quantityOrdered,
    unitPrice,
    discountPercent,
    discountAmount,
    taxPercent,
    taxAmount,
    totalPrice: money(taxable + taxAmount),
    itemName: catalogItem.name,
    variantName: variant ? (variant.name || variant.label || variant.sku || '') : '',
    sku: variant?.sku || catalogItem.sku || '',
    uom: boundedText(input.uom || catalogItem.uom || 'piece', 'Unit', 24) || 'piece'
  };
}

function findCatalogLine(data, businessId, itemId, variantId) {
  const catalog = (data.catalog && data.catalog[businessId]) || [];
  const item = catalog.find(entry => entry.id === itemId && !entry.deleted);
  if (!item) throw Object.assign(new Error('Catalog item does not belong to this business'), { statusCode: 400 });
  if (item.type === 'service') throw Object.assign(new Error('Services cannot be purchased into inventory'), { statusCode: 400 });
  const variants = Array.isArray(item.variants) ? item.variants : [];
  if (variants.length && !variantId) throw Object.assign(new Error(`Select a variant for ${item.name}`), { statusCode: 400 });
  const variant = variantId ? variants.find(entry => entry.id === variantId) : null;
  if (variantId && !variant) throw Object.assign(new Error('Selected variant does not belong to the catalog item'), { statusCode: 400 });
  return { item, variant };
}

function buildPurchaseOrder(data, business, input, actor) {
  const supplier = (data.suppliers || []).find(entry => entry.id === input.supplierId && entry.businessId === business.id);
  if (!supplier || supplier.isActive === false) {
    console.error('PO creation error: supplier not found or inactive', { supplierId: input.supplierId, businessId: business.id });
    throw Object.assign(new Error('Select an active supplier belonging to this business'), { statusCode: 400 });
  }
  const warehouse = (data.warehouses || []).find(entry => entry.id === input.warehouseId && entry.businessId === business.id && entry.isActive !== false);
  if (!warehouse) {
      console.error('PO creation error: warehouse not found or inactive', { warehouseId: input.warehouseId, businessId: business.id });
      throw Object.assign(new Error('Select an active destination warehouse belonging to this business'), { statusCode: 400 });
  }
  if (!Array.isArray(input.items) || !input.items.length || input.items.length > 200) {
    throw Object.assign(new Error('A purchase order needs between 1 and 200 lines'), { statusCode: 400 });
  }

  const seen = new Set();
  const items = input.items.map(raw => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Object.assign(new Error('Each purchase line must be an object'), { statusCode: 400 });
    const itemId = boundedText(raw.itemId, 'Catalog item', 80, true);
    const variantId = boundedText(raw.variantId, 'Variant', 80);
    const key = `${itemId}:${variantId}`;
    if (seen.has(key)) throw Object.assign(new Error('Duplicate catalog item and variant on one purchase order'), { statusCode: 409 });
    seen.add(key);
    const { item, variant } = findCatalogLine(data, business.id, itemId, variantId);
    return {
      id: crypto.randomUUID(),
      itemId,
      variantId,
      ...priceLine(raw, item, variant),
      quantityReceived: 0,
      quantityDamaged: 0,
      quantityRejected: 0
    };
  });

  const now = new Date().toISOString();
  const order = {
    id: crypto.randomUUID(),
    businessId: business.id,
    supplierId: supplier.id,
    warehouseId: warehouse.id,
    poNumber: nextDocumentNumber(data.purchaseOrders, business.id, 'poNumber', 'PO'),
    status: 'draft',
    expectedDeliveryDate: dateOnly(input.expectedDeliveryDate),
    supplierReference: boundedText(input.supplierReference, 'Supplier reference', 80),
    notes: boundedText(input.notes, 'Purchase order notes', 1000),
    supplierSnapshot: supplierSnapshot(supplier),
    warehouseSnapshot: warehouseSnapshot(warehouse),
    subtotal: money(items.reduce((sum, item) => sum + item.quantityOrdered * item.unitPrice, 0)),
    discountTotal: money(items.reduce((sum, item) => sum + item.discountAmount, 0)),
    taxTotal: money(items.reduce((sum, item) => sum + item.taxAmount, 0)),
    totalAmount: money(items.reduce((sum, item) => sum + item.totalPrice, 0)),
    statusHistory: [],
    createdBy: actor,
    createdAt: now,
    updatedAt: now
  };
  appendStatus(order, 'draft', actor, 'Purchase order created');
  return { order, items };
}

function receiveGoods(data, business, order, input, actor, idempotencyKey) {
  if (!['approved', 'partially_received'].includes(order.status)) {
    throw Object.assign(new Error('Goods can only be received against an approved purchase order'), { statusCode: 409 });
  }
  if (!Array.isArray(input.items) || !input.items.length) {
    throw Object.assign(new Error('A goods receipt needs at least one line'), { statusCode: 400 });
  }
  const lines = (data.purchaseOrderItems || []).filter(item => item.poId === order.id);
  const seen = new Set();
  const receiptId = crypto.randomUUID();
  const receiptItems = [];
  const movements = [];

  for (const raw of input.items) {
    const poItemId = boundedText(raw.poItemId, 'Purchase order line', 80, true);
    if (seen.has(poItemId)) throw Object.assign(new Error('Duplicate purchase order line on one receipt'), { statusCode: 409 });
    seen.add(poItemId);
    const line = lines.find(item => item.id === poItemId);
    if (!line) throw Object.assign(new Error('Receipt line does not belong to this purchase order'), { statusCode: 400 });
    const accepted = integerQuantity(raw.quantityAccepted, 'Accepted quantity');
    const damaged = integerQuantity(raw.quantityDamaged || 0, 'Damaged quantity');
    const rejected = integerQuantity(raw.quantityRejected || 0, 'Rejected quantity');
    if (accepted + damaged + rejected < 1) throw Object.assign(new Error('Enter a received quantity for each receipt line'), { statusCode: 400 });
    if (rejected > 0 && !boundedText(raw.rejectionReason, 'Rejection reason', 300)) {
      throw Object.assign(new Error('A rejection reason is required when quantity is rejected'), { statusCode: 400 });
    }
    const outstanding = line.quantityOrdered - line.quantityReceived - (line.quantityDamaged || 0) - (line.quantityRejected || 0);
    if (accepted + damaged + rejected > outstanding) {
      throw Object.assign(new Error(`Cannot receive more than the outstanding quantity for ${line.itemName || 'an item'}`), { statusCode: 409 });
    }
    const receiptItemId = crypto.randomUUID();
    const movementId = accepted > 0 ? crypto.randomUUID() : '';
    receiptItems.push({
      id: receiptItemId,
      grnId: receiptId,
      poItemId,
      itemId: line.itemId,
      variantId: line.variantId || '',
      itemName: line.itemName || '',
      variantName: line.variantName || '',
      quantityAccepted: accepted,
      quantityDamaged: damaged,
      quantityRejected: rejected,
      rejectionReason: rejected > 0 ? boundedText(raw.rejectionReason, 'Rejection reason', 300, true) : '',
      unitCost: line.unitPrice,
      batchNumber: boundedText(raw.batchNumber, 'Batch number', 80),
      expiryDate: dateOnly(raw.expiryDate),
      movementId,
      uom: line.uom || 'piece'
    });
    if (accepted > 0) {
      movements.push({
        movementId,
        businessId: business.id,
        warehouseId: order.warehouseId,
        itemId: line.itemId,
        variantId: line.variantId || '',
        movementType: 'PURCHASE',
        quantity: accepted,
        uom: line.uom || 'piece',
        unitCost: line.unitPrice,
        referenceType: 'GOODS_RECEIPT',
        notes: `Accepted on goods receipt for ${order.poNumber}`,
        createdBy: actor
      });
    }
  }

  const now = new Date().toISOString();
  const receipt = {
    id: receiptId,
    businessId: business.id,
    poId: order.id,
    supplierId: order.supplierId,
    warehouseId: order.warehouseId,
    grnNumber: nextDocumentNumber(data.goodsReceipts, business.id, 'grnNumber', 'GRN'),
    challanNumber: boundedText(input.challanNumber, 'Supplier challan number', 80),
    status: 'posted',
    idempotencyKey: idempotencyKey || '',
    receivedBy: actor,
    notes: boundedText(input.notes, 'Receipt notes', 1000),
    createdAt: now
  };
  return { receipt, receiptItems, movements };
}

function applyReceiptQuantities(data, order, receiptItems) {
  for (const received of receiptItems) {
    const line = data.purchaseOrderItems.find(item => item.id === received.poItemId && item.poId === order.id);
    line.quantityReceived += received.quantityAccepted;
    line.quantityDamaged = (line.quantityDamaged || 0) + received.quantityDamaged;
    line.quantityRejected = (line.quantityRejected || 0) + received.quantityRejected;
  }
}

function receiptOutstanding(lines) {
  return lines.some(line =>
    line.quantityReceived + (line.quantityDamaged || 0) + (line.quantityRejected || 0) < line.quantityOrdered
  );
}

function paginate(records, url) {
  const requested = Number(url.searchParams.get('page') || 1);
  const page = Number.isInteger(requested) && requested > 0 ? requested : 1;
  const start = (page - 1) * PAGE_SIZE;
  return {
    page,
    pageSize: PAGE_SIZE,
    total: records.length,
    pageCount: Math.max(1, Math.ceil(records.length / PAGE_SIZE)),
    records: records.slice(start, start + PAGE_SIZE)
  };
}

function listSuppliers(data, businessId, url) {
  const query = String(url.searchParams.get('q') || '').trim().toLowerCase();
  const active = url.searchParams.get('active');
  let records = (data.suppliers || []).filter(supplier => supplier.businessId === businessId);
  if (active === 'true') records = records.filter(supplier => supplier.isActive !== false);
  if (active === 'false') records = records.filter(supplier => supplier.isActive === false);
  if (query) {
    records = records.filter(supplier =>
      [supplier.name, supplier.supplierCode, supplier.contactPerson, supplier.phone, supplier.email, supplier.gstin]
        .join(' ').toLowerCase().includes(query)
    );
  }
  records.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const page = paginate(records, url);
  return { suppliers: page.records, page: page.page, pageSize: page.pageSize, total: page.total, pageCount: page.pageCount };
}

function procurementSummary(data, businessId) {
  const orders = (data.purchaseOrders || []).filter(order => order.businessId === businessId);
  const lowStock = (data.inventoryBalances || []).filter(balance =>
    balance.businessId === businessId && balance.reorderPoint > 0 && balance.available <= balance.reorderPoint
  );
  return {
    suppliers: (data.suppliers || []).filter(supplier => supplier.businessId === businessId && supplier.isActive !== false).length,
    draft: orders.filter(order => order.status === 'draft').length,
    awaitingApproval: orders.filter(order => order.status === 'submitted').length,
    open: orders.filter(order => ['approved', 'partially_received'].includes(order.status)).length,
    received: orders.filter(order => order.status === 'received').length,
    lowStockCount: lowStock.length,
    lowStock: lowStock.slice(0, 20)
  };
}

async function handleProcurementRoutes(context) {
  console.log('Procurement route:', context.req.url);
  const { req, res, url, body, json, readData, writeData, db, dbAdapter, DB_BACKEND, isDemoMode, requireOwner, text } = context;
  const path = url.pathname;
  const isProcurement = /^\/api\/owner\/(?:businesses\/[^/]+\/(?:suppliers|purchase-orders|goods-receipts|procurement-summary)|suppliers\/[^/]+|purchase-orders\/[^/]+(?:\/(?:submit|approve|cancel|receive))?|goods-receipts\/[^/]+)$/.test(path);
  if (!isProcurement) return false;

  const session = requireOwner(req, res);
  if (!session) return true;
  const parts = path.split('/');
  const data = readData(req, url);
  const ownedBusiness = businessId => {
    const business = (data.businesses || []).find(item => item.id === businessId);
    if (!business) return { error: [404, 'Business not found'] };
    if (business.phone !== session.phone) return { error: [403, 'Access denied'] };
    return { business };
  };

  try {
    if (req.method === 'GET' && /^\/api\/owner\/businesses\/[^/]+\/procurement-summary$/.test(path)) {
      const { business, error } = ownedBusiness(parts[4]);
      if (error) return json(res, error[0], { error: error[1] }), true;
      return json(res, 200, procurementSummary(data, business.id)), true;
    }

    if (req.method === 'GET' && /^\/api\/owner\/businesses\/[^/]+\/suppliers$/.test(path)) {
      const { business, error } = ownedBusiness(parts[4]);
      if (error) return json(res, error[0], { error: error[1] }), true;
      return json(res, 200, listSuppliers(data, business.id, url)), true;
    }

    if (req.method === 'POST' && /^\/api\/owner\/businesses\/[^/]+\/suppliers$/.test(path)) {
      const { business, error } = ownedBusiness(parts[4]);
      if (error) return json(res, error[0], { error: error[1] }), true;
      const input = await body(req);
      const fields = normalizeSupplier(input);
      ensureUniqueSupplierCode(data, business.id, fields.supplierCode);
      const now = new Date().toISOString();
      const supplier = { id: crypto.randomUUID(), businessId: business.id, ...fields, isActive: true, createdAt: now, updatedAt: now };
      data.suppliers = data.suppliers || [];
      data.suppliers.push(supplier);
      writeData(data, req, url);
      return json(res, 201, { supplier }), true;
    }

    if (req.method === 'GET' && /^\/api\/owner\/suppliers\/[^/]+$/.test(path)) {
      const supplier = (data.suppliers || []).find(item => item.id === parts[4]);
      if (!supplier) return json(res, 404, { error: 'Supplier not found' }), true;
      const { error } = ownedBusiness(supplier.businessId);
      if (error) return json(res, error[0], { error: error[1] }), true;
      const history = (data.purchaseOrders || [])
        .filter(order => order.supplierId === supplier.id)
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      return json(res, 200, { supplier, purchaseOrders: history }), true;
    }

    if (req.method === 'PATCH' && /^\/api\/owner\/suppliers\/[^/]+$/.test(path)) {
      const supplier = (data.suppliers || []).find(item => item.id === parts[4]);
      if (!supplier) return json(res, 404, { error: 'Supplier not found' }), true;
      const { error } = ownedBusiness(supplier.businessId);
      if (error) return json(res, error[0], { error: error[1] }), true;
      const input = await body(req);
      const fields = normalizeSupplier(input, supplier);
      ensureUniqueSupplierCode(data, supplier.businessId, fields.supplierCode, supplier.id);
      Object.assign(supplier, fields, { updatedAt: new Date().toISOString() });
      if (typeof input.isActive === 'boolean') {
        supplier.isActive = input.isActive;
        supplier.deactivatedAt = input.isActive ? undefined : new Date().toISOString();
      }
      writeData(data, req, url);
      return json(res, 200, { supplier }), true;
    }

    if (req.method === 'GET' && /^\/api\/owner\/businesses\/[^/]+\/purchase-orders$/.test(path)) {
      const { business, error } = ownedBusiness(parts[4]);
      if (error) return json(res, error[0], { error: error[1] }), true;
      const status = text(url.searchParams.get('status') || '');
      if (status && !PO_STATUSES.includes(status)) return json(res, 400, { error: 'Invalid purchase order status' }), true;
      const records = (data.purchaseOrders || [])
        .filter(order => order.businessId === business.id && (!status || order.status === status))
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
        .map(order => ({ ...order, items: (data.purchaseOrderItems || []).filter(item => item.poId === order.id) }));
      const page = Number(url.searchParams.get('page') || 1);
      const start = (Math.max(1, page) - 1) * 20;
      return json(res, 200, { purchaseOrders: records.slice(start, start + 20), total: records.length, page: Math.max(1, page), pageSize: 20 }), true;
    }

    if (req.method === 'POST' && /^\/api\/owner\/businesses\/[^/]+\/purchase-orders$/.test(path)) {
      const { business, error } = ownedBusiness(parts[4]);
      if (error) return json(res, error[0], { error: error[1] }), true;
      const created = buildPurchaseOrder(data, business, await body(req), session.phone);
      data.purchaseOrders = data.purchaseOrders || [];
      data.purchaseOrderItems = data.purchaseOrderItems || [];
      data.purchaseOrders.push(created.order);
      created.items.forEach(item => data.purchaseOrderItems.push({ ...item, poId: created.order.id }));
      writeData(data, req, url);
      return json(res, 201, { purchaseOrder: created.order, items: created.items }), true;
    }

    const orderMatch = path.match(/^\/api\/owner\/purchase-orders\/([^/]+)(?:\/(submit|approve|cancel|receive))?$/);
    if (orderMatch) {
      const order = (data.purchaseOrders || []).find(item => item.id === orderMatch[1]);
      if (!order) return json(res, 404, { error: 'Purchase order not found' }), true;
      const { business, error } = ownedBusiness(order.businessId);
      if (error) return json(res, error[0], { error: error[1] }), true;
      const items = (data.purchaseOrderItems || []).filter(item => item.poId === order.id);
      const receipts = (data.goodsReceipts || []).filter(receipt => receipt.poId === order.id)
        .map(receipt => ({ ...receipt, items: (data.goodsReceiptItems || []).filter(item => item.grnId === receipt.id) }));
      if (req.method === 'GET' && !orderMatch[2]) return json(res, 200, { purchaseOrder: order, items, goodsReceipts: receipts }), true;
      if (req.method === 'PATCH' && !orderMatch[2]) {
        if (order.status !== 'draft') return json(res, 409, { error: 'Only a draft purchase order can be edited' }), true;
        const input = await body(req);
        const replacement = buildPurchaseOrder(data, business, { ...input, supplierId: input.supplierId || order.supplierId, warehouseId: input.warehouseId || order.warehouseId }, session.phone);
        Object.assign(order, replacement.order, { id: order.id, poNumber: order.poNumber, createdAt: order.createdAt, createdBy: order.createdBy });
        data.purchaseOrderItems = (data.purchaseOrderItems || []).filter(item => item.poId !== order.id);
        replacement.items.forEach(item => data.purchaseOrderItems.push({ ...item, poId: order.id }));
        writeData(data, req, url);
        return json(res, 200, { purchaseOrder: order, items: replacement.items }), true;
      }
      if (req.method === 'POST' && ['submit', 'approve', 'cancel'].includes(orderMatch[2])) {
        const next = { submit: 'submitted', approve: 'approved', cancel: 'cancelled' }[orderMatch[2]];
        if (!(PO_TRANSITIONS[order.status] || []).includes(next)) return json(res, 409, { error: `Invalid transition from ${order.status} to ${next}` }), true;
        const input = req.headers['content-length'] === '0' ? {} : await body(req).catch(() => ({}));
        const reason = text(input.reason || '') || '';
        if (next === 'cancelled' && !reason) return json(res, 400, { error: 'A cancellation reason is required' }), true;
        appendStatus(order, next, session.phone, reason);
        writeData(data, req, url);
        return json(res, 200, { purchaseOrder: order }), true;
      }
      if (req.method === 'POST' && orderMatch[2] === 'receive') {
        if (!db || DB_BACKEND !== 'sqlite' || isDemoMode(req, url)) return json(res, 503, { error: 'Atomic goods receiving requires the SQLite backend' }), true;
        const input = await body(req);
        const idempotencyKey = text(req.headers['idempotency-key'] || req.headers['x-idempotency-key'] || input.idempotencyKey || '') || '';
        if (idempotencyKey) {
          const cached = dbAdapter.getIdempotencyRecord(db, business.id, `grn:${idempotencyKey}`);
          if (cached) return json(res, cached.statusCode, cached.body), true;
        }
        const received = receiveGoods(data, business, order, input, session.phone, idempotencyKey);
        const response = dbAdapter.receivePurchaseOrderAtomic(db, {
          businessId: business.id,
          order,
          receipt: received.receipt,
          receiptItems: received.receiptItems,
          movements: received.movements,
          idempotencyKey
        });
        return json(res, response.statusCode, response.body), true;
      }
    }

    if (req.method === 'GET' && /^\/api\/owner\/businesses\/[^/]+\/goods-receipts$/.test(path)) {
      const { business, error } = ownedBusiness(parts[4]);
      if (error) return json(res, error[0], { error: error[1] }), true;
      const receipts = (data.goodsReceipts || []).filter(receipt => receipt.businessId === business.id)
        .map(receipt => ({ ...receipt, items: (data.goodsReceiptItems || []).filter(item => item.grnId === receipt.id) }));
      return json(res, 200, { goodsReceipts: receipts }), true;
    }
    if (req.method === 'GET' && /^\/api\/owner\/goods-receipts\/[^/]+$/.test(path)) {
      const receipt = (data.goodsReceipts || []).find(item => item.id === parts[4]);
      if (!receipt) return json(res, 404, { error: 'Goods receipt not found' }), true;
      const { error } = ownedBusiness(receipt.businessId);
      if (error) return json(res, error[0], { error: error[1] }), true;
      return json(res, 200, { goodsReceipt: receipt, items: (data.goodsReceiptItems || []).filter(item => item.grnId === receipt.id) }), true;
    }
    return json(res, 405, { error: 'Method not allowed' }), true;
  } catch (error) {
    console.error('Procurement error:', error.stack || error);
    return json(res, error.statusCode || 500, { error: error.statusCode ? error.message : 'Procurement request failed' }), true;
  }
}

module.exports = {
  PO_STATUSES,
  PO_TRANSITIONS,
  normalizeSupplier,
  ensureUniqueSupplierCode,
  buildPurchaseOrder,
  receiveGoods,
  applyReceiptQuantities,
  receiptOutstanding,
  appendStatus,
  listSuppliers,
  procurementSummary,
  nextDocumentNumber,
  handleProcurementRoutes
};
