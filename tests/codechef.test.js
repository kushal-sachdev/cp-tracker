/**
 * tests/codechef.test.js
 *
 * Unit tests for CodeChef HTML parsing, missing-field "Not available" behavior,
 * IST streak calculation, 15-minute cache, and 5-second delay between requests.
 * Run with: npm test
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  getCodeChefStats,
  parseCodeChefProfileHtml,
  resetStateForTests,
  CACHE_DURATION_MS,
  MIN_REQUEST_DELAY_MS,
} = require('../platforms/codechef');

test('parseCodeChefProfileHtml extracts rating, stars, solved, IST streak, and past contests', () => {
  const now = new Date('2026-12-31T10:00:00+05:30');
  const html = `
    <div class="rating-header text-center">
      <div class="rating-number">1825</div>
      <div class="rating-star"><span>&#9733;</span><span>&#9733;</span><span>&#9733;</span><span>&#9733;</span></div>
      <small>(Highest Rating 1890)</small>
    </div>
    <section class="rating-data-section problems-solved">
      <div class='content'><h5><span style='font-size: 14px;'>Starters 160</span></h5><p><span style="font-size: 12px";>Prob A</span>, <span style="font-size: 12px";>Prob B</span></p></div>
      <div class='content'><h5><span style='font-size: 14px;'>Starters 161</span></h5><p><span style="font-size: 12px";>Prob X</span>, <span style="font-size: 12px";>Prob Y</span>, <span style="font-size: 12px";>Prob Z</span></p></div>
      <h3>Total Problems Solved: 148</h3>
    </section>
    <script>
      var all_rating = [
        {"code":"START160","rating":"1750","rank":"420","name":"Starters 160","end_date":"2026-12-18 22:00:00"},
        {"code":"START161","rating":"1825","rank":"210","name":"Starters 161 ","end_date":"2026-12-25 22:00:00"}
      ];
      var userDailySubmissionsStats = [
        {"date":"2026-12-29","value":2},
        {"date":"2026-12-30","value":4},
        {"date":"2026-12-31","value":0}
      ];
    </script>
  `;

  const stats = parseCodeChefProfileHtml(html, 'chef_user', now.getTime());
  assert.equal(stats.currentRating, 1825);
  assert.equal(stats.highestRating, 1890);
  assert.equal(stats.stars, 4);
  assert.equal(stats.totalProblemsSolved, 148);
  assert.equal(stats.currentStreak, 2); // Dec 29 and Dec 30; Dec 31 value=0 does not break streak
  assert.equal(stats.solvedToday, false);
  assert.equal(stats.pastContests.length, 2);
  assert.deepEqual(stats.pastContests[0], {
    contestName: 'Starters 161',
    date: '2026-12-25',
    rank: 210,
    rating: 1825,
    ratingChange: 75,
    problemsSolved: 3,
  });
});

test('parseCodeChefProfileHtml leaves missing values as null instead of 0 or fake data', () => {
  const html = `
    <div class="rating-header text-center">
      <div class="rating-number">0</div>
    </div>
    <script>
      var all_rating = [];
    </script>
  `;

  const stats = parseCodeChefProfileHtml(html, 'new_chef');
  assert.equal(stats.currentRating, null);
  assert.equal(stats.highestRating, null);
  assert.equal(stats.stars, null);
  assert.equal(stats.totalProblemsSolved, null);
  assert.equal(stats.currentStreak, null);
  assert.equal(stats.pastContests.length, 0);
});

test('parseCodeChefProfileHtml extracts stars from username pill when rating-header is omitted by CodeChef', () => {
  const html = `
    <section class="user-details">
      <li><label>Username:</label><span><span class='rating'>1&#9733;</span><span>kushal_sachdev</span></span></li>
    </section>
    <section class="rating-data-section problems-solved">
      <h3>Total Problems Solved: 112</h3>
    </section>
    <script>
      var all_rating = [];
    </script>
  `;

  const stats = parseCodeChefProfileHtml(html, 'kushal_sachdev');
  assert.equal(stats.stars, 1);
  assert.equal(stats.currentRating, null);
  assert.equal(stats.highestRating, null);
  assert.equal(stats.totalProblemsSolved, 112);
});

test('parseCodeChefProfileHtml throws a clear error on Cloudflare challenge pages', () => {
  const blockedHtml = '<html><title>Attention Required! | Cloudflare</title></html>';
  assert.throws(
    () => parseCodeChefProfileHtml(blockedHtml, 'someone'),
    (err) => err.statusCode === 502 && /blocked/i.test(err.message)
  );
});

test('getCodeChefStats caches for 15 minutes, waits between requests, and detects 302 missing user', async () => {
  resetStateForTests();
  const sampleHtml = `
    <div class="rating-header text-center">
      <div class="rating-number">1500</div>
      <small>(Highest Rating 1500)</small>
    </div>
    <script>var all_rating = [];</script>
  `;

  const timestamps = [];
  const mockFetch = async () => {
    timestamps.push(Date.now());
    return {
      ok: true,
      status: 200,
      text: async () => sampleHtml,
    };
  };

  let fakeNow = 1798690000000;
  const first = await getCodeChefStats('chef_a', {
    fetchImpl: mockFetch,
    nowFn: () => fakeNow,
  });
  assert.equal(first.currentRating, 1500);
  assert.equal(first.fromCache, false);
  assert.equal(timestamps.length, 1);

  // Within 15 minutes -> served from cache with no new HTTP request
  fakeNow += 10 * 60 * 1000;
  const cached = await getCodeChefStats('chef_a', {
    fetchImpl: mockFetch,
    nowFn: () => fakeNow,
  });
  assert.equal(cached.fromCache, true);
  assert.equal(timestamps.length, 1);

  // After 15 minutes -> fetches again and respects MIN_REQUEST_DELAY_MS
  fakeNow += CACHE_DURATION_MS + 1;
  const refreshed = await getCodeChefStats('chef_a', {
    fetchImpl: mockFetch,
    nowFn: () => fakeNow,
  });
  assert.equal(refreshed.fromCache, false);
  assert.equal(timestamps.length, 2);
  assert.ok(timestamps[1] - timestamps[0] >= MIN_REQUEST_DELAY_MS - 50);

  // 302 redirect on unknown user throws clear 400 error
  resetStateForTests();
  const notFoundFetch = async () => ({ ok: false, status: 302, text: async () => '' });
  await assert.rejects(
    () => getCodeChefStats('nonexistent_xyz', { fetchImpl: notFoundFetch }),
    (err) => err.statusCode === 400 && /was not found/.test(err.message)
  );
});

test('getCodeChefStats keeps displaying last known rating marked ratingStale if CodeChef temporarily omits rating', async () => {
  resetStateForTests();

  const ratedHtml = `
    <div class="rating-header text-center">
      <div class="rating-number">1225</div>
      <div class="rating-star"><span>&#9733;</span></div>
      <small>(Highest Rating 1225)</small>
    </div>
    <section class="rating-data-section problems-solved">
      <h3>Total Problems Solved: 112</h3>
    </section>
    <script>
      var all_rating = [
        {"code":"START271","rating":"1225","rank":"500","name":"Starters 271(Rated)","end_date":"2026-12-30 22:00:00"}
      ];
    </script>
  `;

  const omittedHtml = `
    <section class="user-details">
      <li><label>Username:</label><span><span class='rating'>1&#9733;</span><span>kushal_sachdev</span></span></li>
    </section>
    <section class="rating-data-section problems-solved">
      <h3>Total Problems Solved: 114</h3>
    </section>
    <script>var all_rating = [];</script>
  `;

  let currentHtml = ratedHtml;
  const mockFetch = async () => ({ ok: true, status: 200, text: async () => currentHtml });

  let fakeNow = 1798700000000;
  const first = await getCodeChefStats('kushal_sachdev', {
    fetchImpl: mockFetch,
    nowFn: () => fakeNow,
  });
  assert.equal(first.currentRating, 1225);
  assert.equal(first.ratingStale, false);

  // CodeChef later omits rating section while solved count increases -> keep 1225 marked stale, update solved to 114
  currentHtml = omittedHtml;
  fakeNow += CACHE_DURATION_MS + 1;
  const fallback = await getCodeChefStats('kushal_sachdev', {
    fetchImpl: mockFetch,
    nowFn: () => fakeNow,
  });
  assert.equal(fallback.currentRating, 1225);
  assert.equal(fallback.highestRating, 1225);
  assert.equal(fallback.stars, 1);
  assert.equal(fallback.totalProblemsSolved, 114);
  assert.equal(fallback.pastContests.length, 1);
  assert.equal(fallback.ratingStale, true);
  assert.equal(fallback.ratingCachedAt, first.lastUpdated);

  // Different username never inherits another user's cached rating
  const otherUser = await getCodeChefStats('brand_new_unrated', {
    fetchImpl: mockFetch,
    nowFn: () => fakeNow,
  });
  assert.equal(otherUser.currentRating, null);
  assert.equal(otherUser.ratingStale, false);
});
