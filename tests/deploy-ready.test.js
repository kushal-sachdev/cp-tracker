/**
 * tests/deploy-ready.test.js
 *
 * Tests for Render deployment readiness:
 * - package.json has a valid start script and bounded Node version engine
 * - server.js defaults cleanly to process.env.PORT / 3000 and 0.0.0.0
 * - Per-platform Refresh cooldown blocks ?refresh=true floods (> once per 60s) with HTTP 429 & Retry-After
 * - Cached GET requests still work normally during cooldown
 * - Asia/Kolkata dates and streaks work identically even when server TZ is UTC
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { PassThrough } = require('node:stream');

const serverModule = require('../server');
const {
  calculateSolvedStats,
  calculateCumulativeSolvedSeries,
  calculateWeeklySolvedSeries,
} = require('../platforms/codeforces');
const { extractCurrentStreak, parseCodeChefDateMs } = require('../platforms/codechef');
const CPReminders = require('../public/reminders');

function invokeExpress(method, url) {
  return new Promise((resolve, reject) => {
    const socket = new PassThrough();
    const req = new http.IncomingMessage(socket);
    req.method = method;
    req.url = url;
    req.originalUrl = url;
    req.headers = { host: 'localhost' };

    const res = new http.ServerResponse(req);
    res.assignSocket(socket);
    const chunks = [];
    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);

    res.write = (chunk, encoding, cb) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
      return origWrite(chunk, encoding, cb);
    };
    res.end = (chunk, encoding, cb) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
      origEnd(chunk, encoding, cb);
    };

    res.on('finish', () => {
      socket.destroy();
      resolve({
        status: res.statusCode,
        headers: res.getHeaders(),
        body: Buffer.concat(chunks).toString('utf8'),
      });
    });

    serverModule.app.handle(req, res, (err) => {
      if (err) reject(err);
      else resolve({ status: 404, headers: {}, body: '' });
    });
  });
}

test('package.json declares start script and Node engines, and server binds 0.0.0.0', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
  assert.equal(pkg.scripts.start, 'node server.js');
  assert.ok(pkg.engines && typeof pkg.engines.node === 'string' && pkg.engines.node.length > 0);
  assert.equal(serverModule.HOST, process.env.HOST || '0.0.0.0');
  assert.equal(serverModule.PORT, Number(process.env.PORT) || 3000);
});

test('server limits ?refresh=true to at most once a minute per platform while allowing normal cached reads', async () => {
  const { app, REFRESH_COOLDOWN_MS, resetRefreshCooldownsForTests } = serverModule;
  resetRefreshCooldownsForTests();

  let fakeNow = 1798700000000;
  let cfCalls = 0;
  let lcCalls = 0;

  app.locals.nowFn = () => fakeNow;
  app.locals.getCodeforcesStats = async () => {
    cfCalls += 1;
    return { platform: 'codeforces', currentRating: 667, lastUpdated: new Date(fakeNow).toISOString() };
  };
  app.locals.getLeetCodeStats = async () => {
    lcCalls += 1;
    return { platform: 'leetcode', contestRating: null, lastUpdated: new Date(fakeNow).toISOString() };
  };

  try {
    // 1. First ?refresh=true for Codeforces succeeds (call #1)
    const r1 = await invokeExpress('GET', '/api/codeforces?refresh=true');
    assert.equal(r1.status, 200);
    assert.equal(cfCalls, 1);

    // 2. Normal cached load (without ?refresh=true) during cooldown still succeeds cleanly
    fakeNow += 5000;
    const cached = await invokeExpress('GET', '/api/codeforces');
    assert.equal(cached.status, 200);
    const callsBeforeBlocked = cfCalls;

    // 3. Second ?refresh=true for Codeforces within 60s returns HTTP 429 + Retry-After and does NOT call upstream again
    fakeNow += 10000;
    const r2 = await invokeExpress('GET', '/api/codeforces?refresh=true');
    assert.equal(r2.status, 429);
    const body2 = JSON.parse(r2.body);
    assert.equal(body2.ok, false);
    assert.equal(body2.rateLimited, true);
    assert.ok(Number(r2.headers['retry-after']) >= 40);
    assert.equal(cfCalls, callsBeforeBlocked);

    // 4. Independent platform (LeetCode) is unaffected by Codeforces cooldown
    const lc1 = await invokeExpress('GET', '/api/leetcode?refresh=true');
    assert.equal(lc1.status, 200);
    assert.equal(lcCalls, 1);

    // 5. After 60 seconds pass, Codeforces refresh works again
    fakeNow += REFRESH_COOLDOWN_MS;
    const r3 = await invokeExpress('GET', '/api/codeforces?refresh=true');
    assert.equal(r3.status, 200);
    assert.equal(cfCalls, callsBeforeBlocked + 1);
  } finally {
    delete app.locals.nowFn;
    delete app.locals.getCodeforcesStats;
    delete app.locals.getLeetCodeStats;
    resetRefreshCooldownsForTests();
  }
});

test('dates, streaks, and reminders use Asia/Kolkata boundaries accurately even on UTC servers', () => {
  // 2026-12-30T19:00:00Z is 2026-12-31 00:30:00 Asia/Kolkata (already Dec 31 in IST, still Dec 30 in UTC).
  const nowIstBoundary = new Date('2026-12-30T19:00:00.000Z');
  const submissions = [
    {
      verdict: 'OK',
      creationTimeSeconds: Math.floor(new Date('2026-12-30T17:00:00.000Z').getTime() / 1000), // 22:30 IST on Dec 30
      problem: { contestId: 10, index: 'A' },
    },
    {
      verdict: 'OK',
      creationTimeSeconds: Math.floor(new Date('2026-12-30T18:45:00.000Z').getTime() / 1000), // 00:15 IST on Dec 31
      problem: { contestId: 10, index: 'B' },
    },
  ];

  const solvedStats = calculateSolvedStats(submissions, nowIstBoundary);
  assert.equal(solvedStats.uniqueProblemsSolved, 2);
  assert.equal(solvedStats.currentStreak, 2); // Dec 30 IST + Dec 31 IST
  assert.equal(solvedStats.solvedToday, true);

  const cumulative = calculateCumulativeSolvedSeries(submissions, nowIstBoundary);
  assert.deepEqual(cumulative, [
    { date: '2026-12-30', total: 1 },
    { date: '2026-12-31', total: 2 },
  ]);

  const weekly = calculateWeeklySolvedSeries(submissions, nowIstBoundary, 2);
  assert.equal(weekly[1].weekStart, '2026-12-28');
  assert.equal(weekly[1].count, 2);

  // CodeChef heatmap streak at 19:00Z (Dec 31 00:30 IST) keeps Dec 30 active streak alive
  const ccHtml = `
    <script>
      var userDailySubmissionsStats = [{"date":"2026-12-29","value":1},{"date":"2026-12-30","value":3}];
    </script>
  `;
  const ccStreak = extractCurrentStreak(ccHtml, nowIstBoundary);
  assert.deepEqual(ccStreak, { currentStreak: 2, solvedToday: false });

  // Offset-less CodeChef contest timestamp defaults to IST (+05:30), not server UTC
  assert.equal(
    parseCodeChefDateMs('2026-01-07 20:00:00'),
    Date.parse('2026-01-07T20:00:00+05:30')
  );

  // Reminder IST clock at 14:25 UTC (= 19:55 IST) is 5 minutes before 20:00 IST
  const delayMs = CPReminders.getNextIstReminderDelayMs(
    '20:00',
    Date.parse('2026-12-31T14:25:00.000Z')
  );
  assert.equal(delayMs, 5 * 60 * 1000);
});
