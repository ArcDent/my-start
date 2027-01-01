/* 添加、修改和移除网站的弹窗。 */
import { MAX_BOOKMARKS, normalizeUrl, validateBookmark } from '../shared/state.js';
import { renderBookmarks, view } from './bookmarks.js';
import { $, showError } from './dom.js';
import { createFields } from './form-fields.js';
import { save, state, subscribe } from './store.js';
import { savedToast, toast } from './toast.js';

const fields = createFields();
let editingId = null;
let deleteConfirmed = false;

const hasCategory = (id) => state.categories.some((item) => item.id === id);

function renderCategoryOptions() {
  const selected = $('bookmark-category').value;
  $('bookmark-category').replaceChildren(...state.categories.map((item) => new Option(item.name, item.id)));
  $('bookmark-category').value = selected;
}

const valuesOf = ({ name, url, category }) => ({ 'bookmark-name': name, 'bookmark-url': url, 'bookmark-category': category });

// 弹窗开着时别处改了收藏或分组。
function refresh() {
  const bookmark = state.bookmarks.find((item) => item.id === editingId);
  fields.refresh(bookmark ? valuesOf(bookmark) : {}, renderCategoryOptions);
}

export function openBookmarkForm(id = null) {
  const bookmark = state.bookmarks.find((item) => item.id === id);
  if (id && !bookmark) { toast('这个网站已在其他标签页移除。'); return; }
  if (!id && state.bookmarks.length >= MAX_BOOKMARKS) { toast(`最多支持 ${MAX_BOOKMARKS} 个网站，请先整理现有收藏。`); return; }
  editingId = id;
  deleteConfirmed = false;
  $('bookmark-dialog-title').textContent = id ? '编辑这个常去的地方' : '添加一个常去的地方';
  renderCategoryOptions();
  fields.fill(valuesOf(bookmark ?? {
    name: '', url: '', category: view.category !== 'all' ? view.category : hasCategory('tools') ? 'tools' : state.categories[0].id,
  }));
  $('delete-bookmark').hidden = !id;
  $('delete-bookmark').textContent = '移除网站';
  $('bookmark-error').hidden = true;
  $('bookmark-dialog').showModal();
  $('bookmark-name').focus();
}

function submit(event) {
  event.preventDefault();
  try {
    const original = state.bookmarks.find((item) => item.id === editingId);
    if (editingId && !original) throw new Error('此网站已在另一个标签页移除，请关闭后重试。');
    if (!editingId && state.bookmarks.length >= MAX_BOOKMARKS) throw new Error(`最多支持 ${MAX_BOOKMARKS} 个网站。`);
    const url = normalizeUrl($('bookmark-url').value);
    // 换了域名就不再沿用原来的品牌图标。
    const sameSite = original && new URL(original.url).hostname === new URL(url).hostname;
    const bookmark = validateBookmark({
      id: editingId || crypto.randomUUID(), name: $('bookmark-name').value, url, category: $('bookmark-category').value,
      icon: sameSite ? original.icon : '',
    }, state.categories);
    const persisted = save({ bookmarks: original ? state.bookmarks.map((item) => item === original ? bookmark : item) : [...state.bookmarks, bookmark] });
    if (view.category !== 'all') view.category = bookmark.category;
    if (!original) view.expanded = true;
    renderBookmarks(original ? 'change' : 'add');
    $('bookmark-dialog').close();
    savedToast(original ? '网站已更新。' : '新网站已加入导航。', persisted);
  } catch (error) { showError('bookmark-error', error); }
}

function remove() {
  if (!deleteConfirmed) {
    deleteConfirmed = true;
    $('delete-bookmark').textContent = '再次点击确认移除';
    return;
  }
  const index = state.bookmarks.findIndex((bookmark) => bookmark.id === editingId);
  if (index < 0) { $('bookmark-dialog').close(); return; }
  const removed = state.bookmarks[index];
  const persisted = save({ bookmarks: state.bookmarks.toSpliced(index, 1) });
  renderBookmarks('remove');
  $('bookmark-dialog').close();
  savedToast(`已移除「${removed.name}」。`, persisted, () => restore(removed, index));
}

function restore(removed, index) {
  if (state.bookmarks.some((bookmark) => bookmark.id === removed.id)) return;
  if (state.bookmarks.length >= MAX_BOOKMARKS) { toast('收藏已满，无法恢复。'); return; }
  // 原来的分组可能在这期间被移除了。
  const bookmark = hasCategory(removed.category) ? removed : { ...removed, category: state.categories[0].id };
  const persisted = save({ bookmarks: state.bookmarks.toSpliced(index, 0, bookmark) });
  renderBookmarks('add');
  savedToast('网站已恢复。', persisted);
}

export function setupBookmarkForm() {
  $('bookmark-form').addEventListener('submit', submit);
  $('delete-bookmark').addEventListener('click', remove);
  subscribe(({ type }) => { if (type === 'replace' && $('bookmark-dialog').open) refresh(); });
}
