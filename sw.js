// ═══════════════════════════════════════════════════════
//  TATANKA Nutrition Pro — Service Worker v2
//  Pagine (index.html): prima la rete, così gli aggiornamenti
//  arrivano subito; la copia salvata serve solo offline.
//  Icone e manifest: prima la copia salvata.
// ═══════════════════════════════════════════════════════

const CACHE_NAME = 'tatanka-v40';
const STATIC_ASSETS = [
  '/tatanka/',
  '/tatanka/index.html',
  '/tatanka/manifest.json',
  '/tatanka/icon_192.png',
  '/tatanka/icon_512.png',
  '/tatanka/icon_maskable_192.png',
  '/tatanka/icon_maskable_512.png',
];

// Figure del corpo: si scaricano una volta sola e restano anche con gli aggiornamenti. Se cambiano, alzare il numero
const CORPO_CACHE = 'tatanka-corpo-1';
const CORPO = ['uomo-pancia', 'uomo-uniforme', 'uomo-fianchi', 'uomo-dietro', 'donna-pancia', 'donna-uniforme', 'donna-fianchi', 'donna-dietro'].map(n => '/tatanka/corpo/' + n + '.webp');

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(STATIC_ASSETS.map(u => new Request(u, { cache: 'no-cache' }))))
      .then(() => self.skipWaiting())
  );
  // a parte: se una figura non arriva, l'app si installa lo stesso
  event.waitUntil(
    caches.open(CORPO_CACHE).then(c => Promise.all(CORPO.map(u => c.match(u).then(x => x || c.add(u)).catch(() => {}))))
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => (/^tatanka-v\d+$/.test(k) && k !== CACHE_NAME) || (/^tatanka-corpo-\d+$/.test(k) && k !== CORPO_CACHE)).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Solo i file di questa app: le richieste ad altri siti (es. Open Food Facts) passano dritte
  if (url.origin !== self.location.origin) return;
  // Il video guida non si salva: è pesante e va a pezzi
  if (url.pathname.endsWith('.mp4')) return;

  const isPage = req.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname.endsWith('/');

  if (isPage) {
    // La pagina dell'app è una sola: si salva sempre con lo stesso nome, qualunque cosa ci sia dopo «?»
    const chiave = /^\/tatanka\/(index\.html)?$/.test(url.pathname) ? '/tatanka/index.html' : req;
    // no-cache: chiede sempre al sito se c'è una versione nuova (GitHub tiene le pagine 10 minuti)
    const rete = fetch(req, { cache: 'no-cache' }).then(res => {
      if (res && res.status === 200 && url.pathname.startsWith('/tatanka/')) {
        const copy = res.clone();
        event.waitUntil(caches.open(CACHE_NAME).then(c => c.put(chiave, copy)).catch(() => {}));
      }
      return res;
    });
    event.respondWith(
      caches.match(chiave).then(r => r || caches.match('/tatanka/index.html')).then(copia => {
        if (!copia) return rete;
        // rete debole: dopo 4 secondi si apre la copia che c'è già; quella nuova arriva alla prossima apertura
        return Promise.race([rete, new Promise(ok => setTimeout(() => ok(copia.clone()), 4000))]).catch(() => copia);
      })
    );
    event.waitUntil(rete.catch(() => {}));
    return;
  }

  event.respondWith(
    caches.match(req).then(cached => cached || fetch(req).then(res => {
      if (res && res.status === 200 && res.type === 'basic' && url.pathname.startsWith('/tatanka/')) {
        const copy = res.clone();
        caches.open(CACHE_NAME).then(c => c.put(req, copy));
      }
      return res;
    }))
  );
});
