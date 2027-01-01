'use strict';

const SCOPE = self.registration.scope;
const APP_SHELL = new URL('./', SCOPE).href;
const APP_URL = new URL(APP_SHELL);
const INDEX_URL = new URL('index.html', SCOPE);
const LEGACY_URL = new URL('pesoledger-portfolio-debit-credit-tracker.html', SCOPE);
const CACHE_PREFIX = 'pesoledger-offline-' + encodeURIComponent(SCOPE) + '-';
const CACHE_NAME = CACHE_PREFIX + 'v4';
const ASSETS = [new URL('manifest.webmanifest', SCOPE).href, new URL('icon.svg', SCOPE).href];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.add(new Request(APP_SHELL, { cache: 'reload' }));
    await Promise.all(ASSETS.map((url) => cache.add(new Request(url, { cache: 'reload' })).catch(() => null)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== APP_URL.origin) return;

  const appPath = url.pathname === APP_URL.pathname || url.pathname === INDEX_URL.pathname || url.pathname === LEGACY_URL.pathname;
  if (request.mode === 'navigate' && appPath) {
    const cachePromise = caches.open(CACHE_NAME);
    const refresh = cachePromise.then(async (cache) => {
      const response = await fetch(APP_SHELL, { cache: 'no-cache' });
      const finalUrl = new URL(response.url || APP_SHELL);
      if (!response.ok || finalUrl.origin !== APP_URL.origin || finalUrl.pathname !== APP_URL.pathname) {
        throw new Error('App page unavailable');
      }
      await cache.put(APP_SHELL, response.clone());
      return response;
    });
    event.waitUntil(refresh.then(() => undefined, () => undefined));
    event.respondWith(cachePromise.then(async (cache) => (await cache.match(APP_SHELL)) || await refresh)
      .catch(() => new Response('Open PesoLedger once while online to save its offline copy.', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      })));
    return;
  }

  const assetUrl = url.origin + url.pathname;
  if (ASSETS.includes(assetUrl)) {
    event.respondWith(caches.open(CACHE_NAME).then(async (cache) => {
      const saved = await cache.match(assetUrl);
      if (saved) return saved;
      const response = await fetch(request);
      if (response.ok) await cache.put(assetUrl, response.clone());
      return response;
    }));
  }
});
