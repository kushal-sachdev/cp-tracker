/**
 * tests/codeforces.test.js
 *
 * Automated tests for Codeforces stat calculations using Node's built-in test runner.
 * Run with: npm test
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  calculateContestSolveStats,
  calculateCumulativeSolvedSeries,
  calculateSolvedStats,
  calculateWeeklySolvedSeries,
  getCodeforcesStats,
  resetStateForTests,
} = require('../platforms/codeforces');

test('calculateContestSolveStats counts contest solves and upsolves by participantType', () => {
  const contestId = 1143;

  // Notice PRACTICE submissions appear before CONTESTANT submissions here (just like Codeforces
  // returns newest first). Our logic must still avoid double-counting problem A as upsolved.
  const submissions = [
    // Problem A: solved as PRACTICE later AND solved as CONTESTANT during contest -> only "Solved in contest"
    { contestId, verdict: 'OK', author: { participantType: 'PRACTICE' }, problem: { contestId, index: 'A' } },
    { contestId, verdict: 'OK', author: { participantType: 'CONTESTANT' }, problem: { contestId, index: 'A' } },
    // Duplicate CONTESTANT OK on A -> still counts once
    { contestId, verdict: 'OK', author: { participantType: 'CONTESTANT' }, problem: { contestId, index: 'A' } },

    // Problem B: solved as OUT_OF_COMPETITION -> counts in "Solved in contest"
    { contestId, verdict: 'OK', author: { participantType: 'OUT_OF_COMPETITION' }, problem: { contestId, index: 'B' } },

    // Problem C: failed in contest (WRONG_ANSWER), then solved in PRACTICE twice -> counts once in "Upsolved later"
    { contestId, verdict: 'OK', author: { participantType: 'PRACTICE' }, problem: { contestId, index: 'C' } },
    { contestId, verdict: 'OK', author: { participantType: 'PRACTICE' }, problem: { contestId, index: 'C' } },
    { contestId, verdict: 'WRONG_ANSWER', author: { participantType: 'CONTESTANT' }, problem: { contestId, index: 'C' } },

    // Problem D: solved in VIRTUAL participation -> must NOT count in either column
    { contestId, verdict: 'OK', author: { participantType: 'VIRTUAL' }, problem: { contestId, index: 'D' } },

    // Problem E: solved in a different contest -> must NOT leak into contest 1143
    { contestId: 9999, verdict: 'OK', author: { participantType: 'CONTESTANT' }, problem: { contestId: 9999, index: 'E' } },
  ];

  // Also test a contest with zero OK submissions (1138)
  const result = calculateContestSolveStats(submissions, [1143, 1138]);

  assert.deepEqual(result.get(1143), {
    solvedInContest: 2, // Problems A and B
    upsolvedLater: 1, // Problem C only (A was already solved in contest, D was VIRTUAL)
  });

  assert.deepEqual(result.get(1138), {
    solvedInContest: 0,
    upsolvedLater: 0,
  });
});

test('getCodeforcesStats attaches solvedInContest and upsolvedLater to recentContests without extra API calls', async () => {
  resetStateForTests();
  let apiCallCount = 0;

  const mockFetch = async (url) => {
    apiCallCount += 1;

    if (url.includes('user.info')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          status: 'OK',
          result: [{ handle: 'coder', rating: 1200, maxRating: 1200, rank: 'pupil', maxRank: 'pupil' }],
        }),
      };
    }

    if (url.includes('user.rating')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          status: 'OK',
          result: [
            {
              contestId: 500,
              contestName: 'Codeforces Round 500',
              rank: 1000,
              oldRating: 1100,
              newRating: 1200,
              ratingUpdateTimeSeconds: 1798600000,
            },
          ],
        }),
      };
    }

    if (url.includes('user.status')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          status: 'OK',
          result: [
            { contestId: 500, verdict: 'OK', creationTimeSeconds: 1798600000, author: { participantType: 'CONTESTANT' }, problem: { contestId: 500, index: 'A' } },
            { contestId: 500, verdict: 'OK', creationTimeSeconds: 1798650000, author: { participantType: 'PRACTICE' }, problem: { contestId: 500, index: 'B' } },
            { contestId: 500, verdict: 'OK', creationTimeSeconds: 1798660000, author: { participantType: 'VIRTUAL' }, problem: { contestId: 500, index: 'C' } },
          ],
        }),
      };
    }

    throw new Error(`Unexpected URL: ${url}`);
  };

  const stats = await getCodeforcesStats('coder', { fetchImpl: mockFetch });

  // Only the 3 standard API calls should happen (no extra contest API calls).
  assert.equal(apiCallCount, 3);
  assert.equal(stats.recentContests.length, 1);
  assert.equal(stats.recentContests[0].solvedInContest, 1);
  assert.equal(stats.recentContests[0].upsolvedLater, 1);
});

test('calculateSolvedStats keeps IST streak alive before solving today', () => {
  const now = new Date('2026-12-31T09:00:00+05:30');
  const yesterdayTs = Math.floor(new Date('2026-12-30T23:30:00+05:30').getTime() / 1000);

  const stats = calculateSolvedStats(
    [{ verdict: 'OK', creationTimeSeconds: yesterdayTs, problem: { contestId: 500, index: 'A' } }],
    now
  );

  assert.equal(stats.uniqueProblemsSolved, 1);
  assert.equal(stats.currentStreak, 1);
  assert.equal(stats.solvedToday, false);
});

test('calculateCumulativeSolvedSeries tracks unique first-solved problems chronologically in IST', () => {
  const now = new Date('2026-12-31T10:00:00+05:30');
  const ts = (iso) => Math.floor(new Date(iso).getTime() / 1000);

  const submissions = [
    // Problem 1-A solved twice on different days -> only counted on earliest OK date (Dec 28 IST)
    { verdict: 'OK', creationTimeSeconds: ts('2026-12-30T15:00:00+05:30'), problem: { contestId: 1, index: 'A' } },
    { verdict: 'OK', creationTimeSeconds: ts('2026-12-28T23:50:00+05:30'), problem: { contestId: 1, index: 'A' } },
    // Problem 1-B solved on Dec 29 IST (18:45 UTC Dec 28 == 00:15 IST Dec 29)
    { verdict: 'OK', creationTimeSeconds: ts('2026-12-28T18:45:00Z'), problem: { contestId: 1, index: 'B' } },
    // Non-OK submission ignored
    { verdict: 'WRONG_ANSWER', creationTimeSeconds: ts('2026-12-31T01:00:00+05:30'), problem: { contestId: 1, index: 'C' } },
  ];

  const series = calculateCumulativeSolvedSeries(submissions, now);
  assert.deepEqual(series, [
    { date: '2026-12-28', total: 1 },
    { date: '2026-12-29', total: 2 },
    { date: '2026-12-31', total: 2 },
  ]);
});

test('calculateWeeklySolvedSeries builds 12 Monday-Sunday IST weeks with unique counts', () => {
  const now = new Date('2026-12-31T10:00:00+05:30'); // Thursday in week starting Mon 2026-12-28
  const ts = (iso) => Math.floor(new Date(iso).getTime() / 1000);

  const submissions = [
    // Current week (Dec 28 - Jan 3): Problem 1-A solved twice + Problem 1-B solved once -> 2 unique
    { verdict: 'OK', creationTimeSeconds: ts('2026-12-28T09:00:00+05:30'), problem: { contestId: 1, index: 'A' } },
    { verdict: 'OK', creationTimeSeconds: ts('2026-12-31T02:00:00+05:30'), problem: { contestId: 1, index: 'A' } },
    { verdict: 'OK', creationTimeSeconds: ts('2026-12-30T19:00:00Z'), problem: { contestId: 1, index: 'B' } }, // 00:30 IST Dec 31
    // Previous week (Dec 21 - Dec 27): Problem 2-A
    { verdict: 'OK', creationTimeSeconds: ts('2026-12-27T23:55:00+05:30'), problem: { contestId: 2, index: 'A' } },
    // Older than 12 weeks -> ignored
    { verdict: 'OK', creationTimeSeconds: ts('2026-09-01T10:00:00+05:30'), problem: { contestId: 3, index: 'A' } },
  ];

  const weeks = calculateWeeklySolvedSeries(submissions, now, 12);
  assert.equal(weeks.length, 12);
  assert.equal(weeks[11].weekStart, '2026-12-28');
  assert.equal(weeks[11].count, 2);
  assert.equal(weeks[10].weekStart, '2026-12-21');
  assert.equal(weeks[10].count, 1);
  assert.equal(weeks[0].count, 0);
});
