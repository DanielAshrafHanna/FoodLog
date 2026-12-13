const BUILD_ID = "__BUILD_ID__";
const CACHE_NAME = `plate-log-cache-${BUILD_ID}`;
const PHOTO_CACHE = "plate-log-photos-v1";
const PHOTO_CACHE_LIMIT = 300;
// Do not precache index.html — navigations must fetch fresh HTML after Worker VERSION bumps.
// app.js is bundled with its eager ./lib/*.js modules by build.mjs.
const APP_SHELL = [
  `styles.css?v=${BUILD_ID}`,
  `app.js?v=${BUILD_ID}`,
  `lib/service-worker-update.js?v=${BUILD_ID}`,
  "vendor/supabase-2.110.8.js",
  "assets/fonts/schibsted-grotesk-latin-variable.woff2",
  "assets/fonts/atkinson-hyperlegible-next-latin-variable.woff2",
  "assets/fonts/atkinson-hyperlegible-next-latin-variable-italic.woff2",
  "manifest.json",
  "offline.html",
  "assets/foodlog-portrait-logo.png",
  "assets/danys-palate-wordmark-light.webp",
  "assets/danys-palate-wordmark-dark-transparent.webp",
  "assets/ceramic-speckle-light.svg",
  "icons/foodlog-portrait-16.png",
  "icons/foodlog-portrait-32.png",
  "icons/foodlog-portrait.ico",
  "icons/foodlog-portrait-apple.png",
  "icons/foodlog-portrait-192.png",
  "icons/foodlog-portrait-512.png",
  "icons/foodlog-portrait-maskable-192.png",
  "icons/foodlog-portrait-maskable-512.png"
];

self.addEventListener("message", (event) => {
  if (event.data?.type === "FOODLOG_BUILD") {
    event.ports[0]?.postMessage({ buildId: BUILD_ID });
  }
});

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(async (cache) => {
        await cache.addAll(APP_SHELL);
      })
      .then(() => self.skipWaiting())
  );
});

async function purgeCachedDocuments() {
  const cacheNames = await caches.keys();
  await Promise.all(
    cacheNames.map(async (cacheName) => {
      const cache = await caches.open(cacheName);
      const requests = await cache.keys();
      await Promise.all(
        requests
          .filter((request) => request.mode === "navigate" || request.url.includes("/index.html"))
          .map((request) => cache.delete(request))
      );
    })
  );
}

self.addEventListener("activate", (event) => {
  event.waitUntil(
    purgeCachedDocuments()
      .then(() => caches.keys())
      .then((cacheNames) => Promise.all(
        cacheNames
          .filter((cacheName) => cacheName !== CACHE_NAME && cacheName !== PHOTO_CACHE)
          .map((cacheName) => caches.delete(cacheName))
      ))
      .then(() => self.clients.claim())
  );
});

async function networkFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  const isDocument = request.mode === "navigate";

  try {
    const response = await fetch(request);
    if (response?.ok && !isDocument) {
      await cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    if (isDocument) {
      const offline = await cache.match("offline.html");
      if (offline) return offline;
      throw error;
    }

    const cached = await caches.match(request);
    if (cached) return cached;

    throw error;
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  const refreshed = fetch(request)
    .then(async (response) => {
      if (response?.ok) {
        await cache.put(request, response.clone());
      }
      return response;
    })
    .catch(() => cached);

  return cached || refreshed;
}

async function cacheFirstPhotos(request) {
  const cache = await caches.open(PHOTO_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response?.ok) {
    await cache.put(request, response.clone());
    const keys = await cache.keys();
    const overflow = keys.length - PHOTO_CACHE_LIMIT;
    if (overflow > 0) {
      await Promise.all(keys.slice(0, overflow).map((key) => cache.delete(key)));
    }
  }
  return response;
}

async function cacheFirstShell(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response?.ok) {
    await cache.put(request, response.clone());
  }
  return response;
}

function isImmutableShellAsset(url) {
  if (url.origin !== self.location.origin) return false;
  if (url.pathname.endsWith("/config.js")) return false;
  if (url.searchParams.get("v") === BUILD_ID) return true;
  if (/\/vendor\/supabase-[\d.]+\.js$/.test(url.pathname)) return true;
  return false;
}

function isPublicPlatePhoto(url, request) {
  return request.method === "GET"
    && url.hostname.endsWith("supabase.co")
    && url.pathname.includes("/storage/v1/object/public/plate-photos/");
}

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  if (!["http:", "https:"].includes(url.protocol)) return;
  if (url.hostname.endsWith("supabase.co") && !isPublicPlatePhoto(url, event.request)) return;
  // Never intercept or cache cross-origin identity scripts (e.g. Google Identity Services).
  if (url.origin !== self.location.origin && !isPublicPlatePhoto(url, event.request)) return;

  // OAuth return must hit the network (query or hash) so PKCE exchange can read localStorage.
  const hash = url.hash.replace(/^#/, "");
  const isAuthCallback =
    url.searchParams.has("code") ||
    url.searchParams.has("error") ||
    url.searchParams.has("error_description") ||
    hash.includes("code=") ||
    hash.includes("error=") ||
    hash.includes("access_token");

  if (event.request.mode === "navigate" && isAuthCallback) {
    return;
  }

  if (isPublicPlatePhoto(url, event.request)) {
    event.respondWith(cacheFirstPhotos(event.request));
    return;
  }

  if (
    event.request.mode !== "navigate" &&
    ["script", "style"].includes(event.request.destination) &&
    isImmutableShellAsset(url)
  ) {
    event.respondWith(cacheFirstShell(event.request));
    return;
  }

  if (
    event.request.mode === "navigate" ||
    ["script", "style", "manifest"].includes(event.request.destination) ||
    url.pathname.endsWith("/config.js")
  ) {
    event.respondWith(networkFirst(event.request));
    return;
  }

  if (["image", "font"].includes(event.request.destination)) {
    event.respondWith(staleWhileRevalidate(event.request));
  }
});
