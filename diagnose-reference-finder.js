// Run this from your project root: node diagnose-reference-finder.js
//
// Calls findIndustryReferences() directly against a real business type/city
// so you can see exactly which branch (search / scrape / synthesis) is
// failing, with full console output from the function itself.

require('dotenv').config();
const { findIndustryReferences } = require('./src/demo/reference-finder');

// Change these to match one of your actual leads if you want an exact repro
const TYPE    = 'auto';
const CITY    = 'Kampala';
const COUNTRY = 'Uganda';

(async () => {
  console.log(`Testing findIndustryReferences('${TYPE}', '${CITY}', '${COUNTRY}')\n`);
  const result = await findIndustryReferences(TYPE, CITY, COUNTRY);

  console.log('\n────────────────────────────────────────');
  if (result) {
    console.log('SUCCESS — reference context was built:');
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log('RETURNED NULL — look at the [ref-finder] log lines above.');
    console.log('The first one that printed tells you exactly which stage failed:');
    console.log('  "No Firecrawl key"        -> key missing/placeholder (ruled out already)');
    console.log('  "Search failed: ..."      -> Firecrawl /search errored (check credits/rate limit)');
    console.log('  "No usable results for..."-> search succeeded but the aggregator filter zeroed it out');
    console.log('  "Scrape failed for ..."   -> Firecrawl /scrape errored on a given URL');
    console.log('  "All scrapes failed"      -> every candidate URL failed to scrape or was too short');
  }
})();
