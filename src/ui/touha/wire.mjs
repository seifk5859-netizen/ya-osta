// محول توصيل آمن لشريحة توحة — سطر واحد عند مختار في التكامل، بلا لمس منطق اللعبة:
//   import { attachTouhaUi } from './src/ui/touha/wire.mjs';
//   const touha = attachTouhaUi({ game, toast, persist, refreshHUD });
//   // في الحلقة بحد أقصى 6/ثانية: touha.sync(dt);
// لا يستبدل HUD الحالي ولا يخصم فلوس بنفسه إلا عبر sendFamilyNeeds ثم يعكسها على game.
import { createPhoneState, notify, drainBattery } from './phone-state.mjs';
import { createAudioEngine } from './audio-engine.mjs';
import { createTouhaHud } from './hud.mjs';

export function attachTouhaUi({ game, doc = globalThis.document, toast = null,
                                persist = null, refreshHUD = null, audio = null,
                                onToggle = null, hideLegacy = false } = {}) {
  if (!game) return { ok: false, reason: 'no_game' };
  const due = Math.max(0, (game.familyNeed ?? 180) - (game.familyPaid ?? 0));
  const phone = createPhoneState({ wallet: game.money ?? 240, familyNeed: due });
  const snd = audio ?? createAudioEngine({ maxVoices: 12 });

  const legacy = hideLegacy ? ['phoneBtn', 'phone'].map(id => doc?.getElementById?.(id)).filter(Boolean) : [];
  const legacyDisplay = legacy.map(el => el.style?.display ?? '');
  for (const el of legacy) if (el.style) el.style.display = 'none';
  const resync = () => {
    phone.wallet = Number.isFinite(game.money) ? Math.max(0, game.money) : 0;
    const need = Number.isFinite(game.familyNeed) ? game.familyNeed : 180;
    const paid = Number.isFinite(game.familyPaid) ? game.familyPaid : 0;
    phone.familyNeed = Math.max(0, need - paid);
  };
  const hud = createTouhaHud({
    doc, phone, audio: snd, onToggle, onBeforeSendFamily: resync,
    onSendFamily(r) {
      if (!r.ok) { toast?.(r.message ?? 'مش مكفي دلوقتي'); return; }
      game.money = phone.wallet;
      game.familyPaid = (game.familyPaid ?? 0) + r.sent;
      persist?.(); refreshHUD?.();
      toast?.('بعت طلبات البيت 🏠 ماما بتدعيلك');
    },
  });
  if (!hud.ok) { legacy.forEach((el, i) => { if (el.style) el.style.display = legacyDisplay[i]; }); return hud; }

  let acc = 0;
  return {
    ok: true, phone, audio: snd, hud,
    // مزامنة رخيصة: المضيف ينادي كل فريم، والتنفيذ الفعلي ≤6 مرات/ثانية.
    sync(dt = 0) {
      acc += Math.min(Math.max(Number.isFinite(dt) ? dt : 0, 0), 0.25);
      if (acc < 1 / 6) return false;
      const elapsed = acc; acc = 0;
      resync();
      if (game.passenger) {
        phone.job.text = game.phase === 'dropoff'
          ? `معاك ${game.passenger.name} رايح ${game.passenger.dest}`
          : `راكب: ${game.passenger.name} رايح ${game.passenger.dest}`;
        phone.job.fare = Math.round(game.fare ?? 0);
      }
      drainBattery(phone, elapsed, { screenOn: phone.open });
      return hud.update();
    },
    notify(channel) {
      const r = notify(phone, channel);
      if (r.ok) { snd.notify(); hud.notifyChanged(); }
      return r;
    },
    destroy() { hud.destroy();
      legacy.forEach((el, i) => { if (el.style) el.style.display = legacyDisplay[i]; }); },
  };
}
