'use strict';

const { insertLead } = require('../db');
const config = require('../../config');

// ── Apify Google Maps Scraper ──────────────────────────────────────────
// Actor: compass/crawler-google-places
// Cost: ~$0.004 per place ($5 free/month = ~1,200 leads)

const CATEGORY_QUERIES = {
  restaurants:   'restaurants in Lagos Nigeria',
  lounges:       'lounges in Lagos Nigeria',
  hotels:        'hotels in Lagos Nigeria',
  clinics:       'clinics in Lagos Nigeria',
  dental:        'dental clinics in Lagos Nigeria',
  law_firms:     'law firms in Lagos Nigeria',
  event_centers: 'event centers in Lagos Nigeria',
  salons:        'salons in Lagos Nigeria',
  spas:          'spas in Lagos Nigeria',
  gyms:          'gyms in Lagos Nigeria',
  schools:       'private schools in Lagos Nigeria',
  pharmacies:    'pharmacies in Lagos Nigeria',
};

// ── Bad lead filter ────────────────────────────────────────────────────
function isBadLead(item) {
  const name    = item.title   || '';
  const website = item.website || '';

  const chainNames = /hard rock|hilton|marriott|four seasons|radisson|sheraton|hyatt|intercontinental|novotel|ibis|kfc|dominos|pizza hut|subway|mcdonalds|burger king/i;
  const chainUrls  = /hilton\.com|marriott\.com|hyatt\.com|ihg\.com|accor\.com|hardrock\.com/i;
  if (chainNames.test(name))   return { bad: true, reason: 'Corporate chain' };
  if (chainUrls.test(website)) return { bad: true, reason: 'Corporate chain website' };

  const socialOnly = /facebook\.com|instagram\.com|twitter\.com|tiktok\.com/;
  if (website && socialOnly.test(website)) return { bad: true, reason: 'Social-only website' };

  const aggregators = /tripadvisor|yelp\.com|zomato|foursquare/;
  if (website && aggregators.test(website)) return { bad: true, reason: 'Aggregator URL' };

  if (item.totalScore && item.totalScore < 4.0) return { bad: true, reason: `Rating ${item.totalScore}★ below threshold` };

  return { bad: false };
}

// ── Extract clean image URLs from Apify item ───────────────────────────
function extractImages(item) {
  const urls = new Set();

  if (Array.isArray(item.images)) {
    for (const img of item.images) {
      if (typeof img === 'string' && img.startsWith('http')) urls.add(img);
      else if (img?.imageUrl)  urls.add(img.imageUrl);
      else if (img?.url)       urls.add(img.url);
    }
  }

  if (Array.isArray(item.imageUrls)) {
    for (const url of item.imageUrls) {
      if (url?.startsWith('http')) urls.add(url);
    }
  }

  if (item.coverImage?.startsWith('http'))   urls.add(item.coverImage);
  if (item.thumbnailUrl?.startsWith('http')) urls.add(item.thumbnailUrl);

  return [...urls].slice(0, 6);
}

// ── Build broader queries to surface smaller, no-website businesses ────
// Specific niche queries ("standby generator installation companies") tend
// to return established specialists who all have websites. Broader, more
// local queries surface the long tail of small operators.
function buildQueries(niche, city) {
  if (CATEGORY_QUERIES[niche]) return [CATEGORY_QUERIES[niche]];
  return [
    `${niche} ${city}`,
    `local ${niche} ${city}`,
    `independent ${niche} ${city}`,
    `small ${niche} ${city}`,
  ];
}

// ── Main discovery function ────────────────────────────────────────────
async function discover(
  niche = config.discoveryCategory,
  city  = config.discoveryCity,
  limit = config.searchLimit,
) {
  if (!config.apifyApiKey || config.apifyApiKey === 'your_key_here') {
    throw new Error('APIFY_API_KEY is not set in .env — get it at https://console.apify.com/settings/integrations');
  }

  const { ApifyClient } = require('apify-client');
  const client = new ApifyClient({ token: config.apifyApiKey });

  // ── CHANGE 1: use broader query variants instead of a single specific string
  const queries = buildQueries(niche, city);
  const query   = queries[0]; // Apify actor accepts one query per run; use primary
  console.log(`[discovery] Apify Google Maps — "${query}" (limit: ${limit})`);

  let run;
  try {
    run = await client.actor('compass/crawler-google-places').call({
      searchStringsArray:        [query],
      maxCrawledPlacesPerSearch: limit * 4, // ── CHANGE 2: fetch 4x more than needed
      language:                  'en',      //    because most will have websites and
      includeReviews:            false,      //    get filtered out below
      maxImages:                 6,
    }, { waitSecs: 300 });
  } catch (err) {
    throw new Error(`Apify actor run failed: ${err.message}`);
  }

  console.log(`[discovery] Actor run complete. Fetching results...`);

  const { items } = await client.dataset(run.defaultDatasetId).listItems({ limit: limit * 4 });
  console.log(`[discovery] ${items.length} places returned from Google Maps`);

  if (items.length === 0) {
    console.warn('[discovery] 0 results — check your Apify credits or query');
    return 0;
  }

  let saved        = 0;
  let filtered     = 0;
  let hasWebsite   = 0; // ── CHANGE 3: track how many were skipped for having a website

  for (const item of items) {
    if (!item.title) continue;

    // ── CHANGE 4: skip businesses that have a real website — they are not leads
    if (item.website && item.website.trim() !== '') {
      hasWebsite++;
      console.log(`  — ${item.title} — skipped: has website (${item.website.slice(0, 50)})`);
      continue;
    }

    const { bad, reason } = isBadLead(item);
    if (bad) {
      console.log(`  ✗ ${item.title} — filtered: ${reason}`);
      filtered++;
      continue;
    }

    const images = extractImages(item);

    const result = insertLead.run({
      name:            item.title,
      website:         null, // always null here — we only save no-website leads
      address:         item.address    || null,
      phone:           item.phone      || null,
      category:        niche,
      google_rating:   item.totalScore || null,
      google_place_id: item.placeId    || null,
      images:          JSON.stringify(images),
      og_image:        null,
    });

    if (result.changes > 0) {
      saved++;
      const imgInfo = images.length > 0 ? `📸 ${images.length} photos` : '';
      console.log(`  ✓ ${item.title} — no website (${item.totalScore ?? '?'}★) 📍 ${imgInfo}`);
    }
  }

  // ── CHANGE 5: report yield rate so you can tune the query if needed
  console.log(`\n[discovery] DONE — ${saved} saved, ${hasWebsite} had website (skipped), ${filtered} filtered`);
  console.log(`[discovery] Yield rate: ${items.length > 0 ? ((saved / items.length) * 100).toFixed(1) : 0}% no-website leads from this search`);
  console.log(`[discovery] Tip: if yield < 10%, try a broader niche term or a smaller city`);

  return saved;
}

module.exports = { discover, isBadLead, extractImages };