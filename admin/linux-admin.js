/* Linux Engine admin view: status, limits, history and safety controls.
   Pure helpers first (unit-tested in tests/linux-admin.test.mjs), DOM wiring last. */
(function () {
  'use strict';
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const isNum = v => typeof v === 'number' && Number.isFinite(v);

  function fmtUptime(sec) {
    if (!isNum(sec) || sec < 0) return '—';
    if (sec < 90) return Math.round(sec) + ' s';
    if (sec < 5400) return Math.round(sec / 60) + ' min';
    if (sec < 172800) return (sec / 3600).toFixed(1) + ' h';
    return (sec / 86400).toFixed(1) + ' days';
  }
  const fmtMs = ms => !isNum(ms) ? '—' : ms < 1000 ? Math.round(ms) + ' ms' : (ms / 1000).toFixed(1) + ' s';
  const fmtMb = kb => !isNum(kb) ? '—' : kb >= 1024 ? (kb / 1024).toFixed(0) + ' MB' : kb + ' KB';
  const pct = (a, b) => isNum(a) && isNum(b) && b > 0 ? Math.round(a / b * 100) : null;

  /* One state for the whole page: honest about "not configured" and "cannot reach". */
  function stateOf(st) {
    if (!st || st.configured === false) return { key: 'unconfigured', label: 'Not configured', tone: 'off' };
    if (st.reachable === false) return { key: 'unreachable', label: 'Unreachable', tone: 'bad' };
    if (st.suspended) return { key: 'suspended', label: 'Suspended', tone: 'warn' };
    return { key: 'online', label: 'Online', tone: 'good' };
  }

  function cardsModel(st) {
    const state = stateOf(st), e = st && st.engine || {}, h = e.host || {}, sb = e.sandbox || {}, c = e.counts || {};
    const memUsed = isNum(h.memTotalMb) && isNum(h.memFreeMb) ? h.memTotalMb - h.memFreeMb : null;
    const diskUsed = isNum(h.diskTotalGb) && isNum(h.diskFreeGb) ? h.diskTotalGb - h.diskFreeGb : null;
    const memP = pct(memUsed, h.memTotalMb), diskP = pct(diskUsed, h.diskTotalGb);
    return [
      { label: 'Status', value: state.label, note: state.key === 'suspended' ? (st.suspendedReason ? 'Reason: ' + st.suspendedReason : 'Paused by an administrator') : state.key === 'unreachable' ? (st.error || 'The engine did not answer') : state.key === 'online' ? 'Accepting commands' : '', tone: state.tone },
      { label: 'Uptime', value: state.key === 'online' || state.key === 'suspended' ? fmtUptime(e.uptimeSec) : '—', note: e.version ? 'Engine ' + e.version : '' },
      { label: 'CPU', value: isNum(h.cpus) ? h.cpus + ' cores' : '—', note: [h.arch, isNum(h.load1) ? 'load ' + h.load1.toFixed(2) : ''].filter(Boolean).join(' · ') },
      { label: 'Memory', value: memP == null ? '—' : memP + '% used', note: isNum(h.memTotalMb) ? (memUsed / 1024).toFixed(1) + ' of ' + (h.memTotalMb / 1024).toFixed(1) + ' GB' : '' },
      { label: 'Disk', value: diskP == null ? '—' : diskP + '% used', note: isNum(h.diskTotalGb) ? diskUsed.toFixed(0) + ' of ' + h.diskTotalGb.toFixed(0) + ' GB' : '' },
      { label: 'Sandbox', value: sb.backend || '—', note: [sb.network ? 'network: ' + sb.network : '', sb.memoryLimit ? 'memory: ' + sb.memoryLimit : ''].filter(Boolean).join(' · '), tone: sb.backend && sb.backend !== 'bwrap' ? 'warn' : undefined },
      { label: 'Running now', value: Array.isArray(e.running) ? String(e.running.length) : '—', note: isNum(e.workspaces) ? e.workspaces + ' workspaces' : '' },
      { label: 'Commands', value: isNum(c.total) ? String(c.total) : '—', note: isNum(c.total) ? (c.errors || 0) + ' errors · ' + (c.timeouts || 0) + ' timeouts · ' + (c.last24h || 0) + ' in 24 h' : '' }
    ];
  }

  function limitsRows(l) {
    if (!l) return [];
    const rows = [['Default timeout', isNum(l.timeoutSec) ? l.timeoutSec + ' s' : '—'], ['Maximum timeout', isNum(l.maxTimeoutSec) ? l.maxTimeoutSec + ' s' : '—'], ['Memory', isNum(l.memoryMb) ? l.memoryMb + ' MB' : '—'],
      ['CPU time', isNum(l.cpuSeconds) ? l.cpuSeconds + ' s' : '—'], ['Output kept', isNum(l.outputKb) ? l.outputKb + ' KB' : '—'], ['Disk per account', isNum(l.diskQuotaMb) ? l.diskQuotaMb + ' MB' : '—'], ['Commands at once', isNum(l.maxConcurrent) ? String(l.maxConcurrent) : '—']];
    return rows;
  }

  function resultOf(it) {
    if (it.error) return { text: it.error, tone: 'bad' };
    if (it.timedOut) return { text: 'timed out', tone: 'bad' };
    if (it.signal) return { text: 'killed (' + it.signal + ')', tone: 'bad' };
    if (it.exitCode == null) return { text: it.tool && it.tool !== 'exec' ? 'ok' : '—', tone: 'off' };
    return it.exitCode === 0 ? { text: 'exit 0', tone: 'good' } : { text: 'exit ' + it.exitCode, tone: 'bad' };
  }
  function historyRowModel(it) {
    const r = resultOf(it);
    return { when: it.at ? new Date(it.at).toLocaleString([], { dateStyle: 'short', timeStyle: 'medium' }) : '—', user: String(it.userHash || '').slice(0, 8) || '—',
      action: (it.tool || 'exec') + ': ' + String(it.command || it.path || '').slice(0, 120), result: r.text, tone: r.tone, time: fmtMs(it.durationMs), cpu: fmtMs(it.cpuMs), mem: fmtMb(it.maxRssKb), out: isNum(it.outputBytes) ? fmtMb(it.outputBytes / 1024) : '—', credits: isNum(it.credits) ? String(it.credits) : '—' };
  }
  function cardHtml(c) { return '<article class="card stat"' + (c.tone ? ' data-tone="' + esc(c.tone) + '"' : '') + '><div class="stat-label">' + esc(c.label) + '</div><div class="stat-value">' + esc(c.value) + '</div><div class="stat-note">' + esc(c.note || '') + '</div></article>'; }
  function historyHtml(items) {
    if (!items || !items.length) return '<tr><td colspan="9" class="empty">No commands have run yet.</td></tr>';
    return items.map(it => { const r = historyRowModel(it); return '<tr><td data-label="When">' + esc(r.when) + '</td><td data-label="Account"><code>' + esc(r.user) + '</code></td><td data-label="Action"><code class="lx-cmd">' + esc(r.action) + '</code></td><td data-label="Result"><span class="lx-res" data-tone="' + r.tone + '">' + esc(r.result) + '</span></td><td data-label="Time">' + esc(r.time) + '</td><td data-label="CPU">' + esc(r.cpu) + '</td><td data-label="Peak memory">' + esc(r.mem) + '</td><td data-label="Output">' + esc(r.out) + '</td><td data-label="Credits">' + esc(r.credits) + '</td></tr>'; }).join('');
  }
  function runningHtml(list) {
    if (!list || !list.length) return '<div class="sc-empty">Nothing is running.</div>';
    return list.map(r => '<div class="lx-run"><code>' + esc(String(r.userHash || '').slice(0, 8)) + '</code><span>' + esc(String(r.command || '').slice(0, 140)) + '</span></div>').join('');
  }
  /* The reset form must show the same address twice; compare case-insensitively like email accounts do. */
  const resetOk = (a, b) => { const x = String(a || '').trim().toLowerCase(), y = String(b || '').trim().toLowerCase(); return !!x && x === y && x.includes('@'); };

  const lib = { esc, fmtUptime, fmtMs, fmtMb, stateOf, cardsModel, limitsRows, resultOf, historyRowModel, cardHtml, historyHtml, runningHtml, resetOk };
  if (typeof module !== 'undefined' && module.exports) module.exports = lib;
  if (typeof document === 'undefined') return;

  /* ---------- page wiring ---------- */
  const API = 'https://viora-auth-website.onrender.com';
  const $ = s => document.querySelector(s);
  const token = () => { try { return sessionStorage.getItem('viora_admin_session') || JSON.parse(localStorage.getItem('viora_session') || 'null')?.token || ''; } catch { return ''; } };
  async function api(path, options = {}) {
    const r = await fetch(API + path, { ...options, headers: { Authorization: 'Bearer ' + token(), 'Content-Type': 'application/json', ...(options.headers || {}) }, cache: 'no-store' });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'Request failed (' + r.status + ').');
    return d;
  }
  const say = (msg = '', bad = false) => { const el = $('#lx-status-msg'); el.textContent = msg; el.dataset.error = String(bad); };
  const showErr = e => { const el = $('#lx-error'); el.textContent = e ? (e.message || String(e)) : ''; el.classList.toggle('show', !!e); };
  let status = null, timer = 0, busy = false;

  function renderStatus() {
    const state = stateOf(status), off = state.key === 'unconfigured';
    $('#lx-empty').hidden = !off; $('#lx-main').hidden = off;
    if (off) return;
    $('#lx-cards').innerHTML = cardsModel(status).map(cardHtml).join('');
    $('#lx-limits').innerHTML = limitsRows(status.engine && status.engine.limits).map(([k, v]) => '<div class="health-row"><span>' + esc(k) + '</span><span class="val">' + esc(v) + '</span></div>').join('') || '<div class="sc-empty">Limits are shown when the engine is reachable.</div>';
    const running = (status.engine && status.engine.running) || [];
    $('#lx-running').innerHTML = runningHtml(running); $('#lx-running-count').textContent = running.length + ' running';
    const up = state.key === 'online' || state.key === 'suspended';
    $('#lx-suspend').disabled = busy || state.key !== 'online'; $('#lx-resume').disabled = busy || state.key !== 'suspended'; $('#lx-restart').disabled = busy || (!up && state.key !== 'unreachable');
    $('#lx-suspended-note').textContent = state.key === 'suspended' ? 'Suspended: every new command is refused. Files are kept. Resume to let Viora use Linux again.' : 'Suspending blocks every new command immediately. Files are kept.';
    const c = status.credits; $('#lx-usage-line').textContent = c ? 'Linux credits: ' + c.perWindow + ' per account every ' + c.windowHours + ' hours.' : '';
  }
  async function loadStatus() {
    try { showErr(null); status = await api('/api/admin/linux/status'); renderStatus(); if (stateOf(status).key === 'online' || stateOf(status).key === 'suspended') await loadHistory(true); }
    catch (e) { showErr(e); }
  }
  async function loadHistory(quiet) {
    const email = $('#lx-filter').value.trim();
    try { const d = await api('/api/admin/linux/history?limit=50' + (email ? '&email=' + encodeURIComponent(email) : '')); $('#lx-history').innerHTML = historyHtml(d.items); }
    catch (e) { if (!quiet) showErr(e); }
  }
  async function act(path, body, doneMsg) {
    busy = true; renderStatus(); showErr(null); say('Working…');
    try { await api(path, { method: 'POST', body: JSON.stringify(body || {}) }); say(doneMsg); }
    catch (e) { showErr(e); say('', true); }
    finally { busy = false; await loadStatus(); }
  }
  $('#lx-refresh').addEventListener('click', loadStatus);
  $('#lx-filter-go').addEventListener('click', () => loadHistory(false));
  $('#lx-filter').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); loadHistory(false); } });
  $('#lx-suspend').addEventListener('click', () => {
    if (!confirm('Suspend the Linux Engine? Every new command will be refused until you resume it. Running commands are not interrupted. Files are kept.')) return;
    const reason = (prompt('Reason (optional, shown to admins):', '') || '').trim().slice(0, 200);
    act('/api/admin/linux/suspend', { reason }, 'Linux Engine suspended.');
  });
  $('#lx-resume').addEventListener('click', () => act('/api/admin/linux/resume', {}, 'Linux Engine resumed.'));
  $('#lx-restart').addEventListener('click', () => {
    if (!confirm('Restart the Linux Engine? Running commands are killed and the engine is unreachable for up to about 20 seconds. Files are kept.')) return;
    act('/api/admin/linux/restart', {}, 'Restart requested. The engine may be unreachable for a few seconds.');
  });
  $('#lx-reset-form').addEventListener('submit', e => {
    e.preventDefault();
    const a = $('#lx-reset-email').value, b = $('#lx-reset-confirm').value;
    if (!resetOk(a, b)) { showErr(new Error('Type the same account email in both boxes.')); return; }
    if (!confirm('Permanently delete every file in ' + a.trim() + '’s Linux workspace? This cannot be undone.')) return;
    act('/api/admin/linux/workspace/reset', { email: a.trim(), confirm: b.trim() }, 'Workspace deleted for ' + a.trim() + '.').then(() => { $('#lx-reset-email').value = ''; $('#lx-reset-confirm').value = ''; });
  });

  /* Poll only while this view is on screen and the tab is visible. */
  const view = $('#view-linux');
  const stop = () => { clearInterval(timer); timer = 0; };
  const sync = () => {
    const open = view.classList.contains('active') && !document.hidden;
    if (open && !timer) { loadStatus(); timer = setInterval(loadStatus, 8000); } else if (!open) stop();
  };
  new MutationObserver(sync).observe(view, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('visibilitychange', sync);
  sync();
})();
