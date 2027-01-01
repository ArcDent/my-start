/* 页面底部的提示条，可以带一个「撤销」。进出场动效写在各套风格的样式里。 */
import { $ } from './dom.js';

let timer;
let undoAction = null;

function hide() {
  clearTimeout(timer);
  undoAction = null;
  if ($('toast').matches(':popover-open')) $('toast').hidePopover();
}

export function toast(message, action = null) {
  clearTimeout(timer);
  $('toast-message').textContent = message;
  $('toast-action').hidden = !action;
  undoAction = action;
  if (!$('toast').matches(':popover-open')) $('toast').showPopover();
  timer = setTimeout(hide, action ? 10000 : 4200);
}

export function savedToast(message, persisted, action = null) {
  toast(persisted ? message : `${message}，但未能持久保存，请导出备份。`, action);
}

$('toast-action').addEventListener('click', () => {
  const action = undoAction;
  hide();
  action?.();
});
