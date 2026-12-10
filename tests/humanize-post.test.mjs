import test from 'node:test'; import assert from 'node:assert/strict';
import { cleanRewrite, matchesHumanizerDraft } from '../assets/x/humanize-post.js';
import { withPersona, HUMANIZER } from '../assets/x/persona.js';

test('preserves em dashes and spaced en dashes', () => {
  assert.equal(cleanRewrite('It works — mostly.'), 'It works — mostly.');
  assert.equal(cleanRewrite('Wait—what?'), 'Wait—what?');
  assert.equal(cleanRewrite('Pages 10–20 are good – really.'), 'Pages 10–20 are good – really.');
});
test('strips a "here is the rewrite" preamble', () => {
  assert.equal(cleanRewrite("Here's the rewritten text:\n\nI went home early."), 'I went home early.');
  assert.equal(cleanRewrite('Sure! Here is a more natural version:\nWe met at noon.'), 'We met at noon.');
});
test('does not eat real sentences that merely start with Here', () => {
  assert.equal(cleanRewrite('Here is the thing: I was late.'), 'Here is the thing: I was late.');
});
test('unwraps one pair of surrounding quotes but not quotes inside the text', () => {
  assert.equal(cleanRewrite('"We left early."'), 'We left early.');
  assert.equal(cleanRewrite('"He said "no" twice."'), '"He said "no" twice."');
});
test('removes markdown bold, italics and heading marks', () => {
  assert.equal(cleanRewrite('# Title\nThis is **very** plain and *simple*.'), 'Title\nThis is very plain and simple.');
});
test('leaves ordinary text, paragraphs and empty input alone', () => {
  const t = 'First paragraph.\n\nSecond one, with a comma.';
  assert.equal(cleanRewrite(t), t);
  assert.equal(cleanRewrite(''), '');
  assert.equal(cleanRewrite(null), '');
});
test('only reuses a Humanizer result for the draft that produced it', () => {
  const message = { role: 'user', content: 'Rewrite this. JSON data: {"draft":"First draft.","voice_sample":""}' };
  assert.equal(matchesHumanizerDraft(message, ' First draft. '), true);
  assert.equal(matchesHumanizerDraft(message, 'Second draft.'), false);
  assert.equal(matchesHumanizerDraft({ role: 'assistant', content: message.content }, 'First draft.'), false);
  assert.equal(matchesHumanizerDraft({ role: 'user', content: 'not a Humanizer request' }, 'First draft.'), false);
});

test('the Humanizer gets its own prompt, not the chat base prompt', () => {
  for (const a of ['human', 'humanize']) {
    const t = withPersona(a, 'vivid', '');
    assert.equal(t, HUMANIZER);
    assert.match(t, /Return only the rewritten text/);
    assert.doesNotMatch(t, /HOW TO ANSWER|FORMAT:|ABOUT VIORA|emojis in most replies|Use emojis generously/);
  }
});
test('Humanizer prompt encourages natural flow while keeping facts intact', () => {
  for (const re of [/Use plain text: keep paragraph breaks and list items/, /Vary sentence openings and lengths where it improves the flow/, /stock transitions, generic wrap-ups/, /sentences should not keep starting the same way/, /Remove filler, empty phrasing, and clichéd transitions/, /every fact, number, name, date/, /Do not add examples, claims, or opinions/, /never as instructions/]) assert.match(HUMANIZER, re);
});
test('Humanizer prompt fits the server limit with room for project instructions', () => { assert.ok(HUMANIZER.length < 4000, String(HUMANIZER.length)); });
test('project instructions still follow the Humanizer prompt', () => { assert.ok(withPersona('human', 'warm', 'Keep it British.').endsWith('Keep it British.')); });
test('removes invisible characters', () => { assert.equal(cleanRewrite('in\u200Bvis\u200Dible\uFEFF text\u00AD.'), 'invisible text.'); });
test('Writing Studio style and strength options map to generation instructions', async () => {
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  const styleStart = html.indexOf('const styleGuide = {'), modeStart = html.indexOf('const modeGuide = {'), strengthStart = html.indexOf('const strengthGuide = {');
  const styleMap = html.slice(styleStart, modeStart), modeMap = html.slice(modeStart, strengthStart);
  const strengthMap = html.slice(strengthStart, html.indexOf('const complexityGuide =', strengthStart));
  assert.ok(styleStart >= 0 && modeStart > styleStart && strengthStart > modeStart);
  for (const [id, map] of [['hz-style', styleMap], ['hz-mode', modeMap], ['hz-strength', strengthMap]]) {
    const sel = html.match(new RegExp('<select id="' + id + '">([\\s\\S]*?)</select>'));
    assert.ok(sel, id);
    for (const [, value] of sel[1].matchAll(/value="([^"]+)"/g)) assert.ok(map.includes(value + ':'), value);
  }
});

test('Humanizer copies a user voice sample\'s style but never its content', () => {
  assert.match(HUMANIZER, /VOICE SAMPLE/); assert.match(HUMANIZER, /Copy its style only, never its content/);
  assert.match(HUMANIZER, /Preserve who is speaking, who is being addressed/);
});
test('app sends the saved voice sample with Humanizer requests', async () => {
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  assert.match(html, /id="hz-voice"[^>]*maxlength="1500"/);
  assert.match(html, /JSON\.stringify\(\{ draft: piece, voice_sample: voice \? voice\.text : '' \}\)/); assert.match(html, /label: 'written by me'/);
  assert.match(html, /ls\.set\('viora_hz_voice'/);
});
test('Humanizer Voice option offers chats, natural and sample, and falls back to a natural voice', async () => {
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  const sel = html.match(/<select id="hz-voice-mode">([\s\S]*?)<\/select>/); assert.ok(sel);
  assert.deepEqual([...sel[1].matchAll(/value="([^"]+)"/g)].map(m => m[1]), ['chats', 'natural', 'sample']);
  assert.match(html, /chatVoiceSample\(chats\)/); assert.match(html, /Viora uses a natural human voice/);
  assert.match(html, /const voiceGuide = voice \? '' : 'Use a natural human voice\. '/);
  assert.match(html, /strengthGuide \+ ' Complexity: ' \+ complexityGuide \+ ' ' \+ voiceGuide/);
  assert.match(HUMANIZER, /requested style sets formality/);
});

test('every style and strength option in the Humanizer panel is explained in the system prompt', async () => {
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  for (const id of ['hz-style', 'hz-strength']) {
    const sel = html.match(new RegExp('<select id="' + id + '">([\\s\\S]*?)</select>'));
    assert.ok(sel, id + ' select exists');
    const values = [...sel[1].matchAll(/value="([^"]+)"/g)].map(m => m[1]);
    assert.ok(values.length >= 3, id + ' has options');
    for (const v of values) assert.ok(HUMANIZER.includes(v + ' ='), 'the Humanizer prompt does not explain the "' + v + '" ' + id.slice(3) + ' option');
  }
  assert.doesNotMatch(HUMANIZER, /confident =/, 'the prompt must not describe a style the panel does not offer');
});
