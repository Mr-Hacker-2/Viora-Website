import { ic } from './assets/x/ic.js';
import { esc, safeUrl, render } from './md.js';
import { initSlash } from './slash.js';
const API = 'https://viora-auth-website.onrender.com';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
let token = '';
try { token = JSON.parse(localStorage.getItem('viora_session') || 'null')?.token || ''; } catch {}
const state = { book: null, doc: null, docs: [], mode: 'read', saveTimer: 0, dirty: false, menu: null, loadSeq: 0, side: true };
try { state.side = localStorage.getItem('viora_nb_side') !== '0'; } catch {}

async function api(path, { method = 'GET', body } = {}) {
  const r = await fetch(API + path, { method, cache: 'no-store', headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401) { location.href = 'login.html'; throw new Error('signed out'); }
  if (!r.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Please try again.'), { status: r.status, code: data.code });
  return data;
}
let toastTimer;
function toast(msg, ok = false) { const t = $('#toast'); t.textContent = msg; t.hidden = !msg; t.classList.toggle('ok', ok); clearTimeout(toastTimer); if (msg) toastTimer = setTimeout(() => { t.hidden = true; }, 6000); }
function ago(iso) {
  const t = Date.parse(iso); if (!Number.isFinite(t)) return '';
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'just now'; if (m < 60) return m + ' min ago'; if (m < 1440) return Math.round(m / 60) + ' h ago';
  if (m < 10080) return Math.round(m / 1440) + ' d ago'; return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

/* ---------- dialogs (rename, create, confirm) ---------- */
function ask({ title, text = '', fields = [], ok = 'OK', danger = false }) {
  const dlg = $('#dlg');
  $('#dlg-title').textContent = title; $('#dlg-text').textContent = text;
  $('#dlg-fields').innerHTML = fields.map(f => `<label for="f-${f.name}">${esc(f.label)}</label>${f.long ? `<textarea id="f-${f.name}" maxlength="${f.max || 400}" rows="3">${esc(f.value || '')}</textarea>` : `<input id="f-${f.name}" maxlength="${f.max || 120}" value="${esc(f.value || '')}" ${f.required ? 'required' : ''}>`}`).join('');
  const b = $('#dlg-ok'); b.textContent = ok; b.classList.toggle('danger-fill', danger); b.classList.toggle('primary', !danger);
  return new Promise(resolve => {
    const done = v => { dlg.close(); cleanup(); resolve(v); };
    const onOk = e => { e.preventDefault(); const out = {}; for (const f of fields) { out[f.name] = $('#f-' + f.name).value.trim(); if (f.required && !out[f.name]) { $('#f-' + f.name).focus(); return; } } done(out); };
    const onCancel = () => done(null), onClose = () => { cleanup(); resolve(null); };
    const cleanup = () => { b.removeEventListener('click', onOk); $('#dlg-cancel').removeEventListener('click', onCancel); dlg.removeEventListener('cancel', onCancel); dlg.removeEventListener('close', onClose); };
    b.addEventListener('click', onOk); $('#dlg-cancel').addEventListener('click', onCancel); dlg.addEventListener('cancel', onCancel); dlg.addEventListener('close', onClose, { once: true });
    dlg.showModal(); (fields.length ? $('#f-' + fields[0].name) : $('#dlg-cancel')).focus();
  });
}

/* ---------- routing: #/  |  #/n/<book>  |  #/n/<book>/d/<doc> ---------- */
const route = () => { const m = location.hash.match(/^#\/n\/([a-f0-9-]{36})(?:\/d\/([a-f0-9-]{36}))?/i); return m ? { book: m[1], doc: m[2] || '' } : { book: '', doc: '' }; };
let lastHash = location.hash, goSeq = 0;
async function go() {
  const seq = ++goSeq;
  await slash.stop(); // Viora must finish with this page before another one is put in the editor
  if (state.dirty) await flush();
  if (seq !== goSeq) return;
  if (state.dirty) { toast('This document is not saved yet, so it stays open. It will keep retrying.'); history.replaceState(null, '', lastHash || '#/'); return; }
  lastHash = location.hash;
  const r = route();
  setNav(false); setPages(false); closeDocMenu();
  document.body.classList.toggle('in-book', !!r.book);
  if (!r.book) { state.book = null; state.doc = null; $('#workspace').hidden = true; $('#library').hidden = false; document.title = 'Notebooks — Viora'; return loadLibrary(); }
  if (state.book?.id !== r.book) { $('#doc-search').value = ''; state.doc = null; $('#doc').hidden = true; $('#side').hidden = true; }
  $('#library').hidden = true; $('#workspace').hidden = false;
  await openBook(r.book, r.doc);
}
addEventListener('hashchange', go);

/* ---------- library ---------- */
const coverIcon = ic('notebooks');
function bookCard(b, i) {
  return `<article class="book" style="animation-delay:${Math.min(i, 8) * 40}ms" data-id="${esc(b.id)}">
    <div class="cover-art cv${b.cover % 6}"><span class="wm" aria-hidden="true">${coverIcon}</span>${b.pinned ? '<span class="pin" title="Favorite" aria-label="Favorite">★</span>' : ''}<h3>${esc(b.title)}</h3></div>
    <div class="book-body"><p>${esc(b.description || b.preview || 'No documents yet. Open it to add one.')}</p>
      <div class="book-meta"><span>${b.documentCount} ${b.documentCount === 1 ? 'document' : 'documents'}</span><span>Edited ${esc(ago(b.lastEdited))}</span></div></div>
    <button class="open-hit" data-open="${esc(b.id)}" aria-label="Open notebook ${esc(b.title)}"></button>
    <button class="menu-btn" data-menu="${esc(b.id)}" aria-haspopup="menu" aria-expanded="false" aria-label="Actions for ${esc(b.title)}">⋯</button>
  </article>`;
}
let libSeq = 0;
async function loadLibrary() {
  const q = $('#lib-search').value.trim(), seq = ++libSeq, body = $('#lib-body');
  body.innerHTML = '<div class="grid"><div class="skel"></div><div class="skel"></div><div class="skel"></div></div>';
  let data;
  try { data = await api('/api/notebooks' + (q ? '?q=' + encodeURIComponent(q) : '')); }
  catch (e) { if (seq === libSeq) body.innerHTML = `<div class="empty"><h2>Could not load your notebooks</h2><p class="muted">${esc(e.message)}</p><button class="btn" id="retry">Try again</button></div>`; $('#retry')?.addEventListener('click', loadLibrary); return; }
  if (seq !== libSeq) return;
  state.books = data.notebooks;
  if (!data.notebooks.length && !q) { body.innerHTML = `<div class="empty"><span class="bk-badge">${coverIcon}</span><h2>Start your first notebook</h2><p class="muted">Notebooks hold your research reports, notes and ideas. Finished Deep Research reports are filed here automatically.</p><div><button class="btn primary" id="empty-new">＋ New Notebook</button> <a class="btn" href="research.html">Start Deep Research</a></div></div>`; $('#empty-new').onclick = newBook; return; }
  let html = '';
  if (q) {
    html += `<h2 class="sec-title">${data.notebooks.length} ${data.notebooks.length === 1 ? 'notebook' : 'notebooks'}</h2>`;
    html += data.notebooks.length ? `<div class="grid">${data.notebooks.map(bookCard).join('')}</div>` : '<p class="muted">No notebook matches.</p>';
    html += `<h2 class="sec-title">Documents</h2>` + (data.documents.length ? data.documents.map(d => `<button class="hit" data-doc="${esc(d.id)}" data-book="${esc(d.bookId)}"><b>${esc(d.title)}</b><br><small>in ${esc(d.bookTitle)} · ${esc(ago(d.updatedAt))}</small></button>`).join('') : '<p class="muted">No document matches.</p>');
  } else {
    if (data.recent.length) html += `<h2 class="sec-title">Recently opened</h2><div class="recent">${data.recent.map(d => `<button class="rcard" data-doc="${esc(d.id)}" data-book="${esc(d.bookId)}"><b>${esc(d.title)}</b><small>${esc(d.bookTitle)} · ${esc(ago(d.lastOpenedAt || d.updatedAt))}</small></button>`).join('')}</div>`;
    const pinned = data.notebooks.filter(b => b.pinned), rest = data.notebooks.filter(b => !b.pinned);
    if (pinned.length) html += `<h2 class="sec-title">Favorites</h2><div class="grid">${pinned.map(bookCard).join('')}</div>`;
    html += `<h2 class="sec-title">${pinned.length ? 'All notebooks' : 'Your notebooks'}</h2><div class="grid">${rest.map((b, i) => bookCard(b, i)).join('') || '<p class="muted">Everything is in Favorites.</p>'}</div>`;
  }
  body.innerHTML = html;
  $$('[data-open]').forEach(b => b.onclick = () => { location.hash = `#/n/${b.dataset.open}`; });
  $$('[data-doc]').forEach(b => b.onclick = () => { location.hash = `#/n/${b.dataset.book}/d/${b.dataset.doc}`; });
  $$('[data-menu]').forEach(b => b.onclick = e => { e.stopPropagation(); bookMenu(b); });
}
let st; $('#lib-search').oninput = () => { clearTimeout(st); st = setTimeout(loadLibrary, 300); };
async function newBook() {
  const v = await ask({ title: 'New notebook', fields: [{ name: 'title', label: 'Title', required: true }, { name: 'description', label: 'Description (optional)', long: true }], ok: 'Create notebook' });
  if (!v) return;
  try { const b = await api('/api/notebooks', { method: 'POST', body: v }); location.hash = `#/n/${b.id}`; } catch (e) { toast(e.message); }
}
$('#new-book').onclick = newBook;

function closeMenu() { state.menu?.remove(); state.menu?.__btn?.setAttribute('aria-expanded', 'false'); state.menu = null; }
document.addEventListener('click', closeMenu); document.addEventListener('keydown', e => { if (e.key === 'Escape') { const b = state.menu?.__btn; closeMenu(); b?.focus(); } });
function bookMenu(btn) {
  const had = state.menu?.__btn === btn; closeMenu(); if (had) return;
  const b = state.books.find(x => x.id === btn.dataset.menu); if (!b) return;
  const m = document.createElement('div'); m.className = 'menu'; m.setAttribute('role', 'menu'); m.__btn = btn;
  m.innerHTML = `<button role="menuitem" data-a="open">Open</button><button role="menuitem" data-a="rename">Rename or edit description</button><button role="menuitem" data-a="pin">${b.pinned ? 'Remove from favorites' : 'Add to favorites'}</button><button role="menuitem" class="danger" data-a="delete">Delete notebook</button>`;
  btn.parentElement.append(m); btn.setAttribute('aria-expanded', 'true'); state.menu = m; m.querySelector('button').focus();
  m.onclick = async e => {
    e.stopPropagation(); const a = e.target.dataset.a; if (!a) return; closeMenu();
    if (a === 'open') location.hash = `#/n/${b.id}`;
    if (a === 'pin') { try { await api('/api/notebooks/' + b.id, { method: 'PUT', body: { pinned: !b.pinned } }); loadLibrary(); } catch (err) { toast(err.message); } }
    if (a === 'rename') { const v = await ask({ title: 'Rename notebook', fields: [{ name: 'title', label: 'Title', value: b.title, required: true }, { name: 'description', label: 'Description', value: b.description, long: true }], ok: 'Save' }); if (v) try { await api('/api/notebooks/' + b.id, { method: 'PUT', body: v }); loadLibrary(); } catch (err) { toast(err.message); } }
    if (a === 'delete') await deleteBook(b, true);
  };
}
async function deleteBook(b, refresh) {
  const v = await ask({ title: 'Delete this notebook?', text: `“${b.title}” and its ${b.documentCount ?? 'all'} document(s) will be permanently deleted. This cannot be undone.`, ok: 'Delete permanently', danger: true });
  if (!v) return;
  try { await api('/api/notebooks/' + b.id, { method: 'DELETE' }); toast('Notebook deleted.', true); if (refresh) loadLibrary(); else location.hash = '#/'; } catch (e) { toast(e.message); }
}

/* ---------- notebook workspace ---------- */
async function openBook(bookId, docId) {
  const seq = ++state.loadSeq;
  try {
    const q = $('#doc-search').value.trim();
    const b = await api(`/api/notebooks/${bookId}` + (q ? '?q=' + encodeURIComponent(q) : ''));
    if (seq !== state.loadSeq) return;
    state.book = b; state.docs = b.documents;
    $('#book-title').value = b.title; $('#book-desc').value = b.description; document.title = b.title + ' — Notebooks';
    setPin($('#book-pin'), b.pinned);
    drawDocList();
    if (docId) await openDoc(docId, seq); else if (!state.doc || state.doc.bookId !== bookId) { state.doc = null; showEmpty(b); }
  } catch (e) { if (e.status === 404) { toast('That notebook no longer exists.'); location.hash = '#/'; } else toast(e.message); }
}
const TEMPLATES = {
  blank: { label: 'Blank document', title: 'Untitled', content: '' },
  study: { label: 'Study notes', title: 'Study notes', content: '## Key ideas\n- \n\n## Words to know\n| Word | Meaning |\n| --- | --- |\n|  |  |\n\n## Questions I still have\n- ' },
  meeting: { label: 'Meeting notes', title: 'Meeting notes', content: '## Who was there\n- \n\n## Notes\n- \n\n## To do\n- [ ] ' },
  todo: { label: 'To-do list', title: 'To-do', content: '## Today\n- [ ] \n\n## Later\n- [ ] ' }
};
function showEmpty(b) {
  $('#doc').hidden = true; $('#side').hidden = true; const el = $('#doc-empty'); el.hidden = false;
  el.innerHTML = `<span class="bk-badge">${coverIcon}</span><h2>${b.documentCount ? 'Choose a document, or start a new one' : 'This notebook is empty'}</h2><p class="muted">Pick a starting point.</p><div class="templates">${Object.entries(TEMPLATES).map(([k, t]) => `<button type="button" class="btn" data-t="${k}">${t.label}</button>`).join('')}</div><a class="nb-link" href="research.html">or start Deep Research →</a>`;
  $$('#doc-empty [data-t]').forEach(x => x.onclick = () => newDoc(x.dataset.t));
}
function drawDocList() {
  const l = $('#doc-list');
  const sorted = [...state.docs].sort((a, b) => !!b.pinned - !!a.pinned);
  l.innerHTML = sorted.length ? sorted.map(d => `<li><button type="button" data-d="${esc(d.id)}" ${state.doc?.id === d.id ? 'aria-current="true"' : ''}><b>${d.pinned ? '★ ' : ''}${esc(d.title)}</b><small>${d.kind === 'research' ? 'Research report · ' : ''}${esc(ago(d.updatedAt))}</small></button></li>`).join('') : `<li class="muted small" style="padding:8px">${$('#doc-search').value.trim() ? 'No documents match.' : 'No documents yet.'}</li>`;
  $$('#doc-list [data-d]').forEach(b => b.onclick = () => { setPages(false); location.hash = `#/n/${state.book.id}/d/${b.dataset.d}`; });
}
const setPages = open => { $('#doc-nav').classList.toggle('open', open); $('#doc-scrim').hidden = !open; $('#toggle-docs').setAttribute('aria-expanded', open); };
let dst, searchSeq = 0; $('#doc-search').oninput = () => { clearTimeout(dst); dst = setTimeout(async () => {
  const book = state.book, q = $('#doc-search').value.trim(), seq = ++searchSeq; if (!book) return;
  try { const b = await api(`/api/notebooks/${book.id}` + (q ? '?q=' + encodeURIComponent(q) : '')); if (seq === searchSeq && state.book?.id === book.id) { state.docs = b.documents; drawDocList(); } } catch (e) { toast(e.message); }
}, 300); };
$('#toggle-docs').onclick = () => setPages(!$('#doc-nav').classList.contains('open'));
$('#doc-scrim').onclick = () => setPages(false);

async function openDoc(id, seq) {
  let d;
  try { d = await api('/api/documents/' + id); } catch (e) { toast(e.status === 404 ? 'That document no longer exists.' : e.message); if (state.book) { state.doc = null; showEmpty(state.book); } return; }
  if (seq && seq !== state.loadSeq) return;
  state.doc = d; $('#doc-empty').hidden = true; $('#doc').hidden = false; drawDocList();
  const research = !!d.prompt;
  $('#doc-title').value = d.title === 'Untitled' ? '' : d.title;
  const n = (d.sources || []).filter(s => s.analyzed && !s.removed).length;
  $('#cover-meta').innerHTML = `<span class="chip ${research ? 'ok' : 'draft'}">${research ? (d.userEdited ? 'Research · edited' : 'Research complete') : 'Note'}</span><span>Edited ${esc(ago(d.updatedAt))}</span>${research ? `<span>${n} ${n === 1 ? "source" : "sources"} analyzed</span>` : ''}`;
  $('#editor-text').value = d.content;
  setMode(research || d.content.trim().replace(/^#.*$/m, '').trim() ? 'read' : 'edit');
  setPin($('#doc-pin'), d.pinned, 'Favorite');
  $('#doc-continue').hidden = !research;
  $('#prompt-box').hidden = !research; $('#prompt-text').textContent = 'Research prompt\n' + [d.prompt?.topic, d.prompt?.instructions].filter(Boolean).join('\n\n'); $('#plan-text').textContent = 'Approved plan\n' + (d.plan || '');
  drawSources(); refresh(); setSave('Saved'); fit(); scrollTo({ top: 0 });
  if (state.focusTitle === d.id) { state.focusTitle = ''; $('#doc-title').focus(); $('#doc-title').select(); }
}
function setPin(btn, on, label) { btn.setAttribute('aria-pressed', !!on); btn.textContent = (on ? '★' : '☆') + (label ? ' ' + label : ''); }
function drawSources() {
  const d = state.doc, list = (d.sources || []).filter(s => !s.removed), panel = $('#src-panel');
  panel.hidden = !list.length; if (!list.length) { $('#src-list').innerHTML = ''; return; }
  $('#src-count').textContent = list.length;
  $('#src-list').innerHTML = list.map(s => `<div class="src"><b>${esc(s.title)}</b><span class="muted">${esc(s.publisher)}${s.publishedAt ? ' · ' + esc(s.publishedAt) : ''}${s.accessedAt ? ' · accessed ' + esc(s.accessedAt.slice(0, 10)) : ''}</span><br><a href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener noreferrer">${esc(s.url)}</a>
    ${s.relevance ? `<p class="muted">${esc(s.relevance)}</p>` : ''}<div><span class="tag ${s.analyzed ? 'ok' : 'bad'}">${s.analyzed ? 'Analyzed' : 'Not analyzed'}</span>${s.label ? `<span class="tag">${esc(s.label)}</span>` : ''}</div>
    ${(s.usedIn || []).length ? `<p class="muted">Used in: ${esc(s.usedIn.join(', '))}</p>` : ''}${s.limitation ? `<p class="muted">${esc(s.limitation)}</p>` : ''}<button class="btn ghost" data-rm="${esc(s.id)}">Exclude from future research</button></div>`).join('');
  $$('#src-list [data-rm]').forEach(b => b.onclick = async () => { try { const r = await api(`/api/documents/${d.id}/sources/${b.dataset.rm}`, { method: 'DELETE' }); d.sources.find(s => s.id === b.dataset.rm).removed = true; drawSources(); toast(r.note, true); } catch (e) { toast(e.message); } });
}
const wide = matchMedia('(min-width:1000px)');
function setMode(m) {
  if (m === 'split' && !wide.matches) m = 'edit';
  state.mode = m; const writing = m !== 'read';
  for (const k of ['read', 'edit', 'split']) $('#mode-' + k).setAttribute('aria-pressed', k === m);
  $('#reader').hidden = m === 'edit'; $('#editor-text').hidden = !writing; $('#toolbar').hidden = !writing;
  $('#panes').classList.toggle('split', m === 'split'); $('#doc').classList.toggle('split', m === 'split');
  paint(); grow(); drawSide();
}
function paint() {
  if ($('#reader').hidden) return;
  const text = $('#editor-text').value, title = ($('#doc-title').value || '').trim().toLowerCase();
  // A report that opens with its own title as a heading would show it twice.
  const first = text.match(/^\s*#\s+(.+)\n?/);
  const body = first && first[1].trim().toLowerCase() === title ? text.slice(first[0].length) : text;
  $('#reader').innerHTML = render(body, { tasks: true }) || '<p class="muted">This document is empty. Choose Write to start.</p>';
}
// Ticking a box in the reading view changes that line of the page.
$('#reader').addEventListener('change', e => {
  const box = e.target.closest('input[data-task]'); if (!box) return;
  const t = $('#editor-text'); if (t.readOnly) { box.checked = !box.checked; return; }
  let i = -1; const n = +box.dataset.task; let fenced = false;
  t.value = t.value.split('\n').map(line => {
    if (/^\s*```/.test(line)) fenced = !fenced;
    if (fenced || !/^\s*(?:[-*]|\d+\.)\s+\[[ xX]\](?:\s|$)/.test(line)) return line;
    return ++i === n ? line.replace(/\[[ xX]\]/, box.checked ? '[x]' : '[ ]') : line;
  }).join('\n');
  queue(); paint();
});
function headings() { return [...$('#reader').querySelectorAll('h1,h2,h3')]; }
function drawSide() {
  const hs = []; let fenced = false;
  $('#editor-text').value.split('\n').forEach((line, i) => { if (/^\s*```/.test(line)) fenced = !fenced; const m = !fenced && line.match(/^(#{1,3})\s+(.+)$/); if (m) hs.push({ level: m[1].length, text: m[2].replace(/[*_`]/g, ''), line: i }); });
  const title = $('#doc-title').value.trim().toLowerCase(), list = hs.filter((h, i) => !(i === 0 && h.level === 1 && h.text.trim().toLowerCase() === title));
  const hasSources = !$('#src-panel').hidden, useful = list.length > 1 || hasSources;
  $('#outline-box').hidden = !list.length;
  $('#outline').innerHTML = list.map((h, i) => `<button type="button" class="l${h.level}" data-h="${i}">${esc(h.text)}</button>`).join('');
  $('#toggle-side').hidden = !useful; $('#toggle-side').textContent = hasSources ? 'Sources' : 'Outline'; $('#toggle-side').setAttribute('aria-pressed', useful && state.side);
  $('#side').hidden = !(useful && state.side); $('#workspace').classList.toggle('has-side', useful && state.side);
  $$('#outline [data-h]').forEach(b => b.onclick = () => {
    const i = +b.dataset.h;
    if (state.mode !== 'edit') headings()[i]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (state.mode !== 'read') { const t = $('#editor-text'), at = t.value.split('\n').slice(0, list[i].line).join('\n').length + (list[i].line ? 1 : 0); t.focus({ preventScroll: true }); t.setSelectionRange(at, at); if (state.mode === 'edit') scrollTo({ top: t.getBoundingClientRect().top + scrollY + list[i].line * parseFloat(getComputedStyle(t).lineHeight) - 140, behavior: 'smooth' }); }
  });
}
$('#toggle-side').onclick = () => { state.side = !state.side; try { localStorage.setItem('viora_nb_side', state.side ? '1' : '0'); } catch {} drawSide(); if (state.side && !wide.matches) $('#side').scrollIntoView({ behavior: 'smooth' }); };
function count() { const words = $('#editor-text').value.replace(/[#>*_`|\[\]-]/g, ' ').split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length; $('#word-count').textContent = words ? `${words} ${words === 1 ? 'word' : 'words'} · ${Math.max(1, Math.round(words / 220))} min read` : ''; }
let later; function refresh() { clearTimeout(later); count(); paint(); drawSide(); }
const grow = () => { const t = $('#editor-text'); if (t.hidden) return; const y = scrollY; t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; scrollTo({ top: y }); };
$('#mode-read').onclick = () => setMode('read'); $('#mode-edit').onclick = () => { setMode('edit'); $('#editor-text').focus(); }; $('#mode-split').onclick = () => { setMode('split'); $('#editor-text').focus(); };
wide.addEventListener('change', () => { if (state.mode === 'split') setMode('split'); });
$('#undo').onclick = () => { $('#editor-text').focus(); document.execCommand('undo'); }; $('#redo').onclick = () => { $('#editor-text').focus(); document.execCommand('redo'); };

/* formatting buttons: act on the selection, or on the current line */
function insert(a, b, text, selFrom, selTo) {
  const t = $('#editor-text'); t.focus(); t.setSelectionRange(a, b);
  if (!document.execCommand('insertText', false, text)) { t.setRangeText(text, a, b, 'end'); t.dispatchEvent(new Event('input')); }
  t.setSelectionRange(selFrom, selTo);
}
function format(kind) {
  const t = $('#editor-text'); if (t.readOnly) return;
  const a = t.selectionStart, b = t.selectionEnd, picked = t.value.slice(a, b);
  if (kind === 'bold' || kind === 'italic') { const m = kind === 'bold' ? '**' : '_'; return insert(a, b, m + picked + m, a + m.length, b + m.length); }
  if (kind === 'link') { const label = picked || 'link text', url = 'https://'; return insert(a, b, `[${label}](${url})`, a + label.length + 3, a + label.length + 3 + url.length); }
  if (kind === 'code') { const lead = a && t.value[a - 1] !== '\n' ? '\n' : ''; return insert(a, b, `${lead}\`\`\`\n${picked}\n\`\`\`\n`, a + lead.length + 4, a + lead.length + 4 + picked.length); }
  const mark = { h2: '## ', ul: '- ', todo: '- [ ] ', quote: '> ' }[kind];
  const from = t.value.lastIndexOf('\n', a - 1) + 1; let to = t.value.indexOf('\n', b > a ? b - 1 : b); if (to < 0) to = t.value.length;
  const lines = t.value.slice(from, to).split('\n'), had = lines.every(l => l.startsWith(mark));
  const next = lines.map(l => had ? l.slice(mark.length) : mark + l.replace(/^(?:#{1,4} |[-*] (?:\[[ xX]\] )?|> )/, '')).join('\n');
  insert(from, to, next, from + next.length, from + next.length);
}
$('#toolbar').addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });
$$('#toolbar [data-f]').forEach(b => b.onclick = () => format(b.dataset.f));

/* auto-save: debounced, with visible status and conflict detection */
function setSave(t) { const el = $('#save-state'); if (el.textContent !== t) el.textContent = t; el.dataset.state = t === 'Saved' ? 'ok' : t.startsWith('Not') ? 'bad' : 'busy'; }
const fields = () => ({ content: $('#editor-text').value, title: $('#doc-title').value.trim() || 'Untitled' });
function queue() { state.dirty = true; setSave('Unsaved changes…'); clearTimeout(state.saveTimer); state.saveTimer = setTimeout(flush, 700); grow(); clearTimeout(later); later = setTimeout(refresh, 200); }
/* One save at a time (a second PUT with a stale updatedAt would look like a conflict). Edits made while saving are saved right after. */
async function flush() {
  clearTimeout(state.saveTimer); if (!state.doc || !state.dirty) return;
  if (state.saving) return state.saving.then(() => state.dirty && flush());
  const d = state.doc, f = fields(); state.dirty = false; setSave('Saving…');
  state.saving = (async () => {
    try { const r = await api('/api/documents/' + d.id, { method: 'PUT', body: { ...f, expectedUpdatedAt: d.updatedAt } }); d.updatedAt = r.updatedAt; d.title = r.title; d.content = f.content; if (!state.dirty) setSave('Saved'); const row = state.docs.find(x => x.id === d.id); if (row && row.title !== r.title) { row.title = r.title; drawDocList(); } }
    catch (e) { state.dirty = true; if (e.code === 'edit_conflict') { state.dirty = false; setSave('Not saved: changed in another window — reload'); toast(e.message); } else { setSave('Not saved — retrying…'); state.saveTimer = setTimeout(flush, 3000); } }
  })();
  await state.saving; state.saving = null;
}
const fit = () => { const t = $('#doc-title'); t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; grow(); };
$('#editor-text').oninput = queue; $('#editor-text').addEventListener('blur', () => flush()); $('#doc-title').oninput = () => { fit(); queue(); }; $('#doc-title').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); if (state.mode === 'read') setMode('edit'); $('#editor-text').focus(); } };
addEventListener('resize', () => { if (!$('#doc').hidden) fit(); });
addEventListener('beforeunload', e => { if (state.dirty) { e.preventDefault(); e.returnValue = ''; } });
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });

/* ---------- "/" menu and Write-with-Viora actions ---------- */
async function stream(system, user, signal, onDelta) {
  const r = await fetch(API + '/api/chat', { method: 'POST', signal, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ assistant: 'flash', web: false, max_tokens: 1800, temperature: 0.5, context: { instructions: system }, messages: [{ role: 'user', content: user }] }) });
  if (r.status === 401) { location.href = 'login.html'; throw new Error('signed out'); }
  if (!r.ok || !r.body) throw new Error(r.status === 402 ? 'Not enough credits for that.' : 'Viora is busy right now. Try again in a moment.');
  const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '', done = false;
  const line = l => { if (!l.startsWith('data:')) return; const x = l.slice(5).trim(); if (x === '[DONE]') { done = true; return; } try { const t = JSON.parse(x).choices?.[0]?.delta?.content; if (t) onDelta(t); } catch {} };
  while (!done) { const c = await rd.read(); if (c.done) break; const parts = (buf + dec.decode(c.value, { stream: true })).split(/\r?\n/); buf = parts.pop(); parts.forEach(line); }
  buf.split(/\r?\n/).forEach(line);
}
const slash = initSlash($('#editor-text'), {
  stream, notify: m => toast(m), onChange: queue,
  askPrompt: async () => (await ask({ title: 'Write with Viora', text: 'Say what you want written. Viora adds it where your cursor is.', fields: [{ name: 'p', label: 'What should Viora write?', long: true, required: true, max: 1000 }], ok: 'Write' }))?.p || ''
});
$('#ask-viora').onclick = () => { if (state.mode === 'read') setMode('edit'); const t = $('#editor-text'); t.focus(); t.dispatchEvent(new KeyboardEvent('keydown', { key: '/', ctrlKey: true, bubbles: true, cancelable: true })); };

let creating = false;
async function newDoc(kind = 'blank') {
  const book = state.book, t = TEMPLATES[kind]; if (!book || creating) return;
  creating = true;
  try {
    const d = await api(`/api/notebooks/${book.id}/documents`, { method: 'POST', body: { title: t.title } });
    if (t.content) await api('/api/documents/' + d.id, { method: 'PUT', body: { content: t.content, expectedUpdatedAt: d.updatedAt } });
    $('#doc-search').value = '';
    location.hash = `#/n/${book.id}/d/${d.id}`;
    state.focusTitle = d.id;
  } catch (e) { toast(e.message); } finally { creating = false; }
}
$('#new-doc').onclick = () => newDoc();
$('#back').onclick = () => { location.hash = '#/'; };
$('#book-title').onchange = async () => { const t = $('#book-title').value.trim(); if (!t) { $('#book-title').value = state.book.title; return; } try { await api('/api/notebooks/' + state.book.id, { method: 'PUT', body: { title: t } }); state.book.title = t; toast('Notebook renamed.', true); } catch (e) { toast(e.message); } };
$('#book-desc').onchange = async () => { try { await api('/api/notebooks/' + state.book.id, { method: 'PUT', body: { description: $('#book-desc').value } }); toast('Description saved.', true); } catch (e) { toast(e.message); } };
$('#book-pin').onclick = async () => { try { await api('/api/notebooks/' + state.book.id, { method: 'PUT', body: { pinned: !state.book.pinned } }); state.book.pinned = !state.book.pinned; setPin($('#book-pin'), state.book.pinned); } catch (e) { toast(e.message); } };
$('#book-del').onclick = () => deleteBook(state.book, false);
$('#doc-pin').onclick = async () => { const d = state.doc; try { await api('/api/documents/' + d.id, { method: 'PUT', body: { pinned: !d.pinned } }); d.pinned = !d.pinned; setPin($('#doc-pin'), d.pinned, 'Favorite'); const row = state.docs.find(x => x.id === d.id); if (row) row.pinned = d.pinned; drawDocList(); } catch (e) { toast(e.message); } };
$('#doc-copy').onclick = async () => { try { await navigator.clipboard.writeText($('#editor-text').value); toast('Document copied.', true); } catch { toast('Copy failed. Switch to Write, select the text and copy it manually.'); } };
$('#doc-export').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([$('#editor-text').value], { type: 'text/markdown' })); a.download = (state.doc.title.replace(/[^\w .-]+/g, '') || 'document') + '.md'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
$('#doc-continue').onclick = async () => { await flush(); try { const p = await api(`/api/documents/${state.doc.id}/continue`, { method: 'POST' }); sessionStorage.setItem('viora_research_prefill', JSON.stringify(p)); location.href = 'research.html'; } catch (e) { toast(e.message); } };
$('#doc-del').onclick = async () => {
  const d = state.doc, v = await ask({ title: 'Delete this document?', text: `“${d.title}” will be permanently deleted. This cannot be undone.`, ok: 'Delete permanently', danger: true });
  if (!v) return;
  try { await api('/api/documents/' + d.id, { method: 'DELETE' }); state.dirty = false; state.doc = null; toast('Document deleted.', true); location.hash = `#/n/${state.book.id}`; } catch (e) { toast(e.message); }
};

/* page menu and keyboard shortcuts */
function closeDocMenu() { $('#doc-menu').hidden = true; $('#doc-more').setAttribute('aria-expanded', 'false'); }
$('#doc-more').onclick = e => { e.stopPropagation(); const open = $('#doc-menu').hidden; $('#doc-menu').hidden = !open; $('#doc-more').setAttribute('aria-expanded', open); if (open) $('#doc-pin').focus(); };
document.addEventListener('click', closeDocMenu);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (!$('#doc-menu').hidden) { closeDocMenu(); $('#doc-more').focus(); } setPages(false); return; }
  if (!state.book || $('#dlg').open) return;
  const mod = e.ctrlKey || e.metaKey;
  if (e.altKey && !mod && e.code === 'KeyN') { e.preventDefault(); newDoc(); return; }
  if (!mod || !state.doc) return;
  if (e.key === 's') { e.preventDefault(); flush(); }
  if (e.key === 'e') { e.preventDefault(); setMode(state.mode === 'read' ? 'edit' : 'read'); if (state.mode === 'edit') $('#editor-text').focus(); }
});

/* ---------- shell: icons, mobile navigation, boot ---------- */
$$('[data-book]').forEach(e => e.insertAdjacentHTML('afterbegin', coverIcon));
$$('[data-svg]').forEach(e => e.insertAdjacentHTML('afterbegin', ic(e.dataset.svg)));
const setNav = open => { $('#nav').classList.toggle('open', open); $('#scrim').hidden = !open; $('#open-nav').setAttribute('aria-expanded', open); };
$('#open-nav').onclick = () => setNav(true); $('#scrim').onclick = () => setNav(false);
if (!token) $('#gate').hidden = false; else { $('#app').hidden = false; go(); }
