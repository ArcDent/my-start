import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildPackage, FILES } from '../../scripts/package.js';

const root = path.join(import.meta.dirname, '../..');

function fixture(t) {
  const dir = mkdtempSync(path.join(tmpdir(), 'my-start-package-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const file of [...FILES, 'CHANGELOG.md', 'scripts/install.sh', 'scripts/install.ps1']) {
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

test('the tag decides the packaged version, and repository files stay untouched', (t) => {
  const dir = fixture(t);
  const before = readFileSync(path.join(dir, 'manifest.json'), 'utf8');
  assert.equal(buildPackage(dir, 'v9.8.7'), '9.8.7');
  const packaged = JSON.parse(execFileSync('unzip', ['-p', path.join(dir, 'dist/my-start.zip'), 'manifest.json'], { encoding: 'utf8' }));
  assert.deepEqual(packaged, { ...JSON.parse(before), version: '9.8.7' });
  assert.equal(readFileSync(path.join(dir, 'manifest.json'), 'utf8'), before);
});

test('packaging rejects a tag Chrome would not accept as a version', (t) => {
  const dir = fixture(t);
  for (const tag of ['1.2.3', 'v1.2.3-beta', 'vwrong', 'v1.2.3.4.5']) assert.throws(() => buildPackage(dir, tag), /不能当版本号/, tag);
});

test('release notes come from the changelog when it covers this version', (t) => {
  const dir = fixture(t);
  writeFileSync(path.join(dir, 'CHANGELOG.md'), '## [1.1.0] - 2027-01-02\n\n- New.\n\n## [1.0.0]\n\n- Old.\n');
  const notes = path.join(dir, 'dist/notes.md');
  buildPackage(dir, 'v1.1.0');
  assert.equal(readFileSync(notes, 'utf8'), '- New.\n');
  buildPackage(dir, 'v1.2.0');
  assert.equal(existsSync(notes), false);
});
