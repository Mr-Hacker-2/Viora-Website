/* Sidebar light/dark toggle for the Viora tool pages (Deep Research, Notebooks).
   Uses the same saved choice as the chat app (viora_theme) through assets/x/prefs.js. */
(function () {
  'use strict';
  var btn = document.getElementById('theme-toggle');
  if (!btn || !window.VioraPrefs) return;
  function dark() { return document.documentElement.getAttribute('data-theme') === 'dark'; }
  function label() { btn.textContent = dark() ? '☀ Switch to light' : '☾ Switch to dark'; }
  btn.addEventListener('click', function () { window.VioraPrefs.setTheme(dark() ? 'light' : 'dark'); label(); });
  label();
})();
