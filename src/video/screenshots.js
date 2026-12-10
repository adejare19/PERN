'use strict';

const { chromium } = require('playwright');
const path = require('path');
const fs   = require('fs');

/**
 * Takes a series of screenshots of a demo site at different scroll positions.
 * These become the frames that Remotion animates through.
 *
 * Returns array of { label, filePath } objects.
 */
async function captureDemo(demoPath, outputDir) {
  fs.mkdirSync(outputDir, { recursive: true });

  const browser = await chromium.launch({ headless: true });
  const page    = await browser.newPage();

  // Mobile viewport — matches vertical video format
  await page.setViewportSize({ width: 390, height: 844 });

  const fileUrl = `file://${path.resolve(demoPath)}`;
  await page.goto(fileUrl, { waitUntil: 'networkidle', timeout: 20000 });

  // Wait for images to load
  await page.waitForTimeout(2000);

  const screenshots = [];

  // ── Section captures ─────────────────────────────────────────
  // We scroll to each major section and capture it

  const sections = [
    { label: 'hero',         selector: '#home',    scrollTo: 0 },
    { label: 'stats',        selector: '.stats-bar', scrollTo: null },
    { label: 'about',        selector: '#about',   scrollTo: null },
    { label: 'menu',         selector: '#menu',    scrollTo: null },
    { label: 'gallery',      selector: '#gallery', scrollTo: null },
    { label: 'testimonials', selector: '.testimonials', scrollTo: null },
    { label: 'contact',      selector: '#contact', scrollTo: null },
  ];

  for (const section of sections) {
    try {
      // Try to scroll to the section
      if (section.scrollTo !== null) {
        await page.evaluate((scroll) => window.scrollTo(0, scroll), section.scrollTo);
      } else {
        await page.evaluate((sel) => {
          const el = document.querySelector(sel);
          if (el) el.scrollIntoView({ behavior: 'instant', block: 'start' });
        }, section.selector);
      }

      await page.waitForTimeout(600);

      const filePath = path.join(outputDir, `${section.label}.png`);
      await page.screenshot({
        path:     filePath,
        type:     'png',
        clip: {
          x: 0, y: 0,
          width:  390,
          height: 844,
        },
      });

      screenshots.push({ label: section.label, filePath });
    } catch (_) {
      // Section not found — skip silently
    }
  }

  // Also capture a full-page hero at the very start
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(500);
  const heroFull = path.join(outputDir, 'hero-full.png');
  await page.screenshot({ path: heroFull, fullPage: false });

  await browser.close();

  console.log(`[screenshots] Captured ${screenshots.length} sections`);
  return screenshots;
}

module.exports = { captureDemo };