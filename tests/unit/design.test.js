import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { buildDesign } from '../../scripts/design.js';

test('the design draft matches the current page', () => {
  for (const [name, content] of Object.entries(buildDesign())) {
    const file = path.join(import.meta.dirname, '../../design', name);
    assert.ok(readFileSync(file, 'utf8') === content, `design/${name} 过期了，运行 npm run design 重新生成。`);
  }
});
