// واجهة دمج واحدة لشريحة توحة — تحل محل سطر تركيب اللمس الحالي عند مختار:
//   import { mountTouhaSlice } from './src/ui/touha/mount.mjs';
//   const slice = mountTouhaSlice({ game, toast, persist, refreshHUD, onInput, onAction, onOffer, onLook });
//   // كل فريم: slice.frame({ interact, nav, rpm, load, hornHeld, paused, hero: { dt, keyboard, gameHeading, colliders } });
// تتولى داخليًا: تركيب اللمس أولًا (لا ازدواج كلاكس)، attachTouhaUi بلا أزرار لمس
// مكررة، hero-controller، تمييز مصدر onAction (action, 'touch'|'phone')، ومنع تكرار
// نتائج onOffer لنفس الحدث. hideLegacy افتراضيًا false هنا: إخفاء موبايل index القديم
// قرار صريح لمختار بعد نقل محتوى الجيران/السكن عبر hostSlot، لا افتراضي صامت.
// Fallback آمن: game غير جاهز = تحكم لمس فقط كما في النسخة الشغالة، بلا واجهة مزدوجة.
import { mountTouchControls } from './touch-controls.mjs';
import { attachTouhaUi } from './wire.mjs';
import { createHeroController } from './hero-controller.mjs';

const safe = fn => { try { return fn?.(); } catch { return undefined; } };

export function mountTouhaSlice(opts = {}) {
  const o = (opts && typeof opts === 'object') ? opts : {};
  const { game = null, doc = globalThis.document, toast = null, persist = null,
          refreshHUD = null, onInput = null, onAction = null, onOffer = null,
          onLook = null, onToggle = null, hostSlot = null, hideLegacy = false,
          storage = undefined, steerBar = undefined, lookSensitivity = undefined } = o;

  // منع تكرار نفس حدث العرض (قبول/انتهاء/إلغاء) لو وصل من مسارين؛ أحداث مختلفة
  // لنفس الطلب (قبول ثم إلغاء) تمر كلها لأن توقيع الحدث مختلف.
  const seenOfferEvents = new Set();
  const emitOffer = r => {
    const off = r?.offer;
    if (off && (off.kind !== undefined) && (off.id !== undefined)) {
      const sig = [off.kind, off.id, r.accepted ? 'accepted' : '', r.expired ? 'expired' : '',
                   r.cancelled ? 'cancelled' : '', r.queued ? 'queued' : '', r.reason ?? ''].join(':');
      if (seenOfferEvents.has(sig)) return false;
      seenOfferEvents.add(sig);
      if (seenOfferEvents.size > 64) seenOfferEvents.delete(seenOfferEvents.values().next().value); // سقف ذاكرة
    }
    safe(() => onOffer?.(r));
    return true;
  };

  let destroyed = false, paused = false;
  const touch = safe(() => mountTouchControls({ doc, onInput, onLook, steerBar, lookSensitivity,
    onAction: a => safe(() => onAction?.(a, 'touch')) }));
  const touchOk = !!(touch && touch.ok);

  // game غير جاهز: لمس فقط، والباقي شكل آمن لا يرمي عند المضيف.
  if (!game || typeof game !== 'object') {
    return { ok: touchOk, reason: touchOk ? 'touch_only_no_game' : 'no_game_no_touch',
      touch: touchOk ? touch : null, touha: null, heroCtl: null,
      frame(f = {}) { if (destroyed) return false;
        if (f && typeof f === 'object' && 'interact' in f) safe(() => touch?.setInteract?.(f.interact));
        return touchOk; },
      offer: () => ({ ok: false, reason: 'no_game' }), notify: () => ({ ok: false, reason: 'no_game' }),
      charge: () => 0, chargeTo: () => 0, cancelJob: () => ({ ok: false, reason: 'no_game' }),
      setJobStage: () => ({ ok: false, reason: 'no_game' }), reset: () => ({ ok: false, reason: 'no_game' }),
      setPaused(v) { paused = !!v; return paused; },
      destroy() { if (destroyed) return; destroyed = true; safe(() => touch?.destroy?.()); } };
  }

  const heroCtl = createHeroController({ touch: touchOk ? touch : null });
  const touha = attachTouhaUi({ game, doc, toast, persist, refreshHUD, hostSlot, hideLegacy, storage,
    touchButtons: false, // تحكم اللمس مركّب قبلها: لا زرّي كلاكس/تفاعل
    onAction: a => safe(() => onAction?.(a, 'phone')),
    onOffer: emitOffer,
    onToggle: open => { safe(() => heroCtl.phoneToggled(open)); safe(() => onToggle?.(open)); } });
  if (!touha.ok) { // فشل الواجهة لا يموّت اللمس الشغال: fallback لمس فقط معلن
    safe(() => heroCtl.destroy());
    return { ok: touchOk, reason: touchOk ? `touch_only_${touha.reason ?? 'ui_failed'}` : (touha.reason ?? 'ui_failed'),
      touch: touchOk ? touch : null, touha: null, heroCtl: null,
      frame(f = {}) { if (destroyed) return false;
        if (f && typeof f === 'object' && 'interact' in f) safe(() => touch?.setInteract?.(f.interact));
        return touchOk; },
      offer: () => ({ ok: false, reason: 'ui_failed' }), notify: () => ({ ok: false, reason: 'ui_failed' }),
      charge: () => 0, chargeTo: () => 0, cancelJob: () => ({ ok: false, reason: 'ui_failed' }),
      setJobStage: () => ({ ok: false, reason: 'ui_failed' }), reset: () => ({ ok: false, reason: 'ui_failed' }),
      setPaused(v) { paused = !!v; return paused; },
      destroy() { if (destroyed) return; destroyed = true; safe(() => touch?.destroy?.()); } };
  }
  safe(() => heroCtl.setAudio(touha.audio));

  return {
    ok: true, touch: touchOk ? touch : null, touha, heroCtl,
    // نداء فريم واحد عند المضيف بدل خمسة نداءات متفرقة في checklist الدمج.
    // interact: {label}|null كل فريم (غيابه = لا تغيير)، nav: هدف أو null،
    // hero: {dt, keyboard, gameHeading|cameraYaw, colliders, wheel} لخطوة البطل.
    frame(f = {}) {
      if (destroyed) return false;
      const fr = (f && typeof f === 'object') ? f : {};
      if (typeof fr.paused === 'boolean' && fr.paused !== paused) {
        paused = fr.paused;
        safe(() => touha.setPaused(paused));
        safe(() => heroCtl.setHostEnabled(!paused));
      }
      if ('interact' in fr) safe(() => touch?.setInteract?.(fr.interact));
      if ('nav' in fr) safe(() => touha.setNav(fr.nav));
      safe(() => touha.sync(fr.dt)); // dt غايب = زمن داخلي حقيقي
      if (fr.rpm !== undefined || fr.hornHeld !== undefined || fr.engineOn !== undefined)
        safe(() => touha.syncAudio({ engineOn: fr.engineOn, rpm: fr.rpm, load: fr.load, hornHeld: fr.hornHeld, stamina: heroCtl.hero?.stamina }));
      let heroResult = null;
      if (fr.hero && typeof fr.hero === 'object')
        heroResult = safe(() => heroCtl.step(fr.hero.dt ?? fr.dt, { ...fr.hero, phone: touha.phone })) ?? null;
      return heroResult ?? true;
    },
    offer: o2 => touha.offer(o2),
    notify: (ch, text) => touha.notify(ch, text),
    charge: s => touha.charge(s),
    chargeTo: t => touha.chargeTo(t),
    cancelJob: () => touha.cancelJob(),
    setJobStage: s => touha.setJobStage(s),
    ledger: (label, delta) => touha.ledger(label, delta),
    sfx: name => touha.sfx(name),
    rolloverDay: need => touha.rolloverDay(need),
    reset(o2) { seenOfferEvents.clear(); return touha.reset(o2); }, // لعبة جديدة: أحداث عروضها لا تُحجب بتوقيع قديم
    setPaused(v) { if (destroyed) return false; paused = !!v;
      safe(() => touha.setPaused(paused)); safe(() => heroCtl.setHostEnabled(!paused)); return paused; },
    destroy() { if (destroyed) return; destroyed = true;
      safe(() => touha.destroy()); safe(() => heroCtl.destroy()); safe(() => touch?.destroy?.()); },
  };
}
