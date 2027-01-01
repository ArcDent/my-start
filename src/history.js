/* 「最近打开」：从浏览器历史里挑出已收藏的网站。
   历史只在本页临时筛选，不写入配置、备份或服务器，见 docs/adr/0001-local-browser-history.md。 */
import { $, configureLink, element, isConstructivism } from './dom.js';
import { bookmarkLogo } from './favicon.js';
import { dealOut } from './motion.js';
import { recentSavedSites } from './recent-sites.js';
import { state } from './store.js';
import { onStyleChange } from './style.js';

const history = globalThis.chrome?.history;
let latestRequest = 0;
let sites = [];

function showStatus(message) {
  $('history-status').textContent = message;
  $('history-status').hidden = !message;
}

function siteRow(site) {
  const row = element('li');
  const link = element('a', 'history-link');
  configureLink(link, site.url);
  link.title = site.name;
  // 构成主义只露出图标，名称在指到时出现；海报只有名称，就不去取图标。
  if (isConstructivism()) link.append(bookmarkLogo(site, 'recent'));
  link.append(element('span', 'history-title', site.name));
  row.append(link);
  return row;
}

const drawSites = () => $('history-list').replaceChildren(...sites.map(siteRow));

export async function renderHistory() {
  const request = ++latestRequest;
  const button = $('history-refresh');
  // 构成主义里这一栏只有一行图标，重新读取时先留着旧的，免得空一下。
  const keeps = isConstructivism() && sites.length > 0;
  if (!keeps) $('history-list').replaceChildren();
  button.hidden = !history;
  if (!history) { showStatus('加载 Chrome 扩展后可查看最近访问的收藏。'); return; }
  button.disabled = true;
  if (!keeps) showStatus('正在读取历史记录…');
  try {
    const items = await history.search({ text: '', startTime: 0, maxResults: 10000 });
    // 期间又发起过读取，较早的结果作废。
    if (request !== latestRequest) return;
    sites = recentSavedSites(items, state.bookmarks);
    drawSites();
    showStatus(sites.length ? '' : '暂无已保存网站的访问记录。');
  } catch {
    if (request !== latestRequest) return;
    sites = [];
    drawSites();
    showStatus('无法读取历史记录，请检查扩展权限后重试。');
  } finally {
    if (request === latestRequest) button.disabled = false;
  }
}

export function setupHistory() {
  $('history-refresh').addEventListener('click', async () => {
    await renderHistory();
    dealOut([...$('history-list').querySelectorAll('.site-logo')]);
  });
  onStyleChange(drawSites);
  history?.onVisitRemoved.addListener(renderHistory);
}
