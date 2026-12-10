// The landing page used by the home page and /test. Nothing here talks to the AI: a message is saved and the
// visitor is sent to sign up, or straight to the app when already signed in.
import { savePrompt } from './prompt-handoff.js';

const $ = id => document.getElementById(id);
const form = $('composer'), input = $('prompt'), send = $('send'), note = $('note');
const HINT = matchMedia('(pointer: fine)').matches ? 'Enter to send · Shift + Enter for a new line' : '';

const signedIn = () => { try { return !!JSON.parse(localStorage.getItem('viora_session'))?.token; } catch { return false; } };

function sync() {
  input.style.height = 'auto';
  input.style.height = Math.min(input.scrollHeight, 220) + 'px';
  send.disabled = !input.value.trim();
}

function reset() {
  form.classList.remove('sending');
  note.textContent = HINT;
  const member = signedIn();
  document.querySelectorAll('[data-guest]').forEach(el => { el.hidden = member; });
  document.querySelectorAll('[data-member]').forEach(el => { el.hidden = !member; });
  sync();
}

form.addEventListener('submit', event => {
  event.preventDefault();
  if (!input.value.trim() || form.classList.contains('sending')) return input.focus();
  if (!savePrompt(input.value)) {
    note.textContent = 'Your browser is blocking storage, so Viora cannot keep this message. Allow site data and try again.';
    return;
  }
  // An older "return to this page after login" target must not take priority over the chat.
  try { sessionStorage.removeItem('viora_next'); } catch {}
  form.classList.add('sending');
  const member = signedIn();
  note.textContent = member ? 'Opening your chat…' : 'Saved. Taking you to sign up…';
  location.assign(member ? '/app.html' : '/signup.html');
});

input.addEventListener('input', sync);
input.addEventListener('keydown', event => {
  if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.keyCode === 229) return;
  event.preventDefault();
  form.requestSubmit();
});

document.querySelectorAll('[data-idea]').forEach(button => button.addEventListener('click', () => {
  input.value = button.dataset.idea;
  sync();
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
}));

$('menu').addEventListener('click', () => {
  const open = $('links').classList.toggle('open');
  $('menu').setAttribute('aria-expanded', String(open));
});

// Coming back with the Back button restores the page as it was, so make the form usable again.
addEventListener('pageshow', reset);
reset();
