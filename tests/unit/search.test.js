import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultState, ENGINES } from '../../shared/state.js';
import { filterBookmarks, loadPinyin, pinyinReady, searchTarget, sortBookmarks } from '../../src/search.js';

const { bookmarks } = createDefaultState();
const names = (category, query, list = bookmarks) => filterBookmarks(list, category, query).map((item) => item.name);

test('encodes search input using the selected engine, without injecting parameters', () => {
  for (const [id, engine] of Object.entries(ENGINES)) {
    const query = '你好 & x=1 # <script>';
    const result = new URL(searchTarget(query, id));
    assert.equal(result.origin, new URL(engine.url).origin);
    assert.equal(result.searchParams.get(engine.param), query);
    assert.equal([...result.searchParams].length, 1);
    assert.equal(result.hash, '');
  }
  assert.equal(searchTarget('github.com', 'google'), 'https://github.com/');
  assert.equal(searchTarget('http://localhost:9000', 'google'), 'http://localhost:9000/');
  assert.equal(new URL(searchTarget('site:github.com new tab', 'google')).searchParams.get('q'), 'site:github.com new tab');
  assert.throws(() => searchTarget('   ', 'google'));
  assert.throws(() => searchTarget('hello', '__proto__'));
});

test('search never navigates to dangerous or browser-internal schemes', () => {
  for (const input of ['javascript:alert(1)', 'data:text/html,hi', 'file:///tmp/file', 'chrome://newtab', 'chrome-extension://abc/index.html', 'ftp://example.com', 'blob:https://example.com/id']) {
    assert.throws(() => searchTarget(input, 'google'), undefined, input);
  }
});

test('a query searches names and URLs across every category', () => {
  assert.equal(names('all', '').length, 14);
  assert.deepEqual(names('ai', ''), ['Gemini', 'ChatGPT', 'Claude']);
  assert.equal(names('learn', '  ').length, 2);
  for (const [category, query, expected] of [['all', 'GITHUB', 'GitHub'], ['all', '  知乎 ', '知乎'], ['all', 'gemini.google.com', 'Gemini'], ['dev', 'Claude', 'Claude'], ['learn', 'github', 'GitHub']]) {
    assert.equal(names(category, query)[0], expected, query);
  }
  assert.deepEqual(names('learn', 'no-such-bookmark'), []);
});

test('pinyin loads on demand and then matches full pinyin, initials and tone-marked input', async () => {
  assert.equal(pinyinReady(), false);
  assert.deepEqual(names('dev', 'xhs'), []);
  await loadPinyin();
  assert.equal(pinyinReady(), true);
  for (const [query, expected] of [['zhihu', '知乎'], ['zh', '知乎'], ['zhī hū', '知乎'], ['xiaohong', '小红书'], ['xhs', '小红书'], ['blbl', '哔哩哔哩']]) {
    assert.ok(names('dev', query).includes(expected), query);
  }
  assert.deepEqual(names('learn', 'xyznomatch'), []);
});

test('sorts Chinese names by pinyin before case-insensitive English names without mutating bookmarks', () => {
  const input = ['zebra', '中文', 'apple 10', '百度', '123', '阿里', 'Apple 2', '知乎', '🙂网站'].map((name, i) => ({ id: String(i), name }));
  const before = structuredClone(input);
  assert.deepEqual(sortBookmarks(input).map((item) => item.name), ['阿里', '百度', '知乎', '中文', 'Apple 2', 'apple 10', 'zebra', '🙂网站', '123']);
  assert.deepEqual(input, before);
  assert.deepEqual(sortBookmarks(input, 'added'), input);
});
