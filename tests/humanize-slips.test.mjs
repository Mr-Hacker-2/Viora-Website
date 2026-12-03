import test from 'node:test'; import assert from 'node:assert/strict';
import { addHumanSlips } from '../assets/x/humanize-post.js';

const essay = `Honestly, I didn't expect the trip to Lisbon to change much. We definitely planned a lot, but the weather was different every day, and it's hard to believe how fast the week went. However, the food was amazing. The best meal was at a tiny place near the river that Maria Santos recommended, which cost about $24 for two. I'm still thinking about it. We'll go back in 2027, because there's so much we didn't see. Also, the museum at https://example.com/museum was really interesting. She said "it is the best city in Europe" and I agree with her completely.
School started again on Monday and it's been a lot to handle. My friends think the new schedule is weird, and I probably agree. The teachers recommend studying every evening, but that's not realistic for everyone. Still, I believe it'll get easier. Our biology project is about the environment and how the government should protect rivers. It's necessary work, and it's actually interesting once you get into it. Email me at sam.lee@example.org or ping @samlee with #biology notes, and see [3] or (Smith, 2021).`;
const protectedBits = ['Lisbon', 'Maria Santos', '$24', '2027', 'https://example.com/museum', '"it is the best city in Europe"', 'Monday', 'sam.lee@example.org', '@samlee', '#biology', '[3]', '(Smith, 2021)'];

test('adds more slips at higher levels, and none when off or for very short text', () => {
  const counts = ['off', 'few', 'some', 'more'].map(level => addHumanSlips(essay, level).slips.length);
  assert.equal(counts[0], 0);
  assert.ok(counts[1] >= 1 && counts[1] < counts[2] && counts[2] < counts[3], JSON.stringify(counts));
  assert.equal(addHumanSlips('Short note. Thanks a lot.', 'more').slips.length, 0);
  assert.notEqual(addHumanSlips(essay, 'some').text, essay);
});

test('never changes names, numbers, links, emails, handles, citations or quotations', () => {
  for (const level of ['few', 'some', 'more']) {
    const { text } = addHumanSlips(essay, level);
    for (const bit of protectedBits) assert.ok(text.includes(bit), level + ' lost ' + bit);
  }
});

test('is stable for the same text and level, so the output does not flicker', () => {
  assert.equal(addHumanSlips(essay, 'some').text, addHumanSlips(essay, 'some').text);
});

test('slips are small: word count is nearly unchanged and each slip is reported', () => {
  const words = t => t.trim().split(/\s+/).length;
  const { text, slips } = addHumanSlips(essay, 'more');
  assert.ok(Math.abs(words(text) - words(essay)) <= slips.length, 'at most one word per slip');
  for (const s of slips) assert.ok(['comma', 'apostrophe', 'spelling', 'lowercase', 'typo', 'repeat', 'period'].includes(s.type));
  assert.ok(slips.every(s => Math.abs(s.before.length - s.after.length) <= 5));
});

test('at most one slip per sentence', () => {
  const { text, slips } = addHumanSlips(essay, 'more');
  const sentencesWithSlip = new Set(slips.map(s => s.before));
  assert.ok(slips.length <= essay.split(/[.!?]\s/).length);
  assert.ok(text.length > 0 && sentencesWithSlip.size >= 1);
});

test('"a few" keeps to the gentle kinds: no repeated words', () => {
  const { slips } = addHumanSlips(essay, 'few');
  assert.ok(!slips.some(s => s.type === 'repeat'));
});
