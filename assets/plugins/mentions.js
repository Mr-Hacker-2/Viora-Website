/* Connected apps in the chat composer (classic script, used by app.html).
   They are listed in the "+" menu and when "@" is typed. Picking one shows a chip next to "+"; the message is then sent as
   "@Name …", which is how the server knows to use that plugin. Names from the server are only ever set with textContent. */
(() => {
  const API = 'https://viora-auth-website.onrender.com';
  const LOGOS = new Set(['github', 'drive', 'calendar', 'slack', 'discord', 'notion', 'mcp']);
  const $ = s => document.querySelector(s);
  const form = $('#composer'), input = $('#input'), plus = $('#attach'), sheet = $('#attach-sheet');
  if (!form || !input || !plus || !sheet) return;

  let apps = [], picked = null, loadedAt = 0, matches = [], sel = 0, at = -1, dismissed = -1;

  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
  const logo = app => {
    const img = el('img', 'vmn-logo'); img.alt = ''; img.width = img.height = 18;
    img.src = `assets/plugins/logos/${LOGOS.has(app.icon) ? app.icon : 'mcp'}.svg`;
    return img;
  };

  const css = el('style');
  css.textContent = `.vmn-logo{width:18px;height:18px;object-fit:contain;flex:none;border-radius:5px}
:root:not([data-theme="light"]) .vmn-logo{background:#fff;padding:1px}
.vmn-chip{display:inline-flex;align-items:center;gap:6px;min-width:0;height:30px;padding:0 8px;border:0;border-radius:99px;background:transparent;color:var(--accent-ink,var(--accent));font:inherit;font-size:14px;font-weight:600;cursor:pointer}
.vmn-chip:hover,.vmn-chip:focus-visible{background:color-mix(in srgb,var(--accent) 13%,transparent)}
.vmn-chip span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:140px}.vmn-chip i{font-style:normal;opacity:.6}
.vmn-chip[hidden],.vmn-menu[hidden],#vmn-section[hidden]{display:none}
.vmn-menu{position:absolute;left:clamp(12px,3vw,24px);bottom:100%;z-index:130;width:min(280px,calc(100% - 24px));max-height:240px;overflow-y:auto;padding:6px;border:1px solid var(--line);border-radius:16px;background:var(--raised,var(--ink-2));box-shadow:0 14px 40px #0004}
.vmn-item{display:flex;align-items:center;gap:10px;width:100%;min-height:42px;padding:8px 10px;border:0;border-radius:11px;background:transparent;color:var(--paper);font:inherit;font-size:14px;font-weight:600;text-align:left;cursor:pointer}
.vmn-item[aria-selected="true"]{background:color-mix(in srgb,var(--accent) 14%,transparent)}`;
  document.head.append(css);

  const section = el('div'); section.id = 'vmn-section'; section.hidden = true; sheet.append(section);
  const chip = el('button', 'vmn-chip'); chip.type = 'button'; chip.id = 'vmn-chip'; chip.hidden = true;
  plus.closest('.attach-wrap').after(chip);
  const menu = el('div', 'vmn-menu'); menu.id = 'vmn-menu'; menu.setAttribute('role', 'listbox'); menu.setAttribute('aria-label', 'Connected apps'); menu.hidden = true;
  form.append(menu);

  function choose(app) {
    picked = app; chip.hidden = !app;
    if (!app) return chip.replaceChildren();
    const x = el('i', '', '×'); x.setAttribute('aria-hidden', 'true');
    chip.replaceChildren(logo(app), el('span', '', app.name), x);
    chip.title = chip.ariaLabel = `Remove ${app.name} from this message`;
  }
  chip.onclick = () => { choose(null); input.focus(); };

  function drawSection() {
    section.hidden = !apps.length;
    section.replaceChildren(el('p', 'sheet-divider', 'Connectors'), ...apps.map(app => {
      const b = el('button', 'sheet-action'); b.type = 'button'; b.dataset.vmnApp = app.id;
      const icon = el('span', 'sheet-action-icon'); icon.append(logo(app));
      const copy = el('span', 'sheet-copy'); copy.append(el('span', 'sheet-title', app.name), el('span', 'sheet-sub', 'Use in this message'));
      b.append(icon, copy);
      b.onclick = () => { choose(app); sheet.hidden = true; plus.setAttribute('aria-expanded', 'false'); input.focus(); };
      return b;
    }));
  }

  // Refreshed when the menus are used, so connecting or disconnecting in another tab shows up without a reload.
  async function load() {
    if (Date.now() - loadedAt < 30000) return;
    loadedAt = Date.now();
    try {
      const token = JSON.parse(localStorage.getItem('viora_session') || 'null')?.token;
      if (!token) return;
      const r = await fetch(API + '/api/plugins', { headers: { Authorization: 'Bearer ' + token } });
      if (!r.ok) throw new Error('unavailable');
      apps = ((await r.json()).plugins || []).filter(p => p.connected && p.enabled !== false);
      if (picked && !apps.some(a => a.id === picked.id)) choose(null);
      drawSection(); update();
    } catch { loadedAt = 0; /* try again next time; the composer works without connectors */ }
  }

  const close = () => { menu.hidden = true; input.removeAttribute('aria-activedescendant'); };
  function draw() {
    menu.replaceChildren(...matches.map((app, i) => {
      const b = el('button', 'vmn-item'); b.type = 'button'; b.id = 'vmn-opt-' + i; b.setAttribute('role', 'option'); b.setAttribute('aria-selected', String(i === sel));
      b.append(logo(app), el('span', '', app.name));
      b.onmousedown = e => e.preventDefault(); // keep the caret in the message box
      b.onclick = () => take(app);
      return b;
    }));
    input.setAttribute('aria-activedescendant', 'vmn-opt-' + sel);
  }
  function update() {
    if (document.activeElement !== input || input.selectionStart !== input.selectionEnd) return close();
    const m = /(^|\s)@([\w-]*)$/.exec(input.value.slice(0, input.selectionStart));
    if (!m) { dismissed = -1; return close(); }
    at = input.selectionStart - m[2].length - 1;
    const q = m[2].toLowerCase();
    matches = apps.filter(a => a.id.toLowerCase().startsWith(q) || a.name.toLowerCase().startsWith(q));
    if (!matches.length || at === dismissed) return close();
    if (menu.hidden) sel = 0;
    sel = Math.min(sel, matches.length - 1); menu.hidden = false; draw();
    menu.style.left = form.querySelector('.composer-inner').offsetLeft + 'px'; // line up with the message box
  }
  function take(app) {
    input.setRangeText('', at, input.selectionStart, 'end');
    choose(app); close(); input.focus();
    input.dispatchEvent(new Event('input', { bubbles: true })); // height, send button and saved draft
  }

  input.addEventListener('input', () => { if (input.value.includes('@')) load(); update(); });
  input.addEventListener('click', update);
  input.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== input) close(); }, 150));
  plus.addEventListener('click', load);
  // Capture on the form so these keys are handled before the message box's own "Enter sends".
  form.addEventListener('keydown', e => {
    if (menu.hidden || e.target !== input || e.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { sel = (sel + (e.key === 'ArrowDown' ? 1 : matches.length - 1)) % matches.length; draw(); }
    else if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Tab') take(matches[sel]);
    else if (e.key === 'Escape') { dismissed = at; close(); }
    else return;
    e.preventDefault(); e.stopPropagation();
  }, true);

  const startsWith = (text, app) => { const m = /^@([^\n]*)/.exec(text); return !!m && [app.name, app.id].some(n => m[1].toLowerCase().startsWith(n.toLowerCase()) && !/[\w-]/.test(m[1].charAt(n.length))); };

  window.VioraMentions = {
    /** The text to send for what is in the message box. */
    apply: text => picked && text.trim() && !startsWith(text.trim(), picked) ? `@${picked.name} ${text.trim()}` : text,
    /** Whether a message begins by mentioning a connected app. */
    mentioned: text => apps.some(a => startsWith(String(text || '').trim(), a)),
    /** Called once a message is really on its way; early returns (e.g. a file still processing) keep the chip. */
    sent: text => { close(); if (picked && startsWith(text, picked)) choose(null); }
  };
  load();
})();
