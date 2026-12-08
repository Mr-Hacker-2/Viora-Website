import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const rd = f => readFile(new URL('../' + f, import.meta.url), 'utf8');
const [js, html, css0, icons, app, md, shared, sidebar] = await Promise.all(['notebooks.js', 'notebooks.html', 'notebooks.css', 'assets/x/ic.js', 'app.html', 'md.js', 'assets/x/viora-pages.css', 'assets/x/sidebar.css'].map(rd));
const css = css0 + shared;

test('every element id used by notebooks.js exists in notebooks.html', () => {
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
  const used = [...js.matchAll(/\$\('#([\w-]+)'\)/g)].map(m => m[1]);
  assert.deepEqual([...new Set(used)].filter(id => !ids.has(id) && !['retry', 'empty-new', 'empty-doc'].includes(id)), []);
});
test('sidebar uses the Lucide book-open icon, linked from chat, with a selected state', () => {
  assert.match(icons, /notebooks: 'M12 7v14/);
  assert.match(app, /href="notebooks\.html" data-ic="notebooks"/);
  assert.match(html, /aria-current="page"/); assert.match(sidebar, /aria-current="page"/);
});
test('library has heading, description, New Notebook, search, recent, empty/loading/error states', () => {
  assert.match(html, /Your research, ideas, and documents — all in one place\./);
  for (const t of ['New Notebook', 'Recently opened', 'Start your first notebook', 'skel', 'Try again', 'Search notebooks and documents']) assert.ok((js + html).includes(t), t);
});
test('cards offer rename, delete, favorite, and deletion needs confirmation', () => {
  for (const a of ['rename', 'pin', 'delete']) assert.match(js, new RegExp(`data-a="${a}"`));
  assert.match(js, /Delete permanently/); assert.doesNotMatch(js, /\bconfirm\(/);
  assert.match(css, /\.cv5/);
});
test('workspace: doc list, search, new document, editor, sources, auto-save', () => {
  for (const id of ['doc-list', 'doc-search', 'new-doc', 'editor-text', 'src-panel', 'save-state', 'book-desc']) assert.ok(html.includes(`id="${id}"`), id);
  assert.match(js, /expectedUpdatedAt/);
});
test('responsive and accessible, no overflow, no secrets, markdown output is escaped', () => {
  assert.match(css, /@media\(max-width:820px\)/); assert.match(css, /overflow-x:hidden/); assert.match(css, /prefers-reduced-motion/);
  assert.doesNotMatch(js, /nvapi|api[_-]?key/i);
  assert.match(md, /export const esc/); assert.match(md, /\^https\?:/);
});
test('rendered Markdown never lets raw HTML or javascript: links through', async () => {
  const { render } = await import('../md.js');
  const out = render('<img src=x onerror=alert(1)> [x](javascript:alert(1)) [S1](https://a.com/p)');
  assert.doesNotMatch(out, /<img/); assert.doesNotMatch(out, /href="javascript/); assert.match(out, /class="cite" href="https:\/\/a\.com\/p"/);
});
