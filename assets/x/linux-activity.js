/* Linux activity: read-only record of what Viora ran in its private Linux environment during one reply.
   Pure helpers (no DOM, no network) so the stream handling and rendering are unit-tested.
   Everything that reaches the page goes through esc(); server text is never trusted as HTML. */

export const TOOLS = { exec: 'Running command', read_file: 'Reading file', write_file: 'Writing file', edit_file: 'Editing file', list_dir: 'Listing folder' };
export const MAX_CALLS = 24, OUT_CHARS = 1500, ERR_CHARS = 800, CMD_CHARS = 300;

const ERRORS = {
  out_of_credits: 'Out of Linux credits for this 5-hour window',
  suspended: 'The Linux environment is paused by an administrator',
  unavailable: 'The Linux environment could not be reached',
  limit: 'A resource limit was reached',
  failed: 'The call failed'
};

export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clip = (v, n) => { const s = String(v ?? ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const num = v => (Number.isFinite(v) ? v : null);

/* A server event reduced to the fields the page uses, with sizes bounded. Returns null for anything unusable. */
export function normalizeEvent(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = clip(raw.id, 40), step = raw.step === 'end' ? 'end' : raw.step === 'start' ? 'start' : '';
  if (!id || !step) return null;
  const tool = Object.hasOwn(TOOLS, raw.tool) ? raw.tool : 'exec';
  const ev = { id, step, tool, label: clip(raw.label || TOOLS[tool], 60) };
  if (typeof raw.command === 'string') ev.command = clip(raw.command, CMD_CHARS);
  if (typeof raw.path === 'string') ev.path = clip(raw.path, 200);
  if (step === 'end') {
    ev.ok = raw.ok === true;
    ev.exitCode = num(raw.exitCode);
    ev.timedOut = raw.timedOut === true;
    ev.durationMs = num(raw.durationMs);
    ev.stdout = clip(raw.stdout, OUT_CHARS);
    ev.stderr = clip(raw.stderr, ERR_CHARS);
    ev.truncated = raw.truncated === true || String(raw.stdout || '').length > OUT_CHARS || String(raw.stderr || '').length > ERR_CHARS;
    ev.credits = num(raw.credits);
    if (typeof raw.error === 'string' && raw.error) { ev.error = Object.hasOwn(ERRORS, raw.error) ? raw.error : 'failed'; ev.message = clip(raw.message || ERRORS[ev.error], 200); }
  }
  return ev;
}

/* Merge one stream event into the message's call list (m.linux). Returns the call, or null when ignored. */
export function applyEvent(m, raw) {
  const ev = normalizeEvent(raw); if (!ev) return null;
  if (!Array.isArray(m.linux)) m.linux = [];
  let call = m.linux.find(c => c.id === ev.id);
  if (!call) {
    if (m.linux.length >= MAX_CALLS) return null;
    call = { id: ev.id, tool: ev.tool, label: ev.label, state: 'running' };
    m.linux.push(call);
  }
  if (ev.command != null) call.command = ev.command;
  if (ev.path != null) call.path = ev.path;
  if (ev.step === 'end') {
    const { step, id, ...rest } = ev;
    Object.assign(call, rest, { state: 'done' });
  }
  return call;
}

export function applySummary(m, raw) {
  if (!raw || typeof raw !== 'object') return null;
  const s = { calls: num(raw.calls), ok: num(raw.ok), failed: num(raw.failed), creditsUsed: num(raw.creditsUsed), creditsRemaining: num(raw.creditsRemaining), resetsAt: typeof raw.resetsAt === 'string' ? clip(raw.resetsAt, 40) : null };
  m.linuxSummary = s;
  return s;
}

/* What happened to one call, said plainly. A call that never reported an end is "no result", never a success. */
export function statusOf(call, live = false) {
  if (call.state !== 'done') return live ? { tone: 'run', text: 'Running…' } : { tone: 'fail', text: 'No result was reported' };
  if (call.error) return { tone: 'fail', text: call.message || ERRORS[call.error] || ERRORS.failed };
  if (call.timedOut) return { tone: 'fail', text: 'Timed out' };
  if (call.tool === 'exec' && call.exitCode != null && call.exitCode !== 0) return { tone: 'fail', text: 'Exited with code ' + call.exitCode };
  if (call.ok !== true) return { tone: 'fail', text: call.exitCode == null ? 'Stopped before finishing' : 'Failed' };
  return { tone: 'ok', text: call.tool === 'exec' ? 'Exited with code 0' : 'Done' };
}

/* Timeline step text (Think panel). */
export function stepText(call) {
  const target = call.tool === 'exec' ? call.command : call.path;
  return { label: call.label || TOOLS[call.tool] || 'Using Linux', detail: target || '' };
}
export function endDetail(call) {
  const st = statusOf(call); return st.text + (Number.isFinite(call.durationMs) ? ' · ' + fmtMs(call.durationMs) : '');
}
export function fmtMs(ms) { return ms < 1000 ? Math.round(ms) + ' ms' : (ms / 1000).toFixed(ms < 10000 ? 1 : 0) + ' s'; }

/* A short, honest tally for the block header: counts come from the calls themselves, not from model prose. */
export function tally(calls) {
  const done = calls.filter(c => c.state === 'done'), bad = done.filter(c => statusOf(c).tone === 'fail').length;
  const pending = calls.length - done.length;
  return { total: calls.length, failed: bad, ok: done.length - bad, pending };
}

export function activityHtml(calls, summary, opts = {}) {
  if (!Array.isArray(calls) || !calls.length) return '';
  const t = tally(calls), live = !!opts.live;
  const head = t.total + (t.total === 1 ? ' action' : ' actions') + (t.failed ? ' · ' + t.failed + ' failed' : '') + (t.pending && live ? ' · running' : '');
  const rows = calls.map(c => {
    const st = statusOf(c, live), target = c.tool === 'exec' ? c.command : c.path;
    const out = [c.stdout ? '<pre class="lx-out">' + esc(c.stdout) + '</pre>' : '', c.stderr ? '<pre class="lx-out lx-err">' + esc(c.stderr) + '</pre>' : ''].join('');
    const meta = [Number.isFinite(c.durationMs) ? fmtMs(c.durationMs) : '', Number.isFinite(c.credits) ? c.credits + ' credit' + (c.credits === 1 ? '' : 's') : '', c.truncated ? 'output shortened' : ''].filter(Boolean).join(' · ');
    return '<li class="lx-call" data-tone="' + st.tone + '"><div class="lx-line"><span class="lx-label">' + esc(c.label || TOOLS[c.tool]) + '</span><span class="lx-status">' + esc(st.text) + '</span></div>' +
      (target ? '<code class="lx-target">' + (c.tool === 'exec' ? '$ ' : '') + esc(target) + '</code>' : '') + out + (meta ? '<div class="lx-meta">' + esc(meta) + '</div>' : '') + '</li>';
  }).join('');
  const foot = summary && Number.isFinite(summary.creditsRemaining) ? '<div class="lx-foot">' + esc(summary.creditsUsed != null ? summary.creditsUsed + ' credits used this reply · ' : '') + esc(summary.creditsRemaining) + ' left in this window</div>' : '';
  return '<details class="lx" data-lx="' + esc(opts.idx ?? '') + '"' + (opts.open ? ' open' : '') + '><summary><span class="lx-ico" aria-hidden="true">›_</span>Linux activity<span class="lx-count">' + esc(head) + '</span></summary><ol class="lx-list">' + rows + '</ol>' + foot + '<p class="lx-note">Read-only record of what ran in Viora’s private Linux environment.</p></details>';
}

/* The usage chip near the composer. Nothing is shown unless the engine is on. */
export function usageView(u) {
  if (!u || typeof u !== 'object' || u.enabled !== true) return { show: false, text: '', title: '', low: false };
  const limit = num(u.limit), remaining = num(u.remaining);
  if (limit == null || remaining == null) return { show: false, text: '', title: '', low: false };
  const reset = u.resetsAt && !isNaN(Date.parse(u.resetsAt)) ? ' Window resets ' + new Date(u.resetsAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + '.' : '';
  return { show: true, text: remaining + ' Linux credits', low: remaining <= limit * 0.1, title: remaining + ' of ' + limit + ' Linux credits left in the current ' + (num(u.windowHours) || 5) + '-hour window.' + reset };
}
