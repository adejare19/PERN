'use strict';

const { DEFAULT_PROFILE, STYLES, PRICING, AUDIENCES, makeInsight } = require('./types');

// Fields we track confidence for individually
const TRACKED_FIELDS = ['type', 'audience', 'pricing', 'style', 'context'];

// ── Field-level merge ─────────────────────────────────────────────────────
// Each field is only overwritten if the new signal has higher confidence
// than whatever previously set that field.

function mergeSignals(signals) {
  const result   = { ...DEFAULT_PROFILE };
  const confMap  = {};  // { field: highest_confidence_seen }
  const allInsights = [];

  for (const signal of signals) {
    const sigConfidence = signal.confidence || 0;

    for (const field of TRACKED_FIELDS) {
      if (signal[field] !== undefined && signal[field] !== null) {
        if (!confMap[field] || sigConfidence > confMap[field]) {
          result[field]   = signal[field];
          confMap[field]  = sigConfidence;
        }
      }
    }

    // Collect all insights from all signals
    if (Array.isArray(signal.insights)) {
      allInsights.push(...signal.insights);
    }
  }

  // Per-field confidence object
  const perField = {};
  for (const field of TRACKED_FIELDS) {
    perField[field] = Number((confMap[field] || 0).toFixed(2));
  }

  // Overall = average of tracked field confidences
  const vals = Object.values(perField);
  const overall = vals.length
    ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2))
    : 0;

  result.confidence = { ...perField, overall };
  result.insights   = allInsights;

  return result;
}

// ── Style derivation ──────────────────────────────────────────────────────
// Derives style from merged profile when no signal explicitly set it.
// Pricing > audience priority.

function deriveStyle(profile) {
  if (profile.style && profile.confidence.style > 0.4) {
    return profile.style; // already set with decent confidence
  }
  if (profile.pricing === PRICING.HIGH)             return STYLES.PREMIUM;
  if (profile.audience === AUDIENCES.STUDENTS)      return STYLES.CASUAL;
  if (profile.audience === AUDIENCES.NIGHTLIFE)     return STYLES.PREMIUM;
  if (profile.audience === AUDIENCES.FAMILIES)      return STYLES.CASUAL;
  return STYLES.MODERN; // default
}

// ── Contradiction detection ───────────────────────────────────────────────
// Looks for signals that conflict and adds them to profile.flags.

function detectContradictions(signals, profile) {
  const flags = [];

  // Collect all unique values seen per field across signals
  const seen = {};
  for (const signal of signals) {
    for (const field of TRACKED_FIELDS) {
      if (signal[field]) {
        if (!seen[field]) seen[field] = new Set();
        seen[field].add(signal[field]);
      }
    }
  }

  // If any field has >1 unique value across signals → contradiction
  for (const [field, values] of Object.entries(seen)) {
    if (values.size > 1) {
      flags.push(`Conflicting ${field} signals: ${[...values].join(' vs ')}`);
    }
  }

  // Specific known contradictions
  const name = (profile._name || '').toLowerCase();
  if (name.includes('luxury') && name.includes('buka')) {
    flags.push(`Name contradiction: 'luxury' suggests premium but 'buka' suggests low-cost`);
  }
  if (profile.pricing === PRICING.HIGH && profile.audience === AUDIENCES.STUDENTS) {
    flags.push(`Pricing/audience mismatch: high pricing but student audience detected`);
  }

  return flags;
}

module.exports = { mergeSignals, deriveStyle, detectContradictions };
