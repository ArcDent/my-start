import test from 'node:test';
import assert from 'node:assert/strict';
import { recentSavedSites } from '../../src/recent-sites.js';

test('selects saved sites by last visit, preserves saved names and ignores frequency', () => {
  const bookmarks = [
    { name: '我的 A 站', url: 'https://a.test/saved' },
    { name: '我的 B 站', url: 'https://b.test/' },
    { name: '同站另一入口', url: 'https://a.test/other' },
    { name: '未访问', url: 'https://unvisited.test/' },
  ];
  const items = [
    { url: 'https://a.test/search?q=private#fragment', title: 'private title', visitCount: 500, lastVisitTime: 10 },
    { url: 'https://a.test/account', lastVisitTime: 20 },
    { url: 'https://b.test/read', visitCount: 1, lastVisitTime: 30 },
    { url: 'https://unsaved.test/', lastVisitTime: 1000 },
    { url: 'https://a.test.evil.test/', lastVisitTime: 999 },
    { url: 'http://a.test/', lastVisitTime: 40 },
    { url: 'https://a.test:8080/', lastVisitTime: 50 },
  ];
  const before = structuredClone({ items, bookmarks });
  assert.deepEqual(recentSavedSites(items, bookmarks), [
    { url: 'https://b.test/', name: '我的 B 站', lastVisitTime: 30 },
    { url: 'https://a.test/saved', name: '我的 A 站', lastVisitTime: 20 },
  ]);
  assert.deepEqual({ items, bookmarks }, before);
  assert.deepEqual(recentSavedSites(items, []), []);
  const many = Array.from({ length: 8 }, (_, i) => ({ name: `保存 ${i}`, url: `https://${i}.test/`, lastVisitTime: i + 1 }));
  assert.deepEqual(recentSavedSites(many, many).map((site) => site.name), ['保存 7', '保存 6', '保存 5', '保存 4', '保存 3']);
});

test('a history address longer than a bookmark may be still counts as a visit', () => {
  const bookmarks = [{ name: '长网址的站', url: 'https://long.test/' }];
  const items = [{ url: `https://long.test/?q=${'x'.repeat(2100)}`, lastVisitTime: 5 }];
  assert.deepEqual(recentSavedSites(items, bookmarks), [{ url: 'https://long.test/', name: '长网址的站', lastVisitTime: 5 }]);
});

test('ignores unsafe URLs and invalid timestamps', () => {
  const bookmarks = [{ name: '已保存', url: 'https://valid.test/' }];
  const unsafe = ['chrome://settings/', 'chrome-extension://id/index.html', 'file:///tmp/private', 'javascript:alert(1)', 'https://user:password@valid.test/', 'not-a-url'];
  assert.deepEqual(recentSavedSites(unsafe.map((url) => ({ url, lastVisitTime: 100 })), bookmarks), []);
  assert.deepEqual(recentSavedSites([null, {}, ...[0, -1, NaN, Infinity, '5'].map((lastVisitTime) => ({ url: 'https://valid.test/', lastVisitTime }))], bookmarks), []);
});
