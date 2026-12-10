'use strict';

const { execSync } = require('child_process');
const path         = require('path');
const fs           = require('fs');

/**
 * Deploys a demo folder to Vercel and returns the live URL.
 *
 * Requirements:
 *   - Vercel CLI installed: npm install -g vercel
 *   - VERCEL_TOKEN in .env (get from vercel.com/account/tokens)
 *
 * @param {string} slug       — demo folder name e.g. 'cactus-restaurant'
 * @param {string} name       — business display name for logging
 * @returns {string|null}     — live Vercel URL or null if deploy failed
 */
async function deployDemo(slug, name) {
  const demoDir = path.join(process.cwd(), 'demos', slug);

  if (!fs.existsSync(demoDir)) {
    console.error(`[deploy] Demo folder not found: demos/${slug}`);
    return null;
  }

  if (!fs.existsSync(path.join(demoDir, 'index.html'))) {
    console.error(`[deploy] No index.html in demos/${slug} — generate demo first`);
    return null;
  }

  const token = process.env.VERCEL_TOKEN;
  if (!token || token === 'your_token_here') {
    console.error('[deploy] VERCEL_TOKEN not set in .env — get it from vercel.com/account/tokens');
    return null;
  }

  console.log(`[deploy] Deploying ${name} to Vercel...`);

  try {
    // --prod deploys to production URL (stable, not a preview URL)
    // --yes skips all interactive prompts
    // --token authenticates without browser login
    const output = execSync(
      `vercel --prod --yes --token=${token}`,
      {
        cwd:      demoDir,
        encoding: 'utf8',
        timeout:  120000, // 2 minute timeout
        stdio:    ['pipe', 'pipe', 'pipe'],
      }
    );

    const url = extractVercelUrl(output);

    if (url) {
      console.log(`[deploy] ✓ Deployed: ${url}`);

      // ── Alias to clean URL ─────────────────────────────────────
      // Sets <slug>.vercel.app as a permanent clean alias
      const cleanUrl = `${slug}.vercel.app`;
      try {
        execSync(
          `vercel alias set ${url} ${cleanUrl} --token=${token}`,
          { encoding: 'utf8', timeout: 30000, stdio: ['pipe', 'pipe', 'pipe'] }
        );
        console.log(`[deploy] ✓ Live: https://${cleanUrl}`);
        return `https://${cleanUrl}`;
      } catch (_) {
        // Alias may fail if name is taken — fall back to preview URL
        console.log(`[deploy] Alias unavailable — using: ${url}`);
        return url;
      }
    }

    console.warn(`[deploy] Deploy ran but URL not found in output. Check Vercel dashboard.`);
    console.warn(`[deploy] Output: ${output.slice(0, 200)}`);
    return null;

  } catch (err) {
    // execSync throws on non-zero exit code
    // stderr is in err.stderr, stdout in err.stdout
    const output = (err.stdout || '') + (err.stderr || '');

    // Sometimes Vercel exits non-zero but still deployed — try to extract URL
    const url = extractVercelUrl(output);
    if (url) {
      const cleanUrl = `${slug}.vercel.app`;
      try {
        execSync(
          `vercel alias set ${url} ${cleanUrl} --token=${token}`,
          { encoding: 'utf8', timeout: 30000, stdio: ['pipe', 'pipe', 'pipe'] }
        );
        console.log(`[deploy] ✓ Live (with warnings): https://${cleanUrl}`);
        return `https://${cleanUrl}`;
      } catch (_) {
        console.log(`[deploy] ✓ Live (with warnings): ${url}`);
        return url;
      }
    }

    console.error(`[deploy] Failed for "${name}": ${err.message.slice(0, 200)}`);

    // Common error hints
    if (output.includes('not found') || output.includes('command not found')) {
      console.error('[deploy] Vercel CLI not installed. Run: npm install -g vercel');
    } else if (output.includes('token') || output.includes('auth')) {
      console.error('[deploy] Token invalid. Check VERCEL_TOKEN in .env');
    }

    return null;
  }
}

// ── Extract Vercel URL from CLI output ────────────────────────────────────
function extractVercelUrl(output) {
  const match = (output || '').match(/https:\/\/[a-zA-Z0-9-]+\.vercel\.app/);
  return match ? match[0] : null;
}

module.exports = { deployDemo };