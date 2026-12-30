// واجهة دمج واحدة لشريحة توحة — تحل محل سطر تركيب اللمس الحالي عند مختار:
//   import { mountTouhaSlice } from './src/ui/touha/mount.mjs';
//   const slice = mountTouhaSlice({ game, toast, persist, refreshHUD, onInput, onAction, onOffer, onLook, onSettings });
//   // كل فريم: slice.frame({ interact, nav, mode, carry, rpm, load, hornHeld, paused, hero: { dt, keyboard, gameHeading, colliders } });
// تتولى داخليًا: تركيب اللمس أولًا (لا ازدواج كلاكس)، attachTouhaUi بلا أزرار لمس
// مكررة، hero-controller، تمييز مصدر onAction (action, 'touch'|'phone')، ومنع تكرار
// نتائج onOffer لنفس الحدث. hideLegacy افتراضيًا false هنا: إخفاء موبايل index القديم
// قرار صريح لمختار بعد نقل محتوى الجيران/السكن عبر hostSlot، لا افتراضي صامت.
// لمس مركّب أصلًا عند المضيف: مرّر مقبضه opts.touch فيُتبنى (وضع/تعطيل/تفاعل يصلونه)
// ولا يُدمَّر مع الشريحة. إعدادات اللاعب من موبايل البطل تُطبق على اللمس وتُحفظ،
// والجودة تصل onSettings عند التركيب وعند كل تغيير — تطبيقها على الرندر عند المضيف.
// Fallback آمن: game غير جاهز = تحكم لمس فقط كما في النسخة الشغالة، بنفس شكل الواجهة.
import { mountTouchControls } from './touch-controls.mjs';
import { attachTouhaUi } from './wire.mjs';
import { createHeroController } from './hero-controller.mjs';

const safe = fn => { try { return fn?.(); } catch { return undefined; } };

export function mountTouhaSlice(opts = {}) {
  const o = (opts && typeof opts === 'object') ? opts : {};
  const { game = null, doc = globalThis.document, toast = null, persist = null,
          refreshHUD = null, onInput = null, onAction = null, onOffer = null,
          onLook = null, onToggle = null, hostSlot = null, hideLegacy = false,
          storage = undefined, steerBar = undefined, lookSensitivity = undefined,
          onSettings = null, settings = null, touch: hostTouch = null } = o;

  // منع تكرار نفس حدث العرض لو وصل من مسارين؛ توقيع JSON لا يتصادم بـ':' في id.
  // id يُعاد استعماله بعد انتهاء الطلب/يوم جديد: التوقيع يُنسى عند done/rollover/reset.
  const seenOfferEvents = new Set();
  const emitOffer = r => {
    const off = r?.offer;
    if (off && (off.kind !== undefined) && (off.id !== undefined)) {
      const sig = JSON.stringify([off.kind, off.id, r.accepted ? 'accepted' : '', r.expired ? 'expired' : '',
                   r.cancelled ? 'cancelled' : '', r.queued ? 'queued' : '', r.reason ?? '']);
      if (seenOfferEvents.has(sig)) return false;
      seenOfferEvents.add(sig);
      if (seenOfferEvents.size > 64) seenOfferEvents.delete(seenOfferEvents.values().next().value);
    }
    safe(() => onOffer?.(r));
    return true;
  };
  const forgetOffer = off => { if (!off) return;
    for (const sig of [...seenOfferEvents]) { try { const [k, id] = JSON.parse(sig);
      if (k === off.kind && String(id) === String(off.id)) seenOfferEvents.delete(sig); } catch {} } };

  let destroyed = false, paused = false, lastRejectSig = '';
  const adoptedTouch = !!(hostTouch && hostTouch.ok);
  const touch = adoptedTouch ? hostTouch
    : safe(() => mountTouchControls({ doc, onInput, onLook, steerBar, lookSensitivity,
        settings: settings ?? undefined,
        onAction: a => safe(() => onAction?.(a, 'touch')) }));
  const touchOk = !!(touch && touch.ok);
  const touchWarning = (!touchOk && touch?.reason === 'already_mounted') ? 'touch_already_mounted_pass_opts_touch' : null; // لمس مضيف بلا مقبض: نجاح صامت يسيب قيادة حية ورا الموبايل
  const destroyTouch = () => { if (!adoptedTouch) safe(() => touch?.destroy?.()); }; // لمس المضيف يفضل عايش بعدنا

  // fallback لمس فقط بنفس شكل النجاح كاملًا: مضيف بلا فحص ok لا يقع ولا يرمي.
  const fallback = reason => ({
    ok: touchOk, reason, touch: touchOk ? touch : null, touha: null, heroCtl: null,
    frame(f = {}) { if (destroyed) return false;
      const fr = (f && typeof f === 'object') ? f : {};
      if (typeof fr.paused === 'boolean') { paused = fr.paused; safe(() => touch?.setEnabled?.(!paused)); }
      if (fr.mode !== undefined && touchOk) safe(() => touch.setMode(fr.mode));
      if ('interact' in fr) safe(() => touch?.setInteract?.(fr.interact));
      return touchOk; },
    offer: () => ({ ok: false, reason }), notify: () => ({ ok: false, reason }),
    get settings() { return touchOk ? touch.settings : null; },
    setSettings: p2 => touchOk ? touch.setSettings(p2) : false,
    setMode: m => touchOk ? { ok: true, mode: touch.setMode(m) } : { ok: false, reason: 'no_touch' },
    setCarry: () => ({ ok: false, reason }), gearShift: () => ({ ok: false, reason }),
    refreshHost: () => false, ledger: () => false, sfx: () => false, setStamina: () => false,
    charge: () => 0, chargeTo: () => 0, cancelJob: () => ({ ok: false, reason }),
    setJobStage: () => ({ ok: false, reason }), reset: () => ({ ok: false, reason }),
    rolloverDay: () => ({ ok: false, reason }),
    setPaused(v) { if (destroyed) return false; paused = !!v; safe(() => touch?.setEnabled?.(!paused)); return paused; },
    destroy() { if (destroyed) return; destroyed = true; destroyTouch(); },
  });

  if (!game || typeof game !== 'object')
    return fallback(touchOk ? 'touch_only_no_game' : 'no_game_no_touch');

  const heroCtl = createHeroController({ touch: touchOk ? touch : null });
  const initialSettings = { ...(settings && typeof settings === 'object' ? settings : {}),
    ...(lookSensitivity !== undefined ? { lookSensitivity } : {}) }; // حساسية صريحة من المضيف لا تطمسها افتراضيات
  const touha = attachTouhaUi({ game, doc, toast, persist, refreshHUD, hostSlot, hideLegacy, storage,
    settings: Object.keys(initialSettings).length ? initialSettings : null,
    touchButtons: false, // تحكم اللمس مركّب قبلها: لا زرّي كلاكس/تفاعل
    onSettings: (partial, all) => { safe(() => touch?.setSettings?.(all)); safe(() => onSettings?.(partial, all)); },
    onAction: a => safe(() => onAction?.(a, 'phone')),
    onOffer: emitOffer,
    onToggle: open => { safe(() => heroCtl.phoneToggled(open)); safe(() => onToggle?.(open)); } });
  if (!touha.ok) { // فشل الواجهة لا يموّت اللمس الشغال: fallback لمس فقط معلن
    safe(() => heroCtl.destroy());
    return fallback(touchOk ? `touch_only_${touha.reason ?? 'ui_failed'}` : (touha.reason ?? 'ui_failed'));
  }
  safe(() => heroCtl.setAudio(touha.audio));
  safe(() => touch?.setSettings?.(touha.settings)); // إعدادات محفوظة تُطبق على اللمس عند التركيب
  safe(() => onSettings?.({}, touha.settings)); // جودة محفوظة تصل المضيف عند التركيب، لا زر ميت

  return {
    ok: true, touch: touchOk ? touch : null, touha, heroCtl, touchWarning,
    // نداء فريم واحد عند المضيف. mode/carry: نزول/ركوب وحمل (رفض hands_full يرجع
    // مرة واحدة لا يحجب نتيجة البطل كل فريم)، interact/nav كل فريم، hero لخطوة البطل.
    frame(f = {}) {
      if (destroyed) return false;
      const fr = (f && typeof f === 'object') ? f : {};
      if (typeof fr.paused === 'boolean') { // يُعاد تطبيقه كل فريم: نداء مباشر على touha لا يفك مزامنة البوز
        paused = fr.paused;
        safe(() => touha.setPaused(paused));
        safe(() => heroCtl.setHostEnabled(!paused));
      }
      const wantMode = fr.mode ?? fr.hero?.mode; // hero.mode مقبول زي mode العلوي
      let modeResult = null;
      const applyCarry = () => { if (fr.carry !== undefined && fr.carry !== heroCtl.carry)
        modeResult = safe(() => heroCtl.setCarry(fr.carry)) ?? modeResult; };
      const applyMode = () => { if (wantMode !== undefined && wantMode !== heroCtl.mode)
        modeResult = safe(() => heroCtl.setMode(wantMode)) ?? modeResult; };
      if (wantMode === 'drive') { applyCarry(); applyMode(); } // فضّي الإيد قبل الركوب
      else { applyMode(); applyCarry(); } // انزل الأول ثم اشيل الشنطة، في نفس الفريم
      if ('interact' in fr) safe(() => touch?.setInteract?.(fr.interact));
      if ('nav' in fr) safe(() => touha.setNav(fr.nav));
      safe(() => touha.sync(fr.dt)); // dt غايب = زمن داخلي حقيقي
      if (fr.rpm !== undefined || fr.hornHeld !== undefined || fr.engineOn !== undefined)
        safe(() => touha.syncAudio({ engineOn: fr.engineOn, rpm: fr.rpm, load: fr.load, hornHeld: fr.hornHeld, stamina: heroCtl.hero?.stamina }));
      let heroResult = null;
      if (fr.hero && typeof fr.hero === 'object')
        heroResult = safe(() => heroCtl.step(fr.hero.dt ?? fr.dt, { ...fr.hero, phone: touha.phone })) ?? null;
      if (modeResult && modeResult.ok === false) {
        const sig = `${wantMode}|${fr.carry}|${modeResult.reason}`;
        if (sig !== lastRejectSig) { lastRejectSig = sig; return modeResult; } // رفض متكرر بنفس الحالة لا يحجب البطل
      } else lastRejectSig = '';
      return heroResult ?? true;
    },
    offer: o2 => touha.offer(o2),
    notify: (ch, text) => touha.notify(ch, text),
    charge: s => touha.charge(s),
    chargeTo: t => touha.chargeTo(t),
    cancelJob: () => { const r = touha.cancelJob(); if (r?.ok) forgetOffer(r.offer); return r; },
    setJobStage: s => { const before = touha.phone?.activeJob; const r = touha.setJobStage(s);
      if (s === 'done' || s === 'cancelled') forgetOffer(before); return r; }, // id معاد استعماله بعد الإنهاء يعيش
    ledger: (label, delta) => touha.ledger(label, delta),
    get settings() { return touha.settings; },
    setSettings: p2 => touha.setSettings(p2),
    setMode: m => heroCtl.setMode(m), setCarry: c => heroCtl.setCarry(c),
    gearShift: sec => heroCtl.gearShift(sec), refreshHost: () => touha.hud?.refreshHost?.() ?? false,
    sfx: name => touha.sfx(name),
    rolloverDay: need => { seenOfferEvents.clear(); return touha.rolloverDay(need); }, // يوم جديد: id الأمس لا يحجب عرض النهارده
    reset(o2) { seenOfferEvents.clear(); return touha.reset(o2); },
    setPaused(v) { if (destroyed) return false; paused = !!v;
      safe(() => touha.setPaused(paused)); safe(() => heroCtl.setHostEnabled(!paused)); return paused; },
    destroy() { if (destroyed) return; destroyed = true;
      safe(() => touha.destroy()); safe(() => heroCtl.destroy()); destroyTouch(); },
  };
}
