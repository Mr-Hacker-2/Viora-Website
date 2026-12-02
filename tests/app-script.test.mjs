import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('the app inline module parses before the chat UI can initialize', async () => {
  const html = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  const start = html.indexOf('<script type="module">');
  const end = html.indexOf('</script>', start);
  assert.notEqual(start, -1, 'app.html must include its chat module');
  assert.notEqual(end, -1, 'the chat module must be closed');

  // Browser-only imports precede the IIFE. Compile without executing browser code.
  const body = html.slice(start + '<script type="module">'.length, end);
  const iife = body.indexOf('(() => {');
  assert.notEqual(iife, -1, 'the chat module must initialize its app IIFE');
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  assert.doesNotThrow(() => new AsyncFunction(body.slice(iife)));
});

test('planner commands use the authenticated Planner service', async () => {
  const html = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  assert.match(html, /function isPlannerChatRequest\(text\)/);
  assert.match(html, /if \(!selectedHumanizer && isPlannerChatRequest\(text\)\)/);
  assert.match(html, /\/api\/planner\/assistant/);
  assert.match(html, /\/api\/planner\/assistant\/confirm/);
});

test('login offers Google (which verifies the email) and email + password', async () => {
  const html = await readFile(new URL('../login.html', import.meta.url), 'utf8');
  const auth = await readFile(new URL('../assets/app.js', import.meta.url), 'utf8');
  assert.match(html, /id="auth-email"[^>]*type="email"[^>]*required/);
  assert.match(html, /Sign in with Google, or with your email and password/);
  assert.match(auth, /googleUrl\(mode, termsAccepted = false, personalIntelOptIn = false, autoApproveStrong = false\)/);
  assert.match(auth, /Auth\.googleUrl\(mode\(\), consent\.checked, !!/);
});

test('Pro Search exposes real Quick and Deep modes and streams server activity into progress', async () => {
  const html = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  assert.match(html, /id="research-mode"[^>]*aria-label="Research depth"/);
  assert.match(html, /<option value="quick">Quick Search<\/option><option value="deep">Deep Research<\/option>/);
  assert.match(html, /researchMode: a === 'search' \? researchDepth : 'quick'/);
  assert.match(html, /researchRequestId: web2 \? researchRequestId : undefined/);
  assert.match(html, /API \+ '\/api\/progress\?id='/);
  assert.match(html, /m\.research\.queryCount/);
  assert.match(html, /m\.research\?\.outcome === 'sources_retrieved'/);
  assert.match(html, /m\.research\?\.outcome === 'zero_results'/);
  assert.match(html, /m\.research\?\.outcome === 'irrelevant_results'/);
  assert.match(html, /m\.research\?\.pageFetchOutcome === 'failed'/);
  assert.match(html, /Web search failed: '\s*\+\s*String\(m\.research\.error/);
  assert.match(html, /m\.research\.sourceAnalysisStatus = outcome === 'done' \? 'completed' : 'incomplete'/);
  assert.match(html, /if \(Array\.isArray\(e\.viora_sources\)\)/);
  assert.match(html, /AI provider did not complete the answer/);
  assert.match(html, /const canResearch = !humanizerOnly && web && !!A\[eff\]\.web/);
  assert.match(html, /webEnabled: web2/);
  assert.match(html, /const web2 = !humanizerOnly && !!\(A\[a\]\.web && web\)/);
  assert.match(html, /const verifyAnswer = useWeb \|\| eff === 'search'/);
});

test('research report copy and Markdown export include source status and evidence limits', async () => {
  const html = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  assert.match(html, /function researchReport\(c, index\)/);
  assert.match(html, /Page retrieved/);
  assert.match(html, /Search snippet only/);
  assert.match(html, /Claim support was not independently verified/);
  assert.match(html, /Sources provided for analysis/);
  assert.match(html, /Search queries: '\s*\+\s*m\.research\.queries\.join/);
  assert.match(html, /Page retrieval outcome: '\s*\+\s*m\.research\.pageFetchOutcome/);
  assert.match(html, /data-export/);
  assert.match(html, /text\/markdown;charset=utf-8/);
});

test('conversation titles use the completed first exchange through a non-blocking fast AI path', async () => {
  const html = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  assert.match(html, /fallbackTitle\(text/);
  assert.match(html, /if \(shouldGenerateTitle\(c\)\) void generateConversationTitle\(c, outcome === 'done'/);
  assert.doesNotMatch(html, /await generateConversationTitle\(c/);
  const send = html.slice(html.indexOf('async function send(text)'), html.indexOf('async function generateConversationTitle(c, completed = null)'));
  assert.ok(send.indexOf('T.finish(tr, outcome)') < send.indexOf('void generateConversationTitle(c, outcome'));
  assert.match(html, /max_tokens: withFollowUps \? 300 : 48, temperature: 0\.2/);
  assert.match(html, /finishTitleGeneration\(c, titleRaw, fallback\)/);
  assert.match(html, /titleGenerationStarted = true/);
  assert.match(html, /const titleMessages = withFollowUps\s+\? \[\{ role: 'user', content: JSON\.stringify\(followUpContext\.input\) \}\]/);
});

test('chat history supports manual names, persistence, switching, and title search', async () => {
  const html = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  assert.match(html, /data-rename=/);
  assert.match(html, /renameConversation\(c, value\)/);
  assert.match(html, /\.sh-chat\[data-id\]/);
  assert.match(html, /JSON\.stringify\(\{ chats, data: D \}/);
  assert.match(html, /const titleMatch = String\(x\.title \|\| ''\)\.toLowerCase\(\)\.includes\(filter\)/);
});

test('a streamed reply cannot repaint a different conversation after switching chats', async () => {
  const html = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  const send = html.slice(html.indexOf('async function send(text)'), html.indexOf('async function generateConversationTitle(c)'));
  assert.match(send, /paint = \(\) => \{ if \(chat\(\) !== c\) return;/);
});

test('message editing has a cancel state and replaces only the selected latest turn', async () => {
  const html = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  assert.match(html, /data-edit-user=/);
  assert.match(html, /historyBeforeEditedTurn\(c\.messages, edited\.index\)/);
  assert.match(html, /id="edit-banner"[^>]*hidden/);
  assert.match(html, /#edit-cancel'\)\.onclick/);
});

test('response copy does not intercept code-block copy buttons and has a clipboard fallback', async () => {
  const html = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  assert.match(html, /e\.target\.closest\('\.msg-act\[data-copy\]'\)/);
  assert.match(html, /async function copyText\(text\)/);
  assert.match(html, /document\.execCommand\('copy'\)/);
});

test('writing requests render the actual response in a document with functional actions', async () => {
  const html = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  const writing = await readFile(new URL('../assets/x/writing.js', import.meta.url), 'utf8');
  assert.match(html, /import \{ isWritingRequest, writingPresentation, writingWordCount, WRITING_GUIDANCE \}/);
  assert.match(html, /writing: writingIntent/);
  assert.match(html, /context\.instructions = \[context\.instructions, WRITING_GUIDANCE\]/);
  assert.match(html, /writingPresentation\(m\.content \|\| ''\)/);
  assert.match(html, /writingWordCount\(m\.content \|\| ''\)/);
  assert.match(html, /data-writing-copy=/);
  assert.match(html, /copyText\(writingCopyText\(message\)\)/);
  assert.match(html, /## Sources consulted/);
  assert.match(html, /data-writing-select=/);
  assert.match(html, /range\.selectNodeContents\(target\)/);
  assert.match(html, /data-writing-submit=/);
  assert.match(html, /Please revise the writing draft above/);
  assert.match(html, /data-regen/);
  assert.match(writing, /export function isWritingRequest/);
  assert.match(html, /assets\/x\/writing\.css/);
});

test('web-search indicator follows server search progress and keeps real sources visible', async () => {
  const html = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  assert.match(html, /function researchActivity\(trace, step, detail\)/);
  assert.match(html, /'understand', 'queries', 'search', 'review', 'pages', 'sources', 'verify'/);
  assert.match(html, /m\.searching = step === 'search'/);
  assert.match(html, /m\.searching \? '<div class="web-searching" role="status">Searching the web…<\/div>'/);
  assert.match(html, /Generating focused search queries/);
  assert.match(html, /Checking the answer against sources/);
  assert.match(html, /Sources consulted/);
  assert.match(html, /Src\.sourcesBlock\(safeSrcs/);
});

test('completed replies request structured contextual suggestions and chips submit as conversation messages', async () => {
  const html = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  const css = await readFile(new URL('../assets/x/chat-surface.css', import.meta.url), 'utf8');
  assert.match(html, /async function requestFollowUpSuggestions\(input, previous, fallback\)/);
  assert.match(html, /completedResponse: message\.content/);
  assert.match(html, /olderContext: NP\.summarizeHistory/);
  assert.match(html, /previousSuggestions: priorSuggestions/);
  assert.match(html, /web: false, webEnabled: false, max_tokens: 220/);
  assert.match(html, /!message\.providerError/);
  assert.match(html, /message\.research\?\.outcome !== 'failed'/);
  assert.match(html, /parseFollowUpSuggestions\(raw, \{ previous \}\)/);
  assert.match(html, /message\.followups = suggestions/);
  assert.match(html, /Array\.isArray\(m\.followups\) \? m\.followups : \[\]/);
  assert.match(html, /data-fu="\$\{esc\(t\)\}"/);
  assert.match(html, /if \(fu\) \{ if \(!busy\) send\(fu\.dataset\.fu\); return; \}/);
  assert.match(html, /if \(outcome === 'done' && !m\.err\) void generateFollowUpSuggestions/);
  assert.match(html, /const fuList = atEnd && !m\.err && !cutOff && !m\.planner && Array\.isArray\(m\.followups\)/);
  const send = html.slice(html.indexOf('async function send(text)'), html.indexOf('async function generateConversationTitle(c, completed = null)'));
  assert.ok(send.indexOf('T.finish(tr, outcome)') < send.indexOf('void generateFollowUpSuggestions(c, idx, m)'));
  assert.match(css, /\.fu-chip \.i/);
  assert.match(css, /@media \(max-width: 600px\) \{ \.fu-row/);
});
