/* Humanizer writing analysis: deterministic measurements of a draft, computed in the browser with no network.

   Every number and label here is a measurement of the text itself. None of it is an AI-detector score:
   detectors disagree with each other, so Viora never claims what one of them would say. The checks point at
   things a writer can act on: repeated wording, sentences of the same size, filler, hedging, long sentences,
   passive-style phrasing and paragraph flow. Nothing here edits the text, adds facts or changes meaning. */

const MAX_CHARS = 60000;        // a very long draft is measured on its first 60,000 characters only
export const LONG_SENTENCE = 28; // words; beyond this a sentence is hard to follow in one pass
const LONG_PARAGRAPH = 180;     // words
const SAMPLE = 14;              // words kept from a long sentence as an example

const STOP = new Set(('a an the and or but if while of to in on at for with from by as is are was were be been ' +
  'being it its this that these those there here i you he she they we my your his her their our not no so than ' +
  'then too very can could may might will would should do does did have has had just also more most other some ' +
  'such only own same don now').split(' '));

export const splitSentences = text => String(text || '')
  .split(/(?<=[.!?])["'”’)]*\s+|\n+/).map(s => s.trim()).filter(s => /\w/.test(s));

export const wordsOf = text => String(text || '').match(/[\w'’-]+/g) || [];

/** Paragraphs: blank-line separated. A draft written as one block of lines uses its lines instead. */
export function splitParagraphs(text) {
  const t = String(text || '');
  let parts = t.split(/\n\s*\n/).map(s => s.trim()).filter(s => /\w/.test(s));
  if (parts.length < 2) {
    const lines = t.split(/\n+/).map(s => s.trim()).filter(s => /\w/.test(s));
    if (lines.length >= 3) parts = lines;
  }
  return parts;
}

/* Stock connectors and inflated words that make writing sound machine-made. Not a verdict, just counting. */
const FILLER = /\b(?:furthermore|moreover|additionally|in addition|in conclusion|in summary|to summarise|to summarize|it is important to note|it is worth noting|needless to say|first and foremost|last but not least|at the end of the day|in today['’]?s (?:fast-paced |rapidly changing )?world|when it comes to|in order to|due to the fact that|a wide range of|a (?:large )?number of|plays? a (?:crucial|key|vital|pivotal) role|serves? as a testament|delve(?:s|d|ing)?|tapestry|leverage(?:s|d|ing)?|utili[sz](?:e|es|ed|ing)|robust|seamless(?:ly)?|holistic|myriad|multifaceted|underscore(?:s|d|ing)?|foster(?:s|ed|ing)?|pivotal|crucial|realm|landscape|navigate|testament)\b/gi;
const HEDGE = /\b(?:may|might|could|possibly|perhaps|probably|arguably|somewhat|seemingly|apparently|it (?:seems|appears)|appears to|tends? to|generally|typically|in some cases|to some extent|more or less|sort of|kind of|presumably|reportedly)\b/gi;
const PASSIVE = /\b(?:is|are|was|were|be|been|being)\s+(?:\w+ly\s+)?(?:[a-z]+ed|shown|given|taken|made|done|known|seen|written|held|kept|found|built|sent|told|used)\b/gi;

const count = (text, re) => (String(text || '').match(re) || []).length;

/** Repeated word groups (four words or more), counted inside each sentence so a phrase cannot span one. */
function repeatedPhrases(sentences, size = 4, limit = 6) {
  const counts = new Map();
  for (const sentence of sentences) {
    const tokens = sentence.toLowerCase().match(/[a-z0-9'’-]+/g) || [];
    for (let i = 0; i + size <= tokens.length; i++) {
      const seq = tokens.slice(i, i + size);
      /* A group made only of small connecting words says nothing useful. */
      if (!seq.some(w => !STOP.has(w) && w.replace(/[^a-z]/g, '').length >= 3)) continue;
      const key = seq.join(' ');
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  }
  const ranked = [...counts].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1] || b[0].length - a[0].length);
  const out = [];
  const shared = (a, b) => a.filter(w => b.includes(w)).length;
  for (const [phrase, n] of ranked) {
    const words = phrase.split(' ');
    /* Do not list two sliding windows of the same repeated run, such as "it is important to" and "is important to note". */
    if (out.some(o => o.count >= n && shared(o.words, words) >= 2)) continue;
    out.push({ phrase, count: n, words });
    if (out.length >= limit) break;
  }
  return out.map(({ phrase, count }) => ({ phrase, count }));
}

/** One meaningful word used far more often than the rest of the draft. */
function repeatedWords(sentences, total, limit = 4) {
  const counts = new Map();
  for (const sentence of sentences) {
    for (const raw of sentence.toLowerCase().match(/[a-z][a-z'’-]{2,}/g) || []) {
      if (STOP.has(raw) || raw.length < 4) continue;
      counts.set(raw, (counts.get(raw) || 0) + 1);
    }
  }
  return [...counts]
    .filter(([, n]) => n >= 4 && n / Math.max(total, 1) >= 0.02)
    .sort((a, b) => b[1] - a[1]).slice(0, limit)
    .map(([word, n]) => ({ word, count: n }));
}

/** Sentences that start the same way. */
function repeatedOpenings(sentences, limit = 3) {
  const starters = sentences.map(s => ((s.match(/[A-Za-z'’]+/g) || [])[0] || '').toLowerCase()).filter(Boolean);
  const counts = new Map();
  for (const w of starters) counts.set(w, (counts.get(w) || 0) + 1);
  const share = n => n / Math.max(starters.length, 1);
  return [...counts]
    .filter(([, n]) => n >= 3 && (n >= 4 || (starters.length >= 5 && share(n) >= 0.25)))
    .sort((a, b) => b[1] - a[1]).slice(0, limit)
    .map(([word, n]) => ({ word, count: n }));
}

const syllable = word => {
  const w = String(word || '').toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 0;
  if (w.length <= 3) return 1;
  const stripped = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  const groups = stripped.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
};

const BANDS = [
  [90, 'very easy to read'], [80, 'easy to read'], [70, 'fairly easy to read'], [60, 'plain'],
  [50, 'fairly hard to read'], [30, 'hard to read'], [0, 'very hard to read']
];
const bandFor = score => (BANDS.find(([min]) => score >= min) || BANDS[BANDS.length - 1])[1];

const excerpt = (sentence, n = SAMPLE) => {
  const w = wordsOf(sentence);
  return (w.slice(0, n).join(' ') + (w.length > n ? '…' : '')).slice(0, 160);
};

const cache = new Map(); // small memo: the panel re-measures the same draft on every repaint
const MAX_CACHE = 4;

/** Full measurement of one draft. Pure: no DOM, no network, no randomness. */
export function analyzeWriting(input) {
  const text = String(input || '').slice(0, MAX_CHARS).trim();
  const hit = cache.get(text);
  if (hit) return hit;
  const result = compute(text);
  cache.set(text, result);
  if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value);
  return result;
}

function compute(text) {
  const sentences = splitSentences(text), words = wordsOf(text).length;
  const lens = sentences.map(s => wordsOf(s).length).filter(n => n > 0);
  const n = lens.length;
  const avgLen = n ? lens.reduce((a, b) => a + b, 0) / n : 0;
  const spread = n > 1 ? Math.sqrt(lens.reduce((a, b) => a + (b - avgLen) ** 2, 0) / n) : 0;
  const inBand = n ? lens.filter(l => Math.abs(l - avgLen) <= 2).length / n : 0;
  const paragraphs = splitParagraphs(text).map(p => ({ words: wordsOf(p).length, sentences: splitSentences(p).length }));
  const longSentences = sentences.filter(s => wordsOf(s).length >= LONG_SENTENCE)
    .map(s => ({ words: wordsOf(s).length, excerpt: excerpt(s) })).slice(0, 8);
  const fillerItems = new Map();
  for (const m of text.match(FILLER) || []) {
    const key = m.toLowerCase().replace(/\s+/g, ' ');
    fillerItems.set(key, (fillerItems.get(key) || 0) + 1);
  }
  const fleschWords = (text.toLowerCase().match(/[a-z]+/g) || []);
  const syl = fleschWords.reduce((sum, w) => sum + syllable(w), 0);
  const score = n && fleschWords.length
    ? Math.max(0, Math.min(100, Math.round(206.835 - 1.015 * (fleschWords.length / n) - 84.6 * (syl / fleschWords.length))))
    : null;

  return {
    words, sentences: n, paragraphs: paragraphs.length, avgLen, spread, inBand,
    longSentences,
    repeatedPhrases: repeatedPhrases(sentences),
    repeatedWords: repeatedWords(sentences, words),
    repeatedOpenings: repeatedOpenings(sentences),
    filler: { total: [...fillerItems.values()].reduce((a, b) => a + b, 0), items: [...fillerItems].map(([phrase, c]) => ({ phrase, count: c })).sort((a, b) => b.count - a.count).slice(0, 6) },
    hedges: count(text, HEDGE),
    passive: count(text, PASSIVE),
    monotone: n >= 5 && inBand >= 0.7,
    readability: { score, band: score == null ? '' : bandFor(score) },
    paragraphSizes: paragraphs,
    flow: paragraphFlow(paragraphs, sentences)
  };
}

/** Problems in how the paragraphs are built, as plain statements. */
function paragraphFlow(paragraphs, sentences) {
  const out = [];
  if (paragraphs.length >= 2) {
    const w = paragraphs.map(p => p.words);
    const mean = w.reduce((a, b) => a + b, 0) / w.length;
    const spread = Math.sqrt(w.reduce((a, b) => a + (b - mean) ** 2, 0) / w.length);
    if (w.every(x => x >= 20) && spread <= Math.max(6, mean * 0.15)) out.push('Every paragraph is close to the same length.');
  }
  paragraphs.forEach((p, i) => {
    if (p.words > LONG_PARAGRAPH) out.push(`Paragraph ${i + 1} is ${p.words} words long.`);
    else if (p.sentences === 1 && p.words >= Math.round(LONG_SENTENCE * 1.5)) out.push(`Paragraph ${i + 1} is a single long sentence.`);
  });
  if (paragraphs.length >= 3 && paragraphs.slice(1).every(p => p.words <= 15) && paragraphs[0].words >= 60) {
    out.push('One long opening paragraph is followed by very short ones.');
  }
  void sentences;
  return out.slice(0, 3);
}

const q = (s, n = 40) => '“' + String(s).replace(/\s+/g, ' ').trim().slice(0, n) + (String(s).length > n ? '…' : '') + '”';

/** Ordered, human-readable findings about one draft. Empty text gives an empty list. */
export function writingIssues(input) {
  const a = analyzeWriting(input);
  if (!a.words) return [];
  const out = [];
  if (a.repeatedPhrases.length) {
    out.push({
      title: 'Repeated word groups',
      detail: a.repeatedPhrases.map(p => `${q(p.phrase)} ×${p.count}`).join(', '),
      examples: []
    });
  }
  if (a.repeatedOpenings.length) {
    out.push({
      title: 'Sentences that start the same way',
      detail: a.repeatedOpenings.map(o => `${q(o.word, 24)} opens ${o.count} sentences`).join(', '),
      examples: []
    });
  }
  if (a.longSentences.length) {
    out.push({
      title: 'Long sentences',
      detail: `${a.longSentences.length} sentence${a.longSentences.length === 1 ? ' runs' : 's run'} past ${LONG_SENTENCE} words.`,
      examples: a.longSentences.slice(0, 2).map(s => s.excerpt)
    });
  }
  if (a.filler.total) {
    out.push({
      title: 'Filler and stock phrases',
      detail: a.filler.items.map(i => `${q(i.phrase, 30)} ×${i.count}`).join(', '),
      examples: []
    });
  }
  if (a.repeatedWords.length) {
    out.push({
      title: 'Words used very often',
      detail: a.repeatedWords.map(w => `${q(w.word, 24)} ×${w.count}`).join(', '),
      examples: []
    });
  }
  if (a.monotone) {
    out.push({
      title: 'Even sentence length',
      detail: `${Math.round(a.inBand * 100)}% of sentences are within two words of the average (${a.avgLen.toFixed(1)} words).`,
      examples: []
    });
  }
  if (a.hedges >= 2 && (a.hedges / Math.max(a.words, 1)) * 100 >= 1.5) {
    out.push({ title: 'Heavy hedging', detail: `${a.hedges} hedging words in ${a.words} words.`, examples: [] });
  }
  if (a.passive >= 3 && a.passive / Math.max(a.sentences, 1) >= 0.4) {
    out.push({ title: 'Passive-style wording (rough count)', detail: `${a.passive} “is/was … -ed” patterns.`, examples: [] });
  }
  if (a.flow.length) out.push({ title: 'Paragraph flow', detail: a.flow.join(' '), examples: [] });
  return out.slice(0, 6);
}

/** Before and after numbers for the panel. Counts only; no score of overall quality. */
export function compareWriting(before, after) {
  const A = analyzeWriting(before), B = analyzeWriting(after);
  const extra = a => a.repeatedPhrases.reduce((n, p) => n + (p.count - 1), 0);
  const opens = a => a.repeatedOpenings.reduce((n, o) => n + Math.max(0, o.count - 1), 0);
  return {
    repeatedPhrases: { before: extra(A), after: extra(B) },
    repeatedOpeners: { before: opens(A), after: opens(B) },
    longSentences: { before: A.longSentences.length, after: B.longSentences.length },
    filler: { before: A.filler.total, after: B.filler.total },
    hedges: { before: A.hedges, after: B.hedges },
    readability: { before: A.readability.score, after: B.readability.score }
  };
}
