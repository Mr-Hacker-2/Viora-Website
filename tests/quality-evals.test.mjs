import test from 'node:test';
import assert from 'node:assert/strict';
import { runQualityEvals } from '../evals/quality.mjs';

/* The deterministic quality suite is part of the normal test run: a scenario that fails, a category that disappears,
   or a suite that quietly shrinks all fail here. */

const result = runQualityEvals();

test('every deterministic quality scenario passes', () => {
  assert.equal(result.failed, 0, result.rows.filter(r => !r.pass).map(r => r.id).join(', '));
  assert.equal(result.passed, result.total);
});

test('the suite covers every required behaviour area', () => {
  for (const category of ['simple question', 'follow-up', 'research', 'coding', 'calculation', 'file understanding', 'writing', 'Humanizer', 'memory', 'tool selection', 'chat title', 'streaming', 'suggestions']) {
    assert.ok(result.byCategory[category]?.total >= 1, 'missing category: ' + category);
    assert.equal(result.byCategory[category].passed, result.byCategory[category].total, category + ' has a failing case');
  }
});

test('the suite is big enough and every case states its goal', () => {
  assert.ok(result.total >= 20, 'the suite must not shrink below 20 scenarios');
  for (const row of result.rows) assert.ok(row.goal.length > 15, row.id + ' needs a measurable goal');
});
