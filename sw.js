'use strict';

/* اغتراب — service worker: device-side cache for faster repeat visits.
   Media: stale-while-revalidate. Books (books/*.pdf): range chunks the
   reader actually fetched are stored, so re-opening a book serves its
   already-read pages instantly — nothing is ever downloaded in the
   background or before the reader taps the book. JSON / pages / everything
   else: stale-while-revalidate — the device-cached copy renders instantly
   on open (even offline or on a slow network) and a background no-cache
   fetch refreshes the cache for the next open. Any URL carrying a v= parameter (the app's «تحديث»
   cache-bust) is never intercepted — except hero.mp4, whose version suffix
   is fixed, so it is cached under a query-less key instead. Any internal
   error falls back to a plain
   network fetch, so the site behaves exactly as without a service worker. */

var CACHE = 'ightirab-v29';
var BOOK_CACHE = 'ightirab-books-v1';
var MEDIA_RE = /\.(mp4|mp3|jpe?g|png|webp|js)$/i; /* js = lazy engines (sky.js, story-video.js): fetched only on tap, then cached on-device */

self.addEventListener('install', function (event) {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return Promise.all(['./', 'manifest.webmanifest', 'logo.jpg'].map(function (u) {
        if (u !== './') {
          return caches.match(u).then(function (hit) {
            if (hit) return cache.put(u, hit);
            return fetch(new Request(u, { cache: 'reload' })).then(function (resp) {
              if (resp && resp.status === 200) return cache.put(u, resp);
            });
          }).catch(function () {});
        }
        return fetch(new Request(u, { cache: 'reload' })).then(function (resp) {
          if (resp && resp.status === 200) return cache.put(u, resp);
        }).catch(function () {});
      }));
    }).catch(function () {})
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
  event.waitUntil(
    caches.keys().then(function (keys) {
      /* Migrate entries from older app caches into the new one so a version
         bump never forces heavy media (hero, sky engine) to re-download. */
      var old = keys.filter(function (key) {
        return key !== CACHE && key !== BOOK_CACHE && key.indexOf('ightirab-v') === 0;
      });
      return caches.open(CACHE).then(function (cache) {
        return Promise.all(old.map(function (key) {
          return caches.open(key).then(function (oldCache) {
            return oldCache.keys().then(function (reqs) {
              return Promise.all(reqs.map(function (req) {
                var reqPath = '';
                try { reqPath = new URL(req.url).pathname; } catch (e) {}
                if (/\/(index\.html)?$/.test(reqPath)) return null;
                return cache.match(req).then(function (hit) {
                  if (hit) return null;
                  return oldCache.match(req).then(function (resp) {
                    return resp ? cache.put(req, resp) : null;
                  });
                }).catch(function () {});
              }));
            });
          }).catch(function () {});
        }));
      }).then(function () {
        return Promise.all(keys.map(function (key) {
          return (key === CACHE || key === BOOK_CACHE) ? null : caches.delete(key);
        }));
      });
    })
  );
});

/* The admin panel posts this after a successful publish so the owner's own
   device never serves the pre-publish copy of the file it just wrote. */
self.addEventListener('message', function (event) {
  var data = event.data || {};
  if (data.type !== 'ightirab-purge' || !data.path) return;
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.keys().then(function (reqs) {
        return Promise.all(reqs.map(function (req) {
          var p;
          try { p = new URL(req.url).pathname; } catch (e) { return null; }
          return (p === data.path || p.slice(-data.path.length - 1) === '/' + data.path)
            ? cache.delete(req) : null;
        }));
      });
    }).catch(function () {})
  );
});

function cacheAgeMs(resp) {
  try {
    var d = resp.headers.get('date');
    if (!d) return Infinity;
    var age = Date.now() - Date.parse(d);
    return age >= 0 ? age : 0;
  } catch (e) { return Infinity; }
}
var MEDIA_TTL = 24 * 3600 * 1000;      /* images/js: refresh at most daily */
var HERO_TTL = 7 * 24 * 3600 * 1000;   /* hero video: weekly at most */
var JSON_REVALIDATE_AFTER = 60 * 1000; /* pages/JSON: skip bg refresh if <1min old */

/* Conditional revalidation using the cached copy's own ETag/Last-Modified,
   so a refresh is a tiny 304 even if the browser HTTP cache was evicted
   (previously a full re-download of e.g. qalam.html / sky6.js). On 304 the
   cached entry's Date is refreshed so TTLs restart. */
function revalidate(request, cached) {
  var headers = {};
  try {
    var et = cached.headers.get('etag');
    var lm = cached.headers.get('last-modified');
    if (et) headers['If-None-Match'] = et;
    else if (lm) headers['If-Modified-Since'] = lm;
  } catch (e) {}
  return fetch(request.url, { cache: 'no-cache', headers: headers });
}
function touchCache(key, cached) {
  try {
    var headers = new Headers(cached.headers);
    headers.set('date', new Date().toUTCString());
    return caches.open(CACHE).then(function (cache) {
      return cache.put(key, new Response(cached.clone().body, {
        status: cached.status, statusText: cached.statusText, headers: headers
      }));
    }).catch(function () {});
  } catch (e) { return Promise.resolve(); }
}
/* Mark cache-served page/JSON responses so the page can skip re-reading and
   re-parsing a body it already has; a changed file still arrives via the
   background refresh + ightirab-updated message. */
function markCached(resp) {
  try {
    var headers = new Headers(resp.headers);
    headers.set('x-ightirab-cached', '1');
    return new Response(resp.clone().body, {
      status: resp.status, statusText: resp.statusText, headers: headers
    });
  } catch (e) { return resp; }
}
var sliceMemo = {};
function sliceResponse(cached, range) {
  var memoKey = (cached.headers.get('etag') || '') + ':' + (cached.headers.get('content-length') || '');
  if (!sliceMemo[memoKey]) sliceMemo[memoKey] = cached.clone().arrayBuffer();
  return sliceMemo[memoKey].then(function (buf) {
    var total = buf.byteLength, a = 0, b = total - 1;
    var m = /bytes=(\d*)-(\d*)/.exec(range || '');
    if (m) {
      if (m[1] === '' && m[2] !== '') { a = Math.max(0, total - parseInt(m[2], 10)); }
      else { a = parseInt(m[1] || '0', 10); if (m[2] !== '') b = Math.min(b, parseInt(m[2], 10)); }
    }
    if (a > b || a >= total) {
      return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + total } });
    }
    var headers = new Headers();
    headers.set('Content-Type', cached.headers.get('content-type') || 'application/octet-stream');
    headers.set('Accept-Ranges', 'bytes');
    headers.set('Content-Length', String(b - a + 1));
    headers.set('Content-Range', 'bytes ' + a + '-' + b + '/' + total);
    return new Response(buf.slice(a, b + 1), { status: 206, statusText: 'Partial Content', headers: headers });
  });
}
var CHUNK_LIMIT = 260;
function trimChunks(cache) {
  return cache.keys().then(function (keys) {
    var chunks = keys.filter(function (k) { return k.url.indexOf('__chunk=') > -1; });
    var excess = chunks.length - CHUNK_LIMIT;
    if (excess <= 0) return null;
    return Promise.all(chunks.slice(0, excess).map(function (k) { return cache.delete(k); }));
  }).catch(function () {});
}
/* Range playback (hero/explore video, nasheeds, feeling/sky audio): the
   chunks the player actually fetched are stored, so repeat plays serve
   from device instead of re-streaming megabytes. Nothing is fetched
   before the reader's own playback requests it. */
function rangeFetch(event, request, url, fullKey) {
  var range = request.headers.get('range');
  return caches.open(CACHE).then(function (cache) {
    /* exact match only: ignoreSearch would also match a stored __chunk entry */
    return cache.match(fullKey).then(function (full) {
      if (full) return sliceResponse(full, range);
      var chunkKey = new Request(url.origin + url.pathname + '?__chunk=' + encodeURIComponent(range));
      return cache.match(chunkKey).then(function (chunk) {
        if (chunk) {
          return chunk.arrayBuffer().then(function (buf) {
            var headers = new Headers();
            headers.set('Content-Type', chunk.headers.get('content-type') || 'application/octet-stream');
            headers.set('Accept-Ranges', 'bytes');
            headers.set('Content-Length', String(buf.byteLength));
            var cr = chunk.headers.get('X-Content-Range');
            if (cr) headers.set('Content-Range', cr);
            return new Response(buf, { status: 206, statusText: 'Partial Content', headers: headers });
          });
        }
        return fetch(request).then(function (resp) {
          if (resp && resp.status === 206) {
            var cr2 = resp.headers.get('Content-Range');
            var ct = resp.headers.get('content-type');
            var store = resp.clone().arrayBuffer().then(function (buf) {
              var h = new Headers();
              if (ct) h.set('Content-Type', ct);
              if (cr2) h.set('X-Content-Range', cr2);
              return cache.put(chunkKey, new Response(buf, { status: 200, headers: h }));
            }).then(function () { return trimChunks(cache); }).catch(function () {});
            event.waitUntil(store);
          } else if (resp && resp.status === 200) {
            event.waitUntil(cachePut(fullKey, resp.clone()));
          }
          return resp;
        });
      });
    });
  });
}

function navKey(url) {
  var p = url.pathname.replace(/index\.html$/, '');
  return new Request(url.origin + p);
}
function bodySig(text) {
  var h = 5381;
  for (var i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return text.length + ':' + (h >>> 0);
}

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
    return cache.match(key).then(function (cached) {
      if (cached) {
        if (cacheAgeMs(cached) > HERO_TTL) {
          var refresh = revalidate(key, cached).then(function (resp) {
            if (resp && resp.status === 200) return cachePut(key, resp.clone());
            if (resp && resp.status === 304) return touchCache(key, cached);
          }).catch(function () {});
          event.waitUntil(refresh);
        }
        /* Serve the full cached file as-is (200) even for Range requests:
           slicing read the whole 3.1MB into memory and copied it on every
           open/loop, which chopped playback. A 200 answer to a Range
           request is valid; the player keeps the whole resource and the
           8s loop seek stays local. */
        return cached;
      }
      /* No full copy yet: fetch the whole file once (hero preloads fully
         anyway), store it under the plain key, and hand the player the
         full response — no chunk copies. */
      return fetch(key).then(function (resp) {
        if (resp && resp.status === 200) {
          event.waitUntil(cachePut(key, resp.clone()));
        }
        return resp;
      }).catch(function () { return fetch(request); });
    });
  });
}

/* Media: serve the cached copy immediately when present and refresh it in
   the background; otherwise fetch from the network and cache full 200
   responses. Range requests are never cached (a 206 is partial); with no
   cache entry they pass straight through, with one the full cached response
   is returned. */
function mediaFetch(event, request, url) {
  var hasRange = request.headers.has('range');
  return caches.open(CACHE).then(function (cache) {
    return cache.match(request).then(function (cached) {
      if (cached) {
        if (cacheAgeMs(cached) > MEDIA_TTL) {
          var refresh = revalidate(request, cached).then(function (resp) {
            if (resp && resp.status === 200) return cachePut(request, resp.clone());
            if (resp && resp.status === 304) return touchCache(request, cached);
          }).catch(function () {});
          event.waitUntil(refresh);
        }
        return hasRange ? sliceResponse(cached, request.headers.get('range')) : cached;
      }
      if (hasRange) {
        return rangeFetch(event, request, url, new Request(url.origin + url.pathname));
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

/* Stale-while-revalidate for pages and JSON: a cached copy is served
   immediately (instant open, works offline) while a background no-cache
   fetch refreshes the cache, so a publish lands on the next open — or at
   once via the «تحديث» button, whose v= URL bypasses this worker entirely.
   With no cache entry (first visit) the network answer is served and
   cached, exactly as before. Navigations are keyed query-less so '/'
   and '/index.html' share one entry. */
function staleWhileRevalidate(event, request, url) {
  var isNav = request.mode === 'navigate';
  var key = isNav ? navKey(url) : request;
  return caches.open(CACHE).then(function (cache) {
    return cache.match(key, { ignoreSearch: isNav }).then(function (cached) {
      if (cached && cacheAgeMs(cached) < JSON_REVALIDATE_AFTER) return markCached(cached);
      var oldTag = cached ? (cached.headers.get('etag') || cached.headers.get('last-modified') || '') : '';
      var refresh = (cached ? revalidate(request, cached) : fetch(request, { cache: 'no-cache' })).then(function (resp) {
        if (resp && resp.status === 304 && cached) {
          return touchCache(key, cached).then(function () { return cached; });
        }
        if (resp && resp.status === 200) {
          var newTag = resp.headers.get('etag') || resp.headers.get('last-modified') || '';
          var maybeChanged = cached && newTag && oldTag && newTag !== oldTag &&
            (/\.json$/i.test(url.pathname) || isNav);
          if (!maybeChanged) {
            return cache.put(key, resp.clone()).then(function () { return resp; });
          }
          /* ETag/Last-Modified can differ for identical bytes (the '/'
             and '/index.html' variants, CDN edges): compare the actual
             body before announcing an update, so the page is not told
             "new update" on every entry. */
          return Promise.all([cached.clone().text(), resp.clone().text()]).then(function (bodies) {
            var oldSig = bodySig(bodies[0]), newSig = bodySig(bodies[1]);
            return cache.put(key, resp.clone()).then(function () {
              if (oldSig === newSig) return resp;
              return self.clients.matchAll({ type: 'window' }).then(function (cs) {
                cs.forEach(function (c) {
                  c.postMessage({ type: 'ightirab-updated', sig: newSig,
                    path: isNav ? 'index.html' : url.pathname.split('/').pop() });
                });
              }).then(function () { return resp; });
            });
          }).catch(function () { return resp; });
        }
        return resp;
      });
      if (cached) {
        event.waitUntil(refresh.catch(function () {}));
        return markCached(cached);
      }
      return refresh.catch(function () { return fetch(request); });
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
    return mediaFetch(event, request, url);
  }
  return staleWhileRevalidate(event, request, url);
}

self.addEventListener('fetch', function (event) {
  var request = event.request;
  var url;
  try {
    if (!request || request.method !== 'GET') return;
    url = new URL(request.url);
    if (url.origin !== self.location.origin) return;
    var isHero = /\/hero\.mp4$/i.test(url.pathname);
    if (!isHero && url.searchParams.has('v')) {
      if (request.mode === 'navigate') {
        event.respondWith(fetch(request, { cache: 'no-cache' }).then(function (resp) {
          if (resp && resp.status === 200) {
            var copy = resp.clone();
            event.waitUntil(caches.open(CACHE).then(function (cache) {
              return cache.put(navKey(url), copy);
            }).catch(function () {}));
          }
          return resp;
        }).catch(function () { return fetch(request); }));
      }
      return; /* «تحديث» bust: network only */
    }
  } catch (e) {
    return;
  }
  event.respondWith(
    Promise.resolve()
      .then(function () { return handleFetch(event, request, url); })
      .catch(function () { return fetch(request); })
  );
});
