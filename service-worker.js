const APP_VERSION = "1.2.1";
const APP_BUILD = "26/12/2026";
const CACHE_NAME =
    `soundboard-v"1.2.1"-${APP_BUILD}`;

const FILES_TO_CACHE = [
    "./",
    "./index.html",
    "./manifest.json",
    "./image.png",
    "./logoDL.png",
    "./logo.png.png",
    "./Logoabout.png"
];

// Installation
self.addEventListener("install", event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(FILES_TO_CACHE))
    );

    self.skipWaiting();
});

// Activation : suppression des anciens caches
self.addEventListener("activate", event => {
    event.waitUntil(
        caches.keys().then(cacheNames =>
            Promise.all(
                cacheNames
                    .filter(name => name !== CACHE_NAME)
                    .map(name => caches.delete(name))
            )
        )
    );

    self.clients.claim();
});

// Interception des requêtes
self.addEventListener("fetch", event => {
    event.respondWith(
        caches.match(event.request)
            .then(response => {
                return response || fetch(event.request);
            })
    );
});
