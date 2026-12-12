/* "@Viora" at the start of the chat box becomes a bubble with the Viora logo.
   The box stays a plain <textarea>: the bubble is drawn over the typed characters (the logo sits where the
   "@" is), so the caret, drafts, dictation and sending all behave as before. */
const MENTION = /^(\s*)(@viora)(?![\w-])/i;

export function initVioraMention(input, host, { wake } = {}) {
  const css = document.createElement('style');
  css.textContent = `#composer>.vm-chip{position:absolute;z-index:3;display:flex;flex-direction:row!important;flex-wrap:nowrap;min-width:0!important;gap:0;margin:0;padding:0;line-height:1;align-items:center;pointer-events:none;white-space:pre;color:var(--accent-ink,var(--accent));--vm-bg:color-mix(in srgb,var(--accent) 18%,var(--ink-2));background:var(--vm-bg);border-radius:0 7px 7px 0}
.vm-chip::before{content:'';position:absolute;top:0;bottom:0;right:100%;width:4px;background:var(--vm-bg);border-radius:7px 0 0 7px}
.vm-chip img{flex:none;object-fit:contain;position:relative}
#composer>.vm-chip[hidden]{display:none}`;
  document.head.append(css);

  const chip = document.createElement('span'); chip.className = 'vm-chip'; chip.hidden = true; chip.setAttribute('aria-hidden', 'true');
  const logo = document.createElement('img'); logo.src = 'assets/mark.png'; logo.alt = '';
  const slot = document.createElement('span'), name = document.createElement('span'); name.textContent = 'Viora';
  slot.style.cssText = 'display:flex;justify-content:center;flex:none';
  slot.append(logo); chip.append(slot, name); host.append(chip);

  const mirror = document.createElement('div'); mirror.setAttribute('aria-hidden', 'true');
  const COPY = ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'lineHeight', 'letterSpacing', 'wordSpacing', 'textTransform', 'textIndent', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'borderStyle', 'boxSizing', 'overflowWrap', 'wordBreak', 'tabSize', 'textAlign', 'direction'];
  let woke = 0;

  function sync() {
    const m = MENTION.exec(input.value);
    if (/^\s*@v/i.test(input.value) && Date.now() - woke > 60000) { woke = Date.now(); wake?.(); }
    const start = m?.[1].length, end = m ? start + m[2].length : 0;
    // Selected text must stay visible, so the bubble steps aside while the mention is selected.
    const selected = input.selectionStart !== input.selectionEnd && input.selectionStart < end && input.selectionEnd > start;
    if (!m || selected || !input.offsetParent) { chip.hidden = true; return; }

    const cs = getComputedStyle(input);
    for (const p of COPY) mirror.style[p] = cs[p];
    Object.assign(mirror.style, { position: 'absolute', visibility: 'hidden', top: '0', left: '-9999px', width: input.clientWidth + 'px', whiteSpace: 'pre-wrap' });
    const at = document.createElement('span'), rest = document.createElement('span');
    at.textContent = '@'; rest.textContent = m[2].slice(1);
    mirror.replaceChildren(document.createTextNode(m[1]), at, rest, document.createTextNode(input.value.slice(end)));
    document.body.append(mirror);
    const x = at.offsetLeft, y = at.offsetTop, h = at.offsetHeight, atWidth = at.offsetWidth, width = atWidth + rest.offsetWidth;
    mirror.remove();

    const box = input.getBoundingClientRect(), base = host.getBoundingClientRect(), top = y - input.scrollTop;
    if (top < 0 || top + h > input.clientHeight + 2) { chip.hidden = true; return; } // scrolled out of the box
    for (const p of ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing']) chip.style[p] = cs[p];
    Object.assign(chip.style, { left: box.left - base.left - host.clientLeft + x + 'px', top: box.top - base.top - host.clientTop + top + 'px', width: width + 'px', height: h + 'px' });
    const size = Math.round(parseFloat(cs.fontSize) * 1.05);
    logo.width = logo.height = size; slot.style.width = atWidth + 'px';
    chip.hidden = false;
  }

  for (const type of ['input', 'focus', 'blur', 'scroll', 'keyup', 'click']) input.addEventListener(type, sync);
  document.addEventListener('selectionchange', () => { if (document.activeElement === input) sync(); });
  addEventListener('resize', sync);
  new ResizeObserver(sync).observe(input);
  document.fonts?.ready.then(sync);

  // Backspace right after the bubble removes it in one go.
  input.addEventListener('keydown', e => {
    if (e.key !== 'Backspace' || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    const m = MENTION.exec(input.value); if (!m) return;
    const end = m[0].length, p = input.selectionStart;
    if (p !== input.selectionEnd || (p !== end && !(p === end + 1 && input.value[end] === ' '))) return;
    e.preventDefault();
    input.setSelectionRange(m[1].length, p);
    if (!document.execCommand('delete')) { input.setRangeText('', m[1].length, p, 'end'); input.dispatchEvent(new Event('input', { bubbles: true })); }
  });

  sync();
}
