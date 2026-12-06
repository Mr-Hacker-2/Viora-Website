const API = 'https://viora-auth-website.onrender.com';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
let token = '';
try { token = JSON.parse(localStorage.getItem('viora_session') || 'null')?.token || ''; } catch {}
const STAGES = ['planning', 'searching', 'reading', 'crosschecking', 'writing', 'checking', 'saving'];
const STAGE_LABEL = { planning: 'Planning research', searching: 'Searching the web', reading: 'Reading and analyzing sources', crosschecking: 'Cross-checking information', writing: 'Writing the report', checking: 'Checking citations', saving: 'Saving to Notebooks' };
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = u => /^https?:\/\//i.test(u) ? u : '#';
let job = null, abort = null, poll = 0, notebook = null, saveTimer = 0, dirty = false, prefillFrom = null;

async function api(path, { method = 'GET', body, signal } = {}) {
  const r = await fetch(API + path, { method, signal, cache: 'no-store', headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401) { location.href = 'login.html'; throw new Error('signed out'); }
  if (!r.ok) throw Object.assign(new Error(data.error || 'Request failed.'), { status: r.status, code: data.code });
  return data;
}
function notice(msg, ok = false) { const n = $('#notice'); n.textContent = msg || ''; n.hidden = !msg; n.classList.toggle('ok', ok); if (msg) n.scrollIntoView({ block: 'nearest' }); }
const fmt = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/* Minimal, safe Markdown: everything is escaped first; only headings, lists, tables, bold/italic, code and http(s) links are produced. */
function inline(t) {
  return esc(t).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(?<![*\w])_([^_]+)_(?!\w)/g, '<i>$1</i>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (m, a, u) => `<a href="${esc(safeUrl(u.replace(/&amp;/g, '&')))}" target="_blank" rel="noopener noreferrer">${a}</a>`)
    .replace(/&lt;(https?:\/\/[^\s&]+)&gt;/g, (m, u) => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(u)}</a>`);
}
function render(md) {
  const lines = String(md).split('\n'); let out = '', list = '', i = 0;
  const close = () => { if (list) { out += `</${list}>`; list = ''; } };
  while (i < lines.length) {
    const l = lines[i];
    if (/^\s*\|.+\|\s*$/.test(l) && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1] || '')) {
      close(); const cells = r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      out += '<table><thead><tr>' + cells(l).map(c => `<th>${inline(c)}</th>`).join('') + '</tr></thead><tbody>'; i += 2;
      while (i < lines.length && /^\s*\|.+\|\s*$/.test(lines[i])) { out += '<tr>' + cells(lines[i]).map(c => `<td>${inline(c)}</td>`).join('') + '</tr>'; i++; }
      out += '</tbody></table>'; continue;
    }
    const h = l.match(/^(#{1,4})\s+(.*)$/), li = l.match(/^\s*(?:[-*]|\d+\.)\s+(.*)$/);
    if (h) { close(); out += `<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`; }
    else if (li) { const kind = /^\s*\d/.test(l) ? 'ol' : 'ul'; if (list !== kind) { close(); out += `<${kind}>`; list = kind; } out += `<li>${inline(li[1])}</li>`; }
    else if (!l.trim()) close(); else { close(); out += `<p>${inline(l)}</p>`; }
    i++;
  }
  close(); return out;
}

/* ---------- tabs ---------- */
function tab(name) {
  $$('.tabs [role=tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === name)));
  $$('.tab').forEach(s => { s.hidden = s.id !== 'tab-' + name; });
  if (name === 'notebooks' && !notebook) loadNotebooks();
}
$$('.tabs [role=tab]').forEach(b => b.onclick = () => tab(b.dataset.tab));

/* ---------- plan + start ---------- */
const brief = () => ({ topic: $('#topic').value.trim(), instructions: $('#instructions').value.trim(), structure: $('#structure').value.trim(), sourcePreferences: $('#prefs').value.trim() });
$('#make-plan').onclick = async () => {
  const b = $('#make-plan'); notice('');
  if (brief().topic.length < 6) return notice('Write a research question first.');
  b.disabled = true; $('#plan-status').textContent = 'Generating a plan…';
  try { $('#plan').value = (await api('/api/research/plan', { method: 'POST', body: brief() })).plan; $('#plan-box').hidden = false; $('#plan-status').textContent = 'Review and edit the plan below.'; }
  catch (e) { $('#plan-status').textContent = ''; notice(e.message); }
  b.disabled = false;
};
$('#start').onclick = async () => {
  notice(''); const plan = $('#plan').value.trim();
  if (!plan) return notice('Approve a plan before starting.');
  const urls = $('#manual-urls').value.split('\n').map(s => s.trim()).filter(Boolean);
  $('#start').disabled = true;
  try { job = await api('/api/research/jobs', { method: 'POST', body: { ...brief(), plan, manualUrls: urls, requestId: crypto.randomUUID() } }); localStorage.setItem('viora_research_job', job.id); showJob(); follow(job.id); }
  catch (e) { notice(e.message); }
  $('#start').disabled = false;
};
$('#cancel').onclick = async () => { if (job) { try { showJob(await api(`/api/research/jobs/${job.id}/cancel`, { method: 'POST' })); } catch (e) { notice(e.message); } } };
$('#retry').onclick = async () => { try { job = await api(`/api/research/jobs/${job.id}/retry`, { method: 'POST' }); showJob(); follow(job.id); } catch (e) { notice(e.message); } };
$('#new-research').onclick = () => { $('#progress').hidden = true; $('#editor').hidden = false; localStorage.removeItem('viora_research_job'); };

/* ---------- live progress: SSE over fetch (so the auth header is sent), falling back to polling ---------- */
function follow(id) {
  abort?.abort(); clearTimeout(poll); abort = new AbortController();
  (async () => {
    try {
      const r = await fetch(`${API}/api/research/jobs/${id}/events`, { headers: { Authorization: 'Bearer ' + token }, signal: abort.signal });
      if (!r.ok || !r.body) throw new Error('no stream');
      const reader = r.body.getReader(), dec = new TextDecoder(); let buf = '';
      for (;;) {
        const { value, done } = await reader.read(); if (done) break;
        buf += dec.decode(value, { stream: true }); const parts = buf.split('\n\n'); buf = parts.pop();
        for (const p of parts) { const d = p.split('\n').find(x => x.startsWith('data: ')); if (d) showJob(JSON.parse(d.slice(6))); }
      }
    } catch (e) { if (abort.signal.aborted) return; }
    if (abort.signal.aborted) return;
    try { const j = await api('/api/research/jobs/' + id); showJob(j); if (['queued', 'running'].includes(j.status)) poll = setTimeout(() => follow(id), 3000); } catch { poll = setTimeout(() => follow(id), 6000); }
  })();
}
setInterval(() => { if (job && job.status === 'running' && job.startedAt) { $('#elapsed').textContent = fmt(Math.max(0, Math.round((Date.now() - Date.parse(job.startedAt)) / 1000))); } }, 1000);

function showJob(j) {
  if (j) job = j; if (!job) return;
  $('#editor').hidden = true; $('#progress').hidden = false;
  const p = job.progress || {}, active = ['queued', 'running'].includes(job.status);
  $('#stage').textContent = job.status === 'completed' ? 'Research complete' : job.status === 'cancelled' ? 'Research cancelled' : job.status === 'failed' ? 'Research stopped' : job.status === 'interrupted' ? 'Research interrupted' : job.stageLabel || 'Starting';
  $('#activity').textContent = job.error || job.activity || '';
  const pct = Math.round(p.percent || 0);
  $('#bar-fill').style.width = pct + '%'; $('.bar').setAttribute('aria-valuenow', pct);
  $('#pct').textContent = '~' + pct + '%'; $('#elapsed').textContent = fmt(p.elapsedSeconds || 0);
  $('#eta').textContent = p.estimateSeconds ? ` · roughly ${fmt(p.estimateSeconds)} remaining` : '';
  $('#s-found').textContent = p.sourcesDiscovered || 0; $('#s-read').textContent = p.sourcesAnalyzed || 0; $('#s-q').textContent = `${p.questionsCompleted || 0}/${p.questionsTotal || 0}`;
  const idx = job.status === 'completed' ? STAGES.length : Math.max(0, STAGES.indexOf(job.stage));
  $('#stages').innerHTML = STAGES.map((s, n) => `<li class="${n < idx ? 'done' : n === idx && active ? 'now' : ''}">${STAGE_LABEL[s]}</li>`).join('');
  $('#warnings').innerHTML = (job.warnings || []).slice(-5).map(w => `<li>${esc(w)}</li>`).join('');
  $('#cancel').hidden = !active; $('#job-actions').hidden = active;
  $('#retry').hidden = !job.canRetry; $('#open-report').hidden = !job.notebookId;
  $('#open-report').onclick = e => { e.preventDefault(); openNotebook(job.notebookId); };
  renderSources(job.sources || [], $('#source-list'), active);
  $('#src-count').textContent = (job.sources || []).filter(s => !s.removed).length;
  if (!active) localStorage.removeItem('viora_research_job');
  if (job.status === 'completed' && job.notebookId && !showJob.done) { showJob.done = job.id; notice('Report saved to your Notebooks.', true); }
}
function renderSources(list, el, canEdit, onRemove) {
  const items = list.filter(s => !s.removed);
  el.innerHTML = items.length ? items.map(s => `<div class="src"><b>${esc(s.title)}</b><div class="muted small">${esc(s.publisher)}${s.publishedAt ? ' · ' + esc(s.publishedAt) : ''}${s.accessedAt ? ' · accessed ' + esc(s.accessedAt.slice(0, 10)) : ''}</div>
    <a href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener noreferrer">${esc(s.url)}</a>
    ${s.relevance ? `<p class="small">${esc(s.relevance)}</p>` : ''}
    <div><span class="tag ${s.analyzed ? 'ok' : s.status === 'pending' ? '' : 'bad'}">${s.analyzed ? 'Analyzed' : s.status === 'pending' ? 'Pending' : 'Not analyzed'}</span>${s.label ? `<span class="tag">${esc(s.label)}</span>` : ''}${(s.usedIn || []).length ? `<span class="small muted">Used in: ${esc(s.usedIn.join(', '))}</span>` : ''}</div>
    ${s.limitation ? `<p class="small muted">${esc(s.limitation)}</p>` : ''}
    ${canEdit ? `<button class="btn ghost" data-remove="${esc(s.id)}">Remove</button>` : ''}</div>`).join('') : '<p class="muted">No sources yet.</p>';
  el.querySelectorAll('[data-remove]').forEach(b => b.onclick = () => onRemove ? onRemove(b.dataset.remove) : editSource({ action: 'remove', sourceId: b.dataset.remove }));
}
async function editSource(body) { if (!job) return notice('Start a research job first.'); try { showJob(await api(`/api/research/jobs/${job.id}/sources`, { method: 'POST', body })); notice(''); } catch (e) { notice(e.message); } }
$('#add-source').onsubmit = async e => { e.preventDefault(); const u = $('#new-url').value.trim(); if (u) { await editSource({ action: 'add', url: u }); $('#new-url').value = ''; } };

/* ---------- notebooks ---------- */
async function loadNotebooks() {
  try {
    const { notebooks } = await api('/api/notebooks?q=' + encodeURIComponent($('#nb-search').value.trim()));
    $('#nb-list').innerHTML = notebooks.length ? notebooks.map(n => `<button class="nb" data-id="${esc(n.id)}"><b>${esc(n.title)}</b><br><small>${esc(new Date(n.updatedAt).toLocaleString())} · ${n.sourceCount} sources</small><p class="small muted">${esc(n.excerpt)}</p></button>`).join('') : '<p class="muted">No notebooks yet. Finished research is saved here automatically.</p>';
    $$('.nb').forEach(b => b.onclick = () => openNotebook(b.dataset.id));
  } catch (e) { notice(e.message); }
}
let searchT; $('#nb-search').oninput = () => { clearTimeout(searchT); searchT = setTimeout(loadNotebooks, 300); };
async function openNotebook(id) {
  try { notebook = await api('/api/notebooks/' + id); } catch (e) { return notice(e.message); }
  tab('notebooks'); $('#nb-list-view').hidden = true; $('#nb-doc').hidden = false;
  $('#nb-title').value = notebook.title; $('#nb-body').value = notebook.content; $('#nb-rendered').hidden = true; $('#nb-body').hidden = false;
  $('#nb-prompt').textContent = 'Research prompt\n' + [notebook.prompt?.topic, notebook.prompt?.instructions].filter(Boolean).join('\n\n');
  $('#nb-plan').textContent = 'Approved plan\n' + (notebook.plan || '');
  $('#nb-dates').textContent = `Created ${new Date(notebook.createdAt).toLocaleString()} · Last edited ${new Date(notebook.updatedAt).toLocaleString()} · Status: ${notebook.status}`;
  const drop = async sid => {
    try { const r = await api(`/api/notebooks/${notebook.id}/sources/${sid}`, { method: 'DELETE' }); notebook.sources.find(x => x.id === sid).removed = true; renderSources(notebook.sources, $('#nb-sources'), true, drop); notice(r.note, true); }
    catch (e) { notice(e.message); }
  };
  renderSources(notebook.sources || [], $('#nb-sources'), true, drop);
  setSave('Saved');
}
function setSave(t) { $('#save-state').textContent = t; }
async function save(fields) {
  setSave('Saving…');
  try { const r = await api('/api/notebooks/' + notebook.id, { method: 'PUT', body: { ...fields, expectedUpdatedAt: notebook.updatedAt } }); notebook.updatedAt = r.updatedAt; notebook.title = r.title; dirty = false; setSave('Saved'); }
  catch (e) { setSave(e.code === 'edit_conflict' ? 'Not saved: changed elsewhere. Reload.' : 'Not saved. Retrying…'); if (e.code !== 'edit_conflict') { saveTimer = setTimeout(() => save(fields), 4000); } }
}
const queue = () => { dirty = true; setSave('Unsaved changes…'); clearTimeout(saveTimer); saveTimer = setTimeout(() => save({ content: $('#nb-body').value, title: $('#nb-title').value.trim() || notebook.title }), 1200); };
$('#nb-body').oninput = queue; $('#nb-title').oninput = queue;
addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
$('#nb-back').onclick = async () => { clearTimeout(saveTimer); if (dirty) await save({ content: $('#nb-body').value, title: $('#nb-title').value.trim() || notebook.title }); notebook = null; $('#nb-doc').hidden = true; $('#nb-list-view').hidden = false; loadNotebooks(); };
$('#nb-undo').onclick = () => { $('#nb-body').focus(); document.execCommand('undo'); };
$('#nb-redo').onclick = () => { $('#nb-body').focus(); document.execCommand('redo'); };
$('#nb-preview').onclick = e => { const on = $('#nb-rendered').hidden; $('#nb-rendered').hidden = !on; $('#nb-body').hidden = on; e.currentTarget.setAttribute('aria-pressed', on); if (on) $('#nb-rendered').innerHTML = render($('#nb-body').value); };
$('#nb-copy').onclick = async () => { try { await navigator.clipboard.writeText($('#nb-body').value); notice('Report copied.', true); } catch { notice('Copy failed. Select the text and copy it manually.'); } };
$('#nb-export').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([$('#nb-body').value], { type: 'text/markdown' })); a.download = (notebook.title.replace(/[^\w .-]+/g, '') || 'report') + '.md'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
$('#nb-delete').onclick = async () => { if (!confirm('Delete this notebook permanently?')) return; try { await api('/api/notebooks/' + notebook.id, { method: 'DELETE' }); dirty = false; $('#nb-back').click(); } catch (e) { notice(e.message); } };
$('#nb-continue').onclick = async () => {
  try { const p = await api(`/api/notebooks/${notebook.id}/continue`, { method: 'POST' }); $('#topic').value = p.topic; $('#instructions').value = p.instructions; $('#structure').value = p.structure; $('#prefs').value = p.sourcePreferences; $('#plan-box').hidden = true; $('#plan').value = ''; $('#progress').hidden = true; $('#editor').hidden = false; tab('research'); notice('Prompt loaded. Generate a plan to continue researching; the saved report stays unchanged.', true); }
  catch (e) { notice(e.message); }
};

/* ---------- boot ---------- */
(async () => {
  if (!token) { $('#gate').hidden = false; return; }
  $('#app').hidden = false;
  const want = new URLSearchParams(location.search).get('notebook');
  if (want) openNotebook(want);
  try {
    const id = localStorage.getItem('viora_research_job');
    const { jobs } = await api('/api/research/jobs');
    const live = jobs.find(j => ['queued', 'running'].includes(j.status)) || (id && jobs.find(j => j.id === id));
    if (live) { job = await api('/api/research/jobs/' + live.id); showJob(); if (['queued', 'running'].includes(job.status)) follow(job.id); }
  } catch (e) { if (e.message !== 'signed out') notice(e.message); }
})();
