-- Migration 010: Onboarding Drafts and Secure Business Documents

CREATE TABLE IF NOT EXISTS onboarding_drafts (
  owner_phone TEXT PRIMARY KEY,
  draft_step INTEGER NOT NULL DEFAULT 1,
  form_data TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS business_documents (
  id TEXT PRIMARY KEY,
  business_id TEXT,
  owner_phone TEXT NOT NULL,
  doc_type TEXT NOT NULL, -- 'gstin', 'pan', 'license', 'other'
  file_name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'uploaded',
  created_at TEXT NOT NULL
);
