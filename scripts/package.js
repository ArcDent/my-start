import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

// 扩展要用的全部文件，别的都不打包。
export const FILES = ['LICENSE', 'manifest.json', 'index.html', 'favicon.svg', 'styles', 'art', 'src', 'shared', 'icons', 'vendor'];

// 版本号只看 tag，写进安装包里的 manifest.json。仓库里那个只是占位，Chrome 规定必须有，不用跟着改。
export function buildPackage(root, tag) {
  const dist = path.join(root, 'dist');
  rmSync(dist, { recursive: true, force: true });
  for (const file of FILES) {
    if (!existsSync(path.join(root, file))) throw new Error(`缺少 ${file}，没有打包。`);
  }
  const read = (file) => readFileSync(path.join(root, file), 'utf8');
  // Chrome 只认用点分开的数字。
  if (tag !== undefined && !/^v\d+(\.\d+){0,3}$/.test(tag)) throw new Error(`tag ${tag} 不能当版本号，要写成 v1.2.3 这样。`);
  const version = tag?.slice(1) ?? JSON.parse(read('manifest.json')).version;

  mkdirSync(dist);
  const zip = path.join(dist, 'my-start.zip');
  const manifest = path.join(dist, 'manifest.json');
  execFileSync('zip', ['-qr', zip, ...FILES, '-x', '*/.DS_Store'], { cwd: root });
  writeFileSync(manifest, read('manifest.json').replace(/("version": ")[^"]+/, `$1${version}`));
  execFileSync('zip', ['-qj', zip, manifest]);
  rmSync(manifest);
  for (const file of ['install.sh', 'install.ps1']) copyFileSync(path.join(root, 'scripts', file), path.join(dist, file));

  // 变更日志里写了这一版，就拿来当发布说明。没写就不出这个文件，发布时由 GitHub 按提交生成。
  const section = read('CHANGELOG.md').split(/^## /m).slice(1).find((text) => text.startsWith(`[${version}]`));
  const notes = section?.split('\n').slice(1).join('\n').trim();
  if (notes) writeFileSync(path.join(dist, 'notes.md'), `${notes}\n`);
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
