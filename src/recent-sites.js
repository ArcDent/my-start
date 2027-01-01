/* 从历史记录里筛出已收藏的站点。同一来源只留一条，用收藏里的内容，按最近访问时间取前 5 个。 */
const LIMIT = 5;

export function recentSavedSites(items, bookmarks) {
  const sites = new Map();
  for (const bookmark of bookmarks) {
    const { origin } = new URL(bookmark.url);
    if (!sites.has(origin)) sites.set(origin, { ...bookmark, lastVisitTime: 0 });
  }
  for (const item of items) {
    if (!Number.isFinite(item?.lastVisitTime) || item.lastVisitTime <= 0) continue;
    const url = URL.parse(item.url);
    if (!/^https?:$/.test(url?.protocol) || url.username || url.password) continue;
    const site = sites.get(url.origin);
    if (site) site.lastVisitTime = Math.max(site.lastVisitTime, item.lastVisitTime);
  }
  return [...sites.values()].filter((site) => site.lastVisitTime > 0)
    .sort((a, b) => b.lastVisitTime - a.lastVisitTime || a.url.localeCompare(b.url)).slice(0, LIMIT);
}
