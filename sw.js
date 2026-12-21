// 桂遗智传离线缓存：页面网络优先（保证更新），断网时用缓存兜底；接口不缓存。
const CACHE = 'guiyizhichuan-v921';
const ASSETS = ['./', './index.html', './craft.html', './craft3d.html', './papercut.html', './embroidery.html', './batik.html', './silver.html', './mortise.html', './bamboo.html', './craft-registry.js', './craft-common.js', './design-tokens.css', './run-badge.js', './byok-panel.js', './monitor.html', './monitor-receipt.js', './manifest.json', './data/guangxi_14cities.json', './icon-192.png', './icon-512.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (url.pathname.startsWith('/api/')) return;
  e.respondWith(
    fetch(e.request).then(resp => {
      const copy = resp.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy));
      return resp;
    }).catch(() => caches.match(e.request))
  );
});
