import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultState } from '../../shared/state.js';
import { createSync } from '../../src/sync.js';

const endpoint = 'http://sync.test/api/state';
function fixture({ local = createDefaultState(), remote = null, hasLocal = false, failStorage = false } = {}) {
  let meta = null;
  let stored = { revision: remote ? 1 : 0, state: remote, updatedAt: null };
  let code;
  let offline = false;
  let duringPut;
  const sync = createSync({
    endpoint,
    getState: () => local, hasLocal: () => hasLocal,
    applyRemote: (value) => { local = structuredClone(value); hasLocal = true; },
    readMeta: () => meta,
    writeMeta: (value) => { if (failStorage) throw new Error('quota'); meta = structuredClone(value); },
    status: (value) => { code = value.code; },
    request: async (url, options) => {
      if (offline) throw new Error('offline');
      assert.equal(url, endpoint); assert.equal(options.credentials, 'omit'); assert.equal(options.headers['X-My-Start-Client'], 'extension');
      if (options.method === 'PUT') {
        const input = JSON.parse(options.body);
        if (input.revision !== stored.revision) return { ok: false, status: 409, json: async () => structuredClone(stored) };
        stored = { revision: stored.revision + 1, state: input.state, updatedAt: null };
        duringPut?.();
      }
      return { ok: true, status: 200, json: async () => structuredClone(stored) };
    },
  });
  return { sync, get local() { return local; }, get stored() { return stored; }, get code() { return code; },
    edit: (note) => { local = { ...local, note }; hasLocal = true; sync.markDirty(); },
    externalEdit: (note) => { stored = { ...stored, revision: stored.revision + 1, state: { ...stored.state, note } }; },
    offline: (value) => { offline = value; }, duringPut: (fn) => { duringPut = fn; } };
}
test('first device initializes an empty server, and a fresh device adopts its configuration', async () => {
  const f = fixture(); await f.sync.run();
  assert.equal(f.stored.revision, 1); assert.equal(f.code, 'synced');
  const remote = createDefaultState(); remote.note = 'server note';
  const other = fixture({ remote }); await other.sync.run();
  assert.equal(other.local.note, 'server note');
});
test('existing local data is never silently replaced on first connection', async () => {
  const remote = createDefaultState(); remote.note = 'remote';
  const f = fixture({ remote, hasLocal: true }); await f.sync.run();
  assert.equal(f.code, 'conflict'); assert.equal(f.local.note, '');
  await f.sync.run('server'); assert.equal(f.local.note, 'remote');
});
test('offline local edits survive and upload when connectivity returns', async () => {
  const f = fixture(); await f.sync.run();
  f.offline(true); f.edit('offline edit'); await f.sync.run();
  assert.equal(f.code, 'offline'); assert.equal(f.sync.dirty, true);
  f.offline(false); await f.sync.run();
  assert.equal(f.stored.state.note, 'offline edit'); assert.equal(f.sync.dirty, false);
});
test('concurrent local and remote edits require explicit resolution and recheck the revision', async () => {
  const f = fixture(); await f.sync.run();
  f.edit('local'); f.externalEdit('remote'); await f.sync.run();
  assert.equal(f.code, 'conflict'); assert.equal(f.stored.state.note, 'remote');
  f.externalEdit('newer remote'); await f.sync.run('local');
  assert.equal(f.code, 'conflict'); assert.equal(f.stored.state.note, 'newer remote');
  await f.sync.run('local'); assert.equal(f.stored.state.note, 'local');
});
test('edits made during upload are uploaded right after it, or stay dirty when that fails', async () => {
  const f = fixture(); await f.sync.run(); f.edit('first');
  f.duringPut(() => { f.duringPut(null); f.edit('second'); }); await f.sync.run();
  assert.equal(f.stored.state.note, 'second'); assert.equal(f.sync.dirty, false); assert.equal(f.code, 'synced');
  f.edit('third');
  f.duringPut(() => { f.offline(true); f.edit('fourth'); }); await f.sync.run();
  assert.equal(f.stored.state.note, 'third'); assert.equal(f.sync.dirty, true); assert.equal(f.code, 'offline');
});
test('a server that stores something else is not uploaded to over and over', async () => {
  const f = fixture(); await f.sync.run(); f.edit('mine');
  let uploads = 0;
  f.duringPut(() => { uploads += 1; if (uploads > 3) f.offline(true); f.stored.state.note = 'rewritten'; });
  await f.sync.run();
  assert.equal(uploads, 1); assert.equal(f.sync.dirty, true); assert.equal(f.code, 'pending');
});
test('metadata storage failure does not discard pending edits', async () => {
  const f = fixture({ failStorage: true }); await f.sync.run();
  f.edit('kept in memory'); await f.sync.run();
  assert.equal(f.stored.state.note, 'kept in memory');
});

test('an older server that still fills in style and color neither conflicts nor triggers repeated uploads', async () => {
  const f = fixture(); await f.sync.run();
  f.edit('new client');
  await f.sync.run();
  // 旧服务端存回来的配置里会补上这两个字段。
  f.stored.state.preferences.style = 'poster';
  f.stored.state.preferences.color = 'purple';
  const { revision } = f.stored;
  for (let i = 0; i < 3; i += 1) await f.sync.run();
  assert.equal(f.code, 'synced'); assert.equal(f.stored.revision, revision);
  assert.equal(f.local.note, 'new client');
  assert.equal('style' in f.local.preferences, false);
});

// 两个标签页共用本地存储和排队用的锁，连同一台服务器。hold 让下一次指定的请求在服务器处理完后先别返回。
function twoTabs(signal) {
  const state = createDefaultState();
  const local = { state, meta: { revision: 1, dirty: false } };
  let stored = { revision: 1, state, updatedAt: null };
  let queue = Promise.resolve();
  let held = null;
  const exclusive = (task) => { const turn = queue.then(task); queue = turn.catch(() => {}); return turn; };
  const tab = (signal) => {
    const page = { codes: [] };
    const sync = createSync({
      endpoint, exclusive, signal, active: () => !signal?.aborted, getState: () => local.state, hasLocal: () => true,
      applyRemote: (value) => { local.state = value; },
      readMeta: () => local.meta, writeMeta: (value) => { local.meta = structuredClone(value); },
      status: ({ code }) => { page.codes.push(code); },
      request: async (url, { method, body }) => {
        const input = body && JSON.parse(body);
        const conflict = method === 'PUT' && input.revision !== stored.revision;
        if (method === 'PUT' && !conflict) stored = { revision: stored.revision + 1, state: input.state, updatedAt: null };
        const answer = structuredClone(stored);
        if (held?.method === method) { const { arrived, released } = held; held = null; arrived(); await released; }
        return { ok: !conflict, status: conflict ? 409 : 200, json: async () => answer };
      },
    });
    return Object.assign(page, { sync, edit: (note) => { local.state = { ...local.state, note }; sync.markDirty(); } });
  };
  return {
    a: tab(signal), b: tab(), open: tab, local, get stored() { return stored; },
    remoteEdit: (note) => { stored = { revision: stored.revision + 1, state: { ...stored.state, note }, updatedAt: null }; },
    hold(method) {
      const gate = { method };
      const arrival = new Promise((resolve) => { gate.arrived = resolve; });
      gate.released = new Promise((resolve) => { gate.release = resolve; });
      held = gate;
      return { arrival, release: gate.release };
    },
  };
}

test('an edit in another tab during an upload stays pending and reaches the server', async () => {
  const f = twoTabs();
  f.a.edit('from a');
  const { arrival, release } = f.hold('PUT');
  const first = f.a.sync.run(); await arrival;
  f.b.edit('from b');
  const second = f.b.sync.run(); release();
  await Promise.all([first, second]);
  assert.equal(f.stored.state.note, 'from b'); assert.equal(f.local.state.note, 'from b');
  assert.deepEqual(f.local.meta, { revision: 3, dirty: false });
  assert.equal([...f.a.codes, ...f.b.codes].includes('conflict'), false);
});
test('a late response cannot roll back what another tab has already synced', async () => {
  const f = twoTabs();
  const { arrival, release } = f.hold('GET');
  const slow = f.a.sync.run(); await arrival;
  f.b.edit('newer');
  const fast = f.b.sync.run();
  await new Promise((resolve) => setImmediate(resolve));
  release(); await Promise.all([slow, fast]);
  assert.equal(f.local.state.note, 'newer'); assert.equal(f.stored.state.note, 'newer');
  assert.deepEqual(f.local.meta, { revision: 2, dirty: false });
});
// 清空地址会删掉同步记录；再连回同一台时地址没变，靠中止旧连接来区分。
for (const [when, method] of [['its request is on the way', 'GET'], ['its upload is on the way', 'PUT']]) {
  test(`a connection closed while ${when} neither overwrites later edits nor uploads them`, async () => {
    const old = new AbortController();
    const f = twoTabs(old.signal);
    if (method === 'PUT') f.a.edit('before'); else f.remoteEdit('on server');
    const { arrival, release } = f.hold(method);
    const stale = f.a.sync.run(); await arrival;
    const { stored } = f;
    old.abort();
    f.local.meta = null;
    f.local.state = { ...f.local.state, note: 'after' };
    const next = f.open();
    const fresh = next.sync.run(); release();
    await Promise.all([stale, fresh]);
    assert.equal(f.local.state.note, 'after'); assert.equal(f.stored, stored);
    assert.equal(next.codes.at(-1), 'conflict'); assert.deepEqual(f.a.codes, method === 'PUT' ? ['pending', 'syncing'] : ['syncing']);
  });
}
test('a tab that has not yet heard about the reconnection asks instead of overwriting later edits', async () => {
  const f = twoTabs();
  f.remoteEdit('on server');
  const { arrival, release } = f.hold('GET');
  const stale = f.a.sync.run(); await arrival;
  f.local.meta = null;
  f.local.state = { ...f.local.state, note: 'after' };
  release(); await stale;
  assert.equal(f.local.state.note, 'after'); assert.equal(f.a.codes.at(-1), 'conflict');
});
test('a sync still waiting for its turn does not start after its connection is closed', async () => {
  const old = new AbortController();
  const f = twoTabs(old.signal);
  const { arrival, release } = f.hold('GET');
  const ahead = f.b.sync.run(); await arrival;
  f.a.edit('private');
  const queued = f.a.sync.run();
  old.abort(); f.local.meta = { revision: 1, dirty: false }; release();
  await ahead;
  const { revision } = f.stored;
  await queued;
  assert.equal(f.stored.revision, revision); assert.deepEqual(f.a.codes, ['pending']);
});
test('both tabs uploading the same edit do not report a conflict or bump the version twice', async () => {
  const f = twoTabs();
  f.a.edit('same');
  await Promise.all([f.a.sync.run(), f.b.sync.run()]);
  assert.equal(f.stored.revision, 2);
  assert.equal([...f.a.codes, ...f.b.codes].includes('conflict'), false);
});
test('another device uploading the same configuration first is not a conflict', async () => {
  const f = twoTabs();
  f.a.edit('same');
  const { arrival, release } = f.hold('GET');
  const run = f.a.sync.run(); await arrival;
  f.remoteEdit('same'); release(); await run;
  assert.equal(f.a.codes.at(-1), 'synced');
  assert.deepEqual(f.local.meta, { revision: 2, dirty: false });
});
test('choosing the server version asks again when local data changed before the answer arrived', async () => {
  const f = twoTabs();
  f.a.edit('local'); f.remoteEdit('remote'); await f.a.sync.run();
  assert.equal(f.a.codes.at(-1), 'conflict');
  const { arrival, release } = f.hold('GET');
  const choice = f.a.sync.run('server'); await arrival;
  f.b.edit('typed meanwhile'); release(); await choice;
  assert.equal(f.a.codes.at(-1), 'conflict'); assert.equal(f.local.state.note, 'typed meanwhile');
  await f.a.sync.run('server');
  assert.equal(f.local.state.note, 'remote'); assert.equal(f.a.codes.at(-1), 'synced');
});
test('a choice made while a sync is running is carried out afterwards', async () => {
  const f = twoTabs();
  f.a.edit('local'); f.remoteEdit('remote'); await f.a.sync.run();
  const { arrival, release } = f.hold('GET');
  const poll = f.a.sync.run(); await arrival;
  const choice = f.a.sync.run('server'); release();
  await Promise.all([poll, choice]);
  assert.equal(f.local.state.note, 'remote'); assert.equal(f.a.codes.at(-1), 'synced');
});
test('a choice is asked again when the server version changed before it was carried out', async () => {
  const f = twoTabs();
  f.a.edit('local'); f.remoteEdit('remote'); await f.a.sync.run();
  f.remoteEdit('newer remote'); await f.a.sync.run('server');
  assert.equal(f.a.codes.at(-1), 'conflict'); assert.equal(f.local.state.note, 'local');
  await f.a.sync.run('server');
  assert.equal(f.local.state.note, 'newer remote');
});
test('a rejected upload is not a conflict when the current local edit already matches the server', async () => {
  const f = twoTabs();
  f.a.edit('first');
  const get = f.hold('GET');
  const run = f.a.sync.run(); await get.arrival;
  f.remoteEdit('final');
  const put = f.hold('PUT'); get.release(); await put.arrival;
  f.a.edit('final'); put.release(); await run;
  assert.equal(f.a.codes.at(-1), 'synced');
  assert.deepEqual(f.local.meta, { revision: 2, dirty: false });
});
