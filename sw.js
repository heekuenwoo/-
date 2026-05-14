/**
 * Service Worker - PWA 오프라인 캐시
 * 정적 자원만 캐시. /api/ 요청은 항상 네트워크 우선.
 */

const CACHE = "permit-review-v1";
const STATIC_ASSETS = [
  "/",
  "/index.html",
  "/manifest.webmanifest",
  "/css/popup.css",
  "/js/app.js",
  "/js/api.js",
  "/js/parser.js",
  "/js/judge.js",
  "/js/cost.js",
  "/js/extras.js",
  "/js/export.js",
  "/js/history.js",
  "/data/standard-cost.json",
  "/data/parking-rules.json",
  "/data/boeun-local.json",
  "/icons/icon.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(STATIC_ASSETS).catch(() => {}))
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);

  // API 요청은 캐시하지 않음 (항상 네트워크)
  if (url.pathname.startsWith("/api/")) return;

  // GET 요청만 처리
  if (e.request.method !== "GET") return;

  // 정적 자원: cache-first
  e.respondWith(
    caches.match(e.request).then((cached) => {
      if (cached) return cached;
      return fetch(e.request).then((resp) => {
        // 동적으로 캐시에 추가
        if (resp.ok && resp.type === "basic") {
          const clone = resp.clone();
          caches.open(CACHE).then((c) => c.put(e.request, clone));
        }
        return resp;
      }).catch(() => cached);
    })
  );
});
