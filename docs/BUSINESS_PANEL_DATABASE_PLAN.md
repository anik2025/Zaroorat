# Zaroorat Business Panel — Database Plan

## Overview
The platform supports dual persistence backends:
1. **SQLite Backend (Default)**: Powered by Node.js native `node:sqlite` (`DatabaseSync`) located at `database/data/kotamitra.db` with WAL mode and foreign keys enabled.
2. **JSON File Fallback**: Transactional JSON datastore located at `database/data/businesses.json` (active when `KOTAMITRA_DB_BACKEND=json` or in Demo Mode).

---

## Existing Schema Tables (`database/schema.sql` & Migrations)
- `businesses`: Core merchant profile, category, location, contact, approval status, subscription tier.
- `categories`: Master category definitions and hierarchy.
- `areas`: Cascading location hierarchy (State → City → Area).
- `enquiries`: Customer enquiries directed to businesses.
- `orders`: Customer orders with JSON items array and status lifecycle.
- `reviews`: Customer reviews and ratings.
- `subscriptions`: Gateway orders and merchant subscription activation records.
- `catalog_items`: Product catalogue with pricing, stock tracking, and deleted flags.
- `sessions` & `customer_otps`: Owner authentication and OTP verification state.

---

## Proposed Schema Extensions (Phases B1–B10)

### 1. Product Variants (`010_variants.sql`)
```sql
CREATE TABLE IF NOT EXISTS product_variants (
  id TEXT PRIMARY KEY,
  catalog_item_id TEXT NOT NULL,
  business_id TEXT NOT NULL,
  attribute_name TEXT NOT NULL, -- e.g. "Size", "Color"
  attribute_value TEXT NOT NULL, -- e.g. "XL", "Navy Blue"
  price REAL NOT NULL,
  stock_quantity INTEGER NOT NULL DEFAULT 0,
  sku TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (catalog_item_id) REFERENCES catalog_items(id) ON DELETE CASCADE,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
);
```

### 2. Service Appointments (`011_appointments.sql`)
```sql
CREATE TABLE IF NOT EXISTS appointments (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  service_name TEXT NOT NULL,
  slot_time TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'booked', -- booked, completed, cancelled
  created_at TEXT NOT NULL,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
);
```

### 3. CRM Pipeline & Follow-ups (`012_crm.sql`)
```sql
CREATE TABLE IF NOT EXISTS crm_pipeline (
  enquiry_id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  stage TEXT NOT NULL DEFAULT 'new', -- new, contacted, negotiating, won, lost
  notes TEXT,
  follow_up_at TEXT,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (enquiry_id) REFERENCES enquiries(id) ON DELETE CASCADE,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
);
```

### 4. Quotations (`013_quotations.sql`)
```sql
CREATE TABLE IF NOT EXISTS quotations (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  items TEXT NOT NULL, -- JSON array of quoted items
  total_amount REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft', -- draft, sent, accepted, rejected
  valid_until TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
);
```

### 5. Invoices (`014_invoices.sql`)
```sql
CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  order_id TEXT,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  gstin TEXT,
  items TEXT NOT NULL,
  subtotal REAL NOT NULL,
  tax_amount REAL NOT NULL,
  total_amount REAL NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
);
```

### 6. Team Permissions & Audit Logs (`015_team.sql`)
```sql
CREATE TABLE IF NOT EXISTS team_members (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'manager', -- manager, cashier, delivery
  permissions TEXT NOT NULL, -- JSON array of allowed actions
  created_at TEXT NOT NULL,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  actor_phone TEXT NOT NULL,
  action TEXT NOT NULL,
  details TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
);
```
