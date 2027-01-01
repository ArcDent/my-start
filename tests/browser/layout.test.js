/* 版式在各种窗口尺寸、深浅两色下都放得下、点得到。两套风格各有各的规矩，分开查。 */
import assert from 'node:assert/strict';
import test, { after, before, describe } from 'node:test';
import { createDefaultState } from '../../shared/state.js';
import { launch } from './harness.js';

const SIZES = [
  [1440, 900], [1512, 900], [1280, 800], [1180, 720], [1100, 900], [1024, 586], [960, 700], [900, 820], [820, 1180], [768, 1024],
  [620, 700], [560, 900], [480, 800], [420, 820], [360, 740], [320, 568], [1280, 600], [1024, 520], [900, 480],
];
let browser;
before(async () => { browser = await launch(); });
after(() => browser.close());

// 在海报页面里执行，返回不合格的地方。
async function posterProblems(dark) {
  const { QUOTES } = await import('/src/quotes.js');
  const one = (selector) => document.querySelector(selector);
  const box = (selector) => one(selector).getBoundingClientRect();
  const css = (selector) => getComputedStyle(one(selector));
  const problems = [];
  const check = (ok, message) => { if (!ok) problems.push(message); };
  await skipMotion();

  check(document.documentElement.scrollWidth <= innerWidth + 1, '页面横向溢出');
  check(css('body').backgroundColor === (dark ? 'rgb(17, 20, 31)' : 'rgb(243, 242, 236)'), `底色是 ${css('body').backgroundColor}`);
  check(css('body').color === (dark ? 'rgb(185, 198, 245)' : 'rgb(35, 64, 168)'), `墨色是 ${css('body').color}`);
  check(css('.workspace').flexDirection === 'column', '内容没有排成一列');
  check(box('.search-form').height >= 44, '搜索框太矮');
  check(box('.icon-button').height >= 36, '顶栏按钮太小');
  check(box('.m-clock').width <= box('.workspace').width + 1, '时钟比内容宽');
  check(!one('.wordmark').checkVisibility(), '标题放了两遍');
  const tile = box('#bookmark-grid .bookmark');
  check(tile.width >= 83.5 && tile.height >= 44, `收藏格只有 ${tile.width}×${tile.height}`);
  check(parseFloat(css('#bookmark-grid .site-name').fontSize) >= 13, '收藏名称字太小');
  check(css('#bookmark-grid img.site-logo').filter.includes('#ink'), '图标没有印成单色');
  const order = ['#page-title', '.m-clock', '.greeting', '.m-search', '.m-nav', '.m-recent', '.m-quote'].map((selector) => box(selector).top);
  check(order.every((top, i) => i === 0 || top >= order[i - 1]), `从上到下的顺序不对：${order}`);

  // 测试页没有浏览历史，临时填一组真实长度的标题，再换上最长的名言。
  one('#history-list').innerHTML = ['Kamari | 节点状态面板', 'TankiOnline', 'My-Start | 新标签页配置同步', 'ArcRouter | 自建中转聚合', 'Gmail | 谷歌邮箱']
    .map((name) => `<li><a class="history-link" href="#"><span class="history-title">${name}</span></a></li>`).join('');
  one('#history-status').hidden = true;
  one('#history-refresh').hidden = false;
  one('#quote-line').textContent = QUOTES.map(([text, author]) => `“${text}” — ${author}`).sort((a, b) => b.length - a.length)[0];
  await skipMotion();
  for (const title of document.querySelectorAll('.history-title')) {
    check(title.getBoundingClientRect().height <= parseFloat(getComputedStyle(title).lineHeight) + 1, `「${title.textContent}」折行了`);
  }
  check(document.documentElement.scrollWidth <= innerWidth + 1, '填入最近打开和长名言后横向溢出');
  for (const selector of ['.topbar', '.workspace', '.search-form', '.category-tabs', '#bookmark-grid', '.m-recent', '.m-quote']) {
    check(box(selector).left >= -1 && box(selector).right <= innerWidth + 1, `${selector} 超出屏幕`);
  }

  for (const [button, id] of [['settings-button', 'settings-dialog'], ['edit-categories', 'category-dialog'], ['help-button', 'help-dialog']]) {
    $(button).click();
    await skipMotion();
    const dialog = $(id);
    const rect = dialog.getBoundingClientRect();
    check(rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight, `${id} 超出屏幕`);
    check(dialog.scrollWidth <= dialog.clientWidth + 1, `${id} 内容横向溢出`);
    dialog.close();
  }
  await skipMotion();
  return problems;
}

// 在构成主义页面里执行，返回不合格的地方。除了放得下，还要查字有没有叠在一起、压到猫或红楔，以及对比度够不够。
async function constructivismProblems(dark) {
  const problems = new Set();
  const check = (ok, message) => { if (!ok) problems.add(message); };
  const box = (selector) => document.querySelector(selector).getBoundingClientRect();
  const luminance = (color) => { const [r, g, b] = color.match(/[\d.]+/g).map((value) => (value / 255 <= .04045 ? value / 255 / 12.92 : ((value / 255 + .055) / 1.055) ** 2.4)); return .2126 * r + .7152 * g + .0722 * b; };
  const contrast = (a, b) => { const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y); return (high + .05) / (low + .05); };
  const backdrop = (node) => { for (let at = node; at; at = at.parentElement) { const color = getComputedStyle(at).backgroundColor; if (!color.endsWith(', 0)')) return color; } return ''; };
  const wedges = [...document.querySelectorAll('.wedge path')];
  const onWedge = (x, y) => { const svg = wedges[0].ownerSVGElement; const frame = svg.getBoundingClientRect(); return wedges.some((path) => path.isPointInFill(new DOMPoint(x - frame.left, y - frame.top))); };

  function texts(scope) {
    const found = [];
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const parent = node.parentElement;
      // 盖在分组上的反色标签是复制品；「最近」的名称指到才出现；缩略图里的字是画的一部分。
      if (!node.data.trim() || !parent.checkVisibility({ visibilityProperty: true }) || parent.closest('.tab-block, .roll-out, .history-title, .sr-only, h1, option, noscript, .mini')) continue;
      if (scope === document.body && parent.closest('dialog, .toast')) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      let { left, right, top, bottom } = (parent.closest('.digit, .clock-colon') ?? range).getBoundingClientRect();
      for (let at = parent; at && at !== document.body; at = at.parentElement) {
        if (getComputedStyle(at).overflowX === 'visible') continue;
        const frame = at.getBoundingClientRect();
        left = Math.max(left, frame.left); right = Math.min(right, frame.right); top = Math.max(top, frame.top); bottom = Math.min(bottom, frame.bottom);
      }
      if (right - left < 1 || bottom - top < 1) continue;
      // 单行文字按字本身的高度算，不算行高。
      const size = parseFloat(getComputedStyle(parent).fontSize);
      if (!parent.closest('.clock-face') && bottom - top < size * 1.7) { const middle = (top + bottom) / 2; top = middle - size / 2; bottom = middle + size / 2; }
      found.push({ parent, text: node.data.trim().slice(0, 14), left, right, top, bottom });
    }
    return found;
  }

  function checkTexts(scope, where) {
    const list = texts(scope);
    for (const [i, a] of list.entries()) {
      const name = `${where}「${a.text}」`;
      check(a.left >= -1 && a.right <= innerWidth + 1, `${name}超出屏幕`);
      check(parseFloat(getComputedStyle(a.parent).fontSize) >= 12, `${name}字太小`);
      if (!a.parent.closest(':disabled')) {
        const ratio = contrast(getComputedStyle(a.parent).color, backdrop(a.parent));
        check(ratio >= (a.parent.closest('.site-name, .digit') && !a.parent.closest('.bookmark-add, .clock-seconds') ? 12 : 7), `${name}对比度只有 ${ratio.toFixed(1)}`);
      }
      for (const b of list.slice(i + 1)) {
        // 同一段里夹着代码或按键的文字会换行，外框本来就交叉。
        const block = a.parent.closest('p, li');
        if (a.parent !== b.parent && !(block && block === b.parent.closest('p, li')) && !a.parent.closest('.grid-foot') && !b.parent.closest('.grid-foot') && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1.5) problems.add(`${name}和「${b.text}」叠在一起`);
      }
    }
    return list;
  }

  await settle();
  check(document.documentElement.scrollWidth <= innerWidth, '页面横向溢出');
  check(getComputedStyle(document.body).backgroundColor === (dark ? 'rgb(19, 20, 24)' : 'rgb(241, 236, 225)'), '底色不对');
  check(box('.search-form').height >= 44, '搜索框太矮');
  check(box('.icon-button').height >= 36, '顶栏按钮太小');
  const title = document.querySelector('#wordmark-text');
  // 很长的标题可以在末尾省略，默认的要显示全。
  check(title.scrollWidth <= title.clientWidth || title.textContent !== 'My Start', '标题没显示全');
  check(box('.wordmark').right <= box('.topbar-right').left, '标题压到顶栏按钮');
  check(box('.wordmark').bottom <= Math.min(box('.m-clock').top, box('.m-search').top), '标题压到下面的内容');
  check(box('#bookmark-grid .bookmark').height >= 44, '收藏格太矮');
  check(box('#categories button').height >= 36, '分组标签太矮');
  check(document.querySelectorAll('#history-list .site-logo').length === 5, '「最近」没有图标');

  const words = checkTexts(document.body, '');
  const figure = document.querySelector('.cat');
  if (!figure.hidden) {
    const cat = figure.getBoundingClientRect();
    const image = figure.querySelector('img');
    const face = image.getBoundingClientRect();
    check(image.naturalWidth > 0, '猫图没加载');
    for (const { parent, text, left, right, top, bottom } of words) {
      if (parent.closest('.m-search')) continue;
      for (const [x, y] of [[left, top], [right, top], [left, bottom], [right, bottom]]) {
        // 猫的左边是斜着切断的。
        const edge = cat.left + Math.max(0, (y - cat.top) / cat.height) * .18 * cat.width;
        check(!(y > cat.top && y < cat.bottom && x > edge), `「${text}」压到猫`);
        check(!onWedge(x, y), `「${text}」压到红楔`);
      }
    }
    // 一直在动的图形和出处牌都不压字。
    for (const [name, selector] of [['猫身边的图形', '.carbon'], ['出处牌', '.credit-tile']]) {
      const area = box(selector);
      for (const { parent, text, left, right, top, bottom } of words) check(parent.closest('.cat-credit') || right <= area.left || left >= area.right || bottom <= area.top || top >= area.bottom, `${name}压到「${text}」`);
    }
    // 头顶和耳尖的几个点都要落在红色上，不然深色的耳朵看不见。
    const head = dark ? [[.5, .092], [.6, .018], [.65, .048], [.72, .12]] : [[.45, .093], [.55, .031], [.65, .043], [.7, .104]];
    for (const [x, y] of head) check(onWedge(face.left + x * face.width, face.top + y * face.height), `头顶 ${x} 处不在红色上`);
  }

  for (const [button, id] of [['settings-button', 'settings-dialog'], ['edit-categories', 'category-dialog'], ['help-button', 'help-dialog']]) {
    $(button).click();
    await skipMotion();
    const dialog = $(id);
    const rect = dialog.getBoundingClientRect();
    check(rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight, `${id} 超出屏幕`);
    check(dialog.scrollWidth <= dialog.clientWidth + 1, `${id} 内容横向溢出`);
    checkTexts(dialog, `${id} 里的`);
    dialog.close();
  }
  await skipMotion();
  return [...problems];
}

const SOME = [[1440, 900], [1024, 586], [560, 900], [360, 740]];
// 收藏、分组和名称都到上限附近。
const crowded = createDefaultState();
crowded.preferences.title = '某某同学在家和学校之间来回切换时用的那个浏览器导航页面第二版本';
crowded.categories.push(...Array.from({ length: 13 }, (_, i) => ({ id: `more-${i}`, name: `后来加的分组 ${i}` })));
crowded.bookmarks = Array.from({ length: 200 }, (_, i) => ({ ...crowded.bookmarks[i % 14], id: `many-${i}`, name: i % 9 ? `${crowded.bookmarks[i % 14].name} ${i}` : `某某大学图书馆电子资源统一检索与远程访问平台 ${i}` }));
const HISTORY = "window.chrome = { history: { search: async () => ['github.com', 'www.zhihu.com', 'x.com', 'www.youtube.com', 'claude.ai'].map((host, i) => ({ url: 'https://' + host + '/', lastVisitTime: 9 - i })), onVisitRemoved: { addListener() {} } } };";

async function checkSizes(t, sizes, { theme = 'light', find, ...options }) {
  const page = await browser.open(options);
  await page.media({ 'prefers-color-scheme': theme });
  await page.run(async () => { $('settings-button').click(); $('setting-theme').value = 'auto'; $('settings-form').requestSubmit(); await pause(150); });
  for (const [width, height] of sizes) {
    await t.test(`${width}×${height}`, async () => {
      await page.resize(width, height);
      assert.deepEqual(await page.run(find, theme === 'dark'), []);
    });
  }
  assert.deepEqual(page.errors, []);
}

describe('版式检查', { concurrency: 3 }, () => {
  test('海报，浅色', (t) => checkSizes(t, SIZES, { find: posterProblems }));
  test('海报，深色', (t) => checkSizes(t, SOME, { find: posterProblems, theme: 'dark' }));
  const constructivism = { find: constructivismProblems, style: 'constructivism', script: HISTORY };
  test('构成主义，浅色', (t) => checkSizes(t, SIZES, constructivism));
  test('构成主义，深色', (t) => checkSizes(t, SIZES, { ...constructivism, theme: 'dark' }));
  test('构成主义，收藏和分组都很多', (t) => checkSizes(t, SOME, { ...constructivism, state: crowded }));
});

// 摆法会让滚动条出现或消失。拿去掉滚动条的宽度来选，两种摆法会一帧一换。
test('滚动条占宽度时，猫的摆法不来回跳', async (t) => {
  const windows = await launch({ scrollbars: true });
  t.after(() => windows.close());
  const page = await windows.open({ style: 'constructivism', script: HISTORY });
  // macOS 的滚动条浮在内容上，写明宽度才会占位置。
  await page.run(() => { const sheet = new CSSStyleSheet(); sheet.replaceSync('::-webkit-scrollbar { width: 15px; }'); document.adoptedStyleSheets = [sheet]; });
  for (const [width, height, mode] of [[639, 900, 'none'], [640, 900, 'footer'], [654, 860, 'footer'], [850, 700, 'none'], [960, 700, 'side']]) {
    await page.resize(width, height);
    assert.deepEqual(await page.run(async () => {
      await pause(100);
      const seen = new Set();
      for (let i = 0; i < 10; i++) { await new Promise(requestAnimationFrame); seen.add(document.documentElement.dataset.cat); }
      return [...seen];
    }), [mode], `${width}×${height}`);
  }
  await page.resize(640, 900);
  assert.equal(await page.run(async () => { await pause(100); return innerWidth - document.documentElement.clientWidth; }), 15, '滚动条没有占宽度，这项等于没查');
  assert.deepEqual(page.errors, []);
});
