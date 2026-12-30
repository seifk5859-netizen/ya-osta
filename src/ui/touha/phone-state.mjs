// حالة موبايل البطل — منطق نقي قابل للاختبار، بلا DOM وبلا أصول خارجية.
export const PHONE_APPS = ['job', 'family', 'wallet', 'map', 'messages', 'delivery', 'settings'];

const money = v => Number.isFinite(v) ? Math.max(0, v) : 0;

export function createPhoneState({ wallet = 240, familyNeed = 180, battery = 0.82 } = {}) {
  if (!arguments[0] || typeof arguments[0] !== 'object') { wallet = 240; familyNeed = 180; battery = 0.82; }
  return {
    open: false,
    app: 'job',
    wallet: money(wallet),
    familyNeed: money(familyNeed),
    familySentToday: 0,
    battery: clamp01(battery),
    unread: { messages: 0, delivery: 0, family: 0 },
    job: { kind: 'taxi', text: 'راكب مستنيك', fare: 0 },
  };
}

export function clamp01(v) { return Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0)); }

export function openApp(state, app) {
  if (!state || typeof state !== 'object') return { ok: false, reason: 'no_state' };
  if (clamp01(state.battery) <= 0) { state.open = false; return { ok: false, reason: 'battery_dead', message: 'الموبايل فصل شحن — اشحنه في العربية أو البيت' }; }
  state.unread ??= { messages: 0, delivery: 0, family: 0 };
  if (!PHONE_APPS.includes(app)) return { ok: false, reason: 'unknown_app' };
  state.open = true;
  state.app = app;
  if (app in state.unread) state.unread[app] = 0;
  return { ok: true, app };
}

export function closePhone(state) { if (state && typeof state === 'object') state.open = false; return { ok: true }; }
export const batteryDead = state => clamp01(state?.battery) <= 0;

export function notify(state, channel, text = null) {
  if (!state || typeof state !== 'object') return { ok: false, reason: 'no_state' };
  state.unread ??= { messages: 0, delivery: 0, family: 0 };
  state.inbox ??= {};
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

export function drainBattery(state, seconds, { screenOn = true } = {}) {
  const rate = screenOn ? 0.00035 : 0.00005; // نسبة/ثانية، معايرة لعب لا قياس جهاز
  state.battery = clamp01(state.battery - Math.max(0, Number.isFinite(seconds) ? seconds : 0) * rate);
  if (state.battery <= 0) state.open = false; // نفاد حقيقي: الشاشة تقفل، والشحن فوق 5% يرجعها
  return state.battery;
}

export function chargeBattery(state, seconds) {
  state.battery = clamp01(state.battery + Math.max(0, Number.isFinite(seconds) ? seconds : 0) * 0.002);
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

// يوم جديد: تصفير المبعوت وضبط حاجة اليوم (المضيف يقرر الرقم من الاقتصاد).
export function rolloverDay(state, need = 0) {
  if (!state || typeof state !== 'object') return { ok: false, reason: 'no_state' };
  state.familySentToday = 0;
  state.familyNeed = money(need);
  return { ok: true, familyNeed: state.familyNeed };
}
