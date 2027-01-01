/* 页面风格：海报和构成主义二选一。只记在本机，不进配置，所以不同步也不进备份。
   打开页面时用哪一套由 first-style.js 定，这里管换风格。 */
import { $ } from './dom.js';
import { cutPage } from './motion.js';
import { catReady, drawArt } from './wedge.js';

const STORAGE_KEY = 'my-start:style';
const root = document.documentElement;
const listeners = new Set();

let shown = root.dataset.style;
let chosen = shown;
let latestRequest = 0;

export const chosenStyle = () => chosen;
export function onStyleChange(listener) { listeners.add(listener); }

// 存不进本地时，这一页仍然用选中的风格。
export function chooseStyle(name) {
  chosen = name;
  try { localStorage.setItem(STORAGE_KEY, name); } catch { /* 下次打开还是原来的风格。 */ }
  return showStyle(name);
}

// 新样式和猫图都备好才换，中间不会露出没有样式的页面。连着点几次只认最后一次，点回正在显示的风格也会作废没加载完的那次。
export async function showStyle(name) {
  const request = ++latestRequest;
  if (name === shown) return;
  const sheet = document.createElement('link');
  sheet.rel = 'stylesheet';
  sheet.media = 'not all';
  sheet.href = `styles/${name}.css`;
  const loaded = new Promise((resolve, reject) => { sheet.onload = resolve; sheet.onerror = reject; });
  document.head.append(sheet);
  try { await Promise.all([loaded, name === 'constructivism' && catReady(root.dataset.theme)]); } catch { sheet.remove(); return; }
  if (request !== latestRequest) { sheet.remove(); return; }
  cutPage(name, () => {
    if (request !== latestRequest) { sheet.remove(); return; }
    $('page-style').remove();
    sheet.id = 'page-style';
    sheet.media = 'all';
    shown = root.dataset.style = name;
    for (const listener of listeners) listener();
    drawArt();
    // 样式重新加载会让入场动画再播一遍，直接跳到结尾。跟着滚动走的渐隐和转场本身不算。
    for (const animation of document.getAnimations()) {
      if (animation instanceof CSSAnimation && animation.timeline === document.timeline && !animation.effect.pseudoElement?.startsWith('::view-transition')) animation.finish();
    }
  });
}

// 另一个标签页换了风格，这边跟着换。设置弹窗开着时可能正在预览，等它关掉再换。
window.addEventListener('storage', (event) => {
  if (event.key !== STORAGE_KEY) return;
  chosen = event.newValue === 'constructivism' ? event.newValue : 'poster';
  if (!$('settings-dialog').open) showStyle(chosen);
});
