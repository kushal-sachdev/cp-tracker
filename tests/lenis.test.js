/**
 * tests/lenis.test.js
 *
 * Tests for Lenis 1.3.27 smooth scrolling integration:
 * - index.html includes Lenis 1.3.27 CSS and script tags
 * - app.js initializes a single Lenis instance with { autoRaf: true, anchors: true, allowNestedScroll: true }
 * - Clicking Refresh and running reloads never constructs duplicate Lenis instances
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const CPReminders = require('../public/reminders');

function makeElement(id) {
  return {
    id,
    value: id === 'streak-reminder-time' ? '20:00' : '',
    checked: false,
    hidden: false,
    disabled: false,
    textContent: '',
    href: '',
    style: {},
    listeners: {},
    classList: { add() {}, remove() {}, toggle() {} },
    append() {},
    appendChild() {},
    setAttribute() {},
    removeAttribute() {},
    addEventListener(event, fn) {
      this.listeners[event] = fn;
    },
  };
}

test('index.html includes Lenis 1.3.27 stylesheet, script, and modal scroll isolation', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
  assert.ok(
    html.includes('href="https://unpkg.com/lenis@1.3.27/dist/lenis.css"'),
    'Missing lenis@1.3.27 stylesheet'
  );
  assert.ok(
    html.includes('src="https://unpkg.com/lenis@1.3.27/dist/lenis.min.js"'),
    'Missing lenis@1.3.27 script'
  );
  assert.ok(
    html.includes('id="reminder-modal"') && html.includes('data-lenis-prevent'),
    'Reminder modal should carry data-lenis-prevent'
  );
});

test('app.js initializes exactly one Lenis instance even across refreshes', async () => {
  const appSource = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8');
  const htmlSource = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');

  const elements = new Map();
  for (const match of htmlSource.matchAll(/id="([^"]+)"/g)) {
    elements.set(match[1], makeElement(match[1]));
  }

  const lenisCalls = [];
  const lifecycleEvents = [];
  class MockLenis {
    constructor(options) {
      lenisCalls.push(options);
    }
    resize() {
      lifecycleEvents.push('resize');
    }
    scrollTo() {
      lifecycleEvents.push('scrollTo');
    }
    stop() {
      lifecycleEvents.push('stop');
    }
    start() {
      lifecycleEvents.push('start');
    }
  }

  const docListeners = {};
  const context = {
    document: {
      hidden: false,
      getElementById: (id) => elements.get(id) || makeElement(id),
      createElement: () => makeElement('el'),
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener(event, fn) {
        docListeners[event] = fn;
      },
    },
    CPReminders,
    Lenis: MockLenis,
    createActivityRibbon: undefined,
    CPActivityRibbon: undefined,
    createCardDeck: undefined,
    Intl,
    Date,
    Promise,
    Math,
    setTimeout: () => 1,
    clearTimeout() {},
    setInterval: () => 1,
    clearInterval() {},
    fetch: (url) =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          usernames: { codeforces: '', leetcode: '', codechef: '' },
          data: { contests: [], errors: [], lastUpdated: new Date().toISOString() },
        }),
      }),
  };

  vm.runInNewContext(appSource, context);
  await new Promise((r) => setImmediate(r));

  assert.equal(lenisCalls.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(lenisCalls[0])), {
    autoRaf: true,
    anchors: true,
    allowNestedScroll: true,
  });

  // Trigger Refresh click, visibility return, and repeated initSmoothScroll() calls
  await elements.get('refresh-btn').listeners.click();
  docListeners.visibilitychange();
  vm.runInContext(
    'initSmoothScroll(); initSmoothScroll(); openReminderModal({ platformLabel: "Codeforces", name: "Round 1", startTimeMs: Date.now() + 60000, durationSeconds: 7200, url: "https://codeforces.com" }); closeReminderModal();',
    context
  );

  assert.equal(lenisCalls.length, 1, 'Must never create more than one Lenis instance');
  assert.ok(lifecycleEvents.includes('stop'));
  assert.ok(lifecycleEvents.includes('start'));
});
