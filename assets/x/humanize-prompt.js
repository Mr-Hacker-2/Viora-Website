/* Humanizer: extra editing instructions that sit on top of style / mode / strength / complexity (built in app.html's hzSend).
   Pure functions, so they can be tested without a browser. Nothing here invents content: every guide says "keep the facts". */

/* What kind of text is this? Used only to pick the right conventions; the purpose of the text never changes. */
const KINDS = [
  ['email', /^\s*(subject:|dear \w+|(?:hi|hello|hey) \w+,)|\b(best regards|kind regards|sincerely|thanks in advance|looking forward to hearing|please find attached)\b/i, 'an email: keep the greeting and sign-off, and keep the request, deadlines and next steps clear'],
  ['academic', /\b(abstract|methodology|hypothesis|literature review|et al\.|furthermore|empirical|thesis statement|in this (?:paper|essay|study)|this study)\b|\(\w+,? (?:et al\.,? )?\d{4}\)/i, 'academic writing: keep the formal register, terminology, hedging and citations exactly'],
  ['social', /(^|\s)[#@]\w+|\b(lol|omg|tbh|imo|thread|retweet)\b/i, 'a social media post: keep it short and direct, and keep every hashtag and mention unchanged'],
  ['assignment', /\b(question \d+|answer:|assignment|homework|in conclusion|to conclude|the topic of)\b/i, 'a school essay or assignment: keep a credible student voice and the original argument and structure'],
  ['professional', /\b(stakeholders?|deliverables?|q[1-4]\b|kpis?|roadmap|per our|proposal|quarterly|invoice|synergy|action items?)\b/i, 'a professional document: keep it polished and direct, with the same commitments and figures'],
  ['chat', /^(?:[^.!?\n]{0,120}[.!?]?\s*){1,3}$/, 'a short conversational message: keep it brief and natural']
];
export function detectContext(text) {
  const t = String(text || '').trim(); if (!t) return { kind: 'general', guide: '' };
  const words = t.split(/\s+/).length;
  for (const [kind, re, guide] of KINDS) {
    if (kind === 'chat' ? (words <= 45 && re.test(t)) : re.test(t)) return { kind, guide };
  }
  return { kind: words > 400 ? 'article' : 'general', guide: words > 400 ? 'a long article or explanation: keep every section and its order' : '' };
}

export const TONES = {
  keep: '',
  friendly: 'Tone: friendly and approachable.',
  confident: 'Tone: confident and direct; remove hedging only where the source is not actually uncertain.',
  formal: 'Tone: formal and respectful, without stiff or inflated wording.',
  warm: 'Tone: warm and considerate.',
  neutral: 'Tone: neutral and matter-of-fact.'
};
export const LENGTHS = {
  keep: '',
  shorter: 'Length: make it roughly 20 to 30 percent shorter by cutting filler and repetition only; keep every fact, name, number and qualification.',
  longer: 'Length: expand it modestly (about 20 to 30 percent) by clarifying and connecting ideas that are already there; add no new facts, examples, numbers or claims.'
};

/* Habits that make a rewrite read as machine-written. Left out on purpose: adding examples or numbers (that invents facts)
   and cutting hedges (that changes how certain the writer is). */
export const NATURAL_RULES = [
  'Vary sentence length: let some short sentences sit among longer ones, without chopping ideas apart.',
  'Vary sentence openings too: do not start several sentences in a row with the same word.',
  'Let paragraph lengths differ; a generated answer tends to give every paragraph the same size.',
  'Replace stock words such as delve, crucial, robust, seamless, leverage, tapestry and realm with the plain word the writer would use.',
  'Drop stock transitions such as Moreover, Furthermore and Additionally when the sentences already connect.',
  'Do not end with a recap or a closing remark that the draft does not have.',
  'Do not default to groups of three, to "not only X but also Y", or to "not just X, it is Y" framings.',
  'Use the verb instead of a noun phrase: "make a decision" becomes "decide".',
  'Prefer commas and full stops to em dashes and semicolons.',
  'Rebuild a stiff sentence around who did what, with a plain verb, instead of swapping words for synonyms.',
  'Delete throat-clearing openers such as "In today\'s world" or "It is important to note that" and start with the point.',
  'Use contractions where the style is not formal.',
  'Copy quoted text word for word.'
].join(' ');
/* The 5th grade style. Patterns taken from scored Grade 5 work samples (Oregon Department of Education); no student's text is copied. */
export const GRADE5_GUIDE = [
  'Write the way a 5th grader writes: everyday words, mostly short simple sentences, and some that run on, joined with "and" or "so".',
  'Start several sentences the same way, such as "The", "It", "Also" or "I think", and use plain transitions such as "Then" or "In conclusion".',
  'Include a few believable mistakes, about two or three per paragraph: a missing comma or period, a missed capital at the start of a sentence, a repeated word, or a mix-up such as "there" and "their".',
  'Keep it readable, and keep every fact, name, number and quotation correct. These mistakes are intended, so leave them in during any final check.'
].join(' ');
/* The middle school style. Patterns from scored Grade 7 work samples (Oregon Department of Education); no student's text is copied. */
export const MIDDLE_GUIDE = [
  'Write the way a middle school student writes: clear everyday words, with a few topic words from the draft.',
  'Mix short, plain sentences with some long ones that pack several ideas together, and let some sentences open the same way, such as "This can" or "They".',
  'Use simple transitions such as "also", "for example" and "another example", not formal ones.',
  'Include a few believable mistakes, about one or two per paragraph: a missing comma after an opening "If" or "When", a run-on sentence, or an occasional misspelling.',
  'Keep every fact, name, number and quotation correct. These mistakes are intended, so leave them in during any final check.'
].join(' ');
const STUDENT_GUIDES = { grade5: GRADE5_GUIDE, middle: MIDDLE_GUIDE };
const LIGHT_MODES = ['light', 'grammar', 'voice'];

/* extraGuides -> one string appended to the Humanizer request ('' when nothing extra is on). */
export function extraGuides({ text = '', tone = 'keep', length = 'keep', preserve = true, grammar = true, simplify = false, mode = 'standard', style = '' } = {}) {
  const ctx = detectContext(text), out = [];
  const student = mode === 'grammar' ? '' : STUDENT_GUIDES[style] || '';
  // The other guides tell the model to hold on to the draft's wording and register, which cancels a student style.
  if (ctx.guide && !student) out.push('The text looks like ' + ctx.guide + '. Do not change its purpose.');
  if (TONES[tone] && !student) out.push(TONES[tone]);
  if (LENGTHS[length]) out.push(LENGTHS[length]);
  if (student) out.push('Rewrite every sentence in the student voice. Swap grown-up words and long polished phrasing for ones the student would use, while keeping the meaning.');
  else out.push(preserve ? 'Preserve the original meaning strictly: if a change might alter what is claimed, keep the original wording.' : 'You may reorganise ideas more freely, but never change facts.');
  if (student) out.push(student);
  else out.push(grammar ? 'Also fix any grammar, spelling and punctuation errors.' : 'Leave grammar and punctuation as written unless a sentence is unclear.');
  if (simplify && !student) out.push('Simplify: replace complicated words and long sentences with plain ones, keeping technical terms that carry meaning.');
  if (!student && !LIGHT_MODES.includes(mode)) out.push(NATURAL_RULES); // minimal-edit modes keep the writer's own habits
  out.push('Always return the complete rewritten text, never a summary, a partial section or an explanation.');
  return out.join(' ') + ' ';
}
