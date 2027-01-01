/* 收藏图标的探测：候选顺序、超时、坏图、按屏幕密度选尺寸，以及成功结果的复用。所有站点都是本机临时服务。 */
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { createDefaultState } from '../../shared/state.js';
import { faviconCandidates } from '../../src/favicon-index.js';
import { close, launch, listen, root } from './harness.js';

const PATHS = faviconCandidates('https://example.test').map((url) => new URL(url).pathname);
const vector = readFileSync(path.join(root, 'favicon.svg'), 'utf8');
const CACHE = { 'cache-control': 'public, max-age=3600' };
let browser;
let page;
let png;
const sites = {};

// 每个站点只回应写明的路径，其余 404；'hang' 表示一直不回应。
async function site(name, answers) {
  const requests = [];
  const server = http.createServer((request, response) => {
    requests.push({ path: request.url, referer: request.headers.referer });
    const answer = answers[PATHS.indexOf(request.url)];
    if (answer === 'hang') return;
    if (answer === undefined) response.writeHead(404, { 'cache-control': 'no-store' }).end();
    else if (typeof answer === 'number') response.writeHead(200, { 'content-type': 'image/png', ...CACHE }).end(png[answer]);
    else response.writeHead(200, { 'content-type': answer.startsWith('<!doctype') ? 'text/html' : 'image/svg+xml', ...CACHE }).end(answer);
  });
  sites[name] = { origin: await listen(server), requests, server };
}

before(async () => {
  browser = await launch();
  page = await browser.open();
  png = Object.fromEntries(Object.entries(await page.run(() => Object.fromEntries([16, 32, 64].map((size) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
    canvas.getContext('2d').fillRect(0, 0, size, size);
    return [size, canvas.toDataURL('image/png').split(',')[1]];
  })))).map(([size, data]) => [size, Buffer.from(data, 'base64')]));
  await site('首选', [vector]);
  await site('备用', [undefined, vector]);
  await site('缺图', []);
  await site('超时', ['hang', vector]);
  await site('末位', ['<!doctype html>', '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>', undefined, undefined, undefined, vector]);
  await site('多尺寸', [undefined, 16, 32, 64]);
  await site('小图', [undefined, 16, undefined, undefined, 32, 16]);
});
after(async () => {
  await browser.close();
  await Promise.all(Object.values(sites).map(({ server }) => close(server)));
});

const shown = (name) => page.run((value) => {
  const logo = tiles().find((tile) => tile.querySelector('.site-name').textContent === value)?.querySelector('.site-logo');
  return logo?.tagName === 'IMG' ? [logo.src, logo.naturalWidth] : logo?.textContent;
}, name);
const loaded = (names) => page.wait((list) => list.every((name) => {
  const logo = tiles().find((tile) => tile.querySelector('.site-name').textContent === name)?.querySelector('img.site-logo');
  return logo?.complete && logo.naturalWidth > 1;
}), names);

test('按候选顺序探测，找不到时显示名称首字，不泄露收藏的具体页面', async () => {
  const state = createDefaultState();
  state.bookmarks = [{ ...state.bookmarks[0], category: 'learn' }, ...Object.keys(sites).map((name, i) => ({ id: `site-${i}`, name, url: `${sites[name].origin}/private/${i}?token=test-only#fragment`, category: 'learn', icon: '' }))];
  const initials = await page.run((next) => { applyState(next); return Array.from(document.querySelectorAll('.site-letter'), (node) => node.textContent).sort(); }, state);
  assert.deepEqual(initials, ['首', '备', '缺', '超', '末', '多', '小'].sort());
  await loaded(['首选', '备用', '超时', '末位', '多尺寸', '小图']);
  const at = (name, index) => sites[name].origin + PATHS[index];
  assert.equal((await shown('首选'))[0], at('首选', 0));
  assert.equal((await shown('备用'))[0], at('备用', 1));
  assert.equal((await shown('超时'))[0], at('超时', 1));
  assert.equal((await shown('末位'))[0], at('末位', 5));
  assert.deepEqual(await shown('多尺寸'), [at('多尺寸', 2), 32]);
  assert.deepEqual(await shown('小图'), [at('小图', 4), 32]);
  assert.equal(await shown('缺图'), '缺');
  assert.match((await shown('GitHub'))[0], /\/icons\/github\.svg$/);
  const tried = { 首选: 1, 备用: 2, 缺图: 6, 超时: 2, 末位: 6, 多尺寸: 3, 小图: 5 };
  for (const [name, { requests }] of Object.entries(sites)) {
    assert.deepEqual(requests.map((request) => request.path), PATHS.slice(0, tried[name]), name);
    assert.ok(requests.every((request) => request.referer === undefined), `${name} 带上了来源页面`);
  }
});

test('重画表格时复用同一个图标，不再重新探测', async () => {
  const counts = () => Object.values(sites).map(({ requests }) => requests.length);
  const previous = counts();
  assert.equal(await page.run(async () => {
    const logo = () => tiles().find((tile) => tile.querySelector('.site-name').textContent === '备用').querySelector('.site-logo');
    const first = logo();
    for (const id of ['all', 'intranet', 'learn']) pickCategory(id);
    for (const value of ['图', 'no match', '']) await search(value);
    return logo() === first;
  }), true);
  assert.deepEqual(counts(), previous);
});

test('重新打开页面时直接用上次成功的地址', async () => {
  const failed = () => ['备用', '末位', '多尺寸'].map((name) => sites[name].requests.length);
  const previous = failed();
  await page.load();
  await loaded(['备用', '末位', '多尺寸']);
  assert.deepEqual(failed(), previous);
});

test('换到高密度屏幕后重新挑够大的图标', async () => {
  await page.resize(1440, 900, 2);
  await page.run(() => { pickCategory('all'); pickCategory('learn'); });
  await page.wait((src) => tiles().some((tile) => tile.querySelector('img')?.src === src), sites['多尺寸'].origin + PATHS[3]);
  assert.deepEqual(await shown('多尺寸'), [sites['多尺寸'].origin + PATHS[3], 64]);
});

test('探测途中改了网址，旧图标不会再换上来', async () => {
  await page.run((url) => {
    $('edit-button').click(); document.querySelector('[aria-label="编辑 备用"]').click();
    $('bookmark-name').value = '改后无图'; $('bookmark-url').value = url; $('bookmark-form').requestSubmit(); $('edit-button').click();
  }, `${sites['缺图'].origin}/edited`);
  await page.run(() => settle());
  assert.equal(await shown('改后无图'), '改');
  assert.deepEqual(page.errors, []);
});
