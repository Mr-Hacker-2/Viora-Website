/* Viora Characters & Themes shop. The server decides every price and every ownership check; this page only
   renders the catalog and sends item ids. */
(() => {
  'use strict';
  const API = 'https://viora-auth-website.onrender.com';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const fmt = n => Number(n || 0).toLocaleString('en-US');
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const POINT = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z"/></svg>';
  const token = (() => { try { return JSON.parse(localStorage.getItem('viora_session') || 'null')?.token || ''; } catch { return ''; } })();

  const state = { view: null, tab: 'characters', filter: 'all', query: '', previewChar: '', previewAcc: '', busy: false, dialogItem: null };
  let toastTimer = 0, stageViewer = null, stageKey = '', sayTimer = 0;

  function toast(message, bad = false) {
    const el = $('#cz-toast');
    el.textContent = message;
    el.style.borderColor = bad ? '#e06a84' : '';
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 4200);
  }
  function sparkles() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const colors = ['#8b6bff', '#f28a45', '#ffd27a', '#5eead4', '#ff7eb6', '#6cb8ff'];
    for (let i = 0; i < 28; i++) {
      const s = document.createElement('i');
      s.className = 'cz-spark';
      s.style.cssText = `left:${50 + (Math.random() - .5) * 44}vw;top:${52 + Math.random() * 14}vh;background:${colors[i % colors.length]};--dx:${(Math.random() - .5) * 260}px;--rot:${Math.random() * 720 - 360}deg;animation-delay:${Math.random() * .18}s`;
      document.body.append(s);
      setTimeout(() => s.remove(), 1900);
    }
  }

  async function api(path, method = 'GET', body = null) {
    const headers = { Authorization: 'Bearer ' + token };
    if (body) headers['Content-Type'] = 'application/json';
    const r = await fetch(API + path, { method, headers, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' });
    const data = await r.json().catch(() => ({}));
    if (r.status === 401) { location.href = 'login.html'; throw new Error('Your session expired. Sign in again.'); }
    if (!r.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Please try again.'), { status: r.status, code: data.code, data });
    return data;
  }

  const find = (kind, id) => (state.view?.catalog?.[kind] || []).find(item => item.id === id) || null;
  const owned = (kind, id) => (state.view?.owned?.[kind] || []).includes(id);
  const isCharEquipped = id => state.view?.equipped?.character === id;
  const isThemeEquipped = id => state.view?.equipped?.theme === id;
  const isAccEquipped = id => Object.values(state.view?.equipped?.accessories || {}).includes(id);
  const equippedWear = () => Object.values(state.view?.equipped?.accessories || {}).map(id => find('accessories', id)).filter(Boolean);
  const currentChar = () => find('characters', state.previewChar) || find('characters', state.view?.equipped?.character) || state.view?.catalog?.characters?.[0] || null;

  function previewWear() {
    const wear = equippedWear();
    const extra = find('accessories', state.previewAcc);
    if (!extra) return wear;
    const index = wear.findIndex(item => item.slot === extra.slot);
    if (index >= 0) wear[index] = extra; else wear.push(extra);
    return wear;
  }

  function applyView(data) {
    state.view = data;
    state.previewChar = state.previewChar || data.equipped.character;
    state.previewAcc = '';
    const cache = VioraCharacter.cacheFromState(data);
    VioraCharacter.applyTheme(cache.theme, { cache: false });
    $('#cz-points').textContent = fmt(data.points);
    $('#cz-owned-count').textContent = String(data.owned.characters.length + data.owned.accessories.length + data.owned.themes.length - 1);
  }

  function rarityClass(rarity) { return 'rarity-' + String(rarity || 'Common').replace(/[^a-z]/gi, ''); }
  function categoryLabel(item) {
    if (item.kind === 'characters') return state.view?.categories?.find(c => c.id === item.category)?.label || 'Character';
    if (item.kind === 'accessories') return state.view?.slots?.find(s => s.id === item.slot)?.label || 'Accessory';
    return 'Theme';
  }
  function priceHtml(item) { return item.price > 0 ? `<span class="cz-price">${POINT}${fmt(item.price)}</span>` : '<span class="cz-price free">Free</span>'; }
  function mascot3d() { const m = window.VioraMascot3D; return m && m.ready ? m : null; }
  function mascotShot(character, wear = [], size = 300, view = 'full') {
    const m = mascot3d();
    if (!m) return '';
    try { return m.portrait(character, wear, { size, view }) || ''; } catch { return ''; }
  }
  function mascotArt(character, wear = [], cls = '') {
    const src = mascotShot(character, wear, cls === 'dialog' ? 430 : 320);
    if (src) return `<img class="cz-mascot${cls ? ' ' + cls : ''}" src="${src}" alt="" draggable="false">`;
    return VioraCharacter.render(character, wear, { size: cls === 'dialog' ? 220 : 140 });
  }
  function themeShot(item, large = false) {
    const v = item.vars || {};
    return `<div class="cz-theme-shot${large ? ' large' : ''}" style="--tb:${esc(v.bg)};--tp:${esc(v.panel)};--traised:${esc(v.raised)};--tl:${esc(v.line)};--tt:${esc(v.text)};--ta:${esc(v.accent)};--ta2:${esc(v.accent2)}"><div class="ths-side"><i></i><i></i><i></i><i></i></div><div class="ths-main"><div class="ths-bubble accent"></div><div class="ths-bubble"></div><div class="ths-bubble" style="width:64%"></div><span class="ths-dot"></span></div></div>`;
  }

  function badges(item) {
    let out = '';
    if (item.featured) out += '<span class="cz-badge featured">Featured</span>';
    if (item.limited) out += '<span class="cz-badge limited">Limited</span>';
    return out ? `<div class="cz-badges">${out}</div>` : '';
  }

  function actionButton(item) {
    const kind = item.kind;
    if (kind === 'characters') {
      if (isCharEquipped(item.id)) return '<button class="cz-btn small" type="button" disabled>Equipped</button>';
      if (owned('characters', item.id)) return `<button class="cz-btn small primary" type="button" data-act="equip" data-kind="character" data-id="${esc(item.id)}">Equip</button>`;
      return `<button class="cz-btn small primary" type="button" data-act="buy" data-id="${esc(item.id)}">Unlock</button>`;
    }
    if (kind === 'accessories') {
      if (isAccEquipped(item.id)) return `<button class="cz-btn small" type="button" data-act="unequip" data-slot="${esc(item.slot)}">Remove</button>`;
      if (owned('accessories', item.id)) return `<button class="cz-btn small primary" type="button" data-act="equip" data-kind="accessory" data-id="${esc(item.id)}">Wear</button>`;
      return `<button class="cz-btn small primary" type="button" data-act="buy" data-id="${esc(item.id)}">Unlock</button>`;
    }
    if (isThemeEquipped(item.id)) return '<button class="cz-btn small" type="button" disabled>Applied</button>';
    if (owned('themes', item.id)) return `<button class="cz-btn small primary" type="button" data-act="equip" data-kind="theme" data-id="${esc(item.id)}">Apply</button>`;
    return `<button class="cz-btn small primary" type="button" data-act="buy" data-id="${esc(item.id)}">Unlock</button>`;
  }

  function art(item) {
    if (item.kind === 'characters') return `<div class="cz-art">${badges(item)}${owned('characters', item.id) ? '<span class="cz-owned-mark">Owned</span>' : ''}<span class="cz-select-mark"></span>${mascotArt(item, equippedWear(), 'card')}</div>`;
    if (item.kind === 'accessories') {
      const wear = equippedWear().filter(w => w.slot !== item.slot).concat([item]);
      return `<div class="cz-art">${badges(item)}${owned('accessories', item.id) ? '<span class="cz-owned-mark">Owned</span>' : ''}${mascotArt(currentChar(), wear, 'card')}</div>`;
    }
    return `<div class="cz-art theme-art">${badges(item)}${owned('themes', item.id) ? '<span class="cz-owned-mark">Owned</span>' : ''}${themeShot(item)}</div>`;
  }

  function card(item) {
    const selected = item.kind === 'characters' ? (state.previewChar === item.id && !state.previewAcc) : (state.previewAcc === item.id);
    return `<article class="cz-card${selected ? ' is-selected' : ''}" data-preview-id="${esc(item.id)}" data-kind="${esc(item.kind)}">
      ${art(item)}
      <div class="cz-card-body">
        <div class="cz-card-head"><h3>${esc(item.name)}</h3><span class="cz-rarity ${rarityClass(item.rarity)}">${esc(item.rarity)}</span></div>
        <p>${esc(item.description)}</p>
        <div class="cz-card-foot">${priceHtml(item)}${actionButton(item)}</div>
      </div>
    </article>`;
  }

  function matching(items) {
    const q = state.query.trim().toLowerCase();
    return items.filter(item => {
      if (state.filter !== 'all') {
        if (item.kind === 'themes' ? item.rarity !== state.filter : item.category !== state.filter) return false;
      }
      if (!q) return true;
      return (item.name + ' ' + item.description + ' ' + categoryLabel(item) + ' ' + item.rarity).toLowerCase().includes(q);
    });
  }

  function sortItems(items) {
    const rank = { Legendary: 0, Epic: 1, Rare: 2, Common: 3 };
    return [...items].sort((a, b) => {
      if (state.tab !== 'collection') {
        if (a.featured !== b.featured) return a.featured ? -1 : 1;
        if (a.limited !== b.limited) return a.limited ? -1 : 1;
      }
      if (a.kind === 'characters' && owned('characters', a.id) !== owned('characters', b.id)) return owned('characters', a.id) ? -1 : 1;
      return (rank[a.rarity] ?? 9) - (rank[b.rarity] ?? 9) || a.price - b.price || a.name.localeCompare(b.name);
    });
  }

  function renderChips() {
    const box = $('#cz-chips');
    if (state.tab === 'collection') { box.innerHTML = ''; return; }
    let chips = [{ id: 'all', label: 'All' }];
    if (state.tab === 'characters') chips = chips.concat(state.view.categories);
    else if (state.tab === 'accessories') chips = chips.concat(state.view.slots);
    else chips = chips.concat(['Common', 'Rare', 'Epic', 'Legendary'].map(id => ({ id, label: id })));
    box.innerHTML = chips.map(chip => `<button type="button" class="cz-chip" data-filter="${esc(chip.id)}" aria-pressed="${state.filter === chip.id}">${esc(chip.label)}</button>`).join('');
  }

  function renderShop() {
    const shop = $('#cz-shop');
    if (state.tab === 'collection') {
      const groups = [
        ['Characters', 'characters', state.view.owned.characters],
        ['Accessories', 'accessories', state.view.owned.accessories],
        ['Themes', 'themes', state.view.owned.themes]
      ];
      const parts = [];
      for (const [title, kind, ids] of groups) {
        const items = ids.map(id => find(kind, id)).filter(Boolean);
        if (!items.length) continue;
        parts.push(`<h2 class="cz-group-title">${title} <span class="cz-count">${items.length}</span></h2>`);
        parts.push(...sortItems(items).map(card));
      }
      shop.innerHTML = parts.length ? parts.join('') : '<div class="cz-empty"><b>Your collection is empty</b>Unlock a character, accessory or theme to see it here.</div>';
      return;
    }
    const items = sortItems(matching(state.view.catalog[state.tab] || []));
    if (!items.length) {
      shop.innerHTML = `<div class="cz-empty"><b>Nothing found</b>Try a different search or filter.</div>`;
      return;
    }
    shop.innerHTML = items.map(card).join('');
  }

  function renderStage() {
    const char = currentChar();
    if (!char) return;
    const acc = find('accessories', state.previewAcc);
    const wear = previewWear();
    const key = char.id + '|' + wear.map(item => item.id).sort().join(',');
    const stage = $('#cz-stage');
    if (mascot3d()) {
      try {
        if (!stageViewer) {
          stageViewer = window.VioraMascot3D.createViewer(stage, { character: char, wear, interactive: true, autoRotate: true });
          if (stageViewer) { stage.classList.add('has-3d'); stageKey = key; }
        }
        if (stageViewer && key !== stageKey) { stageViewer.setLook(char, wear); stageKey = key; }
      } catch { stageViewer = null; }
    }
    if (!stageViewer) stage.innerHTML = VioraCharacter.render(char, wear, { size: 210, float: true });
    $$('#cz-stage-tools button').forEach(button => { button.disabled = !stageViewer; });
    $('#cz-mascot-react').disabled = !stageViewer;
    $('#cz-char-name').textContent = char.name;
    const rarity = $('#cz-char-rarity');
    rarity.textContent = char.rarity;
    rarity.className = 'cz-rarity ' + rarityClass(char.rarity);
    $('#cz-preview-note').textContent = acc
      ? `Previewing ${acc.name} on ${char.name}. ${owned('accessories', acc.id) ? 'It is ready to wear.' : 'Unlock it to keep this look.'}`
      : char.id !== state.view.equipped.character
        ? `Previewing ${char.name}. Equip this character to keep the look.`
        : 'Your equipped look. Pick another character or try an accessory.';
    const worn = equippedWear();
    $('#cz-slots').innerHTML = worn.length ? worn.map(item => `<span class="cz-slot">${esc(item.name)}<button type="button" data-act="unequip" data-slot="${esc(item.slot)}" aria-label="Remove ${esc(item.name)}">×</button></span>`).join('') : '<span class="cz-slot">No accessories yet</span>';
    const action = $('#cz-preview-action');
    if (acc) {
      if (owned('accessories', acc.id)) { action.textContent = isAccEquipped(acc.id) ? 'Remove accessory' : 'Wear accessory'; action.dataset.act = 'equip'; action.dataset.kind = 'accessory'; action.dataset.id = acc.id; action.disabled = false; }
      else { action.textContent = `Unlock for ${fmt(acc.price)}`; action.dataset.act = 'buy'; action.dataset.id = acc.id; action.disabled = false; delete action.dataset.kind; }
    } else if (owned('characters', char.id)) {
      action.textContent = isCharEquipped(char.id) ? 'Equipped' : 'Equip character';
      action.dataset.act = 'equip'; action.dataset.kind = 'character'; action.dataset.id = char.id; action.disabled = isCharEquipped(char.id);
    } else {
      action.textContent = `Unlock for ${fmt(char.price)}`;
      action.dataset.act = 'buy'; action.dataset.id = char.id; action.disabled = false; delete action.dataset.kind;
    }
  }

  function renderAll() {
    if (!state.view) return;
    renderChips();
    renderShop();
    renderStage();
  }

  /* ---------- dialog ---------- */
  function openDialog(item) {
    state.dialogItem = item;
    $('#cz-dlg-rarity').textContent = item.rarity;
    $('#cz-dlg-rarity').className = 'cz-rarity ' + rarityClass(item.rarity);
    $('#cz-dlg-name').textContent = item.name;
    $('#cz-dlg-kind').textContent = categoryLabel(item);
    $('#cz-dlg-price').innerHTML = item.price > 0 ? `${POINT}${fmt(item.price)}` : 'Free';
    $('#cz-dlg-desc').textContent = item.description;
    $('#cz-dlg-balance').textContent = fmt(state.view.points);
    const stage = $('#cz-dlg-stage');
    if (item.kind === 'themes') stage.innerHTML = themeShot(item, true);
    else {
      const character = item.kind === 'characters' ? item : currentChar();
      const wear = item.kind === 'accessories' ? previewWear().filter(w => w.slot !== item.slot).concat([item]) : previewWear();
      stage.innerHTML = mascotArt(character, wear, 'dialog');
    }
    const buy = $('#cz-dlg-buy'), note = $('#cz-dlg-note'), short = state.view.points < item.price;
    buy.textContent = short ? 'Not enough points' : `Unlock for ${fmt(item.price)}`;
    buy.disabled = short;
    note.className = 'cz-dialog-note' + (short ? ' bad' : '');
    note.innerHTML = short ? `You need ${fmt(item.price - state.view.points)} more Viora Points. <a href="rewards.html">Earn points in Rewards →</a>` : 'One-time purchase. It stays on your account.';
    $('#cz-dialog').showModal();
  }
  function closeDialog() { $('#cz-dialog').close(); state.dialogItem = null; }

  async function buyFromDialog() {
    const item = state.dialogItem;
    if (!item || state.busy) return;
    state.busy = true;
    const button = $('#cz-dlg-buy'), old = button.textContent;
    button.disabled = true; button.textContent = 'Unlocking…';
    try {
      const data = await api('/api/customize/buy', 'POST', { itemId: item.id });
      applyView(data);
      closeDialog();
      renderAll();
      toast(`Unlocked ${item.name}. It is now in your collection.`);
      sparkles();
    } catch (error) {
      if (error.status === 409) { closeDialog(); await load({ quiet: true }); toast('You already own this item.'); }
      else {
        $('#cz-dlg-note').className = 'cz-dialog-note bad';
        $('#cz-dlg-note').textContent = error.message;
        button.disabled = false;
      }
    } finally {
      state.busy = false;
      if ($('#cz-dialog').open) { button.textContent = old; button.disabled = state.view.points < item.price; }
    }
  }

  async function equip(kind, id) {
    if (state.busy) return;
    state.busy = true;
    try {
      const data = await api('/api/customize/equip', 'POST', { kind, itemId: id });
      applyView(data);
      if (kind === 'character') state.previewChar = id;
      renderAll();
      toast(kind === 'character' ? 'Character equipped.' : kind === 'theme' ? 'Theme applied.' : 'Accessory equipped.');
    } catch (error) { toast(error.message, true); }
    finally { state.busy = false; }
  }
  async function unequip(slot) {
    if (state.busy) return;
    state.busy = true;
    try {
      const data = await api('/api/customize/equip', 'POST', { kind: 'accessory', itemId: null, slot });
      applyView(data);
      renderAll();
      toast('Accessory removed.');
    } catch (error) { toast(error.message, true); }
    finally { state.busy = false; }
  }

  function preview(id) {
    const character = find('characters', id);
    if (character) { state.previewChar = id; state.previewAcc = ''; renderAll(); return; }
    const accessory = find('accessories', id);
    if (accessory) { state.previewAcc = id; renderStage(); renderShop(); return; }
    const theme = find('themes', id);
    if (theme) openDialog(theme);
  }

  /* ---------- load ---------- */
  function showGate() { $('#cz-gate').classList.add('show'); $('#cz-content').hidden = true; $('#cz-loading').hidden = true; }

  async function load({ quiet = false } = {}) {
    if (!token) { showGate(); return; }
    try {
      const data = await api('/api/customize');
      applyView(data);
      $('#cz-loading').hidden = true;
      $('#cz-content').hidden = false;
      renderAll();
      if (!quiet) $('#cz-search').value = state.query;
    } catch (error) {
      $('#cz-loading').hidden = true;
      if (error.status === 401) { showGate(); return; }
      $('#cz-content').hidden = false;
      $('#cz-shop').innerHTML = `<div class="cz-empty"><b>The shop could not load</b>${esc(error.message)}<br><button class="cz-btn" type="button" id="cz-retry" style="margin-top:12px">Try again</button></div>`;
      $('#cz-retry')?.addEventListener('click', () => load());
    }
  }

  /* ---------- wiring ---------- */
  $$('.cz-tabs [data-tab]').forEach(button => button.addEventListener('click', () => {
    state.tab = button.dataset.tab;
    state.filter = 'all';
    state.previewAcc = '';
    $$('.cz-tabs [data-tab]').forEach(b => b.setAttribute('aria-selected', String(b === button)));
    if (state.view) { if (state.tab === 'collection') state.previewChar = state.view.equipped.character; renderAll(); }
  }));
  $('#cz-search').addEventListener('input', event => { state.query = event.target.value; if (state.view) renderShop(); });
  $('#cz-chips').addEventListener('click', event => {
    const chip = event.target.closest('[data-filter]');
    if (!chip) return;
    state.filter = chip.dataset.filter;
    renderChips();
    renderShop();
  });
  $('#cz-shop').addEventListener('click', event => {
    const button = event.target.closest('[data-act]');
    if (button) {
      event.stopPropagation();
      if (button.dataset.act === 'buy') { const item = stateAllItem(button.dataset.id); if (item) openDialog(item); return; }
      if (button.dataset.act === 'unequip') { unequip(button.dataset.slot); return; }
      if (button.dataset.act === 'equip') { equip(button.dataset.kind, button.dataset.id); return; }
    }
    const cardEl = event.target.closest('[data-preview-id]');
    if (cardEl) preview(cardEl.dataset.previewId);
  });
  function stateAllItem(id) {
    for (const kind of ['characters', 'accessories', 'themes']) { const item = find(kind, id); if (item) return item; }
    return null;
  }
  $('#cz-preview-action').addEventListener('click', event => {
    const button = event.currentTarget;
    if (button.dataset.act === 'buy') { const item = stateAllItem(button.dataset.id); if (item) openDialog(item); return; }
    if (button.dataset.act === 'equip') equip(button.dataset.kind, button.dataset.id);
  });
  $('#cz-slots').addEventListener('click', event => { const button = event.target.closest('[data-act="unequip"]'); if (button) unequip(button.dataset.slot); });
  $('#cz-dlg-close').addEventListener('click', closeDialog);
  $('#cz-dlg-cancel').addEventListener('click', closeDialog);
  $('#cz-dlg-buy').addEventListener('click', buyFromDialog);
  $('#cz-dialog').addEventListener('click', event => { if (event.target === $('#cz-dialog')) closeDialog(); });

  function setActive(group, button) { $$(group).forEach(b => b.classList.toggle('is-on', b === button)); }
  $$('#cz-stage-tools [data-anim]').forEach(button => button.addEventListener('click', () => {
    if (!stageViewer) return;
    stageViewer.mood('happy');
    setActive('#cz-stage-tools [data-mood]', $('#cz-stage-tools [data-mood="happy"]'));
    stageViewer.play(button.dataset.anim);
    setActive('#cz-stage-tools [data-anim]', button);
    if (button.dataset.anim !== 'idle') setTimeout(() => {
      const idle = $('#cz-stage-tools [data-anim="idle"]');
      if (idle) setActive('#cz-stage-tools [data-anim]', idle);
    }, 1600);
  }));
  $$('#cz-stage-tools [data-mood]').forEach(button => button.addEventListener('click', () => {
    if (!stageViewer) return;
    stageViewer.mood(button.dataset.mood);
    stageViewer.play('idle');
    setActive('#cz-stage-tools [data-mood]', button);
    setActive('#cz-stage-tools [data-anim]', $('#cz-stage-tools [data-anim="idle"]'));
  }));
  $('#cz-mascot-react').addEventListener('click', () => {
    if (!stageViewer) return;
    const line = stageViewer.react();
    const say = $('#cz-mascot-say');
    say.textContent = line; say.hidden = false;
    clearTimeout(sayTimer); sayTimer = setTimeout(() => { say.hidden = true; }, 3200);
  });
  addEventListener('viora:mascot-ready', () => { if (state.view) renderAll(); }, { once: true });

  load();
})();
