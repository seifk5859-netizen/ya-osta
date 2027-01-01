// حالة موبايل البطل — منطق نقي قابل للاختبار، بلا DOM وبلا أصول خارجية.
export const PHONE_APPS = ['job', 'family', 'wallet', 'map', 'messages', 'delivery', 'settings'];
/* Battery rates, single source for phone-state + wire (they were
   duplicated literals and could drift). r120/r128 live play: the
   phone died mid-shift and P/charge could not revive it. Open-panel
   drain 0.72%/min (82%->5% latch in ~107 min of open panel, was
   2.1%/min ~37 min); closed 0.12%/min; car charge +12%/min. */
export const BATTERY_DRAIN_OPEN = 0.00012;
export const BATTERY_DRAIN_CLOSED = 0.00002;
export const BATTERY_CHARGE = 0.002;

const num = v => Number.isFinite(v) ? v : (typeof v === 'string' && v.trim() !== '' && Number.isFinite(+v) ? +v : NaN); // حفظ نصي يُحلَّل لا ينهار
const money = v => Number.isFinite(num(v)) ? Math.min(1e9, Math.max(0, num(v))) : 0; /* r332 محفظة '1e999' كانت تسك مليار جنيه من قيمة فاسدة */
const sentMoney = v => Number.isFinite(num(v)) ? Math.min(2e9, Math.max(0, num(v))) : 0; /* r332 مبعوت Infinity لا يسك مليارين */ // مبعوت = محفظة+حاجة بسقفيهما // سقف مليار: محفظة/مبعوت 1e308 كان مجموعهما Infinity يتحول null في JSON فيضيع عند إعادة تحميل
const trimSlice = (t, n = 2000) => { const i = t.search(/\S/); return i < 0 ? '' : t.slice(i, i + n).trim(); }; // r72 مسافات بادئة ≥2000 كانت تبتلع الرسالة في القص
const get = (o, k) => { try { return o?.[k]; } catch { return undefined; } }; // r72 جيتر رامٍ من المضيف لا يرمي من مداخل الموبايل
const clip = (t,n) => [...t.slice(0, n * 2)].slice(0,n).join(''); // قص بنقاط كود بلا نشر النص الضخم كله: 5MB كانت ~800ms، وأول n نقطة كود داخل أول 2n وحدة دائمًا
const secs = v => v === Infinity || (typeof v === 'string' && +v === Infinity) ? 1e6 : Number.isFinite(num(v)) ? Math.max(0, num(v)) : 0; // 'Infinity'/'1e999' نصية = الرقمية: عرض لا يعيش للأبد وشحن لا يموت
const isInf310 = v => v === Infinity || (typeof v === 'string' && v.trim() !== '' && +v === Infinity); /* r310 Infinity بأي صورة ('1e999') كانت تُقتل في مسارات وتتشبع في أخرى */
const expiryAlive310 = v => isInf310(v) ? 120 : Number.isFinite(num(v)) ? Math.min(120, Math.max(0, num(v))) : 0;
const validQueuedAge340 = v => v === undefined ? 0 : (Number.isFinite(num(v)) && num(v) >= 0 ? num(v) : 1e6); /* r342 عمر انتظار سالب/فاسد كان يتصفر ويُبعث حيًا في tick/استعادة */
const normalizeStage340 = v => typeof v === 'string' ? v.trim().toLowerCase() : v; /* r342 'Done'/'done ' كانت تُبعث طلبًا حيًا */
const needMoney343 = v => isInf310(v) ? 1e9 : money(v) > 0 ? Math.max(1, Math.round(money(v))) : 0; /* r343 حاجة Infinity كانت تتشبع في السلة وتتصفر في الإنشاء/الإرسال/الترحيل */
const liveStage343 = j => normalizeStage340(get(j, 'stage')); /* r352 جيتر stage رامٍ كان يرمي من setJobStage */ const jobFinished343 = j => liveStage343(j) === 'done' || liveStage343(j) === 'cancelled'; /* r343 مرحلة حية 'Done'/'Dropoff' كانت خامًا فتمنع الترقية وتسمح بتراجع المرحلة */
const queuedAgeOk343 = v => v === undefined || (Number.isFinite(num(v)) && num(v) >= 0 && num(v) <= 90);
const sameOffer349 = (a, b) => plain(a) && plain(b) && storedKey(get(a, 'id')) !== null && storedKey(get(a, 'id')) === storedKey(get(b, 'id')) && normalizeKind(get(a, 'kind')) === normalizeKind(get(b, 'kind')); /* r349 هوية kind:id واحدة لكل تنظيف تكرار */
const dropDupNext349 = (state, ref) => { if (state.nextOffer && sameOffer349(state.nextOffer, ref)) { const q = state.nextOffer; state.nextOffer = null; return q; } return null; }; /* r349 منتظر مكرر كان يُقبل نفس الطلب مرتين */ /* r343 تكرار منتظر بعمر فاسد كان يرد duplicate حي */
const plain = v => !!v && typeof v === 'object' && !Array.isArray(v); // مصفوفة كحاوية: خصائصها تضيع في JSON.stringify فتضيع الحالة عند الحفظ
const isState = s => plain(s);
const hashKey = t => { let a = 0x811c9dc5, b = 0x01000193; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ (c + i), 0x85ebca6b); } return `h${t.length}#${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}`; }; // هوية طويلة تُهشّم قصيرة: لا تضخيم حفظ ولا قص يصادم هويتين
const safeKey = v => typeof v === 'string' && v.trim() !== '' ? (v.trim().length > 128 ? hashKey(v.trim()) : v.trim()) /* r354 هوية بمسافات كانت تفلت من منع التكرار وترحيل اليوم يضاعف الحاجة */ : (typeof v === 'number' && Number.isFinite(v)) ? String(v) : null; // r73 مفتاح يوم/مخزن: هاش بصورة h# يفضل نفسه (idempotent) فلا يضيع duplicate؛ تهريب العروض في escapeId
const escapeId = v => typeof v === 'string' && v.length <= 128 && /^(r:)*h\d+#[0-9a-z]+-[0-9a-z]+$/.test(v) ? 'r:' + v : safeKey(v); // الخام القصير بصورة الهاش بس؛ الطويل يُهشّم بلا تهريب // تهريب هوية عرض خام بصورة الهاش بس، لا مفاتيح اليوم
const storedKey = v => typeof v === 'string' && v.trim() !== '' ? (v.trim().length > 128 ? hashKey(v.trim()) : v.trim()) /* r354 */ : (typeof v === 'number' && Number.isFinite(v)) ? String(v) : null; // هوية مخزنة أصلًا لا تُهرَّب تاني عند الاسترجاع // null-prototype/كائن بلا toString كان يرمي في String()
export const phoneSafeKey = safeKey; // مفتاح يوم: هاش مخزن يفضل نفسه عند إعادة التطبيع فلا يضيع duplicate
export const phoneOfferId = escapeId;
export const normalizeKind = v => typeof v === 'string' && v.trim().toLowerCase() === 'delivery' ? 'delivery' : 'job'; /* r256 تطبيع نوع واحد لكل المسارات: 'Delivery' كانت تاكسي في مسار ودليفري في تاني */ // r73 هوية عرض قانونية: خام بصورة الهاش r: زي setOffer، فمقارنات mount تطابق المخزن
const locked = (o, k) => { for (let x = o; x && x !== Object.prototype; x = Object.getPrototypeOf(x)) { const d = Object.getOwnPropertyDescriptor(x, k); if (d) return ('writable' in d && !d.writable) || ('get' in d && !d.set); } return false; }; // extensible لكن خاصية read-only/accessor بلا setter: isExtensible وحده كان يعدّي ثم الكتابة ترمي
const stateLocked = (state, keys) => keys.some(k => locked(state, k));
const thaw = o => { if (!plain(o)) return o; let need351 = !Object.isExtensible(o); const out351 = {}; for (const k of Object.keys(o)) { if (k === '__proto__') { need351 = true; continue; } const d353 = Object.getOwnPropertyDescriptor(o, k); if (d353 && ('get' in d353 || 'set' in d353)) need351 = true; if (locked(o, k)) need351 = true; const v351 = get(o, k); if (v351 !== undefined) out351[k] = v351; } return need351 ? out351 : o; }; /* r353 thaw كان يزرع __proto__ كبروتوتايب فيخترع أجرة، وجيتر بsetter كان يرمي بعد تعديل جزئي */ /* r352 جيتر رامٍ بلا setter كان يرمي من thaw/box في notify/respond/ترقية */ // مجمّد أو فيه خاصية مقفولة يُستنسخ قبل التعديل
function box(state, k, def) { if (!plain(state[k])) state[k] = def; else state[k] = thaw(state[k]); return state[k]; } // حاوية مجمّدة/مقفولة الخصائص تُستنسخ قبل الكتابة فلا ترمي بعد خصم مال
function sanitize(state){ box(state, 'unread', { messages: 0, delivery: 0, family: 0 }); box(state, 'inbox', {}); }

let offerSeq = 0;
export function createPhoneState(opts = {}) {
  const src349 = (opts && typeof opts === 'object') ? opts : {}; const wallet = get(src349, 'wallet') ?? 240, familyNeed = get(src349, 'familyNeed') ?? 180, battery = get(src349, 'battery') ?? 0.82; /* r349 جيتر رامٍ في opts كان يرمي من الإنشاء */
  return {
    open: false,
    app: 'job',
    wallet: money(wallet),
    familyNeed: needMoney343(familyNeed), /* r343 */ /* حاجة 0.4 لا تخنق زر الإرسال */
    familySentToday: 0,
    battery: clamp01(battery), dead: clamp01(battery) <= 0.05, // 1-5% لاتش ميت من الإنشاء، لا موبايل يفتح بلا شحن // صفر لاتش: شحن جزئي لحد ٥٪ لا يفتح
    unread: { messages: 0, delivery: 0, family: 0 },
    job: { kind: 'taxi', text: 'راكب مستنيك', fare: 0 },
    inbox: {}, history: { messages: [], delivery: [], family: [] }, // سجل آخر رسائل: نص واحد كان بيتمسح باللي بعده
    // مهيأ من الأول: قراءة phone.inbox.messages قبل أول notify لا تقع
    offer: null, // عرض شغلانة/دليفري بمهلة: {id,kind,text,fare,expiresIn,pickupM?,tripM?,dest?,etaMin?}
    activeJob: null, // طلب مقبول حي: {id,kind,text,fare,stage:'pickup'|'dropoff',since,pickupM?,tripM?,dest?} — القبول لا يموت بصمت
    nextOffer: null, // عرض تالٍ واحد يستنى حسم الحالي، وساعته تبدأ عند الترقية
    ledger: [],
  };
}

export function clamp01(v) { return v===Infinity||(typeof v==='string'&&+v===Infinity)?1:v===-Infinity||(typeof v==='string'&&+v===-Infinity)?0:Math.min(1, Math.max(0, Number.isFinite(num(v)) ? num(v) : 0)); } // Infinity بطارية ممتلئة لا ميتة

export function openApp(state, app) {
  if (!isState(state)) return { ok: false, reason: 'no_state' };
  if (!Object.isExtensible(state) || stateLocked(state, ['open', 'app', 'dead', 'unread'])) return { ok: false, reason: 'bad_state' }; // حالة مجمّدة/مقفولة الخصائص من المضيف لا ترمي
  if (clamp01(get(state, 'battery')) > 0.05) state.dead = false; // حفظ فاسد dead مع بطارية عالية لا يحبس الموبايل
  if (clamp01(get(state, 'battery')) <= 0.05) { state.dead = true; state.open = false; return { ok: false, reason: 'battery_dead', message: 'الموبايل فصل شحن — اشحنه في العربية لحد ما يعدي ٥٪' }; }
  box(state, 'unread', { messages: 0, delivery: 0, family: 0 });
  if (!PHONE_APPS.includes(app)) return { ok: false, reason: 'unknown_app' };
  state.open = true;
  state.app = app;
  if (app in state.unread) state.unread[app] = 0;
  return { ok: true, app };
}

export function closePhone(state) {
  if (!isState(state)) return { ok: false, reason: 'no_state' };
  if (get(state, 'open')) { if (!Object.isExtensible(state) || locked(state, 'open')) return { ok: false, reason: 'bad_state' }; state.open = false; } // مجمّدة ومفتوحة: رفض صريح لا رمي؛ مقفولة أصلًا لا كتابة
  return { ok: true };
}
export const batteryDead = state => clamp01(get(state, 'battery')) <= 0.05; // لاتش 5%: أي بطارية ≤5% ميتة لحد شحن فوقها، dead وحدها لا تحبس عالية

export function notify(state, channel, text = null) {
  if (!isState(state)) return { ok: false, reason: 'no_state' };
  if (!Object.isExtensible(state) || stateLocked(state, ['unread', 'inbox', 'history'])) return { ok: false, reason: 'bad_state' };
  if (!['messages','delivery','family'].includes(channel)) return { ok: false, reason: 'unknown_channel' }; // قائمة بيضاء: مفتاح ملوث في unread لا يخلق قناة
  const dead = batteryDead(state); // ميت: الرسالة تتسجل في السجل وتظهر بعد الشحن، الشارة/الصوت بس مكبوتين
  sanitize(state); box(state, 'history', {});
  state.unread[channel] = isInf310(state.unread[channel]) ? 999 /* r349 unread نصية Infinity كانت تتصفر */ : Number.isFinite(num(state.unread[channel])) ? Math.min(999, Math.max(0, Math.floor(num(state.unread[channel])))) : 0; // r66 Infinity سقف 999 لا تصفير
  if (text !== null && text !== undefined && (typeof text !== 'string' || !text.trim())) return { ok: false, reason: 'bad_text' }; // نص فارغ: شارة بلا محتوى يُقرأ
  if (typeof text === 'string' && text.trim()) { const cleanText = clip(trimSlice(text), 140); state.inbox[channel] = cleanText; // r70 مسافات بادئة لا تبتلع الرسالة في القص
    if (!Array.isArray(state.history[channel])) state.history[channel] = [];
    state.history[channel] = [...state.history[channel].slice(-50).filter(x => typeof x === 'string'), cleanText].slice(-5); } // سجل فاسد مليون عنصر: آخر 50 بس تُفحص لا الكل كل إشعار
  if (!(get(state, 'open') && state.app === channel && !dead)) state.unread[channel] = Math.min(999, state.unread[channel] + 1); // r69 ميت مفتوح على نفس التطبيق: الشارة تعيش لما يصحى
  return dead ? { ok: false, reason: 'battery_dead', recorded: true, unread: state.unread[channel] } : { ok: true, unread: state.unread[channel] };
}

// إرسال طلبات البيت: خصم كامل أو رفض صريح، لا خصم جزئي أبدًا.
export function sendFamilyNeeds(state) {
  if (!isState(state)) return { ok: false, reason: 'no_state', wallet: 0 };
  if (!Object.isExtensible(state) || stateLocked(state, ['wallet', 'familySentToday', 'familyNeed', 'unread', 'inbox'])) return { ok: false, reason: 'bad_state', wallet: money(get(state, 'wallet')) }; // مجمّدة/مقفولة: لا رمي ولا خصم جزئي قبل الرفض
  sanitize(state); // حفظ فاسد/مجمّد unread/inbox يُستنسخ قبل الخصم فلا يوقع الإرسال بعده
  state.wallet = money(state.wallet); // كسر المحفظة لا يُؤكل حتى عند فشل الإرسال: الخصم بالمبلغ الصحيح والباقي يفضل
  state.familySentToday = Math.floor(sentMoney(state.familySentToday));
  state.familyNeed = needMoney343(state.familyNeed); /* r343 */ // جنيهات صحيحة، وحاجة 0.4 لا تتبخر «خلصانة» وهي لسه مطلوبة
  if (batteryDead(state)) return { ok: false, reason: 'battery_dead', wallet: state.wallet, message: 'الموبايل فصل شحن — اشحنه الأول' }; // حالة لا HUD بس
  const need = state.familyNeed;
  if (need === 0) return { ok: false, reason: 'nothing_needed', wallet: state.wallet, message: 'طلبات البيت خلصانة النهاردة ✅' };
  if (state.wallet < need) {
    return { ok: false, reason: 'insufficient_wallet', wallet: state.wallet, need,
             message: `المحفظة ${state.wallet} ج وطلبات البيت ${need} ج — اشتغل وردية كمان` };
  }
  state.wallet -= need;
  state.familySentToday = Math.min(2e9, state.familySentToday + need); // سقف المبعوت لا يُكسر ثم ينكمش عند restore
  state.familyNeed = 0;
  try { if (state.unread) state.unread.family = 0; } catch {} // r72 مسح شارة بعد الخصم لا يرمي فيضيع نجاح الإرسال عن المضيف // سجل/رسالة البيت يفضلوا باينين بعد الإرسال؛ مسحهما في rolloverDay
  return { ok: true, wallet: state.wallet, sent: need, message: 'طلبات البيت اتبعتت' };
}

export function drainBattery(state, seconds, opts = {}) { // opts بوليني مباشر لطريق wire: بلا كائن كل مزامنة
  const screenOn = (() => { try { const so349 = (opts && typeof opts === 'object') ? get(opts, 'screenOn') : undefined; return (so349 !== undefined && so349 !== null) ? so349 : (opts == null || typeof opts === 'object' ? get(state, 'open') : opts); } catch { return get(state, 'open'); } })(); /* r349 جيتر screenOn رامٍ كان يرمي من drainBattery */ /* r234 opts=null كانت تُقرأ شاشة مقفولة والموبايل مفتوح، وscreenOn=undefined مفتوحة وهو مقفول: المعدل من حالة الفتح ما لم تصريح */ // r69 opts بدائية 'false'/0 مباشرة لا تُقرأ شاشة مفتوحة // r85 بلا opts: معدل الشاشة من حالة الفتح نفسها لا مفتوحة دائمًا (7 أضعاف والموبايل مقفول)
  if (!isState(state)) return 0;
  if (!Object.isExtensible(state) || stateLocked(state, ['battery', 'open', 'dead'])) return clamp01(get(state, 'battery')); // مجمّدة/مقفولة: قراءة بس لا رمي
  const so247 = typeof screenOn === 'string' ? screenOn.trim().toLowerCase() : screenOn; const rate = (screenOn === true || screenOn === 1 || so247 === 'true' || so247 === '1' || so247 === 'on' || so247 === 'open' || so247 === 'yes') ? BATTERY_DRAIN_OPEN : BATTERY_DRAIN_CLOSED; /* r310 screenOn:'off'/'no' كانت تُقرأ شاشة مفتوحة */ /* r247 FALSE كانت شاشة مفتوحة خصم 6 أضعاف */ // 'false' نصية truthy كانت تخصم بمعدل الشاشة المفتوحة
  const cur264 = clamp01(get(state, 'battery')); const nb = Math.max(Math.min(cur264, 0.05), clamp01(cur264 - secs(seconds) * rate)); state.battery = nb; /* r264 خصم مباشر كان يتجاوز لاتش5% لصفر فيكسر عقد الشحن/الموت */
  if (nb <= 0.05) { state.open = false; state.dead = true; } else state.dead = false; /* r310 علم dead عالق فوق 5% كان لا يُمسح بالخصم */ // لاتش 5%
  return nb;
}

export function chargeBattery(state, seconds) {
  if (!isState(state)) return 0;
  if (!(secs(seconds) > 0)) { const cur349 = clamp01(get(state, 'battery')); if (Object.isExtensible(state) && !stateLocked(state, ['battery', 'dead'])) { state.battery = cur349; state.dead = cur349 <= 0.05; if (state.dead) try { state.open = false; } catch {} } return cur349; } /* r349 شحن صفر كان يترك لاتش موت متناقضًا بلا تطبيع */ /* r242 شحن صفر/سالب كان يمسح عرضًا منتهيًا ويرقّي منتظرًا بلا شحن */
  if (!Object.isExtensible(state) || stateLocked(state, ['battery', 'dead'])) return clamp01(get(state, 'battery'));
  const nb = clamp01(clamp01(get(state, 'battery')) + secs(seconds) * BATTERY_CHARGE); state.battery = nb; if (nb <= 0.05) { state.dead = true; try { state.open = false; } catch {} } /* r310 شحن صغير تحت اللاتش كان يترك open=true وdead=false والموبايل ميت */ if (nb <= 0.05) { state.dead = true; try { state.open = false; } catch {} } /* r310 شحن صغير تحت اللاتش كان يترك open=true وdead=false والموبايل ميت */
  if (nb > 0.05) { state.dead = false; if (!stateLocked(state, ['offer', 'nextOffer'])) { if (state.offer && state.offer.expiresIn !== Infinity && !(typeof state.offer.expiresIn === 'string' && +state.offer.expiresIn === Infinity) && !(num(state.offer.expiresIn)>0)) state.offer=null; else if (state.offer && isInf310(state.offer.expiresIn)) { state.offer = thaw(state.offer); state.offer.expiresIn = 120; } /* r310 شحن فوق عرض مجمّد Infinity كان يرمي بعد رفع البطارية */ /* r300 شحن كان يمسح عرض Infinity صامتًا */ dropDupNext349(state, state.offer); dropDupNext349(state, state.activeJob); takeStaleQueued(state); if (!state.offer) { promoteNextOffer(state); if (!state.offer) takeStaleQueued(state); } /* r349 شحن فوق 5% كان يترك منتظرًا فاسدًا/مكررًا عالقًا خلف عرض صالح */ } } /* r247 شحن كان يترك منتظرًا ميتًا عالقًا بلا إبلاغ */ // عرض مقفول لا يمنع الشحن ولا يرمي في الترقية // شحن يصفّي حاليًا منتهيًا ويرقّي منتظرًا عالقًا بلا بانر
  return nb;
}

// قائمة طلبات بيت مفصلة: بنود سوق مصرية مجموعها = الحاجة بالضبط، بلا أصول خارجية.
export function familyBasket(need) {
  const total = isInf310(need) ? 1e9 : money(need) > 0 ? Math.max(1, Math.round(money(need))) : 0; /* r342 حاجة Infinity كانت سلة فاضية */ // حاجة كسرية صغيرة لها سلة بجنيه لا سلة فاضية
  if (total <= 0) return [];
  const parts = [['عيش بلدي', 0.10], ['لبن وبيض', 0.30], ['سكر وشاي', 0.20], ['خضار السوق', 0.40]];
  let used = 0;
  return parts.map(([name, share], i) => {
    const amount = i === parts.length - 1 ? total - used : Math.round(total * share);
    used += amount;
    return { name, amount: Math.max(0, amount) };
  }).filter(x => x.amount > 0);
}

// عرض شغل بمهلة قبول: قبول/رفض/انتهاء مرة واحدة، وبطارية ميتة ترفض القبول.
export function setOffer(state, offer = {}) {
  if (!isState(state) || !Object.isExtensible(state) || stateLocked(state, ['offer', 'nextOffer', 'activeJob'])) return { ok: false, reason: 'bad_state' }; // حالة مجمّدة/مصفوفة من المضيف لا ترمي ولا تضيع في JSON
  if (!plain(offer)) return { ok: false, reason: 'bad_offer' };
    const kindRaw = get(offer, 'kind'), fareIn = get(offer, 'fare'), expIn = get(offer, 'expiresIn'), idIn = get(offer, 'id'), textIn = get(offer, 'text'), destIn = get(offer, 'dest'), dirIn = get(offer, 'dirArrow'); // r73 لقطة واحدة: getter متغير كان يتحقق بقيمة ويتخزن بغيرها (أجرة 50 تبقى 0)
  if (expIn === -Infinity || (typeof expIn === 'string' && expIn.trim() !== '' && +expIn === -Infinity)) return { ok: false, reason: 'offer_expired' }; /* r280 عرض منتهٍ بـ-Infinity كان يبعث حيًا 30 ثانية */ if (expIn !== undefined && expIn !== null && Number.isFinite(num(expIn)) && num(expIn) <= 0) return { ok: false, reason: 'offer_expired' }; /* r247 عرض منتهي كان يبعث حيًا 5 ثوانٍ بـMath.max */
  if (expIn !== undefined && !isInf310(expIn) && !Number.isFinite(num(expIn))) return { ok: false, reason: 'bad_offer' }; /* r349 مهلة فاسدة صراحة كانت تُبعث حيًا 30 ثانية، الافتراضي للغياب بس */
  const kind = normalizeKind(kindRaw); /* r250 'Delivery' كانت تتحول صامتًا لعرض تاكسي */
  const fareRaw = typeof fareIn === 'string' && fareIn.trim() !== '' ? +fareIn : fareIn;
  if (fareIn === undefined || !(typeof fareRaw === 'number' && fareRaw >= 0)) return { ok: false, reason: 'bad_offer' }; /* r332 أجرة Infinity بأي صورة تتشبع 1e6 زي 2e6 لا تُقتل */
  if (fareRaw > 0 && Math.round(fareRaw) === 0) return { ok: false, reason: 'bad_offer' }; // أجرة كسرية 0.4 لا تتحول شغلانة مجانية صامتًا // أجرة '1e999'/true كانت تتحول صفرًا وتتقبل شغلانة مجانية
  const incoming = {
    id: escapeId(idIn) ?? `${kind}-${Date.now()}-${++offerSeq}`, // هوية طويلة مهشّمة: لا قص يصادم ولا 5MB في الحفظ
    kind,
    text: clip(typeof textIn === 'string' && trimSlice(textIn) ? trimSlice(textIn) : (kind === 'delivery' ? 'طلب دليفري جديد' : 'شغلانة جديدة'), 140), // r70 trim قبل القص // trim نص ضخم كله كان نسخًا كاملًا قبل القص
    fare: fareRaw === Infinity ? 1e6 : Math.min(1e6, Math.round(money(fareRaw))), /* r332 */ // سقف عند الإرسال: أجرة >1e6 كانت تُقبل ثم تتبخر عند القبول بلا onOffer
    expiresIn: expIn === Infinity || (typeof expIn === 'string' && +expIn === Infinity) ? 120 : Math.min(120, Math.max(5, Number.isFinite(num(expIn)) ? num(expIn) : 30)), queuedAge: 0, // r76 Infinity تتشبع كالباقي لا تسقط لافتراضي // BigInt/كائن مهلة لا يرمي
  };
  // بيانات قرار اختيارية: اللاعب يقبل/يرفض وهو سايق، فبُعد الاستلام وطول المشوار لازم يوصلوا للبانر لا يُجرَّدوا
  for (const k of ['pickupM','tripM','etaMin']) { const raw249 = get(offer, k); const v = num(raw249); /* r79 getter رامٍ لا يقتل العرض */ if (raw249 === Infinity || (typeof raw249 === 'string' && +raw249 === Infinity)) incoming[k] = 1e6; else if (Number.isFinite(v) && v >= 0) incoming[k] = Math.min(1e6, v); } /* r250 Infinity كانت تُحذف بدل تشبعها فيختفي البُعد/ETA */
  if (typeof destIn === 'string' && trimSlice(destIn)) incoming.dest = clip(trimSlice(destIn), 60);
  if (typeof dirIn === 'string' && dirIn.trim()) incoming.dirArrow = clip(dirIn.trim(), 4); // r70 اتجاه الراكب يصل البانر
  for (const k of ['offer', 'nextOffer', 'activeJob']) // حفظ فاسد: junk/مصفوفة لا تُرقّى ولا تحجز الطابور ولا تطمس الجديد
    if (state[k] && !plain(state[k])) { try { state[k] = null; } catch {} }
  if (plain(state.activeJob) && jobFinished343(state.activeJob)) state.activeJob = null; // منتهي لا يحبس قبول جديد للأبد
  if (batteryDead(state)) { /* r291 فحص الموت قبل التكرار كان يرد retry بـbattery_dead فيلغي المضيف مرشحه ثم الشحن يحيي العرض المجمّد شبحًا */
    if (plain(state.activeJob) && incoming.id === String(state.activeJob.id) && incoming.kind === normalizeKind(state.activeJob.kind)) { const dupQ349 = dropDupNext349(state, state.activeJob); if (sameOffer349(state.offer, state.activeJob)) state.offer = null; return { ok: true, duplicate: true, active: true, frozen: true, offer: state.offer ?? null, activeJob: state.activeJob, expiredQueued: dupQ349 }; } /* r349 عرض شبحي بنفس هوية الطلب الشغال */
    if (state.offer && incoming.id === String(state.offer.id) && incoming.kind === normalizeKind(state.offer.kind) && expiryAlive310(state.offer.expiresIn) > 0 && num(state.offer.fare, -1) >= 0 && !(num(state.offer.fare) > 0 && Math.round(num(state.offer.fare)) === 0) && num(state.offer.fare) <= 1e6) return { ok: true, duplicate: true, frozen: true, offer: state.offer, nextOffer: state.nextOffer }; /* r332 إعادة إرسال مصححة لبطارية ميتة كانت تُرد duplicate على عرض فاسد ثم يموت عند الشحن */
    if (state.nextOffer && incoming.id === String(state.nextOffer.id) && incoming.kind === normalizeKind(state.nextOffer.kind) && queuedAgeOk343(state.nextOffer.queuedAge) && expiryAlive310(state.nextOffer.expiresIn) > 0 && num(state.nextOffer.fare, -1) >= 0 && !(num(state.nextOffer.fare) > 0 && Math.round(num(state.nextOffer.fare)) === 0) && num(state.nextOffer.fare) <= 1e6) return { ok: true, duplicate: true, queued: true, frozen: true, offer: state.offer, nextOffer: state.nextOffer }; /* r332 نفس تصحيح المنتظر المجمّد */
    if (!state.nextOffer) { state.nextOffer = incoming; return { ok: true, queued: true, frozen: true, offer: state.offer ?? null, nextOffer: state.nextOffer }; } /* r324 عرض يوصل وبطارية ميتة وطلب شغال بلا حالي كان يترفض بدل ما يستنى منتظرًا مجمّدًا */
    { const staleDead340 = takeStaleQueued(state); if (staleDead340) { state.nextOffer = incoming; return { ok: true, queued: true, frozen: true, offer: state.offer ?? null, nextOffer: state.nextOffer, expiredQueued: staleDead340 }; } /* r342 منتظر فاسد/منتهي ببطارية ميتة كان يحجز الطابور ويقتل عرضًا حيًا */
      if (state.nextOffer && incoming.id === String(state.nextOffer.id) && incoming.kind === normalizeKind(state.nextOffer.kind) && !(num(state.nextOffer.fare, -1) >= 0 && !(num(state.nextOffer.fare) > 0 && Math.round(num(state.nextOffer.fare)) === 0) && num(state.nextOffer.fare) <= 1e6)) { const qa340 = validQueuedAge340(state.nextOffer.queuedAge); state.nextOffer = { ...incoming, queuedAge: qa340 > 90 ? 0 : qa340 }; return { ok: true, queued: true, corrected: true, frozen: true, offer: state.offer ?? null, nextOffer: state.nextOffer }; } }
    return { ok: false, reason: 'offer_queue_full', frozen: true, offer: state.offer ?? null, nextOffer: state.nextOffer, message: 'الموبايل فصل شحن' }; }
  const staleDup231 = (state.nextOffer && incoming.id === String(state.nextOffer.id) && incoming.kind === normalizeKind(state.nextOffer.kind) && queuedAgeOk343(state.nextOffer.queuedAge) && expiryAlive310(state.nextOffer.expiresIn) > 0) ? null : takeStaleQueued(state); /* r343 عمر سالب كان يمر duplicate حي */ /* r337 منتظر ميت إعادة إرساله كانت duplicate حي */ /* r310 تصحيح منتظر فاسد بنفس id يفضل على إبلاغ انتهائه */ /* r231 إعادة إرسال مكررة كانت تترك منتظرًا منتهيًا بلا إبلاغ */ if (state.activeJob && typeof state.activeJob === 'object' && incoming.id === String(state.activeJob.id) && incoming.kind === normalizeKind(state.activeJob.kind))
    { const dupQ349 = dropDupNext349(state, state.activeJob); if (sameOffer349(state.offer, state.activeJob)) state.offer = null; return { ok: true, duplicate: true, active: true, offer: state.offer ?? null, activeJob: state.activeJob, expiredQueued: staleDup231 ?? dupQ349 }; } /* r349 */ // إعادة إرسال نفس الطلب الشغال (retry مضيف) لا تخلق عرضًا شبحيًا قبولُه job_active
  // عرض معلّق لا يُبدَّل تحت صباع اللاعب أبدًا، حتى بنفس id (retry لا يمدد المهلة ولا يغيّر الأجرة)
  if (state.offer && expiryAlive310(state.offer.expiresIn) > 0 && incoming.id === String(state.offer.id) && incoming.kind === normalizeKind(state.offer.kind) && num(state.offer.fare, -1) >= 0 && !(num(state.offer.fare) > 0 && Math.round(num(state.offer.fare)) === 0) && num(state.offer.fare) <= 1e6) return { ok: true, duplicate: true, offer: state.offer, expiredQueued: staleDup231 }; /* r250 أجرة صفر قانونية كانت تُستبدل بمهلة كاملة تحت صباع اللاعب */ /* r247 إعادة إرسال مصححة فوق أجرة فاسدة مستعادة كانت ترفض duplicate ثم bad_offer يضيع الطلب */
  if (state.offer && incoming.id === String(state.offer.id) && incoming.kind === normalizeKind(state.offer.kind) && !(num(state.offer.fare, -1) >= 0 && !(num(state.offer.fare) > 0 && Math.round(num(state.offer.fare)) === 0) && num(state.offer.fare) <= 1e6)) state.offer = null; /* r231 */ // منتهي بلا tick لا يُرد duplicate ثم يضيع: يكمل لمسار الانتهاء تحت // id لكل نظام لوحده
  const staleFirst = staleDup231 ?? ((state.nextOffer && incoming.id === String(state.nextOffer.id) && incoming.kind === normalizeKind(state.nextOffer.kind)) ? null : takeStaleQueued(state)); /* r310 */ /* r241 منتظر منتهي كان يضيع بلا إبلاغ في مسارات غير المكررة */ // منتظر ميت >90ث يموت قبل فحص التكرار: إعادة إرساله لا تُرد duplicate ثم تضيع في أول tick
  if (state.nextOffer && incoming.id === String(state.nextOffer.id) && incoming.kind === normalizeKind(state.nextOffer.kind) && !(num(state.nextOffer.fare, -1) >= 0 && !(num(state.nextOffer.fare) > 0 && Math.round(num(state.nextOffer.fare)) === 0) && num(state.nextOffer.fare) <= 1e6)) { const qa249 = num(state.nextOffer.queuedAge, 0); state.nextOffer = { ...incoming, queuedAge: Number.isFinite(qa249) ? qa249 : 0 }; return { ok: true, queued: true, corrected: true, offer: state.offer, nextOffer: state.nextOffer, expiredQueued: staleFirst }; } /* r250 منتظر فاسد الأجرة كان يرد duplicate:queued فلا يُصحح أبدًا */
  if (state.nextOffer && incoming.id === String(state.nextOffer.id) && incoming.kind === normalizeKind(state.nextOffer.kind)) {
    if (state.offer && !(num(state.offer.expiresIn) > 0)) { const expiredCur = state.offer; state.offer = null; const p = promoteNextOffer(state); return { ok: true, duplicate: true, offer: state.offer, nextOffer: state.nextOffer, expired: expiredCur, promoted: p, expiredQueued: staleFirst }; } // retry منتظر وحالي منتهي: ترقية فورية لا بانر صفر ثانية
    return { ok: true, duplicate: true, queued: true, offer: state.offer, nextOffer: state.nextOffer, expiredQueued: staleFirst }; }
  if (state.offer && !(num(state.offer.expiresIn) > 0)) { const expiredCur = state.offer; state.offer = null; // حالي منتهي بلا tick: ينتهي ويُبلَّغ فورًا لا يقف الجديد منتظرًا وراه
    const p = promoteNextOffer(state);
    if (p) { state.nextOffer = incoming; return { ok: true, queued: true, offer: state.offer, nextOffer: state.nextOffer, expired: expiredCur, promoted: p, expiredQueued: staleFirst }; }
    if (state.nextOffer) return { ok: false, reason: 'offer_queue_full', offer: null, nextOffer: state.nextOffer, expired: expiredCur, expiredQueued: staleFirst }; /* r256 منتظر محجوب بطلب شغال: الجديد لا يبقى حاليًا غير قابل للقبول */
    state.offer = incoming; return { ok: true, offer: state.offer, expired: expiredCur, expiredQueued: staleFirst }; }
  if (state.offer) { // ضغط شغلانات متزامنة جزء من اللعب: واحد يستنى بدل ما يضيع بصمت
    const staleQ = takeStaleQueued(state); // منتظر ميت >90ث لا يحجز الطابور ولا يرفض الجديد
    if (state.nextOffer) return { ok: false, reason: 'offer_queue_full', offer: state.offer, nextOffer: state.nextOffer, expiredQueued: staleQ ?? staleFirst };
    if (staleQ) { state.nextOffer = incoming; return { ok: true, queued: true, offer: state.offer, nextOffer: state.nextOffer, expiredQueued: staleQ ?? staleFirst }; }
    state.nextOffer = incoming;
    return { ok: true, queued: true, offer: state.offer, nextOffer: state.nextOffer, expiredQueued: staleFirst };
  }
  if (state.nextOffer) { // منتظر قديم (بطارية ميتة منعت ترقيته): الجديد لا يقفز فوقه أبدًا
    const stale = takeStaleQueued(state);
    if (stale || staleFirst) { if (plain(state.activeJob)) { state.nextOffer = incoming; return { ok: true, queued: true, offer: null, nextOffer: state.nextOffer, expiredQueued: stale ?? staleFirst }; } state.offer = incoming; return { ok: true, offer: state.offer, expiredQueued: stale ?? staleFirst }; } // منتظر عدى 90ث يموت ويُبلَّغ، لا يترقّى /* r256 عرض جديد أثناء طلب شغال يستنى منتظرًا لا حاليًا غير قابل للقبول ينتهي */
    if (!promoteNextOffer(state)) return { ok: false, reason: 'offer_queue_full', offer: null, nextOffer: state.nextOffer };
    state.nextOffer = incoming;
    return { ok: true, queued: true, offer: state.offer, nextOffer: state.nextOffer };
  }
  if (plain(state.activeJob)) { state.nextOffer = incoming; return { ok: true, queued: true, offer: null, nextOffer: state.nextOffer, expiredQueued: staleFirst }; } /* r256 عرض أثناء طلب شغال يستنى، مهلته لا تمشي وهو مستحيل القبول */
  state.offer = incoming; // العرض لا يطمس inbox الرسائل/الدليفري: شارتها من offer.kind في HUD
  return { ok: true, offer: state.offer, expiredQueued: staleFirst };
}
function clearOfferNotice() { /* العرض منفصل عن inbox: حسمه لا يمسح رسائل ما اتقرتش */ }
function promoteNextOffer(state) { if (state.offer) return null; /* r310 ترقية فوق عرض حالي كانت تطمسه صامتًا عند إنهاء طلب */ // ساعة العرض التالي تبدأ لحظة ترقيته
  if (state.nextOffer && !plain(state.nextOffer)) { state.nextOffer = null; return null; } // r70 منتظر فاسد لا يرمي بعد تعديل الحالة
  if (!state.nextOffer || batteryDead(state)) return null;
  if (dropDupNext349(state, state.activeJob)) return null; /* r349 منتظر بنفس هوية الشغال لا يترقّى */
  if (plain(state.activeJob) && !jobFinished343(state.activeJob)) return null; /* r256 منتظر لا يترقى وطلب شغال فينتهي وهو غير قابل للقبول */
  if (isInf310(state.nextOffer.queuedAge) || (state.nextOffer.queuedAge !== undefined && !Number.isFinite(num(state.nextOffer.queuedAge))) || num(state.nextOffer.queuedAge,0) < 0 || num(state.nextOffer.queuedAge,0) > 90) return null; /* r337 عمر انتظار فاسد/سالب صريح كان يتصفر ويبعث منتظرًا ميتًا */ /* r310 عمر انتظار '1e999' كان يترقّى بعمر صفر */
  if (storedKey(state.nextOffer.id) === null || !(num(state.nextOffer.fare, -1) >= 0 && !(num(state.nextOffer.fare) > 0 && Math.round(num(state.nextOffer.fare)) === 0) && num(state.nextOffer.fare) <= 1e6)) return null; /* r310 منتظر بلا هوية/أجرة فاسدة كان يترقّى والقبول يخترع هوية */ /* r291 عمر انتظار Infinity كان يتصفر في الترقية ويبعث منتظرًا ميتًا */ // سقف انتظار 90ث في كل المسارات لا tick بس
  state.nextOffer = thaw(state.nextOffer); // منتظر مجمّد/مقفول الخصائص يُستنسخ قبل تطبيع مهلته
  state.nextOffer.expiresIn = expiryAlive310(state.nextOffer.expiresIn); /* r300 مهلة منتظر Infinity تتشبع لا تموت */
  if (state.nextOffer.expiresIn <= 0) return null; // r77 لا تبخير صامت: يفضل مكانه عشان takeStaleQueued يبلّغ المضيف بانتهائه
  state.nextOffer.expiresIn = Math.max(3, state.nextOffer.expiresIn); /* r296 ترقية بمهلة شبه صفرية كانت تموت قبل ما اللاعب يلحق يقبل: أرضية 3ث في الترقية نفسها لا الإحياء بس */
  state.offer = state.nextOffer; state.nextOffer = null; state.offer.queuedAge = 0; /* r291 عمر الانتظار كان يفضل بعد الترقية فيقتل العرض بعد تنزيله منتظرًا */ // بلا طمس inbox
  return state.offer;
}
function takeStaleQueued(state){ if(state.nextOffer && (isInf310(state.nextOffer.queuedAge) || (state.nextOffer.queuedAge !== undefined && !Number.isFinite(num(state.nextOffer.queuedAge))) || num(state.nextOffer.queuedAge,0) < 0 /* r337 */ || storedKey(state.nextOffer.id)===null || !(num(state.nextOffer.fare,-1)>=0 && !(num(state.nextOffer.fare)>0 && Math.round(num(state.nextOffer.fare))===0) && num(state.nextOffer.fare)<=1e6) /* r310 منتظر فاسد يُبلَّغ لا يترقّى */ || num(state.nextOffer.queuedAge,0)>90 /* r285 عمر انتظار Infinity كان يتصفر ويرجع عتيقًا للحياة */ || !(expiryAlive310(state.nextOffer.expiresIn)>0))){ const q=state.nextOffer; state.nextOffer=null; return q; } return null; } // منتهي المهلة يموت ويُبلَّغ لا يتبخر ويكذب queue_full
export function tickOffer(state, seconds) {
  let elapsed = secs(seconds);
  if (!isState(state)) return { ok: false, reason: 'no_state', expiredQueued: null };
  if (!Object.isExtensible(state) || stateLocked(state, ['offer', 'nextOffer'])) return { ok: false, reason: 'bad_state', expiredQueued: null }; // حالة مجمّدة/مقفولة: انتهاء العرض يكتب offer فيرمي، حارس زي setOffer/respondOffer
  try { if (state.offer && !plain(state.offer)) state.offer = null; if (state.nextOffer && !plain(state.nextOffer)) state.nextOffer = null;
    if (state.offer) state.offer = thaw(state.offer); if (state.nextOffer) state.nextOffer = thaw(state.nextOffer); } catch { return { ok: false, reason: 'bad_state', expiredQueued: null }; } // عرض مجمّد يُستنسخ قبل التعديل فلا يرمي
  if (batteryDead(state) && state.offer) { // r85 عرض حالي لا يموت والموبايل ميت وهو غير قابل للرد أصلًا: عدّاده يقف وعمر المنتظر بس يمشي
    const stale324 = takeStaleQueued(state); if (stale324) return { ok: true, remaining: expiryAlive310(state.offer.expiresIn) /* r326 tick ميت كان يبلغ صفرا لعرض Infinity مجمد حي */, expiredQueued: stale324 }; /* r324 منتظر ميت بـInfinity كان يتبعث عند موت البطارية لأن العمر يتصفر قبل فحص stale */
    if (state.nextOffer) { state.nextOffer.queuedAge = validQueuedAge340(state.nextOffer.queuedAge) + elapsed;
      if (num(state.nextOffer.queuedAge, 0) > 90) { const q = state.nextOffer; state.nextOffer = null; return { ok: true, remaining: expiryAlive310(state.offer.expiresIn) /* r326 tick ميت كان يبلغ صفرا لعرض Infinity مجمد حي */, expiredQueued: q }; } }
    return { ok: true, remaining: expiryAlive310(state.offer.expiresIn) /* r326 tick ميت كان يبلغ صفرا لعرض Infinity مجمد حي */, expiredQueued: null }; } /* r241 عدّاد ميت مطبّع ومنتظر منتهي يموت ويُبلَّغ */
  let expiredQueued = null, expired = null, promoted = null, expiredPromoted = null;
  // أحداث بترتيبها الزمني: خطوة كبيرة (رجوع من خلفية) تعطي نفس نتيجة
  // تقسيمها خطوات صغيرة — المنتظر لا يموت بزمن لم يعشه بعد ترقيته.
  for (let guard = 0; guard < 4; guard++) {
    if (!state.offer) {
      if (state.nextOffer && plain(state.activeJob) && !jobFinished343(state.activeJob)) { const staleJob285 = takeStaleQueued(state); if (staleJob285) { expiredQueued = staleJob285; break; } /* r285 منتظر منتهي المهلة أثناء طلب شغال كان يحجز الطابور */ state.nextOffer.queuedAge = validQueuedAge340(state.nextOffer.queuedAge) + elapsed; if (num(state.nextOffer.queuedAge, 0) > 90) { expiredQueued = state.nextOffer; state.nextOffer = null; } break; } /* r256 عمر منتظر أثناء طلب شغال يمشي ويُبلَّغ انتهاؤه بعد 90ث لا يتجمد */
      if (state.nextOffer && !batteryDead(state)) {
        expiredQueued = takeStaleQueued(state); // عدى السقف قبل الخطوة: يموت
        if (expiredQueued) { elapsed = 0; break; }
        promoted = promoteNextOffer(state); // يترقّى الآن وباقي الزمن يمشي على مهلته: خطوة كبيرة = تقسيمها
        if (!promoted || elapsed <= 0) break;
        continue;
      }
      if (state.nextOffer) { const staleQ242 = takeStaleQueued(state); if (staleQ242) { expiredQueued = staleQ242; break; } // r242 منتظر منتهي في موبايل ميت بلا عرض حالي كان لا يُبلَّغ حتى 90ث
        // ميتة: عمر الانتظار يمشي وسقفه 90ث
        state.nextOffer.queuedAge = validQueuedAge340(state.nextOffer.queuedAge) + elapsed;
        if (num(state.nextOffer.queuedAge, 0) > 90) { expiredQueued = state.nextOffer; state.nextOffer = null; }
      }
      break;
    }
    state.offer.expiresIn = state.offer.expiresIn === Infinity || (typeof state.offer.expiresIn === 'string' && +state.offer.expiresIn === Infinity) ? 120 : Number.isFinite(num(state.offer.expiresIn)) ? Math.min(120, Math.max(0, num(state.offer.expiresIn))) : 0; /* r300 مهلة Infinity تتشبع 120 لا صفر */
    if (state.nextOffer) state.nextOffer.queuedAge = validQueuedAge340(state.nextOffer.queuedAge); /* r342 */ /* r300 عمر انتظار Infinity كان يتصفر فيبعث منتظرًا ميتًا */
    const wait = Math.min(elapsed, Math.max(0, state.offer.expiresIn));
    if (state.nextOffer) { state.nextOffer.queuedAge = validQueuedAge340(state.nextOffer.queuedAge) + wait;
      if (num(state.nextOffer.queuedAge, 0) > 90 && state.offer.expiresIn - wait > 0) { expiredQueued = state.nextOffer; state.nextOffer = null; } } // منتظر يموت عند 90 حتى والحالي حي، ويُبلَّغ لا يحجز الطابور
    state.offer.expiresIn -= wait; elapsed -= wait;
    if (state.offer.expiresIn > 0) break;
    if (!expired) expired = state.offer; else expiredPromoted = state.offer; // الأول والمرقّى المنتهي بعده، المضيف يعرف الاتنين
    state.offer = null; clearOfferNotice(state, expired);
    if (state.nextOffer && num(state.nextOffer.queuedAge, 0) > 90) { expiredQueued = state.nextOffer; state.nextOffer = null; }
    { const dup349 = dropDupNext349(state, expiredPromoted ?? expired); if (dup349 && !expiredQueued) expiredQueued = dup349; } promoted = promoteNextOffer(state); if (!promoted && !expiredQueued) expiredQueued = takeStaleQueued(state); /* r349 */ /* r337 منتظر فاسد كان يفضل بلا إبلاغ لحد tick تاني */ // الترقية لحظة الانتهاء، لا بعد الباقي
    if (!promoted && state.nextOffer && elapsed > 0) { // ترقية ممنوعة بالموت: باقي الزمن عمر انتظار لا يضيع
      state.nextOffer.queuedAge = validQueuedAge340(state.nextOffer.queuedAge) + elapsed;
      if (num(state.nextOffer.queuedAge, 0) > 90) { expiredQueued = state.nextOffer; state.nextOffer = null; } }
    if (elapsed <= 0 || !promoted) break;
    // باقي زمن بعد الانتهاء يطبق على العرض المرقّى في اللفة الجاية
  }
  if (expired) return { ok: true, expired, expiredPromoted, promoted: promoted ?? state.offer, expiredQueued };
  if (promoted) return { ok: true, promoted, remaining: promoted.expiresIn, expiredQueued };
  if (!state.offer) return { ok: false, reason: 'no_offer', expiredQueued };
  return { ok: true, remaining: state.offer.expiresIn, expiredQueued };
}
// expectedId اختياري: المضيف يمرر id العرض المعروض، فالضغطة المزدوجة لا تحسم العرض المرقّى التالي بالغلط (رفض مزدوج كان يرفض التالي)
export function respondOffer(state, accept, expectedId = null, expectedKind = null) { // نوع متوقع: id واحد لكل نظام، ضغطة متأخرة لا تقبل عرض نظام تاني بنفس الرقم
  if (!isState(state) || !Object.isExtensible(state) || stateLocked(state, ['offer', 'nextOffer', 'activeJob'])) return { ok: false, reason: 'bad_state' }; // حالة مجمّدة/مقفولة لا ترمي عند الحسم
  if (typeof accept !== 'boolean') return { ok: false, reason: 'bad_accept', offer: state.offer ?? null }; // 'false' نصية truthy كانت تقبل العرض عكس قصد المضيف
  if (!plain(state.offer)) { try { state.offer = null; } catch {} return { ok: false, reason: 'no_offer' }; }
  if (expectedId !== null && expectedId !== undefined && escapeId(expectedId) !== state.offer.id && expectedId !== state.offer.id)
    return { ok: false, reason: 'stale_offer', offer: state.offer }; // ضغطة على عرض قديم لا تمس الحالي
  if (expectedKind && normalizeKind(expectedKind) !== normalizeKind(state.offer.kind)) /* r256 'Delivery' متوقعة كانت ترفض عرض دليفري حيًا كأنه stale */
    return { ok: false, reason: 'stale_offer', offer: state.offer }; // job انتهى وdelivery بنفس id ترقّى: ضغطة job لا تقبل delivery
  if (batteryDead(state)) return { ok: false, reason: 'battery_dead', message: 'الموبايل فصل شحن' }; /* r330 رد مرفوض ببطارية ميتة كان يعدّل العرض المجمّد بالتطبيع قبل الفحص */
  if (accept && plain(state.activeJob) && !jobFinished343(state.activeJob)) return { ok: false, reason: 'job_active', offer: state.offer, activeJob: state.activeJob, message: 'عندك طلب شغال — خلّصه الأول أو ارفض العرض ده' }; /* r330 قبول مرفوض لطلب شغال لا يعدّل العرض */
  state.offer = thaw(state.offer); // عرض مجمّد/مقفول الخصائص من المضيف لا يرمي عند الحسم
  { const o = state.offer; // حقول حفظ فاسدة لا تدخل الطلب النشط: kind غريب/نص مفقود/مسافات سالبة أو ضخمة/وجهة غير نصية
    o.kind = normalizeKind(o.kind);
    o.id = storedKey(o.id); if (o.id === null && batteryDead(state)) return { ok: false, reason: 'battery_dead', message: 'الموبايل فصل شحن' }; /* r326 رد على عرض بلا id وموبايل ميت كان يمسح العرض والمنتظر بدل التجميد */ if (o.id === null) { const bad310 = state.offer; state.offer = null; const p310 = promoteNextOffer(state); return { ok: false, reason: 'bad_offer', expired: true, accepted: false, offer: bad310, promoted: p310, expiredQueued: p310 ? null : takeStaleQueued(state) }; } /* r310 قبول كان يخترع هوية لعرض شبحي بلا id */
    o.text = clip(typeof o.text === 'string' && trimSlice(o.text) ? trimSlice(o.text) : (o.kind === 'delivery' ? 'طلب دليفري جديد' : 'شغلانة جديدة'), 140);
    for (const k of ['pickupM', 'tripM', 'etaMin']) { const v = num(o[k]); if (o[k] === Infinity || (typeof o[k] === 'string' && +o[k] === Infinity)) o[k] = 1e6; else if (Number.isFinite(v) && v >= 0) o[k] = Math.min(1e6, v); else delete o[k]; } /* r330 Infinity مسافة كانت تُحذف عند القبول وتتشبع عند الإرسال */
    if (typeof o.dest === 'string' && trimSlice(o.dest)) o.dest = clip(trimSlice(o.dest), 60); else delete o.dest; if (typeof o.dirArrow === 'string' && o.dirArrow.trim()) o.dirArrow = clip(o.dirArrow.trim(), 4); else delete o.dirArrow; } /* r231 dirArrow فاسد كان ينتقل كاملًا للطلب النشط ويضخم الحفظ */
  if (state.activeJob && !plain(state.activeJob)) state.activeJob = null; // طلب نشط junk/مصفوفة لا يحبس القبول للأبد
  state.offer.expiresIn = expiryAlive310(state.offer.expiresIn); /* r310 مهلة Infinity في الرد كانت تصير صفرًا وتمسح العرض */
  if (batteryDead(state)) return { ok: false, reason: 'battery_dead', message: 'الموبايل فصل شحن' }; /* r242 عرض مجمّد بأجرة فاسدة كان يُمسح قبل فحص الموت */
  const fareNum = num(state.offer.fare);
  if (!Number.isFinite(fareNum) || fareNum < 0 || fareNum > 1e6 || (fareNum > 0 && Math.round(fareNum) === 0)) { const bad = state.offer; state.offer = null; const p = promoteNextOffer(state); return { ok: false, reason: 'bad_offer', expired: true, accepted: false, offer: bad, promoted: p, expiredQueued: p ? null : takeStaleQueued(state) }; /* r302 أجرة فاسدة كانت تمسح العرض بلا حدث نهائي فيفضل مرشح المضيف معلقًا */ } // أجرة سالبة من حفظ مسترجع لا تولّد طلبًا بأجرة -500
  state.offer.fare = Math.round(fareNum);
  if (batteryDead(state)) return { ok: false, reason: 'battery_dead', message: 'الموبايل فصل شحن' }; /* r241 فحص الانتهاء قبل الموت كان يمسح العرض المجمّد */
  if (state.offer.expiresIn <= 0) { const expired = state.offer; state.offer = null; clearOfferNotice(state, expired); const p = promoteNextOffer(state); return { ok: false, reason: 'offer_expired', expired, promoted: p, expiredQueued: p ? null : takeStaleQueued(state) }; }
  if (batteryDead(state)) return { ok: false, reason: 'battery_dead', message: 'الموبايل فصل شحن' }; // r85 رفض كمان لا يتحسم من موبايل ميت: العرض مجمّد لحد الشحن
  if (plain(state.activeJob) && jobFinished343(state.activeJob)) state.activeJob = null; // منتهي لا يحبس القبول هنا كما في setOffer
  if (accept && plain(state.activeJob)) return { ok: false, reason: 'job_active', offer: state.offer, activeJob: state.activeJob, message: 'عندك طلب شغال — خلّصه الأول أو ارفض العرض ده' }; // قبول تاني كان بيطمس الطلب الشغال بصمت ويضيّع أجرته؛ العرض يفضل لحد مهلته أو الرفض
  const offer = state.offer; state.offer = null; clearOfferNotice(state, offer); // مرة واحدة: ضغطة تانية لا تكرر القبول
  if (accept) state.activeJob = { id: offer.id, kind: offer.kind, text: offer.text, fare: offer.fare, stage: 'pickup', since: Date.now(),
    ...(offer.pickupM !== undefined ? { pickupM: offer.pickupM } : {}), ...(offer.tripM !== undefined ? { tripM: offer.tripM } : {}),
    ...(offer.dest ? { dest: offer.dest } : {}), ...(offer.etaMin !== undefined ? { etaMin: offer.etaMin } : {}), ...(offer.dirArrow ? { dirArrow: offer.dirArrow } : {}) }; // etaMin/dirArrow كانا بيضيعا عند القبول // طلب حي يفضل باين في التطبيق لحد ما المضيف يقدّم مرحلته
  const dup349 = dropDupNext349(state, offer); const p = promoteNextOffer(state); return { ok: true, accepted: !!accept, offer, promoted: p, expiredQueued: dup349 ?? (p ? null : takeStaleQueued(state)) }; /* r349 قبول/رفض كان يترك منتظرًا مكررًا يُقبل تاني */
}

// مصير مشوار مستعاد من الحفظ (لعب حي r154/r155: هدف أم كريم ظهر
// مقبولًا بلا بانر قبول/رفض). الراكب لسه ما ركبش (offer/pickup) =
// عرض لازم يتشاف ويتقبل أو يترفض صراحة؛ الراكب راكب فعلًا (dropoff)
// بس هو اللي يفضل طلبًا نشطًا، لأنه اتقبل وركب قبل الحفظ.
export function restoredTripDisposition(phase) {
  return normalizeStage340(phase) === 'dropoff' ? 'active' : 'offer'; /* r352 'Dropoff' كانت ترجع بانر قبول لراكب راكب */
}

// يوم جديد: تصفير المبعوت وضبط حاجة اليوم (المضيف يقرر الرقم من الاقتصاد).
export function rolloverDay(state, need = 0, dayKey = null) {
  if (!isState(state)) return { ok: false, reason: 'no_state' };
  if (!Object.isExtensible(state)) return { ok: false, reason: 'bad_state' };
  if (!(need===Infinity||(typeof need==='string'&&+need===Infinity)) && (!Number.isFinite(num(need)) || num(need) < 0)) return { ok: false, reason: 'bad_need' }; // NaN/سالب لا يصفّر مبعوت يوم مدفوع ولا يحيي طلباته
  if (safeKey(dayKey) === null) return { ok: false, reason: 'bad_day' }; // r67 بلا مفتاح يوم: تكرار النداء كان يحيي المدفوع ويضاعف الحاجة
  const key = dayKey === null || dayKey === undefined ? null : safeKey(dayKey); // رقم ونص لنفس اليوم يوم واحد
  const seen = [...new Set([...(Array.isArray(state.rolloverDays)?state.rolloverDays.slice(-512).map(storedKey).filter(Boolean):[]), ...(storedKey(state.lastRolloverDay)?[storedKey(state.lastRolloverDay)]:[])])]; // اتحاد المصدرين: يوم مدفوع لا يتحيي بحفظ مختلط؛ آخر 512 بس: قائمة فاسدة ضخمة لا تُهشّم كلها كل يوم
  if (key !== null && seen.includes(key))
    return { ok: true, duplicate: true, familyNeed: state.familyNeed }; // رجوع ساعة d2→d1→d2 لا يحيي مدفوعًا
  if (stateLocked(state, ['lastRolloverDay', 'rolloverDays', 'familySentToday', 'familyNeed', 'inbox', 'unread', 'history'])) return { ok: false, reason: 'bad_state' }; // مقفولة: رفض قبل أي تصفير جزئي
  sanitize(state); box(state,'history',{}); state.history.family = []; // سجل امبارح يموت عند اليوم الجديد لا عند الإرسال
  if (key !== null) { state.lastRolloverDay = key; state.rolloverDays = [...seen, key].slice(-512); /* r310 ذاكرة أيام 31 كانت تُحيي يومًا مدفوعًا بعد 32 يوم */ }
  state.familySentToday = 0;
  const unpaid = needMoney343(state.familyNeed); /* r343 غير مدفوع Infinity كان يتصفر في الترحيل */ // familyNeed الباقي نفسه (الإرسال يصفّره) // غير مدفوع امبارح يترحّل لا يتلغي: عدم الدفع مش استراتيجية مثلى
  state.familyNeed = Math.min(1e9, needMoney343(need) + unpaid); /* r343 */ // r69 متبقي 0.4 يترحّل جنيهًا لا يتبخر
  if (state.inbox) delete state.inbox.family;
  if (state.unread) state.unread.family = 0;
  return { ok: true, familyNeed: state.familyNeed };
}

// المضيف يقدّم مرحلة الطلب النشط: pickup→dropoff→done/cancelled (الأخيرتان يمسحان البطاقة ويُبلَّغان)
export function setJobStage(state, stage) {
  if (!isState(state)) return { ok: false, reason: 'no_state' };
  if (!Object.isExtensible(state) || stateLocked(state, ['activeJob','offer','nextOffer'])) return { ok: false, reason: 'bad_state' }; /* r285 done كان يمسح الطلب ثم يرمي على offer مقفول */
  stage = normalizeStage340(stage); /* r342 'Done'/'dropoff ' بحالة/مسافة */
  if (!['pickup','dropoff','done','cancelled'].includes(stage)) return { ok: false, reason: 'unknown_stage' }; /* r337 مرحلة مجهولة كانت تمسح الطلب قبل التحقق */
  if (!plain(state.activeJob) || jobFinished343(state.activeJob)) { const had337 = plain(state.activeJob); const fin349 = had337 ? state.activeJob : null; state.activeJob = null; const dup349 = dropDupNext349(state, fin349); const promoted337 = had337 ? promoteNextOffer(state) : null; return { ok: false, reason: 'no_active_job', promoted: promoted337, expiredQueued: dup349 ?? (promoted337 ? null : (had337 ? takeStaleQueued(state) : null)) }; } /* r349 */ /* r337 مسح طلب منتهي كان يسيب المنتظر بلا ترقية */
  const job = state.activeJob;
  const cur = ['pickup','dropoff'].includes(liveStage343(job)) ? liveStage343(job) : 'pickup'; try { if (job.stage !== cur) job.stage = cur; } catch {} /* r343 'Dropoff' تتطبع ولا ترجع pickup */
  if (stage !== 'done' && stage !== 'cancelled' && ['pickup','dropoff'].indexOf(stage) < ['pickup','dropoff'].indexOf(cur))
    return { ok: false, reason: 'stage_regression', job, stage: cur }; // مرحلة لا ترجع لورا
  if (stage === 'done' || stage === 'cancelled') { const dup349 = dropDupNext349(state, job); state.activeJob = null; const promoted = promoteNextOffer(state); return { ok: true, job, stage, promoted, expiredQueued: dup349 ?? (promoted ? null : takeStaleQueued(state)) }; } /* r349 إنهاء كان يرقّي مكرر نفس الطلب فيُقبل مرتين */ /* r256 إنهاء الطلب يرقّي المنتظر فورًا لا يستنى tick */
  try { job.stage = stage; } catch { state.activeJob = { ...job, stage }; return { ok: true, job: state.activeJob, stage }; } // طلب مجمّد يُستنسخ لا يرمي
  return { ok: true, job, stage };
}

// زرع طلب مستعاد من حفظ المضيف بلا onOffer: شريط الطلب والإلغاء وأصوات المراحل تعيش بعد reload
export function restoreJob(state, job = {}) {
  if (!isState(state) || !Object.isExtensible(state) || stateLocked(state, ['activeJob', 'offer', 'nextOffer'])) return { ok: false, reason: 'bad_state' };
  if (!plain(job) || normalizeStage340(job.stage) === 'done' || normalizeStage340(job.stage) === 'cancelled') return { ok: false, reason: 'bad_job' }; /* r342 */ // طلب خلصان لا يُبعث حيًا
  if (safeKey(job.id) === null) return { ok: false, reason: 'bad_job' }; // بلا هوية صريحة: طلب شبحي يحبس قبول الحقيقي
  const fareRaw337 = get(job,'fare'); const fareR = (fareRaw337 === Infinity || (typeof fareRaw337 === 'string' && +fareRaw337 === Infinity)) ? 1e6 : num(fareRaw337); /* r337 أجرة طلب Infinity كانت تسقط مشوارًا جاريًا بينما العرض يتشبع */
  if (!Number.isFinite(fareR) || fareR < 0 || fareR > 1e6 || (fareR > 0 && Math.round(fareR) === 0)) return { ok: false, reason: 'bad_job' }; // أجرة مفقودة/سالبة لا تتغسل صفرًا
  const j = cleanSavedOffer(job); if (!j) return { ok: false, reason: 'bad_job' }; j.id = escapeId(job.id) ?? j.id; // r84 مدخل restoreJob خام زي setOffer لا مخزن: هوية قانونية واحدة فلا عرض شبحي/job_active
  if (plain(state.activeJob) && !jobFinished343(state.activeJob)) {
    if (sameOffer349(state.activeJob, j)) /* r352 id رقمي 5 مقابل '5' كان job_active بدل duplicate */
      return { ok: true, duplicate: true, job: state.activeJob }; // retry نفس الطلب: لا ترجيع مرحلة ولا طمس
    return { ok: false, reason: 'job_active', activeJob: state.activeJob }; // حفظ قديم لا يطمس طلبًا شغالًا بصمت
  }
  state.activeJob = { id: j.id, kind: j.kind, text: j.text, fare: Math.round(fareR),
    stage: normalizeStage340(job.stage) === 'dropoff' ? 'dropoff' : 'pickup', since: Number.isFinite(num(job.since)) ? Math.min(Date.now(), Math.max(0, num(job.since))) : Date.now(),
    ...(j.pickupM !== undefined ? { pickupM: j.pickupM } : {}), ...(j.tripM !== undefined ? { tripM: j.tripM } : {}),
    ...(j.dest ? { dest: j.dest } : {}), ...(j.etaMin !== undefined ? { etaMin: j.etaMin } : {}), ...(j.dirArrow ? { dirArrow: j.dirArrow } : {}) };
  if (state.offer && sameOffer349(state.offer, j)) state.offer = null; /* r352 */ /* r330 نوع بحالة أحرف مختلفة كان يبعث نفس الطلب شبحًا */
  let dupQ349 = null; if (state.nextOffer && sameOffer349(state.nextOffer, j)) /* r352 منتظر صالح كان يُسقط بهوية رقمية */ { dupQ349 = state.nextOffer; state.nextOffer = null; } /* r349 */
  let droppedQueued280 = null; if (state.offer) { if (state.nextOffer && !sameOffer349(state.nextOffer, state.offer)) droppedQueued280 = state.nextOffer; /* r352 */ /* r285 نفس id بنوع مختلف كان يبتلع منتظرًا صامتًا */ state.nextOffer = { ...state.offer, queuedAge: Number.isFinite(num(state.offer.queuedAge)) ? Math.max(0, num(state.offer.queuedAge)) : 0 }; state.offer = null; } /* r280 منتظر كان يتبخر صامتًا عند زرع طلب فوق عرض+منتظر */ /* r270 restoreJob نفس ثغرة العرض+المنتظر */ /* r264 عرض حالي فوق طلب مستعاد كان عدّاده يمشي وقبوله مستحيل job_active؛ ينتظر بلا حرق مهلته */
  const promoted = !state.offer ? promoteNextOffer(state) : null; // مسح الحالي الشبحي يرقّي المنتظر فورًا لا عالق بلا بانر لحد tick
  return { ok: true, job: state.activeJob, promoted, expiredQueued: droppedQueued280 ?? dupQ349 ?? (promoted ? null : takeStaleQueued(state)) };
}

// استعادة حالة محفوظة (JSON بعد إعادة تحميل) بلا فقدان ولا قيم فاسدة: كل حقل يُتحقق منه،
// والموبايل يبدأ مقفولًا، وdead تُشتق من البطارية لا من علم محفوظ كاذب.
function cleanSavedOffer(o) { /* r349 جيترات متداخلة رامية كانت ترمي من الاستعادة */
  if (!plain(o) || storedKey(get(o, 'id')) === null) return null;
  const kind = normalizeKind(get(o, 'kind'));
  const fareRaw349 = get(o, 'fare'), fareNum = num(fareRaw349), text349 = get(o, 'text'), exp349 = get(o, 'expiresIn');
  const out = {
    id: storedKey(get(o, 'id')), kind,
    text: clip(typeof text349 === 'string' && trimSlice(text349) ? trimSlice(text349) : (kind === 'delivery' ? 'طلب دليفري جديد' : 'شغلانة جديدة'), 140),
    fare: isInf310(fareRaw349) ? 1e6 : Number.isFinite(fareNum) ? (fareNum > 1e6 || (fareNum !== 0 && Math.round(fareNum) === 0) ? fareNum : Math.round(fareNum)) : null,
    expiresIn: isInf310(exp349) ? 120 : Number.isFinite(num(exp349)) ? Math.min(120, Math.max(0, num(exp349))) : 0,
    queuedAge: validQueuedAge340(get(o, 'queuedAge')),
  };
  for (const k of ['pickupM', 'tripM', 'etaMin']) { const raw349 = get(o, k), v = num(raw349); if (isInf310(raw349)) out[k] = 1e6; else if (Number.isFinite(v) && v >= 0) out[k] = Math.min(1e6, v); }
  const dest349 = get(o, 'dest'), dir349 = get(o, 'dirArrow');
  if (typeof dest349 === 'string' && trimSlice(dest349)) out.dest = clip(trimSlice(dest349), 60);
  if (typeof dir349 === 'string' && dir349.trim()) out.dirArrow = clip(dir349.trim(), 4);
  return out;
}
function restorePhoneStateInner349(saved, ageSec270 = 0) { /* r270 مهلة عرض محفوظ كانت تتجمد عبر reload فيتقبل عرض ميت من ساعات */
  const s = createPhoneState(plain(saved) ? saved : { wallet: 0, familyNeed: 0, battery: 0 }); /* r354 استعادة مصفوفة/null كانت تخترع 240 جنيه وبطارية 82% */
  if (!plain(saved)) { s.dead = true; return s; }
  if (get(saved,'wallet') == null) s.wallet = 0; if (get(saved,'familyNeed') == null) s.familyNeed = 0; if (get(saved,'battery') == null) /* r352 null من JSON لحالة NaN كانت تخترع مالًا وبطارية لعبة جديدة */ { s.battery = 0; s.dead = true; } // r149 undefined غياب لا افتراضي إنشاء // r67 استرجاع ناقص لا يخترع مالًا/حاجة/بطارية لعبة جديدة
  if (Array.isArray(saved.ledger)) { const out76 = []; for (let i = saved.ledger.length - 1, scanned = 0; i >= 0 && scanned < 8192 && out76.length < 8; i--, scanned++) { const x = saved.ledger[i]; if (plain(x) && typeof x.label === 'string' && x.label.trim() && Number.isFinite(num(x.delta))) { const d76 = Math.max(-1e9, Math.min(1e9, Math.round(num(x.delta)))); if (d76) out76.push({ label: clip(x.label.trim(), 60), delta: d76, ...(x.cash === false ? { cash: false } : {}) }); /* r85 علم غير النقدي يعيش الاسترجاع */ } } s.ledger = out76.reverse(); } // r76 فلترة قبل القص بمسح خلفي محدود: خردة ذيل لا تطرد قيدًا صالحًا // r70 قيد صفر بعد التقريب لا يحجز المحفظة // دفتر يعيش الاسترجاع زي ما HUD يعرضه
  s.familySentToday = Math.floor(sentMoney(saved.familySentToday));
  if (storedKey(saved.lastRolloverDay) !== null) s.lastRolloverDay = storedKey(saved.lastRolloverDay); // ضخم يُهشّم زي rolloverDay: خام 100k كان يضخّم كل حفظ بعده
  s.rolloverDays = (() => { const days = [...new Set((Array.isArray(saved.rolloverDays)?saved.rolloverDays.slice(-512).filter(x=>storedKey(x)!==null).map(storedKey):[]).filter(x=>x!==s.lastRolloverDay))].slice(-511); return s.lastRolloverDay ? [...days, s.lastRolloverDay] : days.slice(-512); /* r310 استعادة كانت تقص ذاكرة الأيام فتُحيي مدفوعًا */ })(); // مفتاح اليوم يعيش الحفظ: دفع البيت لا يتكرر بعد reload؛ آخر 512 بس من قائمة فاسدة ضخمة
  s.app = PHONE_APPS.includes(saved.app) ? saved.app : 'job';
  s.open = false; s.dead = s.battery <= 0.05;
  if (plain(saved.unread)) for (const ch of ['messages', 'delivery', 'family'])
    s.unread[ch] = isInf310(saved.unread[ch]) ? 999 /* r349 */ : Number.isFinite(num(saved.unread[ch])) ? Math.min(999, Math.max(0, Math.floor(num(saved.unread[ch])))) : 0; // r66
  if (plain(saved.inbox)) for (const ch of ['messages', 'delivery', 'family'])
    if (typeof saved.inbox[ch] === 'string' && saved.inbox[ch].trim()) s.inbox[ch] = clip(saved.inbox[ch].trim(), 140); // r66 مسافات فقط لا رسالة فاضية
  if (plain(saved.history)) for (const ch of ['messages', 'delivery', 'family'])
    if (Array.isArray(saved.history[ch])) s.history[ch] = saved.history[ch].slice(-50).filter(x => typeof x === 'string' && x.trim()).slice(-5).map(x => clip(x.trim(), 140)); // r66
  for (const ch of ['messages', 'delivery', 'family']) // r69 inbox بلا history: الرسالة القديمة تفضل في السجل لا تتمسح بأول جديدة
    if (s.inbox[ch] && s.history[ch].length === 0) s.history[ch] = [s.inbox[ch]];
  if (plain(saved.job)) s.job = { kind: normalizeKind(saved.job.kind) === 'delivery' ? 'delivery' : 'taxi',
    text: clip(typeof saved.job.text === 'string' && trimSlice(saved.job.text) ? trimSlice(saved.job.text) : 'راكب مستنيك', 140),
    fare: Math.min(1e6, Math.round(money(saved.job.fare))) };
  if (plain(saved.activeJob) && normalizeStage340(saved.activeJob.stage) !== 'done' && normalizeStage340(saved.activeJob.stage) !== 'cancelled'
      && safeKey(saved.activeJob.id) !== null && (isInf310(saved.activeJob.fare) || (Number.isFinite(num(saved.activeJob.fare)) && num(saved.activeJob.fare) >= 0
      && num(saved.activeJob.fare) <= 1e6 && !(num(saved.activeJob.fare) > 0 && Math.round(num(saved.activeJob.fare)) === 0)))) { /* r342 أجرة طلب Infinity كانت تموت صامتًا في الاستعادة و'Done' تُبعث حيًا */
    const j = cleanSavedOffer(saved.activeJob);
    s.activeJob = { id: j.id, kind: j.kind, text: j.text, fare: isInf310(saved.activeJob.fare) ? 1e6 : Math.round(num(saved.activeJob.fare)),
      stage: normalizeStage340(saved.activeJob.stage) === 'dropoff' ? 'dropoff' : 'pickup',
      since: Number.isFinite(num(saved.activeJob.since)) ? Math.min(Date.now(), Math.max(0, num(saved.activeJob.since))) : Date.now(),
      ...(j.pickupM !== undefined ? { pickupM: j.pickupM } : {}), ...(j.tripM !== undefined ? { tripM: j.tripM } : {}),
      ...(j.dest ? { dest: j.dest } : {}), ...(j.etaMin !== undefined ? { etaMin: j.etaMin } : {}), ...(j.dirArrow ? { dirArrow: j.dirArrow } : {}) };
  }
  s.offer = cleanSavedOffer(saved.offer);
  s.nextOffer = cleanSavedOffer(saved.nextOffer);
  const dropped332 = []; let age275 = 0; { const age270 = Math.min(86400, secs(ageSec270)); age275 = age270; /* r332 ساقطو الغياب يُجمعون من أول المحاكاة لا بعدها */
    if (age270 > 0 && s.offer && s.nextOffer && s.battery > 0.05 && !s.activeJob) {
      /* r300 ترتيب أحداث الغياب: الحالي يموت أولًا ثم المنتظر يعيش
         باقي العمر بمهلته، لا خصم العمر كاملًا من الاتنين فيُبعث ميت
         أو يُقتل حي. مثال: حالي 10ث ومنتظر عمره 80 ومهلته 30 وغياب
         25ث => المنتظر اترقى بعد 10 وعاش 15 فباقي له 15. */
      const curLife300 = Math.max(0, s.offer.expiresIn);
      if (age270 < curLife300) { s.offer.expiresIn -= age270; s.nextOffer.queuedAge += age270; }
      else {
        const queuedAtPromotion300 = s.nextOffer.queuedAge + curLife300;
        const afterPromotion300 = age270 - curLife300;
        dropped332.push(s.offer); s.offer = null;
        if (queuedAtPromotion300 > 90) { dropped332.push(s.nextOffer); s.nextOffer = null; }
        else { s.nextOffer.queuedAge = 0; { const rem336 = s.nextOffer.expiresIn - afterPromotion300; s.nextOffer.expiresIn = rem336 > 0 ? Math.max(3, rem336) : rem336; } /* r336 أرضية 3ث كانت تبعث منتظرًا ميتًا بعد غياب يوم */ /* r332 أرضية ترقية 3ث كانت مفقودة في محاكاة الغياب فالمنتظر يموت قبل ما اللاعب يلحق */ }
      }
    } else if (age270 > 0) { if (s.offer && s.battery > 0.05 && !s.activeJob) s.offer.expiresIn -= age270; if (s.nextOffer && s.battery > 0.05) { if (!s.offer && !s.activeJob) { s.nextOffer.expiresIn -= age270; if (num(s.nextOffer.queuedAge,0) <= 90) s.nextOffer.queuedAge = 0; } /* r337 منتظر عمره 100 كان يتصفر ويترقى بعد غياب */ else s.nextOffer.queuedAge += age270; } /* r336 منتظر وحده كان يترقّى لحظة الحفظ فمهلته تمشي في الغياب لا ترجع كاملة */ } /* r324 عمر غياب كان يقتل منتظرًا مجمّدًا ببطارية ميتة */
  } /* r275/r300 عرض مجمّد بموت بطارية لا يموت، ومنتظر لا يتحرق مرتين */
  if (s.offer && s.offer.expiresIn <= 0) { dropped332.push(s.offer); s.offer = null; } /* r332 استعادة كانت تسقط عروضًا منتهية بعمر الغياب بصمت والتركيب الأول يتجاهلها */ // منتهي يسقط أولًا: منتظر صالح بنفس id يترقّى لا يموت معاه
  const origQueued326 = s.nextOffer; /* r326 منتظر أصلي ميت كان يتصفر قبل droppedQueued فيضيع بلا إبلاغ */ if (s.nextOffer && (s.nextOffer.queuedAge > 90 || s.nextOffer.expiresIn <= 0)) { if (!dropped332.some(o => o.id === s.nextOffer.id && o.kind === s.nextOffer.kind)) dropped332.push(s.nextOffer); s.nextOffer = null; } /* r332 */
  const same = (a, b) => a && b && a.id === b.id && a.kind === b.kind;
  if (same(s.offer, s.activeJob)) s.offer = null; // إعادة إرسال نفس الطلب الشغال لا عرض شبحي
  if (same(s.nextOffer, s.offer) || same(s.nextOffer, s.activeJob)) s.nextOffer = null;
  if (s.activeJob && s.offer) { const dropped324 = origQueued326 && (origQueued326.id !== s.offer.id || origQueued326.kind !== s.offer.kind) ? origQueued326 : null; s.nextOffer = { ...s.offer, queuedAge: (Number.isFinite(num(s.offer.queuedAge)) ? Math.max(0, num(s.offer.queuedAge)) : 0) + (s.battery > 0.05 ? age275 : 0) }; s.offer = null; if (s.nextOffer.queuedAge > 90 || s.nextOffer.expiresIn <= 0) { const dead326 = s.nextOffer; s.nextOffer = null; dropped332.push(dead326); /* r342 منزّل ميت كان يضيع إبلاغه لو المنتظر الأصلي ساقط كمان */ if (!dropped324) Object.defineProperty(s, 'droppedQueued320', { value: dead326, enumerable: false, configurable: true }); } /* r326 عرض منزّل منتظرا بعمر100 كان يبقى شارة شبح فوق سقف90 */ if (dropped324) { if (!dropped332.some(o => o.id === dropped324.id && o.kind === dropped324.kind)) dropped332.push(dropped324); Object.defineProperty(s, 'droppedQueued320', { value: dropped324, enumerable: false, configurable: true }); } /* r343 ساقطان من مصدرين: الثاني كان يضيع إبلاغه */ } /* r324 استعادة طلب+عرض+منتظر كانت تسقط المنتظر الأصلي صامتًا وتضيف عمر الغياب للمجمّد الميت */ /* r310 استعادة طلب+عرض+منتظر كانت تسقط العرض الأقدم وتبقي المنتظر عكس restoreJob */ /* r275 تنزيل العرض كان يكتب فوق منتظر أصلي فيتبخر بلا إبلاغ: الأقدم في الانتظار يفضل */ /* r270 طلب شغال+عرض+منتظر: العرض الأقدم ياخد الانتظار بدل ما يتحرق وهو مستحيل القبول */ /* r264 حفظ فيه طلب شغال وعرض حالي: العرض ينتظر بدل ما يموت وهو مستحيل القبول */
  if (!s.offer && s.nextOffer) promoteNextOffer(s); // منتظر صالح يترقّى فورًا لا عالق بلا بانر
  { const live332 = [s.offer, s.nextOffer, s.activeJob].filter(Boolean); const dead332 = dropped332.filter(o => !live332.some(x => x.id === o.id && x.kind === o.kind)); if (dead332.length && !s.droppedQueued320) Object.defineProperty(s, 'droppedQueued320', { value: dead332[0], enumerable: false, configurable: true }); if (dead332.length > 1) Object.defineProperty(s, 'droppedOffers332', { value: dead332, enumerable: false, configurable: true }); } /* r332 كل ساقط بعمر الغياب يُبلَّغ لا أول واحد بس */
  return s;
}
export function restorePhoneState(saved, ageSec270 = 0) { try { return restorePhoneStateInner349(saved, ageSec270); } catch { return createPhoneState({ wallet: 0, familyNeed: 0, battery: 0 }); } } /* r349 جيتر رامٍ في حفظ متداخل كان يرمي من الاستعادة كلها */
