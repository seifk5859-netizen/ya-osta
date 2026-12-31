/* وردية بحر النور — PWA service worker.
   إصلاح تدقيق 2026-12-31 (شريحة A):
   - الكاش مرقّم برقم البناء نفسه في BUILD_STAMP داخل index.html؛
     أي جولة جديدة ترفع الرقمين معًا فيتولد كاش نظيف ويتمسح القديم.
   - التنقّل network-first بمهلة 3 ثوانٍ ثم الكاش، ولا يُحفظ إلا رد ok.
   - ملفات الكود/البيانات (html/js/mjs/json/webmanifest) network-first
     دائمًا: صفحة جديدة لا تشتغل أبدًا مع موديولات قديمة (نسخ مختلطة).
   - الصور/الأيقونات cache-first داخل كاش البناء الحالي فقط.
   - لا يُحفظ أي رد خطأ، ولا أي cross-origin غير CDN المكتبة. */
const BUILD = 'r136-2026-12-31'; // يطابق BUILD_STAMP في index.html — ارفعهما معًا
const CACHE = 'ya-osta-' + BUILD;
const CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png'
];
const NAV_TIMEOUT_MS = 3000;
const CODE_RE = /\.(?:html?|m?js|json|webmanifest)$/i;

function fetchWithTimeout(request, ms) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  return fetch(request, { signal: ctrl.signal }).finally(() => clearTimeout(timer));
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
        const response = await fetch(request);
        if (response.ok) {
          cacheOk(event, request, response);
          return response;
        }
        return (await caches.match(request)) || response;
      } catch (err) {
        const cached = await caches.match(request);
        if (cached) return cached;
        throw err;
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
