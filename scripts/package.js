import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

// 扩展要用的全部文件，别的都不打包。
export const FILES = ['LICENSE', 'manifest.json', 'index.html', 'favicon.svg', 'styles', 'art', 'src', 'shared', 'icons', 'vendor'];

export function buildPackage(root, tag) {
  const dist = path.join(root, 'dist');
  rmSync(dist, { recursive: true, force: true });
  for (const file of FILES) {
    if (!existsSync(path.join(root, file))) throw new Error(`缺少 ${file}，没有打包。`);
  }
  const read = (file) => readFileSync(path.join(root, file), 'utf8');
  const { version } = JSON.parse(read('manifest.json'));
  const pkg = JSON.parse(read('package.json'));
  if (version !== pkg.version) throw new Error(`版本号不一致：manifest.json 是 ${version}，package.json 是 ${pkg.version}。`);
  if (tag !== undefined && tag !== `v${version}`) throw new Error(`tag ${tag} 和版本号 ${version} 对不上，应该是 v${version}。`);

  const section = read('CHANGELOG.md').split(/^## /m).slice(1).find((text) => text.startsWith(`[${version}]`));
  const notes = section?.split('\n').slice(1).join('\n').trim();
  if (!notes) throw new Error(`CHANGELOG.md 里没有 ${version} 的内容。`);

  mkdirSync(dist);
  execFileSync('zip', ['-qr', path.join(dist, 'my-start.zip'), ...FILES, '-x', '*/.DS_Store'], { cwd: root });
  for (const file of ['install.sh', 'install.ps1']) copyFileSync(path.join(root, 'scripts', file), path.join(dist, file));
  writeFileSync(path.join(dist, 'notes.md'), `${notes}\n`);
  return version;
}

if (process.argv[1] === import.meta.filename) {
  try {
    const version = buildPackage(path.join(import.meta.dirname, '..'), process.argv[2]);
    console.log(`已打包 ${version}：dist/my-start.zip`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
