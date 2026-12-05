/* Admin → Credit Management. Talks only to the protected /api/admin/credits/* routes on viora-auth; the server checks
   the administrator session on every call, validates every value and writes each change to the immutable audit log.
   This page never computes a balance itself: it shows what the server returns after each change. */
(() => {
  'use strict';
  const API = 'https://viora-auth-website.onrender.com';
  const $ = (s, root = document) => root.querySelector(s);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const token = () => { try { return sessionStorage.getItem('viora_admin_session') || JSON.parse(localStorage.getItem('viora_session') || 'null')?.token || ''; } catch { return ''; } };
  const num = n => (Number.isFinite(n) ? n.toLocaleString() : '—');
  const when = iso => { if (!iso) return '—'; const d = new Date(iso); return isNaN(d) ? '—' : d.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); };
  const countdown = iso => {
    if (!iso) return 'Not running';
    const ms = Date.parse(iso) - Date.now(); if (!(ms > 0)) return 'Due now';
    const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
    return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m ${String(s % 60).padStart(2, '0')}s`;
  };
  const ACTION_LABEL = { grant: 'Grant credits', remove: 'Remove credits', allowance: 'Set allowance', reset: 'Reset credits' };
  const TYPE_LABEL = { spend: 'Used', refund: 'Refund', grant: 'Granted', remove: 'Removed', allowance: 'Allowance', admin_reset: 'Admin reset', window_reset: 'Window reset' };

  let root, state = { q: '', filter: 'all', page: 1, pageSize: 25, users: [], total: 0, pages: 1, config: null, catalog: [], selected: null, busy: false, loaded: false };

  async function api(path, options = {}) {
    const res = await fetch(API + path, { ...options, headers: { Authorization: 'Bearer ' + token(), 'Content-Type': 'application/json', ...(options.headers || {}) }, cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Credit request failed (HTTP ' + res.status + ').');
    return data;
  }

  function toast(message, kind = 'ok') {
    let box = $('#cr-toasts'); if (!box) { box = document.createElement('div'); box.id = 'cr-toasts'; box.className = 'cr-toasts'; box.setAttribute('aria-live', 'polite'); document.body.append(box); }
    const el = document.createElement('div'); el.className = 'cr-toast ' + kind; el.textContent = message; box.append(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, kind === 'err' ? 6500 : 3800);
  }

  function build() {
    root = $('#credits-admin'); if (!root || root.dataset.ready) return !!root; root.dataset.ready = '1';
    root.innerHTML = `
      <div class="cr-grid">
        <section class="card cr-users-card">
          <div class="card-head"><h3>Accounts</h3><span class="cr-muted" id="cr-count"></span></div>
          <div class="card-body">
            <form class="toolbar cr-toolbar" id="cr-search-form">
              <input class="input" id="cr-q" type="search" placeholder="Search email, name or user ID" aria-label="Search users by email, name or user ID">
              <select class="select" id="cr-filter" aria-label="Filter accounts">
                <option value="all">All accounts</option><option value="active">Window running</option><option value="low">Running low (≤20%)</option><option value="empty">Out of credits</option><option value="bonus">Has bonus credits</option><option value="custom">Custom allowance</option>
              </select>
              <button class="btn primary" type="submit">Search</button><button class="btn" type="button" id="cr-clear">Clear</button>
            </form>
            <div class="table-wrap"><table class="table cr-table"><thead><tr><th>User</th><th>Credits</th><th>Allowance</th><th>Bonus</th><th>Used</th><th>Next reset</th><th></th></tr></thead><tbody id="cr-rows"><tr><td colspan="7" class="empty">Loading…</td></tr></tbody></table></div>
            <div class="cr-pager"><button class="btn" type="button" id="cr-prev">← Previous</button><span id="cr-page" class="cr-muted"></span><button class="btn" type="button" id="cr-next">Next →</button>
              <select class="select" id="cr-size" aria-label="Rows per page"><option>10</option><option selected>25</option><option>50</option><option>100</option></select></div>
          </div>
        </section>

        <section class="card cr-detail" id="cr-detail" hidden>
          <div class="card-head"><h3 id="cr-d-title">Account</h3><button class="btn" type="button" id="cr-d-close">Close</button></div>
          <div class="card-body">
            <div class="cr-d-id" id="cr-d-id"></div>
            <div class="cr-stats" id="cr-d-stats"></div>
            <div class="cr-actions">
              <button class="btn primary" type="button" data-cr-action="grant">＋ Grant Credits</button>
              <button class="btn danger" type="button" data-cr-action="remove">－ Remove Credits</button>
              <button class="btn" type="button" data-cr-action="allowance">Set Allowance</button>
              <button class="btn" type="button" data-cr-action="reset">↺ Reset Credits</button>
            </div>
            <h4 class="cr-h4">Credit transaction history</h4>
            <div class="table-wrap cr-ledger-wrap"><table class="table cr-ledger"><thead><tr><th>When</th><th>Type</th><th>Amount</th><th>Balance after</th><th>By / feature</th><th>Reason</th></tr></thead><tbody id="cr-d-ledger"></tbody></table></div>
          </div>
        </section>

        <section class="card cr-config-card">
          <div class="card-head"><h3>Allowance &amp; feature costs</h3><span class="cr-muted" id="cr-config-meta"></span></div>
          <div class="card-body">
            <form id="cr-config-form" class="cr-config">
              <div class="cr-config-top">
                <label class="cr-switch"><input type="checkbox" id="cr-enabled"> <span>Credit system enabled</span></label>
                <label class="cr-field">Default allowance <input class="input" id="cr-allowance" type="number" min="0" max="1000000" step="1" required></label>
                <label class="cr-field">Reset window (hours) <input class="input" id="cr-window" type="number" min="1" max="168" step="1" required></label>
                <label class="cr-switch"><input type="checkbox" id="cr-ex-admin"> <span>Administrators unlimited</span></label>
                <label class="cr-switch"><input type="checkbox" id="cr-ex-premium"> <span>Premium accounts unlimited</span></label>
              </div>
              <div class="cr-costs" id="cr-costs"></div>
              <div class="cr-config-foot"><label class="cr-field cr-grow">Reason (optional) <input class="input" id="cr-config-reason" maxlength="200" placeholder="Why the change is being made"></label><button class="btn primary" type="submit">Save configuration</button></div>
              <p class="cr-muted cr-fine">Costs are whole credits per request and are enforced on the server. Changes apply to the next request; balances already spent are not changed.</p>
            </form>
          </div>
        </section>

        <section class="card cr-audit-card">
          <div class="card-head"><h3>Credit audit log</h3><button class="btn" type="button" id="cr-audit-reload">Refresh</button></div>
          <div class="card-body"><div class="table-wrap"><table class="table cr-audit"><thead><tr><th>When</th><th>Administrator</th><th>Action</th><th>Account</th><th>Change</th><th>Reason</th></tr></thead><tbody id="cr-audit-rows"><tr><td colspan="6" class="empty">Loading…</td></tr></tbody></table></div>
            <p class="cr-muted cr-fine">Every credit change and configuration change is stored as a separate, protected audit record.</p></div>
        </section>
      </div>
      <dialog class="cr-dialog" id="cr-dialog" aria-labelledby="cr-dlg-title">
        <form method="dialog" id="cr-dlg-form">
          <h3 id="cr-dlg-title">Confirm</h3>
          <p class="cr-dlg-who" id="cr-dlg-who"></p>
          <div id="cr-dlg-fields"></div>
          <label class="cr-field">Reason (optional, saved in the audit log) <textarea class="input" id="cr-dlg-reason" maxlength="200" rows="2"></textarea></label>
          <p class="cr-dlg-summary" id="cr-dlg-summary"></p>
          <p class="error" id="cr-dlg-error" role="alert"></p>
          <div class="cr-dlg-buttons"><button class="btn" value="cancel" type="button" id="cr-dlg-cancel">Cancel</button><button class="btn primary" id="cr-dlg-ok" type="submit">Confirm</button></div>
        </form>
      </dialog>`;
    $('#cr-search-form').addEventListener('submit', e => { e.preventDefault(); state.q = $('#cr-q').value.trim(); state.filter = $('#cr-filter').value; state.page = 1; loadUsers(); });
    $('#cr-clear').onclick = () => { $('#cr-q').value = ''; $('#cr-filter').value = 'all'; state.q = ''; state.filter = 'all'; state.page = 1; loadUsers(); };
    $('#cr-prev').onclick = () => { if (state.page > 1) { state.page--; loadUsers(); } };
    $('#cr-next').onclick = () => { if (state.page < state.pages) { state.page++; loadUsers(); } };
    $('#cr-size').onchange = e => { state.pageSize = Number(e.target.value); state.page = 1; loadUsers(); };
    $('#cr-rows').addEventListener('click', e => { const b = e.target.closest('[data-cr-open]'); if (b) openUser(b.dataset.crOpen); });
    $('#cr-d-close').onclick = () => { state.selected = null; $('#cr-detail').hidden = true; };
    root.querySelectorAll('[data-cr-action]').forEach(b => b.addEventListener('click', () => openAction(b.dataset.crAction)));
    $('#cr-config-form').addEventListener('submit', e => { e.preventDefault(); saveConfig(); });
    $('#cr-audit-reload').onclick = loadAudit;
    $('#cr-dlg-cancel').onclick = () => $('#cr-dialog').close();
    $('#credits-refresh')?.addEventListener('click', () => load(true));
    return true;
  }

  function creditCell(c) {
    if (!c) return '<span class="cr-muted">—</span>';
    const frac = c.total > 0 ? Math.max(0, Math.min(1, c.remaining / c.total)) : 0;
    const tone = c.remaining <= 0 ? 'empty' : frac <= 0.2 ? 'low' : 'ok';
    return `<div class="cr-meter" data-tone="${tone}"><b>${num(c.remaining)}</b><span>/ ${num(c.total)}</span><i style="--f:${frac.toFixed(3)}"></i></div>`;
  }

  function renderUsers() {
    const rows = $('#cr-rows');
    if (!state.users.length) { rows.innerHTML = '<tr><td colspan="7" class="empty">No accounts match.</td></tr>'; }
    else rows.innerHTML = state.users.map(u => {
      const c = u.credits, exempt = (u.admin && state.config?.exemptAdmins) || (u.premium && state.config?.exemptPremium);
      return `<tr>
        <td><div class="cr-user"><b>${esc(u.name || u.email)}</b><small>${esc(u.email)}${u.accountId ? ' · ' + esc(u.accountId) : ''}</small>
          <span class="cr-tags">${u.admin ? '<em>admin</em>' : ''}${u.premium ? '<em>premium</em>' : ''}${u.status === 'suspended' ? '<em class="bad">suspended</em>' : ''}${exempt ? '<em>unlimited</em>' : ''}</span></div></td>
        <td>${creditCell(c)}</td>
        <td>${c ? num(c.allowance) + (c.allowanceOverride !== null ? ' <em class="cr-chip">custom</em>' : '') : '—'}</td>
        <td>${c ? num(c.bonus) : '—'}</td>
        <td>${c ? num(c.used) : '—'}</td>
        <td title="${c?.resetAt ? esc(when(c.resetAt)) : ''}">${c ? esc(countdown(c.resetAt)) : '—'}</td>
        <td><button class="btn" type="button" data-cr-open="${esc(u.email)}">Manage</button></td></tr>`;
    }).join('');
    $('#cr-count').textContent = state.total + (state.total === 1 ? ' account' : ' accounts');
    $('#cr-page').textContent = `Page ${state.page} of ${state.pages}`;
    $('#cr-prev').disabled = state.page <= 1; $('#cr-next').disabled = state.page >= state.pages;
  }

  async function loadUsers() {
    $('#cr-rows').innerHTML = '<tr><td colspan="7" class="empty">Loading…</td></tr>';
    try {
      const qs = new URLSearchParams({ q: state.q, filter: state.filter, page: String(state.page), pageSize: String(state.pageSize) });
      const data = await api('/api/admin/credits/users?' + qs);
      Object.assign(state, { users: data.users || [], total: data.total || 0, pages: data.pages || 1, config: data.config || state.config });
      renderUsers();
      if (data.truncated || data.filterTruncated) toast('Only the first accounts were scanned for this filter. Narrow the search for complete results.', 'warn');
    } catch (e) { $('#cr-rows').innerHTML = `<tr><td colspan="7" class="empty">${esc(e.message)}</td></tr>`; toast(e.message, 'err'); }
  }

  function renderDetail() {
    const s = state.selected; if (!s) return;
    const { user: u, credits: c } = s;
    $('#cr-detail').hidden = false;
    $('#cr-d-title').textContent = u.name || u.email;
    const exempt = (u.admin && state.config?.exemptAdmins) || (u.premium && state.config?.exemptPremium);
    $('#cr-d-id').innerHTML = `<span>${esc(u.email)}</span>${u.accountId ? `<code>${esc(u.accountId)}</code>` : ''}${exempt ? '<em class="cr-chip">Unlimited (exempt)</em>' : ''}`;
    $('#cr-d-stats').innerHTML = [
      ['Remaining', num(c.remaining)], ['Total allowance', num(c.allowance) + (c.allowanceOverride !== null ? ' (custom)' : ' (default)')], ['Bonus', num(c.bonus)],
      ['Used this window', num(c.used)], ['Next reset', c.resetAt ? `${countdown(c.resetAt)}<small>${esc(when(c.resetAt))}</small>` : 'Not running<small>starts with the next request</small>'], ['Lifetime used', num(c.lifetimeSpent)]
    ].map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`).join('');
    const ledger = c.recent || [];
    $('#cr-d-ledger').innerHTML = ledger.length ? ledger.map(e => `<tr data-type="${esc(e.type)}">
      <td>${esc(when(e.at))}</td><td><span class="cr-type">${esc(TYPE_LABEL[e.type] || e.type)}</span></td>
      <td class="cr-amt ${e.amount > 0 ? 'plus' : e.amount < 0 ? 'minus' : ''}">${e.amount > 0 ? '+' : ''}${num(e.amount)}</td>
      <td>${num(e.balanceAfter)}</td>
      <td>${e.actor ? esc(e.actor) : e.feature ? esc(e.feature) : '<span class="cr-muted">system</span>'}</td>
      <td>${esc(e.reason || e.note || (e.type === 'allowance' ? `${e.from ?? 'default'} → ${e.to ?? 'default'}` : ''))}</td></tr>`).join('') : '<tr><td colspan="6" class="empty">No transactions yet.</td></tr>';
  }

  async function openUser(email) {
    try {
      state.selected = await api('/api/admin/credits/user?email=' + encodeURIComponent(email));
      renderDetail();
      $('#cr-detail').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) { toast(e.message, 'err'); }
  }

  function openAction(action) {
    const s = state.selected; if (!s) return;
    const dlg = $('#cr-dialog'), c = s.credits;
    $('#cr-dlg-title').textContent = ACTION_LABEL[action];
    $('#cr-dlg-who').textContent = `${s.user.email} · ${num(c.remaining)} credits left (${num(c.allowance)} allowance + ${num(c.bonus)} bonus)`;
    $('#cr-dlg-reason').value = ''; $('#cr-dlg-error').textContent = '';
    const fields = $('#cr-dlg-fields'), summary = $('#cr-dlg-summary'), ok = $('#cr-dlg-ok');
    ok.className = 'btn ' + (action === 'remove' || action === 'reset' ? 'danger' : 'primary');
    if (action === 'grant' || action === 'remove') {
      fields.innerHTML = `<label class="cr-field">Credits to ${action === 'grant' ? 'add' : 'remove'} <input class="input" id="cr-dlg-amount" type="number" min="1" max="1000000" step="1" required></label>`;
      const upd = () => { const n = Number($('#cr-dlg-amount').value) || 0;
        summary.textContent = action === 'grant' ? `Adds ${num(n)} bonus credits. Bonus credits never expire, survive normal resets and are used after the allowance.` : `Removes up to ${num(n)} credits: bonus credits first, then this window's allowance (which returns at the next reset). The balance never goes below zero.`; };
      $('#cr-dlg-amount').addEventListener('input', upd); upd();
    } else if (action === 'allowance') {
      fields.innerHTML = `<label class="cr-field">Allowance per ${esc(state.config?.windowHours || 5)}-hour window <input class="input" id="cr-dlg-allowance" type="number" min="0" max="1000000" step="1" value="${c.allowance}"></label>
        <label class="cr-switch"><input type="checkbox" id="cr-dlg-default" ${c.allowanceOverride === null ? 'checked' : ''}> <span>Use the default allowance (${num(state.config?.defaultAllowance)})</span></label>`;
      const upd = () => { const d = $('#cr-dlg-default').checked; $('#cr-dlg-allowance').disabled = d; summary.textContent = d ? 'The account follows the default allowance, including future changes to it.' : 'Credits already used in this window still count against the new allowance.'; };
      $('#cr-dlg-default').onchange = upd; upd();
    } else {
      fields.innerHTML = `<label class="cr-switch"><input type="checkbox" id="cr-dlg-clearbonus"> <span>Also remove ${num(c.bonus)} bonus credits</span></label>`;
      summary.textContent = 'Refills the allowance now and stops the reset timer. It starts again with the next paid request.';
    }
    dlg.showModal();
    $('#cr-dlg-form').onsubmit = async e => {
      e.preventDefault(); if (state.busy) return;
      const body = { email: s.user.email, action, reason: $('#cr-dlg-reason').value.trim() };
      if (action === 'grant' || action === 'remove') {
        const n = Number($('#cr-dlg-amount').value);
        if (!Number.isInteger(n) || n < 1 || n > 1e6) { $('#cr-dlg-error').textContent = 'Enter a whole number from 1 to 1,000,000.'; return; }
        body.amount = n;
      } else if (action === 'allowance') {
        if ($('#cr-dlg-default').checked) body.allowance = null;
        else { const n = Number($('#cr-dlg-allowance').value); if (!Number.isInteger(n) || n < 0 || n > 1e6) { $('#cr-dlg-error').textContent = 'Enter a whole number from 0 to 1,000,000.'; return; } body.allowance = n; }
      } else body.clearBonus = $('#cr-dlg-clearbonus').checked;
      state.busy = true; ok.disabled = true; ok.textContent = 'Saving…';
      try {
        const r = await api('/api/admin/credits/adjust', { method: 'POST', body: JSON.stringify(body) });
        dlg.close();
        toast(`${ACTION_LABEL[action]}: ${s.user.email} now has ${num(r.credits.remaining)} credits.`);
        await openUser(s.user.email); loadUsers(); loadAudit();
      } catch (err) { $('#cr-dlg-error').textContent = err.message; toast(err.message, 'err'); }
      finally { state.busy = false; ok.disabled = false; ok.textContent = 'Confirm'; }
    };
  }

  function renderConfig() {
    const c = state.config; if (!c) return;
    $('#cr-enabled').checked = c.enabled; $('#cr-allowance').value = c.defaultAllowance; $('#cr-window').value = c.windowHours;
    $('#cr-ex-admin').checked = c.exemptAdmins; $('#cr-ex-premium').checked = c.exemptPremium;
    const groups = {};
    for (const f of state.catalog) (groups[f.group] ||= []).push(f);
    $('#cr-costs').innerHTML = Object.entries(groups).map(([g, list]) => `<fieldset><legend>${esc(g)}</legend>${list.map(f => `
      <label class="cr-cost" title="${esc(f.hint)}"><span>${esc(f.label)}<small>${esc(f.hint)}</small></span><input class="input" type="number" min="0" max="1000" step="1" data-cost="${esc(f.id)}" value="${c.costs[f.id]}" aria-label="Credit cost for ${esc(f.label)}"></label>`).join('')}</fieldset>`).join('');
    $('#cr-config-meta').textContent = c.updatedAt ? `Last changed ${when(c.updatedAt)} by ${c.updatedBy || 'unknown'}` : 'Using built-in defaults';
  }

  async function loadConfig() {
    try { const d = await api('/api/admin/credits/config'); state.config = d.config; state.catalog = d.catalog || []; renderConfig(); }
    catch (e) { toast(e.message, 'err'); }
  }

  async function saveConfig() {
    const costs = {};
    for (const input of root.querySelectorAll('[data-cost]')) {
      const n = Number(input.value);
      if (!Number.isInteger(n) || n < 0 || n > 1000) { toast('Each cost must be a whole number from 0 to 1,000.', 'err'); input.focus(); return; }
      costs[input.dataset.cost] = n;
    }
    const body = { enabled: $('#cr-enabled').checked, defaultAllowance: Number($('#cr-allowance').value), windowHours: Number($('#cr-window').value), exemptAdmins: $('#cr-ex-admin').checked, exemptPremium: $('#cr-ex-premium').checked, costs, reason: $('#cr-config-reason').value.trim() };
    if (!Number.isInteger(body.defaultAllowance) || body.defaultAllowance < 0) { toast('The default allowance must be a whole number.', 'err'); return; }
    if (!Number.isInteger(body.windowHours) || body.windowHours < 1 || body.windowHours > 168) { toast('The reset window must be 1 to 168 hours.', 'err'); return; }
    const off = state.config?.enabled && !body.enabled;
    if (!confirm(off ? 'Turn the credit system OFF? Every account will be able to use AI features without limits until it is turned back on.' : 'Save the credit configuration? New prices and allowances apply to the next request for every account.')) return;
    try {
      const r = await api('/api/admin/credits/config', { method: 'POST', body: JSON.stringify(body) });
      state.config = r.config; renderConfig(); $('#cr-config-reason').value = '';
      const n = Object.keys(r.changed || {}).length;
      toast(n ? `Configuration saved (${n} change${n === 1 ? '' : 's'}).` : 'Nothing changed.');
      loadAudit(); loadUsers();
    } catch (e) { toast(e.message, 'err'); }
  }

  function describeAudit(e) {
    const d = e.details || {};
    if (e.action === 'credits_config_changed') return Object.entries(d.changed || {}).map(([k, v]) => `${k}: ${v.from} → ${v.to}`).join(', ') || '—';
    const b = d.before, a = d.after;
    const amount = d.amount ? (e.action === 'credits_remove' ? '−' : '+') + num(d.amount) + ' · ' : e.action === 'credits_allowance' ? `allowance ${d.allowance ?? 'default'} · ` : '';
    return amount + (b && a ? `${num(b.remaining)} → ${num(a.remaining)}` : '');
  }

  async function loadAudit() {
    const rows = $('#cr-audit-rows');
    try {
      const d = await api('/api/admin/credits/audit');
      const ev = d.events || [];
      rows.innerHTML = ev.length ? ev.slice(0, 100).map(e => `<tr><td>${esc(when(e.timestamp || e.at))}</td><td>${esc(e.actor)}</td><td><span class="cr-type ${e.outcome === 'failed' ? 'bad' : ''}">${esc(String(e.action).replace('credits_', '').replace('_', ' '))}${e.outcome === 'failed' ? ' (failed)' : ''}</span></td><td>${esc(e.target)}</td><td>${esc(describeAudit(e))}</td><td>${esc(e.details?.reason || '')}</td></tr>`).join('') : '<tr><td colspan="6" class="empty">No credit changes recorded yet.</td></tr>';
    } catch (e) { rows.innerHTML = `<tr><td colspan="6" class="empty">${esc(e.message)}</td></tr>`; }
  }

  async function load(force = false) {
    if (!build()) return;
    if (state.loaded && !force) { loadUsers(); return; }
    state.loaded = true;
    await loadConfig();
    await Promise.all([loadUsers(), loadAudit()]);
    if (state.selected) openUser(state.selected.user.email);
  }

  window.VioraCreditsAdmin = { load, open: email => { if (build()) openUser(email); } };
  if (location.hash === '#credits') document.addEventListener('DOMContentLoaded', () => setTimeout(() => load(), 0));
})();
