const CACHE = 'viora-shell-v14';
const SHELL = ['/','/index.html','/app.html','/mobile.html','/labs-article.html','/manifest.json','/assets/x/icon32.png','/assets/mark.png','/assets/pwa-icon.svg','/assets/x/studio-polish.css','/assets/x/app-polish.css','/assets/x/viora-theme.css','/assets/x/chat-surface.css','/assets/x/pwa.js','/assets/x/mobile-first.css','/assets/x/mobile-viewport.js'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('viora-shell-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  // Never cache API, auth, or user-specific chat responses.
  if (url.pathname.startsWith('/api/') || url.pathname.includes('login') || url.pathname.includes('signup') || url.pathname.includes('account')) return;
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(cache => cache.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then(hit => hit || caches.match('/mobile.html'))));
    return;
  }
  if (/\.(?:css|js)$/i.test(url.pathname)) {
    event.respondWith(fetch(req, { cache: 'no-cache' }).then(res => {
      if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then(cache => cache.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req)));
    return;
  }
  event.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
    if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then(cache => cache.put(req, copy)); }
    return res;
  })));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || 'app.html', self.registration.scope).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const same = list.find(c => c.url.split('#')[0] === target.split('#')[0]) || list[0];
    if (same && 'focus' in same) { return same.focus().then(c => { if (c && 'navigate' in c && c.url !== target) return c.navigate(target); }); }
    return self.clients.openWindow(target);
  }));
});
