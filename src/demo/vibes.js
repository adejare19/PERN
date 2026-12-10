'use strict';

const { NON_FOOD_TYPES } = require('../intelligence/types');

// ── Vibes ─────────────────────────────────────────────────────────────────
// Each vibe defines the full token set injected as an inline <style> block.

const VIBES = {

  // ── Editorial ─────────────────────────────────────────────────────────
  // Refined, magazine-feel, luxury. Cormorant + DM Sans.
  // Best for: fine dining, lounges, premium restaurants.
  editorial: {
    label: 'editorial',
    hero_direction: 'row',
    font_url: 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,300;0,400;0,600;1,300;1,400;1,600&family=DM+Sans:wght@300;400;500&display=swap',
    css: `
      :root {
        --color-bg:      #0C0B09;
        --color-surface: #181510;
        --color-border:  rgba(255,255,255,0.07);
        --color-text:    #F6F0E6;
        --color-muted:   #8C7D68;
        --color-accent:  #C9A84C;
        --font-display:  'Cormorant Garamond', Georgia, serif;
        --font-body:     'DM Sans', system-ui, sans-serif;
        --heading-weight: 300;
        --body-weight:    300;
        --line-height-heading: 1.05;
        --line-height-body:    1.7;
        --eyebrow-tracking:    4px;
        --radius-sm:  2px;
        --radius-md:  2px;
        --radius-lg:  4px;
        --section-padding-y: 140px;
        --section-padding-x: 64px;
        --gap-density: 96px;
      }
    `,
  },

  // ── Street ────────────────────────────────────────────────────────────
  // Bold, high-energy, urban. Archivo Black + Inter.
  // Best for: fast food, grills, student-facing, auto, fitness.
  street: {
    label: 'street',
    hero_direction: 'row-reverse',
    font_url: 'https://fonts.googleapis.com/css2?family=Archivo+Black&family=Inter:wght@300;400;500&display=swap',
    css: `
      :root {
        --color-bg:      #0A0A0A;
        --color-surface: #141414;
        --color-border:  rgba(255,255,255,0.1);
        --color-text:    #F2F2F2;
        --color-muted:   #888;
        --color-accent:  #E85D3A;
        --font-display:  'Archivo Black', system-ui, sans-serif;
        --font-body:     'Inter', system-ui, sans-serif;
        --heading-weight: 900;
        --body-weight:    400;
        --line-height-heading: 0.92;
        --line-height-body:    1.6;
        --eyebrow-tracking:    2px;
        --radius-sm:  0px;
        --radius-md:  0px;
        --radius-lg:  0px;
        --section-padding-y: 56px;
        --section-padding-x: 32px;
        --gap-density: 2px;
      }
    `,
  },

  // ── Minimal ───────────────────────────────────────────────────────────
  // Clean, light, whitespace-forward. DM Serif Display + Source Sans.
  // Best for: slow-site leads, cafes, bakeries, clinics, legal, dental.
  minimal: {
    label: 'minimal',
    hero_direction: 'row',
    font_url: 'https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=Source+Sans+3:wght@300;400;600&display=swap',
    css: `
      :root {
        --color-bg:      #FAFAF8;
        --color-surface: #F2F1EE;
        --color-border:  rgba(0,0,0,0.08);
        --color-text:    #1A1A18;
        --color-muted:   #888880;
        --color-accent:  #2D5A3D;
        --font-display:  'DM Serif Display', Georgia, serif;
        --font-body:     'Source Sans 3', system-ui, sans-serif;
        --heading-weight: 400;
        --body-weight:    300;
        --line-height-heading: 1.1;
        --line-height-body:    1.8;
        --eyebrow-tracking:    5px;
        --radius-sm:  0px;
        --radius-md:  2px;
        --radius-lg:  4px;
        --section-padding-y: 120px;
        --section-padding-x: 64px;
        --gap-density: 96px;
      }
      nav { background: linear-gradient(to bottom, rgba(250,250,248,0.9) 0%, transparent 100%); }
      nav.scrolled { background: var(--color-bg); border-bottom: 1px solid var(--color-border); }
      .nav-links a { color: rgba(26,26,24,0.6); }
      .btn-ghost { border-color: rgba(26,26,24,0.25); color: var(--color-text); }
      .btn-ghost:hover { border-color: var(--color-accent); color: var(--color-accent); }
      footer { background: var(--color-surface); }
    `,
  },

  // ── Warm ──────────────────────────────────────────────────────────────
  // Community, family, neighbourhood. Playfair + Source Sans.
  // Best for: bukas, family restaurants, neighbourhood spots, guesthouses.
  warm: {
    label: 'warm',
    hero_direction: 'row',
    font_url: 'https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,700;1,400;1,700&family=Source+Sans+3:wght@300;400;600&display=swap',
    css: `
      :root {
        --color-bg:      #0D1410;
        --color-surface: #141F1A;
        --color-border:  rgba(255,255,255,0.07);
        --color-text:    #EDF5F0;
        --color-muted:   #6B8878;
        --color-accent:  #3D8F6F;
        --font-display:  'Playfair Display', Georgia, serif;
        --font-body:     'Source Sans 3', system-ui, sans-serif;
        --heading-weight: 700;
        --body-weight:    300;
        --line-height-heading: 1.15;
        --line-height-body:    1.75;
        --eyebrow-tracking:    3px;
        --radius-sm:  6px;
        --radius-md:  10px;
        --radius-lg:  16px;
        --section-padding-y: 96px;
        --section-padding-x: 48px;
        --gap-density: 56px;
      }
    `,
  },

  // ── Corporate ─────────────────────────────────────────────────────────
  // Clean, trustworthy, professional. Inter + DM Serif Display.
  // Best for: legal, trade, education, rental — businesses that need
  // to signal credibility and professionalism above all else.
  corporate: {
    label: 'corporate',
    hero_direction: 'row',
    font_url: 'https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=Inter:wght@300;400;500;600&display=swap',
    css: `
      :root {
        --color-bg:      #F8F9FA;
        --color-surface: #FFFFFF;
        --color-border:  rgba(0,0,0,0.1);
        --color-text:    #1A1D23;
        --color-muted:   #6B7280;
        --color-accent:  #1D4ED8;
        --font-display:  'DM Serif Display', Georgia, serif;
        --font-body:     'Inter', system-ui, sans-serif;
        --heading-weight: 400;
        --body-weight:    400;
        --line-height-heading: 1.15;
        --line-height-body:    1.7;
        --eyebrow-tracking:    3px;
        --radius-sm:  4px;
        --radius-md:  8px;
        --radius-lg:  12px;
        --section-padding-y: 100px;
        --section-padding-x: 56px;
        --gap-density: 64px;
      }
      nav { background: rgba(248,249,250,0.95); border-bottom: 1px solid var(--color-border); }
      nav.scrolled { background: var(--color-bg); }
      .nav-links a { color: rgba(26,29,35,0.7); }
      .btn-ghost { border-color: rgba(26,29,35,0.25); color: var(--color-text); }
      .btn-ghost:hover { border-color: var(--color-accent); color: var(--color-accent); }
      footer { background: #1A1D23; }
    `,
  },

  // ── Health ────────────────────────────────────────────────────────────
  // Calm, clean, trustworthy. Designed for medical/wellness businesses.
  // Soft teal accent. Generous whitespace. Light background.
  // Best for: dental, clinic, wellness, spa.
  health: {
    label: 'health',
    hero_direction: 'row',
    font_url: 'https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=DM+Sans:wght@300;400;500&display=swap',
    css: `
      :root {
        --color-bg:      #F0F7F4;
        --color-surface: #FFFFFF;
        --color-border:  rgba(0,0,0,0.07);
        --color-text:    #1A2E28;
        --color-muted:   #5A7A6F;
        --color-accent:  #0B7A5E;
        --font-display:  'DM Serif Display', Georgia, serif;
        --font-body:     'DM Sans', system-ui, sans-serif;
        --heading-weight: 400;
        --body-weight:    300;
        --line-height-heading: 1.15;
        --line-height-body:    1.8;
        --eyebrow-tracking:    4px;
        --radius-sm:  6px;
        --radius-md:  12px;
        --radius-lg:  20px;
        --section-padding-y: 110px;
        --section-padding-x: 56px;
        --gap-density: 72px;
      }
      nav { background: rgba(240,247,244,0.95); border-bottom: 1px solid var(--color-border); }
      nav.scrolled { background: var(--color-bg); }
      .nav-links a { color: rgba(26,46,40,0.65); }
      .btn-ghost { border-color: rgba(11,122,94,0.3); color: var(--color-accent); }
      .btn-ghost:hover { background: var(--color-accent); color: #fff; }
      footer { background: #1A2E28; }
    `,
  },

};

// ── Accent color variants for editorial vibe ──────────────────────────────

const EDITORIAL_ACCENTS = {
  'fine-dining': '#C9A84C',  // gold
  'seafood':     '#5B9BD5',  // blue
  'lounge':      '#C9A84C',  // gold
  'restaurant':  '#A8C5A0',  // sage
  'cafe':        '#C9A84C',  // gold
  'bakery':      '#D4956A',  // terracotta
  'default':     '#C9A84C',
};

function editorialWithAccent(type) {
  const accent = EDITORIAL_ACCENTS[type] || EDITORIAL_ACCENTS.default;
  const vibe   = { ...VIBES.editorial };
  vibe.css     = VIBES.editorial.css.replace('--color-accent:  #C9A84C;', `--color-accent:  ${accent};`);
  return vibe;
}

// ── Non-food vibe picker ──────────────────────────────────────────────────
// Maps each non-food type to the most appropriate visual language.

function pickNonFoodVibe(type, pricing) {
  switch (type) {
    case 'dental':
    case 'clinic':
    case 'wellness':
      return VIBES.health;        // calm, trustworthy, clinical warmth

    case 'legal':
    case 'education':
    case 'rental':
      return VIBES.corporate;     // professional, credibility-first

    case 'trade':
      return VIBES.corporate;     // trade needs trust signals above style

    case 'auto':
    case 'fitness':
      return VIBES.street;        // bold, action-oriented energy

    case 'guesthouse':
      return pricing === 'high' ? editorialWithAccent('restaurant') : VIBES.warm;

    case 'tour':
      return VIBES.warm;          // adventurous warmth

    default:
      return VIBES.minimal;       // safe clean fallback
  }
}

// ── Food vibe picker (original logic) ────────────────────────────────────

function pickFoodVibe(profile) {
  const { style, context, audience, type } = profile;

  switch (type) {
    case 'cafe':
    case 'bakery':
      return VIBES.minimal;

    case 'buka':
      return VIBES.warm;

    case 'fast-food':
      return VIBES.street;

    case 'grill':
      return VIBES.street;

    case 'lounge':
      return editorialWithAccent('lounge');

    case 'seafood':
      return editorialWithAccent('seafood');

    case 'fine-dining':
      return editorialWithAccent('fine-dining');

    case 'restaurant':
      if (style === 'casual' || audience === 'families') return VIBES.warm;
      if (context === 'campus' || audience === 'students') return VIBES.street;
      return editorialWithAccent('restaurant');
  }

  // Style fallback
  if (style === 'premium')     return editorialWithAccent(type);
  if (style === 'casual')      return VIBES.warm;
  if (context === 'campus')    return VIBES.street;
  if (audience === 'families') return VIBES.warm;
  if (style === 'modern')      return editorialWithAccent(type);

  return VIBES.warm;
}

// ── Main vibe picker ──────────────────────────────────────────────────────

function pickVibe(profile) {
  if (NON_FOOD_TYPES.has(profile.type)) {
    return pickNonFoodVibe(profile.type, profile.pricing);
  }
  return pickFoodVibe(profile);
}

// ── Audit-aware override ──────────────────────────────────────────────────
// Critically slow sites get minimal vibe regardless of type (speed as signal).

function pickVibeWithAudit(profile, auditData) {
  const base = pickVibe(profile);

  if (
    auditData &&
    auditData.performance_score !== null &&
    auditData.performance_score < 35 &&
    profile.style !== 'premium'
  ) {
    return VIBES.minimal;
  }

  return base;
}

module.exports = { VIBES, pickVibe, pickVibeWithAudit };