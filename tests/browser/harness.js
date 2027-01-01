/* 浏览器测试共用：启动一个隔离的无头 Chrome，用调试协议操作页面。不连用户自己的浏览器，不访问外网。
   本机 Chrome 不在默认位置时，用环境变量 CHROME_PATH 指定。 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { FILES } from '../../scripts/package.js';

export const root = path.join(import.meta.dirname, '../..');
export const STORAGE_KEY = 'my-start:v1';
export const STYLES = { poster: '海报', constructivism: '构成主义' };
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const CHROME = [process.env.CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((file) => file && existsSync(file));
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp' };

export async function listen(server, port = 0) {
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); });
  return `http://127.0.0.1:${server.address().port}`;
}

export function close(server) {
  server.closeAllConnections();
  return new Promise((resolve) => server.close(resolve));
}

async function serveProject() {
  const server = http.createServer(async (request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    try {
      const body = await readFile(path.join(root, pathname === '/' ? 'index.html' : pathname));
      response.writeHead(200, { 'content-type': TYPES[path.extname(pathname)] || TYPES['.html'] }).end(body);
    } catch { response.writeHead(404).end(); }
  });
  return { url: `${await listen(server)}/`, close: () => close(server) };
}

// 从第一帧起一直记着时长最长的那个动画，放进 open 的 script。
export const WATCH_LONGEST = `
  window.longest = { ms: 0 };
  (function watch() {
    for (const animation of document.getAnimations()) {
      const ms = animation.timeline === document.timeline ? animation.effect.getTiming().duration : 0;
      if (ms > longest.ms) window.longest = { ms, name: animation.animationName ?? animation.transitionProperty ?? '脚本' };
    }
    requestAnimationFrame(watch);
  })();
`;

// 页面里共用的小工具，用 page.run 执行的函数可以直接用。
const HELPERS = `
  window.$ = (id) => document.getElementById(id);
  window.frames2 = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  window.pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  // 跟着滚动走的动画没有播完的时候，不算在内。
  window.playing = () => document.getAnimations().filter((animation) => animation.timeline === document.timeline);
  window.settle = async () => {
    const root = document.documentElement;
    do { await frames2(); await Promise.all(playing().map((animation) => animation.finished.catch(() => {}))); } while (root.dataset.wipe || root.dataset.cut || $('bookmark-grid')?.classList.contains('is-filtering'));
  };
  // 只关心最终画面时用，动画直接跳到结尾。
  window.skipMotion = async () => {
    for (let i = 0; i < 4; i += 1) { await frames2(); playing().forEach((animation) => animation.finish()); }
  };
  window.search = async (value) => {
    const { loadPinyin } = await import('/src/search.js');
    await loadPinyin();
    $('search-input').value = value; $('search-input').dispatchEvent(new Event('input'));
  };
  window.tiles = () => [...document.querySelectorAll('#bookmark-grid > .bookmark[data-key]:not(.bookmark-add)')];
  window.tileNames = () => tiles().map((tile) => tile.querySelector('.site-name').textContent);
  window.pickCategory = (id) => document.querySelector('[data-category="' + id + '"]').click();
  // 构成主义的时钟一位一位地翻，途中新旧两个字都在，只读新的。
  window.clockText = (id) => $(id).dataset.text ?? $(id).textContent;
  // 内容不变，只是把配置写进本地存储。
  window.writeState = () => { $('focus-button').click(); $('focus-button').click(); };
  window.saved = () => JSON.parse(localStorage.getItem('${STORAGE_KEY}'));
  // 像另一个标签页那样换掉整份配置。
  window.applyState = (state) => {
    const newValue = JSON.stringify(state);
    localStorage.setItem('${STORAGE_KEY}', newValue);
    dispatchEvent(new StorageEvent('storage', { key: '${STORAGE_KEY}', newValue }));
  };
`;

function connect(chrome) {
  let nextId = 0;
  let buffer = '';
  const pending = new Map();
  const listeners = new Set();
  chrome.stdio[4].setEncoding('utf8');
  chrome.stdio[4].on('data', (chunk) => {
    const messages = (buffer + chunk).split('\0');
    buffer = messages.pop();
    for (const message of messages.map((text) => JSON.parse(text))) {
      const call = pending.get(message.id);
      pending.delete(message.id);
      if (!call) for (const listener of listeners) listener(message);
      else if (message.error) call.reject(new Error(`${call.method}: ${message.error.message}`));
      else call.resolve(message.result);
    }
  });
  chrome.on('exit', () => { for (const call of pending.values()) call.reject(new Error(`Chrome 已退出，${call.method} 没有完成。`)); });
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    pending.set(++nextId, { method, resolve, reject });
    chrome.stdio[3].write(`${JSON.stringify({ id: nextId, method, params, sessionId })}\0`);
  });
  return { send, listeners };
}

// 和用户的 Chrome 一样开着开发者模式，不然扩展重新加载自己以后会被停用。
async function turnOnDeveloperMode(send) {
  const { targetId } = await send('Target.createTarget', { url: 'chrome://extensions/' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const expression = `new Promise((resolve) => { const ready = () => (chrome.developerPrivate ? resolve() : setTimeout(ready, 20)); ready(); })
    .then(() => chrome.developerPrivate.updateProfileConfiguration({ inDeveloperMode: true }))`;
  await send('Runtime.evaluate', { expression, awaitPromise: true }, sessionId);
  await send('Target.closeTarget', { targetId });
}

// 把会打进安装包的文件复制一份当扩展加载。无头 Chrome 里没人点权限弹窗，所以预先允许访问本机的临时服务。
async function copyExtension() {
  const folder = await mkdtemp(path.join(tmpdir(), 'my-start-extension-'));
  for (const file of FILES) await cp(path.join(root, file), path.join(folder, file), { recursive: true });
  const manifest = path.join(folder, 'manifest.json');
  await writeFile(manifest, JSON.stringify({ ...JSON.parse(await readFile(manifest, 'utf8')), host_permissions: ['http://127.0.0.1/*'] }));
  return folder;
}

// 启动 Chrome。extension 为 true 时加载这个项目的副本作为扩展，也可以给别的文件夹；给了 url 就打开它；都没有时由临时 HTTP 服务提供正式页面。
// scrollbars 为 true 时像 Windows 那样显示占宽度的滚动条，平时藏起来，量尺寸不受影响。
export async function launch({ extension = false, url: fixedUrl = null, scrollbars = false } = {}) {
  if (!CHROME) throw new Error('需要本机 Chrome，可用 CHROME_PATH 指定。');
  const profile = await mkdtemp(path.join(tmpdir(), 'my-start-test-'));
  const chrome = spawn(CHROME, [
    '--headless', '--no-first-run', '--no-default-browser-check', '--force-device-scale-factor=1', ...(scrollbars ? [] : ['--hide-scrollbars']),
    '--disable-background-networking', '--disable-component-update', '--disable-sync', '--use-mock-keychain',
    ...(extension ? ['--enable-unsafe-extension-debugging'] : ['--disable-extensions']),
    '--remote-debugging-pipe', `--user-data-dir=${profile}`, 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const { send, listeners } = connect(chrome);
  const site = extension || fixedUrl ? null : await serveProject();
  const copy = extension === true ? await copyExtension() : null;
  if (extension) await turnOnDeveloperMode(send);
  const url = extension ? `chrome-extension://${(await send('Extensions.loadUnpacked', { path: copy ?? extension })).id}/index.html` : fixedUrl ?? site.url;

  // state 是打开前就存在本地的配置，style 是存着的页面风格，server 是填好的同步服务器地址，script 在页面脚本之前执行。
  async function open({ state = null, style = null, server = null, script = '', width = 1440, height = 900, onRequest } = {}) {
    const { browserContextId } = extension ? {} : await send('Target.createBrowserContext');
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const errors = [];
    const call = (method, params) => send(method, params, sessionId);
    listeners.add(({ method, params, sessionId: from }) => {
      if (from !== sessionId) return;
      if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails.exception?.description || params.exceptionDetails.text);
      if (method === 'Log.entryAdded' && params.entry.level === 'error' && params.entry.source !== 'network') errors.push(params.entry.text);
      if (method === 'Fetch.requestPaused') onRequest(params, call);
    });
    const evaluate = async (expression) => {
      const { result, exceptionDetails } = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
      return result.value;
    };
    const page = {
      url, call, errors, evaluate,
      run: (fn, ...args) => evaluate(`(${fn})(...${JSON.stringify(args)})`),
      async wait(fn, ...args) {
        const deadline = Date.now() + 12000;
        while (Date.now() < deadline) {
          // 页面正在跳转时执行会失败，下一轮再试。
          if (await page.run(fn, ...args).catch(() => false)) return;
          await sleep(30);
        }
        throw new Error(`等了 12 秒条件仍不成立：${fn}`);
      },
      resize: (w, h, deviceScaleFactor = 1) => call('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor, mobile: false }),
      async load() {
        await page.run(() => { window.leaving = true; });
        await call('Page.navigate', { url });
        await page.wait(() => !window.leaving && document.querySelectorAll('#categories button').length > 0);
      },
      async press(key, code = key.length === 1 ? key.toUpperCase().charCodeAt(0) : { Escape: 27, Shift: 16 }[key]) {
        await call('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, windowsVirtualKeyCode: code });
        await call('Input.dispatchKeyEvent', { type: 'keyUp', key, windowsVirtualKeyCode: code });
      },
      type: (text) => call('Input.insertText', { text }),
      media: (features) => call('Emulation.setEmulatedMedia', { features: Object.entries(features).map(([name, value]) => ({ name, value })) }),
    };
    await call('Page.enable'); await call('Runtime.enable'); await call('Log.enable');
    await call('Emulation.setFocusEmulationEnabled', { enabled: true });
    await page.resize(width, height);
    await page.media({ 'prefers-color-scheme': 'light' });
    const seedServer = server ? `localStorage.getItem('my-start:sync-server') ?? localStorage.setItem('my-start:sync-server', '${server}');` : '';
    const seedStyle = style ? `localStorage.getItem('my-start:style') ?? localStorage.setItem('my-start:style', '${style}');` : '';
    const seed = state ? `localStorage.getItem('${STORAGE_KEY}') ?? localStorage.setItem('${STORAGE_KEY}', ${JSON.stringify(JSON.stringify(state))});` : '';
    await call('Page.addScriptToEvaluateOnNewDocument', { source: `if (location.href !== 'about:blank') { ${seed} ${seedStyle} ${seedServer} ${script} } ${HELPERS}` });
    if (onRequest) await call('Fetch.enable', { patterns: [{ urlPattern: '*/api/state' }] });
    await page.load();
    return page;
  }

  async function stop() {
    const exited = new Promise((resolve) => { chrome.once('exit', resolve); });
    chrome.kill();
    await exited;
    await site?.close();
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    if (copy) await rm(copy, { recursive: true, force: true });
  }
  return { open, send, close: stop };
}
