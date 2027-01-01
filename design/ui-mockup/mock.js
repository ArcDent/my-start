/* 新风格样式稿的脚本。数据是虚构的，只在这一页有效，不保存，不访问网络。
   前半部分模拟正式页面的行为，中间是构成主义的红楔、猫和整页转场，最后是右下角的样式稿控制条。
   收藏、分组、时钟的动效在 motion.js。
   样式稿只演构成主义的动效；海报的动效看正式页面 design/index.html。 */
'use strict';
(() => {
  const $ = (id) => document.getElementById(id);
  const root = document.documentElement;
  const STYLES = { constructivism: '构成主义', poster: '海报' };
  const DATA = { few: '2 个', ten: '14 个', many: '200 个' };
  const CASES = { normal: '正常', edit: '编辑中', none: '没有匹配', empty: '空分组', warn: '同步警告', loading: '正在读历史' };
  const COLLAPSED = 10;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  const element = (tag, className = '', text = '') => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  };
  const icon = (id, className = 'icon') => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', className);
    svg.innerHTML = `<use href="#${id}"/>`;
    return svg;
  };

  /* ================= 假数据 ================= */
  const BRANDS = [
    ['github', 'GitHub', 'dev'], ['linux', 'Linux.do', 'dev'], ['nodeseek', 'NodeSeek', 'dev'], ['gemini', 'Gemini', 'ai'],
    ['zhihu', '知乎', 'learn'], ['chatgpt', 'ChatGPT', 'ai'], ['bilibili', '哔哩哔哩', 'fun'], ['x', 'X', 'fun'],
    ['youtube', 'YouTube', 'fun'], ['notion', 'Notion', 'tools'], ['claude', 'Claude', 'ai'], ['figma', 'Figma', 'tools'],
    ['xiaohongshu', '小红书', 'fun'], ['deepl', 'DeepL', 'learn'],
  ].map(([mark, name, category]) => ({ id: mark, mark, name, category }));
  const GROUPS = [['dev', '开发'], ['ai', 'AI'], ['learn', '学习'], ['tools', '工具'], ['fun', '娱乐'], ['free', '公益站'], ['intranet', '内网']];
  const MORE_GROUPS = ['设计参考', '论文与资料', '云服务', '监控告警', '家里的设备', '旅行', '财务', '音乐', '播客', '读书', '摄影', '长期项目资料库', '临时'].map((name, i) => [`more${i}`, name]);
  const LONG = '某某大学图书馆电子资源统一检索与远程访问平台（校外访问入口）示例';
  const WORDS = ['晨间读报', '服务器面板', '家庭相册', 'Design Notes', '天气雷达', '发票整理', 'API Playground', '离线地图', '食谱', '跑步记录', '字体库', 'Release Calendar'];

  function makeData(kind) {
    if (kind === 'few') return { groups: GROUPS, sites: [BRANDS[0], BRANDS[4]], quote: '把时间留给真正喜欢的事。' };
    if (kind === 'ten') return { groups: GROUPS, sites: BRANDS, quote: '纸上得来终觉浅，绝知此事要躬行。——陆游《冬夜读书示子聿》' };
    const groups = [...GROUPS, ...MORE_GROUPS];
    const sites = Array.from({ length: 200 }, (_, i) => {
      if (i % 3 !== 2 && i < 42) return { ...BRANDS[(i - Math.floor(i / 3)) % 14], id: `s${i}`, category: groups[i % 20][0] };
      const name = i === 2 ? LONG : i % 17 === 0 ? `${WORDS[i % 12]}：第 ${i} 号长名称网站示例` : `${WORDS[i % 12]} ${i}`;
      return { id: `s${i}`, name, category: groups[i % 20][0] };
    });
    return { groups, sites, quote: '不闻不若闻之，闻之不若见之，见之不若知之，知之不若行之；学至于行之而止矣。行之，明也；明之为圣人。圣人也者，本仁义，当是非，齐言行，不失豪厘，无它道焉，已乎行之矣。——《荀子·儒效》' };
  }

  /* ================= 地址里的参数 ================= */
  const options = { style: 'constructivism', theme: 'light', data: 'ten', case: 'normal' };
  for (const [key, value] of new URLSearchParams(location.hash.slice(1))) if (key in options) options[key] = value;
  if (!(options.style in STYLES)) options.style = 'constructivism';
  if (!(options.data in DATA)) options.data = 'ten';
  if (!(options.case in CASES)) options.case = 'normal';
  const remember = () => history.replaceState(null, '', `#${new URLSearchParams(options)}`);

  /* ================= 收藏 ================= */
  const view = { category: 'all', expanded: false, editing: false };
  let data = makeData(options.data);

  function logoFor(site) {
    const logo = site.mark ? element('img', 'site-logo') : element('span', 'site-logo site-letter', Array.from(site.name)[0].toUpperCase());
    if (site.mark) { logo.src = `../../icons/${site.mark}.svg`; logo.alt = ''; }
    logo.setAttribute('aria-hidden', 'true');
    return logo;
  }

  function tileFor(site) {
    const tile = element(view.editing ? 'button' : 'a', 'bookmark');
    tile.dataset.key = site.id;
    if (view.editing) {
      tile.type = 'button';
      tile.setAttribute('aria-label', `编辑 ${site.name}`);
      tile.append(icon('i-edit', 'icon edit-indicator'));
      tile.addEventListener('click', () => openBookmark(site));
    } else {
      tile.href = 'https://example.com/';
      tile.title = `${site.name}\nhttps://example.com/`;
      tile.addEventListener('click', (event) => { event.preventDefault(); toast(`样式稿里不会真的打开「${site.name}」`); });
    }
    tile.append(logoFor(site), element('span', 'site-name', site.name));
    return tile;
  }

  function addTile() {
    const tile = element('button', 'bookmark bookmark-add');
    tile.dataset.key = 'add';
    tile.type = 'button';
    tile.append(icon('i-plus'), element('span', 'site-name', '添加网站'));
    tile.addEventListener('click', () => openBookmark());
    return tile;
  }

  function renderGroups() {
    $('categories').replaceChildren(...[['all', '全部'], ...data.groups].map(([id, name]) => {
      const button = element('button', '', name);
      button.type = 'button';
      button.dataset.category = id;
      button.title = name;
      return button;
    }));
  }

  // kind 说明这次是什么操作，动作的种类见 motion.js；不传就直接换。
  function renderBookmarks(kind) {
    const grid = $('bookmark-grid');
    const before = kind ? Motion.capture(grid) : null;
    const query = $('search-input').value.trim().toLowerCase();
    const found = data.sites.filter((site) => (query ? site.name.toLowerCase().includes(query) : options.case !== 'empty' && (view.category === 'all' || site.category === view.category)));
    const toggle = $('bookmark-toggle');
    const footBefore = [toggle.hidden, $('search-scope').hidden, toggle.getAttribute('aria-expanded')].join();
    toggle.hidden = Boolean(query) || view.editing;
    toggle.setAttribute('aria-expanded', String(view.expanded));
    const rest = Math.max(0, found.length - COLLAPSED);
    $('bookmark-toggle-label').textContent = view.expanded ? '收起网站' : rest ? `展开其余 ${rest} 个` : '展开';
    $('search-scope').hidden = !query || !found.length;
    Motion.roll($('search-scope'), `全部分类 · ${found.length} 个匹配结果`);
    Motion.roll($('bookmark-count'), view.category === 'all' && !query ? String(data.sites.length) : `${found.length} / ${data.sites.length}`);
    const tiles = (query || view.expanded || view.editing ? found : found.slice(0, COLLAPSED)).map(tileFor);
    if (!query && (view.expanded || view.editing)) tiles.push(addTile());
    for (const old of grid.querySelectorAll(':scope > [data-key]')) old.remove();
    grid.prepend(...tiles);
    grid.classList.toggle('is-editing', view.editing);
    const emptyBefore = $('empty-state').hidden;
    $('empty-state').hidden = found.length > 0;
    $('empty-state').textContent = query ? '没有匹配的网站，按 Enter 搜索整个互联网。' : '这里还很安静，添加一个常去的网站吧。';
    for (const button of $('categories').querySelectorAll('button')) {
      const pressed = button.dataset.category === (query ? 'all' : view.category);
      button.setAttribute('aria-pressed', String(pressed));
      if (pressed) revealGroup(button);
    }
    const dir = Motion.tabs($('categories'), Boolean(kind)) || 1;
    Motion.table(grid, before, kind, dir);
    if (kind && emptyBefore && found.length === 0) Motion.appear($('empty-state'));
    if (kind && footBefore !== [toggle.hidden, $('search-scope').hidden, toggle.getAttribute('aria-expanded')].join()) for (const item of [toggle, $('search-scope')]) if (!item.hidden) Motion.appear(item);
    $('edit-button').setAttribute('aria-pressed', String(view.editing));
    $('edit-icon').setAttribute('href', view.editing ? '#i-check' : '#i-edit');
    Motion.roll($('edit-label'), view.editing ? '完成' : '编辑');
  }

  // 只滚分组那一条，不带动整页。
  function revealGroup(button) {
    const bar = $('categories');
    const a = bar.getBoundingClientRect();
    const b = button.getBoundingClientRect();
    if (b.left < a.left || b.right > a.right - 40) bar.scrollTo({ left: bar.scrollLeft + b.left - a.left - (a.width - b.width) / 2, behavior: Motion.still() ? 'instant' : 'smooth' });
  }

  function renderRecent() {
    const loading = options.case === 'loading';
    const sites = loading || options.case === 'empty' ? [] : data.sites.slice(0, 5);
    $('history-status').hidden = sites.length > 0;
    $('history-status').textContent = loading ? '正在读取历史记录…' : '还没有访问过已保存的网站。';
    $('history-list').replaceChildren(...sites.map((site) => {
      const row = element('li');
      const link = element('a', 'history-link');
      link.href = 'https://example.com/';
      link.title = site.name;
      link.addEventListener('click', (event) => event.preventDefault());
      link.append(logoFor(site), element('span', 'history-title', site.name));
      row.append(link);
      return row;
    }));
  }

  function renderAll() {
    data = makeData(options.data);
    view.category = 'all';
    view.expanded = false;
    view.editing = options.case === 'edit';
    $('search-input').value = options.case === 'none' ? '找不到的网站' : '';
    $('sync-warning').hidden = options.case !== 'warn';
    $('sync-warning').textContent = '和服务器上的数据有冲突，改动先存在本机。请打开设置，选择要保留的版本。';
    $('quote-line').textContent = data.quote;
    renderGroups();
    renderBookmarks();
    renderRecent();
  }

  /* ================= 时钟 ================= */
  function tick() {
    const now = new Date();
    const two = (value) => String(value).padStart(2, '0');
    Motion.digits($('clock-hours'), two(now.getHours()), 420);
    Motion.digits($('clock-minutes'), two(now.getMinutes()), 420);
    Motion.digits($('clock-seconds'), two(now.getSeconds()), 220);
    $('header-date').textContent = `${now.getMonth() + 1}月${now.getDate()}日，${'星期日 星期一 星期二 星期三 星期四 星期五 星期六'.split(' ')[now.getDay()]}`;
    const hour = now.getHours();
    $('greeting').textContent = hour < 6 ? '夜深了，记得好好休息' : hour < 12 ? '早上好，新的一天慢慢来' : hour < 18 ? '下午好，今天也有新的可能' : '晚上好，欢迎回来';
    setTimeout(tick, 1000 - now.getMilliseconds());
  }

  /* ================= 外观和风格 ================= */
  const systemDark = matchMedia('(prefers-color-scheme: dark)');
  const wantedTheme = () => (options.theme === 'auto' ? (systemDark.matches ? 'dark' : 'light') : options.theme);
  function applyTheme() {
    root.dataset.theme = wantedTheme();
    $('theme-icon').setAttribute('href', { light: '#i-sun', dark: '#i-moon', auto: '#i-auto' }[options.theme]);
    drawArt();
  }
  // 整页斜刃横切，两只猫跟着整页一次换完。先等新猫能显示，最多 100 毫秒。
  let themeRequest = 0;
  async function changeTheme() {
    const mine = ++themeRequest;
    const to = wantedTheme();
    if (shown !== 'constructivism' || to === root.dataset.theme) { applyTheme(); Motion.swap($('theme-icon').parentElement); return; }
    if (root.dataset.cat !== 'none') await catReady(to);
    if (mine === themeRequest) cut(to, applyTheme);
  }
  systemDark.addEventListener('change', applyTheme);

  /* 整页转场。kind 决定画法，写在 constructivism.css 和 picker.css 里。连点时掐掉上一次，只留最后一次。 */
  let transition = null;
  function cut(kind, update) {
    transition?.skipTransition();
    if (reduced.matches || document.hidden || !document.startViewTransition) { update(); return; }
    root.dataset.cut = kind;
    const mine = transition = document.startViewTransition(update);
    mine.ready.catch(() => {});
    mine.finished.catch(() => {}).finally(() => {
      if (transition !== mine) return;
      transition = null;
      delete root.dataset.cut;
    });
  }

  // 新样式和猫图都备好才换，中间不会露出没有样式的页面。点回已经显示的风格，也会作废还没到的那次。
  let shown = '';
  let sheet = null;
  let request = 0;
  async function applyStyle(name) {
    const mine = ++request;
    if (name === shown) return;
    const next = element('link');
    next.rel = 'stylesheet';
    next.media = 'not all';
    next.href = `../../styles/${name}.css`;
    const loaded = new Promise((resolve, reject) => { next.onload = resolve; next.onerror = reject; document.head.append(next); });
    await Promise.all([loaded, shown && name === 'constructivism' ? catReady(root.dataset.theme) : null]);
    if (mine !== request) { next.remove(); return; }
    const swap = () => {
      if (mine !== request) { next.remove(); return; }
      next.media = 'all';
      sheet?.remove();
      sheet = next;
      const first = !shown;
      shown = name;
      root.dataset.style = name;
      delete root.dataset.cat;
      $('settings-dialog').classList.toggle('is-previewing', $('settings-dialog').open && name !== options.style);
      drawArt();
      // 海报的样式重新加载时会自己播一遍入场，换风格时直接跳到结尾。
      if (!first) for (const animation of document.getAnimations()) if (animation instanceof CSSAnimation && !animation.effect.pseudoElement?.startsWith('::view-transition') && animation.timeline === document.timeline) animation.finish();
      const pressed = $('categories').querySelector('[aria-pressed="true"]');
      if (pressed) revealGroup(pressed);
      Motion.tabs($('categories'), false);
      renderPanel();
    };
    if (shown) cut(name, swap); else swap();
  }

  /* ================= 红楔和猫 ================= */
  // 节点固定不变，只改属性；红楔是一条路径，页脚模式时第二条才有内容。
  const art = $('style-art');
  document.body.append(Object.assign(element('i', 'page-blade'), { ariaHidden: 'true' }));
  function drawArt() {
    if (shown !== 'constructivism') { art.replaceChildren(); return; }
    if (!art.childElementCount) art.innerHTML = '<svg class="wedge"><path/><path/></svg><div class="cat" hidden><img alt=""></div><i class="ground" hidden></i>';
    drawWedge();
  }
  let artQueued = false;
  function queueArt() {
    if (artQueued) return;
    artQueued = true;
    requestAnimationFrame(() => { artQueued = false; drawArt(); });
  }
  const pageRect = (node) => {
    const box = node.getBoundingClientRect();
    return { left: box.left + scrollX, right: box.right + scrollX, top: box.top + scrollY, bottom: box.bottom + scrollY, width: box.width, height: box.height };
  };
  const points = (list) => `M${list.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`;

  // 猫图能显示了才画；没到或失败时只有搜索那一段红。
  const cats = new Map();
  function catImage(name) {
    if (!cats.has(name)) {
      const image = new Image();
      image.src = `../../art/${name}.webp`;
      const entry = { ready: false };
      entry.done = image.decode().then(() => { entry.ready = true; queueArt(); }, () => {});
      cats.set(name, entry);
    }
    return cats.get(name);
  }
  const catFor = (theme) => (theme === 'dark' ? 'diamond' : 'graphite');
  const catReady = (theme) => Promise.race([catImage(catFor(theme)).done, new Promise((resolve) => setTimeout(resolve, 100))]);

  /* 打开页面：红楔的斜展部分、猫和地线共用一条斜边，从搜索右端推到窗口右边。只演一次。
     按键、点击，或者猫图来得太晚，就直接显示。 */
  const SLOPE = .2;
  let arriving = !reduced.matches;
  setTimeout(() => { if (!art.classList.contains('is-arriving')) arriving = false; }, 500);
  function playArrival(R, T, W, H) {
    if (!arriving) return;
    arriving = false;
    art.style.setProperty('--from', `${R - SLOPE * T}px`);
    art.style.setProperty('--to', `${W}px`);
    art.style.setProperty('--lean', `${SLOPE * H}px`);
    art.classList.add('is-arriving');
    art.addEventListener('animationend', () => art.classList.remove('is-arriving'), { once: true });
  }
  function skipArrival() {
    arriving = false;
    art.getAnimations().forEach((animation) => animation.finish());
  }
  addEventListener('keydown', skipArrival, { capture: true, once: true });
  addEventListener('pointerdown', skipArrival, { capture: true, once: true });

  /* 红楔和搜索外框是同一个图形，按搜索框和猫图的实际位置算。
     side：猫贴首屏右下角；footer：窄而高的窗口，猫站在页脚右边；none：放不下，只在搜索框右端留一个斜角。 */
  function drawWedge() {
    const W = root.clientWidth;
    const H = innerHeight;
    const search = pageRect(document.querySelector('.m-search'));
    const { left: L, top: T, bottom: B } = search;
    const column = W >= 1360 ? 720 : W >= 960 ? 576 : 532;
    const gap = W >= 1360 ? 16 : W >= 960 ? 32 : 24;
    const limit = Math.min(800, Math.max(600, W * .375));
    const height = Math.min(limit, H * 2 / 3, (W - L - column - gap) * 15 / 16);
    const room = H - pageRect(document.querySelector('.workspace')).top;
    let mode = 'none';
    if (W >= 840 && height >= 280 && room >= 424 && H - height - T <= 320) mode = 'side';
    else if (W >= 640 && H >= 860) mode = 'footer';
    if (root.dataset.cat !== mode) { root.dataset.cat = mode; drawWedge(); return; }

    const R = search.right;
    const name = catFor(root.dataset.theme);
    const cat = mode === 'none' ? null : catImage(name);
    const corner = Math.min(48, W - R);
    const block = [[L, T], [R + corner, T], [R, B], [L, B]];
    const shapes = [];
    let frame = null;
    if (!cat?.ready) shapes.push(block);
    else if (mode === 'side') {
      const top = H - height;
      const x = W - .55 * height;
      const k = (x - R) / (W - R);
      const outTop = top - height / 6;
      const outBottom = top + height / 2;
      // 聚焦搜索时上沿可以再抬一点，但不高出耳尖 92 像素。
      const midTop = Math.max(top - 92, Math.min(top - 8, T + (outTop - T) * k) - (lifted ? 12 : 0));
      // 搜索离猫远时上沿往下斜，到右边也不能压过耳朵。
      const endTop = Math.min(T + (midTop - T) / k, top - 20);
      const midBottom = Math.max(B + (outBottom - B) * k, outBottom - (W - x) * 18 / 41);
      shapes.push([[L, T], [R, T], [x, midTop], [W, endTop], [W, outBottom], [x, midBottom], [R, B], [L, B]]);
      frame = { top, height };
    } else {
      const bottom = document.body.scrollHeight;
      const tall = Math.min(460, W * .5);
      const top = bottom - tall;
      shapes.push(block, [[0, top - 34], [W, top - 70], [W, top + tall * .5], [W - .55 * tall, top + tall * .36]]);
      frame = { top, height: tall };
    }
    const [svg, figure, ground] = art.children;
    [...svg.children].forEach((path, i) => path.setAttribute('d', shapes[i] ? points(shapes[i]) : ''));
    figure.hidden = ground.hidden = !frame;
    if (!frame) return;
    const width = frame.height * 16 / 15;
    Object.assign(figure.style, { top: `${frame.top}px`, width: `${width}px`, height: `${frame.height}px` });
    Object.assign(ground.style, { top: `${frame.top + frame.height - 2}px`, width: `${width * .82}px` });
    const image = figure.firstElementChild;
    const source = `../../art/${name}.webp`;
    if (image.getAttribute('src') !== source) image.src = source;
    image.style.left = `${name === 'graphite' ? 3.4375 : -4.0625}%`;
    if (mode === 'side') playArrival(R, T, W, document.body.scrollHeight);
  }

  // 聚焦搜索时红楔张开一点，离开时收回。
  let lifted = false;
  let liftTimer;
  function lift(on) {
    if (on === lifted || shown !== 'constructivism') return;
    lifted = on;
    const svg = art.firstElementChild;
    svg.classList.toggle('is-lifting', on);
    svg.classList.toggle('is-settling', !on);
    clearTimeout(liftTimer);
    liftTimer = setTimeout(() => svg.classList.remove('is-lifting', 'is-settling'), 200);
    drawWedge();
  }

  /* ================= 弹窗和提示条 ================= */
  let toastTimer;
  function toast(message, undo = false) {
    clearTimeout(toastTimer);
    $('toast-message').textContent = message;
    $('toast-action').hidden = !undo;
    if (!$('toast').matches(':popover-open')) $('toast').showPopover();
    toastTimer = setTimeout(() => $('toast').hidePopover(), undo ? 10000 : 4200);
  }
  const fill = (id, list) => $(id).replaceChildren(...list.map(([value, text]) => new Option(text, value)));

  let editingSite = null;
  let removed = null;
  function openBookmark(site) {
    $('bookmark-dialog-title').textContent = site ? '编辑网站' : '添加一个常去的地方';
    $('bookmark-name').value = site?.name ?? '';
    $('bookmark-url').value = site ? 'https://example.com/' : '';
    fill('bookmark-category', data.groups);
    if (site) $('bookmark-category').value = site.category;
    editingSite = site;
    $('bookmark-error').hidden = true;
    $('delete-bookmark').hidden = !site;
    $('bookmark-dialog').showModal();
  }

  function setupDialogs() {
    // 平时只显示图标，名字在展开的列表里，也留给读屏和悬停提示。
    const engine = $('search-engine');
    const face = element('button');
    face.type = 'button';
    face.append(element('selectedcontent'));
    engine.append(face, ...[['google', 'Google'], ['bing', 'Bing'], ['baidu', '百度'], ['duckduckgo', 'DuckDuckGo']].map(([value, name]) => {
      const option = new Option('', value);
      option.append(icon(`engine-${value}`, 'engine-logo'), element('span', 'engine-name', name));
      return option;
    }));
    const nameEngine = () => { engine.title = `搜索引擎：${engine.selectedOptions[0].text.trim()}`; };
    nameEngine();
    engine.addEventListener('change', () => { nameEngine(); Motion.swap(engine.querySelector('selectedcontent') ?? engine); });
    fill('setting-timezone', [['local', '本地时间'], ['a', '上海'], ['b', '东京'], ['c', '伦敦'], ['d', '洛杉矶'], ['e', '纽约']]);
    for (const button of document.querySelectorAll('[data-close]')) button.addEventListener('click', () => button.closest('dialog').close());
    for (const dialog of document.querySelectorAll('dialog')) {
      dialog.addEventListener('click', (event) => {
        if (event.target !== dialog) return;
        const box = dialog.getBoundingClientRect();
        if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
      });
    }
    $('help-button').addEventListener('click', () => $('help-dialog').showModal());
    $('edit-categories').addEventListener('click', () => {
      fill('category-select', [...data.groups, ['', '新增分组…']]);
      fill('category-target', data.groups.slice(1));
      $('category-name').value = data.groups[0][1];
      $('category-count').textContent = '这个分组里有 3 个网站。';
      $('category-dialog').showModal();
    });
    $('category-form').addEventListener('submit', (event) => { event.preventDefault(); $('category-dialog').close(); toast('分组已保存'); });
    $('bookmark-form').addEventListener('submit', (event) => {
      event.preventDefault();
      if (!/\./.test($('bookmark-url').value)) {
        $('bookmark-error').textContent = '请输入完整的 http(s) 网址，或 example.com 这样的域名。';
        $('bookmark-error').hidden = false;
        return;
      }
      $('bookmark-dialog').close();
      const name = $('bookmark-name').value.trim();
      if (editingSite) data.sites = data.sites.map((site) => (site === editingSite ? { ...site, name } : site));
      else data.sites = [...data.sites, { id: `new${Date.now()}`, name, category: $('bookmark-category').value }];
      renderBookmarks(editingSite ? 'edit' : 'add');
      toast('网站已保存');
    });
    $('delete-bookmark').addEventListener('click', () => {
      $('bookmark-dialog').close();
      removed = { site: editingSite, index: data.sites.indexOf(editingSite) };
      data.sites = data.sites.filter((site) => site !== editingSite);
      renderBookmarks('remove');
      toast('网站已移除', true);
    });
    $('toast-action').addEventListener('click', () => {
      $('toast').hidePopover();
      data.sites = data.sites.toSpliced(removed.index, 0, removed.site);
      renderBookmarks('add');
    });

    // 设置：点缩略图马上换整页预览，保存才算数，取消或按 Esc 还原。
    const dialog = $('settings-dialog');
    const choices = () => document.querySelectorAll('[name="style"]');
    $('settings-button').addEventListener('click', () => {
      for (const choice of choices()) choice.checked = choice.value === options.style;
      $('setting-title').value = 'my start';
      $('setting-theme').value = options.theme;
      $('setting-seconds').checked = true;
      $('sync-status').textContent = '已和服务器同步，刚刚。';
      $('sync-now').hidden = false;
      $('sync-conflict').hidden = options.case !== 'warn';
      dialog.returnValue = '';
      dialog.showModal();
    });
    for (const choice of choices()) choice.addEventListener('change', () => applyStyle(choice.value).catch(console.error));
    $('settings-form').addEventListener('submit', (event) => {
      event.preventDefault();
      options.style = [...choices()].find((choice) => choice.checked).value;
      options.theme = $('setting-theme').value;
      remember();
      dialog.close();
      changeTheme();
      toast('设置已保存');
    });
    dialog.addEventListener('close', () => { dialog.classList.remove('is-previewing'); applyStyle(options.style).catch(console.error); });
  }

  function setupPage() {
    $('categories').addEventListener('click', (event) => {
      const button = event.target.closest('button');
      if (!button) return;
      if (button.dataset.category === view.category && !view.expanded && !$('search-input').value) return;
      view.category = button.dataset.category;
      view.expanded = false;
      $('search-input').value = '';
      renderBookmarks('group');
    });
    $('bookmark-toggle').addEventListener('click', () => {
      view.expanded = !view.expanded;
      // 先回到收藏区开头再收，好看到表格往上卷。
      if (!view.expanded && document.querySelector('.nav-head').getBoundingClientRect().top < 0) document.querySelector('.nav-head').scrollIntoView({ block: 'start', behavior: 'instant' });
      renderBookmarks(view.expanded ? 'open' : 'shut');
    });
    $('edit-button').addEventListener('click', () => {
      view.editing = !view.editing;
      $('search-input').value = '';
      renderBookmarks(view.editing ? 'edit' : 'done');
      if (!Motion.still()) $('edit-icon').parentElement.animate({ clipPath: ['inset(0 0 100% 0)', 'inset(0)'] }, { duration: 260, easing: Motion.SNAP });
    });
    $('search-input').addEventListener('input', () => renderBookmarks('type'));
    $('search-input').addEventListener('focus', () => lift(true));
    $('search-input').addEventListener('blur', () => lift(false));
    $('search-form').addEventListener('submit', (event) => { event.preventDefault(); toast('样式稿里不会真的搜索'); });
    $('history-refresh').addEventListener('click', () => { renderRecent(); Motion.deal($('history-list').querySelectorAll('.site-logo')); toast('最近打开已刷新'); });
    $('focus-button').addEventListener('click', () => $('focus-button').setAttribute('aria-pressed', String(document.body.classList.toggle('is-focus'))));
    $('theme-button').addEventListener('click', () => {
      options.theme = { light: 'dark', dark: 'auto', auto: 'light' }[options.theme];
      changeTheme();
      remember();
      renderPanel();
    });
    document.querySelector('.wordmark').addEventListener('click', (event) => event.preventDefault());
    document.addEventListener('keydown', (event) => {
      if (event.isComposing || event.metaKey || event.ctrlKey || event.altKey || document.querySelector('dialog[open]')) return;
      const typing = event.target.closest?.('input, textarea, select');
      if (event.key === '/' && !typing) { event.preventDefault(); $('search-input').focus(); }
      if (event.key === 'Escape' && typing) { $('search-input').value = ''; renderBookmarks('type'); typing.blur(); }
      if (event.key.toLowerCase() === 'h' && !typing) togglePanel();
    });
    const observer = new ResizeObserver(queueArt);
    // 警告出现或消失会把搜索往下推、往上收，也要重画。
    for (const node of [document.body, $('storage-warning'), $('sync-warning'), document.querySelector('.workspace'), document.querySelector('.m-search'), $('bookmark-grid')]) observer.observe(node, { box: 'border-box' });
    addEventListener('resize', queueArt);
  }

  /* ================= 样式稿控制条 =================
     放在 Shadow DOM 里，不受各套样式影响，正式页面没有这一条。 */
  const host = element('div');
  const panel = host.attachShadow({ mode: 'open' });
  function renderPanel() {
    const group = (key, list) => `<span>${Object.entries(list).map(([value, text]) => `<button type="button" data-key="${key}" data-value="${value}" aria-pressed="${options[key] === value}">${text}</button>`).join('')}</span>`;
    panel.innerHTML = `<style>
      :host { position: fixed; right: 12px; bottom: 12px; z-index: 9; max-width: calc(100% - 24px); }
      div { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 4px 10px; padding: 6px 8px; background: #222; color: #ddd; font: 12px/1 system-ui, sans-serif; border-radius: 6px; }
      span { display: flex; flex-wrap: wrap; }
      button { padding: 6px 7px; border: 0; border-radius: 4px; background: none; color: inherit; font: inherit; cursor: pointer; }
      button:hover { background: #444; }
      button[aria-pressed="true"] { background: #eee; color: #111; }
      button:focus-visible { outline: 2px solid #fff; }
      :host(.closed) div > span { display: none; }
    </style><div role="toolbar" aria-label="样式稿控制条">${group('style', STYLES)}${group('theme', { light: '浅色', dark: '深色' })}${group('data', DATA)}${group('case', CASES)}<button type="button" id="fold" title="按 H 也可以">${host.className ? '样式稿' : '收起 H'}</button></div>`;
  }
  function togglePanel() { host.classList.toggle('closed'); if (!host.className) host.removeAttribute('class'); renderPanel(); }
  panel.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.id === 'fold') { togglePanel(); return; }
    const { key, value } = button.dataset;
    options[key] = value;
    remember();
    if (key === 'style') applyStyle(value).catch(console.error);
    else if (key === 'theme') changeTheme();
    else renderAll();
    renderPanel();
  });

  setupDialogs();
  setupPage();
  root.dataset.theme = wantedTheme();
  renderAll();
  renderPanel();
  tick();
  applyStyle(options.style).then(() => applyTheme()).then(() => { document.body.append(host); requestAnimationFrame(() => { root.dataset.live = ''; }); window.mockReady = true; }, console.error);
})();
