/* Viora Motion page logic. No build step, no dependencies. All video-provider access (NVIDIA, with backup providers) happens on the Viora server; this file only talks to Viora's API
   with the visitor's own session token. */
(() => {
'use strict';
const API = 'https://viora-auth-website.onrender.com';
const $ = id => document.getElementById(id);
const el = {};
['loading', 'gate', 'gate-title', 'gate-text', 'signin', 'off', 'off-text', 'studio', 'form', 'drop', 'file', 'drop-empty', 'preview', 'img', 'img-name', 'img-info', 'img-actions', 'replace', 'remove', 'img-note', 'maxmb',
  'prompt', 'count', 'flash-out', 'aspect', 'error', 'go', 'go-label', 'clear', 'cost', 'empty', 'progress', 'stages', 'gen-text', 'elapsed', 'wait-note', 'cancel', 'result', 'video', 'playhint', 'download', 'again', 'meta', 'usage', 'who', 'wm', 'fb']
  .forEach(id => { el[id] = $('mo-' + id); });

const state = { token: '', limits: null, image: null, jobId: '', polling: false, timer: 0, tick: 0, startedAt: 0, blobUrl: '', busy: false, flashBusy: false };
const MIME = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp' };

const session = () => { try { const s = JSON.parse(localStorage.getItem('viora_session') || 'null'); return s && s.token ? s : null; } catch { return null; } };
const fmtBytes = n => n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
const fmtTime = ms => { const s = Math.floor(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const show = (node, on) => { if (node) node.hidden = !on; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

function showError(message) { el.error.textContent = message || ''; show(el.error, !!message); if (message) el.error.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }

/* One fetch helper: bearer token, a timeout, and friendly errors. The hosted API sleeps when idle, so a first request can take a while. */
async function api(path, { method = 'GET', body, timeout = 60000, blob = false } = {}) {
  let res;
  try {
    res = await fetch(API + path, { method, headers: { Authorization: 'Bearer ' + state.token, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(timeout) });
  } catch (e) {
    const err = new Error(e && e.name === 'TimeoutError' ? 'Viora’s server took too long to answer. It may be waking up, so try again in a moment.' : 'Couldn’t reach Viora’s server. Check your connection and try again.');
    err.network = true; throw err;
  }
  if (res.status === 401) { const err = new Error('Your session expired. Please sign in again.'); err.auth = true; throw err; }
  if (blob && res.ok) return res.blob();
  let data = {}; try { data = await res.json(); } catch { /* not JSON */ }
  if (!res.ok) { const err = new Error(data.error || 'Something went wrong. Please try again.'); err.status = res.status; err.code = data.code; err.data = data; throw err; }
  return data;
}

/* ---------- sign-in gate ---------- */
function gate(title, text) {
  show(el.loading, false); show(el.studio, false); show(el.off, false);
  el['gate-title'].textContent = title; el['gate-text'].textContent = text; show(el.gate, true);
}
el.signin.addEventListener('click', () => { try { sessionStorage.setItem('viora_next', '/labs/motion'); } catch { /* storage blocked: they land in the app instead */ } location.href = '/login.html'; });

/* ---------- limits / status ---------- */
function paintStatus(st) {
  state.limits = st.limits;
  el.maxmb.textContent = Math.floor(st.limits.maxImageBytes / 1048576);
  if (st.limits.dailyLimit != null) { el.usage.textContent = st.limits.remainingToday + ' of ' + st.limits.dailyLimit + ' videos left today'; show(el.usage, true); } else show(el.usage, false);
  if (st.limits.creditCost > 0) { el.cost.textContent = 'Each video uses ' + st.limits.creditCost + ' credits. Failed videos are refunded.'; show(el.cost, true); } else show(el.cost, false);
}
async function refreshStatus() { try { paintStatus(await api('/api/motion/status', { timeout: 20000 })); } catch { /* the usage pill just stays as it was */ } }

/* ---------- image ---------- */
function sniff(b) {
  if (b.length >= 8 && b[0] === 137 && b[1] === 80 && b[2] === 78 && b[3] === 71) return 'png';
  if (b.length >= 3 && b[0] === 255 && b[1] === 216 && b[2] === 255) return 'jpeg';
  if (b.length >= 12 && String.fromCharCode(...b.subarray(0, 4)) === 'RIFF' && String.fromCharCode(...b.subarray(8, 12)) === 'WEBP') return 'webp';
  return '';
}
const readDataUrl = blob => new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = () => reject(r.error); r.readAsDataURL(blob); });
const loadBitmap = async blob => { if (window.createImageBitmap) { try { return await createImageBitmap(blob); } catch { /* fall back */ } } return new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = URL.createObjectURL(blob); }); };

/* Phone photos are often bigger than the upload limit, so shrink them in the browser instead of refusing. */
async function shrink(file, maxBytes) {
  const bmp = await loadBitmap(file);
  let w = bmp.width, h = bmp.height; const longest = Math.max(w, h);
  for (const [edge, q] of [[2048, .9], [1600, .88], [1280, .85], [1024, .8]]) {
    const k = Math.min(1, edge / longest), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
    const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(bmp, 0, 0, c.width, c.height);
    const out = await new Promise(r => c.toBlob(r, 'image/jpeg', q));
    if (out && out.size <= maxBytes) return out;
  }
  throw new Error('That image is too large to use. Try a smaller one.');
}

async function thumbnail() {
  if (!state.image) return '';
  try {
    const bmp = await loadBitmap(state.image.blob), k = Math.min(1, 512 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(bmp, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', .7);
  } catch { return ''; }
}

async function takeFile(file) {
  showError(''); show(el['img-note'], false);
  if (!file) return;
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer()), kind = sniff(head);
  if (!kind) return showError('That file isn’t a PNG, JPG or WEBP image. Choose a different one.');
  const max = state.limits ? state.limits.maxImageBytes : 4 * 1048576;
  let blob = file, note = '';
  if (file.size > max) {
    try { blob = await shrink(file, max); note = 'Your image was larger than ' + Math.floor(max / 1048576) + ' MB, so Viora resized it before upload.'; }
    catch (e) { return showError(e.message); }
  }
  const type = sniff(new Uint8Array(await blob.slice(0, 16).arrayBuffer())) || kind;
  const url = URL.createObjectURL(blob), probe = new Image();
  probe.onload = () => {
    if (probe.naturalWidth < 64 || probe.naturalHeight < 64) { URL.revokeObjectURL(url); return showError('That image is too small. Use one at least 64 pixels wide and tall.'); }
    if (state.image) URL.revokeObjectURL(state.image.url);
    state.image = { blob, url, type, width: probe.naturalWidth, height: probe.naturalHeight, name: file.name || 'image' };
    el.img.src = url; el['img-name'].textContent = state.image.name; el['img-info'].textContent = probe.naturalWidth + ' × ' + probe.naturalHeight + ' · ' + fmtBytes(blob.size);
    show(el['drop-empty'], false); show(el.preview, true); show(el['img-actions'], true); el.drop.classList.add('mo-has');
    if (note) { el['img-note'].textContent = note; show(el['img-note'], true); }
  };
  probe.onerror = () => { URL.revokeObjectURL(url); showError('That image couldn’t be opened. It may be damaged. Try another one.'); };
  probe.src = url;
}
function removeImage() {
  if (state.image) URL.revokeObjectURL(state.image.url); state.image = null; el.file.value = ''; el.img.removeAttribute('src');
  show(el.preview, false); show(el['img-actions'], false); show(el['drop-empty'], true); show(el['img-note'], false); el.drop.classList.remove('mo-has');
}
el.drop.addEventListener('click', e => { if (!state.image && !e.target.closest('button')) el.file.click(); });
el.drop.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && !state.image) { e.preventDefault(); el.file.click(); } });
el.file.addEventListener('change', () => takeFile(el.file.files[0]));
el.replace.addEventListener('click', () => el.file.click());
el.remove.addEventListener('click', removeImage);
['dragenter', 'dragover'].forEach(t => el.drop.addEventListener(t, e => { e.preventDefault(); el.drop.classList.add('mo-over'); }));
['dragleave', 'drop'].forEach(t => el.drop.addEventListener(t, e => { e.preventDefault(); el.drop.classList.remove('mo-over'); }));
el.drop.addEventListener('drop', e => takeFile(e.dataTransfer && e.dataTransfer.files[0]));
['dragover', 'drop'].forEach(t => window.addEventListener(t, e => { if (!el.drop.contains(e.target)) e.preventDefault(); }));

/* ---------- prompt + Viora Flash ---------- */
const syncCount = () => { el.count.textContent = el.prompt.value.length + ' / 1000'; };
el.prompt.addEventListener('input', syncCount);
el.prompt.addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); el.form.requestSubmit(); } });

async function flash(mode, button) {
  if (state.flashBusy) return;
  const prompt = el.prompt.value.trim();
  if ((mode === 'improve' || mode === 'expand') && prompt.length < 2) { showError('Type a short description first, then ask Viora Flash to ' + mode + ' it. Or tap “Give me ideas”.'); el.prompt.focus(); return; }
  showError(''); state.flashBusy = true; button.classList.add('mo-busy'); document.querySelectorAll('[data-flash]').forEach(b => { b.disabled = true; });
  try {
    const out = await api('/api/motion/prompt', { method: 'POST', body: { mode, prompt, thumbnail: await thumbnail() }, timeout: 70000 });
    el['flash-out'].textContent = '';
    if (out.prompt) {
      el.prompt.value = out.prompt; syncCount(); el.prompt.focus();
      const p = document.createElement('p'); p.textContent = 'Viora Flash updated your prompt. Edit it or generate when you’re ready.'; el['flash-out'].append(p);
    } else {
      const h = document.createElement('h3'), ul = document.createElement('ul'); h.textContent = mode === 'ideas' ? 'Tap an idea to use it' : 'Tips for better results';
      for (const item of out.items) {
        const li = document.createElement('li');
        if (mode === 'ideas') { const b = document.createElement('button'); b.type = 'button'; b.textContent = item; b.addEventListener('click', () => { el.prompt.value = item; syncCount(); el.prompt.focus(); }); li.append(b); }
        else { li.className = 'mo-tip'; li.textContent = item; }
        ul.append(li);
      }
      el['flash-out'].append(h, ul);
    }
    show(el['flash-out'], true);
  } catch (e) { if (e.auth) return gate('Session expired', e.message); showError(e.message); }
  finally { state.flashBusy = false; button.classList.remove('mo-busy'); document.querySelectorAll('[data-flash]').forEach(b => { b.disabled = false; }); }
}
document.querySelectorAll('[data-flash]').forEach(b => b.addEventListener('click', () => flash(b.dataset.flash, b)));

/* ---------- generation ---------- */
function setStage(stage, polling, provider, fallback) {
  const at = stage === 'finalizing' ? 2 : 1, who = provider && provider.short ? provider.short : '';
  el.stages.querySelectorAll('li').forEach((li, i) => { li.classList.toggle('mo-done', i < at); li.classList.toggle('mo-now', i === at); });
  el['gen-text'].textContent = !who ? 'Your video is being generated'
    : fallback ? 'The first video service was unavailable, so ' + who + ' is generating your video'
    : polling ? who + ' accepted the job and is generating your video' : who + ' is generating your video';
}
function paintPanel(which) { show(el.empty, which === 'empty'); show(el.progress, which === 'progress'); show(el.result, which === 'result'); }
function setBusy(on) {
  state.busy = on; el.go.disabled = on; el['go-label'].textContent = on ? 'Generating…' : 'Generate video';
  el.form.querySelectorAll('input, select, textarea, [data-flash]').forEach(n => { n.disabled = on; });
  el.replace.disabled = el.remove.disabled = on;
}
function startClock(startedAt) { stopClock(); state.startedAt = startedAt; const paint = () => { el.elapsed.textContent = fmtTime(Date.now() - state.startedAt); }; paint(); state.tick = setInterval(paint, 1000); }
function stopClock() { clearInterval(state.tick); state.tick = 0; }
const remember = id => { try { id ? sessionStorage.setItem('viora_motion_job', id) : sessionStorage.removeItem('viora_motion_job'); } catch { /* optional */ } };

async function watch(id) {
  state.jobId = id; state.polling = true; remember(id); paintPanel('progress'); setBusy(true); setStage('sent', false); show(el.cancel, true);
  let failures = 0, delay = 2000;
  while (state.polling && state.jobId === id) {
    let job;
    try { job = await api('/api/motion/jobs/' + id, { timeout: 25000 }); failures = 0; }
    catch (e) {
      if (e.auth) { state.polling = false; stopClock(); setBusy(false); return gate('Session expired', e.message); }
      if (e.status === 404) return finish(id, null, 'That video is no longer on the server. It may have expired. Please generate it again.');
      if (++failures >= 6) { state.polling = false; stopClock(); setBusy(false); paintPanel('empty'); showError('Lost the connection while your video was generating. It may still finish: reload this page in a minute to pick it back up.'); return; }
      await sleep(Math.min(8000, delay * failures)); continue;
    }
    if (state.jobId !== id) return;
    startClockOnce(job);
    if (job.status === 'queued' || job.status === 'running') { setStage(job.stage, job.polling, job.provider, job.fallback); await sleep(delay); delay = Math.min(5000, Math.round(delay * 1.15)); continue; }
    return finish(id, job);
  }
}
function startClockOnce(job) { const started = Date.now() - job.elapsedMs; if (!state.tick || Math.abs(started - state.startedAt) > 4000) startClock(started); }

async function finish(id, job, fallbackError) {
  state.polling = false; stopClock(); setBusy(false);
  if (!job || job.status !== 'done') {
    remember(''); state.jobId = ''; paintPanel('empty');
    if (job && job.status === 'cancelled') return;
    showError(fallbackError || (job && job.error && job.error.message) || 'The video couldn’t be generated. Please try again.'); return refreshStatus();
  }
  paintPanel('progress'); setStage('finalizing', false);
  try {
    const blob = await api(job.video.url, { blob: true, timeout: 120000 });
    if (state.blobUrl) URL.revokeObjectURL(state.blobUrl);
    state.blobUrl = URL.createObjectURL(blob);
    show(el.playhint, false); el.video.onerror = () => show(el.playhint, true);
    el.video.src = state.blobUrl; el.download.href = state.blobUrl; el.download.download = 'viora-motion-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.mp4';
    const made = job.provider && job.provider.name;
    el.fb.textContent = job.fallback && made ? 'The first video service was unavailable, so Viora made this with ' + made + '.' : ''; show(el.fb, !!el.fb.textContent);
    el.wm.textContent = job.provider && job.provider.id === 'nvidia' ? 'Videos made with NVIDIA Cosmos3 Nano carry an invisible NVIDIA SynthID watermark.' : ''; show(el.wm, !!el.wm.textContent);
    el.meta.textContent = (made ? 'Made with ' + made + ' · ' : '') + job.options.resolution.replace('_', 'p · ').replace('_', ':') + ' · ' + job.options.seconds + ' seconds · ' + fmtBytes(blob.size) + ' · ' + fmtTime(job.elapsedMs) + ' to generate';
    paintPanel('result'); el.video.play().catch(() => {}); el.result.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  } catch (e) {
    if (e.auth) return gate('Session expired', e.message);
    paintPanel('empty'); showError('Your video was made, but it couldn’t be downloaded to this device. ' + e.message);
  }
  remember(''); refreshStatus();
}

el.form.addEventListener('submit', async e => {
  e.preventDefault(); if (state.busy) return; showError('');
  if (!state.image) { showError('Choose an image first.'); el.drop.focus(); return; }
  const prompt = el.prompt.value.trim();
  if (prompt.length < 3) { showError('Describe how the image should move (at least a few words).'); el.prompt.focus(); return; }
  setBusy(true); paintPanel('progress'); setStage('sent', false); startClock(Date.now());
  clearResult();
  try {
    const data = new FormData(el.form);
    const job = await api('/api/motion/generate', { method: 'POST', timeout: 90000, body: { image: await readDataUrl(state.image.blob), prompt, seconds: Number(data.get('seconds')), quality: String(data.get('quality')), aspect: el.aspect.value } });
    show(el.cancel, true); watch(job.id);
  } catch (err) {
    stopClock(); setBusy(false); paintPanel('empty');
    if (err.auth) return gate('Session expired', err.message);
    if (err.code === 'job_in_progress' && err.data && err.data.jobId) { showError(err.message); return watch(err.data.jobId); }
    showError(err.message); refreshStatus();
  }
});

function clearResult() { if (state.blobUrl) { URL.revokeObjectURL(state.blobUrl); state.blobUrl = ''; } el.video.pause(); el.video.removeAttribute('src'); el.video.load(); el.download.removeAttribute('href'); show(el.playhint, false); }
async function cancelJob() {
  const id = state.jobId; state.polling = false; state.jobId = ''; remember(''); stopClock();
  if (id) { try { await api('/api/motion/jobs/' + id, { method: 'DELETE', timeout: 15000 }); } catch { /* it ends on its own */ } }
  setBusy(false); paintPanel('empty'); refreshStatus();
}
el.cancel.addEventListener('click', cancelJob);
el.again.addEventListener('click', () => { clearResult(); paintPanel('empty'); showError(''); el.prompt.focus(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
el.clear.addEventListener('click', async () => {
  if (state.busy && !confirm('A video is still generating. Cancel it and clear everything?')) return;
  if (state.busy) await cancelJob();
  clearResult(); removeImage(); el.prompt.value = ''; syncCount(); show(el['flash-out'], false); el['flash-out'].textContent = ''; showError(''); paintPanel('empty');
  el.form.querySelector('input[name=seconds][value="4"]').checked = true; el.form.querySelector('input[name=quality][value="480"]').checked = true; el.aspect.value = 'auto';
});
window.addEventListener('pagehide', () => { if (state.blobUrl) URL.revokeObjectURL(state.blobUrl); });

/* ---------- start ---------- */
(async function boot() {
  const s = session();
  if (!s) return gate('Sign in to use Viora Motion', 'Video generation uses your Viora account so usage limits stay fair for everyone.');
  state.token = s.token;
  if (s.email) { el.who.textContent = s.email; show(el.who, true); }
  el.loading.classList.add('mo-pulse');
  let st;
  try { st = await api('/api/motion/status', { timeout: 70000 }); }
  catch (e) { el.loading.classList.remove('mo-pulse'); if (e.auth) { try { localStorage.removeItem('viora_session'); } catch { /* ignore */ } return gate('Please sign in again', e.message); } el.loading.textContent = e.message; return; }
  show(el.loading, false);
  if (!st.available) { el['off-text'].textContent = st.reason === 'disabled' ? 'Viora Motion has been switched off for now. Please check back soon.' : 'Viora Motion is still being set up. Please check back soon.'; return show(el.off, true); }
  paintStatus(st); show(el.studio, true); syncCount();
  let resume = st.activeJob; try { resume = resume || sessionStorage.getItem('viora_motion_job'); } catch { /* none */ }
  if (resume) {
    try { const job = await api('/api/motion/jobs/' + resume, { timeout: 20000 }); if (job.status === 'queued' || job.status === 'running') { startClock(Date.now() - job.elapsedMs); watch(resume); } else if (job.status === 'done') finish(resume, job); else remember(''); }
    catch { remember(''); }
  }
})();
})();
