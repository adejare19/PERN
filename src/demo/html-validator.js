'use strict';

// ── HTML Validator ─────────────────────────────────────────────────────────
// Lightweight sanity checks for GPT-generated HTML pages.
// Goal: catch broken/truncated/malformed output BEFORE it reaches the user,
// so the pipeline can fall back to the template instead of shipping garbage.
//
// This is NOT a full HTML parser — it's fast heuristic checks that catch
// the failure modes actually seen from LLM-generated HTML:
//   - truncated output (cut off mid-tag)
//   - missing critical structural tags
//   - unclosed <style> or <script> blocks
//   - unresolved template placeholders left in output
//   - suspiciously short output
//   - basic tag balance for the big structural elements

const REQUIRED_TAGS = ['<!DOCTYPE html', '<html', '<head', '<body', '</html>', '</body>'];

const STRUCTURAL_TAGS = ['html', 'head', 'body', 'style', 'head', 'nav', 'footer'];

function validateHtml(html, opts = {}) {
  const errors = [];
  const minLength = opts.minLength || 3000; // a real page is always bigger than this

  if (!html || typeof html !== 'string') {
    return { valid: false, errors: ['HTML is empty or not a string'] };
  }

  // 1. Minimum length — catches truncated/empty responses
  if (html.length < minLength) {
    errors.push(`HTML too short (${html.length} chars, expected ${minLength}+) — likely truncated`);
  }

  // 2. Required structural tags present
  for (const tag of REQUIRED_TAGS) {
    if (!html.includes(tag)) {
      errors.push(`Missing required tag: ${tag}`);
    }
  }

  // 3. Balanced critical tags — opening count must equal closing count
  for (const tag of ['html', 'head', 'body', 'nav', 'footer', 'style']) {
    const openCount  = countOccurrences(html, new RegExp(`<${tag}[ >]`, 'gi'));
    const closeCount = countOccurrences(html, new RegExp(`</${tag}>`, 'gi'));
    if (openCount !== closeCount) {
      errors.push(`Unbalanced <${tag}> tags: ${openCount} opening vs ${closeCount} closing`);
    }
  }

  // 4. <style> block must be closed and non-trivial
  const styleOpen  = html.indexOf('<style');
  const styleClose = html.indexOf('</style>');
  if (styleOpen !== -1 && styleClose === -1) {
    errors.push('Unclosed <style> block — output likely truncated mid-CSS');
  }
  if (styleOpen !== -1 && styleClose !== -1 && (styleClose - styleOpen) < 200) {
    errors.push('<style> block suspiciously small — likely truncated');
  }

  // 5. No unresolved template placeholders ({{VAR}}) should remain
  const placeholderMatches = html.match(/\{\{[A-Z0-9_]+\}\}/g);
  if (placeholderMatches && placeholderMatches.length > 0) {
    errors.push(`Unresolved placeholders found: ${[...new Set(placeholderMatches)].slice(0, 5).join(', ')}`);
  }

  // 6. Output shouldn't contain markdown code fences (GPT sometimes wraps output)
  if (html.trim().startsWith('```') || html.includes('```html')) {
    errors.push('Output contains markdown code fences — GPT wrapped the HTML in a code block');
  }

  // 7. Output shouldn't contain obvious GPT chatter before/after the HTML
  const beforeDoctype = html.split('<!DOCTYPE')[0].trim();
  if (beforeDoctype.length > 50) {
    errors.push(`Content found before <!DOCTYPE> (${beforeDoctype.length} chars) — likely GPT explanation text`);
  }

  // 8. Must contain at least one <img> tag with a real src (not empty)
  const imgTags = html.match(/<img[^>]*src=["']([^"']*)["']/gi) || [];
  const emptyImgSrcs = imgTags.filter(tag => /src=["']\s*["']/.test(tag));
  if (emptyImgSrcs.length > 0) {
    errors.push(`${emptyImgSrcs.length} <img> tag(s) with empty src`);
  }
  if (imgTags.length === 0) {
    errors.push('No <img> tags found — page likely missing visual content');
  }

  // 9. Must have a viewport meta tag (mobile responsiveness signal)
  if (!html.includes('viewport')) {
    errors.push('Missing viewport meta tag — page may not be mobile-responsive');
  }

  // 10. CSS custom properties from design tokens should be present
  //     (confirms GPT actually used the design tokens, not generic defaults)
  if (opts.expectedTokens) {
    const missingTokens = opts.expectedTokens.filter(token => !html.includes(token));
    if (missingTokens.length > 0) {
      errors.push(`Design tokens not used in output: ${missingTokens.join(', ')}`);
    }
  }

  return {
    valid:  errors.length === 0,
    errors,
    length: html.length,
  };
}

function countOccurrences(str, regex) {
  const matches = str.match(regex);
  return matches ? matches.length : 0;
}

// ── Cleanup helper ─────────────────────────────────────────────────────────
// Strips common GPT wrapping artifacts before validation/use.
// Run this BEFORE validateHtml() — fixes minor issues that don't need a full retry.

function cleanGeneratedHtml(raw) {
  let html = raw.trim();

  // Strip markdown code fences if present
  html = html.replace(/^```html\s*/i, '');
  html = html.replace(/^```\s*/i, '');
  html = html.replace(/```\s*$/i, '');

  // Strip any text before <!DOCTYPE
  const doctypeIndex = html.indexOf('<!DOCTYPE');
  if (doctypeIndex > 0) {
    html = html.slice(doctypeIndex);
  }

  // Strip any text after </html>
  const htmlCloseIndex = html.lastIndexOf('</html>');
  if (htmlCloseIndex !== -1) {
    html = html.slice(0, htmlCloseIndex + '</html>'.length);
  }

  return html.trim();
}

module.exports = { validateHtml, cleanGeneratedHtml };
