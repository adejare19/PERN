const express = require('express');
const path    = require('path');
const fs      = require('fs');
const config  = require('../../config');
const db      = require('../db');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const { spawn }  = require('child_process');

// ── Pipeline state ────────────────────────────────────────────────────────
let runningStep  = null;
let sseClients   = [];

const STEP_COMMANDS = {
  cleanup:  ['run.js', 'cleanup'],
  discover: ['run.js', 'discover'],
  enrich:   ['run.js', 'enrich'],
  analyze:  ['run.js', 'analyze'],
  score:    ['run.js', 'score'],
  demo:     ['run.js', 'demo',     'all'],
  outreach: ['run.js', 'outreach', 'all'],
};

// ── SSE stream — clients subscribe here ──────────────────────────────────
app.get('/api/run/stream', (req, res) => {
  res.setHeader('Content-Type',  'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection',    'keep-alive');
  res.flushHeaders();

  // Send current status immediately on connect
  res.write(`data: ${JSON.stringify({ type: 'status', step: runningStep })}\n\n`);

  sseClients.push(res);
  req.on('close', () => {
    sseClients = sseClients.filter(c => c !== res);
  });
});

function broadcast(payload) {
  const msg = `data: ${JSON.stringify(payload)}\n\n`;
  sseClients.forEach(c => c.write(msg));
}

// ── Run a pipeline step ───────────────────────────────────────────────────
app.post('/api/run/:step', (req, res) => {
  const { step } = req.params;

  if (!STEP_COMMANDS[step]) {
    return res.status(400).json({ error: `Unknown step: ${step}` });
  }

  if (runningStep) {
    return res.status(409).json({ error: `Step "${runningStep}" is already running` });
  }

  runningStep = step;
  broadcast({ type: 'start', step });
  res.json({ ok: true, step });

  const args    = STEP_COMMANDS[step];
  const child   = spawn('node', args, {
    cwd:   process.cwd(),
    env:   { ...process.env },
    shell: false,
  });

  const onData = (data) => {
    const lines = data.toString().split('\n').filter(l => l.trim());
    lines.forEach(line => broadcast({ type: 'log', step, line }));
  };

  child.stdout.on('data', onData);
  child.stderr.on('data', onData);

  child.on('close', (code) => {
    runningStep = null;
    broadcast({ type: 'done', step, code, success: code === 0 });
  });

  child.on('error', (err) => {
    runningStep = null;
    broadcast({ type: 'error', step, line: `Process error: ${err.message}` });
  });
});

// ── Current status ────────────────────────────────────────────────────────
app.get('/api/run/status', (req, res) => {
  res.json({ running: runningStep });
});

// ── Manual lead input ─────────────────────────────────────────────────────
app.post('/api/lead/manual', async (req, res) => {
  const { mapsUrl } = req.body;
  if (!mapsUrl) return res.status(400).json({ error: 'mapsUrl required' });

  try {
    const { discoverSingle } = require('./src/discovery/apify');
    broadcast({ type: 'log', step: 'manual', line: `[manual] Processing: ${mapsUrl}` });

    const leadId = await discoverSingle(mapsUrl);

    if (!leadId) {
      return res.status(422).json({ error: 'Could not extract lead from that URL' });
    }

    broadcast({ type: 'log', step: 'manual', line: `[manual] ✓ Lead saved — ID #${leadId}` });
    broadcast({ type: 'done', step: 'manual', code: 0, success: true });

    res.json({ ok: true, leadId });
  } catch (err) {
    broadcast({ type: 'error', step: 'manual', line: `[manual] Failed: ${err.message}` });
    res.status(500).json({ error: err.message });
  }
});

// ── Opportunities ─────────────────────────────────────────────────────────
app.get('/api/opportunities', (req, res) => {
  const rows = db.getAllOpportunities.all();
  const opportunities = rows.map(row => ({
    ...row,
    reasons:       JSON.parse(row.reasons || '[]'),
    mobile_friendly:    Boolean(row.mobile_friendly),
    has_console_errors: Boolean(row.has_console_errors),
    has_demo: demoExists(row.name) || !!row.demo_url,
    demo_url: row.demo_url || getDemoPath(row.name),
    vercel_url: row.demo_url || null,
  }));
  res.json(opportunities);
});

// ── Stats ────────────────────────────────────────────────────────────────
app.get('/api/stats', (req, res) => {
  const base = db.getStats.get();

  // Outreach stats from feedback table
  const feedbackStats = db.db_raw(`
    SELECT
      COUNT(*) as total_outreach,
      SUM(CASE WHEN outcome IN ('replied','closed') THEN 1 ELSE 0 END) as replies,
      SUM(CASE WHEN outcome = 'closed' THEN 1 ELSE 0 END) as closed
    FROM demo_feedback
  `);

  // Demo count
  const demosDir = path.join(process.cwd(), 'demos');
  const demoCount = fs.existsSync(demosDir)
    ? fs.readdirSync(demosDir).filter(f => fs.statSync(path.join(demosDir, f)).isDirectory()).length
    : 0;

  res.json({
    ...base,
    demos_generated: demoCount,
    total_outreach:  feedbackStats?.total_outreach || 0,
    replies:         feedbackStats?.replies || 0,
    closed:          feedbackStats?.closed || 0,
    reply_rate:      feedbackStats?.total_outreach > 0
      ? Math.round((feedbackStats.replies / feedbackStats.total_outreach) * 100)
      : 0,
  });
});

// ── Business profiles ────────────────────────────────────────────────────
app.get('/api/profile/:id', (req, res) => {
  const profile = db.getProfile.get(parseInt(req.params.id));
  if (!profile) return res.status(404).json({ error: 'No profile' });
  res.json({
    ...profile,
    confidence: JSON.parse(profile.confidence_json || '{}'),
    insights:   JSON.parse(profile.insights_json || '[]'),
    flags:      JSON.parse(profile.flags_json || '[]'),
  });
});

// ── Outreach sequences ───────────────────────────────────────────────────
app.get('/api/outreach/:id', (req, res) => {
  const rows = db.getOutreach.all(parseInt(req.params.id));
  res.json(rows || []);
});

app.get('/api/outreach', (req, res) => {
  const rows = db.db_raw(`
    SELECT os.*, l.name, l.demo_url, l.google_rating, o.tier, o.score
    FROM outreach_sequences os
    JOIN leads l ON l.id = os.lead_id
    JOIN opportunity_scores o ON o.lead_id = os.lead_id
    ORDER BY o.score DESC, os.day ASC
  `);
  res.json(rows || []);
});

app.post('/api/outreach/:id/sent', (req, res) => {
  const { day } = req.body;
  db.markOutreachSent.run(parseInt(req.params.id), day);
  res.json({ ok: true });
});

// ── Feedback ─────────────────────────────────────────────────────────────
app.post('/api/feedback', (req, res) => {
  const { lead_id, outcome, notes } = req.body;
  if (!lead_id || !outcome) return res.status(400).json({ error: 'lead_id and outcome required' });
  db.insertFeedback.run({ lead_id, outcome, notes: notes || null });
  res.json({ ok: true });
});

app.get('/api/feedback', (req, res) => {
  const rows = db.db_raw('SELECT f.*, l.name FROM demo_feedback f JOIN leads l ON l.id = f.lead_id ORDER BY f.recorded_at DESC LIMIT 50');
  res.json(rows || []);
});

// ── Screenshots & demos ──────────────────────────────────────────────────
app.get('/screenshot/:id', (req, res) => {
  const filePath = path.join(config.screenshotsDir, `${req.params.id}.png`);
  if (!fs.existsSync(filePath)) return res.status(404).send('Not found');
  res.sendFile(path.resolve(filePath));
});

app.get('/demo/:slug', (req, res) => {
  const demoPath = path.join(process.cwd(), 'demos', req.params.slug, 'index.html');
  if (!fs.existsSync(demoPath)) return res.status(404).send('Demo not found');
  res.sendFile(path.resolve(demoPath));
});

// ── Helpers ──────────────────────────────────────────────────────────────
function slugify(name) {
  return (name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
function demoExists(name) {
  const p = path.join(process.cwd(), 'demos', slugify(name), 'index.html');
  return fs.existsSync(p);
}
function getDemoPath(name) {
  return `/demo/${slugify(name)}`;
}

app.listen(config.port, () => {
  console.log(`[dashboard] http://localhost:${config.port}`);
});