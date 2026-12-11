import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ringState, ringFraction, formatCountdown, compact, describeEntry, mergeHeader } from '../assets/x/credits.js';

test('the ring has distinct plentiful, low, exhausted and unlimited states', () => {
  assert.equal(ringState({ remaining: 40, total: 50 }), 'ok');
  assert.equal(ringState({ remaining: 10, total: 50 }), 'low');
  assert.equal(ringState({ remaining: 0, total: 50 }), 'empty');
  assert.equal(ringState({ unlimited: true }), 'unlimited');
  assert.equal(ringState(null), 'unlimited');
});

test('the lit share of the ring follows remaining / total and stays within 0..1', () => {
  assert.equal(ringFraction({ remaining: 25, total: 50 }), 0.5);
  assert.equal(ringFraction({ remaining: 0, total: 50 }), 0);
  assert.equal(ringFraction({ remaining: 80, total: 50 }), 1);
  assert.equal(ringFraction({ remaining: 0, total: 0 }), 0);
});

test('the countdown shows exactly how long remains', () => {
  assert.equal(formatCountdown(5 * 3600e3), '5h 00m 00s');
  assert.equal(formatCountdown(4 * 3600e3 + 12 * 60e3 + 5e3 + 999), '4h 12m 05s');
  assert.equal(formatCountdown(65e3), '1m 05s');
  assert.equal(formatCountdown(9e3), '09s');
  assert.equal(formatCountdown(-1), '0s');
  assert.equal(formatCountdown(NaN), '0s');
});

test('numbers are compact in the small ring', () => {
  assert.equal(compact(50), '50'); assert.equal(compact(12500), '12.5k'); assert.equal(compact(250000), '250k'); assert.equal(compact(undefined), '—');
});

test('ledger entries are described for people, never showing admin identities', () => {
  assert.deepEqual(describeEntry({ type: 'spend', feature: 'search', amount: -2 }), { title: 'Pro Search', detail: 'Used', amount: -2, tone: 'spend' });
  assert.equal(describeEntry({ type: 'refund', feature: 'flash', amount: 1, note: 'Request failed, credits returned.' }).tone, 'refund');
  assert.equal(describeEntry({ type: 'grant', amount: 10, note: 'Thanks!' }).detail, 'Thanks!');
  assert.equal(describeEntry({ type: 'window_reset', amount: 7 }).title, 'Allowance refilled');
});

test('the response header updates the balance at once without losing the rest of the status', () => {
  const prev = { remaining: 10, total: 50, used: 40, resetAt: 'x', recent: [1], allowance: 50 };
  const next = mergeHeader(prev, { remaining: 8, total: 50, used: 42, resetAt: 'x', cost: 2 });
  assert.equal(next.remaining, 8); assert.equal(next.used, 42); assert.deepEqual(next.recent, [1]); assert.equal(next.allowance, 50);
  assert.equal(mergeHeader(prev, { nope: 1 }), prev, 'a malformed header is ignored');
});

test('the module never treats localStorage as a credit store', async () => {
  const src = await readFile(new URL('../assets/x/credits.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /localStorage|sessionStorage/);
  assert.match(src, /\/api\/credits/);
});

test('the chat app mounts the ring, sends a per-message credit id and explains an out-of-credits refusal', async () => {
  const html = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  assert.match(html, /assets\/x\/credits\.css/);
  assert.match(html, /initCredits\(\{ api: API, token: S\.token/);
  assert.match(html, /creditRequestId, context:/);
  assert.match(html, /if \(r\.status === 402\) \{[\s\S]{0,320}?VioraCreditSmash\?\.play[\s\S]{0,320}?VioraCredits\.outOfCreditsMessage/);
});
