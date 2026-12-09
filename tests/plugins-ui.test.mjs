import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = f => fs.readFileSync(new URL('../assets/plugins/' + f, import.meta.url), 'utf8');

test('plugin pages parse and never hand null or arrays straight to replaceChildren', () => {
  for (const file of ['plugins.js', 'admin-plugins.js', 'chat-cards.js', 'mentions.js']) new vm.Script(read(file), { filename: file });
  for (const file of ['plugins.js', 'admin-plugins.js']) {
    const direct = read(file).split('\n').filter(line => line.includes('.replaceChildren(') && !line.startsWith('const put ='));
    assert.deepEqual(direct, [], file);
  }
});

test('a plugin-level 401 does not sign the person out of Viora', () => {
  assert.match(read('plugins.js'), /res\.status === 401 && !\(data\?\.code \|\| data\?\.error\?\.code\)/);
});
