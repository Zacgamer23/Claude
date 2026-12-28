/// <reference lib="webworker" />
export {}; // Makes this file a module, so `self` below is its own declaration.
declare const self: ServiceWorkerGlobalScope;
// Both are filled in by the precache plugin in vite.config.ts.
declare const __PRECACHE_FILES__: string[];
declare const __PRECACHE_VERSION__: string;

const scope = new URL(self.registration.scope);
// Every project on username.github.io shares one origin and so one cache storage.
// Including the path means this worker only ever touches its own caches.
const PREFIX = `gym-log:${scope.pathname}:`;
const CACHE = PREFIX + __PRECACHE_VERSION__;
const INDEX = new URL('index.html', scope).href;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      // All or nothing: a partial download never becomes the installed version.
      cache.addAll(__PRECACHE_FILES__.map((file) => new Request(new URL(file, scope), { cache: 'reload' }))),
    ),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'activate') void self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;

  const target = url.pathname === scope.pathname ? INDEX : url.origin + url.pathname;
  event.respondWith(
    caches
      .open(CACHE)
      .then((cache) => cache.match(target, { ignoreVary: true }))
      .then((cached) => cached ?? fetch(request)),
  );
});
