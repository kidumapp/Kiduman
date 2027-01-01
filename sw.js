const prefix = 'kiduman-web:'
const version = prefix + 'shell-v60'
const shell = ['./', './index.html', './about.html', './siddur.html', './daily-study.html', './library.html', './reading-sync.html', './last-study.html', './styles.css?v=12', './styles.css?v=23', './styles.css?v=26', './styles.css?v=27', './tefilat-haderech.html', './siddur-sefard.html', './daf-yomi.html', './mishnah-yomit.html', './app.mjs?v=55', './reader-ui.mjs?v=8', './kiduman.png', './data.mjs?v=5', './sync.mjs?v=9', './reader-content.mjs?v=7', './NotoSerifHebrew.woff2', './NotoSansHebrew.woff2', './DavidLibre-Regular.ttf', './ShlomoSemiStam.ttf', './travel-prayer.json', './reader-icons.mjs?v=5', './siddur-sources.mjs?v=5',
  './siddur-data/ashkenaz-sources.bin?v=2', './siddur-data/ashkenaz.bin?v=3', './siddur-data/calendar.bin', './siddur-data/mizrach-sources.bin?v=2', './siddur-data/mizrach.bin?v=3', './siddur-data/sefard-sources.bin?v=2', './siddur-data/sefard.bin?v=3', './siddur-data/travel.json', './siddur-data/torah-readings.json?v=2', './siddur-data/fast-selichot.json?v=3', './siddur-data/siddur-kinot.json', './siddur-data/siddur-hoshanot.json', './siddur-day.mjs?v=7', './bundled-siddur.mjs?v=21', './study-link.mjs?v=2', './vilna.html', './vilna-ref.mjs?v=4']

self.addEventListener('install', event => {
  event.waitUntil(caches.open(version).then(cache => cache.addAll(shell.map(path => new Request(new URL(path, self.registration.scope), {cache: 'reload'})))).then(() => self.skipWaiting()))
})

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith(prefix) && key !== version).map(key => caches.delete(key))
  )).then(() => self.clients.claim()))
})

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return
  const path = url.href.slice(self.registration.scope.length)
  if (event.request.mode !== 'navigate' && !shell.includes('./' + path)) return
  event.respondWith(fetch(event.request, {cache: 'no-cache'}).catch(async () => {
    const response = await caches.match(event.request) || (event.request.mode === 'navigate' && await (await caches.match(new URL(url.pathname,url.origin)) || await caches.match('./index.html')))
    return response || Response.error()
  }))
})
