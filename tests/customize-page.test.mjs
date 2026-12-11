import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('Customize Character is inside the sidebar More group, not a main navigation item', async () => {
  const app = await read('app.html');
  const nav = app.slice(app.indexOf('<nav class="sh-nav">'), app.indexOf('</nav>', app.indexOf('<nav class="sh-nav">')));
  const sub = nav.slice(nav.indexOf('id="nav-more-list"'));
  assert.match(sub, /href="customize\.html"[^>]*>[\s\S]*?Customize Character/, 'the More list opens the shop');
  const before = nav.slice(0, nav.indexOf('id="nav-more-list"'));
  assert.doesNotMatch(before, /customize\.html/, 'the shop is not a main navigation item');
  assert.match(app, /assets\/character-icon\.svg/, 'the More item uses the character icon');
  assert.match(app, /id="nav-more-list"[^>]*hidden/, 'the group still starts closed');
});

test('the shop page has browsing, filtering, preview, points and purchase controls', async () => {
  const page = await read('customize.html');
  for (const id of ['cz-points', 'cz-search', 'cz-chips', 'cz-shop', 'cz-stage', 'cz-slots', 'cz-preview-action', 'cz-dialog', 'cz-dlg-buy', 'cz-owned-count']) {
    assert.match(page, new RegExp(`id="${id}"`), id + ' exists');
  }
  for (const tab of ['characters', 'accessories', 'themes', 'collection']) assert.match(page, new RegExp(`data-tab="${tab}"`), tab + ' tab exists');
  assert.match(page, /href="rewards\.html"/, 'the page links to the points source');
  assert.match(page, /assets\/x\/character\.js/, 'the renderer loads');
  assert.match(page, /assets\/x\/theme-boot\.js/, 'the saved theme applies before paint');
  assert.match(page, /assets\/x\/customize\.css/, 'shop styles load');
});

test('the shop sends item ids only, never a price or a balance', async () => {
  const js = await read('customize.js');
  assert.match(js, /\/api\/customize\/buy/, 'buy uses the server route');
  assert.match(js, /\/api\/customize\/equip/, 'equip uses the server route');
  assert.doesNotMatch(js, /\b(price|points|balance)\s*:/, 'request bodies never include a price, points or balance');
  assert.doesNotMatch(js, /localStorage\.setItem\([^)]*points/i, 'the browser does not store a made-up balance');
  assert.match(js, /itemId: item\.id/, 'buy sends the item id');
});

test('the character and theme appear in the app, home page and profile', async () => {
  const app = await read('app.html');
  const home = await read('index.html');
  const account = await read('account.html');
  assert.match(app, /data-vchar="chip"/, 'the app header shows the character');
  assert.match(app, /assets\/x\/character\.js/, 'the app loads the character script');
  assert.doesNotMatch(home, /data-vchar="home"/, 'the home page no longer shows a character');
  assert.match(home, /assets\/x\/character\.js/, 'the home page loads the character script');
  assert.match(account, /data-vchar="profile"/, 'the profile shows the character');
  assert.match(account, /href="customize\.html"/, 'the profile links to customization');
  for (const html of [app, home, account]) {
    assert.match(html, /assets\/x\/themes\.css/, 'theme styles load');
    assert.match(html, /assets\/x\/theme-boot\.js/, 'theme boot loads');
  }
});

test('the shared renderer and theme engine expose real behaviour, not placeholders', async () => {
  const js = await read('assets/x/character.js');
  assert.match(js, /function render\(/, 'characters are drawn');
  assert.match(js, /function applyTheme\(/, 'themes are applied');
  assert.match(js, /data-vtheme/, 'the theme marks the document');
  assert.match(js, /MutationObserver/, 'new chat messages get the character');
  assert.match(js, /\/api\/customize/, 'the saved collection is loaded from the server');
  assert.match(js, /cacheFromState/, 'server state is cached for the next page');
  assert.doesNotMatch(js, /demo|fake|placeholder/i, 'no demo purchases');
});

test('the shop uses real 3D mascots with a live, animated stage', async () => {
  const page = await read('customize.html');
  assert.match(page, /assets\/x\/mascot3d\.js/, 'the 3D renderer loads');
  assert.match(page, /id="cz-stage-tools"/, 'the stage has animation controls');
  for (const anim of ['idle', 'walk', 'jump', 'dance', 'celebrate']) assert.match(page, new RegExp(`data-anim="${anim}"`), anim + ' animation exists');
  for (const mood of ['happy', 'sad', 'surprised']) assert.match(page, new RegExp(`data-mood="${mood}"`), mood + ' mood exists');
  const js = await read('assets/x/mascot3d.js');
  assert.match(js, /from '\.\.\/vendor\/three\.module\.js'/, 'Three.js is vendored, not fetched at runtime');
  assert.match(js, /RoundedBoxGeometry/, 'rounded 3D geometry is used');
  assert.match(js, /export function createViewer/, 'the live viewer is exported');
  assert.match(js, /export function portrait/, '3D portraits are exported');
  assert.match(js, /castShadow/, 'the mascots cast real shadows');
  assert.match(js, /setExpression/, 'faces can change expression');
  assert.match(js, /prefers-reduced-motion/, 'motion respects the user setting');
  const custom = await read('customize.js');
  assert.match(custom, /createViewer/, 'the shop mounts the live viewer');
  assert.match(custom, /\.portrait\(/, 'cards use 3D renders');
  assert.match(custom, /data-anim/, 'the shop wires the animation controls');
});

test('a purchase dialog shows the real balance and a preview before buying', async () => {
  const js = await read('customize.js');
  assert.match(js, /state\.view\.points < item\.price/, 'the price is checked against the live balance');
  assert.match(js, /showModal\(\)/, 'the preview dialog opens');
  assert.match(js, /themeShot\(item, true\)/, 'themes show a large preview');
  assert.match(js, /Unlock for/, 'the dialog states the price');
  assert.match(js, /You already own this item/, 'a double purchase is handled');
});
