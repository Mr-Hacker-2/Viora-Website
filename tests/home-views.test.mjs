import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const appJs = await readFile(new URL('../assets/app.js', import.meta.url), 'utf8');

test('the home page opens on the app-style welcome look', () => {
  assert.match(html, /<main id="home-main">/);
  assert.match(html, /id="vh-title">What are we working on\?</);
  assert.match(html, /One workspace for thinking, writing, research, files, images, video, and code\./);
  assert.match(html, /class="vh-logo"><img src="assets\/mark\.png"/);
  for (const icon of ['zap', 'globe', 'file']) assert.match(html, new RegExp('data-i="' + icon + '"'), icon);
  assert.match(html, /class="btn btn-primary btn-lg" href="app\.html"/);
  assert.match(html, /Viora can make mistakes\. Check important details and cited sources\./);
});

test('the marketing page sits behind the Viora Extension button and starts hidden', () => {
  const start = html.indexOf('<section id="extension-main"');
  assert.ok(start > 0, 'extension view exists');
  assert.match(html.slice(start, html.indexOf('>', start) + 1), /hidden/);
  const view = html.slice(start, html.indexOf('<footer id="site-footer">'));
  for (const id of ['assistants', 'features', 'how', 'safety', 'faq']) assert.match(view, new RegExp('id="' + id + '"'));
  assert.doesNotMatch(html.slice(0, start), /id="assistants"/, 'the marketing page is not in the home view');
});

test('the switch keeps deep links working and announces the active view', () => {
  assert.match(html, /id="view-home" aria-pressed="true"/);
  assert.match(html, /id="view-extension" aria-pressed="false"/);
  for (const re of [
    /addEventListener\('hashchange', fromHash\)/,
    /id === 'extension' \|\| sections\.has\(id\)/,
    /el\.scrollIntoView\(\{ block: 'start' \}\)/,
    /history\.pushState\(null, '', hash\)/,
    /aria-pressed', String\(!onExt\)/,
    /setAttribute\('aria-current', 'page'\)/
  ]) assert.match(html, re);
});

test('the site header offers Viora Extension next to Open app', () => {
  assert.match(appJs, /<a href="app\.html">Open app<\/a>\s*\r?\n\s*<a href="index\.html#extension">Viora Extension<\/a>/);
});
