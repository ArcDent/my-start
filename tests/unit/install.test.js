import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const scripts = path.join(import.meta.dirname, '../../scripts');
const pwsh = ['/usr/local/bin', ...process.env.PATH.split(path.delimiter)].map((dir) => path.join(dir, 'pwsh')).find(existsSync);
// macOS 自带的 sh 是很老的 bash，和 Linux 上的 dash 脾气不同，有哪个就测哪个。
const shells = ['/bin/sh', '/bin/dash'].filter(existsSync);
const name = 'My Start · 我的导航页';
const url = 'https://github.com/ArcDent/my-start/releases/latest/download/my-start.zip';

for (const [script, shell] of [...shells.map((shell) => ['install.sh', shell]), ['install.ps1', pwsh]]) {
  const posix = script === 'install.sh';
  describe(`${script} ${shell}`, { skip: !shell }, () => {
    // extra 是原来的文件夹里另有的东西；brokenMoves 是移动时会失败的那几个文件夹，只对 sh 有效。
    function install(t, oldName, files = ['manifest.json', 'index.html', 'src'], { extra = [], brokenMoves = [] } = {}) {
      // 用户目录名里有方括号，PowerShell 会当成通配符。
      const home = mkdtempSync(path.join(tmpdir(), 'my-start-[install]-'));
      t.after(() => rmSync(home, { recursive: true, force: true }));
      const target = path.join(home, 'my-start-extension');
      const manifest = path.join(target, 'manifest.json');
      if (oldName) {
        mkdirSync(target);
        writeFileSync(manifest, JSON.stringify({ name: oldName, version: '1.0.0' }));
        writeFileSync(path.join(target, 'old.txt'), 'keep');
        for (const folder of extra) mkdirSync(path.join(target, folder));
      }
      if (files.length) {
        writeFileSync(path.join(home, 'manifest.json'), JSON.stringify({ name, version: '2.0.0' }));
        writeFileSync(path.join(home, 'index.html'), '');
        mkdirSync(path.join(home, 'src'));
        writeFileSync(path.join(home, 'src/main.js'), '');
        execFileSync('zip', ['-qr', 'my-start.zip', ...files], { cwd: home });
      }
      // 假的下载命令：网址对得上，才把上面那个包放到要的位置。
      writeFileSync(path.join(home, 'curl'), `#!/bin/sh
[ "$1 $2 $3" = '-fsSL ${url} -o' ] || exit 22
cp "$HOME/my-start.zip" "$4"
`, { mode: 0o755 });
      if (brokenMoves.length) writeFileSync(path.join(home, 'mv'), `#!/bin/sh\ncase "$1" in ${brokenMoves.map((folder) => `*/${folder}`).join('|')}) exit 1 ;; esac\nexec /bin/mv "$@"\n`, { mode: 0o755 });
      const fakeDownload = `function Invoke-WebRequest($Uri, $OutFile, [switch]$UseBasicParsing) { if ($Uri -ne '${url}') { throw '404' }; Copy-Item -LiteralPath (Join-Path $HOME 'my-start.zip') -Destination $OutFile }`;
      const env = { LANG: 'en_US.UTF-8', HOME: home, TMPDIR: home, PATH: home + path.delimiter + process.env.PATH, POWERSHELL_TELEMETRY_OPTOUT: '1' };
      const file = path.join(scripts, script);
      const args = posix ? [] : ['-NoProfile', '-NonInteractive', '-Command', `${fakeDownload}; & '${file}'; exit $LASTEXITCODE`];
      const input = posix ? readFileSync(file) : undefined;
      const result = spawnSync(shell, args, { env, input, cwd: home, encoding: 'utf8' });
      assert.equal(result.error, undefined);
      const left = readdirSync(home).filter((file) => file.startsWith('.my-start.')).map((file) => path.join(home, file));
      // 只有旧版没能放回去时，才留着临时文件夹。
      assert.equal(left.length, brokenMoves.includes('old') ? 1 : 0);
      return { ...result, target, left, installed: existsSync(manifest) && JSON.parse(readFileSync(manifest, 'utf8')) };
    }

    test('first install prints the fixed path and Chrome instructions', (t) => {
      const { status, stdout, stderr, target, installed } = install(t);
      assert.equal(status, 0, stderr);
      assert.equal(installed.version, '2.0.0');
      assert.ok(stdout.includes(`已安装 My Start 2.0.0：${target}`));
      assert.match(stdout, /chrome:\/\/extensions/);
    });

    test('updating removes files absent from the new release', (t) => {
      const { status, stdout, stderr, target, installed } = install(t, name);
      assert.equal(status, 0, stderr);
      assert.equal(installed.version, '2.0.0');
      assert.deepEqual(readdirSync(target).sort(), ['index.html', 'manifest.json', 'src']);
      assert.match(stdout, /已从 1\.0\.0 更新到 2\.0\.0/);
    });

    test('a failed download leaves the old installation intact', (t) => {
      const { status, stderr, target, installed } = install(t, name, []);
      assert.notEqual(status, 0);
      assert.match(stderr, /下载失败，原来的版本没有动。/);
      assert.deepEqual(installed, { name, version: '1.0.0' });
      assert.equal(readFileSync(path.join(target, 'old.txt'), 'utf8'), 'keep');
    });

    test('an incomplete package leaves the old installation intact', (t) => {
      const { status, stderr, installed } = install(t, name, ['manifest.json', 'src']);
      assert.notEqual(status, 0);
      assert.match(stderr, /下载的包不完整，原来的版本没有动。/);
      assert.deepEqual(installed, { name, version: '1.0.0' });
    });

    test('an unrelated directory is left untouched', (t) => {
      const { status, stderr, target, installed } = install(t, 'My Starter Kit');
      assert.notEqual(status, 0);
      assert.ok(stderr.includes(`${target} 里不是导航页插件，没有动它。`));
      assert.deepEqual(installed, { name: 'My Starter Kit', version: '1.0.0' });
      assert.equal(readFileSync(path.join(target, 'old.txt'), 'utf8'), 'keep');
    });

    test('a source checkout with the same folder name is left untouched', (t) => {
      for (const extra of [['.git'], ['package.json']]) {
        const { status, stderr, target, installed } = install(t, name, undefined, { extra });
        assert.notEqual(status, 0);
        assert.ok(stderr.includes(`${target} 里是导航页的源码，没有动它。`), stderr);
        assert.deepEqual(installed, { name, version: '1.0.0' });
      }
    });

    test('a failed replacement says whether the old version is back, and where it is when it is not', { skip: !posix }, (t) => {
      const restored = install(t, name, undefined, { brokenMoves: ['new'] });
      assert.notEqual(restored.status, 0);
      assert.match(restored.stderr, /替换文件失败。\n已恢复原来的版本。/);
      assert.equal(readFileSync(path.join(restored.target, 'old.txt'), 'utf8'), 'keep');

      const lost = install(t, name, undefined, { brokenMoves: ['new', 'old'] });
      assert.notEqual(lost.status, 0);
      const kept = path.join(lost.left[0], 'old');
      assert.ok(lost.stderr.includes(`原来的版本没能放回去，它在 ${kept}，改名成 ${lost.target} 就能恢复。`), lost.stderr);
      assert.doesNotMatch(lost.stderr, /已恢复/);
      assert.equal(readFileSync(path.join(kept, 'old.txt'), 'utf8'), 'keep');
    });
  });
}
