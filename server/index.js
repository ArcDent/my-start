/* 私网同步服务：只保存和分发一份配置，不提供网页。 */
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { MAX_STATE_BYTES, validateState } from '../shared/state.js';

export async function createServer({
  dataDir = path.join(import.meta.dirname, '..', '.data'), allowedOrigins = ['http://127.0.0.1:8768'],
  privateNetwork = false, allowExtensionSync = false,
} = {}) {
  if (!privateNetwork) throw new Error('必须显式设置 SYNC_PRIVATE_NETWORK=1，并仅通过私网或回环地址发布服务。');
  const hosts = new Set(allowedOrigins.map((value) => {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) || url.origin !== value || url.username || url.password) throw new Error('ALLOWED_ORIGINS 必须为完整且不带路径的 http(s) 来源。');
    return url.host;
  }));
  if (!hosts.size) throw new Error('至少需要一个允许访问的来源。');
  await fs.mkdir(dataDir, { recursive: true, mode: 0o700 });
  const file = path.join(dataDir, 'state.json');
  let current = { revision: 0, state: null, updatedAt: null };
  try {
    const stored = JSON.parse(await fs.readFile(file, 'utf8'));
    if (!Number.isSafeInteger(stored.revision) || stored.revision < 1 || typeof stored.updatedAt !== 'string' || !Number.isFinite(Date.parse(stored.updatedAt))) throw new Error('无效的配置版本');
    current = { revision: stored.revision, state: validateState(stored.state), updatedAt: stored.updatedAt };
  } catch (error) {
    if (error.code !== 'ENOENT') throw new Error('服务器配置无法读取；为避免丢失数据，已拒绝启动。', { cause: error });
  }
  let writes = Promise.resolve();
  function json(response, status, value) {
    response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    response.end(JSON.stringify(value));
  }
  async function readBody(request) {
    if (Number(request.headers['content-length']) > MAX_STATE_BYTES) throw Object.assign(new Error('请求超过 1 MB。'), { status: 413 });
    let size = 0;
    const chunks = [];
    for await (const chunk of request) {
      size += chunk.length;
      if (size > MAX_STATE_BYTES) throw Object.assign(new Error('请求超过 1 MB。'), { status: 413 });
      chunks.push(chunk);
    }
    try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
    catch { throw Object.assign(new Error('需要有效的 JSON。'), { status: 400 }); }
  }
  async function commit(input, response) {
    if (input.revision !== current.revision) { json(response, 409, current); return; }
    // 内容没变就不加版本号，免得其他设备以为有新改动。
    if (JSON.stringify(input.state) === JSON.stringify(current.state)) { json(response, 200, current); return; }
    if (current.revision === Number.MAX_SAFE_INTEGER) throw new Error('配置版本达到上限');
    const next = { revision: current.revision + 1, state: input.state, updatedAt: new Date().toISOString() };
    const temporary = path.join(dataDir, `.state-${randomUUID()}.tmp`);
    const handle = await fs.open(temporary, 'wx', 0o600);
    try { await handle.writeFile(JSON.stringify(next)); await handle.sync(); }
    finally { await handle.close(); }
    // 等文件替换成功再更新内存，写入失败时仍返回旧版本。
    await fs.rename(temporary, file);
    current = next;
    json(response, 200, current);
  }
  const server = http.createServer(async (request, response) => {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('Cache-Control', 'no-cache');
    const origin = request.headers.origin;
    const extensionOrigin = allowExtensionSync && /^chrome-extension:\/\/[a-p]{32}$/.test(origin || '');
    // 扩展获得主机权限后可能不带 Origin，这时跨站请求仍须带两个扩展标记。
    const extension = extensionOrigin || allowExtensionSync && origin === undefined && request.headers['x-my-start-client'] === 'extension' && request.headers['x-my-start'] === '1';
    if (!hosts.has(request.headers.host) || (origin !== undefined && !extensionOrigin) ||
        (request.headers['sec-fetch-site'] === 'cross-site' && !extension)) {
      json(response, 403, { error: '不允许的访问来源。' }); return;
    }
    if (extensionOrigin) {
      response.setHeader('Access-Control-Allow-Origin', origin);
      response.setHeader('Vary', 'Origin');
    }
    const pathname = request.url.split('?')[0];
    if (pathname !== '/api/state' && pathname !== '/api/health') {
      json(response, 404, { error: '这里只提供同步接口，请在 Chrome 扩展里使用。' }); return;
    }
    try {
      if (pathname === '/api/state' && request.method === 'OPTIONS' && extensionOrigin) {
        const method = request.headers['access-control-request-method'];
        const headers = (request.headers['access-control-request-headers'] || '').toLowerCase().split(',').map((header) => header.trim()).filter(Boolean);
        if (!['GET', 'PUT'].includes(method) || headers.some((header) => !['content-type', 'x-my-start', 'x-my-start-client'].includes(header))) { json(response, 403, { error: '不允许的预检请求。' }); return; }
        response.writeHead(204, { 'Access-Control-Allow-Methods': 'GET, PUT', 'Access-Control-Allow-Headers': 'Content-Type, X-My-Start, X-My-Start-Client', 'Cache-Control': 'no-store' });
        response.end(); return;
      }
      if (request.method === 'GET') {
        if (pathname === '/api/health') { json(response, 200, { ok: true }); return; }
        await writes; json(response, 200, current); return;
      }
      if (pathname !== '/api/state' || request.method !== 'PUT') { json(response, 405, { error: '不支持的请求方法。' }); return; }
      if (!/^application\/json(?:\s*;|$)/i.test(request.headers['content-type'] || '') || request.headers['x-my-start'] !== '1') {
        json(response, 415, { error: '写入需要 JSON 和指定请求头。' }); return;
      }
      const input = await readBody(request);
      if (!input || !Number.isSafeInteger(input.revision) || input.revision < 0) { json(response, 400, { error: '无效的配置版本。' }); return; }
      try { input.state = validateState(input.state); }
      catch (error) { json(response, 400, { error: error.message }); return; }
      const operation = writes.then(() => commit(input, response));
      writes = operation.catch(() => {});
      await operation;
    } catch (error) {
      if (response.headersSent || response.destroyed) return;
      json(response, error.status || 500, { error: error.status ? error.message : '请求未完成，服务器上的原有配置保持不变。' });
    }
  });
  server.requestTimeout = 15000;
  server.headersTimeout = 10000;
  server.on('error', () => {});
  return server;
}

if (process.argv[1] === import.meta.filename) {
  createServer({
    privateNetwork: process.env.SYNC_PRIVATE_NETWORK === '1',
    allowExtensionSync: process.env.ALLOW_EXTENSION_SYNC === '1',
    dataDir: process.env.DATA_DIR || undefined,
    allowedOrigins: (process.env.ALLOWED_ORIGINS || 'http://127.0.0.1:8768').split(',').map((value) => value.trim()),
  }).then((server) => {
    server.listen(Number(process.env.PORT || 8768), process.env.HOST || '127.0.0.1', () => console.log('My Start 私网同步服务已启动。'));
    server.on('error', (error) => { console.error(error.message); process.exitCode = 1; });
    for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)));
  }).catch((error) => { console.error(error.message); process.exitCode = 1; });
}
