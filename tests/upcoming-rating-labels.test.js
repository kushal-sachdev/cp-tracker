/**
 * tests/upcoming-rating-labels.test.js
 *
 * Tests for contest rating eligibility badges in Upcoming Contests across
 * Codeforces, LeetCode, and CodeChef.
 * Run with: npm test
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadBadgeFunction() {
  const appSource = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8');
  const match = appSource.match(/function getContestRatingBadge\(contest, userRatings\) \{[\s\S]*?\n\}/);
  assert.ok(match, 'Could not find getContestRatingBadge in public/app.js');
  const context = {};
  vm.runInNewContext(match[0], context);
  return context.getContestRatingBadge;
}

test('getContestRatingBadge handles unrated keyword, official info, and LeetCode rules', () => {
  const getContestRatingBadge = loadBadgeFunction();
  const ratings = { codeforces: 1500, leetcode: null, codechef: 1200 };

  assert.equal(
    getContestRatingBadge({ platform: 'codeforces', name: 'Practice Round (Unrated)' }, ratings).label,
    'Unrated'
  );
  assert.equal(
    getContestRatingBadge({ platform: 'codeforces', name: 'Special Round', officialRated: false }, ratings).label,
    'Unrated'
  );
  assert.equal(
    getContestRatingBadge(
      { platform: 'codeforces', name: 'Special Round', officialRated: true, officialMaxRating: 1399 },
      ratings
    ).label,
    'Likely unrated'
  );

  assert.equal(
    getContestRatingBadge({ platform: 'leetcode', name: 'Weekly Contest 535' }, ratings).label,
    'Likely rated'
  );
  assert.equal(
    getContestRatingBadge({ platform: 'leetcode', name: 'Biweekly Contest 199' }, ratings).label,
    'Likely rated'
  );
  assert.equal(
    getContestRatingBadge({ platform: 'leetcode', name: 'Spring Invitational' }, ratings).label,
    'Check contest page'
  );
});

test('getContestRatingBadge follows Codeforces division cutoffs and overlap rules', () => {
  const getContestRatingBadge = loadBadgeFunction();

  // Rating 667 (Newbie) -> Div 4, Div 3, Div 2, Educational, Hello, Global are Likely rated; Div 1 is Likely unrated
  const newbie = { codeforces: 667 };
  assert.equal(getContestRatingBadge({ platform: 'codeforces', name: 'Codeforces Round 999 (Div. 4)' }, newbie).label, 'Likely rated');
  assert.equal(getContestRatingBadge({ platform: 'codeforces', name: 'Codeforces Round 1143 (Div. 3)' }, newbie).label, 'Likely rated');
  assert.equal(getContestRatingBadge({ platform: 'codeforces', name: 'Codeforces Round 1145 (Div. 2)' }, newbie).label, 'Likely rated');
  assert.equal(getContestRatingBadge({ platform: 'codeforces', name: 'Educational Codeforces Round 198 (Rated for Div. 2)' }, newbie).label, 'Likely rated');
  assert.equal(getContestRatingBadge({ platform: 'codeforces', name: 'Hello 2027' }, newbie).label, 'Likely rated');
  assert.equal(getContestRatingBadge({ platform: 'codeforces', name: 'Codeforces Round 999 (Div. 1)' }, newbie).label, 'Likely unrated');

  // Rating 1650 (Expert) -> Div 4 & Div 3 Likely unrated; Div 2 Likely rated
  const expert = { codeforces: 1650 };
  assert.equal(getContestRatingBadge({ platform: 'codeforces', name: 'Codeforces Round 999 (Div. 4)' }, expert).label, 'Likely unrated');
  assert.equal(getContestRatingBadge({ platform: 'codeforces', name: 'Codeforces Round 999 (Div. 3)' }, expert).label, 'Likely unrated');
  assert.equal(getContestRatingBadge({ platform: 'codeforces', name: 'Codeforces Round 999 (Div. 2)' }, expert).label, 'Likely rated');

  // Rating 1950 (Candidate Master) -> Div 1 Likely rated, Educational Likely rated, generic Div 2 Check contest page
  const cm = { codeforces: 1950 };
  assert.equal(getContestRatingBadge({ platform: 'codeforces', name: 'Codeforces Round 999 (Div. 1)' }, cm).label, 'Likely rated');
  assert.equal(getContestRatingBadge({ platform: 'codeforces', name: 'Educational Codeforces Round 198 (Rated for Div. 2)' }, cm).label, 'Likely rated');
  assert.equal(getContestRatingBadge({ platform: 'codeforces', name: 'Codeforces Round 999 (Div. 2)' }, cm).label, 'Check contest page');

  // Unknown contest type or missing rating -> Check contest page
  assert.equal(getContestRatingBadge({ platform: 'codeforces', name: 'Kotlin Heroes: Episode 12' }, newbie).label, 'Check contest page');
  assert.equal(getContestRatingBadge({ platform: 'codeforces', name: 'Codeforces Round 1145 (Div. 2)' }, { codeforces: undefined }).label, 'Check contest page');
});

test('getContestRatingBadge follows CodeChef Starters and division cutoffs', () => {
  const getContestRatingBadge = loadBadgeFunction();

  // Rating 1225 -> Div 4 (<1400), Starters Likely rated; Div 3/2/1 Likely unrated
  const div4 = { codechef: 1225 };
  assert.equal(getContestRatingBadge({ platform: 'codechef', name: 'Starters 272' }, div4).label, 'Likely rated');
  assert.equal(getContestRatingBadge({ platform: 'codechef', name: 'Starters 272 (Division 4)' }, div4).label, 'Likely rated');
  assert.equal(getContestRatingBadge({ platform: 'codechef', name: 'Starters 272 (Division 3)' }, div4).label, 'Likely unrated');

  // Rating 1750 -> Div 2 (1600-1999)
  const div2 = { codechef: 1750 };
  assert.equal(getContestRatingBadge({ platform: 'codechef', name: 'Starters 272 (Div. 2)' }, div2).label, 'Likely rated');
  assert.equal(getContestRatingBadge({ platform: 'codechef', name: 'Starters 272 (Div. 4)' }, div2).label, 'Likely unrated');

  // Unfamiliar event -> Check contest page
  assert.equal(getContestRatingBadge({ platform: 'codechef', name: 'CodeChef Hiring Challenge' }, div4).label, 'Check contest page');
});
