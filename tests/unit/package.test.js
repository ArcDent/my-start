import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildPackage, FILES } from '../../scripts/package.js';

const root = path.join(import.meta.dirname, '../..');

function fixture(t) {
  const dir = mkdtempSync(path.join(tmpdir(), 'my-start-package-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const file of [...FILES, 'package.json', 'CHANGELOG.md', 'scripts/install.sh', 'scripts/install.ps1']) {
    cpSync(path.join(root, file), path.join(dir, file), { recursive: true });
  }
  return dir;
}

test('the zip contains exactly the extension files and directories at its root', (t) => {
  const dir = fixture(t);
  buildPackage(dir);
  const list = execFileSync('unzip', ['-Z1', path.join(dir, 'dist/my-start.zip')], { encoding: 'utf8' });
  assert.deepEqual(new Set(list.trim().split('\n').map((name) => name.split('/')[0])), new Set(FILES));
});

test('packaging rejects mismatched versions', (t) => {
  const dir = fixture(t);
  writeFileSync(path.join(dir, 'package.json'), '{"version":"wrong"}');
  assert.throws(() => buildPackage(dir), /版本号不一致/);
});

test('packaging rejects a tag that does not match the version', (t) => {
  assert.throws(() => buildPackage(fixture(t), 'vwrong'), /tag vwrong 和版本号/);
});

test('packaging requires a changelog entry for this version', (t) => {
  const dir = fixture(t);
  writeFileSync(path.join(dir, 'CHANGELOG.md'), '## [other]\n\n- Other changes.');
  assert.throws(() => buildPackage(dir), /CHANGELOG\.md 里没有/);
});
