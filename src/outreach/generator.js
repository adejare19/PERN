'use strict';

const config            = require('../../config');
const { buildSequence } = require('./templates');
const db                = require('../db');

/**
 * Generates a 3-message outreach sequence for a lead.
 * Reads everything PERN knows about the lead and builds
 * personalised messages ready to copy-paste.
 *
 * @param {number} leadId
 * @returns {{ market, channel, messages: [{day, channel, subject, body}] }}
 */
async function generateOutreach(leadId) {
  // Pull full lead context from DB
  const opportunities = db.getAllOpportunities.all();
  const lead          = opportunities.find(o => o.id === leadId);

  if (!lead) throw new Error(`Lead #${leadId} not found. Run score first.`);

  const senderName = config.senderName || 'Your Name';
  const demoUrl    = lead.demo_url     || null;

  if (!demoUrl) {
    console.warn(`[outreach] No demo URL for lead #${leadId} — run 'node run.js demo ${leadId}' first`);
  }

  // Build sequence
  const sequence = buildSequence(lead, senderName, demoUrl);

  // Save to DB
  for (const msg of sequence.messages) {
    try {
      db.upsertOutreach.run({
        lead_id:  leadId,
        day:      msg.day,
        channel:  msg.channel,
        subject:  msg.subject || null,
        body:     msg.body,
        market:   sequence.market,
      });
    } catch (e) {
      console.warn(`[outreach] DB save warning: ${e.message}`);
    }
  }

  console.log(`[outreach] ✓ ${lead.name} — ${sequence.market} ${sequence.channel} sequence generated`);
  return sequence;
}

/**
 * Generates outreach for all scored leads that don't have one yet.
 */
async function generateAllOutreach() {
  const leads = db.getLeadsNeedingOutreach.all();

  if (leads.length === 0) {
    console.log('[outreach] All leads already have outreach sequences.');
    return;
  }

  console.log(`[outreach] Generating sequences for ${leads.length} leads...`);

  for (const lead of leads) {
    await generateOutreach(lead.id);
  }

  console.log(`[outreach] Done.`);
}

module.exports = { generateOutreach, generateAllOutreach };