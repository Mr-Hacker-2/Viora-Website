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
