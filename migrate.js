const Database = require('better-sqlite3');
const config   = require('./config');
const db       = new Database(config.dbPath);

const migrations = [
  `ALTER TABLE leads ADD COLUMN demo_url TEXT`,
  `ALTER TABLE leads ADD COLUMN images TEXT DEFAULT '[]'`,
  `ALTER TABLE leads ADD COLUMN og_image TEXT`,
  `CREATE TABLE IF NOT EXISTS outreach_sequences (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lead_id INTEGER NOT NULL REFERENCES leads(id),
    day INTEGER NOT NULL,
    channel TEXT NOT NULL,
    subject TEXT,
    body TEXT NOT NULL,
    market TEXT NOT NULL,
    sent INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now')),
    UNIQUE(lead_id, day)
  )`,
];

for (const sql of migrations) {
  try {
    db.exec(sql);
    console.log('✓', sql.slice(0, 50));
  } catch (e) {
    console.log('skip:', e.message.slice(0, 60));
  }
}

// Verify columns exist
const cols = db.prepare("PRAGMA table_info(leads)").all().map(c => c.name);
console.log('\nLeads columns:', cols.join(', '));

const missing = ['demo_url', 'images', 'og_image'].filter(c => !cols.includes(c));
if (missing.length === 0) {
  console.log('✅ All required columns present');
} else {
  console.log('❌ Still missing:', missing.join(', '));
  console.log('Run: node run.js cleanup  then run the pipeline again');
}

db.close();