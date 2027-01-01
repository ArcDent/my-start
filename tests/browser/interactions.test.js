/* 分组、收藏、搜索、设置和弹窗的操作。两套风格各跑一遍，每个测试各开一个页面，互不影响。 */
import assert from 'node:assert/strict';
import test, { after, before, describe } from 'node:test';
import { createDefaultState, ENGINES, TIMEZONES } from '../../shared/state.js';
import { largestState } from '../unit/largest-state.js';
import { launch, STYLES } from './harness.js';

let browser;
before(async () => { browser = await launch(); });
after(() => browser.close());

// 先收齐，文件末尾再按风格各跑一遍。body 拿到的 open 会带上这一遍的风格。
const cases = [];
const each = (name, body) => cases.push([name, body]);
function check(name, state, body) {
  each(name, async (open) => {
    const page = await open({ state });
    await body(page);
    assert.deepEqual(page.errors, []);
  });
}
const withBookmarks = (count) => {
  const state = createDefaultState();
  state.bookmarks = Array.from({ length: count }, (_, i) => ({ ...state.bookmarks[0], id: `test-${i}`, name: `测试 ${i}`, category: i % 2 ? 'dev' : 'learn' }));
  return state;
};

check('打开时显示学习分组，搜索跨全部分组，清空后回到原分组', null, async (page) => {
  assert.deepEqual(await page.run(() => tileNames()), ['知乎', 'DeepL']);
  assert.equal(await page.run(() => Boolean(document.querySelector('.bookmark-add'))), false);
  for (const [query, name] of [['zhihu', '知乎'], ['xhs', '小红书'], ['blbl', '哔哩哔哩'], ['GitHub', 'GitHub']]) {
    assert.ok((await page.run(async (value) => { await search(value); return tileNames(); }, query)).includes(name), query);
  }
  assert.equal(await page.run(() => document.querySelector('[data-category="all"]').getAttribute('aria-pressed')), 'true');
  assert.deepEqual(await page.run(async () => { await search('not-found'); return [tiles().length, $('empty-state').hidden, $('search-scope').hidden]; }), [0, false, true]);
  assert.deepEqual(await page.run(async () => { await search(''); return tileNames(); }), ['知乎', 'DeepL']);
});

check('快捷键：斜杠聚焦搜索，Esc 清空并离开', null, async (page) => {
  await page.press('/', 191);
  assert.equal(await page.run(() => document.activeElement.id), 'search-input');
  await page.wait(async () => (await import('/src/search.js')).pinyinReady());
  await page.type('xhs');
  assert.deepEqual(await page.run(() => tileNames()), ['小红书']);
  await page.press('Escape');
  assert.deepEqual(await page.run(() => [$('search-input').value, tiles().length, document.activeElement === $('search-input')]), ['', 2, false]);
});

check('收藏多时先显示十个，展开后末尾出现添加入口', withBookmarks(40), async (page) => {
  const look = () => page.run(async () => { await settle(); return [tiles().length, $('bookmark-toggle').getAttribute('aria-expanded'), $('bookmark-toggle-label').textContent, $('bookmark-grid').lastElementChild.classList.contains('bookmark-add')]; });
  assert.deepEqual(await look(), [10, 'false', '展开其余 10 个', false]);
  await page.run(() => $('bookmark-toggle').click());
  assert.deepEqual(await look(), [20, 'true', '收起网站', true]);
  await page.run(() => $('bookmark-toggle').click());
  assert.deepEqual(await look(), [10, 'false', '展开其余 10 个', false]);
  assert.deepEqual(await page.run(async () => { await search('测试'); return [tiles().length, $('bookmark-toggle').hidden, $('search-scope').textContent]; }), [40, true, '全部分类 · 40 个匹配结果']);
});

check('添加、修改、移除网站，移除后可以撤销', null, async (page) => {
  await page.run(() => { $('bookmark-toggle').click(); document.querySelector('.bookmark-add').click(); });
  const submit = (name, url) => page.run((n, u) => { $('bookmark-name').value = n; $('bookmark-url').value = u; $('bookmark-form').requestSubmit(); return $('bookmark-dialog').open; }, name, url);
  assert.equal(await submit('坏网址', 'javascript:alert(1)'), true);
  assert.equal(await page.run(() => $('bookmark-error').hidden), false);
  assert.equal(await submit('<b>路由器</b>', '192.168.1.1/admin'), false);
  const added = await page.run(() => saved().bookmarks.at(-1));
  assert.deepEqual([added.name, added.url, added.category, added.icon], ['<b>路由器</b>', 'http://192.168.1.1/admin', 'learn', '']);
  assert.equal(await page.run(() => document.querySelector('#bookmark-grid b')), null);

  await page.run(() => { $('edit-button').click(); document.querySelector('[aria-label="编辑 知乎"]').click(); });
  assert.equal(await page.run(() => $('bookmark-url').value), 'https://www.zhihu.com/');
  await submit('知乎日报', 'https://www.zhihu.com/daily');
  assert.equal(await page.run(() => saved().bookmarks.find((item) => item.id === 'zhihu').icon), 'zhihu');
  await page.run(() => document.querySelector('[aria-label="编辑 知乎日报"]').click());
  await submit('换了站', 'https://example.org/');
  assert.equal(await page.run(() => saved().bookmarks.find((item) => item.id === 'zhihu').icon), '');

  await page.run(() => { document.querySelector('[aria-label="编辑 换了站"]').click(); $('delete-bookmark').click(); });
  assert.equal(await page.run(() => saved().bookmarks.some((item) => item.id === 'zhihu')), true);
  await page.run(() => $('delete-bookmark').click());
  assert.equal(await page.run(() => saved().bookmarks.some((item) => item.id === 'zhihu')), false);
  await page.run(() => $('toast-action').click());
  assert.equal(await page.run(() => saved().bookmarks.findIndex((item) => item.id === 'zhihu')), createDefaultState().bookmarks.findIndex((item) => item.id === 'zhihu'));
});

check('编辑弹窗开着时别处改了分组，选项跟着换，填好的内容不动', null, async (page) => {
  assert.deepEqual(await page.run(() => {
    writeState();
    $('edit-button').click(); document.querySelector('[aria-label="编辑 知乎"]').click();
    $('bookmark-name').value = '改到一半';
    const state = saved(); state.categories.push({ id: 'work', name: '工作' }); applyState(state);
    return [$('bookmark-category').options.length, $('bookmark-category').lastElementChild.text, $('bookmark-category').value, $('bookmark-name').value];
  }), [8, '工作', 'learn', '改到一半']);
});

check('编辑弹窗开着时别处改了同一个网站，没动过的格子跟着换，保存不会盖掉', null, async (page) => {
  assert.deepEqual(await page.run(() => {
    writeState();
    $('edit-button').click(); document.querySelector('[aria-label="编辑 知乎"]').click();
    $('bookmark-name').value = '这边改的名称';
    const state = saved();
    const site = state.bookmarks.find((item) => item.id === 'zhihu');
    // 原来的分组被移除，网站转到了别的分组。
    state.categories = state.categories.filter((item) => item.id !== 'learn');
    for (const item of state.bookmarks) if (item.category === 'learn') item.category = 'tools';
    site.url = 'https://www.zhihu.com/hot';
    applyState(state);
    $('bookmark-form').requestSubmit();
    const { name, url, category } = saved().bookmarks.find((item) => item.id === 'zhihu');
    return [$('bookmark-dialog').open, name, url, category];
  }), [false, '这边改的名称', 'https://www.zhihu.com/hot', 'tools']);
});

check('设置弹窗开着时换成别处的配置，再保存也不会改回旧值', null, async (page) => {
  assert.deepEqual(await page.run(() => {
    writeState(); $('settings-button').click();
    $('setting-seconds').checked = false;
    const state = saved(); Object.assign(state.preferences, { title: '服务器上的标题', timezone: 'Asia/Tokyo', newTab: true }); applyState(state);
    $('settings-form').requestSubmit();
    const { title, timezone, newTab, seconds } = saved().preferences;
    return [title, timezone, newTab, seconds];
  }), ['服务器上的标题', 'Asia/Tokyo', true, false]);

  // 两边先改成一样，这边又改回来，别处再改别的：这边最后一次选择要留住。
  assert.deepEqual(await page.run(() => {
    const change = (patch) => { const state = saved(); Object.assign(state.preferences, patch); applyState(state); };
    change({ seconds: true });
    $('settings-button').click();
    $('setting-seconds').checked = false; change({ seconds: false });
    $('setting-seconds').checked = true; change({ title: '又改了标题' });
    return [$('setting-seconds').checked, $('setting-title').value];
  }), [true, '又改了标题']);
});

check('同步前直接读本地存储，不等别的标签页的通知', null, async (page) => {
  assert.equal(await page.run(async () => {
    const { latestState } = await import('/src/store.js');
    writeState();
    localStorage.setItem('my-start:v1', JSON.stringify({ ...saved(), note: '刚写的' }));
    return latestState().note;
  }), '刚写的');
});

check('分组改名、新增、移除和撤销，网站跟着转移', null, async (page) => {
  const rename = (name) => page.run((value) => { $('category-name').value = value; $('category-form').requestSubmit(); return [$('category-dialog').open, $('category-error').hidden]; }, name);
  const choose = (id, value) => page.run((target, next) => { $(target).value = next; $(target).dispatchEvent(new Event('change')); }, id, value);
  await page.run(() => $('edit-categories').click());
  assert.equal(await page.run(() => $('category-name').value), '学习');
  for (const name of ['   ', '开发', '全部']) assert.deepEqual(await rename(name), [true, false], name);
  await rename('阅读');
  assert.deepEqual(await page.run(() => [document.querySelector('[data-category="learn"]').textContent, tiles().length]), ['阅读', 2]);

  await page.run(() => $('edit-categories').click());
  await choose('category-select', '');
  await rename('<b>工作</b>');
  const custom = await page.run(() => saved().categories.at(-1));
  assert.equal(custom.name, '<b>工作</b>');
  assert.deepEqual(await page.run(() => [document.querySelector('#categories b'), tiles().length, Boolean(document.querySelector('.bookmark-add'))]), [null, 0, true]);
  await page.run((id) => {
    pickCategory('all'); $('edit-button').click(); document.querySelector('[aria-label="编辑 GitHub"]').click();
    $('bookmark-category').value = id; $('bookmark-form').requestSubmit(); $('edit-button').click(); pickCategory(id);
  }, custom.id);
  const github = () => page.run(() => saved().bookmarks.find((item) => item.id === 'github').category);
  assert.equal(await github(), custom.id);

  await page.run(() => $('edit-categories').click());
  await choose('category-target', 'dev');
  await page.run(() => $('delete-category').click());
  await choose('category-target', 'learn');
  await page.run(() => $('delete-category').click());
  assert.equal(await github(), custom.id, '换了转入分组要重新确认');
  await page.run(() => $('delete-category').click());
  assert.equal(await github(), 'learn');
  assert.deepEqual(await page.run(() => [saved().bookmarks.length, saved().categories.length, document.querySelector('[data-category="learn"]').getAttribute('aria-pressed')]), [14, 7, 'true']);
  await page.run(() => $('toast-action').click());
  assert.equal(await github(), custom.id);
  assert.equal(await page.run(() => saved().categories.at(-1).id), custom.id);
});

check('别的标签页改过分组后，这边的旧表单不能覆盖', null, async (page) => {
  await page.run(() => { writeState(); $('edit-categories').click(); const state = saved(); state.categories[0].name = '远端修改'; applyState(state); $('category-name').value = '过期修改'; $('category-form').requestSubmit(); });
  assert.match(await page.run(() => $('category-error').textContent), /其他页面/);
  assert.equal(await page.run(() => saved().categories[0].name), '远端修改');
});

each('分组数量的上下限', async (open, style) => {
  const single = createDefaultState(); single.categories = [{ id: 'only', name: '唯一分组' }]; single.bookmarks = [];
  let page = await open({ state: single });
  assert.deepEqual(await page.run(() => { $('edit-categories').click(); return [document.querySelector('[data-category="only"]').getAttribute('aria-pressed'), $('delete-category').disabled]; }), ['true', true]);
  const full = { ...single, categories: Array.from({ length: 20 }, (_, i) => ({ id: `group-${i}`, name: `分组${i}` })) };
  page = await open({ state: full });
  assert.deepEqual(await page.run(() => { $('edit-categories').click(); $('category-select').value = ''; $('category-select').dispatchEvent(new Event('change')); $('category-name').value = '超出上限'; $('category-form').requestSubmit(); return [$('category-error').hidden, saved().categories.length]; }), [false, 20]);
});

check('设置：选项、标题、秒数和外观都会应用并保存', null, async (page) => {
  const options = (id) => page.run((target) => Array.from($(target).options, (option) => option.value), id);
  assert.deepEqual(await options('search-engine'), Object.keys(ENGINES));
  assert.deepEqual(await options('setting-timezone'), Object.keys(TIMEZONES));
  assert.deepEqual(await options('setting-theme'), ['light', 'dark', 'auto']);
  await page.run(() => { $('settings-button').click(); $('setting-title').value = '我的首页'; $('setting-theme').value = 'dark'; $('setting-seconds').checked = false; $('setting-newtab').checked = true; $('settings-form').requestSubmit(); });
  assert.deepEqual(await page.run(async () => { await pause(120); await settle(); return [document.title, $('page-title').textContent, $('wordmark-text').textContent, $('clock-seconds').hidden, document.documentElement.dataset.theme, tiles()[0].target, $('settings-dialog').open]; }),
    ['我的首页 · 我的导航页', '我的首页', '我的首页', true, 'dark', '_blank', false]);
  const { preferences } = await page.run(() => saved());
  assert.deepEqual([preferences.title, preferences.theme, preferences.seconds, preferences.newTab], ['我的首页', 'dark', false, true]);
  await page.run(() => { $('settings-button').click(); $('setting-title').value = '   '; $('settings-form').requestSubmit(); });
  assert.deepEqual(await page.run(() => [$('settings-dialog').open, $('settings-error').hidden]), [true, false]);
});

check('外观按钮按浅色、深色、自动循环，自动时跟随系统', null, async (page) => {
  const press = () => page.run(async () => { $('theme-button').click(); await pause(120); await settle(); return [saved().preferences.theme, document.documentElement.dataset.theme]; });
  assert.deepEqual(await press(), ['dark', 'dark']);
  assert.deepEqual(await press(), ['auto', 'light']);
  await page.media({ 'prefers-color-scheme': 'dark' });
  await page.wait(() => document.documentElement.dataset.theme === 'dark');
  assert.deepEqual(await press(), ['light', 'light']);
});

check('备份导入要确认，可以撤销', null, async (page) => {
  const imported = createDefaultState(); imported.bookmarks = imported.bookmarks.slice(0, 1); imported.note = '旧便签'; imported.preferences.title = '备份里的标题';
  imported.preferences.style = 'terminal'; imported.preferences.color = 'blue';
  const choose = (text) => page.run(async (value) => {
    await settle();
    if (!$('settings-dialog').open) $('settings-button').click();
    const files = new DataTransfer(); files.items.add(new File([value], 'backup.json'));
    $('import-file').files = files.files; $('import-file').dispatchEvent(new Event('change'));
    await pause(60);
    return [$('import-confirmation').hidden, $('settings-error').hidden];
  }, text);
  assert.deepEqual(await choose('{broken'), [true, false]);
  assert.deepEqual(await choose(JSON.stringify(imported)), [false, true]);
  assert.equal(await page.run(() => $('page-title').textContent), 'My Start');
  await page.run(() => $('confirm-import').click());
  const after = await page.run(() => saved());
  assert.deepEqual([after.note, after.bookmarks.length, 'style' in after.preferences, 'color' in after.preferences], ['旧便签', 1, false, false]);
  assert.equal(await page.run(() => $('page-title').textContent), '备份里的标题');
  await page.run(() => $('toast-action').click());
  assert.deepEqual(await page.run(() => [saved().bookmarks.length, saved().note, $('page-title').textContent]), [14, '', 'My Start']);

  // 导入之后又有改动，再点撤销就不能整份换回去。
  assert.deepEqual(await choose(JSON.stringify(imported)), [false, true]);
  assert.deepEqual(await page.run(() => {
    $('confirm-import').click();
    applyState({ ...saved(), note: '导入之后写的' });
    $('toast-action').click();
    return [saved().bookmarks.length, saved().note, $('toast-message').textContent];
  }), [1, '导入之后写的', '导入之后配置又有改动，没有撤销。']);

  // 各项都顶到上限的配置，带缩进导出的文件也要能导回来。
  const largest = largestState();
  assert.deepEqual(await choose(JSON.stringify(largest, null, 2)), [false, true]);
  await page.run(() => $('confirm-import').click());
  assert.deepEqual(await page.run(() => saved()), largest);
});

each('存着已删风格的旧数据照常打开，坏数据给出提示并显示内置导航', async (open, style) => {
  const old = createDefaultState(); old.note = '保留'; old.bookmarks.pop(); Object.assign(old.preferences, { style: 'brutal', color: 'terracotta' });
  let page = await open({ state: old });
  assert.deepEqual(await page.run(async () => { pickCategory('all'); await settle(); return [$('bookmark-count').textContent, $('storage-warning').hidden, getComputedStyle(document.body).backgroundColor]; }), ['13', true, style === 'poster' ? 'rgb(243, 242, 236)' : 'rgb(241, 236, 225)']);
  assert.equal(await page.run(() => { $('focus-button').click(); return saved().note; }), '保留');
  page = await open({ script: "localStorage.setItem('my-start:v1', '{broken');" });
  assert.deepEqual(await page.run(() => [$('storage-warning').hidden, tiles().length]), [false, 2]);
});

check('专注模式和弹窗的收场都有过渡，结束后才隐藏', null, async (page) => {
  for (const focused of [true, false]) {
    assert.deepEqual(await page.run(async () => { await settle(); $('focus-button').click(); await frames2(); return [document.body.classList.contains('is-focus'), document.getAnimations().length > 0]; }), [focused, true]);
  }
  assert.deepEqual(await page.run(async () => {
    await settle(); $('help-button').click(); await settle();
    const dialog = $('help-dialog');
    dialog.dispatchEvent(new MouseEvent('click', { clientX: -1, clientY: -1 }));
    const closing = [dialog.open, getComputedStyle(dialog).display !== 'none', dialog.getAnimations().length > 0];
    await settle();
    return [...closing, getComputedStyle(dialog).display];
  }), [false, true, true, 'none']);
});

// 普通网页读不到历史，用假的接口代替。
const HISTORY = `
  window.historyItems = [];
  window.chrome = { history: { search: (query) => { window.historyQuery = query; return window.historySearch ? window.historySearch() : Promise.resolve(window.historyItems); }, onVisitRemoved: { addListener() {} } } };
`;
each('最近打开只列已收藏的网站，不留下历史细节，较早的结果不会覆盖较新的', async (open, style) => {
  const state = createDefaultState();
  state.bookmarks = Array.from({ length: 8 }, (_, i) => ({ ...state.bookmarks[0], id: `saved-${i}`, name: `我的网站 ${i}`, url: `https://history-${i}.test/saved` }));
  const page = await open({ state, script: HISTORY });
  const refresh = () => page.run(async () => { $('history-refresh').click(); await pause(30); return [Array.from(document.querySelectorAll('#history-list a'), (link) => link.textContent), $('history-status').textContent]; });
  assert.deepEqual(await refresh(), [[], '暂无已保存网站的访问记录。']);
  await page.run(() => { historyItems = Array.from({ length: 9 }, (_, i) => ({ url: `https://history-${i}.test/private?q=secret`, title: 'private title', lastVisitTime: i + 1 })); });
  assert.deepEqual((await refresh())[0], ['我的网站 7', '我的网站 6', '我的网站 5', '我的网站 4', '我的网站 3']);
  assert.deepEqual(await page.run(() => window.historyQuery), { text: '', startTime: 0, maxResults: 10000 });
  assert.equal(await page.run(() => /secret|private/.test($('history-list').innerHTML + JSON.stringify({ ...localStorage }))), false);
  // 海报只列名称，不去取图标。
  assert.equal(await page.run(() => document.querySelectorAll('#history-list .site-logo').length), style === 'poster' ? 0 : 5);
  assert.equal(await page.run(async () => { const next = JSON.parse(localStorage.getItem('my-start:v1')); next.bookmarks[7].name = '已改名'; applyState(next); await pause(30); return document.querySelector('#history-list a').textContent; }), '已改名');
  await page.run(() => { window.historySearch = () => Promise.reject(new Error('denied')); });
  assert.deepEqual(await refresh(), [[], '无法读取历史记录，请检查扩展权限后重试。']);
  assert.deepEqual(await page.run(async () => {
    let finishOld;
    window.historySearch = () => new Promise((resolve) => { finishOld = resolve; });
    $('history-refresh').click();
    window.historySearch = () => Promise.resolve([]);
    $('history-refresh').disabled = false; $('history-refresh').click();
    await pause(30); finishOld(historyItems); await pause(30);
    return [$('history-list').children.length, $('history-status').textContent];
  }), [0, '暂无已保存网站的访问记录。']);
});

each('时钟按秒走，关掉秒数后按分钟更新，页面隐藏时停表', async (open, style) => {
  // 记下时钟排的每个定时器，不真的等一分钟。
  const page = await open({ script: 'window.delays = []; const real = setTimeout; window.setTimeout = (fn, ms, ...rest) => { if (fn.name === "updateClock") delays.push(ms); return real(fn, ms, ...rest); };' });
  const seconds = await page.run(() => clockText('clock-seconds'));
  await page.wait((old) => clockText('clock-seconds') !== old, seconds);
  assert.ok(await page.run(() => delays.every((ms) => ms <= 1000)));
  await page.run(() => { delays.length = 0; $('settings-button').click(); $('setting-seconds').checked = false; $('settings-form').requestSubmit(); });
  assert.equal(await page.run(() => delays.length), 1);
  assert.deepEqual(await page.run(() => {
    delays.length = 0;
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
    const hidden = delays.length;
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
    return [hidden, delays.length];
  }), [0, 1]);
  // 画到一半跨过整分钟：显示的还是上一分钟，下一次必须马上补画。
  assert.ok(await page.run(() => {
    const { now } = Date;
    const edge = Math.ceil(now() / 60000) * 60000;
    let first = true;
    Date.now = () => { const time = first ? edge - 1 : edge; first = false; return time; };
    delays.length = 0;
    document.dispatchEvent(new Event('visibilitychange'));
    Date.now = now;
    return delays[0];
  }) <= 0);
});

check('时区跟随系统时，系统换了时区，时钟在下一分钟跟着变', null, async (page) => {
  await page.call('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Shanghai' });
  await page.load();
  const hourAt = (offset) => page.run((ms) => {
    const { now } = Date;
    const time = Math.floor(now() / 3600000) * 3600000 + ms;
    Date.now = () => time;
    document.dispatchEvent(new Event('visibilitychange'));
    Date.now = now;
    return [Number(clockText('clock-hours')), new Date(time).getUTCHours()];
  }, offset);
  const [shanghai, utc] = await hourAt(0);
  assert.equal(shanghai, (utc + 8) % 24);
  await page.call('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Tokyo' });
  const [tokyo, later] = await hourAt(60000);
  assert.equal(tokyo, (later + 9) % 24);
});

check('收藏很多时，滚远了再收起会回到收藏区开头', withBookmarks(200), async (page) => {
  const head = () => document.querySelector('.nav-head').getBoundingClientRect();
  assert.deepEqual(await page.evaluate(`(async () => {
    const head = ${head};
    pickCategory('all'); await settle();
    $('bookmark-toggle').click(); await settle();
    scrollTo(0, document.documentElement.scrollHeight); await frames2();
    const away = head().bottom < 0;
    $('bookmark-toggle').click(); await settle();
    return [away, head().top >= 0 && head().bottom <= innerHeight, tiles().length];
  })()`), [true, true, 10]);
});

const crowded = createDefaultState();
crowded.categories.push(...Array.from({ length: 13 }, (_, i) => ({ id: `more-${i}`, name: `后来加的分组 ${i}` })));
check('分组多到放不下时，选中的会滚到看得见的地方', crowded, async (page) => {
  for (const id of ['more-12', 'all', 'more-6']) {
    assert.ok(await page.run(async (key) => {
      pickCategory(key);
      const bar = $('categories');
      // 平滑滚动没有结束的承诺可等，停在同一个位置几帧就算到了。
      for (let same = 0, last = -1; same < 6; same = bar.scrollLeft === last ? same + 1 : 0, last = bar.scrollLeft) await frames2();
      const a = bar.getBoundingClientRect();
      const b = document.querySelector(`[data-category="${key}"]`).getBoundingClientRect();
      return b.left >= a.left - 1 && b.right <= a.right + 1;
    }, id), id);
  }
});

for (const [style, label] of Object.entries(STYLES)) {
  describe(label, { concurrency: 3 }, () => { for (const [name, body] of cases) test(name, () => body((options) => browser.open({ ...options, style }), style)); });
}
