'use strict';

// ── API CONFIG ────────────────────────────────────────────────────────────
// Add new endpoints here — nowhere else needs to change
const API = {
  stats:        '/api/stats',
  opportunities:'/api/opportunities',
  feedback:     '/api/feedback',
  profile:      (id) => `/api/profile/${id}`,
  outreach:     '/api/outreach',
  outreachById: (id) => `/api/outreach/${id}`,
  outreachSent: (id) => `/api/outreach/${id}/sent`,
  runStep:      (step) => `/api/run/${step}`,
  runStatus:    '/api/run/status',
  runStream:    '/api/run/stream',
  manualLead:   '/api/lead/manual',
};

// ── STATE ─────────────────────────────────────────────────────────────────
let allOpportunities = [];
let stats = {};
let currentFilter = 'all';
let currentView   = 'opportunities';

// ── INIT ──────────────────────────────────────────────────────────────────
async function init() {
  showSkeletons();
  setupNav();
  setupFilters();
  setupModal();
  setupThemeToggle();
  setupRefresh();
  setupRunner();
  setupManualInput();
  await Promise.all([loadStats(), loadOpportunities(), loadOutreach()]);
}

// ── THEME ─────────────────────────────────────────────────────────────────
function setupThemeToggle() {
  const saved = localStorage.getItem('pern-theme') || 'dark';
  applyTheme(saved);

  document.getElementById('theme-toggle').addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    localStorage.setItem('pern-theme', next);
  });
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  document.getElementById('theme-label').textContent = theme === 'dark' ? 'Dark mode' : 'Light mode';
}

// ── SKELETONS ─────────────────────────────────────────────────────────────
function showSkeletons() {
  const grid = document.getElementById('leads-grid');
  grid.innerHTML = Array(5).fill(0).map(() => `
    <div class="lead-card-skeleton">
      <div style="flex:1">
        <div class="sk-line skeleton" style="width:40%;height:14px;margin-bottom:10px"></div>
        <div class="sk-line skeleton" style="width:28%;height:10px;margin-bottom:14px"></div>
        <div class="sk-line skeleton" style="width:65%;height:10px;margin-bottom:8px"></div>
        <div style="display:flex;gap:6px;margin-top:10px">
          <div class="skeleton" style="width:70px;height:24px;border-radius:6px"></div>
          <div class="skeleton" style="width:90px;height:24px;border-radius:6px"></div>
        </div>
      </div>
      <div style="display:flex;flex-direction:column;align-items:flex-end;gap:8px;min-width:72px">
        <div class="skeleton" style="width:48px;height:36px;border-radius:4px"></div>
        <div class="skeleton" style="width:36px;height:10px;border-radius:4px"></div>
        <div class="skeleton" style="width:52px;height:28px;border-radius:4px"></div>
      </div>
    </div>`).join('');
}

// ── DATA LOADERS ──────────────────────────────────────────────────────────
async function loadStats() {
  try {
    const data = await fetch(API.stats).then(r => r.json());
    stats = data;
    updateStatCards(data);
  } catch (err) {
    console.warn('Stats load failed:', err);
  }
}

function updateStatCards(data) {
  const total    = data.total_leads     || 0;
  const audited  = data.audited         || 0;
  const high     = data.high_tier       || 0;
  const demos    = data.demos_generated || 0;
  const outreach = data.total_outreach  || 0;
  const replies  = data.replies         || 0;

  setText('s-leads',    total);
  setText('s-audited',  audited);
  setText('s-high',     high);
  setText('s-demos',    demos);
  setText('s-outreach', outreach);
  setText('s-replies',  replies);

  // Trend lines
  const auditPct = total ? Math.round((audited / total) * 100) : 0;
  setText('s-leads-trend',    'Total discovered');
  setText('s-audited-trend',  `${auditPct}% of leads`);
  setText('s-high-trend',     total ? `${Math.round((high/total)*100)}% of leads` : 'Priority leads');
  setText('s-demos-trend',    high  ? `${Math.round((demos/high)*100)}% of high tier` : 'Ready to send');
  setText('s-outreach-trend', demos ? `${Math.round((outreach/demos)*100)}% of demos` : 'Messages sent');

  const replyRate = outreach ? Math.round((replies / outreach) * 100) : 0;
  const replyEl = document.getElementById('s-replies-trend');
  if (replyEl) {
    replyEl.textContent = outreach ? `${replyRate}% reply rate` : 'Responses';
    replyEl.className = 'stat-trend ' + (replyRate > 20 ? 'up' : replyRate > 0 ? 'neutral' : 'neutral');
  }

  // High badge in nav
  const badge = document.getElementById('nav-high-count');
  if (badge) {
    badge.textContent = high;
    badge.style.display = high > 0 ? 'flex' : 'none';
  }
}

async function loadOpportunities() {
  try {
    allOpportunities = await fetch(API.opportunities).then(r => r.json());
  } catch (err) {
    console.warn('Opportunities load failed:', err);
    allOpportunities = [];
  }
  renderOpportunities();
  renderAnalytics();
  renderPipeline();
  renderDemos();
  renderOutreach();
}

// ── OPPORTUNITIES VIEW ────────────────────────────────────────────────────
function renderOpportunities() {
  const grid = document.getElementById('leads-grid');
  const filtered = currentFilter === 'all'
    ? allOpportunities
    : allOpportunities.filter(o => o.tier === currentFilter);

  updateSubtitle(filtered.length);

  if (!filtered.length) {
    grid.innerHTML = '<div class="empty-state">No opportunities yet. Run <code>node run.js</code> to start.</div>';
    return;
  }

  grid.innerHTML = filtered.map(o => {
    const noSite = !o.website;

    const websiteLine = noSite
      ? `<span class="no-website">🚫 No website</span>`
      : `<a class="lead-url" href="${esc(o.website)}" target="_blank" onclick="event.stopPropagation()">${esc(o.website)}</a>`;

    // Build meta items with dot separators
    const metaItems = [
      o.address ? esc(o.address.split(',').slice(-2).join(',').trim()) : null,
      o.google_rating ? `⭐ ${o.google_rating}` : null,
      o.has_console_errors ? '⚠ JS errors' : null,
      !o.mobile_friendly && !noSite ? '📵 Not mobile' : null,
    ].filter(Boolean);

    const metaHtml = metaItems.map((item, i) =>
      i === 0 ? item : `<span class="lead-meta-dot"></span>${item}`
    ).join('');

    const tags = (o.reasons || []).slice(0, 3).map(r =>
      `<span class="tag">${esc(r)}</span>`
    ).join('');

    const demoBtn = o.has_demo
      ? `<a class="btn-demo" href="${esc(o.demo_url)}" target="_blank" onclick="event.stopPropagation()">👁 View Demo</a>${o.vercel_url ? `<a class="btn-vercel" href="${esc(o.vercel_url)}" target="_blank" onclick="event.stopPropagation()" title="Live Vercel URL">🔗 ${esc(o.vercel_url.replace('https://',''))}</a>` : ''}`
      : '';

    // Color-coded mini scores
    const scoreClass = (v) => v == null ? '' : v >= 70 ? 'good' : v >= 50 ? 'ok' : 'bad';
    const miniScores = noSite
      ? `<div style="font-size:10px;color:var(--text-3)">No site data</div>`
      : `
        <div class="mini-score-row">
          <span class="mini-score-label">Perf</span>
          <span class="mini-score-val ${scoreClass(o.performance_score)}">${o.performance_score ?? '—'}</span>
        </div>
        <div class="mini-score-row">
          <span class="mini-score-label">A11y</span>
          <span class="mini-score-val ${scoreClass(o.accessibility_score)}">${o.accessibility_score ?? '—'}</span>
        </div>
        <div class="mini-score-row">
          <span class="mini-score-label">SEO</span>
          <span class="mini-score-val ${scoreClass(o.seo_score)}">${o.seo_score ?? '—'}</span>
        </div>`;

    return `
    <div class="lead-card tier-${esc(o.tier)}" data-id="${o.id}" onclick="openModal(${o.id})">
      <div>
        <div class="lead-name">
          ${esc(o.name)}
          ${o.has_demo ? '<span class="badge-has-demo">Demo Ready</span>' : ''}
        </div>
        ${websiteLine}
        <div class="lead-meta">${metaHtml}</div>
        <div class="lead-tags">${tags}</div>
        <div class="lead-actions" onclick="event.stopPropagation()">
          ${demoBtn}
          <button class="btn-outreach" onclick="quickFeedback(${o.id}, event)">+ Log Outreach</button>
        </div>
      </div>
      <div class="lead-right">
        <div class="score-num">${o.score}</div>
        <div class="tier-badge">${esc(o.tier)}</div>
        <div class="mini-scores">${miniScores}</div>
      </div>
    </div>`;
  }).join('');
}

function updateSubtitle(count) {
  const el = document.getElementById('view-subtitle');
  if (!el) return;
  const label = currentFilter === 'all' ? 'All leads' : `${currentFilter.charAt(0).toUpperCase() + currentFilter.slice(1)} tier`;
  el.textContent = `${label} · ${count} result${count !== 1 ? 's' : ''}`;
}

// ── ANALYTICS VIEW ────────────────────────────────────────────────────────
function renderAnalytics() {
  // Score distribution
  const buckets = { '80–100': 0, '60–79': 0, '40–59': 0, '20–39': 0, '0–19': 0 };
  const colors  = { '80–100': '#F05252', '60–79': '#F59E0B', '40–59': '#3B82F6', '20–39': '#7D8FA0', '0–19': '#3D4F60' };
  allOpportunities.forEach(o => {
    if      (o.score >= 80) buckets['80–100']++;
    else if (o.score >= 60) buckets['60–79']++;
    else if (o.score >= 40) buckets['40–59']++;
    else if (o.score >= 20) buckets['20–39']++;
    else                    buckets['0–19']++;
  });
  const maxBucket = Math.max(...Object.values(buckets), 1);
  document.getElementById('chart-score').innerHTML = Object.entries(buckets).map(([label, count]) => `
    <div class="bar-row">
      <div class="bar-label">${label}</div>
      <div class="bar-track">
        <div class="bar-fill" style="width:${(count/maxBucket)*100}%;background:${colors[label]}"></div>
      </div>
      <div class="bar-count">${count}</div>
    </div>`).join('');

  // Funnel
  const total    = stats.total_leads     || 0;
  const audited  = stats.audited         || 0;
  const scored   = stats.scored          || 0;
  const demos    = stats.demos_generated || 0;
  const outreach = stats.total_outreach  || 0;
  const replies  = stats.replies         || 0;

  document.getElementById('funnel').innerHTML = [
    ['Leads Found',   total,    '#E6EDF3'],
    ['Audited',       audited,  '#3B82F6'],
    ['Scored',        scored,   '#F59E0B'],
    ['Demos Built',   demos,    '#10B981'],
    ['Outreach Sent', outreach, '#F97316'],
    ['Replied',       replies,  '#F05252'],
  ].map(([label, val, color]) => `
    <div class="funnel-step">
      <span class="funnel-label">${label}</span>
      <span class="funnel-val" style="color:${color}">${val}</span>
    </div>`).join('');

  // Top issues
  const issueCounts = {};
  allOpportunities.forEach(o => {
    (o.reasons || []).forEach(r => { issueCounts[r] = (issueCounts[r] || 0) + 1; });
  });
  const topIssues = Object.entries(issueCounts).sort((a, b) => b[1] - a[1]).slice(0, 6);
  document.getElementById('issue-list').innerHTML = topIssues.length
    ? topIssues.map(([issue, count]) => `
        <div class="issue-item">
          <span class="issue-label">${esc(issue)}</span>
          <span class="issue-count">${count}</span>
        </div>`).join('')
    : '<div class="empty-state">No audit data yet</div>';
}

// ── PIPELINE VIEW ─────────────────────────────────────────────────────────
async function renderPipeline() {
  let feedback = [];
  try {
    feedback = await fetch(API.feedback).then(r => r.json());
  } catch (_) {}

  const feedbackByLead = {};
  feedback.forEach(f => { feedbackByLead[f.lead_id] = f.outcome; });

  const cols = { not_contacted: [], contacted: [], replied: [], closed: [] };
  allOpportunities.filter(o => o.tier !== 'low').forEach(o => {
    const outcome = feedbackByLead[o.id];
    if      (outcome === 'replied')                              cols.replied.push(o);
    else if (outcome === 'closed')                               cols.closed.push(o);
    else if (outcome === 'contacted' || outcome === 'ignored')   cols.contacted.push(o);
    else                                                         cols.not_contacted.push(o);
  });

  // Update column count badges
  const colKeys = ['not_contacted', 'contacted', 'replied', 'closed'];
  colKeys.forEach((key, i) => {
    const el = document.getElementById(`pc-${i}`);
    if (el) el.textContent = cols[key].length;
  });

  document.getElementById('pipeline-board').innerHTML = colKeys.map(colKey => `
    <div class="pipeline-col">
      ${cols[colKey].map(o => `
        <div class="pipeline-card" onclick="openModal(${o.id})">
          <div class="pipeline-card-name">${esc(o.name)}</div>
          <div class="pipeline-card-meta">${o.score}/100 · ${esc(o.tier)}</div>
          ${feedbackByLead[o.id]
            ? `<span class="pipeline-card-outcome outcome-${esc(feedbackByLead[o.id])}">${esc(feedbackByLead[o.id])}</span>`
            : ''}
        </div>`).join('')}
      ${cols[colKey].length === 0 ? '<div class="empty-state" style="padding:20px 0">Empty</div>' : ''}
    </div>`).join('');
}

// ── DEMOS VIEW ────────────────────────────────────────────────────────────
function renderDemos() {
  const withDemos = allOpportunities.filter(o => o.has_demo);
  const grid = document.getElementById('demos-grid');
  if (!withDemos.length) {
    grid.innerHTML = '<div class="empty-state">No demos yet. Run <code>node run.js demo all</code></div>';
    return;
  }
  grid.innerHTML = withDemos.map(o => `
    <div class="demo-card">
      <div class="demo-preview">
        <iframe src="${esc(o.demo_url)}" title="${esc(o.name)} demo" loading="lazy"></iframe>
      </div>
      <div class="demo-info">
        <div class="demo-name">${esc(o.name)}</div>
        <div class="demo-meta">${esc(o.tier.toUpperCase())} · Score ${o.score}</div>
        <a class="demo-link" href="${esc(o.demo_url)}" target="_blank">Open Demo →</a>
      </div>
    </div>`).join('');
}

// ── MODAL ─────────────────────────────────────────────────────────────────
function setupModal() {
  document.getElementById('modal-close').addEventListener('click', closeModal);
  document.getElementById('modal-backdrop').addEventListener('click', e => {
    if (e.target === document.getElementById('modal-backdrop')) closeModal();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
}

async function openModal(id) {
  const o = allOpportunities.find(x => x.id === id);
  if (!o) return;

  // Fetch profile — non-blocking, graceful fail
  let profileHtml = '';
  try {
    const p = await fetch(API.profile(id)).then(r => r.json());
    if (p && p.type) {
      profileHtml = `
        <div class="modal-section">
          <div class="modal-section-title">Business Profile</div>
          <div class="modal-profile">
            ${[['Type', p.type], ['Audience', p.audience], ['Pricing', p.pricing],
               ['Style', p.style], ['Context', p.context],
               ['Confidence', `${Math.round((p.confidence?.overall || 0) * 100)}%`]]
              .map(([k, v]) => `
                <div class="modal-profile-item">
                  <div class="modal-profile-key">${k}</div>
                  <div class="modal-profile-val">${v || '—'}</div>
                </div>`).join('')}
          </div>
        </div>`;
    }
  } catch (_) {}

  const noSite = !o.website;
  const scoreColor = (v) => v == null ? 'var(--text-2)' : v >= 70 ? 'var(--green)' : v >= 50 ? 'var(--amber)' : 'var(--red)';

  document.getElementById('modal-content').innerHTML = `
    <div class="modal-name">${esc(o.name)}</div>
    ${noSite
      ? '<div class="no-website" style="margin-bottom:16px">🚫 No website found</div>'
      : `<a class="modal-url" href="${esc(o.website)}" target="_blank">${esc(o.website)}</a>`}

    ${!noSite ? `
    <div class="modal-section">
      <div class="modal-section-title">Audit Scores</div>
      <div class="modal-scores">
        ${[['Performance', o.performance_score], ['Accessibility', o.accessibility_score], ['SEO', o.seo_score]]
          .map(([k, v]) => `
            <div class="modal-score-item">
              <div class="modal-score-val" style="color:${scoreColor(v)}">${v ?? '—'}</div>
              <div class="modal-score-key">${k}</div>
            </div>`).join('')}
      </div>
    </div>` : ''}

    <div class="modal-section">
      <div class="modal-section-title">Why This Lead?</div>
      <div class="modal-reasons">
        ${(o.reasons || []).map(r => `<span class="modal-reason">${esc(r)}</span>`).join('')}
      </div>
    </div>

    ${profileHtml}

    <div class="modal-actions">
      ${o.has_demo ? `<a class="modal-btn modal-btn-primary" href="${esc(o.demo_url)}" target="_blank">View Demo</a>` : ''}
      ${o.vercel_url ? `<div class="modal-vercel-url"><span class="modal-vercel-label">🔗 Live URL</span><a href="${esc(o.vercel_url)}" target="_blank" class="modal-vercel-link">${esc(o.vercel_url)}</a><button onclick="navigator.clipboard.writeText('${esc(o.vercel_url)}');this.textContent='Copied!';setTimeout(()=>this.textContent='Copy',1500)" class="btn-copy" style="margin-left:8px">Copy</button></div>` : ''}
      <select class="feedback-select" onchange="logFeedback(${o.id}, this.value)">
        <option value="">Log outreach status...</option>
        <option value="contacted">Contacted</option>
        <option value="replied">Replied ✓</option>
        <option value="closed">Closed 🎉</option>
        <option value="ignored">No response</option>
      </select>
    </div>

    <div id="modal-outreach-section"></div>`;

  // Load outreach messages for this lead async
  loadModalOutreach(o.id);

  document.getElementById('modal-backdrop').classList.add('open');
}

function closeModal() {
  document.getElementById('modal-backdrop').classList.remove('open');
}

async function loadModalOutreach(leadId) {
  try {
    const msgs = await fetch(API.outreachById(leadId)).then(r => r.json());
    const section = document.getElementById('modal-outreach-section');
    if (!section) return;

    if (!msgs.length) {
      section.innerHTML = `
        <div class="modal-section">
          <div class="modal-section-title">Outreach</div>
          <div class="empty-state" style="padding:12px 0">
            No messages yet — run <code>node run.js outreach ${leadId}</code>
          </div>
        </div>`;
      return;
    }

    section.innerHTML = `
      <div class="modal-section">
        <div class="modal-section-title">Outreach Sequence · ${msgs[0]?.channel === 'whatsapp' ? '💬 WhatsApp' : '✉️ Email'}</div>
        ${msgs.sort((a, b) => a.day - b.day).map(msg => `
          <div class="modal-outreach-msg ${msg.sent ? 'sent' : ''}">
            <div class="modal-outreach-header">
              <span class="outreach-day">Day ${msg.day}</span>
              ${msg.subject ? `<em style="color:var(--text-2);font-size:11px">${esc(msg.subject)}</em>` : ''}
              ${msg.sent ? '<span class="outreach-sent-badge">✓ Sent</span>' : ''}
            </div>
            <div class="modal-outreach-body">${esc(msg.body)}</div>
            ${!msg.sent ? `
              <button class="btn-copy" style="margin-top:8px"
                onclick="copyMessage(${msg.id}, ${leadId}, ${msg.day}, this)">
                Copy message
              </button>` : ''}
          </div>`).join('')}
      </div>`;
  } catch (_) {}
}

// ── FEEDBACK ──────────────────────────────────────────────────────────────
async function logFeedback(leadId, outcome) {
  if (!outcome) return;
  try {
    await fetch(API.feedback, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lead_id: leadId, outcome }),
    });
  } catch (err) {
    console.warn('Feedback save failed:', err);
  }
  closeModal();
  await Promise.all([loadStats(), loadOpportunities()]);
}

async function quickFeedback(leadId, event) {
  event.stopPropagation();
  const outcome = prompt('Log status: contacted / replied / closed / ignored');
  if (!outcome) return;
  try {
    await fetch(API.feedback, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lead_id: leadId, outcome }),
    });
  } catch (err) {
    console.warn('Feedback save failed:', err);
  }
  await Promise.all([loadStats(), loadOpportunities()]);
}

// ── OUTREACH VIEW ─────────────────────────────────────────────────────────
let allOutreach = [];

async function loadOutreach() {
  try {
    allOutreach = await fetch(API.outreach).then(r => r.json());
    renderOutreach();

    // Update nav badge with count of leads that have sequences
    const uniqueLeads = new Set(allOutreach.map(o => o.lead_id)).size;
    const badge = document.getElementById('nav-outreach-count');
    if (badge) {
      badge.textContent = uniqueLeads;
      badge.style.display = uniqueLeads > 0 ? 'flex' : 'none';
    }
  } catch (err) {
    console.warn('Outreach load failed:', err);
    allOutreach = [];
  }
}

function renderOutreach() {
  const container = document.getElementById('outreach-container');
  if (!container) return;

  if (!allOutreach.length) {
    container.innerHTML = `
      <div class="empty-state">
        No outreach sequences yet.<br>
        Run <code>node run.js outreach all</code> to generate messages.
      </div>`;
    return;
  }

  // Group by lead
  const byLead = {};
  allOutreach.forEach(msg => {
    if (!byLead[msg.lead_id]) {
      byLead[msg.lead_id] = {
        id:     msg.lead_id,
        name:   msg.name,
        tier:   msg.tier,
        score:  msg.score,
        market: msg.market,
        channel: msg.channel,
        demoUrl: msg.demo_url,
        rating: msg.google_rating,
        msgs:   [],
      };
    }
    byLead[msg.lead_id].msgs.push(msg);
  });

  const leads = Object.values(byLead).sort((a, b) => b.score - a.score);

  container.innerHTML = leads.map(lead => {
    const channelIcon = lead.channel === 'whatsapp' ? '💬' : '✉️';
    const marketLabel = lead.market === 'lagos' ? 'Lagos · WhatsApp' : 'UK/US · Email';

    const messages = lead.msgs.sort((a, b) => a.day - b.day).map(msg => `
      <div class="outreach-msg ${msg.sent ? 'sent' : ''}">
        <div class="outreach-msg-header">
          <span class="outreach-day">Day ${msg.day}</span>
          ${msg.subject ? `<span class="outreach-subject">${esc(msg.subject)}</span>` : ''}
          <div class="outreach-msg-actions">
            ${msg.sent
              ? '<span class="outreach-sent-badge">✓ Sent</span>'
              : `<button class="btn-copy" onclick="copyMessage(${msg.id}, ${lead.id}, ${msg.day}, this)">Copy</button>`
            }
          </div>
        </div>
        <div class="outreach-body">${esc(msg.body)}</div>
      </div>`).join('');

    return `
      <div class="outreach-lead-card tier-${esc(lead.tier)}">
        <div class="outreach-lead-header">
          <div class="outreach-lead-info">
            <div class="outreach-lead-name">${esc(lead.name)}</div>
            <div class="outreach-lead-meta">
              ${lead.rating ? `⭐ ${lead.rating} · ` : ''}
              ${channelIcon} ${marketLabel} ·
              <span class="tier-badge">${esc(lead.tier)}</span>
            </div>
          </div>
          ${lead.demoUrl
            ? `<a class="btn-demo" href="${esc(lead.demoUrl)}" target="_blank">View Demo →</a>`
            : '<span class="no-demo-badge">No demo yet</span>'
          }
        </div>
        <div class="outreach-messages">${messages}</div>
      </div>`;
  }).join('');
}

async function copyMessage(msgId, leadId, day, btn) {
  const msg = allOutreach.find(m => m.id === msgId);
  if (!msg) return;

  try {
    await navigator.clipboard.writeText(msg.body);
    btn.textContent = 'Copied!';
    btn.classList.add('copied');

    // Mark as sent in DB
    await fetch(API.outreachSent(leadId), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ day }),
    });

    // Update local state
    const local = allOutreach.find(m => m.id === msgId);
    if (local) local.sent = 1;

    setTimeout(() => {
      btn.textContent = 'Copy';
      btn.classList.remove('copied');
      renderOutreach();
    }, 1500);

  } catch (err) {
    console.warn('Copy failed:', err);
    btn.textContent = 'Failed';
    setTimeout(() => { btn.textContent = 'Copy'; }, 1500);
  }
}

// ── NAVIGATION ────────────────────────────────────────────────────────────
function setupNav() {
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', e => {
      e.preventDefault();
      switchView(item.dataset.view);
    });
  });
}

function switchView(view) {
  currentView = view;
  document.querySelectorAll('.nav-item').forEach(i =>
    i.classList.toggle('active', i.dataset.view === view));
  document.querySelectorAll('.view').forEach(v =>
    v.classList.toggle('active', v.id === `view-${view}`));

  const titles = { opportunities: 'Opportunities', analytics: 'Analytics', pipeline: 'Pipeline', demos: 'Demos', outreach: 'Outreach', runner: 'Run Pipeline' };
  document.getElementById('view-title').textContent = titles[view] || view;
  document.getElementById('topbar-filters').style.display = view === 'opportunities' ? 'flex' : 'none';

  // Reset subtitle for non-opportunities views
  const subtitle = document.getElementById('view-subtitle');
  if (subtitle && view !== 'opportunities') subtitle.textContent = '';
}

function setupFilters() {
  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentFilter = btn.dataset.tier;
      renderOpportunities();
    });
  });
}

// ── REFRESH ───────────────────────────────────────────────────────────────
function setupRefresh() {
  document.getElementById('refresh-btn').addEventListener('click', async () => {
    showSkeletons();
    await Promise.all([loadStats(), loadOpportunities()]);
  });
}

// ── PIPELINE RUNNER ───────────────────────────────────────────────────────

const STEPS = [
  { id: 'discover', label: 'Discover',  icon: '🔍', desc: 'Pull businesses from Google Maps via Apify' },
  { id: 'enrich',   label: 'Enrich',    icon: '🔬', desc: 'Deep scrape each business website with Firecrawl' },
  { id: 'analyze',  label: 'Analyze',   icon: '📊', desc: 'Lighthouse audit — performance, SEO, mobile' },
  { id: 'score',    label: 'Score',     icon: '🎯', desc: 'Tier leads HIGH / MEDIUM / LOW by opportunity' },
  { id: 'demo',     label: 'Demo + Deploy', icon: '🚀', desc: 'Generate demos and deploy live to Vercel' },
  { id: 'outreach', label: 'Outreach',  icon: '✉️', desc: 'Generate 3-message sequences per lead' },
  { id: 'cleanup',  label: 'Cleanup',   icon: '🗑️', desc: 'Wipe all data and start fresh', danger: true },
];

let runnerState   = {}; // { stepId: 'idle' | 'running' | 'done' | 'error' }
let activeSSE     = null;

function setupRunner() {
  renderStepList();
  connectSSE();
  document.getElementById('console-clear').addEventListener('click', () => {
    document.getElementById('console-body').innerHTML =
      '<div class="console-line muted">Console cleared.</div>';
  });
}

function renderStepList() {
  const list = document.getElementById('step-list');
  if (!list) return;

  list.innerHTML = STEPS.map(step => {
    const state  = runnerState[step.id] || 'idle';
    const isDanger = step.danger;
    return `
      <div class="step-row ${isDanger ? 'step-danger' : ''}" id="step-row-${step.id}">
        <div class="step-info">
          <span class="step-icon">${step.icon}</span>
          <div class="step-text">
            <div class="step-label">${step.label}</div>
            <div class="step-desc">${step.desc}</div>
          </div>
        </div>
        <div class="step-right">
          <span class="step-status step-status-${state}" id="step-status-${step.id}">
            ${stateLabel(state)}
          </span>
          <button
            class="step-btn ${isDanger ? 'step-btn-danger' : ''}"
            id="step-btn-${step.id}"
            onclick="runStep('${step.id}')"
            ${state === 'running' ? 'disabled' : ''}
          >
            ${state === 'running' ? 'Running...' : isDanger ? 'Run' : 'Run'}
          </button>
        </div>
      </div>`;
  }).join('');
}

function stateLabel(state) {
  return { idle: 'Idle', running: '● Running', done: '✓ Done', error: '✗ Error' }[state] || 'Idle';
}

async function runStep(stepId) {
  if (stepId === 'cleanup') {
    if (!confirm('⚠️ This will delete ALL leads, audits, scores, demos and outreach data.\n\nAre you sure?')) return;
  }

  try {
    const res = await fetch(API.runStep(stepId), { method: 'POST' });
    if (!res.ok) {
      const err = await res.json();
      appendLog(`❌ Could not start ${stepId}: ${err.error}`, 'error');
      return;
    }
    appendLog(`▶ Starting: ${stepId}`, 'info');
  } catch (err) {
    appendLog(`❌ Network error: ${err.message}`, 'error');
  }
}

function connectSSE() {
  if (activeSSE) activeSSE.close();

  activeSSE = new EventSource(API.runStream);

  activeSSE.onmessage = (e) => {
    try {
      const msg = JSON.parse(e.data);
      handleSSEMessage(msg);
    } catch (_) {}
  };

  activeSSE.onerror = () => {
    setTimeout(connectSSE, 3000); // reconnect on drop
  };
}

function handleSSEMessage(msg) {
  switch (msg.type) {
    case 'status':
      if (msg.step) setStepState(msg.step, 'running');
      break;

    case 'start':
      setStepState(msg.step, 'running');
      appendLog(`▶ ${msg.step} started`, 'info');
      break;

    case 'log':
      appendLog(msg.line);
      break;

    case 'done':
      setStepState(msg.step, msg.success ? 'done' : 'error');
      appendLog(
        msg.success ? `✓ ${msg.step} completed` : `✗ ${msg.step} failed (exit ${msg.code})`,
        msg.success ? 'success' : 'error'
      );
      // Refresh data after step completes
      setTimeout(() => Promise.all([loadStats(), loadOpportunities(), loadOutreach()]), 500);
      break;

    case 'error':
      appendLog(`✗ ${msg.line}`, 'error');
      if (msg.step) setStepState(msg.step, 'error');
      break;
  }
}

function setStepState(stepId, state) {
  runnerState[stepId] = state;

  const statusEl = document.getElementById(`step-status-${stepId}`);
  const btnEl    = document.getElementById(`step-btn-${stepId}`);
  const rowEl    = document.getElementById(`step-row-${stepId}`);

  if (statusEl) {
    statusEl.textContent  = stateLabel(state);
    statusEl.className    = `step-status step-status-${state}`;
  }
  if (btnEl) {
    btnEl.disabled        = state === 'running';
    btnEl.textContent     = state === 'running' ? 'Running...' : 'Run';
  }
  if (rowEl) {
    rowEl.classList.toggle('step-running', state === 'running');
  }
}

function appendLog(line, type = 'normal') {
  const body = document.getElementById('console-body');
  if (!body) return;

  // Remove placeholder
  const placeholder = body.querySelector('.muted');
  if (placeholder && body.children.length === 1) placeholder.remove();

  const div = document.createElement('div');
  div.className = `console-line ${type}`;
  div.textContent = line;
  body.appendChild(div);

  // Auto-scroll to bottom
  body.scrollTop = body.scrollHeight;

  // Cap at 300 lines to avoid memory bloat
  while (body.children.length > 300) body.removeChild(body.firstChild);
}

// ── MANUAL LEAD INPUT ─────────────────────────────────────────────────────

function setupManualInput() {
  const btn     = document.getElementById('btn-manual-input');
  const backdrop = document.getElementById('manual-modal-backdrop');
  const closeBtn = document.getElementById('manual-modal-close');
  const cancelBtn = document.getElementById('manual-cancel');
  const submitBtn = document.getElementById('manual-submit');
  const input   = document.getElementById('manual-url-input');
  const status  = document.getElementById('manual-status');

  if (!btn) return;

  btn.addEventListener('click', () => {
    backdrop.classList.add('open');
    input.value = '';
    status.textContent = '';
    input.focus();
  });

  const close = () => backdrop.classList.remove('open');
  closeBtn.addEventListener('click', close);
  cancelBtn.addEventListener('click', close);
  backdrop.addEventListener('click', e => { if (e.target === backdrop) close(); });

  submitBtn.addEventListener('click', submitManualLead);
  input.addEventListener('keydown', e => { if (e.key === 'Enter') submitManualLead(); });
}

async function submitManualLead() {
  const input   = document.getElementById('manual-url-input');
  const status  = document.getElementById('manual-status');
  const submitBtn = document.getElementById('manual-submit');
  const url     = input.value.trim();

  if (!url) { status.textContent = 'Please paste a Google Maps URL.'; return; }
  if (!url.includes('google') && !url.includes('goo.gl')) {
    status.textContent = 'That doesn\'t look like a Google Maps URL.';
    return;
  }

  submitBtn.disabled  = true;
  submitBtn.textContent = 'Processing...';
  status.textContent  = '⏳ Fetching business data from Google Maps...';
  status.className    = 'manual-status running';

  // Switch to runner view so user sees logs
  switchView('runner');

  try {
    const res  = await fetch(API.manualLead, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ mapsUrl: url }),
    });

    const data = await res.json();

    if (!res.ok) {
      status.textContent = `❌ ${data.error}`;
      status.className   = 'manual-status error';
      return;
    }

    status.textContent = `✓ Lead added! ID #${data.leadId} — now run Score and Demo.`;
    status.className   = 'manual-status success';

    // Refresh opportunities
    await Promise.all([loadStats(), loadOpportunities()]);

    setTimeout(() => {
      document.getElementById('manual-modal-backdrop').classList.remove('open');
    }, 2000);

  } catch (err) {
    status.textContent = `❌ Network error: ${err.message}`;
    status.className   = 'manual-status error';
  } finally {
    submitBtn.disabled  = false;
    submitBtn.textContent = 'Add to Pipeline';
  }
}

// ── UTILS ─────────────────────────────────────────────────────────────────
function esc(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function setText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

// ── GO ────────────────────────────────────────────────────────────────────
init();