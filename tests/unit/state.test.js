import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CATEGORIES, DEFAULT_CATEGORY, createDefaultState, MAX_STATE_BYTES, normalizeUrl, validateBookmark, validateCategories, validateState,
} from '../../shared/state.js';
import { largestState } from './largest-state.js';

test('the default state contains fourteen independent, valid bookmarks', () => {
  const state = createDefaultState();
  assert.equal(state.bookmarks.length, 14);
  assert.deepEqual(validateState(state), state);
  state.bookmarks[0].name = 'Changed';
  state.preferences.theme = 'dark';
  assert.equal(createDefaultState().bookmarks[0].name, 'GitHub');
  assert.equal(createDefaultState().preferences.theme, 'light');
});

test('normalizes domains, explicit addresses, Unicode and loopback URLs', () => {
  assert.equal(normalizeUrl('example.com/path?q=1'), 'https://example.com/path?q=1');
  assert.equal(normalizeUrl(' //example.com '), 'https://example.com/');
  assert.equal(normalizeUrl('http://192.168.1.1:8000'), 'http://192.168.1.1:8000/');
  assert.equal(normalizeUrl('localhost:3000'), 'http://localhost:3000/');
  assert.equal(normalizeUrl('[::1]:8080'), 'http://[::1]:8080/');
  assert.equal(new URL(normalizeUrl('例子.中国')).protocol, 'https:');
});

test('local and tailnet addresses default to http while the public internet stays on https', () => {
  for (const address of ['127.0.0.1:8000', '10.0.0.5', '192.168.1.1:8000', '172.16.0.1:3000', '172.31.255.254', '100.64.0.1:8000', '100.127.255.254', 'nas.local:5000']) {
    assert.equal(new URL(normalizeUrl(address)).protocol, 'http:', address);
  }
  for (const address of ['172.32.0.1', '100.128.0.1', '100.63.9.9', '11.0.0.1', '8.8.8.8', 'example.com', 'api.example.com:8443']) {
    assert.equal(new URL(normalizeUrl(address)).protocol, 'https:', address);
  }
});

test('the personal categories accept bookmarks and survive a backup round trip', () => {
  assert.deepEqual(CATEGORIES.slice(1).map((category) => category.name), ['开发', 'AI', '学习', '工具', '娱乐', '公益站', '内网']);
  assert.equal(DEFAULT_CATEGORY, 'learn');
  assert.equal(CATEGORIES.slice(1).filter((category) => category.id === DEFAULT_CATEGORY).length, 1);
  const state = createDefaultState();
  assert.ok(state.bookmarks.some((item) => item.category === DEFAULT_CATEGORY));
  state.bookmarks.push({ id: 'lan-nas', name: '家庭服务器', url: 'http://100.64.0.1:8080/', category: 'intranet', icon: '' });
  state.bookmarks.push({ id: 'free-relay', name: '公益 API 站', url: 'https://example.org/', category: 'free', icon: '' });
  assert.deepEqual(validateState(state), state);
  assert.throws(() => validateBookmark({ id: 'x', name: 'x', url: 'https://example.org/', category: 'unknown' }));
});

test('legacy backups gain independent default categories without losing saved data', () => {
  const legacy = createDefaultState();
  delete legacy.categories;
  legacy.note = '旧便签';
  legacy.bookmarks[0].name = '原收藏';
  const migrated = validateState(legacy);
  assert.deepEqual(migrated.categories, CATEGORIES.slice(1));
  assert.deepEqual(migrated.bookmarks, legacy.bookmarks);
  assert.equal(migrated.note, legacy.note);
  migrated.categories[0].name = '更名';
  assert.equal(createDefaultState().categories[0].name, '开发');
  assert.equal(CATEGORIES[1].name, '开发');
});

test('custom categories and renamed defaults survive backup validation with stable membership', () => {
  const state = createDefaultState();
  state.categories[0].name = '工作';
  state.categories.push({ id: 'personal', name: '个人' });
  state.bookmarks[0].category = 'personal';
  assert.deepEqual(validateState(JSON.parse(JSON.stringify(state))), state);
  assert.equal(validateBookmark(state.bookmarks[0], state.categories).category, 'personal');
  const cleaned = validateCategories([{ id: 'work', name: '  工作  ', extra: 'discard' }]);
  assert.deepEqual(cleaned, [{ id: 'work', name: '工作' }]);
  state.categories = [{ id: 'only', name: '唯一分组' }];
  state.bookmarks = state.bookmarks.map((bookmark) => ({ ...bookmark, category: 'only' }));
  assert.deepEqual(validateState(state), state);
});

test('category validation rejects missing groups, duplicates, reserved names and invalid input', () => {
  for (const categories of [null, {}, [], [null], [{ id: 'all', name: '分组' }], [{ id: 'work', name: '全部' }],
    [{ id: 'bad id', name: '分组' }], [{ id: 'x'.repeat(81), name: '分组' }], [{ id: 'x', name: ' ' }],
    [{ id: 'x', name: 'x'.repeat(17) }], [{ id: 'x', name: '开发' }, { id: 'x', name: '工具' }],
    [{ id: 'x', name: 'AI' }, { id: 'y', name: ' ai ' }],
    Array.from({ length: 21 }, (_, i) => ({ id: `group-${i}`, name: `分组${i}` })),
  ]) assert.throws(() => validateCategories(categories));
  const state = createDefaultState();
  state.categories = state.categories.filter((item) => item.id !== state.bookmarks[0].category);
  assert.throws(() => validateState(state), /分类/);
  state.categories = null;
  assert.throws(() => validateState(state), /分组/);
  assert.equal(validateCategories(Array.from({ length: 20 }, (_, i) => ({ id: `group-${i}`, name: `分组${i}` }))).length, 20);
});

test('rejects executable, local-file and credential-bearing bookmarks', () => {
  for (const url of [
    'javascript:alert(1)', 'data:text/html,<svg/onload=alert(1)>', 'file:///etc/passwd',
    'chrome://settings', 'ftp://example.com', 'https://user:password@example.com',
    'https://user@example.com', 'https://example.com\\@evil.test', 'https://exa\nmple.com',
    'https://example.com:99999', 'https:///', 'example.com evil.test',
  ]) assert.throws(() => normalizeUrl(url), undefined, url);
});

test('backup validation rejects invalid versions, duplicates and overlong data', () => {
  const invalid = (mutate) => { const state = createDefaultState(); mutate(state); assert.throws(() => validateState(state)); };
  invalid((state) => { state.version = 99; });
  invalid((state) => { state.note = 'x'.repeat(2001); });
  invalid((state) => { state.preferences.title = ' '; });
  invalid((state) => { state.preferences.title = 'x'.repeat(33); });
  invalid((state) => { state.preferences.sort = 'invalid'; });
  invalid((state) => { state.preferences.theme = '__proto__'; });
  invalid((state) => { state.preferences.focus = 'false'; });
  invalid((state) => { state.preferences.engine = '__proto__'; });
  invalid((state) => { state.preferences.timezone = 'Invalid/Timezone'; });
  invalid((state) => { state.bookmarks[0].category = 'unknown'; });
  invalid((state) => { state.bookmarks.push(state.bookmarks[0]); });
  invalid((state) => { state.bookmarks = Array.from({ length: 201 }, (_, i) => ({ ...state.bookmarks[0], id: `site-${i}` })); });
  invalid((state) => { state.bookmarks[0].url = 'javascript:alert(1)'; });
});

test('the largest valid configuration still fits an indented backup file', () => {
  const state = largestState();
  assert.deepEqual(validateState(state), state);
  assert.ok(Buffer.byteLength(JSON.stringify(state, null, 2)) < MAX_STATE_BYTES);
});

test('round-trips empty collections and multiline notes without merging defaults', () => {
  const state = createDefaultState();
  state.bookmarks = [];
  state.note = '  第一行\n<script>inert text</script>\n';
  state.preferences.newTab = true;
  assert.deepEqual(validateState(JSON.parse(JSON.stringify(state))), state);
});

test('copies only known fields and discards untrusted icon identifiers', () => {
  const state = createDefaultState();
  state.bookmarks[0].icon = '<svg onload=alert(1)>';
  state.bookmarks[0].onClick = 'alert(1)';
  state.preferences.extra = 'untrusted';
  state.extra = 'untrusted';
  const result = validateState(JSON.parse(JSON.stringify(state)));
  assert.equal(result.bookmarks[0].icon, '');
  assert.equal(Object.hasOwn(result.bookmarks[0], 'onClick'), false);
  assert.equal(Object.hasOwn(result.preferences, 'extra'), false);
  assert.equal(Object.hasOwn(result, 'extra'), false);
});

test('legacy themes and missing sort order migrate without keeping discovery or history', () => {
  for (const theme of ['light', 'dark', 'auto', 'forest', 'sand']) {
    const state = createDefaultState();
    delete state.preferences.sort;
    state.history = [{ url: 'https://private.test/' }];
    Object.assign(state.preferences, { theme, discover: 'tech', history: state.history });
    const expected = createDefaultState();
    expected.preferences.theme = ['forest', 'sand'].includes(theme) ? 'light' : theme;
    assert.deepEqual(validateState(state), expected);
  }
});

test('old style and color values are ignored without changing bookmarks or notes', () => {
  const state = createDefaultState();
  assert.ok(!Object.hasOwn(state.preferences, 'style') && !Object.hasOwn(state.preferences, 'color'));
  state.bookmarks[0].name = '原收藏';
  state.note = '保留便签';
  Object.assign(state.preferences, { engine: 'bing', timezone: 'UTC', sort: 'added', newTab: true, seconds: false, focus: true });
  for (const style of ['poster', 'terminal', 'brutal', 'current', 'neon', null]) {
    for (const color of ['purple', 'blue', 'invalid']) {
      const preferences = { ...state.preferences, style, color };
      assert.deepEqual(validateState({ ...state, preferences }), state);
    }
  }
});
