import test from 'node:test';
import assert from 'node:assert/strict';
import { isWritingRequest, writingPresentation, writingWordCount, WRITING_GUIDANCE } from '../assets/x/writing.js';

test('recognizes writing artifacts without treating ordinary writing questions as drafts', () => {
  for (const prompt of [
    'Write me an essay about climate change.',
    'Write a paragraph about the causes of floods.',
    'Create a research report about renewable energy.',
    'Write a professional email to my manager.',
    'Make me a school assignment about ecosystems.',
    'Write an introduction or conclusion for this topic.',
    'Write about the latest developments in artificial intelligence.',
    'Tell me a story about a curious fox.',
    'I want an essay about dogs.',
    'Can you give me a short paragraph on recycling?',
    'I need a 500 word essay about the water cycle',
    'Essay about friendship',
    'Please revise the writing draft above according to these changes: make the conclusion shorter.'
  ]) assert.equal(isWritingRequest(prompt), true, prompt);

  for (const prompt of [
    'How do I write a professional email?',
    'Can you explain how to write an essay?',
    'What makes a good paragraph?',
    'Write a binary search function in JavaScript.',
    'I need essay topics for history class',
    'Give me an essay outline example',
    'I want to know why my email is bouncing'
  ]) assert.equal(isWritingRequest(prompt), false, prompt);
});

test('separates a generated title for display without changing copied draft text', () => {
  const content = '# The Changing Climate\n\nFirst paragraph.\n\n## Causes\n\nSecond paragraph.';
  const display = writingPresentation(content);
  assert.equal(display.title, 'The Changing Climate');
  assert.equal(display.body, 'First paragraph.\n\n## Causes\n\nSecond paragraph.');
  assert.equal(content, '# The Changing Climate\n\nFirst paragraph.\n\n## Causes\n\nSecond paragraph.');
  assert.equal(writingWordCount(content), 8);
});

test('counts and preserves long drafts without a UI-side length cap', () => {
  const draft = Array(12000).fill('Careful writing preserves meaningful detail.').join('\n\n');
  assert.equal(writingWordCount(draft), 60000);
  assert.equal(writingPresentation(draft).body, draft);
  assert.match(WRITING_GUIDANCE, /Never invent sources or citations/);
});
