/**
 * server.js
 *
 * The Express web server for the Competitive Programming Dashboard.
 * It serves the plain HTML/CSS/JS files from the "public" folder
 * and exposes API endpoints (one per platform) for the browser to call.
 */

const fs = require('fs');
const path = require('path');
const express = require('express');
const { getCodeforcesStats, getUpcomingCodeforcesContests } = require('./platforms/codeforces');
const { getLeetCodeStats, getUpcomingLeetCodeContests } = require('./platforms/leetcode');
const { getCodeChefStats, getUpcomingCodeChefContests } = require('./platforms/codechef');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const CONFIG_PATH = path.join(__dirname, 'config.json');

// Limit manual ?refresh=true requests to at most once per minute per platform so visitors cannot flood upstream sites.
const REFRESH_COOLDOWN_MS = 60 * 1000;
const lastRefreshTimestamps = {
  codeforces: 0,
  leetcode: 0,
  codechef: 0,
  upcoming: 0,
};

function enforceRefreshCooldown(platformKey, label, res, nowMs = Date.now()) {
  const lastAt = lastRefreshTimestamps[platformKey] || 0;
  const elapsed = nowMs - lastAt;
  if (lastAt > 0 && elapsed < REFRESH_COOLDOWN_MS) {
    const retryAfterSeconds = Math.max(1, Math.ceil((REFRESH_COOLDOWN_MS - elapsed) / 1000));
    res.set('Retry-After', String(retryAfterSeconds));
    res.status(429).json({
      ok: false,
      rateLimited: true,
      retryAfterSeconds,
      error: `${label} can be refreshed at most once a minute. Please wait ${retryAfterSeconds}s.`,
    });
    return false;
  }

  lastRefreshTimestamps[platformKey] = nowMs;
  return true;
}

function resetRefreshCooldownsForTests() {
  lastRefreshTimestamps.codeforces = 0;
  lastRefreshTimestamps.leetcode = 0;
  lastRefreshTimestamps.codechef = 0;
  lastRefreshTimestamps.upcoming = 0;
}

/**
 * Reads config.json fresh from disk on every request.
 * That way, if you edit your username in config.json and click Refresh,
 * the change takes effect immediately without restarting the server.
 */
function loadConfig() {
  let rawText;
  try {
    rawText = fs.readFileSync(CONFIG_PATH, 'utf8');
  } catch {
    const error = new Error(
      'Could not find config.json in the project folder. Make sure config.json exists.'
    );
    error.statusCode = 500;
    throw error;
  }

  try {
    return JSON.parse(rawText);
  } catch {
    const error = new Error(
      'config.json contains invalid JSON. Check for missing quotes or trailing commas.'
    );
    error.statusCode = 500;
    throw error;
  }
}

// Serve static files (index.html, style.css, app.js) from the "public" folder.
app.use(express.static(path.join(__dirname, 'public')));

// Serve Chart.js locally so graphs work reliably without relying on an external CDN.
app.use(
  '/vendor/chart.js',
  express.static(path.join(__dirname, 'node_modules/chart.js/dist'))
);

/**
 * GET /api/config
 * Returns the usernames from config.json so "View profile" buttons work even if
 * a platform's stats API fails or is still "Coming Soon".
 */
app.get('/api/config', (req, res) => {
  try {
    const config = loadConfig();
    res.json({
      ok: true,
      usernames: {
        codeforces: typeof config.codeforces === 'string' ? config.codeforces.trim() : '',
        leetcode: typeof config.leetcode === 'string' ? config.leetcode.trim() : '',
        codechef: typeof config.codechef === 'string' ? config.codechef.trim() : '',
      },
    });
  } catch (err) {
    res.status(err.statusCode || 500).json({
      ok: false,
      error: err.message || 'Could not load config.json.',
    });
  }
});

/**
 * GET /api/codeforces
 * Optional query param: ?refresh=true to bypass the 5-minute cache.
 */
app.get('/api/codeforces', async (req, res) => {
  try {
    const config = loadConfig();
    const forceRefresh = req.query.refresh === 'true' || req.query.refresh === '1';
    const nowFn = app.locals.nowFn || Date.now;
    const statsGetter = app.locals.getCodeforcesStats || getCodeforcesStats;

    if (forceRefresh && !enforceRefreshCooldown('codeforces', 'Codeforces', res, nowFn())) {
      return;
    }

    const stats = await statsGetter(config.codeforces, { forceRefresh });
    res.json({ ok: true, data: stats });
  } catch (err) {
    const statusCode = err.statusCode || 500;
    res.status(statusCode).json({
      ok: false,
      error: err.message || 'Failed to load Codeforces stats.',
    });
  }
});

/**
 * GET /api/leetcode
 * Optional query param: ?refresh=true to bypass the 5-minute cache.
 */
app.get('/api/leetcode', async (req, res) => {
  try {
    const config = loadConfig();
    const forceRefresh = req.query.refresh === 'true' || req.query.refresh === '1';
    const nowFn = app.locals.nowFn || Date.now;
    const statsGetter = app.locals.getLeetCodeStats || getLeetCodeStats;

    if (forceRefresh && !enforceRefreshCooldown('leetcode', 'LeetCode', res, nowFn())) {
      return;
    }

    const stats = await statsGetter(config.leetcode, { forceRefresh });
    res.json({ ok: true, data: stats });
  } catch (err) {
    const statusCode = err.statusCode || 500;
    res.status(statusCode).json({
      ok: false,
      error: err.message || 'Failed to load LeetCode stats.',
    });
  }
});

/**
 * GET /api/codechef
 * Optional query param: ?refresh=true to bypass the 15-minute cache.
 */
app.get('/api/codechef', async (req, res) => {
  try {
    const config = loadConfig();
    const forceRefresh = req.query.refresh === 'true' || req.query.refresh === '1';
    const nowFn = app.locals.nowFn || Date.now;
    const statsGetter = app.locals.getCodeChefStats || getCodeChefStats;

    if (forceRefresh && !enforceRefreshCooldown('codechef', 'CodeChef', res, nowFn())) {
      return;
    }

    const stats = await statsGetter(config.codechef, { forceRefresh });
    res.json({ ok: true, data: stats });
  } catch (err) {
    const statusCode = err.statusCode || 500;
    res.status(statusCode).json({
      ok: false,
      error: err.message || 'Failed to load CodeChef stats.',
    });
  }
});

/**
 * Fetches and merges upcoming contests from Codeforces, LeetCode, and CodeChef,
 * sorted by start time. If one platform fails, the others are still returned.
 */
async function fetchMergedUpcomingContests(options = {}) {
  const {
    forceRefresh = false,
    nowFn = Date.now,
    cfFetcher = getUpcomingCodeforcesContests,
    lcFetcher = getUpcomingLeetCodeContests,
    ccFetcher = getUpcomingCodeChefContests,
  } = options;

  const platforms = [
    { key: 'codeforces', label: 'Codeforces', run: cfFetcher },
    { key: 'leetcode', label: 'LeetCode', run: lcFetcher },
    { key: 'codechef', label: 'CodeChef', run: ccFetcher },
  ];

  const results = await Promise.allSettled(
    platforms.map((platform) => platform.run({ forceRefresh, nowFn }))
  );

  const now = nowFn();
  const contests = [];
  const errors = [];

  results.forEach((result, index) => {
    const platform = platforms[index];
    if (result.status === 'fulfilled') {
      for (const contest of result.value) {
        // Never include contests that have already started.
        if (contest && typeof contest.startTimeMs === 'number' && contest.startTimeMs > now) {
          contests.push(contest);
        }
      }
    } else {
      errors.push({
        platform: platform.key,
        label: platform.label,
        error: result.reason
          ? result.reason.message
          : `Failed to load ${platform.label} contests.`,
      });
    }
  });

  contests.sort((a, b) => a.startTimeMs - b.startTimeMs);

  return {
    contests,
    errors,
    lastUpdated: new Date(now).toISOString(),
  };
}

/**
 * GET /api/upcoming-contests
 * Optional query param: ?refresh=true to bypass the 30-minute contest cache.
 */
app.get('/api/upcoming-contests', async (req, res) => {
  try {
    const forceRefresh = req.query.refresh === 'true' || req.query.refresh === '1';
    const nowFn = app.locals.nowFn || Date.now;
    const upcomingFetcher = app.locals.fetchMergedUpcomingContests || fetchMergedUpcomingContests;

    if (forceRefresh && !enforceRefreshCooldown('upcoming', 'Upcoming Contests', res, nowFn())) {
      return;
    }

    const result = await upcomingFetcher({ forceRefresh });

    if (result.contests.length === 0 && result.errors.length === 3) {
      return res.status(502).json({
        ok: false,
        error: 'Could not load upcoming contests from Codeforces, LeetCode, or CodeChef.',
        errors: result.errors,
        contests: [],
      });
    }

    res.json({
      ok: true,
      data: result,
    });
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err.message || 'Failed to load upcoming contests.',
      errors: [],
      contests: [],
    });
  }
});

// Start the server only when this file is run directly (not when imported in tests).
if (require.main === module) {
  const server = app.listen(PORT, HOST, () => {
    console.log(`CP Dashboard is running on http://${HOST}:${PORT} (http://localhost:${PORT})`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(
        `Port ${PORT} is already in use. Try closing the other app or run: PORT=3001 npm start`
      );
      process.exit(1);
    }
    throw err;
  });
}

module.exports = {
  app,
  PORT,
  HOST,
  REFRESH_COOLDOWN_MS,
  loadConfig,
  fetchMergedUpcomingContests,
  resetRefreshCooldownsForTests,
};
