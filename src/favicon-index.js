/* 记住每个站点上次成功的图标地址，下次直接用，不再逐个试。
   只存来源、像素密度和图标地址，图片本身由浏览器的 HTTP 缓存管理；最多 200 条，30 天过期。 */
const STORAGE_KEY = 'my-start:favicon-index:v1';
const LIMIT = 200;
const TTL = 30 * 24 * 60 * 60 * 1000;
const MAX_STORED_LENGTH = 1500000;
const PATHS = ['/favicon.svg', '/apple-touch-icon.png', '/android-chrome-192x192.png', '/favicon-96x96.png', '/favicon.png', '/favicon.ico'];

let entries = null;

export const faviconCandidates = (url) => PATHS.map((path) => new URL(url).origin + path);

// 键是「第一个候选地址@像素尺寸」，也就是只含来源，不含收藏的具体页面。
function originOf(key) {
  const match = typeof key === 'string' && key.length <= 2048 ? /^(https?:\/\/[^/@?#]+)\/favicon\.svg@[1-9]\d*$/.exec(key) : null;
  return match?.[1] ?? null;
}

const validSource = (source, origin) => PATHS.some((path) => source === origin + path);

function prune() {
  const now = Date.now();
  entries = new Map([...entries].filter(([, { at }]) => at <= now && now - at < TTL).sort((a, b) => a[1].at - b[1].at).slice(-LIMIT));
}

function load() {
  if (entries) return;
  entries = new Map();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const rows = raw && raw.length <= MAX_STORED_LENGTH ? JSON.parse(raw) : [];
    for (const [key, entry] of rows.slice(-LIMIT)) {
      const origin = originOf(key);
      if (origin && Number.isFinite(entry?.at) && validSource(entry.source, origin)) entries.set(key, { source: entry.source, at: entry.at });
    }
  } catch { /* 读不出来就当没有记录，重新探测。 */ }
}

// 上次成功的地址排最前，其余照旧跟在后面，它失效时还能继续往下试。
export function orderedCandidates(key, sources) {
  load();
  prune();
  const known = entries.get(key)?.source;
  return sources.includes(known) ? [known, ...sources.filter((source) => source !== known)] : sources;
}

// 只在图片确实加载出来以后调用。
export function rememberFavicon(key, source) {
  load();
  const origin = originOf(key);
  if (!origin || !validSource(source, origin)) return;
  entries.set(key, { source, at: Date.now() });
  prune();
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify([...entries])); } catch { /* 存不下时只在本页有效。 */ }
}
