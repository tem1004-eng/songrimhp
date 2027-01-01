/* 구미송림교회 앱: 홈 화면에 설치할 수 있게 해 주는 작은 도우미입니다.
   항상 인터넷에서 새 내용을 먼저 받아 오고, 인터넷이 끊겼을 때만 전에 본 화면을 보여 줍니다.
   교회 홈페이지 주소(gmsrc.kr)의 파일만 다루고, 게시판·로그인·유튜브 같은 다른 주소는 건드리지 않습니다. */
const CACHE = 'songrim-v1';
const CORE = ['/', '/index.html', '/img/logo-mark.svg', '/img/icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(r).then(res => {
    if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then(c => c.put(r, copy)); }
    return res;
  }).catch(() => caches.match(r, { ignoreSearch: r.mode === 'navigate' }).then(m => m || (r.mode === 'navigate' ? caches.match('/index.html') : Response.error()))));
});
