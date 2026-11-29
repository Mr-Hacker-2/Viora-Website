import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('../admin/index.html', import.meta.url), 'utf8');
const labs = readFileSync(new URL('../admin/labs-admin.js', import.meta.url), 'utf8');

test('admin: expired sessions return to the sign-in gate instead of failing silently', () => {
  assert.match(html, /function endSession/);
  assert.match(html, /response\.status===401&&path!=='\/api\/admin\/login'\)endSession/);
});
test('admin: login has a show-password toggle and a network error message', () => {
  assert.match(html, /id="admin-pw-toggle"/);
  assert.match(html, /Could not reach the Viora server/);
});
test('admin: the open view is kept in the URL hash so a refresh stays put', () => {
  assert.match(html, /history\.replaceState\(null,'','#'\+name\)/);
  assert.match(html, /location\.hash\.slice\(1\)/);
});
test('labs editor: validates before saving, backs up drafts locally, shows a word count', () => {
  assert.match(labs, /function checkArticle/);
  assert.match(labs, /Add at least one content block/);
  assert.match(labs, /viora_labs_article_draft/);
  assert.match(labs, /min read/);
  assert.match(html, /id="labs-article-stats"/);
});
test('labs editor: the local draft never stores images or secrets', () => {
  assert.match(labs, /filter\(b => b\.type !== 'image'\)/);
  assert.doesNotMatch(labs, /localStorage\.setItem\([^)]*token/i);
});
