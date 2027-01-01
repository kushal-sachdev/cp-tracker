/**
 * public/slab-deck-3d.js
 *
 * One shared Three.js 0.169.0 renderer powering all 5 dashboard cards as real
 * Arctic Sapphire 3D glass slabs on a curved 3D arc above a reflective floor:
 *   - ExtrudeGeometry thickness + rounded bevels + studio PMREM reflections
 *   - Per-card accent color, rim light, and distinct 3D faceted crystal (~40% height)
 *   - 1280x1600 high-DPI CanvasTexture for razor-sharp text, charts, and 25% larger/brighter labels
 *   - Live Reflector glossy floor framed so the full card reflection is visible
 *   - Syncs seamlessly with CardDeck (pos, activeIndex, hover, mouse tilt, open/close fly-forward)
 */

import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

function getDeckPalette() {
  const cs = typeof document !== 'undefined' ? getComputedStyle(document.documentElement) : null;
  const get = (name, fallback) => (cs ? cs.getPropertyValue(name).trim() || fallback : fallback);
  return {
    charcoal: get('--palette-charcoal', '#121214'),
    raised: get('--palette-charcoal-raised', '#18181b'),
    elevated: get('--palette-charcoal-elevated', '#202024'),
    offwhite: get('--palette-offwhite', '#EDEAE3'),
    muted: get('--palette-offwhite-muted', 'rgba(237, 234, 227, 0.58)'),
    hairline: get('--palette-offwhite-hairline', 'rgba(237, 234, 227, 0.11)'),
    lilac: get('--palette-lilac', '#B9A7E8'),
    gain: get('--palette-gain', '#74c99b'),
    loss: get('--palette-loss', '#e07a7a'),
  };
}

const CARD_CONFIGS = [
  { key: 'codeforces', title: 'Codeforces' },
  { key: 'leetcode', title: 'LeetCode' },
  { key: 'codechef', title: 'CodeChef' },
  { key: 'upcoming', title: 'Upcoming Contests' },
  { key: 'progress', title: 'My Progress' },
];

function createRoundedRectShape(width, height, radius) {
  const shape = new THREE.Shape();
  const x = -width / 2;
  const y = -height / 2;
  shape.moveTo(x + radius, y);
  shape.lineTo(x + width - radius, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + radius);
  shape.lineTo(x + width, y + height - radius);
  shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  shape.lineTo(x + radius, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - radius);
  shape.lineTo(x, y + radius);
  shape.quadraticCurveTo(x, y, x + radius, y);
  return shape;
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function createCrystalGeometry(type) {
  if (type === 'icosahedron') {
    const g = new THREE.IcosahedronGeometry(0.68, 0);
    g.scale(0.92, 1.04, 0.92);
    return g;
  }
  if (type === 'dodecahedron') {
    const g = new THREE.DodecahedronGeometry(0.68, 0);
    g.scale(0.94, 1.04, 0.94);
    return g;
  }
  if (type === 'spire') {
    const g = new THREE.OctahedronGeometry(0.66, 0);
    g.scale(0.74, 1.3, 0.74);
    return g;
  }
  if (type === 'hexprism') {
    const g = new THREE.CylinderGeometry(0.56, 0.56, 1.24, 6, 1);
    return g;
  }
  const g = new THREE.OctahedronGeometry(0.72, 0);
  g.scale(0.92, 1.06, 0.92);
  return g;
}

function createStudioEnvMap(renderer, pal) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(pal.charcoal);

  const topStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 3.5),
    new THREE.MeshBasicMaterial({ color: pal.offwhite, side: THREE.DoubleSide })
  );
  topStrip.position.set(0, 6.8, 1.6);
  topStrip.rotation.x = Math.PI / 2;
  envScene.add(topStrip);

  const leftFillPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(5, 10),
    new THREE.MeshBasicMaterial({ color: 0x26262a, side: THREE.DoubleSide })
  );
  leftFillPanel.position.set(-7.0, 1.2, 1.5);
  leftFillPanel.rotation.y = Math.PI / 2.2;
  envScene.add(leftFillPanel);

  const rt = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();
  return rt.texture;
}

function createFloorGlowTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(256, 256, 12, 256, 256, 244);
  g.addColorStop(0, 'rgba(255, 255, 255, 0.48)');
  g.addColorStop(0.45, 'rgba(255, 255, 255, 0.16)');
  g.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawSparklinePanel(ctx, cfg, panelRect, opts) {
  const { x: chartX, y: chartY, w: chartW, h: chartH } = panelRect;
  roundRectPath(ctx, chartX, chartY, chartW, chartH, 34);
  ctx.fillStyle = 'rgba(18, 12, 38, 0.72)';
  ctx.fill();
  ctx.strokeStyle = `${cfg.accentHex}55`;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 32px "Host Grotesk", sans-serif';
  ctx.fillText(opts.title, chartX + 34, chartY + 48);

  if (opts.rightBadge) {
    ctx.textAlign = 'right';
    ctx.fillStyle = opts.rightColor || '#e2e8f0';
    ctx.font = '600 31px "Atkinson Hyperlegible Mono", monospace';
    ctx.fillText(opts.rightBadge, chartX + chartW - 34, chartY + 48);
  }

  const pts = opts.points || [];
  if (pts.length >= 2) {
    const vals = pts.map((p) => p.value);
    const minV = Math.min(...vals);
    const maxV = Math.max(...vals);
    const span = Math.max(4, maxV - minV);
    const plotX = chartX + 36;
    const plotY = chartY + 96;
    const plotW = chartW - 72;
    const plotH = chartH - 168;

    ctx.strokeStyle = 'rgba(186, 230, 253, 0.16)';
    ctx.lineWidth = 1.5;
    for (let g = 0; g <= 2; g++) {
      const gy = plotY + (plotH * g) / 2;
      ctx.beginPath();
      ctx.moveTo(plotX, gy);
      ctx.lineTo(plotX + plotW, gy);
      ctx.stroke();
    }

    const mapped = pts.map((p, i) => ({
      x: plotX + (i / (pts.length - 1)) * plotW,
      y: plotY + plotH - ((p.value - minV) / span) * plotH,
      label: p.label,
      value: p.value,
    }));

    const areaGrad = ctx.createLinearGradient(0, plotY, 0, plotY + plotH);
    areaGrad.addColorStop(0, cfg.accentSoft);
    areaGrad.addColorStop(1, 'rgba(56, 189, 248, 0.02)');
    ctx.beginPath();
    ctx.moveTo(mapped[0].x, plotY + plotH);
    for (const p of mapped) ctx.lineTo(p.x, p.y);
    ctx.lineTo(mapped[mapped.length - 1].x, plotY + plotH);
    ctx.closePath();
    ctx.fillStyle = areaGrad;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(mapped[0].x, mapped[0].y);
    for (let i = 1; i < mapped.length; i++) {
      const prev = mapped[i - 1];
      const curr = mapped[i];
      const cx = (prev.x + curr.x) / 2;
      ctx.quadraticCurveTo(prev.x, prev.y, cx, (prev.y + curr.y) / 2);
      if (i === mapped.length - 1) ctx.lineTo(curr.x, curr.y);
    }
    ctx.strokeStyle = cfg.accentHex;
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();

    const showDots = mapped.length <= 16 ? mapped : [mapped[0], mapped[mapped.length - 1]];
    for (const p of showDots) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 8.5, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = cfg.accentHex;
      ctx.lineWidth = 4;
      ctx.stroke();
    }

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '500 27px "Atkinson Hyperlegible Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(opts.leftFoot || `${mapped[0].label} · ${mapped[0].value}`, plotX, chartY + chartH - 28);
    ctx.textAlign = 'right';
    ctx.fillText(
      opts.rightFoot || `${mapped[mapped.length - 1].label} · ${mapped[mapped.length - 1].value}`,
      plotX + plotW,
      chartY + chartH - 28
    );
  } else if (opts.listLines && opts.listLines.length > 0) {
    let ly = chartY + 114;
    for (const line of opts.listLines.slice(0, 3)) {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#f8fafc';
      ctx.font = '600 32px "Host Grotesk", sans-serif';
      ctx.fillText(line.name.slice(0, 34), chartX + 34, ly);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '500 28px "Atkinson Hyperlegible Mono", monospace';
      ctx.fillText(line.meta, chartX + 34, ly + 38);
      ly += 92;
    }
  } else {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '500 31px "Host Grotesk", sans-serif';
    ctx.fillText(opts.emptyText || 'Waiting for data…', chartX + chartW / 2, chartY + chartH / 2 + 12);
  }
}

function drawSmokedCardCanvas(canvas, cfg, payload) {
  const pal = getDeckPalette();
  const W = canvas.width;
  const H = canvas.height;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  // Matte charcoal glass backing (#18181b -> #121214)
  const bgGrad = ctx.createLinearGradient(0, 0, W * 0.7, H);
  bgGrad.addColorStop(0, pal.raised);
  bgGrad.addColorStop(1, pal.charcoal);
  roundRectPath(ctx, 18, 18, W - 36, H - 36, 58);
  ctx.fillStyle = bgGrad;
  ctx.fill();

  // Soft off-white top-left light falloff
  const topLeftSheen = ctx.createRadialGradient(W * 0.14, H * 0.08, 10, W * 0.18, H * 0.14, W * 0.85);
  topLeftSheen.addColorStop(0, 'rgba(237, 234, 227, 0.05)');
  topLeftSheen.addColorStop(0.5, 'rgba(237, 234, 227, 0.015)');
  topLeftSheen.addColorStop(1, 'rgba(237, 234, 227, 0)');
  ctx.fillStyle = topLeftSheen;
  ctx.fill();

  // Thin 1px off-white hairline border
  ctx.strokeStyle = pal.hairline;
  ctx.lineWidth = 2;
  ctx.stroke();

  const padX = 88;
  // Small neutral off-white dot
  ctx.fillStyle = pal.offwhite;
  ctx.beginPath();
  ctx.arc(padX + 12, 98, 8, 0, Math.PI * 2);
  ctx.fill();

  // Regular text: platform name + handle + rank
  ctx.fillStyle = pal.offwhite;
  ctx.font = '500 40px "Geist", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(cfg.title, padX + 36, 99);

  ctx.fillStyle = pal.muted;
  ctx.font = '400 30px "Geist", sans-serif';
  ctx.fillText(payload.subHeader || 'Syncing…', padX + 36, 146);

  if (payload.badge) {
    ctx.font = '500 28px "Geist", sans-serif';
    const pillW = Math.max(150, ctx.measureText(payload.badge).width + 52);
    const pillX = W - padX - pillW;
    const pillY = 72;
    roundRectPath(ctx, pillX, pillY, pillW, 52, 26);
    ctx.fillStyle = 'rgba(237, 234, 227, 0.05)';
    ctx.fill();
    ctx.strokeStyle = pal.hairline;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = pal.offwhite;
    ctx.textAlign = 'center';
    ctx.fillText(payload.badge, pillX + pillW / 2, pillY + 27);
  }

  // Level 1: Large number
  const heroStr = payload.heroValue ?? '—';
  const heroY = 420;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const fontSize = String(heroStr).length > 5 ? 160 : 236;
  ctx.font = `600 ${fontSize}px "Geist", sans-serif`;
  ctx.fillStyle = pal.offwhite;
  ctx.fillText(String(heroStr), W / 2, heroY);

  // Level 3: Muted label (sentence case)
  ctx.fillStyle = pal.muted;
  ctx.font = '400 32px "Geist", sans-serif';
  ctx.fillText(payload.heroCaption || 'Loading', W / 2, 562);

  // Thin hairline divider above chart
  const innerW = W - padX * 2;
  ctx.strokeStyle = pal.hairline;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, 628);
  ctx.lineTo(padX + innerW, 628);
  ctx.stroke();

  // Chart or list area
  const chartY = 668;
  const chartH = 340;
  const opts = payload.chart || {};
  ctx.textAlign = 'left';
  ctx.fillStyle = pal.muted;
  ctx.font = '400 30px "Geist", sans-serif';
  ctx.fillText(opts.title || 'Progress', padX, chartY + 12);

  if (opts.rightBadge) {
    ctx.textAlign = 'right';
    ctx.fillStyle = opts.rightColor || pal.offwhite;
    ctx.font = '500 30px "Geist", sans-serif';
    ctx.fillText(opts.rightBadge, padX + innerW, chartY + 12);
  }

  const pts = opts.points || [];
  if (pts.length >= 2) {
    const vals = pts.map((p) => p.value);
    const minV = Math.min(...vals);
    const maxV = Math.max(...vals);
    const span = Math.max(4, maxV - minV);
    const plotX = padX;
    const plotY = chartY + 62;
    const plotW = innerW;
    const plotH = chartH - 130;

    ctx.strokeStyle = 'rgba(237, 234, 227, 0.07)';
    ctx.lineWidth = 1.2;
    for (let g = 0; g <= 2; g++) {
      const gy = plotY + (plotH * g) / 2;
      ctx.beginPath();
      ctx.moveTo(plotX, gy);
      ctx.lineTo(plotX + plotW, gy);
      ctx.stroke();
    }

    const mapped = pts.map((p, i) => ({
      x: plotX + (i / (pts.length - 1)) * plotW,
      y: plotY + plotH - ((p.value - minV) / span) * plotH,
      label: p.label,
      value: p.value,
    }));

    ctx.beginPath();
    ctx.moveTo(mapped[0].x, mapped[0].y);
    for (let i = 1; i < mapped.length; i++) {
      const prev = mapped[i - 1];
      const curr = mapped[i];
      const cx = (prev.x + curr.x) / 2;
      ctx.quadraticCurveTo(prev.x, prev.y, cx, (prev.y + curr.y) / 2);
      if (i === mapped.length - 1) ctx.lineTo(curr.x, curr.y);
    }
    // Lilac #B9A7E8 accent for chart line
    ctx.strokeStyle = pal.lilac;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();

    const lastPt = mapped[mapped.length - 1];
    ctx.beginPath();
    ctx.arc(lastPt.x, lastPt.y, 7.5, 0, Math.PI * 2);
    ctx.fillStyle = pal.lilac;
    ctx.fill();

    ctx.fillStyle = pal.muted;
    ctx.font = '400 26px "Geist", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${mapped[0].label} · ${mapped[0].value}`, plotX, chartY + chartH - 18);
    ctx.textAlign = 'right';
    ctx.fillText(`${lastPt.label} · ${lastPt.value}`, plotX + plotW, chartY + chartH - 18);
  } else if (opts.listLines && opts.listLines.length > 0) {
    let ly = chartY + 86;
    for (const line of opts.listLines.slice(0, 3)) {
      ctx.textAlign = 'left';
      ctx.fillStyle = pal.offwhite;
      ctx.font = '500 30px "Geist", sans-serif';
      ctx.fillText(line.name.slice(0, 34), padX, ly);

      ctx.fillStyle = pal.muted;
      ctx.font = '400 26px "Geist", sans-serif';
      ctx.fillText(line.meta, padX, ly + 36);
      ly += 90;
    }
  } else {
    ctx.textAlign = 'center';
    ctx.fillStyle = pal.muted;
    ctx.font = '400 28px "Geist", sans-serif';
    ctx.fillText(opts.emptyText || 'Waiting for data…', W / 2, chartY + chartH / 2);
  }

  // Thin hairline divider above stats
  const statsTop = 1044;
  ctx.strokeStyle = pal.hairline;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, statsTop);
  ctx.lineTo(padX + innerW, statsTop);
  ctx.stroke();

  const colW = innerW / 2;
  const rowH = 216;
  ctx.beginPath();
  ctx.moveTo(padX + colW, statsTop + 26);
  ctx.lineTo(padX + colW, statsTop + rowH * 2 - 20);
  ctx.moveTo(padX, statsTop + rowH);
  ctx.lineTo(padX + innerW, statsTop + rowH);
  ctx.stroke();

  const tiles = payload.tiles || [];
  for (let idx = 0; idx < 4; idx++) {
    const item = tiles[idx] || { label: '—', value: '—', sub: '' };
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const tx = padX + col * colW + (col === 1 ? 36 : 0);
    const ty = statsTop + row * rowH + 34;

    ctx.textAlign = 'left';
    ctx.fillStyle = pal.muted;
    ctx.font = '400 28px "Geist", sans-serif';
    ctx.fillText(item.label, tx, ty + 16);

    ctx.fillStyle = item.color || pal.offwhite;
    ctx.font = '600 66px "Geist", sans-serif';
    ctx.fillText(String(item.value), tx, ty + 84);

    ctx.fillStyle = pal.muted;
    ctx.font = '400 26px "Geist", sans-serif';
    ctx.fillText(item.sub || '', tx, ty + 136);
  }
}

function drawCardCanvas(canvas, cfg, payload) {
  drawSmokedCardCanvas(canvas, cfg, payload);
}

function initSharedSlabDeck3D() {
  const canvasEl = document.getElementById('studio-3d-canvas');
  if (!canvasEl) return null;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas: canvasEl,
      antialias: true,
      alpha: true,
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
  renderer.toneMappingExposure = 1.18;

  const scene = new THREE.Scene();

  const pal = getDeckPalette();
  const envMap = createStudioEnvMap(renderer, pal);
  scene.environment = envMap;

  const camera = new THREE.PerspectiveCamera(36, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 45);
  function updateCameraFraming() {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    const aspect = w / h;
    camera.aspect = aspect;
    // Frame the full 3D arc AND the full floor reflection cleanly above the bottom edge
    const zDesktop = 11.4;
    const zPhone = aspect < 0.7 ? 13.4 : aspect < 1 ? 12.0 : zDesktop;
    camera.position.set(0, 0.62, Math.max(zDesktop, zPhone));
    camera.lookAt(0, -0.78, 0);
    camera.updateProjectionMatrix();
  }
  updateCameraFraming();

  const hemi = new THREE.HemisphereLight(pal.offwhite, pal.charcoal, 0.65);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(pal.offwhite, 2.2);
  keyLight.position.set(-4.2, 5.2, 5.6);
  scene.add(keyLight);

  const rimLight = new THREE.SpotLight(pal.offwhite, 4, 22, Math.PI / 3.5, 0.65, 1.15);
  rimLight.position.set(-4.2, 4.8, 4.2);
  scene.add(rimLight);

  const floorGeo = new THREE.PlaneGeometry(32, 32);
  const reflector = new Reflector(floorGeo, {
    clipBias: 0.003,
    textureWidth: Math.floor(window.innerWidth * Math.min(window.devicePixelRatio || 1, 1.5)),
    textureHeight: Math.floor(window.innerHeight * Math.min(window.devicePixelRatio || 1, 1.5)),
    color: 0x3a3a40,
  });
  reflector.material.transparent = true;
  reflector.material.depthWrite = false;
  if (typeof reflector.material.fragmentShader === 'string') {
    reflector.material.fragmentShader = reflector.material.fragmentShader.replace(
      /gl_FragColor\s*=\s*vec4\(\s*blendOverlay\(([^)]+)\)\s*,\s*1\.0\s*\);/,
      'gl_FragColor = vec4( blendOverlay($1), 0.25 );'
    );
    reflector.material.needsUpdate = true;
  }
  reflector.rotation.x = -Math.PI / 2;
  reflector.position.y = -1.68;
  scene.add(reflector);

  const glowMat = new THREE.MeshBasicMaterial({
    map: createFloorGlowTexture(),
    color: 0x26262a,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
  });
  const glowPlane = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 4.6), glowMat);
  glowPlane.rotation.x = -Math.PI / 2;
  glowPlane.position.set(0, -1.668, 0.2);
  scene.add(glowPlane);

  // Shared slab geometry across all 5 cards
  const cardW = 2.74;
  const cardH = 3.44;
  const slabDepth = 0.26;
  const slabShape = createRoundedRectShape(cardW, cardH, 0.18);
  const slabGeo = new THREE.ExtrudeGeometry(slabShape, {
    depth: slabDepth,
    bevelEnabled: true,
    bevelSegments: 5,
    steps: 1,
    bevelSize: 0.04,
    bevelThickness: 0.04,
    curveSegments: 22,
  });
  slabGeo.center();

  const slabs = CARD_CONFIGS.map((cfg) => {
    const group = new THREE.Group();
    scene.add(group);

    const mat = new THREE.MeshPhysicalMaterial({
      color: pal.raised,
      transmission: 0.14,
      transparent: true,
      opacity: 1,
      roughness: 0.34,
      metalness: 0.04,
      ior: 1.48,
      thickness: 0.4,
      clearcoat: 0.25,
      clearcoatRoughness: 0.32,
      envMapIntensity: 0.75,
    });
    const mesh = new THREE.Mesh(slabGeo, mat);
    mesh.renderOrder = 1;
    group.add(mesh);

    // Opaque charcoal core backing so rear cards never bleed through side cards
    const coreBack = new THREE.Mesh(
      new THREE.PlaneGeometry(cardW - 0.1, cardH - 0.1),
      new THREE.MeshBasicMaterial({ color: pal.charcoal, depthWrite: true })
    );
    coreBack.position.z = -slabDepth / 2 + 0.02;
    group.add(coreBack);

    const crystalGroup = new THREE.Group();

    const cGeo = createCrystalGeometry(cfg.crystalType);
    const cMat = new THREE.MeshPhysicalMaterial({
      color: cfg.crystalColor,
      emissive: cfg.crystalEmissive,
      emissiveIntensity: 0.48,
      roughness: 0.1,
      metalness: 0.18,
      transmission: 0.52,
      transparent: true,
      opacity: 0.74,
      ior: 1.65,
      clearcoat: 1.0,
      flatShading: true,
      envMapIntensity: 1.9,
    });
    const cMesh = new THREE.Mesh(cGeo, cMat);
    cMesh.renderOrder = 2;
    crystalGroup.add(cMesh);

    const cEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(cGeo),
      new THREE.LineBasicMaterial({ color: cfg.crystalWire, transparent: true, opacity: 0.56 })
    );
    cEdges.renderOrder = 3;
    crystalGroup.add(cEdges);

    const uiCanvas = document.createElement('canvas');
    uiCanvas.width = 1280;
    uiCanvas.height = 1600;
    const uiTex = new THREE.CanvasTexture(uiCanvas);
    uiTex.colorSpace = THREE.SRGBColorSpace;
    uiTex.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());

    const uiPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(cardW - 0.06, cardH - 0.06),
      new THREE.MeshBasicMaterial({
        map: uiTex,
        transparent: true,
        depthWrite: false,
        depthTest: true,
      })
    );
    uiPlane.position.z = slabDepth / 2 + 0.046;
    uiPlane.renderOrder = 10;
    group.add(uiPlane);

    const payload = {
      subHeader: 'Loading…',
      badge: '',
      heroValue: '—',
      heroCaption: 'LOADING',
      chart: { title: 'PROGRESS', emptyText: 'Loading data…' },
      tiles: [],
    };
    drawCardCanvas(uiCanvas, cfg, payload);
    uiTex.needsUpdate = true;

    return { cfg, group, crystalGroup, uiCanvas, uiTex, payload, curPos: 0, curLift: 0 };
  });

  const introPending =
    Boolean(document.getElementById('intro-overlay')) && !reducedMotion;
  const deckState = {
    activeIndex: 0,
    pos: 0,
    hoveredIndex: -1,
    tiltX: 0,
    tiltY: 0,
    openProgress: 0,
    isOpen: false,
    revealProgress: introPending ? 0 : 1,
  };
  if (introPending) {
    reflector.visible = false;
    glowPlane.visible = false;
  }

  const targetRimColor = new THREE.Color(pal.offwhite);

  window.addEventListener('resize', () => {
    updateCameraFraming();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  document.body.classList.add('has-3d-slab-deck');

  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    if (document.hidden) return;

    const elapsed = clock.getElapsedTime();
    const n = slabs.length;
    const openTarget = deckState.isOpen ? 1 : 0;
    deckState.openProgress += (openTarget - deckState.openProgress) * 0.14;

    rimLight.color.lerp(targetRimColor, 0.08);
    glowMat.color.lerp(targetRimColor, 0.08);

    const circleRadius = window.innerWidth <= 640 ? 3.55 : 4.35;
    const rp = deckState.revealProgress;

    const wrapOffset = (delta, len) => {
      let w = ((delta % len) + len) % len;
      if (w > len / 2) w -= len;
      return w;
    };

    for (let i = 0; i < n; i++) {
      const slab = slabs[i];
      const targetD = wrapOffset(i - deckState.pos, n);

      // Shortest modular delta around the 5-card circle so 5 -> 0 / 0 -> 5 never jumps or rewinds
      const az = Math.abs(targetD);
      const isFront = i === deckState.activeIndex;
      const isHovered = i === deckState.hoveredIndex && !isFront;
      const followRate = isFront ? 0.22 : Math.max(0.12, 0.18 - az * 0.02);
      const modDelta = wrapOffset(targetD - slab.curPos, n);
      slab.curPos = wrapOffset(slab.curPos + modDelta * followRate, n);

      const d = slab.curPos;
      const dAbs = Math.abs(d);
      const angle = (d / n) * Math.PI * 2;
      const swingLift = isFront ? Math.sin(Math.min(1, dAbs) * Math.PI) * 0.24 : 0;
      slab.curLift += (swingLift - slab.curLift) * 0.16;

      // Staggered one-by-one card rise during post-shatter reveal
      const cardDelay = i * 0.11;
      const rawCardRise = rp >= 1 ? 1 : THREE.MathUtils.clamp((rp - cardDelay) / 0.56, 0, 1);
      const cardRise = 1 - (1 - rawCardRise) ** 3;
      const riseYOffset = (1 - cardRise) * -3.4;

      // Even 3D circle placement: cards leaving one side travel round the back and return from the other
      const tx = Math.sin(angle) * circleRadius + (isHovered ? -Math.sign(d) * 0.28 : 0);
      const tz =
        (Math.cos(angle) - 1) * circleRadius +
        (isHovered ? 0.35 : 0) +
        (isFront ? deckState.openProgress * 4.5 : -deckState.openProgress * 2.2);

      // Gentle idle float on all cards so nothing feels static
      const idleFloatY = !reducedMotion && !deckState.isOpen ? Math.sin(elapsed * 1.05 + i * 1.35) * 0.045 : 0;
      const idleTiltX = !reducedMotion && !deckState.isOpen ? Math.sin(elapsed * 0.78 + i * 0.9) * 0.015 : 0;
      const idleTiltZ = !reducedMotion && !deckState.isOpen ? Math.cos(elapsed * 0.68 + i * 1.1) * 0.012 : 0;

      const ty = 0.56 - (1 - Math.cos(angle)) * 0.12 + slab.curLift + idleFloatY + riseYOffset;

      const baseRy = -Math.sin(angle) * 0.62;
      const ry = (isHovered ? baseRy * 0.35 : baseRy) + (isFront ? -0.05 + deckState.tiltY * (1 - deckState.openProgress) : 0);
      const rx = (isFront ? 0.03 + deckState.tiltX * (1 - deckState.openProgress) : 0.02) + idleTiltX;

      slab.group.position.set(tx, ty, tz);
      slab.group.rotation.set(rx, ry, idleTiltZ);
      const revealScale = 0.88 + 0.12 * cardRise;
      slab.group.scale.setScalar(revealScale);
      slab.group.visible = cardRise > 0.02 && !(deckState.openProgress > 0.88);

      if (!reducedMotion) {
        slab.crystalGroup.rotation.y = Math.sin(elapsed * 0.55 + i * 1.1) * 0.28;
        slab.crystalGroup.rotation.x = Math.sin(elapsed * 0.42 + i) * 0.08;
      }
    }

    renderer.render(scene, camera);
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) clock.getDelta();
  });

  animate();

  return {
    setDeckPose(activeIndex, pos, hoveredIndex, mouseTiltXDeg, mouseTiltYDeg) {
      deckState.activeIndex = activeIndex;
      deckState.pos = pos;
      deckState.hoveredIndex = hoveredIndex;
      deckState.tiltX = THREE.MathUtils.degToRad(mouseTiltXDeg || 0);
      deckState.tiltY = THREE.MathUtils.degToRad(mouseTiltYDeg || 0);
      // Keep lighting strictly neutral off-white (no coloured glows)
    },
    setOpenState(isOpen) {
      deckState.isOpen = Boolean(isOpen);
    },
    setRevealProgress(p) {
      deckState.revealProgress = THREE.MathUtils.clamp(p, 0, 1);
      reflector.visible = deckState.revealProgress > 0.02;
      glowPlane.visible = deckState.revealProgress > 0.02;
    },
    updateCardData(key, payload) {
      const slab = slabs.find((s) => s.cfg.key === key);
      if (!slab) return;
      slab.payload = payload;
      drawCardCanvas(slab.uiCanvas, slab.cfg, payload);
      slab.uiTex.needsUpdate = true;
    },
  };
}

window.__slabDeck3D = initSharedSlabDeck3D();
if (window.__slabDeck3D && window.__pendingSlabPayloads) {
  for (const [key, payload] of Object.entries(window.__pendingSlabPayloads)) {
    window.__slabDeck3D.updateCardData(key, payload);
  }
}
