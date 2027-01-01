/* 海报的脚本动效：收藏表格重排、切换深浅色、编辑按钮。其余动效都写在 poster.css 里。
   由 motion.js 按风格调用；系统开启「减少动态效果」时一律跳过，只保留最终画面。 */
import { $ } from './dom.js';
import { keepLogo } from './favicon.js';

const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
// 和 poster.css 里的 --ease 一致。
const EASE = 'cubic-bezier(.2,.8,.2,1)';
const MOVE = { duration: 420, easing: EASE };
// 有格子离开时，新格子晚这么久进场，表格也晚这么久收拢：先退场再合上。
const LEAVE_LEAD = 180;
const MAX_STAGGER = 14;

let heightAnimation = null;
let toggleReveal = null;

// 重画表格之前调用：记下每格此刻画在哪、墨上到几成。正在抹掉的格子已经摘了 key，不算在内。
export function captureGrid(grid, animated) {
  const before = animated ? { box: grid.getBoundingClientRect(), tiles: new Map() } : null;
  if (before) {
    for (const tile of grid.children) {
      if (tile.dataset.key) before.tiles.set(tile.dataset.key, { tile, box: tile.getBoundingClientRect(), opacity: getComputedStyle(tile).opacity });
    }
  }
  heightAnimation?.cancel();
  toggleReveal?.cancel();
  return before;
}

/* 把新格子放进表格并播放动效。kind 见 motion.js。
   换分组时原来的格子全部抹掉，整表重新上墨；打开页面时整表上墨，高度不动。
   其余情况按网站一一对应，留下的格子挪到新位置，新出现的依次上墨，离开的向右抹掉，高度同时过渡。边搜边过滤见 motion-filter.js。
   进出编辑状态时，留下的格子不重新上墨，只划过一道墨线换掉格线。点「完成」回到收起状态后，等列表收拢了再让展开按钮在原位印出来，不跟着列表往上滑。 */
export function playGrid(grid, before, tiles, kind) {
  const reruled = kind === 'edit' || kind === 'done';
  const toggle = $('bookmark-toggle');
  const kept = (tile) => kind !== 'group' && kind !== 'intro' && before.tiles.has(tile.dataset.key);
  let inked = 0;
  for (const [index, tile] of tiles.entries()) {
    if (kept(tile) && !reruled) continue;
    tile.classList.add(kept(tile) ? 'is-reruled' : 'is-entering');
    // 进出编辑时墨线从第一格走起，新格子接在留下的格子后面；其余情况只在新格子之间排先后。
    tile.style.setProperty('--i', String(Math.min(reruled ? index : inked, MAX_STAGGER)));
    if (!kept(tile)) inked += 1;
  }
  // 上一次还没抹完的格子留在表里接着抹，连续输入时不会被突然掐掉。
  for (const tile of grid.querySelectorAll(':scope > [data-key]')) tile.remove();
  grid.prepend(...tiles);

  // 位置按整张表来算，页面多出滚动条时不会跟着抖。
  const box = grid.getBoundingClientRect();
  for (const tile of tiles.filter(kept)) {
    const old = before.tiles.get(tile.dataset.key);
    before.tiles.delete(tile.dataset.key);
    const now = tile.getBoundingClientRect();
    const x = old.box.left - before.box.left - now.left + box.left;
    const y = old.box.top - before.box.top - now.top + box.top;
    if (Math.abs(x) + Math.abs(y) > .5 || old.opacity < 1) {
      tile.animate([{ transform: `translate(${x}px, ${y}px)`, opacity: old.opacity }, { transform: 'none', opacity: 1 }], MOVE);
    }
  }

  const lead = before.tiles.size || grid.querySelector('.is-leaving') ? LEAVE_LEAD : 0;
  grid.style.setProperty('--lead', `${lead}ms`);
  const renewed = new Map(tiles.map((tile) => [tile.dataset.key, tile]));
  for (const [key, old] of before.tiles) eraseTile(grid, before.box, old, renewed.get(key));
  if (kind === 'intro') return;

  // 高度变化期间裁掉溢出，新格子不会先盖住下面的内容。
  const delay = box.height < before.box.height ? lead : 0;
  heightAnimation = grid.animate([
    { height: `${before.box.height}px`, overflow: 'clip' },
    { height: `${box.height}px`, overflow: 'clip' },
  ], { ...MOVE, delay, fill: 'backwards' });
  if (kind !== 'done' || toggle.getAttribute('aria-expanded') === 'true') return;
  toggleReveal = toggle.animate({ clipPath: ['inset(-5px 100% -5px -5px)', 'inset(-5px)'] }, { duration: 500, delay: delay + MOVE.duration, fill: 'backwards', easing: EASE });
}

// 离开的格子钉在原位向右抹掉，抹的时候不能点也不占位，抹完就拿走。
function eraseTile(grid, gridBox, { tile, box, opacity }, renewed) {
  keepLogo(tile, renewed);
  tile.classList.remove('is-entering', 'is-reruled');
  tile.classList.add('is-leaving');
  delete tile.dataset.key;
  tile.inert = true;
  Object.assign(tile.style, { left: `${box.left - gridBox.left}px`, top: `${box.top - gridBox.top}px`, width: `${box.width}px`, height: `${box.height}px`, opacity });
  grid.append(tile);
  tile.getAnimations().forEach((animation) => animation.cancel());
  tile.animate({ clipPath: ['inset(0)', 'inset(0 0 0 100%)'] }, { duration: 240, easing: 'ease-in', fill: 'forwards' })
    .finished.then(() => tile.remove(), () => {});
}

// 进出编辑状态：按钮上换好的图标一笔画出，文字从左往右印出来。起点和 poster.css 里的 stroke-in、ruler-in 一致。
export function playEditButton(button) {
  const [icon, label] = button.children;
  icon.animate({ strokeDashoffset: [-1.01, 0] }, { duration: 600, easing: EASE });
  label.animate({ clipPath: ['inset(0 100% 0 0)', 'inset(0)'] }, { duration: 500, easing: EASE });
}

let transition = null;

// 外观已经同步换好。这里先让画面按旧配色定住一帧，再从按钮处一圈圈扩散成新配色，换回浅色时反过来收回按钮。
export function playTheme(from, button) {
  if (reduced.matches) return;
  const to = root.dataset.theme;
  const spreads = from !== to && Boolean(document.startViewTransition) && !document.hidden;
  // 收回时按钮最后才露出来，图标等到那时再转进来。
  button.firstElementChild.animate([
    { transform: 'rotate(-120deg) scale(.3)', opacity: 0 },
    { transform: 'none', opacity: 1 },
  ], { duration: 520, delay: spreads && to === 'light' ? 480 : 0, fill: 'backwards', easing: EASE });
  if (!spreads) return;

  // 圆心放在按钮中央，半径取到屏幕最远角的距离，给 poster.css 的遮罩用。
  const box = button.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  root.style.setProperty('--wipe-x', `${x}px`);
  root.style.setProperty('--wipe-y', `${y}px`);
  root.style.setProperty('--wipe-r', `${Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)))}px`);
  root.dataset.themeFrom = from;
  root.dataset.wipe = to === 'dark' ? 'in' : 'out';
  // 连点时直接切到下一次，清理只由最后一次来做。
  transition?.skipTransition();
  const mine = transition = document.startViewTransition(() => { if (transition === mine) delete root.dataset.themeFrom; });
  mine.ready.catch(() => {});
  mine.finished.catch(() => {}).finally(() => {
    if (transition !== mine) return;
    transition = null;
    delete root.dataset.themeFrom;
    delete root.dataset.wipe;
  });
}
