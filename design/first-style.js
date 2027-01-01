/* 在第一帧之前定好页面风格，只加载这一套样式。
   这是页面里唯一的普通脚本：用 document.write 写出的样式表和写在 HTML 里的一样，会挡住首帧，也排在 main.js 前面。
   换风格见 style.js，存储键和默认值两处要一致。 */
{
  let style;
  try { style = localStorage.getItem('my-start:style'); } catch { /* 存储不可用时用海报。 */ }
  if (style !== 'constructivism') style = 'poster';
  document.documentElement.dataset.style = style;
  document.write(`<link id="page-style" rel="stylesheet" href="../styles/${style}.css">`);
}
