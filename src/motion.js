/* 用脚本播放的动效，按页面风格分派：海报的在 motion-poster.js，构成主义的在 motion-constructivism.js，边搜边过滤两套共用 motion-filter.js。
   两套都有的动作在这里选；只有构成主义才有的直接转出，它们在海报里只换内容、不播动画。
   系统开启「减少动态效果」时一律只留最终画面。 */
import { isConstructivism } from './dom.js';
import * as constructivism from './motion-constructivism.js';
import { playFilter, stopFilter } from './motion-filter.js';
import * as poster from './motion-poster.js';
import { skipArrival } from './wedge.js';

export { dealOut, openFrom, pushUp, rollDigits, rollText, slideTabs } from './motion-constructivism.js';
export { playTheme } from './motion-poster.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const root = document.documentElement;
const current = () => (isConstructivism() ? constructivism : poster);

/* 重画收藏表格分两步：换内容之前 captureGrid 记下现在画在哪，再由 playGrid 换上新格子并播放。kind 是这次的操作：
     intro 打开页面   group 换分组      type 边搜边过滤   open 展开   shut 收起
     edit 进编辑      done 出编辑       add 新增或撤销移除    remove 移除   change 其他改动
   不传 kind 就停掉正在播的，直接换掉。 */
export function captureGrid(grid, kind) {
  const animated = Boolean(kind) && !reduced.matches;
  if (kind === 'type' && animated) { current().captureGrid(grid, false); return playFilter; }
  const before = current().captureGrid(grid, animated);
  stopFilter(grid);
  return before;
}

export function playGrid(grid, before, tiles, kind, direction) {
  if (before === playFilter) playFilter(grid, tiles);
  else if (before) current().playGrid(grid, before, tiles, kind, direction);
  else grid.replaceChildren(...tiles);
}

export function playEditButton(button) {
  if (!reduced.matches) current().playEditButton(button);
}

/* 整页转场：换风格，以及构成主义换深浅色。画法写在 picker.css 和 constructivism.css 里，用 <html data-cut> 区分。
   连着点时掐掉上一次，只播最后一次。 */
let transition = null;
export function cutPage(kind, update) {
  transition?.skipTransition();
  if (reduced.matches || document.hidden || !document.startViewTransition) { update(); return; }
  root.dataset.cut = kind;
  const mine = transition = document.startViewTransition(update);
  mine.ready.catch(() => {});
  mine.finished.catch(() => {}).finally(() => {
    if (transition !== mine) return;
    transition = null;
    delete root.dataset.cut;
  });
}

/* 整页转场时看到的是截图，鼠标点不到下面的按钮。按下时先让转场跳到结尾，再把这一下点击转给同一位置的控件。 */
export function allowClicksDuringCut() {
  let interrupted = false;
  addEventListener('pointerdown', () => {
    const running = document.activeViewTransition;
    interrupted = Boolean(running);
    running?.skipTransition();
  }, true);
  addEventListener('click', (event) => {
    if (!interrupted) return;
    interrupted = false;
    const control = document.elementFromPoint(event.clientX, event.clientY)?.closest('a, button, label, input');
    if (!control || control.contains(event.target)) return;
    control.focus();
    control.click();
  }, true);
}

const INTRO_MS = 1300;

// 打开页面时按任意键或点一下，入场动画直接跳到结尾。构成主义只有红楔和猫有入场，分组条跟着滚动走的渐隐不能动。
export function allowSkippingIntro() {
  const stop = () => {
    clearTimeout(timer);
    removeEventListener('keydown', skip, true);
    removeEventListener('pointerdown', skip, true);
  };
  const skip = () => {
    stop();
    if (isConstructivism()) skipArrival();
    else for (const animation of document.getAnimations()) if (animation.playState !== 'finished') animation.finish();
  };
  const timer = setTimeout(stop, INTRO_MS);
  addEventListener('keydown', skip, true);
  addEventListener('pointerdown', skip, true);
}
