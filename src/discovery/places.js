const config = require('../../config');
const { insertLead } = require('../db');

const PLACES_SEARCH_URL = 'https://maps.googleapis.com/maps/api/place/textsearch/json';
const PLACES_DETAILS_URL = 'https://maps.googleapis.com/maps/api/place/details/json';

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
  return res.json();
}

// Get website for a place (requires a details call)
async function getPlaceWebsite(placeId) {
  const url = `${PLACES_DETAILS_URL}?place_id=${placeId}&fields=website&key=${config.googlePlacesApiKey}`;
  const data = await fetchJson(url);
  return data.result?.website || null;
}

// Search for places and store leads
async function discover(query = config.searchQuery, limit = config.searchLimit) {
  console.log(`[discovery] Searching for: "${query}" (limit: ${limit})`);

  if (!config.googlePlacesApiKey || config.googlePlacesApiKey === 'your_key_here') {
    throw new Error('GOOGLE_PLACES_API_KEY is not set in .env');
  }

  let results = [];
  let nextPageToken = null;

  // Google Places returns max 20 per page, up to 60 total (3 pages)
  do {
    const pageParam = nextPageToken ? `&pagetoken=${nextPageToken}` : '';
    const url = `${PLACES_SEARCH_URL}?query=${encodeURIComponent(query)}&key=${config.googlePlacesApiKey}${pageParam}`;

    const data = await fetchJson(url);

    if (data.status !== 'OK' && data.status !== 'ZERO_RESULTS') {
      throw new Error(`Places API error: ${data.status} — ${data.error_message || ''}`);
    }

    results = results.concat(data.results || []);
    nextPageToken = data.next_page_token || null;

    // Google requires a short delay before using next_page_token
    if (nextPageToken && results.length < limit) {
      await new Promise(r => setTimeout(r, 2000));
    }
  } while (nextPageToken && results.length < limit);

  results = results.slice(0, limit);
  console.log(`[discovery] Found ${results.length} places. Fetching websites...`);

  let saved = 0;

  for (const place of results) {
    const website = await getPlaceWebsite(place.place_id);

    const lead = {
      name: place.name,
      website: website,
      address: place.formatted_address || null,
      phone: null, // not returned by text search
      category: place.types?.[0] || null,
      google_rating: place.rating || null,
      google_place_id: place.place_id,
    };

    const result = insertLead.run(lead);
    if (result.changes > 0) saved++;
  }

  console.log(`[discovery] Done. ${saved} new leads saved (${results.length - saved} already existed).`);
  return saved;
}

module.exports = { discover };
