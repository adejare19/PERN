const Database = require('better-sqlite3');
const config   = require('../../config');
const path     = require('path');
const fs       = require('fs');

const dataDir = path.dirname(config.dbPath);
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const db = new Database(config.dbPath);
db.pragma('journal_mode = WAL');

// ── Dedup normalization helpers ────────────────────────────────────────────
// Registered as SQLite scalar functions so they can be used directly in
// INSERT expressions and index definitions (no JS-side pre-processing
// needed at every call site).

function normalizeWebsite(url) {
  if (!url) return null;
  let u = String(url).trim().toLowerCase();
  if (!u) return null;
  u = u.replace(/^https?:\/\//, '');
  u = u.replace(/^www\./, '');
  u = u.replace(/\/+$/, '');
  u = u.split('?')[0].split('#')[0];
  return u || null;
}

function normalizePhone(phone) {
  if (!phone) return null;
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length < 7) return null;
  // Normalize Nigerian numbers regardless of +234 / 0 prefix by comparing
  // the last 10 digits (local subscriber number).
  return digits.slice(-10);
}

db.function('normalize_website', { deterministic: true }, normalizeWebsite);
db.function('normalize_phone', { deterministic: true }, normalizePhone);

db.exec(`
  CREATE TABLE IF NOT EXISTS leads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    website TEXT,
    address TEXT,
    phone TEXT,
    category TEXT,
    google_rating REAL,
    google_place_id TEXT UNIQUE,
    images TEXT DEFAULT '[]',
    og_image TEXT,
    demo_url TEXT,
    source TEXT DEFAULT 'apify',
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS lead_enrichments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lead_id INTEGER NOT NULL UNIQUE REFERENCES leads(id),
    markdown TEXT,
    services TEXT,
    phone TEXT,
    address TEXT,
    has_menu INTEGER DEFAULT 0,
    has_booking INTEGER DEFAULT 0,
    has_prices INTEGER DEFAULT 0,
    has_cta INTEGER DEFAULT 0,
    tone TEXT,
    diagnosis TEXT,
    social_links TEXT,
    enriched_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS audit_results (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lead_id INTEGER NOT NULL REFERENCES leads(id),
    performance_score INTEGER,
    accessibility_score INTEGER,
    seo_score INTEGER,
    mobile_friendly INTEGER DEFAULT 0,
    has_console_errors INTEGER DEFAULT 0,
    screenshot_path TEXT,
    raw_report_path TEXT,
    error TEXT,
    audited_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS opportunity_scores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lead_id INTEGER NOT NULL REFERENCES leads(id),
    score INTEGER NOT NULL,
    tier TEXT NOT NULL,
    reasons TEXT NOT NULL,
    scored_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS business_profiles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lead_id INTEGER NOT NULL UNIQUE REFERENCES leads(id),
    type TEXT,
    audience TEXT,
    pricing TEXT,
    style TEXT,
    context TEXT,
    confidence_overall REAL,
    confidence_json TEXT,
    insights_json TEXT,
    flags_json TEXT,
    classified_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS demo_feedback (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lead_id INTEGER NOT NULL REFERENCES leads(id),
    outcome TEXT NOT NULL,
    notes TEXT,
    recorded_at TEXT DEFAULT (datetime('now'))
  );
`);

// ── Lead queries ──────────────────────────────────────────────────────────

// website_key / phone_key added post-hoc for cross-source duplicate
// detection — guarded so this is a no-op on databases that already have
// the columns. Two independent partial unique indexes (rather than one
// coalesced key) so a match on EITHER field blocks the duplicate, even
// when two sources surface different fields for the same business
// (e.g. one has a website but no phone, another has a phone but no site).
for (const col of ['website_key', 'phone_key']) {
  try {
    db.exec(`ALTER TABLE leads ADD COLUMN ${col} TEXT`);
  } catch (_) {
    // column already exists
  }
}

db.exec(`
  CREATE UNIQUE INDEX IF NOT EXISTS idx_leads_website_key
  ON leads(website_key) WHERE website_key IS NOT NULL;
  CREATE UNIQUE INDEX IF NOT EXISTS idx_leads_phone_key
  ON leads(phone_key) WHERE phone_key IS NOT NULL;
`);

const insertLead = db.prepare(`
  INSERT OR IGNORE INTO leads
    (name, website, address, phone, category, google_rating, google_place_id, images, og_image, website_key, phone_key)
  VALUES
    (@name, @website, @address, @phone, @category, @google_rating, @google_place_id, @images, @og_image,
     normalize_website(@website), normalize_phone(@phone))
`);

const getLeadsWithWebsite = db.prepare(`
  SELECT * FROM leads WHERE website IS NOT NULL AND website != ''
`);

const getLeadsNotYetAudited = db.prepare(`
  SELECT l.* FROM leads l
  LEFT JOIN audit_results a ON a.lead_id = l.id
  WHERE l.website IS NOT NULL AND l.website != ''
  AND a.id IS NULL
`);

const getNoWebsiteLeadsNotYetScored = db.prepare(`
  SELECT l.* FROM leads l
  LEFT JOIN opportunity_scores o ON o.lead_id = l.id
  WHERE (l.website IS NULL OR l.website = '')
  AND o.id IS NULL
`);

// ── Enrichment queries ────────────────────────────────────────────────────

const upsertEnrichment = db.prepare(`
  INSERT INTO lead_enrichments
    (lead_id, markdown, services, phone, address, has_menu, has_booking,
     has_prices, has_cta, tone, diagnosis, social_links)
  VALUES
    (@lead_id, @markdown, @services, @phone, @address, @has_menu, @has_booking,
     @has_prices, @has_cta, @tone, @diagnosis, @social_links)
  ON CONFLICT(lead_id) DO UPDATE SET
    markdown    = excluded.markdown,
    services    = excluded.services,
    phone       = excluded.phone,
    address     = excluded.address,
    has_menu    = excluded.has_menu,
    has_booking = excluded.has_booking,
    has_prices  = excluded.has_prices,
    has_cta     = excluded.has_cta,
    tone        = excluded.tone,
    diagnosis   = excluded.diagnosis,
    social_links = excluded.social_links,
    enriched_at = datetime('now')
`);

const getEnrichment = db.prepare(`
  SELECT * FROM lead_enrichments WHERE lead_id = ?
`);

// ── Audit queries ─────────────────────────────────────────────────────────

const insertAudit = db.prepare(`
  INSERT INTO audit_results
    (lead_id, performance_score, accessibility_score, seo_score,
     mobile_friendly, has_console_errors, screenshot_path, raw_report_path, error)
  VALUES
    (@lead_id, @performance_score, @accessibility_score, @seo_score,
     @mobile_friendly, @has_console_errors, @screenshot_path, @raw_report_path, @error)
`);

const getAuditsNotYetScored = db.prepare(`
  SELECT l.*, a.id as audit_id, a.performance_score, a.accessibility_score,
         a.seo_score, a.mobile_friendly, a.has_console_errors, a.screenshot_path,
         a.error
  FROM leads l
  JOIN audit_results a ON a.lead_id = l.id
  LEFT JOIN opportunity_scores o ON o.lead_id = l.id
  WHERE o.id IS NULL
`);

// ── Score queries ─────────────────────────────────────────────────────────

const insertScore = db.prepare(`
  INSERT INTO opportunity_scores (lead_id, score, tier, reasons)
  VALUES (@lead_id, @score, @tier, @reasons)
`);

const getAllOpportunities = db.prepare(`
  SELECT
    l.id, l.name, l.website, l.address, l.phone, l.category, l.google_rating, l.demo_url,
    a.performance_score, a.accessibility_score, a.seo_score,
    a.mobile_friendly, a.has_console_errors, a.screenshot_path,
    o.score, o.tier, o.reasons, o.scored_at,
    e.diagnosis, e.services, e.has_menu, e.has_booking, e.tone
  FROM leads l
  LEFT JOIN audit_results a ON a.lead_id = l.id AND a.error IS NULL
  LEFT JOIN lead_enrichments e ON e.lead_id = l.id
  JOIN opportunity_scores o ON o.lead_id = l.id
  ORDER BY o.score DESC
`);

const getStats = db.prepare(`
  SELECT
    (SELECT COUNT(*) FROM leads) as total_leads,
    (SELECT COUNT(*) FROM audit_results WHERE error IS NULL) as audited,
    (SELECT COUNT(*) FROM opportunity_scores) as scored,
    (SELECT COUNT(*) FROM lead_enrichments) as enriched,
    (SELECT COUNT(*) FROM opportunity_scores WHERE tier = 'high') as high_tier,
    (SELECT COUNT(*) FROM opportunity_scores WHERE tier = 'medium') as medium_tier,
    (SELECT COUNT(*) FROM opportunity_scores WHERE tier = 'low') as low_tier
`);

// ── Classification queries ────────────────────────────────────────────────

const upsertProfile = db.prepare(`
  INSERT INTO business_profiles
    (lead_id, type, audience, pricing, style, context,
     confidence_overall, confidence_json, insights_json, flags_json)
  VALUES
    (@lead_id, @type, @audience, @pricing, @style, @context,
     @confidence_overall, @confidence_json, @insights_json, @flags_json)
  ON CONFLICT(lead_id) DO UPDATE SET
    type=excluded.type, audience=excluded.audience, pricing=excluded.pricing,
    style=excluded.style, context=excluded.context,
    confidence_overall=excluded.confidence_overall,
    confidence_json=excluded.confidence_json,
    insights_json=excluded.insights_json,
    flags_json=excluded.flags_json,
    classified_at=datetime('now')
`);

const getProfile = db.prepare(
  'SELECT * FROM business_profiles WHERE lead_id = ?'
);

const insertFeedback = db.prepare(`
  INSERT INTO demo_feedback (lead_id, outcome, notes)
  VALUES (@lead_id, @outcome, @notes)
`);

// ── Image queries ─────────────────────────────────────────────────────────

const getLeadImages = db.prepare(`
  SELECT images, og_image FROM leads WHERE id = ?
`);

// ── Cleanup ───────────────────────────────────────────────────────────────

const clearAllData = db.transaction(() => {
  db.prepare('DELETE FROM demo_feedback').run();
  db.prepare('DELETE FROM business_profiles').run();
  db.prepare('DELETE FROM opportunity_scores').run();
  db.prepare('DELETE FROM audit_results').run();
  db.prepare('DELETE FROM lead_enrichments').run();
  db.prepare('DELETE FROM leads').run();
});

// ── Raw query helper ──────────────────────────────────────────────────────

const db_raw = (sql, params = []) => {
  try { return db.prepare(sql).all(...params); } catch (_) { return []; }
};

module.exports = {
  insertLead,
  getLeadsWithWebsite,
  getLeadsNotYetAudited,
  getNoWebsiteLeadsNotYetScored,
  upsertEnrichment,
  getEnrichment,
  insertAudit,
  getAuditsNotYetScored,
  insertScore,
  getAllOpportunities,
  getStats,
  upsertProfile,
  getProfile,
  insertFeedback,
  clearAllData,
  db_raw,
  getLeadImages,
};