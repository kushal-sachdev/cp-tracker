/**
 * tests/upcoming.test.js
 *
 * Tests for Upcoming Contests across Codeforces, LeetCode, and CodeChef:
 *   - 30-minute caching per platform
 *   - Filtering Codeforces phase === "BEFORE"
 *   - Filtering out already-started contests (even from cache)
 *   - Merging and sorting by start time
 *   - Partial failure handling (showing successful platforms + naming the failed one)
 * Run with: npm test
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const cf = require('../platforms/codeforces');
const lc = require('../platforms/leetcode');
const cc = require('../platforms/codechef');
const { fetchMergedUpcomingContests } = require('../server');

test('getUpcomingCodeforcesContests filters phase BEFORE, caches 30m, and drops started contests', async () => {
  cf.resetStateForTests();
  let calls = 0;
  let fakeNow = 1_800_000_000_000;

  const mockFetch = async () => {
    calls += 1;
    return {
      ok: true,
      status: 200,
      json: async () => ({
        status: 'OK',
        result: [
          { id: 1, name: 'Finished Contest', phase: 'FINISHED', startTimeSeconds: 1_799_990_000, durationSeconds: 7200 },
          { id: 2, name: 'Starting Soon', phase: 'BEFORE', startTimeSeconds: 1_800_000_600, durationSeconds: 7200 },
          { id: 3, name: 'Later Round', phase: 'BEFORE', startTimeSeconds: 1_800_100_000, durationSeconds: 7200 },
        ],
      }),
    };
  };

  const first = await cf.getUpcomingCodeforcesContests({
    fetchImpl: mockFetch,
    nowFn: () => fakeNow,
  });
  assert.equal(calls, 1);
  assert.equal(first.length, 2);
  assert.equal(first[0].name, 'Starting Soon');
  assert.equal(first[0].url, 'https://codeforces.com/contest/2');

  // 15 minutes later (within 30-min cache): contest #2 has started so it is filtered out even from cache!
  fakeNow += 15 * 60 * 1000;
  const cached = await cf.getUpcomingCodeforcesContests({
    fetchImpl: mockFetch,
    nowFn: () => fakeNow,
  });
  assert.equal(calls, 1);
  assert.equal(cached.length, 1);
  assert.equal(cached[0].name, 'Later Round');

  // After 30 minutes -> cache expires and fetches fresh
  fakeNow += 16 * 60 * 1000;
  await cf.getUpcomingCodeforcesContests({
    fetchImpl: mockFetch,
    nowFn: () => fakeNow,
  });
  assert.equal(calls, 2);
});

test('getUpcomingLeetCodeContests and getUpcomingCodeChefContests parse and cache 30 minutes', async () => {
  lc.resetStateForTests();
  cc.resetStateForTests();

  let fakeNow = Date.parse('2026-12-31T00:00:00Z');
  let lcCalls = 0;
  let ccCalls = 0;

  const mockLcFetch = async () => {
    lcCalls += 1;
    return {
      ok: true,
      status: 200,
      json: async () => ({
        data: {
          upcomingContests: [
            { title: 'Weekly Contest 535', titleSlug: 'weekly-contest-535', startTime: Math.floor(fakeNow / 1000) + 7200, duration: 5400 },
          ],
        },
      }),
    };
  };

  const mockCcFetch = async () => {
    ccCalls += 1;
    return {
      ok: true,
      status: 200,
      json: async () => ({
        status: 'success',
        future_contests: [
          {
            contest_code: 'START272',
            contest_name: 'Starters 272',
            contest_start_date_iso: '2027-01-06T20:00:00+05:30',
            contest_duration: '120',
          },
        ],
      }),
    };
  };

  const lcList = await lc.getUpcomingLeetCodeContests({ fetchImpl: mockLcFetch, nowFn: () => fakeNow });
  const ccList = await cc.getUpcomingCodeChefContests({ fetchImpl: mockCcFetch, nowFn: () => fakeNow });

  assert.equal(lcList.length, 1);
  assert.equal(lcList[0].url, 'https://leetcode.com/contest/weekly-contest-535/');
  assert.equal(ccList.length, 1);
  assert.equal(ccList[0].durationSeconds, 7200);
  assert.equal(ccList[0].url, 'https://www.codechef.com/START272');

  // Within 30 minutes -> cache hits
  fakeNow += 20 * 60 * 1000;
  await lc.getUpcomingLeetCodeContests({ fetchImpl: mockLcFetch, nowFn: () => fakeNow });
  await cc.getUpcomingCodeChefContests({ fetchImpl: mockCcFetch, nowFn: () => fakeNow });
  assert.equal(lcCalls, 1);
  assert.equal(ccCalls, 1);
});

test('fetchMergedUpcomingContests sorts by startTime and keeps working if one platform fails', async () => {
  const now = 1_800_000_000_000;

  const result = await fetchMergedUpcomingContests({
    nowFn: () => now,
    cfFetcher: async () => [
      { platform: 'codeforces', platformLabel: 'Codeforces', name: 'CF Round', startTimeMs: now + 900_000, durationSeconds: 7200, url: 'https://codeforces.com/contest/1' },
      { platform: 'codeforces', platformLabel: 'Codeforces', name: 'Already Started', startTimeMs: now - 1000, durationSeconds: 7200, url: 'https://codeforces.com/contest/0' },
    ],
    lcFetcher: async () => [
      { platform: 'leetcode', platformLabel: 'LeetCode', name: 'LC Weekly', startTimeMs: now + 300_000, durationSeconds: 5400, url: 'https://leetcode.com/contest/lc/' },
    ],
    ccFetcher: async () => {
      throw new Error('CodeChef rate limited (HTTP 429)');
    },
  });

  // Sorted earliest first, started contest excluded
  assert.deepEqual(
    result.contests.map((c) => c.name),
    ['LC Weekly', 'CF Round']
  );

  // CodeChef error reported cleanly without dropping Codeforces/LeetCode
  assert.equal(result.errors.length, 1);
  assert.equal(result.errors[0].platform, 'codechef');
  assert.equal(result.errors[0].label, 'CodeChef');
  assert.ok(result.errors[0].error.includes('429'));
});
