const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const config = require('../../config');
const { getLeadsNotYetAudited, insertAudit } = require('../db');

if (!fs.existsSync(config.screenshotsDir)) {
  fs.mkdirSync(config.screenshotsDir, { recursive: true });
}

async function auditSite(lead) {
  let browser = null;
  let screenshotPath = null;
  let rawReportPath = null;
  let consoleErrors = false;

  try {
    // Launch Playwright's Chromium with remote debugging enabled for Lighthouse
    browser = await chromium.launch({
      headless: true,
      args: ['--remote-debugging-port=9222'],
    });

    const page = await browser.newPage();

    page.on('console', msg => {
      if (msg.type() === 'error') consoleErrors = true;
    });

    await page.goto(lead.website, { timeout: 15000, waitUntil: 'domcontentloaded' });

    const screenshotFile = path.join(config.screenshotsDir, `${lead.id}.png`);
    await page.screenshot({ path: screenshotFile, fullPage: false });
    screenshotPath = screenshotFile;

    // Run Lighthouse against the already-open Chromium instance
    const { default: lighthouse } = await import('lighthouse');
    const runnerResult = await lighthouse(lead.website, {
      port: 9222,
      output: 'json',
      logLevel: 'error',
      onlyCategories: ['performance', 'accessibility', 'seo', 'best-practices'],
      formFactor: 'mobile',
      screenEmulation: {
        mobile: true,
        width: 375,
        height: 812,
        deviceScaleFactor: 2,
        disabled: false,
      },
    });

    await browser.close();
    browser = null;

    const report = runnerResult.lhr;

    rawReportPath = path.join(config.screenshotsDir, `${lead.id}_report.json`);
    fs.writeFileSync(rawReportPath, JSON.stringify(report, null, 2));

    return {
      performance_score:    Math.round((report.categories.performance?.score    ?? 0) * 100),
      accessibility_score:  Math.round((report.categories.accessibility?.score  ?? 0) * 100),
      seo_score:            Math.round((report.categories.seo?.score            ?? 0) * 100),
      // Previously this read the best-practices category score under a
      // "mobile_friendly" label, which measures something else entirely.
      // Lighthouse's own "viewport" audit directly tests for a valid
      // mobile viewport meta tag — that's the real signal. Default to
      // friendly (1) only if the audit is genuinely absent, so a missing
      // signal doesn't get scored as a mobile problem.
      mobile_friendly:      report.audits?.viewport ? (report.audits.viewport.score === 1 ? 1 : 0) : 1,
      has_console_errors:   consoleErrors ? 1 : 0,
      screenshot_path:      screenshotPath,
      raw_report_path:      rawReportPath,
      error:                null,
    };
  } catch (err) {
    if (browser) await browser.close().catch(() => {});
    return {
      performance_score:    null,
      accessibility_score:  null,
      seo_score:            null,
      mobile_friendly:      0,
      has_console_errors:   0,
      screenshot_path:      screenshotPath,
      raw_report_path:      null,
      error:                err.message,
    };
  }
}

async function analyzeAll() {
  const leads = getLeadsNotYetAudited.all();
  console.log(`[analyzer] ${leads.length} leads to audit.`);

  if (leads.length === 0) {
    console.log('[analyzer] Nothing to audit. Run discover first.');
    return;
  }

  for (const lead of leads) {
    console.log(`[analyzer] Auditing: ${lead.name} — ${lead.website}`);

    const result = await auditSite(lead);

    insertAudit.run({ lead_id: lead.id, ...result });

    if (result.error) {
      console.log(`  ✗ Failed: ${result.error}`);
    } else {
      console.log(`  ✓ Perf: ${result.performance_score} | A11y: ${result.accessibility_score} | SEO: ${result.seo_score}`);
    }
  }

  console.log('[analyzer] Done.');
}

module.exports = { analyzeAll };