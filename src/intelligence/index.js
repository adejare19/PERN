'use strict';

const { DEFAULT_PROFILE, makeInsight } = require('./types');
const { analyzeName, analyzeLocation, analyzeCategory, analyzeMetadata } = require('./rules');
const { mergeSignals, deriveStyle, detectContradictions } = require('./merge');
const { aiClassify, CONFIDENCE_THRESHOLD } = require('./ai');

// ── Main classifier ───────────────────────────────────────────────────────
// Single public function. Returns a complete BusinessProfile.

async function classifyBusiness(business) {
  // 1. Run all rule-based signals
  const nameSignal     = analyzeName(business.name);
  const locationSignal = analyzeLocation(business.address);
  const categorySignal = analyzeCategory(business.category);
  const metaSignal     = analyzeMetadata(business);

  const signals = [nameSignal, locationSignal, categorySignal, metaSignal];

  // 2. Merge with field-level confidence
  const profile = mergeSignals(signals);

  // 3. Store name for contradiction detection
  profile._name = business.name || '';

  // 4. Detect contradictions → flags
  profile.flags = detectContradictions(signals, profile);

  // 5. Derive style if not already set confidently
  profile.style = deriveStyle(profile);

  // 6. AI fallback if confidence is low or contradictions exist
  const needsAI = profile.confidence.overall < CONFIDENCE_THRESHOLD || profile.flags.length > 0;

  if (needsAI) {
    const correction = await aiClassify(business, profile);

    if (correction) {
      // AI corrections overwrite rules output for each field it touched
      const correctedFields = [];
      for (const field of ['type', 'audience', 'pricing', 'style', 'context']) {
        if (correction[field] && correction[field] !== profile[field]) {
          profile[field] = correction[field];
          correctedFields.push(field);
        }
      }

      if (correctedFields.length > 0) {
        profile.insights.push(makeInsight(
          'ai_correction',
          `AI corrected: ${correctedFields.join(', ')}. ${correction.correction_notes || ''}`,
          0.7
        ));
      }
    }
  }

  // 7. Clean up internal field
  delete profile._name;

  // 8. Final log summary
  const summary = buildSummary(business, profile);
  profile._summary = summary;

  return profile;
}

// ── Summary builder — for console output and outreach ────────────────────
function buildSummary(business, profile) {
  const topInsights = profile.insights
    .filter(i => i.confidence >= 0.6)
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, 3)
    .map(i => i.message);

  return {
    business: business.name,
    classification: `${profile.type} | ${profile.audience} | ${profile.pricing} pricing | ${profile.style} style`,
    context: profile.context,
    confidence: profile.confidence.overall,
    flags: profile.flags,
    top_insights: topInsights,
  };
}

// ── Console reporter — for testing ───────────────────────────────────────
function printClassification(profile) {
  const s = profile._summary;
  if (!s) return;

  console.log(`\n📊 ${s.business}`);
  console.log(`   ${s.classification}`);
  console.log(`   Context: ${s.context} | Confidence: ${s.confidence}`);

  if (s.flags.length > 0) {
    console.log(`   ⚠ Flags: ${s.flags.join(' | ')}`);
  }

  if (s.top_insights.length > 0) {
    console.log(`   Insights:`);
    s.top_insights.forEach(i => console.log(`     · ${i}`));
  }
}

module.exports = { classifyBusiness, printClassification };
