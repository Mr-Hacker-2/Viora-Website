import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = p => readFile(new URL('../' + p, import.meta.url), 'utf8');

test('admin has a Credits section wired to the protected credit routes', async () => {
  const html = await read('admin/index.html');
  assert.match(html, /data-view="credits"/);
  assert.match(html, /id="view-credits"/);
  assert.match(html, /admin\/credits-admin\.js/);
  assert.match(html, /admin\/credits-admin\.css/);
  assert.match(html, /if\(name==='credits'\)window\.VioraCreditsAdmin\?\.load\(\)/);
  const js = await read('admin/credits-admin.js');
  for (const route of ['/api/admin/credits/users', '/api/admin/credits/user?', '/api/admin/credits/adjust', '/api/admin/credits/config', '/api/admin/credits/audit']) assert.ok(js.includes(route), route);
  for (const label of ['Grant Credits', 'Remove Credits', 'Set Allowance', 'Reset Credits']) assert.ok(js.includes(label), label);
  assert.match(js, /showModal\(\)/, 'changes go through a confirmation dialog');
  assert.match(js, /Reason \(optional/, 'a reason can be recorded');
  assert.doesNotMatch(js, /localStorage\.setItem/, 'no credit data is written in the browser');
});
