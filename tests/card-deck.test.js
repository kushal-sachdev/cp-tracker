/**
 * tests/card-deck.test.js
 *
 * Tests for the combined DepthCarousel + BounceCards navigation (public/card-deck.js):
 * - Depth stack targets (translateZ, tilt rotateY, fade, blur, tint)
 * - Background card click brings card to front; front card click opens full section
 * - Interactive children (<a>, <button>) do not trigger card navigation or open
 * - Arrow buttons, dot tabs, and ArrowLeft/ArrowRight keyboard navigation
 * - Hover/focus straightens target card and shifts neighboring cards to either side
 * - prefers-reduced-motion snaps immediately without queueing animation frames
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

function createDeckSandbox({ reducedMotion = true } = {}) {
  const rafQueue = [];
  let nextRafId = 1;
  const docListeners = new Map();

  function makeNode(tag, attrs = {}) {
    const attributes = { ...attrs };
    const styleProps = new Map();
    const listeners = new Map();
    const classSet = new Set(String(attrs.className || '').split(/\s+/).filter(Boolean));
    const children = [];

    const node = {
      tagName: tag.toUpperCase(),
      nodeType: 1,
      parentNode: null,
      children,
      clientWidth: 960,
      style: {
        setProperty(k, v) {
          styleProps.set(k, String(v));
        },
        getPropertyValue(k) {
          return styleProps.get(k) || '';
        },
      },
      classList: {
        add(c) {
          classSet.add(c);
        },
        remove(c) {
          classSet.delete(c);
        },
        toggle(c, force) {
          if (force === undefined) {
            if (classSet.has(c)) classSet.delete(c);
            else classSet.add(c);
          } else if (force) {
            classSet.add(c);
          } else {
            classSet.delete(c);
          }
        },
        contains(c) {
          return classSet.has(c);
        },
      },
      get className() {
        return [...classSet].join(' ');
      },
      set className(val) {
        classSet.clear();
        for (const c of String(val).split(/\s+/).filter(Boolean)) classSet.add(c);
      },
      setAttribute(name, val) {
        attributes[name] = String(val);
      },
      getAttribute(name) {
        return Object.prototype.hasOwnProperty.call(attributes, name) ? attributes[name] : null;
      },
      hasAttribute(name) {
        return Object.prototype.hasOwnProperty.call(attributes, name);
      },
      appendChild(child) {
        child.parentNode = node;
        children.push(child);
        return child;
      },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type).add(fn);
      },
      removeEventListener(type, fn) {
        listeners.get(type)?.delete(fn);
      },
      dispatchEvent(event) {
        const evt = {
          target: node,
          currentTarget: node,
          isPrimary: true,
          button: 0,
          pointerId: 1,
          pointerType: 'mouse',
          clientX: 0,
          clientY: 0,
          preventDefault() {},
          stopPropagation() {
            this._stopped = true;
          },
          ...event,
        };
        for (const fn of [...(listeners.get(evt.type) || [])]) {
          fn(evt);
        }
        return evt;
      },
      closest(selector) {
        const parts = selector.split(',').map((s) => s.trim());
        let cur = node;
        while (cur) {
          for (const sel of parts) {
            if (sel === 'a' && cur.tagName === 'A') return cur;
            if (sel === 'button' && cur.tagName === 'BUTTON') return cur;
            if (sel === '[data-deck-card]' && cur.hasAttribute('data-deck-card')) return cur;
            if (sel.startsWith('.') && cur.classList.contains(sel.slice(1))) return cur;
          }
          cur = cur.parentNode;
        }
        return null;
      },
      querySelector(sel) {
        return node.querySelectorAll(sel)[0] || null;
      },
      querySelectorAll(sel) {
        const out = [];
        function walk(cur) {
          for (const ch of cur.children) {
            if (
              (sel === '[data-deck-card]' && ch.hasAttribute('data-deck-card')) ||
              (sel.startsWith('.') && ch.classList.contains(sel.slice(1)))
            ) {
              out.push(ch);
            }
            walk(ch);
          }
        }
        walk(node);
        return out;
      },
      contains(target) {
        let cur = target;
        while (cur) {
          if (cur === node) return true;
          cur = cur.parentNode;
        }
        return false;
      },
      matches() {
        return false;
      },
      focus() {},
      getBoundingClientRect() {
        return { left: 0, top: 0, width: 960, height: 420 };
      },
      get textContent() {
        return node._text || '';
      },
      set textContent(v) {
        children.length = 0;
        node._text = String(v);
      },
    };

    return node;
  }

  const rootEl = makeNode('div', { className: 'card-deck' });
  const stageEl = makeNode('div', { className: 'card-deck__stage' });
  const prevBtn = makeNode('button', { className: 'card-deck__arrow card-deck__arrow--prev' });
  const nextBtn = makeNode('button', { className: 'card-deck__arrow card-deck__arrow--next' });
  const dotsEl = makeNode('div', { className: 'card-deck__dots' });

  const labels = ['Codeforces', 'LeetCode', 'CodeChef', 'Upcoming Contests', 'My Progress'];
  const cards = labels.map((label, idx) => {
    const card = makeNode('article', {
      className: 'card-deck__card',
      'data-deck-card': label.toLowerCase(),
    });
    const tint = makeNode('span', { className: 'card-deck__tint' });
    const link = makeNode('a', { className: 'profile-btn' });
    link._text = idx === 3 ? 'Remind me' : 'View profile';
    card.appendChild(tint);
    card.appendChild(link);
    stageEl.appendChild(card);
    return card;
  });

  rootEl.appendChild(stageEl);
  rootEl.appendChild(prevBtn);
  rootEl.appendChild(nextBtn);
  rootEl.appendChild(dotsEl);

  const documentMock = {
    createElement: (tag) => makeNode(tag),
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      docListeners.get(type)?.delete(fn);
    },
  };

  const context = {
    document: documentMock,
    window: {
      matchMedia: () => ({
        matches: reducedMotion,
        addEventListener() {},
        removeEventListener() {},
      }),
    },
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    performance: { now: () => 100 },
    Math,
    Array,
    Object,
    String,
    Boolean,
    Number,
    requestAnimationFrame(fn) {
      const id = nextRafId++;
      rafQueue.push({ id, fn });
      return id;
    },
    cancelAnimationFrame(id) {
      const i = rafQueue.findIndex((item) => item.id === id);
      if (i >= 0) rafQueue.splice(i, 1);
    },
    module: { exports: {} },
  };
  context.globalThis = context;

  const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'card-deck.js'), 'utf8');
  vm.runInNewContext(source, context);

  return {
    api: context.module.exports,
    rootEl,
    stageEl,
    cards,
    prevBtn,
    nextBtn,
    dotsEl,
    rafQueue,
  };
}

test('computeDepthTarget applies depth, tilt, brightness falloff, and blur to receding cards', () => {
  const { api } = createDeckSandbox();
  const cfg = { depth: 175, spread: 165, tilt: 18, visibleCards: 2.4, falloff: 0.22, blur: 3.2, arcDrop: 6 };

  const front = api.computeDepthTarget(0, cfg);
  const right = api.computeDepthTarget(1, cfg);
  const left = api.computeDepthTarget(-1, cfg);

  assert.equal(front.tz, 0);
  assert.equal(front.ry, 0);
  assert.equal(front.blur, 0);
  assert.equal(front.brightness, 1);

  assert.equal(right.tz, -175);
  assert.equal(right.tx, 165);
  assert.equal(right.ry, 18);
  assert.ok(right.blur > 0);
  assert.ok(right.brightness < 1);
  assert.equal(left.tx, -165);
  assert.equal(left.ry, -18);
});

test('CardDeck navigates with arrows/dots, opens only when front card is clicked, and ignores action buttons', () => {
  const { api, rootEl, stageEl, cards, prevBtn, nextBtn, dotsEl, rafQueue } = createDeckSandbox({
    reducedMotion: true,
  });

  const opened = [];
  const activeChanges = [];

  const deck = api.createCardDeck(rootEl, {
    cardLabels: ['Codeforces', 'LeetCode', 'CodeChef', 'Upcoming Contests', 'My Progress'],
    onActiveChange: (idx) => activeChanges.push(idx),
    onOpenCard: (idx) => opened.push(idx),
  });

  assert.equal(deck.getActiveIndex(), 0);
  assert.equal(rafQueue.length, 0); // reduced-motion skips animation frames
  assert.equal(dotsEl.children.length, 5);

  // Clicking a background card (LeetCode = 1) brings it forward instead of opening it
  stageEl.dispatchEvent({ type: 'click', target: cards[1] });
  assert.equal(deck.getActiveIndex(), 1);
  assert.deepEqual(opened, []);

  // Clicking View profile link inside the card does NOT trigger card click or move deck
  const innerLink = cards[1].children[1];
  stageEl.dispatchEvent({ type: 'click', target: innerLink });
  assert.equal(deck.getActiveIndex(), 1);
  assert.deepEqual(opened, []);

  // Clicking the centered front card (now index 1) opens its full section
  stageEl.dispatchEvent({ type: 'click', target: cards[1] });
  assert.deepEqual(opened, [1]);

  // Arrow buttons wrap cleanly around the 5 cards
  prevBtn.dispatchEvent({ type: 'click' });
  assert.equal(deck.getActiveIndex(), 0);
  prevBtn.dispatchEvent({ type: 'click' });
  assert.equal(deck.getActiveIndex(), 4);
  nextBtn.dispatchEvent({ type: 'click' });
  assert.equal(deck.getActiveIndex(), 0);

  // Keyboard ArrowRight / ArrowLeft
  rootEl.dispatchEvent({ type: 'keydown', key: 'ArrowRight' });
  assert.equal(deck.getActiveIndex(), 1);
  rootEl.dispatchEvent({ type: 'keydown', key: 'ArrowLeft' });
  assert.equal(deck.getActiveIndex(), 0);
  assert.ok(activeChanges.includes(1));

  // Refreshing layout keeps active card untouched
  deck.setActiveIndex(3, false);
  deck.refreshLayout();
  assert.equal(deck.getActiveIndex(), 3);
});

test('CardDeck straightens focused card on keyboard focus and pushes neighbors to either side', () => {
  const { api, rootEl, cards } = createDeckSandbox({ reducedMotion: true });

  const deck = api.createCardDeck(rootEl, { initialIndex: 0 });
  assert.equal(deck.getActiveIndex(), 0);

  // Tab into card 1 (right card) -> card 1 comes to top & straightens (rotateY(0.000deg))
  rootEl.dispatchEvent({ type: 'keydown', key: 'Tab', target: cards[1] });
  rootEl.dispatchEvent({ type: 'focusin', target: cards[1] });

  assert.equal(cards[1].getAttribute('data-engaged'), 'true');
  assert.ok(cards[1].style.transform.includes('rotateY(0.000deg)'));
  assert.equal(cards[1].style.zIndex, '2300');
  // Neighbors to left pushed further left (card 0 moves negative X from 0)
  assert.ok(cards[0].style.transform.includes('translate3d(-'));
});
