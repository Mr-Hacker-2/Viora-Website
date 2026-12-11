/* Viora Characters & Themes: draws a character from server catalog data, applies a theme, and shows the
   equipped companion on every page that loads this script. All data comes from /api/customize or the last
   cached copy; nothing here decides a price or a balance. */
(() => {
  'use strict';
  const API = 'https://viora-auth-website.onrender.com';
  const CACHE_KEY = 'viora_customize_v1';
  let uid = 0;

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const color = (value, fallback) => (typeof value === 'string' && /^#[0-9a-f]{3,8}$/i.test(value) ? value : fallback);
  const attr = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function read() {
    try { return JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); } catch { return null; }
  }
  function write(cache) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(cache)); } catch {}
  }

  function resolve(state) {
    const catalog = state.catalog || {};
    const find = (kind, id) => (catalog[kind] || []).find(item => item.id === id) || null;
    const character = find('characters', state.equipped?.character) || (catalog.characters || [])[0] || null;
    const theme = state.equipped?.theme ? find('themes', state.equipped.theme) : null;
    const worn = Object.values(state.equipped?.accessories || {}).map(id => find('accessories', id)).filter(Boolean);
    return { points: state.points || 0, character, theme, accessories: worn, owned: state.owned, equipped: state.equipped, savedAt: Date.now() };
  }
  function cacheFromState(state) { const cache = resolve(state); write(cache); return cache; }

  /* ---------- drawing ---------- */
  function stars(id, c1, c2) {
    return `<circle cx="18" cy="18" r="1.6" fill="${attr(c2)}"/><circle cx="98" cy="26" r="1.2" fill="${attr(c1)}"/><circle cx="104" cy="74" r="1.8" fill="${attr(c2)}"/><circle cx="20" cy="88" r="1.2" fill="${attr(c1)}"/><circle cx="76" cy="10" r="1" fill="${attr(c2)}"/>`;
  }

  function ears(species, skin, accent) {
    if (species === 'cat') return `<path d="M38 30 L34 12 L51 22 Z" fill="${skin}"/><path d="M82 30 L86 12 L69 22 Z" fill="${skin}"/><path d="M40 27 L38 18 L47 23 Z" fill="${accent}" opacity=".55"/><path d="M80 27 L82 18 L73 23 Z" fill="${accent}" opacity=".55"/>`;
    if (species === 'bunny') return `<ellipse cx="42" cy="15" rx="8" ry="17" fill="${skin}"/><ellipse cx="78" cy="15" rx="8" ry="17" fill="${skin}"/><ellipse cx="42" cy="16" rx="4" ry="12" fill="${accent}" opacity=".45"/><ellipse cx="78" cy="16" rx="4" ry="12" fill="${accent}" opacity=".45"/>`;
    if (species === 'bear') return `<circle cx="36" cy="26" r="10" fill="${skin}"/><circle cx="84" cy="26" r="10" fill="${skin}"/><circle cx="36" cy="26" r="5" fill="${accent}" opacity=".35"/><circle cx="84" cy="26" r="5" fill="${accent}" opacity=".35"/>`;
    if (species === 'elf') return `<path d="M36 44 L22 38 L35 52 Z" fill="${skin}"/><path d="M84 44 L98 38 L85 52 Z" fill="${skin}"/>`;
    return '';
  }

  function hair(style, hairColor, accent) {
    if (style === 'none') return '';
    if (style === 'flame') return `<path d="M35 48 Q32 22 45 20 Q42 8 55 16 Q58 4 66 18 Q80 10 78 24 Q88 30 85 48 Q76 32 60 32 Q44 32 35 48 Z" fill="${hairColor}"/><path d="M44 30 Q52 14 60 30 Q68 14 76 30 Q68 22 60 24 Q52 22 44 30 Z" fill="${accent}" opacity=".7"/>`;
    if (style === 'bun') return `<circle cx="60" cy="14" r="11" fill="${hairColor}"/><path d="M35 50 C32 28 46 20 60 20 C74 20 88 28 85 50 C80 34 72 32 60 32 C48 32 40 34 35 50 Z" fill="${hairColor}"/>`;
    if (style === 'spiky') return `<path d="M34 48 L36 26 L44 32 L48 16 L56 28 L60 12 L66 28 L74 16 L78 32 L86 26 L86 50 Q76 32 60 32 Q44 32 34 48 Z" fill="${hairColor}"/>`;
    if (style === 'long') return `<path d="M34 50 C31 24 45 17 60 17 C75 17 89 24 86 50 L89 78 L78 76 L76 48 Q68 33 60 33 Q52 33 44 48 L42 76 L31 78 Z" fill="${hairColor}"/>`;
    if (style === 'short') return `<path d="M36 46 C34 27 46 20 60 20 C74 20 86 27 84 46 C76 33 68 31 60 31 C52 31 44 33 36 46 Z" fill="${hairColor}"/>`;
    return `<path d="M34 50 C31 23 45 17 60 17 C75 17 89 23 86 50 L83 66 L77 64 L78 44 Q70 31 60 31 Q50 31 42 44 L43 64 L37 66 Z" fill="${hairColor}"/>`;
  }

  function outfit(style, bodyColor, accent) {
    if (style === 'hoodie') return `<path d="M43 76 Q60 88 77 76" fill="none" stroke="${accent}" stroke-width="4"/><path d="M55 86 L55 100 M65 86 L65 100" stroke="${accent}" stroke-width="2.2" stroke-linecap="round"/>`;
    if (style === 'armor') return `<path d="M34 86 L46 80 L48 96 L38 102 Z" fill="${accent}" opacity=".55"/><path d="M86 86 L74 80 L72 96 L82 102 Z" fill="${accent}" opacity=".55"/><path d="M60 76 L60 108" stroke="${accent}" stroke-width="2" opacity=".6"/>`;
    if (style === 'robe') return `<path d="M42 78 L34 116 L86 116 L78 78" fill="${accent}" opacity=".28"/><path d="M60 80 L60 116" stroke="${accent}" stroke-width="1.6" opacity=".5"/>`;
    if (style === 'dress') return `<path d="M46 80 L34 116 Q60 124 86 116 L74 80 Z" fill="${bodyColor}"/><path d="M46 80 Q60 90 74 80" fill="none" stroke="${accent}" stroke-width="3"/>`;
    if (style === 'suit') return `<path d="M48 76 L60 92 L72 76" fill="${accent}" opacity=".35"/><path d="M60 92 L60 112" stroke="${accent}" stroke-width="2" opacity=".6"/>`;
    return `<path d="M46 76 L60 90 L74 76" fill="none" stroke="${accent}" stroke-width="2.4"/><path d="M52 78 L60 96 L68 78" fill="${accent}" opacity=".18"/>`;
  }

  function hat(item) {
    const c = color(item.art?.color, '#6b5bff'), c2 = color(item.art?.color2, '#c7b3ff');
    if (item.art?.style === 'crown') return `<path d="M39 30 L41 12 L50 21 L60 7 L70 21 L79 12 L81 30 Z" fill="${c}" stroke="${c2}" stroke-width="1.4"/><circle cx="60" cy="16" r="2.2" fill="${c2}"/><circle cx="47" cy="19" r="1.7" fill="${c2}"/><circle cx="73" cy="19" r="1.7" fill="${c2}"/>`;
    return `<path d="M38 34 Q38 16 60 16 Q82 16 82 34 Z" fill="${c}"/><path d="M32 35 Q60 27 88 35 Q60 43 32 35 Z" fill="${c2}"/><circle cx="60" cy="18" r="2.4" fill="${c2}"/>`;
  }
  function glassesStyle(item) {
    const c = color(item.art?.color, '#15151f'), c2 = color(item.art?.color2, '#6ee7ff');
    if (item.art?.style === 'visor') return `<rect x="34" y="43" width="52" height="10" rx="5" fill="${c}" opacity=".92"/><rect x="38" y="46" width="44" height="3" rx="1.5" fill="${c2}" opacity=".9"/>`;
    return `<rect x="39" y="44" width="16" height="9" rx="4" fill="${c}"/><rect x="65" y="44" width="16" height="9" rx="4" fill="${c}"/><path d="M55 48 H65" stroke="${c}" stroke-width="2.5"/><path d="M42 47 L48 47" stroke="${c2}" stroke-width="1.6" opacity=".8"/>`;
  }
  function headphones(item) {
    const c = color(item.art?.color, '#b39dff'), c2 = color(item.art?.color2, '#1b1440');
    if (item.art?.style === 'buds') return `<circle cx="34" cy="50" r="4.5" fill="${c}"/><circle cx="86" cy="50" r="4.5" fill="${c}"/><path d="M34 54 L34 60" stroke="${c}" stroke-width="2.5" stroke-linecap="round"/><path d="M86 54 L86 60" stroke="${c}" stroke-width="2.5" stroke-linecap="round"/><circle cx="34" cy="50" r="1.6" fill="${c2}"/><circle cx="86" cy="50" r="1.6" fill="${c2}"/>`;
    return `<path d="M34 50 Q34 24 60 24 Q86 24 86 50" fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round"/><rect x="28" y="46" width="12" height="19" rx="6" fill="${c}"/><rect x="80" y="46" width="12" height="19" rx="6" fill="${c}"/><rect x="31" y="50" width="6" height="11" rx="3" fill="${c2}" opacity=".7"/><rect x="83" y="50" width="6" height="11" rx="3" fill="${c2}" opacity=".7"/>`;
  }
  function mask(item) {
    const c = color(item.art?.color, '#c0c8d8'), c2 = color(item.art?.color2, '#7d89a3');
    if (item.art?.style === 'oni') return `<path d="M36 40 Q60 30 84 40 Q84 62 60 72 Q36 62 36 40 Z" fill="${c}"/><path d="M44 52 L50 56 L44 59 Z" fill="#fff"/><path d="M76 52 L70 56 L76 59 Z" fill="#fff"/><path d="M50 64 Q60 68 70 64" fill="none" stroke="${c2}" stroke-width="2"/><path d="M52 36 L48 30 M68 36 L72 30" stroke="${c2}" stroke-width="2.5"/>`;
    return `<path d="M39 55 Q60 63 81 55 L78 66 Q60 74 42 66 Z" fill="${c}"/><path d="M46 61 Q60 67 74 61" fill="none" stroke="${c2}" stroke-width="1.5"/>`;
  }
  function wings(item) {
    const c = color(item.art?.color, '#a6f0e0'), c2 = color(item.art?.color2, '#5eead4');
    if (item.art?.style === 'cyber') return `<path d="M36 62 L10 40 L18 68 L6 84 L38 88 Z" fill="${c}" opacity=".55"/><path d="M84 62 L110 40 L102 68 L114 84 L82 88 Z" fill="${c}" opacity=".55"/><path d="M36 62 L12 42 M84 62 L108 42" stroke="${c2}" stroke-width="2"/><path d="M36 74 L10 78 M84 74 L110 78" stroke="${c2}" stroke-width="1.4"/>`;
    return `<path d="M38 66 Q12 46 14 30 Q30 38 40 56 Z" fill="${c}" opacity=".75"/><path d="M82 66 Q108 46 106 30 Q90 38 80 56 Z" fill="${c}" opacity=".75"/><path d="M20 38 Q28 48 36 54 M100 38 Q92 48 84 54" stroke="${c2}" stroke-width="1.6" fill="none"/>`;
  }
  function effect(item) {
    const c = color(item.art?.color, '#ffd166'), c2 = color(item.art?.color2, '#fff2b3');
    const spin = matchMedia('(prefers-reduced-motion: reduce)').matches ? '' : '<animateTransform attributeName="transform" type="rotate" from="0 60 62" to="360 60 62" dur="14s" repeatCount="indefinite"/>';
    if (item.art?.style === 'orbit') return `<g fill="none" stroke="${c}" stroke-width="1.8" opacity=".85">${spin}<ellipse cx="60" cy="62" rx="48" ry="16" transform="rotate(-18 60 62)"/><ellipse cx="60" cy="62" rx="44" ry="13" transform="rotate(22 60 62)" opacity=".7"/><circle cx="105" cy="45" r="3" fill="${c}"/><circle cx="17" cy="72" r="2.4" fill="${c2}"/></g>`;
    const twinkle = matchMedia('(prefers-reduced-motion: reduce)').matches ? '' : '<animate attributeName="opacity" values=".35;1;.35" dur="2.4s" repeatCount="indefinite"/>';
    return `<g fill="${c}">${twinkle}<path d="M22 34 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z"/><path d="M96 26 l1.6 4 4 1.6 -4 1.6 -1.6 4 -1.6 -4 -4 -1.6 4 -1.6z"/><path d="M102 70 l1.4 3.6 3.6 1.4 -3.6 1.4 -1.4 3.6 -1.4 -3.6 -3.6 -1.4 3.6 -1.4z"/><path d="M18 78 l1.3 3.4 3.4 1.3 -3.4 1.3 -1.3 3.4 -1.3 -3.4 -3.4 -1.3 3.4 -1.3z" fill="${c2}"/></g>`;
  }

  function render(character, wear = [], opts = {}) {
    const a = (character && character.art) || {};
    const slots = {};
    for (const item of wear) if (item && item.slot) slots[item.slot] = item;
    const id = 'vc' + (++uid);
    const skin = color(a.skin, '#f3c9a6');
    const hairColor = color(slots.hair?.art?.color, color(a.hair, '#3b2a66'));
    const bodyColor = color(slots.outfit?.art?.color, color(a.outfit, '#6b5bff'));
    const accent = color(a.accent, '#8b6bff');
    const outfitColor2 = color(slots.outfit?.art?.color2, color(a.outfit2, accent));
    const eyes = color(a.eyes, '#7a58ff');
    const species = a.species || 'human';
    const bg = slots.background;
    const aura = slots.aura;
    const size = Math.max(20, Number(opts.size) || 96);
    let defs = '', back = '', front = '';

    if (bg) {
      const c = color(bg.art?.color, '#7c5cff'), c2 = color(bg.art?.color2, '#00c2ff');
      defs += `<linearGradient id="${id}bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="${c2}"/></linearGradient>`;
      back += `<rect x="2" y="2" width="116" height="116" rx="26" fill="url(#${id}bg)"/><circle cx="82" cy="26" r="22" fill="#fff" opacity=".12"/><circle cx="28" cy="92" r="30" fill="#000" opacity=".12"/>`;
      if (bg.art?.style === 'nebula') back += stars(id, '#fff', c2);
    }
    const animate = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (aura) {
      const c = color(aura.art?.color, '#8b6bff');
      defs += `<radialGradient id="${id}aura"><stop offset="0" stop-color="${c}" stop-opacity=".62"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`;
      back += `<circle cx="60" cy="58" r="52" fill="url(#${id}aura)">${animate ? '<animate attributeName="opacity" values=".7;1;.7" dur="4s" repeatCount="indefinite"/>' : ''}</circle>`;
    }
    if (slots.wings) back += wings(slots.wings);

    const halo = a.extra === 'halo' ? `<ellipse cx="60" cy="14" rx="20" ry="4.5" fill="none" stroke="${accent}" stroke-width="2.4" opacity=".8"/>` : '';
    const antenna = a.extra === 'antenna' ? `<path d="M60 24 L60 10" stroke="${accent}" stroke-width="2"/><circle cx="60" cy="7" r="3.4" fill="${accent}"/>` : '';
    const horns = a.extra === 'horns' ? `<path d="M40 30 L30 14 L48 24 Z" fill="${accent}"/><path d="M80 30 L90 14 L72 24 Z" fill="${accent}"/>` : '';
    const sparkleEyes = species === 'robot' ? `<rect x="45" y="44" width="10" height="7" rx="2" fill="${eyes}"/><rect x="65" y="44" width="10" height="7" rx="2" fill="${eyes}"/>` : `<ellipse cx="50" cy="47" rx="4.2" ry="4.8" fill="#fff"/><ellipse cx="70" cy="47" rx="4.2" ry="4.8" fill="#fff"/><circle cx="50.5" cy="47.6" r="2.5" fill="${eyes}"/><circle cx="70.5" cy="47.6" r="2.5" fill="${eyes}"/><circle cx="51.5" cy="46.5" r=".9" fill="#fff"/><circle cx="71.5" cy="46.5" r=".9" fill="#fff"/>`;
    const mouth = a.face === 'grin' ? `<path d="M52 59 Q60 67 68 59" fill="none" stroke="#7a3b4a" stroke-width="2.2" stroke-linecap="round"/>` : a.face === 'calm' ? `<path d="M54 61 H66" stroke="#7a3b4a" stroke-width="2" stroke-linecap="round"/>` : `<path d="M53 59 Q60 65 67 59" fill="none" stroke="#7a3b4a" stroke-width="2" stroke-linecap="round"/>`;
    const cheeks = `<circle cx="43" cy="55" r="3.6" fill="${accent}" opacity=".22"/><circle cx="77" cy="55" r="3.6" fill="${accent}" opacity=".22"/>`;

    const body = `<path d="M31 116 Q28 86 43 78 Q51 74 60 74 Q69 74 77 78 Q92 86 89 116 Z" fill="${bodyColor}"/>${outfit(a.outfitStyle, bodyColor, outfitColor2)}<rect x="54" y="67" width="12" height="11" rx="4" fill="${skin}"/>`;
    const head = `<circle cx="60" cy="48" r="25" fill="${skin}"/><circle cx="60" cy="48" r="25" fill="none" stroke="${accent}" stroke-width="1" opacity=".18"/>${cheeks}${sparkleEyes}${mouth}${ears(species, skin, accent)}${hair(a.hairStyle, hairColor, accent)}${halo}${antenna}${horns}`;
    const faceParts = `<circle cx="42" cy="35" r="2" fill="#fff" opacity=".3"/>`;

    let worn = '';
    if (slots.hat) worn += hat(slots.hat);
    if (slots.glasses) worn += glassesStyle(slots.glasses);
    if (slots.headphones) worn += headphones(slots.headphones);
    if (slots.mask) worn += mask(slots.mask);
    if (slots.effect) front += effect(slots.effect);

    return `<svg class="vchar-svg${opts.float ? ' vchar-float' : ''}" viewBox="0 0 120 120" width="${size}" height="${size}" role="img" aria-label="${attr(character?.name || 'Viora character')}" xmlns="http://www.w3.org/2000/svg"><defs>${defs}</defs>${back}${body}${head}${faceParts}${worn}${front}</svg>`;
  }

  /* ---------- theme ---------- */
  const VARS = { bg: '--vtheme-bg', panel: '--vtheme-panel', raised: '--vtheme-raised', line: '--vtheme-line', text: '--vtheme-text', muted: '--vtheme-muted', accent: '--vtheme-accent', accent2: '--vtheme-accent2', onAccent: '--vtheme-onaccent' };
  function applyTheme(theme, { cache = true } = {}) {
    const root = document.documentElement;
    const current = read();
    if (!theme || !theme.vars) {
      root.removeAttribute('data-vtheme');
      Object.values(VARS).forEach(key => root.style.removeProperty(key));
      if (cache && current) { current.theme = null; write(current); }
      return;
    }
    root.dataset.vtheme = theme.id;
    for (const [key, css] of Object.entries(VARS)) if (theme.vars[key]) root.style.setProperty(css, theme.vars[key]);
    if (cache && current) { current.theme = theme; write(current); }
  }

  /* ---------- page integration ---------- */
  function sizeFor(kind) {
    return ({ home: 150, chip: 128, profile: 220, welcome: 54, msg: 96 })[kind] || 44;
  }
  function mascot3d() {
    const m = window.VioraMascot3D;
    return m && m.ready ? m : null;
  }
  function portrait(cache, kind) {
    const m = mascot3d();
    if (!m) return '';
    try {
      const url = m.portrait(cache.character, cache.accessories || [], {
        size: sizeFor(kind), view: kind === 'chip' || kind === 'msg' ? 'bust' : 'full'
      });
      if (!url) return '';
      return `<img class="vchar-img vchar-img-${attr(kind)}" src="${url}" alt="" draggable="false">`;
    } catch { return ''; }
  }
  function destroyViewer(el) {
    if (el.__vcharViewer) { try { el.__vcharViewer.dispose(); } catch {} el.__vcharViewer = null; }
    el.classList.remove('vchar-3d-mounted');
  }
  function mount(root = document) {
    const cache = read();
    if (!cache || !cache.character) return;
    const m = mascot3d();
    $$('[data-vchar]', root).forEach(el => {
      const kind = el.dataset.vchar;
      if (kind === 'msg') return;
      destroyViewer(el);
      let mounted3d = false;
      if (m && (kind === 'home' || kind === 'profile')) {
        try {
          const viewer = m.createViewer(el, { character: cache.character, wear: cache.accessories || [], interactive: kind === 'home', autoRotate: false, controls: false });
          if (viewer) { el.__vcharViewer = viewer; mounted3d = true; el.classList.add('vchar-3d-mounted'); }
        } catch {}
      }
      if (!mounted3d) {
        const shot = portrait(cache, kind);
        el.innerHTML = shot || render(cache.character, cache.accessories || [], { size: Math.min(220, sizeFor(kind)), float: kind !== 'chip' });
        if (kind === 'home') {
          const span = document.createElement('span');
          span.className = 'vchar-label';
          span.textContent = cache.character.name;
          el.append(span);
        }
      } else if (kind === 'home') {
        const span = document.createElement('span');
        span.className = 'vchar-label'; span.textContent = cache.character.name; el.append(span);
      }
      el.classList.add('vchar-mounted');
      if (kind === 'chip' && !el.querySelector('.vchar-label')) {
        const span = document.createElement('span');
        span.className = 'vchar-label'; span.textContent = cache.character.name; el.append(span);
      }
      const label = el.querySelector('.vchar-label');
      if (label) label.textContent = cache.character.name;
      el.setAttribute('aria-label', cache.character.name + ' is your Viora character');
      if (kind === 'chip') { el.title = cache.character.name + ' — customize'; }
    });
    $$('[data-vchar-name]').forEach(el => { el.textContent = cache.character.name; });
    $$('#thread .msg.assistant .who').forEach(who => { delete who.dataset.vcharDone; });
    decorateMessages();
  }
  function decorateMessages() {
    const cache = read();
    if (!cache || !cache.character) return;
    $$('#thread .msg.assistant .who').forEach(who => {
      if (who.dataset.vcharDone === '1') return;
      who.dataset.vcharDone = '1';
      who.classList.add('vchar-who');
      who.innerHTML = portrait(cache, 'msg') || render(cache.character, cache.accessories || [], { size: 22 });
      who.title = cache.character.name;
    });
  }
  function react(mood = 'happy') {
    $$('[data-vchar]').forEach(el => { try { el.__vcharViewer?.mood(mood); } catch {} });
  }
  function watchCredits() {
    addEventListener('viora:credits-state', event => {
      const sad = event?.detail?.state === 'empty';
      document.documentElement.classList.toggle('vchar-credits-empty', sad);
      react(sad ? 'sad' : 'happy');
    });
  }
  function observeThread() {
    const thread = document.getElementById('thread');
    if (!thread || thread.dataset.vcharObserved === '1') return;
    thread.dataset.vcharObserved = '1';
    new MutationObserver(decorateMessages).observe(thread, { childList: true, subtree: true });
    decorateMessages();
  }
  function token() {
    try { return JSON.parse(localStorage.getItem('viora_session') || 'null')?.token || ''; } catch { return ''; }
  }
  async function refresh({ quiet = true } = {}) {
    if (!token()) return null;
    try {
      const r = await fetch(API + '/api/customize', { headers: { Authorization: 'Bearer ' + token() }, cache: 'no-store' });
      if (!r.ok) return null;
      const data = await r.json();
      if (!data || !Array.isArray(data.catalog?.characters) || !data.catalog.characters.length || !data.equipped) return null;
      const cache = cacheFromState(data);
      if (!cache.character) return null;
      applyTheme(cache.theme);
      mount();
      return data;
    } catch { return null; }
  }
  function boot() {
    const cached = read();
    if (cached) { applyTheme(cached.theme); mount(); }
    observeThread();
    watchCredits();
    if (token()) refresh();
  }

  addEventListener('viora:mascot-ready', () => {
    $$('#thread .msg.assistant .who').forEach(who => { delete who.dataset.vcharDone; });
    mount(); decorateMessages();
  }, { once: true });

  window.VioraCharacter = { render, applyTheme, mount, refresh, cacheFromState, read, write, API, CACHE_KEY, token, decorateMessages, portrait, react };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();
