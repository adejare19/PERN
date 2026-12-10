'use strict';

const { TYPES, AUDIENCES, PRICING, STYLES, CONTEXTS, makeInsight } = require('./types');

// ── Name signal ───────────────────────────────────────────────────────────
// Extracts type, style, audience clues from business name.
// Non-food types are checked FIRST — they are more specific and less
// likely to produce false positives than food keywords.

function analyzeName(name) {
  if (!name) return {};
  const n = name.toLowerCase();
  const signal = {};
  const insights = [];

  // ── NON-FOOD types (checked first — highest specificity) ─────────────

  // Auto / car services
  if (/car wash|carwash|auto detai|detailing|detailer|auto spa|valet|tyre|tire shop|mechanic|automobile|motor garage/.test(n)) {
    signal.type      = TYPES.AUTO;
    signal.style     = STYLES.MODERN;
    signal.audience  = AUDIENCES.MIXED;
    signal.pricing   = PRICING.MID;
    signal.confidence = 0.88;
    insights.push(makeInsight('name', `Name signals auto/car service business`, 0.88));
  }

  // Dental
  else if (/dental|dentist|orthodon|teeth whitening|smile clinic|oral care/.test(n)) {
    signal.type      = TYPES.DENTAL;
    signal.style     = STYLES.MODERN;
    signal.audience  = AUDIENCES.MIXED;
    signal.pricing   = PRICING.MID;
    signal.confidence = 0.92;
    insights.push(makeInsight('name', `Name signals dental clinic`, 0.92));
  }

  // General clinic / health
  else if (/clinic|hospital|medical centre|medical center|physio|physiotherapy|health centre|health center|wellness clinic/.test(n)) {
    signal.type      = TYPES.CLINIC;
    signal.style     = STYLES.MODERN;
    signal.audience  = AUDIENCES.MIXED;
    signal.pricing   = PRICING.MID;
    signal.confidence = 0.88;
    insights.push(makeInsight('name', `Name signals health/clinic business`, 0.88));
  }

  // Legal
  else if (/\blaw\b|legal|attorney|solicitor|advocate|barrister|chambers|\bllp\b|\beslq\b/.test(n)) {
    signal.type      = TYPES.LEGAL;
    signal.style     = STYLES.PREMIUM;
    signal.audience  = AUDIENCES.PROFESSIONALS;
    signal.pricing   = PRICING.HIGH;
    signal.confidence = 0.92;
    insights.push(makeInsight('name', `Name signals law firm`, 0.92));
  }

  // Wellness / spa / TCM / salon
  else if (/\bspa\b|massage|acupuncture|\btcm\b|traditional chinese medicine|nail studio|nail bar|beauty studio|beauty salon|hair salon|saloon/.test(n)) {
    signal.type      = TYPES.WELLNESS;
    signal.style     = STYLES.MODERN;
    signal.audience  = AUDIENCES.MIXED;
    signal.pricing   = PRICING.MID;
    signal.confidence = 0.85;
    insights.push(makeInsight('name', `Name signals wellness/spa/salon business`, 0.85));
  }

  // Fitness
  else if (/\bgym\b|fitness|crossfit|cross fit|\byoga\b|pilates|athletic|sport club|training centre/.test(n)) {
    signal.type      = TYPES.FITNESS;
    signal.style     = STYLES.MODERN;
    signal.audience  = AUDIENCES.MIXED;
    signal.pricing   = PRICING.MID;
    signal.confidence = 0.88;
    insights.push(makeInsight('name', `Name signals gym/fitness business`, 0.88));
  }

  // Guesthouse / accommodation
  else if (/guesthouse|guest house|\bhotel\b|\blodge\b|\binn\b|\bbnb\b|airbnb|suites|serviced apartment|short.?let/.test(n)) {
    signal.type      = TYPES.GUESTHOUSE;
    signal.style     = STYLES.MODERN;
    signal.audience  = AUDIENCES.MIXED;
    signal.pricing   = PRICING.MID;
    signal.confidence = 0.88;
    insights.push(makeInsight('name', `Name signals accommodation business`, 0.88));
  }

  // Tour / travel / safari
  else if (/\btour\b|safari|eco.?tour|adventure|expedition|excursion|travel agency|holiday/.test(n)) {
    signal.type      = TYPES.TOUR;
    signal.style     = STYLES.MODERN;
    signal.audience  = AUDIENCES.MIXED;
    signal.pricing   = PRICING.MID;
    signal.confidence = 0.85;
    insights.push(makeInsight('name', `Name signals tour/travel operator`, 0.85));
  }

  // Education / tutoring
  else if (/tutor|lesson centre|lesson center|\bacademy\b|learning centre|learning center|prep school|coaching centre|jamb|waec|tutorial/.test(n)) {
    signal.type      = TYPES.EDUCATION;
    signal.style     = STYLES.MODERN;
    signal.audience  = AUDIENCES.MIXED;
    signal.pricing   = PRICING.MID;
    signal.confidence = 0.88;
    insights.push(makeInsight('name', `Name signals education/tutoring business`, 0.88));
  }

  // Car rental
  else if (/car rental|car hire|vehicle hire|rent.?a.?car|auto hire/.test(n)) {
    signal.type      = TYPES.RENTAL;
    signal.style     = STYLES.MODERN;
    signal.audience  = AUDIENCES.MIXED;
    signal.pricing   = PRICING.MID;
    signal.confidence = 0.88;
    insights.push(makeInsight('name', `Name signals car rental business`, 0.88));
  }

  // Trade / contractor
  else if (/electrician|electrical services|plumber|plumbing|solar install|solar panel|generator install|generator service|waterproof|hvac|air condition|contractor|construction/.test(n)) {
    signal.type      = TYPES.TRADE;
    signal.style     = STYLES.MODERN;
    signal.audience  = AUDIENCES.PROFESSIONALS;
    signal.pricing   = PRICING.MID;
    signal.confidence = 0.85;
    insights.push(makeInsight('name', `Name signals trade/contractor business`, 0.85));
  }

  // ── FOOD types (original, checked after non-food) ─────────────────────

  // Grill signals
  else if (/grill|suya|bbq|barbecue|smokehouse/.test(n)) {
    signal.type      = TYPES.GRILL;
    signal.style     = STYLES.CASUAL;
    signal.confidence = 0.75;
    insights.push(makeInsight('name', `Name contains grill/suya indicator — casual dining type`, 0.75));
  }

  // Fast food signals
  else if (/kfc|chicken republic|mr biggs|dominos|pizza|burger|\bfast\b|quickserve|express/.test(n)) {
    signal.type      = TYPES.FAST_FOOD;
    signal.style     = STYLES.MODERN;
    signal.pricing   = PRICING.LOW;
    signal.confidence = 0.85;
    insights.push(makeInsight('name', `Name signals fast food chain or quick service`, 0.85));
  }

  // Fine dining / premium signals
  else if (/shiro|nobu|\bnok\b|rooftop|fine dining|luxury dining|prestige|grand restaurant|imperial/.test(n)) {
    signal.type      = TYPES.FINE_DINING;
    signal.style     = STYLES.PREMIUM;
    signal.pricing   = PRICING.HIGH;
    signal.audience  = AUDIENCES.PROFESSIONALS;
    signal.confidence = 0.8;
    insights.push(makeInsight('name', `Name signals premium or fine dining positioning`, 0.8));
  }

  // Lounge / bar signals — after wellness so "spa lounge" → wellness not lounge
  else if (/\blounge\b|\bbar\b|nightclub|cocktail bar|sky bar/.test(n)) {
    signal.type      = TYPES.LOUNGE;
    signal.style     = STYLES.PREMIUM;
    signal.audience  = AUDIENCES.NIGHTLIFE;
    signal.pricing   = PRICING.HIGH;
    signal.confidence = 0.7;
    insights.push(makeInsight('name', `Name signals lounge or nightlife venue`, 0.7));
  }

  // Cafe / bakery signals
  else if (/\bcafe\b|coffee shop|bakery|pastry|croissant|patisserie/.test(n)) {
    signal.type      = TYPES.CAFE;
    signal.style     = STYLES.CASUAL;
    signal.pricing   = PRICING.MID;
    signal.confidence = 0.75;
    insights.push(makeInsight('name', `Name signals cafe or bakery`, 0.75));
  }

  // Buka / local canteen signals
  else if (/\bbuka\b|mama put|canteen/.test(n)) {
    signal.type      = TYPES.BUKA;
    signal.style     = STYLES.CASUAL;
    signal.pricing   = PRICING.LOW;
    signal.audience  = AUDIENCES.MIXED;
    signal.confidence = 0.7;
    insights.push(makeInsight('name', `Name signals local buka or canteen`, 0.7));
  }

  // Seafood signals
  else if (/seafood|fish house|ocean grill|crab|lobster|prawn|shrimp/.test(n)) {
    signal.type      = TYPES.SEAFOOD;
    signal.style     = STYLES.MODERN;
    signal.pricing   = PRICING.MID;
    signal.confidence = 0.7;
    insights.push(makeInsight('name', `Name signals seafood specialist`, 0.7));
  }

  signal.insights = insights;
  return signal;
}

// ── Location signal ───────────────────────────────────────────────────────
// Area intelligence — works for Lagos leads; falls back gracefully for
// international leads where no area will match (returns low-conf urban).

const AREA_MAP = {
  // Upscale — professionals, high pricing
  'victoria island': { context: CONTEXTS.UPSCALE,    audience: AUDIENCES.PROFESSIONALS, pricing: PRICING.HIGH, confidence: 0.9  },
  'v.i.':            { context: CONTEXTS.UPSCALE,    audience: AUDIENCES.PROFESSIONALS, pricing: PRICING.HIGH, confidence: 0.9  },
  ' vi ':            { context: CONTEXTS.UPSCALE,    audience: AUDIENCES.PROFESSIONALS, pricing: PRICING.HIGH, confidence: 0.85 },
  'ikoyi':           { context: CONTEXTS.UPSCALE,    audience: AUDIENCES.PROFESSIONALS, pricing: PRICING.HIGH, confidence: 0.9  },
  'oniru':           { context: CONTEXTS.UPSCALE,    audience: AUDIENCES.PROFESSIONALS, pricing: PRICING.HIGH, confidence: 0.85 },

  // Lekki
  'lekki phase 1':   { context: CONTEXTS.UPSCALE,    audience: AUDIENCES.PROFESSIONALS, pricing: PRICING.HIGH, confidence: 0.85 },
  'lekki':           { context: CONTEXTS.CORPORATE,  audience: AUDIENCES.MIXED,         pricing: PRICING.MID,  confidence: 0.75 },
  'ajah':            { context: CONTEXTS.RESIDENTIAL, audience: AUDIENCES.FAMILIES,     pricing: PRICING.MID,  confidence: 0.7  },

  // Campus
  'unilag':          { context: CONTEXTS.CAMPUS,     audience: AUDIENCES.STUDENTS,      pricing: PRICING.LOW,  confidence: 0.95 },
  'akoka':           { context: CONTEXTS.CAMPUS,     audience: AUDIENCES.STUDENTS,      pricing: PRICING.LOW,  confidence: 0.85 },
  'yaba':            { context: CONTEXTS.CAMPUS,     audience: AUDIENCES.STUDENTS,      pricing: PRICING.LOW,  confidence: 0.8  },
  'university':      { context: CONTEXTS.CAMPUS,     audience: AUDIENCES.STUDENTS,      pricing: PRICING.LOW,  confidence: 0.9  },

  // Corporate / business
  'ikeja':           { context: CONTEXTS.CORPORATE,  audience: AUDIENCES.PROFESSIONALS, pricing: PRICING.MID,  confidence: 0.8  },
  'maryland':        { context: CONTEXTS.CORPORATE,  audience: AUDIENCES.PROFESSIONALS, pricing: PRICING.MID,  confidence: 0.75 },
  'gbagada':         { context: CONTEXTS.RESIDENTIAL, audience: AUDIENCES.FAMILIES,     pricing: PRICING.MID,  confidence: 0.75 },
  'ojodu':           { context: CONTEXTS.RESIDENTIAL, audience: AUDIENCES.FAMILIES,     pricing: PRICING.MID,  confidence: 0.7  },

  // Residential
  'surulere':        { context: CONTEXTS.RESIDENTIAL, audience: AUDIENCES.FAMILIES,     pricing: PRICING.MID,  confidence: 0.8  },
  'magodo':          { context: CONTEXTS.RESIDENTIAL, audience: AUDIENCES.FAMILIES,     pricing: PRICING.MID,  confidence: 0.75 },
  'shangisha':       { context: CONTEXTS.RESIDENTIAL, audience: AUDIENCES.FAMILIES,     pricing: PRICING.MID,  confidence: 0.7  },
  'ketu':            { context: CONTEXTS.RESIDENTIAL, audience: AUDIENCES.MIXED,        pricing: PRICING.LOW,  confidence: 0.7  },
  'ojota':           { context: CONTEXTS.HIGH_STREET, audience: AUDIENCES.MIXED,        pricing: PRICING.LOW,  confidence: 0.7  },

  // Lagos Island
  'lagos island':    { context: CONTEXTS.URBAN,      audience: AUDIENCES.MIXED,         pricing: PRICING.MID,  confidence: 0.75 },
  'apapa':           { context: CONTEXTS.CORPORATE,  audience: AUDIENCES.PROFESSIONALS, pricing: PRICING.MID,  confidence: 0.7  },

  // Nightlife
  'eti-osa':         { context: CONTEXTS.NIGHTLIFE,  audience: AUDIENCES.NIGHTLIFE,     pricing: PRICING.HIGH, confidence: 0.75 },

  // ── International cities (new) — coarse signals for global lead markets ──
  'kampala':         { context: CONTEXTS.URBAN,      audience: AUDIENCES.MIXED,         pricing: PRICING.MID,  confidence: 0.6  },
  'nairobi':         { context: CONTEXTS.URBAN,      audience: AUDIENCES.PROFESSIONALS, pricing: PRICING.MID,  confidence: 0.6  },
  'accra':           { context: CONTEXTS.URBAN,      audience: AUDIENCES.MIXED,         pricing: PRICING.MID,  confidence: 0.6  },
  'tbilisi':         { context: CONTEXTS.URBAN,      audience: AUDIENCES.MIXED,         pricing: PRICING.MID,  confidence: 0.6  },
  'warsaw':          { context: CONTEXTS.CORPORATE,  audience: AUDIENCES.PROFESSIONALS, pricing: PRICING.MID,  confidence: 0.6  },
  'cebu':            { context: CONTEXTS.URBAN,      audience: AUDIENCES.MIXED,         pricing: PRICING.MID,  confidence: 0.6  },
  'penang':          { context: CONTEXTS.URBAN,      audience: AUDIENCES.MIXED,         pricing: PRICING.MID,  confidence: 0.6  },
  'george town':     { context: CONTEXTS.URBAN,      audience: AUDIENCES.MIXED,         pricing: PRICING.MID,  confidence: 0.6  },
  'medellin':        { context: CONTEXTS.URBAN,      audience: AUDIENCES.MIXED,         pricing: PRICING.MID,  confidence: 0.6  },
  'gold coast':      { context: CONTEXTS.URBAN,      audience: AUDIENCES.MIXED,         pricing: PRICING.MID,  confidence: 0.6  },
  'auckland':        { context: CONTEXTS.URBAN,      audience: AUDIENCES.PROFESSIONALS, pricing: PRICING.HIGH, confidence: 0.6  },
  'kingston':        { context: CONTEXTS.URBAN,      audience: AUDIENCES.MIXED,         pricing: PRICING.MID,  confidence: 0.6  },
  'porto':           { context: CONTEXTS.URBAN,      audience: AUDIENCES.MIXED,         pricing: PRICING.MID,  confidence: 0.6  },
};

function analyzeLocation(address) {
  if (!address) return {};
  const a = address.toLowerCase();
  const insights = [];

  // Longest match wins (e.g. "lekki phase 1" before "lekki")
  const sortedAreas = Object.keys(AREA_MAP).sort((x, y) => y.length - x.length);

  for (const area of sortedAreas) {
    if (a.includes(area)) {
      const match = AREA_MAP[area];
      insights.push(makeInsight(
        'location',
        `Address includes ${area} — ${match.context} context, ${match.audience} audience, ${match.pricing} pricing`,
        match.confidence
      ));
      return { ...match, insights };
    }
  }

  // No area matched — low-confidence urban default
  return {
    context:    CONTEXTS.URBAN,
    confidence: 0.3,
    insights:   [makeInsight('location', 'Address area not recognised — using urban default', 0.3)],
  };
}

// ── Category signal ───────────────────────────────────────────────────────
// Google Maps category string passed by Apify — e.g. "Car wash", "Dental clinic"

function analyzeCategory(category) {
  if (!category) return {};
  const c = category.toLowerCase();
  const insights = [];

  // ── Non-food categories (checked first) ──────────────────────────────

  if (/car wash|auto detai|auto spa|car detai|vehicle detai/.test(c)) {
    insights.push(makeInsight('category', 'Category signals auto/car service', 0.9));
    return { type: TYPES.AUTO, confidence: 0.9, insights };
  }
  if (/mechanic|auto repair|tyre|tire|garage/.test(c)) {
    insights.push(makeInsight('category', 'Category signals auto repair', 0.85));
    return { type: TYPES.AUTO, confidence: 0.85, insights };
  }
  if (/dental|dentist|orthodon/.test(c)) {
    insights.push(makeInsight('category', 'Category signals dental', 0.9));
    return { type: TYPES.DENTAL, confidence: 0.9, insights };
  }
  if (/clinic|hospital|medical|physio|health centre|health center/.test(c)) {
    insights.push(makeInsight('category', 'Category signals clinic/health', 0.85));
    return { type: TYPES.CLINIC, confidence: 0.85, insights };
  }
  if (/law firm|legal|attorney|solicitor|barrister/.test(c)) {
    insights.push(makeInsight('category', 'Category signals legal', 0.9));
    return { type: TYPES.LEGAL, confidence: 0.9, insights };
  }
  if (/spa|massage|acupuncture|beauty salon|hair salon|nail/.test(c)) {
    insights.push(makeInsight('category', 'Category signals wellness/salon', 0.85));
    return { type: TYPES.WELLNESS, confidence: 0.85, insights };
  }
  if (/gym|fitness|crossfit|yoga|pilates/.test(c)) {
    insights.push(makeInsight('category', 'Category signals fitness', 0.85));
    return { type: TYPES.FITNESS, confidence: 0.85, insights };
  }
  if (/hotel|guesthouse|guest house|lodge|accommodation|bnb|short.?let/.test(c)) {
    insights.push(makeInsight('category', 'Category signals accommodation', 0.85));
    return { type: TYPES.GUESTHOUSE, confidence: 0.85, insights };
  }
  if (/tour operator|travel agency|safari|eco.?tour/.test(c)) {
    insights.push(makeInsight('category', 'Category signals tour/travel', 0.85));
    return { type: TYPES.TOUR, confidence: 0.85, insights };
  }
  if (/tutor|tutoring|school|academy|lesson|education/.test(c)) {
    insights.push(makeInsight('category', 'Category signals education', 0.85));
    return { type: TYPES.EDUCATION, confidence: 0.85, insights };
  }
  if (/car rental|car hire|vehicle hire/.test(c)) {
    insights.push(makeInsight('category', 'Category signals car rental', 0.85));
    return { type: TYPES.RENTAL, confidence: 0.85, insights };
  }
  if (/electrician|electric contractor|plumber|plumbing|solar|generator|contractor|waterproof/.test(c)) {
    insights.push(makeInsight('category', 'Category signals trade/contractor', 0.85));
    return { type: TYPES.TRADE, confidence: 0.85, insights };
  }

  // ── Food categories (original) ────────────────────────────────────────

  if (/restaurant/.test(c)) {
    return { type: TYPES.RESTAURANT, confidence: 0.5, insights };
  }
  if (/fast.food|quick service/.test(c)) {
    insights.push(makeInsight('category', 'Category signals fast food', 0.6));
    return { type: TYPES.FAST_FOOD, pricing: PRICING.LOW, confidence: 0.6, insights };
  }
  if (/cafe|coffee/.test(c)) {
    insights.push(makeInsight('category', 'Category signals cafe', 0.65));
    return { type: TYPES.CAFE, confidence: 0.65, insights };
  }
  if (/bar|lounge|nightclub/.test(c)) {
    insights.push(makeInsight('category', 'Category signals bar/lounge', 0.65));
    return { type: TYPES.LOUNGE, audience: AUDIENCES.NIGHTLIFE, confidence: 0.65, insights };
  }

  return { confidence: 0.2, insights };
}

// ── Metadata signal ───────────────────────────────────────────────────────

function analyzeMetadata(business) {
  const insights = [];
  const signal   = {};

  const rating = parseFloat(business.google_rating);
  if (!isNaN(rating)) {
    if (rating >= 4.5) {
      signal.pricing    = PRICING.HIGH;
      signal.confidence = 0.5;
      insights.push(makeInsight('metadata', `High Google rating (${rating}) suggests premium positioning`, 0.5));
    } else if (rating >= 4.0) {
      signal.confidence = 0.4;
      insights.push(makeInsight('metadata', `Good Google rating (${rating})`, 0.4));
    } else if (rating < 3.5) {
      signal.confidence = 0.3;
      insights.push(makeInsight('metadata', `Lower rating (${rating}) — may indicate budget positioning`, 0.3));
    }
  }

  signal.insights = insights;
  return signal;
}

module.exports = { analyzeName, analyzeLocation, analyzeCategory, analyzeMetadata };