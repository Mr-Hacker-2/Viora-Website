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
    css.textContent = `.plc{--plc-accent:var(--accent,#7a58ff);--plc-line:var(--line,#322a44);--plc-muted:var(--muted,#a49bb8);--plc-ok:#5fcfa8;--plc-bad:#ff8299;--plc-warn:#ffab5b;margin:10px 0;border:1px solid var(--plc-line);border-radius:16px;background:var(--ink-2,#1d1929);overflow:hidden;font-size:13.5px;line-height:1.45}
:root[data-theme="light"] .plc{--plc-ok:#127a5a;--plc-bad:#c22f4e;--plc-warn:#9a5b08}
.plc>summary,.plc>header{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:11px 14px;list-style:none;font-weight:600}.plc>summary{cursor:pointer}
.plc>summary::-webkit-details-marker{display:none}.plc small{color:var(--plc-muted);font-weight:500}
.plc>summary>small,.plc>header>small{padding:2px 10px;border-radius:99px;border:1px solid color-mix(in srgb,currentColor 30%,transparent);background:color-mix(in srgb,currentColor 8%,transparent);font-size:12px;font-weight:600;white-space:nowrap}
.plc-body{padding:4px 14px 12px;overflow-x:auto}.plc table{border-collapse:collapse;width:100%;font-size:13px}
.plc th,.plc td{padding:7px 8px;text-align:left;border-bottom:1px solid var(--plc-line);vertical-align:top;overflow-wrap:anywhere}
.plc th{color:var(--plc-muted);font-weight:600;font-size:12px}.plc a{color:var(--accent-ink,var(--plc-accent))}.plc pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:260px;overflow:auto;margin:6px 0;padding:10px;border-radius:10px;background:color-mix(in srgb,var(--plc-muted) 12%,transparent);font-size:12.5px}
.plc small.plc-ok,.plc-ok{color:var(--plc-ok)}.plc small.plc-bad,.plc-bad{color:var(--plc-bad)}.plc small.plc-warn,.plc-warn{color:var(--plc-warn)}
.plc-act{display:flex;gap:8px;flex-wrap:wrap;padding:0 14px 12px}.plc-btn{min-height:40px;padding:0 16px;border-radius:11px;border:1px solid var(--plc-line);background:transparent;color:inherit;font:inherit;font-weight:600;cursor:pointer}
.plc-btn.p{background:var(--plc-accent);border-color:transparent;color:var(--on-accent,#fff)}.plc-btn.d{border-color:var(--plc-bad);color:var(--plc-bad)}.plc-type{display:grid;gap:5px;width:100%;overflow-wrap:anywhere}.plc-type input{min-height:40px;padding:0 12px;border-radius:11px;border:1px solid var(--plc-line);background:transparent;color:inherit;font:inherit}.plc-type input[aria-invalid]{border-color:var(--plc-bad)}.plc-btn[disabled]{opacity:.55;cursor:not-allowed}.plc-sum{padding:0 14px 10px;overflow-wrap:anywhere}
.plc-kv{display:grid;grid-template-columns:auto 1fr;gap:3px 12px;margin:6px 0}.plc-kv dt{color:var(--plc-muted)}.plc-kv dd{margin:0;overflow-wrap:anywhere}
.plc-repos{display:grid;gap:8px;margin:0;padding:0;list-style:none}
.plc .plc-repos li{display:flex;gap:10px;align-items:center;justify-content:space-between;margin:0;padding:10px 13px;border:1px solid var(--plc-line);border-radius:13px}
.plc .plc-repos li:hover{border-color:color-mix(in srgb,var(--plc-accent) 45%,transparent);background:color-mix(in srgb,var(--plc-accent) 8%,transparent)}
.plc-repo{min-width:0;display:grid;gap:2px;overflow-wrap:anywhere}.plc .plc-repo a,.plc-repo b{font-weight:600;color:inherit;text-decoration:none}.plc .plc-repo a:hover{color:var(--accent-ink,var(--plc-accent))}
.plc-tag{flex:none;padding:2px 9px;border-radius:99px;border:1px solid var(--plc-line);color:var(--plc-muted);font-size:12px;font-weight:600}
.plc-more>summary{cursor:pointer;margin:10px 0 2px;color:var(--accent-ink,var(--plc-accent));font-weight:600}.plc-more>.plc-repos{margin-top:8px}`;
    document.head.append(css);
  }

  // Repository lists get their own rows, like the GitHub plugin page, instead of the generic table.
  function reposHtml({ repositories: repos, total }) {
    const row = r => {
      const meta = [r.commits ? `${r.commits >= 100 ? '100+' : r.commits} commit${r.commits === 1 ? '' : 's'}` : '', r.language, r.stars > 0 ? `★ ${r.stars}` : ''].filter(Boolean).join(' · ');
      return `<li><span class="plc-repo"><b>${link(r.url, r.full_name)}</b>${r.description ? `<small>${esc(clip(r.description, 120))}</small>` : ''}${meta ? `<small>${esc(meta)}</small>` : ''}</span><span class="plc-tag">${r.private ? 'Private' : 'Public'}</span></li>`;
    };
    const list = items => `<ul class="plc-repos">${items.map(row).join('')}</ul>`;
    const count = total ?? repos.length, rest = repos.slice(6);
    return `<p><small>${esc(count)} ${count === 1 ? 'repository' : 'repositories'}${count > repos.length ? `, showing ${repos.length}` : ''}</small></p>${list(repos.slice(0, 6))}${rest.length ? `<details class="plc-more"><summary>Show ${rest.length} more</summary>${list(rest)}</details>` : ''}`;
  }

  function dataHtml(data) {
    if (data === null || typeof data !== 'object') return `<p>${esc(clip(data, 300))}</p>`;
    if (Array.isArray(data.repositories) && data.repositories.length) return reposHtml(data);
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
      return `<div class="plc"><header><span>${head}</span><small class="plc-warn">waiting for you</small></header><div class="plc-sum"><b>${esc(c.confirmation.summary)}</b>${c.confirmation.preview ? `<details class="plc-more" open><summary>Review the code</summary><pre>${esc(c.confirmation.preview)}</pre></details>` : ''}</div><div class="plc-act">${expired ? '<span class="plc-bad">This request expired. Ask again to get a new one.</span>' : `${c.confirmation.requireText ? `<label class="plc-type">Type <b>${esc(c.confirmation.requireText)}</b> to approve<input type="text" data-plc-typed="${esc(c.confirmation.requireText)}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>` : ''}<button class="plc-btn ${c.confirmation.requireText ? 'd' : 'p'}" type="button" data-plc-confirm="${esc(t)}">${c.confirmation.requireText ? 'Delete' : 'Confirm'}</button><button class="plc-btn" type="button" data-plc-cancel="${esc(t)}">Cancel</button>`}</div></div>`;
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
      const t = ok.dataset.plcConfirm, input = wrap.querySelector('[data-plc-typed]'), typed = input?.value.trim();
      if (input && typed !== input.dataset.plcTyped) { input.setAttribute('aria-invalid', 'true'); input.focus(); return; }
      wrap.querySelectorAll('.plc-btn').forEach(b => { b.disabled = true; });
      let out;
      try { const r = await fetch(`${API}/api/plugins/confirm`, { method: 'POST', headers: { Authorization: 'Bearer ' + token(), 'Content-Type': 'application/json' }, body: JSON.stringify({ token: t, typed }) }); out = await r.json().catch(() => ({})); }
      catch { out = { ok: false, unreachable: true, error: { message: 'Could not reach Viora. Nothing was confirmed; try again.' } }; }
      const result = out.ok ? { ok: true, data: out.data } : { ok: false, error: out.error || { message: out.message || 'That failed.' } };
      if (out.ok || (!out.unreachable && out.error?.code !== 'rate_limited')) remember(t, result);
      const holder = document.createElement('div'); holder.innerHTML = `<div class="plc"><div class="plc-body">${result.ok ? dataHtml(result.data) : `<span class="plc-bad">${esc(result.error.message)}</span>`}</div></div>`;
      wrap.querySelector('.plc-act')?.replaceChildren(); wrap.querySelector('header small').textContent = result.ok ? '✓ done' : '✕ failed';
      wrap.querySelector('header small').className = result.ok ? 'plc-ok' : 'plc-bad'; wrap.append(holder.firstChild.firstChild);
    }
  });
})();
