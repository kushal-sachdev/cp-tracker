/**
 * tests/reminders.test.js
 *
 * Tests for contest reminders (Google Calendar URL & .ics with VALARM)
 * and daily IST streak reminders (.ics RRULE + browser notification decision logic).
 * Run with: npm test
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const reminders = require('../public/reminders');

test('buildGoogleCalendarUrl formats UTC start/end dates and contest link', () => {
  const contest = {
    platform: 'codeforces',
    platformLabel: 'Codeforces',
    name: 'Hello 2027',
    startTimeMs: Date.parse('2027-01-05T14:35:00Z'), // 20:05 IST
    durationSeconds: 10800, // 3 hours
    url: 'https://codeforces.com/contest/2306',
  };

  const url = new URL(reminders.buildGoogleCalendarUrl(contest, 30));
  assert.equal(url.origin + url.pathname, 'https://calendar.google.com/calendar/render');
  assert.equal(url.searchParams.get('action'), 'TEMPLATE');
  assert.equal(url.searchParams.get('text'), '[Codeforces] Hello 2027');
  assert.equal(url.searchParams.get('dates'), '20270105T143500Z/20270105T173500Z');
  assert.equal(url.searchParams.get('location'), 'https://codeforces.com/contest/2306');
  assert.ok(url.searchParams.get('details').includes('https://codeforces.com/contest/2306'));
  assert.ok(url.searchParams.get('details').includes('30 minutes before'));
});

test('buildContestIcs creates valid .ics with VALARM for 10m, 30m, and 1h lead times', () => {
  const contest = {
    platform: 'leetcode',
    platformLabel: 'LeetCode',
    name: 'Biweekly Contest 199, Special',
    startTimeMs: Date.parse('2027-01-02T14:30:00Z'),
    durationSeconds: 5400,
    url: 'https://leetcode.com/contest/biweekly-contest-199/',
  };

  const ics10 = reminders.buildContestIcs(contest, 10, Date.parse('2026-12-31T00:00:00Z'));
  assert.ok(ics10.includes('\r\n'));
  assert.ok(ics10.includes('DTSTART:20270102T143000Z'));
  assert.ok(ics10.includes('DTEND:20270102T160000Z'));
  assert.ok(ics10.includes('SUMMARY:LeetCode: Biweekly Contest 199\\, Special'));
  assert.ok(ics10.includes('URL:https://leetcode.com/contest/biweekly-contest-199/'));
  assert.ok(ics10.includes('BEGIN:VALARM'));
  assert.ok(ics10.includes('TRIGGER:-PT10M'));

  const ics30 = reminders.buildContestIcs(contest, 30);
  assert.ok(ics30.includes('TRIGGER:-PT30M'));

  const ics60 = reminders.buildContestIcs(contest, 60);
  assert.ok(ics60.includes('TRIGGER:-PT1H'));
});

test('buildStreakDailyIcs creates daily repeating IST event "Keep your CP streak alive" with alarm', () => {
  const nowMs = Date.parse('2026-12-31T10:00:00Z');
  const ics = reminders.buildStreakDailyIcs('20:00', nowMs);

  assert.ok(ics.includes('TZID:Asia/Kolkata'));
  assert.ok(ics.includes('DTSTART;TZID=Asia/Kolkata:20261231T200000'));
  assert.ok(ics.includes('DTEND;TZID=Asia/Kolkata:20261231T201500'));
  assert.ok(ics.includes('RRULE:FREQ=DAILY'));
  assert.ok(ics.includes('SUMMARY:Keep your CP streak alive'));
  assert.ok(ics.includes('BEGIN:VALARM'));
  assert.ok(ics.includes('TRIGGER:PT0M'));

  // Edge case near midnight: 23:50 -> 00:05 next day
  const midnightIcs = reminders.buildStreakDailyIcs('23:50', nowMs);
  assert.ok(midnightIcs.includes('DTSTART;TZID=Asia/Kolkata:20261231T235000'));
  assert.ok(midnightIcs.includes('DTEND;TZID=Asia/Kolkata:20270101T000500'));
});

test('getNextIstReminderDelayMs calculates exact wait until next HH:MM IST', () => {
  // 17:15 IST on Dec 31 -> 20:00 IST on Dec 31 is 2h 45m later
  const before8pm = Date.parse('2026-12-31T17:15:00+05:30');
  assert.equal(
    reminders.getNextIstReminderDelayMs('20:00', before8pm),
    2 * 60 * 60 * 1000 + 45 * 60 * 1000
  );

  // 20:15 IST on Dec 31 -> 20:00 IST on Jan 1 is 23h 45m later
  const after8pm = Date.parse('2026-12-31T20:15:00+05:30');
  assert.equal(
    reminders.getNextIstReminderDelayMs('20:00', after8pm),
    23 * 60 * 60 * 1000 + 45 * 60 * 1000
  );
});

test('evaluateStreakNotification notifies only when nothing solved today and names failed platforms', () => {
  // Solved on at least one platform -> do NOT notify
  assert.deepEqual(
    reminders.evaluateStreakNotification({ codeforces: true, leetcode: false, codechef: null }),
    { shouldNotify: false, title: null, body: null }
  );

  // Nothing solved on all 3 loaded platforms -> notify
  const allLoaded = reminders.evaluateStreakNotification({
    codeforces: false,
    leetcode: false,
    codechef: false,
  });
  assert.equal(allLoaded.shouldNotify, true);
  assert.equal(allLoaded.title, 'Keep your CP streak alive');
  assert.ok(allLoaded.body.includes('Codeforces, LeetCode, and CodeChef'));

  // Nothing solved on loaded platforms, 1 platform failed -> name the failed one
  const partialFail = reminders.evaluateStreakNotification({
    codeforces: false,
    leetcode: null,
    codechef: false,
  });
  assert.equal(partialFail.shouldNotify, true);
  assert.ok(partialFail.body.includes('Codeforces and CodeChef'));
  assert.ok(partialFail.body.includes('LeetCode'));

  // All 3 failed to load -> say all 3 failed
  const allFailed = reminders.evaluateStreakNotification({
    codeforces: null,
    leetcode: null,
    codechef: null,
  });
  assert.equal(allFailed.shouldNotify, true);
  assert.ok(allFailed.body.includes('Codeforces, LeetCode, and CodeChef'));
});
