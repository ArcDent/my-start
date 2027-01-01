import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import { createDefaultState, MAX_STATE_BYTES } from '../../shared/state.js';
import { createServer } from '../../server/index.js';
import { largestState } from './largest-state.js';

async function fixture(t, options = {}) {
  const parent = path.join(import.meta.dirname, '../../.local/server-tests');
  await fs.mkdir(parent, { recursive: true });
  const dataDir = await fs.mkdtemp(path.join(parent, 'state-'));
  let server;
  const start = async () => {
    server = await createServer({ dataDir, privateNetwork: true, allowedOrigins: ['http://start.test'], ...options });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
  };
  t.after(async () => { await new Promise((resolve) => server.close(resolve)); await fs.rm(dataDir, { recursive: true, force: true }); });
  await start();
  function request(url = '/api/state', method = 'GET', body, headers = {}) {
    return new Promise((resolve, reject) => {
      const req = http.request({ hostname: '127.0.0.1', port: server.address().port, path: url, method,
        headers: { host: 'start.test', 'content-type': 'application/json', 'x-my-start': '1', ...headers } }, (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString();
          resolve({ status: res.statusCode, headers: res.headers, json: () => JSON.parse(text) });
        });
      });
      req.on('error', reject);
      req.end(body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body));
    });
  }
  return { request, dataDir, restart: async () => { await new Promise((resolve) => server.close(resolve)); await start(); } };
}

test('server requires explicit private-network operation', async () => {
  await assert.rejects(createServer(), /SYNC_PRIVATE_NETWORK/);
});
test('server saves legacy state without style and color and restores it after restart', async (t) => {
  const f = await fixture(t);
  assert.deepEqual((await f.request('/api/health')).json(), { ok: true });
  assert.deepEqual((await f.request()).json(), { revision: 0, state: null, updatedAt: null });
  const state = createDefaultState(); state.note = '测试便签';
  const legacy = { ...state, preferences: { ...state.preferences, style: 'terminal', color: 'blue' } };
  const response = await f.request('/api/state', 'PUT', { revision: 0, state: legacy });
  assert.equal(response.status, 200); assert.equal(response.json().revision, 1);
  const file = path.join(f.dataDir, 'state.json');
  assert.deepEqual(JSON.parse(await fs.readFile(file, 'utf8')).state, state);
  // Windows 不提供 Unix 文件权限位。
  if (process.platform !== 'win32') assert.equal((await fs.stat(file)).mode & 0o777, 0o600);
  await f.restart();
  const read = await f.request();
  assert.deepEqual(read.json().state, state);
  assert.equal(read.headers['cache-control'], 'no-store');
});
test('concurrent updates use compare-and-swap and reject stale writes', async (t) => {
  const { request } = await fixture(t);
  const state = createDefaultState();
  const results = await Promise.all([request('/api/state', 'PUT', { revision: 0, state }), request('/api/state', 'PUT', { revision: 0, state: { ...state, note: 'other' } })]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  assert.equal(results.find((r) => r.status === 409).json().revision, 1);
  assert.equal((await request()).json().revision, 1);
});
test('saving an unchanged configuration keeps the version', async (t) => {
  const { request } = await fixture(t);
  const state = createDefaultState();
  const first = (await request('/api/state', 'PUT', { revision: 0, state })).json();
  const again = await request('/api/state', 'PUT', { revision: 1, state });
  assert.equal(again.status, 200); assert.deepEqual(again.json(), first);
  assert.equal((await request('/api/state', 'PUT', { revision: 0, state })).status, 409);
});
test('the largest valid configuration can be uploaded', async (t) => {
  const { request } = await fixture(t);
  const state = largestState();
  assert.equal((await request('/api/state', 'PUT', { revision: 0, state })).status, 200);
  assert.deepEqual((await request()).json().state, state);
});
test('server rejects untrusted origins and unsafe bodies', async (t) => {
  const { request } = await fixture(t);
  for (const headers of [{ host: 'attacker.test' }, { origin: 'http://start.test' }, { origin: 'https://evil.test' }, { 'sec-fetch-site': 'cross-site' }]) {
    assert.equal((await request('/api/state', 'GET', undefined, headers)).status, 403);
  }
  assert.equal((await request('/api/state', 'PUT', {}, { 'x-my-start': '' })).status, 415);
  assert.equal((await request('/api/state', 'PUT', {}, { 'content-type': 'text/plain' })).status, 415);
  assert.equal((await request('/api/state', 'PUT', { revision: 0, state: {} })).status, 400);
  assert.equal((await request('/api/state', 'PUT', 'not json')).status, 400);
  assert.equal((await request('/api/state', 'PUT', 'x'.repeat(MAX_STATE_BYTES + 1), { 'content-length': MAX_STATE_BYTES + 1 })).status, 413);
  assert.equal((await request()).json().revision, 0);
});
test('only sync endpoints are available', async (t) => {
  const { request } = await fixture(t);
  for (const url of ['/', '/index.html', '/styles.css', '/config.js', '/.git/config', '/README.md', '/server/index.js', '/state.json', '/%2e%2e/server/index.js']) {
    const response = await request(url);
    assert.equal(response.status, 404, url);
    assert.equal(response.json().error, '这里只提供同步接口，请在 Chrome 扩展里使用。');
  }
});
test('extension sync is opt-in and does not open CORS to ordinary websites', async (t) => {
  const origin = `chrome-extension://${'a'.repeat(32)}`;
  const off = await fixture(t);
  assert.equal((await off.request('/api/state', 'GET', undefined, { origin })).status, 403);
  const on = await fixture(t, { allowExtensionSync: true });
  const headers = { origin, 'sec-fetch-site': 'cross-site', 'x-my-start-client': 'extension' };
  const read = await on.request('/api/state', 'GET', undefined, headers);
  assert.equal(read.status, 200); assert.equal(read.headers['access-control-allow-origin'], origin);
  assert.equal((await on.request('/api/state', 'PUT', { revision: 0, state: createDefaultState() }, headers)).status, 200);
  assert.equal((await on.request('/api/state', 'GET', undefined, { 'sec-fetch-site': 'cross-site', 'x-my-start-client': 'extension' })).status, 200);
  for (const origin of ['http://start.test', 'https://evil.test', 'null', 'chrome-extension://abc']) {
    assert.equal((await on.request('/api/state', 'GET', undefined, { ...headers, origin })).status, 403);
  }
  assert.equal((await on.request('/index.html', 'GET', undefined, headers)).status, 404);
  assert.equal((await on.request('/api/state', 'OPTIONS', undefined, { origin, 'access-control-request-method': 'PUT', 'access-control-request-headers': 'content-type,x-my-start,x-my-start-client' })).status, 204);
});

test('corrupted persisted data prevents startup rather than resetting it', async (t) => {
  const f = await fixture(t);
  await fs.writeFile(path.join(f.dataDir, 'state.json'), '{broken');
  await assert.rejects(createServer({ dataDir: f.dataDir, privateNetwork: true }), /拒绝启动/);
  assert.equal(await fs.readFile(path.join(f.dataDir, 'state.json'), 'utf8'), '{broken');
});
