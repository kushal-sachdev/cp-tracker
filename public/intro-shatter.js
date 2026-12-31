/**
 * public/intro-shatter.js
 *
 * Renders a full-screen dark glass intro overlay once per browser session.
 * On click/tap/Enter/Space:
 *   1. Cracks radiate outward from the exact click/tap point (or center on keyboard).
 *   2. The glass surface + text break into irregular shards (smaller near impact).
 *   3. Shards rotate, tilt in 3D, catch specular reflections, and fall outward,
 *      revealing the already-loaded card deck behind them (~1.35s total).
 *   4. Respects prefers-reduced-motion with a simple fade.
 */

(function (root) {
  const SESSION_KEY = 'cp_vault_intro_seen';

  function isReducedMotion() {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  function hasSeenIntro() {
    try {
      return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(SESSION_KEY) === '1';
    } catch {
      return false;
    }
  }

  function markIntroSeen() {
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(SESSION_KEY, '1');
      }
    } catch {
      // Ignore storage errors in restricted browsing modes.
    }
  }

  /**
   * Builds irregular glass shard polygons radiating from (ox, oy),
   * with smaller shards near the impact point and larger shards toward the edges.
   */
  function buildShardMesh(width, height, ox, oy, isMobile) {
    const corners = [
      [0, 0],
      [width, 0],
      [0, height],
      [width, height],
    ];
    let maxDist = 0;
    for (const [cx, cy] of corners) {
      maxDist = Math.max(maxDist, Math.hypot(cx - ox, cy - oy));
    }

    const rings = isMobile
      ? [0, 32, 82, 165, 290, 460, maxDist + 80]
      : [0, 36, 92, 185, 320, 510, maxDist + 100];
    const baseSlices = isMobile ? 7 : 9;

    const ringPoints = rings.map((r, ringIdx) => {
      if (ringIdx === 0) return null;
      const slices = baseSlices + (ringIdx % 2 === 0 ? 1 : 0);
      const pts = [];
      for (let s = 0; s < slices; s += 1) {
        const baseAngle = (s / slices) * Math.PI * 2;
        const angleJitter = ((Math.random() - 0.5) * (Math.PI * 2)) / (slices * 2.1);
        const angle = baseAngle + angleJitter;
        const prevR = rings[ringIdx - 1];
        const radialSpan = r - prevR;
        const radius =
          ringIdx === rings.length - 1
            ? r
            : r + (Math.random() - 0.5) * Math.min(radialSpan * 0.36, 36);
        pts.push({
          x: ox + Math.cos(angle) * radius,
          y: oy + Math.sin(angle) * radius,
          angle,
          radius,
        });
      }
      return pts;
    });

    const shards = [];

    // Innermost triangles around impact point (smallest shards)
    const firstRing = ringPoints[1];
    for (let i = 0; i < firstRing.length; i += 1) {
      const a = firstRing[i];
      const b = firstRing[(i + 1) % firstRing.length];
      shards.push([
        { x: ox, y: oy },
        { x: a.x, y: a.y },
        { x: b.x, y: b.y },
      ]);
    }

    // Irregular quad/split-triangle shards across concentric rings
    for (let rIdx = 1; rIdx < ringPoints.length - 1; rIdx += 1) {
      const inner = ringPoints[rIdx];
      const outer = ringPoints[rIdx + 1];
      const n = inner.length;
      const m = outer.length;

      for (let i = 0; i < n; i += 1) {
        const iNext = (i + 1) % n;
        const oIdx = Math.floor((i / n) * m) % m;
        const oNext = Math.floor(((i + 1) / n) * m) % m;

        const p1 = inner[i];
        const p2 = inner[iNext];
        const p3 = outer[oNext === oIdx ? (oIdx + 1) % m : oNext];
        const p4 = outer[oIdx];

        if (rIdx <= 2 || Math.random() < 0.45) {
          // Split into two crisp irregular triangles near impact for denser shards
          if (Math.random() < 0.5) {
            shards.push([p1, p2, p3]);
            shards.push([p1, p3, p4]);
          } else {
            shards.push([p1, p2, p4]);
            shards.push([p2, p3, p4]);
          }
        } else {
          shards.push([p1, p2, p3, p4]);
        }
      }
    }

    // Precompute physics & bounding boxes for fast 60fps canvas drawing
    return shards.map((poly) => {
      let cx = 0;
      let cy = 0;
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;

      for (const pt of poly) {
        cx += pt.x;
        cy += pt.y;
        if (pt.x < minX) minX = pt.x;
        if (pt.y < minY) minY = pt.y;
        if (pt.x > maxX) maxX = pt.x;
        if (pt.y > maxY) maxY = pt.y;
      }
      cx /= poly.length;
      cy /= poly.length;

      const dx = cx - ox;
      const dy = cy - oy;
      const dist = Math.hypot(dx, dy) || 1;
      const normDist = Math.min(1, dist / (maxDist || 1));
      const nx = dx / dist;
      const ny = dy / dist;

      const clampedMinX = Math.max(0, Math.min(width - 2, Math.floor(minX) - 2));
      const clampedMinY = Math.max(0, Math.min(height - 2, Math.floor(minY) - 2));
      const clampedMaxX = Math.min(width, Math.ceil(maxX) + 2);
      const clampedMaxY = Math.min(height, Math.ceil(maxY) + 2);

      // Closer shards burst faster and spin more; outer shards peel and drop with depth
      const speed = (1 - normDist * 0.45) * (240 + Math.random() * 260);
      return {
        poly,
        cx,
        cy,
        minX: clampedMinX,
        minY: clampedMinY,
        w: Math.max(2, clampedMaxX - clampedMinX),
        h: Math.max(2, clampedMaxY - clampedMinY),
        vx: nx * speed + (Math.random() - 0.5) * 90,
        vy: ny * speed - (40 + Math.random() * 70),
        gravity: 680 + Math.random() * 440,
        vRotZ: (Math.random() - 0.5) * (3.6 - normDist * 1.4),
        vTiltX: (Math.random() - 0.5) * 2.8,
        vTiltY: (Math.random() - 0.5) * 2.8,
        scaleSpeed: (Math.random() - 0.35) * 0.35,
        delay: normDist * 0.14,
        sheenSeed: Math.random() * Math.PI * 2,
      };
    });
  }

  /**
   * Builds jagged crack lines radiating from (ox, oy) for the brief pre-shatter fracture phase.
   */
  function buildCrackLines(width, height, ox, oy) {
    const rays = 14;
    const lines = [];
    const maxLen = Math.hypot(width, height) * 0.72;

    for (let i = 0; i < rays; i += 1) {
      const baseAngle = (i / rays) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const pts = [{ x: ox, y: oy }];
      let len = 0;
      let angle = baseAngle;
      while (len < maxLen) {
        const step = 28 + Math.random() * 54;
        len += step;
        angle += (Math.random() - 0.5) * 0.24;
        pts.push({
          x: ox + Math.cos(angle) * len,
          y: oy + Math.sin(angle) * len,
        });
      }
      lines.push(pts);
    }
    return lines;
  }

  /**
   * Draws the dark glass surface and exact intro text onto an offscreen canvas
   * so the text itself breaks cleanly across the flying glass shards.
   */
  function paintGlassSnapshot(width, height, dpr, titleText, hintText, titleEl, hintEl) {
    const offscreen = document.createElement('canvas');
    offscreen.width = Math.round(width * dpr);
    offscreen.height = Math.round(height * dpr);
    const ctx = offscreen.getContext('2d');
    if (!ctx) return null;

    ctx.scale(dpr, dpr);

    // Dark glass base matching --intro-glass-bg
    ctx.fillStyle = 'rgba(10, 12, 16, 0.96)';
    ctx.fillRect(0, 0, width, height);

    // Subtle top ambient sheen
    const topGlow = ctx.createRadialGradient(
      width * 0.5,
      height * 0.24,
      0,
      width * 0.5,
      height * 0.24,
      Math.max(width, height) * 0.65
    );
    topGlow.addColorStop(0, 'rgba(255, 255, 255, 0.06)');
    topGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = topGlow;
    ctx.fillRect(0, 0, width, height);

    // Diagonal glass reflection band
    const diag = ctx.createLinearGradient(0, 0, width, height);
    diag.addColorStop(0, 'rgba(255, 255, 255, 0.045)');
    diag.addColorStop(0.45, 'rgba(255, 255, 255, 0)');
    diag.addColorStop(1, 'rgba(96, 165, 250, 0.025)');
    ctx.fillStyle = diag;
    ctx.fillRect(0, 0, width, height);

    // Paint the heading & hint text at their exact DOM positions
    const titleRect = titleEl ? titleEl.getBoundingClientRect() : null;
    const hintRect = hintEl ? hintEl.getBoundingClientRect() : null;
    const titleStyle = titleEl && typeof getComputedStyle === 'function' ? getComputedStyle(titleEl) : null;
    const hintStyle = hintEl && typeof getComputedStyle === 'function' ? getComputedStyle(hintEl) : null;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (titleEl && titleRect && titleStyle) {
      ctx.font = `${titleStyle.fontWeight || '500'} ${titleStyle.fontSize || '36px'} ${titleStyle.fontFamily || 'sans-serif'}`;
      ctx.fillStyle = titleStyle.color || '#f4f5f7';
      const maxTextWidth = Math.min(width - 48, titleRect.width + 8);
      const words = titleText.split(/\s+/);
      const lines = [];
      let currentLine = '';
      for (const word of words) {
        const testLine = currentLine ? `${currentLine} ${word}` : word;
        if (ctx.measureText(testLine).width > maxTextWidth && currentLine) {
          lines.push(currentLine);
          currentLine = word;
        } else {
          currentLine = testLine;
        }
      }
      if (currentLine) lines.push(currentLine);

      const lineHeight = parseFloat(titleStyle.lineHeight) || parseFloat(titleStyle.fontSize) * 1.15;
      const startY = titleRect.top + titleRect.height / 2 - ((lines.length - 1) * lineHeight) / 2;
      lines.forEach((line, idx) => {
        ctx.fillText(line, width / 2, startY + idx * lineHeight);
      });
    }

    if (hintEl && hintRect && hintStyle) {
      ctx.font = `${hintStyle.fontWeight || '400'} ${hintStyle.fontSize || '12px'} ${hintStyle.fontFamily || 'monospace'}`;
      ctx.fillStyle = hintStyle.color || '#848999';
      ctx.globalAlpha = 0.78;
      ctx.fillText(hintText, width / 2, hintRect.top + hintRect.height / 2);
      ctx.globalAlpha = 1;
    }

    return offscreen;
  }

  /**
   * Initializes the glass shatter intro if not yet seen in this browser session.
   */
  function initGlassIntro({ onComplete } = {}) {
    const overlayEl = typeof document !== 'undefined' ? document.getElementById('intro-overlay') : null;
    if (!overlayEl) return null;

    const canvasEl = overlayEl.querySelector('.intro-canvas');
    const titleEl = overlayEl.querySelector('.intro-title');
    const hintEl = overlayEl.querySelector('.intro-hint');
    let triggered = false;
    let rafId = 0;

    overlayEl.hidden = false;
    if (!isReducedMotion() && typeof window !== 'undefined') {
      if (window.__ghostFibers && typeof window.__ghostFibers.setReveal === 'function') {
        window.__ghostFibers.setReveal(false);
      }
      if (window.__slabDeck3D && typeof window.__slabDeck3D.setRevealProgress === 'function') {
        window.__slabDeck3D.setRevealProgress(0);
      }
    }

    function finishIntro() {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      overlayEl.remove();
      if (typeof onComplete === 'function') {
        onComplete();
      }
    }

    function triggerShatter(clientX, clientY) {
      if (triggered) return;
      triggered = true;
      markIntroSeen();

      if (isReducedMotion() || !canvasEl || typeof canvasEl.getContext !== 'function') {
        overlayEl.style.opacity = '0';
        overlayEl.style.transition = 'opacity 0.32s ease-out';
        setTimeout(finishIntro, 340);
        return;
      }

      const width = window.innerWidth || overlayEl.clientWidth || 1280;
      const height = window.innerHeight || overlayEl.clientHeight || 800;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const isMobile = width <= 640;

      const ox = Number.isFinite(clientX) ? clientX : width / 2;
      const oy = Number.isFinite(clientY) ? clientY : height / 2;

      const titleText = titleEl ? titleEl.textContent.trim() : 'Welcome to your competitive coding vault';
      const hintText = hintEl ? hintEl.textContent.trim() : 'Click anywhere to enter';

      const snapshot = paintGlassSnapshot(width, height, dpr, titleText, hintText, titleEl, hintEl);
      if (!snapshot) {
        finishIntro();
        return;
      }

      canvasEl.width = Math.round(width * dpr);
      canvasEl.height = Math.round(height * dpr);
      const ctx = canvasEl.getContext('2d');
      if (!ctx) {
        finishIntro();
        return;
      }

      const cracks = buildCrackLines(width, height, ox, oy);
      const shards = buildShardMesh(width, height, ox, oy, isMobile);

      // Use Three.js 3D extruded glass shatter when available
      if (typeof window !== 'undefined' && window.__introThree && typeof window.__introThree.startShatter === 'function') {
        // Hide HTML text immediately so snapshotTex never doubles with the DOM text
        overlayEl.classList.add('is-shattering-text');
        const crackSpreadMs = 500;
        const holdMs = 150;
        const breakAtMs = crackSpreadMs + holdMs;
        const webRadii = isMobile ? [40, 96, 175, 290] : [48, 114, 210, 340, 500];

        window.__introThree.startShatter({
          shards: shards.map((s) => s.poly),
          originX: ox,
          originY: oy,
          width,
          height,
          holdMs: breakAtMs,
          totalMs: 3000,
          onComplete: finishIntro,
        });

        const crackStart = performance.now();
        function drawWebCracks(now) {
          const elapsedMs = now - crackStart;
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, width, height);

          if (elapsedMs >= breakAtMs) {
            overlayEl.classList.add('is-shattering');
            return;
          }

          const progress = Math.min(1, elapsedMs / crackSpreadMs);
          ctx.save();
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';

          // Radial primary spider-web cracks
          for (const ray of cracks) {
            const count = Math.max(2, Math.ceil(ray.length * progress));
            ctx.beginPath();
            ctx.moveTo(ray[0].x, ray[0].y);
            for (let k = 1; k < count; k += 1) {
              ctx.lineTo(ray[k].x, ray[k].y);
            }
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
            ctx.lineWidth = 1.6;
            ctx.stroke();
          }

          // Concentric spider-web cross-fractures between rays
          for (let rIdx = 0; rIdx < webRadii.length; rIdx += 1) {
            const r = webRadii[rIdx];
            const ringProgress = Math.max(0, Math.min(1, (progress - rIdx * 0.12) / 0.45));
            if (ringProgress <= 0) continue;
            ctx.beginPath();
            const segs = cracks.length;
            for (let s = 0; s <= segs; s += 1) {
              const ray = cracks[s % segs];
              const pt = ray[Math.min(ray.length - 1, Math.max(1, Math.floor((r / Math.max(width, height)) * ray.length * 1.4)))];
              const px = ox + (pt.x - ox) * 0.55 + Math.cos((s / segs) * Math.PI * 2) * r * 0.45;
              const py = oy + (pt.y - oy) * 0.55 + Math.sin((s / segs) * Math.PI * 2) * r * 0.45;
              if (s === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.strokeStyle = `rgba(226, 232, 240, ${0.55 * ringProgress})`;
            ctx.lineWidth = 1.1;
            ctx.stroke();
          }

          // Crisp white impact flash during crack + 150ms hold
          const flash = ctx.createRadialGradient(ox, oy, 0, ox, oy, 54 * progress + 10);
          flash.addColorStop(0, 'rgba(255, 255, 255, 0.65)');
          flash.addColorStop(0.45, 'rgba(226, 232, 240, 0.24)');
          flash.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.fillStyle = flash;
          ctx.beginPath();
          ctx.arc(ox, oy, 68, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          rafId = requestAnimationFrame(drawWebCracks);
        }

        rafId = requestAnimationFrame(drawWebCracks);
        return;
      }

      overlayEl.classList.add('is-shattering');

      const crackDuration = 0.26;
      const totalDuration = 1.42;
      const startTime = performance.now();

      function renderFrame(now) {
        const elapsed = (now - startTime) / 1000;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, width, height);

        if (elapsed < crackDuration) {
          // Phase 1: Whole dark glass + rapidly spreading cracks from exact click point
          ctx.drawImage(snapshot, 0, 0, width, height);
          const crackProgress = Math.min(1, elapsed / crackDuration);

          ctx.save();
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          for (const ray of cracks) {
            const count = Math.max(2, Math.ceil(ray.length * crackProgress));
            ctx.beginPath();
            ctx.moveTo(ray[0].x, ray[0].y);
            for (let k = 1; k < count; k += 1) {
              ctx.lineTo(ray[k].x, ray[k].y);
            }
            ctx.strokeStyle = 'rgba(220, 236, 255, 0.72)';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }

          // Brief bright impact flash at (ox, oy)
          const flash = ctx.createRadialGradient(ox, oy, 0, ox, oy, 46 * crackProgress + 6);
          flash.addColorStop(0, `rgba(255, 255, 255, ${0.42 * (1 - crackProgress * 0.5)})`);
          flash.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.fillStyle = flash;
          ctx.beginPath();
          ctx.arc(ox, oy, 52, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else {
          // Phase 2: Irregular shards rotate, tilt, reflect light, and fly outward/downward
          const shatterElapsed = elapsed - crackDuration;
          const shatterTotal = totalDuration - crackDuration;
          const globalProgress = Math.min(1, shatterElapsed / shatterTotal);

          for (const shard of shards) {
            const t = Math.max(0, shatterElapsed - shard.delay);
            const alpha =
              globalProgress > 0.62
                ? Math.max(0, 1 - (globalProgress - 0.62) / 0.38)
                : 1;
            if (alpha <= 0.01) continue;

            const dx = shard.vx * t;
            const dy = shard.vy * t + 0.5 * shard.gravity * t * t;
            const rotZ = shard.vRotZ * t;
            const scaleX = Math.cos(shard.vTiltX * t);
            const scaleY = Math.cos(shard.vTiltY * t);
            const depthScale = Math.max(0.55, 1 + shard.scaleSpeed * t);

            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.translate(shard.cx + dx, shard.cy + dy);
            ctx.rotate(rotZ);
            ctx.scale(scaleX * depthScale, scaleY * depthScale);

            // Clip polygon in shard-local coordinates
            ctx.beginPath();
            ctx.moveTo(shard.poly[0].x - shard.cx, shard.poly[0].y - shard.cy);
            for (let p = 1; p < shard.poly.length; p += 1) {
              ctx.lineTo(shard.poly[p].x - shard.cx, shard.poly[p].y - shard.cy);
            }
            ctx.closePath();

            // Subtle drop shadow for 3D depth separation
            ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
            ctx.shadowBlur = 12;
            ctx.shadowOffsetY = 6;

            const sx = Math.max(0, Math.floor(shard.minX * dpr));
            const sy = Math.max(0, Math.floor(shard.minY * dpr));
            const sw = Math.min(snapshot.width - sx, Math.floor(shard.w * dpr));
            const sh = Math.min(snapshot.height - sy, Math.floor(shard.h * dpr));
            if (sw <= 0 || sh <= 0) continue;

            ctx.save();
            ctx.clip();
            ctx.drawImage(
              snapshot,
              sx,
              sy,
              sw,
              sh,
              shard.minX - shard.cx,
              shard.minY - shard.cy,
              shard.w,
              shard.h
            );

            // Dynamic specular light reflection as the shard tumbles
            const glint = Math.max(0, Math.sin(shard.sheenSeed + t * 4.5)) * 0.22;
            if (glint > 0.02) {
              ctx.fillStyle = `rgba(220, 236, 255, ${glint.toFixed(3)})`;
              ctx.fillRect(
                shard.minX - shard.cx,
                shard.minY - shard.cy,
                shard.w,
                shard.h
              );
            }
            ctx.restore();

            // Fine glass edge highlight
            ctx.shadowColor = 'transparent';
            ctx.strokeStyle = 'rgba(235, 244, 255, 0.34)';
            ctx.lineWidth = 0.9;
            ctx.stroke();
            ctx.restore();
          }
        }

        if (elapsed < totalDuration) {
          rafId = requestAnimationFrame(renderFrame);
        } else {
          finishIntro();
        }
      }

      rafId = requestAnimationFrame(renderFrame);
    }

    // Capture pointer/keyboard events on the overlay and prevent clicking cards underneath
    overlayEl.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      event.stopPropagation();
    });

    overlayEl.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      triggerShatter(event.clientX, event.clientY);
    });

    overlayEl.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        event.stopPropagation();
        triggerShatter(window.innerWidth / 2, window.innerHeight / 2);
      }
    });

    return {
      triggerShatter,
    };
  }

  const api = {
    SESSION_KEY,
    initGlassIntro,
    buildShardMesh,
    buildCrackLines,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.CPGlassIntro = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
