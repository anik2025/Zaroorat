-- Migration 014: CRM Pipeline, Customer 360, Staff RBAC, Appointments & Notifications (Phase B5)

-- Customer Profiles (Reusing phone as identifier)
CREATE TABLE IF NOT EXISTS customer_profiles (
  phone TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT DEFAULT '',
  tags TEXT DEFAULT '[]',
  preferences TEXT DEFAULT '{}',
  created_at TEXT NOT NULL,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_customer_profiles_biz ON customer_profiles(business_id);

-- CRM Pipeline
CREATE TABLE IF NOT EXISTS crm_pipeline (
  enquiry_id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  stage TEXT DEFAULT 'new', -- new, contacted, negotiating, won, lost
  priority TEXT DEFAULT 'medium',
  deal_value REAL DEFAULT 0,
  expected_close_date TEXT,
  lost_reason TEXT DEFAULT '',
  assigned_staff_id TEXT DEFAULT '',
  updated_at TEXT NOT NULL,
  FOREIGN KEY (enquiry_id) REFERENCES enquiries(id) ON DELETE CASCADE,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_crm_pipeline_biz_stage ON crm_pipeline(business_id, stage);

-- Customer Notes
CREATE TABLE IF NOT EXISTS customer_notes (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  note TEXT NOT NULL,
  created_by TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
  FOREIGN KEY (customer_phone) REFERENCES customer_profiles(phone) ON DELETE CASCADE
);

-- Follow-ups
CREATE TABLE IF NOT EXISTS follow_ups (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  enquiry_id TEXT DEFAULT '',
  title TEXT NOT NULL,
  due_at TEXT NOT NULL,
  status TEXT DEFAULT 'pending', -- pending, completed, cancelled
  created_at TEXT NOT NULL,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
);

-- Staff Profiles
CREATE TABLE IF NOT EXISTS staff_profiles (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT DEFAULT '',
  role TEXT DEFAULT 'staff', -- owner, admin, staff, viewer
  permissions TEXT DEFAULT '[]', -- JSON array
  working_hours TEXT DEFAULT '{}', -- JSON
  created_at TEXT NOT NULL,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
);

-- Staff Leaves
CREATE TABLE IF NOT EXISTS staff_leaves (
  id TEXT PRIMARY KEY,
  staff_id TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  reason TEXT DEFAULT '',
  FOREIGN KEY (staff_id) REFERENCES staff_profiles(id) ON DELETE CASCADE
);

-- Appointments
CREATE TABLE IF NOT EXISTS appointments (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  service_id TEXT DEFAULT '',
  staff_id TEXT DEFAULT '',
  slot_time TEXT NOT NULL, -- ISO timestamp
  duration_minutes INTEGER DEFAULT 30,
  buffer_minutes INTEGER DEFAULT 0,
  status TEXT DEFAULT 'requested', -- requested, confirmed, checked_in, completed, cancelled, no_show
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
  FOREIGN KEY (customer_phone) REFERENCES customer_profiles(phone) ON DELETE CASCADE,
  FOREIGN KEY (staff_id) REFERENCES staff_profiles(id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_appointments_staff_slot ON appointments(staff_id, slot_time) WHERE status != 'cancelled';

-- Notification Outbox
CREATE TABLE IF NOT EXISTS notification_outbox (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  channel TEXT NOT NULL, -- whatsapp, sms, email
  recipient TEXT NOT NULL,
  payload TEXT NOT NULL, -- JSON
  status TEXT DEFAULT 'queued', -- queued, sent, failed
  attempts INTEGER DEFAULT 0,
  last_error TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  sent_at TEXT,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
);
