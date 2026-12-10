'use strict';

const config = require('../../config');

/**
 * Classifies business images using GPT-4o Vision.
 * Called only during demo generation — never during discovery.
 * This keeps Vision API costs zero for leads that don't get demos.
 *
 * @param {string[]} rawImages   — from Apify Google Maps (item.images)
 * @param {string}   ogImage     — og:image from Firecrawl enrichment
 * @param {string}   businessName
 * @returns {{ logo, hero, dishes, interior, all }}
 */
async function classifyBusinessImages(rawImages = [], ogImage = null, businessName = '', businessType = '') {
  // Merge and deduplicate — og:image first (usually logo/brand)
  const all = [...new Set([
    ...(ogImage ? [ogImage] : []),
    ...rawImages,
  ])].filter(Boolean).slice(0, 8); // cap at 8 to control cost

  if (all.length === 0) {
    console.log(`[classifier] No images available for ${businessName} — using Unsplash`);
    return { logo: null, hero: null, dishes: [], interior: null, all: [] };
  }

  if (all.length === 1) {
    console.log(`[classifier] Single image for ${businessName} — skipping Vision call`);
    return { logo: ogImage || null, hero: all[0], dishes: [], interior: null, all };
  }

  console.log(`[classifier] Classifying ${all.length} images for ${businessName}...`);

  try {
    const imageContent = all.map(url => ({
      type: 'image_url',
      image_url: { url, detail: 'low' }, // low = cheaper, enough for classification
    }));

// ── Classify each image ───────────────────────────────────────────────────

const prompt = `You are classifying images for a business called "${businessName}".
This business is a ${businessType || 'local business'}.

Images are numbered 0 to ${all.length - 1} in the order provided.

CRITICAL RULE: This is a ${businessType} business. Reject any image that clearly
shows a different business type. Examples of what to reject:
- For auto/car wash: restaurant interiors, lounge seating, dining areas, fairy lights on ceilings
- For dental/clinic: gym equipment, cars, food, nightlife
- For fitness: food, medical equipment, cars
- If you are unsure whether an image belongs to this business, classify it as "other"

Classify each image as ONE of these types:
- logo: brand logo, wordmark, or clearly branded graphic
- food: food dish, plated meal, drink, or menu item (only valid for food businesses)
- interior: inside the business premises — ONLY if consistent with ${businessType}
- exterior: outside the building, signage, street view of THIS business
- service: shows the actual service being performed (car being washed, teeth being cleaned, etc)
- people: staff or customers only
- other: anything irrelevant, wrong business type, or unclear

Return ONLY valid JSON:
{
  "classifications": [
    { "index": 0, "type": "interior" },
    { "index": 1, "type": "other" }
  ]
}`;

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type':  'application/json',
        'Authorization': `Bearer ${config.openaiApiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o',
        max_completion_tokens: 400,
        temperature: 0,
        messages: [{
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            ...imageContent,
          ],
        }],
        response_format: { type: 'json_object' },
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      console.log(`[classifier] Vision API ${response.status} — falling back to heuristic. ${err.slice(0, 100)}`);
      return positionHeuristic(all, ogImage);
    }

    const data   = await response.json();
    const raw    = data.choices?.[0]?.message?.content;
    if (!raw) return positionHeuristic(all, ogImage);

    const result          = JSON.parse(raw);
    const classifications = result.classifications || [];

// ── Resolve by type — business-aware ─────────────────────────────────────

const logo     = getFirst(classifications, all, 'logo')     || ogImage || null;
const service  = getAll(classifications,   all, 'service');   // car being washed, teeth cleaned etc
const interior = getFirst(classifications, all, 'interior') || null;
const exterior = getFirst(classifications, all, 'exterior') || null;
const dishes   = getAll(classifications,   all, 'food');      // only populated for food businesses

// ── Hero: priority order changes by business type ─────────────────────────
// For service businesses: an image of the SERVICE being performed is the
// strongest hero — it immediately communicates what they do.
// For food businesses: interior/ambience works better than food close-ups as hero.
// NEVER use an image classified as "other" as the hero — fall through to Unsplash.

const NON_FOOD = new Set([
  'auto', 'dental', 'clinic', 'legal', 'wellness',
  'fitness', 'guesthouse', 'tour', 'education', 'rental', 'trade',
]);

const hero = NON_FOOD.has(businessType)
  ? (service[0] || exterior || interior || null)   // service image first for non-food
  : (interior   || exterior || all[0]   || null);  // ambience first for food

// ── Dish/service images for the services grid ─────────────────────────────
// For non-food: use service images in the grid, fall through to exterior/interior
// For food: use food images as before

const gridImages = NON_FOOD.has(businessType)
  ? [...service.slice(1), exterior, interior].filter(Boolean)
  : dishes;

console.log(`[classifier] ✓ logo:${!!logo} hero:${!!hero} service:${service.length} interior:${!!interior}`);

return {
  logo,
  hero,
  dishes:   gridImages,   // same key as before so rest of pipeline unchanged
  interior,
  all,
};

  } catch (err) {
    console.log(`[classifier] Error: ${err.message} — using position heuristic`);
    return positionHeuristic(all, ogImage);
  }
}

// ── Position heuristic — zero cost fallback ───────────────────────────────
// Google Maps: primary photo is usually interior/exterior
// og:image is usually logo or branded hero
// Subsequent images are usually food or ambience shots

function positionHeuristic(all, ogImage) {
  const logo     = ogImage || null;
  const hero     = all[0]  || null;
  const dishes   = all.slice(1, 5); // images 1-4 are usually food
  const interior = all[1]  || null;

  console.log(`[classifier] Using position heuristic — logo:${!!logo} hero:${!!hero} dishes:${dishes.length}`);
  return { logo, hero, dishes, interior, all };
}

// ── Helpers ───────────────────────────────────────────────────────────────

function getFirst(classifications, all, type) {
  const match = classifications.find(c => c.type === type);
  return match ? all[match.index] : null;
}

function getAll(classifications, all, type) {
  return classifications
    .filter(c => c.type === type)
    .map(c => all[c.index])
    .filter(Boolean);
}

module.exports = { classifyBusinessImages };