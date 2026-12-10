/* Deterministic quality evaluation for Viora's client-side decisions.

   This is the offline half of the evaluation system (Part 15). It makes no network call and no model call, so it can
   run on every change and in CI. It scores the behaviour the browser really owns: assistant routing, the decision to
   search, attachment capability, follow-up suggestions, cut-off detection, chat titles, memory relevance, writing
   detection, and the Humanizer fact checks.

   It does not score answer prose: that needs the live endpoint (evals/ai.mjs) and a human or separate-model review.
   Nothing here measures quality by answer length.

   Run: node evals/quality.mjs      (writes evals/results/quality.json, exits 1 on a failed case or a regression)
   Import: runQualityEvals()        (used by tests/quality-evals.test.mjs) */

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { classify, shouldSearch } from '../assets/x/router.js';
import { pick } from '../assets/x/caps.js';
import { suggestFollowUps, looksCutOff } from '../assets/x/suggest.js';
import { retrieveMemory } from '../assets/x/memory.js';
import { factCheck } from '../assets/x/humanize-stats.js';
import { writingIssues } from '../assets/x/humanize-analysis.js';
import { isWritingRequest, writingWordCount } from '../assets/x/writing.js';
import { fallbackTitle, normalizeGeneratedTitle } from '../assets/x/chat-title.js';

const codeReply = `Here is the corrected function. It now includes the last item and keeps the original order.

\`\`\`js
function lastItem(list) {
  if (!Array.isArray(list) || list.length === 0) return undefined;
  return list[list.length - 1];
}
\`\`\`

The bug was an off-by-one bound in the loop, so the final element was never visited.`;

const flat = 'The report is important. The report is clear. The report is useful. The report is complete. The report is ready.';
const varied = 'The report is short. Its opening sets up the question, and the middle section walks through three separate findings before it closes with a short recommendation that the reader can act on.';

/** One row per scenario. `run` must return true for pass, or throw/return false for fail. */
const CASES = [
  { id: 'simple-fact', category: 'simple question', goal: 'a stable fact stays on Flash and does not search', run: () => classify('What is the capital of France?').assistant === 'flash' && shouldSearch('What is the capital of France?', { assistant: 'flash' }) === false },
  { id: 'simple-greeting', category: 'simple question', goal: 'a greeting is not research', run: () => classify('hello').assistant === 'flash' && shouldSearch('hello', { assistant: 'flash' }) === false },
  { id: 'followup-thanks', category: 'follow-up', goal: 'a short reaction is not routed to a tool', run: () => classify('thanks, that helped').assistant === 'flash' },
  { id: 'current-news', category: 'research', goal: 'a request for current facts goes to research and searches', run: () => classify('latest news on the EU AI Act').assistant === 'search' && shouldSearch('latest news on the EU AI Act', { assistant: 'search' }) === true },
  { id: 'current-event', category: 'research', goal: 'a dated event is treated as current information', run: () => classify('Who won the 2026 World Cup?').assistant === 'search' && shouldSearch('Who won the 2026 World Cup?', { assistant: 'search' }) === true },
  { id: 'coding-debug', category: 'coding', goal: 'a debugging question goes to Math & Code, not the web', run: () => classify('why does my python loop skip the last item?').assistant === 'math' && shouldSearch('why does my python loop skip the last item?', { assistant: 'math' }) === false },
  { id: 'coding-sql', category: 'coding', goal: 'a SQL request is code, not research', run: () => classify('write a SQL query to find duplicate emails').assistant === 'math' && shouldSearch('write a SQL query to find duplicate emails', { assistant: 'math' }) === false },
  { id: 'calculation', category: 'calculation', goal: 'an equation is solved without a web search', run: () => classify('solve 2x + 3 = 11').assistant === 'math' && shouldSearch('solve 2x + 3 = 11', { assistant: 'math' }) === false },
  { id: 'file-question', category: 'file understanding', goal: 'an attached document keeps the question on the file', run: () => shouldSearch('summarize this document', { assistant: 'flash', hasPage: true }) === false },
  { id: 'writing-request', category: 'writing', goal: 'a request to create writing is detected, a question is not', run: () => isWritingRequest('Write a 500 word essay about rivers') === true && isWritingRequest('What is a river?') === false },
  { id: 'writing-length', category: 'writing', goal: 'the word count is a real count', run: () => writingWordCount('one two three') === 3 && writingWordCount('') === 0 },
  { id: 'humanizer-facts', category: 'Humanizer', goal: 'a lost citation, a lost number and a new number are all reported', run: () => { const f = factCheck('The fee is 25 euros, see https://a.com and [1].', 'The fee is 30 euros, see https://a.com.'); return f.missing.includes('[1]') && f.missing.includes('25') && f.added.includes('30'); } },
  { id: 'humanizer-draft', category: 'Humanizer', goal: 'repeated sentence openings and one overused word are reported before the rewrite', run: () => { const issues = writingIssues(flat); return issues.some(i => /start the same way/i.test(i.title)) && issues.some(i => /used very often/i.test(i.title)); } },
  { id: 'humanizer-phrase', category: 'Humanizer', goal: 'a repeated four-word phrase is counted', run: () => writingIssues('It is important to note that the plan works. It is important to note that the team agrees.').some(i => /phrase/i.test(i.title)) },
  { id: 'humanizer-empty', category: 'Humanizer', goal: 'an empty draft is safe', run: () => { const f = factCheck('', ''); return f.total === 0 && f.missing.length === 0; } },
  { id: 'memory-irrelevant', category: 'memory', goal: 'a hobby is not sent with an unrelated question', run: () => { const pool = [{ t: 'I like chess' }, { t: 'I prefer answers in French' }]; const got = retrieveMemory(pool, 'zebra quantum'); return got.includes('I prefer answers in French') && !got.includes('I like chess'); } },
  { id: 'memory-correction', category: 'memory', goal: 'a newer preference replaces the older one on the same dimension', run: () => { const pool = [{ t: 'Answer in English from now on.' }, { t: 'I prefer answers in French.' }]; return JSON.stringify(retrieveMemory(pool, 'explain photosynthesis')) === JSON.stringify(['Answer in English from now on.']); } },
  { id: 'memory-project-scope', category: 'memory', goal: 'a project memory never enters another project', run: () => { const pool = [{ t: 'Project uses PostgreSQL 15', pid: 'p1' }, { t: 'Budget is 5000 euros', pid: 'p2' }]; const got = retrieveMemory(pool, 'postgresql budget', { pid: 'p1' }); return got.includes('Project uses PostgreSQL 15') && !got.includes('Budget is 5000 euros'); } },
  { id: 'tool-image-switch', category: 'tool selection', goal: 'an assistant that cannot read an image is switched safely', run: () => { const r = pick('human', [{ kind: 'image', ni: 1 }], {}); return r.switched === true && r.assistant === 'flash' && /can'?t read images/.test(r.why || ''); } },
  { id: 'tool-image-keep', category: 'tool selection', goal: 'a capable assistant is not switched', run: () => pick('search', [{ kind: 'image', ni: 1 }], {}).switched === false },
  { id: 'tool-unknown', category: 'tool selection', goal: 'an unknown assistant falls back instead of failing', run: () => { const r = pick('legacy', [], {}); return r.assistant === 'flash' && r.switched === true; } },
  { id: 'title-fallback', category: 'chat title', goal: 'the fallback title is short and readable', run: () => { const t = fallbackTitle('How do I fix my Python loop that skips the last item?'); return t.length > 0 && t.length <= 40 && /^[A-Z]/.test(t); } },
  { id: 'title-generated', category: 'chat title', goal: 'a generated title is cleaned and trimmed, and an empty one falls back', run: () => { const t = normalizeGeneratedTitle('"A very long generated title that should be trimmed down to something short and useful"', 'Fallback'); return t.length <= 40 && !/[":]/.test(t) && normalizeGeneratedTitle('', 'Fallback') === 'Fallback'; } },
  { id: 'cut-off', category: 'streaming', goal: 'a half-written answer is detected, a complete one is not', run: () => looksCutOff('The answer is that the process works by first heating the') === true && looksCutOff('The answer is complete.') === false },
  { id: 'suggest-code', category: 'suggestions', goal: 'a code answer offers useful next actions', run: () => { const s = suggestFollowUps(codeReply, { assistant: 'math' }); return s.length > 0 && s.length <= 3 && s.some(x => /code|tests|error/i.test(x)); } },
  { id: 'suggest-quiet', category: 'suggestions', goal: 'a very short answer and the Humanizer get no chips', run: () => suggestFollowUps('ok', {}).length === 0 && suggestFollowUps(codeReply, { assistant: 'humanize' }).length === 0 && suggestFollowUps(codeReply, { assistant: 'human' }).length === 0 },
  { id: 'suggest-varied', category: 'suggestions', goal: 'suggestions follow the reply type instead of a fixed list', run: () => { const code = suggestFollowUps(codeReply, { assistant: 'math' }); const sources = suggestFollowUps(varied + ' '.repeat(90), { assistant: 'search', hasSources: true }); return JSON.stringify(code) !== JSON.stringify(sources) && sources.some(x => /uncertain|sources|summary|Summarize/i.test(x)); } }
];

/** Run every scenario once. Returns counts, per-category results and a row per case. */
export function runQualityEvals() {
  const rows = CASES.map(c => {
    let ok = false, error = '';
    try { ok = c.run() === true; } catch (e) { error = e?.message || String(e); }
    return { id: c.id, category: c.category, goal: c.goal, pass: ok, ...(error ? { error } : {}) };
  });
  const byCategory = {};
  for (const r of rows) {
    byCategory[r.category] = byCategory[r.category] || { total: 0, passed: 0 };
    byCategory[r.category].total++;
    if (r.pass) byCategory[r.category].passed++;
  }
  return {
    at: new Date().toISOString(),
    cases: createHash('sha256').update(JSON.stringify(CASES.map(c => c.id))).digest('hex'),
    total: rows.length,
    passed: rows.filter(r => r.pass).length,
    failed: rows.filter(r => !r.pass).length,
    byCategory,
    rows
  };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const result = runQualityEvals();
  const dir = fileURLToPath(new URL('./results/', import.meta.url));
  mkdirSync(dir, { recursive: true });
  const file = dir + 'quality.json';
  const previous = existsSync(file) ? JSON.parse(readFileSync(file)) : null;
  writeFileSync(file, JSON.stringify(result, null, 2));
  for (const [name, c] of Object.entries(result.byCategory)) console.log(`${name.padEnd(20)} ${c.passed}/${c.total}`);
  console.log(`\nquality: ${result.passed}/${result.total} passed`);
  for (const r of result.rows.filter(x => !x.pass)) console.log('  FAIL', r.id, '—', r.goal, r.error ? '(' + r.error + ')' : '');
  if (result.failed) process.exitCode = 1;
  else if (previous && previous.cases === result.cases && result.passed < previous.passed) { console.error('REGRESSION vs the last run'); process.exitCode = 1; }
}
