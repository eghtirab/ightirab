'use strict';

/* اغتراب — service worker: device-side cache for faster repeat visits.
   Media: stale-while-revalidate. JSON / pages / everything else: network-first
   with cache fallback. Any URL carrying a v= parameter (the app's «تحديث»
   cache-bust) is never intercepted — except hero.mp4, whose version suffix
   is fixed, so it is cached under a query-less key instead. Any internal
   error falls back to a plain
   network fetch, so the site behaves exactly as without a service worker. */

var CACHE = 'ightirab-v1';
var MEDIA_RE = /\.(mp4|mp3|jpe?g|png|webp)$/i;

self.addEventListener('install', function (event) {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        return key === CACHE ? null : caches.delete(key);
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

function cachePut(request, response) {
  return caches.open(CACHE).then(function (cache) {
    return cache.put(request, response);
  }).catch(function () {});
}

/* Hero video: exempt from the v= bypass (its ?v= suffix is a fixed version
   tag, not a cache-bust) and cached under a query-less key — matched and
   stored ignoring the query string. Otherwise the same rules as mediaFetch:
   stale-while-revalidate, Range requests are never cached (a 206 is
   partial), and with a cache entry the full cached response is returned. */
function heroFetch(event, request, url) {
  var key = new Request(url.origin + url.pathname);
  var hasRange = request.headers.has('range');
  return caches.open(CACHE).then(function (cache) {
    return cache.match(key, { ignoreSearch: true }).then(function (cached) {
      if (cached) {
        var refresh = fetch(request).then(function (resp) {
          if (resp && resp.status === 200) {
            return cachePut(key, resp.clone());
          }
        }).catch(function () {});
        event.waitUntil(refresh);
        return cached;
      }
      if (hasRange) {
        return fetch(request);
      }
      return fetch(request).then(function (resp) {
        if (resp && resp.status === 200) {
          cachePut(key, resp.clone());
        }
        return resp;
      });
    });
  });
}

/* Media: serve the cached copy immediately when present and refresh it in
   the background; otherwise fetch from the network and cache full 200
   responses. Range requests are never cached (a 206 is partial); with no
   cache entry they pass straight through, with one the full cached response
   is returned. */
function mediaFetch(event, request) {
  var hasRange = request.headers.has('range');
  return caches.open(CACHE).then(function (cache) {
    return cache.match(request).then(function (cached) {
      if (cached) {
        var refresh = fetch(request).then(function (resp) {
          if (resp && resp.status === 200) {
            return cachePut(request, resp.clone());
          }
        }).catch(function () {});
        event.waitUntil(refresh);
        return cached;
      }
      if (hasRange) {
        return fetch(request);
      }
      return fetch(request).then(function (resp) {
        if (resp && resp.status === 200) {
          cachePut(request, resp.clone());
        }
        return resp;
      });
    });
  });
}

/* Network-first: fresh copy whenever the network answers (cached on 200),
   cached copy when the network fails. */
function networkFirst(request) {
  return fetch(request).then(function (resp) {
    if (resp && resp.status === 200) {
      cachePut(request, resp.clone());
    }
    return resp;
  }).catch(function () {
    return caches.match(request).then(function (cached) {
      if (cached) return cached;
      return fetch(request);
    });
  });
}

function handleFetch(event, request, url) {
  if (/\/hero\.mp4$/i.test(url.pathname)) {
    return heroFetch(event, request, url);
  }
  if (MEDIA_RE.test(url.pathname)) {
    return mediaFetch(event, request);
  }
  return networkFirst(request);
}

self.addEventListener('fetch', function (event) {
  var request = event.request;
  var url;
  try {
    if (!request || request.method !== 'GET') return;
    url = new URL(request.url);
    if (url.origin !== self.location.origin) return;
    var isHero = /\/hero\.mp4$/i.test(url.pathname);
    if (!isHero && url.searchParams.has('v')) return; /* «تحديث» bust: network only */
  } catch (e) {
    return;
  }
  event.respondWith(
    Promise.resolve()
      .then(function () { return handleFetch(event, request, url); })
      .catch(function () { return fetch(request); })
  );
});
