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
const PORT = process.env.PORT || 3000;
const CONFIG_PATH = path.join(__dirname, 'config.json');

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

    const stats = await getCodeforcesStats(config.codeforces, { forceRefresh });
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

    const stats = await getLeetCodeStats(config.leetcode, { forceRefresh });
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

    const stats = await getCodeChefStats(config.codechef, { forceRefresh });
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
    const result = await fetchMergedUpcomingContests({ forceRefresh });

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
  const server = app.listen(PORT, () => {
    console.log(`CP Dashboard is running at http://localhost:${PORT}`);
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

module.exports = { app, loadConfig, fetchMergedUpcomingContests };
