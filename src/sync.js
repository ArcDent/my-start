/* 和私网服务器同步整份配置：每次都核对版本号，双方都改过时交给用户选，不静默覆盖。
   active 说明这次连接还算不算数。不算数以后，排着队的不再开始，晚到的结果不用，也不再上传；signal 用来取消在路上的请求。 */
import { validateState } from '../shared/state.js';

export function createSync({ endpoint, getState, hasLocal, applyRemote, readMeta, writeMeta, status,
  exclusive = (task) => task(), request = (...args) => fetch(...args), active = () => true, signal = new AbortController().signal }) {
  let running;
  let conflict = null;
  let metaUnsaved = false;
  let meta = { revision: null, dirty: false };
  const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const report = (code, message) => status({ code, message });
  const localState = () => validateState(getState());
  function loadMeta() {
    if (metaUnsaved) return;
    try {
      const value = readMeta();
      // 记录没了，是别的标签页换过或清空过服务器，要当作第一次连接。
      if (value === null) meta = { revision: null, dirty: false };
      if (value && (value.revision === null || Number.isSafeInteger(value.revision) && value.revision >= 0) && typeof value.dirty === 'boolean') meta = value;
    } catch { /* 存储不可用时沿用内存里的待上传状态。 */ }
  }
  function persist() { try { writeMeta(meta); metaUnsaved = false; } catch { metaUnsaved = true; } }
  function envelope(value) {
    if (!value || !Number.isSafeInteger(value.revision) || value.revision < 0) throw new Error('服务器返回了无效的配置版本。');
    if (value.state === null && value.revision !== 0) throw new Error('服务器配置不完整。');
    return { ...value, state: value.state === null ? null : validateState(value.state) };
  }
  async function api(method, body) {
    const response = await request(endpoint, {
      method, credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer',
      headers: { 'X-My-Start': '1', 'X-My-Start-Client': 'extension', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
    });
    if (!response.ok && response.status !== 409) throw new Error(`服务器同步暂不可用（${response.status}），本机改动已保留。`);
    return { conflict: response.status === 409, data: envelope(await response.json()) };
  }
  function setConflict(remote) {
    conflict = remote;
    report('conflict', '服务器和本机都有不同配置，已暂停自动同步。请选择保留哪一份。');
  }
  function accept(remote) {
    applyRemote(remote.state);
    meta = { revision: remote.revision, dirty: false };
    conflict = null; persist();
    report('synced', '已与服务器同步');
  }
  async function upload(revision) {
    const sent = localState();
    const result = await api('PUT', { revision, state: sent });
    if (!active()) return;
    const local = localState();
    // 另一台设备刚好传了同一份配置，不算冲突。
    if (result.conflict && !equal(result.data.state, sent) && !equal(result.data.state, local)) { setConflict(result.data); return; }
    meta = { revision: result.data.revision, dirty: !equal(result.data.state, local) };
    conflict = null; persist();
    // 上传途中又改过，接着传，不等下一次轮询。没改过却对不上，是服务器改了内容，再传也一样，留给轮询。
    if (meta.dirty && !equal(local, sent)) await upload(meta.revision);
    else report(meta.dirty ? 'pending' : 'synced', meta.dirty ? '仍有本机改动等待同步' : '已与服务器同步');
  }
  // choice 是用户在冲突时的选择，seen 是用户做选择时的本机配置和服务器版本号。之后哪一边又变过，都重新问。
  async function synchronize(choice, seen) {
    if (!active()) return;
    loadMeta();
    report('syncing', '正在同步…');
    try {
      const { data: remote } = await api('GET');
      if (!active()) return;
      loadMeta();
      const local = localState();
      if (equal(remote.state, local)) {
        meta = { revision: remote.revision, dirty: false }; conflict = null; persist();
        report('synced', '已与服务器同步'); return;
      }
      if (remote.state === null) { await upload(0); return; }
      if (choice) {
        if (seen.revision !== remote.revision || !equal(seen.local, local)) setConflict(remote);
        else if (choice === 'server') accept(remote);
        else await upload(remote.revision);
        return;
      }
      if (meta.revision === null) {
        if (hasLocal() || meta.dirty) setConflict(remote);
        else accept(remote);
        return;
      }
      if (meta.dirty) {
        if (meta.revision !== remote.revision) setConflict(remote);
        else await upload(remote.revision);
      } else accept(remote);
    } catch (error) {
      if (!active()) return;
      report('offline', error.name === 'TimeoutError' ? '同步超时，本机改动已保留，稍后重试。' : error.message || '同步失败，本机改动已保留。');
    }
  }
  loadMeta();
  return {
    markDirty() { loadMeta(); meta = { ...meta, dirty: true }; persist(); report('pending', '有本机改动等待同步'); },
    run(choice) {
      if (running && !choice) return running;
      // 用户的选择排在正在进行的同步后面，不能丢掉。
      const seen = choice && { local: localState(), revision: conflict?.revision };
      const turn = Promise.resolve(running).then(() => exclusive(() => synchronize(choice, seen)))
        .finally(() => { if (running === turn) running = null; });
      running = turn;
      return turn;
    },
    get dirty() { return meta.dirty; },
  };
}
