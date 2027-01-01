import test from 'node:test';
import assert from 'node:assert/strict';

const STORAGE_KEY = 'my-start:favicon-index:v1';
const TTL = 30 * 24 * 60 * 60 * 1000;
const START = 10000000000;

function storage() {
  const values = new Map();
  return { values, getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
}
// 每次都载入一份新的模块，相当于重新打开页面。
let page = 0;
async function open(t, store = storage(), time = START) {
  t.mock.method(Date, 'now', () => open.now);
  open.now = time;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { if (store instanceof Error) throw store; return store; } });
  return import(`../../src/favicon-index.js?page=${page += 1}`);
}
const { faviconCandidates } = await import('../../src/favicon-index.js');
const sources = faviconCandidates('https://example.com/private?secret=yes');
const key = `${sources[0]}@64`;
const known = [sources[5], ...sources.slice(0, 5)];

test('candidates stay on the site origin and exclude private page details', () => {
  for (const url of ['https://example.com/account?token=private#section', 'https://example.com:8443/nested/page', 'http://100.64.0.1:8000/settings', 'http://[::1]:3000/']) {
    const { origin } = new URL(url);
    assert.deepEqual(faviconCandidates(url), ['/favicon.svg', '/apple-touch-icon.png', '/android-chrome-192x192.png', '/favicon-96x96.png', '/favicon.png', '/favicon.ico'].map((path) => origin + path));
  }
});

test('a confirmed icon comes first after reopening the page, with the others kept as fallbacks', async (t) => {
  const store = storage();
  const index = await open(t, store);
  assert.deepEqual(index.orderedCandidates(key, sources), sources);
  assert.equal(store.values.size, 0);
  index.rememberFavicon(key, sources[5]);
  assert.deepEqual((await open(t, store)).orderedCandidates(key, sources), known);
  assert.deepEqual((await open(t, store)).orderedCandidates(`${sources[0]}@32`, sources), sources);
  assert.equal(store.values.get(STORAGE_KEY).includes('private'), false);
});

test('only same-origin icon paths under a well-formed key are remembered', async (t) => {
  const store = storage();
  const index = await open(t, store);
  for (const source of ['https://evil.test/favicon.ico', `${sources[0]}?secret=yes`, 'https://example.com/private', 'javascript:alert(1)']) index.rememberFavicon(key, source);
  for (const bad of ['https://example.com/private@2', 'https://user:pass@example.com/favicon.svg@2', '__proto__', `${sources[0]}@0`]) index.rememberFavicon(bad, sources[5]);
  assert.equal(store.values.size, 0);
});

test('expires after exactly thirty days, and reading does not extend it', async (t) => {
  const store = storage();
  const index = await open(t, store);
  index.rememberFavicon(key, sources[5]);
  open.now = START + TTL - 1;
  assert.deepEqual(index.orderedCandidates(key, sources), known);
  open.now = START + TTL;
  assert.deepEqual(index.orderedCandidates(key, sources), sources);
  assert.deepEqual((await open(t, store, START + TTL)).orderedCandidates(key, sources), sources);
});

test('keeps at most 200 entries and evicts the oldest', async (t) => {
  const store = storage();
  const index = await open(t, store);
  for (let i = 0; i < 201; i += 1) {
    open.now = START + i;
    index.rememberFavicon(`https://site${i}.test/favicon.svg@32`, `https://site${i}.test/favicon.ico`);
  }
  const rows = JSON.parse(store.values.get(STORAGE_KEY));
  assert.equal(rows.length, 200);
  assert.equal(rows[0][0], 'https://site1.test/favicon.svg@32');
});

test('corrupt, blocked and full storage still work within the page', async (t) => {
  const corrupt = storage();
  corrupt.setItem(STORAGE_KEY, '{broken');
  for (const store of [corrupt, new Error('denied'), { getItem: () => null, setItem() { throw new Error('quota'); } }]) {
    const index = await open(t, store);
    assert.deepEqual(index.orderedCandidates(key, sources), sources);
    index.rememberFavicon(key, sources[5]);
    assert.deepEqual(index.orderedCandidates(key, sources), known);
  }
});

test('rejects poisoned, future-dated and malformed stored entries', async (t) => {
  for (const entry of [{ source: 'https://evil.test/favicon.ico', at: START }, { source: sources[5], at: START + 1 }, { source: sources[5], at: 'today' }, null]) {
    const store = storage();
    store.setItem(STORAGE_KEY, JSON.stringify([[key, entry], ['__proto__', {}]]));
    assert.deepEqual((await open(t, store)).orderedCandidates(key, sources), sources);
  }
});
