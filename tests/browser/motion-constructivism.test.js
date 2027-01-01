/* 构成主义的动效：每种操作都看得到过程、各有各的动作，连续操作不留残影，减少动态效果时全部停掉。 */
import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { createDefaultState } from '../../shared/state.js';
import { launch, WATCH_LONGEST } from './harness.js';

let browser;
before(async () => { browser = await launch(); });
after(() => browser.close());

// 每帧读一次，看一段时间里出现过几种不同的画面。
const SAMPLE = `
  window.sample = async (ms, read) => { const seen = []; for (const end = performance.now() + ms; performance.now() < end;) { seen.push(read()); await new Promise(requestAnimationFrame); } return seen; };
  window.kinds = (list) => new Set(list.map(String)).size;
  window.height = (selector) => document.querySelector(selector).getBoundingClientRect().height;
  // 时钟每秒都在换字，不算。
  window.leftovers = () => document.querySelectorAll('.table-cover, .is-leaving, .is-moving, .is-rolling').length;
`;
// 假的历史接口，让「最近」里有五个图标。
const HISTORY = "window.chrome = { history: { search: async () => ['github.com', 'www.zhihu.com', 'x.com', 'www.youtube.com', 'claude.ai'].map((host, i) => ({ url: 'https://' + host + '/', lastVisitTime: 9 - i })), onVisitRemoved: { addListener() {} } } };";

const many = createDefaultState();
many.bookmarks = Array.from({ length: 200 }, (_, i) => ({ ...many.bookmarks[i % 14], id: `many-${i}`, name: `${many.bookmarks[i % 14].name} ${i}`, category: many.categories[i % 7].id }));

async function openPage(options = {}) {
  const page = await browser.open({ style: 'constructivism', ...options, script: SAMPLE + HISTORY + WATCH_LONGEST + (options.script ?? '') });
  await page.run(() => settle());
  return page;
}
const pickStyle = async (page, style) => {
  await page.run((name) => { $('settings-button').click(); document.querySelector(`.style-card input[value="${name}"]`).click(); $('settings-form').requestSubmit(); }, style);
  await page.wait((name) => document.documentElement.dataset.style === name && !document.documentElement.dataset.cut, style);
  await page.run(() => settle());
};
const finish = async (page) => {
  assert.equal(await page.run(async () => { await settle(); return leftovers(); }), 0, '留下了残影');
  const longest = await page.run(() => window.longest);
  assert.ok(longest.ms > 0 && longest.ms <= 600, `最长的是 ${JSON.stringify(longest)}`);
  assert.deepEqual(page.errors, []);
};

test('打开页面：红楔和猫从搜索右端推开，中途按键直接到位，分组条的渐隐还在', async () => {
  const crowded = createDefaultState();
  crowded.categories.push(...Array.from({ length: 13 }, (_, i) => ({ id: `more-${i}`, name: `后来加的分组 ${i}` })));
  const page = await browser.open({ style: 'constructivism', state: crowded, script: SAMPLE });
  await page.wait(() => $('style-art').classList.contains('is-arriving'));
  const look = () => page.run(() => [$('style-art').getAnimations().filter(({ playState }) => playState === 'running').length, getComputedStyle($('categories')).getPropertyValue('--fade')]);
  assert.deepEqual(await look(), [1, '36px']);
  await page.press('Shift');
  await page.run(() => frames2());
  assert.deepEqual(await look(), [0, '36px']);
  assert.equal(await page.run(() => document.querySelector('.cat img').naturalWidth > 0), true);
  assert.deepEqual(page.errors, []);
});

test('换分组：黑块滑到新标签，红刃斜着切过表格，方向跟着点的方向，新格子第一刻就能点', async () => {
  const page = await openPage({ state: many });
  const seen = await page.run(async () => {
    const tabs = [...document.querySelectorAll('#categories button')];
    const block = () => getComputedStyle(document.querySelector('.tab-block')).clipPath;
    const blade = () => document.querySelector('.table-blade')?.getBoundingClientRect().left ?? null;
    tabs[6].click();
    const last = tiles().at(-1);
    const box = last.getBoundingClientRect();
    const clickable = last.contains(document.elementFromPoint(box.left + 60, box.top + 20));
    const right = await sample(600, () => [block(), blade()]);
    tabs[2].click();
    const left = (await sample(600, blade)).filter((x) => x !== null);
    const edges = block().match(/-?[\d.]+/g).map(Number);
    const blades = right.map(([, x]) => x).filter((x) => x !== null);
    return { clickable, blocks: kinds(right.map(([shape]) => shape)), blades: kinds(blades), toRight: blades.at(-1) > blades[0], toLeft: left.at(-1) < left[0],
      off: Math.max(Math.abs(edges[0] - tabs[2].offsetLeft), Math.abs(edges[2] - tabs[2].offsetLeft - tabs[2].offsetWidth)) };
  });
  assert.ok(seen.clickable && seen.blocks > 8 && seen.blades > 8 && seen.toRight && seen.toLeft && seen.off < 1, JSON.stringify(seen));
  assert.deepEqual(await page.run(async () => {
    for (const id of ['dev', 'ai', 'tools', 'learn', 'fun', 'all']) { pickCategory(id); await pause(60); }
    await settle();
    return [document.querySelector('#categories [aria-pressed="true"]').textContent, tiles().length, $('bookmark-grid').querySelectorAll('.site-logo').length];
  }), ['全部', 10, 10]);
  await finish(page);
});

test('同一个网站在新旧两组里都有时，旧的那格也还有图标', async () => {
  const page = await openPage();
  assert.deepEqual(await page.run(async () => {
    pickCategory('all'); await settle(); pickCategory('dev'); await frames2();
    const without = (list) => [...list].filter((tile) => !tile.querySelector('.site-logo')).length;
    return [document.querySelectorAll('.table-cover .bookmark').length, without(document.querySelectorAll('.table-cover .bookmark')), without(tiles())];
  }), [10, 0, 0]);
  await finish(page);
});

test('边搜边过滤：打字时格子不挪也不互相压住，不匹配的切空，没显示的结果补进空格，停手才并拢', async () => {
  const page = await openPage({ state: many });
  const seen = await page.run(async () => {
    pickCategory('dev'); await settle();
    const grid = $('bookmark-grid');
    const cells = () => [...grid.children].map((cell) => cell.getBoundingClientRect());
    const apart = () => { const all = cells(); return all.every((a, i) => all.slice(i + 1).every((b) => a.right - b.left < 2 || b.right - a.left < 2 || a.bottom - b.top < 2 || b.bottom - a.top < 2)); };
    // 结果比原来多时，多的排在后面，原来那几格的位置不变。
    const count = grid.children.length;
    const places = () => cells().slice(0, count).map(({ left, top }) => `${left | 0},${top | 0}`).join(' ');
    const start = places();
    const typed = [];
    for (const text of ['g', 'gi', 'git', 'github 1']) { await search(text); const frames = await sample(150, () => [places() === start, apart()]); typed.push([frames.every(([still]) => still), frames.every(([, clear]) => clear)].join()); }
    const holding = { blanks: grid.querySelectorAll('.is-cut').length, names: tileNames() };
    const heights = kinds(await sample(900, () => height('#bookmark-grid') | 0));
    await settle();
    const found = tileNames();
    return { typed, holding, heights, found, left: grid.querySelectorAll('.is-cut, .is-moving, .is-filtering').length, marked: tiles().every((tile) => tile.classList.contains('is-hit')) };
  });
  assert.deepEqual(seen.typed, Array(4).fill('true,true'));
  assert.ok(seen.holding.blanks > 0 && seen.heights > 3, JSON.stringify(seen));
  assert.deepEqual([...seen.holding.names].sort(), [...seen.found].sort());
  assert.deepEqual(seen.found, await page.run(async () => { const { filterBookmarks, sortBookmarks } = await import('/src/search.js'); return sortBookmarks(filterBookmarks(saved()?.bookmarks ?? [], 'all', 'github 1')).map(({ name }) => name); }));
  assert.deepEqual([seen.left, seen.marked], [0, true]);

  // 清空时马上还原，不等停手；等着并拢的时候换分组，不留空格。
  assert.deepEqual(await page.run(async () => {
    const grid = $('bookmark-grid');
    await search(''); const back = [tiles().length, grid.classList.contains('is-filtering'), grid.querySelectorAll('.is-hit').length];
    await settle(); await search('git'); await pause(60); pickCategory('learn'); await pause(600); await settle();
    return [back, grid.querySelectorAll('.is-cut, .is-hit').length, grid.children.length === tiles().length];
  }), [[10, false, 0], 0, true]);
  await page.run(async () => { for (const text of ['gi', 'g', 'gi', 'git', '']) { await search(text); await pause(35); } });
  await finish(page);
});

test('展开一行行拉出，收起往上卷，下面的内容跟着走不跳', async () => {
  const page = await openPage();
  const seen = await page.run(async () => {
    pickCategory('all'); await settle();
    const top = () => document.querySelector('.m-quote').getBoundingClientRect().top;
    const start = top();
    const run = async () => { const before = top(); $('bookmark-toggle').click(); const frames = [before, ...await sample(520, top)]; return [kinds(frames.map(Math.round)), Math.max(...frames.slice(1).map((y, i) => Math.abs(y - frames[i])))]; };
    const open = await run();
    const total = Math.abs(top() - start);
    const shut = await run();
    await settle();
    return { open, shut, total, back: Math.abs(top() - start) };
  });
  assert.ok(seen.open[0] > 5 && seen.shut[0] > 5 && seen.back < 1, JSON.stringify(seen));
  // 一帧走完大半段路程就是硬切。
  assert.ok(seen.open[1] < seen.total * .7 && seen.shut[1] < seen.total * .7, JSON.stringify(seen));
  await finish(page);
});

test('编辑、移除、撤销和完成各有各的动作', async () => {
  const page = await openPage();
  const count = (name) => document.querySelectorAll(`#bookmark-grid > .${name}`).length;
  const seen = await page.evaluate(`(async () => {
    const count = ${count};
    const names = (node) => node.getAnimations({ subtree: true }).map((animation) => animation.animationName);
    const seen = {};
    pickCategory('all'); await settle();
    $('edit-button').click(); seen.edit = names(tiles()[0]); await settle();
    const key = tiles()[0].dataset.key;
    tiles()[0].click(); $('delete-bookmark').click(); $('delete-bookmark').click();
    seen.remove = [count('is-removed'), count('is-moving') > 0]; await settle();
    $('toast-action').click();
    seen.undo = [count('is-placed'), count('is-moving') > 0, tiles()[0].dataset.key === key]; await settle();
    $('edit-button').click(); seen.done = $('bookmark-grid').classList.contains('is-leaving-edit');
    await pause(900);
    return { ...seen, left: $('bookmark-grid').className, label: $('edit-label').textContent };
  })()`);
  assert.ok(seen.edit.includes('dash') && seen.edit.includes('push-in'), JSON.stringify(seen));
  assert.deepEqual([seen.remove, seen.undo, seen.done, seen.left, seen.label], [[1, true], [1, true, true], true, 'bookmark-grid', '编辑']);
  await finish(page);
});

test('新网站存到了别的分组，整张表当作换分组来切', async () => {
  const page = await openPage();
  assert.equal(await page.run(async () => {
    pickCategory('dev'); await settle(); $('bookmark-toggle').click(); await settle();
    document.querySelector('.bookmark-add').click();
    $('bookmark-name').value = '新网站'; $('bookmark-url').value = '192.168.1.1'; $('bookmark-category').value = 'fun'; $('bookmark-form').requestSubmit();
    return document.querySelector('#categories [aria-pressed="true"]').textContent + document.querySelectorAll('.table-blade').length;
  }), '娱乐1');
  await finish(page);
});

test('搜索框、时钟、弹窗、提示条、专注和刷新都看得到过程', async () => {
  const page = await openPage();
  const seen = await page.run(async () => {
    const style = (selector, name) => () => getComputedStyle(document.querySelector(selector))[name];
    const wedge = () => getComputedStyle(document.querySelector('.wedge path')).d;
    const seen = {};
    const note = async (name, ms, read) => { seen[name] = kinds(await sample(ms, read)); };
    $('search-input').focus(); await note('聚焦搜索', 300, wedge);
    $('search-input').value = 'a'; $('search-input').dispatchEvent(new Event('input')); await note('有字可搜', 320, style('.search-submit', 'backgroundPosition'));
    $('search-input').value = ''; $('search-input').dispatchEvent(new Event('input')); $('search-input').blur(); await settle();
    await note('秒', 1200, () => document.querySelector('#clock-seconds .digit:last-child').firstElementChild.getAnimations()[0]?.currentTime);
    $('settings-button').click(); await note('打开弹窗', 440, style('#settings-dialog', 'clipPath'));
    $('setting-seconds').click(); await note('勾选', 260, style('#setting-seconds', 'backgroundPosition'));
    $('settings-dialog').close(); await note('关上弹窗', 240, style('#settings-dialog', 'clipPath'));
    $('history-refresh').click(); await pause(30);
    await note('刷新最近', 480, () => [...document.querySelectorAll('#history-list .site-logo')].map((logo) => getComputedStyle(logo).clipPath));
    $('focus-button').click(); await note('专注', 340, () => height('.m-recent')); await settle(); seen.hidden = getComputedStyle(document.querySelector('.m-recent')).display;
    $('focus-button').click(); await note('退出专注', 340, () => height('.m-recent'));
    $('search-engine').value = 'bing'; $('search-engine').dispatchEvent(new Event('change')); await note('换引擎', 240, () => getComputedStyle(document.querySelector('#search-engine selectedcontent')).clipPath);
    return seen;
  });
  const { hidden, ...steps } = seen;
  assert.equal(hidden, 'none');
  assert.deepEqual(Object.entries(steps).filter(([, count]) => count < 5), []);
  await finish(page);
});

test('警告出现时把页面平滑推下去，红楔一直跟着搜索框', async () => {
  const page = await openPage();
  const frames = await page.run(async () => {
    $('sync-warning').textContent = '服务器和本机都有不同配置，已暂停自动同步。';
    $('sync-warning').hidden = false;
    return sample(500, () => [document.querySelector('.m-search').getBoundingClientRect().top, Number(document.querySelector('.wedge path').getAttribute('d').match(/-?[\d.]+/g)[1])]);
  });
  assert.ok(new Set(frames.map(([y]) => Math.round(y))).size > 4, '页面是一下子跳下去的');
  const [search, wedge] = frames.at(-1);
  assert.ok(Math.abs(search - wedge) < .2, `红楔差了 ${search - wedge} 像素`);
  await finish(page);
});

test('换深浅色是一道斜刃横切，方向相反，猫跟着换；换风格各有各的转场', async () => {
  const page = await openPage();
  const watch = (go) => page.evaluate(`(async () => {
    const root = document.documentElement;
    const names = new Set();
    (${go})();
    for (const end = performance.now() + 2000; performance.now() < end;) {
      for (const { animationName, effect } of document.getAnimations()) if (effect.pseudoElement?.startsWith('::view-transition') && !animationName.startsWith('-ua')) names.add(animationName);
      if (names.size && !root.dataset.cut) break;
      await new Promise(requestAnimationFrame);
    }
    return [[...names].sort().join(), root.dataset.theme, root.dataset.style, document.querySelector('.cat img').getAttribute('src')];
  })()`);
  assert.deepEqual(await watch(() => $('theme-button').click()), ['blade-right,cut-right', 'dark', 'constructivism', 'art/diamond.webp']);
  await page.run(() => { $('settings-button').click(); $('setting-theme').value = 'light'; });
  assert.deepEqual(await watch(() => $('settings-form').requestSubmit()), ['blade-left,cut-left', 'light', 'constructivism', 'art/graphite.webp']);
  await page.run(async () => { await settle(); $('settings-button').click(); await settle(); });
  assert.deepEqual((await watch(() => document.querySelector('.style-card input[value="poster"]').click())).slice(0, 3), ['print-in', 'light', 'poster']);
  assert.deepEqual((await watch(() => document.querySelector('.style-card input[value="constructivism"]').click())).slice(0, 3), ['blade-right,cut-right', 'light', 'constructivism']);
  await page.run(() => $('settings-dialog').close());

  // 连着点只认最后一次。
  assert.deepEqual(await page.run(async () => {
    await pause(900); await settle();
    for (let i = 0; i < 4; i += 1) { $('theme-button').click(); await pause(40); }
    await pause(900); await settle();
    return [saved().preferences.theme, document.documentElement.dataset.theme, document.documentElement.dataset.cut ?? null];
  }), ['dark', 'dark', null]);
  await finish(page);
});

// 数猫身边那块画布重画了几次，再把画面压成一个字符串，好比较动没动。
const CARBON = `
  window.drawn = 0;
  { const { clearRect } = CanvasRenderingContext2D.prototype; CanvasRenderingContext2D.prototype.clearRect = function (...box) { if (this.canvas.className === 'carbon') drawn += 1; clearRect.apply(this, box); }; }
  window.drawnIn = async (ms) => { const before = drawn; await pause(ms); return drawn - before; };
  // 数画布那个循环预约了几帧、画布的宽重设了几次。
  window.ticks = window.resized = 0;
  { const ask = requestAnimationFrame; window.requestAnimationFrame = (run) => { if (run.name === 'tick') ticks += 1; return ask(run); }; }
  { const width = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'width'); Object.defineProperty(HTMLCanvasElement.prototype, 'width', { ...width, set(value) { if (this.className === 'carbon') resized += 1; width.set.call(this, value); } }); }
  window.carbon = () => document.querySelector('.carbon');
`;
const mouse = (page, type, x, y) => page.call('Input.dispatchMouseEvent', { type, x, y, ...(type === 'mouseMoved' ? {} : { button: 'left', clickCount: 1 }) });

test('猫身边的图形一直在动，一秒约三十次；换深浅色和窗口大小时跟着换，不该动的时候停住', async () => {
  const page = await openPage({ state: many, script: CARBON });
  const moving = await page.run(async () => { await pause(300); const first = carbon().toDataURL(); return [await drawnIn(1000), carbon().toDataURL() !== first]; });
  assert.ok(moving[0] >= 15 && moving[0] <= 32 && moving[1], JSON.stringify(moving));

  // 猫跟着鼠标往反方向挪。
  const shift = () => page.run(() => parseFloat(document.querySelector('.cat img').style.translate));
  await mouse(page, 'mouseMoved', 1430, 450); await page.run(() => pause(700));
  const right = await shift();
  await mouse(page, 'mouseMoved', 10, 450); await page.run(() => pause(700));
  assert.ok(right < -3 && await shift() > 3, `${right}`);

  // 画布上最常见的颜色是墨色，深浅色各不相同。
  const ink = () => page.run(() => { const { width, height } = carbon(); const { data } = carbon().getContext('2d').getImageData(0, 0, width, height); const counts = {}; for (let i = 0; i < data.length; i += 4) if (data[i + 3] === 255) { const key = data.slice(i, i + 3).join(); counts[key] = (counts[key] ?? 0) + 1; } return Object.keys(counts); });
  assert.ok((await ink()).includes('20,20,20'));
  await page.run(async () => { $('theme-button').click(); await pause(900); await settle(); });
  const dark = await ink();
  assert.ok(dark.includes('242,237,227') && !dark.includes('20,20,20'));
  const width = () => page.run(() => carbon().getBoundingClientRect().width);
  const wide = await width();
  await page.resize(1200, 800); await page.run(() => pause(200));
  assert.ok(await width() < wide);
  await page.resize(1440, 900); await page.run(() => pause(200));

  // 展开后往下滚，画布刚好离开屏幕时就停，连下一帧都不预约。
  assert.deepEqual(await page.run(async () => { pickCategory('all'); $('bookmark-toggle').click(); await settle(); scrollTo(0, innerHeight); await pause(150); const before = ticks; const count = [await drawnIn(300), ticks - before]; scrollTo(0, 0); await pause(150); return count; }), [0, 0]);
  assert.ok(await page.run(() => drawnIn(400)) > 5);
  await page.media({ 'prefers-reduced-motion': 'reduce' });
  assert.equal(await page.run(async () => { await pause(300); return drawnIn(400); }), 0);
  assert.ok((await ink()).length > 0, '减少动态时应该留一张静止的');
  await page.media({});
  // 竖窗口里猫在页脚，展开收藏只是挪位置，不重新分配画布。
  await page.resize(700, 1000);
  assert.ok(await page.run(async () => { await pause(200); $('bookmark-toggle').click(); await settle(); const before = resized; $('bookmark-toggle').click(); await settle(); return resized - before; }) <= 1);
  // 收藏展开着，页脚在屏幕外：上面出现警告把它往下推，只挪位置，不画。
  assert.deepEqual(await page.run(async () => {
    scrollTo(0, 0); await pause(200);
    const [before, top] = [drawn, carbon().style.top];
    $('sync-warning').textContent = '服务器同步暂不可用。'; $('sync-warning').hidden = false; await settle(); await pause(100);
    const moved = carbon().style.top !== top;
    $('sync-warning').hidden = true; await settle();
    return [moved, drawn - before];
  }), [true, 0]);
  await page.resize(1440, 900);
  await pickStyle(page, 'poster');
  assert.deepEqual(await page.run(async () => [carbon().hidden, await drawnIn(400)]), [true, 0]);
  assert.deepEqual(page.errors, []);
});

test('打开页面后闪一次，点猫再闪，点左边的内容不闪；按键跳过入场就不闪', async () => {
  const page = await browser.open({ style: 'constructivism', script: SAMPLE + WATCH_LONGEST });
  const flashing = () => page.run(() => document.querySelector('.spark').classList.contains('is-flashing'));
  await page.wait(() => document.querySelector('.spark').classList.contains('is-flashing'));
  await page.run(() => settle());
  assert.equal(await flashing(), false);
  for (const [x, y, lit] of [[1200, 700, true], [300, 760, false]]) {
    await mouse(page, 'mousePressed', x, y); await mouse(page, 'mouseReleased', x, y);
    assert.equal(await flashing(), lit, `点 ${x},${y}`);
    await page.run(() => settle());
  }
  await finish(page);

  // 闪到一半打开减少动态，以后关掉时不会自己再闪。
  await mouse(page, 'mousePressed', 1200, 700); await mouse(page, 'mouseReleased', 1200, 700);
  assert.equal(await flashing(), true);
  await page.media({ 'prefers-reduced-motion': 'reduce' }); await page.run(() => pause(100));
  await page.media({}); await page.run(() => pause(50));
  assert.equal(await flashing(), false);

  // 竖窗口里猫在页脚，打开时同样闪一次，点猫也闪。
  const tall = await browser.open({ style: 'constructivism', width: 700, height: 1000 });
  const lit = () => document.querySelector('.spark').classList.contains('is-flashing');
  await tall.wait(lit);
  await tall.run(async () => { await settle(); scrollTo(0, 1e6); });
  assert.equal(await tall.run(lit), false);
  for (const type of ['mousePressed', 'mouseReleased']) await mouse(tall, type, 560, 800);
  assert.equal(await tall.run(lit), true);

  const hurried = await browser.open({ style: 'constructivism' });
  await hurried.wait(() => $('style-art').classList.contains('is-arriving'));
  await hurried.press('Shift');
  assert.equal(await hurried.run(async () => { await pause(300); return document.querySelector('.spark').classList.contains('is-flashing'); }), false);
});

test('出处牌排在左栏最后，不多占高度；指到和键盘选中都推出说明，移到说明上也不收', async () => {
  const page = await openPage({ state: many });
  const look = () => page.run(() => {
    const [tile, note, search, recent, quote] = ['.credit-tile', '.credit-note', '.m-search', '.m-recent', '.m-quote'].map((selector) => document.querySelector(selector).getBoundingClientRect());
    const words = document.createRange();
    words.selectNodeContents(document.querySelector('.credit-note'));
    const text = words.getBoundingClientRect();
    return {
      left: Math.abs(tile.left - search.left) < 1, place: tile.top >= quote.bottom + 8 ? '名言下面' : tile.right < quote.left && tile.top >= recent.bottom + 8 ? '名言左边' : '压住了',
      shown: getComputedStyle(document.querySelector('.credit-note')).visibility === 'visible', fits: note.right <= innerWidth && text.top >= note.top && text.bottom <= note.bottom,
      covered: note.top < recent.bottom, height: document.documentElement.scrollHeight, x: tile.left + 32, y: tile.top + 32,
    };
  });
  // 常用窗口里在名言下面，矮窗口里在名言左边，都不让页面滚动。竖窗口里猫在页脚，页面本来就比窗口高。
  for (const [width, height, place] of [[1920, 1080, '名言下面'], [1512, 855, '名言下面'], [1440, 830, '名言下面'], [1440, 829, '名言左边'], [1440, 780, '名言左边'], [1300, 890, '名言下面'], [1280, 800, '名言左边'], [900, 800, '名言左边'], [768, 1100, '名言下面'], [640, 900, '名言下面']]) {
    await page.resize(width, height); await page.run(async () => { await pause(100); await settle(); });
    const size = `${width}×${height}`;
    const { left, place: now, fits, covered, height: tall } = await look();
    assert.deepEqual({ left, now, fits, covered }, { left: true, now: place, fits: true, covered: false }, size);
    if (width > height) assert.equal(tall, height, `${size} 多出了滚动条`);
    // 收藏展开再收起，页面高度要回到原来。宽窗口都一样，只看一个。
    if (width > height && width !== 1280) continue;
    await page.run(async () => { pickCategory('all'); await settle(); });
    const before = (await look()).height;
    await page.run(async () => { $('bookmark-toggle').click(); await settle(); });
    const open = await look();
    assert.ok(open.height > before && open.left && open.place === place, `${size} 展开后 ${JSON.stringify(open)}`);
    await page.run(async () => { $('bookmark-toggle').click(); await settle(); await pause(100); });
    assert.equal((await look()).height, before, `${size} 收起后页面没有缩回来`);
  }

  for (const [width, height] of [[1512, 855], [1280, 800]]) {
    await page.resize(width, height); await page.run(async () => { await pause(100); await settle(); });
    const { x, y, shown } = await look();
    assert.equal(shown, false);
    for (const [move, on] of [[0, true], [160, true], [700, false]]) {
      await mouse(page, 'mouseMoved', x + move, y); await page.run(() => settle());
      assert.equal((await look()).shown, on, `${width}×${height} 往右移 ${move}`);
      // 名言在牌子右边时让开，不从说明后面露出半截。
      if (width === 1280) assert.equal(await page.run(() => getComputedStyle(document.querySelector('.m-quote')).clipPath), on ? 'inset(0px 0px 0px 100%)' : 'inset(0px)');
    }
  }
  await page.run(() => $('history-refresh').focus()); await page.press('Tab', 9); await page.run(() => settle());
  assert.equal((await look()).shown, true);
  const link = await page.run(() => [document.activeElement.href, document.activeElement.getAttribute('aria-label'), document.querySelector('.credit-note').textContent]);
  assert.equal(link[0], 'https://github.com/ricedebucat-glitch/h5-wallpapers');
  for (const text of link.slice(1)) for (const part of ['PROJECT CARBON · C06', 'RiceDebuCat', '改动后使用', '不可商用']) assert.ok(text.includes(part), `${text} 里没有 ${part}`);

  await page.resize(500, 900); await page.run(() => pause(100));
  assert.equal(await page.run(() => $('cat-credit').hidden), true);
  await page.resize(1440, 900);
  await pickStyle(page, 'poster');
  assert.equal(await page.run(() => $('cat-credit').checkVisibility()), false);
  await finish(page);
});

test('悬停和按下时，字和图标都不移动', async () => {
  const page = await openPage();
  const moved = [];
  for (const selector of ['.bookmark:nth-child(2)', '#categories button:nth-child(3)', '#settings-button', '#edit-button', '.search-submit', '.history-link']) {
    const read = () => page.run((target) => { const node = document.querySelector(target); const range = document.createRange(); range.selectNodeContents(node.querySelector('.site-name') ?? node); const text = range.getBoundingClientRect(); const box = node.getBoundingClientRect(); return [text.left, text.top, box.left + box.width / 2, box.top + box.height / 2]; }, selector);
    const mouse = (type, x, y, button) => page.call('Input.dispatchMouseEvent', { type, x, y, button, clickCount: button ? 1 : 0 });
    const [left, top, x, y] = await read();
    await mouse('mouseMoved', x, y); await page.run(() => pause(320));
    const hover = await read();
    await mouse('mousePressed', x, y, 'left'); await page.run(() => pause(80));
    const down = await read();
    await mouse('mouseMoved', 5, 890); await mouse('mouseReleased', 5, 890, 'left');
    for (const [label, now] of [['悬停', hover], ['按下', down]]) if (Math.abs(now[0] - left) > .1 || Math.abs(now[1] - top) > .1) moved.push(`${selector} ${label}`);
  }
  assert.deepEqual(moved, []);
  assert.deepEqual(page.errors, []);
});

test('「最近」的图标指到时，在实底上反色显示', async () => {
  const page = await openPage();
  const [x, y] = await page.run(() => { const box = document.querySelector('.history-link').getBoundingClientRect(); return [box.left + box.width / 2, box.top + box.height / 2]; });
  await page.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  assert.deepEqual(await page.run(async () => { await settle(); return [...document.querySelectorAll('.history-link img')].map((image) => getComputedStyle(image).filter.includes('invert(1)')); }), [true, false, false, false, false]);
});

test('系统减少动态效果时不播任何动效，内容直接到位', async () => {
  const page = await browser.open({ style: 'constructivism' });
  await page.media({ 'prefers-reduced-motion': 'reduce' });
  await page.load();
  const running = await page.run(async () => {
    const counts = {};
    const note = async (name) => { await frames2(); counts[name] = playing().length; };
    await note('打开');
    await search('g'); await note('搜索');
    await search(''); pickCategory('dev'); await note('切分组');
    $('bookmark-toggle').click(); await note('展开');
    $('edit-button').click(); await note('编辑');
    $('settings-button').click(); await note('开弹窗');
    document.querySelector('.style-card input[value="poster"]').click(); await pause(200); await note('换风格');
    $('settings-dialog').close(); await pause(200); await note('关弹窗');
    $('theme-button').click(); await pause(150); await note('换外观');
    $('focus-button').click(); await note('专注');
    counts['外观没换'] = Number(document.documentElement.dataset.theme !== 'dark');
    return Object.entries(counts).filter(([, count]) => count);
  });
  assert.deepEqual(running, []);

  // 下拉只有真的点下去才会展开。
  const [x, y] = await page.run(() => { const box = document.querySelector('.engine-picker').getBoundingClientRect(); return [box.left + 20, box.top + box.height / 2]; });
  for (const type of ['mousePressed', 'mouseReleased']) await page.call('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
  assert.deepEqual(await page.run(async () => { await frames2(); return [document.querySelector('.engine-picker').matches(':open'), playing().length]; }), [true, 0]);
  assert.deepEqual(page.errors, []);
});

test('动画播到一半时打开减少动态效果，不留下旧的收藏格和空格，也不再滑动', async () => {
  const page = await openPage({ state: many });
  for (const [act, started] of [
    [() => search('github 1'), () => document.querySelector('.is-filtering')],
    [() => { $('search-input').value = ''; $('search-input').dispatchEvent(new Event('input')); $('edit-button').click(); document.querySelector('[aria-label^="编辑 "]').click(); $('delete-bookmark').click(); $('delete-bookmark').click(); }, () => document.querySelector('.is-removed')],
  ]) {
    await page.run(act);
    await page.wait(started);
    await page.media({ 'prefers-reduced-motion': 'reduce' });
    const filtering = await page.run(() => $('bookmark-grid').classList.contains('is-filtering'));
    const moved = await page.run(async () => { const counts = await sample(700, () => document.querySelectorAll('.is-moving').length); return Math.max(...counts); });
    assert.equal(await page.run(() => document.querySelectorAll('.is-leaving, .is-cut, .is-filtering').length), 0);
    if (filtering) assert.equal(moved, 0);
    await page.media({});
    await page.run(() => settle());
  }
  assert.deepEqual(page.errors, []);
});
