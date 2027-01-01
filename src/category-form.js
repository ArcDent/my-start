/* 新增、改名和移除分组的弹窗。移除分组只转移里面的网站，不删除收藏。 */
import { validateCategories } from '../shared/state.js';
import { clearSearch, renderBookmarks, view } from './bookmarks.js';
import { $, showError } from './dom.js';
import { save, state } from './store.js';
import { savedToast, toast } from './toast.js';

const options = (items) => items.map((item) => new Option(item.name, item.id));
// 打开弹窗时的分组；期间别的标签页改过，就不让这边覆盖。
let snapshot;
// 已经点过一次「移除」的内容；目标分组或网站变了，要重新确认。
let confirmation = null;

function resetConfirmation() {
  confirmation = null;
  $('delete-category').textContent = '移除分组';
}

function fill() {
  const id = $('category-select').value;
  const item = state.categories.find((entry) => entry.id === id);
  const only = state.categories.length === 1;
  const count = state.bookmarks.filter((bookmark) => bookmark.category === id).length;
  $('category-name').value = item?.name || '';
  $('category-transfer').hidden = !item;
  $('category-error').hidden = true;
  $('save-category').textContent = item ? '保存分组' : '新增分组';
  $('category-target').replaceChildren(...options(state.categories.filter((entry) => entry.id !== id)));
  $('category-count').textContent = only ? '至少保留一个分组，当前分组不能移除。' : `此分组有 ${count} 个网站。移除分组会转移网站，不会删除收藏。`;
  $('category-target-field').hidden = !count || only;
  $('delete-category').disabled = only;
  resetConfirmation();
}

function open() {
  snapshot = JSON.stringify(state.categories);
  $('category-select').replaceChildren(...options(state.categories), new Option('＋ 新建分组', ''));
  $('category-select').value = view.category === 'all' ? state.categories[0].id : view.category;
  fill();
  $('category-dialog').showModal();
  $('category-name').focus();
}

function checkSnapshot() {
  if (snapshot !== JSON.stringify(state.categories)) throw new Error('分组已在其他页面更新，请关闭后重新编辑。');
}

function submit(event) {
  event.preventDefault();
  try {
    checkSnapshot();
    const id = $('category-select').value;
    const item = { id: id || crypto.randomUUID(), name: $('category-name').value };
    const persisted = save({ categories: validateCategories(id ? state.categories.map((entry) => entry.id === id ? item : entry) : [...state.categories, item]) });
    if (!id) { view.category = item.id; view.expanded = true; clearSearch(); }
    renderBookmarks('change');
    $('category-dialog').close();
    savedToast(id ? '分组已更新。' : '新分组已添加。', persisted);
  } catch (error) { showError('category-error', error); }
}

function remove() {
  try {
    checkSnapshot();
    const removed = state.categories.find((item) => item.id === $('category-select').value);
    const target = state.categories.find((item) => item.id === $('category-target').value);
    if (!removed || !target) throw new Error('请保留至少一个分组，并选择有效的转入分组。');
    const moved = state.bookmarks.filter((bookmark) => bookmark.category === removed.id);
    const request = JSON.stringify([removed.id, target.id, moved]);
    if (confirmation !== request) {
      confirmation = request;
      $('delete-category').textContent = `再次点击确认移除（${moved.length} 个网站）`;
      return;
    }
    const index = state.categories.indexOf(removed);
    const persisted = save({
      categories: state.categories.toSpliced(index, 1),
      bookmarks: state.bookmarks.map((bookmark) => bookmark.category === removed.id ? { ...bookmark, category: target.id } : bookmark),
    });
    if (view.category === removed.id) view.category = target.id;
    renderBookmarks('change');
    $('category-dialog').close();
    savedToast(`已移除「${removed.name}」，${moved.length} 个网站已转入「${target.name}」。`, persisted, () => restore(removed, index, target, moved));
  } catch (error) { showError('category-error', error); }
}

// 只把还留在转入分组里的网站移回来，撤销前又被改过分组的不动。
function restore(removed, index, target, moved) {
  try {
    const ids = new Set(moved.map((bookmark) => bookmark.id));
    const persisted = save({
      categories: validateCategories(state.categories.toSpliced(index, 0, removed)),
      bookmarks: state.bookmarks.map((bookmark) => ids.has(bookmark.id) && bookmark.category === target.id ? { ...bookmark, category: removed.id } : bookmark),
    });
    renderBookmarks('change');
    savedToast('分组已恢复。', persisted);
  } catch (error) { toast(error.message); }
}

export function setupCategoryForm() {
  $('edit-categories').addEventListener('click', open);
  $('category-select').addEventListener('change', fill);
  $('category-target').addEventListener('change', resetConfirmation);
  $('category-form').addEventListener('submit', submit);
  $('delete-category').addEventListener('click', remove);
}
