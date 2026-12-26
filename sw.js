// Service Worker: hält das Spiel offline bereit.
// CACHE setzt werkzeuge/bauen.js aus einem Inhalts-Hash: Jede Änderung am Spiel ergibt einen neuen Namen,
// dann lädt das iPhone die neue Fassung und alte Caches werden gelöscht.
const CACHE = 'margarete-640663249545';
const FILES = ['./index.html', './manifest.json', './icons/icon.svg',
  './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png'];
const PAGE_WAIT = 3000;   // so lange wartet ein Seitenaufruf aufs Netz, danach kommt die gespeicherte Seite
const pfad = f => new URL(f, location.href).pathname;
const EIGEN = new Set(FILES.map(pfad));                       // nur genau diese Pfade werden gespeichert
const START = new Set([pfad('./'), pfad('./index.html')]);     // Adressen der Spielseite selbst (Ordner oder index.html)

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('margarete-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Seitenaufruf: zuerst das Netz (frische Fassung), bei Fehler oder nach PAGE_WAIT die gespeicherte Seite.
// Gespeichert wird nur die Spielseite selbst: eine andere Seite im selben Ordner verdrängt sie nie.
// Meldet der Server für die Spielseite einen Fehler (404, 500 …), kommt die gespeicherte Fassung: das Spiel bleibt spielbar.
function page(req) {
  const start = START.has(new URL(req.url).pathname);
  const saved = () => caches.match(req, { ignoreSearch: true }).then(hit => hit || caches.match('./index.html'));
  const net = fetch(req).then(res => {
    if (!start || res.type !== 'basic') return res;
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put('./index.html', copy)); return res; }
    return res.status >= 400 ? saved().then(hit => hit || res) : res;
  });
  const late = new Promise(r => setTimeout(r, PAGE_WAIT)).then(saved);
  return Promise.race([net.catch(saved), late.then(hit => hit || net)]).then(res => res || net);
}
// Übrige Dateien: zuerst der Cache. Fehlt etwas offline, gibt es einen Netzfehler – nie die Seite statt eines Bildes.
function file(req) {
  return caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(res => {
    if (res.ok && res.type === 'basic' && EIGEN.has(new URL(req.url).pathname)) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  }));
}
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(req.mode === 'navigate' ? page(req) : file(req));
});
