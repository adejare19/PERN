/**
 * PERN — Entry Point
 *
 * Usage:
 *   node run.js                        → full pipeline
 *   node run.js discover               → discovery only
 *   node run.js enrich                 → enrich existing leads (re-scrape)
 *   node run.js analyze                → Lighthouse audit
 *   node run.js score                  → score leads
 *   node run.js demo <id>              → generate demo for lead
 *   node run.js demo all               → generate demos for high-tier leads
 *   node run.js classify               → classify all leads
 *   node run.js outreach <id>          → generate outreach sequence for lead
 *   node run.js outreach all           → generate sequences for all scored leads
 *   node run.js video <id>              → render video for lead
 *   node run.js video all               → render videos for all leads with demos
 *   node run.js cleanup                → wipe all data
 */

const config = require('./config');

function getDiscoveryModule() {
  switch (config.discoverySource) {
    case 'firecrawl':    return require('./src/discovery/firecrawl');
    case 'businesslist': return require('./src/discovery/businesslist');
    case 'places':       return require('./src/discovery/places');
    case 'apify':       return require('./src/discovery/apify');
    default:             return require('./src/discovery/apify');
  }
}

const [,, step, arg] = process.argv;

async function main() {
  // ── cleanup ───────────────────────────────────────────────────
  if (step === 'cleanup') {
    const { clearAllData } = require('./src/db');
    clearAllData();
    console.log('✅ All data cleared.\n');
    return;
  }

  // ── feedback ──────────────────────────────────────────────────
  if (step === 'feedback') {
    const leadId  = parseInt(arg);
    const outcome = process.argv[4] || 'contacted';
    if (!leadId) {
      console.error('Usage: node run.js feedback <lead_id> <contacted|replied|closed|ignored>');
      process.exit(1);
    }
    const { insertFeedback } = require('./src/db');
    insertFeedback.run({ lead_id: leadId, outcome, notes: null });
    console.log(`✅ Recorded: lead #${leadId} → ${outcome}\n`);
    return;
  }

  // ── classify ──────────────────────────────────────────────────
  if (step === 'classify') {
    const { classifyBusiness, printClassification } = require('./src/intelligence');
    const db    = require('./src/db');
    const leads = db.getLeadsWithWebsite.all();
    console.log(`\nClassifying ${leads.length} leads...\n`);
    for (const lead of leads) {
      const profile = await classifyBusiness(lead);
      printClassification(profile);
    }
    console.log('\nDone.\n');
    return;
  }

  // ── demo ──────────────────────────────────────────────────────
  if (step === 'demo') {
    const { buildDemo }   = require('./src/demo/generator');
    const { deployDemo }  = require('./src/deploy/deployer');
    const db              = require('./src/db');
    const slugify         = n => (n||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');

    if (arg === 'all') {
      const opportunities = db.getAllOpportunities.all();
      const highTier      = opportunities.filter(o => o.tier === 'high');
      if (!highTier.length) {
        console.log('No high-tier leads. Run the full pipeline first.');
        return;
      }
      console.log(`\n🎨 Generating + deploying demos for ${highTier.length} high-tier leads...\n`);
      for (const lead of highTier) {
        const enrichment = db.getEnrichment.get(lead.id);
        await buildDemo(lead, lead, enrichment);
        const url = await deployDemo(slugify(lead.name), lead.name);
        if (url) {
          db.db_raw('UPDATE leads SET demo_url = ? WHERE id = ?', [url, lead.id]);
          console.log(`  🔗 ${lead.name} → ${url}\n`);
        }
      }
    } else {
      const leadId = parseInt(arg);
      if (!leadId) {
        console.error('Usage: node run.js demo <lead_id> | all');
        process.exit(1);
      }
      const opportunities = db.getAllOpportunities.all();
      const lead          = opportunities.find(o => o.id === leadId);
      if (!lead) {
        console.error(`Lead #${leadId} not found. Run score first.`);
        process.exit(1);
      }
      const enrichment = db.getEnrichment.get(leadId);
      console.log(`\n🎨 Generating demo for lead #${leadId}...\n`);
      await buildDemo(lead, lead, enrichment);
      const url = await deployDemo(slugify(lead.name), lead.name);
      if (url) {
        db.db_raw('UPDATE leads SET demo_url = ? WHERE id = ?', [url, leadId]);
        console.log(`\n🔗 Live URL: ${url}`);
        console.log(`   Copy this into your outreach message.\n`);
      }
    }

    console.log('✅ Done.\n');
    return;
  }

  // ── video ────────────────────────────────────────────────
  if (step === 'video') {
    const { renderDemoVideo } = require('./src/video/renderer');
    const db = require('./src/db');

    const opportunities = db.getAllOpportunities.all();
    const withDemos = opportunities.filter(o => {
      const slugify = n => (n||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
      const p = require('path').join(process.cwd(), 'demos', slugify(o.name), 'index.html');
      return require('fs').existsSync(p);
    });

    if (arg === 'all') {
      if (!withDemos.length) { console.log('No demos found. Run node run.js demo first.'); return; }
      console.log(`\n🎬 Rendering videos for ${withDemos.length} demos...\n`);
      for (const lead of withDemos) {
        const slugify = n => (n||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
        const profile = db.getProfile.get(lead.id);
        await renderDemoVideo(slugify(lead.name), lead.name, profile);
      }
    } else {
      const leadId = parseInt(arg);
      if (!leadId) { console.error('Usage: node run.js video <lead_id> | all'); process.exit(1); }
      const lead = withDemos.find(o => o.id === leadId);
      if (!lead) { console.error(`Lead #${leadId} has no demo. Run node run.js demo ${leadId} first.`); process.exit(1); }
      const slugify = n => (n||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
      const profile = db.getProfile.get(leadId);
      console.log(`\n🎬 Rendering video for lead #${leadId}...\n`);
      await renderDemoVideo(slugify(lead.name), lead.name, profile);
    }

    console.log('\n✅ Done. Video saved alongside demo HTML.\n');
    return;
  }

  // ── outreach ──────────────────────────────────────────────────
  if (step === 'outreach') {
    const { generateOutreach, generateAllOutreach } = require('./src/outreach/generator');
    const db = require('./src/db');

    if (arg === 'all') {
      await generateAllOutreach();
    } else {
      const leadId = parseInt(arg);
      if (!leadId) {
        console.error('Usage: node run.js outreach <lead_id> | all');
        process.exit(1);
      }
      const sequence = await generateOutreach(leadId);
      console.log(`\n📨 ${sequence.market.toUpperCase()} — ${sequence.channel}`);
      for (const msg of sequence.messages) {
        console.log(`\n─── Day ${msg.day} ───────────────────────────────`);
        if (msg.subject) console.log(`Subject: ${msg.subject}`);
        console.log(msg.body);
      }
    }
    console.log('\n✅ Done.\n');
    return;
  }

  // ── enrich ────────────────────────────────────────────────────
  if (step === 'enrich') {
    const { enrichLead, diagnose } = require('./src/discovery/firecrawl');
    const db    = require('./src/db');
    const leads = db.getLeadsWithWebsite.all();
    console.log(`\n[enrich] Re-enriching ${leads.length} leads...\n`);

    for (const lead of leads) {
      if (!lead.website) continue;
      const enrichment = await enrichLead(lead.website);
      if (enrichment) {
        const diagnosis = diagnose(enrichment);
        db.upsertEnrichment.run({
          lead_id:     lead.id,
          markdown:    enrichment.markdown || '',
          services:    JSON.stringify(enrichment.extract?.services || []),
          phone:       enrichment.extract?.phone || null,
          address:     enrichment.extract?.address || null,
          has_menu:    enrichment.extract?.has_menu ? 1 : 0,
          has_booking: enrichment.extract?.has_booking ? 1 : 0,
          has_prices:  enrichment.extract?.has_prices ? 1 : 0,
          has_cta:     enrichment.extract?.has_cta ? 1 : 0,
          tone:        enrichment.extract?.tone || null,
          diagnosis:   JSON.stringify(diagnosis),
          social_links: JSON.stringify(enrichment.extract?.social_links || []),
        });
        console.log(`  ✓ ${lead.name} — ${diagnosis.length} issues`);
      }
      await new Promise(r => setTimeout(r, 800));
    }
    console.log('\n✅ Enrichment done.\n');
    return;
  }

  // ── pipeline steps ────────────────────────────────────────────
  const currentStep = step || 'all';
  console.log(`\n🔍 PERN — ${currentStep === 'all' ? 'Full Pipeline' : currentStep}`);
  console.log(`   Source: ${config.discoverySource} | ${config.discoveryCategory} in ${config.discoveryCity}\n`);

  try {
    if (currentStep === 'all' || currentStep === 'discover') {
      const { discover } = getDiscoveryModule();
      await discover(config.discoveryCategory, config.discoveryCity, config.searchLimit);
      console.log('');
    }

    if (currentStep === 'all' || currentStep === 'analyze') {
      const { analyzeAll } = require('./src/analysis/auditor');
      await analyzeAll();
      console.log('');
    }

    if (currentStep === 'all' || currentStep === 'score') {
      const { scoreAll } = require('./src/scoring/scorer');
      scoreAll();
      console.log('');
    }

    console.log('✅ Done. Start dashboard: npm run dashboard\n');
  } catch (err) {
  console.error(`\n❌ ${err.message}\n`);
  console.error(err.stack);  // ← add this
  process.exit(1);
}
}

main().catch(err => {
  console.error(`\n❌ ${err.message}\n`);
  console.error(err.stack);  // ← add this
  process.exit(1);
});