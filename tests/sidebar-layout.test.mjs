import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// The "Good afternoon" design used a 264px rail, and its account row came after
// the rest of the menu in the page code, so keyboard focus ended where the eye did.
const pages = ['app.html', 'test/app/index.html'];

test('the app look loads through writing.css', async () => {
  const writing = await readFile(new URL('../assets/x/writing.css', import.meta.url), 'utf8');
  const app = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  assert.match(writing, /@import url\("new-look\.css\?v=[^"]+"\);/, 'writing.css imports the new look');
  assert.match(app, /<link rel="stylesheet" href="assets\/x\/writing\.css">/, 'app.html loads writing.css');
  await readFile(new URL('../assets/x/new-look.css', import.meta.url), 'utf8');
});

test('the account menu offers Edit profile and Log out', async () => {
  for (const page of pages) {
    const html = await readFile(new URL('../' + page, import.meta.url), 'utf8');
    const start = html.indexOf('<div id="umenu"');
    assert.ok(start > 0, `${page}: account menu exists`);
    const menu = html.slice(start, start + 1200);
    assert.match(menu, /href="account\.html"[\s\S]*?Edit profile/, `${page}: menu opens the profile page`);
    assert.match(menu, /id="out"[\s\S]*?Log out/, `${page}: menu has a log out action`);
  }
});

for (const page of pages) {
  test(`${page}: 264px rail and the account row last in the page code`, async () => {
    const html = await readFile(new URL('../' + page, import.meta.url), 'utf8');
    const grid = html.match(/grid-template-columns:264px minmax\(0,1fr\)!important/g) || [];
    assert.equal(grid.length, 2, 'both desktop grid rules use 264px');
    assert.doesNotMatch(html, /grid-template-columns:252px minmax\(0,1fr\)!important/);

    const out = html.indexOf('id="side-out"');
    const user = html.indexOf('<div class="sh-user">');
    const menu = html.indexOf('<div id="umenu"');
    assert.ok(out > 0, 'Sign out button exists');
    assert.ok(user > out, 'account row comes after Sign out');
    assert.ok(menu > user, 'account menu follows its row');
  });
}
