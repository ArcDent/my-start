/* 页面各处共用的取元素、建元素和图标。 */
import { state } from './store.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

export const $ = (id) => document.getElementById(id);

// 页面正在用的风格，换风格见 style.js。
export const isConstructivism = () => document.documentElement.dataset.style === 'constructivism';

export function element(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

// 图形定义在 index.html 顶部的 symbol 里。
export function icon(id, className = 'icon') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', className);
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG_NS, 'use');
  use.setAttribute('href', `#${id}`);
  svg.append(use);
  return svg;
}

// 内容没变就不写，时钟每秒都会用到。
export function setText(node, value) {
  if (node.textContent !== value) node.textContent = value;
}

export function configureLink(link, url) {
  link.href = url;
  link.target = state.preferences.newTab ? '_blank' : '_self';
  link.rel = 'noopener noreferrer';
}

export function showError(id, error) {
  $(id).textContent = error.message || '操作未完成，请重试。';
  $(id).hidden = false;
}
