/* 把偏好用到页面上，以及顶栏的外观、专注按钮和搜索引擎选择。 */
import { ENGINES } from '../shared/state.js';
import { updateClock } from './clock.js';
import { $, configureLink, isConstructivism } from './dom.js';
import { cutPage, playTheme, pushUp } from './motion.js';
import { savePreferences, state } from './store.js';
import { catReady, drawArt } from './wedge.js';

const THEMES = { light: '浅色', dark: '深色', auto: '自动' };
const THEME_ICONS = { light: '#i-sun', dark: '#i-moon', auto: '#i-auto' };
const systemDark = matchMedia('(prefers-color-scheme: dark)');
const root = document.documentElement;

const nextTheme = (mode) => ({ light: 'dark', dark: 'auto', auto: 'light' })[mode];

// 自动模式跟随系统；浅色和深色是明确的用户选择。
const shownTheme = (mode) => (mode === 'auto' ? (systemDark.matches ? 'dark' : 'light') : mode);

function applyTheme(mode) {
  root.dataset.theme = shownTheme(mode);
  $('theme-icon').setAttribute('href', THEME_ICONS[mode]);
  const current = mode === 'auto' ? `自动（当前${THEMES[root.dataset.theme]}）` : THEMES[mode];
  const label = `外观：${current}，点击切换到${THEMES[nextTheme(mode)]}`;
  $('theme-button').setAttribute('aria-label', label);
  $('theme-button').title = label;
  drawArt();
}

export function applyPreferences() {
  const { engine, focus, seconds, theme, title } = state.preferences;
  const previous = root.dataset.theme;
  applyTheme(theme);
  document.body.classList.toggle('is-focus', focus);
  document.title = `${title} · 我的导航页`;
  $('page-title').textContent = title;
  $('wordmark-text').textContent = title;
  $('focus-button').setAttribute('aria-pressed', String(focus));
  $('focus-button').setAttribute('aria-label', focus ? '退出专注模式：显示侧栏' : '专注模式：隐藏侧栏');
  $('clock-seconds').hidden = !seconds;
  $('search-engine').value = engine;
  $('search-engine').title = `搜索引擎：${ENGINES[engine].name}`;
  for (const link of document.querySelectorAll('#history-list a')) configureLink(link, link.href);
  updateClock();
  return previous;
}

// 用户自己换外观时带转场，其他途径直接换色。
export function applyPreferencesWithThemeMotion() {
  if (isConstructivism()) cutTheme();
  else playTheme(applyPreferences(), $('theme-button'));
}

// 构成主义整页横切，两只猫跟着整页一次换完，所以先等新猫能显示。只换了图标、颜色没变时不切。连着点只认最后一次。
let latestCut = 0;
async function cutTheme() {
  const request = ++latestCut;
  const to = shownTheme(state.preferences.theme);
  if (to === root.dataset.theme) {
    applyPreferences();
    pushUp($('theme-icon').parentElement);
    return;
  }
  await catReady(to);
  if (request === latestCut) cutPage(to, applyPreferences);
}

export function setupPreferences() {
  $('theme-button').addEventListener('click', () => {
    savePreferences({ theme: nextTheme(state.preferences.theme) });
    applyPreferencesWithThemeMotion();
  });
  systemDark.addEventListener('change', () => { if (state.preferences.theme === 'auto') applyTheme('auto'); });
  $('focus-button').addEventListener('click', () => {
    savePreferences({ focus: !state.preferences.focus });
    applyPreferences();
  });
  $('search-engine').addEventListener('change', (event) => {
    savePreferences({ engine: event.target.value });
    applyPreferences();
    pushUp(event.target.querySelector('selectedcontent') ?? event.target);
  });
}
