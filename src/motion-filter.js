/* 边搜边过滤，两套风格共用：打字时谁也不挪，不匹配的切成空格，原来没显示出来的结果补进空格；停手以后再按顺序并拢。
   每按一个键只动变了的那几格，连着打也不会互相压住。清空搜索时不用等，马上摆好。
   这里只管换格子和并拢，样子写在各自的样式里：
     is-hit 匹配的记号    was-hit 记号已经画过，不再重画    is-cut 切掉    is-back 露出来    is-moving 正在并拢 */
import { $, element, isConstructivism } from './dom.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const IDLE = 420;
let timer;
let resizing = null;

const inView = (box) => box.bottom > 0 && box.top < innerHeight;
// 和各自样式里的 --snap、--ease 一致。
const timing = () => (isConstructivism() ? { duration: 220, easing: 'cubic-bezier(.1,.9,.2,1)' } : { duration: 360, easing: 'cubic-bezier(.2,.8,.2,1)' });

// 别的操作要换掉表格之前调用：不再等着并拢，空格也拿走。
export function stopFilter(grid) {
  clearTimeout(timer);
  resizing?.cancel();
  grid.classList.remove('is-filtering');
  for (const blank of grid.querySelectorAll(':scope > .is-cut')) blank.remove();
}

// 表格高度跟着变，下面的内容就不会跳。屏幕外的那一大截不演。
function resize(grid, from) {
  const box = grid.getBoundingClientRect();
  const limit = Math.max(0, innerHeight - box.top + 80);
  const [a, b] = [Math.min(from, limit), Math.min(box.height, limit)];
  if (Math.abs(a - b) > 1) resizing = grid.animate([{ height: `${a}px`, overflow: 'clip' }, { height: `${b}px`, overflow: 'clip' }], timing());
}

// 按最后的顺序摆好，原来就在的从现在的位置滑过去。
function arrange(grid, tiles) {
  const before = grid.getBoundingClientRect();
  const shown = new Map([...grid.children].map((tile) => [tile.dataset.key, { at: tile.getBoundingClientRect(), hit: tile.classList.contains('is-hit') }]));
  const focused = grid.contains(document.activeElement) ? document.activeElement : null;
  stopFilter(grid);
  grid.replaceChildren(...tiles);
  focused?.focus({ preventScroll: true });
  // 等着并拢的时候打开了减少动态效果，就直接到位。
  if (reduced.matches) return;
  const after = grid.getBoundingClientRect();
  for (const [tile, now] of tiles.map((item) => [item, item.getBoundingClientRect()])) {
    const old = shown.get(tile.dataset.key);
    tile.classList.toggle('was-hit', Boolean(old?.hit));
    tile.classList.toggle('is-back', !old);
    if (!old || !inView(now) && !inView(old.at)) continue;
    const [x, y] = [old.at.left - before.left - now.left + after.left, old.at.top - before.top - now.top + after.top];
    if (Math.abs(x) + Math.abs(y) < 1) continue;
    tile.classList.add('is-moving');
    tile.animate({ transform: [`translate(${x}px, ${y}px)`, 'none'] }, timing()).finished.then(() => tile.classList.remove('is-moving'), () => {});
  }
  resize(grid, before.height);
}

function cut(slot) {
  if (slot.classList.contains('is-cut')) return;
  slot.dataset.was = slot.dataset.key;
  delete slot.dataset.key;
  slot.inert = true;
  for (const name of [...slot.classList]) if (/^(is|was)-/.test(name)) slot.classList.remove(name);
  slot.classList.add('is-cut');
}

export function playFilter(grid, tiles) {
  clearTimeout(timer);
  if (!$('search-input').value.trim()) { arrange(grid, tiles); return; }
  // 屏幕外的格子看不见，留着空格只会让结果离得很远。
  const slots = [...grid.children].filter((slot) => (slot.dataset.key || slot.dataset.was) && inView(slot.getBoundingClientRect()));
  const waiting = new Map(tiles.map((tile) => [tile.dataset.key, tile]));
  const kept = slots.map((slot) => {
    const key = slot.dataset.key ?? slot.dataset.was;
    const tile = waiting.get(key);
    waiting.delete(key);
    return tile;
  });

  const { height } = grid.getBoundingClientRect();
  for (const slot of grid.querySelectorAll(':scope > [data-key]')) if (!slots.includes(slot)) slot.remove();
  const rest = [...waiting.values()];
  slots.forEach((slot, i) => {
    const tile = kept[i] ?? rest.shift();
    if (!tile) { cut(slot); return; }
    tile.classList.toggle('was-hit', Boolean(kept[i]) && slot.classList.contains('is-hit'));
    tile.classList.toggle('is-back', !kept[i] || slot.classList.contains('is-cut'));
    slot.replaceWith(tile);
  });
  for (const tile of rest) tile.classList.add('is-back');
  // 海报的每一行居中，多出来的要另起一行，不然原来那行会跟着挪。
  if (rest.length) grid.append(element('i', 'is-cut filter-break'), ...rest);
  resizing?.cancel();
  resize(grid, height);
  grid.classList.add('is-filtering');
  timer = setTimeout(() => arrange(grid, tiles), IDLE);
}
