/**
 * tests/leetcode.test.js
 *
 * Automated tests for LeetCode stats, UTC streak logic, caching, and error isolation.
 * Run with: npm test
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  getLeetCodeStats,
  calculateUtcStreak,
  resetStateForTests,
} = require('../platforms/leetcode');

test('calculateUtcStreak counts UTC day streaks without breaking before solving today', () => {
  const now = new Date('2026-12-31T10:00:00Z');
  const day = (isoDate) => Math.floor(new Date(`${isoDate}T00:00:00Z`).getTime() / 1000);

  // Solved yesterday and day before, nothing yet today -> streak = 2
  const calendar = JSON.stringify({
    [day('2026-12-29')]: 1,
    [day('2026-12-30')]: 3,
    [day('2026-12-31')]: 0,
  });

  const streak = calculateUtcStreak(calendar, now);
  assert.equal(streak.currentStreak, 2);
  assert.equal(streak.solvedTodayUtc, false);

  // Solved today as well -> streak = 3
  const calendarToday = JSON.stringify({
    [day('2026-12-29')]: 1,
    [day('2026-12-30')]: 3,
    [day('2026-12-31')]: 2,
  });
  const streakToday = calculateUtcStreak(calendarToday, now);
  assert.equal(streakToday.currentStreak, 3);
  assert.equal(streakToday.solvedTodayUtc, true);
});

test('getLeetCodeStats parses rating, difficulty breakdown, attended contests, and 5-min cache', async () => {
  resetStateForTests();
  let calls = 0;

  const mockFetch = async () => {
    calls += 1;
    return {
      ok: true,
      status: 200,
      json: async () => ({
        data: {
          matchedUser: {
            username: 'alice_lc',
            submitStatsGlobal: {
              acSubmissionNum: [
                { difficulty: 'All', count: 120 },
                { difficulty: 'Easy', count: 60 },
                { difficulty: 'Medium', count: 45 },
                { difficulty: 'Hard', count: 15 },
              ],
            },
            userCalendar: {
              streak: 4,
              totalActiveDays: 30,
              submissionCalendar: JSON.stringify({
                [Math.floor(Date.UTC(2026, 11, 30) / 1000)]: 2,
              }),
            },
          },
          userContestRanking: {
            attendedContestsCount: 2,
            rating: 1742.6,
            globalRanking: 50000,
            topPercentage: 12.5,
          },
          userContestRankingHistory: [
            {
              attended: false,
              problemsSolved: 0,
              totalProblems: 4,
              rating: 1500,
              ranking: 0,
              contest: { title: 'Skipped Contest', startTime: 1798000000 },
            },
            {
              attended: true,
              problemsSolved: 3,
              totalProblems: 4,
              rating: 1742.6,
              ranking: 1420,
              contest: { title: 'Weekly Contest 430', startTime: 1798500000 },
            },
          ],
        },
      }),
    };
  };

  let fakeNow = Date.UTC(2026, 11, 31, 4, 0, 0);
  const first = await getLeetCodeStats('alice_lc', {
    fetchImpl: mockFetch,
    nowFn: () => fakeNow,
  });

  assert.equal(calls, 1);
  assert.equal(first.username, 'alice_lc');
  assert.equal(first.hasContestHistory, true);
  assert.equal(first.contestRating, 1743);
  assert.equal(first.contestsAttended, 2);
  assert.deepEqual(first.solved, { total: 120, easy: 60, medium: 45, hard: 15 });
  assert.equal(first.currentStreak, 1);
  assert.equal(first.pastContests.length, 1);
  assert.equal(first.pastContests[0].title, 'Weekly Contest 430');
  assert.equal(first.pastContests[0].problemsSolved, 3);
  assert.equal(first.pastContests[0].totalProblems, 4);
  assert.equal(first.ratingHistory.length, 1);
  assert.equal(first.ratingHistory[0].contestName, 'Weekly Contest 430');
  assert.equal(first.ratingHistory[0].rating, 1743);
  assert.equal(first.ratingHistory[0].ratingChange, 243);
  assert.equal(first.fromCache, false);

  // Within 5 minutes -> hits cache (0 new calls)
  fakeNow += 60 * 1000;
  const second = await getLeetCodeStats('alice_lc', {
    fetchImpl: mockFetch,
    nowFn: () => fakeNow,
  });
  assert.equal(calls, 1);
  assert.equal(second.fromCache, true);

  // forceRefresh bypasses cache
  const third = await getLeetCodeStats('alice_lc', {
    forceRefresh: true,
    fetchImpl: mockFetch,
    nowFn: () => fakeNow,
  });
  assert.equal(calls, 2);
  assert.equal(third.fromCache, false);
});

test('getLeetCodeStats handles users with no contest history without showing 0 rating', async () => {
  resetStateForTests();

  const mockFetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      data: {
        matchedUser: {
          username: 'new_lc_user',
          submitStatsGlobal: {
            acSubmissionNum: [
              { difficulty: 'All', count: 5 },
              { difficulty: 'Easy', count: 5 },
              { difficulty: 'Medium', count: 0 },
              { difficulty: 'Hard', count: 0 },
            ],
          },
          userCalendar: { submissionCalendar: '{}' },
        },
        userContestRanking: null,
        userContestRankingHistory: [],
      },
    }),
  });

  const stats = await getLeetCodeStats('new_lc_user', { fetchImpl: mockFetch });
  assert.equal(stats.hasContestHistory, false);
  assert.equal(stats.contestRating, null);
  assert.equal(stats.contestsAttended, 0);
  assert.equal(stats.pastContests.length, 0);
  assert.equal(stats.solved.total, 5);
});
