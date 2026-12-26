// 桂遗智传离线缓存：页面网络优先（保证更新），断网时用缓存兜底；接口不缓存。
// v9.7.0：缓存名 v970；离线深链（带 query 的导航）回退到缓存页/首页；
// 运行时缓存独立存放并设上限清理；只缓存同源 GET 的成功响应。
const CACHE = 'guiyizhichuan-v980-bg5';
const RUNTIME = 'guiyizhichuan-runtime-v980-bg5';
const RUNTIME_MAX = 60;
const ASSETS = ['./', './index.html', './craft.html', './craft3d.html', './papercut.html', './embroidery.html', './batik.html', './silver.html', './mortise.html', './bamboo.html', './craft-registry.js', './craft-common.js', './design-tokens.css', './run-badge.js', './byok-panel.js', './monitor.html', './monitor-receipt.js', './manifest.json', './data/guangxi_14cities.json', './icon-192.png', './icon-512.png', './three.min.js', './craft3d-core.js', './vendor/echarts.min.js', './provenance.html', './hero-bg.webp', './hero-bg-sm.webp', './logo.png'];
self.addEventListener('install', e => {
  // 单个资源失败不拖垮整包预缓存
  e.waitUntil(caches.open(CACHE)
    .then(c => Promise.all(ASSETS.map(u => c.add(u).catch(() => {}))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k !== CACHE && k !== RUNTIME).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
async function trimRuntime() {
  const c = await caches.open(RUNTIME);
  const keys = await c.keys();
  // keys 按写入顺序返回，超上限时删最旧的
  for (let i = 0; i < keys.length - RUNTIME_MAX; i++) await c.delete(keys[i]);
}
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  // 只处理同源 GET；接口、跨源、非 GET 一律直连不缓存
  if (e.request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.includes('/api/')) return;
  const isNav = e.request.mode === 'navigate';
  e.respondWith(
    fetch(e.request).then(resp => {
      if (resp.ok && resp.type === 'basic') {
        const copy = resp.clone();
        caches.open(RUNTIME).then(c => c.put(e.request, copy)).then(trimRuntime).catch(() => {});
      }
      return resp;
    }).catch(async () => {
      // 离线兜底：先按完整地址找，再忽略 query 找同页（如 craft3d.html?mode=drum），
      // 导航请求最后回退首页，避免深链离线白屏。
      const hit = await caches.match(e.request) || await caches.match(e.request, { ignoreSearch: true });
      if (hit) return hit;
      if (isNav) {
        const home = await caches.match('./index.html');
        if (home) return home;
      }
      throw new Error('offline and not cached: ' + url.pathname);
    })
  );
});
