-- PSIB prototype database schema
-- Run with: npm run db:init
-- Tables are added here as each use case is built.

-- UC-001: Register and Verify Account
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  full_name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('founder', 'investor', 'incubator', 'admin')),
  organisation VARCHAR(150),
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  rejection_reason VARCHAR(300),
  reviewed_by INTEGER REFERENCES users(id),
  reviewed_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- UC-004: Submit Startup Profile
CREATE TABLE IF NOT EXISTS startup_profiles (
  id SERIAL PRIMARY KEY,
  founder_id INTEGER NOT NULL UNIQUE REFERENCES users(id),
  company_name VARCHAR(150),
  sector VARCHAR(50),
  stage VARCHAR(30),
  team JSONB NOT NULL DEFAULT '[]',
  active_customers INTEGER,
  traction_notes TEXT,
  revenue_period VARCHAR(7),
  monthly_revenue_pkr BIGINT,
  cap_table JSONB NOT NULL DEFAULT '[]',
  round_amount_pkr BIGINT,
  round_instrument VARCHAR(30),
  use_of_funds TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'ready_for_review')),
  completeness INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  submitted_at TIMESTAMP
);

-- every submission is kept as a version; investors will see the latest one
CREATE TABLE IF NOT EXISTS profile_versions (
  id SERIAL PRIMARY KEY,
  profile_id INTEGER NOT NULL REFERENCES startup_profiles(id),
  version_number INTEGER NOT NULL,
  data JSONB NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  UNIQUE (profile_id, version_number)
);

-- UC-010: Manage Consent and Data Room Access
-- a founder shares their startup with an investor or incubator organisation
CREATE TABLE IF NOT EXISTS access_grants (
  id SERIAL PRIMARY KEY,
  profile_id INTEGER NOT NULL REFERENCES startup_profiles(id),
  organisation VARCHAR(150) NOT NULL,
  organisation_type VARCHAR(20) NOT NULL CHECK (organisation_type IN ('investor', 'incubator')),
  granted_at TIMESTAMP NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMP
);

-- record of grants, revokes and views
CREATE TABLE IF NOT EXISTS audit_log (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id),
  action VARCHAR(50) NOT NULL,
  profile_id INTEGER REFERENCES startup_profiles(id),
  details VARCHAR(300),
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- UC-014: city is used to filter startups on the investor dashboard
ALTER TABLE startup_profiles ADD COLUMN IF NOT EXISTS city VARCHAR(50);

-- UC-005: Upload Data Room Documents
-- files are stored encrypted in the database (file_data, iv and auth_tag are needed to decrypt)
CREATE TABLE IF NOT EXISTS documents (
  id SERIAL PRIMARY KEY,
  profile_id INTEGER NOT NULL REFERENCES startup_profiles(id),
  doc_type VARCHAR(30) NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  file_size INTEGER NOT NULL,
  version INTEGER NOT NULL,
  status VARCHAR(20) NOT NULL CHECK (status IN ('stored', 'quarantined')),
  extraction_status VARCHAR(20) NOT NULL CHECK (extraction_status IN ('extracted', 'not_extracted')),
  extractor_version VARCHAR(20),
  file_data BYTEA NOT NULL,
  iv BYTEA NOT NULL,
  auth_tag BYTEA NOT NULL,
  uploaded_by INTEGER NOT NULL REFERENCES users(id),
  uploaded_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- values found in a document, with the sheet and cell they came from
-- 'verify' values must be confirmed by the founder before they are used
CREATE TABLE IF NOT EXISTS extracted_fields (
  id SERIAL PRIMARY KEY,
  document_id INTEGER NOT NULL REFERENCES documents(id),
  field_name VARCHAR(30) NOT NULL,
  value NUMERIC NOT NULL,
  source VARCHAR(100) NOT NULL,
  confidence NUMERIC(3, 2) NOT NULL,
  status VARCHAR(20) NOT NULL CHECK (status IN ('accepted', 'verify', 'confirmed')),
  confirmed_at TIMESTAMP
);

-- UC-006: Run Readiness and Consistency Check
-- ratings and flags are saved as JSON so every report keeps exactly what was shown
CREATE TABLE IF NOT EXISTS readiness_reports (
  id SERIAL PRIMARY KEY,
  profile_id INTEGER NOT NULL REFERENCES startup_profiles(id),
  rubric_version VARCHAR(10) NOT NULL,
  documents_checked BOOLEAN NOT NULL,
  ratings JSONB NOT NULL,
  flags JSONB NOT NULL,
  created_by INTEGER NOT NULL REFERENCES users(id),
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- a founder can dispute a rating; the administrator overrides it or keeps it, with a reason
CREATE TABLE IF NOT EXISTS rating_disputes (
  id SERIAL PRIMARY KEY,
  report_id INTEGER NOT NULL REFERENCES readiness_reports(id),
  category VARCHAR(30) NOT NULL,
  reason VARCHAR(500) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'overridden', 'kept')),
  new_rating INTEGER,
  admin_reason VARCHAR(500),
  reviewed_by INTEGER REFERENCES users(id),
  reviewed_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- UC-015: Compare Startups Side by Side
-- comparisons saved to an organisation's shortlist (profile_ids is a list of startup ids)
CREATE TABLE IF NOT EXISTS shortlists (
  id SERIAL PRIMARY KEY,
  organisation VARCHAR(150) NOT NULL,
  name VARCHAR(100) NOT NULL,
  profile_ids JSONB NOT NULL,
  created_by INTEGER NOT NULL REFERENCES users(id),
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- UC-016: Generate Diligence Memo
-- monthly values of an extracted row, e.g. [{"value": 900000, "cell": "P&L!C3"}, ...]
ALTER TABLE extracted_fields ADD COLUMN IF NOT EXISTS series JSONB;

-- memos are saved so the same memo is not written again until the profile or data room changes
CREATE TABLE IF NOT EXISTS memos (
  id SERIAL PRIMARY KEY,
  profile_id INTEGER NOT NULL REFERENCES startup_profiles(id),
  profile_version INTEGER NOT NULL,
  data_room_version INTEGER NOT NULL,
  content JSONB NOT NULL,
  narrative_method VARCHAR(10) NOT NULL CHECK (narrative_method IN ('ai', 'rules')),
  model VARCHAR(50),
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- UC-002: Set Up Program and Cohort
-- status: in_progress = autosaved form not saved yet, draft = saved but applications closed, open = taking applications
CREATE TABLE IF NOT EXISTS programs (
  id SERIAL PRIMARY KEY,
  organisation VARCHAR(150) NOT NULL,
  created_by INTEGER NOT NULL REFERENCES users(id),
  name VARCHAR(150) NOT NULL DEFAULT '',
  intake_start DATE,
  intake_end DATE,
  sectors JSONB NOT NULL DEFAULT '[]',
  stages JSONB NOT NULL DEFAULT '[]',
  weights JSONB NOT NULL DEFAULT '{}',
  rubric_version VARCHAR(10) NOT NULL,
  status VARCHAR(20) NOT NULL CHECK (status IN ('in_progress', 'draft', 'open')),
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- every saved program has one cohort; accepted startups join it later (UC-007)
CREATE TABLE IF NOT EXISTS cohorts (
  id SERIAL PRIMARY KEY,
  program_id INTEGER NOT NULL UNIQUE REFERENCES programs(id),
  name VARCHAR(170) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- UC-022: Review Audit Log
-- E2: audit log entries can never be changed or deleted, not even by the app itself
CREATE OR REPLACE FUNCTION stop_audit_log_changes() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Audit log entries cannot be changed or deleted';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS audit_log_no_change ON audit_log;
CREATE TRIGGER audit_log_no_change BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION stop_audit_log_changes();

DROP TRIGGER IF EXISTS audit_log_no_truncate ON audit_log;
CREATE TRIGGER audit_log_no_truncate BEFORE TRUNCATE ON audit_log
  FOR EACH STATEMENT EXECUTE FUNCTION stop_audit_log_changes();

-- searches by date are the most common
CREATE INDEX IF NOT EXISTS audit_log_created_at ON audit_log (created_at);

-- UC-022 precondition: administrators log in with MFA (a 6-digit code from an authenticator app)
-- mfa_secret is stored encrypted; mfa_enabled becomes true after the first correct code
ALTER TABLE users ADD COLUMN IF NOT EXISTS mfa_secret VARCHAR(200);
ALTER TABLE users ADD COLUMN IF NOT EXISTS mfa_enabled BOOLEAN NOT NULL DEFAULT false;

-- UC-007: Receive and Rank Startup Applications
-- report_id is the readiness report used for the fit score when the founder applied
CREATE TABLE IF NOT EXISTS applications (
  id SERIAL PRIMARY KEY,
  program_id INTEGER NOT NULL REFERENCES programs(id),
  profile_id INTEGER NOT NULL REFERENCES startup_profiles(id),
  report_id INTEGER NOT NULL REFERENCES readiness_reports(id),
  status VARCHAR(20) NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'accepted', 'waitlisted', 'rejected', 'withdrawn')),
  consent_given_at TIMESTAMP NOT NULL,
  decided_by INTEGER REFERENCES users(id),
  decided_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  UNIQUE (program_id, profile_id)
);

-- startups accepted into a program's cohort
CREATE TABLE IF NOT EXISTS cohort_members (
  id SERIAL PRIMARY KEY,
  cohort_id INTEGER NOT NULL REFERENCES cohorts(id),
  profile_id INTEGER NOT NULL REFERENCES startup_profiles(id),
  added_at TIMESTAMP NOT NULL DEFAULT NOW(),
  UNIQUE (cohort_id, profile_id)
);

-- in-app notifications (used instead of email for now)
CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  message VARCHAR(300) NOT NULL,
  link VARCHAR(200),
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- UC-003: Manage Investor Network
-- name is unique (ignoring capitals); analysts are linked through users.organisation = name
CREATE TABLE IF NOT EXISTS investor_orgs (
  id SERIAL PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  org_type VARCHAR(30) NOT NULL,
  contact_name VARCHAR(100) NOT NULL,
  contact_email VARCHAR(255) NOT NULL,
  sectors JSONB NOT NULL DEFAULT '[]',
  stages JSONB NOT NULL DEFAULT '[]',
  ticket_min_pkr BIGINT NOT NULL,
  ticket_max_pkr BIGINT NOT NULL,
  added_by_org VARCHAR(150) NOT NULL,
  created_by INTEGER NOT NULL REFERENCES users(id),
  deactivated_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS investor_orgs_name ON investor_orgs (LOWER(name));

-- only a hash of the invitation token is stored, the link itself is shown once to the manager
CREATE TABLE IF NOT EXISTS invitations (
  id SERIAL PRIMARY KEY,
  investor_org_id INTEGER NOT NULL REFERENCES investor_orgs(id),
  email VARCHAR(255) NOT NULL,
  token_hash VARCHAR(64) NOT NULL UNIQUE,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'cancelled')),
  expires_at TIMESTAMP NOT NULL,
  invited_by INTEGER NOT NULL REFERENCES users(id),
  accepted_user_id INTEGER REFERENCES users(id),
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
