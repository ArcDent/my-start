/* 构成主义的动效。每种操作用一种动作，互不重复：
     换分组      黑块滑到新标签，一道红刃斜着切过整张表，方向跟着点的方向
     边搜边过滤  格子像滑块一样走直角到新位置，离开的上下合上，新来的从中线打开
     展开、收起  新的一行行像抽屉从上一行底下拉出来，收起时整张表往上卷
     进出编辑    铅笔从右边依次推进来，底线从右往左变成虚线
     新增、撤销  一整块黑先盖住格子，再往左收成一条边
     移除        黑块从左盖上再往上收掉，后面的格子走直角补位
   整页斜刃、弹窗、提示条这类只靠 CSS 的写在 constructivism.css 里。
   系统关掉动画，或者当前不是构成主义时，一律直接换成最终画面。 */
'use strict';
const Motion = (() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => reduced.matches || document.hidden || document.documentElement.dataset.style !== 'constructivism';
  // 急停、匀着扫过去、收走，各一条缓动，和 constructivism.css 里的同名变量一致。
  const SNAP = 'cubic-bezier(.1,.9,.2,1)';
  const SWEEP = 'cubic-bezier(.5,0,.15,1)';
  const SHUT = 'cubic-bezier(.6,0,1,1)';
  // 斜刃每 100 像素高偏 20 像素，和猫左下的切口一个方向。
  const SLOPE = .2;
  const BLADE = 18;
  // 一次最多让这么多格子动，屏幕外的直接到位。
  const MAX_TILES = 40;

  const make = (tag, className) => { const node = document.createElement(tag); node.className = className; return node; };
  const polygon = (...points) => `polygon(${points.map(([x, y]) => `${x}px ${y}px`).join(',')})`;
  const inView = (box) => box.bottom > 0 && box.top < innerHeight;

  /* ---------- 换字：旧的往上走，新的从下面顶上来 ---------- */
  function roll(node, text, ms = 260) {
    const last = node.dataset.text ?? node.textContent;
    if (last === text) return;
    node.dataset.text = text;
    if (still() || !last) { node.textContent = text; node.classList.remove('is-rolling'); return; }
    const [next, old] = [make('span', ''), make('span', 'roll-out')];
    next.textContent = text;
    old.textContent = last;
    old.ariaHidden = 'true';
    node.classList.add('is-rolling');
    node.replaceChildren(next, old);
    next.animate({ translate: ['0 110%', '0 0'] }, { duration: ms, easing: SNAP });
    old.animate({ translate: ['0 0', '0 -110%'] }, { duration: ms, easing: SNAP, fill: 'forwards' })
      .finished.then(() => { if (old.parentNode === node) { node.textContent = text; node.classList.remove('is-rolling'); } }, () => {});
  }

  // 时钟一位一位地换，只动变了的那一位。
  function digits(node, text, ms) {
    if (node.dataset.text === text) return;
    const last = node.dataset.text;
    node.dataset.text = text;
    if (still() || node.children.length !== text.length) {
      node.replaceChildren(...Array.from(text, (char) => { const digit = make('span', 'digit'); const face = make('span', ''); face.textContent = char; digit.append(face); return digit; }));
      return;
    }
    Array.from(text, (char, i) => {
      if (last?.[i] === char) return;
      const digit = node.children[i];
      const old = digit.firstElementChild;
      digit.querySelectorAll('.roll-out').forEach((extra) => extra.remove());
      const next = make('span', '');
      next.textContent = char;
      old.className = 'roll-out';
      old.ariaHidden = 'true';
      digit.prepend(next);
      next.animate({ translate: ['0 112%', '0 0'] }, { duration: ms, easing: SNAP });
      old.animate({ translate: ['0 0', '0 -112%'] }, { duration: ms, easing: SNAP, fill: 'forwards' }).finished.then(() => old.remove(), () => {});
    });
  }

  /* ---------- 分组标签：黑块滑过去 ----------
     盖一层反色的标签，只露出黑块那一段，所以黑块走到哪，字就在哪反色，途中一直看得清。 */
  let block = null;
  let blockAt = null;
  function tabs(bar, animated = true) {
    const button = bar.querySelector('[aria-pressed="true"]');
    if (document.documentElement.dataset.style !== 'constructivism' || !button) { block?.remove(); block = null; return 0; }
    if (block?.parentNode !== bar) {
      block = make('div', 'tab-block');
      block.ariaHidden = 'true';
      block.append(...[...bar.querySelectorAll('button')].map((tab) => { const copy = make('span', ''); copy.textContent = tab.textContent; return copy; }));
      bar.append(block);
      animated = false;
    }
    const a = blockAt;
    const b = { left: button.offsetLeft, right: button.offsetLeft + button.offsetWidth };
    const H = bar.clientHeight;
    const shape = (left, right, lean = 0) => polygon([left - lean, 0], [right - lean, 0], [right + lean, H], [left + lean, H]);
    blockAt = b;
    const from = getComputedStyle(block).clipPath;
    block.getAnimations().forEach((animation) => animation.cancel());
    block.style.clipPath = shape(b.left, b.right);
    if (!a || a.left === b.left) return 0;
    const dir = Math.sign(b.left - a.left);
    if (animated && !still()) {
      // 前面那条边先冲过去，后面那条边再跟上，中途两条边都是斜的。
      const lead = dir > 0 ? shape(a.left + (b.left - a.left) * .3, a.right + (b.right - a.right) * .94, 9) : shape(a.left + (b.left - a.left) * .94, a.right + (b.right - a.right) * .3, 9);
      block.animate([{ clipPath: from, easing: 'cubic-bezier(.5,0,.7,.6)' }, { clipPath: lead, offset: .45, easing: 'cubic-bezier(.2,.5,.1,1)' }, { clipPath: shape(b.left, b.right) }], { duration: 420 });
    }
    return dir;
  }

  /* ---------- 收藏表格 ---------- */
  let heightAnimation = null;
  let cover = null;

  // 换内容之前调用：记下每格此刻画在哪，正在动的也算。
  function capture(grid) {
    if (still()) return null;
    const box = grid.getBoundingClientRect();
    const tiles = new Map();
    for (const tile of grid.querySelectorAll(':scope > [data-key]')) {
      const at = tile.getBoundingClientRect();
      tiles.set(tile.dataset.key, { tile, x: at.left - box.left, y: at.top - box.top, width: at.width, height: at.height, seen: inView(at) });
    }
    heightAnimation?.cancel();
    cover?.remove();
    return { box, tiles };
  }

  // 表格高度跟着变，下面的内容就不会跳。屏幕外的那一大截不演。
  function resize(grid, from, duration, easing, others = []) {
    const box = grid.getBoundingClientRect();
    const limit = Math.max(0, innerHeight - box.top + 80);
    const [a, b] = [Math.min(from, limit), Math.min(box.height, limit)];
    if (Math.abs(a - b) < 1) return;
    const frames = [{ height: `${a}px`, overflow: 'clip' }, { height: `${b}px`, overflow: 'clip' }];
    heightAnimation = grid.animate(frames, { duration, easing });
    for (const other of others) other.animate(frames, { duration, easing });
  }

  // 旧格子钉在原位演完再拿走，演的时候点不到。
  function pin(grid, { tile, x, y, width, height }) {
    delete tile.dataset.key;
    tile.inert = true;
    tile.getAnimations({ subtree: true }).forEach((animation) => animation.cancel());
    tile.classList.remove('is-moving', 'is-opening', 'is-placed');
    tile.classList.add('is-leaving');
    Object.assign(tile.style, { left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px` });
    grid.append(tile);
    return tile;
  }

  // 走直角：先横着到那一列，再竖着到那一行。
  function slide(tile, x, y, delay) {
    const both = Math.abs(x) > 1 && Math.abs(y) > 1;
    const turn = 'cubic-bezier(.4,0,.2,1)';
    const frames = both
      ? [{ transform: `translate(${x}px,${y}px)`, easing: turn }, { transform: `translate(0,${y}px)`, offset: .56, easing: turn }, { transform: 'none' }]
      : [{ transform: `translate(${x}px,${y}px)`, easing: turn }, { transform: 'none' }];
    tile.classList.add('is-moving');
    tile.animate(frames, { duration: both ? 420 : 300, delay, fill: 'backwards' }).finished.then(() => tile.classList.remove('is-moving'), () => {});
  }

  // 抽屉：从上一行底下拉出来。
  function drawer(tile, row, height) {
    tile.animate([
      { transform: `translateY(${-height}px)`, clipPath: `inset(${height}px 0 0 0)` },
      { transform: 'none', clipPath: 'inset(0)' },
    ], { duration: 320, delay: row * 45, easing: SNAP, fill: 'backwards' });
  }

  // 黑块盖上来，内容换好以后再往左收成一条边。
  function place(tile, delay) {
    tile.classList.add('is-placed');
    tile.style.setProperty('--wait', `${delay}ms`);
  }

  // 一道红刃斜着切过整张表，切到哪里新内容就露到哪里。新格子一直在底下，第一刻就能点。
  function slash(grid, before, dir) {
    const holder = grid.parentElement;
    const now = grid.getBoundingClientRect();
    const base = holder.getBoundingClientRect();
    const W = now.width;
    const H = Math.min(Math.max(before.box.height, now.height), Math.max(0, innerHeight - now.top + 80));
    const lean = SLOPE * H;
    const old = make('div', 'bookmark-grid');
    old.append(...[...before.tiles.values()].filter(({ seen }) => seen).map(({ tile }) => { tile.classList.remove('is-moving', 'is-opening', 'is-placed'); delete tile.dataset.key; return tile; }));
    const blade = make('i', 'table-blade');
    Object.assign(blade.style, { width: `${lean + BLADE}px`, clipPath: polygon([0, 0], [BLADE, 0], [lean + BLADE, H], [lean, H]) });
    cover = make('div', 'table-cover');
    cover.inert = true;
    Object.assign(cover.style, { left: `${now.left - base.left}px`, top: `${now.top - base.top}px`, width: `${W}px`, height: `${Math.max(before.box.height, now.height)}px` });
    cover.append(old, blade);
    holder.append(cover);
    // 刃的中线从一边走到另一边，旧内容只留刃还没走到的那一侧。
    const [x0, x1] = dir > 0 ? [-lean - BLADE / 2, W + BLADE / 2] : [W + BLADE / 2, -lean - BLADE / 2];
    const rest = (x) => (dir > 0 ? polygon([x, 0], [W + lean + BLADE, 0], [W + lean + BLADE, H], [x + lean, H]) : polygon([-lean - BLADE, 0], [x, 0], [x + lean, H], [-lean - BLADE, H]));
    const timing = { duration: 520, easing: SWEEP, fill: 'forwards' };
    old.animate({ clipPath: [rest(x0), rest(x1)] }, timing);
    const mine = cover;
    blade.animate({ transform: [`translateX(${x0 - BLADE / 2}px)`, `translateX(${x1 - BLADE / 2}px)`] }, timing).finished.then(() => mine.remove(), () => {});
    resize(grid, before.box.height, 520, SWEEP, [cover]);
  }

  /* 换好内容之后调用。kind：'group' 换分组，'type' 过滤，'open' 展开，'shut' 收起，'edit' 进编辑，'done' 出编辑，'add' 新增或撤销，'remove' 移除。 */
  function table(grid, before, kind, dir = 1) {
    if (!before || !kind) return;
    if (kind === 'group') { slash(grid, before, dir); return; }
    const box = grid.getBoundingClientRect();
    const fresh = [];
    let moving = 0;
    // 先量完全部位置再开始动，免得一边量一边重排。
    const now = [...grid.querySelectorAll(':scope > [data-key]')].map((tile) => ({ tile, at: tile.getBoundingClientRect() }));
    const wait = { add: 0, remove: 130 }[kind] ?? 0;
    for (const { tile, at } of now) {
      const old = before.tiles.get(tile.dataset.key);
      before.tiles.delete(tile.dataset.key);
      if (old) {
        const [x, y] = [old.x - at.left + box.left, old.y - at.top + box.top];
        if (Math.abs(x) + Math.abs(y) > 1 && (old.seen || inView(at)) && moving < MAX_TILES) { slide(tile, x, y, wait); moving += 1; }
      } else if (inView(at)) fresh.push({ tile, at });
    }

    for (const [name, on] of [['is-entering-edit', kind === 'edit'], ['is-leaving-edit', kind === 'done']]) {
      grid.classList.toggle(name, on);
      if (on) setTimeout(() => grid.classList.remove(name), 800);
    }

    const top = fresh[0]?.at.top;
    fresh.slice(0, MAX_TILES).forEach(({ tile, at }) => {
      const row = Math.round((at.top - top) / at.height);
      if (kind === 'type') { tile.style.setProperty('--wait', `${moving ? 120 : 40}ms`); tile.classList.add('is-opening'); }
      else if (kind === 'add') place(tile, moving ? 200 : 0);
      else drawer(tile, row, at.height);
    });

    for (const old of [...before.tiles.values()].filter(({ seen }) => seen).slice(0, MAX_TILES)) {
      const tile = pin(grid, old);
      // 收起时旧的几行不动，等表格往上卷把它们盖住。
      if (kind === 'shut' || kind === 'done') { setTimeout(() => tile.remove(), 380); continue; }
      tile.classList.add(kind === 'remove' ? 'is-removed' : 'is-closing');
      tile.addEventListener('animationend', (event) => { if (event.target === tile) tile.remove(); });
    }
    const timing = { type: [420, 'cubic-bezier(.4,0,.2,1)'], shut: [380, SWEEP], done: [380, SWEEP] }[kind] ?? [340, SNAP];
    resize(grid, before.box.height, ...timing);
    // 展开按钮搬到表格上方时，表格自己会往下让一行，这里补上过程。
    const shift = before.box.top - box.top;
    if ((kind === 'open' || kind === 'shut' || kind === 'edit' || kind === 'done') && Math.abs(shift) > 1 && Math.abs(shift) < 80) grid.animate({ translate: [`0 ${shift}px`, '0 0'] }, { duration: 300, easing: SNAP });
  }

  // 一小块内容出现：从中线往上下打开。
  const appear = (node) => { if (!still()) node.animate({ clipPath: ['inset(50% 0)', 'inset(0)'] }, { duration: 260, easing: SNAP }); };
  // 一排小图标换新：一个接一个从上往下翻出来。
  const deal = (nodes) => { if (!still()) [...nodes].forEach((node, i) => node.animate([{ clipPath: 'inset(0 0 100% 0)', translate: '0 -14px' }, { clipPath: 'inset(0)', translate: '0 0' }], { duration: 300, delay: i * 55, easing: SNAP, fill: 'backwards' })); };
  // 下拉框换了选项：新的字从下面顶上来。
  const swap = (node) => { if (!still()) node.animate([{ clipPath: 'inset(0 0 100% 0)', translate: '0 70%' }, { clipPath: 'inset(0)', translate: '0 0' }], { duration: 260, easing: SNAP }); };

  return { roll, digits, tabs, capture, table, appear, deal, swap, still, SNAP, SHUT };
})();
