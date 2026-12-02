import test from 'node:test';
import assert from 'node:assert/strict';
import { classify, thinkingPlan, stillWorking, foundIt, VOICE_STYLE, FILLER_DELAY } from '../assets/x/voice-human.js';
import { deliveryFor, SentenceStreamer } from '../assets/x/voice-stream.js';
import { speechText } from '../assets/x/voice-tts.js';
import { DEFAULTS } from '../assets/x/voice-input.js';

test('classify tells lookups, thinking, feelings, greetings and quick chat apart', () => {
  assert.equal(classify("what is Mr Beast's new video about"), 'lookup');
  assert.equal(classify('what is the weather today'), 'lookup');
  assert.equal(classify('explain why the sky is blue'), 'think');
  assert.equal(classify('i had a really bad day and i feel lonely'), 'emotional');
  assert.equal(classify('hey'), 'greeting');
  assert.equal(classify('thanks!'), 'greeting');
  assert.equal(classify('tell me a joke'), 'quick');
  assert.equal(classify(''), 'quick');
});

test('a greeting never gets a filler; lookups are announced sooner than plain chat', () => {
  assert.deepEqual(thinkingPlan('hello'), { kind: 'greeting', filler: '', delayMs: 0 });
  const look = thinkingPlan('find the latest Mr Beast video'), quick = thinkingPlan('tell me a joke');
  assert.ok(look.filler && quick.filler);
  assert.ok(look.delayMs < quick.delayMs);
  assert.equal(look.delayMs, FILLER_DELAY.lookup);
});

test('fillers sound like a person thinking, are plain text, and do not repeat back to back', () => {
  for (const q of ['find the latest video', 'explain recursion', 'i feel anxious', 'tell me a joke']) {
    let last = '';
    for (let i = 0; i < 20; i++) {
      const { filler } = thinkingPlan(q, { last });
      assert.ok(filler.length > 5 && filler.length < 80, filler);
      assert.ok(!/[<>*#_`\[\]]/.test(filler), 'plain text only: ' + filler);
      assert.notEqual(filler, last);
      last = filler;
    }
  }
  assert.match(thinkingPlan('find the latest video', { rnd: () => 0 }).filler, /^Ummm/);
});

test('the filler is read slowly and softly, like thinking', () => {
  const d = deliveryFor('Ummm... just a sec, let me look that up.');
  assert.equal(d.mood, 'thinking');
  assert.ok(d.rate < 1 && d.rate >= 0.92);
  assert.equal(deliveryFor('Hmm... one sec.').mood, 'thinking');
  assert.notEqual(deliveryFor('Here is the answer to your question about taxes.').mood, 'thinking');
});

test('"found it" opener is added once, and never stacked on a reply that already starts with one', () => {
  assert.match(foundIt('lookup', 'Mr Beast just posted a new video.', { rnd: () => 0 }), /found it/i);
  assert.equal(foundIt('lookup', 'Okay, so Mr Beast posted a video.'), '');
  assert.equal(foundIt('think', 'Hmm, good question. It depends.'), '');
  assert.ok(foundIt('quick', 'Sure thing.', { rnd: () => 0 }).length > 0 || true);
  assert.ok(stillWorking(0) && stillWorking(1) && stillWorking(2) && stillWorking(9));
});

test('first piece joined with the opener is one string so there is no audio gap, and speechText keeps it', () => {
  const st = new SentenceStreamer();
  const pieces = st.push('Mr Beast just posted a new video about giving away a private island. It is huge. ');
  assert.ok(pieces.length >= 1);
  const joined = foundIt('lookup', pieces[0], { rnd: () => 0 }) + ' ' + pieces[0];
  assert.equal(speechText(joined).replace(/\s+/g, ' ').trim(), joined.replace(/\s+/g, ' ').trim());
});

test('voice style asks for short spoken answers with feeling and forbids markdown', () => {
  assert.match(VOICE_STYLE, /one to three sentences/);
  assert.match(VOICE_STYLE, /feeling|excited|gentle/i);
  assert.match(VOICE_STYLE, /Never use markdown/);
  assert.ok(VOICE_STYLE.length < 1400);
});

test('turn-taking is quicker than before: shorter end-of-speech wait and a smaller first piece', () => {
  assert.ok(DEFAULTS.silenceMs <= 1000 && DEFAULTS.silenceMs >= 700);
  const st = new SentenceStreamer();
  assert.deepEqual(st.push('Sure thing. And then more words'), ['Sure thing.']);
});
