import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeWriting, writingIssues, compareWriting, splitParagraphs, LONG_SENTENCE } from '../assets/x/humanize-analysis.js';
import { signalsHtml } from '../assets/x/humanize-stats.js';

const ROBOT = 'It is important to note that teams must leverage robust tools. Furthermore, teams must leverage robust tools in order to ship. Teams must leverage robust tools because it is important to note the value.';
const HUMAN = 'Good tools help. Teams pick the ones they like, then get on with the work. That is the whole trick.';
const SAME_START = 'The plan is simple. The plan is cheap. The plan is fast. The plan is safe. The plan is done.';

test('empty input gives honest zeros, no issues and no made-up reading score', () => {
  const a = analyzeWriting('');
  assert.equal(a.words, 0); assert.equal(a.sentences, 0); assert.equal(a.paragraphs, 0);
  assert.deepEqual(a.repeatedPhrases, []); assert.deepEqual(a.longSentences, []);
  assert.equal(a.readability.score, null); assert.equal(a.monotone, false);
  assert.deepEqual(writingIssues(''), []);
  assert.deepEqual(compareWriting('', ''), {
    repeatedPhrases: { before: 0, after: 0 }, repeatedOpeners: { before: 0, after: 0 },
    longSentences: { before: 0, after: 0 }, filler: { before: 0, after: 0 },
    hedges: { before: 0, after: 0 }, readability: { before: null, after: null }
  });
});

test('one sentence is measured without inventing variety or repeats', () => {
  const a = analyzeWriting('This is a single sentence about the weather today.');
  assert.equal(a.sentences, 1); assert.equal(a.spread, 0); assert.equal(a.monotone, false);
  assert.deepEqual(a.repeatedPhrases, []); assert.deepEqual(a.repeatedOpenings, []);
  assert.equal(typeof a.readability.score, 'number');
});

test('repeated word groups are found, and not reported on varied writing', () => {
  const a = analyzeWriting(ROBOT);
  assert.ok(a.repeatedPhrases.length >= 1, JSON.stringify(a.repeatedPhrases));
  assert.match(a.repeatedPhrases[0].phrase, /leverage robust tools|must leverage/);
  assert.ok(a.repeatedPhrases.every(p => p.count >= 2 && p.phrase.split(' ').length >= 4));
  assert.deepEqual(analyzeWriting(HUMAN).repeatedPhrases, []);
});

test('sliding windows of one repeated run are reported once, not several times', () => {
  const a = analyzeWriting('We need the whole team to review the whole plan. Then we need the whole team to review the whole plan again.');
  assert.equal(a.repeatedPhrases.length, 1, a.repeatedPhrases.map(p => p.phrase).join(' | '));
  assert.equal(a.repeatedPhrases[0].count, 2);
});

test('sentences that start the same way are counted', () => {
  const a = analyzeWriting(SAME_START);
  assert.equal(a.repeatedOpenings[0].word, 'the');
  assert.ok(a.repeatedOpenings[0].count >= 4);
  assert.deepEqual(analyzeWriting(HUMAN).repeatedOpenings, []);
});

test('one word used far more than the rest is reported', () => {
  const a = analyzeWriting('The deployment failed. The deployment was slow. The deployment broke again. A deployment review followed. We fixed the deployment.');
  assert.ok(a.repeatedWords.some(w => w.word === 'deployment' && w.count >= 5), JSON.stringify(a.repeatedWords));
  assert.deepEqual(analyzeWriting(HUMAN).repeatedWords, []);
});

test('filler, stock phrases and hedging are counted', () => {
  const a = analyzeWriting(ROBOT);
  assert.ok(a.filler.total >= 6, String(a.filler.total));
  assert.ok(a.filler.items.some(i => i.phrase === 'leverage'));
  const h = analyzeWriting('It may possibly rain, and it could perhaps be cold. It seems the weather might change, generally speaking.');
  assert.ok(h.hedges >= 5, String(h.hedges));
  assert.ok(writingIssues('It may possibly rain, and it could perhaps be cold. It seems the weather might change, generally speaking.').some(i => i.title === 'Heavy hedging'));
});

test('long sentences are found, with a short example kept', () => {
  const long = 'The committee met on Tuesday to discuss the proposal, the budget, the schedule, the staffing plan, the risks, the open questions and the next steps for the project, and then it agreed to meet again next week after everyone had read the documents.';
  const a = analyzeWriting(long + ' Short one.');
  assert.equal(a.longSentences.length, 1);
  assert.ok(a.longSentences[0].words >= LONG_SENTENCE);
  assert.ok(a.longSentences[0].excerpt.length <= 161);
  assert.match(a.longSentences[0].excerpt, /…$/);
});

test('even sentence length reads as monotone, varied length does not', () => {
  const flat = analyzeWriting(SAME_START);
  const uneven = analyzeWriting('We went. The shop on the corner, the one with the green door that never opens before ten, was shut anyway. Typical. Nobody minded much, and we walked home slowly.');
  assert.equal(flat.monotone, true);
  assert.ok(uneven.spread > flat.spread);
  assert.equal(uneven.monotone, false);
  assert.ok(writingIssues(SAME_START).some(i => i.title === 'Even sentence length'));
});

test('paragraph flow problems are named in plain words', () => {
  const para = () => Array.from({ length: 24 }, (_, i) => 'word' + i).join(' ') + '.';
  const uniform = [para(), para(), para()].join('\n\n');
  assert.ok(writingIssues(uniform).some(i => i.title === 'Paragraph flow'), JSON.stringify(analyzeWriting(uniform).flow));
  const long = Array.from({ length: 60 }, (_, i) => 'word' + i).join(' ') + '.';
  assert.ok(analyzeWriting(long).flow.some(f => /^Paragraph 1 is a single long sentence\.$/.test(f)), analyzeWriting(long).flow.join(' | '));
  assert.deepEqual(splitParagraphs('One paragraph only.\nStill the same paragraph.'), ['One paragraph only.\nStill the same paragraph.']);
});

test('reading ease stays inside 0 to 100 and is higher for simple text', () => {
  const simple = analyzeWriting('The cat sat on the mat. The dog ran. We had fun.');
  const hard = analyzeWriting('Notwithstanding the aforementioned considerations, the multifaceted implementation necessitates substantial organisational reconfiguration and interdisciplinary collaboration.');
  assert.ok(simple.readability.score >= 0 && simple.readability.score <= 100);
  assert.ok(hard.readability.score >= 0 && hard.readability.score <= 100);
  assert.ok(simple.readability.score > hard.readability.score, String(simple.readability.score) + ' vs ' + hard.readability.score);
  assert.ok(simple.readability.band.length > 3);
});

test('before and after numbers show a real improvement without a quality score', () => {
  const c = compareWriting(ROBOT, HUMAN);
  assert.ok(c.repeatedPhrases.before > c.repeatedPhrases.after, JSON.stringify(c.repeatedPhrases));
  assert.ok(c.filler.before > c.filler.after);
  assert.ok(c.longSentences.after <= c.longSentences.before);
  const same = compareWriting(ROBOT, ROBOT);
  assert.deepEqual(same.repeatedPhrases, { before: same.repeatedPhrases.before, after: same.repeatedPhrases.before });
});

test('findings are capped, plain and never a detector claim', () => {
  const issues = writingIssues(ROBOT);
  assert.ok(issues.length >= 2 && issues.length <= 6);
  for (const i of issues) { assert.ok(i.title.length > 2); assert.equal(typeof i.detail, 'string'); assert.ok(Array.isArray(i.examples)); }
  assert.doesNotMatch(JSON.stringify(issues), /AI[- ]detector|human score|% human/i);
});

test('the panel shows the new checks for the draft and the rewrite', () => {
  const h = signalsHtml(ROBOT, HUMAN);
  for (const label of ['Repeated phrases', 'Repeated openers', 'Long sentences', 'Filler words', 'Hedging', 'Reading ease']) assert.ok(h.includes(label), label);
  assert.match(h, /\d+ → \d+/);
  assert.match(h, /What to improve in your draft/);
  assert.match(h, /not an AI-detector score/);
});

test('panel content is escaped, including the draft examples', () => {
  const draft = 'The <img src=x onerror=1> tag and the <b>bold</b> tag and the script tag and the link tag and the style tag and the table tag and the form tag all appear in this very long sentence that keeps going for a while longer. Next sentence. Another one.';
  const h = signalsHtml(draft, 'A safe rewrite. Nothing else here. Fine.');
  assert.doesNotMatch(h, /<img/); assert.doesNotMatch(h, /<script/);
  assert.doesNotMatch(h, /onerror=/);
  assert.match(h, /What to improve in your draft/);
});

test('a very long draft is measured safely', () => {
  const big = ('This is a long draft that repeats itself in the same shape. ').repeat(4000);
  const t0 = Date.now();
  const a = analyzeWriting(big);
  assert.ok(Date.now() - t0 < 4000, 'analysis took ' + (Date.now() - t0) + 'ms');
  assert.ok(a.words > 5000, String(a.words));
  assert.ok(a.readability.score === null || (a.readability.score >= 0 && a.readability.score <= 100));
});
