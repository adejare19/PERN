/**
 * Classifier test — run against real leads from the DB
 * Usage: node src/intelligence/test.js
 */

const { classifyBusiness, printClassification } = require('./index');
const db = require('../db');

async function main() {
  const leads = db.getLeadsWithWebsite.all().slice(0, 10);

  if (leads.length === 0) {
    console.log('No leads in DB. Run node run.js discover first.');
    return;
  }

  console.log(`\nClassifying ${leads.length} leads...\n`);
  console.log('='.repeat(60));

  for (const lead of leads) {
    const profile = await classifyBusiness(lead);
    printClassification(profile);
  }

  console.log('\n' + '='.repeat(60));
  console.log('Done.\n');
}

main().catch(console.error);
