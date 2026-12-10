'use strict';

const fs     = require('fs');
const path   = require('path');
const config = require('../../config');
const { classifyBusiness, printClassification } = require('../intelligence');
const { upsertProfile } = require('../db');
const { pickVibeWithAudit, VIBES } = require('./vibes');
const { classifyBusinessImages } = require('./image-classifier');
const { getLeadImages } = require('../db');
const { NON_FOOD_TYPES } = require('../intelligence/types');
const { findIndustryReferences } = require('./reference-finder');
const { generateDesignTokens }   = require('./token-generator');
const { generateFullPageWithRetry } = require('./full-page-generator');

// ── Helper: is this a non-food business? ─────────────────────────────────
function isNonFood(type) {
  return NON_FOOD_TYPES.has(type);
}

// ── Component registry ────────────────────────────────────────────────────

const COMPONENTS = {
  hero: {
    'hero-split':         'hero/hero-split.html',
    'hero-centered-bold': 'hero/hero-centered-bold.html',
    'hero-minimal':       'hero/hero-minimal.html',
  },
  menu: {
    'menu-grid-cards':   'menu/menu-grid-cards.html',
    'menu-list-classic': 'menu/menu-list-classic.html',
    'menu-asymmetric':   'menu/menu-asymmetric.html',
  },
  about: {
    'about-story':   'about/about-story.html',
    'about-minimal': 'about/about-minimal.html',
  },
  gallery: {
    'gallery-mosaic': 'gallery/gallery-mosaic.html',
    'gallery-strip':  'gallery/gallery-strip.html',
  },
  stats: {
    'stats-bar': 'stats/stats-bar.html',
  },
};

function loadComponent(type, name) {
  const file = COMPONENTS[type]?.[name];
  if (!file) {
    const typeComponents = COMPONENTS[type];
    if (!typeComponents) {
      console.warn(`[demo] Unknown component type: "${type}" — skipping`);
      return '';
    }
    const fallback = Object.values(typeComponents)[0];
    return fs.readFileSync(path.join(__dirname, 'components', fallback), 'utf8');
  }
  return fs.readFileSync(path.join(__dirname, 'components', file), 'utf8');
}

// ── Curated Unsplash photo library ────────────────────────────────────────

const PHOTOS = {
  // Food
  hero_restaurant: [
    'photo-1414235077428-338989a2e8c0',
    'photo-1517248135467-4c7edcad34c4',
    'photo-1559339352-11d035aa65de',
    'photo-1544148103-0773bf10d330',
    'photo-1537047902294-62a40c20a6ae',
    'photo-1466978913421-dad2ebd01d17',
    'photo-1424847651672-bf20a4b0982b',
  ],
  about_kitchen: [
    'photo-1556909114-f6e7ad7d3136',
    'photo-1581299894007-aaa50297cf16',
    'photo-1504674900247-0877df9cc836',
    'photo-1547592180-85f173990554',
    'photo-1498837167922-ddd27525d352',
  ],
  dish_nigerian: [
    'photo-1567620905732-2d1ec7ab7445',
    'photo-1546069901-ba9599a7e63c',
    'photo-1512621776951-a57141f2eefd',
    'photo-1585937421612-70a008356fbe',
    'photo-1606787366850-de6330128bfc',
    'photo-1555939594-58d7cb561ad1',
    'photo-1540189549336-e6e99c3679fe',
    'photo-1504674900247-0877df9cc836',
  ],
  dish_general: [
    'photo-1504674900247-0877df9cc836',
    'photo-1546069901-ba9599a7e63c',
    'photo-1567620905732-2d1ec7ab7445',
    'photo-1555939594-58d7cb561ad1',
    'photo-1540189549336-e6e99c3679fe',
    'photo-1565299624946-b28f40a0ae38',
    'photo-1512621776951-a57141f2eefd',
    'photo-1473093295043-cdd812d0e601',
  ],
  gallery_ambience: [
    'photo-1414235077428-338989a2e8c0',
    'photo-1517248135467-4c7edcad34c4',
    'photo-1559339352-11d035aa65de',
    'photo-1544148103-0773bf10d330',
    'photo-1424847651672-bf20a4b0982b',
    'photo-1466978913421-dad2ebd01d17',
  ],

  // Non-food hero images by type
  hero_auto: [
    'photo-1520340356584-f9917d1eea6f',
    'photo-1558618666-fcd25c85cd64',
    'photo-1503376780353-7e6692767b70',
    'photo-1614162692292-7ac56d7f7f1e',
  ],
  hero_dental: [
    'photo-1588776814546-1ffedbe47add',
    'photo-1559757148-5c350d0d3c56',
    'photo-1606811841689-23dfddce3e95',
  ],
  hero_clinic: [
    'photo-1576091160550-2173dba999ef',
    'photo-1559757148-5c350d0d3c56',
    'photo-1504813184591-01572f98c85f',
  ],
  hero_legal: [
    'photo-1589829545856-d10d557cf95f',
    'photo-1562564055-71e051d33c19',
    'photo-1521587760476-6c12a4b040da',
  ],
  hero_wellness: [
    'photo-1544161515-4ab6ce6db874',
    'photo-1515377905703-c4788e51af15',
    'photo-1540555700478-4be289fbecef',
  ],
  hero_fitness: [
    'photo-1534438327276-14e5300c3a48',
    'photo-1571902943202-507ec2618e8f',
    'photo-1517836357463-d25dfeac3438',
  ],
  hero_guesthouse: [
    'photo-1566073771259-6a8506099945',
    'photo-1582719508461-905c673771fd',
    'photo-1520250497591-112f2f40a3f4',
  ],
  hero_tour: [
    'photo-1488085061387-422e29b40080',
    'photo-1476514525535-07fb3b4ae5f1',
    'photo-1507525428034-b723cf961d3e',
  ],
  hero_education: [
    'photo-1523050854058-8df90110c9f1',
    'photo-1503676260728-1c00da094a0b',
    'photo-1546410531-bb4caa6b424d',
  ],
  hero_rental: [
    'photo-1449965408869-eaa3f722e40d',
    'photo-1494976388531-d1058494cdd8',
    'photo-1533473359331-0135ef1b58bf',
  ],
  hero_trade: [
    'photo-1621905251189-08b45d6a269e',
    'photo-1558618666-fcd25c85cd64',
    'photo-1504328345606-18bbc8c9d7d1',
  ],

  avatar: [
    'photo-1531746020798-e6953c6e8e04',
    'photo-1494790108377-be9c29b29330',
    'photo-1507003211169-0a1dd7228f2d',
    'photo-1500648767791-00dcc994a43e',
    'photo-1438761681033-6461ffad8d80',
    'photo-1472099645785-5658abf4ff4e',
    'photo-1544005313-94ddf0286df2',
    'photo-1570295999919-56ceb5ecca61',
  ],
};

function photoUrl(id, w = 1200, h = 800) {
  return `https://images.unsplash.com/${id}?w=${w}&h=${h}&fit=crop&q=80&auto=format`;
}

function getHeroPool(type) {
  const key = `hero_${type}`;
  return PHOTOS[key] || PHOTOS.hero_restaurant;
}

function getServiceImages(type) {
  const pool = getHeroPool(type);
  return [...pool].sort(() => Math.random() - 0.5);
}

function getUnsplashImages(type) {
  const pick     = arr => arr[Math.floor(Math.random() * arr.length)];
  const heroPool = getHeroPool(type);
  const nonFood  = isNonFood(type);

  if (nonFood) {
    const servicePool = getServiceImages(type);
    return {
      hero:     photoUrl(pick(heroPool), 1600, 900),
      about:    photoUrl(pick(heroPool), 800, 1000),
      dish1:    photoUrl(servicePool[0] || pick(heroPool), 900, 1200),
      dish2:    photoUrl(servicePool[1] || pick(heroPool), 600, 800),
      dish3:    photoUrl(servicePool[2] || pick(heroPool), 600, 800),
      dish4:    photoUrl(servicePool[3] || pick(heroPool), 600, 800),
      dish5:    photoUrl(servicePool[4] || pick(heroPool), 600, 800),
      gallery1: photoUrl(pick(heroPool), 800, 1100),
      gallery2: photoUrl(pick(heroPool), 900, 500),
      gallery3: photoUrl(pick(heroPool), 900, 500),
      avatar1:  photoUrl(pick(PHOTOS.avatar), 80, 80),
      avatar2:  photoUrl(pick(PHOTOS.avatar), 80, 80),
      avatar3:  photoUrl(pick(PHOTOS.avatar), 80, 80),
    };
  }

  // Food — original logic
  const isNigerian = ['buka', 'grill', 'restaurant', 'seafood'].includes(type);
  const dishes     = isNigerian ? PHOTOS.dish_nigerian : PHOTOS.dish_general;
  const shuffled   = [...dishes].sort(() => Math.random() - 0.5);

  return {
    hero:     photoUrl(pick(PHOTOS.hero_restaurant), 1600, 900),
    about:    photoUrl(pick(PHOTOS.about_kitchen), 800, 1000),
    dish1:    photoUrl(shuffled[0], 900, 1200),
    dish2:    photoUrl(shuffled[1], 600, 800),
    dish3:    photoUrl(shuffled[2], 600, 800),
    dish4:    photoUrl(shuffled[3], 600, 800),
    dish5:    photoUrl(shuffled[4] || shuffled[0], 600, 800),
    gallery1: photoUrl(pick(PHOTOS.gallery_ambience), 800, 1100),
    gallery2: photoUrl(pick(PHOTOS.gallery_ambience), 900, 500),
    gallery3: photoUrl(pick(PHOTOS.gallery_ambience), 900, 500),
    avatar1:  photoUrl(pick(PHOTOS.avatar), 80, 80),
    avatar2:  photoUrl(pick(PHOTOS.avatar), 80, 80),
    avatar3:  photoUrl(pick(PHOTOS.avatar), 80, 80),
  };
}

// ── Merge real + Unsplash images ──────────────────────────────────────────

function mergeImages(classified, unsplash) {
  const dishes = classified.dishes || [];
  return {
    hero:     classified.hero     || unsplash.hero,
    about:    classified.interior || unsplash.about,
    dish1:    dishes[0]           || unsplash.dish1,
    dish2:    dishes[1]           || unsplash.dish2,
    dish3:    dishes[2]           || unsplash.dish3,
    dish4:    dishes[3]           || unsplash.dish4,
    dish5:    dishes[4]           || unsplash.dish5,
    gallery1: classified.interior || unsplash.gallery1,
    gallery2: dishes[0]           || unsplash.gallery2,
    gallery3: classified.hero     || unsplash.gallery3,
    avatar1:  unsplash.avatar1,
    avatar2:  unsplash.avatar2,
    avatar3:  unsplash.avatar3,
  };
}

// ── Location extractor ────────────────────────────────────────────────────

function extractLocation(address) {
  if (!address) return 'Lagos';
  const knownAreas = [
    'Victoria Island', 'V.I.', 'VI', 'Ikeja', 'Lekki', 'Ikoyi', 'Surulere',
    'Yaba', 'Unilag', 'Akoka', 'Ajah', 'Gbagada', 'Maryland', 'Apapa',
    'Lagos Island', 'Oniru', 'Ojodu', 'Berger', 'Oshodi', 'Mushin',
    'Agege', 'Magodo', 'Shangisha', 'Ojota', 'Ogudu', 'Ketu',
    'Kampala', 'Nairobi', 'Accra', 'Tbilisi', 'Warsaw', 'Cebu',
    'Penang', 'George Town', 'Medellín', 'Gold Coast', 'Auckland',
    'Kingston', 'Porto', 'Durban', 'Cape Town',
  ];
  for (const area of knownAreas) {
    if (address.includes(area)) return area;
  }
  const parts = address.split(',');
  if (parts.length > 1) return parts.slice(-2).join(',').trim();
  return address.split(',')[0]?.trim() || 'our city';
}

// ── City extractor — for reference cache key and search queries ───────────

function extractCity(address) {
  if (!address) return 'unknown';

  const cities = [
    'Lagos', 'Abuja', 'Kampala', 'Nairobi', 'Accra', 'Dar es Salaam',
    'Tbilisi', 'Warsaw', 'Porto', 'Cebu', 'George Town', 'Penang',
    'Medellín', 'Gold Coast', 'Auckland', 'Kingston', 'Suva',
    'Cape Town', 'Durban', 'Johannesburg', 'Lusaka', 'Ho Chi Minh',
    'Guadalajara', 'Miami', 'Orlando', 'Tampa', 'Chicago', 'Houston',
    'Atlanta', 'Phoenix', 'Denver', 'Seattle', 'Portland',
  ];

  for (const city of cities) {
    if (address.includes(city)) return city;
  }

  const parts = address.split(',');
  return parts[0]?.trim() || 'unknown';
}

function extractCountry(address) {
  if (!address) return '';

  const countryMap = {
    'Nigeria': 'Nigeria', 'Uganda': 'Uganda', 'Kenya': 'Kenya',
    'Ghana': 'Ghana', 'Tanzania': 'Tanzania', 'Georgia': 'Georgia',
    'Poland': 'Poland', 'Portugal': 'Portugal', 'Philippines': 'Philippines',
    'Malaysia': 'Malaysia', 'Colombia': 'Colombia', 'Australia': 'Australia',
    'New Zealand': 'New Zealand', 'Jamaica': 'Jamaica', 'Fiji': 'Fiji',
    'South Africa': 'South Africa', 'Zambia': 'Zambia', 'Vietnam': 'Vietnam',
    'Mexico': 'Mexico', 'USA': 'USA', 'Florida': 'USA', 'Illinois': 'USA',
    'United States': 'USA', 'UK': 'UK', 'United Kingdom': 'UK',
  };

  for (const [key, value] of Object.entries(countryMap)) {
    if (address.includes(key)) return value;
  }

  const parts = address.split(',');
  return parts[parts.length - 1]?.trim() || '';
}

// ── Design system loader ──────────────────────────────────────────────────

function loadDesignSystem(businessType) {
  const dsPath = path.join(__dirname, 'design-systems', businessType + '.md');
  try {
    return fs.readFileSync(dsPath, 'utf8');
  } catch (_) {
    // Fall back to the generic restaurant doc rather than shipping an empty
    // design-system block into the prompt.
    try {
      return fs.readFileSync(path.join(__dirname, 'design-systems', 'restaurant.md'), 'utf8');
    } catch (_) {
      return '';
    }
  }
}

// ── Track detection ───────────────────────────────────────────────────────

function detectTrack(lead) {
  if (!lead.website) return 'B';
  if (/facebook\.com|instagram\.com/i.test(lead.website)) return 'B';
  return 'A';
}

// ── Type personality map ──────────────────────────────────────────────────

const TYPE_PERSONALITY = {
  // Food
  'fine-dining': 'Sophisticated and precise. NEVER use: Refined, Elegant, Sophisticated, Premium — all banned.',
  'grill':       'Bold, carnivore energy. Words like Fire, Cut, Prime, Flame, Bold.',
  'cafe':        'Warm, neighbourhood. Words like Corner, Brew, Morning, Local, Daily.',
  'buka':        'Authentic, proud Nigerian. Words like Real, Home, Original, Mama.',
  'lounge':      'Nocturnal, smooth. Words like After Dark, Craft, Signature.',
  'seafood':     'Fresh, coastal. Words like Ocean, Catch, Fresh, Deep, Shore.',
  'fast-food':   'Fast, punchy, street energy. Short sharp words.',
  'bakery':      'Artisan, morning. Words like Fresh, Baked, Golden, Daily.',
  'restaurant':  'Direct, welcoming. Always use the actual business name prominently.',
  // Non-food
  'auto':        'Clean, reliable, professional. Words like Spotless, Gleam, Detail, Precision, Shine.',
  'dental':      'Clinical confidence, warm reassurance. Words like Smile, Care, Gentle, Bright, Healthy.',
  'clinic':      'Trustworthy, calm, expert. Words like Care, Heal, Expert, Gentle, Relief.',
  'legal':       'Authoritative, precise, reassuring. Words like Protect, Expert, Trusted, Clear, Results.',
  'wellness':    'Calm, restorative, expert. Words like Restore, Renew, Balance, Glow, Peace.',
  'fitness':     'Energetic, motivating, results-focused. Words like Strong, Lift, Push, Results, Transform.',
  'guesthouse':  'Welcoming, comfortable, homely. Words like Stay, Rest, Home, Welcome, Comfort.',
  'tour':        'Adventurous, exciting, expert local guide. Words like Explore, Discover, Wild, Journey.',
  'education':   'Inspiring, expert, results-driven. Words like Learn, Excel, Expert, Results, Future.',
  'rental':      'Convenient, reliable, flexible. Words like Drive, Freedom, Ready, Reliable, Easy.',
  'trade':       'Reliable, expert, dependable. Words like Power, Install, Expert, Certified, Done Right.',
};

// ── PASS 1: Planner ───────────────────────────────────────────────────────

async function planLayout(lead, auditData, profile, vibe, referenceContext = null) {
  const location    = extractLocation(lead.address);
  const nonFood     = isNonFood(profile.type);
  const personality = TYPE_PERSONALITY[profile.type] || 'Direct and professional.';

  let auditContext = 'No website — starting from zero.';
  if (auditData) {
    const issues = [];
    if (auditData.performance_score < 50)      issues.push(`critically slow (${auditData.performance_score}/100 perf)`);
    else if (auditData.performance_score < 70)  issues.push(`slow loading (${auditData.performance_score}/100 perf)`);
    if (!auditData.mobile_friendly)             issues.push('not mobile-friendly');
    if (auditData.has_console_errors)           issues.push('JavaScript errors');
    if (auditData.seo_score < 60)               issues.push(`weak SEO (${auditData.seo_score}/100)`);
    auditContext = issues.length > 0
      ? `Current site problems: ${issues.join(', ')}`
      : 'Current site is decent but could be better.';
  }

  // Reference intelligence block — injected when available
  const referenceBlock = referenceContext ? `
REAL INDUSTRY REFERENCES (scraped from actual ${profile.type} websites in ${referenceContext.city}):
- Dominant color mood: ${referenceContext.signals.color_mood}
- Typography style: ${referenceContext.signals.typography}
- Common layout sections found: ${(referenceContext.signals.layout_order || []).join(', ')}
- Tone observed: ${referenceContext.signals.tone}
- Trust signals used by competitors: ${(referenceContext.signals.trust_signals || []).join(', ')}

Use these patterns to inform your layout choices. If competitors use a gallery heavily, include it.
If they all start with a strong service grid, prioritise menu placement.` : '';

  const prompt = `You are a senior UI/UX architect. Pick the right component layout for this specific business.

BUSINESS:
- Name: ${lead.name}
- Type: ${profile.type} (${nonFood ? 'NON-FOOD SERVICE BUSINESS' : 'FOOD/HOSPITALITY'})
- Audience: ${profile.audience}
- Pricing: ${profile.pricing}
- Context: ${profile.context}
- Location: ${location}
- Personality: ${personality}
- ${auditContext}

${referenceBlock}

AVAILABLE COMPONENTS:
Hero options:
- hero-split: image right, text left — premium, editorial feel. Best for professional services, fine dining, lounges.
- hero-centered-bold: full bleed image, centered bold headline — energetic. Best for fitness, auto, trade, fast food.
- hero-minimal: lightweight split, no animation — performance-first. Best when site is critically slow or minimal needed.

Menu/Services options (the "menu" component is used for BOTH food menus AND service lists):
- menu-grid-cards: visual card grid — best for services with images, casual businesses.
- menu-list-classic: text list — fast, clean. Best for minimal vibe, legal, clinics.
- menu-asymmetric: one large featured + small grid — editorial, premium. Best for fine dining, wellness.

About options:
- about-story: image + full narrative + features — warm, premium. Best for established brands.
- about-minimal: short text + 4 feature icons — fast, clean. Best for modern/minimal or simple messaging.

Gallery options:
- gallery-mosaic: uneven 3-column grid — visual depth. Best for premium, editorial.
- gallery-strip: horizontal film strip — minimal, modern. Best for street, modern.

SEQUENCE TEMPLATES:
- Conversion-led (auto, trade, rental, fitness): ["hero", "stats", "menu", "contact-inline"]
- Trust-led (dental, clinic, legal, education): ["hero", "stats", "about", "menu"]
- Story-led (guesthouse, wellness, tour, fine dining): ["hero", "about", "gallery", "menu"]
- Default: ["hero", "stats", "menu", "about", "gallery"]

RULES:
- Performance rule: if site is critically slow → hero-minimal + menu-list-classic
- Non-food + professional audience → hero-split
- Non-food + action/trade → hero-centered-bold
- sequence must only include: hero, stats, about, menu, gallery (any order, all required)

Return ONLY valid JSON:
{
  "hero": "hero-split|hero-centered-bold|hero-minimal",
  "menu": "menu-grid-cards|menu-list-classic|menu-asymmetric",
  "about": "about-story|about-minimal",
  "gallery": "gallery-mosaic|gallery-strip",
  "stats": "stats-bar",
  "sequence": ["hero", "stats", "menu", "about", "gallery"],
  "hero_direction": "row|row-reverse",
  "reasoning": "one sentence explaining the choices"
}`;

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method:  'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${config.openaiApiKey}` },
    body:    JSON.stringify({
      model:                'gpt-4o',
      max_completion_tokens: 300,
      temperature:           0.8,
      messages:             [{ role: 'user', content: prompt }],
      response_format:      { type: 'json_object' },
    }),
  });

  if (!response.ok) {
    const errBody = await response.text();
    throw new Error(`Planner API error: ${response.status} — ${errBody.slice(0, 500)}`);
  }

  const data = await response.json();
  const raw  = data.choices?.[0]?.message?.content;
  if (!raw) throw new Error(`Planner returned empty response. Finish reason: ${data.choices?.[0]?.finish_reason}`);

  const plan = JSON.parse(raw);
  console.log(`[demo] Layout plan: ${plan.hero} + ${plan.menu} + ${plan.about} + ${plan.gallery}`);
  console.log(`[demo] Reasoning: ${plan.reasoning}`);
  return plan;
}

// ── PASS 2: Content writer ────────────────────────────────────────────────

async function generateContent(lead, auditData, vibe, profile, plan, track = 'A', referenceContext = null) {
  const location     = extractLocation(lead.address);
  const designSystem = loadDesignSystem(profile.type);
  const nonFood      = isNonFood(profile.type);
  const personality  = TYPE_PERSONALITY[profile.type] || 'Direct and professional.';

  let problems = [];

  if (track === 'B') {
    problems.push('no website at all — this demo is their first web presence');
    if (lead.google_rating) problems.push(`established business with ${lead.google_rating}★ Google rating but zero online presence`);
  } else if (!auditData) {
    problems.push('no website at all — starting from zero');
  } else {
    if (auditData.performance_score < 50)      problems.push(`critically slow site (${auditData.performance_score}/100)`);
    else if (auditData.performance_score < 70)  problems.push(`slow load times (${auditData.performance_score}/100)`);
    if (!auditData.mobile_friendly)             problems.push('not mobile-friendly');
    if (auditData.has_console_errors)           problems.push('JavaScript errors on site');
    if (auditData.seo_score < 60)               problems.push(`poor SEO (${auditData.seo_score}/100)`);
    if (problems.length === 0)                  problems.push('outdated design');
  }

  // Reference intelligence block — informs copy tone and CTA style
  const contentReferenceBlock = referenceContext ? `
REAL INDUSTRY REFERENCE INTELLIGENCE (${profile.type} businesses in ${referenceContext.city}):
- Color mood of competitors: ${referenceContext.signals.color_mood}
- Tone observed on real sites: ${referenceContext.signals.tone}
- CTAs competitors use: ${(referenceContext.signals.cta_patterns || []).join(', ')}
- Trust signals competitors display: ${(referenceContext.signals.trust_signals || []).join(', ')}
- Layout pattern competitors follow: ${(referenceContext.signals.layout_order || []).join(' → ')}

Match the tone and CTA style of this market. Use the trust signals that resonate with
this specific audience in ${referenceContext.city}. Do not use generic global copy.` : '';

  // Service/item section — food uses dishes, non-food uses services
  const itemSection = nonFood ? `
  "dish1_name": "Primary service name (e.g. Full Detail, Dental Cleaning, Legal Consultation)",
  "dish1_tag": "Most Popular",
  "dish1_desc": "max 12 words describing this service",
  "dish1_price": "realistic price or 'Get Quote' or 'From $X'",
  "dish2_name": "Second service name",
  "dish2_tag": "Recommended",
  "dish2_desc": "max 12 words",
  "dish2_price": "price or range",
  "dish3_name": "Third service name",
  "dish3_tag": "Available",
  "dish3_desc": "max 12 words",
  "dish3_price": "price or range",
  "dish4_name": "Fourth service name",
  "dish4_tag": "New",
  "dish4_desc": "max 12 words",
  "dish4_price": "price or range",
  "dish5_name": "Fifth service name",
  "dish5_tag": "Popular",
  "dish5_desc": "max 12 words",
  "dish5_price": "price or range"` : `
  "dish1_name": "real signature dish for ${profile.type}",
  "dish1_tag": "Signature",
  "dish1_desc": "max 12 words",
  "dish1_price": "realistic price for ${profile.pricing} pricing",
  "dish2_name": "real dish", "dish2_tag": "Chef's Pick", "dish2_desc": "max 12 words", "dish2_price": "price",
  "dish3_name": "real dish", "dish3_tag": "Fan Favourite", "dish3_desc": "max 12 words", "dish3_price": "price",
  "dish4_name": "real dish", "dish4_tag": "New", "dish4_desc": "max 12 words", "dish4_price": "price",
  "dish5_name": "real dish", "dish5_tag": "Popular", "dish5_desc": "max 12 words", "dish5_price": "price"`;

  // Stat labels — context-aware per business type
  const statHints = {
    auto:       { s1: 'Cars Detailed',    s3: 'Services Offered',  s4: 'Happy Clients' },
    dental:     { s1: 'Years Practice',   s3: 'Treatments',        s4: 'Patients Served' },
    clinic:     { s1: 'Years Practice',   s3: 'Specialties',       s4: 'Patients Served' },
    legal:      { s1: 'Years Practice',   s3: 'Practice Areas',    s4: 'Cases Won' },
    wellness:   { s1: 'Years Open',       s3: 'Treatments',        s4: 'Clients Served' },
    fitness:    { s1: 'Years Open',       s3: 'Classes/Week',      s4: 'Members' },
    guesthouse: { s1: 'Years Open',       s3: 'Room Types',        s4: 'Guests Hosted' },
    tour:       { s1: 'Years Running',    s3: 'Tour Packages',     s4: 'Guests Guided' },
    education:  { s1: 'Years Teaching',   s3: 'Subjects',          s4: 'Students Passed' },
    rental:     { s1: 'Years Operating',  s3: 'Vehicle Types',     s4: 'Rentals Completed' },
    trade:      { s1: 'Years Experience', s3: 'Services',          s4: 'Projects Completed' },
  }[profile.type] || { s1: `Years in ${location}`, s3: 'Services', s4: 'Clients' };

  const prompt = `You are a brand copywriter. Every demo must feel UNIQUE to this specific business — never generic.

DESIGN SYSTEM:
${designSystem}

BUSINESS IDENTITY:
- Name: ${lead.name}
- Type: ${profile.type} (${nonFood ? 'NON-FOOD SERVICE BUSINESS — do NOT write food/menu content' : 'FOOD/HOSPITALITY'})
- Audience: ${profile.audience} | Pricing: ${profile.pricing} | Style: ${profile.style}
- Location: ${location} | Context: ${profile.context}
- Google Rating: ${lead.google_rating ? lead.google_rating + '★' : 'not available'}
- Problems being solved: ${problems.join(', ')}
- Visual style: ${vibe.label}
- Layout: ${plan.hero} + ${plan.menu} + ${plan.about} + ${plan.gallery}

${contentReferenceBlock}

PERSONALITY FOR THIS TYPE (${profile.type}):
${personality}

ABSOLUTE RULES:
1. hero_headline_line1 MUST be exactly "${lead.name}" — the real name, nothing else
2. hero_headline_line2 is 2-3 punchy words — a complete phrase, never a fragment
3. BANNED WORDS: Refined, Elegant, Sophisticated, Premium, Exquisite, Culinary Journey
4. ${nonFood ? `This is a ${profile.type} business — write services, NOT food dishes. dish1_name through dish5_name are SERVICE NAMES.` : `Dishes MUST match ${profile.type} cuisine type`}
5. stat2_number must be: ${lead.google_rating ? lead.google_rating + '★' : '4.5★'}
6. established: return null if uncertain — never invent a year
7. Mention ${location} at least twice in about sections
8. Every field must be specific to ${lead.name} — no generic filler copy
9. reviews must mention ${lead.name} by name and feel authentic to a real customer
10. is_nigerian_cuisine must be "false" for all non-food businesses

Return ONLY valid JSON:
{
  "tagline": "under 6 words — specific to ${lead.name}",
  "meta_description": "under 155 chars with ${lead.name} and ${location}",
  "location": "${location}",
  "established": null,
  "hero_headline_line1": "${lead.name}",
  "hero_headline_line2": "2-3 word punchy descriptor",
  "hero_subtext": "one sentence max 20 words — specific to this business",
  "stat1_number": "realistic number e.g. 8+",
  "stat1_label": "${statHints.s1}",
  "stat2_number": "${lead.google_rating ? lead.google_rating + '★' : '4.5★'}",
  "stat2_label": "Google Rating",
  "stat3_number": "realistic number",
  "stat3_label": "${statHints.s3}",
  "stat4_number": "realistic number",
  "stat4_label": "${statHints.s4}",
  "about_headline": "5-7 words mentioning ${lead.name} or ${location}",
  "about_paragraph_1": "2-3 sentences: origin story mentioning ${location}",
  "about_paragraph_2": "2-3 sentences: ${nonFood ? 'service philosophy and what makes this business different' : 'food philosophy for ' + profile.type}",
  "feature1_title": "specific feature of ${lead.name}",
  "feature1_desc": "one specific line",
  "feature2_title": "specific feature",
  "feature2_desc": "one specific line",
  "feature3_title": "specific feature",
  "feature3_desc": "one specific line",
  "feature4_title": "specific feature",
  "feature4_desc": "one specific line",
  "menu_headline": "${nonFood ? '4-6 words for services section e.g. What We Offer' : '4-6 words for food menu'}",
  "menu_subtext": "one sentence max 18 words",
  ${itemSection},
  "gallery_headline": "4-6 words",
  "testimonials_subtext": "one sentence max 15 words",
  "review1_text": "2-3 sentences mentioning ${lead.name} by name",
  "review1_name": "realistic full name for ${location}",
  "review1_meta": "${location} · Google Review",
  "review2_text": "2-3 sentences about experience or service quality",
  "review2_name": "realistic full name",
  "review2_meta": "${location} · Google Review",
  "review3_text": "2-3 sentences personal recommendation",
  "review3_name": "realistic full name",
  "review3_meta": "${location} · Google Review",
  "hours": "realistic operating hours for ${profile.type}",
  "is_nigerian_cuisine": "${['buka', 'grill', 'restaurant', 'seafood'].includes(profile.type) ? 'true' : 'false'}"
}`;

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method:  'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${config.openaiApiKey}` },
    body:    JSON.stringify({
      model:                'gpt-4o',
      max_completion_tokens: 4000,
      temperature:           0.75,
      messages:             [{ role: 'user', content: prompt }],
      response_format:      { type: 'json_object' },
    }),
  });

  if (!response.ok) {
    const errBody = await response.text();
    throw new Error(`Content API error: ${response.status} — ${errBody.slice(0, 300)}`);
  }

  const data = await response.json();
  const raw  = data.choices?.[0]?.message?.content;
  if (!raw) throw new Error(`Content pass returned empty response. Finish reason: ${data.choices?.[0]?.finish_reason}`);

  let content;
  try {
    content = JSON.parse(raw);
  } catch (e) {
    throw new Error(`Content pass returned invalid JSON. Raw: ${String(raw).slice(0, 200)}`);
  }

  if (!content || typeof content !== 'object') {
    throw new Error(`Content pass returned null or non-object for "${lead.name}"`);
  }

  // Post-process: inject year only if AI returned a real one
  if (content.established && content.established !== 'null' && content.about_paragraph_1) {
    const year = content.established;
    if (!content.about_paragraph_1.includes(year)) {
      content.about_paragraph_1 += ` Since ${year}, we have been a trusted name in ${content.location}.`;
    }
  }

  return content;
}

// ── Page assembler ────────────────────────────────────────────────────────

// ── Context-aware copy map ────────────────────────────────────────────────
// Every hardcoded restaurant string gets a type-specific replacement.

const COPY_MAP = {
  // nav
  NAV_LINK1: {
    food:    'Our Story',
    auto:    'About Us',    dental:    'About Us',
    clinic:  'About Us',   legal:     'About Us',
    wellness:'About Us',   fitness:   'About Us',
    guesthouse:'About Us', tour:      'About Us',
    education:'About Us',  rental:    'About Us',
    trade:   'About Us',
  },
  NAV_LINK2: {
    food:    'Menu',
    auto:    'Services',   dental:    'Treatments',
    clinic:  'Services',   legal:     'Practice Areas',
    wellness:'Treatments', fitness:   'Classes',
    guesthouse:'Rooms',    tour:      'Packages',
    education:'Courses',   rental:    'Fleet',
    trade:   'Services',
  },
  NAV_LINK3: {
    food:    'Gallery',
    _default:'Gallery',
  },
  NAV_CTA: {
    food:      'Reserve',
    auto:      'Book Now',     dental:    'Book Appointment',
    clinic:    'Book Now',     legal:     'Get Consultation',
    wellness:  'Book Session', fitness:   'Join Now',
    guesthouse:'Book Stay',    tour:      'Book Tour',
    education: 'Enrol Now',    rental:    'Book Now',
    trade:     'Get Quote',
  },
  // hero CTAs
  HERO_CTA1: {
    food:      'View Menu',
    auto:      'Our Services',  dental:    'Our Treatments',
    clinic:    'Our Services',  legal:     'Our Practice',
    wellness:  'Our Treatments',fitness:   'Our Classes',
    guesthouse:'View Rooms',    tour:      'View Packages',
    education: 'Our Courses',   rental:    'View Fleet',
    trade:     'Our Services',
  },
  HERO_CTA2: {
    food:      'Book a Table',
    auto:      'Get a Quote',   dental:    'Book Appointment',
    clinic:    'Book Now',      legal:     'Free Consultation',
    wellness:  'Book Session',  fitness:   'Start Today',
    guesthouse:'Reserve Room',  tour:      'Book Your Tour',
    education: 'Enrol Now',     rental:    'Reserve Now',
    trade:     'Get Free Quote',
  },
  // eyebrows
  ABOUT_EYEBROW: {
    food:      'Our Story',
    _default:  'About Us',
  },
  MENU_EYEBROW: {
    food:      'What We Serve',
    auto:      'What We Offer',   dental:    'Our Treatments',
    clinic:    'Our Services',    legal:     'Practice Areas',
    wellness:  'Our Treatments',  fitness:   'Our Classes',
    guesthouse:'Our Rooms',       tour:      'Our Packages',
    education: 'Our Courses',     rental:    'Our Fleet',
    trade:     'Our Services',
  },
  GALLERY_EYEBROW: {
    food:      'The Experience',
    auto:      'Our Work',        dental:    'Our Clinic',
    clinic:    'Our Facility',    legal:     'Our Office',
    wellness:  'Our Space',       fitness:   'Our Gym',
    guesthouse:'The Property',    tour:      'The Experience',
    education: 'Our Centre',      rental:    'Our Fleet',
    trade:     'Our Work',
  },
  REVIEWS_EYEBROW: {
    food:      'Guest Reviews',
    auto:      'Client Reviews',  dental:    'Patient Reviews',
    clinic:    'Patient Reviews', legal:     'Client Reviews',
    wellness:  'Client Reviews',  fitness:   'Member Reviews',
    guesthouse:'Guest Reviews',   tour:      'Traveller Reviews',
    education: 'Student Reviews', rental:    'Customer Reviews',
    trade:     'Client Reviews',
  },
  REVIEWS_HEADLINE: {
    food:      'What Our Guests Say',
    auto:      'What Our Clients Say',
    dental:    'What Our Patients Say',
    clinic:    'What Our Patients Say',
    legal:     'What Our Clients Say',
    wellness:  'What Our Clients Say',
    fitness:   'What Our Members Say',
    guesthouse:'What Our Guests Say',
    tour:      'What Travellers Say',
    education: 'What Our Students Say',
    rental:    'What Customers Say',
    trade:     'What Clients Say',
  },
  CONTACT_EYEBROW: {
    food:      'Find Us',
    _default:  'Get In Touch',
  },
  CONTACT_HEADLINE: {
    food:      'Visit Us',
    auto:      'Contact Us',       dental:    'Book an Appointment',
    clinic:    'Book a Visit',     legal:     'Schedule a Consultation',
    wellness:  'Book a Session',   fitness:   'Get Started',
    guesthouse:'Make a Booking',   tour:      'Plan Your Trip',
    education: 'Enrol Today',      rental:    'Make a Booking',
    trade:     'Request a Quote',
  },
  FORM_EYEBROW: {
    food:      'Make a Reservation',
    auto:      'Book a Service',     dental:    'Book Appointment',
    clinic:    'Request Appointment',legal:     'Request Consultation',
    wellness:  'Book a Treatment',   fitness:   'Get Started',
    guesthouse:'Reserve Your Room',  tour:      'Book Your Tour',
    education: 'Enquire Now',        rental:    'Reserve a Vehicle',
    trade:     'Request a Quote',
  },
  FORM_FIELD_LABEL: {
    food:      'Date',
    auto:      'Preferred Date',    dental:    'Preferred Date',
    clinic:    'Preferred Date',    legal:     'Preferred Date',
    wellness:  'Preferred Date',    fitness:   'Preferred Start Date',
    guesthouse:'Check-in Date',     tour:      'Tour Date',
    education: 'Start Date',        rental:    'Pick-up Date',
    trade:     'Preferred Date',
  },
  FORM_FIELD_PLACEHOLDER: {
    food:      'Select date',
    _default:  'Select a date',
  },
  FORM_MESSAGE_PLACEHOLDER: {
    food:      'Dietary requirements, occasions, etc.',
    auto:      'Vehicle type, services needed, etc.',
    dental:    'Describe your dental concern or query.',
    clinic:    'Describe your symptoms or query.',
    legal:     'Briefly describe your legal matter.',
    wellness:  'Any preferences or health conditions to note.',
    fitness:   'Your fitness goals or any questions.',
    guesthouse:'Special requests, room preferences, etc.',
    tour:      'Group size, interests, special requirements.',
    education: 'Subjects of interest or current level.',
    rental:    'Vehicle preference, driver details, etc.',
    trade:     'Describe the job or project.',
  },
  FORM_SUBMIT_LABEL: {
    food:      'Reserve My Table',
    auto:      'Book My Service',    dental:    'Request Appointment',
    clinic:    'Request Appointment',legal:     'Request Consultation',
    wellness:  'Book My Session',    fitness:   'Get Started',
    guesthouse:'Reserve Now',        tour:      'Book Now',
    education: 'Enquire Now',        rental:    'Reserve Now',
    trade:     'Request Quote',
  },
  PHONE_PLACEHOLDER: {
    food:      '+234 800 000 0000',
    _default:  'Your phone number',
  },
  HERO_EYEBROW_SUFFIX: {
    food:      `Est. {{ESTABLISHED}}`,
    auto:      'Auto Detailing',     dental:    'Dental Care',
    clinic:    'Healthcare',         legal:     'Legal Services',
    wellness:  'Wellness & Beauty',  fitness:   'Fitness & Health',
    guesthouse:'Accommodation',      tour:      'Tours & Travel',
    education: 'Education',          rental:    'Car Rental',
    trade:     'Professional Services',
  },
};

function getCopy(key, type) {
  const map = COPY_MAP[key];
  if (!map) return key;
  // Food types all map to the 'food' key
  const foodTypes = new Set(['restaurant','grill','fine-dining','cafe','buka','lounge','bakery','seafood','fast-food']);
  const lookupKey = foodTypes.has(type) ? 'food' : type;
  return map[lookupKey] || map['_default'] || map['food'] || key;
}

function assemblePage(plan, content, images, vibe, lead, profile = {}) {
  const type     = profile.type || 'restaurant';
  const baseCss  = fs.readFileSync(path.join(__dirname, 'base.css'), 'utf8');
  const pageHead = fs.readFileSync(path.join(__dirname, 'components', 'page-head.html'), 'utf8');
  const pageFoot = fs.readFileSync(path.join(__dirname, 'components', 'page-foot.html'), 'utf8');

  const componentMap = {
    hero:    loadComponent('hero',    plan.hero    || 'hero-centered-bold'),
    menu:    loadComponent('menu',    plan.menu    || 'menu-grid-cards'),
    about:   loadComponent('about',   plan.about   || 'about-story'),
    gallery: loadComponent('gallery', plan.gallery || 'gallery-mosaic'),
    stats:   loadComponent('stats',   'stats-bar'),
  };

  const sequence = Array.isArray(plan.sequence) && plan.sequence.length > 0
    ? plan.sequence
    : ['hero', 'stats', 'menu', 'about', 'gallery'];

  const bodyHtml = sequence.map(type => componentMap[type] || '').join('\n');
  let html = pageHead + bodyHtml + pageFoot;

  const vars = {
    // ── Identity ────────────────────────────────────────────────────────
    BUSINESS_NAME:        lead.name,
    RESTAURANT_NAME:      lead.name,   // keep for any legacy template refs
    TAGLINE:              content.tagline,
    META_DESCRIPTION:     content.meta_description,

    // ── Styles ──────────────────────────────────────────────────────────
    FONT_URL:             vibe.font_url,
    BASE_CSS:             baseCss,
    VIBE_CSS:             vibe.css + `\n:root { --hero-direction: ${plan.hero_direction || vibe.hero_direction || 'row'}; }`,
    VIBE_LABEL:           vibe.label,

    // ── Nav — context-aware ─────────────────────────────────────────────
    NAV_LINK1:            getCopy('NAV_LINK1', type),
    NAV_LINK2:            getCopy('NAV_LINK2', type),
    NAV_LINK3:            getCopy('NAV_LINK3', type),
    NAV_CTA:              getCopy('NAV_CTA',   type),

    // ── Hero ─────────────────────────────────────────────────────────────
    LOCATION:             content.location,
    ESTABLISHED:          content.established || '',
    HERO_EYEBROW_SUFFIX:  getCopy('HERO_EYEBROW_SUFFIX', type).replace('{{ESTABLISHED}}', content.established || ''),
    HERO_IMAGE:           images.hero,
    HERO_HEADLINE_LINE1:  content.hero_headline_line1,
    HERO_HEADLINE_LINE2:  content.hero_headline_line2,
    HERO_SUBTEXT:         content.hero_subtext,
    HERO_CTA1:            getCopy('HERO_CTA1', type),
    HERO_CTA2:            getCopy('HERO_CTA2', type),

    // ── Stats ─────────────────────────────────────────────────────────────
    STAT1_NUMBER:         content.stat1_number,
    STAT1_LABEL:          content.stat1_label,
    STAT2_NUMBER:         content.stat2_number,
    STAT2_LABEL:          content.stat2_label,
    STAT3_NUMBER:         content.stat3_number,
    STAT3_LABEL:          content.stat3_label,
    STAT4_NUMBER:         content.stat4_number,
    STAT4_LABEL:          content.stat4_label,

    // ── About ─────────────────────────────────────────────────────────────
    ABOUT_IMAGE:          images.about,
    ABOUT_EYEBROW:        getCopy('ABOUT_EYEBROW', type),
    ABOUT_HEADLINE:       content.about_headline,
    ABOUT_PARAGRAPH_1:    content.about_paragraph_1,
    ABOUT_PARAGRAPH_2:    content.about_paragraph_2,
    FEATURE1_TITLE:       content.feature1_title,
    FEATURE1_DESC:        content.feature1_desc,
    FEATURE2_TITLE:       content.feature2_title,
    FEATURE2_DESC:        content.feature2_desc,
    FEATURE3_TITLE:       content.feature3_title,
    FEATURE3_DESC:        content.feature3_desc,
    FEATURE4_TITLE:       content.feature4_title,
    FEATURE4_DESC:        content.feature4_desc,

    // ── Services / Menu ───────────────────────────────────────────────────
    MENU_EYEBROW:         getCopy('MENU_EYEBROW', type),
    MENU_HEADLINE:        content.menu_headline,
    MENU_SUBTEXT:         content.menu_subtext,
    DISH1_IMAGE:          images.dish1,
    DISH1_NAME:           content.dish1_name,
    DISH1_TAG:            content.dish1_tag,
    DISH1_DESC:           content.dish1_desc,
    DISH1_PRICE:          content.dish1_price,
    DISH2_IMAGE:          images.dish2,
    DISH2_NAME:           content.dish2_name,
    DISH2_TAG:            content.dish2_tag,
    DISH2_DESC:           content.dish2_desc,
    DISH2_PRICE:          content.dish2_price,
    DISH3_IMAGE:          images.dish3,
    DISH3_NAME:           content.dish3_name,
    DISH3_TAG:            content.dish3_tag,
    DISH3_DESC:           content.dish3_desc,
    DISH3_PRICE:          content.dish3_price,
    DISH4_IMAGE:          images.dish4,
    DISH4_NAME:           content.dish4_name,
    DISH4_TAG:            content.dish4_tag,
    DISH4_DESC:           content.dish4_desc,
    DISH4_PRICE:          content.dish4_price,
    DISH5_IMAGE:          images.dish5,
    DISH5_NAME:           content.dish5_name,
    DISH5_TAG:            content.dish5_tag,
    DISH5_DESC:           content.dish5_desc,
    DISH5_PRICE:          content.dish5_price,

    // ── Gallery ───────────────────────────────────────────────────────────
    GALLERY_EYEBROW:      getCopy('GALLERY_EYEBROW', type),
    GALLERY_HEADLINE:     content.gallery_headline,
    GALLERY_IMAGE1:       images.gallery1,
    GALLERY_IMAGE2:       images.gallery2,
    GALLERY_IMAGE3:       images.gallery3,

    // ── Reviews ───────────────────────────────────────────────────────────
    REVIEWS_EYEBROW:      getCopy('REVIEWS_EYEBROW',   type),
    REVIEWS_HEADLINE:     getCopy('REVIEWS_HEADLINE',  type),
    TESTIMONIALS_SUBTEXT: content.testimonials_subtext,
    REVIEW1_TEXT:         content.review1_text,
    REVIEW1_NAME:         content.review1_name,
    REVIEW1_META:         content.review1_meta,
    REVIEW1_AVATAR:       images.avatar1,
    REVIEW2_TEXT:         content.review2_text,
    REVIEW2_NAME:         content.review2_name,
    REVIEW2_META:         content.review2_meta,
    REVIEW2_AVATAR:       images.avatar2,
    REVIEW3_TEXT:         content.review3_text,
    REVIEW3_NAME:         content.review3_name,
    REVIEW3_META:         content.review3_meta,
    REVIEW3_AVATAR:       images.avatar3,

    // ── Contact ───────────────────────────────────────────────────────────
    CONTACT_EYEBROW:          getCopy('CONTACT_EYEBROW',          type),
    CONTACT_HEADLINE:         getCopy('CONTACT_HEADLINE',         type),
    FORM_EYEBROW:             getCopy('FORM_EYEBROW',             type),
    FORM_FIELD_LABEL:         getCopy('FORM_FIELD_LABEL',         type),
    FORM_FIELD_PLACEHOLDER:   getCopy('FORM_FIELD_PLACEHOLDER',   type),
    FORM_MESSAGE_PLACEHOLDER: getCopy('FORM_MESSAGE_PLACEHOLDER', type),
    FORM_SUBMIT_LABEL:        getCopy('FORM_SUBMIT_LABEL',        type),
    PHONE_PLACEHOLDER:        getCopy('PHONE_PLACEHOLDER',        type),
    ADDRESS:                  lead.address || 'Contact us for our location',
    PHONE:                    lead.phone   || 'Contact us to get started',
    HOURS:                    content.hours,
    YEAR:                     new Date().getFullYear(),
  };

  for (const [key, val] of Object.entries(vars)) {
    html = html.replaceAll(`{{${key}}}`, String(val ?? ''));
  }

  return html;
}

// ── Main build function ───────────────────────────────────────────────────

async function buildDemo(lead, auditData = null, enrichment = null) {
  console.log(`\n[demo] ── ${lead.name} ──`);

  if (!config.openaiApiKey || config.openaiApiKey === 'your_key_here') {
    throw new Error('OPENAI_API_KEY is not set in .env');
  }

  const track = detectTrack(lead);

  // 1. Classify
  const profile = await classifyBusiness(lead);
  printClassification(profile);

  // Persist profile
  try {
    upsertProfile.run({
      lead_id:            lead.id,
      type:               profile.type,
      audience:           profile.audience,
      pricing:            profile.pricing,
      style:              profile.style,
      context:            profile.context,
      confidence_overall: profile.confidence.overall,
      confidence_json:    JSON.stringify(profile.confidence),
      insights_json:      JSON.stringify(profile.insights),
      flags_json:         JSON.stringify(profile.flags),
    });
  } catch (e) {
    console.log(`[demo] Warning: profile save failed — ${e.message}`);
  }

  // 2. Extract city and country for reference scraping
  const city    = extractCity(lead.address);
  const country = extractCountry(lead.address);

  // 3. Find industry references (cached by type + city, 30-day TTL)
  console.log(`[demo] Finding industry references for ${profile.type} in ${city}...`);
  const referenceContext = await findIndustryReferences(profile.type, city, country);

  // 4. Generate dynamic design tokens from references
  //    Returns null if references unavailable — falls back to static vibes
  let vibe = null;

  if (referenceContext) {
    vibe = await generateDesignTokens(referenceContext, profile);
  }

  // 5. Static vibe fallback
  if (!vibe) {
    console.log(`[demo] Using static vibe fallback`);
    vibe = pickVibeWithAudit(profile, auditData);

    // Non-food override: editorial looks too restaurant-like for services
    if (isNonFood(profile.type) && vibe.label === 'editorial') {
      vibe = VIBES.minimal;
    }
  }

  console.log(`[demo] Type: ${profile.type} | Non-food: ${isNonFood(profile.type)}`);
  console.log(`[demo] Vibe: ${vibe.label}`);
  console.log(`[demo] Track: ${track === 'B' ? 'B — no website (build from scratch pitch)' : 'A — has website (improvement pitch)'}`);

  // 6. Pass 1 — layout planner (referenceContext informs layout decisions)
  console.log(`[demo] Pass 1: planning layout...`);
  const plan = await planLayout(lead, auditData, profile, vibe, referenceContext);

  // 7. Pass 2 — content writer (referenceContext informs tone and CTAs)
  console.log(`[demo] Pass 2: generating content...`);
  const content = await generateContent(lead, auditData, vibe, profile, plan, track, referenceContext);

  // 8. Images
  const unsplashImages = getUnsplashImages(profile.type);
  let images = unsplashImages;

  try {
    const storedImages  = getLeadImages.get(lead.id);
    const rawImages     = JSON.parse(storedImages?.images || '[]');
    const ogImage       = storedImages?.og_image || null;
    const enrichOgImage = enrichment?.metadata?.['og:image'] || enrichment?.metadata?.ogImage || null;
    const finalOgImage  = ogImage || enrichOgImage || null;

    if (rawImages.length > 0 || finalOgImage) {
      console.log(`[demo] Classifying real business images...`);
      const classified = await classifyBusinessImages(rawImages, finalOgImage, lead.name, profile.type);
      images = mergeImages(classified, unsplashImages);
      console.log(`[demo] Using ${classified.all.length} real images + Unsplash fallback`);
    } else {
      console.log(`[demo] No real images — using Unsplash library for type: ${profile.type}`);
    }
  } catch (err) {
    console.log(`[demo] Image classification failed: ${err.message} — using Unsplash`);
  }

  // 9. Generate the page — full GPT-written page first, template as fallback
  let html;
  let generationMode;

  const fullPageResult = await generateFullPageWithRetry(
    lead, content, images, vibe, profile, referenceContext, 2
  );

  if (fullPageResult.valid) {
    html = fullPageResult.html;
    generationMode = 'full-generation';
  } else {
    console.log(`[demo] Full generation failed validation — using template fallback`);
    if (fullPageResult.errors.length > 0) {
      console.log(`[demo]   Reasons: ${fullPageResult.errors.join('; ')}`);
    }
    html = assemblePage(plan, content, images, vibe, lead, profile);
    generationMode = 'template-fallback';
  }

  // 10. Save
  const slug = lead.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  const demoDir    = path.join(process.cwd(), 'demos', slug);
  fs.mkdirSync(demoDir, { recursive: true });

  const outputPath = path.join(demoDir, 'index.html');
  fs.writeFileSync(outputPath, html);

  // Log generation outcome and token metadata
  console.log(`[demo] ✓ demos/${slug}/index.html (${generationMode})`);
  if (vibe._meta) {
    console.log(`[demo]   Palette:  ${vibe._meta.palette}`);
    console.log(`[demo]   Fonts:    ${vibe._meta.display_font} + ${vibe._meta.body_font}`);
    console.log(`[demo]   Reason:   ${vibe._meta.reasoning}`);
  }

  console.log(`[demo] Deploy: drag demos/${slug}/ to vercel.com/new\n`);

  return { slug, outputPath, vibe: vibe.label, plan, profile, referenceContext, generationMode };
}

module.exports = { buildDemo };