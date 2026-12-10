import test from 'node:test'; import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { detectContext, extraGuides, TONES, LENGTHS, NATURAL_RULES, GRADE5_GUIDE, MIDDLE_GUIDE } from '../assets/x/humanize-prompt.js';
import { HUMANIZER } from '../assets/x/persona.js';

test('detects the kind of text', () => {
  assert.equal(detectContext('Hi Sam,\n\nPlease find attached the report. Best regards, Lee').kind, 'email');
  assert.equal(detectContext('In this paper we test the hypothesis (Smith et al., 2019) using a mixed methodology.').kind, 'academic');
  assert.equal(detectContext('Just launched our app!! #startup @friends').kind, 'social');
  assert.equal(detectContext('Our Q3 roadmap lists three deliverables for stakeholders and a revised invoice process for the finance team to review next week.').kind, 'professional');
  assert.equal(detectContext('hey are you free later?').kind, 'chat');
  assert.equal(detectContext('').kind, 'general');
});
test('extra guides reflect every control and never allow new facts', () => {
  const g = extraGuides({ text: 'Dear Sam, thanks. Regards', tone: 'formal', length: 'longer', preserve: true, grammar: false, simplify: true });
  assert.match(g, /email/); assert.match(g, /formal/); assert.match(g, /no new facts/); assert.match(g, /Preserve the original meaning strictly/);
  assert.match(g, /Leave grammar/); assert.match(g, /Simplify/);
  assert.notEqual(extraGuides({ text: 'x', tone: 'friendly' }), extraGuides({ text: 'x', tone: 'formal' }));
  assert.ok(Object.keys(LENGTHS).length === 3 && Object.keys(TONES).length >= 5);
});
test('panel exposes the new controls, they persist and feed the prompt', async () => {
  const html = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  for (const id of ['hz-tone', 'hz-length', 'hz-preserve', 'hz-grammar', 'hz-simplify', 'hz-reset', 'hz-tabs']) assert.match(html, new RegExp('id="' + id + '"'));
  assert.match(html, /value="concise"/); assert.match(html, /concise: 'Remove unnecessary words/); assert.ok(HUMANIZER.includes('concise ='));
  assert.match(html, /\+ voiceGuide \+ extras \+/); assert.match(html, /\(original ' \+ sourceWords/);
});

test('natural-writing rules apply to rewrites, not to minimal-edit modes', () => {
  assert.ok(extraGuides({ text: 'Some draft text.' }).includes(NATURAL_RULES));
  for (const mode of ['light', 'grammar', 'voice']) assert.ok(!extraGuides({ text: 'Some draft text.', mode }).includes(NATURAL_RULES));
});

test('5th grade style asks for mistakes instead of fixing them, except in grammar-only mode', () => {
  const g = extraGuides({ text: 'Some draft text.', style: 'grade5' });
  assert.ok(g.includes(GRADE5_GUIDE));
  assert.ok(!g.includes('fix any grammar') && !g.includes(NATURAL_RULES));
  assert.ok(!extraGuides({ text: 'Some draft text.', style: 'grade5', mode: 'grammar' }).includes(GRADE5_GUIDE));
});

test('middle school style uses its own guide and skips the grammar fix', () => {
  const g = extraGuides({ text: 'Some draft text.', style: 'middle' });
  assert.ok(g.includes(MIDDLE_GUIDE) && !g.includes(GRADE5_GUIDE) && !g.includes('fix any grammar'));
});

test('student styles drop the instructions that hold on to the original wording', () => {
  const g = extraGuides({ text: 'Furthermore, this study presents a hypothesis.', style: 'middle', tone: 'formal' });
  assert.ok(!g.includes('keep the original wording') && !g.includes('academic writing') && !g.includes(TONES.formal));
  assert.ok(g.includes('Rewrite every sentence'));
});

test('natural rules cover opener and paragraph variety, not only sentence length', () => {
  for (const re of [/do not start several sentences/i, /paragraph lengths differ/i, /not just X/i, /Use the verb instead of a noun phrase/]) assert.match(NATURAL_RULES, re);
  assert.match(HUMANIZER, /sentences should not keep starting the same way/);
});

test('the help page does not claim a ZeroGPT score or a detector guarantee', async () => {
  const html = await readFile(new URL('../help.html', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /ZeroGPT score when available/);
  assert.doesNotMatch(html, /Yes\. It beats every AI detector/i);
  assert.match(html, /cannot see ZeroGPT or any other detector/i);
});
