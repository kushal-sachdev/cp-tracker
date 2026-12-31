/**
 * tests/auto-refresh.test.js
 *
 * Tests for auto-refresh intervals (5m CF/LC, 15m CC), visibility pause/resume,
 * preserving cache (no ?refresh=true), and non-flashing loading behavior.
 * Run with: npm test
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const CPReminders = require('../public/reminders');

function makeElement(id) {
  return {
    id,
    value: id === 'streak-reminder-time' ? '20:00' : '',
    checked: false,
    hidden: false,
    disabled: false,
    textContent: '',
    href: '',
    style: {},
    listeners: {},
    classList: { add() {}, remove() {}, toggle() {} },
    append() {},
    appendChild() {},
    setAttribute() {},
    removeAttribute(attr) {
      if (attr === 'href') this.href = '';
    },
    addEventListener(event, fn) {
      this.listeners[event] = fn;
    },
  };
}

test('auto-refresh schedules 5m/15m timers, pauses when hidden, checks with cache on return, and avoids flashing', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });

  const appSource = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8');
  const htmlSource = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');

  const elements = new Map();
  for (const match of htmlSource.matchAll(/id="([^"]+)"/g)) {
    elements.set(match[1], makeElement(match[1]));
  }
  // Start content wrappers hidden like in HTML.
  elements.get('dashboard').hidden = true;
  elements.get('lc-content').hidden = true;
  elements.get('cc-content').hidden = true;
  elements.get('upcoming-table-wrap').hidden = true;
  elements.get('upcoming-empty').hidden = true;

  const fetchCalls = [];
  let pendingResolve = null;

  const sampleResponses = {
    '/api/config': {
      ok: true,
      usernames: { codeforces: 'cf_u', leetcode: 'lc_u', codechef: 'cc_u' },
    },
    '/api/codeforces': {
      ok: true,
      data: {
        handle: 'cf_u',
        profileUrl: 'https://codeforces.com/profile/cf_u',
        currentRating: 1200,
        maxRating: 1200,
        rank: 'pupil',
        maxRank: 'pupil',
        uniqueProblemsSolved: 10,
        currentStreak: 1,
        solvedToday: true,
        contestsCount: 1,
        recentContests: [],
        ratingHistory: [],
        cumulativeSolvedSeries: [],
        weeklySolvedSeries: [],
        lastUpdated: '2026-12-31T00:00:00.000Z',
        fromCache: false,
      },
    },
    '/api/leetcode': {
      ok: true,
      data: {
        username: 'lc_u',
        profileUrl: 'https://leetcode.com/u/lc_u/',
        contestRating: null,
        contestsAttended: 0,
        hasContestHistory: false,
        solved: { total: 5, easy: 5, medium: 0, hard: 0 },
        currentStreak: 2,
        solvedTodayUtc: true,
        pastContests: [],
        ratingHistory: [],
        lastUpdated: '2026-12-31T00:00:00.000Z',
        fromCache: false,
      },
    },
    '/api/codechef': {
      ok: true,
      data: {
        username: 'cc_u',
        profileUrl: 'https://www.codechef.com/users/cc_u',
        currentRating: 1300,
        highestRating: 1300,
        stars: 1,
        totalProblemsSolved: 20,
        currentStreak: 1,
        solvedToday: true,
        pastContests: [],
        ratingHistory: [],
        totalContests: 1,
        lastUpdated: '2026-12-31T00:00:00.000Z',
        fromCache: false,
      },
    },
    '/api/upcoming-contests': {
      ok: true,
      data: {
        contests: [],
        errors: [],
        lastUpdated: '2026-12-31T00:00:00.000Z',
      },
    },
  };

  const docListeners = {};
  const documentMock = {
    hidden: false,
    getElementById: (id) => elements.get(id) || makeElement(id),
    createElement: () => makeElement('tr'),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener(event, fn) {
      docListeners[event] = fn;
    },
  };

  const context = {
    document: documentMock,
    CPReminders,
    Intl,
    Date,
    Promise,
    Math,
    createActivityRibbon: undefined,
    CPActivityRibbon: undefined,
    createCardDeck: undefined,
    Lenis: undefined,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    fetch: (url) => {
      fetchCalls.push(url);
      if (pendingResolve && url === '/api/codeforces') {
        return new Promise((resolve) => {
          pendingResolve = () =>
            resolve({
              ok: true,
              status: 200,
              json: async () => sampleResponses['/api/codeforces'],
            });
        });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => sampleResponses[url],
      });
    },
  };

  vm.runInNewContext(appSource, context);

  // Flush initial microtasks for loadAllPlatforms(false).
  await new Promise((r) => setImmediate(r));

  assert.equal(elements.get('dashboard').hidden, false);
  assert.equal(elements.get('lc-content').hidden, false);
  assert.equal(elements.get('cc-content').hidden, false);
  assert.ok(elements.get('cf-updated').textContent.includes('Last updated:'));
  assert.ok(elements.get('lc-updated').textContent.includes('Last updated:'));
  assert.ok(elements.get('cc-updated').textContent.includes('Last updated:'));

  // Initial load must not include refresh=true
  assert.deepEqual(fetchCalls.sort(), [
    '/api/codechef',
    '/api/codeforces',
    '/api/config',
    '/api/leetcode',
    '/api/upcoming-contests',
  ]);
  fetchCalls.length = 0;

  // Advance 5 minutes + 1.5s -> Codeforces and LeetCode should auto-refresh (without ?refresh=true), NOT CodeChef.
  pendingResolve = true; // hold /api/codeforces mid-flight to check non-flashing state
  t.mock.timers.tick(5 * 60 * 1000 + 1500);
  await new Promise((r) => setImmediate(r));

  // While /api/codeforces is loading in background, card stays visible and loading box stays hidden!
  assert.equal(elements.get('dashboard').hidden, false);
  assert.equal(elements.get('loading-box').hidden, true);
  assert.deepEqual(fetchCalls.sort(), ['/api/codeforces', '/api/leetcode']);
  assert.equal(fetchCalls.some((u) => u.includes('refresh=true')), false);

  pendingResolve();
  pendingResolve = null;
  await new Promise((r) => setImmediate(r));
  fetchCalls.length = 0;

  // Advance another 10 minutes (total 15m + 1.5s) -> CodeChef refreshes at 15m, CF/LC also run at 10m & 15m
  t.mock.timers.tick(10 * 60 * 1000 + 2000);
  await new Promise((r) => setImmediate(r));
  assert.ok(fetchCalls.includes('/api/codechef'));
  assert.equal(fetchCalls.some((u) => u.includes('refresh=true')), false);
  fetchCalls.length = 0;

  // Hide the tab -> timers pause, advancing 20 minutes triggers ZERO requests!
  documentMock.hidden = true;
  docListeners.visibilitychange();
  t.mock.timers.tick(20 * 60 * 1000);
  await new Promise((r) => setImmediate(r));
  assert.equal(fetchCalls.length, 0);

  // Return to the tab -> checks again without bypassing cache
  documentMock.hidden = false;
  docListeners.visibilitychange();
  await new Promise((r) => setImmediate(r));
  assert.ok(fetchCalls.includes('/api/codeforces'));
  assert.ok(fetchCalls.includes('/api/leetcode'));
  assert.ok(fetchCalls.includes('/api/codechef'));
  assert.equal(fetchCalls.some((u) => u.includes('refresh=true')), false);
});
