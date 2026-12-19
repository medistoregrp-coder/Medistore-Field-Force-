const CACHE_NAME = 'medistore-crm-v32';
const ASSETS = [
  '/',
  '/index.html',
  '/dashboard.html',
  '/style.css',
  '/manifest.json',
  '/ui_shell.js',
  '/ui_ops_hr_team.js',
  '/map_tracking.js',
  '/clients.js',
  '/catalog_module.js',
  '/order_cart_module.js',
  '/beat_targets.js',
  '/analytics_ai.js',
  '/beat_billing.js',
  '/ops.js',
  '/stock_module.js',
  '/hr_module.js',
  '/manufacturing.js',
  '/employee_360.js',
  '/settings_access.js',
  '/core_duty_team.js',
  '/core_boot.js'
];

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS)).catch(() => {}));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request)
      .then(response => {
        const clone = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
