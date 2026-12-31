/**
 * platforms/codechef.js
 *
 * Reads a user's public CodeChef profile page (https://www.codechef.com/users/<username>)
 * because CodeChef does not provide an official public API.
 *
 * Extracts:
 *   - Current rating, highest rating, stars, total problems solved
 *   - Current streak computed from embedded userDailySubmissionsStats (Asia/Kolkata)
 *   - Past contests (date, rank, rating, and problems solved) from all_rating & problems-solved
 *
 * Includes:
 *   - A 15-minute in-memory cache so CodeChef is not requested frequently
 *   - A 5-second minimum pause between CodeChef HTTP requests to avoid rate-limit blocks
 *   - Missing fields stay null so the UI displays "Not available" instead of 0 or fake data
 */

const CODECHEF_PROFILE_BASE = 'https://www.codechef.com/users';
const CODECHEF_CONTESTS_API = 'https://www.codechef.com/api/list/contests/all';

// Cache responses for 15 minutes (15 * 60 * 1000 milliseconds).
const CACHE_DURATION_MS = 15 * 60 * 1000;

// Cache upcoming contests for 30 minutes (30 * 60 * 1000 milliseconds).
const UPCOMING_CACHE_DURATION_MS = 30 * 60 * 1000;

// Wait at least 5 seconds between HTTP requests to CodeChef to be polite and avoid blocks.
const MIN_REQUEST_DELAY_MS = 5000;

// Stop waiting if CodeChef takes longer than 15 seconds to respond.
const REQUEST_TIMEOUT_MS = 15000;

// Dates and streaks are evaluated in India Standard Time (Asia/Kolkata).
const TIMEZONE = 'Asia/Kolkata';

// How many recent contests to show in the Past Contests table.
const MAX_PAST_CONTESTS = 10;

const kolkataDateFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

// In-memory cache holding the last successful CodeChef result.
let cache = {
  username: null,
  data: null,
  fetchedAt: 0,
};

// Last known real rating fields per username so temporary CodeChef profile blanks keep displaying safely.
let lastKnownRatings = new Map();

// Track when the last CodeChef request finished so we always wait between requests.
let lastRequestTime = 0;

// Sequential queue so requests never overlap or violate the wait delay.
let requestQueue = Promise.resolve();

// Deduplicate concurrent fetches for the same username.
let inFlightPromise = null;
let inFlightUsername = null;

// Separate 30-minute cache for CodeChef upcoming contests.
let upcomingCache = {
  contests: null,
  fetchedAt: 0,
};
let upcomingInFlightPromise = null;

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
 * Given a "YYYY-MM-DD" string, returns the previous calendar day as "YYYY-MM-DD".
 */
function getPreviousDateString(dateStr) {
  const [year, month, day] = dateStr.split('-').map(Number);
  const utcDate = new Date(Date.UTC(year, month - 1, day - 1));
  return utcDate.toISOString().slice(0, 10);
}

/**
 * Decodes common HTML entities and collapses extra whitespace for contest name matching.
 */
function normalizeText(text) {
  return String(text || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes unpadded dates like "2025-1-5" into "2025-01-05".
 */
function normalizeDateString(rawDate) {
  const match = String(rawDate || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!match) return null;
  const year = match[1];
  const month = match[2].padStart(2, '0');
  const day = match[3].padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Extracts a contest-name -> solved-count map from CodeChef's problems-solved HTML section.
 * Returns null if the problems-solved section itself could not be found.
 */
function extractContestSolvedMap(html) {
  const sectionMatch = html.match(
    /<section class="rating-data-section problems-solved">([\s\S]*?)<\/section>/i
  );
  if (!sectionMatch) {
    return null;
  }

  const sectionHtml = sectionMatch[1];
  const solvedMap = new Map();
  const blockRegex =
    /<div class=['"]content['"]>\s*<h5><span[^>]*>([\s\S]*?)<\/span><\/h5>\s*<p>([\s\S]*?)<\/p>\s*<\/div>/gi;

  let match;
  while ((match = blockRegex.exec(sectionHtml)) !== null) {
    const contestName = normalizeText(match[1]);
    const bodyHtml = match[2];
    const problemSpans =
      bodyHtml.match(/<span style="font-size:\s*12px"[^>]*>[\s\S]*?<\/span>/gi) || [];

    if (contestName) {
      solvedMap.set(contestName, problemSpans.length);
    }
  }

  return solvedMap;
}

/**
 * Calculates the current streak in Asia/Kolkata time from CodeChef's userDailySubmissionsStats.
 * Returns null if userDailySubmissionsStats is missing or unreadable.
 */
function extractCurrentStreak(html, nowDate = new Date()) {
  const statsMatch = html.match(/var\s+userDailySubmissionsStats\s*=\s*(\[[\s\S]*?\]);/);
  if (!statsMatch) {
    return null;
  }

  let dailyList;
  try {
    dailyList = JSON.parse(statsMatch[1]);
  } catch {
    return null;
  }

  if (!Array.isArray(dailyList)) {
    return null;
  }

  const activeDates = new Set();
  for (const item of dailyList) {
    if (!item || Number(item.value) <= 0) continue;
    const normalized = normalizeDateString(item.date);
    if (normalized) {
      activeDates.add(normalized);
    }
  }

  const today = formatDateInKolkata(nowDate);
  const yesterday = getPreviousDateString(today);
  const solvedToday = activeDates.has(today);

  let checkDate = null;
  if (solvedToday) {
    checkDate = today;
  } else if (activeDates.has(yesterday)) {
    checkDate = yesterday;
  }

  let currentStreak = 0;
  while (checkDate && activeDates.has(checkDate)) {
    currentStreak += 1;
    checkDate = getPreviousDateString(checkDate);
  }

  return {
    currentStreak,
    solvedToday,
  };
}

/**
 * Parses a CodeChef profile HTML page into clean dashboard fields.
 * Any value that cannot be found is returned as null (so the UI shows "Not available").
 */
function parseCodeChefProfileHtml(html, username, fetchedAtMs = Date.now()) {
  if (
    /Attention Required!\s*\|\s*Cloudflare/i.test(html) ||
    /cf-browser-verification|Verify you are human/i.test(html)
  ) {
    const blockedError = new Error(
      'CodeChef blocked this automated request with an anti-bot challenge. Try opening your profile directly.'
    );
    blockedError.statusCode = 502;
    throw blockedError;
  }

  // Parse all_rating JSON array embedded in the profile page.
  let allRating = [];
  let hasAllRatingVar = false;
  const allRatingMatch = html.match(/var\s+all_rating\s*=\s*(\[[\s\S]*?\]);/);
  if (allRatingMatch) {
    hasAllRatingVar = true;
    try {
      const parsed = JSON.parse(allRatingMatch[1]);
      if (Array.isArray(parsed)) {
        allRating = parsed;
      }
    } catch {
      allRating = [];
    }
  }

  // Fallback to Drupal.settings.date_versus_rating.all if all_rating is empty.
  if (allRating.length === 0) {
    const drupalMatch = html.match(/"date_versus_rating"\s*:\s*\{\s*"all"\s*:\s*(\[[\s\S]*?\])\s*,/);
    if (drupalMatch) {
      hasAllRatingVar = true;
      try {
        const parsed = JSON.parse(drupalMatch[1]);
        if (Array.isArray(parsed) && parsed.length > 0) {
          allRating = parsed;
        }
      } catch {
        // Ignore malformed Drupal rating array.
      }
    }
  }

  // Verify this actually looks like a CodeChef profile page before trusting missing fields.
  const hasRatingHeader = /class="rating-header/i.test(html) || /class="rating-number"/i.test(html);
  if (!hasRatingHeader && !hasAllRatingVar) {
    const parseError = new Error(
      'Could not read CodeChef profile data from the page (layout may have changed or access was blocked).'
    );
    parseError.statusCode = 502;
    throw parseError;
  }

  // Current rating: look for the leading number inside <div class="rating-number">.
  let currentRating = null;
  const ratingMatch = html.match(/<div class="rating-number">\s*(\d+)/i);
  if (ratingMatch) {
    const parsedRating = Number(ratingMatch[1]);
    // Do not show 0 as a rating when there is no contest history.
    if (Number.isFinite(parsedRating) && (parsedRating > 0 || allRating.length > 0)) {
      currentRating = parsedRating;
    }
  } else if (allRating.length > 0) {
    const lastRating = Number(allRating[allRating.length - 1]?.rating);
    if (Number.isFinite(lastRating) && lastRating > 0) {
      currentRating = lastRating;
    }
  }

  // Highest rating: <small>(Highest Rating 3445)</small>
  let highestRating = null;
  const highestMatch = html.match(/\(Highest Rating\s+(\d+)\)/i);
  if (highestMatch) {
    const parsedHighest = Number(highestMatch[1]);
    if (Number.isFinite(parsedHighest) && (parsedHighest > 0 || allRating.length > 0)) {
      highestRating = parsedHighest;
    }
  } else if (allRating.length > 0) {
    const numericRatings = allRating
      .map((entry) => Number(entry?.rating))
      .filter((val) => Number.isFinite(val) && val > 0);
    if (numericRatings.length > 0) {
      highestRating = Math.max(...numericRatings);
    }
  }

  // Stars: prefer <div class="rating-star">, fallback to username star pill (<span class='rating'>1★</span>).
  let stars = null;
  const starBlockMatch = html.match(/<div class="rating-star">([\s\S]*?)<\/div>/i);
  if (starBlockMatch) {
    const starMatches = starBlockMatch[1].match(/&#9733;|★/g) || [];
    if (starMatches.length > 0) {
      stars = starMatches.length;
    }
  }
  if (stars === null) {
    const starBadgeMatch = html.match(
      /<span[^>]*class=['"][^'"]*\brating\b[^'"]*['"][^>]*>\s*(\d+)\s*(?:&#9733;|★)/i
    );
    if (starBadgeMatch) {
      const parsedStars = Number(starBadgeMatch[1]);
      if (Number.isFinite(parsedStars) && parsedStars > 0) {
        stars = parsedStars;
      }
    }
  }

  // Total problems solved: <h3>Total Problems Solved: 632</h3>
  let totalProblemsSolved = null;
  const solvedMatch = html.match(/<h3>\s*Total Problems Solved:\s*(\d+)\s*<\/h3>/i);
  if (solvedMatch) {
    const parsedSolved = Number(solvedMatch[1]);
    if (Number.isFinite(parsedSolved)) {
      totalProblemsSolved = parsedSolved;
    }
  }

  // Current streak from userDailySubmissionsStats (IST).
  const streakInfo = extractCurrentStreak(html, new Date(fetchedAtMs));

  // Past contests and rating history.
  const contestSolvedMap = extractContestSolvedMap(html);
  const ratingHistory = allRating.map((entry, index) => {
    const title = normalizeText(entry.name || entry.code || 'Contest');
    const ratingValue =
      entry.rating !== undefined && entry.rating !== null && entry.rating !== ''
        ? Number(entry.rating)
        : null;

    const prevRatingValue =
      index === 0
        ? 1500
        : allRating[index - 1].rating !== undefined && allRating[index - 1].rating !== null
          ? Number(allRating[index - 1].rating)
          : null;

    const ratingChange =
      ratingValue !== null &&
      Number.isFinite(ratingValue) &&
      prevRatingValue !== null &&
      Number.isFinite(prevRatingValue)
        ? ratingValue - prevRatingValue
        : null;

    let date = normalizeDateString(entry.end_date);
    if (!date && entry.getyear && entry.getmonth && entry.getday) {
      date = normalizeDateString(`${entry.getyear}-${entry.getmonth}-${entry.getday}`);
    }

    const rankValue =
      entry.rank !== undefined && entry.rank !== null && entry.rank !== ''
        ? Number(entry.rank)
        : null;

    let problemsSolved = null;
    if (contestSolvedMap !== null) {
      if (contestSolvedMap.has(title)) {
        problemsSolved = contestSolvedMap.get(title);
      } else if (contestSolvedMap.size > 0) {
        problemsSolved = 0;
      }
    }

    return {
      contestName: title,
      date: date || 'Unknown',
      rank: rankValue !== null && Number.isFinite(rankValue) ? rankValue : null,
      rating: ratingValue !== null && Number.isFinite(ratingValue) ? ratingValue : null,
      ratingChange,
      problemsSolved,
    };
  });

  const pastContests = ratingHistory.slice(-MAX_PAST_CONTESTS).reverse();

  return {
    platform: 'codechef',
    username,
    profileUrl: `${CODECHEF_PROFILE_BASE}/${encodeURIComponent(username)}`,
    currentRating,
    highestRating,
    stars,
    totalProblemsSolved,
    currentStreak: streakInfo ? streakInfo.currentStreak : null,
    solvedToday: streakInfo ? streakInfo.solvedToday : null,
    ratingHistory,
    pastContests,
    totalContests: ratingHistory.length,
    lastUpdated: new Date(fetchedAtMs).toISOString(),
    fromCache: false,
  };
}

/**
 * Runs a CodeChef network request inside the sequential queue,
 * waiting at least 5 seconds after the previous CodeChef request.
 */
function enqueueCodeChefRequest(taskFn) {
  const runRequest = async () => {
    const now = Date.now();
    const elapsed = now - lastRequestTime;
    if (lastRequestTime > 0 && elapsed < MIN_REQUEST_DELAY_MS) {
      await sleep(MIN_REQUEST_DELAY_MS - elapsed);
    }

    try {
      return await taskFn();
    } finally {
      lastRequestTime = Date.now();
    }
  };

  const requestPromise = requestQueue.then(runRequest, runRequest);
  requestQueue = requestPromise.catch(() => {});
  return requestPromise;
}

/**
 * Fetches a CodeChef public profile page while waiting at least 5 seconds between requests.
 */
async function fetchCodeChefProfileHtml(username, fetchImpl = fetch) {
  return enqueueCodeChefRequest(async () => {
    const url = `${CODECHEF_PROFILE_BASE}/${encodeURIComponent(username)}`;
    let response;
    try {
      // Use redirect: "manual" because CodeChef redirects non-existent usernames (302) to /.
      response = await fetchImpl(url, {
        redirect: 'manual',
        headers: {
          'User-Agent': 'cp-tracker/1.0',
          Accept: 'text/html,application/xhtml+xml',
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      const networkError = new Error(`Could not connect to CodeChef: ${err.message}`);
      networkError.statusCode = 502;
      throw networkError;
    }

    if (response.status === 301 || response.status === 302 || response.status === 404) {
      const notFoundError = new Error(`CodeChef user "${username}" was not found.`);
      notFoundError.statusCode = 400;
      throw notFoundError;
    }

    if (response.status === 403 || response.status === 429) {
      const blockedError = new Error(
        `CodeChef temporarily blocked or rate-limited the request (HTTP ${response.status}). Please wait and try again later.`
      );
      blockedError.statusCode = 502;
      throw blockedError;
    }

    if (!response.ok) {
      const httpError = new Error(`CodeChef returned HTTP ${response.status}.`);
      httpError.statusCode = 502;
      throw httpError;
    }

    return response.text();
  });
}

/**
 * Fetches CodeChef stats for a username, using a 15-minute cache unless forceRefresh is true.
 */
async function getCodeChefStats(username, options = {}) {
  const { forceRefresh = false, fetchImpl = fetch, nowFn = Date.now } = options;

  if (!username || typeof username !== 'string' || !username.trim()) {
    const error = new Error(
      'No CodeChef username is set in config.json. Add your username and click Refresh.'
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
    const html = await fetchCodeChefProfileHtml(cleanUsername, fetchImpl);
    const fetchedAt = nowFn();
    const parsed = parseCodeChefProfileHtml(html, cleanUsername, fetchedAt);

    let stats = {
      ...parsed,
      ratingStale: false,
      ratingCachedAt: null,
    };

    if (typeof stats.currentRating === 'number') {
      lastKnownRatings.set(normalizedUsername, {
        currentRating: stats.currentRating,
        highestRating: stats.highestRating,
        stars: stats.stars,
        ratingHistory: stats.ratingHistory,
        pastContests: stats.pastContests,
        totalContests: stats.totalContests,
        cachedAt: stats.lastUpdated,
      });
    } else if (lastKnownRatings.has(normalizedUsername)) {
      const prev = lastKnownRatings.get(normalizedUsername);
      const hasHistoryNow = stats.ratingHistory.length > 0;
      stats = {
        ...stats,
        currentRating: prev.currentRating,
        highestRating: stats.highestRating !== null ? stats.highestRating : prev.highestRating,
        stars: stats.stars !== null ? stats.stars : prev.stars,
        ratingHistory: hasHistoryNow ? stats.ratingHistory : prev.ratingHistory,
        pastContests: hasHistoryNow ? stats.pastContests : prev.pastContests,
        totalContests: hasHistoryNow ? stats.totalContests : prev.totalContests,
        ratingStale: true,
        ratingCachedAt: prev.cachedAt,
      };
    }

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
 * Parses a CodeChef contest date string into UTC milliseconds, assuming IST (+05:30)
 * if the raw date string has no timezone offset so UTC servers stay accurate.
 */
function parseCodeChefDateMs(rawDate) {
  if (!rawDate || typeof rawDate !== 'string') return NaN;
  const trimmed = rawDate.trim();
  if (!trimmed) return NaN;

  // ISO dates that already specify Z or +/-HH:MM parse unambiguously in any server timezone.
  if (/Z$|[+-]\d{2}:?\d{2}$/i.test(trimmed)) {
    return Date.parse(trimmed);
  }

  // Common CodeChef formats without offset (e.g. "2026-01-07 20:00:00" or "07 Jan 2026 20:00:00") are IST.
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(trimmed)) {
    return Date.parse(`${trimmed.replace(' ', 'T')}+05:30`);
  }

  return Date.parse(`${trimmed} GMT+0530`);
}

/**
 * Fetches upcoming CodeChef contests from /api/list/contests/all.
 * Cached for 30 minutes and respects the 5-second delay between CodeChef requests.
 */
async function getUpcomingCodeChefContests(options = {}) {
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
    const json = await enqueueCodeChefRequest(async () => {
      let response;
      try {
        response = await fetchImpl(CODECHEF_CONTESTS_API, {
          headers: {
            'User-Agent': 'cp-tracker/1.0',
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
      } catch (err) {
        const networkError = new Error(`Could not connect to CodeChef: ${err.message}`);
        networkError.statusCode = 502;
        throw networkError;
      }

      if (response.status === 403 || response.status === 429) {
        const blockedError = new Error(
          `CodeChef temporarily blocked or rate-limited the contest list request (HTTP ${response.status}).`
        );
        blockedError.statusCode = 502;
        throw blockedError;
      }

      let parsed;
      try {
        parsed = await response.json();
      } catch {
        const parseError = new Error(
          `CodeChef returned an unreadable contest list response (HTTP ${response.status}).`
        );
        parseError.statusCode = 502;
        throw parseError;
      }

      if (!response.ok || (parsed.status && parsed.status !== 'success')) {
        const apiError = new Error(
          parsed.message || `CodeChef contest list failed (HTTP ${response.status}).`
        );
        apiError.statusCode = 502;
        throw apiError;
      }

      return parsed;
    });

    const fetchedAt = nowFn();
    const rawContests = Array.isArray(json.future_contests) ? json.future_contests : [];

    const contests = rawContests
      .map((contest) => {
        const startTimeMs = parseCodeChefDateMs(
          contest.contest_start_date_iso || contest.contest_start_date || ''
        );
        if (!Number.isFinite(startTimeMs)) {
          return null;
        }

        // CodeChef returns contest_duration in minutes (e.g. "120").
        let durationSeconds = 0;
        const durationMinutes = Number(contest.contest_duration);
        if (Number.isFinite(durationMinutes) && durationMinutes > 0) {
          durationSeconds = Math.round(durationMinutes * 60);
        } else if (contest.contest_end_date_iso) {
          const endTimeMs = parseCodeChefDateMs(contest.contest_end_date_iso);
          if (Number.isFinite(endTimeMs) && endTimeMs > startTimeMs) {
            durationSeconds = Math.round((endTimeMs - startTimeMs) / 1000);
          }
        }

        const code = contest.contest_code ? String(contest.contest_code).trim() : '';
        return {
          platform: 'codechef',
          platformLabel: 'CodeChef',
          name: contest.contest_name || code || 'CodeChef Contest',
          startTimeMs,
          durationSeconds,
          url: code
            ? `https://www.codechef.com/${encodeURIComponent(code)}`
            : 'https://www.codechef.com/contests',
        };
      })
      .filter(Boolean);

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
  cache = { username: null, data: null, fetchedAt: 0 };
  lastKnownRatings.clear();
  upcomingCache = { contests: null, fetchedAt: 0 };
  lastRequestTime = 0;
  requestQueue = Promise.resolve();
  inFlightPromise = null;
  inFlightUsername = null;
  upcomingInFlightPromise = null;
}

module.exports = {
  getCodeChefStats,
  getUpcomingCodeChefContests,
  parseCodeChefProfileHtml,
  extractCurrentStreak,
  extractContestSolvedMap,
  normalizeDateString,
  parseCodeChefDateMs,
  resetStateForTests,
  CACHE_DURATION_MS,
  UPCOMING_CACHE_DURATION_MS,
  MIN_REQUEST_DELAY_MS,
};
