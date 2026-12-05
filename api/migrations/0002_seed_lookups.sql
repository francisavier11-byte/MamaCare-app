-- MamaCare Uganda Lookup Data Only (No demo users, no fake providers, no fake reviews)

INSERT OR IGNORE INTO districts (code, name, areas_json) VALUES
  ('Kampala', 'Kampala', '["Kololo","Nakasero","Bugolobi","Ntinda","Naguru","Bukoto","Kansanga","Muyenga","Kabalagala","Makindye","Rubaga","Kawempe","Nakawa","Munyonyo","Luzira"]'),
  ('Wakiso', 'Wakiso', '["Entebbe","Kira","Namugongo","Najjera","Kyanja","Lubowa","Seguku","Kajjansi","Nansana","Bweyogerere","Kyengera","Gayaza","Kasangati"]'),
  ('Mukono', 'Mukono', '["Mukono Central","Seeta","Namilyango","Ntawo","Goma","Katosi","Nama","Kyampisi"]');

INSERT OR IGNORE INTO service_categories (code, name, description, scope_of_practice, requires_cpr, requires_license, sort_order) VALUES
  (
    'nanny',
    'Nanny',
    'Trusted daily or live-in childcare, meals, school routines, play, and light child-related household support.',
    'Childcare and non-medical household support only. May not diagnose, prescribe, or perform clinical medical procedures.',
    0,
    0,
    1
  ),
  (
    'newborn_specialist',
    'Newborn Care Specialist',
    'Specialized support for newborns (0-3 months): feeding routines, soothing, safe sleep practices, bathing, and parent guidance.',
    'Non-medical infant care and parent education only. Does not replace a pediatrician, nurse, or midwife.',
    1,
    0,
    2
  ),
  (
    'postpartum_doula',
    'Postpartum Doula',
    'Emotional, practical, and educational recovery support for new mothers, breastfeeding encouragement, and newborn settling.',
    'Emotional, practical, educational, and non-clinical postpartum support only. Non-medical role.',
    1,
    0,
    3
  ),
  (
    'night_nurse',
    'Night / Maternity Nurse',
    'Overnight newborn and maternal care by a licensed nurse or midwife so parents can rest safely.',
    'Licensed nurses and midwives may work strictly within their legal Uganda Nurses and Midwives Council scope of practice.',
    1,
    1,
    4
  ),
  (
    'mothers_helper',
    'Mother''s Helper',
    'Hands-on household help, laundry, meal prep, and baby-holding assistance while the mother is at home.',
    'Non-medical household and practical assistance while parent or guardian remains present.',
    0,
    0,
    5
  ),
  (
    'emergency_cover',
    'Emergency Cover',
    'Short-notice temporary childcare or maternal support when regular help is unavailable.',
    'Non-medical temporary care within verified caregiver credentials.',
    0,
    0,
    6
  );

INSERT OR IGNORE INTO badge_types (code, name, description) VALUES
  ('id_verified', 'ID Verified', 'Government-issued ID and live selfie manually matched and approved by MamaCare.'),
  ('references_checked', 'References Checked', 'Two personal or employer references verified by the MamaCare team.'),
  ('cpr_trained', 'CPR Trained', 'Valid infant CPR and pediatric first-aid certificate verified on file.'),
  ('licensed_professional', 'Licensed Professional', 'Active nursing or midwifery practicing license verified by MamaCare.'),
  ('agency_verified', 'Agency Verified', 'Affiliated with a registered and verified MamaCare partner care agency.'),
  ('top_rated', 'Top Rated', 'Maintains an average rating of 4.5+ stars across at least 10 completed bookings.');

INSERT OR IGNORE INTO platform_settings (key, value, updated_at) VALUES
  ('commission_rate_percent', '15', datetime('now')),
  ('verification_fee_ugx', '30000', datetime('now')),
  ('verification_fee_enabled', '0', datetime('now'));
