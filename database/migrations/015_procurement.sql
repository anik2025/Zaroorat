-- Migration 015: Procurement — supplier codes, PO snapshots, GRN quantities (Milestone 6)
-- Additive only. Existing supplier / PO / GRN rows stay valid.

ALTER TABLE suppliers ADD COLUMN supplier_code TEXT DEFAULT '';
ALTER TABLE suppliers ADD COLUMN notes TEXT DEFAULT '';
ALTER TABLE suppliers ADD COLUMN is_active INTEGER DEFAULT 1;
ALTER TABLE suppliers ADD COLUMN updated_at TEXT;
ALTER TABLE suppliers ADD COLUMN deactivated_at TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_suppliers_code
  ON suppliers(business_id, supplier_code)
  WHERE supplier_code IS NOT NULL AND supplier_code != '';

ALTER TABLE purchase_orders ADD COLUMN supplier_reference TEXT DEFAULT '';
ALTER TABLE purchase_orders ADD COLUMN subtotal REAL DEFAULT 0;
ALTER TABLE purchase_orders ADD COLUMN discount_total REAL DEFAULT 0;
ALTER TABLE purchase_orders ADD COLUMN tax_total REAL DEFAULT 0;
ALTER TABLE purchase_orders ADD COLUMN supplier_snapshot TEXT DEFAULT '{}';
ALTER TABLE purchase_orders ADD COLUMN warehouse_snapshot TEXT DEFAULT '{}';
ALTER TABLE purchase_orders ADD COLUMN status_history TEXT DEFAULT '[]';
ALTER TABLE purchase_orders ADD COLUMN submitted_at TEXT;
ALTER TABLE purchase_orders ADD COLUMN approved_at TEXT;
ALTER TABLE purchase_orders ADD COLUMN cancelled_at TEXT;
ALTER TABLE purchase_orders ADD COLUMN cancellation_reason TEXT DEFAULT '';

CREATE UNIQUE INDEX IF NOT EXISTS idx_po_number
  ON purchase_orders(business_id, po_number);

ALTER TABLE purchase_order_items ADD COLUMN item_name TEXT DEFAULT '';
ALTER TABLE purchase_order_items ADD COLUMN variant_name TEXT DEFAULT '';
ALTER TABLE purchase_order_items ADD COLUMN sku TEXT DEFAULT '';
ALTER TABLE purchase_order_items ADD COLUMN discount_percent REAL DEFAULT 0;
ALTER TABLE purchase_order_items ADD COLUMN discount_amount REAL DEFAULT 0;
ALTER TABLE purchase_order_items ADD COLUMN tax_percent REAL DEFAULT 0;
ALTER TABLE purchase_order_items ADD COLUMN tax_amount REAL DEFAULT 0;
ALTER TABLE purchase_order_items ADD COLUMN quantity_damaged INTEGER DEFAULT 0;
ALTER TABLE purchase_order_items ADD COLUMN quantity_rejected INTEGER DEFAULT 0;

ALTER TABLE goods_receipts ADD COLUMN supplier_id TEXT DEFAULT '';
ALTER TABLE goods_receipts ADD COLUMN status TEXT DEFAULT 'posted';
ALTER TABLE goods_receipts ADD COLUMN idempotency_key TEXT DEFAULT '';

CREATE UNIQUE INDEX IF NOT EXISTS idx_grn_number
  ON goods_receipts(business_id, grn_number);

CREATE UNIQUE INDEX IF NOT EXISTS idx_grn_idempotency
  ON goods_receipts(business_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL AND idempotency_key != '';

ALTER TABLE goods_receipt_items ADD COLUMN po_item_id TEXT DEFAULT '';
ALTER TABLE goods_receipt_items ADD COLUMN item_name TEXT DEFAULT '';
ALTER TABLE goods_receipt_items ADD COLUMN variant_name TEXT DEFAULT '';
ALTER TABLE goods_receipt_items ADD COLUMN quantity_damaged INTEGER DEFAULT 0;
ALTER TABLE goods_receipt_items ADD COLUMN rejection_reason TEXT DEFAULT '';
ALTER TABLE goods_receipt_items ADD COLUMN movement_id TEXT DEFAULT '';
