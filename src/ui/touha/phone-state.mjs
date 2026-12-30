// حالة موبايل البطل — منطق نقي قابل للاختبار، بلا DOM وبلا أصول خارجية.
export const PHONE_APPS = ['job', 'family', 'wallet', 'map', 'messages', 'delivery', 'settings'];

const money = v => Number.isFinite(v) ? Math.max(0, v) : 0;

export function createPhoneState(opts = {}) {
  const { wallet = 240, familyNeed = 180, battery = 0.82 } = (opts && typeof opts === 'object') ? opts : {};
  return {
    open: false,
    app: 'job',
    wallet: money(wallet),
    familyNeed: money(familyNeed),
    familySentToday: 0,
    battery: clamp01(battery),
    unread: { messages: 0, delivery: 0, family: 0 },
    job: { kind: 'taxi', text: 'راكب مستنيك', fare: 0 },
    offer: null, // عرض شغلانة/دليفري بمهلة: {id,kind,text,fare,expiresIn}
  };
}

export function clamp01(v) { return Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0)); }

export function openApp(state, app) {
  if (!state || typeof state !== 'object') return { ok: false, reason: 'no_state' };
  if (clamp01(state.battery) > 0.05) state.dead = false; // حفظ فاسد dead مع بطارية عالية لا يحبس الموبايل
  if ((state.dead || clamp01(state.battery) <= 0) && clamp01(state.battery) <= 0.05) { state.dead = true; state.open = false; return { ok: false, reason: 'battery_dead', message: 'الموبايل فصل شحن — اشحنه في العربية أو البيت لحد ما يعدي ٥٪' }; }
  if (!state.unread || typeof state.unread !== 'object') state.unread = { messages: 0, delivery: 0, family: 0 };
  if (!PHONE_APPS.includes(app)) return { ok: false, reason: 'unknown_app' };
  state.open = true;
  state.app = app;
  if (app in state.unread) state.unread[app] = 0;
  return { ok: true, app };
}

export function closePhone(state) { if (state && typeof state === 'object') state.open = false; return { ok: true }; }
export const batteryDead = state => clamp01(state?.battery) <= 0.05 && (!!state?.dead || clamp01(state?.battery) <= 0);

export function notify(state, channel, text = null) {
  if (!state || typeof state !== 'object') return { ok: false, reason: 'no_state' };
  if (!state.unread || typeof state.unread !== 'object') state.unread = { messages: 0, delivery: 0, family: 0 };
  if (!state.inbox || typeof state.inbox !== 'object') state.inbox = {};
  if (!Object.hasOwn(state.unread, channel)) return { ok: false, reason: 'unknown_channel' };
  if (typeof text === 'string' && text) state.inbox[channel] = text.slice(0, 140);
  if (!(state.open && state.app === channel)) state.unread[channel] += 1;
  return { ok: true, unread: state.unread[channel] };
}

// إرسال طلبات البيت: خصم كامل أو رفض صريح، لا خصم جزئي أبدًا.
export function sendFamilyNeeds(state) {
  if (!state || typeof state !== 'object') return { ok: false, reason: 'no_state', wallet: 0 };
  state.wallet = Math.floor(money(state.wallet));
  state.familySentToday = Math.floor(money(state.familySentToday));
  state.familyNeed = money(state.familyNeed);
  const need = Math.round(state.familyNeed);
  if (need === 0) return { ok: false, reason: 'nothing_needed', wallet: state.wallet };
  if (state.wallet < need) {
    return { ok: false, reason: 'insufficient_wallet', wallet: state.wallet, need,
             message: `المحفظة ${state.wallet} ج وطلبات البيت ${need} ج — اشتغل وردية كمان` };
  }
  state.wallet -= need;
  state.familySentToday += need;
  state.familyNeed = 0;
  return { ok: true, wallet: state.wallet, sent: need, message: 'طلبات البيت اتبعتت' };
}

export function drainBattery(state, seconds, opts = {}) {
  const { screenOn = true } = (opts && typeof opts === 'object') ? opts : {};
  if (!state || typeof state !== 'object') return 0;
  const rate = screenOn ? 0.00035 : 0.00005; // نسبة/ثانية، معايرة لعب لا قياس جهاز
  state.battery = clamp01(state.battery - Math.max(0, Number.isFinite(seconds) ? seconds : 0) * rate);
  if (state.battery <= 0) { state.open = false; state.dead = true; } // نفاد حقيقي: الشاشة تقفل، والشحن فوق 5% يرجعها
  return state.battery;
}

export function chargeBattery(state, seconds) {
  if (!state || typeof state !== 'object') return 0;
  state.battery = clamp01(state.battery + Math.max(0, Number.isFinite(seconds) ? seconds : 0) * 0.002);
  if (state.battery > 0.05) state.dead = false; // إحياء فوق ٥٪ بس
  return state.battery;
}

// قائمة طلبات بيت مفصلة: بنود سوق مصرية مجموعها = الحاجة بالضبط، بلا أصول خارجية.
export function familyBasket(need) {
  const total = Math.round(money(need));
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
  if (!state || typeof state !== 'object') return { ok: false, reason: 'no_state' };
  if (!offer || typeof offer !== 'object') return { ok: false, reason: 'bad_offer' };
  if (batteryDead(state)) return { ok: false, reason: 'battery_dead', message: 'الموبايل فصل شحن' };
  // عرض معلّق لا يُبدَّل تحت صباع اللاعب: نفس id تحديث صامت، وغيره يُرفض لحد ما يخلص
  if (state.offer && String(offer.id ?? '') !== state.offer.id) return { ok: false, reason: 'offer_pending', offer: state.offer };
  const sameOffer = !!state.offer;
  const kind = offer.kind === 'delivery' ? 'delivery' : 'job';
  state.offer = {
    id: String(offer.id ?? `${kind}-${Date.now()}`).slice(0, 64),
    kind,
    text: String(offer.text ?? (kind === 'delivery' ? 'طلب دليفري جديد' : 'شغلانة جديدة')).slice(0, 140),
    fare: Math.round(money(offer.fare)),
    expiresIn: Math.min(120, Math.max(5, Number.isFinite(offer.expiresIn) ? offer.expiresIn : 30)),
  };
  if (!sameOffer) notify(state, kind === 'delivery' ? 'delivery' : 'messages', state.offer.text);
  return { ok: true, offer: state.offer };
}
export function tickOffer(state, seconds) {
  if (!state?.offer) return { ok: false, reason: 'no_offer' };
  if (!Number.isFinite(state.offer.expiresIn)) state.offer.expiresIn = 0; // مهلة فاسدة تنتهي، لا تعيش للأبد
  state.offer.expiresIn -= Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  if (state.offer.expiresIn <= 0) {
    const expired = state.offer; state.offer = null;
    return { ok: true, expired };
  }
  return { ok: true, remaining: state.offer.expiresIn };
}
export function respondOffer(state, accept) {
  if (!state || typeof state !== 'object') return { ok: false, reason: 'no_state' };
  if (!state.offer) return { ok: false, reason: 'no_offer' };
  if (!Number.isFinite(state.offer.expiresIn) || state.offer.expiresIn <= 0) { const expired = state.offer; state.offer = null; return { ok: false, reason: 'offer_expired', expired }; }
  if (accept && batteryDead(state)) return { ok: false, reason: 'battery_dead', message: 'الموبايل فصل شحن' };
  const offer = state.offer; state.offer = null; // مرة واحدة: ضغطة تانية لا تكرر القبول
  return { ok: true, accepted: !!accept, offer };
}

// يوم جديد: تصفير المبعوت وضبط حاجة اليوم (المضيف يقرر الرقم من الاقتصاد).
export function rolloverDay(state, need = 0) {
  if (!state || typeof state !== 'object') return { ok: false, reason: 'no_state' };
  state.familySentToday = 0;
  state.familyNeed = money(need);
  return { ok: true, familyNeed: state.familyNeed };
}
