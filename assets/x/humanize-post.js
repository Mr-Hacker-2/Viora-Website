/* Humanizer clean-up. Models still leak a few tell-tale habits even when told not to:
   a "Here is the rewritten text:" preamble, wrapping quotes, markdown emphasis, and invisible characters.
   This removes them from the displayed plain-text rewrite. It never changes wording beyond that. */
const PREAMBLE = /^\s*(?:(?:sure|certainly|of course|okay|ok)[,!.]?\s*)?(?:here(?:'s|’s| is| are)\b[^\n:]{0,60}\b(?:rewrite|rewritten|rewording|revised|rephrased|version|humanized|humanised)\b[^\n:]{0,40}:|rewritten (?:text|version)\s*:|rewrite\s*:)\s*\n*/i;

export function matchesHumanizerDraft(message, draft) {
  if (!message || message.role !== 'user') return false;
  const content = String(message.content || ''), marker = 'JSON data: ', start = content.lastIndexOf(marker);
  if (start < 0) return false;
  try { return JSON.parse(content.slice(start + marker.length)).draft === String(draft || '').trim(); }
  catch { return false; }
}

export function cleanRewrite(text) {
  let s = String(text ?? '');
  if (!s) return '';
  // Invisible characters (zero-width spaces, joiners, soft hyphens) that break copy-paste and search.
  s = s.replace(/[\u200B-\u200D\u2060\uFEFF\u00AD]/g, '');
  s = s.replace(PREAMBLE, '');
  // Whole answer wrapped in one pair of quotes.
  const wrapped = s.match(/^\s*(["“])([\s\S]+)(["”])\s*$/);
  if (wrapped && !/["“”]/.test(wrapped[2])) s = wrapped[2];
  // Markdown emphasis and headings (this is plain-text output).
  s = s.replace(/\*\*([^*\n]+)\*\*/g, '$1').replace(/(^|[^\w*])\*([^*\n]+)\*(?![\w*])/g, '$1$2').replace(/^#{1,6}\s+/gm, '');
  s = s.replace(/,\s*,/g, ',').replace(/,\s*([.!?])/g, '$1').replace(/[ \t]{2,}/g, ' ');
  return s.trim();
}

/* ---------- Human slips ----------
   People rarely write perfectly: a skipped comma, a missing apostrophe, a common misspelling, a lowercase start.
   addHumanSlips() adds a few of these to a finished rewrite so it reads less machine-polished.
   - Deterministic: the same text and level always give the same result (seeded by the text).
   - Never touches names, capitalised words, numbers, URLs, emails, @handles, #tags, code, citations or quoted text.
   - At most one slip per sentence, and never two of the same kind in a row. */
export const SLIP_LEVELS = { off: 0, few: 100, some: 55, more: 30 }; // roughly one slip per N words

const MISSPELL = {
  definitely: 'definately', receive: 'recieve', received: 'recieved', separate: 'seperate', occasionally: 'occasionaly',
  necessary: 'neccessary', until: 'untill', believe: 'beleive', weird: 'wierd', tomorrow: 'tommorow', government: 'goverment',
  environment: 'enviroment', beginning: 'begining', because: 'becuase', probably: 'probly', basically: 'basicly',
  accommodate: 'accomodate', recommend: 'reccomend', embarrassed: 'embarassed', existence: 'existance', grammar: 'grammer',
  argument: 'arguement', calendar: 'calender', publicly: 'publically', truly: 'truely', really: 'realy', different: 'diffrent',
  interesting: 'intresting', especially: 'especialy', usually: 'usualy', finally: 'finaly', actually: 'actualy', which: 'wich',
  their: 'thier', friend: 'freind', friends: 'freinds', business: 'buisness', across: 'accross', address: 'adress'
};
const CONTRACTIONS = /\b(do|does|did|is|are|was|were|has|have|had|could|would|should|ca|wo)n['’]t\b|\b(it|that|there|what|he|she)['’]s\b|\b(I)['’]m\b|\b(I|you|we|they)['’](ll|ve|re|d)\b/g;
const LOWERABLE = new Set(['The', 'This', 'It', 'So', 'But', 'And', 'Then', 'We', 'They', 'My', 'There', 'That', 'Also', 'Plus', 'Still', 'Anyway', 'Honestly', 'Now', 'Our', 'You', 'Some', 'Most', 'Maybe']);
const SHORT_REPEAT = /\b(the|a|to|and|of|in|it|is|that)\b(?= [a-z])/g;

const hashString = text => { let h = 2166136261; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const prng = seed => () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

function protectedRanges(text) {
  const ranges = [];
  const patterns = [
    /\bhttps?:\/\/\S+|\bwww\.\S+/gi, /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g, /[@#][\w-]+/g, /`[^`\n]*`/g,
    /"[^"\n]{1,400}"|“[^”\n]{1,400}”/g, /\[[^\]\n]*\]|\([^)\n]*\d{4}[^)\n]*\)/g, /[^\s]*\d[^\s]*/g
  ];
  for (const re of patterns) for (const m of text.matchAll(re)) ranges.push([m.index, m.index + m[0].length]);
  return ranges;
}
const overlaps = (ranges, start, end) => ranges.some(([a, b]) => start < b && end > a);

function candidates(text) {
  const out = [];
  const add = (type, start, end, replacement) => out.push({ type, start, end, replacement });
  for (const m of text.matchAll(/\b[a-z]+\b/g)) {
    const word = m[0];
    if (MISSPELL[word]) add('spelling', m.index, m.index + word.length, MISSPELL[word]);
    else if (word.length >= 7 && !/(.)\1/.test(word)) {
      const i = 2 + (hashString(word) % (word.length - 4)); // swap two letters in the middle, never the first or last
      if (word[i] !== word[i + 1]) add('typo', m.index, m.index + word.length, word.slice(0, i) + word[i + 1] + word[i] + word.slice(i + 2));
    }
  }
  for (const m of text.matchAll(/\ba lot\b/g)) add('spelling', m.index, m.index + 5, 'alot');
  for (const m of text.matchAll(CONTRACTIONS)) add('apostrophe', m.index, m.index + m[0].length, m[0].replace(/['’]/, '').replace(/^I(?=m\b)/, 'i'));
  for (const m of text.matchAll(/, (?=(?:and|but|so|or|which|because|though)\b)/g)) add('comma', m.index, m.index + 2, ' ');
  for (const m of text.matchAll(/(^|[.!?]\s+)(However|Also|Still|Honestly|Anyway|Plus|Sadly|Luckily|Basically|Overall|Instead|Meanwhile|Of course|In fact|For example|At first|Later),/g)) {
    const at = m.index + m[1].length + m[2].length; add('comma', at, at + 1, '');
  }
  for (const m of text.matchAll(/([.!?] )([A-Z][a-z]*)\b/g)) {
    if (LOWERABLE.has(m[2])) { const at = m.index + m[1].length; add('lowercase', at, at + 1, m[2][0].toLowerCase()); }
  }
  for (const m of text.matchAll(SHORT_REPEAT)) add('repeat', m.index, m.index + m[0].length, m[0] + ' ' + m[0]);
  const end = text.match(/([a-z])\.\s*$/);
  if (end && !/\n/.test(text.slice(-3))) add('period', end.index + 1, end.index + 2, '');
  return out;
}

/** Returns { text, slips: [{ type, before, after }] }. level: 'off' | 'few' | 'some' | 'more'. */
export function addHumanSlips(input, level = 'few') {
  const text = String(input ?? '');
  const perWords = SLIP_LEVELS[level];
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  if (!perWords || words < 25) return { text, slips: [] };
  const target = Math.max(1, Math.round(words / perWords));
  const rand = prng(hashString(level + '|' + text));
  const blocked = protectedRanges(text);
  const sentenceOf = index => (text.slice(0, index).match(/[.!?](?=\s)/g) || []).length;
  // Heavier-feeling slips are allowed less often; 'repeat' and 'typo' only appear at the higher levels.
  const weight = { comma: 3, apostrophe: 3, spelling: 2, lowercase: 2, typo: level === 'few' ? 0 : 1, repeat: level === 'more' ? 0.5 : 0, period: 1 };
  const pool = candidates(text).filter(c => weight[c.type] > 0 && !overlaps(blocked, c.start, c.end))
    .map(c => ({ ...c, key: rand() ** (1 / weight[c.type]) })).sort((a, b) => b.key - a.key);
  const chosen = [], usedSentences = new Set(), typeCount = {};
  for (const c of pool) {
    if (chosen.length >= target) break;
    const sentence = sentenceOf(c.start);
    if (usedSentences.has(sentence)) continue;
    if ((typeCount[c.type] || 0) >= Math.max(1, Math.ceil(target / 3))) continue;
    if (chosen.some(o => c.start < o.end + 3 && c.end + 3 > o.start)) continue;
    chosen.push(c); usedSentences.add(sentence); typeCount[c.type] = (typeCount[c.type] || 0) + 1;
  }
  let out = text;
  for (const c of [...chosen].sort((a, b) => b.start - a.start)) out = out.slice(0, c.start) + c.replacement + out.slice(c.end);
  return { text: out, slips: chosen.sort((a, b) => a.start - b.start).map(c => ({ type: c.type, before: text.slice(c.start, c.end), after: c.replacement })) };
}
