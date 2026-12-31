/**
 * tests/config.test.js
 *
 * Tests for the /api/config endpoint and profile URL construction.
 * Run with: npm test
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { PassThrough } = require('node:stream');
const { app } = require('../server');

function invokeExpress(method, url) {
  return new Promise((resolve, reject) => {
    const socket = new PassThrough();
    const req = new http.IncomingMessage(socket);
    req.method = method;
    req.url = url;
    req.originalUrl = url;
    req.headers = { host: 'localhost' };

    const res = new http.ServerResponse(req);
    res.assignSocket(socket);
    const chunks = [];
    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);

    res.write = (chunk, encoding, cb) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
      return origWrite(chunk, encoding, cb);
    };
    res.end = (chunk, encoding, cb) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
      origEnd(chunk, encoding, cb);
    };

    res.on('finish', () => {
      socket.destroy();
      resolve({
        status: res.statusCode,
        body: Buffer.concat(chunks).toString('utf8'),
      });
    });

    app.handle(req, res, (err) => {
      if (err) reject(err);
      else resolve({ status: 404, body: '' });
    });
  });
}

test('GET /api/config returns configured usernames from config.json', async () => {
  const expectedConfig = JSON.parse(
    fs.readFileSync(path.join(__dirname, '..', 'config.json'), 'utf8')
  );

  const response = await invokeExpress('GET', '/api/config');
  assert.equal(response.status, 200);

  const payload = JSON.parse(response.body);
  assert.equal(payload.ok, true);
  assert.deepEqual(payload.usernames, {
    codeforces: (expectedConfig.codeforces || '').trim(),
    leetcode: (expectedConfig.leetcode || '').trim(),
    codechef: (expectedConfig.codechef || '').trim(),
  });
});

test('View profile buttons are outside hidden stats wrappers and open in a safe new tab', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');

  for (const id of ['cf-profile-btn', 'lc-profile-btn', 'cc-profile-btn']) {
    const match = html.match(new RegExp(`<a[^>]*id="${id}"[^>]*>`));
    assert.ok(match, `Missing anchor with id="${id}"`);
    assert.ok(match[0].includes('target="_blank"'), `${id} missing target="_blank"`);
    assert.ok(match[0].includes('rel="noopener noreferrer"'), `${id} missing rel="noopener noreferrer"`);
  }

  // Ensure #cf-profile-btn appears before the hidden #dashboard container so it works if stats fail.
  assert.ok(html.indexOf('id="cf-profile-btn"') < html.indexOf('id="dashboard"'));
  // Ensure #lc-profile-btn appears before the hidden #lc-content container so it works if stats fail.
  assert.ok(html.indexOf('id="lc-profile-btn"') < html.indexOf('id="lc-content"'));
  // Ensure #cc-profile-btn appears before the hidden #cc-content container so it works if stats fail.
  assert.ok(html.indexOf('id="cc-profile-btn"') < html.indexOf('id="cc-content"'));
});
