/* Runs in <head>. Applies the saved Viora theme before the first paint, so a custom theme never flashes the default. */
(() => {
  try {
    const cache = JSON.parse(localStorage.getItem('viora_customize_v1') || 'null');
    const theme = cache && cache.theme;
    if (!theme || !theme.vars) return;
    const vars = {
      bg: '--vtheme-bg', panel: '--vtheme-panel', raised: '--vtheme-raised', line: '--vtheme-line',
      text: '--vtheme-text', muted: '--vtheme-muted', accent: '--vtheme-accent',
      accent2: '--vtheme-accent2', onAccent: '--vtheme-onaccent'
    };
    for (const [key, css] of Object.entries(vars)) if (theme.vars[key]) document.documentElement.style.setProperty(css, theme.vars[key]);
    document.documentElement.dataset.vtheme = theme.id;
  } catch {}
})();
