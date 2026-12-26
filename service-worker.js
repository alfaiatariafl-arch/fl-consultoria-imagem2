const CACHE_NAME = "fl-consultoria-v2";

const ARQUIVOS = [
  "./",
  "./index.html",
  "./estilo.css",
  "./script.js",
  "./manifest.json",
  "./logo.png"
];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);

    await Promise.all(
      ARQUIVOS.map(async arquivo => {
        try {
          await cache.add(arquivo);
        } catch (erro) {
          console.warn("Não foi possível armazenar:", arquivo);
        }
      })
    );

    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const chaves = await caches.keys();

    await Promise.all(
      chaves
        .filter(chave => chave.startsWith("fl-consultoria-") && chave !== CACHE_NAME)
        .map(chave => caches.delete(chave))
    );

    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const salvo = await cache.match(event.request);

    if (salvo) return salvo;

    try {
      const resposta = await fetch(event.request);

      if (resposta && resposta.status === 200 &&
          new URL(event.request.url).origin === self.location.origin) {
        cache.put(event.request, resposta.clone());
      }

      return resposta;
    } catch (erro) {
      if (event.request.mode === "navigate") {
        return cache.match("./index.html");
      }

      return new Response("", { status: 503 });
    }
  })());
});