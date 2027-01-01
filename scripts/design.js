/* 从正式页面生成 design/ 里的样式稿：双击 design/index.html 就能看到真实的版式和动效，不用装扩展。
   Chrome 不让 file:// 页面加载 ES module，所以把 src/ 打成一个普通脚本；样式和图标直接引用上一级目录的正式文件。
   改了 index.html 或 src/ 之后重跑 npm run design，npm test 会检查样式稿有没有过期。 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { buildSync } from 'esbuild';

const root = path.join(import.meta.dirname, '..');

function replaceOnce(text, from, to) {
  if (text.split(from).length !== 2) throw new Error(`正式页面里应该正好有一处 ${from}`);
  return text.replace(from, to);
}

export function buildDesign() {
  let html = readFileSync(path.join(root, 'index.html'), 'utf8');
  html = replaceOnce(html, '<!doctype html>\n', '<!doctype html>\n<!-- 样式稿，由 npm run design 从正式页面生成，不要手改。 -->\n');
  html = replaceOnce(html, 'href="styles/picker.css"', 'href="../styles/picker.css"');
  html = replaceOnce(html, 'href="favicon.svg"', 'href="../favicon.svg"');
  for (const cat of ['graphite', 'diamond']) html = replaceOnce(html, `src="art/${cat}.webp"`, `src="../art/${cat}.webp"`);
  html = replaceOnce(html, 'src="src/first-style.js"', 'src="first-style.js"');
  html = replaceOnce(html, 'src="src/main.js" type="module"', 'src="app.js" defer');
  const { outputFiles: [bundle] } = buildSync({
    absWorkingDir: root, entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', charset: 'utf8', write: false,
    banner: { js: '/* 由 npm run design 从 src/ 生成，不要手改。 */' },
  });
  const app = ['icons', 'styles', 'art'].reduce((text, folder) => replaceOnce(text, `\`${folder}/`, `\`../${folder}/`), bundle.text);
  const firstStyle = replaceOnce(readFileSync(path.join(root, 'src/first-style.js'), 'utf8'), 'href="styles/', 'href="../styles/');
  return { 'index.html': html, 'app.js': app, 'first-style.js': firstStyle };
}

if (process.argv[1] === import.meta.filename) {
  mkdirSync(path.join(root, 'design'), { recursive: true });
  for (const [name, content] of Object.entries(buildDesign())) writeFileSync(path.join(root, 'design', name), content);
  console.log('样式稿已生成：design/index.html');
}
