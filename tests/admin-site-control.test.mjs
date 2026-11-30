import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const html = read('admin/index.html'), js = read('admin/site-control.js');
const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));

test('every element the Features and Feedback script wires exists in the admin page', () => {
  const wired = new Set([...js.matchAll(/\$\('#([\w-]+)'\)/g)].map(m => m[1]));
  const dynamic = new Set(['sc-status', 'sc-error', 'fb-status', 'fb-error']); // built from a prefix
  const missing = [...wired].filter(id => !ids.has(id) && !dynamic.has(id));
  // ids created at render time inside the Feedback detail pane
  const rendered = new Set(['fb-status-select', 'fb-note']);
  assert.deepEqual(missing.filter(id => !rendered.has(id)), []);
  for (const id of ['sc-status', 'sc-error', 'fb-status', 'fb-error']) assert.ok(ids.has(id), id);
});

test('the old "unavailable" placeholders are gone and the real controls exist', () => {
  assert.doesNotMatch(html, /No announcement banner service is configured/);
  assert.doesNotMatch(html, /No feedback endpoint or submissions database exists/);
  for (const id of ['sc-add', 'sc-form', 'sc-maint-on', 'sc-maint-save', 'fb-list', 'fb-detail', 'fb-tabs']) assert.ok(ids.has(id), id);
});

test('admin script only talks to the new admin endpoints and escapes user text', () => {
  const paths = new Set([...js.matchAll(/'(\/api\/admin\/[\w/]+)'/g)].map(m => m[1]));
  assert.deepEqual([...paths].sort(), ['/api/admin/feedback', '/api/admin/feedback/delete', '/api/admin/feedback/update', '/api/admin/site']);
  assert.match(js, /esc\(f\.message\)/);
  assert.match(js, /esc\(a\.message\)/);
});

function loadNotices() {
  const sandbox = { module: { exports: {} }, localStorage: { getItem: () => '[]', setItem() {} } };
  vm.runInNewContext(read('assets/x/site-notices.js'), sandbox);
  return sandbox.module.exports;
}

test('public notices: maintenance first, dismissed and unsafe links handled', () => {
  const { plan } = loadNotices();
  const out = plan({ maintenance: { on: true, message: 'Back soon' }, announcements: [
    { id: 'a', message: 'Hello', kind: 'success', linkUrl: 'javascript:alert(1)', dismissible: true },
    { id: 'b', message: 'Seen already', dismissible: true },
    { id: 'c', message: 'Cannot hide', dismissible: false } ] }, ['b', 'c']);
  assert.deepEqual([...out.map(x => x.id)], ['maintenance', 'a', 'c']);
  assert.equal(out[0].dismissible, false);
  assert.equal(out[1].linkUrl, '', 'javascript: links are dropped');
  assert.equal(plan({ maintenance: { on: false, message: 'x' }, announcements: [] }, []).length, 0);
  assert.equal(plan(null, []).length, 0);
});

test('notices banner is loaded on the public pages and the help page has the feedback form', () => {
  for (const f of ['index.html', 'app.html', 'help.html', 'planner.html', 'labs-article.html']) assert.match(read(f), /assets\/x\/site-notices\.js/, f);
  const help = read('help.html');
  assert.match(help, /id="feedback-form"/);
  assert.match(help, /name="website"/, 'honeypot field');
  assert.match(help, /do not store your email, IP address or account/);
  const form = read('assets/x/feedback-form.js');
  assert.doesNotMatch(form, /email|localStorage|token/i, 'the form sends no identity');
});
