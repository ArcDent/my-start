/* 样式稿要能从磁盘直接双击打开，不靠扩展，也不靠服务器。 */
import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { launch, root } from './harness.js';

test('双击样式稿能看到图标和版式，能搜索、换外观、开设置、换风格', async () => {
  const browser = await launch({ url: pathToFileURL(path.join(root, 'design/index.html')).href });
  try {
    const page = await browser.open();
    assert.equal(await page.run(() => location.protocol), 'file:');
    await page.run(() => { pickCategory('all'); });
    await page.wait(() => tiles().length === 10 && tiles().every((tile) => tile.querySelector('img').naturalWidth > 1));
    assert.deepEqual(await page.run(() => [getComputedStyle(document.body).backgroundColor, $('sync-status').textContent]), ['rgb(243, 242, 236)', '只有扩展会连接服务器，当前页面不同步。']);
    await page.run(() => $('search-input').focus());
    await page.type('xhs');
    await page.wait(() => tileNames().join() === '小红书');
    assert.deepEqual(await page.run(() => { $('theme-button').click(); $('settings-button').click(); return [document.documentElement.dataset.theme, $('settings-dialog').open]; }), ['dark', true]);
    await page.run(() => document.querySelector('.style-card input[value="constructivism"]').click());
    await page.wait(() => document.documentElement.dataset.style === 'constructivism' && document.querySelector('.cat img').naturalWidth > 0);
    assert.deepEqual(page.errors, []);
  } finally { await browser.close(); }
});
