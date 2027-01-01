/* 分组标签、搜索框和收藏表格。 */
import { CATEGORIES, DEFAULT_CATEGORY } from '../shared/state.js';
import { $, configureLink, element, icon, setText } from './dom.js';
import { bookmarkLogo, forgetLogos } from './favicon.js';
import { captureGrid, openFrom, playEditButton, playGrid, rollText, slideTabs } from './motion.js';
import { filterBookmarks, loadPinyin, pinyinReady, searchTarget, sortBookmarks } from './search.js';
import { state } from './store.js';
import { onStyleChange } from './style.js';
import { toast } from './toast.js';

const COLLAPSED_COUNT = 10;

// 只在当前页面有效的浏览状态，不保存。
export const view = { category: DEFAULT_CATEGORY, expanded: false, editing: false };

let openEditor = () => {};
let renderedCategories;
let waitingForPinyin = false;

export function clearSearch() { $('search-input').value = ''; }

function renderCategories() {
  const { categories } = state;
  if (view.category !== 'all' && !categories.some((item) => item.id === view.category)) {
    view.category = categories.some((item) => item.id === DEFAULT_CATEGORY) ? DEFAULT_CATEGORY : categories[0].id;
  }
  if (renderedCategories === categories) return;
  renderedCategories = categories;
  $('categories').replaceChildren(...[CATEGORIES[0], ...categories].map((item) => {
    const button = element('button', '', item.name);
    button.dataset.category = item.id;
    button.type = 'button';
    return button;
  }));
}

function bookmarkTile(bookmark) {
  const tile = element(view.editing ? 'button' : 'a', 'bookmark');
  tile.dataset.key = `site:${bookmark.id}`;
  if (view.editing) {
    tile.type = 'button';
    tile.setAttribute('aria-label', `编辑 ${bookmark.name}`);
    tile.addEventListener('click', () => openEditor(bookmark.id));
    tile.append(icon('i-edit', 'icon edit-indicator'));
  } else {
    configureLink(tile, bookmark.url);
    tile.title = `${bookmark.name}\n${bookmark.url}`;
  }
  tile.append(bookmarkLogo(bookmark), element('span', 'site-name', bookmark.name));
  return tile;
}

function addTile() {
  const tile = element('button', 'bookmark bookmark-add');
  tile.dataset.key = 'add';
  tile.type = 'button';
  tile.append(icon('i-plus'), element('span', 'site-name', '添加网站'));
  tile.addEventListener('click', () => openEditor());
  return tile;
}

// 表格下方的一行脚注：平时是展开按钮，搜索时换成匹配数量。正在抹掉的那个不改字，免得退场途中文字跳一下。
function renderFoot(searching, total, animated) {
  const toggle = $('bookmark-toggle');
  const scope = $('search-scope');
  const look = () => [toggle.hidden, scope.hidden, toggle.getAttribute('aria-expanded')].join();
  const before = look();
  toggle.hidden = searching || view.editing;
  toggle.setAttribute('aria-expanded', String(view.expanded));
  const remaining = Math.max(0, total - COLLAPSED_COUNT);
  if (!toggle.hidden) setText($('bookmark-toggle-label'), view.expanded ? '收起网站' : remaining ? `展开其余 ${remaining} 个` : '展开');
  scope.hidden = !searching || !total;
  if (!scope.hidden) rollText(scope, `全部分类 · ${total} 个匹配结果`);
  if (animated && look() !== before) for (const item of [toggle, scope]) if (!item.hidden) openFrom(item);
}

// 分组多到一行放不下时，把选中的滚到看得见的地方。只滚这一条，不带动整页。
function revealCategory(button, animated) {
  const bar = $('categories');
  const shown = bar.getBoundingClientRect();
  const box = button.getBoundingClientRect();
  if (box.left >= shown.left && box.right <= shown.right - 40) return;
  const smooth = animated && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  bar.scrollTo({ left: bar.scrollLeft + box.left - shown.left - (shown.width - box.width) / 2, behavior: smooth ? 'smooth' : 'instant' });
}

// kind 说明这次是什么操作，种类见 motion.js 的 captureGrid；不传就直接换内容。
export function renderBookmarks(kind) {
  waitingForPinyin = false;
  renderCategories();
  forgetLogos(state.bookmarks);
  const query = $('search-input').value;
  const searching = Boolean(query.trim());
  const found = sortBookmarks(filterBookmarks(state.bookmarks, view.category, query), state.preferences.sort);
  const grid = $('bookmark-grid');
  const before = captureGrid(grid, kind);

  renderFoot(searching, found.length, Boolean(kind));
  rollText($('bookmark-count'), view.category === 'all' && !searching ? String(state.bookmarks.length) : `${found.length} / ${state.bookmarks.length}`);
  const visible = searching || view.expanded || view.editing ? found : found.slice(0, COLLAPSED_COUNT);
  const tiles = visible.map(bookmarkTile);
  if (searching) for (const tile of tiles) tile.classList.add('is-hit');
  if (!searching && (view.expanded || view.editing)) tiles.push(addTile());
  const current = searching ? 'all' : view.category;
  for (const button of $('categories').querySelectorAll('button')) {
    const selected = button.dataset.category === current;
    button.setAttribute('aria-pressed', String(selected));
    if (selected) revealCategory(button, Boolean(kind) && kind !== 'intro');
  }
  const direction = slideTabs($('categories'), Boolean(kind));
  grid.classList.toggle('is-editing', view.editing);
  playGrid(grid, before, tiles, kind, direction);

  const wasEmpty = !$('empty-state').hidden;
  $('empty-state').hidden = found.length > 0;
  setText($('empty-state'), searching ? '没有匹配的网站，按 Enter 搜索整个互联网。' : '这里还很安静，添加一个常去的网站吧。');
  if (kind && !wasEmpty && !found.length) openFrom($('empty-state'));
  $('edit-button').setAttribute('aria-pressed', String(view.editing));
  $('edit-icon').setAttribute('href', view.editing ? '#i-check' : '#i-edit');
  rollText($('edit-label'), view.editing ? '完成' : '编辑');
}

// 第一次搜索要等拼音库。等的时候继续输入也只画一次，免得刚开始的进场动画被重画打断；期间别处已经重画过，就不再画。
async function searchChanged() {
  if (!pinyinReady()) {
    if (waitingForPinyin) return;
    waitingForPinyin = true;
    await loadPinyin();
    if (!waitingForPinyin) return;
  }
  renderBookmarks('type');
}

export function setupBookmarks({ onEdit }) {
  openEditor = onEdit;
  $('categories').addEventListener('click', (event) => {
    const button = event.target.closest('[data-category]');
    if (!button || button.dataset.category === view.category && !view.expanded && !$('search-input').value) return;
    view.category = button.dataset.category;
    view.expanded = false;
    clearSearch();
    renderBookmarks('group');
  });
  $('bookmark-toggle').addEventListener('click', () => {
    view.expanded = !view.expanded;
    // 已经滚远了就先回到收藏区开头再收，不然会被甩到页面底部。
    const head = document.querySelector('.nav-head');
    if (!view.expanded && head.getBoundingClientRect().top < 0) head.scrollIntoView({ block: 'start', behavior: 'instant' });
    renderBookmarks(view.expanded ? 'open' : 'shut');
  });
  $('edit-button').addEventListener('click', () => {
    view.editing = !view.editing;
    clearSearch();
    renderBookmarks(view.editing ? 'edit' : 'done');
    playEditButton($('edit-button'));
  });

  onStyleChange(() => renderBookmarks());

  const input = $('search-input');
  input.addEventListener('focus', loadPinyin, { once: true });
  input.addEventListener('input', searchChanged);
  $('search-form').addEventListener('submit', (event) => {
    event.preventDefault();
    try {
      const target = searchTarget(input.value, state.preferences.engine);
      if (state.preferences.newTab) window.open(target, '_blank', 'noopener,noreferrer');
      else window.location.assign(target);
    } catch (error) { toast(error.message); }
  });
  document.addEventListener('keydown', (event) => {
    if (event.isComposing || event.metaKey || event.ctrlKey || event.altKey || document.querySelector('dialog[open]')) return;
    if (event.key === '/' && !event.target.closest?.('input, textarea, select')) { event.preventDefault(); input.focus(); }
    if (event.key === 'Escape' && event.target === input) { clearSearch(); renderBookmarks('type'); input.blur(); }
  });
}
