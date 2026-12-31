/**
 * public/app.js
 *
 * Runs in the browser. It asks our Express server (/api/codeforces and /api/leetcode)
 * for stats and updates each platform card independently.
 * If one platform fails, its card shows a clear error while the other keeps working.
 */

// Top bar elements
const refreshBtn = document.getElementById('refresh-btn');
const lastUpdatedEl = document.getElementById('last-updated');

// Codeforces elements
const loadingBox = document.getElementById('loading-box');
const errorBox = document.getElementById('error-box');
const errorMessageEl = document.getElementById('error-message');
const dashboardEl = document.getElementById('dashboard');

const handleLinkEl = document.getElementById('cf-handle');
const rankBadgeEl = document.getElementById('cf-rank-badge');
const cfUpdatedEl = document.getElementById('cf-updated');
const cfProfileBtn = document.getElementById('cf-profile-btn');
const ratingEl = document.getElementById('stat-rating');
const contestsCountEl = document.getElementById('stat-contests');
const maxRatingEl = document.getElementById('stat-max-rating');
const maxRankEl = document.getElementById('stat-max-rank');
const rankEl = document.getElementById('stat-rank');
const solvedEl = document.getElementById('stat-solved');
const streakEl = document.getElementById('stat-streak');
const streakNoteEl = document.getElementById('stat-streak-note');

const noContestsEl = document.getElementById('no-contests');
const contestsTableWrapEl = document.getElementById('contests-table-wrap');
const contestsBodyEl = document.getElementById('contests-body');

// LeetCode elements
const lcHandleEl = document.getElementById('lc-handle');
const lcUpdatedEl = document.getElementById('lc-updated');
const lcProfileBtn = document.getElementById('lc-profile-btn');
const lcLoadingBox = document.getElementById('lc-loading-box');
const lcErrorBox = document.getElementById('lc-error-box');
const lcErrorMessageEl = document.getElementById('lc-error-message');
const lcContentEl = document.getElementById('lc-content');

const lcRatingEl = document.getElementById('lc-rating');
const lcRatingNoteEl = document.getElementById('lc-rating-note');
const lcContestsCountEl = document.getElementById('lc-contests-count');
const lcContestsNoteEl = document.getElementById('lc-contests-note');
const lcSolvedEl = document.getElementById('lc-solved');
const lcSolvedBreakdownEl = document.getElementById('lc-solved-breakdown');
const lcStreakEl = document.getElementById('lc-streak');
const lcStreakNoteEl = document.getElementById('lc-streak-note');

const lcNoContestsEl = document.getElementById('lc-no-contests');
const lcContestsTableWrapEl = document.getElementById('lc-contests-table-wrap');
const lcContestsBodyEl = document.getElementById('lc-contests-body');

// CodeChef elements
const ccHandleEl = document.getElementById('cc-handle');
const ccStarsBadgeEl = document.getElementById('cc-stars-badge');
const ccUpdatedEl = document.getElementById('cc-updated');
const ccProfileBtn = document.getElementById('cc-profile-btn');
const ccLoadingBox = document.getElementById('cc-loading-box');
const ccErrorBox = document.getElementById('cc-error-box');
const ccErrorMessageEl = document.getElementById('cc-error-message');
const ccContentEl = document.getElementById('cc-content');

const ccRatingEl = document.getElementById('cc-rating');
const ccRatingNoteEl = document.getElementById('cc-rating-note');
const ccHighestRatingEl = document.getElementById('cc-highest-rating');
const ccHighestNoteEl = document.getElementById('cc-highest-note');
const ccStarsEl = document.getElementById('cc-stars');
const ccStarsNoteEl = document.getElementById('cc-stars-note');
const ccSolvedEl = document.getElementById('cc-solved');
const ccSolvedNoteEl = document.getElementById('cc-solved-note');
const ccStreakEl = document.getElementById('cc-streak');
const ccStreakNoteEl = document.getElementById('cc-streak-note');

const ccNoContestsEl = document.getElementById('cc-no-contests');
const ccContestsTableWrapEl = document.getElementById('cc-contests-table-wrap');
const ccContestsBodyEl = document.getElementById('cc-contests-body');

// My Progress chart elements
const cfRatingCanvas = document.getElementById('cf-rating-chart');
const cfRatingEmptyEl = document.getElementById('cf-rating-empty');
const lcRatingCanvas = document.getElementById('lc-rating-chart');
const lcRatingEmptyEl = document.getElementById('lc-rating-empty');
const ccRatingCanvas = document.getElementById('cc-rating-chart');
const ccRatingEmptyEl = document.getElementById('cc-rating-empty');
const cfCumulativeCanvas = document.getElementById('cf-cumulative-chart');
const cfCumulativeEmptyEl = document.getElementById('cf-cumulative-empty');
const cfWeeklyCanvas = document.getElementById('cf-weekly-chart');
const cfWeeklyEmptyEl = document.getElementById('cf-weekly-empty');

// Upcoming Contests elements
const upcomingUpdatedEl = document.getElementById('upcoming-updated');
const upcomingLoadingBox = document.getElementById('upcoming-loading-box');
const upcomingErrorBox = document.getElementById('upcoming-error-box');
const upcomingErrorMessageEl = document.getElementById('upcoming-error-message');
const upcomingEmptyEl = document.getElementById('upcoming-empty');
const upcomingTableWrapEl = document.getElementById('upcoming-table-wrap');
const upcomingBodyEl = document.getElementById('upcoming-contests-body');

// Streak Reminder elements
const streakReminderStatusEl = document.getElementById('streak-reminder-status');
const streakReminderTimeInput = document.getElementById('streak-reminder-time');
const streakIcsBtn = document.getElementById('streak-ics-btn');
const streakNotifyToggle = document.getElementById('streak-notify-toggle');
const streakNotifyNoteEl = document.getElementById('streak-notify-note');

// Contest Reminder modal elements
const reminderModalEl = document.getElementById('reminder-modal');
const reminderModalContestEl = document.getElementById('reminder-modal-contest');
const reminderModalMetaEl = document.getElementById('reminder-modal-meta');
const reminderModalCloseBtn = document.getElementById('reminder-modal-close');
const reminderGcalLink = document.getElementById('reminder-gcal-link');
const reminderIcsBtn = document.getElementById('reminder-ics-btn');

// Keep Chart.js instances here so we can cleanly destroy and recreate them on Refresh.
const progressCharts = {
  cfRating: null,
  lcRating: null,
  ccRating: null,
  cfCumulative: null,
  cfWeekly: null,
};

// Auto-refresh intervals while the tab is open and visible (in milliseconds).
const AUTO_REFRESH_INTERVALS = {
  codeforces: 5 * 60 * 1000, // 5 minutes
  leetcode: 5 * 60 * 1000,   // 5 minutes
  codechef: 15 * 60 * 1000,  // 15 minutes
  upcoming: 30 * 60 * 1000,  // 30 minutes
};

// Active timeout IDs and in-flight locks per platform.
const autoRefreshTimers = {
  codeforces: null,
  leetcode: null,
  codechef: null,
  upcoming: null,
};

const inFlightRequests = {
  codeforces: false,
  leetcode: false,
  codechef: false,
  upcoming: false,
};

// Remember the last rendered timestamp per platform so cached reloads do not flicker charts.
const lastRenderedUpdated = {
  codeforces: null,
  leetcode: null,
  codechef: null,
};

// Active upcoming contests list and 1-second countdown timer.
let activeUpcomingContests = [];
let upcomingCountdownTimer = null;

// Latest known user rating per platform (undefined = not loaded/failed, null = unrated user).
const latestRatings = {
  codeforces: undefined,
  leetcode: undefined,
  codechef: undefined,
};

// Track whether the user has solved anything today on each platform (null = could not load).
const latestSolveStatus = {
  codeforces: null,
  leetcode: null,
  codechef: null,
};

// Contest reminder modal and daily streak reminder state.
let selectedReminderContest = null;
let lastRemindButtonEl = null;
let streakReminderTimer = null;

/**
 * Turns "candidate master" into "Candidate Master".
 */
function formatRankTitle(rank) {
  if (!rank) return 'Unrated';
  return rank
    .split(' ')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

/**
 * Returns Codeforces' official color for each rank.
 */
function getRankColor(rank) {
  const lower = (rank || '').toLowerCase();
  if (lower.includes('grandmaster')) return '#dc2626';
  if (lower.includes('master')) return '#ea580c';
  if (lower.includes('candidate master')) return '#9333ea';
  if (lower === 'expert') return '#2563eb';
  if (lower === 'specialist') return '#0891b2';
  if (lower === 'pupil') return '#16a34a';
  if (lower === 'newbie') return '#6b7280';
  return '#6b7280';
}

/**
 * Formats an ISO timestamp into a readable local date & time on your Mac.
 */
function formatLastUpdated(isoString, fromCache) {
  const formatted = new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(new Date(isoString));

  return fromCache
    ? `Last updated: ${formatted} (cached)`
    : `Last updated: ${formatted}`;
}

/**
 * Shared helper to call one backend API route and return its `data` object.
 */
async function fetchPlatformStats(endpoint, forceRefresh) {
  const url = forceRefresh ? `${endpoint}?refresh=true` : endpoint;

  let response;
  try {
    response = await fetch(url);
  } catch {
    throw new Error(
      'Cannot reach the dashboard server. Make sure "npm start" is running in your terminal.'
    );
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error(`Server returned an unexpected response (HTTP ${response.status}).`);
  }

  if (!response.ok || !payload.ok) {
    throw new Error(payload.error || `Request failed with HTTP ${response.status}.`);
  }

  return payload.data;
}

/**
 * Shows or hides a platform's "View profile" button based on its username in config.json.
 */
function updateProfileButton(buttonEl, username, urlPrefix, urlSuffix = '') {
  const clean = typeof username === 'string' ? username.trim() : '';
  if (!clean) {
    buttonEl.hidden = true;
    buttonEl.removeAttribute('href');
    return;
  }

  buttonEl.href = `${urlPrefix}${encodeURIComponent(clean)}${urlSuffix}`;
  buttonEl.hidden = false;
}

/**
 * Loads usernames from /api/config so "View profile" buttons work even if stats fail.
 */
async function loadProfileLinks() {
  try {
    const response = await fetch('/api/config');
    const payload = await response.json();
    if (!response.ok || !payload.ok || !payload.usernames) {
      throw new Error('Failed to load profile links');
    }

    const { codeforces, leetcode, codechef } = payload.usernames;
    updateProfileButton(cfProfileBtn, codeforces, 'https://codeforces.com/profile/');
    updateProfileButton(lcProfileBtn, leetcode, 'https://leetcode.com/u/', '/');
    updateProfileButton(ccProfileBtn, codechef, 'https://www.codechef.com/users/');
  } catch {
    updateProfileButton(cfProfileBtn, '');
    updateProfileButton(lcProfileBtn, '');
    updateProfileButton(ccProfileBtn, '');
  }
}

/**
 * Displays a clear Codeforces error message and hides Codeforces stats so no fake data shows.
 */
function showError(message) {
  dashboardEl.hidden = true;
  handleLinkEl.hidden = true;
  rankBadgeEl.hidden = true;
  cfUpdatedEl.textContent = 'Unavailable';
  errorMessageEl.textContent = message;
  errorBox.hidden = false;
  lastRenderedUpdated.codeforces = null;
}

/**
 * Fills in all Codeforces stats on the page using real data from the backend.
 */
function renderStats(data) {
  errorBox.hidden = true;
  dashboardEl.hidden = false;

  const formattedRank = formatRankTitle(data.rank);
  const formattedMaxRank = formatRankTitle(data.maxRank);
  const rankColor = getRankColor(data.rank);

  handleLinkEl.textContent = data.handle;
  handleLinkEl.href = data.profileUrl;
  handleLinkEl.hidden = false;

  rankBadgeEl.textContent = formattedRank;
  rankBadgeEl.style.backgroundColor = rankColor;
  rankBadgeEl.hidden = false;

  const updatedText = formatLastUpdated(data.lastUpdated, data.fromCache);
  cfUpdatedEl.textContent = updatedText;
  lastUpdatedEl.textContent = updatedText;

  // Skip rebuilding stats/table DOM if this exact cached snapshot is already rendered.
  if (lastRenderedUpdated.codeforces === data.lastUpdated) {
    return;
  }

  ratingEl.textContent = data.currentRating !== null ? data.currentRating : 'Unrated';
  contestsCountEl.textContent = `${data.contestsCount} rated contest${data.contestsCount === 1 ? '' : 's'}`;

  maxRatingEl.textContent = data.maxRating !== null ? data.maxRating : 'Unrated';
  maxRankEl.textContent = `Peak: ${formattedMaxRank}`;

  rankEl.textContent = formattedRank;
  rankEl.style.color = rankColor;

  solvedEl.textContent = data.uniqueProblemsSolved;

  const dayWord = data.currentStreak === 1 ? 'day' : 'days';
  streakEl.textContent = `${data.currentStreak} ${dayWord}`;

  if (data.solvedToday) {
    streakNoteEl.textContent = 'Solved today (IST)';
  } else if (data.currentStreak > 0) {
    streakNoteEl.textContent = 'No solve yet today (IST) — streak still safe';
  } else {
    streakNoteEl.textContent = 'Solve 1 problem today to start a streak';
  }

  // Fill recent rated contests table.
  contestsBodyEl.textContent = '';
  if (!data.recentContests || data.recentContests.length === 0) {
    noContestsEl.hidden = false;
    contestsTableWrapEl.hidden = true;
  } else {
    noContestsEl.hidden = true;
    contestsTableWrapEl.hidden = false;

    for (const contest of data.recentContests) {
      const row = document.createElement('tr');

      const nameCell = document.createElement('td');
      nameCell.textContent = contest.contestName;

      const dateCell = document.createElement('td');
      dateCell.textContent = contest.date;

      const rankCell = document.createElement('td');
      rankCell.textContent = `#${contest.rank}`;

      const changeCell = document.createElement('td');
      const sign = contest.ratingChange >= 0 ? '+' : '';
      changeCell.textContent = `${sign}${contest.ratingChange}`;
      changeCell.className = contest.ratingChange >= 0 ? 'change-positive' : 'change-negative';

      const newRatingCell = document.createElement('td');
      newRatingCell.textContent = contest.newRating;

      const solvedInContestCell = document.createElement('td');
      solvedInContestCell.textContent = contest.solvedInContest ?? 0;

      const upsolvedLaterCell = document.createElement('td');
      upsolvedLaterCell.textContent = contest.upsolvedLater ?? 0;

      row.append(
        nameCell,
        dateCell,
        rankCell,
        changeCell,
        newRatingCell,
        solvedInContestCell,
        upsolvedLaterCell
      );
      contestsBodyEl.appendChild(row);
    }
  }
}

/**
 * Displays an error inside the LeetCode card only, without touching Codeforces.
 */
function showLeetCodeError(message) {
  lcHandleEl.hidden = true;
  lcContentEl.hidden = true;
  lcUpdatedEl.textContent = 'Unavailable';
  lcErrorMessageEl.textContent = message;
  lcErrorBox.hidden = false;
  lastRenderedUpdated.leetcode = null;
}

/**
 * Fills in all LeetCode stats using real data from the backend.
 */
function renderLeetCodeStats(data) {
  lcErrorBox.hidden = true;
  lcContentEl.hidden = false;

  lcHandleEl.textContent = data.username;
  lcHandleEl.href = data.profileUrl;
  lcHandleEl.hidden = false;

  lcUpdatedEl.textContent = formatLastUpdated(data.lastUpdated, data.fromCache);

  if (lastRenderedUpdated.leetcode === data.lastUpdated) {
    return;
  }

  // Never show 0 as a rating when there is no contest history.
  if (data.hasContestHistory && data.contestRating !== null) {
    lcRatingEl.textContent = data.contestRating;
    lcRatingEl.classList.remove('stat-value-text');
    lcRatingNoteEl.textContent = 'Contest rating';
  } else {
    lcRatingEl.textContent = 'No contest history';
    lcRatingEl.classList.add('stat-value-text');
    lcRatingNoteEl.textContent = 'No rated contests yet';
  }

  lcContestsCountEl.textContent = data.contestsAttended;
  lcContestsNoteEl.textContent =
    data.contestsAttended === 0 ? 'No contests attended yet' : 'Rated contests';

  lcSolvedEl.textContent = data.solved.total;
  lcSolvedBreakdownEl.textContent = `Easy: ${data.solved.easy} · Medium: ${data.solved.medium} · Hard: ${data.solved.hard}`;

  const dayWord = data.currentStreak === 1 ? 'day' : 'days';
  lcStreakEl.textContent = `${data.currentStreak} ${dayWord}`;
  if (data.solvedTodayUtc) {
    lcStreakNoteEl.textContent = 'Active today (UTC days)';
  } else if (data.currentStreak > 0) {
    lcStreakNoteEl.textContent = 'No solve yet today (UTC) — streak safe';
  } else {
    lcStreakNoteEl.textContent = 'UTC days (LeetCode only gives UTC days)';
  }

  lcContestsBodyEl.textContent = '';
  if (!data.pastContests || data.pastContests.length === 0) {
    lcNoContestsEl.hidden = false;
    lcContestsTableWrapEl.hidden = true;
  } else {
    lcNoContestsEl.hidden = true;
    lcContestsTableWrapEl.hidden = false;

    for (const contest of data.pastContests) {
      const row = document.createElement('tr');

      const titleCell = document.createElement('td');
      titleCell.textContent = contest.title;

      const dateCell = document.createElement('td');
      dateCell.textContent = contest.date;

      const rankCell = document.createElement('td');
      rankCell.textContent = contest.rank ? `#${contest.rank}` : '—';

      const ratingCell = document.createElement('td');
      ratingCell.textContent = contest.rating !== null ? contest.rating : '—';

      const solvedCell = document.createElement('td');
      solvedCell.textContent = `${contest.problemsSolved} / ${contest.totalProblems}`;

      row.append(titleCell, dateCell, rankCell, ratingCell, solvedCell);
      lcContestsBodyEl.appendChild(row);
    }
  }
}

/**
 * Destroys an existing Chart.js instance if present.
 */
function destroyChart(chartKey) {
  if (progressCharts[chartKey]) {
    progressCharts[chartKey].destroy();
    progressCharts[chartKey] = null;
  }
}

/**
 * Shows a short message in a chart card instead of rendering an empty or made-up chart.
 */
function showChartMessage(chartKey, canvas, emptyEl, message) {
  destroyChart(chartKey);
  canvas.hidden = true;
  emptyEl.textContent = message;
  emptyEl.hidden = false;
}

/**
 * Prepares a canvas for drawing a fresh Chart.js graph.
 */
function showChartCanvas(chartKey, canvas, emptyEl) {
  destroyChart(chartKey);
  emptyEl.hidden = true;
  canvas.hidden = false;
}

function shouldReduceMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

const CHART_GRID_COLOR = 'rgba(17, 24, 39, 0.06)';
const CHART_TICK_COLOR = '#647084';

/**
 * Shared helper for Codeforces, LeetCode, and CodeChef Rating Over Time charts.
 * Expects points with: { contestName, date, rating, ratingChange }.
 */
function renderRatingOverTimeChart({ chartKey, canvas, emptyEl, points, lineColor, emptyMessage, animate = true }) {
  if (typeof Chart === 'undefined') {
    showChartMessage(chartKey, canvas, emptyEl, 'Chart library failed to load');
    return;
  }

  if (!points || points.length === 0) {
    showChartMessage(chartKey, canvas, emptyEl, emptyMessage);
    return;
  }

  showChartCanvas(chartKey, canvas, emptyEl);

  progressCharts[chartKey] = new Chart(canvas, {
    type: 'line',
    data: {
      labels: points.map((p) => p.date),
      datasets: [
        {
          label: 'Rating',
          data: points.map((p) => p.rating),
          borderColor: lineColor,
          backgroundColor: lineColor,
          tension: 0.2,
          pointRadius: points.length > 30 ? 3 : 5,
          pointHoverRadius: 7,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: animate && !shouldReduceMotion() ? undefined : false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            title(items) {
              const point = points[items[0].dataIndex];
              return point.contestName;
            },
            label(item) {
              const point = points[item.dataIndex];
              return `Rating: ${point.rating}`;
            },
            afterLabel(item) {
              const point = points[item.dataIndex];
              const changeText =
                point.ratingChange === null || point.ratingChange === undefined
                  ? 'Initial rated contest'
                  : `${point.ratingChange >= 0 ? '+' : ''}${point.ratingChange}`;
              return [`Date: ${point.date} (IST)`, `Change: ${changeText}`];
            },
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: CHART_TICK_COLOR, maxRotation: 0, autoSkip: true, maxTicksLimit: 6 },
        },
        y: {
          grace: '10%',
          grid: { color: CHART_GRID_COLOR },
          ticks: { color: CHART_TICK_COLOR, precision: 0 },
        },
      },
    },
  });
}

/**
 * Renders the 3 Codeforces graphs in "My Progress" from already-fetched data.
 */
function renderCodeforcesCharts(cfData) {
  if (!cfData) {
    showChartMessage(
      'cfRating',
      cfRatingCanvas,
      cfRatingEmptyEl,
      'Codeforces stats are unavailable right now'
    );
    showChartMessage(
      'cfCumulative',
      cfCumulativeCanvas,
      cfCumulativeEmptyEl,
      'Codeforces stats are unavailable right now'
    );
    showChartMessage(
      'cfWeekly',
      cfWeeklyCanvas,
      cfWeeklyEmptyEl,
      'Codeforces stats are unavailable right now'
    );
    return;
  }

  // Avoid flashing/redrawing canvases when a cached response matches what is already drawn.
  if (lastRenderedUpdated.codeforces === cfData.lastUpdated) {
    return;
  }

  const animate = lastRenderedUpdated.codeforces === null && !shouldReduceMotion();

  // 1. Codeforces Rating over time
  const ratingPoints = (cfData.ratingHistory || []).map((c) => ({
    contestName: c.contestName,
    date: c.date,
    rating: c.newRating,
    ratingChange: c.ratingChange,
  }));

  renderRatingOverTimeChart({
    chartKey: 'cfRating',
    canvas: cfRatingCanvas,
    emptyEl: cfRatingEmptyEl,
    points: ratingPoints,
    lineColor: '#2563eb',
    emptyMessage: 'No rated Codeforces contests yet',
    animate,
  });

  // 2. Total unique Codeforces problems solved over time (cumulative)
  const cumulativePoints = cfData.cumulativeSolvedSeries || [];
  if (typeof Chart === 'undefined') {
    showChartMessage('cfCumulative', cfCumulativeCanvas, cfCumulativeEmptyEl, 'Chart library failed to load');
  } else if (cumulativePoints.length === 0) {
    showChartMessage(
      'cfCumulative',
      cfCumulativeCanvas,
      cfCumulativeEmptyEl,
      'No accepted Codeforces problems yet'
    );
  } else {
    showChartCanvas('cfCumulative', cfCumulativeCanvas, cfCumulativeEmptyEl);
    progressCharts.cfCumulative = new Chart(cfCumulativeCanvas, {
      type: 'line',
      data: {
        labels: cumulativePoints.map((p) => p.date),
        datasets: [
          {
            label: 'Unique Solved',
            data: cumulativePoints.map((p) => p.total),
            borderColor: '#16a34a',
            backgroundColor: 'rgba(22, 163, 74, 0.1)',
            fill: true,
            tension: 0.15,
            pointRadius: cumulativePoints.length > 30 ? 2 : 4,
            pointHoverRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: animate ? undefined : false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              title(items) {
                return `Date: ${cumulativePoints[items[0].dataIndex].date} (IST)`;
              },
              label(item) {
                return `Total unique solved: ${cumulativePoints[item.dataIndex].total}`;
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: CHART_TICK_COLOR, maxRotation: 0, autoSkip: true, maxTicksLimit: 8 },
          },
          y: {
            beginAtZero: true,
            grid: { color: CHART_GRID_COLOR },
            ticks: { color: CHART_TICK_COLOR, precision: 0 },
          },
        },
      },
    });
  }

  // 3. Problems solved per week for the last 12 weeks (Asia/Kolkata time)
  const weeklyPoints = cfData.weeklySolvedSeries || [];
  const hasWeeklySolves = weeklyPoints.some((w) => w.count > 0);
  if (typeof Chart === 'undefined') {
    showChartMessage('cfWeekly', cfWeeklyCanvas, cfWeeklyEmptyEl, 'Chart library failed to load');
  } else if (!hasWeeklySolves) {
    showChartMessage(
      'cfWeekly',
      cfWeeklyCanvas,
      cfWeeklyEmptyEl,
      'No accepted Codeforces problems in the last 12 weeks'
    );
  } else {
    showChartCanvas('cfWeekly', cfWeeklyCanvas, cfWeeklyEmptyEl);
    progressCharts.cfWeekly = new Chart(cfWeeklyCanvas, {
      type: 'bar',
      data: {
        labels: weeklyPoints.map((w) => w.label),
        datasets: [
          {
            label: 'Problems Solved',
            data: weeklyPoints.map((w) => w.count),
            backgroundColor: '#0891b2',
            borderRadius: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: animate ? undefined : false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              title(items) {
                const week = weeklyPoints[items[0].dataIndex];
                return `${week.weekStart} to ${week.weekEnd} (IST)`;
              },
              label(item) {
                return `Unique problems solved: ${weeklyPoints[item.dataIndex].count}`;
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: CHART_TICK_COLOR, maxRotation: 45, minRotation: 0 },
          },
          y: {
            beginAtZero: true,
            grid: { color: CHART_GRID_COLOR },
            ticks: { color: CHART_TICK_COLOR, precision: 0 },
          },
        },
      },
    });
  }
}

/**
 * Renders the LeetCode Rating Over Time chart if LeetCode loaded and has contest history.
 */
function renderLeetCodeChart(lcData) {
  if (!lcData) {
    showChartMessage(
      'lcRating',
      lcRatingCanvas,
      lcRatingEmptyEl,
      'LeetCode stats are unavailable right now'
    );
    return;
  }

  if (lastRenderedUpdated.leetcode === lcData.lastUpdated) {
    return;
  }

  if (!lcData.hasContestHistory || !lcData.ratingHistory || lcData.ratingHistory.length === 0) {
    showChartMessage(
      'lcRating',
      lcRatingCanvas,
      lcRatingEmptyEl,
      'No LeetCode contest rating history yet'
    );
    return;
  }

  renderRatingOverTimeChart({
    chartKey: 'lcRating',
    canvas: lcRatingCanvas,
    emptyEl: lcRatingEmptyEl,
    points: lcData.ratingHistory,
    lineColor: '#ea580c',
    emptyMessage: 'No LeetCode contest rating history yet',
    animate: lastRenderedUpdated.leetcode === null,
  });
}

/**
 * Shows an error inside the CodeChef card only, leaving Codeforces and LeetCode untouched.
 */
function showCodeChefError(message) {
  ccHandleEl.hidden = true;
  ccStarsBadgeEl.hidden = true;
  ccContentEl.hidden = true;
  ccUpdatedEl.textContent = 'Unavailable';
  ccErrorMessageEl.textContent = message;
  ccErrorBox.hidden = false;
  lastRenderedUpdated.codechef = null;
}

/**
 * Helper to apply a nullable stat value cleanly, showing "Not available" when missing.
 */
function setStatValue(valueEl, value, suffix = '') {
  if (value === null || value === undefined) {
    valueEl.textContent = 'Not available';
    valueEl.classList.add('stat-value-text');
    return false;
  }
  valueEl.textContent = `${value}${suffix}`;
  valueEl.classList.remove('stat-value-text');
  return true;
}

/**
 * Fills in all CodeChef stats using real data from the backend.
 */
function renderCodeChefStats(data) {
  ccErrorBox.hidden = true;
  ccContentEl.hidden = false;

  ccHandleEl.textContent = data.username;
  ccHandleEl.href = data.profileUrl;
  ccHandleEl.hidden = false;

  if (data.stars !== null && data.stars !== undefined) {
    ccStarsBadgeEl.textContent = `${data.stars}★`;
    ccStarsBadgeEl.style.backgroundColor = '#92400e';
    ccStarsBadgeEl.hidden = false;
  } else {
    ccStarsBadgeEl.hidden = true;
  }

  ccUpdatedEl.textContent = formatLastUpdated(data.lastUpdated, data.fromCache);

  if (lastRenderedUpdated.codechef === data.lastUpdated) {
    return;
  }

  const hasRating = setStatValue(ccRatingEl, data.currentRating);
  ccRatingNoteEl.textContent = hasRating
    ? `${data.totalContests} rated contest${data.totalContests === 1 ? '' : 's'}`
    : 'No rating found on profile';

  const hasHighest = setStatValue(ccHighestRatingEl, data.highestRating);
  ccHighestNoteEl.textContent = hasHighest ? 'Peak CodeChef rating' : 'Peak rating unavailable';

  const hasStars = setStatValue(ccStarsEl, data.stars, '★');
  ccStarsNoteEl.textContent = hasStars ? 'CodeChef star tier' : 'Stars unavailable';

  const hasSolved = setStatValue(ccSolvedEl, data.totalProblemsSolved);
  ccSolvedNoteEl.textContent = hasSolved ? 'From public profile' : 'Solved count unavailable';

  if (data.currentStreak === null || data.currentStreak === undefined) {
    ccStreakEl.textContent = 'Not available';
    ccStreakEl.classList.add('stat-value-text');
    ccStreakNoteEl.textContent = 'Daily heatmap unavailable';
  } else {
    const dayWord = data.currentStreak === 1 ? 'day' : 'days';
    ccStreakEl.textContent = `${data.currentStreak} ${dayWord}`;
    ccStreakEl.classList.remove('stat-value-text');
    if (data.solvedToday) {
      ccStreakNoteEl.textContent = 'Active today (IST)';
    } else if (data.currentStreak > 0) {
      ccStreakNoteEl.textContent = 'No submission yet today (IST) — streak safe';
    } else {
      ccStreakNoteEl.textContent = 'From CodeChef daily heatmap (IST)';
    }
  }

  ccContestsBodyEl.textContent = '';
  if (!data.pastContests || data.pastContests.length === 0) {
    ccNoContestsEl.hidden = false;
    ccContestsTableWrapEl.hidden = true;
  } else {
    ccNoContestsEl.hidden = true;
    ccContestsTableWrapEl.hidden = false;

    for (const contest of data.pastContests) {
      const row = document.createElement('tr');

      const nameCell = document.createElement('td');
      nameCell.textContent = contest.contestName;

      const dateCell = document.createElement('td');
      dateCell.textContent = contest.date || 'Not available';

      const rankCell = document.createElement('td');
      rankCell.textContent =
        contest.rank !== null && contest.rank !== undefined ? `#${contest.rank}` : 'Not available';

      const ratingCell = document.createElement('td');
      ratingCell.textContent =
        contest.rating !== null && contest.rating !== undefined ? contest.rating : 'Not available';

      const solvedCell = document.createElement('td');
      solvedCell.textContent =
        contest.problemsSolved !== null && contest.problemsSolved !== undefined
          ? contest.problemsSolved
          : 'Not available';

      row.append(nameCell, dateCell, rankCell, ratingCell, solvedCell);
      ccContestsBodyEl.appendChild(row);
    }
  }
}

/**
 * Renders the CodeChef Rating Over Time chart if CodeChef loaded and has contest history.
 */
function renderCodeChefChart(ccData) {
  if (!ccData) {
    showChartMessage(
      'ccRating',
      ccRatingCanvas,
      ccRatingEmptyEl,
      'CodeChef stats are unavailable right now'
    );
    return;
  }

  if (lastRenderedUpdated.codechef === ccData.lastUpdated) {
    return;
  }

  if (!ccData.ratingHistory || ccData.ratingHistory.length === 0) {
    showChartMessage(
      'ccRating',
      ccRatingCanvas,
      ccRatingEmptyEl,
      'No CodeChef contest rating history yet'
    );
    return;
  }

  renderRatingOverTimeChart({
    chartKey: 'ccRating',
    canvas: ccRatingCanvas,
    emptyEl: ccRatingEmptyEl,
    points: ccData.ratingHistory,
    lineColor: '#92400e',
    emptyMessage: 'No CodeChef contest rating history yet',
    animate: lastRenderedUpdated.codechef === null,
  });
}

/**
 * Loads CodeChef stats independently without flashing or clearing existing cards while loading.
 */
async function loadCodeChefStats({ forceRefresh = false, background = false } = {}) {
  if (background && inFlightRequests.codechef) {
    return undefined;
  }

  inFlightRequests.codechef = true;
  // Show loading banner only on first load when no card data is visible yet.
  if (!background && ccContentEl.hidden) {
    ccLoadingBox.hidden = false;
    ccErrorBox.hidden = true;
  }

  try {
    const data = await fetchPlatformStats('/api/codechef', forceRefresh);
    latestRatings.codechef = data.currentRating;
    latestSolveStatus.codechef = typeof data.solvedToday === 'boolean' ? data.solvedToday : null;
    renderCodeChefStats(data);
    renderCodeChefChart(data);
    refreshUpcomingRatingBadges();
    lastRenderedUpdated.codechef = data.lastUpdated;
    return data;
  } catch (err) {
    latestRatings.codechef = undefined;
    latestSolveStatus.codechef = null;
    showCodeChefError(err.message || 'An unexpected error occurred while loading CodeChef stats.');
    renderCodeChefChart(null);
    refreshUpcomingRatingBadges();
    return null;
  } finally {
    inFlightRequests.codechef = false;
    ccLoadingBox.hidden = true;
  }
}

/**
 * Loads Codeforces stats independently without flashing or clearing existing cards while loading.
 */
async function loadCodeforcesStats({ forceRefresh = false, background = false } = {}) {
  if (background && inFlightRequests.codeforces) {
    return undefined;
  }

  inFlightRequests.codeforces = true;
  if (!background && dashboardEl.hidden) {
    loadingBox.hidden = false;
    errorBox.hidden = true;
  }

  try {
    const data = await fetchPlatformStats('/api/codeforces', forceRefresh);
    latestRatings.codeforces = data.currentRating;
    latestSolveStatus.codeforces = Boolean(data.solvedToday);
    renderStats(data);
    renderCodeforcesCharts(data);
    refreshUpcomingRatingBadges();
    lastRenderedUpdated.codeforces = data.lastUpdated;
    return data;
  } catch (err) {
    latestRatings.codeforces = undefined;
    latestSolveStatus.codeforces = null;
    showError(err.message || 'An unexpected error occurred while loading Codeforces stats.');
    renderCodeforcesCharts(null);
    refreshUpcomingRatingBadges();
    return null;
  } finally {
    inFlightRequests.codeforces = false;
    loadingBox.hidden = true;
  }
}

/**
 * Loads LeetCode stats independently without flashing or clearing existing cards while loading.
 */
async function loadLeetCodeStats({ forceRefresh = false, background = false } = {}) {
  if (background && inFlightRequests.leetcode) {
    return undefined;
  }

  inFlightRequests.leetcode = true;
  if (!background && lcContentEl.hidden) {
    lcLoadingBox.hidden = false;
    lcErrorBox.hidden = true;
  }

  try {
    const data = await fetchPlatformStats('/api/leetcode', forceRefresh);
    latestRatings.leetcode = data.contestRating;
    latestSolveStatus.leetcode = Boolean(data.solvedTodayUtc);
    renderLeetCodeStats(data);
    renderLeetCodeChart(data);
    refreshUpcomingRatingBadges();
    lastRenderedUpdated.leetcode = data.lastUpdated;
    return data;
  } catch (err) {
    latestRatings.leetcode = undefined;
    latestSolveStatus.leetcode = null;
    showLeetCodeError(err.message || 'An unexpected error occurred while loading LeetCode stats.');
    renderLeetCodeChart(null);
    refreshUpcomingRatingBadges();
    return null;
  } finally {
    inFlightRequests.leetcode = false;
    lcLoadingBox.hidden = true;
  }
}

/**
 * Formats a timestamp in Asia/Kolkata (IST) date and time.
 */
function formatContestStartIst(startTimeMs) {
  const formatted = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(startTimeMs));

  return `${formatted} IST`;
}

/**
 * Formats contest duration in seconds as e.g. "2h", "1h 30m", or "2d 4h".
 */
function formatDuration(durationSeconds) {
  if (!durationSeconds || durationSeconds <= 0) {
    return 'Not available';
  }

  const totalMinutes = Math.round(durationSeconds / 60);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  const parts = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);
  return parts.join(' ') || '< 1m';
}

/**
 * Formats remaining milliseconds until startTimeMs as a live countdown string.
 */
function formatCountdown(msRemaining) {
  const totalSeconds = Math.max(0, Math.floor(msRemaining / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (days > 0) {
    return `${days}d ${hours}h ${minutes}m`;
  }
  if (hours > 0) {
    return `${hours}h ${minutes}m ${seconds}s`;
  }
  if (minutes > 0) {
    return `${minutes}m ${seconds}s`;
  }
  return `${seconds}s`;
}

/**
 * Stops the 1-second upcoming contests countdown ticker.
 */
function stopUpcomingCountdownTimer() {
  if (upcomingCountdownTimer !== null) {
    clearInterval(upcomingCountdownTimer);
    upcomingCountdownTimer = null;
  }
}

/**
 * Determines the rating badge for an upcoming contest based on official info (if present)
 * or current platform rating rules.
 */
function getContestRatingBadge(contest, userRatings) {
  const name = (contest.name || '').trim();

  // Explicit "unrated" in the contest name always wins.
  if (/\bunrated\b/i.test(name)) {
    return { label: 'Unrated', variant: 'unrated' };
  }

  // Use official platform rated metadata if the API provides it.
  if (typeof contest.officialRated === 'boolean') {
    if (!contest.officialRated) {
      return { label: 'Unrated', variant: 'unrated' };
    }
    const min = typeof contest.officialMinRating === 'number' ? contest.officialMinRating : null;
    const max = typeof contest.officialMaxRating === 'number' ? contest.officialMaxRating : null;
    const rating = userRatings[contest.platform];
    if (min !== null || max !== null) {
      if (rating === undefined) {
        return { label: 'Check contest page', variant: 'check' };
      }
      const effective = rating === null ? 0 : rating;
      const meetsMin = min === null || effective >= min;
      const meetsMax = max === null || effective <= max;
      return meetsMin && meetsMax
        ? { label: 'Likely rated', variant: 'rated' }
        : { label: 'Likely unrated', variant: 'likely-unrated' };
    }
    return { label: 'Likely rated', variant: 'rated' };
  }

  const userRating = userRatings[contest.platform];

  if (contest.platform === 'leetcode') {
    if (/\b(weekly|biweekly)\s+contest\b/i.test(name)) {
      return { label: 'Likely rated', variant: 'rated' };
    }
    return { label: 'Check contest page', variant: 'check' };
  }

  if (contest.platform === 'codeforces') {
    // Combined Div. 1 + Div. 2, Global Rounds, Hello, and Good Bye rounds are rated for all ratings.
    if (
      /div\.?\s*1\s*[+&/]\s*div\.?\s*2/i.test(name) ||
      /\bglobal\s+round\b/i.test(name) ||
      /\b(hello|good\s*bye)\s+\d{4}\b/i.test(name)
    ) {
      return { label: 'Likely rated', variant: 'rated' };
    }

    const hasDiv4 = /\bdiv\.?\s*4\b/i.test(name);
    const hasDiv3 = /\bdiv\.?\s*3\b/i.test(name);
    const hasDiv2 = /\bdiv\.?\s*2\b/i.test(name);
    const hasDiv1 = /\bdiv\.?\s*1\b/i.test(name);

    if (!hasDiv4 && !hasDiv3 && !hasDiv2 && !hasDiv1) {
      return { label: 'Check contest page', variant: 'check' };
    }

    // Cannot infer division eligibility if Codeforces stats failed or have not loaded yet.
    if (userRating === undefined) {
      return { label: 'Check contest page', variant: 'check' };
    }

    const effective = userRating === null ? 0 : userRating;

    // Official Codeforces division limits: Div. 4 < 1400, Div. 3 < 1600, Div. 1 >= 1900,
    // Educational/standalone Div. 2 < 2100 (1900-2099 is overlap zone on generic Div. 2).
    if (hasDiv4) {
      return effective < 1400
        ? { label: 'Likely rated', variant: 'rated' }
        : { label: 'Likely unrated', variant: 'likely-unrated' };
    }
    if (hasDiv3) {
      return effective < 1600
        ? { label: 'Likely rated', variant: 'rated' }
        : { label: 'Likely unrated', variant: 'likely-unrated' };
    }
    if (hasDiv2) {
      const isEducational = /\beducational\b/i.test(name);
      if (effective < 1900) {
        return { label: 'Likely rated', variant: 'rated' };
      }
      if (effective < 2100) {
        return isEducational
          ? { label: 'Likely rated', variant: 'rated' }
          : { label: 'Check contest page', variant: 'check' };
      }
      return { label: 'Likely unrated', variant: 'likely-unrated' };
    }
    if (hasDiv1) {
      return userRating !== null && userRating >= 1900
        ? { label: 'Likely rated', variant: 'rated' }
        : { label: 'Likely unrated', variant: 'likely-unrated' };
    }

    return { label: 'Check contest page', variant: 'check' };
  }

  if (contest.platform === 'codechef') {
    const divMatch = name.match(/\bdiv(?:ision)?\.?\s*([1-4])\b/i);
    if (divMatch) {
      if (userRating === undefined) {
        return { label: 'Check contest page', variant: 'check' };
      }
      const effective = userRating === null ? 0 : userRating;
      const div = Number(divMatch[1]);
      // Official CodeChef cutoffs: Div 1 >= 2000, Div 2 1600-1999, Div 3 1400-1599, Div 4 < 1400.
      const inDivision =
        (div === 1 && userRating !== null && userRating >= 2000) ||
        (div === 2 && effective >= 1600 && effective < 2000) ||
        (div === 3 && effective >= 1400 && effective < 1600) ||
        (div === 4 && effective < 1400);

      return inDivision
        ? { label: 'Likely rated', variant: 'rated' }
        : { label: 'Likely unrated', variant: 'likely-unrated' };
    }

    // Standard CodeChef Starters / Cook-Off / Lunchtime run across Divisions 1-4 simultaneously.
    if (/\bstarter(s)?\b|\bcook-?off\b|\blunchtime\b/i.test(name)) {
      return { label: 'Likely rated', variant: 'rated' };
    }

    return { label: 'Check contest page', variant: 'check' };
  }

  return { label: 'Check contest page', variant: 'check' };
}

/**
 * Updates rating badges on already-rendered Upcoming Contests rows when platform stats arrive.
 */
function refreshUpcomingRatingBadges() {
  for (const contest of activeUpcomingContests) {
    if (!contest._ratingBadgeEl) continue;
    const badgeInfo = getContestRatingBadge(contest, latestRatings);
    contest._ratingBadgeEl.className = `rating-pill rating-pill-${badgeInfo.variant}`;
    contest._ratingBadgeEl.textContent = badgeInfo.label;
  }
}

/**
 * Renders the merged upcoming contests table, removing any contest that has already started.
 */
function renderUpcomingContestsTable() {
  const now = Date.now();
  activeUpcomingContests = activeUpcomingContests.filter((contest) => contest.startTimeMs > now);

  upcomingBodyEl.textContent = '';

  if (activeUpcomingContests.length === 0) {
    upcomingTableWrapEl.hidden = true;
    upcomingEmptyEl.hidden = false;
    stopUpcomingCountdownTimer();
    return;
  }

  upcomingEmptyEl.hidden = true;
  upcomingTableWrapEl.hidden = false;

  for (const contest of activeUpcomingContests) {
    const row = document.createElement('tr');

    const platformCell = document.createElement('td');
    const pill = document.createElement('span');
    pill.className = `platform-pill platform-pill-${contest.platform}`;
    pill.textContent = contest.platformLabel;
    platformCell.appendChild(pill);

    const nameCell = document.createElement('td');
    const nameText = document.createElement('span');
    nameText.textContent = contest.name;

    const badgeInfo = getContestRatingBadge(contest, latestRatings);
    const ratingBadge = document.createElement('span');
    ratingBadge.className = `rating-pill rating-pill-${badgeInfo.variant}`;
    ratingBadge.textContent = badgeInfo.label;
    contest._ratingBadgeEl = ratingBadge;

    nameCell.append(nameText, ' ', ratingBadge);

    const startCell = document.createElement('td');
    startCell.textContent = formatContestStartIst(contest.startTimeMs);

    const durationCell = document.createElement('td');
    durationCell.textContent = formatDuration(contest.durationSeconds);

    const countdownCell = document.createElement('td');
    countdownCell.className = 'countdown-cell';
    countdownCell.textContent = formatCountdown(contest.startTimeMs - now);
    contest._countdownCell = countdownCell;
    contest._rowEl = row;

    const linkCell = document.createElement('td');
    const link = document.createElement('a');
    link.className = 'profile-btn';
    link.href = contest.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'Open';
    linkCell.appendChild(link);

    const remindCell = document.createElement('td');
    const remindBtn = document.createElement('button');
    remindBtn.type = 'button';
    remindBtn.className = 'profile-btn remind-btn';
    remindBtn.textContent = 'Remind me';
    remindBtn.addEventListener('click', () => {
      openReminderModal(contest, remindBtn);
    });
    remindCell.appendChild(remindBtn);

    row.append(platformCell, nameCell, startCell, durationCell, countdownCell, linkCell, remindCell);
    upcomingBodyEl.appendChild(row);
  }
}

/**
 * Updates countdown cells every second and removes contests as soon as they start.
 */
function startUpcomingCountdownTimer() {
  stopUpcomingCountdownTimer();
  if (document.hidden || activeUpcomingContests.length === 0) {
    return;
  }

  upcomingCountdownTimer = setInterval(() => {
    const now = Date.now();
    let removedAny = false;

    activeUpcomingContests = activeUpcomingContests.filter((contest) => {
      if (contest.startTimeMs <= now) {
        if (contest._rowEl && contest._rowEl.parentNode) {
          contest._rowEl.parentNode.removeChild(contest._rowEl);
        }
        removedAny = true;
        return false;
      }

      if (contest._countdownCell) {
        contest._countdownCell.textContent = formatCountdown(contest.startTimeMs - now);
      }
      return true;
    });

    if (removedAny && activeUpcomingContests.length === 0) {
      upcomingTableWrapEl.hidden = true;
      upcomingEmptyEl.hidden = false;
      stopUpcomingCountdownTimer();
    }
  }, 1000);
}

/**
 * Loads upcoming contests across Codeforces, LeetCode, and CodeChef.
 * Partial failures show which platform(s) failed while still rendering the others.
 */
async function loadUpcomingContests({ forceRefresh = false, background = false } = {}) {
  if (background && inFlightRequests.upcoming) {
    return undefined;
  }

  inFlightRequests.upcoming = true;
  if (!background && upcomingTableWrapEl.hidden && upcomingEmptyEl.hidden) {
    upcomingLoadingBox.hidden = false;
  }

  try {
    const data = await fetchPlatformStats('/api/upcoming-contests', forceRefresh);
    activeUpcomingContests = Array.isArray(data.contests) ? data.contests : [];
    upcomingUpdatedEl.textContent = formatLastUpdated(data.lastUpdated, false);

    if (Array.isArray(data.errors) && data.errors.length > 0) {
      upcomingErrorMessageEl.textContent = data.errors
        .map((item) => `${item.label}: ${item.error}`)
        .join(' | ');
      upcomingErrorBox.hidden = false;
    } else {
      upcomingErrorBox.hidden = true;
    }

    renderUpcomingContestsTable();
    startUpcomingCountdownTimer();
    return data;
  } catch (err) {
    upcomingErrorMessageEl.textContent =
      err.message || 'Could not load upcoming contests from Codeforces, LeetCode, or CodeChef.';
    upcomingErrorBox.hidden = false;
    upcomingUpdatedEl.textContent = 'Unavailable';
    if (activeUpcomingContests.length === 0) {
      upcomingTableWrapEl.hidden = true;
      upcomingEmptyEl.hidden = true;
    }
    return null;
  } finally {
    inFlightRequests.upcoming = false;
    upcomingLoadingBox.hidden = true;
  }
}

/**
 * Clears one platform's auto-refresh timer.
 */
function clearAutoRefreshTimer(platform) {
  if (autoRefreshTimers[platform] !== null) {
    clearTimeout(autoRefreshTimers[platform]);
    autoRefreshTimers[platform] = null;
  }
}

/**
 * Pauses all auto-refresh timers when the browser tab is hidden.
 */
function pauseAllAutoRefresh() {
  clearAutoRefreshTimer('codeforces');
  clearAutoRefreshTimer('leetcode');
  clearAutoRefreshTimer('codechef');
  clearAutoRefreshTimer('upcoming');
  stopUpcomingCountdownTimer();
  clearStreakReminderTimer();
}

/**
 * Computes when the next auto-refresh should run so it aligns with backend caching.
 */
function getNextRefreshDelay(platform, data) {
  const intervalMs = AUTO_REFRESH_INTERVALS[platform];
  if (data && data.fromCache && data.lastUpdated) {
    const ageMs = Math.max(0, Date.now() - new Date(data.lastUpdated).getTime());
    const remainingMs = intervalMs - ageMs;
    return remainingMs > 0 ? remainingMs + 1000 : intervalMs + 1000;
  }
  return intervalMs + 1000;
}

/**
 * Schedules the next background auto-refresh for one platform (only while the tab is visible).
 */
function scheduleAutoRefresh(platform, data = null) {
  clearAutoRefreshTimer(platform);
  if (document.hidden) {
    return;
  }

  const delayMs = getNextRefreshDelay(platform, data);
  autoRefreshTimers[platform] = setTimeout(() => {
    runAutoRefresh(platform);
  }, delayMs);
}

/**
 * Runs a single background auto-refresh without bypassing the backend cache.
 */
async function runAutoRefresh(platform) {
  if (document.hidden) {
    return;
  }

  const loaders = {
    codeforces: loadCodeforcesStats,
    leetcode: loadLeetCodeStats,
    codechef: loadCodeChefStats,
    upcoming: loadUpcomingContests,
  };

  const data = await loaders[platform]({ forceRefresh: false, background: true });
  if (data !== undefined) {
    scheduleAutoRefresh(platform, data);
  } else {
    scheduleAutoRefresh(platform, null);
  }
}

/**
 * Loads or refreshes all platforms at once while keeping errors isolated per card.
 */
async function loadAllPlatforms(forceRefresh = false) {
  pauseAllAutoRefresh();
  refreshBtn.disabled = true;
  refreshBtn.textContent = 'Loading...';

  try {
    const [, cfData, lcData, ccData, upcomingData] = await Promise.all([
      loadProfileLinks(),
      loadCodeforcesStats({ forceRefresh, background: false }),
      loadLeetCodeStats({ forceRefresh, background: false }),
      loadCodeChefStats({ forceRefresh, background: false }),
      loadUpcomingContests({ forceRefresh, background: false }),
    ]);

    // Update top bar with the freshest valid platform timestamp (or "Update failed" if all failed).
    const validUpdates = [cfData, lcData, ccData].filter(Boolean);
    if (cfData) {
      lastUpdatedEl.textContent = formatLastUpdated(cfData.lastUpdated, cfData.fromCache);
    } else if (validUpdates.length > 0) {
      const fallback = validUpdates[0];
      lastUpdatedEl.textContent = formatLastUpdated(fallback.lastUpdated, fallback.fromCache);
    } else {
      lastUpdatedEl.textContent = 'Update failed';
    }

    scheduleAutoRefresh('codeforces', cfData);
    scheduleAutoRefresh('leetcode', lcData);
    scheduleAutoRefresh('codechef', ccData);
    scheduleAutoRefresh('upcoming', upcomingData);
  } finally {
    refreshBtn.disabled = false;
    refreshBtn.textContent = 'Refresh';
  }
}

// Pause auto-refresh when leaving the tab, and check again (using cache) when returning.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    pauseAllAutoRefresh();
  } else {
    loadProfileLinks();
    runAutoRefresh('codeforces');
    runAutoRefresh('leetcode');
    runAutoRefresh('codechef');
    runAutoRefresh('upcoming');
    startUpcomingCountdownTimer();
    scheduleStreakReminder();
    checkMissedStreakReminderOnReturn();
  }
});

/* ---------------- Contest & Streak Reminders ---------------- */

const STORAGE_KEYS = {
  time: 'cp_streak_reminder_time',
  enabled: 'cp_streak_notify_enabled',
  enabledAt: 'cp_streak_notify_enabled_at',
  lastNotifiedDate: 'cp_streak_last_notified_date',
};

function readStorage(key, fallback = '') {
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const val = localStorage.getItem(key);
    return val === null ? fallback : val;
  } catch {
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, String(value));
    }
  } catch {
    // Ignore storage errors in restricted browsing modes.
  }
}

function downloadIcsFile(filename, icsText) {
  const blob = new Blob([icsText], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

function getSelectedLeadMinutes() {
  if (typeof document.querySelector === 'function') {
    const checked = document.querySelector('input[name="reminder-lead"]:checked');
    if (checked) {
      return Number(checked.value) || 30;
    }
  }
  return 30;
}

function updateReminderModalLinks() {
  if (!selectedReminderContest || typeof CPReminders === 'undefined') {
    return;
  }
  const leadMinutes = getSelectedLeadMinutes();
  reminderGcalLink.href = CPReminders.buildGoogleCalendarUrl(selectedReminderContest, leadMinutes);
}

function openReminderModal(contest, triggerBtn) {
  selectedReminderContest = contest;
  lastRemindButtonEl = triggerBtn || null;
  reminderModalContestEl.textContent = `${contest.platformLabel}: ${contest.name}`;
  reminderModalMetaEl.textContent = `${formatContestStartIst(contest.startTimeMs)} · ${formatDuration(contest.durationSeconds)}`;
  updateReminderModalLinks();
  reminderModalEl.hidden = false;
  if (typeof reminderModalCloseBtn.focus === 'function') {
    reminderModalCloseBtn.focus();
  }
}

function closeReminderModal() {
  reminderModalEl.hidden = true;
  selectedReminderContest = null;
  if (lastRemindButtonEl && typeof lastRemindButtonEl.focus === 'function') {
    lastRemindButtonEl.focus();
  }
  lastRemindButtonEl = null;
}

reminderModalCloseBtn.addEventListener('click', closeReminderModal);
reminderModalEl.addEventListener('click', (event) => {
  if (event.target === reminderModalEl) {
    closeReminderModal();
  }
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !reminderModalEl.hidden) {
    closeReminderModal();
  }
});

if (typeof document.querySelectorAll === 'function') {
  for (const radio of document.querySelectorAll('input[name="reminder-lead"]')) {
    radio.addEventListener('change', updateReminderModalLinks);
  }
}

reminderIcsBtn.addEventListener('click', () => {
  if (!selectedReminderContest || typeof CPReminders === 'undefined') return;
  const leadMinutes = getSelectedLeadMinutes();
  const icsText = CPReminders.buildContestIcs(selectedReminderContest, leadMinutes);
  const filename = CPReminders.makeSafeIcsFilename(selectedReminderContest.name);
  downloadIcsFile(filename, icsText);
});

function clearStreakReminderTimer() {
  if (streakReminderTimer !== null) {
    clearTimeout(streakReminderTimer);
    streakReminderTimer = null;
  }
}

function getConfiguredStreakTime() {
  if (typeof CPReminders === 'undefined') return '20:00';
  return CPReminders.normalizeReminderTime(streakReminderTimeInput.value);
}

function updateStreakReminderStatusUI(warningMessage = '') {
  const timeIst = getConfiguredStreakTime();
  streakNotifyNoteEl.classList.remove('reminder-note-warning');

  if (warningMessage) {
    streakReminderStatusEl.textContent = 'Notifications blocked';
    streakNotifyNoteEl.textContent = warningMessage;
    streakNotifyNoteEl.classList.add('reminder-note-warning');
    return;
  }

  if (streakNotifyToggle.checked) {
    streakReminderStatusEl.textContent = `Daily browser alert at ${timeIst} IST`;
    streakNotifyNoteEl.textContent =
      `Browser alerts are on for ${timeIst} IST while this page is open. You will only be notified if nothing is solved today on any platform.`;
  } else {
    streakReminderStatusEl.textContent = `Daily .ics ready (${timeIst} IST)`;
    streakNotifyNoteEl.textContent =
      'Set your daily IST reminder time to download a repeating calendar alert or turn on live browser notifications.';
  }
}

async function triggerDailyStreakCheck() {
  if (typeof CPReminders === 'undefined') return;

  // Refresh platform statuses respecting existing caching/rate delays before deciding.
  await Promise.all([
    loadCodeforcesStats({ forceRefresh: false, background: true }),
    loadLeetCodeStats({ forceRefresh: false, background: true }),
    loadCodeChefStats({ forceRefresh: false, background: true }),
  ]);

  const todayIst = CPReminders.getIstParts(new Date()).dateStr;
  writeStorage(STORAGE_KEYS.lastNotifiedDate, todayIst);

  const decision = CPReminders.evaluateStreakNotification(latestSolveStatus);
  if (decision.shouldNotify) {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification(decision.title, { body: decision.body });
    }
    streakNotifyNoteEl.textContent = decision.body;
  } else {
    streakNotifyNoteEl.textContent = 'You already solved a problem today — no streak alert needed.';
  }

  scheduleStreakReminder();
}

function scheduleStreakReminder() {
  clearStreakReminderTimer();
  if (
    typeof CPReminders === 'undefined' ||
    !streakNotifyToggle.checked ||
    document.hidden ||
    typeof Notification === 'undefined' ||
    Notification.permission !== 'granted'
  ) {
    return;
  }

  const delayMs = CPReminders.getNextIstReminderDelayMs(getConfiguredStreakTime());
  streakReminderTimer = setTimeout(() => {
    triggerDailyStreakCheck();
  }, delayMs);
}

function checkMissedStreakReminderOnReturn() {
  if (
    typeof CPReminders === 'undefined' ||
    !streakNotifyToggle.checked ||
    document.hidden ||
    typeof Notification === 'undefined' ||
    Notification.permission !== 'granted'
  ) {
    return;
  }

  const timeIst = getConfiguredStreakTime();
  const now = Date.now();
  const todayIst = CPReminders.getIstParts(new Date(now)).dateStr;
  const targetTodayMs = CPReminders.getTodayIstReminderTimestampMs(timeIst, now);
  const enabledAtMs = Number(readStorage(STORAGE_KEYS.enabledAt, '0')) || 0;
  const lastNotified = readStorage(STORAGE_KEYS.lastNotifiedDate, '');

  // If the scheduled time passed while the tab was hidden after the user enabled alerts, check once.
  if (now >= targetTodayMs && enabledAtMs <= targetTodayMs && lastNotified !== todayIst) {
    triggerDailyStreakCheck();
  }
}

function initStreakReminders() {
  const savedTime =
    typeof CPReminders !== 'undefined'
      ? CPReminders.normalizeReminderTime(readStorage(STORAGE_KEYS.time, '20:00'))
      : '20:00';
  streakReminderTimeInput.value = savedTime;

  const wasEnabled = readStorage(STORAGE_KEYS.enabled, 'false') === 'true';
  const hasPermission = typeof Notification !== 'undefined' && Notification.permission === 'granted';

  // Never call Notification.requestPermission() on initial page load.
  streakNotifyToggle.checked = wasEnabled && hasPermission;
  updateStreakReminderStatusUI();
  if (streakNotifyToggle.checked) {
    scheduleStreakReminder();
  }
}

streakReminderTimeInput.addEventListener('change', () => {
  const cleanTime = getConfiguredStreakTime();
  streakReminderTimeInput.value = cleanTime;
  writeStorage(STORAGE_KEYS.time, cleanTime);
  writeStorage(STORAGE_KEYS.enabledAt, Date.now());
  // Allow notifying at the newly chosen time if it is later today.
  writeStorage(STORAGE_KEYS.lastNotifiedDate, '');
  updateStreakReminderStatusUI();
  scheduleStreakReminder();
});

streakIcsBtn.addEventListener('click', () => {
  if (typeof CPReminders === 'undefined') return;
  const cleanTime = getConfiguredStreakTime();
  const icsText = CPReminders.buildStreakDailyIcs(cleanTime);
  downloadIcsFile(`cp-streak-reminder-${cleanTime.replace(':', '')}.ics`, icsText);
});

streakNotifyToggle.addEventListener('change', async () => {
  if (!streakNotifyToggle.checked) {
    writeStorage(STORAGE_KEYS.enabled, 'false');
    clearStreakReminderTimer();
    updateStreakReminderStatusUI();
    return;
  }

  if (typeof Notification === 'undefined') {
    streakNotifyToggle.checked = false;
    writeStorage(STORAGE_KEYS.enabled, 'false');
    updateStreakReminderStatusUI('Browser notifications are not supported in this browser.');
    return;
  }

  let permission = Notification.permission;
  if (permission === 'default') {
    // Ask for notification permission only when the user turns this toggle on.
    permission = await Notification.requestPermission();
  }

  if (permission === 'granted') {
    writeStorage(STORAGE_KEYS.enabled, 'true');
    writeStorage(STORAGE_KEYS.enabledAt, Date.now());
    updateStreakReminderStatusUI();
    scheduleStreakReminder();
  } else {
    streakNotifyToggle.checked = false;
    writeStorage(STORAGE_KEYS.enabled, 'false');
    updateStreakReminderStatusUI(
      'Notification permission was not granted. Enable notifications in browser settings to turn this on.'
    );
  }
});

// Clicking "Refresh" bypasses the backend cache on all platforms.
refreshBtn.addEventListener('click', () => {
  loadAllPlatforms(true);
});

// Initialize streak reminder UI from saved settings (without requesting permission), then load stats.
initStreakReminders();
loadAllPlatforms(false);
