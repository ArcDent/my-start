/* 时钟、秒刻度尺、顶栏日期和问候语。 */
import { $, setText } from './dom.js';
import { rollDigits } from './motion.js';
import { state } from './store.js';
import { onStyleChange } from './style.js';

let formatter;
let formatterKey;
let timer;
let shownMinute;

function timeParts(now) {
  const { timezone } = state.preferences;
  // 每分钟重建一次，系统换了时区时「跟随系统」也能跟上。
  const key = `${timezone} ${Math.floor(now / 60000)}`;
  if (formatterKey !== key) {
    formatterKey = key;
    formatter = new Intl.DateTimeFormat('zh-CN', {
      ...(timezone === 'local' ? {} : { timeZone: timezone }),
      month: 'numeric', day: 'numeric', weekday: 'long',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    });
  }
  return Object.fromEntries(formatter.formatToParts(now).map((part) => [part.type, part.value]));
}

function greetingFor(hour) {
  return hour < 6 ? '夜深了，记得好好休息' : hour < 12 ? '早上好，新的一天慢慢来' : hour < 18 ? '下午好，今天也有新的可能' : '晚上好，欢迎回来';
}

function render(now) {
  const { month, day, weekday, hour, minute, second } = timeParts(now);
  rollDigits($('clock-hours'), hour, 420);
  rollDigits($('clock-minutes'), minute, 420);
  rollDigits($('clock-seconds'), second, 220);
  // 时间下方的秒刻度尺：偶数分钟逐格上墨，奇数分钟逐格褪去。
  const face = $('clock-time').parentElement;
  face.style.setProperty('--sec', String(Number(second)));
  if (shownMinute !== `${hour}:${minute}`) {
    shownMinute = `${hour}:${minute}`;
    face.style.setProperty('--odd', String(Number(minute) % 2));
    $('clock-time').dateTime = shownMinute;
    $('clock-time').setAttribute('aria-label', `${hour}点${minute}分`);
  }
  setText($('header-date'), `${month}月${day}日，${weekday}`);
  setText($('greeting'), greetingFor(Number(hour)));
}

// 对齐到下一秒再更新；关掉秒数时对齐到下一分钟；页面不可见时停表。
// 显示和排时间用同一个时刻，画到一半跨过整分钟时会马上补画，不会停在上一分钟。
export function updateClock() {
  clearTimeout(timer);
  const now = Date.now();
  render(now);
  if (document.hidden) return;
  const step = state.preferences.seconds ? 1000 : 60000;
  timer = setTimeout(updateClock, now - now % step + step - Date.now());
}

export function setupClock() {
  document.addEventListener('visibilitychange', updateClock);
  onStyleChange(updateClock);
}
