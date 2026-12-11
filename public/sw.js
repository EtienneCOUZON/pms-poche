// Service worker de Mon PMS : rend l'appli installable et accélère le chargement.
// Volontairement prudent : les pages et données (privées, propres à chaque atelier) ne sont JAMAIS mises en cache.
// - Fichiers de build, polices et icônes : cache-first (ils ne changent pas, noms hashés).
// - Pages : réseau uniquement ; hors connexion, une page d'information s'affiche.
// - Écritures (saisies) : jamais interceptées, elles échouent hors ligne plutôt que d'être perdues en silence.
const VERSION = "v1";
const STATIC = `pms-static-${VERSION}`;
const OFFLINE = "/hors-ligne.html";

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(STATIC).then((c) => c.add(OFFLINE)).catch(() => {}));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    Promise.all([
      self.clients.claim(),
      caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== STATIC).map((k) => caches.delete(k)))),
    ]),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    e.respondWith(fetch(req).catch(() => caches.match(OFFLINE)));
    return;
  }

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/fonts/") || url.pathname.startsWith("/icons/")) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res && res.status === 200) {
              const copy = res.clone();
              caches.open(STATIC).then((c) => c.put(req, copy)).catch(() => {});
            }
            return res;
          }),
      ),
    );
  }
});
