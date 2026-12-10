import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const landing = await readFile(new URL('../assets/x/landing.js', import.meta.url), 'utf8');
const appJs = await readFile(new URL('../assets/app.js', import.meta.url), 'utf8');
const tst = await readFile(new URL('../test/index.html', import.meta.url), 'utf8');

test('the home page opens on the /test landing design', () => {
  assert.match(html, /<main id="home-main">/);
  assert.match(html, /What can I <em>help you<\/em> with today\?/);
  assert.match(html, /Chat with Viora AI to get answers, learn something new, write, brainstorm, research and get everyday things done\./);
  assert.match(html, /<form class="composer" id="composer" novalidate>/);
  assert.match(html, /id="prompt"[^>]*maxlength="8000"/);
  assert.match(html, /id="send" type="submit"/);
  assert.equal((html.match(/data-idea=/g) || []).length, 5);
  assert.match(html, /<a class="brand" href="#home"><img src="assets\/mark\.png"/);
  assert.match(html, /class="sky"/);
  assert.match(html, /<footer class="foot"><a href="privacy\.html">Privacy<\/a><a href="terms\.html">Terms<\/a><\/footer>/);
});

test('the landing styles stay inside the home view', () => {
  assert.match(html, /#home-main\{--bg:#07080f/);
  assert.match(html, /#home-main \.composer\{/);
  assert.match(html, /body\[data-view="home"\] #site-header,body\[data-view="home"\] #site-footer\{display:none!important\}/);
  assert.doesNotMatch(html, /\r?\nbody\{[^}]*background:#07080f/);
});

test('the marketing page sits behind Viora Extension and starts hidden', () => {
  const start = html.indexOf('<section id="extension-main"');
  assert.ok(start > 0, 'extension view exists');
  assert.match(html.slice(start, html.indexOf('>', start) + 1), /hidden/);
  const view = html.slice(start, html.indexOf('<footer id="site-footer">'));
  for (const id of ['assistants', 'features', 'how', 'safety', 'faq']) assert.match(view, new RegExp('id="' + id + '"'));
  assert.match(view, /<a class="back-home" href="#home">/);
  assert.match(html.slice(0, start), /href="#extension">Viora Extension<\/a>/);
});

test('the hash switch keeps deep links and reports the active view', () => {
  for (const re of [
    /addEventListener\('hashchange', fromHash\)/,
    /id === 'extension' \|\| sections\.has\(id\)/,
    /document\.body\.dataset\.view = onExt \? 'extension' : 'home'/,
    /el\.scrollIntoView\(\{ block: 'start' \}\)/
  ]) assert.match(html, re);
  assert.doesNotMatch(html, /id="view-home"/, 'the old Home switch is gone');
});

test('the composer uses the shared landing script and the prompt handoff', () => {
  assert.match(html, /<script type="module" src="assets\/x\/landing\.js"><\/script>/);
  assert.match(tst, /src="\/assets\/x\/landing\.js"/);
  assert.match(landing, /savePrompt/);
  assert.match(landing, /\/signup\.html/);
  assert.match(landing, /\/app\.html/);
  assert.doesNotMatch(landing, /fetch\(|\/api\//);
});

test('the site header offers Viora Extension next to Open app', () => {
  assert.match(appJs, /<a href="app\.html">Open app<\/a>\s*\r?\n\s*<a href="index\.html#extension">Viora Extension<\/a>/);
});
