const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const introModule = require('../public/intro-shatter.js');

test('index.html includes intro-shatter assets and required copy', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
  assert.ok(html.includes('href="intro-shatter.css"'));
  assert.ok(html.includes('src="intro-shatter.js"'));
  assert.ok(html.includes('Welcome to your competitive coding vault'));
  assert.ok(html.includes('Click anywhere to enter'));
});

test('buildShardMesh creates irregular shards smaller near impact and clamped to viewport', () => {
  const ox = 320;
  const oy = 240;
  const shards = introModule.buildShardMesh(1280, 800, ox, oy, false);
  assert.ok(shards.length >= 30);

  const nearShards = shards.filter((s) => Math.hypot(s.cx - ox, s.cy - oy) < 80);
  const farShards = shards.filter((s) => Math.hypot(s.cx - ox, s.cy - oy) > 350);
  assert.ok(nearShards.length > 0 && farShards.length > 0);

  const avgNearArea = nearShards.reduce((sum, s) => sum + s.w * s.h, 0) / nearShards.length;
  const avgFarArea = farShards.reduce((sum, s) => sum + s.w * s.h, 0) / farShards.length;
  assert.ok(avgNearArea < avgFarArea, 'Expected shards near click point to be smaller than far shards');

  for (const shard of shards) {
    assert.ok(shard.minX >= 0 && shard.minY >= 0);
    assert.ok(shard.minX + shard.w <= 1280);
    assert.ok(shard.minY + shard.h <= 800);
  }
});

test('buildCrackLines radiates cracks from the exact click origin', () => {
  const cracks = introModule.buildCrackLines(1280, 800, 410, 290);
  assert.ok(cracks.length >= 10);
  for (const ray of cracks) {
    assert.equal(ray[0].x, 410);
    assert.equal(ray[0].y, 290);
    assert.ok(ray.length >= 3);
  }
});

test('initGlassIntro shows the intro overlay on every page load/refresh', () => {
  const listeners = {};
  const mockOverlay = {
    hidden: true,
    remove() {},
    focus() {},
    querySelector() {
      return null;
    },
    addEventListener(type, fn) {
      listeners[type] = fn;
    },
  };

  global.document = {
    getElementById(id) {
      return id === 'intro-overlay' ? mockOverlay : null;
    },
  };

  try {
    const res = introModule.initGlassIntro();
    assert.ok(res && typeof res.triggerShatter === 'function');
    assert.equal(mockOverlay.hidden, false);
    assert.equal(typeof listeners.click, 'function');
    assert.equal(typeof listeners.keydown, 'function');
  } finally {
    delete global.document;
  }
});
