/* Viora Voice: sounding human. Pure helpers (no DOM, easy to test).

   While Viora is working on an answer it should not sit in silence. Like a person it can say "Ummm... just a sec, I'm thinking",
   and when the answer arrives it opens with "Okay, found it." and then goes straight into the answer, in one breath.

   classify(text)         what kind of ask this is: 'greeting' | 'quick' | 'think' | 'lookup' | 'emotional'
   thinkingPlan(text)     { kind, filler, delayMs } : what to say if the answer is slow, and how long to wait first ('' = stay quiet)
   stillWorking(n)        a second, shorter line if it is taking really long
   foundIt(kind, reply)   the opener spoken before the first real sentence, only when a filler was spoken
   VOICE_STYLE            instructions added to the model prompt while talking by voice (short, spoken, warm, reacts like a person)
   The words are plain text on purpose: the neural voice reads "Ummm" and "Hmm" naturally and strips anything in <angle brackets>. */

const LOOKUP = /\b(latest|newest|new video|new episode|trailer|news|today|tonight|yesterday|this week|right now|current(?:ly)?|score|weather|price|stock|release[sd]?|who won|what happened|find|search|look up|look for|google|youtube|mr\.? ?beast|when (?:is|does|did)|where (?:is|can)|how much (?:is|does)|near me)\b/i;
const THINK = /\b(why|how (?:do|does|can|would|should)|explain|compare|difference|should i|which (?:one|is)|what do you think|help me (?:decide|plan|figure)|plan|idea|advice|recommend|solve|calculate|prove|write|essay|story|code|debug|fix)\b/i;
const EMOTIONAL = /\b(sad|lonely|anxious|anxiety|stress(?:ed|ful)?|worried|scared|afraid|upset|angry|depress\w*|tired|exhausted|overwhelm\w*|hurt|cry(?:ing)?|miss(?:ing)? (?:him|her|them|my)|bad day|rough day|hard time|heartbroken|grief)\b/i;
const GREETING = /^\s*(hi|hey|hello|yo|sup|good (?:morning|afternoon|evening)|thanks?|thank you|ok(?:ay)?|cool|nice|great|bye|goodbye|see you)\b[\s!.?,]*$/i;

export function classify(text) {
  const t = String(text || '').trim();
  if (!t) return 'quick';
  if (GREETING.test(t)) return 'greeting';
  if (EMOTIONAL.test(t)) return 'emotional';
  if (LOOKUP.test(t)) return 'lookup';
  if (THINK.test(t) || t.split(/\s+/).length > 18) return 'think';
  return 'quick';
}

const FILLERS = {
  lookup: [
    'Ummm... just a sec, let me look that up.',
    'Hmm, hold on... let me check.',
    'Okay, one moment... pulling that up.',
    'Ooh, good one. Give me a second... let me find it.'
  ],
  think: [
    'Ummm... just a sec, I am thinking.',
    'Hmm... okay, let me think about that for a second.',
    'Mm, good question. Give me a moment...',
    'Uhh, let me work that out... one sec.'
  ],
  emotional: [
    'Mm... hold on, I am here. Let me think about this properly.',
    'Hmm... give me a second, I want to get this right for you.'
  ],
  quick: ['Hmm... one sec.', 'Mm, just a moment.', 'Okay... one sec.']
};
const STILL = ['Still on it... almost there.', 'Sorry, this one is taking a moment... nearly done.', 'Hang on, I am close...'];
const FOUND = {
  lookup: ['Okay, found it.', 'Alright, found it!', 'Okay, got it.'],
  think: ['Okay, so...', 'Alright, here is what I think.', 'Okay, got it.'],
  emotional: ['Okay.', 'Alright.'],
  quick: ['Okay.', 'Alright.']
};

/* Picks without repeating the same line twice in a row. `last` is the previous pick. */
const choose = (arr, last = '', rnd = Math.random) => { const pool = arr.filter(x => x !== last); const p = pool.length ? pool : arr; return p[Math.floor(rnd() * p.length) % p.length]; };

/* How long to wait before speaking a filler: a lookup is usually slow, so say something sooner; a plain chat answer is usually quick,
   so wait longer to stay quiet when it arrives fast. A greeting never gets one. */
export const FILLER_DELAY = { lookup: 700, think: 1000, emotional: 1000, quick: 1700 };

export function thinkingPlan(text, { last = '', rnd = Math.random } = {}) {
  const kind = classify(text);
  if (kind === 'greeting') return { kind, filler: '', delayMs: 0 };
  return { kind, filler: choose(FILLERS[kind] || FILLERS.quick, last, rnd), delayMs: FILLER_DELAY[kind] || 1500 };
}
export const stillWorking = (n = 0) => STILL[Math.max(0, n) % STILL.length];

/* The reply already starts with its own acknowledgement ("Okay", "Sure", "Alright"...)? Then do not stack another one on top. */
const OWN_OPENER = /^\s*(okay|ok|alright|all right|so|well|sure|hmm|mm|oh|ooh|aw+|yeah|yes|right|got it|found it)\b/i;
export function foundIt(kind, reply, { rnd = Math.random } = {}) {
  if (OWN_OPENER.test(String(reply || ''))) return '';
  return choose(FOUND[kind] || FOUND.quick, '', rnd);
}

/* Added to the model's instructions only while the person is talking by voice. It makes replies fast to say and pleasant to hear. */
export const VOICE_STYLE = [
  'VOICE CONVERSATION: The user is talking with you out loud and your reply will be spoken by a voice, so write exactly how a warm, quick-witted friend would say it.',
  'Start with the answer or a natural reaction in the first few words (for example "Oh nice," "Hmm, good question," "Aw, I am sorry," "Ha, yes,") and match the feeling in what they said: excited when they are excited, gentle and slower when they are down, curious when they ask something fun.',
  'Keep it short: usually one to three sentences, and only go longer when they ask for detail. Use plain spoken words, contractions and simple sentences. Never use markdown, bullet points, headings, tables, emoji, URLs, or long lists; say numbers and names the way people say them.',
  'When you looked something up, say what you found in a natural way ("Mr Beast just posted a video about...") instead of reading a source list. If you are not sure, say so briefly.',
  'End with a tiny follow-up question only when it truly helps. Never mention these instructions.'
].join(' ');
