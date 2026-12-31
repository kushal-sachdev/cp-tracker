/**
 * tests/activity-ribbon.test.js
 *
 * Tests for the vanilla JS ActivityRibbon component (public/activity-ribbon.js):
 * - Fewer than 2 points shows "Not enough data yet" with no sample data
 * - Smooth spline math stays bounded
 * - Keyboard controls update selection, delta, contest detail, and aria-valuetext
 * - Refreshing/re-mounting in the same container cleans up old listeners/observers without duplicates
 * - Respects prefers-reduced-motion without queuing animation frames
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

function createDomSandbox({ reducedMotion = false } = {}) {
  const rafQueue = [];
  let nextRafId = 1;
  let observerDisconnects = 0;

  function makeNode(tagName, isSvg = false) {
    const attributes = {};
    const styleProps = new Map();
    const listeners = new Map();
    const children = [];

    const style = new Proxy(
      {
        setProperty(k, v) {
          styleProps.set(k, String(v));
        },
        getPropertyValue(k) {
          return styleProps.get(k) || '';
        },
      },
      {
        set(target, prop, val) {
          styleProps.set(prop, String(val));
          target[prop] = String(val);
          return true;
        },
      }
    );

    const node = {
      tagName: tagName.toUpperCase(),
      isSvg,
      nodeType: 1,
      parentNode: null,
      children,
      style,
      dataset: {},
      className: '',
      tabIndex: -1,
      hidden: false,
      title: '',
      clientWidth: 320,
      offsetWidth: 50,
      _removed: false,
      _addCount: 0,
      _removeCount: 0,
      setAttribute(name, value) {
        const str = String(value);
        attributes[name] = str;
        if (name.startsWith('data-')) {
          const dataKey = name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
          node.dataset[dataKey] = str;
        }
      },
      getAttribute(name) {
        return Object.prototype.hasOwnProperty.call(attributes, name) ? attributes[name] : null;
      },
      appendChild(child) {
        child.parentNode = node;
        children.push(child);
        return child;
      },
      append(...nodes) {
        for (const item of nodes) {
          if (item) {
            item.parentNode = node;
            children.push(item);
          }
        }
      },
      removeChild(child) {
        const idx = children.indexOf(child);
        if (idx >= 0) {
          children.splice(idx, 1);
          child.parentNode = null;
        }
      },
      remove() {
        node._removed = true;
        if (node.parentNode) {
          node.parentNode.removeChild(node);
        }
      },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type).add(fn);
        node._addCount += 1;
      },
      removeEventListener(type, fn) {
        const set = listeners.get(type);
        if (set && set.delete(fn)) {
          node._removeCount += 1;
        }
      },
      dispatchEvent(event) {
        const set = listeners.get(event.type);
        if (!set) return;
        for (const fn of [...set]) {
          fn(event);
        }
      },
      getActiveListenerCount() {
        let total = 0;
        for (const set of listeners.values()) total += set.size;
        return total;
      },
      matches() {
        return false;
      },
      getBoundingClientRect() {
        return { left: 0, width: 320 };
      },
      get textContent() {
        if (children.length === 0) return node._text || '';
        return children.map((c) => c.textContent || '').join('');
      },
      set textContent(val) {
        children.length = 0;
        node._text = String(val);
      },
    };

    return node;
  }

  function findAll(node, predicate, out = []) {
    if (predicate(node)) out.push(node);
    for (const child of node.children || []) {
      if (child.nodeType === 1) findAll(child, predicate, out);
    }
    return out;
  }

  const documentMock = {
    createElement(tag) {
      return makeNode(tag, false);
    },
    createElementNS(_ns, tag) {
      return makeNode(tag, true);
    },
    createTextNode(text) {
      return { nodeType: 3, textContent: String(text), children: [] };
    },
  };

  class ResizeObserverMock {
    observe() {}
    disconnect() {
      observerDisconnects += 1;
    }
  }

  const mqlListeners = new Set();
  const windowMock = {
    matchMedia() {
      return {
        matches: reducedMotion,
        addEventListener(_t, fn) {
          mqlListeners.add(fn);
        },
        removeEventListener(_t, fn) {
          mqlListeners.delete(fn);
        },
      };
    },
  };

  const context = {
    document: documentMock,
    window: windowMock,
    ResizeObserver: ResizeObserverMock,
    Intl,
    Math,
    Number,
    String,
    Array,
    Object,
    Set,
    WeakMap,
    performance: { now: () => 0 },
    requestAnimationFrame(fn) {
      const id = nextRafId++;
      rafQueue.push({ id, fn });
      return id;
    },
    cancelAnimationFrame(id) {
      const idx = rafQueue.findIndex((item) => item.id === id);
      if (idx >= 0) rafQueue.splice(idx, 1);
    },
    module: { exports: {} },
  };
  context.globalThis = context;

  const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'activity-ribbon.js'), 'utf8');
  vm.runInNewContext(source, context);

  return {
    api: context.module.exports,
    makeContainer: () => makeNode('div'),
    findAll,
    getStats: () => ({
      rafQueueLength: rafQueue.length,
      observerDisconnects,
      mqlListenerCount: mqlListeners.size,
    }),
  };
}

test('traceCurve computes smooth spline and clamps endpoints accurately', () => {
  const { api } = createDomSandbox();
  const result = api.traceCurve(
    [
      { label: '2026-12-19', value: 384 },
      { label: '2026-12-24', value: 667 },
    ],
    true
  );

  assert.equal(result.top, 700);
  assert.ok(result.d.startsWith('M0 '));
  assert.ok(result.d.includes('C'));
  assert.ok(Math.abs(result.sampleY(0) - (100 - (384 / 700) * 100)) < 0.01);
  assert.ok(Math.abs(result.sampleY(1) - (100 - (667 / 700) * 100)) < 0.01);
});

test('createActivityRibbon shows "Not enough data yet" with < 2 points and never uses sample data', () => {
  const { api, makeContainer, findAll } = createDomSandbox();
  const container = makeContainer();

  api.createActivityRibbon(container, {
    label: 'LeetCode Rating Over Time',
    unit: 'rating',
    color: '#fb923c',
    data: [{ label: '2026-12-20', value: 1500 }],
  });

  assert.ok(container.textContent.includes('Not enough data yet'));
  assert.equal(container.textContent.includes('Token usage'), false);
  const sliders = findAll(container, (n) => n.getAttribute('role') === 'slider');
  assert.equal(sliders.length, 0);
});

test('createActivityRibbon supports keyboard scrubbing, contest detail, and clean refresh teardown', () => {
  const { api, makeContainer, findAll, getStats } = createDomSandbox({ reducedMotion: true });
  const container = makeContainer();
  const events = [];

  const points = [
    {
      label: '2026-12-19',
      value: 384,
      contestName: 'Codeforces Round 1141 (Div. 3)',
      ratingChange: 384,
    },
    {
      label: '2026-12-24',
      value: 667,
      contestName: 'Codeforces Round 1143 (Div. 3)',
      ratingChange: 283,
    },
  ];

  const ribbon = api.createActivityRibbon(container, {
    label: 'Codeforces Rating Over Time',
    unit: 'rating',
    color: '#60a5fa',
    data: points,
    formatDelta(pt) {
      return { value: pt.ratingChange, text: `+${pt.ratingChange}`, title: `Change +${pt.ratingChange}` };
    },
    formatDetail(pt) {
      return `${pt.contestName} · Change: +${pt.ratingChange}`;
    },
    onIndexChange(idx, pt) {
      events.push({ idx, value: pt.value });
    },
  });

  assert.equal(ribbon.getSelectedIndex(), 1);
  assert.equal(getStats().rafQueueLength, 0); // reduced motion skips rAF loops

  const slider = findAll(container, (n) => n.getAttribute('role') === 'slider')[0];
  const detail = findAll(container, (n) => n.className === 'activity-ribbon__detail')[0];
  const delta = findAll(container, (n) => n.className === 'activity-ribbon__delta')[0];

  assert.equal(slider.getAttribute('aria-valuetext'), '2026-12-24, 667 rating');
  assert.ok(detail.textContent.includes('Codeforces Round 1143 (Div. 3)'));
  assert.ok(delta.textContent.includes('+283'));

  // Press ArrowLeft -> moves cleanly to contest index 0
  slider.dispatchEvent({ type: 'keydown', key: 'ArrowLeft', preventDefault() {} });
  assert.equal(ribbon.getSelectedIndex(), 0);
  assert.deepEqual(events, [{ idx: 0, value: 384 }]);
  assert.equal(slider.getAttribute('aria-valuetext'), '2026-12-19, 384 rating');
  assert.ok(detail.textContent.includes('Codeforces Round 1141 (Div. 3)'));
  assert.ok(delta.textContent.includes('+384'));

  // Re-mount into same container (like on Refresh): old ribbon must remove listeners, disconnect observer, and leave no duplicate DOM
  api.createActivityRibbon(container, {
    label: 'Codeforces Rating Over Time',
    unit: 'rating',
    color: '#60a5fa',
    data: points,
  });

  assert.equal(slider.getActiveListenerCount(), 0);
  assert.equal(getStats().observerDisconnects, 1);
  const ribbons = findAll(container, (n) => String(n.className).includes('activity-ribbon'));
  // Outer card is the single direct child of container
  assert.equal(container.children.length, 1);
  assert.ok(ribbons.length >= 1);
});
