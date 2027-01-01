/* 构成主义的红楔和猫。节点写在 index.html 的 #style-art 里，这里按搜索框和窗口的实际位置算形状，只改属性。
   猫的摆法记在 <html data-cat> 上，排版跟着它变：
   side    猫贴着首屏右下角，红楔从搜索框张开，垫在它的头和肩后面；
   footer  窄而高的窗口，猫站在页脚右边，头后面另有一小块红；
   none    放不下猫，红色只在搜索框右端留一个斜角。 */
import { flash, placeCarbon } from './carbon.js';
import { $, isConstructivism } from './dom.js';

const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
// 斜边每 100 像素高偏 20 像素，和猫左下的切口一个方向。
const SLOPE = .2;

const art = $('style-art');
const [wedge, , figure, ground] = art.children;
const credit = $('cat-credit');
const image = figure.firstElementChild;

/* ---------- 猫图 ---------- */
const cats = new Map();
const catFor = (theme) => (theme === 'dark' ? 'diamond' : 'graphite');
const catSource = (name) => `art/${name}.webp`;

// 图能显示了才画；没到或失败时只有搜索那一段红。
function loadCat(name) {
  if (!cats.has(name)) {
    const probe = new Image();
    probe.src = catSource(name);
    const cat = { ready: false };
    cat.done = probe.decode().then(() => { cat.ready = true; queueArt(); }, () => {});
    cats.set(name, cat);
  }
  return cats.get(name);
}

// 换外观或换风格之前先等新猫能显示，最多 100 毫秒。
export const catReady = (theme) => Promise.race([loadCat(catFor(theme)).done, new Promise((resolve) => setTimeout(resolve, 100))]);

/* ---------- 打开页面 ----------
   红楔的斜展部分、猫和地线共用一条斜边，从搜索右端推到窗口右边，推到头闪一下。只演一次；猫图来得太晚就不演。 */
let arriving = !reduced.matches;
let skipped = false;
setTimeout(() => { if (!art.classList.contains('is-arriving')) arriving = false; }, 500);

function playArrival(from, to, height) {
  if (!arriving) return;
  arriving = false;
  art.style.setProperty('--from', `${from}px`);
  art.style.setProperty('--to', `${to}px`);
  art.style.setProperty('--lean', `${SLOPE * height}px`);
  art.classList.add('is-arriving');
  Promise.allSettled(art.getAnimations().map(({ finished }) => finished)).then(() => { art.classList.remove('is-arriving'); if (!skipped) flash(); });
}

export function skipArrival() {
  arriving = false;
  skipped = true;
  for (const animation of art.getAnimations()) animation.finish();
}

/* ---------- 形状 ---------- */
// 聚焦搜索时红楔张开一点，离开时收回。
let lifted = false;
let liftTimer;

function pageBox(selector) {
  const box = document.querySelector(selector).getBoundingClientRect();
  return { left: box.left + scrollX, right: box.right + scrollX, top: box.top + scrollY, bottom: box.bottom + scrollY };
}
const outline = (points) => `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`;

export function drawArt() {
  if (!isConstructivism()) { delete root.dataset.cat; placeCarbon(null); return; }
  const W = root.clientWidth;
  const H = innerHeight;
  const { left: L, right: R, top: T, bottom: B } = pageBox('.m-search');
  // 正文的列宽和 constructivism.css 里三档窗口的 .workspace 一致。
  const [column, gap] = innerWidth >= 1360 ? [720, 16] : innerWidth >= 960 ? [576, 32] : [532, 24];
  const catHeight = (width) => Math.min(800, Math.max(600, width * .375), H * 2 / 3, (width - L - column - gap) * 15 / 16);
  const room = H - pageBox('.workspace').top;
  // 选摆法用算上滚动条的窗口宽度：摆法会让滚动条出现或消失，用正文宽度选会来回跳。
  const mode = innerWidth >= 840 && catHeight(innerWidth) >= 280 && room >= 424 && H - catHeight(innerWidth) - T <= 320 ? 'side' : innerWidth >= 640 && H >= 860 ? 'footer' : 'none';
  // 摆法变了，排版会跟着变，位置要重新量。
  if (root.dataset.cat !== mode) { root.dataset.cat = mode; drawArt(); return; }

  const name = catFor(root.dataset.theme);
  const visible = mode !== 'none' && loadCat(name).ready;
  const corner = Math.min(48, W - R);
  const shapes = [[[L, T], [R + corner, T], [R, B], [L, B]]];
  let top;
  let tall;
  if (visible && mode === 'side') {
    tall = catHeight(W);
    top = H - tall;
    const x = W - .55 * tall;
    const k = (x - R) / (W - R);
    const outTop = top - tall / 6;
    const outBottom = top + tall / 2;
    // 聚焦搜索时上沿可以再抬一点，但不高出耳尖 92 像素。
    const midTop = Math.max(top - 92, Math.min(top - 8, T + (outTop - T) * k) - (lifted ? 12 : 0));
    // 搜索离猫远时上沿往下斜，到右边也不能压过耳朵。
    const endTop = Math.min(T + (midTop - T) / k, top - 20);
    const midBottom = Math.max(B + (outBottom - B) * k, outBottom - (W - x) * 18 / 41);
    shapes[0] = [[L, T], [R, T], [x, midTop], [W, endTop], [W, outBottom], [x, midBottom], [R, B], [L, B]];
  } else if (visible) {
    tall = Math.min(460, W * .5);
    top = document.body.scrollHeight - tall;
    shapes.push([[0, top - 34], [W, top - 70], [W, top + tall * .5], [W - .55 * tall, top + tall * .36]]);
  }

  [...wedge.children].forEach((path, i) => path.setAttribute('d', shapes[i] ? outline(shapes[i]) : ''));
  figure.hidden = ground.hidden = credit.hidden = !visible;
  if (!visible) { placeCarbon(null); return; }
  const width = tall * 16 / 15;
  Object.assign(figure.style, { top: `${top}px`, width: `${width}px`, height: `${tall}px` });
  // 出处牌立在窗口左下角，和内容左边对齐，地线从它拉到猫脚下。收藏展开后那里有内容，就站回猫脚边。
  const foot = top + tall;
  const clear = pageBox('.workspace').bottom + 52 <= foot;
  const plate = clear ? L : Math.max(mode === 'side' ? R + 12 : W * .42, W - width * .82 - 78);
  credit.dataset.at = clear ? 'left' : 'cat';
  Object.assign(credit.style, { left: `${plate}px`, top: `${foot - 64}px` });
  credit.style.setProperty('--room', `${W - plate - 76}px`);
  Object.assign(ground.style, { top: `${foot - 2}px`, width: `${W - plate}px` });
  if (image.getAttribute('src') !== catSource(name)) image.src = catSource(name);
  // 两只猫在图里的位置差一点，各自挪到眼睛对齐。
  image.style.left = name === 'graphite' ? '3.4375%' : '-4.0625%';
  placeCarbon({ mode, W, H, R, top, tall });
  if (mode === 'side') playArrival(R - SLOPE * T, W, document.body.scrollHeight);
}

let queued = false;
function queueArt() {
  if (queued || !isConstructivism()) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; drawArt(); });
}

function lift(on) {
  if (!isConstructivism()) return;
  lifted = on;
  wedge.classList.toggle('is-lifting', on);
  wedge.classList.toggle('is-settling', !on);
  clearTimeout(liftTimer);
  liftTimer = setTimeout(() => wedge.classList.remove('is-lifting', 'is-settling'), 200);
  drawArt();
}

export function setupWedge() {
  $('search-input').addEventListener('focus', () => lift(true));
  $('search-input').addEventListener('blur', () => lift(false));
  const observer = new ResizeObserver(queueArt);
  // 警告出现或消失会把搜索往下推、往上收，也要重画。
  for (const node of [document.body, $('storage-warning'), $('sync-warning'), document.querySelector('.workspace'), document.querySelector('.m-search'), $('bookmark-grid')]) {
    observer.observe(node, { box: 'border-box' });
  }
  addEventListener('resize', queueArt);
}
