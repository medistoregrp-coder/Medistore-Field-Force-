const CACHE_NAME = 'medistore-crm-v27';
const ASSETS = [
  '/',
  '/index.html',
  '/dashboard.html',
  '/style.css',
  '/manifest.json',
  '/ui_nav_sales.js',
  '/ui_ops_hr_team.js',
  '/ops.js',
  '/hr_module.js',
  '/stock_module.js',
  '/clients.js',
  '/analytics_ai.js',
  '/beat_billing.js',
  '/catalog_module.js',
  '/order_cart_module.js',
  '/manufacturing.js',
  '/employee_360.js',
  '/map_tracking.js',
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
