const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('index.html includes GSAP script before card-deck.js and app.js', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
  const gsapIdx = html.indexOf('gsap.min.js');
  const deckIdx = html.indexOf('src="card-deck.js"');
  const appIdx = html.indexOf('src="app.js"');

  assert.ok(gsapIdx !== -1, 'Expected gsap.min.js script in index.html');
  assert.ok(gsapIdx < deckIdx && deckIdx < appIdx, 'Expected GSAP to load before card-deck.js and app.js');
});

test('app.js GSAP animations respect reduced-motion, do not fight card-deck, and do not replay on refresh', () => {
  const appSource = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8');

  assert.match(appSource, /gsap\.matchMedia\(/);
  assert.match(appSource, /\(prefers-reduced-motion:\s*reduce\)/);
  assert.match(appSource, /hasPlayedEntrance/);
  assert.match(appSource, /initialLoadAnimationsDone/);
  assert.doesNotMatch(appSource, /gsap\.(from|to|fromTo)\([^)]*card-deck__card/);

  // Extract the GSAP animation helper block and run it with a mock GSAP + window in a sandboxed VM.
  const startMarker = '/* ---------------- GSAP Subtle Animations ---------------- */';
  const endMarker = '/**\n * Updates the top summary row';
  const startIdx = appSource.indexOf(startMarker);
  const endIdx = appSource.indexOf(endMarker);
  assert.ok(startIdx !== -1 && endIdx !== -1, 'Expected GSAP helper block in app.js');

  const snippet = appSource.slice(startIdx, endIdx);

  function createHarness(reduced) {
    const calls = { from: [], to: [], matchMedia: 0 };
    const context = {
      window: {
        matchMedia(query) {
          return {
            matches: query.includes('prefers-reduced-motion') ? reduced : false,
          };
        },
      },
      gsap: {
        matchMedia() {
          calls.matchMedia += 1;
          return {
            add(queries, handler) {
              handler({ conditions: { isMobile: false, reduceMotion: reduced } });
            },
          };
        },
        from(targets, vars) {
          calls.from.push({ targets, vars });
          return { kill() {} };
        },
        to(target, vars) {
          calls.to.push({ target, vars });
          if (typeof vars.onUpdate === 'function') {
            target.value = vars.value / 2;
            vars.onUpdate();
          }
          if (typeof vars.onComplete === 'function') {
            target.value = vars.value;
            vars.onComplete();
          }
          return { kill() {} };
        },
      },
    };
    vm.runInNewContext(snippet, context);
    return { context, calls };
  }

  // 1. Standard motion: entrance plays once, count-up ends on exact real value, refresh skips replay
  const standard = createHarness(false);
  standard.context.initGsapAnimations();
  standard.context.initGsapAnimations();
  assert.equal(standard.calls.from.length, 1);
  assert.deepEqual(Array.from(standard.calls.from[0].targets), [
    '.summary-card',
    '.card-deck-section',
    '#streak-reminder-section',
  ]);

  const ratingEl = { textContent: '' };
  standard.context.setAnimatedNumber(ratingEl, 'cf-rating', 1542);
  assert.equal(standard.calls.to.length, 1);
  assert.equal(ratingEl.textContent, '1542');

  // Calling again with same key or after initialLoadAnimationsDone skips tweening
  vm.runInContext('initialLoadAnimationsDone = true;', vm.createContext(standard.context));
  const solvedEl = { textContent: '' };
  standard.context.setAnimatedNumber(solvedEl, 'cf-solved', 99);
  assert.equal(standard.calls.to.length, 1);
  assert.equal(solvedEl.textContent, '99');

  // 2. Reduced motion: skips entrance and count-up tweens, sets exact value immediately
  const reduced = createHarness(true);
  reduced.context.initGsapAnimations();
  assert.equal(reduced.calls.from.length, 0);

  const reducedEl = { textContent: '' };
  reduced.context.setAnimatedNumber(reducedEl, 'cf-rating', 1542);
  assert.equal(reduced.calls.to.length, 0);
  assert.equal(reducedEl.textContent, '1542');
});
