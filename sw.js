/* وردية بحر النور — PWA service worker.
   إصلاح تدقيق 2026-12-31 (شريحة A):
   - الكاش مرقّم برقم البناء نفسه في BUILD_STAMP داخل index.html؛
     أي جولة جديدة ترفع الرقمين معًا فيتولد كاش نظيف ويتمسح القديم.
   - لقطة بناء واحدة: المطابقة داخل كاش البناء الحالي أولًا للتنقّل
     والكود والأصول، والشبكة عند الغياب بس بمهلات محدودة، فلا صفحة
     جديدة بموديولات قديمة ولا كتابة وقت تشغيل تخلط اللقطة.
   - رد HTML لا يدخل مكان موديول/JSON/تكستشر: captive portal كان يسمم
     الكاش برد200 غلط ويتقدم cache-first للأبد حتى BUILD جديد.
   - كل fetch بمهلة وإشارة إلغاء، حتى الاحتياطي عند غياب الكاش
     والتثبيت نفسه: شبكة معلّقة تعلن فشلًا محدودًا بدل تعليق أبدي.
   - لا يُحفظ أي رد خطأ، ولا أي cross-origin غير CDN المكتبة. */
const BUILD = 'r369-shahd-2027-01-01'; /* r369/shahd-1212 gear thumb opposition */ /* r368/shahd-1157 distal */ /* r367/shahd-1142 differential gear grip */ /* r366/shahd-1127 gear knob centre */ /* r364/shahd-1057 pinky tip floor */ /* r363/shahd-1042 pinky fan */ /* r362/shahd-1027: إعادة توزيع لف طارة MCP+0.20/PIP-0.15 فالعقلة القريبة مستقيمًا 25.5/29.6/34.1/39.9->22.9/26.0/30.4/36.4مم من محور الأنبوب وأقصاها عبر المدى 42.0->39.0، أطراف مستقيمًا 21.6/28.3/26.6/23.3 وأدنى طرف مدى 17.0 ثمن معلن، حارس مقاطع drive-pose يفشل عند الإرجاع، مركز عظمة لا سطح ولا إغلاق قبل لعب سيف */ /* r361/shahd-1012: k1 ياقة الجلابية بمقاس القميص كالداخليتين r360 فالشريط الأمامي k1-k2 من -0.7مم مقلوبًا عند النحيف 0.7 و1.7 عند build1 إلى +3.2/+7.0 وجانب 15.5->17.0 وظهر 7.2->12.6 كالقميص، k0 منكمشة قاعدة مدفونة بلا صحن، قياس داخلي موقّع ثابت بتًّا وقميص ثابت، حارس clips علائقي مدى+شريط أمامي يفشل عند الإرجاع، بلا إغلاق قبل لعب سيف */ /* r360/shahd-0957 فوق r359 توحة: تصنيف k2 جلابية حُسم بالتوقيع الوزني 21/حلقة (مصنف الإهليج القديم أعطى n=1 عند النحيف) وداخليتا ياقة الجلابية k2/k3 بمقاس القميص بلا انكماش csx/csz فقياس موقّع جلابية راحة 1.04 ‏-2.1->+1.0 و1.35 ‏-1.0->+3.4 ونحيف راحة -6.7->-5.6 وroll ‏-8.1->-7.0، أسوأ 8 أوضاع نحيف pitchDown ‏-8.2 وممتلئ pitchUp ‏-7.2 باقيان، حارس clips جلابية بعتبة تعثر -7.5مم يفشل عند الإرجاع، قميص ثابت، بلا إغلاق قبل لعب سيف */ /* r354 إصلاح نطاق existed: فشل put كان ReferenceError وكاش جزئي لا يُحذف */ /* r352 توحة فوق af5f33a: ‏204 لا تُختم فارغة وput اختياري best-effort وcacheOk لا يحيي كاشًا محذوفًا وonly-if-cached يمر لكاش HTTP */ /* r349 توحة فوق 2a22b38: كاش جزئي يتحذف وonly-if-cached لا يروح شبكة و204/205 نجاح بلا جسم وعمال precache يقفون عند موت التثبيت */ /* r348 شهد فوق تامر وr347 شهد */ /* r347 شهد فوق r346 توحة */ /* r346 توحة فوق r345 شهد */ /* r344 شهد فوق r343 شهد */ /* r343 شهد فوق r342 توحة */ /* r342 توحة فوق r341 شهد */ /* r341 شهد فوق r342 */ /* r342 شهد فوق r339 */ /* r339 توحة فوق r338 شهد */ /* r338 شهد فوق r337 */ /* r337 شهد فوق r336 توحة */ /* r336 */ /* r335 شهد فوق r334 شهد */ /* r334 شهد فوق r333 توحة */ /* r333 ختم install حرفي: بحث الرقم في أي حتة كان يعدّي على index جولة تانية من تعليقات التاريخ فيتختم خلط نسخ */ /* r330 شفاء ذاتي لأصل CORE اختياري ناقص وقت التثبيت */ /* r326 لوحة تابلت لا تنهار مع عرض وترويسة بلا حشو ميت وبانر جانبي بأرضية عرض، حوار/مينيماب بورتريه قصير لا يدفنا قبول العرض، كلاكس لا يموت بلاتش إيقاف/مقاطعة وراديو بلا مؤقت في البوز، موبايل Infinity متسق في tick/رد/استعادة/مزامنة وبطارية مضيف، لمس اصطناعي بلا باب خلفي ومعطّل خارج Tab، gaitAmp متصلة، SW بلا شرطة يحوّل للنطاق ويرفض نوع محتوى غلط عند التقديم */
const CACHE = 'ya-osta-' + BUILD;
const CORE = [ /* r231 './' نسخة ثانية 644KB من index لا تُقرأ أبدًا */
  './index.html',
  './manifest.webmanifest',
  './assets/fonts/noto-ar-Bold.woff2',
  './assets/fonts/noto-ar-Regular.woff2',
  './assets/textures/pause-backdrop.webp',
  './assets/textures/start-backdrop.webp',
  './assets/textures/phone-wallpaper.webp',
  './assets/textures/delivery-header.webp', /* r204 خلفيتا موبايل البطل أوفلاين */
  './assets/textures/road-asphalt.webp', './assets/textures/sidewalk-paving.webp', /* r231 تكستشرات مدينة/عربيات/شخصيات كانت خارج precache فأول أوفلاين بعد زيارة واحدة ناقص */
  './assets/textures/shop-awning.webp', './assets/textures/shop-interiors.webp',
  './assets/textures/street-furniture.webp', './assets/textures/vehicle-atlas.webp',
  './assets/textures/characters/person-atlas.webp',
  './data/economy.json',
  './data/home.json',
  './data/shops.json',
  './data/vehicles.json', /* r188 بيانات وخطوط وخلفيات رجعت precache: ضاعت تحت كوميتات لاحقة فالأوفلاين كان بخط بديل وافتراضيات */
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './src/characters/cast-scene.mjs',
  './src/characters/clips.mjs', /* r204 مستورد ثابت في index وكان غايب من precache فأول أوفلاين لعبة ميتة */
  './src/characters/drive-pose.mjs',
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
  './src/modes/motorcycle-prep.mjs',
  './src/perf/low-budget.mjs',
  './src/roads/lamps.mjs',
  './src/roads/markings.mjs',
  './src/roads/median.mjs',
  './src/roads/minimap-view.mjs',
  './src/roads/palms.mjs',
  './src/roads/signals.mjs',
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
  './src/ui/touha/tab-owner.mjs',
  './src/ui/touha/touch-controls.mjs',
  './src/ui/touha/wire.mjs',
  './src/vehicles/car_model.mjs',
  './src/vehicles/damage-overlay.mjs',
  './src/vehicles/drive-assist.mjs',
  './src/vehicles/driving.mjs',
  './src/vehicles/indicator.mjs',
  './src/vehicles/microbus-boarding.mjs',
  './src/vehicles/speed-bump.mjs',
  './src/vehicles/traffic_bodies.mjs'
]; /* lensFix151 precache الموديولات: أول زيارة أوفلاين كانت لعبة ميتة وتحديث يمسح كاش كامل قبل ما الجديد يتملى */
const NAV_TIMEOUT_MS = 3000;
const CODE_TIMEOUT_MS = 4000;
// الاحتياطي عند غياب نسخة كاش: مهلة أطول لكن محدودة دائمًا. قبل كده كان
// fetch ثانٍ بلا مهلة خالص، فشبكة معلّقة تعلّق التحميل للأبد بلا فشل معلن.
const FALLBACK_TIMEOUT_MS = 15000;
const ASSET_TIMEOUT_MS = 20000;
const INSTALL_TIMEOUT_MS = 30000;
/* r342 حذف إعادة تحقق ميتة: التنفيذ cache-first صِرف داخل لقطة البناء */
const CODE_RE = /\.(?:html?|m?js|json|webmanifest)$/i;

function fetchWithTimeout(request, ms, cacheMode) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  return fetch(request.mode === 'navigate' ? request.url : request, { signal: ctrl.signal, cache: cacheMode || 'no-cache' }) /* r291 طلب تنقّل مع RequestInit يرمي TypeError في كروم فمسار غياب الكاش ميت حتى أونلاين ويرجع 503 والشبكة شغالة */
    .then(async (res) => { if (res.type === 'opaque' || res.status === 0 || res.status === 204 || res.status === 205 || res.status === 304) { clearTimeout(timer); return res; } /* r231 إعادة بناء الرد كانت ترمي مع opaque/null-body فتكسر الطلب */ const body = await res.arrayBuffer(); clearTimeout(timer); const hd213 = new Headers(res.headers); hd213.delete('content-encoding'); hd213.delete('content-length'); hd213.delete('vary'); /* r256 Vary:* كان يكسر cache.put أو يصل كأصل مكسور */ return new Response(body, { status: res.status, statusText: res.statusText, headers: hd213 }); }) /* r214 هيدرز مضغوطة على جسم مفكوك كانت تُخزَّن في الكاش: مخاطرة فشل فك ترميز صامت للخطوط والتكستشرات */
    .catch((err) => { clearTimeout(timer); throw err; }); // r207 المهلة تشمل الجسم لا الـheaders بس، فجسم معلق لا يعلق التثبيت للأبد /* lensFix151 HTTP cache كان يخلط نسخًا رغم network-first */
}

// المطابقة داخل كاش البناء الحالي فقط: caches.match العامة تبحث في كل
// كاشات الأصل بترتيب الإنشاء، فممكن ترجع أصلًا من كاش بناء قديم (أو مشروع
// آخر على نفس أصل github.io) قبل كاش البناء الحالي.
async function matchCurrent(key) { /* r300 caches.open كان يعيد إنشاء كاش محذوف فاضي عند كل fetch */
  try { if (!(await caches.has(CACHE))) return undefined; const cache = await caches.open(CACHE); /* r353 إعادة تثبيت بنفس BUILD كانت تمسح الكاش الحي عند فشل put */ const hit = await cache.match(key,{ignoreSearch:true,ignoreVary:true}); if (hit && !responseFits264(key, hit)) { await cache.delete(key,{ignoreSearch:true,ignoreVary:true}).catch(()=>{}); return undefined; } /* r300 نوع المحتوى كان يُفحص عند الكتابة بس فHTML captive portal يتقدم مكان موديول */ return hit; } catch { return undefined; }
}

// الحفظ في الخلفية عبر waitUntil حتى لا يقتل المتصفح الـSW قبل اكتماله،
// ورد غير ok لا يدخل الكاش أبدًا.
function responseFits264(key, response) { /* r264 قبول ok بس كان يخزن HTML مكان JS/JSON/صورة */
  if (!response || !response.ok || response.status === 204 || response.status === 205) return false; /* r352 204 بنوع JS كانت تُختم موديولًا فارغًا في precache */
  const ct264 = (response.headers?.get?.('content-type') || '').toLowerCase();
  const url264 = typeof key === 'string' ? key : (key?.url || '');
  if (!ct264) return false; /* r269 غياب النوع كان يقبل أي جسم مكان أصل */
  if (/\.html?(?:\?|$)/i.test(url264) || url264.endsWith('/index.html')) return ct264.includes('text/html');
  if (/\.m?js(?:\?|$)/i.test(url264)) return /javascript|ecmascript/.test(ct264); /* r269 HTML بصفته text/plain لا يدخل مكان موديول */
  if (/\.(?:json|webmanifest)(?:\?|$)/i.test(url264)) return /json|manifest/.test(ct264);
  if (/\.(?:webp|png|jpe?g|svg|ico)(?:\?|$)/i.test(url264)) return ct264.startsWith('image/');
  if (/\.woff2?(?:\?|$)/i.test(url264)) return /font|woff/.test(ct264);
  return !ct264.includes('text/html');
}
function cacheOk(event, key, response) {
  if (!responseFits264(key, response)) return;
  const copy = response.clone();
  event.waitUntil(caches.has(CACHE).then((has351) => has351 ? caches.open(CACHE).then((cache) => cache.put(key, copy)) : undefined).catch(() => {})); /* r352 cacheOk كان يعيد إحياء كاش محذوف بملف وحيد */
}


// network-first بمهلة، ثم كاش البناء الحالي، ثم محاولة أخيرة بمهلة أطول
// محدودة عند غياب الكاش. رد خطأ من الشبكة لا يُحفظ ولا يحل محل نسخة
// سليمة مخزنة، وغياب الكاش والشبكة معًا يفشل صراحة بدل تعليق أبدي.
async function networkFirst(event, request, timeoutMs, cacheKey) {
  // r197 لقطة بناء واحدة: الكود المخزن في كاش البناء الحالي متسق بتعريفه
  // (precache ذرّي)، وnetwork-first لكل ملف بمهلته كان يخلط صفحة جديدة
  // بموديولات قديمة على شبكة بطيئة ويكتب الجديد فوق كاش القديم نهائيًا.
  const cached = await matchCurrent(cacheKey);
  if (cached) return cached;
  try {
    const response = await fetchWithTimeout(request, timeoutMs);
    /* r352 204 على تنقّل/كود جسم فارغ: يسقط للاحتياطي/الأوفلاين لا صفحة فارغة */
    if (!response.ok || !responseFits264(cacheKey, response)) throw new Error('http/type ' + response.status); /* r300 رد HTML مكان كود لا يتقدم */ /* r242 رد 404/500 عابر كان يُرجع كما هو فيموت التحميل بلا محاولة أخيرة */
    /* r330 شفاء ذاتي: ملف CORE اختياري فشل وقت التثبيت كان غائبًا من كاش البناء للأبد؛ نجاح جلب نفس URL داخل CORE يخزنه في كاش البناء الحالي فقط */ try { const rel330 = typeof cacheKey === 'string' ? cacheKey : '.' + new URL(cacheKey.url).pathname.slice(new URL(self.registration.scope).pathname.length - 1); if (CORE.includes(rel330)) cacheOk(event, rel330, response); } catch {}
    return response;
  } catch (err) {
    try { const last247 = await fetchWithTimeout(request, FALLBACK_TIMEOUT_MS); /* r352 */ if (!last247.ok || !responseFits264(cacheKey, last247)) /* r356 احتياطي تنقّل 204/نصي كان يرجع صفحة فارغة رغم r352 */ { /* r300 احتياطي بنوع غلط لا يتقدم مكان موديول */ if (request.mode === 'navigate') return new Response('<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>غير متصل</title><body style="font-family:system-ui;text-align:center;padding:40px"><h1>مفيش اتصال 📴</h1><p>اللعبة محتاجة نت أول مرة، وبعدها تشتغل أوفلاين.</p><button onclick="location.reload()" style="font-size:18px;padding:12px 28px">حاول تاني</button></body></html>', { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } }); return new Response('offline', { status: 503, headers: { 'content-type': 'text/plain' } }); } return last247; } /* r256 تنقل 404/500 كان نصًا خامًا لا صفحة أوفلاين عربية */ catch { return new Response('<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>غير متصل</title><body style="font-family:system-ui;text-align:center;padding:40px"><h1>مفيش اتصال 📴</h1><p>اللعبة محتاجة نت أول مرة، وبعدها تشتغل أوفلاين.</p><button onclick="location.reload()" style="font-size:18px;padding:12px 28px">حاول تاني</button></body></html>', { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } }); } /* r252 استعادة r250: أوفلاين بلا كاش كان صفحة متصفح لأن رفض الاحتياطي غير مُمسك */
  }
}

self.addEventListener('install', (event) => {
  // ذرّية كـaddAll لكن بمهلة وبلا كاش HTTP: addAll بلا مهلة كانت تعلّق
  // التثبيت للأبد على شبكة معلّقة، وبكاش HTTP ممكن تملأ كاش البناء الجديد
  // بموديولات قديمة. نجلب الكل أولًا، ولو أي ملف فشل/اتأخر لا يدخل الكاش
  // شيء ويبقى الـSW القديم شغالًا بنسخته المتسقة.
  event.waitUntil((async () => {
    const OPTIONAL217 = /(?:\.(?:webp|png|jpg|jpeg|svg|ico|woff2?|ttf)|manifest\.webmanifest|data\/[^/]+\.json)$/i; /* r280 مانيفست وبيانات إلزامية رغم افتراضيات مرآة: 404 واحد كان يعلق المستخدم على بناء قديم للأبد */ // r219 ملف اختياري واحد بطيء/مفقود كان يقفل التحديث للأبد بصمت ويعيد تحميل 64 ملفًا كل فتح
    const fetched224 = []; let installDead349 = false; { let ix224 = 0; const worker224 = async () => { while (ix224 < CORE.length && !installDead349) { const url = CORE[ix224++]; try { const response = await fetchWithTimeout(url + (url.includes('?') ? '&' : '?') + 'build=' + BUILD, INSTALL_TIMEOUT_MS); /* r224 جلب مثبت بالبناء وحد تزامن 6: 64 fetch متوازية بلا نسخة كانت تخلط لقطة النشر وتسحق شبكة ضعيفة */ if (!responseFits264(url, response)) throw new Error('precache failed: ' + url + ' ' + response.status + ' ' + (response.headers?.get?.('content-type') || '')); fetched224.push([url, response]); /* r264 precache يرفض HTML مكان أصل */ } catch (err) { if (!OPTIONAL217.test(url)) { installDead349 = true; throw err; } } } }; await Promise.all(Array.from({ length: 6 }, worker224)); } /* r349 عمال precache كانوا يكملون بعد موت التثبيت */ const fetched = fetched224; /* r264 كتلة if(false) ميتة اتشالت */
    { const idx269 = fetched.find(([u]) => u === './index.html'); const txt269 = idx269 ? await idx269[1].clone().text().catch(() => '') : ''; if (!txt269.includes("BUILD_STAMP = 'build " + BUILD.replace(/-\d{4}-\d{2}-\d{2}$/, '') + ' ·') /* r280 قنبلة 2027: بحث سنة ثابتة يرجع -1 في أول بناء 2027 فيفشل كل install بصمت وتتوقف التحديثات */) throw new Error('precache build mismatch: ' + BUILD); } /* r269 لقطة مخلوطة لا تتختم: index لازم يحمل رقم البناء نفسه */
    const existed354 = await caches.has(CACHE).catch(() => false); const cache = await caches.open(CACHE); /* r354 existed كان معرّفًا في matchCurrent ففشل put يرمي ReferenceError والجزئي يبقى */
    try {
      await Promise.all(fetched.filter(([url]) => !OPTIONAL217.test(url)).map(([url, response]) => cache.put(url, response))); await Promise.all(fetched.filter(([url]) => OPTIONAL217.test(url)).map(([url, response]) => cache.put(url, response).catch(() => {}))); /* r352 فشل put اختياري كان يقتل install كله */
    } catch (err) {
      if (!existed354) await caches.delete(CACHE).catch(() => {}); /* r353 */ /* r349 فشل put كان يترك كاشًا جزئيًا يقفل التحديث بالحصّة؛ الجديد بس يتحذف لا الحي */
      throw err;
    }
    try { const three = await fetchWithTimeout('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js', INSTALL_TIMEOUT_MS, 'no-cache') /* r300 Three كان بكاش HTTP عادي وبقية precache no-cache */; if (responseFits264('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js', three)) await cache.put('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js', three); /* r264 HTML من CDN لا يتخزن مكان Three */ } catch {} /* r185 Three بره precache: أول أوفلاين بعد التثبيت كان يموت عند import؛ best-effort لا يكسر التثبيت لو CDN وقع لحظتها */
    // r207 بلا skipWaiting: الاستلام الفوري وسط تحميل يخلط كود ذاكرة قديم بكاش بناء جديد؛ الجديد ينتظر إغلاق التبويبات
  })());
});

self.addEventListener('message', (event) => { if (event.data === 'SKIP_WAITING' && event.source && event.source.url && event.source.url.startsWith(self.registration.scope) /* r275 أي صفحة على نفس أصل github.io كانت تفرض تحديثًا وسط اللعب */) self.skipWaiting(); }); /* r272 SKIP_WAITING بفحص مصدر */ /* r219 تفعيل تحديث بطلب صريح من الصفحة بس، لا استلام وسط تحميل */
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      // نمسح كاشات اللعبة القديمة فقط، لا كاشات مشاريع أخرى على نفس الأصل.
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith('ya-osta-') && k !== CACHE).sort((a, b) => (parseInt(a.match(/r(\d+)/)?.[1] ?? '0', 10) - parseInt(b.match(/r(\d+)/)?.[1] ?? '0', 10))).slice(0, -1) /* r353 ذروة 4 نسخ كاش كانت تقتل التحديث بالحصّة وكاشات قديمة لا يقرأها أحد */ /* r256 نحتفظ بسابقين فتبويب شغال أقدم ببنائين لا يفقد كاشه */ /* r252 استعادة r250: فرز معجمي كان يبقي r999 ويحذف r1000 */ /* r247 مسح الكاش السابق فورًا كان يخلط تبويبًا شغالًا بكود قديم ويمحو نسخة سليمة لو الجديد ناقص اختياري: نحتفظ بأحدث سابق */
          .map((k) => caches.delete(k))
      ))
      // r207 بلا clients.claim لنفس سبب خلط النسخ أعلاه
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || request.headers.has('range')) return; if (request.cache === 'only-if-cached') { const u356 = new URL(request.url); const scope356 = new URL(self.registration.scope); if (u356.origin !== self.location.origin && u356.href !== 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js') return; if (u356.origin === self.location.origin && !u356.pathname.startsWith(scope356.pathname)) return; const key356 = (u356.pathname === scope356.pathname || u356.pathname === scope356.pathname + 'index.html') ? './index.html' : request; event.respondWith(matchCurrent(key356).then(hit349 => hit349 || fetch(request))); /* r356 only-if-cached على جذر النطاق كان يخطئ precache المخزن تحت index.html؛ وخارج النطاق لا اعتراض */ return; }
  const url = new URL(request.url);

  // التنقّل: شبكة أولًا بمهلة، ثم نسخة الكاش.
  if (request.mode === 'navigate') {
    const scopePath252 = new URL(self.registration.scope).pathname;
    if (url.pathname === scopePath252.replace(/\/$/, '')) { event.respondWith(Response.redirect(self.registration.scope + url.search, 302)); /* r346 تحويل بلا شرطة كان يضيّع query */ return; } /* r326 عنوان بلا شرطة كان يخدم index على قاعدة URL غلط فتنحل المسارات النسبية لجذر الأصل */ if (url.pathname !== scopePath252 && url.pathname !== scopePath252 + 'index.html') return; /* r302 عنوان محفوظ بلا شرطة أخيرة كان لا يُخدم أوفلاين رغم كاش كامل */ /* r252 استعادة r250: مسار عميق كان يأخذ index على URL خاطئ فتنكسر المسارات النسبية */
    event.respondWith(networkFirst(event, request, NAV_TIMEOUT_MS, './index.html'));
    return;
  }

  // مكتبة Three.js من CDN فقط، مثبّتة الإصدار في importmap فمحتواها لا
  // يتغير: كاش أولًا بعد أول تحميل ناجح (ok فقط)، والجلب نفسه بمهلة.
  // أي cross-origin آخر يعدي للشبكة بلا تخزين.
  if (url.origin !== self.location.origin) {
    if (url.href !== 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js') return; /* r241 أي مسار jsdelivr كان يتخزن للأبد في كاش البناء */
    event.respondWith((async () => {
      const cached = await matchCurrent(request);
      if (cached) return cached;
      try { const response = await fetchWithTimeout(request, ASSET_TIMEOUT_MS, 'no-cache');
      if (!responseFits264(request.url, response)) return new Response('bad type', { status: 504 }); /* r352 204 مكان Three موديول فارغ */ /* r326 HTML بوابة كان يقدم مكان Three رغم منع تخزينه */ cacheOk(event, request, response);
      return response; } catch { return new Response('three unavailable offline', { status: 504 }); } /* r342 مسار Three كان يرفض بخطأ شبكة خام بلا 504 صريح */
    })());
    return;
  }

  // كود وبيانات اللعبة: network-first بمهلة قصيرة حتى لا نرجع لموديول
  // قديم مع صفحة جديدة؛ الكاش بديل عند انقطاع الشبكة أو رد خطأ فقط.
  if (!url.pathname.startsWith(new URL(self.registration.scope).pathname)) return; /* r346 طلب برّه النطاق كان يتخطف */
  if (CODE_RE.test(url.pathname)) {
    event.respondWith(networkFirst(event, request, CODE_TIMEOUT_MS, request));
    return;
  }

  // باقي أصول نفس الأصل (تكستشرات/أيقونات/خطوط): كاش البناء الحالي أولًا
  // لفورية التحميل، ولو النسخة قديمة يتعاد التحقق منها في الخلفية فتصل
  // النسخة الجديدة في التحميل التالي حتى بلا رفع BUILD. وعند الغياب شبكة
  // بمهلة مع حفظ ok فقط.
  event.respondWith((async () => {
    const cached = await matchCurrent(request);
    if (cached) {
      /* r247 إعادة تحقق أصل داخل كاش بناء قديم كانت تخلط تكستشر جديدًا بكود قديم: لقطة البناء لا تكتب وقت التشغيل */
      return cached;
    }
    try { const response = await fetchWithTimeout(request, ASSET_TIMEOUT_MS);
      if (response.status === 204 || response.status === 205) return response; /* r346 204 بلا content-type كان يرجع 504 رغم نجاح الشبكة */
      if (!responseFits264(request.url, response)) return new Response('bad type', { status: 504 }); /* r326 HTML كان يقدم مكان webp/woff2 */ try { const rel330 = '.' + url.pathname.slice(new URL(self.registration.scope).pathname.length - 1); if (CORE.includes(rel330)) cacheOk(event, rel330, response); } catch {} /* r330 شفاء أصل اختياري ناقص */ return response;
    } catch { return new Response('', { status: 504, statusText: 'asset unavailable offline' }); } /* r302 أصل غير مخزّن أوفلاين كان يرفض respondWith بخطأ شبكة خام بعد 20ث */
  })());
});
