/**
 * public/reminders.js
 *
 * Pure helpers for:
 *   1. Building Google Calendar links and downloadable .ics files (with VALARM)
 *      for upcoming contests (10 min, 30 min, or 1 hour before).
 *   2. Building a daily repeating .ics event ("Keep your CP streak alive") in Asia/Kolkata.
 *   3. Computing IST daily reminder timings and deciding when to send a browser notification.
 *
 * Works in both the browser and Node.js unit tests.
 */
(function (root) {
  const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
  const DAY_MS = 24 * 60 * 60 * 1000;

  const istPartsFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  function pad2(num) {
    return String(num).padStart(2, '0');
  }

  /**
   * Formats a Unix millisecond timestamp into UTC basic ISO format for ICS/Google Calendar:
   * YYYYMMDDTHHMMSSZ
   */
  function formatUtcBasicTimestamp(ms) {
    const d = new Date(ms);
    return (
      String(d.getUTCFullYear()) +
      pad2(d.getUTCMonth() + 1) +
      pad2(d.getUTCDate()) +
      'T' +
      pad2(d.getUTCHours()) +
      pad2(d.getUTCMinutes()) +
      pad2(d.getUTCSeconds()) +
      'Z'
    );
  }

  /**
   * Escapes special characters in RFC 5545 iCalendar text fields.
   */
  function escapeIcsText(value) {
    return String(value || '')
      .replace(/\\/g, '\\\\')
      .replace(/\r?\n/g, '\\n')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,');
  }

  /**
   * Returns current date/time parts in Asia/Kolkata (IST).
   */
  function getIstParts(date = new Date()) {
    const parts = istPartsFormatter.formatToParts(date);
    const pick = (type) => Number(parts.find((p) => p.type === type).value);
    const year = pick('year');
    const month = pick('month');
    const day = pick('day');
    const hour = pick('hour') % 24;
    const minute = pick('minute');
    const second = pick('second');
    const dateStr = `${year}-${pad2(month)}-${pad2(day)}`;
    return { year, month, day, hour, minute, second, dateStr };
  }

  /**
   * Normalizes a "HH:MM" time string, defaulting to "20:00" (8:00 PM IST).
   */
  function normalizeReminderTime(timeStr) {
    const match = String(timeStr || '').trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!match) return '20:00';
    const hour = Number(match[1]);
    const minute = Number(match[2]);
    if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
      return '20:00';
    }
    return `${pad2(hour)}:${pad2(minute)}`;
  }

  /**
   * Builds a safe filename from a contest name.
   */
  function makeSafeIcsFilename(name) {
    const slug = String(name || 'contest')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60);
    return `${slug || 'contest'}.ics`;
  }

  /**
   * Builds a prefilled Google Calendar event URL for an upcoming contest.
   * Note: Google Calendar's web template URL does not support setting an alarm time directly,
   * so we include the user's chosen reminder preference in the event notes.
   */
  function buildGoogleCalendarUrl(contest, leadMinutes = 30) {
    const startMs = contest.startTimeMs;
    const durationMs =
      contest.durationSeconds && contest.durationSeconds > 0
        ? contest.durationSeconds * 1000
        : 60 * 60 * 1000;
    const endMs = startMs + durationMs;

    const params = new URLSearchParams({
      action: 'TEMPLATE',
      text: `[${contest.platformLabel}] ${contest.name}`,
      dates: `${formatUtcBasicTimestamp(startMs)}/${formatUtcBasicTimestamp(endMs)}`,
      details: [
        `Contest link: ${contest.url}`,
        `Platform: ${contest.platformLabel}`,
        `Reminder target: ${leadMinutes} minutes before (please verify alert timing in Google Calendar)`,
      ].join('\n'),
      location: contest.url,
    });

    return `https://calendar.google.com/calendar/render?${params.toString()}`;
  }

  /**
   * Builds an RFC 5545 .ics calendar string for a contest, including a VALARM
   * triggered 10, 30, or 60 minutes before the start time.
   */
  function buildContestIcs(contest, leadMinutes = 30, nowMs = Date.now()) {
    const validLead = [10, 30, 60].includes(Number(leadMinutes)) ? Number(leadMinutes) : 30;
    const startMs = contest.startTimeMs;
    const durationMs =
      contest.durationSeconds && contest.durationSeconds > 0
        ? contest.durationSeconds * 1000
        : 60 * 60 * 1000;
    const endMs = startMs + durationMs;

    const trigger = validLead === 60 ? '-PT1H' : `-PT${validLead}M`;
    const slug = makeSafeIcsFilename(contest.name).replace(/\.ics$/, '');
    const uid = `${contest.platform}-${slug}-${Math.floor(startMs / 1000)}@cp-dashboard.local`;
    const summary = `${contest.platformLabel}: ${contest.name}`;
    const description = `Contest link: ${contest.url}\nPlatform: ${contest.platformLabel}`;
    const alarmDesc = `${summary} starts in ${validLead === 60 ? '1 hour' : `${validLead} minutes`}`;

    return [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//CP Dashboard//Contest Reminders//EN',
      'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${formatUtcBasicTimestamp(nowMs)}`,
      `DTSTART:${formatUtcBasicTimestamp(startMs)}`,
      `DTEND:${formatUtcBasicTimestamp(endMs)}`,
      `SUMMARY:${escapeIcsText(summary)}`,
      `DESCRIPTION:${escapeIcsText(description)}`,
      `URL:${contest.url}`,
      `LOCATION:${escapeIcsText(contest.url)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcsText(alarmDesc)}`,
      `TRIGGER:${trigger}`,
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR',
      '',
    ].join('\r\n');
  }

  /**
   * Builds a daily repeating RFC 5545 .ics event ("Keep your CP streak alive")
   * anchored to Asia/Kolkata (IST) at the user's chosen HH:MM time with an alarm.
   */
  function buildStreakDailyIcs(timeStr = '20:00', nowMs = Date.now()) {
    const cleanTime = normalizeReminderTime(timeStr);
    const [hourStr, minuteStr] = cleanTime.split(':');
    const hour = Number(hourStr);
    const minute = Number(minuteStr);

    const ist = getIstParts(new Date(nowMs));
    const startUtcRef = new Date(Date.UTC(ist.year, ist.month - 1, ist.day, hour, minute, 0));
    const endUtcRef = new Date(startUtcRef.getTime() + 15 * 60 * 1000);

    const fmtLocal = (d) =>
      String(d.getUTCFullYear()) +
      pad2(d.getUTCMonth() + 1) +
      pad2(d.getUTCDate()) +
      'T' +
      pad2(d.getUTCHours()) +
      pad2(d.getUTCMinutes()) +
      '00';

    return [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//CP Dashboard//Streak Reminder//EN',
      'CALSCALE:GREGORIAN',
      'BEGIN:VTIMEZONE',
      'TZID:Asia/Kolkata',
      'X-LIC-LOCATION:Asia/Kolkata',
      'BEGIN:STANDARD',
      'TZOFFSETFROM:+0530',
      'TZOFFSETTO:+0530',
      'TZNAME:IST',
      'DTSTART:19700101T000000',
      'END:STANDARD',
      'END:VTIMEZONE',
      'BEGIN:VEVENT',
      `UID:daily-cp-streak-reminder-${hourStr}${minuteStr}@cp-dashboard.local`,
      `DTSTAMP:${formatUtcBasicTimestamp(nowMs)}`,
      `DTSTART;TZID=Asia/Kolkata:${fmtLocal(startUtcRef)}`,
      `DTEND;TZID=Asia/Kolkata:${fmtLocal(endUtcRef)}`,
      'RRULE:FREQ=DAILY',
      'SUMMARY:Keep your CP streak alive',
      'DESCRIPTION:Solve at least one problem today to keep your competitive programming streak alive.',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'DESCRIPTION:Keep your CP streak alive',
      'TRIGGER:PT0M',
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR',
      '',
    ].join('\r\n');
  }

  /**
   * Returns milliseconds until the next occurrence of `timeStr` ("HH:MM") in Asia/Kolkata.
   */
  function getTodayIstReminderTimestampMs(timeStr = '20:00', nowMs = Date.now()) {
    const cleanTime = normalizeReminderTime(timeStr);
    const [hour, minute] = cleanTime.split(':').map(Number);
    const ist = getIstParts(new Date(nowMs));
    return Date.UTC(ist.year, ist.month - 1, ist.day, hour, minute, 0) - IST_OFFSET_MS;
  }

  function getNextIstReminderDelayMs(timeStr = '20:00', nowMs = Date.now()) {
    let targetMs = getTodayIstReminderTimestampMs(timeStr, nowMs);
    if (targetMs <= nowMs) {
      targetMs += DAY_MS;
    }
    return Math.max(1000, targetMs - nowMs);
  }

  function joinNames(names) {
    if (names.length <= 1) return names[0] || '';
    if (names.length === 2) return `${names[0]} and ${names[1]}`;
    return `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`;
  }

  /**
   * Decides whether a daily browser notification should fire right now:
   * - If solvedToday is true on ANY platform -> do NOT notify.
   * - Otherwise -> notify, and explicitly list any platforms whose data couldn't be loaded.
   */
  function evaluateStreakNotification(solveStatusByPlatform) {
    const labels = [
      { key: 'codeforces', label: 'Codeforces' },
      { key: 'leetcode', label: 'LeetCode' },
      { key: 'codechef', label: 'CodeChef' },
    ];

    const solvedPlatforms = [];
    const checkedUnsolved = [];
    const failedPlatforms = [];

    for (const item of labels) {
      const status = solveStatusByPlatform ? solveStatusByPlatform[item.key] : null;
      if (status === true) {
        solvedPlatforms.push(item.label);
      } else if (status === false) {
        checkedUnsolved.push(item.label);
      } else {
        failedPlatforms.push(item.label);
      }
    }

    if (solvedPlatforms.length > 0) {
      return { shouldNotify: false, title: null, body: null };
    }

    if (failedPlatforms.length === 0) {
      return {
        shouldNotify: true,
        title: 'Keep your CP streak alive',
        body: `You haven't solved anything today on ${joinNames(checkedUnsolved)} yet.`,
      };
    }

    if (checkedUnsolved.length === 0) {
      return {
        shouldNotify: true,
        title: 'Keep your CP streak alive',
        body: `Could not check today's solves because ${joinNames(failedPlatforms)} data failed to load.`,
      };
    }

    return {
      shouldNotify: true,
      title: 'Keep your CP streak alive',
      body: `No solves found today on ${joinNames(checkedUnsolved)}. Could not load data for ${joinNames(failedPlatforms)}.`,
    };
  }

  const api = {
    formatUtcBasicTimestamp,
    escapeIcsText,
    getIstParts,
    normalizeReminderTime,
    makeSafeIcsFilename,
    buildGoogleCalendarUrl,
    buildContestIcs,
    buildStreakDailyIcs,
    getTodayIstReminderTimestampMs,
    getNextIstReminderDelayMs,
    evaluateStreakNotification,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.CPReminders = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
