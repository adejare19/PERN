'use strict';

const Database = require('better-sqlite3');
const config   = require('../../config');
const path     = require('path');
const fs       = require('fs');

// ── Lazy DB connection ────────────────────────────────────────────────────
// Reuses the same DB file as the rest of PERN.
// Table is created on first use — no separate migration needed.

let _db = null;

function getDb() {
  if (_db) return _db;

  const dataDir = path.dirname(config.dbPath);
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

  _db = new Database(config.dbPath);
  _db.pragma('journal_mode = WAL');

  _db.exec(`
    CREATE TABLE IF NOT EXISTS reference_cache (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      cache_key    TEXT    UNIQUE NOT NULL,
      type         TEXT    NOT NULL,
      city         TEXT    NOT NULL,
      context_json TEXT    NOT NULL,
      scraped_at   TEXT    DEFAULT (datetime('now')),
      expires_at   TEXT    NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_reference_cache_key
      ON reference_cache(cache_key);

    CREATE INDEX IF NOT EXISTS idx_reference_cache_expires
      ON reference_cache(expires_at);
  `);

  return _db;
}

// ── TTL config ────────────────────────────────────────────────────────────
// 30 days — industry design patterns don't change week to week.
// Adjust TTL_DAYS in .env if needed: REFERENCE_CACHE_TTL_DAYS=30

const TTL_DAYS = parseInt(process.env.REFERENCE_CACHE_TTL_DAYS || '30', 10);

// ── Key builder ───────────────────────────────────────────────────────────
// Normalises type + city into a consistent, filesystem-safe key.
// "Auto Detailing" + "Kampala, Uganda" → "auto_kampala"

function buildCacheKey(type, city) {
  const normalise = str =>
    (str || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .split('_')[0]; // take first word only — "kampala_uganda" → "kampala"

  return `${normalise(type)}_${normalise(city)}`;
}

// ── Get ───────────────────────────────────────────────────────────────────
// Returns the cached referenceContext object, or null if missing/expired.

function getCached(type, city) {
  const db  = getDb();
  const key = buildCacheKey(type, city);

  try {
    const row = db.prepare(`
      SELECT context_json, expires_at
      FROM   reference_cache
      WHERE  cache_key = ?
    `).get(key);

    if (!row) {
      console.log(`[ref-cache] MISS — ${key}`);
      return null;
    }

    // Check expiry
    const now     = new Date();
    const expires = new Date(row.expires_at);

    if (now > expires) {
      console.log(`[ref-cache] EXPIRED — ${key} (expired ${row.expires_at})`);
      // Delete stale entry so next call scrapes fresh
      db.prepare(`DELETE FROM reference_cache WHERE cache_key = ?`).run(key);
      return null;
    }

    console.log(`[ref-cache] HIT — ${key} (expires ${row.expires_at})`);
    return JSON.parse(row.context_json);

  } catch (err) {
    console.warn(`[ref-cache] Read error for "${key}": ${err.message}`);
    return null;
  }
}

// ── Set ───────────────────────────────────────────────────────────────────
// Saves a referenceContext object to cache with TTL_DAYS expiry.
// Uses INSERT OR REPLACE so re-scraping a key always updates cleanly.

function setCached(type, city, referenceContext) {
  const db  = getDb();
  const key = buildCacheKey(type, city);

  // Calculate expiry date
  const expires = new Date();
  expires.setDate(expires.getDate() + TTL_DAYS);
  const expiresStr = expires.toISOString().slice(0, 19).replace('T', ' ');

  try {
    db.prepare(`
      INSERT OR REPLACE INTO reference_cache
        (cache_key, type, city, context_json, scraped_at, expires_at)
      VALUES
        (?, ?, ?, ?, datetime('now'), ?)
    `).run(key, type, city, JSON.stringify(referenceContext), expiresStr);

    console.log(`[ref-cache] SAVED — ${key} (expires ${expiresStr})`);
    return true;

  } catch (err) {
    console.warn(`[ref-cache] Write error for "${key}": ${err.message}`);
    return false;
  }
}

// ── Invalidate ────────────────────────────────────────────────────────────
// Force-expire a specific cache entry — useful for testing or manual refresh.
// Usage: node -e "require('./src/demo/reference-cache').invalidate('auto', 'kampala')"

function invalidate(type, city) {
  const db  = getDb();
  const key = buildCacheKey(type, city);

  try {
    const result = db.prepare(`DELETE FROM reference_cache WHERE cache_key = ?`).run(key);
    console.log(`[ref-cache] INVALIDATED — ${key} (${result.changes} row removed)`);
    return result.changes > 0;
  } catch (err) {
    console.warn(`[ref-cache] Invalidate error for "${key}": ${err.message}`);
    return false;
  }
}

// ── List ──────────────────────────────────────────────────────────────────
// Print all cached entries — useful for debugging.
// Usage: node -e "require('./src/demo/reference-cache').listAll()"

function listAll() {
  const db = getDb();

  try {
    const rows = db.prepare(`
      SELECT cache_key, type, city, scraped_at, expires_at
      FROM   reference_cache
      ORDER  BY scraped_at DESC
    `).all();

    if (rows.length === 0) {
      console.log('[ref-cache] Cache is empty.');
      return [];
    }

    console.log(`\n[ref-cache] ${rows.length} cached entries:\n`);
    for (const row of rows) {
      const expired = new Date() > new Date(row.expires_at);
      console.log(`  ${expired ? '⚠ EXPIRED' : '✓'} ${row.cache_key.padEnd(30)} scraped: ${row.scraped_at}  expires: ${row.expires_at}`);
    }
    console.log('');

    return rows;
  } catch (err) {
    console.warn(`[ref-cache] List error: ${err.message}`);
    return [];
  }
}

// ── Purge expired ─────────────────────────────────────────────────────────
// Removes all expired entries. Can be called at pipeline start to keep DB clean.

function purgeExpired() {
  const db = getDb();

  try {
    const result = db.prepare(`
      DELETE FROM reference_cache
      WHERE expires_at < datetime('now')
    `).run();

    if (result.changes > 0) {
      console.log(`[ref-cache] Purged ${result.changes} expired entries`);
    }

    return result.changes;
  } catch (err) {
    console.warn(`[ref-cache] Purge error: ${err.message}`);
    return 0;
  }
}

module.exports = {
  buildCacheKey,
  getCached,
  setCached,
  invalidate,
  listAll,
  purgeExpired,
};