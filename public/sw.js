// TaskCrafting 오프라인 지원: 앱 파일을 저장해 두고, 인터넷이 없어도 열리게 한다.
// 데이터는 브라우저의 IndexedDB에 있어서 서비스 워커와 상관없다.
const CACHE = 'flow-v1'

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/', '/manifest.webmanifest', '/icon-192.png'])))
  self.skipWaiting()
})

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))))
  self.clients.claim()
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  // 화면 이동은 새 버전을 먼저 받고, 안 되면 저장해 둔 화면을 쓴다
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone()
          caches.open(CACHE).then((c) => c.put('/', copy))
          return res
        })
        .catch(() => caches.match('/')),
    )
    return
  }
  // 글꼴과 앱 파일은 저장해 둔 것을 먼저 쓰고, 없으면 받아서 저장한다
  e.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok && (new URL(req.url).origin === location.origin || req.url.includes('pretendard'))) {
            const copy = res.clone()
            caches.open(CACHE).then((c) => c.put(req, copy))
          }
          return res
        }),
    ),
  )
})
