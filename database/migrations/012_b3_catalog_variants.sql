-- Migration 012: Advanced Product, Service, Catalog & Variant Management (Phase B3)

CREATE TABLE IF NOT EXISTS product_variants (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  sku TEXT DEFAULT '',
  barcode TEXT DEFAULT '',
  name TEXT NOT NULL,
  price REAL DEFAULT 0,
  wholesale_price REAL DEFAULT 0,
  stock_quantity INTEGER DEFAULT 0,
  image_url TEXT DEFAULT '',
  attributes TEXT DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_variants_item ON product_variants(item_id);
CREATE INDEX IF NOT EXISTS idx_variants_sku ON product_variants(business_id, sku);

CREATE TABLE IF NOT EXISTS product_media (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  media_type TEXT DEFAULT 'image',
  url TEXT NOT NULL,
  is_primary INTEGER DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_media_item ON product_media(item_id);

-- Safely add B3 columns to catalog_items
ALTER TABLE catalog_items ADD COLUMN type TEXT DEFAULT 'goods';
ALTER TABLE catalog_items ADD COLUMN status TEXT DEFAULT 'published';
ALTER TABLE catalog_items ADD COLUMN sku TEXT DEFAULT '';
ALTER TABLE catalog_items ADD COLUMN barcode TEXT DEFAULT '';
ALTER TABLE catalog_items ADD COLUMN hsn_sac TEXT DEFAULT '';
ALTER TABLE catalog_items ADD COLUMN tax_percent REAL DEFAULT 0;
ALTER TABLE catalog_items ADD COLUMN wholesale_price REAL DEFAULT 0;
ALTER TABLE catalog_items ADD COLUMN bulk_price REAL DEFAULT 0;
ALTER TABLE catalog_items ADD COLUMN moq INTEGER DEFAULT 1;
ALTER TABLE catalog_items ADD COLUMN service_config TEXT DEFAULT '{}';
ALTER TABLE catalog_items ADD COLUMN branch_id TEXT DEFAULT '';
ALTER TABLE catalog_items ADD COLUMN variants TEXT DEFAULT '[]';
ALTER TABLE catalog_items ADD COLUMN media TEXT DEFAULT '[]';
