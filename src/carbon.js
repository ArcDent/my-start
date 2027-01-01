/* 猫身边的动静：线框晶体、碎片、CARBON 飘带和底纹画在红楔与猫之间的一块画布上，鼠标移动时和猫错开一点。
   闪光是单独一个 SVG，打开页面后和点猫时放一次，画法在 constructivism.css 里。
   参考 RiceDebuCat 的 PROJECT CARBON · C06（CC BY-NC 4.0）改写。
   浅色是石墨猫，配足球形的 C60 和六边形；深色是金刚石猫，配八面体和菱形。
   画布一直在动，所以标签页看不见或画布滚出屏幕时停住，系统要求减少动态时只画一张静止的。 */
import { $ } from './dom.js';

const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const TAU = Math.PI * 2;
// 顶栏的按钮和日期在这条线以上，图形不画进去。
const TOP = 52;
const MARGIN = 24;
// 左边界和红楔入场的斜边同一个方向。
const SLOPE = .2;
// 一秒画三十次，动得慢，看不出差别，省一半电。
const FRAME = 1000 / 31;

/* ---------- 两种晶体 ---------- */
const apart = ([a, b, c], [x, y, z]) => Math.hypot(a - x, b - y, c - z);
const pairs = (list, joined) => list.flatMap((a, i) => list.slice(i + 1).flatMap((b, j) => (joined(a, b) ? [[i, i + 1 + j]] : [])));

// C60：把正二十面体的每条边三等分，得到 60 个点，相邻的连起来。
function makeC60() {
  const phi = (1 + Math.sqrt(5)) / 2;
  const corners = [-1, 1].flatMap((a) => [-phi, phi].flatMap((b) => [[0, a, b], [b, 0, a], [a, b, 0]]));
  const third = (a, b) => a.map((value, i) => (2 * value + b[i]) / 3);
  const verts = corners.flatMap((a) => corners.filter((b) => a !== b && apart(a, b) < 2.1).map((b) => third(a, b)));
  const size = Math.hypot(...verts[0]);
  return { verts: verts.map((point) => point.map((value) => value / size)), edges: pairs(verts, (a, b) => apart(a, b) < .7), bonds: [] };
}
// 金刚石：外面一个八面体，中间一个碳原子连着四个邻居。
function makeDiamond() {
  const verts = [[0, 1.2, 0], [0, -1.2, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 0, 0], ...[[1, 1, 1], [-1, -1, 1], [-1, 1, -1], [1, -1, -1]].map((point) => point.map((value) => value * .4))];
  const shell = pairs(verts.slice(0, 6), (a, b) => apart(a, b) < 1.9);
  return { verts, edges: shell, bonds: [7, 8, 9, 10].map((i) => [6, i]) };
}
const KINDS = {
  light: { model: makeC60(), sides: 6, word: 'GRAPHITE SP²', spark: [.927, .866] },
  dark: { model: makeDiamond(), sides: 4, word: 'DIAMOND SP³', spark: [.4795, .2913] },
};

/* ---------- 状态 ---------- */
const art = $('style-art');
const canvas = art.querySelector('.carbon');
const spark = art.querySelector('.spark');
const figure = art.querySelector('.cat');
const pen = canvas.getContext('2d');
let scene = null;
let placed = '';
let frame = 0;
let last = 0;
let onScreen = true;
// 鼠标离窗口中心多远，-1 到 1；look 慢慢追上它。
const mouse = { x: 0, y: 0 };
const look = { x: 0, y: 0 };

// 晶体停在哪、多大。猫在右边时悬在指尖上方，不碰左边的内容和顶栏；猫在页脚时缩在头的左边。
function crystalBox({ mode, W, H, left, top, tall }) {
  const x = W - .58 * tall;
  if (mode === 'footer') return { x, y: top + .3 * tall, r: Math.max(0, Math.min(.27 * tall, x - W * .45)) };
  const y = Math.max(top - .02 * tall, TOP + .3 * tall);
  return { x, y, r: Math.min(.44 * tall, y - TOP - 2, x - left) };
}

/* 红楔和猫算好位置之后调用。R 是搜索框右边，top 和 tall 是猫的位置和高；没有猫时传 null。
   收藏展开这类动画会让它一帧调一次，位置没变就不重来。 */
export function placeCarbon(box) {
  const ratio = Math.min(devicePixelRatio, 2);
  const key = box && [...Object.values(box), ratio, root.dataset.theme].join();
  if (key === placed) return;
  placed = key;
  // 刚出现时先当作看得见，换风格的转场要拍到画好的画面。
  if (canvas.hidden) onScreen = true;
  canvas.hidden = !box;
  // 没有猫了，或者换了深浅色，没放完的闪光就不放了。
  if (scene?.kind !== (box && KINDS[root.dataset.theme])) spark.classList.remove('is-flashing');
  if (!box) { scene = null; stop(); return; }

  const style = getComputedStyle(root);
  const [fg, bg, accent, font] = ['--fg', '--bg', '--accent', '--font-head'].map((name) => style.getPropertyValue(name).trim());
  const { mode, W, R, top, tall } = box;
  const left = mode === 'footer' ? W * .42 : R + MARGIN;
  const canvasTop = mode === 'footer' ? top - 20 : TOP;
  const bottom = top + tall;
  scene = { ...box, left, canvasTop, bottom, ratio, fg, bg, accent, font, kind: KINDS[root.dataset.theme] };
  scene.crystal = crystalBox(scene);
  const [width, height] = [W - left, bottom - canvasTop];
  Object.assign(canvas.style, { left: `${left}px`, top: `${canvasTop}px`, width: `${width}px`, height: `${height}px` });
  // 重设宽高会重新分配整块画布，只是挪了位置就不设。
  const [pixelsX, pixelsY] = [Math.round(width * ratio), Math.round(height * ratio)];
  if (canvas.width !== pixelsX || canvas.height !== pixelsY) Object.assign(canvas, { width: pixelsX, height: pixelsY });

  const [x, y] = scene.kind.spark;
  const wide = tall * 16 / 15;
  const size = tall * .62;
  Object.assign(spark.style, { left: `${W - wide + x * wide - size / 2}px`, top: `${top + y * tall - size / 2}px`, width: `${size}px`, height: `${size}px` });
  start();
}

/* ---------- 画 ---------- */
// 越靠前的挪得越多。
const shift = (amount) => [look.x * amount, look.y * amount * .6];

function polygon(x, y, r, sides, turn) {
  for (let i = 0; i <= sides; i += 1) {
    const angle = turn + (i * TAU) / sides;
    pen[i ? 'lineTo' : 'moveTo'](x + Math.cos(angle) * r, y + Math.sin(angle) * r);
  }
  pen.closePath();
}

// 底纹先画成一小块再平铺：浅色是蜂窝，深色是三角格。
function makeLattice() {
  const { kind, fg, ratio } = scene;
  const side = 40;
  const [width, height] = kind.sides === 6 ? [side * 3, side * Math.sqrt(3)] : [side * 2, side * 2 * Math.sqrt(3)];
  const tile = new OffscreenCanvas(Math.round(width * ratio), Math.round(height * ratio));
  const ink = tile.getContext('2d');
  ink.scale(tile.width / width, tile.height / height);
  ink.strokeStyle = fg;
  ink.lineWidth = 1;
  ink.beginPath();
  const line = (...points) => points.forEach(([x, y], i) => ink[i ? 'lineTo' : 'moveTo'](x, y));
  const [w, h] = [width, height];
  if (kind.sides === 6) {
    line([0, h / 2], [side / 2, 0], [side * 1.5, 0], [side * 2, h / 2], [side * 1.5, h], [side / 2, h], [0, h / 2]);
    line([side * 2, h / 2], [w, h / 2]);
  } else {
    line([0, 0], [w, h]); line([w, 0], [0, h]);
    line([0, 0], [w, 0]); line([0, h / 2], [w, h / 2]); line([0, h], [w, h]);
  }
  ink.stroke();
  const pattern = pen.createPattern(tile, 'repeat');
  return { pattern, width, scale: width / tile.width };
}
function drawLattice(time) {
  scene.lattice ??= makeLattice();
  const { pattern, width, scale } = scene.lattice;
  const [dx, dy] = shift(4);
  pattern.setTransform(new DOMMatrix().translate(scene.left - (time * 10) % width + dx, scene.canvasTop + dy).scale(scale));
  pen.globalAlpha = .1;
  pen.fillStyle = pattern;
  pen.fillRect(scene.left, scene.canvasTop, scene.W - scene.left, scene.bottom - scene.canvasTop);
  pen.globalAlpha = 1;
}

// 飘带从猫身后斜着穿上去。底色和页面一样，在红楔上像切开一道口子；字一个实心、一个空心轮着来。
function drawRibbon(time) {
  const { W, H, left, top, tall, kind, fg, bg, accent, font } = scene;
  const [dx, dy] = shift(5);
  const half = tall * .048;
  const [x, y] = [W - .3 * tall, top + .36 * tall];
  const angle = Math.min(Math.PI / 6, Math.atan((H - half * 2.4 - y) / (x - left)));
  pen.save();
  pen.translate(x + dx, y + dy);
  pen.rotate(-angle);
  const from = -(x - left) / Math.cos(angle) - 40;
  const to = (W - x) / Math.cos(angle) + 60;
  pen.fillStyle = accent;
  pen.fillRect(from, half + 7, to - from, 6);
  pen.fillStyle = bg;
  pen.fillRect(from, -half, to - from, half * 2);
  pen.fillStyle = pen.strokeStyle = fg;
  pen.fillRect(from, -half - 2, to - from, 2);
  pen.fillRect(from, half, to - from, 2);
  pen.beginPath();
  pen.rect(from, -half, to - from, half * 2);
  pen.clip();
  pen.textBaseline = 'middle';
  pen.lineWidth = 1.5;
  const big = `italic 900 ${half * 1.66}px "Arial Black", ${font}`;
  const small = `700 ${Math.max(11, half * .42)}px ${font}`;
  scene.ribbon ??= (() => { pen.font = big; const word = pen.measureText('CARBON').width; pen.font = small; return { word, note: pen.measureText(kind.word).width }; })();
  const { word, note } = scene.ribbon;
  const gap = half * .7;
  const step = word + note + gap * 3;
  const slide = time * 34;
  const first = Math.floor((from - slide) / step);
  for (let i = first; i * step + slide < to; i += 1) {
    const start = i * step + slide;
    pen.font = big;
    if (i % 2) pen.strokeText('CARBON', start, half * .08); else pen.fillText('CARBON', start, half * .08);
    pen.font = small;
    pen.fillText(kind.word, start + word + gap * 1.4, 1);
  }
  pen.restore();
}

function drawCrystal(time) {
  const { crystal: { x, y, r }, kind: { model, sides }, fg, mode } = scene;
  if (r < 40) return;
  pen.strokeStyle = pen.fillStyle = fg;
  const [fx, fy] = shift(7);
  // 外框：一圈实线，里面一圈虚线反着转。
  pen.globalAlpha = .5;
  pen.lineWidth = 1;
  pen.beginPath(); polygon(x + fx, y + fy, r, sides, time * .08); pen.stroke();
  pen.globalAlpha = 1;
  pen.lineWidth = 2;
  pen.setLineDash([r * .15, r * .065]);
  pen.beginPath(); polygon(x + fx, y + fy, r * .9, sides, -time * .06); pen.stroke();
  pen.setLineDash([]);

  const [dx, dy] = shift(mode === 'footer' ? 8 : 14);
  const size = r * (sides === 6 ? .66 : .6);
  const [turn, tilt] = [time * .24, time * .15 + .35];
  const [cosY, sinY, cosX, sinX] = [Math.cos(turn), Math.sin(turn), Math.cos(tilt), Math.sin(tilt)];
  const points = model.verts.map(([a, b, c]) => {
    const [across, deep] = [a * cosY - c * sinY, a * sinY + c * cosY];
    const [up, near] = [b * cosX - deep * sinX, b * sinX + deep * cosX];
    const scale = (size * 3.4) / (3.8 - near);
    return [x + dx + across * scale, y + dy + up * scale, near];
  });
  const stroke = (edges, width, alpha) => {
    pen.lineWidth = width;
    pen.globalAlpha = alpha;
    pen.beginPath();
    for (const [a, b] of edges) { pen.moveTo(points[a][0], points[a][1]); pen.lineTo(points[b][0], points[b][1]); }
    pen.stroke();
  };
  const front = ([a, b]) => points[a][2] + points[b][2] > 0;
  pen.lineCap = 'round';
  stroke(model.edges.filter((edge) => !front(edge)), 1, .4);
  stroke(model.bonds, 3, 1);
  stroke(model.edges.filter(front), 1.8, 1);
  pen.globalAlpha = 1;
  for (const [px, py, near] of points) {
    if (near < 0) continue;
    const half = sides === 6 ? 2 : 3.5;
    pen.fillRect(px - half, py - half, half * 2, half * 2);
  }
}

// 碎片往右上慢慢飘，出了边从另一头回来。靠近左边界时缩小，不会突然冒出来。
function drawShards(time) {
  const { W, H, left, kind: { sides }, fg, accent } = scene;
  const [width, height] = [W - left + 40, H - TOP + 40];
  for (let i = 0; i < 14; i += 1) {
    const pace = 1 + (i % 4) * .5;
    const [dx, dy] = shift(6 + pace * 7);
    const x = (i * 197 + time * 11 * pace) % width;
    const y = ((i * 131 - time * 8 * pace) % height + height) % height;
    const near = Math.min(1, x / 70, (width - x) / 40, y / 50, (height - y) / 50);
    const r = (6 + (i % 4) * 4) * Math.max(0, near);
    if (r < 1) continue;
    pen.beginPath();
    polygon(left + x + dx, TOP + y - 20 + dy, r, sides, time * (i % 2 ? -.5 : .7) + i);
    if (i % 4 === 0) { pen.fillStyle = i % 8 ? fg : accent; pen.fill(); } else { pen.lineWidth = 1.5; pen.strokeStyle = i % 3 ? fg : accent; pen.stroke(); }
  }
}

function draw(time) {
  const { ratio, left, canvasTop, bottom, W, mode } = scene;
  pen.setTransform(1, 0, 0, 1, 0, 0);
  pen.clearRect(0, 0, canvas.width, canvas.height);
  pen.setTransform(ratio, 0, 0, ratio, -left * ratio, -canvasTop * ratio);
  pen.globalAlpha = 1;
  if (mode === 'side') {
    // 左边斜着切断，离内容越往下越远。
    pen.save();
    pen.beginPath();
    pen.moveTo(left, canvasTop); pen.lineTo(W, canvasTop); pen.lineTo(W, bottom); pen.lineTo(left + SLOPE * (bottom - canvasTop), bottom);
    pen.clip();
    drawLattice(time);
    drawRibbon(time);
    drawShards(time);
    pen.restore();
  }
  drawCrystal(time);
  // 猫往反方向挪一点，和晶体拉开前后。图在样式里放大了一点，挪的时候不露边。
  figure.firstElementChild.style.translate = `${(-look.x * 5).toFixed(2)}px ${(-look.y * 3).toFixed(2)}px`;
}

/* ---------- 一直在动 ---------- */
function tick(now) {
  frame = requestAnimationFrame(tick);
  const passed = now - last;
  if (passed < FRAME) return;
  last = now;
  const follow = 1 - Math.exp(-Math.min(passed, 100) / 180);
  look.x += (mouse.x - look.x) * follow;
  look.y += (mouse.y - look.y) * follow;
  draw(now / 1000);
}
function stop() { cancelAnimationFrame(frame); frame = 0; }
// 先画好当前这一张再动，换深浅色的转场拍下的就是新画面。滚出屏幕时不画，回来再补。
function start() {
  if (!onScreen) return;
  draw(reduced.matches ? 0 : performance.now() / 1000);
  if (reduced.matches) stop();
  else if (!frame) frame = requestAnimationFrame(tick);
}

/* ---------- 闪光 ---------- */
// 从指尖的晶体或腰间的挂坠扩散一圈。连着点就从头来。
export function flash() {
  if (!scene || reduced.matches) return;
  spark.classList.remove('is-flashing');
  spark.getBoundingClientRect();
  spark.classList.add('is-flashing');
}

export function setupCarbon() {
  figure.addEventListener('click', flash);
  spark.addEventListener('animationend', () => { if (!spark.getAnimations({ subtree: true }).some(({ playState }) => playState === 'running')) spark.classList.remove('is-flashing'); });
  addEventListener('pointermove', ({ clientX, clientY }) => { mouse.x = clientX / innerWidth * 2 - 1; mouse.y = clientY / innerHeight * 2 - 1; }, { passive: true });
  root.addEventListener('pointerleave', () => { mouse.x = mouse.y = 0; });
  // 闪到一半打开减少动态，动画会被取消，不会走到 animationend，所以在这里收尾。
  reduced.addEventListener('change', () => { look.x = look.y = 0; spark.classList.remove('is-flashing'); if (scene) start(); });
  // 收藏展开后滚到下面，或者换成海报，画布就不在屏幕里了。
  new IntersectionObserver((entries) => { onScreen = entries.at(-1).isIntersecting; if (!onScreen) stop(); else if (scene) start(); }, { rootMargin: '-1px' }).observe(canvas);
}
