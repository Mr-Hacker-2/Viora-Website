/* Viora Rewards: small pure helpers shared by the chat app and the Rewards page (unit-tested in tests/rewards-core.test.mjs).
   Nothing here decides points or streaks: the server (viora-auth /api/rewards) is the only source of truth. */

export const GOAL = 10000;

/** The visitor's IANA time zone, which the server uses to work out their local calendar day. */
export function vioraTimeZone() {
  try { const z = Intl.DateTimeFormat().resolvedOptions().timeZone; return typeof z === 'string' && z ? z : 'UTC'; } catch { return 'UTC'; }
}

/** "YYYY-MM-DD" shifted by `n` days (calendar arithmetic in UTC, so daylight-saving never matters). */
export function shiftDay(day, n) {
  const d = new Date(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10) + n));
  return d.toISOString().slice(0, 10);
}

/** The last `count` days ending today, oldest first, each marked with whether points were earned that day. */
export function weekStrip(today, recent, count = 7) {
  const earned = new Set((Array.isArray(recent) ? recent : []).map(r => r && r.day));
  const names = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
  return Array.from({ length: count }, (_, i) => {
    const day = shiftDay(today, i - (count - 1));
    const dow = new Date(day + 'T00:00:00Z').getUTCDay();
    return { day, label: names[dow], earned: earned.has(day), today: day === today };
  });
}

/** Milliseconds from `nowMs` until the next midnight in the browser's own time zone. */
export function msUntilLocalMidnight(nowMs = Date.now()) {
  const d = new Date(nowMs), next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 0, 0, 0, 0);
  return Math.max(0, next.getTime() - nowMs);
}

/** "5h 12m", "12m 04s", "09s" */
export function formatLeft(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '0s';
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60, p = n => String(n).padStart(2, '0');
  return h ? `${h}h ${p(m)}m` : m ? `${m}m ${p(sec)}s` : `${p(sec)}s`;
}

export const fmtNum = n => (Number.isFinite(n) ? Math.round(n).toLocaleString('en-US') : '—');

/** A friendly end date for the membership, in the visitor's locale. */
export function fmtDate(iso) {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) : '';
}

/** Whether a streak value went up since the last one this browser showed (drives the celebration animation). */
export const streakIncreased = (previous, current) => Number.isInteger(current) && Number.isInteger(previous) && current > previous;

const FLAME_PATH = 'M12 1.5c.9 3.1 5.2 5.6 5.2 10.6a5.2 5.2 0 01-10.4 0c0-1.8.7-3.1 1.6-4.2.3 1.5 1 2.2 1.9 2.5C10.1 7.6 10.9 4.4 12 1.5z';
/** The fire streak icon as inline SVG (the chat app strips emoji, so the flame is drawn). */
let flameN = 0;
export function flameSvg(cls = '') {
  const id = 'rw-fg' + (++flameN); // one gradient id per drawing, so a hidden copy can never break another
  return `<span class="rw-flame ${cls}" aria-hidden="true"><svg viewBox="0 0 24 24"><defs><linearGradient id="${id}" x1="12" y1="2" x2="12" y2="22" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffb23e"/><stop offset=".55" stop-color="#f2682d"/><stop offset="1" stop-color="#e23a54"/></linearGradient></defs><path class="body" fill="url(#${id})" d="${FLAME_PATH}"/><path class="core" d="M12 22.5a3.1 3.1 0 01-3.1-3.1c0-1.9 1.4-2.9 3.1-4.7 1.7 1.8 3.1 2.8 3.1 4.7a3.1 3.1 0 01-3.1 3.1z"/></svg></span>`;
}
