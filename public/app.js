/**
 * public/app.js
 *
 * Runs in the browser. It asks our Express server (/api/codeforces and /api/leetcode)
 * for stats and updates each platform card independently.
 * If one platform fails, its card shows a clear error while the other keeps working.
 */

// Top bar & summary row elements
const refreshBtn = document.getElementById('refresh-btn');
const lastUpdatedEl = document.getElementById('last-updated');
const summaryTotalSolvedEl = document.getElementById('summary-total-solved');
const summarySolvedNoteEl = document.getElementById('summary-solved-note');
const summaryBestStreakEl = document.getElementById('summary-best-streak');
const summaryStreakNoteEl = document.getElementById('summary-streak-note');

// Card Deck & Expandable Detail Section elements
const navDeckEl = document.getElementById('nav-deck');
const deckStatusHintEl = document.getElementById('deck-status-hint');
const detailSectionEl = document.getElementById('detail-section');
const detailTitleEl = document.getElementById('detail-title');
const detailCloseBtn = document.getElementById('detail-close-btn');

const panelCodeforcesEl = document.getElementById('panel-codeforces');
const panelLeetcodeEl = document.getElementById('panel-leetcode');
const panelCodechefEl = document.getElementById('panel-codechef');
const panelUpcomingEl = document.getElementById('panel-upcoming');
const panelProgressEl = document.getElementById('panel-progress');
const upcomingCountBadgeEl = document.getElementById('upcoming-count-badge');

const cfPastUnavailableEl = document.getElementById('cf-past-unavailable');
const lcPastUnavailableEl = document.getElementById('lc-past-unavailable');
const ccPastUnavailableEl = document.getElementById('cc-past-unavailable');

// Deck summary card elements
const cfDeckRankBadgeEl = document.getElementById('cf-deck-rank-badge');
const cfDeckHandleEl = document.getElementById('cf-deck-handle');
const cfDeckLoadingEl = document.getElementById('cf-deck-loading');
const cfDeckErrorEl = document.getElementById('cf-deck-error');
const cfDeckErrorMsgEl = document.getElementById('cf-deck-error-msg');
const cfDeckBodyEl = document.getElementById('cf-deck-body');
const cfDeckRatingEl = document.getElementById('cf-deck-rating');
const cfDeckRatingNoteEl = document.getElementById('cf-deck-rating-note');
const cfDeckSolvedEl = document.getElementById('cf-deck-solved');
const cfDeckStreakEl = document.getElementById('cf-deck-streak');

const lcDeckHandleEl = document.getElementById('lc-deck-handle');
const lcDeckLoadingEl = document.getElementById('lc-deck-loading');
const lcDeckErrorEl = document.getElementById('lc-deck-error');
const lcDeckErrorMsgEl = document.getElementById('lc-deck-error-msg');
const lcDeckBodyEl = document.getElementById('lc-deck-body');
const lcDeckRatingEl = document.getElementById('lc-deck-rating');
const lcDeckRatingNoteEl = document.getElementById('lc-deck-rating-note');
const lcDeckSolvedEl = document.getElementById('lc-deck-solved');
const lcDeckStreakEl = document.getElementById('lc-deck-streak');

const ccDeckStarsBadgeEl = document.getElementById('cc-deck-stars-badge');
const ccDeckHandleEl = document.getElementById('cc-deck-handle');
const ccDeckLoadingEl = document.getElementById('cc-deck-loading');
const ccDeckErrorEl = document.getElementById('cc-deck-error');
const ccDeckErrorMsgEl = document.getElementById('cc-deck-error-msg');
const ccDeckBodyEl = document.getElementById('cc-deck-body');
const ccDeckRatingEl = document.getElementById('cc-deck-rating');
const ccDeckRatingNoteEl = document.getElementById('cc-deck-rating-note');
const ccDeckSolvedEl = document.getElementById('cc-deck-solved');
const ccDeckStreakEl = document.getElementById('cc-deck-streak');

const upcomingDeckRemindBtn = document.getElementById('upcoming-deck-remind-btn');
const upcomingDeckLoadingEl = document.getElementById('upcoming-deck-loading');
const upcomingDeckErrorEl = document.getElementById('upcoming-deck-error');
const upcomingDeckErrorMsgEl = document.getElementById('upcoming-deck-error-msg');
const upcomingDeckEmptyEl = document.getElementById('upcoming-deck-empty');
const upcomingDeckBodyEl = document.getElementById('upcoming-deck-body');
const upcomingDeckPlatformEl = document.getElementById('upcoming-deck-platform');
const upcomingDeckRatingPillEl = document.getElementById('upcoming-deck-rating-pill');
const upcomingDeckNameEl = document.getElementById('upcoming-deck-name');
const upcomingDeckIstEl = document.getElementById('upcoming-deck-ist');
const upcomingDeckCountdownEl = document.getElementById('upcoming-deck-countdown');
const upcomingDeckPartialWarnEl = document.getElementById('upcoming-deck-partial-warn');

const progressDeckLoadingEl = document.getElementById('progress-deck-loading');
const progressDeckErrorEl = document.getElementById('progress-deck-error');
const progressDeckErrorMsgEl = document.getElementById('progress-deck-error-msg');
const progressDeckBodyEl = document.getElementById('progress-deck-body');
const progressDeckWeeklyEl = document.getElementById('progress-deck-weekly');
const progressDeckWeeklyNoteEl = document.getElementById('progress-deck-weekly-note');
const progressDeckTrendSvgEl = document.getElementById('progress-deck-trend-svg');
const progressDeckTrendEmptyEl = document.getElementById('progress-deck-trend-empty');

const cfPanelProfileBtn = document.getElementById('cf-panel-profile-btn');
const lcPanelProfileBtn = document.getElementById('lc-panel-profile-btn');
const ccPanelProfileBtn = document.getElementById('cc-panel-profile-btn');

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

// My Progress ribbon containers
const cfRatingChartEl = document.getElementById('cf-rating-chart');
const lcRatingChartEl = document.getElementById('lc-rating-chart');
const ccRatingChartEl = document.getElementById('cc-rating-chart');
const cfCumulativeChartEl = document.getElementById('cf-cumulative-chart');
const cfWeeklyChartEl = document.getElementById('cf-weekly-chart');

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

// Keep active ActivityRibbon instances here so refreshes destroy old listeners cleanly.
const progressRibbons = {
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

// Track real loaded solved counts and streaks per platform for the top summary row.
// Values stay null unless that platform's API succeeded with real data.
const latestSummaryStats = {
  codeforces: { solved: null, streak: null, label: 'Codeforces', short: 'CF', unit: 'IST' },
  leetcode: { solved: null, streak: null, label: 'LeetCode', short: 'LC', unit: 'UTC' },
  codechef: { solved: null, streak: null, label: 'CodeChef', short: 'CC', unit: 'IST' },
};

// Contest reminder modal and daily streak reminder state.
let selectedReminderContest = null;
let lastRemindButtonEl = null;
let streakReminderTimer = null;

/* ---------------- GSAP Subtle Animations ---------------- */

let hasPlayedEntrance = false;
let initialLoadAnimationsDone = false;
let gsapMatchMedia = null;
const animatedCountKeys = new Set();
const activeCountTweens = new Map();

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function isMobileViewport() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(max-width: 767px)').matches
  );
}

/**
 * Plays a subtle, one-time fade + slide entrance for top-level cards using GSAP matchMedia.
 * Does not touch individual .card-deck__card elements so it never fights card-deck.js.
 */
function initGsapAnimations() {
  if (typeof gsap === 'undefined' || hasPlayedEntrance) {
    return;
  }

  if (typeof gsap.matchMedia === 'function' && !gsapMatchMedia) {
    gsapMatchMedia = gsap.matchMedia();
    gsapMatchMedia.add(
      {
        isMobile: '(max-width: 767px)',
        reduceMotion: '(prefers-reduced-motion: reduce)',
      },
      (context) => {
        if (hasPlayedEntrance) return;
        hasPlayedEntrance = true;

        const { isMobile, reduceMotion } = context.conditions || {};
        if (reduceMotion) return;

        gsap.from(['.summary-card', '.card-deck-section', '#streak-reminder-section'], {
          autoAlpha: 0,
          y: isMobile ? 12 : 18,
          duration: isMobile ? 0.36 : 0.48,
          stagger: isMobile ? 0.05 : 0.07,
          ease: 'power2.out',
          clearProps: 'transform,opacity,visibility',
        });
      }
    );
    return;
  }

  hasPlayedEntrance = true;
  if (prefersReducedMotion()) return;

  const mobile = isMobileViewport();
  gsap.from(['.summary-card', '.card-deck-section', '#streak-reminder-section'], {
    autoAlpha: 0,
    y: mobile ? 12 : 18,
    duration: mobile ? 0.36 : 0.48,
    stagger: mobile ? 0.05 : 0.07,
    ease: 'power2.out',
    clearProps: 'transform,opacity,visibility',
  });
}

/**
 * Tracks pointer position on SpotlightCard surfaces (.summary-card, .stat-card, .card-deck__card).
 * Disabled for coarse touch pointers and prefers-reduced-motion.
 */
function initSpotlightCards() {
  if (typeof document === 'undefined' || prefersReducedMotion()) return;

  const SPOTLIGHT_SELECTOR = '.summary-card, .stat-card, .card-deck__card';
  document.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch' || prefersReducedMotion()) return;
    const card = event.target && typeof event.target.closest === 'function'
      ? event.target.closest(SPOTLIGHT_SELECTOR)
      : null;
    if (!card) return;
    const rect = card.getBoundingClientRect();
    card.style.setProperty('--spot-x', `${Math.round(event.clientX - rect.left)}px`);
    card.style.setProperty('--spot-y', `${Math.round(event.clientY - rect.top)}px`);
  });
}

/**
 * Counts a numeric rating or solved value up on first load, always ending on the exact real value.
 * Skips animation on subsequent refreshes or when prefers-reduced-motion is enabled.
 */
function setAnimatedNumber(el, key, targetValue, { fromCurrent = false, keepKeyOpen = false, suffix = '' } = {}) {
  if (!el) return;
  const numeric = Number(targetValue);
  if (!Number.isFinite(numeric)) {
    el.textContent = `${targetValue}${suffix}`;
    return;
  }

  const finalValue = Math.round(numeric);
  const existingTween = activeCountTweens.get(key);
  if (existingTween && typeof existingTween.kill === 'function') {
    existingTween.kill();
    activeCountTweens.delete(key);
  }

  if (
    initialLoadAnimationsDone ||
    (!keepKeyOpen && animatedCountKeys.has(key)) ||
    typeof gsap === 'undefined' ||
    prefersReducedMotion()
  ) {
    el.textContent = `${finalValue}${suffix}`;
    return;
  }

  if (!keepKeyOpen) {
    animatedCountKeys.add(key);
  }

  const parsedCurrent = fromCurrent ? parseInt(el.textContent, 10) : 0;
  const startValue = Number.isFinite(parsedCurrent) ? parsedCurrent : 0;
  if (startValue === finalValue) {
    el.textContent = `${finalValue}${suffix}`;
    return;
  }

  const counter = { value: startValue };
  const tween = gsap.to(counter, {
    value: finalValue,
    duration: isMobileViewport() ? 0.55 : 0.75,
    ease: 'power2.out',
    onUpdate() {
      el.textContent = `${Math.round(counter.value)}${suffix}`;
    },
    onComplete() {
      el.textContent = `${finalValue}${suffix}`;
      activeCountTweens.delete(key);
    },
  });
  activeCountTweens.set(key, tween);
}

/**
 * Updates the top summary row using ONLY real data from platforms that loaded.
 * Never invents combined numbers or sums streaks together.
 */
function updateSummaryRow() {
  const entries = [
    latestSummaryStats.codeforces,
    latestSummaryStats.leetcode,
    latestSummaryStats.codechef,
  ];

  const solvedLoaded = entries.filter((item) => typeof item.solved === 'number');
  const solvedMissing = entries.filter((item) => typeof item.solved !== 'number');

  if (solvedLoaded.length === 0) {
    const stillLoading =
      inFlightRequests.codeforces || inFlightRequests.leetcode || inFlightRequests.codechef;
    summaryTotalSolvedEl.textContent = stillLoading ? '—' : 'Not available';
    summarySolvedNoteEl.textContent = stillLoading
      ? 'Waiting for platform data'
      : 'No platform solved counts loaded';
  } else {
    const totalSolved = solvedLoaded.reduce((sum, item) => sum + item.solved, 0);
    setAnimatedNumber(summaryTotalSolvedEl, 'summary-total-solved', totalSolved, {
      fromCurrent: true,
      keepKeyOpen: true,
    });

    const parts = solvedLoaded.map((item) => `${item.short} ${item.solved}`);
    const note = parts.join(' · ');
    summarySolvedNoteEl.textContent =
      solvedMissing.length > 0
        ? `${note} (${solvedMissing.map((item) => item.label).join(', ')} unavailable)`
        : note;
  }

  const streakLoaded = entries.filter((item) => typeof item.streak === 'number');
  if (streakLoaded.length === 0) {
    const stillLoading =
      inFlightRequests.codeforces || inFlightRequests.leetcode || inFlightRequests.codechef;
    summaryBestStreakEl.textContent = stillLoading ? '—' : 'Not available';
    summaryStreakNoteEl.textContent = stillLoading
      ? 'Waiting for platform data'
      : 'No platform streak data loaded';
  } else {
    let best = streakLoaded[0];
    for (const item of streakLoaded) {
      if (item.streak > best.streak) {
        best = item;
      }
    }

    const dayWord = best.streak === 1 ? 'day' : 'days';
    summaryBestStreakEl.textContent = `${best.streak} ${dayWord}`;
    const streakBreakdown = streakLoaded.map((item) => `${item.short} ${item.streak}d`).join(' · ');
    summaryStreakNoteEl.textContent =
      best.streak > 0
        ? `Highest: ${best.label} (${best.unit}) · ${streakBreakdown}`
        : `No active streak · ${streakBreakdown}`;
  }
}

// Singleton Lenis smooth scroll instance (created once and reused across refreshes).
let lenisInstance = null;

function initSmoothScroll() {
  if (lenisInstance || typeof Lenis !== 'function') {
    return lenisInstance;
  }

  lenisInstance = new Lenis({
    autoRaf: true,
    anchors: true,
    allowNestedScroll: true,
  });

  return lenisInstance;
}

// Deck navigation & open section state (preserved across data refreshes).
let cardDeckInstance = null;
let openPanelKey = null;

const DECK_PANELS = [
  {
    key: 'codeforces',
    label: 'Codeforces',
    title: 'Codeforces — Full Stats & Past Contests',
    el: panelCodeforcesEl,
  },
  {
    key: 'leetcode',
    label: 'LeetCode',
    title: 'LeetCode — Full Stats & Past Contests',
    el: panelLeetcodeEl,
  },
  {
    key: 'codechef',
    label: 'CodeChef',
    title: 'CodeChef — Full Stats & Past Contests',
    el: panelCodechefEl,
  },
  {
    key: 'upcoming',
    label: 'Upcoming Contests',
    title: 'Upcoming Contests',
    el: panelUpcomingEl,
  },
  {
    key: 'progress',
    label: 'My Progress',
    title: 'My Progress — Detailed Charts',
    el: panelProgressEl,
  },
];

function resizeProgressRibbons() {
  for (const ribbon of Object.values(progressRibbons)) {
    if (ribbon && typeof ribbon.resize === 'function') {
      ribbon.resize();
    }
  }
}

function updateDeckHintText() {
  if (!deckStatusHintEl) return;
  const activeIdx = cardDeckInstance ? cardDeckInstance.getActiveIndex() : 0;
  const activePanel = DECK_PANELS[activeIdx] || DECK_PANELS[0];
  deckStatusHintEl.textContent = `Hover or focus any card to preview · Click or tap ${activePanel.label} at the front to open full details`;
}

/**
 * Opens one full detail section below the card deck without resetting the active deck card.
 */
function openDetailPanel(panelKey, { scroll = true } = {}) {
  const matched = DECK_PANELS.find((panel) => panel.key === panelKey);
  if (!matched) return;

  const wasDrawerHidden = detailSectionEl.hidden;
  const wasPanelHidden = matched.el.hidden;

  openPanelKey = matched.key;
  detailTitleEl.textContent = matched.title;
  detailSectionEl.hidden = false;

  for (const panel of DECK_PANELS) {
    panel.el.hidden = panel.key !== matched.key;
  }

  if (typeof gsap !== 'undefined' && !prefersReducedMotion()) {
    const mobile = isMobileViewport();
    if (wasDrawerHidden) {
      gsap.killTweensOf(detailSectionEl);
      gsap.fromTo(
        detailSectionEl,
        { autoAlpha: 0, y: mobile ? 10 : 16 },
        {
          autoAlpha: 1,
          y: 0,
          duration: mobile ? 0.24 : 0.32,
          ease: 'power2.out',
          clearProps: 'transform,opacity,visibility',
        }
      );
    } else if (wasPanelHidden) {
      gsap.killTweensOf(matched.el);
      gsap.fromTo(
        matched.el,
        { autoAlpha: 0, y: mobile ? 8 : 12 },
        {
          autoAlpha: 1,
          y: 0,
          duration: mobile ? 0.22 : 0.26,
          ease: 'power2.out',
          clearProps: 'transform,opacity,visibility',
        }
      );
    }
  }

  if (matched.key === 'progress') {
    resizeProgressRibbons();
  }

  if (lenisInstance && typeof lenisInstance.resize === 'function') {
    lenisInstance.resize();
  }

  if (scroll) {
    if (lenisInstance && typeof lenisInstance.scrollTo === 'function') {
      const rect =
        typeof detailSectionEl.getBoundingClientRect === 'function'
          ? detailSectionEl.getBoundingClientRect()
          : null;
      const viewHeight = typeof window !== 'undefined' ? window.innerHeight : 0;
      if (!rect || !viewHeight || rect.bottom > viewHeight || rect.top < 0) {
        lenisInstance.scrollTo(detailSectionEl, { offset: -20 });
      }
    } else if (typeof detailSectionEl.scrollIntoView === 'function') {
      const reduced =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      detailSectionEl.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
    }
  }
}

function closeDetailPanel() {
  openPanelKey = null;
  detailSectionEl.hidden = true;
  for (const panel of DECK_PANELS) {
    panel.el.hidden = true;
  }
  if (lenisInstance && typeof lenisInstance.resize === 'function') {
    lenisInstance.resize();
  }
}

detailCloseBtn.addEventListener('click', closeDetailPanel);

function initCardDeck() {
  if (typeof createCardDeck !== 'function' || !navDeckEl) {
    return;
  }

  cardDeckInstance = createCardDeck(navDeckEl, {
    initialIndex: 0,
    cardLabels: DECK_PANELS.map((panel) => panel.label),
    onActiveChange() {
      updateDeckHintText();
    },
    onOpenCard(index) {
      const target = DECK_PANELS[index];
      if (target) {
        openDetailPanel(target.key, { scroll: true });
      }
    },
  });
  updateDeckHintText();
}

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
 * Returns Codeforces' bright dark-mode text color for each rank.
 */
function getRankColor(rank) {
  const lower = (rank || '').toLowerCase();
  if (lower.includes('grandmaster')) return '#f87171';
  if (lower.includes('master')) return '#fb923c';
  if (lower.includes('candidate master')) return '#c084fc';
  if (lower === 'expert') return '#60a5fa';
  if (lower === 'specialist') return '#22d3ee';
  if (lower === 'pupil') return '#4ade80';
  if (lower === 'newbie') return '#9ca3af';
  return '#9ca3af';
}

/**
 * Returns high-contrast badge fill color behind white rank pill text.
 */
function getRankBadgeBg(rank) {
  const lower = (rank || '').toLowerCase();
  if (lower.includes('grandmaster')) return '#b91c1c';
  if (lower.includes('master')) return '#c2410c';
  if (lower.includes('candidate master')) return '#7e22ce';
  if (lower === 'expert') return '#1d4ed8';
  if (lower === 'specialist') return '#0e7490';
  if (lower === 'pupil') return '#15803d';
  if (lower === 'newbie') return '#3f434e';
  return '#3f434e';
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
    const error = new Error(payload.error || `Request failed with HTTP ${response.status}.`);
    if (response.status === 429 || payload.rateLimited) {
      error.rateLimited = true;
      error.retryAfterSeconds = payload.retryAfterSeconds || 60;
    }
    throw error;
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
    updateProfileButton(cfPanelProfileBtn, codeforces, 'https://codeforces.com/profile/');
    updateProfileButton(lcProfileBtn, leetcode, 'https://leetcode.com/u/', '/');
    updateProfileButton(lcPanelProfileBtn, leetcode, 'https://leetcode.com/u/', '/');
    updateProfileButton(ccProfileBtn, codechef, 'https://www.codechef.com/users/');
    updateProfileButton(ccPanelProfileBtn, codechef, 'https://www.codechef.com/users/');
  } catch {
    updateProfileButton(cfProfileBtn, '');
    updateProfileButton(cfPanelProfileBtn, '');
    updateProfileButton(lcProfileBtn, '');
    updateProfileButton(lcPanelProfileBtn, '');
    updateProfileButton(ccProfileBtn, '');
    updateProfileButton(ccPanelProfileBtn, '');
  }
}

/**
 * Displays a clear Codeforces error message on both deck card and detail section.
 */
function showError(message) {
  dashboardEl.hidden = true;
  handleLinkEl.hidden = true;
  rankBadgeEl.hidden = true;
  cfUpdatedEl.textContent = 'Unavailable';
  errorMessageEl.textContent = message;
  errorBox.hidden = false;
  cfPastUnavailableEl.textContent = 'Codeforces stats could not be loaded';
  cfPastUnavailableEl.hidden = false;
  noContestsEl.hidden = true;
  contestsTableWrapEl.hidden = true;

  cfDeckBodyEl.hidden = true;
  cfDeckRankBadgeEl.hidden = true;
  cfDeckHandleEl.textContent = 'Unavailable';
  cfDeckErrorMsgEl.textContent = message;
  cfDeckErrorEl.hidden = false;

  progressDeckBodyEl.hidden = true;
  progressDeckErrorMsgEl.textContent = message;
  progressDeckErrorEl.hidden = false;

  lastRenderedUpdated.codeforces = null;
}

/**
 * Fills in all Codeforces stats on the deck card and detail section using real data.
 */
function renderStats(data) {
  errorBox.hidden = true;
  dashboardEl.hidden = false;
  cfPastUnavailableEl.hidden = true;

  const formattedRank = formatRankTitle(data.rank);
  const formattedMaxRank = formatRankTitle(data.maxRank);
  const rankColor = getRankColor(data.rank);
  const badgeBg = getRankBadgeBg(data.rank);

  handleLinkEl.textContent = data.handle;
  handleLinkEl.href = data.profileUrl;
  handleLinkEl.hidden = false;

  rankBadgeEl.textContent = formattedRank;
  rankBadgeEl.style.backgroundColor = badgeBg;
  rankBadgeEl.hidden = false;

  const updatedText = formatLastUpdated(data.lastUpdated, data.fromCache);
  cfUpdatedEl.textContent = updatedText;
  lastUpdatedEl.textContent = updatedText;

  // Deck summary card always reflects current snapshot cleanly.
  cfDeckErrorEl.hidden = true;
  cfDeckBodyEl.hidden = false;
  cfDeckHandleEl.textContent = data.handle;
  cfDeckRankBadgeEl.textContent = formattedRank;
  cfDeckRankBadgeEl.style.backgroundColor = badgeBg;
  cfDeckRankBadgeEl.hidden = false;
  if (data.currentRating !== null) {
    setAnimatedNumber(cfDeckRatingEl, 'cf-deck-rating', data.currentRating);
  } else {
    cfDeckRatingEl.textContent = 'Unrated';
  }
  cfDeckRatingNoteEl.textContent = `${data.contestsCount} rated contest${data.contestsCount === 1 ? '' : 's'}`;
  setAnimatedNumber(cfDeckSolvedEl, 'cf-deck-solved', data.uniqueProblemsSolved);
  const deckDayWord = data.currentStreak === 1 ? 'day' : 'days';
  cfDeckStreakEl.textContent = `${data.currentStreak} ${deckDayWord}`;

  // Skip rebuilding detail table DOM if this exact cached snapshot is already rendered.
  if (lastRenderedUpdated.codeforces === data.lastUpdated) {
    return;
  }

  if (data.currentRating !== null) {
    setAnimatedNumber(ratingEl, 'cf-rating', data.currentRating);
  } else {
    ratingEl.textContent = 'Unrated';
  }
  contestsCountEl.textContent = `${data.contestsCount} rated contest${data.contestsCount === 1 ? '' : 's'}`;

  if (data.maxRating !== null) {
    setAnimatedNumber(maxRatingEl, 'cf-max-rating', data.maxRating);
  } else {
    maxRatingEl.textContent = 'Unrated';
  }
  maxRankEl.textContent = `Peak: ${formattedMaxRank}`;

  rankEl.textContent = formattedRank;
  rankEl.style.color = rankColor;

  setAnimatedNumber(solvedEl, 'cf-solved', data.uniqueProblemsSolved);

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
  lcPastUnavailableEl.textContent = 'LeetCode stats could not be loaded';
  lcPastUnavailableEl.hidden = false;
  lcNoContestsEl.hidden = true;
  lcContestsTableWrapEl.hidden = true;

  lcDeckBodyEl.hidden = true;
  lcDeckHandleEl.textContent = 'Unavailable';
  lcDeckErrorMsgEl.textContent = message;
  lcDeckErrorEl.hidden = false;

  lastRenderedUpdated.leetcode = null;
}

/**
 * Fills in all LeetCode stats on the deck card and detail section using real data.
 */
function renderLeetCodeStats(data) {
  lcErrorBox.hidden = true;
  lcContentEl.hidden = false;
  lcPastUnavailableEl.hidden = true;

  lcHandleEl.textContent = data.username;
  lcHandleEl.href = data.profileUrl;
  lcHandleEl.hidden = false;

  lcUpdatedEl.textContent = formatLastUpdated(data.lastUpdated, data.fromCache);

  lcDeckErrorEl.hidden = true;
  lcDeckBodyEl.hidden = false;
  lcDeckHandleEl.textContent = data.username;
  if (data.hasContestHistory && data.contestRating !== null) {
    setAnimatedNumber(lcDeckRatingEl, 'lc-deck-rating', data.contestRating);
    lcDeckRatingEl.classList.remove('deck-hero-value-text');
    lcDeckRatingNoteEl.textContent = `${data.contestsAttended} rated contest${data.contestsAttended === 1 ? '' : 's'}`;
  } else {
    lcDeckRatingEl.textContent = 'No contest history';
    lcDeckRatingEl.classList.add('deck-hero-value-text');
    lcDeckRatingNoteEl.textContent = 'No rated contests yet';
  }
  setAnimatedNumber(lcDeckSolvedEl, 'lc-deck-solved', data.solved.total);
  const lcDeckDayWord = data.currentStreak === 1 ? 'day' : 'days';
  lcDeckStreakEl.textContent = `${data.currentStreak} ${lcDeckDayWord}`;

  if (lastRenderedUpdated.leetcode === data.lastUpdated) {
    return;
  }

  // Never show 0 as a rating when there is no contest history.
  if (data.hasContestHistory && data.contestRating !== null) {
    setAnimatedNumber(lcRatingEl, 'lc-rating', data.contestRating);
    lcRatingEl.classList.remove('stat-value-text');
    lcRatingNoteEl.textContent = 'Contest rating';
  } else {
    lcRatingEl.textContent = 'No contest history';
    lcRatingEl.classList.add('stat-value-text');
    lcRatingNoteEl.textContent = 'No rated contests yet';
  }

  setAnimatedNumber(lcContestsCountEl, 'lc-contests-count', data.contestsAttended);
  lcContestsNoteEl.textContent =
    data.contestsAttended === 0 ? 'No contests attended yet' : 'Rated contests';

  setAnimatedNumber(lcSolvedEl, 'lc-solved', data.solved.total);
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

const PLATFORM_ACCENT_COLORS = {
  codeforces: '#60a5fa',
  leetcode: '#fb923c',
  codechef: '#eab308',
};

/**
 * Destroys an existing ActivityRibbon instance and cleans up its listeners/observers.
 */
function destroyProgressRibbon(ribbonKey) {
  if (progressRibbons[ribbonKey]) {
    progressRibbons[ribbonKey].destroy();
    progressRibbons[ribbonKey] = null;
  }
}

/**
 * Mounts an ActivityRibbon (or empty/unavailable card) inside a Progress slot without duplicating nodes.
 */
function mountProgressRibbon(ribbonKey, container, options) {
  destroyProgressRibbon(ribbonKey);
  if (!container) return;

  if (typeof createActivityRibbon !== 'function') {
    container.textContent = '';
    const fallbackEl = document.createElement('p');
    fallbackEl.className = 'ribbon-fallback-empty';
    fallbackEl.textContent = options.emptyMessage || 'Not enough data yet';
    container.appendChild(fallbackEl);
    return;
  }

  progressRibbons[ribbonKey] = createActivityRibbon(container, {
    width: '100%',
    ...options,
  });
}

/**
 * Formats the change badge delta on rating charts using real contest rating changes.
 */
function formatRatingDelta(point) {
  if (typeof point.ratingChange !== 'number') {
    return null;
  }
  const sign = point.ratingChange > 0 ? '+' : '';
  return {
    value: point.ratingChange,
    text: `${sign}${point.ratingChange}`,
    title: `Rating change: ${sign}${point.ratingChange}`,
  };
}

/**
 * Formats contest name and rating change shown when hovering or scrubbing a rating chart.
 */
function formatRatingDetail(point) {
  const contestName = point.contestName || 'Contest';
  if (typeof point.ratingChange === 'number') {
    const sign = point.ratingChange > 0 ? '+' : '';
    return `${contestName} · Change: ${sign}${point.ratingChange}`;
  }
  return `${contestName} · Initial rated contest`;
}

/**
 * Shared helper for Codeforces, LeetCode, and CodeChef Rating Over Time ribbons.
 */
function renderRatingRibbon({ ribbonKey, container, label, color, points, unavailableMessage }) {
  if (points === null) {
    mountProgressRibbon(ribbonKey, container, {
      label,
      unit: 'rating',
      color,
      data: [],
      emptyMessage: unavailableMessage,
    });
    return;
  }

  mountProgressRibbon(ribbonKey, container, {
    label,
    unit: 'rating',
    color,
    height: 115,
    data: points,
    formatDelta: formatRatingDelta,
    formatDetail: formatRatingDetail,
    emptyMessage: 'Not enough data yet',
  });
}

/**
 * Renders the 3 Codeforces ribbons in "My Progress" from already-fetched data.
 */
function renderCodeforcesCharts(cfData) {
  if (!cfData) {
    renderRatingRibbon({
      ribbonKey: 'cfRating',
      container: cfRatingChartEl,
      label: 'Codeforces Rating',
      color: PLATFORM_ACCENT_COLORS.codeforces,
      points: null,
      unavailableMessage: 'Codeforces stats are unavailable right now',
    });
    mountProgressRibbon('cfCumulative', cfCumulativeChartEl, {
      label: 'Codeforces Solved',
      unit: 'problems',
      color: PLATFORM_ACCENT_COLORS.codeforces,
      data: [],
      emptyMessage: 'Codeforces stats are unavailable right now',
    });
    mountProgressRibbon('cfWeekly', cfWeeklyChartEl, {
      label: 'Weekly Solved',
      unit: 'problems',
      color: PLATFORM_ACCENT_COLORS.codeforces,
      data: [],
      emptyMessage: 'Codeforces stats are unavailable right now',
    });
    return;
  }

  // Avoid flashing/rebuilding ribbons when a cached response matches what is already drawn.
  if (lastRenderedUpdated.codeforces === cfData.lastUpdated) {
    return;
  }

  // 1. Codeforces Rating over time (labels: contest dates)
  const ratingPoints = (cfData.ratingHistory || [])
    .filter((c) => typeof c.newRating === 'number')
    .map((c) => ({
      label: c.date,
      value: c.newRating,
      contestName: c.contestName,
      ratingChange: c.ratingChange,
    }));

  renderRatingRibbon({
    ribbonKey: 'cfRating',
    container: cfRatingChartEl,
    label: 'Codeforces Rating',
    color: PLATFORM_ACCENT_COLORS.codeforces,
    points: ratingPoints,
  });

  // 2. Total unique Codeforces problems solved over time (cumulative)
  const cumulativePoints = (cfData.cumulativeSolvedSeries || []).map((p) => ({
    label: p.date,
    value: p.total,
  }));

  mountProgressRibbon('cfCumulative', cfCumulativeChartEl, {
    label: 'Codeforces Solved',
    unit: 'problems',
    color: PLATFORM_ACCENT_COLORS.codeforces,
    height: 132,
    data: cumulativePoints,
    emptyMessage: 'Not enough data yet',
  });

  // 3. Problems solved per week for the last 12 weeks (labels: week start dates)
  const weeklyPoints = (cfData.weeklySolvedSeries || []).map((w) => ({
    label: w.weekStart,
    value: w.count,
    weekEnd: w.weekEnd,
  }));

  mountProgressRibbon('cfWeekly', cfWeeklyChartEl, {
    label: 'Weekly Solved',
    unit: 'problems',
    color: PLATFORM_ACCENT_COLORS.codeforces,
    height: 115,
    data: weeklyPoints,
    formatDetail: (point) => `Week: ${point.label} to ${point.weekEnd} (IST)`,
    emptyMessage: 'Not enough data yet',
  });

  renderProgressDeckCard(cfData);
}

/**
 * Updates the compact My Progress deck card with solved-this-week and a small trend line built from real data.
 */
function renderProgressDeckCard(cfData) {
  if (!cfData) {
    progressDeckBodyEl.hidden = true;
    progressDeckErrorEl.hidden = false;
    return;
  }

  progressDeckErrorEl.hidden = true;
  progressDeckBodyEl.hidden = false;

  const weekly = Array.isArray(cfData.weeklySolvedSeries) ? cfData.weeklySolvedSeries : [];
  const currentWeek = weekly.length > 0 ? weekly[weekly.length - 1] : null;
  if (currentWeek && typeof currentWeek.count === 'number') {
    const word = currentWeek.count === 1 ? 'problem' : 'problems';
    progressDeckWeeklyEl.textContent = `${currentWeek.count} ${word}`;
    progressDeckWeeklyNoteEl.textContent = `${currentWeek.weekStart} to ${currentWeek.weekEnd} (IST)`;
  } else {
    progressDeckWeeklyEl.textContent = 'Not available';
    progressDeckWeeklyNoteEl.textContent = 'Weekly data unavailable';
  }

  const series = (cfData.cumulativeSolvedSeries || [])
    .filter((p) => typeof p.total === 'number')
    .map((p) => ({ label: p.date, value: p.total }));

  if (series.length < 2) {
    progressDeckTrendSvgEl.hidden = true;
    progressDeckTrendEmptyEl.hidden = false;
    return;
  }

  progressDeckTrendEmptyEl.hidden = true;
  progressDeckTrendSvgEl.hidden = false;

  if (
    typeof document.createElementNS !== 'function' ||
    typeof CPActivityRibbon === 'undefined' ||
    typeof CPActivityRibbon.traceCurve !== 'function'
  ) {
    return;
  }

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const pointsScaled = CPActivityRibbon.traceCurve(series, true);
  progressDeckTrendSvgEl.setAttribute('viewBox', '0 0 1000 100');
  progressDeckTrendSvgEl.textContent = '';

  const defs = document.createElementNS(SVG_NS, 'defs');
  const grad = document.createElementNS(SVG_NS, 'linearGradient');
  grad.setAttribute('id', 'deck-trend-grad');
  grad.setAttribute('x1', '0');
  grad.setAttribute('x2', '0');
  grad.setAttribute('y1', '0');
  grad.setAttribute('y2', '100');
  grad.setAttribute('gradientUnits', 'userSpaceOnUse');

  const stopTop = document.createElementNS(SVG_NS, 'stop');
  stopTop.setAttribute('stop-color', '#34d399');
  stopTop.setAttribute('stop-opacity', '0.35');
  const stopBottom = document.createElementNS(SVG_NS, 'stop');
  stopBottom.setAttribute('offset', '1');
  stopBottom.setAttribute('stop-color', '#34d399');
  stopBottom.setAttribute('stop-opacity', '0.02');
  grad.append(stopTop, stopBottom);
  defs.appendChild(grad);

  const areaPath = document.createElementNS(SVG_NS, 'path');
  areaPath.setAttribute('d', `${pointsScaled.d}L1000 100H0Z`);
  areaPath.setAttribute('fill', 'url(#deck-trend-grad)');

  const strokePath = document.createElementNS(SVG_NS, 'path');
  strokePath.setAttribute('d', pointsScaled.d);
  strokePath.setAttribute('fill', 'none');
  strokePath.setAttribute('stroke', '#34d399');
  strokePath.setAttribute('stroke-width', '2.5');
  strokePath.setAttribute('vector-effect', 'non-scaling-stroke');
  strokePath.setAttribute('stroke-linecap', 'round');
  strokePath.setAttribute('stroke-linejoin', 'round');

  const endDot = document.createElementNS(SVG_NS, 'circle');
  endDot.setAttribute('cx', '1000');
  endDot.setAttribute('cy', String(pointsScaled.sampleY(1)));
  endDot.setAttribute('r', '5');
  endDot.setAttribute('fill', '#34d399');

  progressDeckTrendSvgEl.append(defs, areaPath, strokePath, endDot);
}

/**
 * Renders the LeetCode Rating Over Time ribbon if LeetCode data is available.
 */
function renderLeetCodeChart(lcData) {
  if (!lcData) {
    renderRatingRibbon({
      ribbonKey: 'lcRating',
      container: lcRatingChartEl,
      label: 'LeetCode Rating',
      color: PLATFORM_ACCENT_COLORS.leetcode,
      points: null,
      unavailableMessage: 'LeetCode stats are unavailable right now',
    });
    return;
  }

  if (lastRenderedUpdated.leetcode === lcData.lastUpdated) {
    return;
  }

  const ratingPoints = !lcData.hasContestHistory
    ? []
    : (lcData.ratingHistory || [])
        .filter((c) => typeof c.rating === 'number')
        .map((c) => ({
          label: c.date,
          value: c.rating,
          contestName: c.contestName,
          ratingChange: c.ratingChange,
        }));

  renderRatingRibbon({
    ribbonKey: 'lcRating',
    container: lcRatingChartEl,
    label: 'LeetCode Rating',
    color: PLATFORM_ACCENT_COLORS.leetcode,
    points: ratingPoints,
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
  ccPastUnavailableEl.textContent = 'CodeChef stats could not be loaded';
  ccPastUnavailableEl.hidden = false;
  ccNoContestsEl.hidden = true;
  ccContestsTableWrapEl.hidden = true;

  ccDeckBodyEl.hidden = true;
  ccDeckStarsBadgeEl.hidden = true;
  ccDeckHandleEl.textContent = 'Unavailable';
  ccDeckErrorMsgEl.textContent = message;
  ccDeckErrorEl.hidden = false;

  lastRenderedUpdated.codechef = null;
}

/**
 * Helper to apply a nullable stat value cleanly, showing "Not available" when missing.
 */
function setStatValue(valueEl, value, suffix = '', animKey = null) {
  if (value === null || value === undefined) {
    valueEl.textContent = 'Not available';
    valueEl.classList.add('stat-value-text');
    return false;
  }
  if (animKey && typeof value === 'number') {
    setAnimatedNumber(valueEl, animKey, value, { suffix });
  } else {
    valueEl.textContent = `${value}${suffix}`;
  }
  valueEl.classList.remove('stat-value-text');
  return true;
}

/**
 * Fills in all CodeChef stats on the deck card and detail section using real data.
 */
function renderCodeChefStats(data) {
  ccErrorBox.hidden = true;
  ccContentEl.hidden = false;
  ccPastUnavailableEl.hidden = true;

  ccHandleEl.textContent = data.username;
  ccHandleEl.href = data.profileUrl;
  ccHandleEl.hidden = false;

  if (data.stars !== null && data.stars !== undefined) {
    ccStarsBadgeEl.textContent = `${data.stars}★`;
    ccStarsBadgeEl.style.backgroundColor = '#854d0e';
    ccStarsBadgeEl.hidden = false;
    ccDeckStarsBadgeEl.textContent = `${data.stars}★`;
    ccDeckStarsBadgeEl.style.backgroundColor = '#854d0e';
    ccDeckStarsBadgeEl.hidden = false;
  } else {
    ccStarsBadgeEl.hidden = true;
    ccDeckStarsBadgeEl.hidden = true;
  }

  ccUpdatedEl.textContent = formatLastUpdated(data.lastUpdated, data.fromCache);

  ccDeckErrorEl.hidden = true;
  ccDeckBodyEl.hidden = false;
  ccDeckHandleEl.textContent = data.username;
  const hasDeckRating = setStatValue(ccDeckRatingEl, data.currentRating, '', 'cc-deck-rating');
  if (hasDeckRating) {
    const contestText = `${data.totalContests} rated contest${data.totalContests === 1 ? '' : 's'}`;
    ccDeckRatingNoteEl.textContent = data.ratingStale
      ? `Last known · ${contestText} (cached)`
      : contestText;
  } else {
    ccDeckRatingNoteEl.textContent = 'No rating found on profile';
  }
  setStatValue(ccDeckSolvedEl, data.totalProblemsSolved, '', 'cc-deck-solved');
  if (data.currentStreak === null || data.currentStreak === undefined) {
    ccDeckStreakEl.textContent = 'Not available';
    ccDeckStreakEl.classList.add('stat-value-text');
  } else {
    const ccDayWord = data.currentStreak === 1 ? 'day' : 'days';
    ccDeckStreakEl.textContent = `${data.currentStreak} ${ccDayWord}`;
    ccDeckStreakEl.classList.remove('stat-value-text');
  }

  if (lastRenderedUpdated.codechef === data.lastUpdated) {
    return;
  }

  const hasRating = setStatValue(ccRatingEl, data.currentRating, '', 'cc-rating');
  if (hasRating) {
    const contestText = `${data.totalContests} rated contest${data.totalContests === 1 ? '' : 's'}`;
    if (data.ratingStale && data.ratingCachedAt) {
      const cachedWhen = new Intl.DateTimeFormat(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(data.ratingCachedAt));
      ccRatingNoteEl.textContent = `Last known (${contestText} · cached ${cachedWhen})`;
    } else {
      ccRatingNoteEl.textContent = data.ratingStale
        ? `Last known (${contestText} · cached)`
        : contestText;
    }
  } else {
    ccRatingNoteEl.textContent = 'No rating found on profile';
  }

  const hasHighest = setStatValue(ccHighestRatingEl, data.highestRating, '', 'cc-highest-rating');
  ccHighestNoteEl.textContent = hasHighest
    ? data.ratingStale
      ? 'Last known peak rating (cached)'
      : 'Peak CodeChef rating'
    : 'Peak rating unavailable';

  const hasStars = setStatValue(ccStarsEl, data.stars, '★');
  ccStarsNoteEl.textContent = hasStars ? 'CodeChef star tier' : 'Stars unavailable';

  const hasSolved = setStatValue(ccSolvedEl, data.totalProblemsSolved, '', 'cc-solved');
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
 * Renders the CodeChef Rating Over Time ribbon if CodeChef data is available.
 */
function renderCodeChefChart(ccData) {
  if (!ccData) {
    renderRatingRibbon({
      ribbonKey: 'ccRating',
      container: ccRatingChartEl,
      label: 'CodeChef Rating',
      color: PLATFORM_ACCENT_COLORS.codechef,
      points: null,
      unavailableMessage: 'CodeChef stats are unavailable right now',
    });
    return;
  }

  if (lastRenderedUpdated.codechef === ccData.lastUpdated) {
    return;
  }

  const ratingPoints = (ccData.ratingHistory || [])
    .filter((c) => typeof c.rating === 'number')
    .map((c) => ({
      label: c.date,
      value: c.rating,
      contestName: c.contestName,
      ratingChange: c.ratingChange,
    }));

  renderRatingRibbon({
    ribbonKey: 'ccRating',
    container: ccRatingChartEl,
    label: 'CodeChef Rating',
    color: PLATFORM_ACCENT_COLORS.codechef,
    points: ratingPoints,
  });
}

const CC_LAST_KNOWN_STORAGE_KEY = 'cp_codechef_last_known_v1';

/**
 * Preserves the last real fetched CodeChef rating in localStorage across restarts
 * so temporary CodeChef profile recalculations keep displaying "(cached)" instead of dropping to Not available.
 */
function applyCodeChefLastKnownFallback(data) {
  if (!data || !data.username) return data;
  const normalized = data.username.trim().toLowerCase();

  let saved = null;
  const rawSaved = readStorage(CC_LAST_KNOWN_STORAGE_KEY, '');
  if (rawSaved) {
    try {
      const parsed = JSON.parse(rawSaved);
      if (parsed && parsed.username === normalized && typeof parsed.currentRating === 'number') {
        saved = parsed;
      }
    } catch {
      saved = null;
    }
  }

  if (typeof data.currentRating === 'number' && !data.ratingStale) {
    const snapshot = {
      username: normalized,
      currentRating: data.currentRating,
      highestRating: data.highestRating,
      stars: data.stars,
      ratingHistory: Array.isArray(data.ratingHistory) ? data.ratingHistory : [],
      pastContests: Array.isArray(data.pastContests) ? data.pastContests : [],
      totalContests: typeof data.totalContests === 'number' ? data.totalContests : 0,
      cachedAt: data.ratingCachedAt || data.lastUpdated,
    };
    writeStorage(CC_LAST_KNOWN_STORAGE_KEY, JSON.stringify(snapshot));
    return data;
  }

  if (data.currentRating === null && saved) {
    const hasHistoryNow = Array.isArray(data.ratingHistory) && data.ratingHistory.length > 0;
    return {
      ...data,
      currentRating: saved.currentRating,
      highestRating: data.highestRating !== null ? data.highestRating : saved.highestRating,
      stars: data.stars !== null ? data.stars : saved.stars,
      ratingHistory: hasHistoryNow ? data.ratingHistory : saved.ratingHistory,
      pastContests: hasHistoryNow ? data.pastContests : saved.pastContests,
      totalContests: hasHistoryNow ? data.totalContests : saved.totalContests,
      ratingStale: true,
      ratingCachedAt: saved.cachedAt || data.lastUpdated,
    };
  }

  return data;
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
    ccDeckLoadingEl.hidden = false;
    ccDeckErrorEl.hidden = true;
  }

  try {
    const rawData = await fetchPlatformStats('/api/codechef', forceRefresh);
    const data = applyCodeChefLastKnownFallback(rawData);
    latestRatings.codechef = data.currentRating;
    latestSolveStatus.codechef = typeof data.solvedToday === 'boolean' ? data.solvedToday : null;
    latestSummaryStats.codechef.solved =
      typeof data.totalProblemsSolved === 'number' ? data.totalProblemsSolved : null;
    latestSummaryStats.codechef.streak =
      typeof data.currentStreak === 'number' ? data.currentStreak : null;
    renderCodeChefStats(data);
    renderCodeChefChart(data);
    refreshUpcomingRatingBadges();
    lastRenderedUpdated.codechef = data.lastUpdated;
    return data;
  } catch (err) {
    if (err.rateLimited && !ccContentEl.hidden) {
      return { _rateLimited: true, retryAfterSeconds: err.retryAfterSeconds || 60 };
    }
    latestRatings.codechef = undefined;
    latestSolveStatus.codechef = null;
    latestSummaryStats.codechef.solved = null;
    latestSummaryStats.codechef.streak = null;
    showCodeChefError(err.message || 'An unexpected error occurred while loading CodeChef stats.');
    renderCodeChefChart(null);
    refreshUpcomingRatingBadges();
    return null;
  } finally {
    inFlightRequests.codechef = false;
    ccLoadingBox.hidden = true;
    ccDeckLoadingEl.hidden = true;
    updateSummaryRow();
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
    cfDeckLoadingEl.hidden = false;
    cfDeckErrorEl.hidden = true;
    progressDeckLoadingEl.hidden = false;
    progressDeckErrorEl.hidden = true;
  }

  try {
    const data = await fetchPlatformStats('/api/codeforces', forceRefresh);
    latestRatings.codeforces = data.currentRating;
    latestSolveStatus.codeforces = Boolean(data.solvedToday);
    latestSummaryStats.codeforces.solved =
      typeof data.uniqueProblemsSolved === 'number' ? data.uniqueProblemsSolved : null;
    latestSummaryStats.codeforces.streak =
      typeof data.currentStreak === 'number' ? data.currentStreak : null;
    renderStats(data);
    renderCodeforcesCharts(data);
    refreshUpcomingRatingBadges();
    lastRenderedUpdated.codeforces = data.lastUpdated;
    return data;
  } catch (err) {
    if (err.rateLimited && !dashboardEl.hidden) {
      return { _rateLimited: true, retryAfterSeconds: err.retryAfterSeconds || 60 };
    }
    latestRatings.codeforces = undefined;
    latestSolveStatus.codeforces = null;
    latestSummaryStats.codeforces.solved = null;
    latestSummaryStats.codeforces.streak = null;
    showError(err.message || 'An unexpected error occurred while loading Codeforces stats.');
    renderCodeforcesCharts(null);
    refreshUpcomingRatingBadges();
    return null;
  } finally {
    inFlightRequests.codeforces = false;
    loadingBox.hidden = true;
    cfDeckLoadingEl.hidden = true;
    progressDeckLoadingEl.hidden = true;
    updateSummaryRow();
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
    lcDeckLoadingEl.hidden = false;
    lcDeckErrorEl.hidden = true;
  }

  try {
    const data = await fetchPlatformStats('/api/leetcode', forceRefresh);
    latestRatings.leetcode = data.contestRating;
    latestSolveStatus.leetcode = Boolean(data.solvedTodayUtc);
    latestSummaryStats.leetcode.solved =
      data.solved && typeof data.solved.total === 'number' ? data.solved.total : null;
    latestSummaryStats.leetcode.streak =
      typeof data.currentStreak === 'number' ? data.currentStreak : null;
    renderLeetCodeStats(data);
    renderLeetCodeChart(data);
    refreshUpcomingRatingBadges();
    lastRenderedUpdated.leetcode = data.lastUpdated;
    return data;
  } catch (err) {
    if (err.rateLimited && !lcContentEl.hidden) {
      return { _rateLimited: true, retryAfterSeconds: err.retryAfterSeconds || 60 };
    }
    latestRatings.leetcode = undefined;
    latestSolveStatus.leetcode = null;
    latestSummaryStats.leetcode.solved = null;
    latestSummaryStats.leetcode.streak = null;
    showLeetCodeError(err.message || 'An unexpected error occurred while loading LeetCode stats.');
    renderLeetCodeChart(null);
    refreshUpcomingRatingBadges();
    return null;
  } finally {
    inFlightRequests.leetcode = false;
    lcLoadingBox.hidden = true;
    lcDeckLoadingEl.hidden = true;
    updateSummaryRow();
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

  const nextContest = activeUpcomingContests[0];
  if (nextContest) {
    const badgeInfo = getContestRatingBadge(nextContest, latestRatings);
    upcomingDeckRatingPillEl.className = `rating-pill rating-pill-${badgeInfo.variant}`;
    upcomingDeckRatingPillEl.textContent = badgeInfo.label;
  }
}

/**
 * Updates the Next Upcoming Contest card inside the 3D deck using real contests data.
 */
function renderUpcomingDeckCard(partialErrors = []) {
  const now = Date.now();
  const nextContest = activeUpcomingContests[0];

  if (!nextContest) {
    upcomingDeckBodyEl.hidden = true;
    upcomingDeckRemindBtn.hidden = true;
    upcomingDeckPartialWarnEl.hidden = true;
    if (partialErrors.length === 0) {
      upcomingDeckErrorEl.hidden = true;
      upcomingDeckEmptyEl.hidden = false;
    }
    return;
  }

  upcomingDeckErrorEl.hidden = true;
  upcomingDeckEmptyEl.hidden = true;
  upcomingDeckBodyEl.hidden = false;
  upcomingDeckRemindBtn.hidden = false;

  upcomingDeckPlatformEl.className = `platform-pill platform-pill-${nextContest.platform}`;
  upcomingDeckPlatformEl.textContent = nextContest.platformLabel;

  const badgeInfo = getContestRatingBadge(nextContest, latestRatings);
  upcomingDeckRatingPillEl.className = `rating-pill rating-pill-${badgeInfo.variant}`;
  upcomingDeckRatingPillEl.textContent = badgeInfo.label;

  upcomingDeckNameEl.textContent = nextContest.name;
  upcomingDeckIstEl.textContent = formatContestStartIst(nextContest.startTimeMs);
  upcomingDeckCountdownEl.textContent = formatCountdown(nextContest.startTimeMs - now);

  if (partialErrors.length > 0) {
    upcomingDeckPartialWarnEl.textContent = `Unavailable: ${partialErrors.map((e) => e.label).join(', ')}`;
    upcomingDeckPartialWarnEl.hidden = false;
  } else {
    upcomingDeckPartialWarnEl.hidden = true;
  }
}

upcomingDeckRemindBtn.addEventListener('pointerdown', (event) => {
  event.stopPropagation();
});

upcomingDeckRemindBtn.addEventListener('click', (event) => {
  event.stopPropagation();
  const nextContest = activeUpcomingContests[0];
  if (nextContest) {
    openReminderModal(nextContest, upcomingDeckRemindBtn);
  }
});

for (const profileBtnEl of [cfProfileBtn, lcProfileBtn, ccProfileBtn]) {
  if (profileBtnEl) {
    profileBtnEl.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
    });
    profileBtnEl.addEventListener('click', (event) => {
      event.stopPropagation();
    });
  }
}

/**
 * Renders the merged upcoming contests table, removing any contest that has already started.
 */
function updateUpcomingCountBadge() {
  if (activeUpcomingContests.length > 0) {
    upcomingCountBadgeEl.textContent = activeUpcomingContests.length;
    upcomingCountBadgeEl.hidden = false;
  } else {
    upcomingCountBadgeEl.hidden = true;
  }
}

let lastUpcomingPartialErrors = [];

function renderUpcomingContestsTable() {
  const now = Date.now();
  activeUpcomingContests = activeUpcomingContests.filter((contest) => contest.startTimeMs > now);
  updateUpcomingCountBadge();
  renderUpcomingDeckCard(lastUpcomingPartialErrors);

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

    if (activeUpcomingContests[0]) {
      upcomingDeckCountdownEl.textContent = formatCountdown(
        activeUpcomingContests[0].startTimeMs - now
      );
    }

    if (removedAny) {
      updateUpcomingCountBadge();
      renderUpcomingDeckCard(lastUpcomingPartialErrors);
      if (activeUpcomingContests.length === 0) {
        upcomingTableWrapEl.hidden = true;
        upcomingEmptyEl.hidden = false;
        stopUpcomingCountdownTimer();
      }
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
    upcomingDeckLoadingEl.hidden = false;
    upcomingDeckErrorEl.hidden = true;
  }

  try {
    const data = await fetchPlatformStats('/api/upcoming-contests', forceRefresh);
    activeUpcomingContests = Array.isArray(data.contests) ? data.contests : [];
    lastUpcomingPartialErrors = Array.isArray(data.errors) ? data.errors : [];
    upcomingUpdatedEl.textContent = formatLastUpdated(data.lastUpdated, false);

    if (lastUpcomingPartialErrors.length > 0) {
      upcomingErrorMessageEl.textContent = lastUpcomingPartialErrors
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
    if (err.rateLimited && activeUpcomingContests.length > 0) {
      return { _rateLimited: true, retryAfterSeconds: err.retryAfterSeconds || 60 };
    }
    const errText =
      err.message || 'Could not load upcoming contests from Codeforces, LeetCode, or CodeChef.';
    upcomingErrorMessageEl.textContent = errText;
    upcomingErrorBox.hidden = false;
    upcomingUpdatedEl.textContent = 'Unavailable';
    if (activeUpcomingContests.length === 0) {
      upcomingTableWrapEl.hidden = true;
      upcomingEmptyEl.hidden = true;
      upcomingDeckBodyEl.hidden = true;
      upcomingDeckEmptyEl.hidden = true;
      upcomingDeckRemindBtn.hidden = true;
      upcomingDeckErrorMsgEl.textContent = errText;
      upcomingDeckErrorEl.hidden = false;
    }
    return null;
  } finally {
    inFlightRequests.upcoming = false;
    upcomingLoadingBox.hidden = true;
    upcomingDeckLoadingEl.hidden = true;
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

    // Update top bar with the freshest valid platform timestamp (or cooldown/error notice).
    const allResults = [cfData, lcData, ccData, upcomingData];
    const limitedResults = allResults.filter((item) => item && item._rateLimited);
    const validUpdates = [cfData, lcData, ccData].filter((item) => item && !item._rateLimited);

    if (limitedResults.length > 0) {
      const waitSeconds = Math.max(...limitedResults.map((item) => item.retryAfterSeconds || 60));
      lastUpdatedEl.textContent = `Refresh limit: wait ${waitSeconds}s before refreshing again (cached stats kept)`;
    } else if (cfData && !cfData._rateLimited) {
      lastUpdatedEl.textContent = formatLastUpdated(cfData.lastUpdated, cfData.fromCache);
    } else if (validUpdates.length > 0) {
      const fallback = validUpdates[0];
      lastUpdatedEl.textContent = formatLastUpdated(fallback.lastUpdated, fallback.fromCache);
    } else {
      lastUpdatedEl.textContent = 'Update failed';
    }

    scheduleAutoRefresh('codeforces', cfData && !cfData._rateLimited ? cfData : null);
    scheduleAutoRefresh('leetcode', lcData && !lcData._rateLimited ? lcData : null);
    scheduleAutoRefresh('codechef', ccData && !ccData._rateLimited ? ccData : null);
    scheduleAutoRefresh('upcoming', upcomingData && !upcomingData._rateLimited ? upcomingData : null);
  } finally {
    initialLoadAnimationsDone = true;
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
  if (document.body && document.body.classList) {
    document.body.classList.add('modal-open');
  }
  if (lenisInstance && typeof lenisInstance.stop === 'function') {
    lenisInstance.stop();
  }
  if (typeof reminderModalCloseBtn.focus === 'function') {
    reminderModalCloseBtn.focus();
  }
}

function closeReminderModal() {
  reminderModalEl.hidden = true;
  selectedReminderContest = null;
  if (document.body && document.body.classList) {
    document.body.classList.remove('modal-open');
  }
  if (lenisInstance && typeof lenisInstance.start === 'function') {
    lenisInstance.start();
  }
  if (lastRemindButtonEl && typeof lastRemindButtonEl.focus === 'function') {
    lastRemindButtonEl.focus();
  }
  lastRemindButtonEl = null;
}

const reminderModalCardEl =
  typeof reminderModalEl.querySelector === 'function'
    ? reminderModalEl.querySelector('.modal-card')
    : null;

reminderModalCloseBtn.addEventListener('click', closeReminderModal);
reminderModalEl.addEventListener('click', (event) => {
  if (event.target === reminderModalEl) {
    closeReminderModal();
  }
});
reminderModalEl.addEventListener(
  'wheel',
  (event) => {
    if (reminderModalEl.hidden) return;
    if (
      reminderModalCardEl &&
      event.target &&
      typeof event.target.closest === 'function' &&
      event.target.closest('.modal-card') &&
      reminderModalCardEl.scrollHeight > reminderModalCardEl.clientHeight
    ) {
      const atTop = reminderModalCardEl.scrollTop <= 0 && event.deltaY < 0;
      const atBottom =
        reminderModalCardEl.scrollTop + reminderModalCardEl.clientHeight >=
          reminderModalCardEl.scrollHeight - 1 && event.deltaY > 0;
      if (!atTop && !atBottom) {
        return;
      }
    }
    event.preventDefault();
    event.stopPropagation();
  },
  { passive: false }
);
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

// Initialize smooth scroll (once), subtle GSAP entrance, SpotlightCard tracking, streak reminder UI, and 3D card deck navigation, then load stats.
initSmoothScroll();
initGsapAnimations();
initSpotlightCards();
initStreakReminders();
initCardDeck();
loadAllPlatforms(false);
