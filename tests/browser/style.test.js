/* 页面风格：默认海报，在设置里预览和保存，只记在本机，每次只加载一套样式。 */
import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { launch } from './harness.js';

let browser;
before(async () => { browser = await launch(); });
after(() => browser.close());

const KEY = 'my-start:style';
const shown = (page) => page.run(() => [document.documentElement.dataset.style, [...document.styleSheets].map((sheet) => sheet.href.split('/').pop()).join()]);
const POSTER = ['poster', 'picker.css,poster.css'];
const CONSTRUCTIVISM = ['constructivism', 'picker.css,constructivism.css'];
const pick = (page, style) => page.run(async (name) => {
  if (!$('settings-dialog').open) $('settings-button').click();
  document.querySelector(`.style-card input[value="${name}"]`).click();
}, style);
const showing = (page, style) => page.wait((name) => document.documentElement.dataset.style === name && !document.documentElement.dataset.cut, style);

test('没记过风格，或者记着不认识的值，都用海报', async () => {
  assert.deepEqual(await shown(await browser.open()), POSTER);
  assert.deepEqual(await shown(await browser.open({ style: 'terminal' })), POSTER);
  assert.deepEqual(await shown(await browser.open({ script: "Object.defineProperty(window, 'localStorage', { get() { throw new Error('denied'); } });" })), POSTER);
});

test('点缩略图马上预览，不保存就换回去，保存后一直生效', async () => {
  const page = await browser.open();
  await pick(page, 'constructivism');
  await showing(page, 'constructivism');
  assert.deepEqual(await shown(page), CONSTRUCTIVISM);
  assert.equal(await page.run((key) => localStorage.getItem(key), KEY), null);
  await page.press('Escape');
  await showing(page, 'poster');

  await pick(page, 'constructivism');
  await page.run(() => $('settings-form').requestSubmit());
  await showing(page, 'constructivism');
  await page.load();
  assert.deepEqual(await shown(page), CONSTRUCTIVISM);
  assert.equal(await page.run(() => { $('settings-button').click(); return document.querySelector('.style-card input:checked').value; }), 'constructivism');
  assert.deepEqual(page.errors, []);
});

test('缩略图并排占满一行，方向键能换；没打开设置时不加载里面的猫', async () => {
  for (const [width, theme] of [[1440, 'light'], [400, 'dark']]) {
    const page = await browser.open({ width });
    await page.media({ 'prefers-color-scheme': theme });
    await page.run(async () => { $('settings-button').click(); $('setting-theme').value = 'auto'; $('settings-form').requestSubmit(); await settle(); });
    await page.load();
    const cats = () => page.run(() => [...document.querySelectorAll('.mini-cat img')].filter((image) => image.naturalWidth).map((image) => image.getAttribute('src')));
    assert.deepEqual(await cats(), []);
    const layout = await page.run(async () => {
      $('settings-button').click(); await settle();
      const [row, ...cards] = ['.style-picker', '.look-poster', '.look-constructivism'].map((selector) => document.querySelector(selector).getBoundingClientRect());
      return [cards[0].top === cards[1].top, Math.round(cards[0].left - row.left), Math.round(row.right - cards[1].right), [...document.querySelectorAll('.style-name')].map((name) => name.textContent).join()];
    });
    assert.deepEqual(layout, [true, 0, 0, '海报,CARBON猫猫']);
    await page.wait(() => [...document.querySelectorAll('.mini-cat img')].some((image) => image.naturalWidth));
    assert.deepEqual(await cats(), [theme === 'dark' ? 'art/diamond.webp' : 'art/graphite.webp']);
    await page.run(() => document.querySelector('.style-card input:checked').focus());
    await page.press('ArrowRight', 39);
    await showing(page, 'constructivism');
    assert.deepEqual(page.errors, []);
  }
});

test('风格不进配置，也不进导出的备份', async () => {
  const page = await browser.open({ style: 'constructivism' });
  const exported = await page.run(async () => {
    let blob;
    URL.createObjectURL = (value) => { blob = value; return 'blob:test'; };
    HTMLAnchorElement.prototype.click = () => {};
    writeState();
    $('export-button').click();
    return [await blob.text(), localStorage.getItem('my-start:v1')];
  });
  for (const text of exported) assert.doesNotMatch(text, /constructivism|"style"/);
});

test('只换风格不算改了配置，没碰过风格就不会盖掉别的标签页刚选的', async () => {
  const page = await browser.open();
  await pick(page, 'constructivism');
  await page.run(() => $('settings-form').requestSubmit());
  await showing(page, 'constructivism');
  assert.equal(await page.run(() => saved()), null);

  // 这边的设置弹窗开着，别的标签页换成了海报，这边只改标题。
  await page.run((key) => {
    $('settings-button').click();
    localStorage.setItem(key, 'poster');
    dispatchEvent(new StorageEvent('storage', { key, newValue: 'poster' }));
    $('setting-title').value = '只改标题';
    $('settings-form').requestSubmit();
  }, KEY);
  await showing(page, 'poster');
  assert.deepEqual(await page.run((key) => [localStorage.getItem(key), saved().preferences.title], KEY), ['poster', '只改标题']);
  assert.deepEqual(page.errors, []);
});

// 用真的鼠标点，脚本里的 click() 不管画面上盖着什么都点得到，查不出来。
test('整页切换的途中，鼠标点什么都立刻生效', async () => {
  for (const style of ['poster', 'constructivism']) {
    const other = style === 'poster' ? 'constructivism' : 'poster';
    const page = await browser.open({ style });
    const click = async (selector) => {
      const [x, y] = await page.run((target) => { const box = document.querySelector(target).getBoundingClientRect(); return [box.left + box.width / 2, box.top + box.height / 2]; }, selector);
      for (const type of ['mousePressed', 'mouseReleased']) await page.call('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
    };
    const cutting = () => page.wait(() => document.activeViewTransition && playing().some((animation) => animation.effect.pseudoElement?.startsWith('::view-transition')));
    await page.run(() => settle());
    await click('#theme-button');
    await cutting();
    await click('#theme-button');
    assert.equal(await page.run(() => saved().preferences.theme), 'auto', style);
    await page.run(async () => { await settle(); $('theme-button').click(); });
    await page.run(async () => { await settle(); $('theme-button').click(); });
    await cutting();
    await click('#search-input');
    assert.equal(await page.run(() => document.activeElement.id), 'search-input', style);

    await page.run(async () => { await settle(); $('settings-button').click(); await settle(); });
    await click(`.style-card:has([value="${other}"])`);
    await cutting();
    await click(`.style-card:has([value="${style}"])`);
    assert.equal(await page.run(() => document.querySelector('.style-card input:checked').value), style);
    await showing(page, style);
    assert.deepEqual(page.errors, []);
  }
});

test('连着点几次只认最后一次，别的标签页换了风格这边也换', async () => {
  const page = await browser.open();
  await page.run(async () => {
    $('settings-button').click();
    for (const name of ['constructivism', 'poster', 'constructivism', 'poster', 'constructivism']) { document.querySelector(`.style-card input[value="${name}"]`).click(); await pause(15); }
  });
  await page.run(() => pause(900));
  assert.deepEqual(await shown(page), CONSTRUCTIVISM);
  await page.run(() => $('settings-dialog').close());
  await showing(page, 'poster');

  const tell = (style) => page.run((key, newValue) => dispatchEvent(new StorageEvent('storage', { key, newValue })), KEY, style);
  await tell('constructivism');
  await showing(page, 'constructivism');
  await tell(null);
  await showing(page, 'poster');
  assert.deepEqual(await shown(page), POSTER);
  assert.deepEqual(page.errors, []);
});

test('换回海报后，时钟、猫和收藏都不留构成主义的痕迹', async () => {
  const page = await browser.open({ style: 'constructivism' });
  await page.run(async () => { pickCategory('all'); await settle(); });
  await pick(page, 'poster');
  await showing(page, 'poster');
  assert.deepEqual(await page.run(() => [document.querySelectorAll('.digit, .tab-block, .table-cover, .is-moving').length, document.documentElement.dataset.cat ?? null, document.querySelector('.style-art').checkVisibility(), playing().filter((animation) => animation instanceof CSSAnimation && !animation.effect.target.closest('.style-card')).length]), [0, null, false, 0]);
});
