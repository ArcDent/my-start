/* 用两个隔离的 Chrome 加载真实扩展，当作两台设备，和本机临时的同步服务对接。 */
import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer as createProbe } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { FILES } from '../../scripts/package.js';
import { createServer } from '../../server/index.js';
import { createDefaultState } from '../../shared/state.js';
import { close, launch, listen, root, sleep } from './harness.js';

const SYNCED = '已与服务器同步';
let dataDir;
let server;
let origin;
const devices = [];

// Host 校验要用到端口，所以先占一个端口再建服务。
async function freePort() {
  const probe = createProbe();
  await listen(probe);
  const { port } = probe.address();
  await new Promise((resolve) => probe.close(resolve));
  return port;
}
async function startServer(port) {
  origin = `http://127.0.0.1:${port}`;
  server = await createServer({ dataDir, privateNetwork: true, allowExtensionSync: true, allowedOrigins: [origin] });
  await listen(server, port);
}
const remote = async () => (await (await fetch(`${origin}/api/state`)).json()).state;

async function openDevice() {
  const browser = await launch({ extension: true });
  const device = { browser, offline: false };
  devices.push(device);
  device.page = await browser.open({ server: origin, onRequest: ({ requestId }, call) => {
    const action = device.offline ? call('Fetch.failRequest', { requestId, errorReason: 'InternetDisconnected' }) : call('Fetch.continueRequest', { requestId });
    action.catch(() => {});
  } });
  device.synced = () => device.page.wait((text) => $('sync-status').textContent === text, SYNCED);
  device.rename = (title) => device.page.run((value) => { $('settings-button').click(); $('setting-title').value = value; $('settings-form').requestSubmit(); }, title);
  device.title = () => device.page.run(() => $('page-title').textContent);
  device.poll = () => device.page.run(() => { dispatchEvent(new Event('focus')); });
  return device;
}

before(async () => { dataDir = await mkdtemp(path.join(tmpdir(), 'my-start-sync-')); await startServer(await freePort()); });
after(async () => {
  await Promise.all(devices.map(({ browser }) => browser.close()));
  await close(server);
  await rm(dataDir, { recursive: true, force: true });
});

let first;
let second;
const waitRemote = async (matches) => { for (let i = 0; i < 200; i += 1) { if (matches(await remote())) return; await new Promise((resolve) => setTimeout(resolve, 30)); } assert.fail('服务器上的配置没有更新'); };

test('第一台设备上传配置，第二台自动载入，旧版留下的风格字段不影响', async () => {
  const state = createDefaultState(); state.note = '早先写的便签'; state.preferences.title = '服务器上的标题';
  await fetch(`${origin}/api/state`, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-My-Start': '1' }, body: JSON.stringify({ revision: 0, state: { ...state, preferences: { ...state.preferences, style: 'terminal', color: 'blue' } } }) });
  [first, second] = await Promise.all([openDevice(), openDevice()]);
  await Promise.all([first.synced(), second.synced()]);
  assert.equal(await first.page.run(() => location.protocol), 'chrome-extension:');
  assert.deepEqual([await first.title(), await second.title()], ['服务器上的标题', '服务器上的标题']);
  await first.rename('设备一改的标题');
  await waitRemote((value) => value.preferences.title === '设备一改的标题');
  assert.equal((await remote()).note, '早先写的便签');
});

test('自定义分组和改名会更新到另一台打开着的页面', async () => {
  await first.page.run(() => {
    $('edit-categories').click(); $('category-select').value = ''; $('category-select').dispatchEvent(new Event('change'));
    $('category-name').value = '同步分组'; $('category-form').requestSubmit();
  });
  await waitRemote((value) => value.categories.at(-1).name === '同步分组');
  const { id } = (await remote()).categories.at(-1);
  await second.poll();
  await second.page.wait((key) => document.querySelector(`[data-category="${key}"]`)?.textContent === '同步分组', id);
  await first.page.run(() => { $('edit-categories').click(); $('category-name').value = '同步改名'; $('category-form').requestSubmit(); });
  await waitRemote((value) => value.categories.at(-1).name === '同步改名');
  await second.poll();
  await second.page.wait((key) => document.querySelector(`[data-category="${key}"]`)?.textContent === '同步改名', id);
});

test('离线改动会保留，双方都改过时要确认两次才覆盖服务器', async () => {
  first.offline = true;
  await first.rename('设备一离线改动');
  await first.page.wait(() => !$('sync-warning').hidden);
  await second.rename('设备二在线改动');
  await waitRemote((value) => value.preferences.title === '设备二在线改动');
  first.offline = false;
  await first.poll();
  await first.page.wait(() => !$('sync-conflict').hidden);
  assert.equal(await first.title(), '设备一离线改动');
  assert.equal((await remote()).preferences.title, '设备二在线改动');
  await first.page.run(() => $('sync-use-local').click());
  assert.equal((await remote()).preferences.title, '设备二在线改动');
  await first.page.run(() => $('sync-use-local').click());
  await waitRemote((value) => value.preferences.title === '设备一离线改动');
});

test('同一台设备开两个标签页，上传途中另一页又改了，最后都到服务器', async () => {
  await second.poll(); await second.synced();
  let release;
  const released = new Promise((resolve) => { release = resolve; });
  let uploading;
  const arrived = new Promise((resolve) => { uploading = resolve; });
  const tab = await second.browser.open({ onRequest: async ({ requestId, request }, call) => {
    if (request.method === 'PUT') { uploading(); await released; }
    await call('Fetch.continueRequest', { requestId }).catch(() => {});
  } });
  await tab.wait((text) => $('sync-status').textContent === text, SYNCED);
  await tab.run(() => { $('settings-button').click(); $('setting-title').value = '标签页二改的标题'; $('settings-form').requestSubmit(); });
  await arrived;
  await second.page.run(() => { $('focus-button').click(); });
  release();
  await waitRemote(({ preferences }) => preferences.title === '标签页二改的标题' && preferences.focus);
  await second.synced();
  assert.deepEqual(await second.page.run(() => [$('page-title').textContent, saved().preferences.focus, $('sync-conflict').hidden]), ['标签页二改的标题', true, true]);
  assert.deepEqual(tab.errors, []);
  await first.poll();
  await first.page.wait(() => $('page-title').textContent === '标签页二改的标题');
});

test('本地存不下时，别的标签页先同步过，这一页的改动也能传到服务器', async () => {
  const tab = await second.browser.open();
  await tab.wait((text) => $('sync-status').textContent === text, SYNCED);
  await tab.run(() => {
    // 只让配置写不进去，同步标记照常能写。
    const { setItem } = Storage.prototype;
    Storage.prototype.setItem = function (key, value) { if (key === 'my-start:v1') throw new Error('quota'); setItem.call(this, key, value); };
    $('settings-button').click(); $('setting-title').value = '没存进本地的标题'; $('settings-form').requestSubmit();
    // 像别的标签页刚同步完那样，把标记改成已同步。
    const meta = JSON.parse(localStorage.getItem('my-start:sync:v1'));
    setItem.call(localStorage, 'my-start:sync:v1', JSON.stringify({ ...meta, dirty: false }));
  });
  await waitRemote(({ preferences }) => preferences.title === '没存进本地的标题');
  assert.equal(await tab.run(() => $('page-title').textContent), '没存进本地的标题');
  assert.deepEqual(tab.errors, []);
  await tab.run(() => window.close());
  await second.poll();
  await second.page.wait(() => $('page-title').textContent === '没存进本地的标题');
  await first.poll();
  await first.page.wait(() => $('page-title').textContent === '没存进本地的标题');
});

test('换了页面风格，同一台设备的另一个标签页跟着换，不会传到服务器', async () => {
  const tab = await second.browser.open();
  await tab.wait((text) => $('sync-status').textContent === text, SYNCED);
  const choose = (style) => tab.run((name) => { $('settings-button').click(); document.querySelector(`.style-card input[value="${name}"]`).click(); $('settings-form').requestSubmit(); }, style);
  const bothShow = (style) => Promise.all([tab, second.page].map((page) => page.wait((name) => document.documentElement.dataset.style === name, style)));
  await choose('constructivism');
  await bothShow('constructivism');
  await tab.wait((text) => $('sync-status').textContent === text, SYNCED);
  assert.doesNotMatch(JSON.stringify(await remote()), /constructivism|"style"/);
  assert.equal(await first.page.run(() => document.documentElement.dataset.style), 'poster');
  await choose('poster');
  await bothShow('poster');
  assert.deepEqual(tab.errors, []);
  await tab.run(() => window.close());
});

test('服务重启后配置还在，重新打开页面也能同步', async () => {
  const { port } = server.address();
  await close(server);
  await startServer(port);
  await second.page.load();
  await second.synced();
  await second.page.wait(() => $('page-title').textContent === '没存进本地的标题');
});

test('浏览历史只在本机筛选，不进本地配置也不上传，删除后列表跟着更新', async () => {
  const visited = ['https://github.com/private?q=secret', 'https://github.com/other', 'https://linux.do/latest', 'https://unsaved.example.test/private'];
  await first.page.run(async (urls) => {
    for (const url of urls) { await chrome.history.addUrl({ url }); await pause(10); }
    $('history-refresh').click();
  }, visited);
  await first.page.wait(() => document.querySelectorAll('#history-list a').length === 2);
  assert.deepEqual(await first.page.run(() => Array.from(document.querySelectorAll('#history-list a'), (link) => [link.textContent, link.href])), [['Linux.do', 'https://linux.do/'], ['GitHub', 'https://github.com/']]);
  assert.equal(await first.page.run(() => /secret|example\.test/.test(JSON.stringify({ ...localStorage }))), false);
  assert.doesNotMatch(JSON.stringify(await remote()), /secret|example\.test/);
  await first.page.run(async (urls) => { for (const url of urls) await chrome.history.deleteUrl({ url }); }, visited);
  await first.page.wait(() => !document.querySelector('#history-list a') && $('history-status').textContent === '暂无已保存网站的访问记录。');
});

test('服务器地址默认留空，不连任何服务器；填了才同步，换一台时不会盖掉本机的改动', async () => {
  const otherDir = await mkdtemp(path.join(tmpdir(), 'my-start-sync-'));
  const otherOrigin = `http://127.0.0.1:${await freePort()}`;
  const other = await createServer({ dataDir: otherDir, privateNetwork: true, allowExtensionSync: true, allowedOrigins: [otherOrigin] });
  await listen(other, Number(new URL(otherOrigin).port));
  const requests = [];
  const browser = await launch({ extension: true });
  devices.push({ browser });
  const page = devices.at(-1).page = await browser.open({ onRequest: ({ requestId, request }, call) => { requests.push(request.url); call('Fetch.continueRequest', { requestId }).catch(() => {}); } });
  const enter = (address) => page.run((value) => { $('settings-button').click(); $('setting-server').value = value; $('settings-form').requestSubmit(); }, address);
  const stored = () => page.run(() => localStorage.getItem('my-start:sync-server'));
  const status = (text) => page.wait((wanted) => $('sync-status').textContent === wanted, text);
  try {
    await status('没有设置服务器，收藏和设置只保存在这台电脑。');
    await page.run(async () => { writeState(); dispatchEvent(new Event('focus')); await pause(1000); });
    assert.deepEqual(requests, []);
    assert.deepEqual(await page.run(() => [$('sync-now').hidden, $('sync-warning').hidden]), [true, true]);

    // 用户在 Chrome 的弹窗里点了拒绝，或者地址填错：报错，不保存，也不连。
    await page.run(() => { window.realRequest = chrome.permissions.request; chrome.permissions.request = async () => false; });
    await enter(origin);
    await page.wait(() => !$('settings-error').hidden && $('settings-dialog').open);
    await page.run(() => { chrome.permissions.request = realRequest; $('settings-dialog').close(); });
    await enter('不是地址');
    await page.wait(() => !$('settings-error').hidden);
    await page.run(() => $('settings-dialog').close());
    assert.deepEqual([await stored(), requests], [null, []]);

    // 省略 http:// 也行。这台设备已有自己的配置，和服务器不同，所以先问用哪一份。
    await enter(`${origin.slice(7)}/`);
    await page.wait(() => !$('sync-conflict').hidden);
    assert.equal(await stored(), origin);
    await page.run(() => $('sync-use-server').click());
    await status(SYNCED);

    // 清空之后不再连，本机的收藏还在。
    const before = await page.run(() => saved().bookmarks.length);
    await enter('');
    await status('没有设置服务器，收藏和设置只保存在这台电脑。');
    requests.length = 0;
    await page.run(async () => { $('settings-button').click(); $('setting-title').value = '断开时改的标题'; $('settings-form').requestSubmit(); dispatchEvent(new Event('focus')); await pause(1000); });
    assert.deepEqual([requests, await page.run(() => saved().bookmarks.length)], [[], before]);

    // 断开期间改过，再连回同一台，也要先问。
    await enter(origin);
    await page.wait(() => !$('sync-conflict').hidden);
    assert.equal(await page.run(() => saved().preferences.title), '断开时改的标题');

    // 旧请求还在路上时清空地址、改标题、再连回同一台：旧请求作废，改动还在，照样先问。
    await page.run(() => $('sync-use-server').click());
    await status(SYNCED);
    await page.run(async (address) => {
      const real = window.fetch;
      let release;
      const gate = new Promise((resolve) => { release = resolve; });
      // 服务器已经答复、页面还没收到的时候，才开始换地址。
      const answered = new Promise((resolve) => { window.fetch = async (url, options) => { window.fetch = real; const answer = await real(url, { ...options, signal: undefined }); resolve(); await gate; return answer; }; });
      const submit = async (id, value) => { $('settings-button').click(); $(id).value = value; $('settings-form').requestSubmit(); await pause(50); };
      dispatchEvent(new Event('focus'));
      await answered;
      await submit('setting-server', '');
      await submit('setting-title', '断开时改的标题');
      await submit('setting-server', address);
      release(); await pause(300);
    }, origin);
    await page.wait(() => !$('sync-conflict').hidden);
    assert.equal(await page.run(() => saved().preferences.title), '断开时改的标题');
    assert.notEqual((await remote()).preferences.title, '断开时改的标题');

    // 设置开着时，另一个标签页换了服务器，这边的地址跟着换；正在填的不动。
    const second = await browser.open();
    const enterThere = (address) => second.run((value) => { $('settings-button').click(); $('setting-server').value = value; $('settings-form').requestSubmit(); }, address);
    await page.run(() => $('settings-button').click());
    await enterThere('');
    await page.wait(() => $('setting-server').value === '');
    await page.run(() => { $('setting-server').value = 'typing.example'; });
    await enterThere(origin);
    await page.wait((address) => localStorage.getItem('my-start:sync-server') === address && !$('sync-conflict').hidden, origin);
    assert.equal(await page.run(() => $('setting-server').value), 'typing.example');
    await page.run(() => $('settings-dialog').close());
    await second.run(() => window.close());

    // 换到另一台已有别的配置的服务器，同样先问。
    const state = createDefaultState(); state.preferences.title = '另一台服务器';
    await fetch(`${otherOrigin}/api/state`, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-My-Start': '1' }, body: JSON.stringify({ revision: 0, state }) });
    await enter(otherOrigin);
    await page.wait((wanted) => localStorage.getItem('my-start:sync-server') === wanted && !$('sync-conflict').hidden, otherOrigin);
    assert.equal(await page.run(() => saved().preferences.title), '断开时改的标题');
    await page.run(() => { $('sync-use-local').click(); $('sync-use-local').click(); });
    await status(SYNCED);
    const uploaded = JSON.stringify((await (await fetch(`${otherOrigin}/api/state`)).json()).state);
    assert.match(uploaded, /断开时改的标题/);
    for (const text of [uploaded, await page.run(() => localStorage.getItem('my-start:v1'))]) assert.doesNotMatch(text, /127\.0\.0\.1|sync-server/);

    // 另一个标签页换了服务器，这一页还没收到通知就改了标题：改动要传到新的那台，不能被它的旧内容盖掉。
    // 同一页里直接改存储不会有通知，正好用来模拟。
    const { revision } = await (await fetch(`${origin}/api/state`)).json();
    await page.run(async (address, version) => {
      localStorage.setItem('my-start:sync-server', address);
      localStorage.setItem('my-start:sync:v1', JSON.stringify({ revision: version, dirty: false }));
      $('settings-button').click(); $('setting-title').value = '通知没到时改的标题'; $('settings-form').requestSubmit();
    }, origin, revision);
    await waitRemote((state) => state.preferences.title === '通知没到时改的标题');
    assert.equal(await page.run(() => saved().preferences.title), '通知没到时改的标题');
  } finally { await close(other); await rm(otherDir, { recursive: true, force: true }); }
});

test('页面没有报错', () => { for (const { page } of devices) assert.deepEqual(page.errors, []); });

test('换掉安装文件夹里的文件后，新标签页直接用新代码；权限有变化时，离开标签页才重新加载，数据都在', async () => {
  const folder = await mkdtemp(path.join(tmpdir(), 'my-start-installed-'));
  // 只放会打进安装包的文件，顺便确认它们够用。
  for (const file of FILES) await cp(path.join(root, file), path.join(folder, file), { recursive: true });
  const replace = async (file, from, to) => {
    const text = await readFile(path.join(folder, file), 'utf8');
    assert.ok(text.includes(from), `${file} 里没有 ${from}`);
    await writeFile(path.join(folder, file), text.replace(from, to));
  };
  const browser = await launch({ extension: folder });
  try {
    const openTab = async (newWindow = false) => {
      const { targetId } = await browser.send('Target.createTarget', { url: 'chrome://newtab/', newWindow });
      const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
      const read = async (expression) => {
        const { result, exceptionDetails } = await browser.send('Runtime.evaluate', { expression, returnByValue: true, includeCommandLineAPI: true }, sessionId);
        return exceptionDetails ? exceptionDetails.exception.description : result.value;
      };
      // 等到值变成 wanted 为止，机器慢时不会读得太早。页面正在跳转时执行会失败，下一轮再试。
      const becomes = async (expression, wanted) => {
        const deadline = Date.now() + 12000;
        let seen;
        do {
          seen = await read(expression).catch(({ message }) => message);
          if (seen === wanted) return;
          await sleep(30);
        } while (Date.now() < deadline);
        assert.equal(seen, wanted);
      };
      const until = (wanted) => becomes("[location.protocol, document.title, globalThis.chrome?.runtime?.id ? chrome.runtime.getManifest().version : '', document.querySelectorAll('.bookmark').length, localStorage.getItem('kept')].join()", wanted);
      // 页面读完 manifest、准备好在离开时重新加载。
      const ready = () => becomes("(getEventListeners(document).visibilitychange ?? []).some(({ listener }) => String(listener).includes('runtime.reload'))", true);
      return { becomes, until, ready, run: read, leave: () => browser.send('Page.navigate', { url: 'about:blank' }, sessionId) };
    };
    const { version } = JSON.parse(await readFile(path.join(folder, 'manifest.json'), 'utf8'));
    const old = await openTab();
    await old.until(`chrome-extension:,My Start · 我的导航页,${version},2,`);
    await old.run("localStorage.setItem('kept', '还在')");

    // 只有版本号和页面代码变了：不重新加载，早先开着的标签页不受影响。
    await replace('manifest.json', `"version": "${version}"`, '"version": "98.0.0"');
    await replace('src/preferences.js', '· 我的导航页', '· 新代码');
    const fresh = await openTab();
    await fresh.until(`chrome-extension:,My Start · 新代码,${version},2,还在`);
    await fresh.leave();
    await sleep(500);
    await old.until(`chrome-extension:,My Start · 我的导航页,${version},2,还在`);

    // manifest 的其他内容也变了：眼前的页面照常用，离开之后才重新加载，而且只有一次。
    await replace('manifest.json', '"description": "', '"description": "新版。');
    const changed = await openTab();
    await changed.until(`chrome-extension:,My Start · 新代码,${version},2,还在`);
    await changed.ready();
    // 另一个窗口也开着导航页时，离开这一个不会打断那一个，等那一个也离开。
    const beside = await openTab(true);
    await beside.until(`chrome-extension:,My Start · 新代码,${version},2,还在`);
    await beside.ready();
    await changed.leave();
    await sleep(800);
    await beside.until(`chrome-extension:,My Start · 新代码,${version},2,还在`);
    await beside.leave();
    // 重新加载时，早先开着的导航页会变回 Chrome 自带的新标签页。
    await old.becomes('location.protocol', 'chrome:');
    await sleep(800);
    const after = await openTab();
    await after.until('chrome-extension:,My Start · 新代码,98.0.0,2,还在');
    await after.becomes("localStorage.getItem('my-start:reloaded-for')", null);
    const another = await openTab();
    await another.until('chrome-extension:,My Start · 新代码,98.0.0,2,还在');
    await another.leave();
    await sleep(500);
    await after.until('chrome-extension:,My Start · 新代码,98.0.0,2,还在');
  } finally {
    await browser.close();
    await rm(folder, { recursive: true, force: true });
  }
});
