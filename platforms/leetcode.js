/**
 * platforms/leetcode.js
 *
 * Fetches and calculates LeetCode stats from LeetCode's public GraphQL endpoint:
 *   - Contest rating, contests attended, and past contest history
 *   - Total solved problems broken down by Easy / Medium / Hard
 *   - Current daily streak calculated from LeetCode's submissionCalendar
 *
 * Note on LeetCode's streak timezone:
 *   LeetCode's submissionCalendar only provides UTC-midnight day buckets (not exact
 *   submission timestamps for past days), so the calendar streak is computed in UTC days.
 *   Past contest start times include exact timestamps and are shown in Asia/Kolkata (IST) time.
 *
 * Includes a 5-minute in-memory cache (bypassed when forceRefresh is true).
 */

const LEETCODE_GRAPHQL_URL = 'https://leetcode.com/graphql';

// Cache responses for 5 minutes (5 * 60 * 1000 milliseconds).
const CACHE_DURATION_MS = 5 * 60 * 1000;

// Cache upcoming contests for 30 minutes (30 * 60 * 1000 milliseconds).
const UPCOMING_CACHE_DURATION_MS = 30 * 60 * 1000;

// Stop waiting if LeetCode takes longer than 15 seconds to respond.
const REQUEST_TIMEOUT_MS = 15000;

// Past contest dates are formatted in India Standard Time (Asia/Kolkata).
const TIMEZONE = 'Asia/Kolkata';

// How many recent attended contests to show in the table.
const MAX_PAST_CONTESTS = 10;

const kolkataDateFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

// Single GraphQL query to fetch profile stats, calendar, and contest history at once.
const LEETCODE_PROFILE_QUERY = `
  query getUserProfile($username: String!) {
    matchedUser(username: $username) {
      username
      submitStatsGlobal {
        acSubmissionNum {
          difficulty
          count
        }
      }
      userCalendar {
        streak
        totalActiveDays
        submissionCalendar
      }
    }
    userContestRanking(username: $username) {
      attendedContestsCount
      rating
      globalRanking
      topPercentage
    }
    userContestRankingHistory(username: $username) {
      attended
      problemsSolved
      totalProblems
      rating
      ranking
      contest {
        title
        startTime
      }
    }
  }
`;

// GraphQL query for upcoming LeetCode contests.
const LEETCODE_UPCOMING_QUERY = `
  query getUpcomingContests {
    upcomingContests {
      title
      titleSlug
      startTime
      duration
    }
  }
`;

// In-memory cache holding the last successful LeetCode result.
let cache = {
  username: null,
  data: null,
  fetchedAt: 0,
};

// If a fetch is already running for the same username, share it instead of starting a duplicate.
let inFlightPromise = null;
let inFlightUsername = null;

// Separate 30-minute cache for LeetCode upcoming contests.
let upcomingCache = {
  contests: null,
  fetchedAt: 0,
};
let upcomingInFlightPromise = null;

/**
 * Converts a JavaScript Date into a "YYYY-MM-DD" string in Asia/Kolkata time.
 */
function formatDateInKolkata(date) {
  const parts = kolkataDateFormatter.formatToParts(date);
  const year = parts.find((part) => part.type === 'year').value;
  const month = parts.find((part) => part.type === 'month').value;
  const day = parts.find((part) => part.type === 'day').value;
  return `${year}-${month}-${day}`;
}

/**
 * Given a "YYYY-MM-DD" string, returns the previous calendar day as "YYYY-MM-DD".
 */
function getPreviousDateString(dateStr) {
  const [year, month, day] = dateStr.split('-').map(Number);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  utcDate.setUTCDate(utcDate.getUTCDate() - 1);
  return utcDate.toISOString().slice(0, 10);
}

/**
 * Extracts Easy, Medium, Hard, and total solved counts from matchedUser.
 */
function extractSolvedCounts(matchedUser) {
  const list =
    matchedUser &&
    matchedUser.submitStatsGlobal &&
    Array.isArray(matchedUser.submitStatsGlobal.acSubmissionNum)
      ? matchedUser.submitStatsGlobal.acSubmissionNum
      : [];

  const solved = { total: 0, easy: 0, medium: 0, hard: 0 };

  for (const item of list) {
    if (!item || typeof item.count !== 'number') continue;
    if (item.difficulty === 'All') solved.total = item.count;
    if (item.difficulty === 'Easy') solved.easy = item.count;
    if (item.difficulty === 'Medium') solved.medium = item.count;
    if (item.difficulty === 'Hard') solved.hard = item.count;
  }

  // Fallback in case "All" is omitted.
  if (solved.total === 0 && (solved.easy || solved.medium || solved.hard)) {
    solved.total = solved.easy + solved.medium + solved.hard;
  }

  return solved;
}

/**
 * Calculates the current daily streak from LeetCode's submissionCalendar.
 * LeetCode keys submissionCalendar by UTC-midnight Unix timestamps (in seconds),
 * so days are evaluated in UTC. Does not break the streak if nothing is solved today yet.
 */
function calculateUtcStreak(submissionCalendar, nowDate = new Date()) {
  let calendarMap = {};

  if (typeof submissionCalendar === 'string' && submissionCalendar.trim()) {
    try {
      calendarMap = JSON.parse(submissionCalendar);
    } catch {
      calendarMap = {};
    }
  } else if (submissionCalendar && typeof submissionCalendar === 'object') {
    calendarMap = submissionCalendar;
  }

  const activeUtcDates = new Set();
  for (const [timestampStr, count] of Object.entries(calendarMap)) {
    const timestampSec = Number(timestampStr);
    if (Number.isFinite(timestampSec) && Number(count) > 0) {
      const utcDate = new Date(timestampSec * 1000).toISOString().slice(0, 10);
      activeUtcDates.add(utcDate);
    }
  }

  const todayUtc = nowDate.toISOString().slice(0, 10);
  const yesterdayUtc = getPreviousDateString(todayUtc);
  const solvedTodayUtc = activeUtcDates.has(todayUtc);

  let checkDate = null;
  if (solvedTodayUtc) {
    checkDate = todayUtc;
  } else if (activeUtcDates.has(yesterdayUtc)) {
    checkDate = yesterdayUtc;
  }

  let currentStreak = 0;
  while (checkDate && activeUtcDates.has(checkDate)) {
    currentStreak += 1;
    checkDate = getPreviousDateString(checkDate);
  }

  return {
    currentStreak,
    solvedTodayUtc,
  };
}

/**
 * Sends a single GraphQL request to LeetCode and returns the `data` object.
 */
async function fetchLeetCodeGraphQL(username, fetchImpl = fetch) {
  let response;
  try {
    response = await fetchImpl(LEETCODE_GRAPHQL_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Referer: 'https://leetcode.com/',
        'User-Agent': 'cp-tracker/1.0',
      },
      body: JSON.stringify({
        query: LEETCODE_PROFILE_QUERY,
        variables: { username },
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (err) {
    const networkError = new Error(`Could not connect to LeetCode: ${err.message}`);
    networkError.statusCode = 502;
    throw networkError;
  }

  let json;
  try {
    json = await response.json();
  } catch {
    const parseError = new Error(
      `LeetCode returned an unreadable response (HTTP ${response.status}).`
    );
    parseError.statusCode = 502;
    throw parseError;
  }

  if (!response.ok) {
    const httpError = new Error(`LeetCode API error (HTTP ${response.status}).`);
    httpError.statusCode = response.status >= 400 && response.status < 500 ? 400 : 502;
    throw httpError;
  }

  // If the user does not exist, matchedUser is null (sometimes alongside a GraphQL error).
  if (!json.data || !json.data.matchedUser) {
    const gqlMessage =
      Array.isArray(json.errors) && json.errors[0] && json.errors[0].message
        ? json.errors[0].message
        : `LeetCode user "${username}" was not found.`;
    const notFoundError = new Error(gqlMessage);
    notFoundError.statusCode = 400;
    throw notFoundError;
  }

  return json.data;
}

/**
 * Formats GraphQL response data into clean dashboard stats.
 */
function buildLeetCodeStats(data, fetchedAtMs) {
  const matchedUser = data.matchedUser;
  const ranking = data.userContestRanking || null;
  const rawHistory = Array.isArray(data.userContestRankingHistory)
    ? data.userContestRankingHistory
    : [];

  // userContestRankingHistory contains every contest; keep only the ones the user attended.
  const attendedContests = rawHistory.filter((entry) => entry && entry.attended === true);
  const contestsAttended =
    ranking && typeof ranking.attendedContestsCount === 'number'
      ? ranking.attendedContestsCount
      : attendedContests.length;

  const hasContestHistory =
    contestsAttended > 0 && ranking !== null && typeof ranking.rating === 'number';

  // Full chronological contest list for the rating-over-time graph.
  const ratingHistory = attendedContests.map((entry, index) => {
    const newRating = typeof entry.rating === 'number' ? Math.round(entry.rating) : null;
    const prevRating =
      index === 0
        ? newRating !== null && newRating >= 1000
          ? 1500
          : null
        : typeof attendedContests[index - 1].rating === 'number'
          ? Math.round(attendedContests[index - 1].rating)
          : null;

    return {
      contestName: entry.contest && entry.contest.title ? entry.contest.title : 'Contest',
      date:
        entry.contest && typeof entry.contest.startTime === 'number'
          ? formatDateInKolkata(new Date(entry.contest.startTime * 1000))
          : 'Unknown',
      rank: entry.ranking ?? null,
      rating: newRating,
      ratingChange: newRating !== null && prevRating !== null ? newRating - prevRating : null,
    };
  });

  const pastContests = attendedContests
    .slice(-MAX_PAST_CONTESTS)
    .reverse()
    .map((entry) => ({
      title: entry.contest && entry.contest.title ? entry.contest.title : 'Contest',
      date:
        entry.contest && typeof entry.contest.startTime === 'number'
          ? formatDateInKolkata(new Date(entry.contest.startTime * 1000))
          : 'Unknown',
      rank: entry.ranking,
      rating: typeof entry.rating === 'number' ? Math.round(entry.rating) : null,
      problemsSolved: typeof entry.problemsSolved === 'number' ? entry.problemsSolved : 0,
      totalProblems: typeof entry.totalProblems === 'number' ? entry.totalProblems : 0,
    }));

  const solved = extractSolvedCounts(matchedUser);
  const calendarString =
    matchedUser.userCalendar && matchedUser.userCalendar.submissionCalendar
      ? matchedUser.userCalendar.submissionCalendar
      : '{}';
  const streakInfo = calculateUtcStreak(calendarString, new Date(fetchedAtMs));

  return {
    platform: 'leetcode',
    username: matchedUser.username,
    profileUrl: `https://leetcode.com/u/${encodeURIComponent(matchedUser.username)}/`,
    contestRating: hasContestHistory ? Math.round(ranking.rating) : null,
    contestsAttended: hasContestHistory ? contestsAttended : 0,
    hasContestHistory,
    solved,
    currentStreak: streakInfo.currentStreak,
    solvedTodayUtc: streakInfo.solvedTodayUtc,
    streakTimezone: 'UTC',
    pastContests,
    ratingHistory,
    totalPastContests: attendedContests.length,
    lastUpdated: new Date(fetchedAtMs).toISOString(),
    fromCache: false,
  };
}

/**
 * Fetches LeetCode stats for a username, using the 5-minute cache unless forceRefresh is true.
 */
async function getLeetCodeStats(username, options = {}) {
  const { forceRefresh = false, fetchImpl = fetch, nowFn = Date.now } = options;

  if (!username || typeof username !== 'string' || !username.trim()) {
    const error = new Error(
      'No LeetCode username is set in config.json. Add your username and click Refresh.'
    );
    error.statusCode = 400;
    throw error;
  }

  const cleanUsername = username.trim();
  const normalizedUsername = cleanUsername.toLowerCase();
  const now = nowFn();

  const isCacheValid =
    !forceRefresh &&
    cache.data !== null &&
    cache.username === normalizedUsername &&
    now - cache.fetchedAt < CACHE_DURATION_MS;

  if (isCacheValid) {
    return {
      ...cache.data,
      fromCache: true,
    };
  }

  if (inFlightPromise && inFlightUsername === normalizedUsername) {
    return inFlightPromise;
  }

  inFlightUsername = normalizedUsername;
  inFlightPromise = (async () => {
    const data = await fetchLeetCodeGraphQL(cleanUsername, fetchImpl);
    const fetchedAt = nowFn();
    const stats = buildLeetCodeStats(data, fetchedAt);

    cache = {
      username: normalizedUsername,
      data: stats,
      fetchedAt,
    };

    return stats;
  })();

  try {
    return await inFlightPromise;
  } finally {
    inFlightPromise = null;
    inFlightUsername = null;
  }
}

/**
 * Fetches upcoming LeetCode contests from LeetCode's GraphQL endpoint.
 * Cached for 30 minutes.
 */
async function getUpcomingLeetCodeContests(options = {}) {
  const { forceRefresh = false, fetchImpl = fetch, nowFn = Date.now } = options;
  const now = nowFn();

  const isCacheValid =
    !forceRefresh &&
    upcomingCache.contests !== null &&
    now - upcomingCache.fetchedAt < UPCOMING_CACHE_DURATION_MS;

  if (isCacheValid) {
    return upcomingCache.contests.filter((contest) => contest.startTimeMs > now);
  }

  if (upcomingInFlightPromise) {
    const list = await upcomingInFlightPromise;
    return list.filter((contest) => contest.startTimeMs > nowFn());
  }

  upcomingInFlightPromise = (async () => {
    let response;
    try {
      response = await fetchImpl(LEETCODE_GRAPHQL_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Referer: 'https://leetcode.com/contest/',
          'User-Agent': 'cp-tracker/1.0',
        },
        body: JSON.stringify({ query: LEETCODE_UPCOMING_QUERY }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      const networkError = new Error(`Could not connect to LeetCode: ${err.message}`);
      networkError.statusCode = 502;
      throw networkError;
    }

    let json;
    try {
      json = await response.json();
    } catch {
      const parseError = new Error(
        `LeetCode returned an unreadable response (HTTP ${response.status}).`
      );
      parseError.statusCode = 502;
      throw parseError;
    }

    if (!response.ok || !json.data || !Array.isArray(json.data.upcomingContests)) {
      const gqlError =
        Array.isArray(json.errors) && json.errors[0] && json.errors[0].message
          ? json.errors[0].message
          : `LeetCode API error (HTTP ${response.status}).`;
      const error = new Error(gqlError);
      error.statusCode = 502;
      throw error;
    }

    const fetchedAt = nowFn();
    const contests = json.data.upcomingContests
      .filter((contest) => contest && typeof contest.startTime === 'number')
      .map((contest) => ({
        platform: 'leetcode',
        platformLabel: 'LeetCode',
        name: contest.title || 'LeetCode Contest',
        startTimeMs: contest.startTime * 1000,
        durationSeconds: typeof contest.duration === 'number' ? contest.duration : 0,
        url: contest.titleSlug
          ? `https://leetcode.com/contest/${encodeURIComponent(contest.titleSlug)}/`
          : 'https://leetcode.com/contest/',
      }));

    upcomingCache = { contests, fetchedAt };
    return contests;
  })();

  try {
    const list = await upcomingInFlightPromise;
    return list.filter((contest) => contest.startTimeMs > nowFn());
  } finally {
    upcomingInFlightPromise = null;
  }
}

/**
 * Clears internal cache and in-flight state (useful in automated tests).
 */
function resetStateForTests() {
  cache = { username: null, data: null, fetchedAt: 0 };
  upcomingCache = { contests: null, fetchedAt: 0 };
  inFlightPromise = null;
  inFlightUsername = null;
  upcomingInFlightPromise = null;
}

module.exports = {
  getLeetCodeStats,
  getUpcomingLeetCodeContests,
  buildLeetCodeStats,
  calculateUtcStreak,
  extractSolvedCounts,
  formatDateInKolkata,
  resetStateForTests,
  LEETCODE_PROFILE_QUERY,
  LEETCODE_UPCOMING_QUERY,
  CACHE_DURATION_MS,
  UPCOMING_CACHE_DURATION_MS,
};
