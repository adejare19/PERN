const { getAuditsNotYetScored, getNoWebsiteLeadsNotYetScored, insertScore } = require('../db');

/*
  Scoring logic — two paths:

  Path A: Lead has a website → scored from Lighthouse audit results
  Path B: Lead has no website → auto HIGH (score: 100), biggest opportunity

  Path A breakdown (max 100):
  - Performance (bad = high opportunity)  → up to 40 pts
  - Accessibility (bad = high opportunity) → up to 20 pts
  - SEO (bad = high opportunity)           → up to 20 pts
  - Console errors present                 → 10 pts
  - Not mobile friendly                    → 10 pts
*/

function scoreFromAudit(audit) {
  let score = 0;
  const reasons = [];

  // The audit itself failed to run at all (site down, DNS failure, timeout,
  // crashed page, hard bot-block). Previously these leads were filtered out
  // of the scoring query entirely and silently disappeared from the
  // pipeline forever. A website that can't even be reached by a headless
  // browser is frequently one of the strongest opportunities — score it
  // accordingly rather than dropping it.
  if (audit.error) {
    reasons.push(`Website could not be audited (${audit.error}) — likely down, broken, or blocking automated access`);
    return { score: 70, tier: 'high', reasons };
  }

  // Detect blocked/failed audit — all zeros means the page blocked Lighthouse
  // These should not score HIGH — treat as inconclusive and score conservatively
  const allZero = audit.performance_score === 0
    && audit.accessibility_score === 0
    && audit.seo_score === 0;

  if (allZero) {
    reasons.push('Audit blocked or site unreachable — scoring conservatively');
    // Still worth noting as a potential lead but not artificially high
    score = 30;
    return { score, tier: 'medium', reasons };
  }

  if (audit.performance_score !== null) {
    if (audit.performance_score < 50) {
      score += 40;
      reasons.push(`Performance is critically low (${audit.performance_score}/100)`);
    } else if (audit.performance_score < 70) {
      score += 25;
      reasons.push(`Performance needs improvement (${audit.performance_score}/100)`);
    } else if (audit.performance_score < 90) {
      score += 10;
      reasons.push(`Performance is acceptable but could be better (${audit.performance_score}/100)`);
    }
  }

  if (audit.accessibility_score !== null) {
    if (audit.accessibility_score < 50) {
      score += 20;
      reasons.push(`Accessibility is critically low (${audit.accessibility_score}/100)`);
    } else if (audit.accessibility_score < 80) {
      score += 10;
      reasons.push(`Accessibility has significant issues (${audit.accessibility_score}/100)`);
    }
  }

  if (audit.seo_score !== null) {
    if (audit.seo_score < 50) {
      score += 20;
      reasons.push(`SEO is critically poor (${audit.seo_score}/100)`);
    } else if (audit.seo_score < 80) {
      score += 10;
      reasons.push(`SEO has room for improvement (${audit.seo_score}/100)`);
    }
  }

  if (audit.has_console_errors) {
    score += 10;
    reasons.push('Site has JavaScript console errors');
  }

  if (!audit.mobile_friendly) {
    score += 10;
    reasons.push('Site is missing a valid mobile viewport tag');
  }

  let tier;
  if (score >= 60) tier = 'high';
  else if (score >= 30) tier = 'medium';
  else tier = 'low';

  return { score, tier, reasons };
}

function scoreAll() {
  // Path A: leads with audit results
  const audits = getAuditsNotYetScored.all();

  // Path B: leads with no website at all
  const noWebsiteLeads = getNoWebsiteLeadsNotYetScored.all();

  const total = audits.length + noWebsiteLeads.length;
  console.log(`[scorer] ${total} to score (${audits.length} audited, ${noWebsiteLeads.length} no website).`);

  if (total === 0) {
    console.log('[scorer] Nothing to score. Run analyze first.');
    return;
  }

  // Score audited leads
  for (const audit of audits) {
    const { score, tier, reasons } = scoreFromAudit(audit);
    insertScore.run({ lead_id: audit.id, score, tier, reasons: JSON.stringify(reasons) });
    console.log(`  ${tier.toUpperCase()} (${score}/100) — ${audit.name}`);
  }

  // Score no-website leads — automatic HIGH
  for (const lead of noWebsiteLeads) {
    const reasons = ['No website found — build from scratch opportunity'];
    insertScore.run({
      lead_id: lead.id,
      score: 100,
      tier: 'high',
      reasons: JSON.stringify(reasons),
    });
    console.log(`  HIGH (100/100) — ${lead.name} [no website]`);
  }

  console.log('[scorer] Done.');
}

module.exports = { scoreAll };