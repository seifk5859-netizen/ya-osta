// حالة موبايل البطل — منطق نقي قابل للاختبار، بلا DOM وبلا أصول خارجية.
export const PHONE_APPS = ['job', 'family', 'wallet', 'map', 'messages', 'delivery', 'settings'];

const num = v => Number.isFinite(v) ? v : (typeof v === 'string' && v.trim() !== '' && Number.isFinite(+v) ? +v : NaN); // حفظ نصي يُحلَّل لا ينهار
const money = v => Number.isFinite(num(v)) ? Math.max(0, num(v)) : 0;
const clip = (t,n) => [...t].slice(0,n).join(''); // قص بنقاط كود: إيموجي لا يتقطع نصف surrogate
const secs = v => v === Infinity ? 1e6 : Number.isFinite(num(v)) ? Math.max(0, num(v)) : 0; // ثواني نصية من حفظ تُحلَّل
function sanitize(state){ if(!state.unread||typeof state.unread!=='object') state.unread={messages:0,delivery:0,family:0}; if(!state.inbox||typeof state.inbox!=='object') state.inbox={}; }

let offerSeq = 0;
export function createPhoneState(opts = {}) {
  const { wallet = 240, familyNeed = 180, battery = 0.82 } = (opts && typeof opts === 'object') ? opts : {};
  return {
    open: false,
    app: 'job',
    wallet: money(wallet),
    familyNeed: money(familyNeed),
    familySentToday: 0,
    battery: clamp01(battery), dead: clamp01(battery) <= 0.05, // 1-5% لاتش ميت من الإنشاء، لا موبايل يفتح بلا شحن // صفر لاتش: شحن جزئي لحد ٥٪ لا يفتح
    unread: { messages: 0, delivery: 0, family: 0 },
    job: { kind: 'taxi', text: 'راكب مستنيك', fare: 0 },
    inbox: {}, history: { messages: [], delivery: [], family: [] }, // سجل آخر رسائل: نص واحد كان بيتمسح باللي بعده
    // مهيأ من الأول: قراءة phone.inbox.messages قبل أول notify لا تقع
    offer: null, // عرض شغلانة/دليفري بمهلة: {id,kind,text,fare,expiresIn,pickupM?,tripM?,dest?,etaMin?}
    activeJob: null, // طلب مقبول حي: {id,kind,text,fare,stage:'pickup'|'dropoff',since,pickupM?,tripM?,dest?} — القبول لا يموت بصمت
    nextOffer: null, // عرض تالٍ واحد يستنى حسم الحالي، وساعته تبدأ عند الترقية
  };
}

export function clamp01(v) { return Math.min(1, Math.max(0, Number.isFinite(num(v)) ? num(v) : 0)); }

export function openApp(state, app) {
  if (!state || typeof state !== 'object') return { ok: false, reason: 'no_state' };
  if (!Object.isExtensible(state)) return { ok: false, reason: 'bad_state' };
  if (clamp01(state.battery) > 0.05) state.dead = false; // حفظ فاسد dead مع بطارية عالية لا يحبس الموبايل
  if (clamp01(state.battery) <= 0.05) { state.dead = true; state.open = false; return { ok: false, reason: 'battery_dead', message: 'الموبايل فصل شحن — اشحنه في العربية أو البيت لحد ما يعدي ٥٪' }; }
  if (!state.unread || typeof state.unread !== 'object') state.unread = { messages: 0, delivery: 0, family: 0 };
  if (!PHONE_APPS.includes(app)) return { ok: false, reason: 'unknown_app' };
  state.open = true;
  state.app = app;
  if (app in state.unread) state.unread[app] = 0;
  return { ok: true, app };
}

export function closePhone(state) { if (state && typeof state === 'object') state.open = false; return { ok: true }; }
export const batteryDead = state => clamp01(state?.battery) <= 0.05; // لاتش 5%: أي بطارية ≤5% ميتة لحد شحن فوقها، dead وحدها لا تحبس عالية

export function notify(state, channel, text = null) {
  if (!state || typeof state !== 'object') return { ok: false, reason: 'no_state' };
  if (!state.unread || typeof state.unread !== 'object') state.unread = { messages: 0, delivery: 0, family: 0 };
  if (!state.inbox || typeof state.inbox !== 'object') state.inbox = {};
  if (!['messages','delivery','family'].includes(channel)) return { ok: false, reason: 'unknown_channel' }; // قائمة بيضاء: مفتاح ملوث في unread لا يخلق قناة
  if (batteryDead(state)) return { ok: false, reason: 'battery_dead' }; // ميت: لا badge على زر الشحن بلا محتوى يُقرأ
  state.unread[channel] = Number.isFinite(num(state.unread[channel])) ? Math.max(0, Math.floor(num(state.unread[channel]))) : 0; // شارة نصية '7' تُحلَّل لا تتمسح // حفظ فاسد NaN لا يجمّد الشارة
  if (typeof text === 'string' && text) { state.inbox[channel] = clip(text, 140);
    if (!state.history || typeof state.history !== 'object') state.history = {};
    if (!Array.isArray(state.history[channel])) state.history[channel] = [];
    state.history[channel] = [...state.history[channel].filter(x => typeof x === 'string'), clip(text, 140)].slice(-5); }
  if (!(state.open && state.app === channel)) state.unread[channel] += 1;
  return { ok: true, unread: state.unread[channel] };
}

// إرسال طلبات البيت: خصم كامل أو رفض صريح، لا خصم جزئي أبدًا.
export function sendFamilyNeeds(state) {
  if (!state || typeof state !== 'object') return { ok: false, reason: 'no_state', wallet: 0 };
  sanitize(state); // حفظ فاسد unread/inbox لا يوقع الإرسال بعد الخصم
  state.wallet = money(state.wallet); // كسر المحفظة لا يُؤكل حتى عند فشل الإرسال: الخصم بالمبلغ الصحيح والباقي يفضل
  state.familySentToday = Math.floor(money(state.familySentToday));
  state.familyNeed = Math.round(money(state.familyNeed)); // جنيهات صحيحة: لا كسر يفضل في مصدر الحقيقة
  if (batteryDead(state)) return { ok: false, reason: 'battery_dead', wallet: state.wallet, message: 'الموبايل فصل شحن — اشحنه الأول' }; // حالة لا HUD بس
  const need = state.familyNeed;
  if (need === 0) return { ok: false, reason: 'nothing_needed', wallet: state.wallet, message: 'طلبات البيت خلصانة النهاردة ✅' };
  if (state.wallet < need) {
    return { ok: false, reason: 'insufficient_wallet', wallet: state.wallet, need,
             message: `المحفظة ${state.wallet} ج وطلبات البيت ${need} ج — اشتغل وردية كمان` };
  }
  state.wallet -= need;
  state.familySentToday += need;
  state.familyNeed = 0;
  if (state.inbox) delete state.inbox.family; // رسالة البيت القديمة لا تخفي حالة اليوم
  if (state.unread) state.unread.family = 0;
  return { ok: true, wallet: state.wallet, sent: need, message: 'طلبات البيت اتبعتت' };
}

export function drainBattery(state, seconds, opts = {}) {
  const { screenOn = true } = (opts && typeof opts === 'object') ? opts : {};
  if (!state || typeof state !== 'object') return 0;
  const rate = (screenOn === true || screenOn === 'true') ? 0.00035 : 0.00005; // نسبة/ثانية، معايرة لعب لا قياس جهاز
  state.battery = clamp01(clamp01(state.battery) - secs(seconds) * rate);
  if (state.battery <= 0.05) { state.open = false; state.dead = true; } // لاتش 5%: الشاشة تقفل، والشحن فوق 5% يرجعها
  return state.battery;
}

export function chargeBattery(state, seconds) {
  if (!state || typeof state !== 'object') return 0;
  state.battery = clamp01(clamp01(state.battery) + secs(seconds) * 0.002);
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
  if (!state || typeof state !== 'object' || !Object.isExtensible(state)) return { ok: false, reason: 'bad_state' }; // حالة مجمّدة من المضيف لا ترمي
  if (!offer || typeof offer !== 'object') return { ok: false, reason: 'bad_offer' };
  if (batteryDead(state)) return { ok: false, reason: 'battery_dead', message: 'الموبايل فصل شحن' };
  const kind = offer.kind === 'delivery' ? 'delivery' : 'job';
  const fareRaw = typeof offer.fare === 'string' && offer.fare.trim() !== '' ? +offer.fare : offer.fare;
  if (offer.fare !== undefined && !(typeof fareRaw === 'number' && Number.isFinite(fareRaw) && fareRaw >= 0)) return { ok: false, reason: 'bad_offer' };
  if (fareRaw > 0 && Math.round(fareRaw) === 0) return { ok: false, reason: 'bad_offer' }; // أجرة كسرية 0.4 لا تتحول شغلانة مجانية صامتًا // أجرة '1e999'/true كانت تتحول صفرًا وتتقبل شغلانة مجانية
  const incoming = {
    id: (typeof offer.id === 'string' && offer.id !== '') || (typeof offer.id === 'number' && Number.isFinite(offer.id)) ? String(offer.id) : `${kind}-${Date.now()}-${++offerSeq}`, // هوية كاملة بلا قص: قص 64 ثم 256 كان يصادم عرضين مختلفين فيضيع واحد بصمت، وكائن بلا toString لا يرمي
    kind,
    text: clip(typeof offer.text === 'string' && offer.text.trim() ? offer.text : (kind === 'delivery' ? 'طلب دليفري جديد' : 'شغلانة جديدة'), 140),
    fare: Math.min(1e6, Math.round(money(fareRaw))), // سقف عند الإرسال: أجرة >1e6 كانت تُقبل ثم تتبخر عند القبول بلا onOffer
    expiresIn: Math.min(120, Math.max(5, Number.isFinite(num(offer.expiresIn)) ? num(offer.expiresIn) : 30)), queuedAge: 0, // BigInt/كائن مهلة لا يرمي
  };
  // بيانات قرار اختيارية: اللاعب يقبل/يرفض وهو سايق، فبُعد الاستلام وطول المشوار لازم يوصلوا للبانر لا يُجرَّدوا
  for (const k of ['pickupM','tripM','etaMin']) { const v = num(offer[k]); if (Number.isFinite(v) && v >= 0) incoming[k] = Math.min(1e6, v); }
  if (typeof offer.dest === 'string' && offer.dest.trim()) incoming.dest = clip(offer.dest.trim(), 60);
  for (const k of ['offer', 'nextOffer', 'activeJob']) // حفظ فاسد: junk لا يُرقّى ولا يحجز الطابور ولا يطمس الجديد
    if (state[k] && typeof state[k] !== 'object') { try { state[k] = null; } catch {} }
  if (state.activeJob && typeof state.activeJob === 'object' && incoming.id === state.activeJob.id && incoming.kind === state.activeJob.kind)
    return { ok: true, duplicate: true, active: true, offer: null, activeJob: state.activeJob }; // إعادة إرسال نفس الطلب الشغال (retry مضيف) لا تخلق عرضًا شبحيًا قبولُه job_active
  // عرض معلّق لا يُبدَّل تحت صباع اللاعب أبدًا، حتى بنفس id (retry لا يمدد المهلة ولا يغيّر الأجرة)
  if (state.offer && num(state.offer.expiresIn, 0) > 0 && incoming.id === state.offer.id && incoming.kind === state.offer.kind) return { ok: true, duplicate: true, offer: state.offer }; // منتهي بلا tick لا يُرد duplicate ثم يضيع: يكمل لمسار الانتهاء تحت // id لكل نظام لوحده
  const staleFirst = takeStaleQueued(state); // منتظر ميت >90ث يموت قبل فحص التكرار: إعادة إرساله لا تُرد duplicate ثم تضيع في أول tick
  if (state.nextOffer && incoming.id === state.nextOffer.id && incoming.kind === state.nextOffer.kind) return { ok: true, duplicate: true, queued: true, offer: state.offer, nextOffer: state.nextOffer, expiredQueued: staleFirst };
  if (state.offer && num(state.offer.expiresIn, 0) <= 0) { const expiredCur = state.offer; state.offer = null; // حالي منتهي بلا tick: ينتهي ويُبلَّغ فورًا لا يقف الجديد منتظرًا وراه
    const p = promoteNextOffer(state);
    if (p) { state.nextOffer = incoming; return { ok: true, queued: true, offer: state.offer, nextOffer: state.nextOffer, expired: expiredCur, promoted: p, expiredQueued: staleFirst }; }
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
    if (stale || staleFirst) { state.offer = incoming; return { ok: true, offer: state.offer, expiredQueued: stale ?? staleFirst }; } // منتظر عدى 90ث يموت ويُبلَّغ، لا يترقّى
    if (!promoteNextOffer(state)) return { ok: false, reason: 'offer_queue_full', offer: null, nextOffer: state.nextOffer };
    state.nextOffer = incoming;
    return { ok: true, queued: true, offer: state.offer, nextOffer: state.nextOffer };
  }
  state.offer = incoming; // العرض لا يطمس inbox الرسائل/الدليفري: شارتها من offer.kind في HUD
  return { ok: true, offer: state.offer, expiredQueued: staleFirst };
}
function clearOfferNotice() { /* العرض منفصل عن inbox: حسمه لا يمسح رسائل ما اتقرتش */ }
function promoteNextOffer(state) { // ساعة العرض التالي تبدأ لحظة ترقيته، لا وهو مستني
  if (!state.nextOffer || batteryDead(state)) return null;
  if ((Number.isFinite(num(state.nextOffer.queuedAge)) ? Math.max(0, num(state.nextOffer.queuedAge)) : 0) > 90) return null; // سقف انتظار 90ث في كل المسارات لا tick بس
  state.offer = state.nextOffer; state.nextOffer = null; // بلا طمس inbox
  return state.offer;
}
function takeStaleQueued(state){ if(state.nextOffer && num(state.nextOffer.queuedAge,0)>90){ const q=state.nextOffer; state.nextOffer=null; return q; } return null; }
export function tickOffer(state, seconds) {
  let elapsed = secs(seconds);
  if (!state || typeof state !== 'object') return { ok: false, reason: 'no_state', expiredQueued: null };
  if (!Object.isExtensible(state)) return { ok: false, reason: 'bad_state', expiredQueued: null }; // حالة مجمّدة: انتهاء العرض يكتب offer فيرمي، حارس زي setOffer/respondOffer
  try { if (state.offer && typeof state.offer !== 'object') state.offer = null; if (state.nextOffer && typeof state.nextOffer !== 'object') state.nextOffer = null;
    if (state.offer && !Object.isExtensible(state.offer)) state.offer = { ...state.offer }; if (state.nextOffer && !Object.isExtensible(state.nextOffer)) state.nextOffer = { ...state.nextOffer }; } catch { return { ok: false, reason: 'bad_state', expiredQueued: null }; } // عرض مجمّد يُستنسخ قبل التعديل فلا يرمي
  let expiredQueued = null, expired = null, promoted = null, expiredPromoted = null;
  // أحداث بترتيبها الزمني: خطوة كبيرة (رجوع من خلفية) تعطي نفس نتيجة
  // تقسيمها خطوات صغيرة — المنتظر لا يموت بزمن لم يعشه بعد ترقيته.
  for (let guard = 0; guard < 4; guard++) {
    if (!state.offer) {
      if (state.nextOffer && !batteryDead(state)) {
        expiredQueued = takeStaleQueued(state); // عدى السقف قبل الخطوة: يموت
        if (expiredQueued) { elapsed = 0; break; }
        promoted = promoteNextOffer(state); // يترقّى الآن وباقي الزمن يمشي على مهلته: خطوة كبيرة = تقسيمها
        if (!promoted || elapsed <= 0) break;
        continue;
      }
      if (state.nextOffer) { // ميتة: عمر الانتظار يمشي وسقفه 90ث
        state.nextOffer.queuedAge = (Number.isFinite(num(state.nextOffer.queuedAge)) ? Math.max(0, num(state.nextOffer.queuedAge)) : 0) + elapsed;
        if (num(state.nextOffer.queuedAge, 0) > 90) { expiredQueued = state.nextOffer; state.nextOffer = null; }
      }
      break;
    }
    state.offer.expiresIn = Number.isFinite(num(state.offer.expiresIn)) ? Math.min(120, Math.max(0, num(state.offer.expiresIn))) : 0; // مهلة مسترجعة 1e9 تُقص كsetOffer؛ مهلة نصية من حفظ تُحلَّل لا تموت فورًا
    if (state.nextOffer) state.nextOffer.queuedAge = Number.isFinite(num(state.nextOffer.queuedAge)) ? Math.max(0, num(state.nextOffer.queuedAge)) : 0;
    const wait = Math.min(elapsed, Math.max(0, state.offer.expiresIn));
    if (state.nextOffer) { state.nextOffer.queuedAge = (Number.isFinite(num(state.nextOffer.queuedAge)) ? Math.max(0, num(state.nextOffer.queuedAge)) : 0) + wait;
      if (num(state.nextOffer.queuedAge, 0) > 90 && state.offer.expiresIn - wait > 0) { expiredQueued = state.nextOffer; state.nextOffer = null; } } // منتظر يموت عند 90 حتى والحالي حي، ويُبلَّغ لا يحجز الطابور
    state.offer.expiresIn -= wait; elapsed -= wait;
    if (state.offer.expiresIn > 0) break;
    if (!expired) expired = state.offer; else expiredPromoted = state.offer; // الأول والمرقّى المنتهي بعده، المضيف يعرف الاتنين
    state.offer = null; clearOfferNotice(state, expired);
    if (state.nextOffer && num(state.nextOffer.queuedAge, 0) > 90) { expiredQueued = state.nextOffer; state.nextOffer = null; }
    promoted = promoteNextOffer(state); // الترقية لحظة الانتهاء، لا بعد الباقي
    if (!promoted && state.nextOffer && elapsed > 0) { // ترقية ممنوعة بالموت: باقي الزمن عمر انتظار لا يضيع
      state.nextOffer.queuedAge = (Number.isFinite(num(state.nextOffer.queuedAge)) ? Math.max(0, num(state.nextOffer.queuedAge)) : 0) + elapsed;
      if (num(state.nextOffer.queuedAge, 0) > 90) { expiredQueued = state.nextOffer; state.nextOffer = null; } }
    if (elapsed <= 0 || !promoted) break;
    // باقي زمن بعد الانتهاء يطبق على العرض المرقّى في اللفة الجاية
  }
  if (expired) return { ok: true, expired, expiredPromoted, promoted: promoted ?? state.offer, expiredQueued };
  if (promoted) return { ok: true, promoted, remaining: promoted.expiresIn, expiredQueued };
  if (!state.offer) return { ok: false, reason: 'no_offer', expiredQueued };
  return { ok: true, remaining: state.offer.expiresIn, expiredQueued };
}
export function respondOffer(state, accept) {
  if (!state || typeof state !== 'object' || !Object.isExtensible(state)) return { ok: false, reason: 'bad_state' }; // حالة مجمّدة لا ترمي عند الحسم
  if (typeof accept !== 'boolean') return { ok: false, reason: 'bad_accept', offer: state.offer ?? null }; // 'false' نصية truthy كانت تقبل العرض عكس قصد المضيف
  if (!state.offer || typeof state.offer !== 'object') { try { state.offer = null; } catch {} return { ok: false, reason: 'no_offer' }; }
  if (!Object.isExtensible(state.offer)) state.offer = { ...state.offer }; // عرض مجمّد من المضيف لا يرمي عند الحسم
  state.offer.expiresIn = Number.isFinite(num(state.offer.expiresIn)) ? Math.min(120, num(state.offer.expiresIn)) : 0; // مهلة حفظ فاسدة 1e9 تُقص لسقف setOffer
  const fareNum = num(state.offer.fare);
  if (!Number.isFinite(fareNum) || fareNum < 0 || fareNum > 1e6 || (fareNum > 0 && Math.round(fareNum) === 0)) { const bad = state.offer; state.offer = null; const p = promoteNextOffer(state); return { ok: false, reason: 'bad_offer', offer: bad, promoted: p, expiredQueued: p ? null : takeStaleQueued(state) }; } // أجرة سالبة من حفظ مسترجع لا تولّد طلبًا بأجرة -500
  state.offer.fare = Math.round(fareNum);
  if (state.offer.expiresIn <= 0) { const expired = state.offer; state.offer = null; clearOfferNotice(state, expired); const p = promoteNextOffer(state); return { ok: false, reason: 'offer_expired', expired, promoted: p, expiredQueued: p ? null : takeStaleQueued(state) }; }
  if (accept && batteryDead(state)) return { ok: false, reason: 'battery_dead', message: 'الموبايل فصل شحن' };
  if (accept && state.activeJob && typeof state.activeJob === 'object') return { ok: false, reason: 'job_active', offer: state.offer, activeJob: state.activeJob, message: 'عندك طلب شغال — خلّصه الأول أو ارفض العرض ده' }; // قبول تاني كان بيطمس الطلب الشغال بصمت ويضيّع أجرته؛ العرض يفضل لحد مهلته أو الرفض
  const offer = state.offer; state.offer = null; clearOfferNotice(state, offer); // مرة واحدة: ضغطة تانية لا تكرر القبول
  if (accept) state.activeJob = { id: offer.id, kind: offer.kind, text: offer.text, fare: offer.fare, stage: 'pickup', since: Date.now(),
    ...(offer.pickupM !== undefined ? { pickupM: offer.pickupM } : {}), ...(offer.tripM !== undefined ? { tripM: offer.tripM } : {}),
    ...(offer.dest ? { dest: offer.dest } : {}), ...(offer.etaMin !== undefined ? { etaMin: offer.etaMin } : {}) }; // etaMin كان بيضيع عند القبول // طلب حي يفضل باين في التطبيق لحد ما المضيف يقدّم مرحلته
  const p = promoteNextOffer(state); return { ok: true, accepted: !!accept, offer, promoted: p, expiredQueued: p ? null : takeStaleQueued(state) };
}

// يوم جديد: تصفير المبعوت وضبط حاجة اليوم (المضيف يقرر الرقم من الاقتصاد).
export function rolloverDay(state, need = 0) {
  if (!state || typeof state !== 'object') return { ok: false, reason: 'no_state' };
  if (!Object.isExtensible(state)) return { ok: false, reason: 'bad_state' };
  if (!Number.isFinite(num(need))) return { ok: false, reason: 'bad_need' }; // NaN لا يصفّر/يحيي طلبات يوم مدفوع
  sanitize(state);
  state.familySentToday = 0;
  state.familyNeed = Math.round(money(need));
  if (state.inbox) delete state.inbox.family;
  if (state.unread) state.unread.family = 0;
  return { ok: true, familyNeed: state.familyNeed };
}

// المضيف يقدّم مرحلة الطلب النشط: pickup→dropoff→done/cancelled (الأخيرتان يمسحان البطاقة ويُبلَّغان)
export function setJobStage(state, stage) {
  if (!state || typeof state !== 'object') return { ok: false, reason: 'no_state' };
  if (!Object.isExtensible(state)) return { ok: false, reason: 'bad_state' };
  if (!state.activeJob || typeof state.activeJob !== 'object') { try { state.activeJob = null; } catch {} return { ok: false, reason: 'no_active_job' }; }
  if (!['pickup','dropoff','done','cancelled'].includes(stage)) return { ok: false, reason: 'unknown_stage' };
  const job = state.activeJob;
  const cur = ['pickup','dropoff'].includes(job.stage) ? job.stage : 'pickup';
  if (stage !== 'done' && stage !== 'cancelled' && ['pickup','dropoff'].indexOf(stage) < ['pickup','dropoff'].indexOf(cur))
    return { ok: false, reason: 'stage_regression', job, stage: cur }; // مرحلة لا ترجع لورا
  if (stage === 'done' || stage === 'cancelled') { state.activeJob = null; return { ok: true, job, stage }; }
  try { job.stage = stage; } catch { state.activeJob = { ...job, stage }; return { ok: true, job: state.activeJob, stage }; } // طلب مجمّد يُستنسخ لا يرمي
  return { ok: true, job, stage };
}
