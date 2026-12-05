import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../admin/index.html', import.meta.url), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/g).map(s => s.replace(/<\/?script>/g, '')).sort((a, b) => b.length - a.length)[0];

test('admin script parses', () => {
  assert.doesNotThrow(() => new Function(script));
});

test('state variables the admin script assigns are declared', () => {
  for (const name of ['currentView', 'userPage', 'userQuery', 'userFilter', 'userTotal', 'requestData', 'lastRefreshAt', 'usersCache', 'activityEvents']) {
    assert.match(script, new RegExp(`\\b(let|var)\\b[^;]*\\b${name}\\b`), `${name} must be declared (strict mode throws on undeclared assignment)`);
  }
});

test('every $("#id") the script wires up exists in the page', () => {
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
  const wired = new Set();
  for (const m of script.matchAll(/\$\(\s*['"]#([A-Za-z][\w-]*)['"]\s*\)\s*\.\s*(?:addEventListener|onclick|oninput|onchange)/g)) wired.add(m[1]);
  assert.ok(wired.size > 10, 'expected to find the click wiring');
  const missing = [...wired].filter(id => !ids.has(id));
  assert.deepEqual(missing, [], 'wired but missing from the HTML: ' + missing.join(', '));
});

test('every nav button targets a real view', () => {
  const views = new Set([...html.matchAll(/id="view-([\w-]+)"/g)].map(m => m[1]));
  const targets = [...html.matchAll(/data-(?:view|goto)="([\w-]+)"/g)].map(m => m[1]);
  assert.ok(targets.length > 5);
  for (const t of targets) assert.ok(views.has(t), `no #view-${t}`);
});

test('admin gate hides password sign-in for denied or unavailable access', () => {
  assert.match(script, /admin-login-form'\)\.style\.display=signin\?'grid':'none'/);
});

test('admin navigation restores deep-linked views from the URL hash', () => {
  assert.match(script, /location\.hash\.slice\(1\)/);
  assert.match(script, /history\.replaceState\(null,'','#'\+name\)/);
});

test('admin theme includes an elevated control-center finish', () => {
  const css = readFileSync(new URL('../admin/viora-theme.css', import.meta.url), 'utf8');
  assert.match(css, /Elevated control-center finish/);
  assert.match(css, /\.storage-modal-panel/);
  assert.match(css, /\.gate-card/);
  assert.match(css, /\.nav button\[aria-current=true\]/);
});

test('admin uses the home-page theme: shared accent tokens, theme sheet, logo and toggle', () => {
  assert.match(html, /href="\.\.\/assets\/x\/accent\.css"/);
  assert.match(html, /href="\/admin\/viora-theme\.css"/);
  assert.match(html, /src="\.\.\/assets\/mark\.png"/);
  assert.match(html, /id="theme-toggle"/);
  assert.match(html, /src="\/admin\/theme-toggle\.js"/);
  assert.match(html, /<html lang="en" data-theme="light">/);
  const css = readFileSync(new URL('../admin/viora-theme.css', import.meta.url), 'utf8');
  assert.match(css, /:root\[data-theme="dark"\]/);
  assert.match(css, /var\(--grad\)/);
  const js = readFileSync(new URL('../admin/theme-toggle.js', import.meta.url), 'utf8');
  assert.match(js, /viora_theme/);
});

test('page title is built from the nav label without its icon glyph', () => {
  assert.match(script, /classList\.contains\('ico'\)/);
});

test('overview health action uses the health view loader only once', () => {
  assert.match(script, /#run-health-from-overview'\)\.addEventListener\('click',\(\)=>showView\('health'\)\)/);
});

test('admin files load from /admin as well as /admin/', () => {
  const refs = [...html.matchAll(/<(?:link|script)\b[^>]*?(?:href|src)="([^"]+)"/g)].map(m => m[1]);
  for (const ref of refs) assert.match(ref, /^(\/|\.\.\/|https?:|data:)/, ref + ' would break at /admin without a final slash');
});
