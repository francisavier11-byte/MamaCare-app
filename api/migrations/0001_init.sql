-- MamaCare Uganda D1 Database Schema
PRAGMA foreign_keys = ON;

-- Lookup Tables
CREATE TABLE IF NOT EXISTS districts (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  areas_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS service_categories (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  scope_of_practice TEXT NOT NULL,
  requires_cpr INTEGER NOT NULL DEFAULT 0,
  requires_license INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS badge_types (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS platform_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Core Identity & Auth
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  email TEXT UNIQUE,
  phone_number TEXT UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('family', 'provider', 'agency', 'admin')),
  is_verified INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'removed')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  user_agent TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS password_resets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS phone_otps (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  phone_number TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  verified_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS consents (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  consent_type TEXT NOT NULL,
  accepted_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Family Profiles
CREATE TABLE IF NOT EXISTS family_profiles (
  user_id TEXT PRIMARY KEY,
  district TEXT,
  service_area TEXT,
  private_address TEXT,
  number_of_children INTEGER DEFAULT 1,
  youngest_child_age_months INTEGER DEFAULT 0,
  care_needs TEXT,
  preferred_language TEXT DEFAULT 'English',
  budget_min_ugx INTEGER DEFAULT 0,
  budget_max_ugx INTEGER DEFAULT 0,
  preferred_schedule TEXT,
  special_requirements TEXT,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Agencies
CREATE TABLE IF NOT EXISTS agencies (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  registration_number TEXT,
  district TEXT NOT NULL,
  address TEXT,
  contact_person TEXT NOT NULL,
  contact_phone TEXT NOT NULL,
  description TEXT,
  verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'approved', 'rejected')),
  rejection_reason TEXT,
  verified_by TEXT,
  verified_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS agency_documents (
  id TEXT PRIMARY KEY,
  agency_id TEXT NOT NULL,
  document_type TEXT NOT NULL,
  file_key TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'approved', 'rejected')),
  rejection_reason TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (agency_id) REFERENCES agencies(id) ON DELETE CASCADE
);

-- Provider Profiles & Verification
CREATE TABLE IF NOT EXISTS provider_profiles (
  user_id TEXT PRIMARY KEY,
  provider_type TEXT NOT NULL DEFAULT 'nanny',
  bio TEXT,
  years_experience INTEGER NOT NULL DEFAULT 0,
  languages TEXT NOT NULL DEFAULT 'English',
  district TEXT NOT NULL DEFAULT 'Kampala',
  service_areas TEXT NOT NULL DEFAULT '',
  photo_key TEXT,
  hourly_rate_ugx INTEGER NOT NULL DEFAULT 0,
  daily_rate_ugx INTEGER NOT NULL DEFAULT 0,
  overnight_rate_ugx INTEGER NOT NULL DEFAULT 0,
  live_in_rate_ugx INTEGER NOT NULL DEFAULT 0,
  baby_ages_served TEXT NOT NULL DEFAULT 'newborn,infant,toddler',
  overnight_capable INTEGER NOT NULL DEFAULT 0,
  live_in_capable INTEGER NOT NULL DEFAULT 0,
  emergency_capable INTEGER NOT NULL DEFAULT 0,
  phone_verified INTEGER NOT NULL DEFAULT 0,
  address_confirmed INTEGER NOT NULL DEFAULT 0,
  average_rating REAL NOT NULL DEFAULT 0,
  review_count INTEGER NOT NULL DEFAULT 0,
  completed_bookings_count INTEGER NOT NULL DEFAULT 0,
  verification_status TEXT NOT NULL DEFAULT 'incomplete' CHECK (verification_status IN ('incomplete', 'pending', 'approved', 'rejected')),
  verification_fee_paid INTEGER NOT NULL DEFAULT 0,
  agency_id TEXT,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (agency_id) REFERENCES agencies(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS agency_staff (
  id TEXT PRIMARY KEY,
  agency_id TEXT NOT NULL,
  provider_user_id TEXT,
  invited_email TEXT,
  invited_name TEXT NOT NULL,
  invited_phone TEXT NOT NULL,
  role_title TEXT,
  status TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited', 'active', 'removed')),
  added_at TEXT NOT NULL,
  FOREIGN KEY (agency_id) REFERENCES agencies(id) ON DELETE CASCADE,
  FOREIGN KEY (provider_user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS provider_documents (
  id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL,
  document_type TEXT NOT NULL CHECK (
    document_type IN ('government_id', 'selfie', 'training_cert', 'cpr_cert', 'professional_license', 'police_check', 'address_proof')
  ),
  file_key TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'approved', 'rejected')),
  rejection_reason TEXT,
  verified_by TEXT,
  verified_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (provider_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS provider_references (
  id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL,
  reference_name TEXT NOT NULL,
  phone_number TEXT NOT NULL,
  relationship TEXT NOT NULL,
  verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'approved', 'rejected')),
  notes TEXT,
  verified_by TEXT,
  verified_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (provider_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS provider_badges (
  id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL,
  badge_code TEXT NOT NULL,
  granted_by TEXT,
  granted_at TEXT NOT NULL,
  UNIQUE(provider_id, badge_code),
  FOREIGN KEY (provider_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (badge_code) REFERENCES badge_types(code) ON DELETE CASCADE
);

-- Services & Availability
CREATE TABLE IF NOT EXISTS services (
  id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL,
  category_code TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  rate_ugx INTEGER NOT NULL,
  rate_unit TEXT NOT NULL CHECK (rate_unit IN ('hourly', 'daily', 'overnight', 'live_in')),
  overnight_available INTEGER NOT NULL DEFAULT 0,
  live_in_available INTEGER NOT NULL DEFAULT 0,
  emergency_available INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  FOREIGN KEY (provider_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (category_code) REFERENCES service_categories(code)
);

CREATE TABLE IF NOT EXISTS availability_slots (
  id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL,
  slot_date TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  is_booked INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  FOREIGN KEY (provider_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Bookings & Lifecycle
CREATE TABLE IF NOT EXISTS bookings (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  agency_id TEXT,
  service_id TEXT NOT NULL,
  start_at TEXT NOT NULL,
  end_at TEXT NOT NULL,
  booking_type TEXT NOT NULL CHECK (booking_type IN ('daytime', 'overnight', 'live_in', 'emergency')),
  notes TEXT,
  total_amount INTEGER NOT NULL,
  platform_fee INTEGER NOT NULL,
  provider_earnings INTEGER NOT NULL,
  deposit_amount INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'requested' CHECK (
    status IN ('requested', 'accepted', 'declined', 'awaiting_payment', 'confirmed', 'in_progress', 'completed', 'cancelled', 'disputed', 'refunded')
  ),
  decline_reason TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (family_id) REFERENCES users(id),
  FOREIGN KEY (provider_id) REFERENCES users(id),
  FOREIGN KEY (agency_id) REFERENCES agencies(id),
  FOREIGN KEY (service_id) REFERENCES services(id)
);

CREATE TABLE IF NOT EXISTS booking_status_history (
  id TEXT PRIMARY KEY,
  booking_id TEXT NOT NULL,
  from_status TEXT,
  to_status TEXT NOT NULL,
  changed_by TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  booking_id TEXT NOT NULL,
  payer_user_id TEXT NOT NULL,
  payment_type TEXT NOT NULL DEFAULT 'booking' CHECK (payment_type IN ('booking', 'deposit', 'verification_fee', 'subscription', 'refund')),
  method TEXT NOT NULL CHECK (method IN ('mtn_momo', 'airtel_money', 'manual_admin')),
  phone_number TEXT,
  amount_ugx INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'failed', 'refunded')),
  transaction_reference TEXT NOT NULL,
  provider_payload TEXT,
  recorded_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS reviews (
  id TEXT PRIMARY KEY,
  booking_id TEXT NOT NULL UNIQUE,
  family_id TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
  FOREIGN KEY (family_id) REFERENCES users(id),
  FOREIGN KEY (provider_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  booking_id TEXT NOT NULL,
  sender_id TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
  FOREIGN KEY (sender_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  reporter_id TEXT NOT NULL,
  target_user_id TEXT,
  booking_id TEXT,
  reason TEXT NOT NULL,
  details TEXT NOT NULL,
  is_emergency INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'resolved')),
  admin_notes TEXT,
  resolved_by TEXT,
  resolved_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (reporter_id) REFERENCES users(id),
  FOREIGN KEY (target_user_id) REFERENCES users(id),
  FOREIGN KEY (booking_id) REFERENCES bookings(id)
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  link TEXT,
  is_read INTEGER NOT NULL DEFAULT 0,
  channel TEXT NOT NULL DEFAULT 'in_app',
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS audit_log (
  id TEXT PRIMARY KEY,
  admin_id TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  details TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (admin_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  window_start INTEGER NOT NULL
);

-- Indexes for fast queries on low-latency D1 / SQLite
CREATE INDEX IF NOT EXISTS idx_users_role_verified_status ON users(role, is_verified, status);
CREATE INDEX IF NOT EXISTS idx_provider_district ON provider_profiles(district);
CREATE INDEX IF NOT EXISTS idx_provider_type ON provider_profiles(provider_type);
CREATE INDEX IF NOT EXISTS idx_provider_verification ON provider_profiles(verification_status);
CREATE INDEX IF NOT EXISTS idx_provider_docs_provider ON provider_documents(provider_id, verification_status);
CREATE INDEX IF NOT EXISTS idx_bookings_family_status ON bookings(family_id, status);
CREATE INDEX IF NOT EXISTS idx_bookings_provider_status ON bookings(provider_id, status);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings(status);
CREATE INDEX IF NOT EXISTS idx_availability_provider_date ON availability_slots(provider_id, slot_date, is_booked);
CREATE INDEX IF NOT EXISTS idx_messages_booking ON messages(booking_id, created_at);
CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, is_read, created_at);
CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status, is_emergency);
