/* Puts the GitHub mark next to the word "GitHub" in Viora's replies (classic script, used by app.html).
   Only text inside assistant message bodies is touched; code, links, headings of cards and anything already marked are skipped.
   The mark is a CSS mask, so it follows the text colour in light and dark themes and nothing from a reply is ever parsed as HTML. */
(() => {
  const MARK = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z'/%3E%3C/svg%3E\")";
  const st = document.createElement('style');
  st.textContent = `.vgh{display:inline-flex;align-items:center;gap:.32em;padding:0 .5em 0 .38em;border-radius:99px;font-weight:600;white-space:nowrap;vertical-align:baseline;background:linear-gradient(135deg,color-mix(in srgb,#8957e5 20%,transparent),color-mix(in srgb,#2ea043 16%,transparent));box-shadow:inset 0 0 0 1px color-mix(in srgb,#8957e5 38%,transparent)}
.vgh::before{content:"";flex:none;width:1em;height:1em;background:currentColor;-webkit-mask:${MARK} center/contain no-repeat;mask:${MARK} center/contain no-repeat}`;
  document.head.append(st);

  const SKIP = 'code,pre,a,script,style,textarea,.vgh,.plc,.think,[contenteditable="true"]';
  const RE = /\bGit[Hh]ub\b/g;
  let queued = false;

  function decorate(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: n => !RE.test(n.nodeValue) || n.parentElement?.closest(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
    });
    RE.lastIndex = 0;
    const nodes = []; for (let n; (n = walker.nextNode());) nodes.push(n);
    for (const node of nodes) {
      const text = node.nodeValue, frag = document.createDocumentFragment(); let last = 0;
      for (const m of text.matchAll(RE)) {
        frag.append(text.slice(last, m.index));
        const b = document.createElement('span'); b.className = 'vgh'; b.textContent = m[0]; frag.append(b);
        last = m.index + m[0].length;
      }
      frag.append(text.slice(last)); node.replaceWith(frag);
    }
  }
  const run = () => { queued = false; document.querySelectorAll('.msg.assistant .body').forEach(decorate); };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(run); } };

  // Replies stream in and are re-rendered, so watch for new text and decorate it again.
  const chat = document.querySelector('#messages, #chat, main') || document.body;
  new MutationObserver(queue).observe(chat, { childList: true, subtree: true, characterData: true });
  queue();
})();
