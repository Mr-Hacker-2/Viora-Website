import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const html = read('admin/index.html'), js = read('admin/linux-admin.js');
const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));

function lib() {
  const sandbox = { module: { exports: {} } };
  vm.runInNewContext(js, sandbox);
  return sandbox.module.exports;
}
const L = lib();

test('every element the Linux script wires exists in the admin page', () => {
  const wired = new Set([...js.matchAll(/\$\('#([\w-]+)'\)/g)].map(m => m[1]));
  assert.deepEqual([...wired].filter(id => !ids.has(id)), []);
});

test('nav item, view, stylesheet and script are present', () => {
  assert.match(html, /data-view="linux"/);
  assert.match(html, /id="view-linux"/);
  assert.match(html, /\/admin\/linux-admin\.css/);
  assert.match(html, /\/admin\/linux-admin\.js/);
  for (const id of ['lx-suspend', 'lx-resume', 'lx-restart', 'lx-reset-form', 'lx-reset-email', 'lx-reset-confirm', 'lx-history', 'lx-filter', 'lx-empty', 'lx-main']) assert.ok(ids.has(id), id);
});

test('admin script only talks to the Linux admin endpoints', () => {
  const paths = new Set([...js.matchAll(/'(\/api\/admin\/linux\/[\w/]+)/g)].map(m => m[1]));
  assert.deepEqual([...paths].sort(), ['/api/admin/linux/history', '/api/admin/linux/resume', '/api/admin/linux/restart', '/api/admin/linux/status', '/api/admin/linux/suspend', '/api/admin/linux/workspace/reset'].sort());
});

test('suspend, restart and reset are confirmed before anything is sent', () => {
  assert.match(js, /confirm\('Suspend the Linux Engine\?/);
  assert.match(js, /confirm\('Restart the Linux Engine\?/);
  assert.match(js, /confirm\('Permanently delete every file/);
  assert.match(js, /resetOk\(a, b\)/);
});

const status = (over = {}) => ({ configured: true, enabled: true, reachable: true, suspended: false, suspendedReason: null, error: null,
  engine: { version: '1.0.0', uptimeSec: 7200, host: { arch: 'arm64', cpus: 2, memTotalMb: 12000, memFreeMb: 9000, diskTotalGb: 47, diskFreeGb: 40, load1: 0.1 }, sandbox: { backend: 'bwrap', network: 'proxy', memoryLimit: 'watchdog+cgroup' },
    limits: { timeoutSec: 30, maxTimeoutSec: 300, memoryMb: 1024, cpuSeconds: 120, outputKb: 256, diskQuotaMb: 2048, maxConcurrent: 2 }, running: [], counts: { total: 120, errors: 5, timeouts: 2, last24h: 40 }, workspaces: 7 },
  credits: { perWindow: 1000, windowHours: 5 }, ...over });

test('page state is honest about not configured, unreachable, suspended and online', () => {
  assert.equal(L.stateOf(null).key, 'unconfigured');
  assert.equal(L.stateOf({ configured: false }).key, 'unconfigured');
  assert.equal(L.stateOf({ configured: true, reachable: false }).key, 'unreachable');
  assert.equal(L.stateOf(status({ suspended: true })).key, 'suspended');
  assert.equal(L.stateOf(status()).key, 'online');
});

test('status cards show real numbers and flag an unsandboxed backend', () => {
  const cards = L.cardsModel(status());
  const by = Object.fromEntries(cards.map(c => [c.label, c]));
  assert.equal(by.Status.value, 'Online');
  assert.equal(by.Uptime.value, '2.0 h');
  assert.equal(by.CPU.value, '2 cores');
  assert.equal(by.Memory.value, '25% used');
  assert.equal(by.Disk.value, '15% used');
  assert.equal(by.Sandbox.value, 'bwrap');
  assert.equal(by.Sandbox.tone, undefined);
  assert.match(by.Commands.note, /5 errors · 2 timeouts · 40 in 24 h/);
  assert.equal(L.cardsModel(status({ engine: { ...status().engine, sandbox: { backend: 'unsandboxed-dev' } } })).find(c => c.label === 'Sandbox').tone, 'warn');
  const down = L.cardsModel({ configured: true, reachable: false, error: 'connect ECONNREFUSED' });
  assert.equal(down[0].value, 'Unreachable');
  assert.match(down[0].note, /ECONNREFUSED/);
  assert.equal(down.find(c => c.label === 'Uptime').value, '—');
  assert.match(L.cardsModel(status({ suspended: true, suspendedReason: 'abuse check' }))[0].note, /abuse check/);
});

test('history rows tell the truth about each result and escape text', () => {
  assert.equal(L.resultOf({ exitCode: 0 }).text, 'exit 0');
  assert.equal(L.resultOf({ exitCode: 0 }).tone, 'good');
  assert.equal(L.resultOf({ exitCode: 2 }).tone, 'bad');
  assert.equal(L.resultOf({ exitCode: null, timedOut: true }).text, 'timed out');
  assert.equal(L.resultOf({ signal: 'SIGKILL' }).text, 'killed (SIGKILL)');
  assert.equal(L.resultOf({ error: 'suspended' }).text, 'suspended');
  const out = L.historyHtml([{ at: '2026-12-05T10:00:00Z', userHash: 'abcdef1234567890', tool: 'exec', command: '<script>alert(1)</script>', exitCode: 1, durationMs: 1200, cpuMs: 300, maxRssKb: 20480, outputBytes: 2048, credits: 6 }]);
  assert.doesNotMatch(out, /<script>/);
  assert.match(out, /&lt;script&gt;/);
  assert.match(out, /abcdef12/);
  assert.doesNotMatch(out, /abcdef1234567890/, 'only the 8-character prefix is shown');
  assert.match(out, /20 MB/);
  assert.match(out, /Output">2 KB/);
  assert.doesNotMatch(out, /colspan/);
  assert.match(L.historyHtml([]), /No commands have run yet/);
});

test('running list and limits render, and the reset needs the same email twice', () => {
  assert.match(L.runningHtml([]), /Nothing is running/);
  assert.match(L.runningHtml([{ userHash: 'ab12cd34ef', command: '<b>x</b>' }]), /&lt;b&gt;x&lt;\/b&gt;/);
  assert.equal(L.limitsRows(status().engine.limits).find(r => r[0] === 'Memory')[1], '1024 MB');
  assert.equal(L.resetOk('A@b.com', ' a@B.com '), true);
  assert.equal(L.resetOk('a@b.com', 'c@b.com'), false);
  assert.equal(L.resetOk('', ''), false);
  assert.equal(L.resetOk('nope', 'nope'), false);
});

test('polling runs only while the view is open', () => {
  assert.match(js, /view\.classList\.contains\('active'\) && !document\.hidden/);
  assert.match(js, /else if \(!open\) stop\(\)/);
});
