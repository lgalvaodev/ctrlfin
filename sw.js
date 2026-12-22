/* CTRL+FIN PWA — porteiro (service worker)
   Regra principal: internet primeiro. A cópia guardada só entra se estiver offline.
   Assim, atualizar o index.html no GitHub continua valendo na hora.
   Nunca guarda respostas do Supabase nem de outros domínios (dados e login). */
const CACHE = "ctrlfin-pwa-v1";
const ESSENCIAIS = ["./", "./index.html", "./manifest.webmanifest",
  "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png", "./apple-touch-icon.png"];

self.addEventListener("install", (evento) => {
  evento.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ESSENCIAIS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches.keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (evento) => {
  const pedido = evento.request;
  if (pedido.method !== "GET") return;
  const url = new URL(pedido.url);
  if (url.origin !== self.location.origin) return; // Supabase/CDN: direto, sem guardar

  const ehPagina = pedido.mode === "navigate" || url.pathname.endsWith("/") ||
    url.pathname.endsWith("/index.html");

  if (ehPagina) {
    // Internet primeiro; offline, entrega a última cópia boa da página.
    evento.respondWith(
      fetch(pedido)
        .then((resposta) => {
          const copia = resposta.clone();
          caches.open(CACHE).then((cache) => cache.put("./index.html", copia));
          return resposta;
        })
        .catch(() => caches.match("./index.html"))
    );
    return;
  }

  // Ícones e manifest: entrega a cópia e atualiza por trás.
  evento.respondWith(
    caches.match(pedido).then((guardado) => {
      const rede = fetch(pedido).then((resposta) => {
        const copia = resposta.clone();
        caches.open(CACHE).then((cache) => cache.put(pedido, copia));
        return resposta;
      }).catch(() => guardado);
      return guardado || rede;
    })
  );
});
