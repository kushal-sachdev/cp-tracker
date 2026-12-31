/**
 * public/stage-3d.js
 *
 * Three.js 0.169.0 studio backdrop for the 3D card deck:
 *   - Baked studio room environment for crisp glossy floor reflections
 *   - Soft key + Codeforces cool-blue rim light + warm counter-fill
 *   - Glossy dark floor with radial contact reflection synced to active platform
 *   - Slow drifting atmospheric particles (lighter count & DPR on phones)
 *   - Pauses automatically when tab is hidden, respects prefers-reduced-motion,
 *     and handles webglcontextlost gracefully.
 */

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js';

function createSoftParticleTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  grad.addColorStop(0.35, 'rgba(210, 230, 255, 0.45)');
  grad.addColorStop(1, 'rgba(210, 230, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFloorGlowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 124);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
  grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.18)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildStudioEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x06070b);

  // Soft overhead studio softbox
  const topPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 8),
    new THREE.MeshBasicMaterial({ color: 0xdbeafe, side: THREE.DoubleSide })
  );
  topPanel.position.set(0, 7, -1);
  topPanel.rotation.x = Math.PI / 2;
  envScene.add(topPanel);

  // Cool blue side strip
  const leftStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(3, 10),
    new THREE.MeshBasicMaterial({ color: 0x60a5fa, side: THREE.DoubleSide })
  );
  leftStrip.position.set(-8, 2, 2);
  leftStrip.rotation.y = Math.PI / 2;
  envScene.add(leftStrip);

  // Subtle warm right strip
  const rightStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(2.5, 9),
    new THREE.MeshBasicMaterial({ color: 0xfdba74, side: THREE.DoubleSide })
  );
  rightStrip.position.set(8, 1.5, 1);
  rightStrip.rotation.y = -Math.PI / 2;
  envScene.add(rightStrip);

  const envRT = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return envRT;
}

export function initStudio3DStage(canvasEl) {
  if (!canvasEl) return null;

  const reducedQuery =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;

  const isReducedMotion = () => Boolean(reducedQuery && reducedQuery.matches);
  const isPhone = () => (window.innerWidth || 1280) <= 640;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas: canvasEl,
      antialias: !isPhone(),
      alpha: true,
      powerPreference: 'high-performance',
    });
  } catch {
    canvasEl.hidden = true;
    return null;
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x05060a, 0.048);

  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 80);
  camera.position.set(0, 0.55, 11.5);
  camera.lookAt(0, -0.2, 0);

  const envRT = buildStudioEnvironment(renderer);
  scene.environment = envRT.texture;

  // Soft studio lighting
  const ambient = new THREE.AmbientLight(0x9fb4d9, 0.25);
  scene.add(ambient);

  const keyLight = new THREE.DirectionalLight(0xeef4ff, 1.65);
  keyLight.position.set(2.5, 6.5, 4.5);
  scene.add(keyLight);

  const rimLight = new THREE.PointLight(0x60a5fa, 3.2, 22, 1.6);
  rimLight.position.set(0, 2.2, -3.5);
  scene.add(rimLight);

  const fillLight = new THREE.PointLight(0xfb923c, 0.9, 18, 1.8);
  fillLight.position.set(5.5, 1.0, 3.0);
  scene.add(fillLight);

  // Glossy dark studio floor
  const floorGeo = new THREE.PlaneGeometry(54, 54);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x06080d,
    roughness: 0.16,
    metalness: 0.72,
    envMapIntensity: 1.1,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -2.28;
  scene.add(floor);

  // Floor reflection & contact shadow disc under the card arc
  const glowTex = createFloorGlowTexture();
  const floorGlowMat = new THREE.MeshBasicMaterial({
    map: glowTex,
    color: 0x60a5fa,
    transparent: true,
    opacity: 0.26,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const floorGlow = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 4.2), floorGlowMat);
  floorGlow.rotation.x = -Math.PI / 2;
  floorGlow.position.set(0, -2.26, 0.4);
  scene.add(floorGlow);

  // Slow drifting particles (lighter on phones)
  const particleCount = isPhone() ? 36 : 105;
  const positions = new Float32Array(particleCount * 3);
  const speeds = new Float32Array(particleCount * 2);

  for (let i = 0; i < particleCount; i += 1) {
    positions[i * 3] = (Math.random() - 0.5) * 16;
    positions[i * 3 + 1] = -2.0 + Math.random() * 6.5;
    positions[i * 3 + 2] = -6.0 + Math.random() * 8.5;
    speeds[i * 2] = 0.04 + Math.random() * 0.09; // upward drift
    speeds[i * 2 + 1] = (Math.random() - 0.5) * 0.06; // horizontal sway
  }

  const particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const particleTex = createSoftParticleTexture();
  const particleMat = new THREE.PointsMaterial({
    map: particleTex,
    color: 0xcbe0ff,
    size: isPhone() ? 0.14 : 0.12,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const particles = new THREE.Points(particleGeo, particleMat);
  scene.add(particles);

  let targetAccent = new THREE.Color(0x60a5fa);
  let currentAccent = new THREE.Color(0x60a5fa);
  let pointerX = 0;
  let pointerY = 0;
  let camOffsetX = 0;
  let camOffsetY = 0;
  let rafId = 0;
  let lastTime = performance.now();
  let contextLost = false;
  let destroyed = false;

  function resize() {
    if (destroyed || contextLost) return;
    const width = window.innerWidth || 1280;
    const height = window.innerHeight || 800;
    const maxDpr = width <= 640 ? 1.25 : 1.75;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(1, height);
    camera.updateProjectionMatrix();
  }

  function renderOneFrame() {
    if (destroyed || contextLost) return;
    renderer.render(scene, camera);
  }

  function tick(now) {
    rafId = 0;
    if (destroyed || contextLost || document.hidden) return;

    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    if (!isReducedMotion()) {
      const ease = 1 - Math.exp(-dt * 3.8);
      camOffsetX += (pointerX * 0.32 - camOffsetX) * ease;
      camOffsetY += (-pointerY * 0.18 - camOffsetY) * ease;
      camera.position.x = camOffsetX;
      camera.position.y = 0.55 + camOffsetY;
      camera.lookAt(0, -0.2, 0);

      // Drift particles gently
      const posAttr = particleGeo.getAttribute('position');
      for (let i = 0; i < particleCount; i += 1) {
        let px = posAttr.getX(i) + speeds[i * 2 + 1] * dt;
        let py = posAttr.getY(i) + speeds[i * 2] * dt;
        if (py > 4.6) {
          py = -2.1;
          px = (Math.random() - 0.5) * 16;
        }
        posAttr.setXY(i, px, py);
      }
      posAttr.needsUpdate = true;

      currentAccent.lerp(targetAccent, 1 - Math.exp(-dt * 4));
      rimLight.color.copy(currentAccent);
      floorGlowMat.color.copy(currentAccent);
    }

    renderOneFrame();
    if (!isReducedMotion()) {
      rafId = requestAnimationFrame(tick);
    }
  }

  function startLoop() {
    if (destroyed || contextLost || document.hidden) return;
    if (isReducedMotion()) {
      renderOneFrame();
      return;
    }
    if (!rafId) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function onPointerMove(e) {
    if (e.pointerType === 'touch' || isPhone() || isReducedMotion()) return;
    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 800;
    pointerX = (e.clientX / w - 0.5) * 2;
    pointerY = (e.clientY / h - 0.5) * 2;
  }

  function onVisibilityChange() {
    if (document.hidden) {
      stopLoop();
    } else {
      startLoop();
    }
  }

  function onContextLost(e) {
    e.preventDefault();
    contextLost = true;
    stopLoop();
    canvasEl.hidden = true;
  }

  function onContextRestored() {
    contextLost = false;
    canvasEl.hidden = false;
    resize();
    startLoop();
  }

  window.addEventListener('resize', resize);
  window.addEventListener('pointermove', onPointerMove);
  document.addEventListener('visibilitychange', onVisibilityChange);
  canvasEl.addEventListener('webglcontextlost', onContextLost);
  canvasEl.addEventListener('webglcontextrestored', onContextRestored);

  if (reducedQuery && typeof reducedQuery.addEventListener === 'function') {
    reducedQuery.addEventListener('change', () => {
      stopLoop();
      startLoop();
    });
  }

  resize();
  startLoop();

  return {
    setAccentColor(hex) {
      if (typeof hex === 'string') {
        targetAccent = new THREE.Color(hex);
        if (isReducedMotion()) {
          rimLight.color.copy(targetAccent);
          floorGlowMat.color.copy(targetAccent);
          renderOneFrame();
        }
      }
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      stopLoop();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      canvasEl.removeEventListener('webglcontextlost', onContextLost);
      canvasEl.removeEventListener('webglcontextrestored', onContextRestored);
      floorGeo.dispose();
      floorMat.dispose();
      floorGlow.geometry.dispose();
      floorGlowMat.dispose();
      particleGeo.dispose();
      particleMat.dispose();
      if (particleTex) particleTex.dispose();
      if (glowTex) glowTex.dispose();
      envRT.dispose();
      renderer.dispose();
    },
  };
}

window.CPStage3D = { initStudio3DStage };
