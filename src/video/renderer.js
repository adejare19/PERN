'use strict';

const path = require('path');
const fs   = require('fs');
const { captureDemo } = require('./screenshots');

/**
 * Converts screenshot file paths to base64 data URLs.
 * Remotion's headless Chrome blocks file:// URLs for security —
 * data URLs bypass this restriction entirely.
 */
function toDataUrls(screenshots) {
  return screenshots
    .filter(s => s.filePath && fs.existsSync(s.filePath))
    .map(s => ({
      label:   s.label,
      dataUrl: 'data:image/png;base64,' + fs.readFileSync(s.filePath).toString('base64'),
    }));
}

/**
 * Renders a 15-second demo walkthrough video using Remotion.
 *
 * Flow:
 * 1. Playwright captures screenshots of each demo section
 * 2. Screenshots converted to base64 data URLs (no file:// paths)
 * 3. Remotion animates them into a vertical MP4
 * 4. Video saved to demos/<slug>/video.mp4
 */
async function renderDemoVideo(slug, name, profile = null) {
  const demoDir       = path.join(process.cwd(), 'demos', slug);
  const demoFile      = path.join(demoDir, 'index.html');
  const videoPath     = path.join(demoDir, 'video.mp4');
  const screenshotDir = path.join(demoDir, 'screenshots');

  if (!fs.existsSync(demoFile)) {
    throw new Error(`Demo not found at ${demoFile}. Run node run.js demo first.`);
  }

  console.log(`[video] Rendering: ${name}`);

  // Step 1 — capture demo screenshots with Playwright
  console.log(`[video] Capturing screenshots...`);
  const rawScreenshots = await captureDemo(demoFile, screenshotDir);

  if (rawScreenshots.length === 0) {
    throw new Error('No screenshots captured — demo may have failed to load');
  }

  // Step 2 — convert file paths → base64 data URLs
  // Remotion's Chrome sandbox blocks file:// URLs, data URLs work everywhere
  const screenshots = toDataUrls(rawScreenshots);
  console.log(`[video] Encoded ${screenshots.length}/${rawScreenshots.length} screenshots as data URLs`);

  if (screenshots.length === 0) {
    throw new Error('Screenshot files exist but could not be read — check file permissions');
  }

  // Step 3 — pick accent color from profile style
  const accentColors = {
    premium: '#C9A84C',
    modern:  '#E85D3A',
    casual:  '#3D8F6F',
  };
  const accentColor = accentColors[profile?.style] || '#C9A84C';

  // Step 4 — render with Remotion
  console.log(`[video] Rendering video (this takes 2-5 minutes)...`);

  const { bundle }                         = await import('@remotion/bundler');
  const { renderMedia, selectComposition } = await import('@remotion/renderer');

  const bundleDir = await bundle({
    entryPoint:      path.join(__dirname, 'index.js'),
    webpackOverride: (config) => config,
  });

  const inputProps = {
    screenshots,      // now data URLs, not file paths
    businessName: name,
    tagline:      'Powered by DexterLabs',
    accentColor,
  };

  const composition = await selectComposition({
    serveUrl:   bundleDir,
    id:         'DemoWalkthrough',
    inputProps,
  });

  await renderMedia({
    composition,
    serveUrl:        bundleDir,
    codec:           'h264',
    outputLocation:  videoPath,
    inputProps,
    concurrency:     2,
    timeoutInMilliseconds: 300000,
    onProgress: ({ progress }) => {
      const pct = Math.round(progress * 100);
      if (pct % 20 === 0) {
        process.stdout.write(`\r[video] Progress: ${pct}%`);
      }
    },
  });

  console.log(`\n[video] ✓ Saved → demos/${slug}/video.mp4`);
  return videoPath;
}

module.exports = { renderDemoVideo };