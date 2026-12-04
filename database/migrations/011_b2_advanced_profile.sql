-- Migration 011: Advanced Business Profile, Operating Hours, Branches, Branding, and Notifications

CREATE TABLE IF NOT EXISTS business_branches (
  id TEXT PRIMARY KEY,
  parent_business_id TEXT NOT NULL,
  owner_phone TEXT NOT NULL,
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  area TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  phone TEXT NOT NULL,
  whatsapp TEXT DEFAULT '',
  is_active INTEGER DEFAULT 1,
  operating_hours TEXT DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_branches_parent ON business_branches(parent_business_id);
CREATE INDEX IF NOT EXISTS idx_branches_owner ON business_branches(owner_phone);

-- Helper to safely add columns. Since SQLite does not have IF NOT EXISTS for ALTER TABLE,
-- we rely on the migration runner's try-catch to ignore duplicate column errors.
ALTER TABLE businesses ADD COLUMN logo_url TEXT DEFAULT '';
ALTER TABLE businesses ADD COLUMN cover_url TEXT DEFAULT '';
ALTER TABLE businesses ADD COLUMN website TEXT DEFAULT '';
ALTER TABLE businesses ADD COLUMN social_links TEXT DEFAULT '{}';
ALTER TABLE businesses ADD COLUMN operating_hours TEXT DEFAULT '{}';
ALTER TABLE businesses ADD COLUMN holidays TEXT DEFAULT '[]';
ALTER TABLE businesses ADD COLUMN parent_business_id TEXT DEFAULT '';
ALTER TABLE businesses ADD COLUMN is_primary INTEGER DEFAULT 1;
ALTER TABLE businesses ADD COLUMN is_active INTEGER DEFAULT 1;
ALTER TABLE businesses ADD COLUMN notification_prefs TEXT DEFAULT '{"whatsapp":true,"sms":true,"email":false}';
ALTER TABLE businesses ADD COLUMN profile_completion_score INTEGER DEFAULT 0;
