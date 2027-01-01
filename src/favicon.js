/* 收藏的图标：内置品牌图标直接用；其余先显示名称首字，在站点根目录找到合适的图标后再换上。 */
import { element } from './dom.js';
import { faviconCandidates, orderedCandidates, rememberFavicon } from './favicon-index.js';

const SIZE = 32;
const TIMEOUT = 2500;
const pixelRatio = () => Math.max(1, window.devicePixelRatio || 1);
// 同一来源、同一像素密度只探测一次。
const probes = new Map();
// 每个收藏在收藏表格和「最近」里各有一个图标节点，重画时复用，图标不闪。
const logos = new Map();

function loadImage(source) {
  return new Promise((resolve) => {
    const image = element('img', 'site-logo');
    image.alt = '';
    image.width = image.height = SIZE;
    image.referrerPolicy = 'no-referrer';
    image.decoding = 'async';
    let timer;
    const finish = (loaded) => {
      clearTimeout(timer);
      image.onload = image.onerror = null;
      if (!loaded) image.removeAttribute('src');
      resolve(loaded ? image : null);
    };
    image.onload = () => finish(image.naturalWidth > 1 && image.naturalHeight > 1);
    image.onerror = () => finish(false);
    timer = setTimeout(() => finish(false), TIMEOUT);
    image.src = source;
  });
}

// 优先矢量图，其次是够大的位图；都不够大就用找到的最大那张。
async function probe(key, sources, targetSize) {
  const ordered = orderedCandidates(key, sources);
  let best = null;
  let bestSize = 0;
  for (const source of ordered) {
    const image = await loadImage(source);
    if (!image) continue;
    const size = Math.max(image.naturalWidth, image.naturalHeight);
    const known = source === ordered[0] && source !== sources[0];
    if (known || source.endsWith('.svg') || size >= targetSize) { best = image; break; }
    if (size > bestSize) { best = image; bestSize = size; }
  }
  if (best) rememberFavicon(key, best.src);
  return best;
}

function findFavicon(url) {
  const sources = faviconCandidates(url);
  const targetSize = Math.ceil(SIZE * pixelRatio());
  const key = `${sources[0]}@${targetSize}`;
  if (!probes.has(key)) probes.set(key, probe(key, sources, targetSize));
  return probes.get(key);
}

function brandLogo(name) {
  const image = element('img', 'site-logo');
  image.src = `icons/${name}.svg`;
  image.alt = '';
  image.width = image.height = SIZE;
  image.decoding = 'async';
  return image;
}

export function bookmarkLogo(bookmark, place = 'grid') {
  const id = `${place}:${bookmark.id}`;
  const key = `${bookmark.url}|${bookmark.icon}|${bookmark.name}|${pixelRatio()}`;
  const cached = logos.get(id);
  if (cached?.key === key) {
    // 图标还在正在抹掉的格子里时，给那一格留一份副本，免得名称往左跳。
    if (cached.node.closest('.is-leaving')) cached.node.replaceWith(cached.node.cloneNode(true));
    return cached.node;
  }
  const fallback = bookmark.icon ? brandLogo(bookmark.icon)
    : element('span', 'site-logo site-letter', Array.from(bookmark.name)[0].toLocaleUpperCase());
  fallback.setAttribute('aria-hidden', 'true');
  const entry = { key, node: fallback };
  logos.set(id, entry);
  if (!bookmark.icon) findFavicon(bookmark.url).then((image) => image && swapIn(id, entry, image.cloneNode()));
  return fallback;
}

// 换分组时，同一个网站的图标节点已经挪到新格子上。给正在退场的旧格子补一份，名称才不会往左窜。
export function keepLogo(tile, renewed) {
  const logo = tile.querySelector('.site-logo') ? null : renewed?.querySelector('.site-logo');
  if (logo) tile.querySelector('.site-name').before(logo.cloneNode(true));
}

// 等图片真正解码出来再替换首字；期间收藏被改过，就不再换。
function swapIn(id, entry, image) {
  const current = () => logos.get(id) === entry;
  if (!current()) return;
  const fallback = entry.node;
  const show = () => {
    if (!current() || image.naturalWidth <= 1 || image.naturalHeight <= 1) return;
    entry.node = image;
    if (fallback.isConnected) fallback.replaceWith(image);
  };
  image.addEventListener('load', show, { once: true });
  image.addEventListener('error', () => { entry.node = fallback; image.replaceWith(fallback); }, { once: true });
  if (image.complete) show();
}

export function forgetLogos(bookmarks) {
  const ids = new Set(bookmarks.flatMap(({ id }) => [`grid:${id}`, `recent:${id}`]));
  for (const id of logos.keys()) if (!ids.has(id)) logos.delete(id);
}
