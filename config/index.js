require('dotenv').config();

module.exports = {
  // Discovery
  discoverySource: process.env.DISCOVERY_SOURCE || 'firecrawl',
  discoveryCategory: process.env.DISCOVERY_CATEGORY || 'restaurants',
  discoveryCity: process.env.DISCOVERY_CITY || 'Lagos Nigeria',
  searchLimit: parseInt(process.env.SEARCH_LIMIT || '20', 10),
  noWebsiteOnly: process.env.NO_WEBSITE_ONLY === 'true',

  // Firecrawl
  firecrawlApiKey: process.env.FIRECRAWL_API_KEY || 'fc-d2d0b7e02a8e47aaae1c45f71d9097ab',

  //apify
  apifyApiKey: process.env.APIFY_API_KEY || 'your_key_here',
  // OpenAI
  openaiApiKey: process.env.OPENAI_API_KEY,

  // Google Places (legacy, kept for reference)
  googlePlacesApiKey: process.env.GOOGLE_PLACES_API_KEY,
  searchQuery: process.env.SEARCH_QUERY || 'restaurants in Lagos Nigeria',

  // Dashboard
  port: parseInt(process.env.PORT || '3000', 10),

  // Storage
  dbPath: './data/pern.db',
  screenshotsDir: './screenshots',
};