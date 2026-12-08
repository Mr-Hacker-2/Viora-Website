/* Chat cards for plugin activity (classic script; app.html calls VioraPlugins.cardsHtml for each assistant message).
   Cards show what really happened: the data a plugin returned, a Connect button when an app is not connected, or the exact change waiting
   for the person's confirmation. Everything from a plugin is untrusted text and is HTML-escaped here. */
(() => {
  const API = 'https://viora-auth-website.onrender.com';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clip = (s, n) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n) + '…' : s; };
  // Confirmation outcomes survive a reload, so an answered request never offers Confirm again.
  const STORE = 'viora_plugin_confirmations';
  const done = new Map((() => { try { return JSON.parse(localStorage.getItem(STORE) || '[]'); } catch { return []; } })()); // confirmation token -> { ok, data, error, cancelled }
  const remember = (t, result) => {
    done.set(t, result);
    try { localStorage.setItem(STORE, JSON.stringify([...done].slice(-30))); } catch { /* storage blocked or full */ }
  };
  const token = () => { try { return JSON.parse(localStorage.getItem('viora_session') || 'null')?.token || ''; } catch { return ''; } };
  const link = (u, t) => /^https:\/\//i.test(u || '') ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>` : esc(t);

  if (!document.getElementById('plc-style')) {
    const css = document.createElement('style'); css.id = 'plc-style';
    css.textContent = `.plc{margin:10px 0;border:1px solid var(--line,#ffffff22);border-radius:14px;background:var(--panel,#1e192b);overflow:hidden;font-size:13.5px}
.plc>summary,.plc>header{display:flex;gap:8px;align-items:center;justify-content:space-between;padding:10px 14px;cursor:pointer;list-style:none;font-weight:600}
.plc>summary::-webkit-details-marker{display:none}.plc small{color:var(--muted,#aba4bd);font-weight:500}
.plc-body{padding:4px 14px 12px;overflow-x:auto}.plc table{border-collapse:collapse;width:100%;font-size:13px}
.plc th,.plc td{padding:6px 8px;text-align:left;border-bottom:1px solid var(--line,#ffffff14);vertical-align:top;overflow-wrap:anywhere}
.plc th{color:var(--muted,#aba4bd);font-weight:600;font-size:12px}.plc pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:260px;overflow:auto;margin:6px 0;padding:10px;border-radius:10px;background:#0000002e;font-size:12.5px}
.plc-ok{color:var(--green,#69e0b4)}.plc-bad{color:var(--red,#ff8299)}.plc-warn{color:var(--amber,#ffd184)}
.plc-act{display:flex;gap:8px;flex-wrap:wrap;padding:0 14px 12px}.plc-btn{min-height:40px;padding:0 16px;border-radius:11px;border:1px solid var(--line,#ffffff33);background:#ffffff10;color:inherit;font:600 13.5px inherit;cursor:pointer}
.plc-btn.p{background:linear-gradient(145deg,#8a63f0,#5b34b8);border-color:transparent;color:#fff}.plc-btn[disabled]{opacity:.55;cursor:not-allowed}.plc-sum{padding:0 14px 10px;overflow-wrap:anywhere}
.plc-kv{display:grid;grid-template-columns:auto 1fr;gap:3px 12px;margin:6px 0}.plc-kv dt{color:var(--muted,#aba4bd)}.plc-kv dd{margin:0;overflow-wrap:anywhere}`;
    document.head.append(css);
  }

  function dataHtml(data) {
    if (data === null || typeof data !== 'object') return `<p>${esc(clip(data, 300))}</p>`;
    let html = '', scalars = '';
    for (const [key, value] of Object.entries(data)) {
      const label = esc(key.replace(/_/g, ' '));
      if (Array.isArray(value)) {
        if (!value.length) { scalars += `<dt>${label}</dt><dd>none</dd>`; continue; }
        if (typeof value[0] === 'object' && value[0] !== null) {
          const cols = Object.keys(value[0]).filter(k => value.some(r => r[k] !== null && typeof r[k] !== 'object' || (r[k] && typeof r[k] === 'object' && 'login' in r[k]))).slice(0, 6);
          html += `<table><caption class="plc-sr" style="text-align:left;color:var(--muted)">${label} (${value.length})</caption><thead><tr>${cols.map(c => `<th scope="col">${esc(c.replace(/_/g, ' '))}</th>`).join('')}</tr></thead><tbody>${value.slice(0, 25).map(r => `<tr>${cols.map(c => { const v = r[c]; return `<td>${c === 'url' ? link(v, 'open') : esc(clip(v && typeof v === 'object' ? v.login ?? '' : v, 160))}</td>`; }).join('')}</tr>`).join('')}</tbody></table>${value.length > 25 ? `<p><small>Showing 25 of ${value.length}.</small></p>` : ''}`;
        } else html += `<p><b>${label}:</b> ${esc(clip(value.join(', '), 400))}</p>`;
      } else if (typeof value === 'string' && (value.length > 160 || value.includes('\n'))) html += `<p><b>${label}</b></p><pre>${esc(clip(value, 3000))}</pre>`;
      else if (value && typeof value === 'object') scalars += `<dt>${label}</dt><dd>${esc(clip(value.login ?? JSON.stringify(value), 200))}</dd>`;
      else scalars += `<dt>${label}</dt><dd>${/url$/.test(key) ? link(value, 'open') : esc(clip(value, 200))}</dd>`;
    }
    return (scalars ? `<dl class="plc-kv">${scalars}</dl>` : '') + html;
  }

  function cardHtml(c, i) {
    const head = `${esc(c.pluginName || c.plugin)} · ${esc(c.title || c.action)}`;
    if (c.status === 'ok') return `<details class="plc"${c.dataOmitted ? '' : ' open'}><summary><span>${head}</span><small class="plc-ok">✓ done</small></summary><div class="plc-body">${c.dataOmitted ? '<p>The result was too large to show here. Viora read it.</p>' : dataHtml(c.data)}</div></details>`;
    if (c.status === 'error') return `<div class="plc"><header><span>${head}</span><small class="plc-bad">✕ failed</small></header><div class="plc-sum plc-bad">${esc(c.error?.message || 'That failed.')}</div></div>`;
    if (c.status === 'not_connected') return `<div class="plc"><header><span>${esc(c.pluginName)}</span><small class="plc-warn">${c.reconnect ? 'needs reconnecting' : 'not connected'}</small></header><div class="plc-act"><button class="plc-btn p" type="button" data-plc-connect="${esc(c.plugin)}">${c.reconnect ? 'Reconnect' : 'Connect'} ${esc(c.pluginName)}</button><a class="plc-btn" href="plugins/" style="text-decoration:none;display:inline-flex;align-items:center">All plugins</a></div></div>`;
    if (c.status === 'needs_confirmation') {
      const t = c.confirmation.token, r = done.get(t);
      if (r) return `<div class="plc"><header><span>${head}</span><small class="${r.ok ? 'plc-ok' : r.cancelled ? 'plc-warn' : 'plc-bad'}">${r.ok ? '✓ done' : r.cancelled ? 'cancelled' : '✕ failed'}</small></header><div class="plc-sum">${esc(c.confirmation.summary)}</div><div class="plc-body">${r.ok ? dataHtml(r.data) : `<span class="plc-bad">${esc(r.error?.message || 'That failed.')}</span>`}</div></div>`;
      const expired = c.at && Date.now() - c.at > 9.5 * 60e3;
      return `<div class="plc"><header><span>${head}</span><small class="plc-warn">waiting for you</small></header><div class="plc-sum"><b>${esc(c.confirmation.summary)}</b></div><div class="plc-act">${expired ? '<span class="plc-bad">This request expired. Ask again to get a new one.</span>' : `<button class="plc-btn p" type="button" data-plc-confirm="${esc(t)}">Confirm</button><button class="plc-btn" type="button" data-plc-cancel="${esc(t)}">Cancel</button>`}</div></div>`;
    }
    return '';
  }

  window.VioraPlugins = {
    stamp(call) { call.at = Date.now(); if (call.data && JSON.stringify(call.data).length > 20000) { delete call.data; call.dataOmitted = true; } return call; },
    cardsHtml: (calls, idx) => Array.isArray(calls) && calls.length ? `<div class="plc-wrap" data-plc="${idx}">${calls.map(cardHtml).join('')}</div>` : ''
  };

  document.addEventListener('click', async e => {
    const connect = e.target.closest?.('[data-plc-connect]');
    if (connect) {
      connect.disabled = true;
      try {
        const r = await fetch(`${API}/api/plugins/${encodeURIComponent(connect.dataset.plcConnect)}/connect`, { method: 'POST', headers: { Authorization: 'Bearer ' + token() } });
        const j = await r.json().catch(() => ({}));
        if (r.ok && /^https:\/\//i.test(j.url || '')) { location.href = j.url; return; }
        connect.insertAdjacentHTML('afterend', `<span class="plc-bad">${esc(j.error || 'Could not start the connection.')}</span>`);
      } catch { connect.insertAdjacentHTML('afterend', '<span class="plc-bad">Could not reach Viora.</span>'); }
      connect.disabled = false; return;
    }
    const ok = e.target.closest?.('[data-plc-confirm]'), no = e.target.closest?.('[data-plc-cancel]');
    const wrap = (ok || no)?.closest('.plc');
    if (no) { remember(no.dataset.plcCancel, { ok: false, cancelled: true, error: { message: 'Cancelled. Nothing was changed.' } }); wrap.querySelector('.plc-act')?.replaceChildren(); wrap.querySelector('header small').textContent = 'cancelled'; return; }
    if (ok) {
      const t = ok.dataset.plcConfirm; wrap.querySelectorAll('.plc-btn').forEach(b => { b.disabled = true; });
      let out;
      try { const r = await fetch(`${API}/api/plugins/confirm`, { method: 'POST', headers: { Authorization: 'Bearer ' + token(), 'Content-Type': 'application/json' }, body: JSON.stringify({ token: t }) }); out = await r.json().catch(() => ({})); }
      catch { out = { ok: false, unreachable: true, error: { message: 'Could not reach Viora. Nothing was confirmed; try again.' } }; }
      const result = out.ok ? { ok: true, data: out.data } : { ok: false, error: out.error || { message: out.message || 'That failed.' } };
      if (out.ok || (!out.unreachable && out.error?.code !== 'rate_limited')) remember(t, result);
      const holder = document.createElement('div'); holder.innerHTML = `<div class="plc"><div class="plc-body">${result.ok ? dataHtml(result.data) : `<span class="plc-bad">${esc(result.error.message)}</span>`}</div></div>`;
      wrap.querySelector('.plc-act')?.replaceChildren(); wrap.querySelector('header small').textContent = result.ok ? '✓ done' : '✕ failed';
      wrap.querySelector('header small').className = result.ok ? 'plc-ok' : 'plc-bad'; wrap.append(holder.firstChild.firstChild);
    }
  });
})();
