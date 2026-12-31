/**
 * public/activity-ribbon.js
 *
 * Plain-JavaScript ActivityRibbon chart component rebuilt from React Bits' ActivityRibbon.
 * Keeps the smooth curve, gradient fill, hover/touch scrubbing, keyboard slider controls,
 * rolling animated numeric readout, change delta badge, and prefers-reduced-motion support
 * without React or a build step.
 *
 * Exposes `window.createActivityRibbon` / `window.CPActivityRibbon` in the browser
 * and `module.exports` in Node.js for unit tests.
 */

(function (root) {
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const defaultNumberFormat = new Intl.NumberFormat('en-US');
  const compactNumberFormat = new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: 2,
  });

  // Track the mounted instance per container so repeated mounts always clean up first.
  const activeInstances = new WeakMap();
  let gradientCounter = 0;

  function clampIndex(index, length) {
    if (length <= 0) return 0;
    return Math.max(0, Math.min(length - 1, Math.round(index)));
  }

  function isReducedMotion() {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  function createSvgEl(tag, attrs = {}) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (value !== undefined && value !== null) {
        el.setAttribute(key, String(value));
      }
    }
    return el;
  }

  /**
   * Computes a smooth monotone cubic spline path and vertical sampler for normalized [0..1000 x 0..100] coordinates.
   */
  function traceCurve(data, rounded = true) {
    const values = data.map((point) => Math.max(0, Number(point.value) || 0));
    const peak = values.reduce((max, value) => Math.max(value, max), 0) || 1;
    const order = 10 ** Math.floor(Math.log10(peak));
    const top = Math.ceil(peak / order) * order;
    const last = values.length - 1;
    const y = values.map((value) => 100 - (value / top) * 100);

    const tangent = y.map((value, i) => {
      const left = value - y[i - 1];
      const right = y[i + 1] - value;
      if (i === 0) return right;
      if (i === last) return left;
      return left * right > 0 ? (2 * left * right) / (left + right) : 0;
    });

    const step = 1000 / Math.max(1, last);
    const d = y
      .map((value, i) => {
        if (i === 0) return `M0 ${value}`;
        if (!rounded) return `L${i * step} ${value}`;
        const c1x = (i - 2 / 3) * step;
        const c1y = y[i - 1] + tangent[i - 1] / 3;
        const c2x = (i - 1 / 3) * step;
        const c2y = value - tangent[i] / 3;
        return `C${c1x} ${c1y} ${c2x} ${c2y} ${i * step} ${value}`;
      })
      .join('');

    const sampleY = (fraction) => {
      if (last < 1) return y[0] ?? 100;
      const i = Math.min(Math.floor(fraction * last), last - 1);
      const u = fraction * last - i;
      if (!rounded) return y[i] + (y[i + 1] - y[i]) * u;
      return (
        y[i] +
        (y[i + 1] - y[i]) * u * u * (3 - 2 * u) +
        u * (1 - u) * ((1 - u) * tangent[i] - u * tangent[i + 1])
      );
    };

    return {
      d: last === 0 ? `M0 ${y[0]}H1000` : d,
      sampleY,
      top,
    };
  }

  function createHeaderIcon() {
    const svg = createSvgEl('svg', {
      width: 16,
      height: 16,
      viewBox: '0 0 16 16',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 1.6,
      'stroke-linecap': 'round',
      'aria-hidden': 'true',
    });
    svg.appendChild(createSvgEl('path', { d: 'M2 12V9m4 3V4m4 8V7m4 5V2' }));
    return svg;
  }

  function createDeltaArrowIcon(isDown, isFlat) {
    const svg = createSvgEl('svg', {
      width: 14,
      height: 14,
      viewBox: '0 0 16 16',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 1.65,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true',
    });
    if (isDown) {
      svg.style.transform = 'scaleY(-1)';
    }
    svg.appendChild(
      createSvgEl('path', {
        d: isFlat ? 'M2 8h12' : 'M1.5 11.5 6 7l3 3 5.5-6M10 4h4.5v4.5',
      })
    );
    return svg;
  }

  /**
   * Manages the rolling vertical-digit spring animation inside `.activity-ribbon__number`.
   */
  function createReadoutController(initialText, initialIndex, measureText) {
    const numberEl = document.createElement('span');
    numberEl.className = 'activity-ribbon__number';
    numberEl.setAttribute('data-measure', measureText);

    const digitsEl = document.createElement('span');
    digitsEl.className = 'activity-ribbon__digits';
    numberEl.appendChild(digitsEl);

    let target = { text: initialText, index: initialIndex };
    const wheel = {
      from: target,
      to: target,
      direction: 1,
      position: 0,
      velocity: 0,
    };

    let frame = 0;
    let lastTime = 0;
    let destroyed = false;
    let activeGlyphPairs = [];
    let renderedPairKey = '';

    const reducedQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

    function computeGlyphStyle(offset) {
      const blur = Math.min(1.05, Math.abs(wheel.velocity) * 0.072);
      const y = (offset - wheel.position) * wheel.direction;
      return {
        transform: `translateY(${y * 84}%) scaleY(${1 - y * y * 0.15})`,
        opacity: String(Math.min(1, (1 - Math.abs(y)) * 2.5)),
        filter: blur > 0.1 ? `blur(${blur.toFixed(2)}px)` : '',
      };
    }

    function applyFrameStyles() {
      const outStyle = computeGlyphStyle(0);
      const inStyle = computeGlyphStyle(1);
      for (const pair of activeGlyphPairs) {
        pair.digit.style.transform = outStyle.transform;
        pair.digit.style.opacity = outStyle.opacity;
        pair.digit.style.filter = outStyle.filter;
        pair.ghost.style.transform = inStyle.transform;
        pair.ghost.style.opacity = inStyle.opacity;
        pair.ghost.style.filter = inStyle.filter;
      }
    }

    function rebuildGlyphDom() {
      const pairKey = `${wheel.from.text}\u0000${wheel.to.text}`;
      if (pairKey === renderedPairKey) {
        applyFrameStyles();
        return;
      }

      renderedPairKey = pairKey;
      digitsEl.textContent = '';
      activeGlyphPairs = [];

      const before = Array.from(wheel.from.text);
      const after = Array.from(wheel.to.text);
      const aligned = before.length === after.length;
      const chars = aligned ? before : [wheel.from.text];

      for (let i = 0; i < chars.length; i += 1) {
        const char = chars[i];
        const next = aligned ? after[i] : wheel.to.text;
        const glyph = document.createElement('span');
        glyph.className = 'activity-ribbon__glyph';

        if (char === next) {
          glyph.textContent = char;
        } else {
          const digit = document.createElement('span');
          digit.className = 'activity-ribbon__digit';
          digit.textContent = char;

          const ghost = document.createElement('span');
          ghost.className = 'activity-ribbon__ghost';
          ghost.setAttribute('data-in', next);

          glyph.append(digit, ghost);
          activeGlyphPairs.push({ digit, ghost });
        }

        digitsEl.appendChild(glyph);
      }

      applyFrameStyles();
    }

    function settle() {
      if (frame && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(frame);
      }
      frame = 0;
      wheel.from = wheel.to = target;
      wheel.position = 0;
      wheel.velocity = 0;
      rebuildGlyphDom();
    }

    function tick(now) {
      if (destroyed) return;
      const goal = target;
      const reverse = (goal.index - wheel.from.index) * wheel.direction < 0;
      const dest =
        goal.text === wheel.from.text
          ? 0
          : goal.text === wheel.to.text
            ? 1
            : reverse
              ? -1
              : 2;

      const dt = Math.max(0, Math.min((now - lastTime) / 1000, 0.05));
      lastTime = now;
      const rate = dest === 2 || dest === -1 ? 18 : 27;
      const distance = wheel.position - dest;
      const slope = wheel.velocity + rate * distance;
      const decay = Math.exp(-rate * dt);

      wheel.position = dest + (distance + slope * dt) * decay;
      wheel.velocity = (wheel.velocity - rate * slope * dt) * decay;

      if (dest === 2 && wheel.position >= 1) {
        wheel.from = wheel.to;
        wheel.to = goal;
        wheel.position -= 1;
      } else if (dest === -1 && wheel.position <= 0) {
        wheel.to = wheel.from;
        wheel.from = goal;
        wheel.position += 1;
      }

      if (
        (dest === 0 && Math.abs(wheel.position) < 0.002) ||
        (dest === 1 && wheel.position > 0.998)
      ) {
        settle();
        return;
      }

      rebuildGlyphDom();
      frame = requestAnimationFrame(tick);
    }

    function setTarget(nextText, nextIndex) {
      target = { text: nextText, index: nextIndex };
      if (destroyed) return;

      if (reducedQuery && reducedQuery.matches) {
        settle();
        return;
      }

      if (typeof requestAnimationFrame !== 'function') {
        settle();
        return;
      }

      if (frame) {
        if (wheel.position < 0.03 && (target.index - wheel.from.index) * wheel.direction > 0) {
          wheel.to = target;
          rebuildGlyphDom();
        }
        return;
      }

      if (target.text === wheel.from.text) {
        wheel.from = target;
        return;
      }

      wheel.direction = target.index >= wheel.from.index ? 1 : -1;
      wheel.to = target;
      lastTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
      rebuildGlyphDom();
      frame = requestAnimationFrame(tick);
    }

    function onReducedChange() {
      if (reducedQuery && reducedQuery.matches) {
        settle();
      }
    }

    if (reducedQuery && typeof reducedQuery.addEventListener === 'function') {
      reducedQuery.addEventListener('change', onReducedChange);
    }

    rebuildGlyphDom();

    return {
      element: numberEl,
      setTarget,
      destroy() {
        destroyed = true;
        if (frame && typeof cancelAnimationFrame === 'function') {
          cancelAnimationFrame(frame);
        }
        frame = 0;
        if (reducedQuery && typeof reducedQuery.removeEventListener === 'function') {
          reducedQuery.removeEventListener('change', onReducedChange);
        }
      },
    };
  }

  function defaultComputeDelta(point, selectedIndex, data) {
    if (selectedIndex <= 0) return null;
    const prevValue = Number(data[selectedIndex - 1]?.value);
    const currValue = Number(point?.value);
    if (!(prevValue > 0) || !Number.isFinite(currValue)) {
      return null;
    }
    const pct = ((currValue - prevValue) / prevValue) * 100;
    const sign = pct > 0 ? '+' : '';
    return {
      value: pct,
      text: `${sign}${pct.toFixed(1)}%`,
      title: `${pct.toFixed(1)}% from the previous sample`,
    };
  }

  /**
   * Renders a matching empty/unavailable card when a chart has fewer than `minPoints` data points.
   */
  function renderEmptyCard(container, { label, color, message, className }) {
    const rootEl = document.createElement('div');
    rootEl.className = `activity-ribbon activity-ribbon--empty ${className}`.trim();
    rootEl.style.setProperty('--ac-ink', color);

    const headerEl = document.createElement('div');
    headerEl.className = 'activity-ribbon__header';

    const labelEl = document.createElement('span');
    labelEl.className = 'activity-ribbon__label';
    labelEl.append(createHeaderIcon(), document.createTextNode(label));

    headerEl.appendChild(labelEl);

    const bodyEl = document.createElement('div');
    bodyEl.className = 'activity-ribbon__empty-body';
    bodyEl.textContent = message;

    rootEl.append(headerEl, bodyEl);
    container.appendChild(rootEl);

    return {
      destroy() {
        if (typeof rootEl.remove === 'function') {
          rootEl.remove();
        } else if (rootEl.parentNode) {
          rootEl.parentNode.removeChild(rootEl);
        }
      },
      resize() {},
      setIndex() {},
      getSelectedIndex() {
        return -1;
      },
    };
  }

  /**
   * Creates an interactive ActivityRibbon chart inside `container` using only supplied real data.
   */
  function createActivityRibbon(container, options = {}) {
    if (!container) {
      return null;
    }

    // Clean up any previous ribbon mounted inside the same container before rebuilding.
    const previous = activeInstances.get(container);
    if (previous) {
      previous.destroy();
      activeInstances.delete(container);
    }
    container.textContent = '';

    const {
      data = [],
      label = 'Progress',
      unit = '',
      index,
      defaultIndex,
      onIndexChange,
      formatValue = defaultNumberFormat.format.bind(defaultNumberFormat),
      formatDelta = defaultComputeDelta,
      formatDetail = null,
      color = '#9280ff',
      width = 388,
      height = 115,
      strokeWidth = 2.25,
      rounded = true,
      showGrid = true,
      showDelta = true,
      showRange = true,
      minPoints = 2,
      emptyMessage = 'Not enough data yet',
      className = '',
    } = options;

    const safeData = Array.isArray(data) ? data : [];
    if (safeData.length < minPoints) {
      const emptyInstance = renderEmptyCard(container, {
        label,
        color,
        message: emptyMessage,
        className,
      });
      activeInstances.set(container, emptyInstance);
      return emptyInstance;
    }

    const n = safeData.length;
    let selected = clampIndex(index ?? defaultIndex ?? n - 1, n);
    let engaged = false;
    let destroyed = false;

    const graphic = traceCurve(safeData, rounded);
    const measure = safeData.reduce((widest, point) => {
      const next = String(formatValue(point.value));
      return next.length > widest.length ? next : widest;
    }, '');

    const gradientId = `activity-ribbon-grad-${++gradientCounter}`;
    let progressFraction = n > 1 ? selected / (n - 1) : 0.5;
    let scrubberFrame = 0;

    // Outer wrapper card
    const rootEl = document.createElement('div');
    rootEl.className = `activity-ribbon ${className}`.trim();
    rootEl.style.width = typeof width === 'number' ? `${width}px` : width;
    rootEl.style.setProperty('--ac-ink', color);
    rootEl.style.setProperty('--ac-x', `${progressFraction * 100}%`);
    rootEl.style.setProperty('--ac-y', `${graphic.sampleY(progressFraction)}%`);
    rootEl.setAttribute('data-engaged', 'false');

    // Header row: label + delta badge
    const headerEl = document.createElement('div');
    headerEl.className = 'activity-ribbon__header';

    const labelEl = document.createElement('span');
    labelEl.className = 'activity-ribbon__label';
    labelEl.append(createHeaderIcon(), document.createTextNode(label));

    const deltaEl = document.createElement('span');
    deltaEl.className = 'activity-ribbon__delta';
    deltaEl.hidden = true;

    headerEl.append(labelEl, deltaEl);

    // Big hero number line + optional unit + optional contest detail caption
    const lineEl = document.createElement('div');
    lineEl.className = formatDetail
      ? 'activity-ribbon__line'
      : 'activity-ribbon__line activity-ribbon__line--spaced';
    lineEl.setAttribute('aria-hidden', 'true');

    const initialValueText = String(formatValue(safeData[selected].value));
    const readout = createReadoutController(initialValueText, selected, measure);
    lineEl.appendChild(readout.element);

    if (unit) {
      const unitEl = document.createElement('span');
      unitEl.className = 'activity-ribbon__unit';
      unitEl.textContent = unit;
      lineEl.appendChild(unitEl);
    }

    let detailEl = null;
    if (formatDetail) {
      detailEl = document.createElement('p');
      detailEl.className = 'activity-ribbon__detail';
    }

    // Interactive plot + Y scale column
    const chartEl = document.createElement('div');
    chartEl.className = 'activity-ribbon__chart';

    const plotEl = document.createElement('div');
    plotEl.className = 'activity-ribbon__plot';
    plotEl.setAttribute('role', 'slider');
    plotEl.setAttribute('aria-label', label);
    plotEl.setAttribute('aria-valuemin', '0');
    plotEl.setAttribute('aria-valuemax', String(n - 1));
    plotEl.tabIndex = 0;
    plotEl.style.height = typeof height === 'number' ? `${height}px` : height;
    plotEl.setAttribute('data-engaged', 'false');

    const scaleValues = [graphic.top, graphic.top / 2, 0];
    if (showGrid) {
      scaleValues.forEach((_, idx) => {
        const guideEl = document.createElement('span');
        guideEl.className = 'activity-ribbon__guide';
        guideEl.setAttribute('aria-hidden', 'true');
        guideEl.style.top = `${idx * 50}%`;
        plotEl.appendChild(guideEl);
      });
    }

    // SVG curve & gradient fill
    const svgEl = createSvgEl('svg', {
      'aria-hidden': 'true',
      class: 'activity-ribbon__curve',
      viewBox: '0 0 1000 100',
      preserveAspectRatio: 'none',
      fill: 'none',
    });

    const defsEl = createSvgEl('defs');
    const gradEl = createSvgEl('linearGradient', {
      id: gradientId,
      x1: 0,
      x2: 0,
      y1: 0,
      y2: 100,
      gradientUnits: 'userSpaceOnUse',
    });
    gradEl.append(
      createSvgEl('stop', { 'stop-color': 'var(--ac-ink)', 'stop-opacity': '.4' }),
      createSvgEl('stop', { offset: 1, 'stop-color': 'var(--ac-ink)', 'stop-opacity': '.015' })
    );
    defsEl.appendChild(gradEl);

    const basePathEl = createSvgEl('path', {
      d: graphic.d,
      'vector-effect': 'non-scaling-stroke',
      stroke: 'currentColor',
      opacity: '.23',
      'stroke-width': strokeWidth,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    });

    const activeGroupEl = createSvgEl('g');
    activeGroupEl.style.clipPath = 'inset(-10% calc(100% - var(--ac-x)) -10% -1%)';

    const fillPathEl = createSvgEl('path', {
      d: `${graphic.d}L1000 100H0Z`,
      fill: `url(#${gradientId})`,
    });
    const activeStrokePathEl = createSvgEl('path', {
      d: graphic.d,
      'vector-effect': 'non-scaling-stroke',
      stroke: 'var(--ac-ink)',
      'stroke-width': strokeWidth,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    });
    activeGroupEl.append(fillPathEl, activeStrokePathEl);
    svgEl.append(defsEl, basePathEl, activeGroupEl);
    plotEl.appendChild(svgEl);

    const hairlineEl = document.createElement('div');
    hairlineEl.className = 'activity-ribbon__hairline';
    hairlineEl.setAttribute('aria-hidden', 'true');

    const pointEl = document.createElement('div');
    pointEl.className = 'activity-ribbon__point';
    pointEl.setAttribute('aria-hidden', 'true');

    plotEl.append(hairlineEl, pointEl);

    const tickElements = [];
    if (showRange) {
      const labelIndices = [...new Set([0, Math.floor(n / 2), n - 1])];
      for (const idx of labelIndices) {
        const at = n === 1 ? 0.5 : idx / (n - 1);
        const tickEl = document.createElement('span');
        tickEl.className = 'activity-ribbon__tick';
        tickEl.setAttribute('aria-hidden', 'true');
        tickEl.setAttribute('data-tick', String(at));
        tickEl.style.left = `${at * 100}%`;
        tickEl.style.transform = `translateX(-${at * 100}%)`;
        tickEl.style.opacity = '0';
        tickEl.textContent = safeData[idx].label;
        plotEl.appendChild(tickEl);
        tickElements.push(tickEl);
      }
    }

    const stampEl = document.createElement('span');
    stampEl.className = 'activity-ribbon__stamp';
    stampEl.setAttribute('data-stamp', '');
    stampEl.setAttribute('aria-hidden', 'true');
    plotEl.appendChild(stampEl);

    chartEl.appendChild(plotEl);

    if (showGrid) {
      const scaleEl = document.createElement('div');
      scaleEl.className = 'activity-ribbon__scale';
      scaleEl.setAttribute('aria-hidden', 'true');
      for (const value of scaleValues) {
        const labelSpan = document.createElement('span');
        labelSpan.textContent = compactNumberFormat.format(value);
        scaleEl.appendChild(labelSpan);
      }
      chartEl.appendChild(scaleEl);
    }

    if (detailEl) {
      rootEl.append(headerEl, lineEl, detailEl, chartEl);
    } else {
      rootEl.append(headerEl, lineEl, chartEl);
    }
    container.appendChild(rootEl);

    // Axis label collision avoidance (dims ticks near the floating date stamp).
    let layoutLabelsFn = () => {};
    function measureTickBoxes() {
      if (!showRange || destroyed) return;
      const plotWidth = plotEl.clientWidth;
      const half = stampEl.offsetWidth / 2;
      const boxes = tickElements.map((tick) => {
        const left = Number(tick.dataset.tick) * (plotWidth - tick.offsetWidth);
        return { tick, left, right: left + tick.offsetWidth };
      });
      layoutLabelsFn = (fraction) => {
        const x = Math.min(plotWidth - 28, Math.max(28, plotWidth * fraction));
        for (const { tick, left, right } of boxes) {
          const gap = Math.max(left - x, x - right) - half;
          tick.style.opacity = String(Math.max(0, Math.min(1, (gap - 4) / 12)));
        }
      };
      layoutLabelsFn(progressFraction);
    }

    const observer =
      showRange && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(measureTickBoxes)
        : null;
    if (observer) {
      observer.observe(plotEl);
      observer.observe(stampEl);
      for (const tick of tickElements) {
        observer.observe(tick);
      }
    }

    function applyIndicatorPosition(fraction) {
      const yPercent = graphic.sampleY(fraction);
      rootEl.style.setProperty('--ac-x', `${fraction * 100}%`);
      rootEl.style.setProperty('--ac-y', `${yPercent}%`);
      plotEl.style.setProperty('--ac-x', `${fraction * 100}%`);
      plotEl.style.setProperty('--ac-y', `${yPercent}%`);
    }

    function animateScrubberTo(targetFraction) {
      if (scrubberFrame && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(scrubberFrame);
        scrubberFrame = 0;
      }

      const from = progressFraction;
      const duration =
        isReducedMotion() || typeof requestAnimationFrame !== 'function'
          ? 0
          : Math.min(260, 80 + Math.abs(from - targetFraction) * 350);
      const start = typeof performance !== 'undefined' ? performance.now() : Date.now();

      function draw(now) {
        if (destroyed) return;
        const t = duration ? Math.max(0, Math.min(1, (now - start) / duration)) : 1;
        const f = targetFraction + (from - targetFraction) * (1 - t) ** 3;
        progressFraction = f;
        layoutLabelsFn(f);
        applyIndicatorPosition(f);
        if (t < 1 && from !== targetFraction) {
          scrubberFrame = requestAnimationFrame(draw);
        } else {
          scrubberFrame = 0;
        }
      }

      draw(start);
    }

    function updateSelectedUI({ animate = true } = {}) {
      const current = safeData[selected];
      const formattedValue = String(formatValue(current.value));
      const fraction = n > 1 ? selected / (n - 1) : 0.5;

      // Update slider accessibility values and axis stamp pill
      plotEl.setAttribute('aria-valuetext', `${current.label}, ${formattedValue} ${unit}`.trim());
      plotEl.setAttribute('aria-valuenow', String(selected));
      stampEl.textContent = current.label;

      // Update detail line (e.g. contest name & rating change) if provided
      if (detailEl && formatDetail) {
        detailEl.textContent = formatDetail(current, selected, safeData) || '';
      }

      // Update change badge in header
      const deltaInfo = showDelta ? formatDelta(current, selected, safeData) : null;
      if (deltaInfo && deltaInfo.text !== undefined && deltaInfo.text !== null) {
        deltaEl.hidden = false;
        deltaEl.setAttribute('data-up', String(deltaInfo.value >= 0));
        deltaEl.title = deltaInfo.title || '';
        deltaEl.textContent = '';
        deltaEl.append(
          createDeltaArrowIcon(deltaInfo.value < 0, deltaInfo.value === 0),
          document.createTextNode(String(deltaInfo.text))
        );
      } else {
        deltaEl.hidden = true;
      }

      if (animate) {
        readout.setTarget(formattedValue, selected);
        animateScrubberTo(fraction);
      } else {
        progressFraction = fraction;
        applyIndicatorPosition(fraction);
      }
      measureTickBoxes();
    }

    function setEngagedState(nextEngaged) {
      engaged = Boolean(nextEngaged);
      const attr = engaged ? 'true' : 'false';
      rootEl.setAttribute('data-engaged', attr);
      plotEl.setAttribute('data-engaged', attr);
    }

    function chooseIndex(nextIdx) {
      const clamped = clampIndex(nextIdx, n);
      if (clamped === selected) return;
      selected = clamped;
      updateSelectedUI({ animate: true });
      if (typeof onIndexChange === 'function') {
        onIndexChange(selected, safeData[selected]);
      }
    }

    function pointFromPointerEvent(e) {
      const bounds = plotEl.getBoundingClientRect();
      if (bounds.width > 0) {
        chooseIndex(((n - 1) * (e.clientX - bounds.left)) / bounds.width);
      }
    }

    function hasCapture(e) {
      return typeof plotEl.hasPointerCapture === 'function' && plotEl.hasPointerCapture(e.pointerId);
    }

    function onKeyDown(e) {
      const page = Math.max(1, Math.floor(n / 10));
      const keyMap = {
        ArrowLeft: selected - 1,
        ArrowDown: selected - 1,
        ArrowUp: selected + 1,
        ArrowRight: selected + 1,
        Home: 0,
        End: n - 1,
        PageUp: selected + page,
        PageDown: selected - page,
      };
      if (Object.prototype.hasOwnProperty.call(keyMap, e.key)) {
        e.preventDefault();
        chooseIndex(keyMap[e.key]);
      }
    }

    function onPointerEnter(e) {
      if (e.pointerType === 'mouse') {
        setEngagedState(true);
      }
    }

    function onPointerMove(e) {
      if (e.pointerType === 'mouse' || hasCapture(e)) {
        pointFromPointerEvent(e);
      }
    }

    function onPointerDown(e) {
      if (!e.isPrimary || e.button !== 0) return;
      if (typeof plotEl.setPointerCapture === 'function') {
        plotEl.setPointerCapture(e.pointerId);
      }
      if (typeof plotEl.focus === 'function') {
        plotEl.focus({ preventScroll: true });
      }
      setEngagedState(true);
      pointFromPointerEvent(e);
    }

    function onPointerLeave(e) {
      if (!hasCapture(e)) {
        setEngagedState(false);
      }
    }

    function onLostPointerCapture(e) {
      const matchesHover =
        typeof plotEl.matches === 'function' &&
        (() => {
          try {
            return plotEl.matches(':hover');
          } catch {
            return false;
          }
        })();
      if (e.pointerType !== 'mouse' || !matchesHover) {
        setEngagedState(false);
      }
    }

    function onFocus() {
      const isFocusVisible =
        typeof plotEl.matches === 'function' &&
        (() => {
          try {
            return plotEl.matches(':focus-visible');
          } catch {
            return false;
          }
        })();
      if (isFocusVisible) {
        setEngagedState(true);
      }
    }

    function onBlur() {
      setEngagedState(false);
    }

    plotEl.addEventListener('keydown', onKeyDown);
    plotEl.addEventListener('pointerenter', onPointerEnter);
    plotEl.addEventListener('pointermove', onPointerMove);
    plotEl.addEventListener('pointerdown', onPointerDown);
    plotEl.addEventListener('pointerleave', onPointerLeave);
    plotEl.addEventListener('lostpointercapture', onLostPointerCapture);
    plotEl.addEventListener('focus', onFocus);
    plotEl.addEventListener('blur', onBlur);

    updateSelectedUI({ animate: false });

    const instance = {
      resize() {
        if (!destroyed) {
          measureTickBoxes();
        }
      },
      setIndex(nextIdx) {
        if (!destroyed) {
          chooseIndex(nextIdx);
        }
      },
      getSelectedIndex() {
        return selected;
      },
      destroy() {
        if (destroyed) return;
        destroyed = true;
        if (scrubberFrame && typeof cancelAnimationFrame === 'function') {
          cancelAnimationFrame(scrubberFrame);
        }
        scrubberFrame = 0;
        readout.destroy();
        if (observer) {
          observer.disconnect();
        }
        layoutLabelsFn = () => {};
        plotEl.removeEventListener('keydown', onKeyDown);
        plotEl.removeEventListener('pointerenter', onPointerEnter);
        plotEl.removeEventListener('pointermove', onPointerMove);
        plotEl.removeEventListener('pointerdown', onPointerDown);
        plotEl.removeEventListener('pointerleave', onPointerLeave);
        plotEl.removeEventListener('lostpointercapture', onLostPointerCapture);
        plotEl.removeEventListener('focus', onFocus);
        plotEl.removeEventListener('blur', onBlur);
        if (typeof rootEl.remove === 'function') {
          rootEl.remove();
        } else if (rootEl.parentNode) {
          rootEl.parentNode.removeChild(rootEl);
        }
        if (activeInstances.get(container) === instance) {
          activeInstances.delete(container);
        }
      },
    };

    activeInstances.set(container, instance);
    return instance;
  }

  const api = {
    createActivityRibbon,
    traceCurve,
    compactNumberFormat,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.CPActivityRibbon = api;
    root.createActivityRibbon = createActivityRibbon;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
