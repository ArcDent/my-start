/* 入口：把各模块接起来，然后画出第一屏。 */
import { openBookmarkForm, setupBookmarkForm } from './bookmark-form.js';
import { renderBookmarks, setupBookmarks } from './bookmarks.js';
import { setupCategoryForm } from './category-form.js';
import { setupCarbon } from './carbon.js';
import { setupClock } from './clock.js';
import { setupDialogs } from './dialogs.js';
import { $ } from './dom.js';
import { renderHistory, setupHistory } from './history.js';
import { allowClicksDuringCut, allowSkippingIntro } from './motion.js';
import { applyPreferences, setupPreferences } from './preferences.js';
import { pickQuote } from './quotes.js';
import { setupSettings } from './settings.js';
import { loadState, subscribe } from './store.js';
import { setupSync } from './sync-panel.js';
import { reloadWhenNeeded } from './update.js';
import { drawArt, setupWedge } from './wedge.js';

subscribe(({ type, patch, message }) => {
  if (type === 'warning') {
    $('storage-warning').textContent = message;
    $('storage-warning').hidden = !message;
  } else if (type === 'replace') {
    applyPreferences();
    renderBookmarks();
    renderHistory();
  } else if (patch.bookmarks) {
    renderHistory();
  }
});

reloadWhenNeeded();
setupDialogs();
setupPreferences();
setupClock();
setupBookmarks({ onEdit: openBookmarkForm });
setupBookmarkForm();
setupCategoryForm();
setupSettings();
setupHistory();
setupWedge();
setupCarbon();
allowClicksDuringCut();

loadState();
applyPreferences();
$('quote-line').textContent = pickQuote();
renderBookmarks('intro');
allowSkippingIntro();
renderHistory();
setupSync();
drawArt();
// 从下一帧起，出现的东西才播进场动画，打开页面时本来就在的不播。
requestAnimationFrame(() => { document.documentElement.dataset.live = ''; });
