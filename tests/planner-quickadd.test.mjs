import test from 'node:test';
import assert from 'node:assert/strict';
import { parseQuickAdd, describeQuickAdd } from '../assets/x/planner-quickadd.js';

const now = new Date(2026, 11, 10, 16, 49);           // Thursday 10 Dec 2026, local time
const p = text => parseQuickAdd(text, now);

test('a plain line is just a title', () => {
  assert.deepEqual(p('  Buy   printer ink '), { title: 'Buy printer ink', priority: '', dueDate: '', tags: [] });
  assert.deepEqual(p(''), { title: '', priority: '', dueDate: '', tags: [] });
});
test('priority and tags can sit anywhere in the line', () => {
  assert.deepEqual(p('!high Finish lab report #school #bio'), { title: 'Finish lab report', priority: 'high', dueDate: '', tags: ['school', 'bio'] });
  assert.equal(p('Pay rent !P1').priority, 'urgent');
  assert.equal(p('Water plants !low').priority, 'low');
  assert.equal(p('Fix C# parser').title, 'Fix C# parser', 'a # with nothing after it is not a tag');
  assert.equal(p('Email a#b team').title, 'Email a#b team', 'a # inside a word is not a tag');
});
test('relative dates', () => {
  assert.equal(p('Call mum today').dueDate, '2026-12-10');
  assert.equal(p('Call mum tomorrow').dueDate, '2026-12-11');
  assert.equal(p('Call mum due tmrw').dueDate, '2026-12-11');
  assert.equal(p('Call mum +3d').dueDate, '2026-12-13');
  assert.equal(p('Call mum +2w').dueDate, '2026-12-24');
  assert.equal(p('Call mum in 5 days').dueDate, '2026-12-15');
  assert.equal(p('Call mum in 2 weeks').dueDate, '2026-12-24');
  assert.equal(p('Call mum next week').dueDate, '2026-12-14', 'next week means the coming Monday');
  assert.equal(p('Call mum today').title, 'Call mum');
});
test('weekdays resolve to the next one, and the same weekday means next week', () => {
  assert.equal(p('Essay friday').dueDate, '2026-12-11');
  assert.equal(p('Essay by Fri').dueDate, '2026-12-11');
  assert.equal(p('Essay next monday').dueDate, '2026-12-14');
  assert.equal(p('Essay thursday').dueDate, '2026-12-17');
  assert.equal(p('Essay sun').dueDate, '2026-12-13');
  assert.equal(p('Essay friday').title, 'Essay');
});
test('calendar dates, rolling to next year when the day has passed', () => {
  assert.equal(p('Exam 2026-12-18').dueDate, '2026-12-18');
  assert.equal(p('Exam dec 18').dueDate, '2026-12-18');
  assert.equal(p('Exam 18 December').dueDate, '2026-12-18');
  assert.equal(p('Exam 12/18').dueDate, '2026-12-18');
  assert.equal(p('Renew passport jan 5').dueDate, '2027-01-05');
  assert.equal(p('Impossible feb 31').dueDate, '', 'an impossible date is left in the title');
  assert.equal(p('Impossible feb 31').title, 'Impossible feb 31');
});
test('dates only count at the end of the line', () => {
  assert.deepEqual(p('Call Monday Motors about the quote'), { title: 'Call Monday Motors about the quote', priority: '', dueDate: '', tags: [] });
  assert.equal(p('Plan May day party').dueDate, '');
});
test('everything together', () => {
  assert.deepEqual(p('Finish lab report !high #school friday'), { title: 'Finish lab report', priority: 'high', dueDate: '2026-12-11', tags: ['school'] });
});
test('the preview line reads back what was understood', () => {
  assert.equal(describeQuickAdd(p('x'), now), '');
  assert.equal(describeQuickAdd(p('x tomorrow !urgent #a'), now), 'Due tomorrow · Urgent · #a');
  assert.equal(describeQuickAdd(p('x today'), now), 'Due today');
});
