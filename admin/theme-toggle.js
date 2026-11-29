/* Light/dark switch for /admin. Uses the same localStorage key as the public site (viora_theme). */
(function () {
  var root = document.documentElement;
  function apply(t) {
    root.dataset.theme = t;
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', t === 'dark' ? '#14111d' : '#fbfaff');
    var b = document.getElementById('theme-toggle');
    if (b) b.setAttribute('aria-pressed', String(t === 'dark'));
  }
  apply(root.dataset.theme === 'dark' ? 'dark' : 'light');
  var b = document.getElementById('theme-toggle');
  if (!b) return;
  b.addEventListener('click', function () {
    var next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    apply(next);
    try { localStorage.setItem('viora_theme', next); } catch (e) {}
    window.dispatchEvent(new Event('resize')); // charts redraw with the new palette
  });
})();
