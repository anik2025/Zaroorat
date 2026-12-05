-- Migration 013: Advanced Inventory, Warehouse & Stock Movement Ledger (Phase B4)

CREATE TABLE IF NOT EXISTS warehouses (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  branch_id TEXT DEFAULT '',
  name TEXT NOT NULL,
  code TEXT DEFAULT '',
  address TEXT DEFAULT '',
  city TEXT DEFAULT '',
  state TEXT DEFAULT '',
  is_active INTEGER DEFAULT 1,
  is_default INTEGER DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_warehouses_business ON warehouses(business_id);
CREATE INDEX IF NOT EXISTS idx_warehouses_branch ON warehouses(branch_id);

CREATE TABLE IF NOT EXISTS warehouse_locations (
  id TEXT PRIMARY KEY,
  warehouse_id TEXT NOT NULL,
  name TEXT NOT NULL,
  zone TEXT DEFAULT '',
aisle TEXT DEFAULT '',
  rack TEXT DEFAULT '',
  shelf TEXT DEFAULT '',
  bin TEXT DEFAULT '',
  is_active INTEGER DEFAULT 1,
  created_at TEXT NOT NULL,
  FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_locations_warehouse ON warehouse_locations(warehouse_id);

CREATE TABLE IF NOT EXISTS inventory_balances (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  warehouse_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  variant_id TEXT DEFAULT '',
  location_id TEXT DEFAULT '',
  on_hand INTEGER DEFAULT 0,
  reserved INTEGER DEFAULT 0,
  available INTEGER DEFAULT 0,
  incoming INTEGER DEFAULT 0,
  in_transit INTEGER DEFAULT 0,
  damaged INTEGER DEFAULT 0,
  quarantined INTEGER DEFAULT 0,
  min_stock INTEGER DEFAULT 0,
  max_stock INTEGER DEFAULT 0,
  reorder_point INTEGER DEFAULT 0,
  safety_stock INTEGER DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_inventory_balance_unique ON inventory_balances(business_id, warehouse_id, item_id, variant_id, location_id);
CREATE INDEX IF NOT EXISTS idx_inventory_balance_item ON inventory_balances(item_id, variant_id);

CREATE TABLE IF NOT EXISTS inventory_movements (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  warehouse_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  variant_id TEXT DEFAULT '',
  location_id TEXT DEFAULT '',
  movement_type TEXT NOT NULL, -- PURCHASE, SALE, TRANSFER_OUT, TRANSFER_IN, ADJUSTMENT, RETURN_CUSTOMER, RETURN_SUPPLIER, INITIAL
  quantity INTEGER NOT NULL,
  uom TEXT DEFAULT 'piece',
  unit_cost REAL DEFAULT 0,
  total_cost REAL DEFAULT 0,
  reference_type TEXT DEFAULT '',
  reference_id TEXT DEFAULT '',
  batch_id TEXT DEFAULT '',
  serial_number TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  created_by TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_movements_business ON inventory_movements(business_id);
CREATE INDEX IF NOT EXISTS idx_movements_item ON inventory_movements(item_id, variant_id);
CREATE INDEX IF NOT EXISTS idx_movements_warehouse ON inventory_movements(warehouse_id);
CREATE INDEX IF NOT EXISTS idx_movements_ref ON inventory_movements(reference_type, reference_id);

CREATE TABLE IF NOT EXISTS stock_transfers (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  source_warehouse_id TEXT NOT NULL,
  destination_warehouse_id TEXT NOT NULL,
  transfer_number TEXT NOT NULL,
  status TEXT DEFAULT 'draft', -- draft, dispatched, in_transit, received, partial, cancelled
  notes TEXT DEFAULT '',
  dispatched_at TEXT,
  received_at TEXT,
  created_by TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_transfers_business ON stock_transfers(business_id);

CREATE TABLE IF NOT EXISTS stock_transfer_items (
  id TEXT PRIMARY KEY,
  transfer_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  variant_id TEXT DEFAULT '',
  quantity_dispatched INTEGER NOT NULL,
  quantity_received INTEGER DEFAULT 0,
  quantity_damaged INTEGER DEFAULT 0,
  uom TEXT DEFAULT 'piece',
  FOREIGN KEY (transfer_id) REFERENCES stock_transfers(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_transfer_items_transfer ON stock_transfer_items(transfer_id);

CREATE TABLE IF NOT EXISTS suppliers (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  name TEXT NOT NULL,
  contact_person TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  email TEXT DEFAULT '',
  address TEXT DEFAULT '',
  gstin TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_suppliers_business ON suppliers(business_id);

CREATE TABLE IF NOT EXISTS purchase_orders (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  supplier_id TEXT NOT NULL,
  warehouse_id TEXT NOT NULL,
  po_number TEXT NOT NULL,
  status TEXT DEFAULT 'draft', -- draft, sent, confirmed, partially_received, received, cancelled
  total_amount REAL DEFAULT 0,
  expected_delivery_date TEXT,
  notes TEXT DEFAULT '',
  created_by TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT,
  FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
);

CREATE INDEX IF NOT EXISTS idx_po_business ON purchase_orders(business_id);

CREATE TABLE IF NOT EXISTS purchase_order_items (
  id TEXT PRIMARY KEY,
  po_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  variant_id TEXT DEFAULT '',
  quantity_ordered INTEGER NOT NULL,
  quantity_received INTEGER DEFAULT 0,
  unit_price REAL DEFAULT 0,
  total_price REAL DEFAULT 0,
  uom TEXT DEFAULT 'piece',
  FOREIGN KEY (po_id) REFERENCES purchase_orders(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_po_items_po ON purchase_order_items(po_id);

CREATE TABLE IF NOT EXISTS goods_receipts (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  po_id TEXT DEFAULT '',
  warehouse_id TEXT NOT NULL,
  grn_number TEXT NOT NULL,
  challan_number TEXT DEFAULT '',
  received_by TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_grn_business ON goods_receipts(business_id);

CREATE TABLE IF NOT EXISTS goods_receipt_items (
  id TEXT PRIMARY KEY,
  grn_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  variant_id TEXT DEFAULT '',
  quantity_accepted INTEGER NOT NULL,
  quantity_rejected INTEGER DEFAULT 0,
  unit_cost REAL DEFAULT 0,
  batch_number TEXT DEFAULT '',
  expiry_date TEXT DEFAULT '',
  uom TEXT DEFAULT 'piece',
  FOREIGN KEY (grn_id) REFERENCES goods_receipts(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_grn_items_grn ON goods_receipt_items(grn_id);

CREATE TABLE IF NOT EXISTS inventory_batches (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  variant_id TEXT DEFAULT '',
  batch_number TEXT NOT NULL,
  manufacture_date TEXT DEFAULT '',
  expiry_date TEXT DEFAULT '',
  initial_quantity INTEGER NOT NULL,
  current_quantity INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_batches_unique ON inventory_batches(business_id, item_id, variant_id, batch_number);

CREATE TABLE IF NOT EXISTS inventory_serials (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  variant_id TEXT DEFAULT '',
  serial_number TEXT NOT NULL,
  status TEXT DEFAULT 'in_stock', -- in_stock, allocated, sold, returned, damaged, scrapped
  warehouse_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_serials_unique ON inventory_serials(business_id, item_id, variant_id, serial_number);

CREATE TABLE IF NOT EXISTS stock_adjustments (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  warehouse_id TEXT NOT NULL,
  adjustment_number TEXT NOT NULL,
  reason TEXT NOT NULL, -- damage, theft, expiry, audit_correction, sample, opening_balance
  status TEXT DEFAULT 'approved',
  notes TEXT DEFAULT '',
  created_by TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_adjustments_business ON stock_adjustments(business_id);

CREATE TABLE IF NOT EXISTS stock_counts (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  warehouse_id TEXT NOT NULL,
  count_number TEXT NOT NULL,
  status TEXT DEFAULT 'in_progress', -- in_progress, completed, reconciled, cancelled
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  completed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_counts_business ON stock_counts(business_id);

CREATE TABLE IF NOT EXISTS stock_count_items (
  id TEXT PRIMARY KEY,
  count_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  variant_id TEXT DEFAULT '',
  system_quantity INTEGER NOT NULL,
  counted_quantity INTEGER NOT NULL,
  discrepancy INTEGER NOT NULL,
  status TEXT DEFAULT 'pending',
  FOREIGN KEY (count_id) REFERENCES stock_counts(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_count_items_count ON stock_count_items(count_id);
