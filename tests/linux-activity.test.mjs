import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as LX from '../assets/x/linux-activity.js';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('start then end events merge into one honest call record', () => {
  const m = {};
  LX.applyEvent(m, { id: 'c1', step: 'start', tool: 'exec', label: 'Running command', command: 'python3 x.py' });
  assert.equal(m.linux.length, 1);
  assert.equal(m.linux[0].state, 'running');
  assert.equal(LX.statusOf(m.linux[0], true).tone, 'run');
  assert.equal(LX.statusOf(m.linux[0], false).tone, 'fail', 'a call with no end is never shown as success');
  LX.applyEvent(m, { id: 'c1', step: 'end', tool: 'exec', ok: true, exitCode: 0, durationMs: 412, stdout: 'hi\n', stderr: '', credits: 6 });
  assert.equal(m.linux.length, 1);
  assert.equal(m.linux[0].command, 'python3 x.py');
  assert.deepEqual(LX.statusOf(m.linux[0]), { tone: 'ok', text: 'Exited with code 0' });
});

test('failures are reported as failures', () => {
  const end = (extra) => LX.statusOf({ state: 'done', tool: 'exec', ok: false, ...extra });
  assert.equal(end({ exitCode: 2 }).text, 'Exited with code 2');
  assert.equal(end({ exitCode: 0, ok: true }).tone, 'ok');
  assert.equal(end({ exitCode: 1, ok: true }).tone, 'fail', 'a non-zero exit is a failure even if ok:true slipped through');
  assert.equal(end({ exitCode: null, timedOut: true }).text, 'Timed out');
  assert.match(end({ error: 'out_of_credits', message: 'Out of credits' }).text, /credits/i);
  for (const error of ['suspended', 'unavailable', 'limit', 'failed']) assert.equal(end({ error }).tone, 'fail', error);
  assert.equal(end({ exitCode: null }).text, 'Stopped before finishing');
});

test('events are bounded, unknown values are normalised and junk is ignored', () => {
  assert.equal(LX.normalizeEvent(null), null);
  assert.equal(LX.normalizeEvent({ step: 'start' }), null, 'id is required');
  assert.equal(LX.normalizeEvent({ id: 'a', step: 'nope' }), null);
  const e = LX.normalizeEvent({ id: 'a', step: 'end', tool: 'rm_rf', ok: 1, stdout: 'x'.repeat(5000), stderr: 'y'.repeat(5000), error: 'weird', command: 'c'.repeat(900) });
  assert.equal(e.tool, 'exec');
  assert.equal(e.ok, false, 'only boolean true counts as ok');
  assert.ok(e.stdout.length <= LX.OUT_CHARS && e.stderr.length <= LX.ERR_CHARS && e.command.length <= LX.CMD_CHARS);
  assert.equal(e.truncated, true);
  assert.equal(e.error, 'failed');
  const m = {};
  for (let i = 0; i < 40; i++) LX.applyEvent(m, { id: 'k' + i, step: 'start', tool: 'exec' });
  assert.equal(m.linux.length, LX.MAX_CALLS);
});

test('summary is stored as numbers only and drives the footer', () => {
  const m = { linux: [{ id: 'c1', tool: 'exec', label: 'Running command', state: 'done', ok: true, exitCode: 0 }] };
  LX.applySummary(m, { calls: 1, ok: 1, failed: 0, creditsUsed: 6, creditsRemaining: 994, resetsAt: '2026-12-05T20:10:00.000Z', extra: '<b>x</b>' });
  assert.deepEqual(Object.keys(m.linuxSummary).sort(), ['calls', 'creditsRemaining', 'creditsUsed', 'failed', 'ok', 'resetsAt']);
  const html = LX.activityHtml(m.linux, m.linuxSummary);
  assert.match(html, /994 left in this window/);
});

test('activity block escapes everything the server or the model could influence', () => {
  const evil = '<img src=x onerror=alert(1)>';
  const m = {};
  LX.applyEvent(m, { id: 'c1', step: 'start', tool: 'exec', label: evil, command: evil });
  LX.applyEvent(m, { id: 'c1', step: 'end', tool: 'exec', ok: false, exitCode: 1, stdout: evil, stderr: evil, error: 'failed', message: evil });
  LX.applyEvent(m, { id: 'c2', step: 'start', tool: 'read_file', path: evil });
  const html = LX.activityHtml(m.linux, null, { open: true });
  assert.doesNotMatch(html, /<img/i);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(html, /<details class="lx" data-lx=""/);
  assert.match(html, / open>/);
  assert.equal(LX.activityHtml([], null), '');
  assert.equal(LX.activityHtml(undefined, null), '');
});

test('header tally comes from the calls, not from the model', () => {
  const calls = [{ id: '1', tool: 'exec', state: 'done', ok: true, exitCode: 0 }, { id: '2', tool: 'exec', state: 'done', ok: false, exitCode: 3 }, { id: '3', tool: 'exec', state: 'running' }];
  assert.deepEqual(LX.tally(calls), { total: 3, failed: 1, ok: 1, pending: 1 });
  assert.match(LX.activityHtml(calls, null, { live: true }), /3 actions · 1 failed · running/);
});

test('timeline text for the Think panel', () => {
  const call = { id: 'c1', tool: 'exec', label: 'Running command', command: 'ls -la', state: 'done', ok: true, exitCode: 0, durationMs: 1500 };
  assert.deepEqual(LX.stepText(call), { label: 'Running command', detail: 'ls -la' });
  assert.equal(LX.endDetail(call), 'Exited with code 0 · 1.5 s');
  assert.equal(LX.stepText({ tool: 'read_file', path: 'a/b.txt' }).detail, 'a/b.txt');
});

test('usage chip shows only when the engine is enabled', () => {
  assert.equal(LX.usageView(null).show, false);
  assert.equal(LX.usageView({ enabled: false, limit: 1000, remaining: 1000 }).show, false);
  assert.equal(LX.usageView({ enabled: true }).show, false, 'incomplete data shows nothing');
  const v = LX.usageView({ enabled: true, limit: 1000, used: 120, remaining: 880, windowHours: 5, resetsAt: null });
  assert.equal(v.show, true);
  assert.equal(v.text, '880 Linux credits');
  assert.equal(v.low, false);
  assert.equal(LX.usageView({ enabled: true, limit: 1000, remaining: 90, windowHours: 5 }).low, true);
});

test('app.html wires the events, the block, the chip and has no terminal input', () => {
  const html = read('app.html');
  assert.match(html, /import \* as LX from '\.\/assets\/x\/linux-activity\.js'/);
  assert.match(html, /j\.viora_linux\)/);
  assert.match(html, /j\.viora_linux_summary\)/);
  assert.match(html, /LX\.activityHtml\(m\.linux, m\.linuxSummary/);
  assert.match(html, /id="linux-usage"/);
  assert.match(html, /\/api\/linux\/usage/);
  assert.match(html, /linux-activity\.css/);
  assert.doesNotMatch(html, /xterm|id="terminal"|class="terminal"/i);
});

test('the inline chat module still parses', () => {
  const html = read('app.html');
  const a = html.indexOf('<script type="module">'), b = html.indexOf('</script>', a);
  const body = html.slice(a + '<script type="module">'.length, b);
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  assert.doesNotThrow(() => new AsyncFunction(body.slice(body.indexOf('(() => {'))));
});
