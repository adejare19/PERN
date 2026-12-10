'use strict';

// ── Business type constants ───────────────────────────────────────────────
const TYPES = {
  // ── Food & hospitality (original) ──────────────────────────────────────
  GRILL:       'grill',
  FAST_FOOD:   'fast-food',
  FINE_DINING: 'fine-dining',
  CAFE:        'cafe',
  BUKA:        'buka',           // local Nigerian canteen
  LOUNGE:      'lounge',
  BAKERY:      'bakery',
  SEAFOOD:     'seafood',
  RESTAURANT:  'restaurant',     // generic food fallback

  // ── Non-food (new) ──────────────────────────────────────────────────────
  AUTO:        'auto',           // car wash, detailing, mechanics, tyre shops
  DENTAL:      'dental',         // dental clinics, orthodontists
  CLINIC:      'clinic',         // general health, physiotherapy, medical
  LEGAL:       'legal',          // law firms, immigration lawyers, solicitors
  WELLNESS:    'wellness',       // spas, TCM, acupuncture, massage, salons
  FITNESS:     'fitness',        // gyms, crossfit, yoga, pilates
  GUESTHOUSE:  'guesthouse',     // hotels, bnb, short-term rentals, lodges
  TOUR:        'tour',           // travel, safari, eco-tour, adventure operators
  EDUCATION:   'education',      // tutors, schools, lesson centres, academies
  RENTAL:      'rental',         // car rental, equipment hire
  TRADE:       'trade',          // electricians, plumbers, solar, generators, contractors
};

// ── Non-food types set — used throughout pipeline to branch logic ─────────
const NON_FOOD_TYPES = new Set([
  'auto', 'dental', 'clinic', 'legal', 'wellness',
  'fitness', 'guesthouse', 'tour', "education", 'rental', 'trade',
]);

const AUDIENCES = {
  STUDENTS:      'students',
  FAMILIES:      'families',
  PROFESSIONALS: 'professionals',
  NIGHTLIFE:     'nightlife',
  MIXED:         'mixed',
};

const PRICING = {
  LOW:  'low',    // budget / entry level
  MID:  'mid',    // mid-market
  HIGH: 'high',   // premium / high-end
};

const STYLES = {
  CASUAL:  'casual',
  MODERN:  'modern',
  PREMIUM: 'premium',
};

const CONTEXTS = {
  CAMPUS:      'campus',
  HIGH_STREET: 'high-street',
  MALL:        'mall',
  RESIDENTIAL: 'residential',
  NIGHTLIFE:   'nightlife',
  CORPORATE:   'corporate',
  UPSCALE:     'upscale',
  URBAN:       'urban',          // generic fallback
};

// ── Default profile — used when classification completely fails ───────────
const DEFAULT_PROFILE = {
  type:      TYPES.RESTAURANT,
  audience:  AUDIENCES.MIXED,
  pricing:   PRICING.MID,
  style:     STYLES.MODERN,
  context:   CONTEXTS.URBAN,
  confidence: {
    type:     0,
    audience: 0,
    pricing:  0,
    style:    0,
    context:  0,
    overall:  0,
  },
  insights: [],   // [{ type, message, confidence }]
  flags:    [],   // ['conflicting pricing signals: ...']
};

// ── Insight factory — ensures consistent shape ────────────────────────────
function makeInsight(type, message, confidence) {
  return { type, message, confidence };
}

module.exports = {
  TYPES,
  NON_FOOD_TYPES,
  AUDIENCES,
  PRICING,
  STYLES,
  CONTEXTS,
  DEFAULT_PROFILE,
  makeInsight,
};