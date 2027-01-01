/**
 * public/intro-three.js
 *
 * Three.js 0.169.0 engine for the redesigned vault intro & 3D glass shatter:
 *   - Floating 3D glass crystal lit by violet + studio rim light (live GhostFibers visible behind)
 *   - On shatter: captures the intro composition (welcome text + crystal) onto a CanvasTexture,
 *     extrudes each shard polygon into a solid 3D piece with bright bevelled edges,
 *     holds 150ms after spider-web cracks spread, then breaks shards away in an outward wave
 *     with moving reflections, 3D tumbling, and soft shadows cast onto the cards behind (~2.0s total).
 */

import * as THREE from 'three';

function getPaletteColors() {
  const cs = typeof document !== 'undefined' ? getComputedStyle(document.documentElement) : null;
  const get = (name, fallback) => (cs ? cs.getPropertyValue(name).trim() || fallback : fallback);
  return {
    charcoal: get('--palette-charcoal', '#121214'),
    offwhite: get('--palette-offwhite', '#EDEAE3'),
    lilac: get('--palette-lilac', '#B9A7E8'),
  };
}

function createIntroEnvMap(renderer, palette) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(palette.charcoal);

  const topStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 3.2),
    new THREE.MeshBasicMaterial({ color: palette.offwhite, side: THREE.DoubleSide })
  );
  topStrip.position.set(0, 6.2, 1.4);
  topStrip.rotation.x = Math.PI / 2;
  envScene.add(topStrip);

  const rightPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(5, 11),
    new THREE.MeshBasicMaterial({ color: palette.offwhite, side: THREE.DoubleSide })
  );
  rightPanel.position.set(6.2, 1.2, 0.6);
  rightPanel.rotation.y = -Math.PI / 2.2;
  envScene.add(rightPanel);

  const leftPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(5, 11),
    new THREE.MeshBasicMaterial({ color: 0x3a3a40, side: THREE.DoubleSide })
  );
  leftPanel.position.set(-6.2, -1.0, 1.2);
  leftPanel.rotation.y = Math.PI / 2.2;
  envScene.add(leftPanel);

  const rt = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();
  return rt.texture;
}

function extractRenderedLines(el) {
  if (!el || typeof document === 'undefined' || typeof document.createRange !== 'function') return [];
  const lines = [];
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const text = node.textContent || '';
    const isAccent = Boolean(node.parentElement && node.parentElement.closest('.intro-title-accent'));
    let lineStart = 0;
    let prevTop = null;
    for (let i = 0; i <= text.length; i++) {
      if (i < text.length && /\s/.test(text[i]) && i === lineStart) {
        lineStart = i + 1;
        continue;
      }
      if (i === text.length || /\s/.test(text[i])) {
        const word = text.slice(lineStart, i);
        if (word.length > 0) {
          const range = document.createRange();
          range.setStart(node, lineStart);
          range.setEnd(node, i);
          const rect = range.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            if (prevTop === null || Math.abs(rect.top - prevTop) > rect.height * 0.45) {
              lines.push({ text: word, left: rect.left, right: rect.right, top: rect.top, height: rect.height, isAccent });
              prevTop = rect.top;
            } else {
              const last = lines[lines.length - 1];
              if (last.isAccent === isAccent) {
                last.text += ` ${word}`;
                last.right = Math.max(last.right, rect.right);
              } else {
                lines.push({ text: word, left: rect.left, right: rect.right, top: rect.top, height: rect.height, isAccent });
              }
            }
          }
        }
        lineStart = i + 1;
      }
    }
  }
  return lines;
}

function createIntroSnapshotTexture(width, height, crystalCanvas) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(width * dpr));
  c.height = Math.max(1, Math.round(height * dpr));
  const ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);

  const palette = getPaletteColors();
  // Mostly transparent clear-glass tint so cards & fibers show through gaps and refractions
  ctx.fillStyle = 'rgba(237, 234, 227, 0.04)';
  ctx.fillRect(0, 0, width, height);

  // Composite the floating 3D crystal snapshot if available
  if (crystalCanvas && crystalCanvas.width > 0 && crystalCanvas.height > 0) {
    ctx.drawImage(crystalCanvas, 0, 0, width, height);
  }

  // Draw the exact DOM-measured welcome text & hint (off-white + solid lilac, no gradient)
  const titleEl = document.querySelector('.intro-title');
  const hintEl = document.querySelector('.intro-hint');
  if (titleEl) {
    const cs = getComputedStyle(titleEl);
    const fontSize = parseFloat(cs.fontSize) || 56;
    const fontFamily = cs.fontFamily || '"Geist", sans-serif';
    const fontWeight = cs.fontWeight || '800';
    ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.shadowBlur = 0;

    const lines = extractRenderedLines(titleEl);
    for (const seg of lines) {
      ctx.fillStyle = seg.isAccent ? palette.lilac : palette.offwhite;
      ctx.fillText(seg.text, seg.left, seg.top);
    }
  }

  if (hintEl) {
    const hcs = getComputedStyle(hintEl);
    const hRect = hintEl.getBoundingClientRect();
    ctx.shadowBlur = 0;
    ctx.font = `${hcs.fontWeight || '500'} ${parseFloat(hcs.fontSize) || 12}px ${hcs.fontFamily || 'sans-serif'}`;
    ctx.fillStyle = 'rgba(237, 234, 227, 0.62)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(hintEl.textContent.trim(), hRect.left + hRect.width / 2, hRect.top);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function initIntroThree() {
  const overlayEl = document.getElementById('intro-overlay');
  const canvasEl = document.getElementById('intro-3d-canvas');
  if (!overlayEl || !canvasEl) return null;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas: canvasEl,
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
  } catch {
    return null;
  }

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isPhone = window.innerWidth <= 640;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isPhone ? 1.5 : 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;

  const palette = getPaletteColors();
  const scene = new THREE.Scene();
  const envMap = createIntroEnvMap(renderer, palette);
  scene.environment = envMap;

  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  const camera = new THREE.PerspectiveCamera(40, aspect, 0.1, 60);
  const camZ = 10;
  camera.position.set(0, 0, camZ);

  const hemi = new THREE.HemisphereLight(palette.offwhite, palette.charcoal, 0.45);
  scene.add(hemi);

  const violetKey = new THREE.PointLight(palette.lilac, 6, 25, 1.4);
  violetKey.position.set(2.4, 2.2, 4.2);
  scene.add(violetKey);

  const rimLight = new THREE.DirectionalLight(palette.offwhite, 0.9);
  rimLight.position.set(-3.5, 4.0, 5.0);
  scene.add(rimLight);

  // Muted lilac 3D glass crystal with soft edge highlights
  const crystalGroup = new THREE.Group();
  crystalGroup.position.set(0, 0.38, 0);
  scene.add(crystalGroup);

  const crystalGeo = new THREE.OctahedronGeometry(1.18, 0);
  crystalGeo.scale(0.86, 1.22, 0.86);
  const crystalMat = new THREE.MeshPhysicalMaterial({
    color: 0x5c5278,
    emissive: 0x262133,
    emissiveIntensity: 0.14,
    roughness: 0.18,
    metalness: 0.08,
    transmission: 0.62,
    transparent: true,
    opacity: 0.72,
    ior: 1.54,
    thickness: 0.9,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
    flatShading: true,
    envMapIntensity: 0.75,
  });
  const crystalMesh = new THREE.Mesh(crystalGeo, crystalMat);
  crystalGroup.add(crystalMesh);

  const crystalEdges = new THREE.LineSegments(
    new THREE.EdgesGeometry(crystalGeo),
    new THREE.LineBasicMaterial({ color: palette.lilac, transparent: true, opacity: 0.28 })
  );
  crystalGroup.add(crystalEdges);

  let mode = 'idle'; // 'idle' | 'shattering' | 'done'
  let rafId = 0;
  let shardRecords = [];
  let shatterStart = 0;
  let snapshotTex = null;
  let onShatterDone = null;
  const clock = new THREE.Clock();

  function resize() {
    if (mode === 'done') return;
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }
  window.addEventListener('resize', resize);

  function renderIdle() {
    if (mode !== 'idle') return;
    rafId = requestAnimationFrame(renderIdle);
    if (document.hidden || overlayEl.hidden) return;
    const t = clock.getElapsedTime();
    if (!reducedMotion) {
      crystalGroup.rotation.y = t * 0.45;
      crystalGroup.rotation.x = Math.sin(t * 0.7) * 0.16;
      crystalGroup.position.y = 0.38 + Math.sin(t * 1.2) * 0.12;
      violetKey.position.x = Math.sin(t * 0.8) * 3.0;
    }
    renderer.render(scene, camera);
  }

  function startShatter({ shards, originX, originY, width, height, holdMs = 650, totalMs = 3000, onComplete }) {
    if (mode !== 'idle') return;
    onShatterDone = onComplete;

    // Render one clean frame of the crystal to snapshot into the intro texture
    renderer.render(scene, camera);
    snapshotTex = createIntroSnapshotTexture(width, height, canvasEl);
    crystalGroup.visible = false;

    mode = 'shattering';
    cancelAnimationFrame(rafId);

    // Compute world-space plane dimensions at z = 0 for exact pixel-to-world shard mapping
    const vFov = THREE.MathUtils.degToRad(camera.fov);
    const worldH = 2 * Math.tan(vFov / 2) * camZ;
    const worldW = worldH * (width / Math.max(1, height));

    const toWorldX = (px) => (px / width - 0.5) * worldW;
    const toWorldY = (py) => (0.5 - py / height) * worldH;

    const maxDist = Math.max(
      Math.hypot(0 - originX, 0 - originY),
      Math.hypot(width - originX, 0 - originY),
      Math.hypot(0 - originX, height - originY),
      Math.hypot(width - originX, height - originY),
      1
    );

    // Clear glass with off-white edges
    violetKey.color.set(palette.offwhite);
    violetKey.intensity = 16;
    rimLight.intensity = 2.2;

    const edgeMat = new THREE.MeshPhysicalMaterial({
      color: palette.offwhite,
      emissive: 0x5c5b58,
      emissiveIntensity: 0.18,
      roughness: 0.06,
      metalness: 0.1,
      clearcoat: 1.0,
      envMapIntensity: 2.4,
      transparent: true,
      opacity: 0.9,
    });

    const frontMat = new THREE.MeshPhysicalMaterial({
      map: snapshotTex,
      color: palette.offwhite,
      transmission: 0.78,
      ior: 1.52,
      thickness: 0.35,
      roughness: 0.06,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 2.2,
      transparent: true,
      opacity: 0.86,
    });

    const wireEdgeMatBase = new THREE.LineBasicMaterial({
      color: palette.offwhite,
      transparent: true,
      opacity: 0.55,
    });

    const shadowMatBase = new THREE.MeshBasicMaterial({
      color: 0x020108,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });

    const bevelThickness = 0.032;
    const extrudeDepth = 0.075;

    shardRecords = shards.map((poly) => {
      let cx = 0;
      let cy = 0;
      for (const pt of poly) {
        cx += pt.x;
        cy += pt.y;
      }
      cx /= poly.length;
      cy /= poly.length;

      const shape = new THREE.Shape();
      poly.forEach((pt, idx) => {
        const lx = toWorldX(pt.x) - toWorldX(cx);
        const ly = toWorldY(pt.y) - toWorldY(cy);
        if (idx === 0) shape.moveTo(lx, ly);
        else shape.lineTo(lx, ly);
      });
      shape.closePath();

      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: extrudeDepth,
        bevelEnabled: true,
        bevelSegments: 2,
        steps: 1,
        bevelSize: 0.014,
        bevelThickness,
      });

      // Normalize front-face UVs so each shard carries its exact slice of the intro image
      const posAttr = geo.attributes.position;
      const uvAttr = geo.attributes.uv;
      const wCenterX = toWorldX(cx);
      const wCenterY = toWorldY(cy);
      for (let i = 0; i < posAttr.count; i++) {
        const wx = posAttr.getX(i) + wCenterX;
        const wy = posAttr.getY(i) + wCenterY;
        const u = wx / worldW + 0.5;
        const v = wy / worldH + 0.5;
        uvAttr.setXY(i, u, v);
      }
      uvAttr.needsUpdate = true;

      const shardFrontMat = frontMat.clone();
      const shardEdgeMat = edgeMat.clone();
      const wireMat = wireEdgeMatBase.clone();
      const mesh = new THREE.Mesh(geo, [shardFrontMat, shardEdgeMat]);
      const wireLines = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 18), wireMat);
      mesh.add(wireLines);
      mesh.position.set(wCenterX, wCenterY, 0);
      scene.add(mesh);

      // Soft shadow projection plane slightly behind each shard onto the cards
      const shadowGeo = new THREE.ShapeGeometry(shape);
      const shadowMat = shadowMatBase.clone();
      const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
      shadowMesh.position.set(wCenterX + 0.08, wCenterY - 0.12, -0.45);
      scene.add(shadowMesh);

      const dx = cx - originX;
      const dy = cy - originY;
      const dist = Math.hypot(dx, dy);
      const normDist = dist / maxDist;
      const dirX = dist > 1 ? dx / dist : Math.cos(Math.random() * Math.PI * 2);
      const dirY = dist > 1 ? -dy / dist : Math.sin(Math.random() * Math.PI * 2);

      // Outward wave delay after crack + hold, with slower tumble & gravity (~3s total)
      const waveDelay = (holdMs / 1000) + normDist * 0.55;
      const speed = 1.45 + (1 - normDist) * 2.1 + Math.random() * 0.75;

      return {
        mesh,
        shadowMesh,
        frontMat: shardFrontMat,
        edgeMat: shardEdgeMat,
        wireMat,
        shadowMat,
        baseX: wCenterX,
        baseY: wCenterY,
        vx: dirX * speed + (Math.random() - 0.5) * 0.55,
        vy: dirY * speed + (Math.random() - 0.5) * 0.45,
        vz: 0.9 + (1 - normDist) * 1.8 - Math.random() * 1.2,
        rxSpeed: (Math.random() - 0.5) * 2.6,
        rySpeed: (Math.random() - 0.5) * 2.9,
        rzSpeed: (Math.random() - 0.5) * 1.8,
        waveDelay,
      };
    });

    let bgRevealed = false;
    shatterStart = performance.now();

    function tickShatter(now) {
      if (mode !== 'shattering') return;
      const elapsedSec = (now - shatterStart) / 1000;
      const totalSec = totalMs / 1000;
      const breakSec = holdMs / 1000;

      // Stage 1: fade in background fibers as shards begin breaking away
      if (!bgRevealed && elapsedSec >= breakSec) {
        bgRevealed = true;
        if (window.__ghostFibers && typeof window.__ghostFibers.setReveal === 'function') {
          window.__ghostFibers.setReveal(true);
        }
      }

      // Stage 2: rise cards one by one after background fades in, finishing right after last shards leave
      if (elapsedSec >= breakSec + 0.55 && window.__slabDeck3D && typeof window.__slabDeck3D.setRevealProgress === 'function') {
        const cardProgress = THREE.MathUtils.clamp((elapsedSec - (breakSec + 0.55)) / 1.9, 0, 1);
        window.__slabDeck3D.setRevealProgress(cardProgress);
      }

      // Move white studio light across tumbling shards for moving reflections
      violetKey.position.x = Math.sin(elapsedSec * 2.6) * 4.5;
      violetKey.position.y = Math.cos(elapsedSec * 1.9) * 3.0;

      for (const s of shardRecords) {
        const activeT = Math.max(0, elapsedSec - s.waveDelay);
        if (activeT > 0) {
          const x = s.baseX + s.vx * activeT;
          const y = s.baseY + s.vy * activeT - 0.95 * activeT * activeT;
          const z = s.vz * activeT;
          s.mesh.position.set(x, y, z);
          s.mesh.rotation.set(s.rxSpeed * activeT, s.rySpeed * activeT, s.rzSpeed * activeT);

          s.shadowMesh.position.set(x + 0.14 + activeT * 0.2, y - 0.18 - activeT * 0.22, -0.45);
          s.shadowMesh.rotation.copy(s.mesh.rotation);

          const fadeProgress = THREE.MathUtils.clamp((elapsedSec - (totalSec - 0.75)) / 0.75, 0, 1);
          const alpha = 1 - fadeProgress;
          s.frontMat.opacity = alpha * 0.86;
          s.edgeMat.opacity = alpha * 0.92;
          s.wireMat.opacity = alpha * 0.55;
          s.shadowMat.opacity = alpha * 0.36;
        }
      }

      renderer.render(scene, camera);

      if (elapsedSec < totalSec) {
        rafId = requestAnimationFrame(tickShatter);
      } else {
        cleanup();
      }
    }

    rafId = requestAnimationFrame(tickShatter);
  }

  function cleanup() {
    mode = 'done';
    cancelAnimationFrame(rafId);
    window.removeEventListener('resize', resize);
    for (const s of shardRecords) {
      s.mesh.geometry.dispose();
      s.frontMat.dispose();
      s.edgeMat.dispose();
      s.shadowMesh.geometry.dispose();
      s.shadowMat.dispose();
      scene.remove(s.mesh);
      scene.remove(s.shadowMesh);
    }
    shardRecords = [];
    if (snapshotTex) {
      snapshotTex.dispose();
      snapshotTex = null;
    }
    renderer.dispose();
    if (window.__ghostFibers && typeof window.__ghostFibers.setReveal === 'function') {
      window.__ghostFibers.setReveal(true);
    }
    if (window.__slabDeck3D && typeof window.__slabDeck3D.setRevealProgress === 'function') {
      window.__slabDeck3D.setRevealProgress(1);
    }
    if (typeof onShatterDone === 'function') onShatterDone();
  }

  renderIdle();

  return {
    startShatter,
  };
}

window.__introThree = initIntroThree();
