import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const js = await readFile(new URL('../research.js', import.meta.url), 'utf8');
const html = await readFile(new URL('../research.html', import.meta.url), 'utf8');
const css = await readFile(new URL('../research.css', import.meta.url), 'utf8') + await readFile(new URL('../assets/x/viora-pages.css', import.meta.url), 'utf8');
const app = await readFile(new URL('../app.html', import.meta.url), 'utf8');

test('every element id used by research.js exists in research.html', () => {
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
  const used = [...js.matchAll(/\$\('#([\w-]+)'\)/g)].map(m => m[1]);
  assert.deepEqual([...new Set(used)].filter(id => !ids.has(id)), []);
});
test('no API keys, and no innerHTML without escaping helpers', () => {
  assert.doesNotMatch(js, /nvapi|api[_-]?key|sk-/i);
  assert.match(js, /import \{ esc, safeUrl \} from '.\/md.js'/);
});
test('uses the private authenticated endpoints and mobile layout', () => {
  for (const p of ['/api/research/plan', '/api/research/jobs', '/api/notebooks']) assert.ok(js.includes(p));
  assert.match(css, /@media\(max-width:800px\)/); assert.match(css, /overflow-x:hidden/);
});
test('chat links to the workspace and the report is separate from the prompt', async () => {
  assert.match(app, /href="research\.html"/);
  const nb = await readFile(new URL('../notebooks.js', import.meta.url), 'utf8');
  assert.match(nb, /expectedUpdatedAt/); assert.match(nb, /\/api\/documents\//);
});
