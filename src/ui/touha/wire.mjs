// محول توصيل آمن لشريحة توحة — سطر واحد عند مختار في التكامل، بلا لمس منطق اللعبة:
//   import { attachTouhaUi } from './src/ui/touha/wire.mjs';
//   const touha = attachTouhaUi({ game, toast, persist, refreshHUD }); // hideLegacy=true افتراضيًا
//   // في الحلقة بحد أقصى 6/ثانية: touha.sync(dt);
// لا يستبدل HUD الحالي ولا يخصم فلوس بنفسه إلا عبر sendFamilyNeeds ثم يعكسها على game.
import { createPhoneState, notify, drainBattery, chargeBattery, batteryDead, setOffer, tickOffer } from './phone-state.mjs';
import { createAudioEngine } from './audio-engine.mjs';
import { createTouhaHud } from './hud.mjs';

const num = (v, d = 0) => Number.isFinite(v) ? v : (typeof v === 'string' && v.trim() !== '' && Number.isFinite(+v) ? +v : d);
const safe = fn => { try { fn?.(); } catch {} };
const deadApi = reason => ({ ok: false, reason, phone: null, audio: null, hud: null, sync: () => false,
  notify: () => ({ ok: false, reason }), offer: () => ({ ok: false, reason }),
  charge: () => 0, rolloverDay: () => ({ ok: false, reason }), destroy() {} }); // نفس شكل النجاح: المضيف لا يقع

export function attachTouhaUi(opts = {}) {
  const { game, doc = globalThis.document, toast = null, persist = null,
          refreshHUD = null, audio = null, onToggle = null, onAction = null, onOffer = null, hideLegacy = true, touchButtons = null } =
    (opts && typeof opts === 'object') ? opts : {};
  if (!game || typeof game !== 'object') return deadApi('no_game');
  // تطبيع مصدر الحقيقة وكتابته راجعًا: familyPaid فاسد (NaN/نص) لا يعيد إحياء الاحتياج
  game.familyNeed = Math.max(0, num(game.familyNeed, 180));
  game.familyPaid = Math.min(game.familyNeed, Math.max(0, num(game.familyPaid, 0)));
  game.money = Math.max(0, num(game.money, 240));
  const phone = createPhoneState({ wallet: game.money, familyNeed: game.familyNeed - game.familyPaid,
    battery: Number.isFinite(game.battery) ? game.battery : 0.82 }); // بطارية محفوظة لا تُحيا بإعادة تحميل
  if (game.phoneDead && phone.battery <= 0.05) { phone.dead = true; phone.open = false; }
  phone.familySentToday = game.familyPaid;
  const ownAudio = !audio;
  const snd = audio ?? createAudioEngine({ maxVoices: 12 });

  const legacy = hideLegacy ? ['phoneBtn', 'phone'].map(id => doc?.getElementById?.(id)).filter(Boolean) : [];
  const legacyDisplay = legacy.map(el => el.style?.display ?? '');
  for (const el of legacy) if (el.style) el.style.display = 'none';
  const resync = () => {
    game.familyNeed = Math.max(0, num(game.familyNeed, 180));
    game.familyPaid = Math.min(game.familyNeed, Math.max(0, num(game.familyPaid, 0)));
    game.money = Math.max(0, num(game.money, 0));
    phone.wallet = game.money;
    phone.familyNeed = game.familyNeed - game.familyPaid;
    phone.familySentToday = game.familyPaid;
    game.battery = phone.battery; game.phoneDead = !!phone.dead;
  };
  let acc = 0, destroyed = false, wasOpen = false;
  const hud = createTouhaHud({ // أزرار HUD اللمسية تُخفى تلقائيًا لو تحكم القيادة مركّب: لا ازدواج كلاكس
    doc, phone, audio: snd, onAction, onOffer, touchButtons: touchButtons ?? !doc?.getElementById?.('touha-drive'), onBeforeSendFamily: resync,
    onToggle(open) { wasOpen = open; safe(() => onToggle?.(open)); },
    onMuted() { safe(persist); },
    onSendFamily(r) {
      if (!r.ok) { safe(() => toast?.(r.message ?? 'مش مكفي دلوقتي')); return; }
      const sent = Math.min(Math.max(0, num(r.sent, 0)), game.familyNeed - game.familyPaid, game.money);
      if (sent <= 0) return;
      game.money -= sent; // دلتا لا كتابة مطلقة: لا طمس رصيد أُضيف أثناء callback
      game.familyPaid += sent;
      phone.wallet = game.money; phone.familySentToday = game.familyPaid;
      phone.familyNeed = game.familyNeed - game.familyPaid;
      safe(persist); safe(refreshHUD);
      safe(() => toast?.('بعت طلبات البيت 🏠 البيت بيدعيلك'));
    },
  });
  if (!hud.ok) { legacy.forEach((el, i) => { if (el.style) el.style.display = legacyDisplay[i]; }); if (ownAudio) snd.close?.(); return deadApi(hud.reason ?? 'hud_failed'); }

  return {
    ok: true, phone, audio: snd, hud,
    // مزامنة رخيصة: المضيف ينادي كل فريم، والتنفيذ الفعلي ≤6 مرات/ثانية.
    sync(dt = 0) {
      if (destroyed) return false;
      acc += Math.min(Math.max(Number.isFinite(dt) ? dt : 0, 0), 5); // زمن حقيقي: عرض/بطارية لا يتمددان على فريمات بطيئة
      if (acc < 1 / 6) return false;
      const elapsed = acc; acc = 0;
      resync();
      if (game.passenger && typeof game.passenger === 'object') {
        const name = typeof game.passenger.name === 'string' ? game.passenger.name : 'راكب';
        const dest = typeof game.passenger.dest === 'string' ? game.passenger.dest : 'مشوار';
        phone.job.text = game.phase === 'dropoff' ? `معاك ${name} رايح ${dest}` : `راكب: ${name} رايح ${dest}`;
        phone.job.fare = Math.max(0, Math.round(num(game.fare, 0)));
      } else { phone.job.text = 'مفيش شغلانة دلوقتي'; phone.job.fare = 0; }
      const tick = tickOffer(phone, elapsed);
      if (tick.expired) { safe(() => toast?.('العرض راح عليك ⏰'));
        safe(() => onOffer?.({ ok: true, expired: true, accepted: false, offer: tick.expired })); } // المضيف يعرف، لا انتظار للأبد
      const openBefore = phone.open;
      drainBattery(phone, elapsed, { screenOn: phone.open });
      game.battery = phone.battery; game.phoneDead = !!phone.dead;
      if (openBefore && !phone.open) safe(() => onToggle?.(false)); // موت بطارية يُبلغ مهما فُتح الموبايل
      wasOpen = phone.open;
      return hud.update();
    },
    charge(seconds) { // شحن في العربية/البيت: فوق ٥٪ الموبايل يرجع يفتح
      if (destroyed) return 0;
      const b = chargeBattery(phone, seconds);
      game.battery = phone.battery; game.phoneDead = !!phone.dead;
      hud.notifyChanged(); return b;
    },
    rolloverDay(need) { // يوم جديد عند المضيف أولًا حتى لا تطمسه المزامنة
      if (destroyed) return { ok: false, reason: 'destroyed' };
      game.familyNeed = Math.max(0, Math.round(num(need, game.familyNeed)));
      game.familyPaid = 0; resync(); hud.notifyChanged();
      return { ok: true, familyNeed: game.familyNeed };
    },
    offer(offer) { // المضيف يعرض شغلانة/دليفري بمهلة، والقبول/الرفض يرجع عبر onOffer
      if (destroyed) return { ok: false, reason: 'destroyed' };
      const r = setOffer(phone, offer);
      if (r.ok) { if (!batteryDead(phone)) safe(() => snd.notify?.()); hud.notifyChanged(); }
      return r;
    },
    notify(channel, text = null) {
      if (destroyed) return { ok: false, reason: 'destroyed' };
      const r = notify(phone, channel, text);
      if (r.ok) { if (!batteryDead(phone)) safe(() => snd.notify?.()); hud.notifyChanged(); }
      return r;
    },
    destroy() {
      if (destroyed) return; destroyed = true;
      if (phone.open) { phone.open = false; safe(() => onToggle?.(false)); }
      hud.destroy();
      if (ownAudio) snd.close?.();
      legacy.forEach((el, i) => { if (el.style && el.style.display === 'none') el.style.display = legacyDisplay[i]; });
    },
  };
}
