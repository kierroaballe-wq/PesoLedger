'use strict';

const CACHE_PREFIX = 'pesoledger-offline-';
const CACHE_NAME = ${CACHE_PREFIX}v2;
const SCOPE_URL = self.registration.scope;
const APP_SHELL = new URL('./', SCOPE_URL).href;
const APP_HTML = new URL('pesoledger-portfolio-debit-credit-tracker.html', SCOPE_URL).href;
const CORE_FILES = [
APP_SHELL,
APP_HTML,
new URL('manifest.webmanifest', SCOPE_URL).href,
new URL('icon.svg', SCOPE_URL).href
];

self.addEventListener('install', (event) => {
event.waitUntil(
caches.open(CACHE_NAME)
.then((cache) => cache.addAll(CORE_FILES))
.then(() => self.skipWaiting())
);
});

self.addEventListener('activate', (event) => {
event.waitUntil(
caches.keys()
.then((keys) => Promise.all(
keys
.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
.map((key) => caches.delete(key))
))
.then(() => self.clients.claim())
);
});

self.addEventListener('fetch', (event) => {
const request = event.request;
const requestUrl = new URL(request.url);
if (request.method !== 'GET' || requestUrl.origin !== self.location.origin) return;

if (request.mode === 'navigate') {
event.respondWith(
fetch(request)
.then(async (response) => {
if (response.ok) {
const cache = await caches.open(CACHE_NAME);
await cache.put(APP_SHELL, response.clone());
await cache.put(request, response.clone());
}
return response;
})
.catch(async () => {
const cache = await caches.open(CACHE_NAME);
return (
(await cache.match(request, { ignoreSearch: true })) ||
(await cache.match(APP_SHELL)) ||
(await cache.match(APP_HTML)) ||
new Response('PesoLedger is not cached yet. Connect to the internet once and reopen the app.', {
status: 503,
headers: { 'Content-Type': 'text/plain; charset=utf-8' }
})
);
})
);
return;
}

event.respondWith(
caches.match(request).then(async (savedFile) => {
if (savedFile) return savedFile;
const response = await fetch(request);
if (response.ok) {
const cache = await caches.open(CACHE_NAME);
await cache.put(request, response.clone());
}
return response;
})
);
});
