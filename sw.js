/* وردية بحر النور — PWA service worker.
   إصلاح تدقيق 2026-12-31 (شريحة A):
   - الكاش مرقّم برقم البناء نفسه في BUILD_STAMP داخل index.html؛
     أي جولة جديدة ترفع الرقمين معًا فيتولد كاش نظيف ويتمسح القديم.
   - التنقّل network-first بمهلة 3 ثوانٍ ثم الكاش، ولا يُحفظ إلا رد ok.
   - ملفات الكود/البيانات (html/js/mjs/json/webmanifest) network-first
     دائمًا: صفحة جديدة لا تشتغل أبدًا مع موديولات قديمة (نسخ مختلطة).
   - الصور/الأيقونات cache-first داخل كاش البناء الحالي فقط.
   - لا يُحفظ أي رد خطأ، ولا أي cross-origin غير CDN المكتبة. */
const BUILD = 'r153-2026-12-31';
const CACHE = 'ya-osta-' + BUILD;
const CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './src/characters/cast-scene.mjs',
  './src/characters/cast.mjs',
  './src/characters/passenger-looks.mjs',
  './src/characters/passenger-ride.mjs',
  './src/characters/person.mjs',
  './src/city/city.mjs',
  './src/dispose.mjs',
  './src/home/dialogue.mjs',
  './src/home/economy.mjs',
  './src/home/elevator.mjs',
  './src/home/family.mjs',
  './src/home/index.mjs',
  './src/home/interactions.mjs',
  './src/home/neighbors.mjs',
  './src/home/phone-host.mjs',
  './src/modes/modes-story.mjs',
  './src/perf/low-budget.mjs',
  './src/roads/lamps.mjs',
  './src/roads/markings.mjs',
  './src/roads/median.mjs',
  './src/roads/minimap-view.mjs',
  './src/roads/palms.mjs',
  './src/roads/traffic.mjs',
  './src/ui/touha/audio-engine.mjs',
  './src/ui/touha/grips.mjs',
  './src/ui/touha/hero-controller.mjs',
  './src/ui/touha/hero.mjs',
  './src/ui/touha/hud.mjs',
  './src/ui/touha/mount.mjs',
  './src/ui/touha/movement.mjs',
  './src/ui/touha/passenger-voice.mjs',
  './src/ui/touha/phone-state.mjs',
  './src/ui/touha/touch-controls.mjs',
  './src/ui/touha/wire.mjs',
  './src/vehicles/car_model.mjs',
  './src/vehicles/damage-overlay.mjs',
  './src/vehicles/drive-assist.mjs',
  './src/vehicles/driving.mjs',
  './src/vehicles/microbus-boarding.mjs',
  './src/vehicles/traffic_bodies.mjs'
]; /* lensFix151 precache الموديولات: أول زيارة أوفلاين كانت لعبة ميتة وتحديث يمسح كاش كامل قبل ما الجديد يتملى */
const NAV_TIMEOUT_MS = 3000;
const CODE_RE = /\.(?:html?|m?js|json|webmanifest)$/i;

function fetchWithTimeout(request, ms) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  return fetch(request, { signal: ctrl.signal, cache: 'no-cache' }).finally(() => clearTimeout(timer)); /* lensFix151 HTTP cache كان يخلط نسخًا رغم network-first */
}

// الحفظ في الخلفية عبر waitUntil حتى لا يقتل المتصفح الـSW قبل اكتماله،
// ورد غير ok لا يدخل الكاش أبدًا.
function cacheOk(event, key, response) {
  if (!response || !response.ok) return;
  const copy = response.clone();
  event.waitUntil(caches.open(CACHE).then((cache) => cache.put(key, copy)).catch(() => {}));
}

self.addEventListener('install', (event) => {
  // addAll ذرّية: لو ملف أساسي فشل، التثبيت كله يفشل ويبقى الـSW القديم
  // شغالًا بنسخته المتسقة بدل كاش نصف جديد.
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(CORE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      // نمسح كاشات اللعبة القديمة فقط، لا كاشات مشاريع أخرى على نفس الأصل.
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith('ya-osta-') && k !== CACHE)
          .map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);

  // التنقّل: شبكة أولًا بمهلة، ثم نسخة الكاش؛ رد خطأ من الشبكة لا يُحفظ
  // ولا يحل محل نسخة سليمة مخزنة.
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetchWithTimeout(request, NAV_TIMEOUT_MS);
        if (response.ok) {
          cacheOk(event, './index.html', response);
          return response;
        }
        return (await caches.match('./index.html')) || response;
      } catch (err) {
        const cached = await caches.match('./index.html');
        if (cached) return cached;
        throw err;
      }
    })());
    return;
  }

  // مكتبة Three.js من CDN فقط: كاش أولًا بعد أول تحميل ناجح (ok فقط).
  // أي cross-origin آخر يعدي للشبكة بلا تخزين.
  if (url.origin !== self.location.origin) {
    if (url.hostname !== 'cdn.jsdelivr.net') return;
    event.respondWith((async () => {
      const cached = await caches.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      cacheOk(event, request, response);
      return response;
    })());
    return;
  }

  // كود وبيانات اللعبة: network-first بلا مهلة قصيرة حتى لا نرجع لموديول
  // قديم مع صفحة جديدة؛ الكاش بديل عند انقطاع الشبكة أو رد خطأ فقط.
  if (CODE_RE.test(url.pathname)) {
    event.respondWith((async () => {
      try {
        const response = await fetchWithTimeout(request, 4000); /* lensFix151 شبكة معلّقة كانت أسوأ من أوفلاين: مهلة ثم كاش سليم */
        if (response.ok) {
          cacheOk(event, request, response);
          return response;
        }
        return (await caches.match(request)) || response;
      } catch (err) {
        const cached = await caches.match(request);
        if (cached) return cached;
        return fetch(request, { cache: 'no-cache' }); /* lensFix151 بلا كاش: إكمال بلا مهلة بدل صفحة خطأ */
      }
    })());
    return;
  }

  // باقي أصول نفس الأصل (تكستشرات/أيقونات): كاش بناء الحالي أولًا،
  // وعند الغياب شبكة مع حفظ ok فقط. التحديث يصل مع كاش البناء الجديد.
  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;
    const response = await fetch(request);
    cacheOk(event, request, response);
    return response;
  })());
});
