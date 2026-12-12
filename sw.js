'use strict';

/* اغتراب — service worker: device-side cache for faster repeat visits.
   Media: stale-while-revalidate. Books (books/*.pdf): range chunks the
   reader actually fetched are stored, so re-opening a book serves its
   already-read pages instantly — nothing is ever downloaded in the
   background or before the reader taps the book. JSON / pages / everything
   else: network-first with cache fallback. Any URL carrying a v= parameter (the app's «تحديث»
   cache-bust) is never intercepted — except hero.mp4, whose version suffix
   is fixed, so it is cached under a query-less key instead. Any internal
   error falls back to a plain
   network fetch, so the site behaves exactly as without a service worker. */

var CACHE = 'ightirab-v3';
var BOOK_CACHE = 'ightirab-books-v1';
var MEDIA_RE = /\.(mp4|mp3|jpe?g|png|webp|js)$/i; /* js = lazy engines (sky.js, story-video.js): fetched only on tap, then cached on-device */

self.addEventListener('install', function (event) {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        return (key === CACHE || key === BOOK_CACHE) ? null : caches.delete(key);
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
  /* Revalidate with the server: GitHub Pages sends max-age=600, and a plain
     fetch(request) would happily return the HTTP-cached (stale) index.html
     for up to 10 minutes after a publish — devices kept running old code
     despite this being 'network-first'. */
  var fresh;
  try { fresh = fetch(request, { cache: 'no-cache' }); }
  catch (e) { fresh = fetch(request); }
  return fresh.then(function (resp) {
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

/* Books: PDF range chunks, stored only after the reader opens the book.
   A range request is answered from the chunk cache when that exact chunk
   was fetched before; otherwise it passes to the network and the 206 chunk
   is stored (as a synthetic 200 entry — Cache Storage rejects 206s) for
   instant re-opens. A full-file request is never cloned into the cache:
   PDF.js probes with a full GET and then aborts it to switch to ranges, and
   cloning that probe would force a whole-book background download. It is
   served from cache only if a full copy is somehow already stored, and
   otherwise passes straight through so the browser/system viewer streams
   with its own range requests. NOTE: if a book file is ever replaced under
   the SAME filename, bump BOOK_CACHE so stale chunks are dropped (admin
   uploads always mint a fresh filename, so this is only for manual swaps). */
function trimBookCache(cache) {
  return cache.keys().then(function (keys) {
    var excess = keys.length - 800; /* ~800 x 128KB chunks ≈ 100MB ceiling */
    if (excess <= 0) return null;
    return Promise.all(keys.slice(0, excess).map(function (k) { return cache.delete(k); }));
  }).catch(function () {});
}

function bookFetch(event, request, url) {
  var range = request.headers.get('range');
  return caches.open(BOOK_CACHE).then(function (cache) {
    if (range) {
      var key = new Request(url.origin + url.pathname + '?__chunk=' + encodeURIComponent(range));
      return cache.match(key).then(function (cached) {
        if (cached) {
          return cached.arrayBuffer().then(function (buf) {
            var headers = new Headers();
            headers.set('Content-Type', 'application/pdf');
            headers.set('Accept-Ranges', 'bytes');
            headers.set('Content-Length', String(buf.byteLength));
            var cr = cached.headers.get('X-Content-Range');
            if (cr) headers.set('Content-Range', cr);
            return new Response(buf, { status: 206, statusText: 'Partial Content', headers: headers });
          });
        }
        return fetch(request).then(function (resp) {
          if (resp && resp.status === 206) {
            var cr2 = resp.headers.get('Content-Range');
            var store = resp.clone().arrayBuffer().then(function (buf) {
              var h = new Headers();
              h.set('Content-Type', 'application/pdf');
              if (cr2) h.set('X-Content-Range', cr2);
              return cache.put(key, new Response(buf, { status: 200, headers: h }));
            }).then(function () { return trimBookCache(cache); }).catch(function () {});
            event.waitUntil(store);
          }
          return resp;
        });
      });
    }
    var fullKey = new Request(url.origin + url.pathname);
    return cache.match(fullKey).then(function (cached) {
      return cached || fetch(request);
    });
  });
}

function handleFetch(event, request, url) {
  if (/\/books\/[^/]+\.pdf$/i.test(url.pathname)) {
    return bookFetch(event, request, url);
  }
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
