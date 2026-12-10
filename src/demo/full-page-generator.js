'use strict';

const config = require('../../config');
const { validateHtml, cleanGeneratedHtml } = require('./html-validator');
const { NON_FOOD_TYPES } = require('../intelligence/types');

function isNonFood(type) {
  return NON_FOOD_TYPES.has(type);
}

// ── Layout pattern library ────────────────────────────────────────────────
// Not rigid templates — directional guidance per business type so GPT has
// a strong starting point without producing the same structure every time.
// GPT is told to use these as INSPIRATION, not a checklist to copy exactly.

const LAYOUT_PATTERNS = {
  auto:       'hero with strong CTA → service grid with pricing → before/after gallery → trust badges (insured/certified) → booking form',
  dental:     'calming hero → trust stats (years, patients) → treatments list → meet the team/clinic photos → patient reviews → appointment form',
  clinic:     'reassuring hero → services/specialties → doctor/clinic credibility → patient reviews → appointment booking',
  legal:      'authoritative hero → practice areas → why choose us / credentials → case results or testimonials → consultation form',
  wellness:   'calming immersive hero → treatment menu with pricing → ambience gallery → client reviews → booking',
  fitness:    'high-energy hero → class schedule/membership tiers → facility gallery → member transformations/reviews → join CTA',
  guesthouse: 'immersive hero with property shot → room types with pricing → amenities → location/nearby → guest reviews → booking',
  tour:       'adventure hero → tour packages with pricing → photo gallery of experiences → guide credibility → booking form',
  education:  'inspiring hero → courses/programs → results/pass rates → teacher credibility → student testimonials → enrolment form',
  rental:     'hero with fleet shot → vehicle categories with pricing → why choose us → customer reviews → booking form',
  trade:      'problem-solution hero → services list → before/after or project gallery → certifications/trust → quote request form',
  // Food
  'fine-dining': 'immersive editorial hero → philosophy/story → curated menu highlights → ambience gallery → reservations',
  grill:         'bold energetic hero → menu grid with prices → ambience/food gallery → reviews → reservation/order CTA',
  cafe:          'warm inviting hero → menu highlights → about/story → cozy gallery → reviews → visit info',
  buka:          'authentic warm hero → menu with prices → story/heritage → community photos → reviews → location',
  lounge:        'nocturnal moody hero → drinks/food menu → ambience gallery → events/nightlife → reservations',
  bakery:        'fresh morning hero → product showcase → story → gallery → reviews → visit info',
  seafood:       'coastal fresh hero → menu with catch of the day → ambience → reviews → reservations',
  'fast-food':   'punchy fast hero → menu grid → order CTA → gallery → reviews → location/hours',
  restaurant:    'welcoming hero → menu highlights → story → gallery → reviews → reservations',
};

// ── Approved Google Fonts safety check ────────────────────────────────────
// Same list as token-generator — used to validate font names GPT references
// in the generated CSS actually exist as Google Fonts.

const KNOWN_GOOGLE_FONTS = [
  'Inter', 'DM Sans', 'Mulish', 'Nunito', 'Karla', 'Lato', 'IBM Plex Sans',
  'Work Sans', 'Source Sans 3', 'Barlow Condensed', 'Oswald', 'Bebas Neue',
  'Archivo Black', 'Cormorant Garamond', 'DM Serif Display', 'Playfair Display',
  'Lora', 'Space Grotesk', 'Plus Jakarta Sans', 'Syne', 'Outfit',
  'Merriweather', 'Source Serif 4', 'Libre Baskerville',
];

// ── Main prompt builder ────────────────────────────────────────────────────

function buildFullPagePrompt(lead, content, images, vibe, profile, referenceContext) {
  const nonFood       = isNonFood(profile.type);
  const layoutPattern = LAYOUT_PATTERNS[profile.type] || LAYOUT_PATTERNS.restaurant;

  const referenceBlock = referenceContext ? `
REAL INDUSTRY REFERENCE (scraped from actual ${profile.type} websites in ${referenceContext.city}):
- Color mood: ${referenceContext.signals.color_mood}
- Typography style: ${referenceContext.signals.typography}
- Layout sections seen: ${(referenceContext.signals.layout_order || []).join(', ')}
- Tone: ${referenceContext.signals.tone}
- CTAs used: ${(referenceContext.signals.cta_patterns || []).join(', ')}
- Trust signals: ${(referenceContext.signals.trust_signals || []).join(', ')}

Let these real-world signals influence your layout and copy choices — this is
what actual ${profile.type} businesses in ${referenceContext.city} look like.` : '';

  return `You are a senior frontend developer and designer. Build a COMPLETE, UNIQUE one-page 
business website as a single self-contained HTML file.

CRITICAL: This must NOT look like a template. Design this page specifically for THIS business.
A car detailing site should look fundamentally different from a dental clinic site —
different layout proportions, different section emphasis, different visual rhythm.

═══════════════════════════════════════
BUSINESS
═══════════════════════════════════════
Name: ${lead.name}
Type: ${profile.type} (${nonFood ? 'NON-FOOD SERVICE BUSINESS' : 'FOOD/HOSPITALITY'})
Audience: ${profile.audience} | Pricing: ${profile.pricing} | Style: ${profile.style}
Location: ${content.location}
${referenceBlock}

═══════════════════════════════════════
DESIGN TOKENS — USE THESE EXACT CSS VARIABLES
═══════════════════════════════════════
${vibe.css}

Font import URL: ${vibe.font_url}
Hero direction: ${vibe.hero_direction || 'row'}

You MUST define these CSS custom properties in :root exactly as given above, then
use var(--color-bg), var(--color-accent) etc throughout your CSS. Do not invent
new colors — use only these tokens for color decisions. You MAY add additional
spacing/sizing tokens of your own if helpful.

═══════════════════════════════════════
LAYOUT GUIDANCE FOR ${profile.type.toUpperCase()}
═══════════════════════════════════════
Typical flow for this business type: ${layoutPattern}

This is a STARTING POINT, not a rigid structure. Adapt section order, proportions,
and emphasis based on what matters most for ${lead.name} specifically. For example:
- If pricing is a strength, make pricing prominent
- If trust/credentials matter most (legal, dental, clinic), lead with credibility
- If visual experience matters most (guesthouse, wellness, fine dining), prioritise imagery
- If urgency/action matters most (auto, trade, fitness), make CTAs aggressive and frequent

═══════════════════════════════════════
CONTENT TO USE (already written — insert verbatim, do not rewrite)
═══════════════════════════════════════
${JSON.stringify(content, null, 2)}

═══════════════════════════════════════
IMAGES TO USE (already selected — use these exact URLs)
═══════════════════════════════════════
${JSON.stringify(images, null, 2)}

═══════════════════════════════════════
CONTACT INFO
═══════════════════════════════════════
Address: ${lead.address || 'Contact us for our location'}
Phone: ${lead.phone || 'Contact us to get started'}

═══════════════════════════════════════
TECHNICAL REQUIREMENTS
═══════════════════════════════════════
1. Output ONLY raw HTML starting with <!DOCTYPE html> and ending with </html>.
   No explanation, no markdown code fences, no commentary before or after.
2. Single file — all CSS in one <style> block in <head>, no external CSS files.
3. Include the Google Fonts <link> tags for: ${vibe.font_url}
4. Include <meta name="viewport" content="width=device-width, initial-scale=1.0">
5. Must be fully responsive — mobile breakpoint at 768px minimum.
6. Use semantic HTML5 (nav, section, footer, etc).
7. Include a sticky/scroll-aware nav with the business name and relevant nav links
   for THIS business type (not "Menu/Reserve" for a car wash — use "Services/Book Now" etc).
8. Include subtle scroll-reveal animation via IntersectionObserver (vanilla JS, no libraries).
9. All images use the URLs provided above with object-fit: cover and loading="lazy".
10. Footer must include business name, copyright year ${new Date().getFullYear()}, and contact info.
11. Every section must use the provided content fields — do not invent new copy beyond
    minor labels (e.g. "Book Now", "Our Services") which should match the business type.
12. CSS must use var(--color-bg), var(--color-text), var(--color-accent) etc from the
    design tokens — verify every color in your CSS references one of these variables.
13. Font names in font-family declarations must match: ${vibe.font_url.match(/family=([^&]+)/g)?.map(f => f.replace('family=', '').split(':')[0].replace(/\+/g, ' ')).join(', ') || 'the provided fonts'}.

Return ONLY the complete HTML document. Begin your response with <!DOCTYPE html> immediately.`;
}

// ── Main function ─────────────────────────────────────────────────────────

async function generateFullPage(lead, content, images, vibe, profile, referenceContext = null) {
  if (!config.openaiApiKey) {
    console.log('[full-page] No OpenAI key — cannot generate');
    return { html: null, valid: false, errors: ['No OpenAI API key'] };
  }

  console.log(`[full-page] Generating unique page for ${lead.name} (${profile.type})...`);

  const prompt = buildFullPagePrompt(lead, content, images, vibe, profile, referenceContext);

  // Expected design tokens — used by validator to confirm GPT actually used them
  const expectedTokens = ['--color-bg', '--color-accent', '--color-text', '--font-display', '--font-body'];

  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method:  'POST',
      headers: {
        'Content-Type':  'application/json',
        'Authorization': `Bearer ${config.openaiApiKey}`,
      },
      body: JSON.stringify({
        model:                'gpt-4o',
        max_completion_tokens: 16000,  // full HTML pages are large
        temperature:           0.8,
        messages:             [{ role: 'user', content: prompt }],
        // NOTE: no response_format json_object — we want raw HTML
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      console.warn(`[full-page] API error ${response.status}: ${err.slice(0, 200)}`);
      return { html: null, valid: false, errors: [`API error ${response.status}`] };
    }

    const data = await response.json();
    const raw  = data.choices?.[0]?.message?.content;

    if (!raw) {
      const finishReason = data.choices?.[0]?.finish_reason;
      console.warn(`[full-page] Empty response. Finish reason: ${finishReason}`);
      return { html: null, valid: false, errors: [`Empty response (${finishReason})`] };
    }

    // Check if output was truncated by hitting token limit
    const finishReason = data.choices?.[0]?.finish_reason;
    if (finishReason === 'length') {
      console.warn(`[full-page] Output truncated — hit max_completion_tokens limit`);
      return { html: null, valid: false, errors: ['Output truncated (token limit)'] };
    }

    // Clean common GPT wrapping artifacts
    const html = cleanGeneratedHtml(raw);

    // Validate
    const result = validateHtml(html, { expectedTokens, minLength: 3000 });

    if (result.valid) {
      console.log(`[full-page] ✓ Generated valid page (${html.length} chars)`);
      return { html, valid: true, errors: [] };
    }

    console.warn(`[full-page] Validation failed:`);
    for (const err of result.errors) {
      console.warn(`[full-page]   - ${err}`);
    }

    return { html, valid: false, errors: result.errors };

  } catch (err) {
    console.warn(`[full-page] Generation failed: ${err.message}`);
    return { html: null, valid: false, errors: [err.message] };
  }
}

// ── Retry wrapper ──────────────────────────────────────────────────────────
// Tries full generation up to maxAttempts times. If all fail, caller should
// fall back to the template-based assemblePage().

async function generateFullPageWithRetry(lead, content, images, vibe, profile, referenceContext = null, maxAttempts = 2) {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    console.log(`[full-page] Attempt ${attempt}/${maxAttempts}...`);
    const result = await generateFullPage(lead, content, images, vibe, profile, referenceContext);

    if (result.valid) {
      return result;
    }

    if (attempt < maxAttempts) {
      console.log(`[full-page] Retrying...`);
      await new Promise(r => setTimeout(r, 1000));
    }
  }

  console.log(`[full-page] All attempts failed — caller should use template fallback`);
  return { html: null, valid: false, errors: ['All generation attempts failed'] };
}

module.exports = {
  generateFullPage,
  generateFullPageWithRetry,
  buildFullPagePrompt,
  LAYOUT_PATTERNS,
};
