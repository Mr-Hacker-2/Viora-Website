/* Viora Rewards inside the chat app.

   The server awards the day's 10 points itself when it finishes delivering an AI answer. This module only
   - reads the rewards state shortly after each answer ("viora:reply-done") and on load,
   - shows the "+10 Points Earned!" notification the server left for this account, then acknowledges it,
   - keeps the small streak chip in the sidebar current.
   It never sends points. */
import { vioraTimeZone, flameSvg, fmtNum, GOAL } from './rewards-core.js';

export function initRewardsLive({ api, token }) {
  if (!api || !token) return null;
  const tz = vioraTimeZone();
  let toastEl = null, hideTimer = 0, busy = false, lastReplyAt = 0;

  async function request(path, method = 'GET') {
    const r = await fetch(api + path + (path.includes('?') ? '&' : '?') + 'tz=' + encodeURIComponent(tz), { method, cache: 'no-store', headers: { Authorization: 'Bearer ' + token, ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}) }, body: method === 'POST' ? JSON.stringify({ tz }) : undefined });
    if (!r.ok) throw new Error('rewards ' + r.status);
    return r.json();
  }

  function chip(view) {
    const el = document.getElementById('rw-streak-chip'); if (!el) return;
    const n = view && view.streak || 0;
    el.hidden = n < 1; el.querySelector('b').textContent = String(n);
  }

  function sparks(anchor) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const box = anchor.getBoundingClientRect(), cx = box.left + 38, cy = box.top + box.height / 2, colors = ['#8b6bff', '#f28a45', '#ffd27a', '#c06bd8'];
    for (let i = 0; i < 16; i++) {
      const s = document.createElement('i'), a = Math.random() * Math.PI * 2, d = 40 + Math.random() * 60;
      s.className = 'rw-spark'; s.style.cssText = `left:${cx}px;top:${cy}px;background:${colors[i % colors.length]};--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d - 20}px`;
      document.body.append(s); setTimeout(() => s.remove(), 1000);
    }
  }

  function showToast(view) {
    const n = view.notice; if (!n) return;
    clearTimeout(hideTimer); toastEl?.remove();
    const unlocked = n.unlockedGoal || view.canClaim;
    const el = document.createElement('a');
    el.className = 'rw-toast'; el.href = 'rewards.html'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
    const pct = Math.min(100, (view.points / GOAL) * 100);
    el.innerHTML = `<span class="rw-t-badge" aria-hidden="true">+${n.points}</span>
      <span class="rw-t-title">${unlocked && n.unlockedGoal ? 'Free year unlocked!' : '+' + n.points + ' Points Earned!'}</span>
      <button type="button" class="rw-t-x" aria-label="Dismiss">×</button>
      <span class="rw-t-sub">${flameSvg('live')}<span>${n.streak} day streak · ${fmtNum(view.points)} / ${fmtNum(GOAL)}${unlocked && n.unlockedGoal ? ' · Claim it in Rewards' : ''}</span></span>
      <span class="rw-t-bar"><i style="width:${pct.toFixed(1)}%"></i></span>`;
    el.querySelector('.rw-t-x').addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); hide(); });
    document.body.append(el); toastEl = el;
    requestAnimationFrame(() => requestAnimationFrame(() => { el.classList.add('show'); setTimeout(() => sparks(el), 250); }));
    hideTimer = setTimeout(hide, 7000);
  }
  function hide() { if (!toastEl) return; const el = toastEl; toastEl = null; el.classList.remove('show'); setTimeout(() => el.remove(), 600); }

  /** Reads the state; if the server left a notice, shows it and acknowledges it. Retries briefly after an answer, because
      the server records the day just after the response finishes. */
  async function check(retries = 0) {
    if (busy) return; busy = true;
    try {
      const view = await request('/api/rewards');
      chip(view);
      if (view.notice) { showToast(view); await request('/api/rewards/ack', 'POST').catch(() => {}); }
      else if (!view.earnedToday && retries > 0 && Date.now() - lastReplyAt < 15000) { busy = false; setTimeout(() => check(retries - 1), 1800); return; }
    } catch (e) { /* rewards are a bonus: never disturb the chat */ }
    busy = false;
  }

  window.addEventListener('viora:reply-done', ev => { if (ev && ev.detail && ev.detail.ok === false) return; lastReplyAt = Date.now(); setTimeout(() => check(2), 1200); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(0); });
  check(0);
  return { check, tz };
}
