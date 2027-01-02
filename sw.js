'use strict';

const CACHE_NAME = 'fx-calculator-shell-v16';
const SHELL_FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function (cache) {
        /* 主頁必抓成功，避免離線缺主頁；其餘單檔失敗跳過 */
        return Promise.all(SHELL_FILES.map(function (file) {
          return file === './index.html'
            ? cache.add(file)
            : cache.add(file).catch(function () { /* 跳過失敗的單檔 */ });
        }));
      })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (names) {
        return Promise.all(names
          .filter(function (name) { return name !== CACHE_NAME; })
          .map(function (name) { return caches.delete(name); }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  const url = new URL(event.request.url);

  /* 匯率 API（主來源與備援）：network-first，絕不回傳過期快取；離線時讓頁面自己用 localStorage 快取 */
  if (url.hostname === 'open.er-api.com' || url.hostname === 'cdn.jsdelivr.net') {
    event.respondWith(fetch(event.request));
    return;
  }

  if (event.request.method !== 'GET') return;

  /* index.html 與導航請求：快取優先、背景更新（排除 guide.html，避免誤導回主頁） */
  if (url.origin === self.location.origin
      && !url.pathname.endsWith('/guide.html')
      && (event.request.mode === 'navigate'
          || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html'))) {
    event.respondWith(
      caches.match('./index.html', { ignoreSearch: true }).then(function (cached) {
        const network = fetch(event.request).then(function (response) {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then(function (cache) {
              cache.put('./index.html', copy);
            });
          }
          return response;
        });
        if (cached) {
          network.catch(function () { /* 背景更新失敗不影響本次開啟 */ });
          return cached;
        }
        return network;
      })
    );
    return;
  }

  /* 圖示與 manifest：cache-first，背景更新 */
  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then(function (cached) {
      const network = fetch(event.request).then(function (response) {
        if (response.ok && url.origin === self.location.origin) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(function (cache) {
            cache.put(event.request, copy);
          });
        }
        return response;
      }).catch(function () {
        return cached || Response.error();
      });
      return cached || network;
    })
  );
});
