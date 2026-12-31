/**
 * platforms/codeforces.js
 *
 * Fetches and calculates Codeforces stats using the official Codeforces API:
 *   1. user.info   -> current rating, max rating, and rank
 *   2. user.rating -> rated contest history
 *   3. user.status -> submissions (used for unique solved problems and daily streak)
 *
 * Includes:
 *   - A 5-minute in-memory cache so we do not re-fetch on every page reload
 *   - A 2-second minimum pause between Codeforces API calls to respect rate limits
 */

const CODEFORCES_API_BASE = 'https://codeforces.com/api';

// Cache responses for 5 minutes (5 * 60 * 1000 milliseconds).
const CACHE_DURATION_MS = 5 * 60 * 1000;

// Cache upcoming contests for 30 minutes (30 * 60 * 1000 milliseconds).
const UPCOMING_CACHE_DURATION_MS = 30 * 60 * 1000;

// Codeforces recommends waiting at least 2 seconds between API calls.
// Using 2100 ms gives a tiny buffer so small timer inaccuracies never go under 2 seconds.
const MIN_API_DELAY_MS = 2100;

// Stop waiting if Codeforces takes longer than 15 seconds to respond.
const REQUEST_TIMEOUT_MS = 15000;

// Streak days are counted using India Standard Time (Asia/Kolkata).
const TIMEZONE = 'Asia/Kolkata';

// Formatter that extracts year, month, and day in Asia/Kolkata time.
const kolkataDateFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

// In-memory cache holding the last successful Codeforces result.
let cache = {
  handle: null,
  data: null,
  fetchedAt: 0,
};

// Track when the most recent Codeforces API request finished.
let lastApiCallTime = 0;

// A promise chain that ensures API calls happen one at a time, never in parallel.
let apiQueue = Promise.resolve();

// If a full stats fetch is already running, reuse it instead of starting a duplicate one.
let inFlightPromise = null;
let inFlightHandle = null;

// Separate 30-minute cache for Codeforces upcoming contests.
let upcomingCache = {
  contests: null,
  fetchedAt: 0,
};
let upcomingInFlightPromise = null;

/**
 * Simple helper to pause execution for a given number of milliseconds.
 */
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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
 * Shifts a "YYYY-MM-DD" calendar date by `days` (positive or negative).
 * Uses UTC math so month/year rollovers and leap years work automatically.
 */
function addDaysToDateString(dateStr, days) {
  const [year, month, day] = dateStr.split('-').map(Number);
  const utcDate = new Date(Date.UTC(year, month - 1, day + days));
  return utcDate.toISOString().slice(0, 10);
}

/**
 * Given a "YYYY-MM-DD" string, returns the previous calendar day as "YYYY-MM-DD".
 */
function getPreviousDateString(dateStr) {
  return addDaysToDateString(dateStr, -1);
}

/**
 * Returns the Monday ("YYYY-MM-DD") of the week containing `dateStr`.
 */
function getWeekStartDateString(dateStr) {
  const [year, month, day] = dateStr.split('-').map(Number);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  const daysSinceMonday = (utcDate.getUTCDay() + 6) % 7;
  utcDate.setUTCDate(utcDate.getUTCDate() - daysSinceMonday);
  return utcDate.toISOString().slice(0, 10);
}

/**
 * Builds a unique identifier for a Codeforces problem so duplicates count once.
 */
function getProblemId(problem = {}) {
  return problem.contestId
    ? `${problem.contestId}-${problem.index}`
    : `${problem.problemsetName || 'other'}-${problem.index || ''}-${problem.name || ''}`;
}

/**
 * Calls one Codeforces API method while waiting at least 2 seconds after the previous call.
 */
async function callCodeforcesApi(method, params, fetchImpl = fetch) {
  const runRequest = async () => {
    const now = Date.now();
    const elapsedSinceLastCall = now - lastApiCallTime;

    // If a previous call ran recently, wait until at least 2 seconds have passed.
    if (lastApiCallTime > 0 && elapsedSinceLastCall < MIN_API_DELAY_MS) {
      await sleep(MIN_API_DELAY_MS - elapsedSinceLastCall);
    }

    const searchParams = new URLSearchParams(params);
    const url = `${CODEFORCES_API_BASE}/${method}?${searchParams.toString()}`;

    let response;
    try {
      response = await fetchImpl(url, {
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      lastApiCallTime = Date.now();
      const networkError = new Error(
        `Could not connect to Codeforces (${method}): ${err.message}`
      );
      networkError.statusCode = 502;
      throw networkError;
    }

    // Save the timestamp so the next call waits at least 2 seconds after this one.
    lastApiCallTime = Date.now();

    let json;
    try {
      json = await response.json();
    } catch {
      const parseError = new Error(
        `Codeforces returned an unreadable response for ${method} (HTTP ${response.status}).`
      );
      parseError.statusCode = 502;
      throw parseError;
    }

    // Codeforces returns { status: "OK", result: ... } on success,
    // or { status: "FAILED", comment: "..." } on errors like an unknown handle.
    if (!response.ok || json.status !== 'OK') {
      const reason = json.comment || `HTTP ${response.status}`;
      const apiError = new Error(`Codeforces API error (${method}): ${reason}`);
      apiError.statusCode = response.status >= 400 && response.status < 500 ? 400 : 502;
      throw apiError;
    }

    return json.result;
  };

  // Chain onto the queue so concurrent requests still respect the 2-second rule.
  const requestPromise = apiQueue.then(runRequest, runRequest);
  apiQueue = requestPromise.catch(() => {});
  return requestPromise;
}

/**
 * Counts unique solved problems and calculates the current daily streak in Asia/Kolkata time.
 * - Only submissions with verdict === "OK" count as solved.
 * - Each unique problem is counted only once.
 * - If nothing is solved today yet, the streak still counts from yesterday backward.
 */
function calculateSolvedStats(submissions, nowDate = new Date()) {
  const solvedProblemIds = new Set();
  const solvedDates = new Set();

  for (const submission of submissions) {
    // Only accepted solutions count.
    if (submission.verdict !== 'OK') {
      continue;
    }

    // Build a unique ID for the problem so solving the same problem twice counts once.
    solvedProblemIds.add(getProblemId(submission.problem));

    // Record the calendar day (in Asia/Kolkata time) of this accepted submission.
    if (typeof submission.creationTimeSeconds === 'number') {
      const submissionDate = new Date(submission.creationTimeSeconds * 1000);
      solvedDates.add(formatDateInKolkata(submissionDate));
    }
  }

  const today = formatDateInKolkata(nowDate);
  const yesterday = getPreviousDateString(today);
  const solvedToday = solvedDates.has(today);

  // Start from today if there is already an accepted submission today.
  // Otherwise, start from yesterday so today's lack of submissions does not break the streak.
  let checkDate = null;
  if (solvedToday) {
    checkDate = today;
  } else if (solvedDates.has(yesterday)) {
    checkDate = yesterday;
  }

  let currentStreak = 0;
  while (checkDate && solvedDates.has(checkDate)) {
    currentStreak += 1;
    checkDate = getPreviousDateString(checkDate);
  }

  return {
    uniqueProblemsSolved: solvedProblemIds.size,
    currentStreak,
    solvedToday,
  };
}

/**
 * Counts unique problems solved during each contest vs upsolved later in practice.
 * - Matches submissions by contestId where verdict === "OK".
 * - Counts each problem (by problem.index) only once per contest.
 * - "Solved in contest": author.participantType is CONTESTANT or OUT_OF_COMPETITION.
 * - "Upsolved later": author.participantType is PRACTICE and not already solved in contest.
 * - VIRTUAL submissions are ignored in both columns.
 */
function calculateContestSolveStats(submissions, contestIds) {
  // Track unique solved problem keys per contestId in two separate Sets so order does not matter.
  const trackerByContest = new Map();
  for (const contestId of contestIds) {
    trackerByContest.set(contestId, {
      inContest: new Set(),
      practice: new Set(),
    });
  }

  for (const submission of submissions) {
    if (submission.verdict !== 'OK') {
      continue;
    }

    const problem = submission.problem || {};
    const contestId = submission.contestId ?? problem.contestId;
    const tracker = trackerByContest.get(contestId);
    if (!tracker) {
      continue;
    }

    const participantType = submission.author && submission.author.participantType;
    const problemKey = problem.index || problem.name;
    if (!problemKey) {
      continue;
    }

    if (participantType === 'CONTESTANT' || participantType === 'OUT_OF_COMPETITION') {
      tracker.inContest.add(problemKey);
    } else if (participantType === 'PRACTICE') {
      tracker.practice.add(problemKey);
    }
    // VIRTUAL (and any other participantType) is intentionally skipped.
  }

  // Build final counts: only count PRACTICE problems not already solved in the contest.
  const countsByContest = new Map();
  for (const [contestId, tracker] of trackerByContest.entries()) {
    let upsolvedLater = 0;
    for (const problemKey of tracker.practice) {
      if (!tracker.inContest.has(problemKey)) {
        upsolvedLater += 1;
      }
    }

    countsByContest.set(contestId, {
      solvedInContest: tracker.inContest.size,
      upsolvedLater,
    });
  }

  return countsByContest;
}

/**
 * Builds a chronological cumulative series of unique problems solved over time (Asia/Kolkata).
 * Each problem only adds +1 on the first day it had an accepted ("OK") submission.
 */
function calculateCumulativeSolvedSeries(submissions, nowDate = new Date()) {
  const firstSolvedByProblem = new Map();

  for (const submission of submissions) {
    if (submission.verdict !== 'OK' || typeof submission.creationTimeSeconds !== 'number') {
      continue;
    }

    const problemId = getProblemId(submission.problem);
    const prevTime = firstSolvedByProblem.get(problemId);
    if (prevTime === undefined || submission.creationTimeSeconds < prevTime) {
      firstSolvedByProblem.set(problemId, submission.creationTimeSeconds);
    }
  }

  if (firstSolvedByProblem.size === 0) {
    return [];
  }

  // Group newly solved unique problems by their Asia/Kolkata calendar date.
  const countByDate = new Map();
  for (const timestampSec of firstSolvedByProblem.values()) {
    const istDate = formatDateInKolkata(new Date(timestampSec * 1000));
    countByDate.set(istDate, (countByDate.get(istDate) || 0) + 1);
  }

  const sortedDates = [...countByDate.keys()].sort();
  const series = [];
  let runningTotal = 0;

  for (const date of sortedDates) {
    runningTotal += countByDate.get(date);
    series.push({ date, total: runningTotal });
  }

  // Extend flat line to today (IST) if no new problems were solved today yet.
  const today = formatDateInKolkata(nowDate);
  if (sortedDates[sortedDates.length - 1] < today) {
    series.push({ date: today, total: runningTotal });
  }

  return series;
}

/**
 * Counts unique problems solved per week (Monday-Sunday in Asia/Kolkata time)
 * for the last `weekCount` weeks (default 12).
 */
function calculateWeeklySolvedSeries(submissions, nowDate = new Date(), weekCount = 12) {
  const today = formatDateInKolkata(nowDate);
  const currentWeekStart = getWeekStartDateString(today);
  const weekLabelFormatter = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

  // Prepare buckets from oldest week to current week.
  const weekStarts = [];
  const solvedByWeek = new Map();
  for (let i = weekCount - 1; i >= 0; i -= 1) {
    const weekStart = addDaysToDateString(currentWeekStart, -7 * i);
    weekStarts.push(weekStart);
    solvedByWeek.set(weekStart, new Set());
  }

  for (const submission of submissions) {
    if (submission.verdict !== 'OK' || typeof submission.creationTimeSeconds !== 'number') {
      continue;
    }

    const istDate = formatDateInKolkata(new Date(submission.creationTimeSeconds * 1000));
    const weekStart = getWeekStartDateString(istDate);
    const weekSet = solvedByWeek.get(weekStart);

    // Count each unique problem at most once within a given week.
    if (weekSet) {
      weekSet.add(getProblemId(submission.problem));
    }
  }

  return weekStarts.map((weekStart) => {
    const [year, month, day] = weekStart.split('-').map(Number);
    const label = weekLabelFormatter.format(new Date(Date.UTC(year, month - 1, day)));
    return {
      weekStart,
      weekEnd: addDaysToDateString(weekStart, 6),
      label,
      count: solvedByWeek.get(weekStart).size,
    };
  });
}

/**
 * Fetches Codeforces stats for a handle, using the 5-minute cache unless forceRefresh is true.
 */
async function getCodeforcesStats(handle, options = {}) {
  const { forceRefresh = false, fetchImpl = fetch, nowFn = Date.now } = options;

  if (!handle || typeof handle !== 'string' || !handle.trim()) {
    const error = new Error(
      'No Codeforces username is set in config.json. Add your handle and try again.'
    );
    error.statusCode = 400;
    throw error;
  }

  const cleanHandle = handle.trim();
  const normalizedHandle = cleanHandle.toLowerCase();
  const now = nowFn();

  // Return cached data if it is for the same handle and less than 5 minutes old.
  const isCacheValid =
    !forceRefresh &&
    cache.data !== null &&
    cache.handle === normalizedHandle &&
    now - cache.fetchedAt < CACHE_DURATION_MS;

  if (isCacheValid) {
    return {
      ...cache.data,
      fromCache: true,
    };
  }

  // If a fetch for this handle is already running, wait for it instead of running another one.
  if (inFlightPromise && inFlightHandle === normalizedHandle) {
    return inFlightPromise;
  }

  inFlightHandle = normalizedHandle;
  inFlightPromise = (async () => {
    // 1. Fetch profile details (current rating, max rating, rank)
    const users = await callCodeforcesApi(
      'user.info',
      { handles: cleanHandle },
      fetchImpl
    );

    if (!Array.isArray(users) || users.length === 0) {
      const error = new Error(`Codeforces user "${cleanHandle}" was not found.`);
      error.statusCode = 400;
      throw error;
    }
    const user = users[0];

    // 2. Fetch rated contest history
    const ratingHistory = await callCodeforcesApi(
      'user.rating',
      { handle: cleanHandle },
      fetchImpl
    );

    // 3. Fetch all submissions to count unique solved problems and daily streak
    const submissions = await callCodeforcesApi(
      'user.status',
      { handle: cleanHandle },
      fetchImpl
    );

    const safeSubmissions = Array.isArray(submissions) ? submissions : [];
    const fetchedAt = nowFn();
    const solvedStats = calculateSolvedStats(safeSubmissions, new Date(fetchedAt));

    const safeRatingHistory = Array.isArray(ratingHistory) ? ratingHistory : [];
    const fullRatingHistory = safeRatingHistory.map((contest) => ({
      contestId: contest.contestId,
      contestName: contest.contestName,
      rank: contest.rank,
      oldRating: contest.oldRating,
      newRating: contest.newRating,
      ratingChange: contest.newRating - contest.oldRating,
      date: formatDateInKolkata(new Date(contest.ratingUpdateTimeSeconds * 1000)),
    }));

    const cumulativeSolvedSeries = calculateCumulativeSolvedSeries(
      safeSubmissions,
      new Date(fetchedAt)
    );
    const weeklySolvedSeries = calculateWeeklySolvedSeries(
      safeSubmissions,
      new Date(fetchedAt),
      12
    );

    const lastFiveContests = safeRatingHistory.slice(-5).reverse();
    const contestSolveCounts = calculateContestSolveStats(
      safeSubmissions,
      lastFiveContests.map((contest) => contest.contestId)
    );

    const recentContests = lastFiveContests.map((contest) => {
      const counts = contestSolveCounts.get(contest.contestId) || {
        solvedInContest: 0,
        upsolvedLater: 0,
      };

      return {
        contestId: contest.contestId,
        contestName: contest.contestName,
        rank: contest.rank,
        oldRating: contest.oldRating,
        newRating: contest.newRating,
        ratingChange: contest.newRating - contest.oldRating,
        date: formatDateInKolkata(new Date(contest.ratingUpdateTimeSeconds * 1000)),
        solvedInContest: counts.solvedInContest,
        upsolvedLater: counts.upsolvedLater,
      };
    });

    const stats = {
      platform: 'codeforces',
      handle: user.handle,
      profileUrl: `https://codeforces.com/profile/${encodeURIComponent(user.handle)}`,
      currentRating: typeof user.rating === 'number' ? user.rating : null,
      maxRating: typeof user.maxRating === 'number' ? user.maxRating : null,
      rank: user.rank || 'Unrated',
      maxRank: user.maxRank || 'Unrated',
      uniqueProblemsSolved: solvedStats.uniqueProblemsSolved,
      currentStreak: solvedStats.currentStreak,
      solvedToday: solvedStats.solvedToday,
      contestsCount: safeRatingHistory.length,
      recentContests,
      ratingHistory: fullRatingHistory,
      cumulativeSolvedSeries,
      weeklySolvedSeries,
      lastUpdated: new Date(fetchedAt).toISOString(),
      fromCache: false,
    };

    // Save the fresh result in cache for the next 5 minutes.
    cache = {
      handle: normalizedHandle,
      data: stats,
      fetchedAt,
    };

    return stats;
  })();

  try {
    return await inFlightPromise;
  } finally {
    inFlightPromise = null;
    inFlightHandle = null;
  }
}

/**
 * Fetches upcoming Codeforces contests (phase === "BEFORE") using contest.list.
 * Cached for 30 minutes and respects the 2-second Codeforces API delay.
 */
async function getUpcomingCodeforcesContests(options = {}) {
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
    const rawContests = await callCodeforcesApi('contest.list', { gym: 'false' }, fetchImpl);
    const fetchedAt = nowFn();

    const contests = (Array.isArray(rawContests) ? rawContests : [])
      .filter(
        (contest) =>
          contest &&
          contest.phase === 'BEFORE' &&
          typeof contest.startTimeSeconds === 'number'
      )
      .map((contest) => ({
        platform: 'codeforces',
        platformLabel: 'Codeforces',
        name: contest.name,
        startTimeMs: contest.startTimeSeconds * 1000,
        durationSeconds: typeof contest.durationSeconds === 'number' ? contest.durationSeconds : 0,
        url: `https://codeforces.com/contest/${encodeURIComponent(contest.id)}`,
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
 * Clears internal cache and rate-limit state (useful in automated tests).
 */
function resetStateForTests() {
  cache = { handle: null, data: null, fetchedAt: 0 };
  upcomingCache = { contests: null, fetchedAt: 0 };
  lastApiCallTime = 0;
  apiQueue = Promise.resolve();
  inFlightPromise = null;
  inFlightHandle = null;
  upcomingInFlightPromise = null;
}

module.exports = {
  getCodeforcesStats,
  getUpcomingCodeforcesContests,
  calculateSolvedStats,
  calculateContestSolveStats,
  calculateCumulativeSolvedSeries,
  calculateWeeklySolvedSeries,
  formatDateInKolkata,
  getPreviousDateString,
  getWeekStartDateString,
  resetStateForTests,
  CACHE_DURATION_MS,
  UPCOMING_CACHE_DURATION_MS,
  MIN_API_DELAY_MS,
};
