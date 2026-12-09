/* Small, safe Markdown renderer shared by Deep Research and Notebooks. Everything is HTML-escaped first;
   only headings, lists, tables, bold/italic, code and http(s) links are ever produced. */
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const safeUrl = u => /^https?:\/\//i.test(u) ? u : '#';
function inline(t) {
  return esc(t).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(?<![*\w])_([^_]+)_(?!\w)/g, '<i>$1</i>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (m, a, u) => `<a ${/^S\d+$/.test(a) ? 'class="cite" ' : ''}href="${esc(safeUrl(u.replace(/&amp;/g, '&')))}" target="_blank" rel="noopener noreferrer">${a}</a>`)
    .replace(/&lt;(https?:\/\/[^\s&]+)&gt;/g, (m, u) => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(u)}</a>`);
}
export function render(md, { tasks = false } = {}) {
  const lines = String(md).split('\n'); let out = '', list = '', i = 0, task = 0;
  const close = () => { if (list) { out += `</${list}>`; list = ''; } };
  while (i < lines.length) {
    const l = lines[i];
    if (/^\s*```/.test(l)) {
      close(); const code = []; i++;
      while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) code.push(lines[i++]);
      out += `<pre><code>${esc(code.join('\n'))}</code></pre>`; i++; continue;
    }
    if (/^\s*>/.test(l)) {
      close(); const quote = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) quote.push(inline(lines[i++].replace(/^\s*>\s?/, '')));
      out += `<blockquote>${quote.join('<br>')}</blockquote>`; continue;
    }
    if (/^\s*(?:-{3,}|\*{3,})\s*$/.test(l)) { close(); out += '<hr>'; i++; continue; }
    if (/^\s*\|.+\|\s*$/.test(l) && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1] || '')) {
      close(); const cells = r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      out += '<div class="tbl"><table><thead><tr>' + cells(l).map(c => `<th>${inline(c)}</th>`).join('') + '</tr></thead><tbody>'; i += 2;
      while (i < lines.length && /^\s*\|.+\|\s*$/.test(lines[i])) { out += '<tr>' + cells(lines[i]).map(c => `<td>${inline(c)}</td>`).join('') + '</tr>'; i++; }
      out += '</tbody></table></div>'; continue;
    }
    const h = l.match(/^(#{1,4})\s+(.*)$/), li = l.match(/^\s*(?:[-*]|\d+\.)\s+(.*)$/);
    if (h) { close(); out += `<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`; }
    else if (li) { const kind = /^\s*\d/.test(l) ? 'ol' : 'ul'; if (list !== kind) { close(); out += `<${kind}>`; list = kind; } const box = li[1].match(/^\[([ xX])\](?:\s+(.*))?$/);
      out += box ? `<li class="task"><input type="checkbox"${box[1] === ' ' ? '' : ' checked'}${tasks ? ` data-task="${task++}"` : ' disabled'} aria-label="${esc(box[2] || 'Task')}"> <span>${inline(box[2] || '')}</span></li>` : `<li>${inline(li[1])}</li>`; }
    else if (!l.trim()) close(); else { close(); out += `<p>${inline(l)}</p>`; }
    i++;
  }
  close(); return out;
}
