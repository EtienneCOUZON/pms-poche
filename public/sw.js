// Service worker de Mon PMS : appli installable et utilisable hors ligne (comme l'appli terrain Susi).
// - Fichiers de build, polices, icônes : cache-first (noms hashés, ils ne changent pas).
// - Pages : réseau d'abord ; sans réseau, dernière version ouverte sur ce téléphone, sinon une page d'information.
//   Les pages restent sur l'appareil de l'utilisateur et sont effacées à la déconnexion.
// - Écritures : jamais interceptées ici. Les relevés notés hors ligne sont gardés par l'appli (components/OfflineSync)
//   et envoyés au retour du réseau, sans doublon.
const VERSION = "v2";
const STATIC = `pms-static-${VERSION}`;
const PAGES = "pms-pages-v2";
const KEEP = [STATIC, PAGES];
const OFFLINE = "/hors-ligne.html";

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(STATIC).then((c) => c.addAll([OFFLINE, "/logo.png", "/icons/icon-192.png"])).catch(() => {}));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    Promise.all([
      self.clients.claim(),
      caches.keys().then((keys) => Promise.all(keys.filter((k) => !KEEP.includes(k)).map((k) => caches.delete(k)))),
    ]),
  );
});

// Une page est rangée sous son chemin, sans les paramètres (messages « Enregistré », filtres…)
const pageKey = (url) => url.origin + url.pathname;

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === "basic" && !res.redirected) {
            const copy = res.clone();
            caches.open(PAGES).then((c) => c.put(pageKey(url), copy)).catch(() => {});
          }
          return res;
        })
        .catch(() =>
          caches
            .open(PAGES)
            .then((c) => c.match(pageKey(url)))
            .then((hit) => hit || caches.match(OFFLINE)),
        ),
    );
    return;
  }

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/fonts/") || url.pathname.startsWith("/icons/") || url.pathname === "/logo.png") {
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
