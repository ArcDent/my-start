/* 仓库是公开的：要提交的文件里不能有真实的内网地址、本机路径和登录凭据。
   示例地址只用下面这几个。自己的主机名之类写在本机的 .local/private-words.txt，一行一个，不进仓库，有这个文件时一起查。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.join(import.meta.dirname, '../..');
const EXAMPLES = ['10.0.0.5', '172.16.0.1', '172.31.255.254', '192.168.1.1', '100.64.0.1', '100.127.255.254'];
const PRIVATE_ADDRESS = /(?<![\d.])(?:10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2}|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])(?:\.\d{1,3}){2})(?![\d.]*\d)/g;
const TRACES = /\/(?:Users|home)\/[a-z][\w-]*|gh[pousr]_\w{20,}|github_pat_\w{20,}|sk-[\w-]{20,}|BEGIN [A-Z ]*PRIVATE KEY/g;

const words = path.join(root, '.local/private-words.txt');
const own = existsSync(words) ? readFileSync(words, 'utf8').split('\n').filter(Boolean) : [];

function findPrivate(text) {
  const lower = text.toLowerCase();
  return [
    ...(text.match(PRIVATE_ADDRESS) ?? []).filter((address) => !EXAMPLES.includes(address)),
    ...(text.match(TRACES) ?? []),
    ...own.filter((word) => lower.includes(word.toLowerCase())),
  ];
}

test('files to be published contain no private addresses, local paths or credentials', () => {
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { cwd: root, encoding: 'utf8' }).split('\0').filter((file) => file && existsSync(path.join(root, file)));
  assert.ok(files.includes('manifest.json'));
  const found = files.map((file) => [file, findPrivate(readFileSync(path.join(root, file), 'latin1'))]).filter(([, matches]) => matches.length);
  assert.deepEqual(found, []);
});

test('the check recognizes private values and lets the examples through', () => {
  const address = ['100', '99', '1', '2'].join('.');
  const home = ['', 'Users', 'someone', 'project'].join('/');
  assert.deepEqual(findPrivate(`http://${address}:8768 ${home} http://192.168.1.1/`), [address, home.slice(0, home.lastIndexOf('/'))]);
});
