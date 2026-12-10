'use strict';

const { insertLead, upsertEnrichment } = require('../db');
const config = require('../../config');

const FC_BASE = 'https://api.firecrawl.dev/v1';

// ── Firecrawl API helper ──────────────────────────────────────────────────

async function fc(endpoint, body) {
  const res = await fetch(`${FC_BASE}${endpoint}`, {
    method: 'POST',
    headers: {
      'Content-Type':  'application/json',
      'Authorization': `Bearer ${config.firecrawlApiKey}`,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Firecrawl ${endpoint} error: ${res.status} — ${err.slice(0, 200)}`);
  }

  return res.json();
}

// ── Search queries per niche/city ─────────────────────────────────────────
// These are crafted to surface businesses with weak or no web presence.
// The more specific, the better the leads.

function buildSearchQueries(niche, city) {
  return [
    `${niche} in ${city} with no website`,
    `${niche} ${city} site under construction`,
    `${niche} ${city} Facebook page only`,
    `small ${niche} business ${city}`,
    `local ${niche} ${city}`,
  ];
}

// ── Search — discovers leads via Firecrawl search ────────────────────────

async function searchLeads(query, limit = 10) {
  console.log(`  [search] "${query}"`);

  const data = await fc('/search', {
    query,
    limit,
  });

  if (!data.data || !Array.isArray(data.data)) return [];

  return data.data
    .filter(r => r.url && r.metadata?.title)
    .map(r => ({
      name:        r.metadata.title?.replace(/ [-|].*$/, '').trim() || r.url,
      website:     r.url,
      address:     r.metadata.description || null,
      description: r.markdown?.slice(0, 500) || null,
      source:      'firecrawl_search',
    }));
}

// ── Scrape — deep enrichment of a single business URL ────────────────────

async function enrichLead(url) {
  if (!url) return null;

  console.log(`  [enrich] ${url}`);

  try {
    // Plain markdown only — extract schema not supported on free plan
    const data = await fc('/scrape', {
      url,
      formats: ['markdown'],
    });

    const markdown = data.data?.markdown || data.markdown || '';
    const metadata = data.data?.metadata || data.metadata || {};
    const ogImage  = metadata['og:image'] || metadata.ogImage || null;

    if (!markdown || markdown.length < 50) {
      console.log(`  [enrich] Empty response for ${url}`);
      return null;
    }

    // Derive signals from markdown via regex — free plan compatible
    const signals = extractSignals(markdown);

    return {
      markdown: markdown.slice(0, 2000),
      extract:  signals,   // same shape as before so rest of pipeline works unchanged
      metadata,
      og_image: ogImage,
    };
  } catch (err) {
    console.log(`  [enrich] Failed: ${err.message}`);
    return null;
  }
}

// ── Signal extraction from markdown — no LLM needed ──────────────────────
function extractSignals(markdown) {
  const has_menu    = /menu|dishes|starters|mains|desserts|our food|what we serve/i.test(markdown);
  const has_booking = /book|reserv|reservation|table for|appointment|schedule|call us to book/i.test(markdown);
  const has_prices  = /₦|\bngn\b|\bprice\b|\bprices\b|\bcost\b|\bfrom \d|\b\d+,\d{3}\b/i.test(markdown);
  const has_cta     = /order now|book now|reserve|get started|call us|contact us|visit us|get in touch/i.test(markdown);

  const phoneMatch   = markdown.match(/(\+?234|0)[789]\d{9}/);
  const addressMatch = markdown.match(/\d+[^.\n]{0,60}(street|road|avenue|close|way|drive|lekki|ikoyi|ikeja|vi\b|island|mainland)/i);

  const socialLinks = [];
  const socialRe    = /https?:\/\/(www\.)?(instagram|facebook|twitter|tiktok)\.com\/[^\s"')]+/gi;
  let m;
  while ((m = socialRe.exec(markdown)) !== null) socialLinks.push(m[0]);

  return {
    has_menu,
    has_booking,
    has_prices,
    has_cta,
    phone:        phoneMatch?.[0]  || null,
    address:      addressMatch?.[0] || null,
    services:     [],
    social_links: [...new Set(socialLinks)].slice(0, 5),
    tone:         null,
  };
}

// ── Revenue diagnosis — what is this business losing? ────────────────────
// Uses enriched data to generate a specific, revenue-focused diagnosis.
// This replaces generic "site is slow" with "no menu = losing customers".

function diagnose(enrichment, auditData = null) {
  const issues  = [];
  const extract = enrichment?.extract || {};

  if (!extract.has_menu && ['restaurant', 'grill', 'cafe', 'buka'].some(t =>
    (enrichment?.metadata?.title || '').toLowerCase().includes(t)
  )) {
    issues.push('No menu visible online — customers cannot decide before visiting');
  }

  if (!extract.has_booking) {
    issues.push('No booking or reservation system — likely losing walk-in customers');
  }

  if (!extract.has_prices) {
    issues.push('No pricing visible — creates friction and reduces trust');
  }

  if (!extract.has_cta) {
    issues.push('No clear call-to-action — visitors have no next step');
  }

  if (!extract.phone) {
    issues.push('Contact information missing or hard to find');
  }

  if (!extract.services || extract.services.length === 0) {
    issues.push('Services not clearly listed — visitors do not know what you offer');
  }

  // Add audit-based issues if available
  if (auditData) {
    if (auditData.performance_score < 50) {
      issues.push(`Site loads critically slowly (${auditData.performance_score}/100) — mobile users leave`);
    }
    if (!auditData.mobile_friendly) {
      issues.push('Site is not mobile-friendly — most Lagos customers use phones');
    }
    if (auditData.seo_score < 60) {
      issues.push(`Poor SEO (${auditData.seo_score}/100) — hard to find on Google`);
    }
  }

  return issues;
}

// ── Main discovery function ───────────────────────────────────────────────

async function discover(niche = config.discoveryCategory, city = config.discoveryCity, limit = config.searchLimit) {
  if (!config.firecrawlApiKey || config.firecrawlApiKey === 'your_key_here') {
    throw new Error('FIRECRAWL_API_KEY is not set in .env');
  }

  console.log(`[discovery] Firecrawl — ${niche} in ${city} (limit: ${limit})`);

  const queries  = buildSearchQueries(niche, city);
  const seen     = new Set();
  let   allLeads = [];

  // Run searches across multiple query variations
  for (const query of queries) {
    if (allLeads.length >= limit) break;

    const results = await searchLeads(query, Math.min(10, limit - allLeads.length));

    for (const lead of results) {
      if (!seen.has(lead.website)) {
        seen.add(lead.website);
        allLeads.push(lead);
      }
    }

    // Polite delay between searches
    await new Promise(r => setTimeout(r, 1000));
  }

  allLeads = allLeads.slice(0, limit);
  console.log(`[discovery] Found ${allLeads.length} unique leads. Enriching...`);

  let saved    = 0;
  let enriched = 0;

  for (const lead of allLeads) {
    // Save lead to DB
    const result = insertLead.run({
      name:           lead.name,
      website:        lead.website,
      address:        lead.address,
      phone:          null,
      category:       niche,
      google_rating:  null,
      google_place_id: null,
    });

    if (result.changes > 0) {
      saved++;
      const leadId = result.lastInsertRowid;

      // Deep enrich — scrape the actual site
      const enrichment = await enrichLead(lead.website);

      if (enrichment) {
        enriched++;
        const diagnosis = diagnose(enrichment);

        // Store enrichment data
        try {
          upsertEnrichment.run({
            lead_id:       leadId,
            markdown:      enrichment.markdown || '',
            services:      JSON.stringify(enrichment.extract?.services || []),
            phone:         enrichment.extract?.phone || null,
            address:       enrichment.extract?.address || null,
            has_menu:      enrichment.extract?.has_menu ? 1 : 0,
            has_booking:   enrichment.extract?.has_booking ? 1 : 0,
            has_prices:    enrichment.extract?.has_prices ? 1 : 0,
            has_cta:       enrichment.extract?.has_cta ? 1 : 0,
            tone:          enrichment.extract?.tone || null,
            diagnosis:     JSON.stringify(diagnosis),
            social_links:  JSON.stringify(enrichment.extract?.social_links || []),
          });

          // Update lead phone/address/og_image if found
          const db = require('../db');
          const updateFields = [];
          const updateParams = [];

          if (enrichment.extract?.phone) {
            updateFields.push('phone = COALESCE(phone, ?)');
            updateParams.push(enrichment.extract.phone);
          }
          if (enrichment.extract?.address) {
            updateFields.push('address = COALESCE(address, ?)');
            updateParams.push(enrichment.extract.address);
          }
          if (enrichment.og_image) {
            updateFields.push('og_image = ?');
            updateParams.push(enrichment.og_image);
          }

          if (updateFields.length > 0) {
            updateParams.push(leadId);
            db.db_raw(
              `UPDATE leads SET ${updateFields.join(', ')} WHERE id = ?`,
              updateParams
            );
          }
        } catch (e) {
          console.log(`  [enrich] DB save warning: ${e.message}`);
        }

        console.log(`  ✓ ${lead.name} — ${diagnosis.length} issues found`);
      }

      await new Promise(r => setTimeout(r, 800));
    }
  }

  console.log(`[discovery] Done. ${saved} leads saved, ${enriched} enriched.`);
  return saved;
}

module.exports = { discover, enrichLead, diagnose };