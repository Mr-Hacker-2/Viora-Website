/* Shows announcements and the maintenance notice published from /admin. Fails silently: a missing banner is better than a broken page. */
(function () {
  'use strict';
  var API = 'https://viora-auth-website.onrender.com', KEY = 'viora_dismissed_notices';
  function readDismissed() { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; } }
  function writeDismissed(list) { try { localStorage.setItem(KEY, JSON.stringify(list.slice(-50))); } catch (e) {} }
  // Pure: turn the server payload into the banners to show.
  function plan(data, dismissed) {
    var out = [], d = dismissed || [];
    if (data && data.maintenance && data.maintenance.on && data.maintenance.message) out.push({ id: 'maintenance', kind: 'warning', message: data.maintenance.message, dismissible: false });
    ((data && data.announcements) || []).forEach(function (a) {
      if (!a || !a.message || (a.dismissible !== false && d.indexOf(a.id) >= 0)) return;
      var safe = /^https?:\/\//i.test(a.linkUrl || '');
      out.push({ id: a.id, kind: a.kind || 'info', title: a.title || '', message: a.message, linkUrl: safe ? a.linkUrl : '', linkLabel: a.linkLabel || 'Learn more', dismissible: a.dismissible !== false });
    });
    return out;
  }
  var api = { plan: plan, readDismissed: readDismissed };
  if (typeof window === 'undefined' || !window.document) { if (typeof module !== 'undefined') module.exports = api; return; }
  window.VioraNotices = api;
  var COLORS = { info: 'var(--accent)', success: '#1fa97f', warning: '#d98a14', critical: '#e0415f' };
  function render(items) {
    var old = document.getElementById('viora-notices'); if (old) old.remove();
    if (!items.length) return;
    var box = document.createElement('div'); box.id = 'viora-notices'; box.setAttribute('role', 'region'); box.setAttribute('aria-label', 'Announcements');
    box.style.cssText = 'position:relative;z-index:60;display:grid;gap:1px';
    items.forEach(function (n) {
      var row = document.createElement('div'), c = COLORS[n.kind] || COLORS.info;
      row.setAttribute('role', n.kind === 'critical' || n.id === 'maintenance' ? 'alert' : 'status');
      row.style.cssText = 'display:flex;align-items:center;justify-content:center;gap:12px;padding:10px 16px;font:500 14px/1.45 system-ui,sans-serif;color:var(--text,#171326);background:color-mix(in srgb,' + c + ' 14%,var(--bg,#fff));border-bottom:1px solid color-mix(in srgb,' + c + ' 38%,transparent);text-align:center;flex-wrap:wrap';
      var t = document.createElement('span'); t.textContent = (n.title ? n.title + ' — ' : '') + n.message; row.appendChild(t);
      if (n.linkUrl) { var a = document.createElement('a'); a.href = n.linkUrl; a.rel = 'noopener noreferrer'; a.target = '_blank'; a.textContent = n.linkLabel + ' →'; a.style.cssText = 'font-weight:650;color:inherit;text-decoration:underline'; row.appendChild(a); }
      if (n.dismissible) { var b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', 'Dismiss announcement'); b.textContent = '×'; b.style.cssText = 'border:0;background:transparent;color:inherit;font-size:20px;line-height:1;cursor:pointer;padding:0 4px;opacity:.7'; b.onclick = function () { var d = readDismissed(); d.push(n.id); writeDismissed(d); row.remove(); if (!box.children.length) box.remove(); }; row.appendChild(b); }
      box.appendChild(row);
    });
    document.body.insertBefore(box, document.body.firstChild);
  }
  function run() {
    var ctl = typeof AbortController === 'function' ? new AbortController() : null, timer = ctl && setTimeout(function () { ctl.abort(); }, 5000);
    fetch(API + '/api/site/notices', { cache: 'no-store', signal: ctl ? ctl.signal : undefined }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) { if (d) render(plan(d, readDismissed())); }).catch(function () {}).then(function () { if (timer) clearTimeout(timer); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
