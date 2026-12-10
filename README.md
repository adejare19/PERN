# PERN v1 — Personal Opportunity Engine

Finds businesses with broken frontends, scores them, shows you where to pitch.

## Pipeline

```
Google Places API → SQLite → Lighthouse Audit → Scorer → Dashboard
```

## Setup

### 1. Install dependencies
```bash
npm install
npx playwright install chromium
```

### 2. Configure environment
```bash
cp .env.example .env
```

Edit `.env`:
- `GOOGLE_PLACES_API_KEY` — get one at https://console.cloud.google.com (enable Places API)
- `SEARCH_QUERY` — e.g. `restaurants in Lagos Nigeria`
- `SEARCH_LIMIT` — how many leads to pull (default: 20)

### 3. Run the pipeline
```bash
# Full pipeline (discover → analyze → score)
node run.js

# Or run steps individually:
node run.js discover   # find leads
node run.js analyze    # audit their websites
node run.js score      # score the audits
```

### 4. View the dashboard
```bash
npm run dashboard
# Open http://localhost:3000
```

## What you'll see

- **High tier** — sites with critical performance, SEO, accessibility issues
- **Medium tier** — sites with noticeable but fixable problems
- **Low tier** — sites that are decent, not worth your time

## What you do next (manually for v1)

1. Pick a High or Medium tier lead
2. Build a quick demo fixing their worst issue
3. Send outreach showing the before/after

## Project structure

```
pern/
├── config/          # Settings (reads from .env)
├── src/
│   ├── discovery/   # Google Places → leads
│   ├── analysis/    # Playwright + Lighthouse → audits
│   ├── scoring/     # Rules-based scoring
│   ├── db/          # SQLite schema + queries
│   └── dashboard/   # Express server + frontend
├── data/            # SQLite database (auto-created)
├── screenshots/     # Site screenshots + reports (auto-created)
└── run.js           # Entry point
```
