/* "/" command menu and AI writing actions for the Notebooks editor (a plain <textarea>).
   Type "/" at the start of a line or after a space to open it. Arrow keys + Enter choose, Esc closes. */
const BLOCKS = [
  { id: 'h1', label: 'Heading 1', hint: 'Big section title', kw: 'title header', ins: '# ' },
  { id: 'h2', label: 'Heading 2', hint: 'Section heading', kw: 'header subtitle', ins: '## ' },
  { id: 'ul', label: 'Bullet list', hint: 'Simple list', kw: 'unordered points', ins: '- ' },
  { id: 'ol', label: 'Numbered list', hint: 'Steps in order', kw: 'ordered steps', ins: '1. ' },
  { id: 'todo', label: 'Checklist', hint: 'Things to do', kw: 'todo task check', ins: '- [ ] ' },
  { id: 'table', label: 'Table', hint: '3 columns, 2 rows', kw: 'grid columns', ins: '| Column 1 | Column 2 | Column 3 |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |\n', caret: t => t.indexOf('|  |') + 2 },
  { id: 'quote', label: 'Quote', hint: 'Highlight a line', kw: 'callout blockquote', ins: '> ' },
  { id: 'code', label: 'Code block', hint: 'Fixed-width text', kw: 'snippet', ins: '```\n\n```\n', caret: () => 4 },
];
const AI = [
  { id: 'write', ai: 'write', label: 'Write with Viora', hint: 'Describe it, Viora writes it', kw: 'ai generate draft' },
  { id: 'continue', ai: 'continue', label: 'Continue writing', hint: 'Pick up where you stopped', kw: 'ai more next' },
  { id: 'improve', ai: 'improve', label: 'Improve writing', hint: 'Clearer and better flow', kw: 'ai rewrite polish better' },
  { id: 'fix', ai: 'fix', label: 'Fix spelling and grammar', hint: 'Keeps your wording', kw: 'ai proofread typos' },
  { id: 'shorten', ai: 'shorten', label: 'Make shorter', hint: 'Same point, fewer words', kw: 'ai trim concise' },
  { id: 'expand', ai: 'expand', label: 'Make longer', hint: 'Add detail and examples', kw: 'ai elaborate' },
  { id: 'simplify', ai: 'simplify', label: 'Simplify', hint: 'Plain, easy words', kw: 'ai easier' },
  { id: 'summarize', ai: 'summarize', label: 'Summarize', hint: 'Key points of this text', kw: 'ai tldr summary' },
  { id: 'outline', ai: 'outline', label: 'Make an outline', hint: 'Headings for this topic', kw: 'ai structure plan' },
  { id: 'brainstorm', ai: 'brainstorm', label: 'Brainstorm ideas', hint: 'A list of fresh ideas', kw: 'ai ideas suggest' },
  { id: 'explain', ai: 'explain', label: 'Explain this', hint: 'What it means, simply', kw: 'ai clarify' },
  { id: 'friendly', ai: 'friendly', label: 'Friendlier tone', hint: 'Warmer and more casual', kw: 'ai tone casual' },
  { id: 'formal', ai: 'formal', label: 'More professional tone', hint: 'Polished and formal', kw: 'ai tone business' },
  { id: 'translate', ai: 'translate', label: 'Translate', hint: 'Pick a language', kw: 'ai language spanish french' },
  { id: 'actions', ai: 'actions', label: 'List action items', hint: 'Pull out the to-dos', kw: 'ai tasks todo' }
];
const SYS = 'You are Viora, a writing assistant inside a notes editor. Write in Markdown. Reply with ONLY the text to put in the document: no preamble, no quotes around it, no explanation, no code fence around the whole answer. Keep the language of the input.';
const TASK = {
  write: t => `Write this for the document:\n${t.prompt}` + (t.before ? `\n\nThe document so far, for context:\n${t.before.slice(-3000)}` : ''),
  continue: t => `Continue the document naturally from where it stops. Match its tone and format. Write the next 1 to 3 paragraphs (or next items) only, do not repeat existing text.\n\nDocument:\n${t.before.slice(-6000)}`,
  improve: t => `Improve the clarity and flow of this text. Keep the meaning, facts and Markdown structure.\n\n${t.text}`,
  fix: t => `Fix spelling, grammar and punctuation only. Do not change wording or meaning.\n\n${t.text}`,
  shorten: t => `Make this text about half as long. Keep every key point.\n\n${t.text}`,
  expand: t => `Expand this text with useful detail and examples. Keep its tone and structure.\n\n${t.text}`,
  simplify: t => `Rewrite this in plain, simple words anyone can follow. Keep the meaning.\n\n${t.text}`,
  summarize: t => `Summarize this in a short paragraph or a few bullets.\n\n${t.text}`,
  outline: t => `Make a clear Markdown outline (headings and short bullets) for: ${t.text || t.prompt}`,
  brainstorm: t => `Brainstorm 8 fresh, specific ideas about the topic below as a Markdown bullet list.\n\n${t.text}`,
  explain: t => `Explain this in simple terms, in a short paragraph.\n\n${t.text}`,
  friendly: t => `Rewrite this in a warmer, friendlier tone. Keep the meaning and Markdown structure.\n\n${t.text}`,
  formal: t => `Rewrite this in a polished, professional tone. Keep the meaning and Markdown structure.\n\n${t.text}`,
  translate: t => `Translate this into ${t.lang}. Keep the Markdown structure.\n\n${t.text}`,
  actions: t => `List the action items in this text as a Markdown checklist ("- [ ] ..."). If there are none, say so in one line.\n\n${t.text}`
};
const NO_REPLACE = new Set(['summarize', 'actions', 'brainstorm', 'explain', 'outline']);
const REPLACES = new Set(['improve', 'fix', 'shorten', 'expand', 'simplify', 'friendly', 'formal', 'translate']);

/* pixel position of the caret inside a textarea, via an invisible mirror element */
function caretXY(ta, pos) {
  const cs = getComputedStyle(ta), m = document.createElement('div');
  for (const p of ['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'padding', 'borderWidth', 'boxSizing', 'whiteSpace', 'wordWrap', 'overflowWrap', 'tabSize']) m.style[p] = cs[p];
  Object.assign(m.style, { position: 'absolute', visibility: 'hidden', top: '0', left: '-9999px', width: ta.clientWidth + 'px', whiteSpace: 'pre-wrap', wordWrap: 'break-word' });
  m.textContent = ta.value.slice(0, pos); const s = document.createElement('span'); s.textContent = '​'; m.appendChild(s); document.body.appendChild(m);
  const lh = parseFloat(cs.lineHeight) || 20, r = ta.getBoundingClientRect();
  const x = r.left + s.offsetLeft - ta.scrollLeft, y = r.top + s.offsetTop - ta.scrollTop + lh; m.remove();
  return { x, y, lh };
}

export function initSlash(ta, { stream, askPrompt, askLang, notify, onChange }) {
  const menu = document.createElement('div'); menu.className = 'slash-menu'; menu.id = 'slash-menu'; menu.setAttribute('role', 'listbox'); menu.setAttribute('aria-label', 'Insert or write with Viora'); menu.hidden = true;
  const bar = document.createElement('div'); bar.className = 'ai-bar'; bar.setAttribute('role', 'status'); bar.hidden = true;
  document.body.append(menu, bar);
  ta.setAttribute('aria-controls', 'slash-menu'); ta.setAttribute('aria-haspopup', 'listbox');
  let open = false, from = 0, to = 0, selRange = null, items = [], sel = 0, job = null, undo = null;

  const place = () => { const { x, y, lh } = caretXY(ta, ta.selectionStart); const w = Math.min(320, innerWidth - 16); menu.style.width = w + 'px'; menu.style.left = Math.max(8, Math.min(x, innerWidth - w - 8)) + 'px'; const h = menu.offsetHeight; menu.style.top = (y + h + 8 > innerHeight && y - lh - h > 8 ? y - lh - h - 4 : y + 4) + 'px'; };
  const close = () => { open = false; menu.hidden = true; ta.removeAttribute('aria-activedescendant'); };
  const draw = () => {
    menu.innerHTML = items.map((c, i) => `<div role="option" id="sl-${c.id}" class="slash-item${i === sel ? ' on' : ''}" aria-selected="${i === sel}" data-i="${i}"><b>${c.ai ? '<i class="spark" aria-hidden="true">✦</i>' : ''}${c.label.replace(/[<>&]/g, '')}</b><small>${c.hint}</small></div>`).join('');
    ta.setAttribute('aria-activedescendant', 'sl-' + items[sel].id); menu.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
  };
  const match = q => { q = q.toLowerCase().trim(); const all = [...AI, ...BLOCKS]; return q ? all.filter(c => (c.label + ' ' + c.kw + ' ' + c.id).toLowerCase().includes(q)) : all; };
  function update() {
    const p = ta.selectionStart; if (p !== ta.selectionEnd) return close();
    const ls = ta.value.lastIndexOf('\n', p - 1) + 1, m = /(^|\s)\/([^\s/]*(?: [^\s/]*)?)$/.exec(ta.value.slice(ls, p));
    if (!m) return close();
    const q = m[2]; items = match(q); if (!items.length) return close();
    from = p - q.length - 1; to = p; selRange = null; sel = Math.min(sel, items.length - 1); if (!open) sel = 0; open = true; menu.hidden = false; draw(); place();
  }
  const setValue = (a, b, text, caret) => { ta.focus(); ta.setSelectionRange(a, b); const ok = text ? document.execCommand('insertText', false, text) : document.execCommand('delete'); if (!ok) ta.setRangeText(text, a, b, 'end'); if (caret != null) ta.setSelectionRange(caret, caret); onChange(); };

  function pick(c) {
    const a = from, b = to; close();
    if (c.ai) return runAI(c.ai, a, b);
    const text = typeof c.ins === 'function' ? c.ins() : c.ins, caret = c.caret ? a + c.caret(text) : a + text.length;
    setValue(a, b, text, caret);
  }

  function stop() { if (job) job.abort(); }
  function showBar(html) { bar.innerHTML = html; bar.hidden = false; }
  async function runAI(kind, a, b) {
    if (job) return notify('Viora is still writing. Stop it first.');
    const full = ta.value; let prompt = '', lang = '', start = a, end = b, text = '', before = full.slice(0, a);
    const sel = selRange; selRange = null;
    if (kind === 'write') {
      prompt = await askPrompt(); if (!prompt) { ta.focus(); return; }
    } else if (kind !== 'continue') {
      if (kind === 'translate') { lang = await askLang(); if (!lang) { ta.focus(); return; } }
      if (sel && sel[1] > sel[0]) { start = sel[0]; end = sel[1]; text = full.slice(start, end); }
      else if (NO_REPLACE.has(kind)) { text = (full.slice(0, a) + full.slice(b)).trim(); start = end = b; }
      else { const ps = full.lastIndexOf('\n\n', a - 1) + 2 || 0, pe = full.indexOf('\n\n', b); start = Math.max(0, ps); end = pe < 0 ? full.length : pe; text = (full.slice(start, a) + full.slice(b, end)).trim(); }
      if (!text) { ta.focus(); return notify('Write or select some text first.'); }
      if (!REPLACES.has(kind)) { start = end = Math.max(a, 0); if (sel && sel[1] > sel[0]) start = end = sel[1]; }
    } else before = (full.slice(0, a) + full.slice(b)).slice(-6000);
    const replacing = REPLACES.has(kind);
    const removeFrom = replacing ? start : a, removeTo = replacing ? end : b; /* the slash text is always removed */
    undo = { value: full.slice(0, a) + full.slice(b), caret: a };
    // clear the slash token (or replace the target text) and stream into that spot
    let pos = removeFrom; const lead = !replacing && pos > 0 && full[pos - 1] !== '\n' && kind !== 'write' ? '\n\n' : '';
    ta.focus(); ta.setSelectionRange(removeFrom, removeTo); ta.setRangeText(lead, removeFrom, removeTo, 'end'); pos = removeFrom + lead.length;
    ta.readOnly = true; job = new AbortController(); let got = '', pending = false, cut = pos, len = 0;
    showBar(`<span class="dots" aria-hidden="true"><i></i><i></i><i></i></span><span>Viora is writing…</span><button type="button" class="btn ghost" data-stop>Stop</button>`);
    bar.querySelector('[data-stop]').onclick = stop;
    const paint = () => { pending = false; const t = got.replace(/^\s+/, ''); ta.setRangeText(t, cut, cut + len, 'end'); len = t.length; };
    let ok = true, err = '';
    try {
      await stream(SYS, TASK[kind]({ prompt, text, before, lang }), job.signal, delta => { got += delta; if (!pending) { pending = true; requestAnimationFrame(paint); } });
    } catch (e) { ok = false; err = e.name === 'AbortError' ? '' : (e.message || 'Viora could not write that right now.'); }
    got = got.trimEnd(); paint(); const n = len; got = got.trim(); ta.readOnly = false; const aborted = job.signal.aborted; job = null;
    if (!got) { ta.value = undo.value; ta.setSelectionRange(undo.caret, undo.caret); hideBar(); onChange(); ta.focus(); if (!aborted) notify(err || 'Viora did not write anything. Try again.'); return; }
    ta.setSelectionRange(cut + n, cut + n);
    onChange(); ta.focus();
    showBar(`<span>${aborted ? 'Stopped' : ok ? 'Done' : 'Cut short'}.</span><button type="button" class="btn ghost" data-undo>Undo</button><button type="button" class="btn ghost" data-keep>Keep</button>`);
    bar.querySelector('[data-undo]').onclick = () => { const u = undo; ta.value = u.value; ta.setSelectionRange(u.caret, u.caret); hideBar(); onChange(); ta.focus(); };
    bar.querySelector('[data-keep]').onclick = () => { hideBar(); ta.focus(); };
    clearTimeout(bar._t); bar._t = setTimeout(hideBar, 15000);
  }
  function hideBar() { bar.hidden = true; clearTimeout(bar._t); }

  ta.addEventListener('input', update);
  ta.addEventListener('click', () => open && update());
  ta.addEventListener('blur', () => setTimeout(close, 150));
  ta.addEventListener('scroll', () => open && place(), { passive: true });
  ta.addEventListener('keydown', e => {
    if (open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length; draw(); return; }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pick(items[sel]); return; }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
    }
    if (e.key === 'Escape' && job) { stop(); return; }
    /* open the menu on a selection with Ctrl/Cmd + / (keeps the selection as the target) */
    if ((e.ctrlKey || e.metaKey) && e.key === '/') { e.preventDefault(); openAt(); return; }
    const mod = e.ctrlKey || e.metaKey;
    if (mod && !e.shiftKey && !e.altKey && (e.key === 'b' || e.key === 'i')) { e.preventDefault(); wrap(e.key === 'b' ? '**' : '_'); return; }
    if (e.key === 'Enter' && !e.shiftKey && !mod && ta.selectionStart === ta.selectionEnd) continueList(e);
  });
  menu.addEventListener('mousedown', e => { e.preventDefault(); const it = e.target.closest('.slash-item'); if (it) pick(items[+it.dataset.i]); });

  function openAt() {
    const a = ta.selectionStart, b = ta.selectionEnd; selRange = [a, b]; from = to = b;
    items = [...AI]; sel = 0; open = true; menu.hidden = false; draw(); place();
  }
  function wrap(mark) {
    const a = ta.selectionStart, b = ta.selectionEnd, t = ta.value.slice(a, b);
    if (t.startsWith(mark) && t.endsWith(mark) && t.length >= mark.length * 2) return setValue(a, b, t.slice(mark.length, -mark.length), a + t.length - mark.length * 2);
    setValue(a, b, mark + t + mark, a === b ? a + mark.length : b + mark.length * 2);
  }
  function continueList(e) {
    const p = ta.selectionStart, ls = ta.value.lastIndexOf('\n', p - 1) + 1, m = /^(\s*)(?:([-*])|(\d+)\.)( \[[ x]\])? (.*)$/.exec(ta.value.slice(ls, p));
    if (!m) return; const eol = ta.value.indexOf('\n', p); if (ta.value.slice(p, eol < 0 ? undefined : eol).trim()) return;
    e.preventDefault();
    if (!m[5].trim()) return setValue(ls, p, '', ls); /* empty item: leave the list */
    const next = m[1] + (m[3] ? (+m[3] + 1) + '.' : m[2]) + (m[4] ? ' [ ]' : '') + ' ';
    setValue(p, p, '\n' + next, p + 1 + next.length);
  }
  return { close, stop };
}
