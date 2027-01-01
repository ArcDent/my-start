/* 搜索框的跳转目标，以及收藏的筛选和排序。 */
import { ENGINES, HOST_LIKE, normalizeUrl, requireText } from '../shared/state.js';

export function searchTarget(value, engineId) {
  const query = requireText(value, 2048, '搜索内容');
  if (/^(?:javascript|data|vbscript|file|chrome(?:-extension)?|about|blob):/i.test(query) || /^(?!https?:)[a-z][a-z0-9+.-]*:\/\//i.test(query)) {
    throw new Error('这里仅支持网页地址和关键词搜索，不能执行脚本或打开浏览器内部地址。');
  }
  if (/^(?:https?:\/\/|\/\/)/i.test(query) || HOST_LIKE.test(query)) return normalizeUrl(query);
  if (!Object.hasOwn(ENGINES, engineId)) throw new Error('请选择有效的搜索引擎。');
  const engine = ENGINES[engineId];
  const url = new URL(engine.url);
  url.searchParams.set(engine.param, query);
  return url.href;
}

const nameCollator = new Intl.Collator('zh-Hans-CN-u-co-pinyin', { sensitivity: 'base', numeric: true });

export function sortBookmarks(bookmarks, order = 'name') {
  if (order === 'added') return [...bookmarks];
  const group = (name) => /^\p{Script=Han}/u.test(name.trim()) ? 0 : /^[a-z]/i.test(name.trim()) ? 1 : 2;
  return [...bookmarks].sort((a, b) => group(a.name) - group(b.name) || nameCollator.compare(a.name, b.name));
}

// 拼音库只有搜索用得到，点进搜索框时才加载；没有它时只按名称和网址匹配。
let pinyin = null;
let loading = null;
export const pinyinReady = () => pinyin !== null;
export function loadPinyin() {
  loading ??= import('../vendor/tiny-pinyin.js').then((module) => { pinyin = module.default; });
  return loading;
}

const searchNameCache = new Map();
function searchableName(name) {
  if (!pinyin?.isSupported()) return [];
  if (!searchNameCache.has(name)) {
    const tokens = pinyin.parse(name);
    const full = tokens.map((token) => token.target).join('').toLowerCase();
    const initials = tokens.map((token) => token.type === 2 ? token.target[0] : token.target).join('').toLowerCase();
    if (searchNameCache.size >= 400) searchNameCache.delete(searchNameCache.keys().next().value);
    searchNameCache.set(name, [full, initials]);
  }
  return searchNameCache.get(name);
}

export function filterBookmarks(bookmarks, category, query) {
  const term = query.trim().toLocaleLowerCase();
  if (!term) return bookmarks.filter((bookmark) => category === 'all' || bookmark.category === category);
  const phonetic = term.replace(/[üǖǘǚǜ]/g, 'v').normalize('NFD').replace(/[\u0300-\u036f\s'’-]/g, '').replace(/u:/g, 'v');
  return bookmarks.filter((bookmark) => `${bookmark.name} ${bookmark.url}`.toLocaleLowerCase().includes(term)
    || /^[a-z]+$/.test(phonetic) && searchableName(bookmark.name).some((name) => name.includes(phonetic)));
}
