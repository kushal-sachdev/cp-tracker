/**
 * public/card-deck.js
 *
 * Interactive 3D card navigation combining DepthCarousel (depth stack, tilt, fading, blur,
 * arrows, dots, drag/swipe, keyboard navigation) and BounceCards (hovered/focused card
 * straightens and comes to the front while neighboring cards slide to either side with
 * damped spring physics).
 *
 * Plain JavaScript (no React, no build step), no autoplay, never hijacks mouse wheel scroll,
 * jitter-free hover via resting-slot hit testing, and full prefers-reduced-motion support.
 */

(function (root) {
  const INTERACTIVE_SELECTOR = 'a, button, input, select, textarea, [data-deck-ignore]';

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  function wrapOffset(rawOffset, count) {
    if (count <= 1) return 0;
    let d = ((rawOffset % count) + count) % count;
    if (d > count / 2) d -= count;
    return d;
  }

  function isInteractiveTarget(target) {
    if (!target) return false;
    const el = target.nodeType === 3 ? target.parentNode : target;
    if (!el || typeof el.closest !== 'function') return false;
    return Boolean(el.closest(INTERACTIVE_SELECTOR));
  }

  function stepSpring(value, velocity, target, stiffness, damping, dt) {
    const nextVelocity = velocity + ((target - value) * stiffness - velocity * damping) * dt;
    return [value + nextVelocity * dt, nextVelocity];
  }

  /**
   * Computes resting 3D DepthCarousel transforms and depth visuals for card offset `d`.
   */
  function computeDepthTarget(d, cfg) {
    const az = Math.abs(d);
    const tx = cfg.curvedArc
      ? Math.sin(d * 0.56) * (cfg.arcRadius || 580)
      : d * cfg.spread || 0;
    const tz = cfg.curvedArc
      ? -(1 - Math.cos(d * 0.56)) * (cfg.arcDepth || 440) - (az === 0 ? 0 : 36)
      : az === 0
        ? 0
        : -cfg.depth * az;
    const ty = az * cfg.arcDrop || 0;
    const ry = cfg.curvedArc
      ? clamp(-d * (cfg.tilt || 35), -52, 52)
      : cfg.tilt * clamp(d, -1.25, 1.25) || 0;

    let opacity = 1;
    if (az > cfg.visibleCards) {
      opacity = Math.max(0, 1 - (az - cfg.visibleCards) * 1.5);
    }

    const brightness = Math.max(0.76, 1 - az * cfg.falloff);
    const blur =
      cfg.blur > 0
        ? cfg.curvedArc
          ? az > 1.15
            ? Math.min(cfg.blur, ((az - 1.15) / Math.max(1, cfg.visibleCards)) * cfg.blur)
            : 0
          : Math.min(cfg.blur, (az / Math.max(1, cfg.visibleCards)) * cfg.blur)
        : 0;
    const tint = clamp(az * cfg.falloff * 0.55, 0, 0.18);

    return {
      tx,
      ty,
      tz,
      ry,
      scale: 1,
      opacity,
      brightness,
      blur,
      tint,
      shown: opacity > 0.05 && az <= cfg.visibleCards + 0.65,
    };
  }

  /**
   * Creates an interactive CardDeck controller on an existing `.card-deck` DOM element
   * containing `.card-deck__card` children, optional arrow buttons, and dot tab container.
   */
  function createCardDeck(rootEl, options = {}) {
    if (!rootEl) return null;

    const {
      initialIndex = 0,
      cardWidth = 308,
      cardHeight = 346,
      responsiveSize = false,
      curvedArc = false,
      arcRadius = 580,
      arcDepth = 440,
      depth = 175,
      spread = 165,
      tilt = 35,
      perspective = 1400,
      visibleCards = 2.4,
      falloff = 0.11,
      blur = 0.9,
      pushDistance = 68,
      hoverScale = 1.04,
      maxMouseTilt = 12,
      duration = 900,
      arcDrop = 8,
      loop = true,
      onActiveChange,
      onOpenCard,
      cardLabels = [],
    } = options;

    const stageEl = rootEl.querySelector('.card-deck__stage') || rootEl;
    const cardEls = Array.from(rootEl.querySelectorAll('[data-deck-card]'));
    const count = cardEls.length;
    if (count === 0) return null;

    const prevBtn = rootEl.querySelector('.card-deck__arrow--prev');
    const nextBtn = rootEl.querySelector('.card-deck__arrow--next');
    const dotsContainer = rootEl.querySelector('.card-deck__dots');

    rootEl.style.setProperty('--deck-perspective', `${perspective}px`);
    rootEl.style.setProperty('--deck-card-width', `${cardWidth}px`);
    rootEl.style.setProperty('--deck-card-height', `${cardHeight}px`);

    const reducedQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

    function isReducedMotion() {
      return Boolean(reducedQuery && reducedQuery.matches);
    }

    let activeIndex = loop
      ? ((initialIndex % count) + count) % count
      : clamp(initialIndex, 0, count - 1);
    let pos = activeIndex;
    let hoveredIndex = -1;
    let focusedIndex = -1;
    let effectiveCardWidth = cardWidth;
    let effectiveCardHeight = cardHeight;
    let deckScale = 1;
    let effectiveSpread = spread;
    let effectiveArcRadius = arcRadius;
    let effectivePush = pushDistance;
    let mouseTiltX = 0;
    let mouseTiltY = 0;
    let pointerOverFront = false;
    let suspended = false;
    let destroyed = false;
    let lastInputWasKeyboard = false;
    let suppressClickUntil = 0;

    let carouselTween = null;
    let glideVel = 0;
    let springRaf = 0;
    let lastFrameTime = 0;
    let dragState = null;

    // Track per-card tint overlays and dynamic spring states.
    const tintEls = cardEls.map((cardEl) => cardEl.querySelector('.card-deck__tint'));
    const bodies = cardEls.map((_, i) => {
      const d = wrapOffset(i - pos, count);
      const base = computeDepthTarget(d, {
        depth,
        spread: effectiveSpread,
        tilt,
        visibleCards,
        falloff,
        blur,
        arcDrop,
      });
      return {
        tx: base.tx,
        ty: base.ty,
        tz: base.tz,
        ry: base.ry,
        scale: base.scale,
        brightness: base.brightness,
        blur: base.blur,
        tint: base.tint,
        rx: 0,
        vrx: 0,
        tiltRy: 0,
        vtiltRy: 0,
        vtx: 0,
        vty: 0,
        vtz: 0,
        vry: 0,
        vscale: 0,
        vbrightness: 0,
        vblur: 0,
        vtint: 0,
      };
    });

    // Build accessible dot buttons if the container exists and has no pre-built dots.
    const dotEls = [];
    if (dotsContainer && count > 1) {
      dotsContainer.textContent = '';
      for (let i = 0; i < count; i += 1) {
        const label = cardLabels[i] || `Card ${i + 1}`;
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'card-deck__dot';
        dot.setAttribute('role', 'tab');
        dot.setAttribute('aria-label', `Show ${label}`);
        dot.setAttribute('aria-selected', i === activeIndex ? 'true' : 'false');
        dot.addEventListener('click', (event) => {
          event.stopPropagation();
          setFocus(i, true);
        });
        dotsContainer.appendChild(dot);
        dotEls.push(dot);
      }
    }

    function updateResponsiveMetrics(width) {
      if (!(width > 0)) return;
      if (responsiveSize) {
        const vh =
          typeof window !== 'undefined' && window.innerHeight ? window.innerHeight : 760;
        if (width <= 640) {
          effectiveCardWidth = clamp(Math.round(width * 0.85), 250, 360);
          effectiveCardHeight = clamp(Math.round(vh * 0.64), 340, 480);
          deckScale = 1;
        } else {
          effectiveCardHeight = clamp(Math.round(vh * 0.7), 410, 620);
          effectiveCardWidth = clamp(Math.round(effectiveCardHeight * 0.78), 320, 480);
          deckScale = clamp(width / (effectiveCardWidth * 1.45), 0.85, 1);
        }
        rootEl.style.setProperty('--deck-card-width', `${effectiveCardWidth}px`);
        rootEl.style.setProperty('--deck-card-height', `${effectiveCardHeight}px`);
      } else {
        // Keep card text crisp & legible on small screens while peeking adjacent cards.
        deckScale = clamp(width / 338, 0.82, 1);
      }
      const maxWingSpace = Math.max(48, (width - effectiveCardWidth * deckScale * 0.44) / 2);
      effectiveSpread = Math.min(spread, maxWingSpace);
      effectiveArcRadius = Math.min(arcRadius, Math.max(290, width * 0.46));
      effectivePush = Math.min(pushDistance, Math.max(24, effectiveSpread * 0.42));
    }

    function getEngagedIndex() {
      if (dragState && dragState.moved) return -1;
      if (hoveredIndex >= 0) return hoveredIndex;
      if (focusedIndex >= 0) return focusedIndex;
      return -1;
    }

    function getSignedOffset(i, referencePos) {
      return loop ? wrapOffset(i - referencePos, count) : i - referencePos;
    }

    function syncAriaAndDots() {
      for (let i = 0; i < count; i += 1) {
        const isFront = i === activeIndex;
        cardEls[i].classList.toggle('is-front', isFront);
        cardEls[i].setAttribute('aria-current', isFront ? 'true' : 'false');
      }
      for (let i = 0; i < dotEls.length; i += 1) {
        const isActive = i === activeIndex;
        dotEls[i].classList.toggle('is-active', isActive);
        dotEls[i].setAttribute('aria-selected', isActive ? 'true' : 'false');
      }
    }

    function applyBodyToDom(i, body, depthOpacity, shown, zIndex, engaged) {
      if (suspended) return;
      const cardEl = cardEls[i];
      const rx = body.rx || 0;
      const totalRy = body.ry + (body.tiltRy || 0);
      cardEl.style.transform = `translate(-50%, -50%) scale(${(deckScale * Math.max(0.2, body.scale)).toFixed(4)}) translate3d(${body.tx.toFixed(2)}px, ${body.ty.toFixed(2)}px, ${body.tz.toFixed(2)}px) rotateX(${rx.toFixed(3)}deg) rotateY(${totalRy.toFixed(3)}deg)`;
      cardEl.style.opacity = depthOpacity.toFixed(3);
      cardEl.style.filter = `brightness(${body.brightness.toFixed(3)}) blur(${Math.max(0, body.blur).toFixed(2)}px)`;
      cardEl.style.zIndex = String(zIndex);
      cardEl.style.pointerEvents = shown && depthOpacity > 0.05 ? 'auto' : 'none';
      cardEl.setAttribute('data-engaged', engaged ? 'true' : 'false');

      if (tintEls[i]) {
        tintEls[i].style.opacity = clamp(body.tint, 0, 0.7).toFixed(3);
      }
    }

    function getCardTargets(engaged) {
      const cfg = {
        curvedArc,
        arcRadius: effectiveArcRadius,
        arcDepth,
        depth,
        spread: effectiveSpread,
        tilt,
        visibleCards,
        falloff,
        blur,
        arcDrop,
      };
      const engagedOffset = engaged >= 0 ? getSignedOffset(engaged, pos) : 0;

      return cardEls.map((_, i) => {
        const d = getSignedOffset(i, pos);
        const base = computeDepthTarget(d, cfg);

        let targetX = base.tx;
        let targetY = base.ty;
        let targetZ = base.tz;
        let targetRy = base.ry;
        let targetRx = 0;
        let targetTiltRy = 0;
        let targetScale = base.scale;
        let targetBrightness = base.brightness;
        let targetBlur = base.blur;
        let targetTint = base.tint;
        let zIndex = Math.round(2000 - Math.abs(d) * 20);

        if (engaged >= 0) {
          if (i === engaged) {
            const isFrontResting = Math.abs(d) < 0.15;
            targetY = 0;
            targetZ = isFrontResting ? 18 : 38;
            targetRy = 0;
            if (isFrontResting && pointerOverFront && !isReducedMotion()) {
              targetRx = mouseTiltX;
              targetTiltRy = mouseTiltY;
            }
            targetScale = isFrontResting ? 1.02 : hoverScale;
            targetBrightness = 1;
            targetBlur = 0;
            targetTint = 0;
            zIndex = 2300;
          } else {
            const side = Math.sign(d - engagedOffset);
            targetX = base.tx + side * effectivePush;
          }
        }

        return {
          ...base,
          targetX,
          targetY,
          targetZ,
          targetRy,
          targetRx,
          targetTiltRy,
          targetScale,
          targetBrightness,
          targetBlur,
          targetTint,
          zIndex,
        };
      });
    }

    function snapAllToTargets() {
      const engaged = getEngagedIndex();
      const targets = getCardTargets(engaged);
      for (let i = 0; i < count; i += 1) {
        const b = bodies[i];
        const t = targets[i];
        b.tx = t.targetX;
        b.ty = t.targetY;
        b.tz = t.targetZ;
        b.ry = t.targetRy;
        b.rx = t.targetRx || 0;
        b.tiltRy = t.targetTiltRy || 0;
        b.scale = t.targetScale;
        b.brightness = t.targetBrightness;
        b.blur = t.targetBlur;
        b.tint = t.targetTint;
        b.vtx = b.vty = b.vtz = b.vry = b.vrx = b.vtiltRy = b.vscale = b.vbrightness = b.vblur = b.vtint = 0;
        applyBodyToDom(i, b, t.opacity, t.shown, t.zIndex, i === engaged);
      }
      if (typeof window !== 'undefined' && window.__slabDeck3D) {
        const activeBody = bodies[activeIndex];
        window.__slabDeck3D.setDeckPose(
          activeIndex,
          pos,
          hoveredIndex,
          activeBody ? activeBody.rx : 0,
          activeBody ? activeBody.tiltRy : 0
        );
      }
    }

    function tickAnimation(now) {
      springRaf = 0;
      if (destroyed) return;

      const dt = Math.min(1 / 30, Math.max(1 / 240, (now - lastFrameTime) / 1000));
      lastFrameTime = now;

      let carouselRunning = false;
      if (carouselTween) {
        const elapsed = now - carouselTween.startTime;
        const progress =
          carouselTween.durationMs > 0 ? clamp(elapsed / carouselTween.durationMs, 0, 1) : 1;
        const c1 = 1.05;
        const c3 = c1 + 1;
        const eased = progress >= 1 ? 1 : 1 + c3 * (progress - 1) ** 3 + c1 * (progress - 1) ** 2; // subtle overshoot
        pos = carouselTween.from + (carouselTween.to - carouselTween.from) * eased;
        if (progress >= 1) {
          pos = loop ? ((carouselTween.to % count) + count) % count : carouselTween.to;
          carouselTween = null;
        } else {
          carouselRunning = true;
        }
      } else if (Math.abs(glideVel) > 0.01) {
        pos += glideVel * dt;
        glideVel *= Math.exp(-4.2 * dt);
        const nearest = loop ? ((Math.round(pos) % count) + count) % count : clamp(Math.round(pos), 0, count - 1);
        if (nearest !== activeIndex) {
          activeIndex = nearest;
          syncAriaAndDots();
          if (typeof onActiveChange === 'function') {
            onActiveChange(activeIndex, cardEls[activeIndex]);
          }
        }
        if (Math.abs(glideVel) < 0.45) {
          glideVel = 0;
          setFocus(Math.round(pos), true);
        } else {
          carouselRunning = true;
        }
      }

      if (isReducedMotion()) {
        snapAllToTargets();
        if (carouselRunning && typeof requestAnimationFrame === 'function') {
          springRaf = requestAnimationFrame(tickAnimation);
        }
        return;
      }

      const engaged = getEngagedIndex();
      const targets = getCardTargets(engaged);
      const isDragging = Boolean(dragState && dragState.moved);

      // Slightly underdamped spring for BounceCards rebound; tighter direct tracking during active drag.
      const stiffness = isDragging ? 380 : 230;
      const damping = isDragging ? 2 * Math.sqrt(stiffness) : 2 * 0.68 * Math.sqrt(stiffness);
      const substeps = Math.ceil(dt / (1 / 240));
      const h = dt / substeps;
      let motionEnergy = 0;

      for (let i = 0; i < count; i += 1) {
        const b = bodies[i];
        const t = targets[i];

        for (let stepIdx = 0; stepIdx < substeps; stepIdx += 1) {
          [b.tx, b.vtx] = stepSpring(b.tx, b.vtx, t.targetX, stiffness, damping, h);
          [b.ty, b.vty] = stepSpring(b.ty, b.vty, t.targetY, stiffness, damping, h);
          [b.tz, b.vtz] = stepSpring(b.tz, b.vtz, t.targetZ, stiffness, damping, h);
          [b.ry, b.vry] = stepSpring(b.ry, b.vry, t.targetRy, stiffness, damping, h);
          [b.rx, b.vrx] = stepSpring(b.rx, b.vrx, t.targetRx || 0, stiffness, damping, h);
          [b.tiltRy, b.vtiltRy] = stepSpring(
            b.tiltRy,
            b.vtiltRy,
            t.targetTiltRy || 0,
            stiffness,
            damping,
            h
          );
          [b.scale, b.vscale] = stepSpring(b.scale, b.vscale, t.targetScale, stiffness, damping, h);
          [b.brightness, b.vbrightness] = stepSpring(
            b.brightness,
            b.vbrightness,
            t.targetBrightness,
            stiffness,
            damping,
            h
          );
          [b.blur, b.vblur] = stepSpring(b.blur, b.vblur, t.targetBlur, stiffness, damping, h);
          [b.tint, b.vtint] = stepSpring(b.tint, b.vtint, t.targetTint, stiffness, damping, h);
        }

        motionEnergy +=
          Math.abs(b.vtx) +
          Math.abs(b.vty) +
          Math.abs(b.vtz) +
          Math.abs(b.vry) +
          Math.abs(b.vrx) +
          Math.abs(b.vtiltRy) +
          Math.abs(b.vscale) * 100 +
          Math.abs(t.targetX - b.tx) +
          Math.abs(t.targetY - b.ty) +
          Math.abs(t.targetZ - b.tz) +
          Math.abs(t.targetRy - b.ry) +
          Math.abs((t.targetRx || 0) - b.rx) +
          Math.abs((t.targetTiltRy || 0) - b.tiltRy) +
          Math.abs(t.targetScale - b.scale) * 100;

        applyBodyToDom(i, b, t.opacity, t.shown, t.zIndex, i === engaged);
      }

      if (typeof window !== 'undefined' && window.__slabDeck3D) {
        const activeBody = bodies[activeIndex];
        window.__slabDeck3D.setDeckPose(
          activeIndex,
          pos,
          hoveredIndex,
          activeBody ? activeBody.rx : 0,
          activeBody ? activeBody.tiltRy : 0
        );
      }

      if (
        (carouselRunning || motionEnergy > 0.04) &&
        typeof requestAnimationFrame === 'function'
      ) {
        springRaf = requestAnimationFrame(tickAnimation);
      }
    }

    function wakeLoop() {
      if (destroyed) return;
      if (isReducedMotion() || typeof requestAnimationFrame !== 'function') {
        snapAllToTargets();
        return;
      }
      if (!springRaf) {
        lastFrameTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
        springRaf = requestAnimationFrame(tickAnimation);
      }
    }

    function setFocus(rawIndex, animate = true) {
      const nextIndex = loop
        ? ((rawIndex % count) + count) % count
        : clamp(rawIndex, 0, count - 1);

      const delta = loop ? wrapOffset(nextIndex - pos, count) : nextIndex - pos;
      const shouldAnimate = animate && !isReducedMotion() && typeof requestAnimationFrame === 'function';

      if (shouldAnimate) {
        glideVel = 0;
        carouselTween = {
          from: pos,
          to: pos + delta,
          startTime: typeof performance !== 'undefined' ? performance.now() : Date.now(),
          durationMs: duration,
        };
      } else {
        carouselTween = null;
        pos = nextIndex;
      }

      const changed = nextIndex !== activeIndex;
      if (changed) {
        hoveredIndex = -1;
      }
      activeIndex = nextIndex;
      syncAriaAndDots();

      if (shouldAnimate) {
        wakeLoop();
      } else {
        snapAllToTargets();
      }

      if (changed && typeof onActiveChange === 'function') {
        onActiveChange(activeIndex, cardEls[activeIndex]);
      }
    }

    function navigateBy(step) {
      setFocus(activeIndex + step, true);
    }

    /**
     * Picks the hovered card strictly from resting slots + hysteresis so moving cards never jitter.
     */
    function pickHoverCard(clientX, clientY) {
      if (carouselTween || (dragState && dragState.moved)) {
        return hoveredIndex;
      }

      const rect = stageEl.getBoundingClientRect();
      if (!rect || !(rect.width > 0)) return -1;

      const px = clientX - rect.left - rect.width / 2;
      const py = clientY - rect.top - rect.height / 2;
      const halfW = (cardWidth * deckScale) / 2;
      const halfH = (cardHeight * deckScale) / 2;

      // Vertical guard relative to slightly lifted stage center (top: 46%)
      const stageCenterOffsetY = rect.height * 0.46 - rect.height / 2;
      if (Math.abs(py - stageCenterOffsetY) > halfH + 18) {
        return -1;
      }

      // If a card is currently hovered and cursor stays inside its grown/straightened box, hold it!
      if (hoveredIndex >= 0) {
        const currentRestX = getSignedOffset(hoveredIndex, activeIndex) * effectiveSpread;
        const grownHalfW = halfW * hoverScale;
        if (Math.abs(px - currentRestX) <= grownHalfW + 4) {
          return hoveredIndex;
        }
      }

      // Front-to-back check against static resting slots (zero feedback from animated transforms).
      let best = -1;
      let bestZOrder = Infinity;
      let bestCenterDist = Infinity;

      for (let i = 0; i < count; i += 1) {
        const d = getSignedOffset(i, activeIndex);
        const az = Math.abs(d);
        if (az > visibleCards + 0.5) continue;

        const restX = d * effectiveSpread;
        const dist = Math.abs(px - restX);
        if (dist <= halfW + 6) {
          // Prefer shallower depth (front card owns center), tie-break by closest center.
          if (az < bestZOrder - 0.01 || (Math.abs(az - bestZOrder) < 0.01 && dist < bestCenterDist)) {
            best = i;
            bestZOrder = az;
            bestCenterDist = dist;
          }
        }
      }

      return best;
    }

    function activateCard(cardIndex) {
      if (cardIndex < 0 || cardIndex >= count) return;
      // Add subtle tactile bounce dip on click (from BounceCards).
      if (!isReducedMotion() && bodies[cardIndex]) {
        bodies[cardIndex].vscale -= 1.8;
        wakeLoop();
      }
      if (cardIndex !== activeIndex) {
        setFocus(cardIndex, true);
      } else if (typeof onOpenCard === 'function') {
        onOpenCard(cardIndex, cardEls[cardIndex]);
      }
    }

    function onStagePointerDown(event) {
      if (!event.isPrimary || event.button !== 0 || count < 2) return;
      lastInputWasKeyboard = false;
      focusedIndex = -1;

      if (isInteractiveTarget(event.target)) {
        return;
      }

      const cardNode =
        event.target && typeof event.target.closest === 'function'
          ? event.target.closest('[data-deck-card]')
          : null;
      const targetIdx = cardNode ? cardEls.indexOf(cardNode) : -1;

      dragState = {
        id: event.pointerId,
        pointerType: event.pointerType || 'mouse',
        x: event.clientX,
        y: event.clientY,
        startPos: pos,
        lastX: event.clientX,
        lastT: typeof performance !== 'undefined' ? performance.now() : Date.now(),
        v: 0,
        moved: false,
        targetCardIndex: targetIdx,
      };
    }

    function onStagePointerMove(event) {
      if (dragState && event.pointerId === dragState.id) {
        const dx = event.clientX - dragState.x;
        const dy = event.clientY - dragState.y;

        if (!dragState.moved) {
          // Cancel horizontal swipe immediately if user intends vertical page scrolling.
          if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
            dragState = null;
            return;
          }
          if (Math.abs(dx) > 6) {
            dragState.moved = true;
            hoveredIndex = -1;
            carouselTween = null;
            rootEl.classList.add('is-dragging');
            if (typeof stageEl.setPointerCapture === 'function') {
              try {
                stageEl.setPointerCapture(dragState.id);
              } catch {
                // Ignore if synthetic pointer cannot be captured.
              }
            }
          }
        }

        if (dragState && dragState.moved) {
          const stepPx = Math.max(cardWidth * 0.55 * deckScale, 60);
          const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
          const dt = Math.max(now - dragState.lastT, 1);
          dragState.v = (event.clientX - dragState.lastX) / dt;
          dragState.lastX = event.clientX;
          dragState.lastT = now;
          pos = dragState.startPos - dx / stepPx;
          wakeLoop();
        }
        return;
      }

      if (event.pointerType === 'mouse' || !event.pointerType) {
        const nextHover = pickHoverCard(event.clientX, event.clientY);
        let needsWake = false;
        if (nextHover !== hoveredIndex) {
          hoveredIndex = nextHover;
          needsWake = true;
        }
        const activeCard = cardEls[activeIndex];
        const isDesktop = typeof window === 'undefined' || (window.innerWidth || 1280) > 640;
        if (
          nextHover === activeIndex &&
          activeCard &&
          typeof activeCard.getBoundingClientRect === 'function' &&
          isDesktop &&
          !isReducedMotion()
        ) {
          const rect = activeCard.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            const nx = clamp(((event.clientX - rect.left) / rect.width - 0.5) * 2, -1, 1);
            const ny = clamp(((event.clientY - rect.top) / rect.height - 0.5) * 2, -1, 1);
            mouseTiltY = nx * maxMouseTilt;
            mouseTiltX = -ny * maxMouseTilt;
            pointerOverFront = true;
            activeCard.style.setProperty('--glare-x', `${((nx * 0.5 + 0.5) * 100).toFixed(1)}%`);
            activeCard.style.setProperty('--glare-y', `${((ny * 0.5 + 0.5) * 100).toFixed(1)}%`);
            activeCard.style.setProperty('--glare-opacity', '1');
            needsWake = true;
          }
        } else if (pointerOverFront) {
          pointerOverFront = false;
          mouseTiltX = 0;
          mouseTiltY = 0;
          if (activeCard) activeCard.style.setProperty('--glare-opacity', '0');
          needsWake = true;
        }
        if (needsWake) wakeLoop();
      }
    }

    function onStagePointerUpOrCancel(event) {
      if (!dragState || event.pointerId !== dragState.id) return;
      const finished = dragState;
      dragState = null;
      rootEl.classList.remove('is-dragging');

      if (finished.moved) {
        const stepPx = Math.max(cardWidth * 0.55 * deckScale, 60);
        const releaseVel = clamp((-finished.v * 1000) / stepPx, -12, 12);
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        suppressClickUntil = now + 180;
        if (Math.abs(releaseVel) >= 1.1 && !isReducedMotion()) {
          carouselTween = null;
          glideVel = releaseVel;
          wakeLoop();
        } else {
          setFocus(Math.round(pos), true);
        }
      }
    }

    function onStagePointerLeave() {
      if (dragState && dragState.moved) return;
      let needsWake = false;
      if (hoveredIndex !== -1) {
        hoveredIndex = -1;
        needsWake = true;
      }
      if (pointerOverFront) {
        pointerOverFront = false;
        mouseTiltX = 0;
        mouseTiltY = 0;
        const activeCard = cardEls[activeIndex];
        if (activeCard) activeCard.style.setProperty('--glare-opacity', '0');
        needsWake = true;
      }
      if (needsWake) wakeLoop();
    }

    function onStageClick(event) {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (now < suppressClickUntil) {
        return;
      }
      if (isInteractiveTarget(event.target)) {
        return;
      }
      const cardNode =
        event.target && typeof event.target.closest === 'function'
          ? event.target.closest('[data-deck-card]')
          : null;
      if (!cardNode) return;
      const idx = cardEls.indexOf(cardNode);
      if (idx >= 0) {
        activateCard(idx);
      }
    }

    function onRootKeyDown(event) {
      lastInputWasKeyboard = true;
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        navigateBy(-1);
        if (focusedIndex >= 0 && typeof cardEls[activeIndex].focus === 'function') {
          cardEls[activeIndex].focus({ preventScroll: true });
        }
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        navigateBy(1);
        if (focusedIndex >= 0 && typeof cardEls[activeIndex].focus === 'function') {
          cardEls[activeIndex].focus({ preventScroll: true });
        }
      } else if (event.key === 'Enter' || event.key === ' ') {
        if (isInteractiveTarget(event.target)) return;
        const cardNode =
          event.target && typeof event.target.closest === 'function'
            ? event.target.closest('[data-deck-card]')
            : null;
        if (cardNode) {
          event.preventDefault();
          const idx = cardEls.indexOf(cardNode);
          if (idx >= 0) {
            activateCard(idx);
          }
        }
      }
    }

    function onDocKeyDown(event) {
      if (event.key === 'Tab' || event.key.startsWith('Arrow') || event.key === 'Enter' || event.key === ' ') {
        lastInputWasKeyboard = true;
      }
    }

    function onDocPointerDown() {
      lastInputWasKeyboard = false;
    }

    function onFocusIn(event) {
      const cardNode =
        event.target && typeof event.target.closest === 'function'
          ? event.target.closest('[data-deck-card]')
          : null;
      if (!cardNode) return;
      const targetEl = event.target;
      const focusVisible =
        lastInputWasKeyboard ||
        (typeof targetEl.matches === 'function' &&
          (() => {
            try {
              return targetEl.matches(':focus-visible');
            } catch {
              return false;
            }
          })()) ||
        (typeof cardNode.matches === 'function' &&
          (() => {
            try {
              return cardNode.matches(':focus-visible');
            } catch {
              return false;
            }
          })());
      if (!focusVisible) return;
      const idx = cardEls.indexOf(cardNode);
      if (idx >= 0 && focusedIndex !== idx) {
        focusedIndex = idx;
        wakeLoop();
      }
    }

    function onFocusOut(event) {
      if (event.relatedTarget && rootEl.contains(event.relatedTarget)) {
        const nextCard =
          typeof event.relatedTarget.closest === 'function'
            ? event.relatedTarget.closest('[data-deck-card]')
            : null;
        if (!nextCard && focusedIndex !== -1) {
          focusedIndex = -1;
          wakeLoop();
        }
        return;
      }
      if (focusedIndex !== -1) {
        focusedIndex = -1;
        wakeLoop();
      }
    }

    function onPrevClick(event) {
      event.stopPropagation();
      navigateBy(-1);
    }

    function onNextClick(event) {
      event.stopPropagation();
      navigateBy(1);
    }

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver((entries) => {
            const width = entries[0]?.contentRect?.width;
            updateResponsiveMetrics(width);
            snapAllToTargets();
          })
        : null;
    if (ro) {
      ro.observe(rootEl);
    } else if (rootEl.clientWidth) {
      updateResponsiveMetrics(rootEl.clientWidth);
    }

    function onReducedChange() {
      if (isReducedMotion()) {
        carouselTween = null;
        snapAllToTargets();
      }
    }
    if (reducedQuery && typeof reducedQuery.addEventListener === 'function') {
      reducedQuery.addEventListener('change', onReducedChange);
    }

    let wheelSnapTimer = 0;
    let lastWheelTime = 0;
    let wheelVel = 0;

    function onRootWheel(event) {
      if (suspended || count < 2) return;
      const absX = Math.abs(event.deltaX);
      const absY = Math.abs(event.deltaY);
      const raw = absX >= absY ? event.deltaX : event.deltaY;
      if (Math.abs(raw) < 0.5) return;

      event.preventDefault();
      carouselTween = null;
      glideVel = 0;

      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const dtSec = lastWheelTime ? Math.max((now - lastWheelTime) / 1000, 0.008) : 0.016;
      lastWheelTime = now;

      const delta = event.deltaMode === 1 ? raw * 24 : raw;
      const stepDelta = delta / (cardWidth * 0.72);
      pos += stepDelta;
      wheelVel = clamp(stepDelta / dtSec, -14, 14);

      const nearest = loop ? ((Math.round(pos) % count) + count) % count : clamp(Math.round(pos), 0, count - 1);
      if (nearest !== activeIndex) {
        activeIndex = nearest;
        syncAriaAndDots();
        if (typeof onActiveChange === 'function') {
          onActiveChange(activeIndex, cardEls[activeIndex]);
        }
      }
      wakeLoop();

      if (wheelSnapTimer) clearTimeout(wheelSnapTimer);
      if (typeof setTimeout === 'function') {
        wheelSnapTimer = setTimeout(() => {
          wheelSnapTimer = 0;
          lastWheelTime = 0;
          if (Math.abs(wheelVel) >= 1.1 && !isReducedMotion()) {
            glideVel = wheelVel * 0.55;
            wheelVel = 0;
            wakeLoop();
          } else {
            wheelVel = 0;
            setFocus(Math.round(pos), true);
          }
        }, 90);
      }
    }

    // Attach listeners cleanly (horizontal trackpad swipe only; vertical wheel untouched).
    stageEl.addEventListener('pointerdown', onStagePointerDown);
    stageEl.addEventListener('pointermove', onStagePointerMove);
    stageEl.addEventListener('pointerup', onStagePointerUpOrCancel);
    stageEl.addEventListener('pointercancel', onStagePointerUpOrCancel);
    stageEl.addEventListener('pointerleave', onStagePointerLeave);
    stageEl.addEventListener('click', onStageClick);
    rootEl.addEventListener('wheel', onRootWheel, { passive: false });
    rootEl.addEventListener('keydown', onRootKeyDown);
    rootEl.addEventListener('focusin', onFocusIn);
    rootEl.addEventListener('focusout', onFocusOut);
    if (prevBtn) prevBtn.addEventListener('click', onPrevClick);
    if (nextBtn) nextBtn.addEventListener('click', onNextClick);
    if (typeof document !== 'undefined') {
      document.addEventListener('keydown', onDocKeyDown, true);
      document.addEventListener('pointerdown', onDocPointerDown, true);
    }

    syncAriaAndDots();
    snapAllToTargets();

    return {
      getActiveIndex() {
        return activeIndex;
      },
      getActiveCardElement() {
        return cardEls[activeIndex] || null;
      },
      getCardElements() {
        return cardEls.slice();
      },
      getControlsElements() {
        return [prevBtn, nextBtn, dotsContainer].filter(Boolean);
      },
      setSuspended(nextSuspended) {
        suspended = Boolean(nextSuspended);
        if (suspended) {
          hoveredIndex = -1;
          focusedIndex = -1;
        } else {
          snapAllToTargets();
        }
      },
      focusActiveCard() {
        if (!lastInputWasKeyboard) {
          if (typeof document !== 'undefined' && document.activeElement && typeof document.activeElement.blur === 'function') {
            document.activeElement.blur();
          }
          return;
        }
        const card = cardEls[activeIndex];
        if (card && typeof card.focus === 'function') {
          card.focus({ preventScroll: true });
        }
      },
      setActiveIndex(index, animate = true) {
        setFocus(index, animate);
      },
      next() {
        navigateBy(1);
      },
      prev() {
        navigateBy(-1);
      },
      refreshLayout() {
        if (rootEl.clientWidth) {
          updateResponsiveMetrics(rootEl.clientWidth);
        }
        snapAllToTargets();
      },
      destroy() {
        if (destroyed) return;
        destroyed = true;
        if (springRaf && typeof cancelAnimationFrame === 'function') {
          cancelAnimationFrame(springRaf);
        }
        springRaf = 0;
        carouselTween = null;
        if (ro) ro.disconnect();
        if (reducedQuery && typeof reducedQuery.removeEventListener === 'function') {
          reducedQuery.removeEventListener('change', onReducedChange);
        }
        stageEl.removeEventListener('pointerdown', onStagePointerDown);
        stageEl.removeEventListener('pointermove', onStagePointerMove);
        stageEl.removeEventListener('pointerup', onStagePointerUpOrCancel);
        stageEl.removeEventListener('pointercancel', onStagePointerUpOrCancel);
        stageEl.removeEventListener('pointerleave', onStagePointerLeave);
        stageEl.removeEventListener('click', onStageClick);
        if (wheelSnapTimer) clearTimeout(wheelSnapTimer);
        rootEl.removeEventListener('wheel', onRootWheel);
        rootEl.removeEventListener('keydown', onRootKeyDown);
        rootEl.removeEventListener('focusin', onFocusIn);
        rootEl.removeEventListener('focusout', onFocusOut);
        if (prevBtn) prevBtn.removeEventListener('click', onPrevClick);
        if (nextBtn) nextBtn.removeEventListener('click', onNextClick);
        if (typeof document !== 'undefined') {
          document.removeEventListener('keydown', onDocKeyDown, true);
          document.removeEventListener('pointerdown', onDocPointerDown, true);
        }
      },
    };
  }

  const api = {
    createCardDeck,
    computeDepthTarget,
    wrapOffset,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.CPCardDeck = api;
    root.createCardDeck = createCardDeck;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
