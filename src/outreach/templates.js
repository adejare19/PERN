'use strict';

// ── Market-aware message templates ────────────────────────────────────────
// UK/US: professional, direct, email-first
// Lagos: warmer, WhatsApp-friendly, brief

// ── Diagnosis summariser ──────────────────────────────────────────────────
// Picks the single most compelling issue to lead with

function topIssue(diagnosis = []) {
  const issues = Array.isArray(diagnosis) ? diagnosis :
    (() => { try { return JSON.parse(diagnosis); } catch (_) { return []; } })();

  // Priority order — most revenue-impactful first
  const priority = [
    'no website',
    'booking',
    'menu',
    'pricing',
    'mobile',
    'performance',
    'cta',
    'phone',
    'seo',
  ];

  for (const keyword of priority) {
    const match = issues.find(i => i.toLowerCase().includes(keyword));
    if (match) return match;
  }

  return issues[0] || null;
}

// ── Score context ─────────────────────────────────────────────────────────
function scoreContext(lead) {
  if (!lead.website)              return 'no website';
  if (lead.performance_score < 35) return 'critically slow site';
  if (lead.performance_score < 60) return 'slow loading site';
  if (!lead.mobile_friendly)       return 'poor mobile experience';
  if (lead.seo_score < 60)         return 'poor search visibility';
  return 'weak online presence';
}

// ── UK/US Email templates ─────────────────────────────────────────────────

function ukEmailSequence(lead, senderName, demoUrl) {
  const issue   = topIssue(lead.diagnosis);
  const context = scoreContext(lead);
  const name    = lead.name;
  const rating  = lead.google_rating ? `${lead.google_rating}★ on Google` : 'strong Google presence';

  const day1 = {
    subject: `I built ${name} a website`,
    body:
`Hi,

I came across ${name} — ${rating} is impressive.

I noticed you have ${context}, so I put together a demo of what a modern site could look like:

→ ${demoUrl || '[DEMO URL]'}

No pitch — just wanted you to see it. Worth a quick call?

${senderName}`,
  };

  const day4 = {
    subject: `Re: I built ${name} a website`,
    body:
`Hi,

Just following up on the demo I sent a few days ago.

${issue ? `The main thing I noticed: ${issue.toLowerCase()}.` : `Your site has room for meaningful improvement.`} That's typically the difference between a visitor and a booking.

Still happy to walk you through it if you have 15 minutes.

→ ${demoUrl || '[DEMO URL]'}

${senderName}`,
  };

  const day8 = {
    subject: `Last note — ${name}`,
    body:
`Hi,

Last follow-up, I promise.

The demo is still live if you want to take a look:
→ ${demoUrl || '[DEMO URL]'}

If timing isn't right, no worries at all. Feel free to reach out whenever.

${senderName}`,
  };

  return [
    { day: 1, channel: 'email', ...day1 },
    { day: 4, channel: 'email', ...day4 },
    { day: 8, channel: 'email', ...day8 },
  ];
}

// ── Lagos WhatsApp templates ──────────────────────────────────────────────

function lagosWhatsAppSequence(lead, senderName, demoUrl) {
  const name   = lead.name;
  const rating = lead.google_rating ? `${lead.google_rating}★` : null;
  const track  = !lead.website ? 'B' : 'A';

  const day1 = track === 'B'
    ? `Hi, is this ${name}? 👋\n\nI built you a website — just to show you what it could look like. No cost, no commitment.\n\n→ ${demoUrl || '[DEMO URL]'}\n\nWorth a quick call if you like it?`
    : `Hi, is this ${name}? 👋\n\n${rating ? `${rating} on Google is solid. ` : ''}But your site is losing you customers right now.\n\nI redesigned it — take a look:\n\n→ ${demoUrl || '[DEMO URL]'}\n\nOpen to a 15-minute call?`;

  const day4 =
    `Hi 👋\n\nJust checking if you saw the demo I sent:\n→ ${demoUrl || '[DEMO URL]'}\n\nStill happy to walk you through it.`;

  const day8 =
    `Hi — last follow-up.\n\nDemo is still live if you want to see it:\n→ ${demoUrl || '[DEMO URL]'}\n\nNo pressure. Reach out anytime. 👋`;

  return [
    { day: 1, channel: 'whatsapp', subject: null, body: day1 },
    { day: 4, channel: 'whatsapp', subject: null, body: day4 },
    { day: 8, channel: 'whatsapp', subject: null, body: day8 },
  ];
}

// ── Market detector ───────────────────────────────────────────────────────
function detectMarket(lead) {
  const address = (lead.address || '').toLowerCase();
  const lagosSignals = /lagos|nigeria|ikeja|lekki|ikoyi|victoria island|surulere|yaba/i;
  return lagosSignals.test(address) ? 'lagos' : 'uk_us';
}

// ── Main export ───────────────────────────────────────────────────────────
function buildSequence(lead, senderName, demoUrl) {
  const market = detectMarket(lead);

  if (market === 'lagos') {
    return {
      market:   'lagos',
      channel:  'whatsapp',
      messages: lagosWhatsAppSequence(lead, senderName, demoUrl),
    };
  }

  return {
    market:   'uk_us',
    channel:  'email',
    messages: ukEmailSequence(lead, senderName, demoUrl),
  };
}

module.exports = { buildSequence, detectMarket, topIssue };