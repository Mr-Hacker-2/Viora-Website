import test from 'node:test';
import assert from 'node:assert/strict';
import { looksCutOff, suggestFollowUps, parseFollowUpPayload, parseFollowUpSuggestions, CONTINUE_PROMPT } from '../assets/x/suggest.js';

const long = s => s + ' ' + 'This sentence pads the reply so it is long enough to count as a real answer. '.repeat(3);

test('looksCutOff: open code fences and trailing half-sentences count; finished answers do not', () => {
  assert.equal(looksCutOff('Here is the function:\n```js\nfunction add(a, b) {\n  return a +'), true, 'unclosed code block');
  assert.equal(looksCutOff(long('Intro.') + '\nThe three main reasons for the change are cost, speed and the way that the'), true, 'ends mid-sentence');
  for (const done of [long('That covers it.'), long('Is that what you meant?'), long('Done!'), long('Here is the list:\n- Paris\n- Rome'), long('See the table:\n| a | b |\n|---|---|\n| 1 | 2 |'), long('## Summary'), long('It works 🎉'), long('Use `npm test`'), 'Short.']) assert.equal(looksCutOff(done), false, JSON.stringify(done.slice(-30)));
  assert.equal(looksCutOff(''), false); assert.equal(looksCutOff(null), false);
  assert.equal(looksCutOff('A closed block:\n```js\nconsole.log(1)\n```\n' + 'Padding text goes here to make it long. '.repeat(2)), false);
});

test('contextual fallback stays focused and skips generic answers, tiny replies, and Humanizer output', () => {
  const code = suggestFollowUps(long('Here:\n```py\nprint("hello world, this is code")\n```'));
  assert.deepEqual(code, ['Explain this code line by line', 'Add error handling and edge cases', 'Write tests for it']);
  assert.match(suggestFollowUps(long('We get $$x = 3$$ after dividing.'), { assistant: 'math' })[0], /another way/);
  assert.match(suggestFollowUps(long('Findings below.'), { hasSources: true })[0], /sources/i);
  assert.match(suggestFollowUps(long('Steps:\n1. Open it\n2. Close it\n3. Done'))[0], /go wrong/);
  assert.match(suggestFollowUps(long('| a | b |\n|---|---|\n| 1 | 2 |\n\nTable above.'), { userText: 'compare A vs B' })[0], /pick/i);
  assert.match(suggestFollowUps('x'.repeat(1600))[0], /3 bullet/);
  const plain = suggestFollowUps(long('A plain answer.'));
  assert.deepEqual(plain, []);
  assert.deepEqual(suggestFollowUps('Hi!'), []); assert.deepEqual(suggestFollowUps(''), []);
  assert.deepEqual(suggestFollowUps(long('Rewritten text.'), { assistant: 'humanize' }), []);
  assert.match(CONTINUE_PROMPT, /Continue/);
});

test('parses structured suggestions, keeps 2–4 relevant candidates, and filters repeats', () => {
  const recipe = parseFollowUpSuggestions('```json\n{"suggestions":["Make a shopping list for this recipe","Show me how to make the crust softer","Adjust the recipe for ten people","Plan a same-day baking schedule","What else?"]}\n```', {
    previous: ['Make a shopping list for this recipe']
  });
  assert.deepEqual(recipe, ['Show me how to make the crust softer', 'Adjust the recipe for ten people', 'Plan a same-day baking schedule']);

  const essay = parseFollowUpSuggestions({ suggestions: [
    'Strengthen the essay’s introduction',
    'Add supporting climate evidence',
    'Make the conclusion more memorable'
  ] });
  assert.equal(essay.length, 3);
  const research = parseFollowUpSuggestions({ suggestions: [
    'Compare the latest AI models using these sources',
    'Find official release notes for the newest AI models',
    'Explain how these AI updates affect everyday work',
    'Summarize the main arguments in the research'
  ] });
  assert.equal(research.length, 4);
  const history = parseFollowUpSuggestions({ suggestions: [
    'Show a timeline of the events leading to World War I',
    'Explain the role of the major countries',
    'Summarize the underlying causes in a short list',
    'Give me a concrete example',
    'Tell me more'
  ] });
  assert.equal(history.length, 3);
  const code = parseFollowUpSuggestions({ suggestions: [
    'Add a graphical interface to the calculator',
    'Support more mathematical operations',
    'Explain how the calculator code works',
    'Help me test the calculator'
  ] }, { previous: ['Help me test this calculator'] });
  assert.deepEqual(code, [
    'Add a graphical interface to the calculator',
    'Support more mathematical operations',
    'Explain how the calculator code works'
  ]);
  assert.deepEqual(parseFollowUpSuggestions({ suggestions: ['Tell me more'] }), []);
  assert.deepEqual(parseFollowUpSuggestions({ suggestions: ['Only one actionable suggestion'] }), []);
  assert.deepEqual(parseFollowUpSuggestions({ suggestions: [] }), []);
  assert.deepEqual(parseFollowUpSuggestions('not JSON'), []);
  assert.deepEqual(parseFollowUpPayload('{"title":"Bread"}'), { title: 'Bread' });
});
