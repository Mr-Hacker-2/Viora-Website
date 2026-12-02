/* Follow-up response validation, conservative fallback suggestions, and the "Continue" decision. */

const MAX = 4;
const has = (re, t) => re.test(t);
const STOP_WORDS = new Set('a an and are as at be but by for from how i in is it me of on or that the this to we what why with you your'.split(' '));
const VAGUE = /^(?:anything else|continue|go on|give me a concrete example|explain it more simply|tell me more|what else|what should i do next)$/i;

function normalizedSuggestion(value) {
  return String(value || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function overlaps(a, b) {
  const left = normalizedSuggestion(a), right = normalizedSuggestion(b);
  if (!left || !right) return false;
  if (left === right || left.includes(right) || right.includes(left)) return true;
  const aWords = new Set(left.split(/\s+/).filter(word => word.length > 2 && !STOP_WORDS.has(word)));
  const bWords = new Set(right.split(/\s+/).filter(word => word.length > 2 && !STOP_WORDS.has(word)));
  if (!aWords.size || !bWords.size) return false;
  const common = [...aWords].filter(word => bWords.has(word)).length;
  return common / (aWords.size + bWords.size - common) >= 0.68;
}

/** Parse a JSON response, including a fenced JSON object, without accepting arbitrary prose. */
export function parseFollowUpPayload(raw) {
  let value = raw;
  if (typeof raw === 'string') {
    let text = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    const start = text.indexOf('{'), end = text.lastIndexOf('}');
    if (start >= 0 && end > start) text = text.slice(start, end + 1);
    try { value = JSON.parse(text); } catch { return null; }
  }
  return value && typeof value === 'object' ? value : null;
}

/** Parse and validate the model's structured suggestion response. */
export function parseFollowUpSuggestions(raw, { previous = [] } = {}) {
  const value = parseFollowUpPayload(raw);
  if (!value) return [];
  const candidates = Array.isArray(value) ? value : value && value.suggestions;
  if (!Array.isArray(candidates)) return [];
  const excluded = Array.isArray(previous) ? previous.filter(item => typeof item === 'string') : [];
  const out = [];
  for (const candidate of candidates) {
    if (typeof candidate !== 'string') continue;
    const suggestion = candidate.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').replace(/\s+/g, ' ').trim();
    const words = suggestion.split(/\s+/);
    if (suggestion.length < 10 || suggestion.length > 100 || words.length < 2 || words.length > 16
      || /[\r\n<>]/.test(suggestion) || /https?:\/\//i.test(suggestion) || VAGUE.test(normalizedSuggestion(suggestion))) continue;
    if (out.some(item => overlaps(item, suggestion)) || excluded.some(item => overlaps(item, suggestion))) continue;
    out.push(suggestion);
    if (out.length === MAX) break;
  }
  return out.length >= 2 ? out : [];
}

/** True when the answer looks like it stopped halfway: an open code block, or the last line ends mid-sentence. */
export function looksCutOff(text) {
  const t = String(text || '').trimEnd();
  if (t.length < 40) return false;
  if ((t.match(/```/g) || []).length % 2 === 1) return true;
  const last = t.split('\n').pop().trim();
  if (!last || /^(?:[-*•]|\d+[.)])\s*$/.test(last)) return false;
  if (/[.!?…:)\]}"'”’`*|>\p{Extended_Pictographic}]$/u.test(last)) return false; // a sentence, a list item, a table row, a closing mark or an emoji
  if (/^(?:[-*•]|\d+[.)])\s+\S{1,40}$/.test(last)) return false; // a short list item such as "- Paris"
  if (/^#{1,6}\s/.test(last)) return false;                       // a heading
  return /[\p{L}\p{N},;]$/u.test(last) && last.split(/\s+/).length >= 4;
}

/** Message the Continue button sends. */
export const CONTINUE_PROMPT = 'Continue exactly where your last answer stopped. Do not repeat what you already wrote.';

/** Conservative local fallback prompts. Returns [] where a follow-up would be noise. */
export function suggestFollowUps(reply, { assistant = 'flash', userText = '', hasSources = false } = {}) {
  const t = String(reply || '').trim();
  if (t.length < 80) return [];
  if (assistant === 'human' || assistant === 'humanize') return [];
  const out = [];
  const add = s => { if (s && !out.includes(s) && out.length < MAX) out.push(s); };
  const code = has(/```[\w+-]*\n[\s\S]{20,}?```/, t);
  const math = has(/\$\$[\s\S]+?\$\$|\\\(|\\frac|\\sqrt|(?:^|\n)\s*(?:solve|compute|calculate)\b/i, t) || (assistant === 'math' && !code);
  const steps = has(/(?:^|\n)\s*1[.)]\s+\S[\s\S]*\n\s*2[.)]\s+\S/, t);
  const table = has(/\n\|.+\|\n\|[\s:|-]+\|/, t);
  const long = t.length > 1400;
  const askedCompare = has(/\b(?:vs\.?|versus|compare|difference between)\b/i, userText);
  if (code) { add('Explain this code line by line'); add('Add error handling and edge cases'); add('Write tests for it'); }
  else if (math) { add('Check this answer another way'); add('Show a similar practice problem'); add('Explain the key step more simply'); }
  else if (hasSources) { add('Summarize the key points from the sources'); add('What is still uncertain or disputed?'); add('Find newer or more sources'); }
  else if (steps) { add('What could go wrong at each step?'); add('Turn this into a checklist'); }
  else if (table || askedCompare) { add('Which one would you pick, and why?'); add('Summarize this in two sentences'); add('Explain which criteria matter most for choosing'); }
  else if (long) { add('Summarize this in 3 bullet points'); add('What are the main caveats?'); }
  else return [];
  return out.slice(0, MAX);
}
