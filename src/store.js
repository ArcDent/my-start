/* 页面唯一的一份配置：读写本地存储，并把变化告诉其他模块。
   通知有三种：edit 是本机改动，要上传；replace 是别处来的整份配置，界面全部重画；warning 是存储出错的提示，空串表示恢复正常。 */
import { createDefaultState, validateState } from '../shared/state.js';

const STORAGE_KEY = 'my-start:v1';
const listeners = new Set();
const emit = (event) => { for (const listener of listeners) listener(event); };

export let state = createDefaultState();
// 上次保存失败时，内存里的比本地存储里的新。
export let unsaved = false;

export function subscribe(listener) { listeners.add(listener); }

export function hasLocalState() {
  try { return localStorage.getItem(STORAGE_KEY) !== null; } catch { return true; }
}

// 返回有没有真正写进本地存储。
function persist(failure) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    unsaved = false;
    emit({ type: 'warning', message: '' });
    return true;
  } catch {
    unsaved = true;
    emit({ type: 'warning', message: failure });
    return false;
  }
}

// 同步前重读一遍本地存储：别的标签页刚保存过，它的通知可能还没到。
export function latestState() {
  try {
    const stored = unsaved ? null : localStorage.getItem(STORAGE_KEY);
    return stored === null ? state : validateState(JSON.parse(stored));
  } catch { return state; }
}

export function loadState() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored !== null) state = validateState(JSON.parse(stored));
  } catch {
    emit({ type: 'warning', message: '本地数据无法读取，暂时显示内置导航。你可以导入备份；新的保存操作会尝试替换原记录。' });
  }
}

export function save(patch) {
  state = { ...state, ...patch };
  emit({ type: 'edit', patch });
  return persist('浏览器无法保存数据，本次改动仅在当前页面有效。请在设置中导出备份。');
}

export const savePreferences = (patch) => save({ preferences: { ...state.preferences, ...patch } });

export function applyRemoteState(remote) {
  state = validateState(remote);
  persist('服务器配置已载入，但浏览器无法保存本地副本。');
  emit({ type: 'replace' });
}

// 另一个标签页改了配置，这边跟着换，不再写回也不上传。
window.addEventListener('storage', (event) => {
  if (event.key !== STORAGE_KEY) return;
  try {
    state = event.newValue === null ? createDefaultState() : validateState(JSON.parse(event.newValue));
  } catch {
    emit({ type: 'warning', message: '另一个标签页写入了无法读取的数据，当前页面暂时保留原显示。' });
    return;
  }
  unsaved = false;
  emit({ type: 'replace' });
});
