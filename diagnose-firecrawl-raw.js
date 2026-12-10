// Run from your project root: node diagnose-firecrawl-raw.js
//
// Bypasses all of reference-finder.js's own filtering logic and calls
// Firecrawl's /search endpoint directly, printing the raw response.
// This tells us whether the problem is Firecrawl returning nothing,
// or our own code filtering out results it shouldn't.

require('dotenv').config();
const config = require('./config');

const FC_BASE = 'https://api.firecrawl.dev/v1';

async function rawSearch(query) {
  console.log(`\nQuery: "${query}"`);
  console.log(`Key prefix: ${config.firecrawlApiKey.slice(0, 6)}... (length ${config.firecrawlApiKey.length})`);

  const res = await fetch(`${FC_BASE}/search`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${config.firecrawlApiKey}`,
    },
    body: JSON.stringify({ query, limit: 5 }),
  });

  console.log(`HTTP status: ${res.status} ${res.statusText}`);

  const text = await res.text();

  if (!res.ok) {
    console.log('Error body:', text.slice(0, 1000));
    return;
  }

  let json;
  try {
    json = JSON.parse(text);
  } catch (e) {
    console.log('Response was not valid JSON. Raw text:', text.slice(0, 1000));
    return;
  }

  console.log('Top-level keys:', Object.keys(json));
  const results = json.data || [];
  console.log(`Number of raw results: ${results.length}`);

  results.forEach((r, i) => {
    console.log(`\n  [${i}] url: ${r.url}`);
    console.log(`      title: ${r.metadata?.title || r.title || '(none)'}`);
    console.log(`      has metadata object: ${!!r.metadata}`);
  });

  if (results.length === 0) {
    console.log('\nFull raw JSON (first 1500 chars):');
    console.log(JSON.stringify(json, null, 2).slice(0, 1500));
  }
}

(async () => {
  // Same query the diagnostic used at global scope
  await rawSearch('award-winning auto detailing car wash website design');

  // A very generic, guaranteed-to-have-results query, as a control —
  // if THIS also returns 0, the problem is account/auth/quota, not query wording.
  console.log('\n──────────────────────────────────────────');
  console.log('Control query (should always return results if the account works):');
  await rawSearch('best coffee shops in london');
})();
