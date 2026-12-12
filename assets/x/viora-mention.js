/* "@Viora" in a message box becomes a bubble with the Viora logo.
   The box stays a plain <textarea>: each bubble is drawn over the typed characters (the logo sits where the
   "@" is), so the caret, drafts and sending all behave as before. */
const MENTION = /(^|[^\w@.])(@viora)(?![\w-])/gi;
const COPY = ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'lineHeight', 'letterSpacing', 'wordSpacing', 'textTransform', 'textIndent', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'boxSizing', 'overflowWrap', 'wordBreak', 'tabSize', 'textAlign', 'direction'];
const CSS = `.vm-chip.vm-chip{position:absolute;z-index:3;display:flex!important;flex-direction:row!important;align-items:center;min-width:0!important;margin:0!important;padding:0!important;line-height:1;pointer-events:none;white-space:pre;color:var(--vc-accent,var(--accent-ink,var(--accent)));--vm-bg:color-mix(in srgb,var(--vc-accent,var(--accent)) 18%,var(--ink-2));background:var(--vm-bg);border-radius:0 7px 7px 0}
.vm-chip::before{content:'';position:absolute;top:0;bottom:0;right:100%;width:4px;background:var(--vm-bg);border-radius:7px 0 0 7px}
.vm-chip i{display:flex;flex:none;justify-content:center}.vm-chip img{flex:none;object-fit:contain;position:relative}`;

const find = text => [...text.matchAll(MENTION)].map(m => { const start = m.index + m[1].length; return { start, end: start + m[2].length, text: m[2] }; });

/** Watches one textarea; returns a function to call after its value is changed by code.
    startOnly: only a mention that opens the message counts (the main chat). wake: called while "@v" is being typed. */
export function initVioraMention(input, host, { startOnly = false, wake } = {}) {
  const mentions = () => { const all = find(input.value); return startOnly ? all.filter(m => !input.value.slice(0, m.start).trim()) : all; };
  let woke = 0;
  if (!document.getElementById('vm-css')) { const css = document.createElement('style'); css.id = 'vm-css'; css.textContent = CSS; document.head.append(css); }
  const layer = document.createElement('div'); layer.style.display = 'contents'; layer.setAttribute('aria-hidden', 'true'); host.append(layer);
  const mirror = document.createElement('div'); mirror.setAttribute('aria-hidden', 'true');
  const off = new AbortController(), signal = off.signal;
  let resized;

  function chip(cs, x, y, atWidth, width, height) {
    const el = document.createElement('span'); el.className = 'vm-chip';
    for (const p of ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing']) el.style[p] = cs[p];
    Object.assign(el.style, { left: x + 'px', top: y + 'px', width: width + 'px', height: height + 'px' });
    const slot = document.createElement('i'), logo = document.createElement('img'), name = document.createElement('span');
    logo.src = 'assets/mark.png'; logo.alt = ''; logo.width = logo.height = Math.round(parseFloat(cs.fontSize) * 1.05);
    slot.style.width = atWidth + 'px'; slot.append(logo); name.textContent = 'Viora'; el.append(slot, name);
    return el;
  }

  function sync() {
    // The page redraws its message box when you switch chats; drop the listeners of the old one.
    if (!input.isConnected) { off.abort(); resized?.disconnect(); return; }
    if (wake && /(^|\s)@v/i.test(input.value) && Date.now() - woke > 60000) { woke = Date.now(); wake(); }
    // Selected text must stay visible, so a bubble steps aside while its mention is selected.
    const a = input.selectionStart, b = input.selectionEnd;
    const found = mentions().filter(m => a === b || b <= m.start || a >= m.end);
    if (!found.length || !input.offsetParent) return layer.replaceChildren();

    const cs = getComputedStyle(input);
    for (const p of COPY) mirror.style[p] = cs[p];
    Object.assign(mirror.style, { position: 'absolute', visibility: 'hidden', top: '0', left: '-9999px', width: input.clientWidth + 'px', whiteSpace: 'pre-wrap', border: '0' });
    let last = 0;
    mirror.replaceChildren();
    const spans = found.map(m => {
      const at = document.createElement('span'), rest = document.createElement('span');
      at.textContent = '@'; rest.textContent = m.text.slice(1);
      mirror.append(input.value.slice(last, m.start), at, rest); last = m.end;
      return [at, rest];
    });
    mirror.append(input.value.slice(last));
    document.body.append(mirror);
    const box = input.getBoundingClientRect(), base = host.getBoundingClientRect();
    const dx = box.left - base.left - host.clientLeft + input.clientLeft, dy = box.top - base.top - host.clientTop + input.clientTop;
    layer.replaceChildren(...spans.flatMap(([at, rest]) => {
      const top = at.offsetTop - input.scrollTop, height = at.offsetHeight;
      if (top < 0 || top + height > input.clientHeight + 2 || at.offsetTop !== rest.offsetTop) return []; // scrolled away or wrapped
      return [chip(cs, dx + at.offsetLeft, dy + top, at.offsetWidth, at.offsetWidth + rest.offsetWidth, height)];
    }));
    mirror.remove();
  }

  for (const type of ['input', 'focus', 'blur', 'scroll', 'keyup', 'click']) input.addEventListener(type, sync, { signal });
  document.addEventListener('selectionchange', () => { if (document.activeElement === input || !input.isConnected) sync(); }, { signal });
  addEventListener('resize', sync, { signal });
  resized = new ResizeObserver(sync); resized.observe(input);
  document.fonts?.ready.then(sync);

  // Backspace right after a bubble removes it in one go.
  input.addEventListener('keydown', e => {
    if (e.key !== 'Backspace' || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    const p = input.selectionStart; if (p !== input.selectionEnd) return;
    const m = mentions().find(m => p === m.end || (p === m.end + 1 && input.value[m.end] === ' '));
    if (!m) return;
    e.preventDefault();
    input.setSelectionRange(m.start, p);
    if (!document.execCommand('delete')) { input.setRangeText('', m.start, p, 'end'); input.dispatchEvent(new Event('input', { bubbles: true })); }
  }, { signal });

  sync();
  return sync;
}
