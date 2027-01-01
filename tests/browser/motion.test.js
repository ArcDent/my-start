/* 海报的动效：入场、表格重排、切换深浅色，以及连续操作后不留残影、减少动态效果时全部停掉。 */
import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { launch, sleep, WATCH_LONGEST } from './harness.js';

let browser;
before(async () => { browser = await launch(); });
after(() => browser.close());

test('打开页面时线条画出、格子依次上墨，按任意键直接跳到结尾', async () => {
  const page = await browser.open();
  const playing = await page.run(() => document.getAnimations().map((animation) => animation.animationName));
  for (const name of ['draw-x', 'draw-y', 'ruler-in', 'rise-in', 'line-pass']) assert.ok(playing.includes(name), name);
  assert.deepEqual(await page.run(() => document.querySelector('.m-recent').getAnimations().map((animation) => animation.animationName)), ['ruler-in']);
  await page.press('Shift');
  // 时钟每秒走一格，刻度尺的过渡不算入场。
  assert.deepEqual(await page.run(() => document.getAnimations().filter(({ playState, effect }) => playState === 'running' && !effect.target.matches('.clock-face')).map((animation) => animation.animationName || animation.transitionProperty)), []);
});

test('搜索时不匹配的在原地抹掉，停手后才并拢，清空马上还原，进出编辑时逐格换线', async () => {
  const page = await browser.open();
  const marks = () => page.run(() => Object.fromEntries(['is-entering', 'is-leaving', 'is-reruled', 'is-cut', 'is-back', 'is-hit'].map((name) => [name, document.querySelectorAll(`#bookmark-grid > .${name}`).length])));
  await page.run(async () => { await settle(); pickCategory('all'); await settle(); await search('git'); });
  const none = { 'is-entering': 0, 'is-leaving': 0, 'is-reruled': 0, 'is-cut': 0, 'is-back': 0, 'is-hit': 0 };
  assert.deepEqual(await marks(), { ...none, 'is-cut': 9, 'is-hit': 1 });
  await page.run(async () => { await settle(); });
  assert.deepEqual([await marks(), await page.run(() => tileNames())], [{ ...none, 'is-hit': 1 }, ['GitHub']]);
  await page.run(async () => { await search(''); });
  assert.deepEqual(await marks(), { ...none, 'is-back': 9 });

  // 一行没排满时是居中的，多出来的结果另起一行，原来的两格不动；并拢后，键盘选中的那格还选着。
  assert.deepEqual(await page.run(async () => {
    await settle(); pickCategory('learn'); await settle();
    const at = () => tiles().slice(0, 2).map((tile) => { const { left, top } = tile.getBoundingClientRect(); return [left, top].join(); }).join(' ');
    const before = at();
    await search('h'); await pause(60);
    const still = at() === before;
    const chosen = tiles()[1]; chosen.focus();
    await settle();
    return [still, tiles().length > 2, document.activeElement === chosen, document.querySelectorAll('.filter-break').length];
  }), [true, true, true, 0]);
  // 回到空的分组时，清空搜索也马上还原。
  assert.deepEqual(await page.run(async () => {
    await search(''); pickCategory('intranet'); await settle(); await search('git'); await settle(); await search('');
    return [$('bookmark-grid').children.length, $('bookmark-grid').classList.contains('is-filtering')];
  }), [0, false]);

  await page.run(async () => { await settle(); pickCategory('learn'); await settle(); $('edit-button').click(); });
  assert.deepEqual(await marks(), { ...none, 'is-entering': 1, 'is-reruled': 2 });
  assert.deepEqual(await page.run(() => [...$('edit-button').children].map((node) => node.getAnimations().length > 0)), [true, true]);
  await page.run(() => $('edit-button').click());
  assert.deepEqual(await marks(), { ...none, 'is-leaving': 1, 'is-reruled': 2 });
});

test('很快来回切换分组时，正在抹掉的格子仍有图标，名称不会往左跳', async () => {
  const page = await browser.open();
  assert.deepEqual(await page.run(async () => {
    await settle(); pickCategory('dev'); await pause(40); pickCategory('learn'); await pause(40); pickCategory('dev'); await frames2();
    const leaving = [...document.querySelectorAll('#bookmark-grid > .is-leaving')];
    return [leaving.length > 2, leaving.filter((tile) => !tile.querySelector('.site-logo')).length, tiles().filter((tile) => !tile.querySelector('.site-logo')).length];
  }), [true, 0, 0]);
});

test('第一次搜索等拼音库时连续输入，只画一次，进场动画不被打断', async () => {
  const page = await browser.open();
  const type = (values) => page.run(async (list) => {
    await settle();
    let draws = 0;
    const observer = new MutationObserver((records) => { draws += records.some((record) => [...record.addedNodes].some((node) => node.dataset.key)); });
    observer.observe($('bookmark-grid'), { childList: true });
    for (const value of list) { $('search-input').value = value; $('search-input').dispatchEvent(new Event('input')); }
    const { loadPinyin } = await import('/src/search.js');
    await loadPinyin(); await frames2();
    return [draws, tileNames(), document.querySelectorAll('#bookmark-grid > .is-back').length];
  }, values);
  assert.deepEqual(await type(['g', 'gi', 'git']), [1, ['GitHub'], 1]);
  const other = await browser.open();
  assert.deepEqual(await other.run(async () => {
    await settle();
    $('search-input').value = 'g'; $('search-input').dispatchEvent(new Event('input'));
    pickCategory('dev');
    const { loadPinyin } = await import('/src/search.js');
    await loadPinyin(); await frames2();
    return [tiles().length, document.querySelectorAll('#bookmark-grid > .is-entering').length];
  }), [3, 3]);
});

test('外观按钮让新配色扩散开，换回浅色时收回按钮，结束后不留标记', async () => {
  const page = await browser.open();
  const toggle = () => page.run(async () => {
    const root = document.documentElement;
    $('theme-button').click();
    const seen = { wipe: root.dataset.wipe, from: root.dataset.themeFrom, layers: new Set() };
    while (root.dataset.wipe) {
      for (const { animationName, effect } of document.getAnimations()) if (animationName === 'theme-wipe') seen.layers.add(effect.pseudoElement);
      await new Promise(requestAnimationFrame);
    }
    return [seen.wipe, seen.from, ...seen.layers, root.dataset.theme, root.dataset.themeFrom ?? null];
  });
  await page.run(() => settle());
  assert.deepEqual(await toggle(), ['in', 'light', '::view-transition-new(root)', 'dark', null]);
  await page.media({ 'prefers-color-scheme': 'light' });
  assert.deepEqual(await toggle(), ['out', 'dark', '::view-transition-old(root)', 'light', null]);
  const rapid = await page.run(async () => {
    for (let i = 0; i < 4; i += 1) { $('theme-button').click(); await pause(40); }
    await settle();
    const { theme, themeFrom, wipe } = document.documentElement.dataset;
    return [saved().preferences.theme, theme, themeFrom ?? null, wipe ?? null];
  });
  assert.deepEqual(rapid, ['light', 'light', null, null]);
});

test('连续快速操作后没有残影，单个动效不超过 900 毫秒', async () => {
  // 从第一帧就开始量，入场的动画也算。
  const page = await browser.open({ script: WATCH_LONGEST });
  await page.run(() => settle());
  const intro = await page.run(() => window.longest);
  assert.ok(intro.ms > 0 && intro.ms <= 900, `入场最长的是 ${JSON.stringify(intro)}`);
  // 动画结束后的画面，和不带动画重画一遍的结果逐格比较。
  const settled = async (label) => assert.deepEqual(await page.run(async () => {
    await settle();
    const look = () => {
      const base = $('bookmark-grid').getBoundingClientRect();
      return [Math.round(base.height), ...[...$('bookmark-grid').children].map((tile) => {
        const box = tile.getBoundingClientRect();
        return [tile.dataset.key ?? '正在离开', getComputedStyle(tile).opacity, Math.round(box.left - base.left), Math.round(box.top - base.top)].join();
      })];
    };
    const moved = look();
    applyState(saved());
    const still = look();
    return moved.filter((item, i) => item !== still[i]).concat(moved.length === still.length ? [] : ['格数不同']);
  }), [], label);

  await page.run(async () => { await settle(); $('theme-button').click(); $('theme-button').click(); $('theme-button').click(); await settle(); $('search-input').focus(); });
  for (const letter of 'linux') { await page.type(letter); await sleep(35); }
  for (let i = 0; i < 5; i += 1) { await page.run(() => { $('search-input').value = $('search-input').value.slice(0, -1); $('search-input').dispatchEvent(new Event('input')); }); await sleep(35); }
  await settled('输入再删光');
  await page.run(async () => { for (const id of ['dev', 'ai', 'tools', 'learn', 'fun']) { pickCategory(id); await pause(60); } });
  await settled('连点五个分组');
  await page.run(async () => { pickCategory('all'); await settle(); window.longest = { ms: 0 }; for (let i = 0; i < 5; i += 1) { $('bookmark-toggle').click(); await pause(60); } });
  await settled('连点五次展开');
  const longest = await page.run(() => window.longest);
  assert.ok(longest.ms > 0 && longest.ms <= 900, `最长的是 ${JSON.stringify(longest)}`);
  assert.deepEqual(page.errors, []);
});

test('系统减少动态效果时不播任何动效，内容都看得见', async () => {
  const page = await browser.open();
  await page.media({ 'prefers-reduced-motion': 'reduce' });
  await page.load();
  const running = await page.run(async () => {
    const counts = {};
    const note = async (name) => { await frames2(); counts[name] = document.getAnimations().length; };
    await note('打开');
    await search('g'); await note('搜索');
    await search(''); pickCategory('dev'); await note('切分组');
    $('edit-button').click(); await note('编辑');
    $('settings-button').click(); await note('开弹窗');
    $('settings-dialog').close(); await note('关弹窗');
    $('theme-button').click(); await note('换外观');
    $('focus-button').click(); await note('专注');
    counts['看不见的格子'] = tiles().filter((tile) => getComputedStyle(tile).opacity !== '1').length;
    return Object.entries(counts).filter(([, count]) => count);
  });
  assert.deepEqual(running, []);
});
