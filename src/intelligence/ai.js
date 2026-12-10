'use strict';

const config = require('../../config');

// AI fallback is OFF by default.
// Enable in .env: CLASSIFIER_AI_FALLBACK=true
const AI_ENABLED = process.env.CLASSIFIER_AI_FALLBACK === 'true';
const CONFIDENCE_THRESHOLD = 0.65;

// ── AI fallback ───────────────────────────────────────────────────────────
// Called only when rules produce low overall confidence.
// AI acts as a CORRECTOR of the rules output — not a guesser from scratch.

async function aiClassify(business, rulesProfile) {
  if (!AI_ENABLED)            return null;
  if (!config.openaiApiKey)   return null;
  if (rulesProfile.confidence.overall >= CONFIDENCE_THRESHOLD) return null;

  const prompt = `You are refining a business classification for a website generator.
The system serves businesses globally — not just Lagos restaurants.

INITIAL CLASSIFICATION (from rules engine):
${JSON.stringify({
  type:       rulesProfile.type,
  audience:   rulesProfile.audience,
  pricing:    rulesProfile.pricing,
  style:      rulesProfile.style,
  context:    rulesProfile.context,
  confidence: rulesProfile.confidence.overall,
}, null, 2)}

BUSINESS:
- Name: ${business.name}
- Address: ${business.address || 'not provided'}
- Category: ${business.category || 'not provided'}
- Phone: ${business.phone || 'not provided'}

TASK:
- Correct any fields that are clearly wrong
- Fill in missing fields using real-world business knowledge
- Return JSON only — no explanation

RULES:
- Do not invent signals that are not present in the name, category, or address
- If unsure about a field, keep the rules engine value
- type must be one of:
    FOOD: grill | fast-food | fine-dining | cafe | buka | lounge | bakery | seafood | restaurant
    NON-FOOD: auto | dental | clinic | legal | wellness | fitness | guesthouse | tour | education | rental | trade
- audience must be one of: students | families | professionals | nightlife | mixed
- pricing must be one of: low | mid | high
- style must be one of: casual | modern | premium
- context must be one of: campus | high-street | mall | residential | nightlife | corporate | upscale | urban

CLASSIFICATION GUIDE FOR NON-FOOD TYPES:
- auto: car wash, auto detailing, auto spa, car valet, mechanics, tyre shops
- dental: dental clinic, dentist, orthodontist, teeth whitening
- clinic: medical clinic, hospital, physiotherapy, health centre
- legal: law firm, attorney, solicitor, barrister, immigration lawyer
- wellness: spa, massage, acupuncture, TCM, beauty salon, nail studio, hair salon
- fitness: gym, crossfit, yoga studio, pilates, sports club
- guesthouse: hotel, guesthouse, lodge, BnB, short-let, serviced apartments
- tour: tour operator, safari, eco-tour, travel agency, adventure operator
- education: tutoring centre, academy, lesson centre, private school, coaching
- rental: car rental, car hire, vehicle hire
- trade: electrician, plumber, solar installer, generator service, contractor, waterproofing

Return this exact JSON shape:
{
  "type": "...",
  "audience": "...",
  "pricing": "...",
  "style": "...",
  "context": "...",
  "correction_notes": "brief explanation of what you changed and why"
}`;

  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method:  'POST',
      headers: {
        'Content-Type':  'application/json',
        'Authorization': `Bearer ${config.openaiApiKey}`,
      },
      body: JSON.stringify({
        model:                'gpt-4o-mini',
        max_completion_tokens: 300,
        temperature:           0.2,
        messages:             [{ role: 'user', content: prompt }],
        response_format:      { type: 'json_object' },
      }),
    });

    if (!response.ok) return null;

    const data       = await response.json();
    const correction = JSON.parse(data.choices[0].message.content);

    return correction;
  } catch (_) {
    return null; // never crash the pipeline on AI failure
  }
}

module.exports = { aiClassify, AI_ENABLED, CONFIDENCE_THRESHOLD };