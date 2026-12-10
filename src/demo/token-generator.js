'use strict';

const config = require('../../config');

// ── Approved Google Fonts ─────────────────────────────────────────────────
// GPT picks a CATEGORY, code resolves the actual font name.
// This prevents hallucinated font names from ever reaching the page.

const FONT_LIBRARY = {
  display: {
    bold_condensed: {
      fonts:   ['Barlow Condensed', 'Oswald', 'Bebas Neue', 'Archivo Black'],
      url_map: {
        'Barlow Condensed': 'Barlow+Condensed:wght@400;600;700',
        'Oswald':           'Oswald:wght@400;500;600',
        'Bebas Neue':       'Bebas+Neue',
        'Archivo Black':    'Archivo+Black',
      },
    },
    editorial_serif: {
      fonts:   ['Cormorant Garamond', 'DM Serif Display', 'Playfair Display', 'Lora'],
      url_map: {
        'Cormorant Garamond': 'Cormorant+Garamond:ital,wght@0,300;0,400;0,600;1,300;1,400',
        'DM Serif Display':   'DM+Serif+Display:ital@0;1',
        'Playfair Display':   'Playfair+Display:ital,wght@0,400;0,700;1,400',
        'Lora':               'Lora:ital,wght@0,400;0,600;1,400',
      },
    },
    modern_sans: {
      fonts:   ['Space Grotesk', 'Plus Jakarta Sans', 'Syne', 'Outfit'],
      url_map: {
        'Space Grotesk':    'Space+Grotesk:wght@300;400;500;600;700',
        'Plus Jakarta Sans':'Plus+Jakarta+Sans:wght@300;400;500;600;700',
        'Syne':             'Syne:wght@400;500;600;700;800',
        'Outfit':           'Outfit:wght@300;400;500;600;700',
      },
    },
    trustworthy_serif: {
      fonts:   ['Merriweather', 'Source Serif 4', 'Libre Baskerville'],
      url_map: {
        'Merriweather':      'Merriweather:ital,wght@0,300;0,400;0,700;1,300',
        'Source Serif 4':    'Source+Serif+4:ital,wght@0,300;0,400;0,600;1,300',
        'Libre Baskerville': 'Libre+Baskerville:ital,wght@0,400;0,700;1,400',
      },
    },
  },
  body: {
    clean_neutral: {
      fonts:   ['Inter', 'DM Sans', 'Mulish'],
      url_map: {
        'Inter':   'Inter:wght@300;400;500',
        'DM Sans': 'DM+Sans:wght@300;400;500',
        'Mulish':  'Mulish:wght@300;400;500;600',
      },
    },
    warm_humanist: {
      fonts:   ['Nunito', 'Karla', 'Lato'],
      url_map: {
        'Nunito': 'Nunito:wght@300;400;500;600',
        'Karla':  'Karla:wght@300;400;500',
        'Lato':   'Lato:wght@300;400;700',
      },
    },
    professional: {
      fonts:   ['IBM Plex Sans', 'Work Sans', 'Source Sans 3'],
      url_map: {
        'IBM Plex Sans':  'IBM+Plex+Sans:wght@300;400;500',
        'Work Sans':      'Work+Sans:wght@300;400;500;600',
        'Source Sans 3':  'Source+Sans+3:wght@300;400;600',
      },
    },
  },
};

// ── Font resolver ─────────────────────────────────────────────────────────
// Resolves category name → font name + Google Fonts URL string.

function resolveFont(category, type) {
  const lib = FONT_LIBRARY[type]?.[category];
  if (!lib) {
    // Safe fallbacks
    if (type === 'display') return { name: 'DM Serif Display', url: 'DM+Serif+Display:ital@0;1' };
    return { name: 'Inter', url: 'Inter:wght@300;400;500' };
  }
  // Pick randomly from the category for variety
  const idx  = Math.floor(Math.random() * lib.fonts.length);
  const name = lib.fonts[idx];
  return { name, url: lib.url_map[name] };
}

// ── Color palette generator ───────────────────────────────────────────────
// Maps GPT-returned palette name to a concrete color set.
// GPT picks a name, code resolves the actual hex values.
// This prevents GPT from producing invalid or ugly color combinations.

const COLOR_PALETTES = {
  // Dark backgrounds
  'dark_navy_orange': {
    bg: '#0A0F1A', surface: '#111827', border: 'rgba(255,255,255,0.08)',
    text: '#F0F4F8', muted: '#6B7FA8', accent: '#E87B2A',
  },
  'dark_slate_blue': {
    bg: '#0D1117', surface: '#161B22', border: 'rgba(255,255,255,0.07)',
    text: '#E6EDF3', muted: '#7D8590', accent: '#1D6FEB',
  },
  'dark_charcoal_green': {
    bg: '#0A0F0D', surface: '#131A15', border: 'rgba(255,255,255,0.07)',
    text: '#E8F5EE', muted: '#6B8A72', accent: '#2ECC71',
  },
  'dark_deep_gold': {
    bg: '#0C0B09', surface: '#181510', border: 'rgba(255,255,255,0.07)',
    text: '#F6F0E6', muted: '#8C7D68', accent: '#C9A84C',
  },
  'dark_bold_red': {
    bg: '#0F0A0A', surface: '#1A1010', border: 'rgba(255,255,255,0.08)',
    text: '#F5EEEE', muted: '#8A6B6B', accent: '#E53935',
  },
  'dark_purple_modern': {
    bg: '#0D0A14', surface: '#160F20', border: 'rgba(255,255,255,0.07)',
    text: '#EDE8F5', muted: '#7A6B9A', accent: '#7C3AED',
  },

  // Light backgrounds
  'light_white_blue': {
    bg: '#F8F9FA', surface: '#FFFFFF', border: 'rgba(0,0,0,0.09)',
    text: '#1A1D23', muted: '#6B7280', accent: '#1D4ED8',
  },
  'light_cream_green': {
    bg: '#F0F7F4', surface: '#FFFFFF', border: 'rgba(0,0,0,0.07)',
    text: '#1A2E28', muted: '#5A7A6F', accent: '#0B7A5E',
  },
  'light_warm_terracotta': {
    bg: '#FDFAF7', surface: '#FFFFFF', border: 'rgba(0,0,0,0.08)',
    text: '#2C1810', muted: '#8A7060', accent: '#C4622D',
  },
  'light_clean_navy': {
    bg: '#F5F7FA', surface: '#FFFFFF', border: 'rgba(0,0,0,0.08)',
    text: '#1A2744', muted: '#64748B', accent: '#0F3460',
  },
  'light_minimal_sage': {
    bg: '#FAFAF8', surface: '#F2F1EE', border: 'rgba(0,0,0,0.08)',
    text: '#1A1A18', muted: '#888880', accent: '#2D5A3D',
  },
  'light_soft_purple': {
    bg: '#FAF8FF', surface: '#FFFFFF', border: 'rgba(0,0,0,0.07)',
    text: '#1A1030', muted: '#7060A0', accent: '#6D28D9',
  },
};

function resolvePalette(paletteName) {
  return COLOR_PALETTES[paletteName] || COLOR_PALETTES['light_clean_navy'];
}

// ── Spacing presets ───────────────────────────────────────────────────────
// Maps spacing mood → concrete values

const SPACING_PRESETS = {
  compact:   { paddingY: '56px',  paddingX: '32px', gap: '32px' },
  balanced:  { paddingY: '88px',  paddingX: '48px', gap: '56px' },
  generous:  { paddingY: '120px', paddingX: '64px', gap: '80px' },
  editorial: { paddingY: '140px', paddingX: '64px', gap: '96px' },
};

// ── Radius presets ────────────────────────────────────────────────────────
const RADIUS_PRESETS = {
  sharp:    { sm: '0px',  md: '0px',  lg: '2px'  },
  subtle:   { sm: '2px',  md: '4px',  lg: '8px'  },
  moderate: { sm: '4px',  md: '8px',  lg: '12px' },
  rounded:  { sm: '6px',  md: '12px', lg: '20px' },
};

// ── GPT token prompt ──────────────────────────────────────────────────────

function buildTokenPrompt(referenceContext, profile) {
  const { signals } = referenceContext;

  return `You are a design system architect generating CSS tokens for a business website demo.

BUSINESS CONTEXT:
- Type: ${profile.type}
- Audience: ${profile.audience}
- Pricing tier: ${profile.pricing}
- Style: ${profile.style}
- City: ${referenceContext.city}
- Country: ${referenceContext.country || ''}

REFERENCE SIGNALS (scraped from real ${profile.type} websites in ${referenceContext.city}):
- Color mood: ${signals.color_mood}
- Typography: ${signals.typography}
- Tone: ${signals.tone}
- Trust signals used: ${(signals.trust_signals || []).join(', ') || 'none detected'}
- Layout pattern: ${(signals.layout_order || []).join(' → ') || 'standard'}

YOUR TASK:
Choose design tokens that feel authentic to this specific business type and location.
Do not choose generic or default values — every choice must reflect the reference signals above.

PALETTE OPTIONS (choose the best match for the color mood and business type):
Dark options:  dark_navy_orange | dark_slate_blue | dark_charcoal_green | dark_deep_gold | dark_bold_red | dark_purple_modern
Light options: light_white_blue | light_cream_green | light_warm_terracotta | light_clean_navy | light_minimal_sage | light_soft_purple

DISPLAY FONT CATEGORIES (choose one):
bold_condensed     — high energy, trade, auto, fitness, fast food
editorial_serif    — premium, fine dining, legal, lounge, guesthouse
modern_sans        — tech-forward, dental, clinic, education, rental
trustworthy_serif  — established trust, legal, clinic, financial

BODY FONT CATEGORIES (choose one):
clean_neutral   — universal, works with anything
warm_humanist   — community, wellness, tour, guesthouse
professional    — legal, trade, corporate, clinic

SPACING MOOD (choose one):
compact   — fast food, auto, fitness, trade (action-first)
balanced  — restaurant, dental, rental, education (standard)
generous  — fine dining, lounge, wellness (breathe and explore)
editorial — premium, guesthouse, legal (high-end feel)

RADIUS STYLE (choose one):
sharp    — trade, auto, fast food, grill (bold, no-nonsense)
subtle   — legal, education, restaurant (clean, professional)
moderate — dental, clinic, rental, fitness (friendly, modern)
rounded  — wellness, spa, cafe, bakery (soft, approachable)

HERO DIRECTION:
row          — image right, text left (premium, editorial, professional)
row-reverse  — image left, text right (energetic, modern, action)

RULES:
- dark palettes for: nightlife, premium, auto, fitness, grill, lounge
- light palettes for: dental, clinic, legal, wellness, education, cafe, bakery
- pricing=high → editorial_serif or modern_sans display font
- pricing=low  → bold_condensed display font
- audience=professionals → editorial or generous spacing
- audience=students → compact spacing
- Choose fonts that feel DIFFERENT from the default — avoid Inter + DM Serif every time

Return ONLY valid JSON — no explanation, no markdown:
{
  "palette":          "palette_name_from_list_above",
  "display_font_cat": "category_from_list_above",
  "body_font_cat":    "category_from_list_above",
  "spacing_mood":     "compact|balanced|generous|editorial",
  "radius_style":     "sharp|subtle|moderate|rounded",
  "hero_direction":   "row|row-reverse",
  "heading_weight":   300 or 400 or 600 or 700 or 900,
  "line_height_heading": 0.9 or 1.0 or 1.05 or 1.1 or 1.15,
  "eyebrow_tracking": "1px" or "2px" or "3px" or "4px" or "5px",
  "reasoning": "one sentence — why these choices fit this specific business"
}`;
}

// ── Assemble CSS from resolved tokens ─────────────────────────────────────
// GPT never writes raw CSS — we assemble it from the structured token choices.
// This guarantees valid CSS every time.

function assembleVibeFromTokens(tokens, displayFont, bodyFont, palette, spacing, radius) {
  const googleFontsUrl =
    `https://fonts.googleapis.com/css2?family=${displayFont.url}&family=${bodyFont.url}&display=swap`;

  const isLight = palette.bg.startsWith('#F') || palette.bg.startsWith('#f');

  // Nav and footer adapt to light vs dark background
  const navOverrides = isLight ? `
      nav { background: rgba(${hexToRgb(palette.bg)},0.95); border-bottom: 1px solid ${palette.border}; }
      nav.scrolled { background: ${palette.bg}; }
      .nav-links a { color: ${palette.muted}; }
      .btn-ghost { border-color: ${palette.border}; color: ${palette.text}; }
      .btn-ghost:hover { border-color: ${palette.accent}; color: ${palette.accent}; }
      footer { background: ${palette.text}; color: ${palette.bg}; }` : '';

  const css = `
    :root {
      --color-bg:      ${palette.bg};
      --color-surface: ${palette.surface};
      --color-border:  ${palette.border};
      --color-text:    ${palette.text};
      --color-muted:   ${palette.muted};
      --color-accent:  ${palette.accent};
      --font-display:  '${displayFont.name}', Georgia, serif;
      --font-body:     '${bodyFont.name}', system-ui, sans-serif;
      --heading-weight: ${tokens.heading_weight || 400};
      --body-weight:    400;
      --line-height-heading: ${tokens.line_height_heading || 1.1};
      --line-height-body:    1.7;
      --eyebrow-tracking:    ${tokens.eyebrow_tracking || '3px'};
      --radius-sm:  ${radius.sm};
      --radius-md:  ${radius.md};
      --radius-lg:  ${radius.lg};
      --section-padding-y: ${spacing.paddingY};
      --section-padding-x: ${spacing.paddingX};
      --gap-density: ${spacing.gap};
    }
    ${navOverrides}
  `;

  return {
    label:          `${tokens.palette}_dynamic`,
    hero_direction: tokens.hero_direction || 'row',
    font_url:       googleFontsUrl,
    css,
    _meta: {
      palette:       tokens.palette,
      display_font:  displayFont.name,
      body_font:     bodyFont.name,
      spacing_mood:  tokens.spacing_mood,
      radius_style:  tokens.radius_style,
      reasoning:     tokens.reasoning,
    },
  };
}

// ── Hex to RGB helper for rgba() in nav overrides ─────────────────────────
function hexToRgb(hex) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `${r},${g},${b}`;
}

// ── Main function ─────────────────────────────────────────────────────────

async function generateDesignTokens(referenceContext, profile) {
  // If no reference context, return null → generator.js falls back to static vibes
  if (!referenceContext) {
    console.log('[token-gen] No reference context — using static vibe fallback');
    return null;
  }

  if (!config.openaiApiKey) {
    console.log('[token-gen] No OpenAI key — using static vibe fallback');
    return null;
  }

  console.log(`[token-gen] Generating design tokens for ${profile.type} in ${referenceContext.city}...`);

  const prompt = buildTokenPrompt(referenceContext, profile);

  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method:  'POST',
      headers: {
        'Content-Type':  'application/json',
        'Authorization': `Bearer ${config.openaiApiKey}`,
      },
      body: JSON.stringify({
        model:                'gpt-4o',
        max_completion_tokens: 400,
        temperature:           0.7,   // some variety between runs
        messages:             [{ role: 'user', content: prompt }],
        response_format:      { type: 'json_object' },
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      console.warn(`[token-gen] API error ${response.status} — falling back. ${err.slice(0, 100)}`);
      return null;
    }

    const data = await response.json();
    const raw  = data.choices?.[0]?.message?.content;
    if (!raw) {
      console.warn('[token-gen] Empty response — falling back');
      return null;
    }

    const tokens = JSON.parse(raw);

    // Resolve all token choices to concrete values
    const palette     = resolvePalette(tokens.palette);
    const displayFont = resolveFont(tokens.display_font_cat, 'display');
    const bodyFont    = resolveFont(tokens.body_font_cat,    'body');
    const spacing     = SPACING_PRESETS[tokens.spacing_mood]  || SPACING_PRESETS.balanced;
    const radius      = RADIUS_PRESETS[tokens.radius_style]   || RADIUS_PRESETS.subtle;

    const vibe = assembleVibeFromTokens(tokens, displayFont, bodyFont, palette, spacing, radius);

    console.log(`[token-gen] ✓ Tokens generated`);
    console.log(`[token-gen]   Palette:  ${tokens.palette}`);
    console.log(`[token-gen]   Fonts:    ${displayFont.name} + ${bodyFont.name}`);
    console.log(`[token-gen]   Spacing:  ${tokens.spacing_mood} | Radius: ${tokens.radius_style}`);
    console.log(`[token-gen]   Reason:   ${tokens.reasoning}`);

    return vibe;

  } catch (err) {
    console.warn(`[token-gen] Failed: ${err.message} — using static vibe fallback`);
    return null;
  }
}

module.exports = {
  generateDesignTokens,
  resolveFont,
  resolvePalette,
  FONT_LIBRARY,
  COLOR_PALETTES,
};