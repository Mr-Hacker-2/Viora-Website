// Carries the message a visitor typed on the landing page (/test) through sign-up and into the chat.
// It stays in this browser only (never in a URL, never sent before sign-in) and expires after a day.
const KEY = 'viora_pending_prompt';
const MAX_AGE = 24 * 60 * 60 * 1000;
export const MAX_PROMPT = 8000;

export function savePrompt(text) {
  const value = String(text || '').trim().slice(0, MAX_PROMPT);
  if (!value) return false;
  try { localStorage.setItem(KEY, JSON.stringify({ text: value, at: Date.now() })); return true; } catch { return false; }
}

export function readPrompt() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && typeof saved.text === 'string' && saved.text && Date.now() - saved.at < MAX_AGE) return saved.text;
    if (saved) localStorage.removeItem(KEY);
  } catch {}
  return '';
}

export function clearPrompt() {
  try { localStorage.removeItem(KEY); } catch {}
}
