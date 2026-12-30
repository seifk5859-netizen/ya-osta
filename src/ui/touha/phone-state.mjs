// حالة موبايل البطل — منطق نقي قابل للاختبار، بلا DOM وبلا أصول خارجية.
export const PHONE_APPS = ['job', 'family', 'wallet', 'map', 'messages', 'delivery', 'settings'];

const money = v => Number.isFinite(v) ? Math.max(0, v) : 0;

export function createPhoneState({ wallet = 240, familyNeed = 180, battery = 0.82 } = {}) {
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
  if (!PHONE_APPS.includes(app)) return { ok: false, reason: 'unknown_app' };
  state.open = true;
  state.app = app;
  if (app in state.unread) state.unread[app] = 0;
  return { ok: true, app };
}

export function closePhone(state) { state.open = false; return { ok: true }; }

export function notify(state, channel) {
  if (!(channel in state.unread)) return { ok: false, reason: 'unknown_channel' };
  if (!(state.open && state.app === channel)) state.unread[channel] += 1;
  return { ok: true, unread: state.unread[channel] };
}

// إرسال طلبات البيت: خصم كامل أو رفض صريح، لا خصم جزئي أبدًا.
export function sendFamilyNeeds(state) {
  const need = Math.max(0, Math.round(state.familyNeed));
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
  return state.battery;
}

export function chargeBattery(state, seconds) {
  state.battery = clamp01(state.battery + Math.max(0, Number.isFinite(seconds) ? seconds : 0) * 0.002);
  return state.battery;
}
