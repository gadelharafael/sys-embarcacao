// Guarda o app para abrir sem internet. A página e o manual vêm da rede quando há; o resto (nomes
// com versão, modelos e fotos do exemplo) vem do aparelho.
const CACHE = 'emb-v1'

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((chaves) => Promise.all(chaves.filter((c) => c.startsWith('emb-') && c !== CACHE).map((c) => caches.delete(c))))
      .then(() => self.clients.claim()),
  )
})

const guardar = async (pedido, resposta) => {
  if (resposta.ok) (await caches.open(CACHE)).put(pedido, resposta.clone())
  return resposta
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin) return
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then((r) => guardar(url.pathname, r)).catch(() => caches.match(url.pathname)))
    return
  }
  // O manual muda sem mudar de nome: a versão nova precisa chegar a quem já abriu a antiga.
  if (url.pathname.includes('/manual/')) {
    e.respondWith(fetch(e.request).then((r) => guardar(e.request, r)).catch(() => caches.match(e.request)))
    return
  }
  e.respondWith(caches.match(e.request).then((guardado) => guardado ?? fetch(e.request).then((r) => guardar(e.request, r))))
})
