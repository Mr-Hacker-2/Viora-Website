/* Viora Motion page: the page must not claim a specific provider before the server says which one is working, and must show which one made the video. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../labs/motion/index.html', import.meta.url), 'utf8');
const js = readFileSync(new URL('../assets/labs/motion.js', import.meta.url), 'utf8');

test('the page does not hard-code NVIDIA as the one generating the video', () => {
  assert.ok(!/id="mo-gen-text">NVIDIA/.test(html), 'progress text starts neutral');
  assert.ok(!/NVIDIA SynthID watermark\.<\/p>\s*<\/div>/.test(html) && html.includes('id="mo-wm"'), 'the watermark note is filled in per provider');
  assert.match(js, /job\.provider, job\.fallback/, 'progress passes the provider the server reports');
});

test('the result shows which provider made the video, a fallback notice, and the NVIDIA watermark only for NVIDIA', () => {
  assert.ok(html.includes('id="mo-fb"') && html.includes('id="mo-wm"'));
  assert.match(js, /'Made with ' \+ made/);
  assert.match(js, /job\.fallback && made/);
  assert.match(js, /job\.provider\.id === 'nvidia' \? 'Videos made with NVIDIA/);
});
