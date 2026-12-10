'use strict';

const config = require('../../config');
const { getCached, setCached, purgeExpired } = require('./reference-cache');

const FC_BASE = 'https://api.firecrawl.dev/v1';

// ── Firecrawl helper ──────────────────────────────────────────────────────

async function fc(endpoint, body) {
  const res = await fetch(`${FC_BASE}${endpoint}`, {
    method:  'POST',
    headers: {
      'Content-Type':  'application/json',
      'Authorization': `Bearer ${config.firecrawlApiKey}`,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Firecrawl ${endpoint} ${res.status}: ${err.slice(0, 200)}`);
  }

  return res.json();
}

// ── Search query builder ──────────────────────────────────────────────────
// Builds queries that surface GOOD examples of this business type in this
// location — not the lead's own site, but what the industry looks like.
// "site:examples" and "best" bias results toward quality references.

const QUERY_TEMPLATES = {
  // Non-food
  auto:       (city, country) => `best auto detailing car wash website ${city} ${country}`,
  dental:     (city, country) => `dental clinic website design ${city} ${country}`,
  clinic:     (city, country) => `medical clinic healthcare website ${city} ${country}`,
  legal:      (city, country) => `law firm attorney website ${city} ${country}`,
  wellness:   (city, country) => `spa wellness salon website ${city} ${country}`,
  fitness:    (city, country) => `gym fitness studio website ${city} ${country}`,
  guesthouse: (city, country) => `boutique hotel guesthouse website ${city} ${country}`,
  tour:       (city, country) => `tour operator travel agency website ${city} ${country}`,
  education:  (city, country) => `tutoring centre academy website ${city} ${country}`,
  rental:     (city, country) => `car rental agency website ${city} ${country}`,
  trade:      (city, country) => `contractor electrician plumber website ${city} ${country}`,
  // Food
  restaurant:  (city, country) => `restaurant website design ${city} ${country}`,
  'fine-dining':(city, country) => `fine dining restaurant website ${city} ${country}`,
  grill:       (city, country) => `grill bbq restaurant website ${city} ${country}`,
  'fast-food': (city, country) => `fast food takeaway website ${city} ${country}`,
  cafe:        (city, country) => `cafe coffee shop website ${city} ${country}`,
  buka:        (city, country) => `local restaurant Nigerian food website ${city} ${country}`,
  lounge:      (city, country) => `lounge bar nightlife website ${city} ${country}`,
  bakery:      (city, country) => `bakery pastry shop website ${city} ${country}`,
  seafood:     (city, country) => `seafood restaurant website ${city} ${country}`,
};

function buildSearchQuery(type, city, country) {
  const template = QUERY_TEMPLATES[type] || QUERY_TEMPLATES.restaurant;
  return template(city || '', country || '');
}

// Global (no-location) fallback templates. Used when a city/country-scoped
// search finds nothing usable — common in markets where small businesses
// mostly live on social media rather than dedicated websites. Phrasing is
// biased toward design-showcase language ("award-winning", "best designed")
// rather than "best X in [city]", which tends to surface roundup/listicle
// pages instead of actual individual business sites.
const GLOBAL_QUERY_TEMPLATES = {
  auto:       () => `award-winning auto detailing car wash website design`,
  dental:     () => `best designed dental clinic website`,
  clinic:     () => `best designed medical clinic website`,
  legal:      () => `best designed law firm website`,
  wellness:   () => `best designed spa wellness website`,
  fitness:    () => `best designed gym fitness studio website`,
  guesthouse: () => `award-winning boutique hotel guesthouse website design`,
  tour:       () => `award-winning tour operator travel website design`,
  education:  () => `best designed tutoring academy website`,
  rental:     () => `best designed car rental website`,
  trade:      () => `best designed contractor electrician website`,
  restaurant:   () => `award-winning restaurant website design`,
  'fine-dining':() => `award-winning fine dining restaurant website design`,
  grill:        () => `best designed grill bbq restaurant website`,
  'fast-food':  () => `best designed fast food takeaway website`,
  cafe:         () => `award-winning cafe coffee shop website design`,
  buka:         () => `award-winning local restaurant website design`,
  lounge:       () => `award-winning lounge bar website design`,
  bakery:       () => `award-winning bakery website design`,
  seafood:      () => `award-winning seafood restaurant website design`,
};

function buildGlobalSearchQuery(type) {
  const template = GLOBAL_QUERY_TEMPLATES[type] || GLOBAL_QUERY_TEMPLATES.restaurant;
  return template();
}

// ── Signal extractor ──────────────────────────────────────────────────────
// Derives visual and content signals from scraped markdown.
// No LLM needed here — pure regex + heuristics keeps cost zero.

function extractSignalsFromMarkdown(markdown, url) {
  if (!markdown || markdown.length < 50) return null;

  const m = markdown.toLowerCase();

  // ── Color mood ────────────────────────────────────────────────────────
  const colorSignals = [];
  if (/dark|black|night|bold|deep/.test(m))          colorSignals.push('dark background');
  if (/white|clean|light|bright|minimal/.test(m))    colorSignals.push('light/white background');
  if (/blue|navy|trust|professional/.test(m))        colorSignals.push('blue/navy trust palette');
  if (/green|natural|organic|eco|fresh/.test(m))     colorSignals.push('green/natural palette');
  if (/orange|energy|bold|warm|fire/.test(m))        colorSignals.push('orange/warm energy accent');
  if (/gold|luxury|premium|prestige/.test(m))        colorSignals.push('gold/luxury accent');
  if (/red|urgent|fast|power/.test(m))               colorSignals.push('red/urgent accent');
  if (/purple|creative|modern|innovative/.test(m))   colorSignals.push('purple/creative accent');

  // ── Typography mood ───────────────────────────────────────────────────
  let typographyMood = 'clean sans-serif';
  if (/serif|editorial|magazine|elegant/.test(m))    typographyMood = 'editorial serif display';
  if (/bold|strong|impact|powerful/.test(m))         typographyMood = 'bold condensed sans';
  if (/modern|tech|digital|clean/.test(m))           typographyMood = 'modern geometric sans';
  if (/warm|friendly|welcoming|community/.test(m))   typographyMood = 'warm humanist sans';
  if (/trust|reliable|established|professional/.test(m)) typographyMood = 'trustworthy transitional';

  // ── Layout signals ────────────────────────────────────────────────────
  const layoutSections = [];
  if (/hero|banner|headline|above.?the.?fold/.test(m)) layoutSections.push('hero with strong headline');
  if (/service|what we do|our work|offering/.test(m))  layoutSections.push('services/offerings section');
  if (/about|our story|who we are|team/.test(m))       layoutSections.push('about/story section');
  if (/testimonial|review|client|customer/.test(m))    layoutSections.push('social proof/testimonials');
  if (/gallery|portfolio|work|project|before.?after/.test(m)) layoutSections.push('gallery/portfolio');
  if (/contact|call|book|quote|get in touch/.test(m))  layoutSections.push('contact/CTA section');
  if (/price|pricing|package|plan|rate/.test(m))       layoutSections.push('pricing/packages');
  if (/faq|question|answer/.test(m))                   layoutSections.push('FAQ section');

  // ── CTA patterns ──────────────────────────────────────────────────────
  const ctaPatterns = [];
  if (/book now|book a/.test(m))          ctaPatterns.push('Book Now');
  if (/get a quote|free quote/.test(m))   ctaPatterns.push('Get a Free Quote');
  if (/call us|call today/.test(m))       ctaPatterns.push('Call Us Today');
  if (/contact us|get in touch/.test(m))  ctaPatterns.push('Contact Us');
  if (/schedule|appointment/.test(m))     ctaPatterns.push('Schedule Appointment');
  if (/get started|start today/.test(m))  ctaPatterns.push('Get Started');
  if (/learn more|find out/.test(m))      ctaPatterns.push('Learn More');
  if (/order now|order online/.test(m))   ctaPatterns.push('Order Now');

  // ── Trust signals ─────────────────────────────────────────────────────
  const trustSignals = [];
  if (/year|since \d{4}|established|founded/.test(m)) trustSignals.push('years in business');
  if (/certif|licensed|qualified|accredited/.test(m)) trustSignals.push('certified/licensed');
  if (/award|prize|recogni/.test(m))                  trustSignals.push('awards/recognition');
  if (/guarantee|warranty|promise/.test(m))           trustSignals.push('satisfaction guarantee');
  if (/insured|bonded/.test(m))                       trustSignals.push('insured/bonded');
  if (/\d+\+?\s*(client|customer|patient|student)/.test(m)) trustSignals.push('client count social proof');

  // ── Tone ──────────────────────────────────────────────────────────────
  let tone = 'professional and direct';
  const wordCount   = markdown.split(/\s+/).length;
  const avgSentence = markdown.split(/[.!?]/).filter(s => s.trim().length > 10).length;

  if (wordCount > 800)                        tone = 'detailed and thorough';
  if (/we are|our team|family|community/.test(m)) tone = 'warm and personal';
  if (/expert|specialist|professional|precision/.test(m)) tone = 'authoritative and expert';
  if (/fast|quick|same.?day|instant/.test(m)) tone = 'fast and action-oriented';
  if (/luxury|exclusive|bespoke|tailored/.test(m)) tone = 'premium and exclusive';

  return {
    url,
    color_mood:    colorSignals.length > 0 ? colorSignals.join(', ') : 'neutral professional',
    typography:    typographyMood,
    layout_order:  layoutSections,
    cta_patterns:  ctaPatterns.slice(0, 4),
    trust_signals: trustSignals.slice(0, 4),
    tone,
  };
}

// ── Synthesise signals from multiple sources ──────────────────────────────
// Merges signals from 2-3 scraped sites into one coherent reference context.

function synthesiseSignals(sitesSignals, type, city, country, query) {
  if (!sitesSignals || sitesSignals.length === 0) return null;

  // Frequency count color moods across sites
  const colorCounts = {};
  const ctaSet      = new Set();
  const trustSet    = new Set();
  const layoutSet   = new Set();
  const typographies = [];
  const tones       = [];

  for (const sig of sitesSignals) {
    if (!sig) continue;

    // Count each color signal
    for (const c of (sig.color_mood || '').split(', ')) {
      if (c) colorCounts[c] = (colorCounts[c] || 0) + 1;
    }

    // Collect CTAs, trust signals, layout sections
    for (const cta of (sig.cta_patterns   || [])) ctaSet.add(cta);
    for (const ts  of (sig.trust_signals  || [])) trustSet.add(ts);
    for (const ls  of (sig.layout_order   || [])) layoutSet.add(ls);

    typographies.push(sig.typography);
    tones.push(sig.tone);
  }

  // Most common color mood
  const dominantColor = Object.entries(colorCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([k]) => k)
    .slice(0, 3)
    .join(', ') || 'neutral professional';

  // Most common typography (first occurrence wins for simplicity)
  const dominantTypography = typographies[0] || 'clean sans-serif';

  // Most common tone
  const dominantTone = tones[0] || 'professional and direct';

  return {
    cache_key:   `${type}_${(city || '').toLowerCase().split(',')[0].trim().replace(/\s+/g, '_')}`,
    type,
    city,
    country,
    query_used:  query,
    sources:     sitesSignals.filter(Boolean).map(s => ({ url: s.url })),
    signals: {
      color_mood:    dominantColor,
      typography:    dominantTypography,
      layout_order:  [...layoutSet].slice(0, 6),
      cta_patterns:  [...ctaSet].slice(0, 4),
      trust_signals: [...trustSet].slice(0, 4),
      tone:          dominantTone,
    },
    raw_summary: buildRawSummary(type, city, dominantColor, dominantTypography, dominantTone),
  };
}

function buildRawSummary(type, city, colorMood, typography, tone) {
  return `${type} businesses in ${city} typically use ${colorMood} visuals with ${typography}. ` +
         `The general tone is ${tone}. ` +
         `This reference context should inform the design tokens and copy direction for the demo.`;
}

// ── Main function ─────────────────────────────────────────────────────────

async function findIndustryReferences(type, city, country) {
  if (!config.firecrawlApiKey || config.firecrawlApiKey === 'your_key_here') {
    console.log('[ref-finder] No Firecrawl key — skipping reference scrape');
    return null;
  }

  // 1. Check cache
  purgeExpired(); // clean up stale entries while we're here
  const cached = getCached(type, city);
  if (cached) return cached;

  // 2. Search with progressively broader scope. The goal is a genuinely
  //    well-designed reference site to draw inspiration from — not
  //    necessarily a local one. In markets where small businesses mostly
  //    live on Facebook/Instagram/directory listings rather than dedicated
  //    websites (which is often exactly why these leads are good outreach
  //    targets in the first place), a city-scoped search can legitimately
  //    have zero real business websites to find. Rather than treat that as
  //    failure, widen the net: city -> country -> global "best in class"
  //    example. The aggregator filter stays strict at every tier — the
  //    point is to find better design signal, not to lower the bar.
  const tiers = [
    { label: 'city',    query: buildSearchQuery(type, city, country) },
    { label: 'country', query: buildSearchQuery(type, '', country) },
    { label: 'global',  query: buildGlobalSearchQuery(type) },
  ];

  let searchResults = [];
  let queryUsed = null;

  for (const tier of tiers) {
    console.log(`[ref-finder] Searching (${tier.label}): "${tier.query}"`);
    try {
      const data = await fc('/search', { query: tier.query, limit: 5 });
      const filtered = (data.data || [])
        // Firecrawl returns title at the top level (r.title), not under
        // r.metadata — the old check (r.metadata?.title) matched nothing,
        // ever, which was the actual reason every search came back empty.
        .filter(r => r.url && (r.title || r.metadata?.title))
        // Filter out social/directory listing pages, template marketplaces,
        // and portfolio-search UIs — these are thin/transactional with no
        // real descriptive content to extract signal from. Design-blog
        // "N best websites" roundups are deliberately KEPT: the signal
        // extractor works by scanning prose for design/color/tone
        // keywords, and a roundup discussing many real examples is
        // usually richer material for that than one random single site.
        .filter(r => !/yelp|tripadvisor|facebook|instagram|linkedin|yellow|directory|listing|pinterest\.com|wix\.com|dribbble\.com|behance\.net/i.test(r.url))
        .slice(0, 3);

      if (filtered.length > 0) {
        searchResults = filtered;
        queryUsed = tier.query;
        console.log(`[ref-finder] Found ${filtered.length} usable result(s) at "${tier.label}" scope`);
        break;
      }
      console.log(`[ref-finder] No usable results at "${tier.label}" scope — widening search`);
    } catch (err) {
      console.warn(`[ref-finder] Search failed at "${tier.label}" scope: ${err.message} — widening search`);
    }
  }

  if (searchResults.length === 0) {
    console.warn(`[ref-finder] No usable results at any scope (city/country/global) for type "${type}"`);
    return null;
  }

  console.log(`[ref-finder] Found ${searchResults.length} reference sites. Scraping...`);

  // 3. Scrape each result and extract signals
  const sitesSignals = [];

  for (const result of searchResults) {
    try {
      console.log(`[ref-finder]   Scraping: ${result.url}`);
      const scraped  = await fc('/scrape', { url: result.url, formats: ['markdown'] });
      const markdown = scraped.data?.markdown || scraped.markdown || '';

      if (markdown.length < 100) {
        console.log(`[ref-finder]   Too short — skipping`);
        continue;
      }

      const signals = extractSignalsFromMarkdown(markdown, result.url);
      if (signals) sitesSignals.push(signals);

      // Polite delay between scrapes
      await new Promise(r => setTimeout(r, 800));

    } catch (err) {
      console.warn(`[ref-finder]   Scrape failed for ${result.url}: ${err.message}`);
      // Continue — partial results are still useful
    }
  }

  if (sitesSignals.length === 0) {
    console.warn(`[ref-finder] All scrapes failed — using null context`);
    return null;
  }

  // 4. Synthesise into one reference context
  const referenceContext = synthesiseSignals(sitesSignals, type, city, country, queryUsed);

  if (!referenceContext) {
    console.warn(`[ref-finder] Signal synthesis failed`);
    return null;
  }

  // 5. Save to cache
  setCached(type, city, referenceContext);

  console.log(`[ref-finder] ✓ Reference context ready for ${type} in ${city}`);
  console.log(`[ref-finder]   Color: ${referenceContext.signals.color_mood}`);
  console.log(`[ref-finder]   Typography: ${referenceContext.signals.typography}`);
  console.log(`[ref-finder]   Tone: ${referenceContext.signals.tone}`);

  return referenceContext;
}

module.exports = {
  findIndustryReferences,
  buildSearchQuery,
  extractSignalsFromMarkdown,
  synthesiseSignals,
};