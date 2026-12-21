/* Walk Away Baccarat — service worker.
   Only the playable table is cached. The rest of the site stays on the network. */
var CACHE = "wab-play-v47";
var ASSETS = [
  "/play/",
  "/play/index.html",
  "/es/play/",
  "/es/play/index.html",
  "/play/manifest.webmanifest",
  "/css/play.css",
  "/js/config.js",
  "/js/play/lines.js",
  "/js/play/engine.js",
  "/js/play/progress.js",
  "/js/play/audio.js",
  "/js/play/app.js",
  "/audio/narration/SCRIPT.md",
  "/audio/narration/lines.csv",
  "/assets/favicon.svg",
  "/play/icons/icon-192.png",
  "/play/icons/icon-512.png"
];

self.addEventListener("install", function (event) {
  event.waitUntil(caches.open(CACHE).then(function (cache) {
    return cache.addAll(ASSETS).catch(function () { return cache.addAll(["/play/", "/es/play/", "/css/play.css", "/js/play/app.js"]); });
  }));
  self.skipWaiting();
});

self.addEventListener("activate", function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function isSpanishPlay(pathname) {
  return pathname === "/es/play" || pathname.indexOf("/es/play/") === 0;
}

function isPlay(url) {
  return url.origin === self.location.origin && (
    url.pathname === "/play" ||
    url.pathname.indexOf("/play/") === 0 ||
    isSpanishPlay(url.pathname) ||
    url.pathname.indexOf("/js/play/") === 0 ||
    url.pathname === "/css/play.css" ||
    url.pathname === "/js/config.js" ||
    url.pathname.indexOf("/audio/narration/") === 0
  );
}

function playShell(pathname) {
  return isSpanishPlay(pathname) ? "/es/play/" : "/play/";
}

self.addEventListener("fetch", function (event) {
  var url = new URL(event.request.url);
  if (event.request.method !== "GET" || !isPlay(url)) return;
  if (event.request.mode === "navigate") {
    event.respondWith(fetch(event.request).catch(function () { return caches.match(playShell(url.pathname)); }));
    return;
  }
  event.respondWith(fetch(event.request).then(function (res) {
    var copy = res.clone();
    caches.open(CACHE).then(function (cache) { cache.put(event.request, copy); });
    return res;
  }).catch(function () {
    return caches.match(event.request);
  }));
});
