/* The Political Dream service worker.
   Site code stays network first and bypasses the browser HTTP
   cache, so a same-URL copy the browser kept cannot pair a new
   app script with an older core script. The fallback for a failed
   request matches the exact versioned URL only, for the same
   reason, and storing a new version drops older versions of the
   same file so the site cache cannot grow without bound.
   Portrait and icon images use a separate cache: a fresh cached image
   is served without another request to TomodachiShare, and an older
   cached image is shown straight away while it is refreshed. */
var SITE_CACHE = 'political-dream-site-v5';
var IMAGE_CACHE = 'political-dream-images-v1';
var IMAGE_META_CACHE = 'political-dream-image-meta-v1';
var IMAGE_CACHE_LIMIT = 200;
var IMAGE_FRESH_MS = 30 * 24 * 60 * 60 * 1000;

self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  var keep = [SITE_CACHE, IMAGE_CACHE, IMAGE_META_CACHE];
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        return keep.indexOf(key) === -1 ? caches.delete(key) : null;
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

function isTomodachiShareImage(url) {
  return url.protocol === 'https:' &&
    url.hostname === 'api.tomodachishare.com' &&
    /^\/mii\/[0-9]+\/image\/?$/.test(url.pathname) &&
    url.search === '?type=mii';
}

function isGeneratedPortrait(url) {
  return url.protocol === 'https:' &&
    url.hostname === 'api.dicebear.com' &&
    /^\/[0-9]+(?:\.[0-9]+)?\.x\/micah\/svg$/.test(url.pathname);
}

function isSameOriginIcon(url) {
  if (url.origin !== self.location.origin) return false;
  var scopePath = '/';
  try {
    scopePath = new URL(self.registration.scope).pathname;
  } catch (e) { /* Keep the root scope fallback. */ }
  var path = url.pathname;
  if (path.indexOf(scopePath) !== 0) return false;
  var localPath = path.slice(scopePath.length);
  return localPath === 'logo.png' || /^icons\/[^/]+\.(?:png|svg|webp|jpg|jpeg|ico)$/i.test(localPath);
}

function isCacheableImage(request, url) {
  return isTomodachiShareImage(url) || isGeneratedPortrait(url) || isSameOriginIcon(url);
}

function isSiteAsset(url) {
  if (url.origin !== self.location.origin) return false;
  if (/(?:^|\/)sw\.js$/i.test(url.pathname)) return false;
  return /\.(?:css|js|webmanifest|woff|woff2)$/i.test(url.pathname);
}

function trimImageCache() {
  return caches.open(IMAGE_CACHE).then(function (cache) {
    return cache.keys().then(function (keys) {
      if (keys.length <= IMAGE_CACHE_LIMIT) return null;
      var excess = keys.slice(0, keys.length - IMAGE_CACHE_LIMIT);
      return caches.open(IMAGE_META_CACHE).then(function (metaCache) {
        return Promise.all(excess.map(function (request) {
          return Promise.all([cache.delete(request), metaCache.delete(request)]);
        }));
      });
    });
  });
}

function storeImage(request, response) {
  /* Cross-origin portrait images are opaque responses: status is 0
     and headers cannot be read, but Cache Storage can still store
     and serve them. A failed opaque response cannot be told apart
     from a good one here, so the age limit below bounds staleness. */
  if (!response || !(response.ok || response.type === 'opaque')) return Promise.resolve();
  var copy = response.clone();
  return Promise.all([caches.open(IMAGE_CACHE), caches.open(IMAGE_META_CACHE)]).then(function (opened) {
    var cache = opened[0];
    var metaCache = opened[1];
    /* Delete first so a refreshed image moves to the newest end of
       the entry list used by the size cap. */
    return Promise.all([cache.delete(request), metaCache.delete(request)]).then(function () {
      return cache.put(request, copy);
    }).then(function () {
      return metaCache.put(request, new Response(JSON.stringify({ cachedAt: Date.now() }), {
        headers: { 'Content-Type': 'application/json' }
      }));
    }).then(trimImageCache);
  }).catch(function () { /* Caching is best effort. */ });
}

function fetchAndStoreImage(event) {
  return fetch(event.request).then(function (response) {
    event.waitUntil(storeImage(event.request, response));
    return response;
  });
}

function imageIsFresh(request) {
  return caches.open(IMAGE_META_CACHE).then(function (cache) {
    return cache.match(request);
  }).then(function (meta) {
    if (!meta) return false;
    return meta.json().then(function (data) {
      var age = Date.now() - Number(data && data.cachedAt);
      return age >= 0 && age < IMAGE_FRESH_MS;
    }).catch(function () { return false; });
  }).catch(function () { return false; });
}

function handleImage(event) {
  return caches.open(IMAGE_CACHE).then(function (cache) {
    return cache.match(event.request);
  }).then(function (cached) {
    if (!cached) return fetchAndStoreImage(event);
    return imageIsFresh(event.request).then(function (fresh) {
      if (!fresh) {
        event.waitUntil(fetchAndStoreImage(event).catch(function () { /* Keep the cached image. */ }));
      }
      return cached;
    });
  }).catch(function () {
    return fetch(event.request);
  });
}

function cachedSiteAsset(request) {
  return caches.open(SITE_CACHE).then(function (cache) {
    return cache.match(request);
  });
}

function storeSiteAsset(request, response) {
  var copy = response.clone();
  var url = new URL(request.url);
  return caches.open(SITE_CACHE).then(function (cache) {
    return cache.put(request, copy).then(function () {
      return cache.keys();
    }).then(function (keys) {
      return Promise.all(keys.map(function (key) {
        var keyUrl = new URL(key.url);
        var superseded = keyUrl.origin === url.origin &&
          keyUrl.pathname === url.pathname && key.url !== request.url;
        return superseded ? cache.delete(key) : null;
      }));
    });
  }).catch(function () { /* Caching is best effort. */ });
}

function handleSiteAsset(event) {
  return fetch(event.request, { cache: 'no-store' }).then(function (response) {
    if (response && response.ok) {
      event.waitUntil(storeSiteAsset(event.request, response));
      return response;
    }
    /* A failed response, such as a half-finished deploy, falls back
       to the exact version already cached, never another version. */
    return cachedSiteAsset(event.request).then(function (cached) {
      return cached || response;
    });
  }).catch(function () {
    return cachedSiteAsset(event.request).then(function (cached) {
      if (cached) return cached;
      throw new Error('Offline and no cached site asset is available.');
    });
  });
}

self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET') return;
  var url;
  try {
    url = new URL(event.request.url);
  } catch (e) {
    return;
  }
  if (isCacheableImage(event.request, url)) {
    event.respondWith(handleImage(event));
  } else if (isSiteAsset(url)) {
    event.respondWith(handleSiteAsset(event));
  }
  /* Everything else, including HTML, JSON, save data and other
     cross-origin requests, goes straight to the browser and is
     never put in Cache Storage by this worker. */
});
