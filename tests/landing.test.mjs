import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { savePrompt, readPrompt, clearPrompt, MAX_PROMPT } from '../assets/x/prompt-handoff.js';

const store = new Map();
globalThis.localStorage = {
  getItem: k => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k)
};

test('a typed message is kept until cleared, with line breaks intact', () => {
  assert.equal(savePrompt('  first line\nsecond line  '), true);
  assert.equal(readPrompt(), 'first line\nsecond line');
  assert.equal(readPrompt(), 'first line\nsecond line');
  clearPrompt();
  assert.equal(readPrompt(), '');
});

test('empty messages are ignored, long ones capped, old ones expire', () => {
  assert.equal(savePrompt('   '), false);
  savePrompt('x'.repeat(MAX_PROMPT + 50));
  assert.equal(readPrompt().length, MAX_PROMPT);
  store.set('viora_pending_prompt', JSON.stringify({ text: 'old', at: Date.now() - 25 * 3600 * 1000 }));
  assert.equal(readPrompt(), '');
  assert.equal(store.size, 0);
});

test('the landing page sends visitors to sign-up and never calls the AI', async () => {
  const js = await readFile(new URL('../assets/x/landing.js', import.meta.url), 'utf8');
  assert.match(js, /\/signup\.html/);
  assert.doesNotMatch(js, /fetch\(|\/api\//);
});
