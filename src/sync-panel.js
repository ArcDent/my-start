/* 把同步接到页面上：什么时候同步、状态怎么显示、冲突时怎么选。只有扩展会连服务器。 */
import { normalizeUrl } from '../shared/state.js';
import { $ } from './dom.js';
import { applyRemoteState, hasLocalState, latestState, subscribe, unsaved } from './store.js';
import { createSync } from './sync.js';

// 服务器地址由用户在设置里填，只记在本机，不进配置和备份。留空就不同步。
const SERVER_KEY = 'my-start:sync-server';
const META_KEY = 'my-start:sync:v1';
const UPLOAD_DELAY = 800;
const POLL_INTERVAL = 15000;

const inExtension = location.protocol === 'chrome-extension:';
let confirmReplace = false;
let sync = null;
let connection = new AbortController();
let connected = '';

export function syncServer() {
  try { return localStorage.getItem(SERVER_KEY) ?? ''; } catch { return ''; }
}

const permissionFor = (server) => { const { protocol, hostname } = new URL(server); return `${protocol}//${hostname}/*`; };

// 换地址时请 Chrome 允许访问新地址，并收回旧地址的权限。用户不允许就报错，原来的地址不变。
export async function changeServer(input) {
  const before = syncServer();
  const after = input.trim() ? new URL(normalizeUrl(input)).origin : '';
  if (after === before) return;
  const permissions = globalThis.chrome?.permissions;
  if (after && permissions && !await permissions.request({ origins: [permissionFor(after)] })) throw new Error('Chrome 没有获准访问这个服务器，设置没有保存。');
  localStorage.setItem(SERVER_KEY, after);
  // 忘掉和原来那台的同步记录，当作第一次连接：两边不同时让用户选，不会悄悄盖掉本机的改动。
  localStorage.removeItem(META_KEY);
  if (before && permissions && !(after && permissionFor(after) === permissionFor(before))) permissions.remove({ origins: [permissionFor(before)] }).catch(() => {});
  connect();
}

// 这一页有没存进本地的改动时，别的标签页看不到它，它们写下的「已同步」对这一页不算数。
function readMeta() {
  const meta = JSON.parse(localStorage.getItem(META_KEY) || 'null');
  return meta && unsaved ? { ...meta, dirty: true } : meta;
}

function setConfirmReplace(confirming) {
  confirmReplace = confirming;
  $('sync-use-local').textContent = confirming ? '再次点击确认替换服务器' : '用本机版本替换服务器';
}

function showStatus({ code, message }) {
  $('sync-status').textContent = message;
  if (code !== 'syncing') {
    $('sync-warning').hidden = !['conflict', 'offline'].includes(code);
    $('sync-warning').textContent = `${message} 可在设置中的“服务器同步”查看和处理。`;
  }
  $('sync-conflict').hidden = code !== 'conflict';
  if (code !== 'conflict') setConfirmReplace(false);
}

// 按现在的地址重新连接，原来那次连接作废。地址换走又换回来时，也要当成一次新的连接。
function connect() {
  if (!inExtension) {
    $('sync-status').textContent = '只有扩展会连接服务器，当前页面不同步。';
    return;
  }
  const server = connected = syncServer();
  connection.abort();
  connection = new AbortController();
  const { signal } = connection;
  // 另一个标签页刚换了地址，通知可能还没到，所以地址也要对得上。
  const current = () => !signal.aborted && server === syncServer();
  sync = null;
  $('sync-now').hidden = !server;
  if (!server) {
    showStatus({ code: 'off', message: '没有设置服务器，收藏和设置只保存在这台电脑。' });
    return;
  }
  // 马上收起上一台服务器留下的冲突提示。
  showStatus({ code: 'syncing', message: '正在同步…' });
  sync = createSync({
    endpoint: `${server}/api/state`,
    getState: latestState,
    // 几个标签页排队同步，同一时间只有一个在和服务器说话。
    exclusive: (task) => navigator.locks.request('my-start:sync', task),
    hasLocal: hasLocalState,
    readMeta,
    writeMeta: (value) => { if (current()) localStorage.setItem(META_KEY, JSON.stringify(value)); },
    applyRemote: (state) => { if (current()) applyRemoteState(state); },
    status: (status) => { if (current()) showStatus(status); },
    active: current,
    signal,
  });
  sync.run();
}

export function setupSync() {
  connect();
  if (!inExtension) return;

  let uploadTimer;
  subscribe(({ type }) => {
    if (type !== 'edit') return;
    // 另一个标签页刚换了服务器，通知还没到：先连上新的，这次改动才会记到它名下。
    if (connected !== syncServer()) connect();
    if (!sync) return;
    sync.markDirty();
    clearTimeout(uploadTimer);
    uploadTimer = setTimeout(() => sync?.run(), UPLOAD_DELAY);
  });
  window.addEventListener('focus', () => sync?.run());
  setInterval(() => { if (!document.hidden) sync?.run(); }, POLL_INTERVAL);
  // 另一个标签页换了地址，这边跟着换。
  window.addEventListener('storage', (event) => { if (event.key === SERVER_KEY) connect(); });

  $('sync-now').addEventListener('click', () => sync.run());
  $('sync-use-server').addEventListener('click', () => sync.run('server'));
  $('sync-use-local').addEventListener('click', () => {
    if (!confirmReplace) { setConfirmReplace(true); return; }
    sync.run('local');
  });
}
