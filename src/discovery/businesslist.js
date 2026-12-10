const { chromium } = require('playwright');
const { insertLead } = require('../db');

/*
  BusinessList.com.ng scraper.

  Website links are served as redirects:
    https://www.businesslist.com.ng/redir/272403?u=krispykreme.ng
  The real URL is in the `u=` query param — extract directly, no redirect needed.
*/

const CATEGORIES = {
  restaurants:  'restaurants',
  hotels:       'hotels',
  hospitals:    'hospitals',
  schools:      'schools',
  supermarkets: 'supermarkets',
  banks:        'banks',
  pharmacies:   'pharmacies',
};

const BASE_URL = 'https://www.businesslist.com.ng';

function extractWebsiteFromRedir(href) {
  try {
    const url = new URL(href);
    if (url.pathname.includes('/redir/')) {
      const u = url.searchParams.get('u');
      if (u) {
        // Add https if missing
        return u.startsWith('http') ? u : `https://${u}`;
      }
    }
  } catch (_) {}
  return null;
}

async function scrapeListingPage(page, url) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
  await page.waitForSelector('a[href*="/company/"]', { timeout: 8000 }).catch(() => {});

  return await page.evaluate(() => {
    const results = [];
    const seen = new Set();
    const links = Array.from(document.querySelectorAll('a[href*="/company/"]'));

    links.forEach(link => {
      const name = link.textContent.trim();
      const href = link.href;
      if (name && href && !seen.has(href)) {
        seen.add(href);
        results.push({ name, detailUrl: href });
      }
    });

    return results;
  });
}

async function scrapeDetailPage(page, url) {
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 });

    return await page.evaluate(() => {
      // Website: extract from /redir/?u= link
      let website = null;
      const redirLink = document.querySelector('a[href*="/redir/"]');
      if (redirLink) {
        try {
          const redirUrl = new URL(redirLink.href);
          const u = redirUrl.searchParams.get('u');
          if (u) website = u.startsWith('http') ? u : `https://${u}`;
        } catch (_) {}
      }

      // Phone: prefer tel: link, fall back to text
      let phone = null;
      const telLink = document.querySelector('a[href^="tel:"]');
      if (telLink) {
        phone = telLink.href.replace('tel:', '').trim();
      }

      // Address: look for the address field text
      let address = null;
      const addressEl = document.querySelector(
        '[itemprop="address"], .address, [class*="address"]'
      );
      if (addressEl) address = addressEl.textContent.trim();

      return { website, phone, address };
    });
  } catch (err) {
    return { website: null, phone: null, address: null, error: err.message };
  }
}

async function discover(categoryKey = 'restaurants', limit = 20) {
  if (!CATEGORIES[categoryKey]) {
    throw new Error(`Unknown category: "${categoryKey}". Available: ${Object.keys(CATEGORIES).join(', ')}`);
  }

  const baseListingUrl = `${BASE_URL}/category/${CATEGORIES[categoryKey]}/city:lagos`;
  console.log(`[discovery] Scraping BusinessList.com.ng — ${categoryKey} in Lagos (limit: ${limit})`);

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  await page.setExtraHTTPHeaders({
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
    'Accept-Language': 'en-US,en;q=0.9',
  });

  let businesses = [];
  let pageNum = 1;

  while (businesses.length < limit) {
    const url = pageNum === 1 ? baseListingUrl : `${baseListingUrl}?page=${pageNum}`;
    console.log(`  → Page ${pageNum}: ${url}`);

    const found = await scrapeListingPage(page, url);
    if (found.length === 0) { console.log(`  → No results, stopping.`); break; }

    businesses = businesses.concat(found);
    console.log(`  → Found ${found.length} (total: ${businesses.length})`);
    pageNum++;
    await new Promise(r => setTimeout(r, 1500));
  }

  businesses = businesses.slice(0, limit);
  console.log(`[discovery] Fetching details for ${businesses.length} businesses...`);

  let saved = 0;
  let noWebsite = 0;

  for (const biz of businesses) {
    const details = await scrapeDetailPage(page, biz.detailUrl);
    if (!details.website) noWebsite++;

    const result = insertLead.run({
      name: biz.name,
      website: details.website || null,
      address: details.address || null,
      phone: details.phone || null,
      category: categoryKey,
      google_rating: null,
      google_place_id: null,
    });

    if (result.changes > 0) {
      saved++;
      console.log(`  ✓ ${biz.name} — ${details.website || 'no website'}`);
    }

    await new Promise(r => setTimeout(r, 800));
  }

  await browser.close();
  console.log(`[discovery] Done. ${saved} saved, ${noWebsite} had no website.`);
  return saved;
}

module.exports = { discover, CATEGORIES };
