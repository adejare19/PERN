const { chromium } = require('playwright');
const { insertLead } = require('../db');

/*
  VConnect URL pattern:
  https://www.vconnect.com/lagos/list-of-restaurants_c18
  https://www.vconnect.com/lagos/list-of-hotels_c19
  https://www.vconnect.com/lagos/list-of-hospitals_c27

  Each listing page has paginated results.
  Each business card links to a detail page with website/phone.
*/

const CATEGORIES = {
  restaurants:  'https://www.vconnect.com/lagos/list-of-restaurants_c18',
  hotels:       'https://www.vconnect.com/lagos/list-of-hotels_c19',
  hospitals:    'https://www.vconnect.com/lagos/list-of-hospitals_c27',
  schools:      'https://www.vconnect.com/lagos/list-of-schools_c30',
  supermarkets: 'https://www.vconnect.com/lagos/list-of-supermarkets_c64',
};

// Scrape one listing page — returns array of { name, detailUrl }
async function scrapeListingPage(page, url) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });

  // Wait for business cards to appear
  await page.waitForSelector('.business-name, .biz-name, h2 a, .listing-title', { timeout: 8000 })
    .catch(() => {}); // don't crash if selector not found — we'll return empty

  // Try multiple selectors since VConnect may have changed their markup
  const businesses = await page.evaluate(() => {
    const results = [];

    // Try common patterns for business listing links
    const selectors = [
      '.business-name a',
      '.biz-name a',
      '.listing-title a',
      'h2.business a',
      '.company-name a',
      // fallback: any link inside a listing card
      '.listing-item a[href*="/lagos/"]',
      '.biz-card a[href*="/lagos/"]',
    ];

    for (const sel of selectors) {
      const nodes = document.querySelectorAll(sel);
      if (nodes.length > 0) {
        nodes.forEach(node => {
          const name = node.textContent.trim();
          const href = node.href;
          if (name && href && !results.find(r => r.detailUrl === href)) {
            results.push({ name, detailUrl: href });
          }
        });
        break; // stop at first selector that yields results
      }
    }

    return results;
  });

  return businesses;
}

// Visit a business detail page — returns { website, phone, address }
async function scrapeDetailPage(page, url) {
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 });

    return await page.evaluate(() => {
      const getText = (selectors) => {
        for (const sel of selectors) {
          const el = document.querySelector(sel);
          if (el) return el.textContent.trim();
        }
        return null;
      };

      const getHref = (selectors) => {
        for (const sel of selectors) {
          const el = document.querySelector(sel);
          if (el) return el.href || el.textContent.trim();
        }
        return null;
      };

      const website = getHref([
        'a.website-link',
        'a[href*="http"]:not([href*="vconnect"])',
        '.website a',
        '.biz-website a',
      ]);

      const phone = getText([
        '.phone-number',
        '.biz-phone',
        '.contact-phone',
        '[class*="phone"]',
      ]);

      const address = getText([
        '.business-address',
        '.biz-address',
        '.address',
        '[class*="address"]',
      ]);

      return { website, phone, address };
    });
  } catch (err) {
    return { website: null, phone: null, address: null, error: err.message };
  }
}

async function discover(categoryKey = 'restaurants', limit = 20) {
  const baseUrl = CATEGORIES[categoryKey];
  if (!baseUrl) {
    throw new Error(`Unknown category: "${categoryKey}". Available: ${Object.keys(CATEGORIES).join(', ')}`);
  }

  console.log(`[discovery] Scraping VConnect — ${categoryKey} in Lagos (limit: ${limit})`);

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  // Set a real user agent to reduce bot detection
  await page.setExtraHTTPHeaders({
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
  });

  let businesses = [];
  let pageNum = 1;

  // Paginate until we hit limit
  while (businesses.length < limit) {
    const pageUrl = pageNum === 1 ? baseUrl : `${baseUrl}?page=${pageNum}`;
    console.log(`  → Page ${pageNum}: ${pageUrl}`);

    const found = await scrapeListingPage(page, pageUrl);

    if (found.length === 0) {
      console.log(`  → No results on page ${pageNum}, stopping.`);
      break;
    }

    businesses = businesses.concat(found);
    pageNum++;

    // Polite delay between pages
    await new Promise(r => setTimeout(r, 1500));
  }

  businesses = businesses.slice(0, limit);
  console.log(`[discovery] Found ${businesses.length} businesses. Fetching details...`);

  let saved = 0;

  for (const biz of businesses) {
    console.log(`  → ${biz.name}`);

    const details = await scrapeDetailPage(page, biz.detailUrl);

    // Polite delay between detail pages
    await new Promise(r => setTimeout(r, 1000));

    const lead = {
      name: biz.name,
      website: details.website || null,
      address: details.address || null,
      phone: details.phone || null,
      category: categoryKey,
      google_rating: null,
      google_place_id: null,
    };

    const result = insertLead.run(lead);
    if (result.changes > 0) saved++;
  }

  await browser.close();

  console.log(`[discovery] Done. ${saved} new leads saved.`);
  console.log(`  Note: Leads without websites won't be audited (${businesses.length - saved} skipped or duplicate).`);

  return saved;
}

module.exports = { discover, CATEGORIES };
