/* 设置弹窗：页面偏好，以及备份的导出和导入。 */
import { DEFAULT_CATEGORY, ENGINES, MAX_STATE_BYTES, TIMEZONES, validateState } from '../shared/state.js';
import { clearSearch, renderBookmarks, view } from './bookmarks.js';
import { $, element, icon, showError } from './dom.js';
import { createFields } from './form-fields.js';
import { applyPreferences, applyPreferencesWithThemeMotion } from './preferences.js';
import { save, state, subscribe, unsaved } from './store.js';
import { chooseStyle, chosenStyle, showStyle } from './style.js';
import { changeServer, syncServer } from './sync-panel.js';
import { savedToast, toast } from './toast.js';

const fields = createFields();
let pendingImport = null;
// 这次打开弹窗后有没有点过缩略图。
let stylePicked = false;

function currentValues() {
  const { newTab, seconds, theme, timezone, title } = state.preferences;
  return { 'setting-server': syncServer(), 'setting-title': title, 'setting-theme': theme, 'setting-timezone': timezone, 'setting-newtab': newTab, 'setting-seconds': seconds };
}

const styleCards = () => [...document.querySelectorAll('.style-card input')];

function open() {
  fields.fill(currentValues());
  for (const card of styleCards()) card.checked = card.value === chosenStyle();
  stylePicked = false;
  $('settings-error').hidden = true;
  cancelImport();
  $('settings-dialog').showModal();
}

const enteredPreferences = () => validateState({ ...state, preferences: {
  ...state.preferences, title: $('setting-title').value, theme: $('setting-theme').value, timezone: $('setting-timezone').value,
  newTab: $('setting-newtab').checked, seconds: $('setting-seconds').checked,
} }).preferences;

async function submit(event) {
  event.preventDefault();
  try {
    // 先查别的内容填得对不对，再换服务器。换服务器要等用户在 Chrome 的弹窗里选，期间配置可能又变了，所以之后重新读一遍。
    let preferences = enteredPreferences();
    if (fields.touched('setting-server')) {
      await changeServer($('setting-server').value);
      preferences = enteredPreferences();
    }
    const themeChanged = preferences.theme !== state.preferences.theme;
    // 只换了风格时不算改了配置，不然会白白上传一次，别的设备刚改过时还会报冲突。上次没存进去的趁这时再存一遍。
    const changed = Object.keys(preferences).some((key) => preferences[key] !== state.preferences[key]);
    const persisted = changed || unsaved ? save({ preferences }) : true;
    if (themeChanged) applyPreferencesWithThemeMotion();
    else applyPreferences();
    renderBookmarks();
    // 没点过缩略图就不提交，别的标签页可能刚换过风格。
    if (stylePicked) chooseStyle(styleCards().find((card) => card.checked).value);
    $('settings-dialog').close();
    savedToast('设置已保存。', persisted);
  } catch (error) { showError('settings-error', error); }
}

function exportBackup() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
  const link = element('a');
  link.href = url;
  link.download = 'my-start-backup.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('已发起备份下载，文件包含便签原文。');
}

function cancelImport() {
  pendingImport = null;
  $('import-confirmation').hidden = true;
}

async function readImport(event) {
  const [file] = event.target.files;
  // 清空后，下次选同一个文件也会触发 change。
  event.target.value = '';
  if (!file) return;
  cancelImport();
  $('settings-error').hidden = true;
  try {
    if (file.size > MAX_STATE_BYTES) throw new Error('备份文件不能超过 1 MB。');
    const imported = validateState(JSON.parse(await file.text()));
    if (!$('settings-dialog').open) return;
    pendingImport = imported;
    $('import-summary').textContent = `将用 ${imported.bookmarks.length} 个网站及备份中的设置、便签替换当前数据。建议先导出当前备份。`;
    $('import-confirmation').hidden = false;
  } catch (error) { showError('settings-error', error); }
}

function replaceAll(next) {
  const persisted = save(next);
  applyPreferences();
  renderBookmarks();
  return persisted;
}

function confirmImport() {
  if (!pendingImport) return;
  const previous = state;
  view.category = DEFAULT_CATEGORY;
  clearSearch();
  const persisted = replaceAll(pendingImport);
  const imported = state;
  $('settings-dialog').close();
  savedToast('备份已导入。', persisted, () => {
    // 撤销是整份换回去，导入之后又有改动时就不能撤了，否则会一起盖掉。
    if (state !== imported) toast('导入之后配置又有改动，没有撤销。');
    else savedToast('已撤销本次导入。', replaceAll(previous));
  });
}

// 点缩略图马上换整页预览，保存才算数。没保存就关掉弹窗时换回原来的。
function previewStyle(event) {
  stylePicked = true;
  $('settings-dialog').classList.toggle('is-previewing', event.target.value !== chosenStyle());
  showStyle(event.target.value);
}

function close() {
  cancelImport();
  $('settings-dialog').classList.remove('is-previewing');
  showStyle(chosenStyle());
}

// 构成主义平时只显示引擎图标，名称在展开的列表里；海报仍显示文字。
function fillEngines() {
  const face = element('button');
  face.type = 'button';
  face.append(element('selectedcontent'));
  $('search-engine').append(face, ...Object.entries(ENGINES).map(([id, { name }]) => {
    const option = new Option('', id);
    option.append(icon(`engine-${id}`, 'engine-logo'), element('span', 'engine-name', name));
    return option;
  }));
}

const fillOptions = (id, choices) => $(id).append(...Object.entries(choices).map(([value, label]) => new Option(label, value)));

export function setupSettings() {
  fillEngines();
  fillOptions('setting-timezone', { ...TIMEZONES, local: '跟随系统', UTC: 'UTC' });
  $('settings-button').addEventListener('click', open);
  $('settings-form').addEventListener('submit', submit);
  $('settings-dialog').addEventListener('close', close);
  for (const card of styleCards()) card.addEventListener('change', previewStyle);
  const refresh = () => { if ($('settings-dialog').open) fields.refresh(currentValues()); };
  subscribe(({ type }) => { if (type === 'replace') refresh(); });
  // 服务器地址不在配置里，另一个标签页换了它，只有这个通知。
  window.addEventListener('storage', refresh);
  $('export-button').addEventListener('click', exportBackup);
  $('import-button').addEventListener('click', () => $('import-file').click());
  $('import-file').addEventListener('change', readImport);
  $('confirm-import').addEventListener('click', confirmImport);
  $('cancel-import').addEventListener('click', cancelImport);
  $('help-button').addEventListener('click', () => $('help-dialog').showModal());
}
