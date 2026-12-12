/* Community follows the app's appearance. prefs.js and theme-boot.js set light/dark, accent and custom theme;
   this adds the assistant's hue (app.html colours itself by assistant when no accent is picked) and keeps
   an already-open Community tab in step when the setting changes elsewhere. */
(() => {
  const root = document.documentElement;
  const assistant = () => { try { root.dataset.model = JSON.parse(localStorage.getItem('viora_assistant')) || 'flash'; } catch { root.dataset.model = 'flash'; } };
  assistant();
  addEventListener('storage', e => {
    if (e.key === 'viora_assistant') assistant();
    if (e.key === 'viora_theme' || e.key === 'viora_accent') window.VioraPrefs?.apply();
    if (e.key === 'viora_customize_v1') location.reload();
  });
})();
