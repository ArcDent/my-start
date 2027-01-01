/* 扩展和同步服务共用的数据定义与校验，不依赖浏览器或 Node 接口。 */
export const CATEGORIES = [
  { id: 'all', name: '全部' }, { id: 'dev', name: '开发' },
  { id: 'ai', name: 'AI' }, { id: 'learn', name: '学习' },
  { id: 'tools', name: '工具' }, { id: 'fun', name: '娱乐' },
  { id: 'free', name: '公益站' }, { id: 'intranet', name: '内网' },
];
export const ENGINES = {
  google: { name: 'Google', url: 'https://www.google.com/search', param: 'q' },
  bing: { name: 'Bing', url: 'https://www.bing.com/search', param: 'q' },
  baidu: { name: '百度', url: 'https://www.baidu.com/s', param: 'wd' },
  duckduckgo: { name: 'DuckDuckGo', url: 'https://duckduckgo.com/', param: 'q' },
};
export const TIMEZONES = {
  local: '本地时间', 'Asia/Shanghai': '上海', 'Asia/Tokyo': '东京',
  'Europe/London': '伦敦', 'America/Los_Angeles': '洛杉矶',
  'America/New_York': '纽约', UTC: '协调世界时',
};
const DEFAULT_BOOKMARKS = [
  ['github', 'GitHub', 'https://github.com/', 'dev'],
  ['linux', 'Linux.do', 'https://linux.do/', 'dev'],
  ['nodeseek', 'NodeSeek', 'https://www.nodeseek.com/', 'dev'],
  ['gemini', 'Gemini', 'https://gemini.google.com/', 'ai'],
  ['zhihu', '知乎', 'https://www.zhihu.com/', 'learn'],
  ['chatgpt', 'ChatGPT', 'https://chatgpt.com/', 'ai'],
  ['bilibili', '哔哩哔哩', 'https://www.bilibili.com/', 'fun'],
  ['x', 'X', 'https://x.com/', 'fun'],
  ['youtube', 'YouTube', 'https://www.youtube.com/', 'fun'],
  ['notion', 'Notion', 'https://www.notion.so/', 'tools'],
  ['claude', 'Claude', 'https://claude.ai/', 'ai'],
  ['figma', 'Figma', 'https://www.figma.com/', 'tools'],
  ['xiaohongshu', '小红书', 'https://www.xiaohongshu.com/', 'fun'],
  ['deepl', 'DeepL', 'https://www.deepl.com/translator', 'learn'],
].map(([icon, name, url, category]) => ({ id: icon, name, url, category, icon }));
const ICONS = new Set(DEFAULT_BOOKMARKS.map((bookmark) => bookmark.icon));
export const DEFAULT_CATEGORY = 'learn';
export const MAX_BOOKMARKS = 200;
// 装得下任何合法配置：200 个最长的网址加最长的便签，带缩进导出约 0.5 MB。
export const MAX_STATE_BYTES = 1024 * 1024;
export const HOST_LIKE = /^(?:localhost|\[[a-f0-9:]+\]|[a-z0-9\u0080-\uffff-]+(?:\.[a-z0-9\u0080-\uffff-]+)+)(?::\d{1,5})?(?:[/?#]|$)/i;
// 回环地址、内网地址、Tailscale 地址和 .local 域名未写协议时默认用 http。
const LOCAL_NETWORK = /^(?:localhost|127(?:\.\d{1,3}){3}|\[::1\]|10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2}|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])(?:\.\d{1,3}){2}|[a-z0-9-]+\.local)(?::\d{1,5})?(?:[/?#]|$)/i;

export function requireText(value, max, label, allowEmpty = false) {
  if (typeof value !== 'string' || value.length > max || (!allowEmpty && !value.trim())) {
    throw new Error(`${label}格式不正确或超出长度限制。`);
  }
  return allowEmpty ? value : value.trim();
}

export function normalizeUrl(value) {
  const raw = requireText(value, 2048, '网址');
  if (/[\s\\\u0000-\u001f\u007f]/u.test(raw)) throw new Error('网址中不能含有空白、控制字符或反斜杠。');
  let candidate = raw;
  if (raw.startsWith('//')) candidate = `https:${raw}`;
  else if (!/^https?:\/\//i.test(raw)) {
    if (!HOST_LIKE.test(raw)) throw new Error('请输入完整的 http(s) 网址，或 example.com 这样的域名。');
    candidate = `${LOCAL_NETWORK.test(raw) ? 'http' : 'https'}://${raw}`;
  }
  let url;
  try { url = new URL(candidate); } catch { throw new Error('这个网址无法解析，请检查域名和端口。'); }
  if (!['https:', 'http:'].includes(url.protocol) || !url.hostname) throw new Error('仅支持 http 和 https 网页。');
  if (url.username || url.password) throw new Error('请移除网址中的用户名和密码后再保存。');
  if (url.href.length > 2048) throw new Error('编码后的网址过长，请使用更短的链接。');
  return url.href;
}

export function validateCategories(value) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 20) throw new Error('请保留 1 至 20 个分组。');
  const ids = new Set(['all']);
  const names = new Set(['全部']);
  return value.map((item) => {
    if (!item || typeof item !== 'object') throw new Error('分组格式不正确。');
    const id = requireText(item.id, 80, '分组 ID');
    const name = requireText(item.name, 16, '分组名称');
    if (!/^[a-z0-9-]+$/.test(id) || ids.has(id)) throw new Error('分组 ID 不正确或重复。');
    if (names.has(name.toLocaleLowerCase())) throw new Error('分组名称不能重复，也不能使用「全部」。');
    ids.add(id);
    names.add(name.toLocaleLowerCase());
    return { id, name };
  });
}

export function validateBookmark(value, categories = CATEGORIES.slice(1)) {
  if (!value || typeof value !== 'object') throw new Error('网站记录格式不正确。');
  const id = requireText(value.id, 80, '网站 ID');
  if (!/^[a-z0-9-]+$/i.test(id)) throw new Error('网站 ID 含有不支持的字符。');
  if (!categories.some((item) => item.id === value.category)) throw new Error('网站分类不正确，请重新选择分组。');
  return {
    id, name: requireText(value.name, 32, '网站名称'), url: normalizeUrl(value.url), category: value.category,
    icon: ICONS.has(value.icon) ? value.icon : '',
  };
}

export function validateState(value) {
  if (!value || typeof value !== 'object' || value.version !== 1) throw new Error('这不是受支持的 My Start 备份（需要 version 1）。');
  if (!Array.isArray(value.bookmarks) || value.bookmarks.length > MAX_BOOKMARKS) throw new Error('备份中的网站列表不正确，最多支持 200 个。');
  const categories = validateCategories(value.categories === undefined ? CATEGORIES.slice(1) : value.categories);
  const bookmarks = value.bookmarks.map((bookmark) => validateBookmark(bookmark, categories));
  if (new Set(bookmarks.map((bookmark) => bookmark.id)).size !== bookmarks.length) throw new Error('备份含有重复的网站 ID。');
  const prefs = value.preferences;
  const theme = ['forest', 'sand'].includes(prefs?.theme) ? 'light' : prefs?.theme;
  if (!prefs || !Object.hasOwn(ENGINES, prefs.engine) || !Object.hasOwn(TIMEZONES, prefs.timezone) || !['light', 'dark', 'auto'].includes(theme)) {
    throw new Error('备份中的搜索引擎、时区或外观设置不正确。');
  }
  if (prefs.sort !== undefined && !['name', 'added'].includes(prefs.sort)) throw new Error('网站排序方式不正确。');
  if (['newTab', 'seconds', 'focus'].some((key) => typeof prefs[key] !== 'boolean')) throw new Error('备份中的开关设置不正确。');
  return {
    version: 1, categories, bookmarks, note: requireText(value.note, 2000, '便签', true),
    preferences: {
      title: requireText(prefs.title, 32, '标题'), engine: prefs.engine, theme,
      timezone: prefs.timezone, sort: prefs.sort ?? 'name', newTab: prefs.newTab, seconds: prefs.seconds, focus: prefs.focus,
    },
  };
}

export function createDefaultState() {
  return {
    version: 1,
    categories: CATEGORIES.slice(1).map((category) => ({ ...category })),
    bookmarks: DEFAULT_BOOKMARKS.map((bookmark) => ({ ...bookmark })),
    note: '',
    preferences: { title: 'My Start', engine: 'google', theme: 'light', sort: 'name', timezone: 'local', newTab: false, seconds: true, focus: false },
  };
}
