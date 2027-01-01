import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createDefaultState } from '../../shared/state.js';

const root = path.join(import.meta.dirname, '../..');
const read = (file) => readFileSync(path.join(root, file), 'utf8');

test('every default site uses a bundled, traceable brand asset and nothing else is bundled', () => {
  const { icons } = JSON.parse(read('icons/sources.json'));
  const expected = createDefaultState().bookmarks.map((bookmark) => `${bookmark.icon}.svg`).sort();
  assert.deepEqual(icons.map((icon) => icon.file).sort(), expected);
  assert.deepEqual(readdirSync(path.join(root, 'icons')).filter((file) => file.endsWith('.svg')).sort(), expected);
  for (const icon of icons) {
    assert.equal(new URL(icon.source).protocol, 'https:');
    const svg = read(`icons/${icon.file}`);
    assert.match(svg, /^<svg\s/);
    assert.match(svg, /viewBox="0 0 [\d.]+ [\d.]+"/);
    assert.equal(createHash('sha256').update(svg).digest('hex'), icon.sha256);
    assert.doesNotMatch(svg, /<(?:script|foreignObject|iframe|animate|set)\b/i);
    assert.doesNotMatch(svg, /\son[a-z]+\s*=|\sstyle\s*=/i);
    for (const [, href] of svg.matchAll(/(?:href|xlink:href)="([^"]*)"/g)) assert.match(href, /^(?:#|data:image\/png;base64,iVBORw0KGgo)/);
  }
  assert.match(read('icons/LICENSES.txt'), /Copyright \(c\) 2026 Lucide/);
  assert.match(read('icons/LICENSES.txt'), /Copyright \(c\) 2013-present Cole Bemis/);
});

test('interface symbols are all used, and every reference resolves', () => {
  const html = read('index.html');
  const code = html + readdirSync(path.join(root, 'src')).map((file) => read(`src/${file}`)).join('');
  const symbols = new Set([...html.matchAll(/<symbol id="([^"]+)"/g)].map((match) => match[1]));
  for (const id of symbols) assert.match(code, new RegExp(`['"]#?${id}['"]`), id);
  for (const [, id] of code.matchAll(/['"]#?(i-[a-z]+)['"]/g)) assert.ok(symbols.has(id), id);
});

test('the extension bundles its code and asks for no server access up front', () => {
  const manifest = JSON.parse(read('manifest.json'));
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.chrome_url_overrides, { newtab: 'index.html' });
  assert.deepEqual(manifest.permissions, ['history']);
  assert.equal(manifest.host_permissions, undefined);
  const html = read('index.html');
  assert.doesNotMatch(html, /\son[a-z]+\s*=/i);
  assert.deepEqual([...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((match) => match[1]), ['src/first-style.js', 'src/main.js']);
  assert.match(html, /script-src 'self'; style-src 'self'; img-src 'self' data: https: http:;/);
  // 服务器地址由用户填，两处安全策略都要放行任意 http 和 https 地址。
  for (const policy of [html, manifest.content_security_policy.extension_pages]) assert.match(policy, /connect-src 'self' http: https:;/);
});
