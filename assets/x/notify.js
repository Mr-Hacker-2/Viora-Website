/* "Tell me when it's done" for the Viora pages.
   When a reply or a research job finishes while the person is away (another tab, another app, screen locked),
   show a browser notification and put a check mark in the tab title. Nothing is shown while they are looking at the page.
   The notification never contains the answer itself, so it is safe on a lock screen.
   It is a browser notification, so the Viora tab has to stay open (it can be in the background). */

const SESSION = 'viora_session', ASKED = 'viora_notify_asked', MARK = '✓ ';

function email() {
  try { return String(JSON.parse(localStorage.getItem(SESSION) || 'null')?.email || '').toLowerCase(); } catch { return ''; }
}
/** The Settings switch ("Notify me when Viora finishes"). On unless the person turned it off. */
export function enabled() {
  try { return JSON.parse(localStorage.getItem('viora_settings_' + email()) || '{}').notifyDone !== false; } catch { return true; }
}
export const supported = () => typeof Notification !== 'undefined';
export const permission = () => (supported() ? Notification.permission : 'unsupported');
/** Must be called from a click or key press, or the browser may ignore it. */
export async function ask() {
  if (!supported()) return 'unsupported';
  if (Notification.permission !== 'default') return Notification.permission;
  try { return await Notification.requestPermission(); } catch { return Notification.permission; }
}
/** Ask for permission the first time the person starts something, once only. */
export function askOnce() {
  if (!enabled() || !supported() || Notification.permission !== 'default') return;
  try { if (localStorage.getItem(ASKED)) return; localStorage.setItem(ASKED, '1'); } catch { return; }
  ask();
}
export const away = () => document.hidden || (typeof document.hasFocus === 'function' && !document.hasFocus());

let marked = false;
function mark() { if (marked) return; marked = true; document.title = MARK + document.title.replace(MARK, ''); }
function unmark() { if (!marked) return; marked = false; document.title = document.title.replace(MARK, ''); }
addEventListener('focus', unmark);
document.addEventListener('visibilitychange', () => { if (!document.hidden) unmark(); });

/** Call when something finishes. Returns true if a notification was shown. */
export async function done({ title = 'Viora has finished', body = '', url = '', tag = 'viora-done' } = {}) {
  if (!enabled() || !away()) return false;
  mark();
  if (permission() !== 'granted') return false;
  const opts = { body: String(body).slice(0, 140), tag, icon: 'assets/mark.png', badge: 'assets/mark.png', renotify: true, data: { url: url || location.pathname.split('/').pop() || 'app.html' } };
  try {
    const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
    if (reg && reg.showNotification) { await reg.showNotification(title, opts); return true; }
  } catch { /* fall through to the page notification */ }
  try { const n = new Notification(title, opts); n.onclick = () => { try { window.focus(); } catch {} n.close(); }; return true; } catch { return false; }
}
