// واجهة دمج واحدة لشريحة توحة — تحل محل سطر تركيب اللمس الحالي عند مختار:
//   import { mountTouhaSlice } from './src/ui/touha/mount.mjs';
//   const slice = mountTouhaSlice({ game, toast, persist, refreshHUD, onInput, onAction, onOffer, onLook, onSettings, onToggle, hostSlot, phoneKey: 'KeyP' });
//   // كل فريم يكفي: slice.frame({ interact, navTarget: {label,x,z}, player: {x,z,heading}, mode, carry, speedMs, gear, throttle, cabin, ambience, paused, hero: { dt, keyboard, gameHeading, colliders } });
//   // onOffer: قبول يولّد الراكب عندك ثم slice.setJobStage('dropoff'|'done')؛ onAction: 'charge'|'interact'|'camera'|'horn'؛ onSettings: طبّق quality على الرندر.
// تتولى داخليًا: تركيب اللمس أولًا (لا ازدواج كلاكس)، attachTouhaUi بلا أزرار لمس
// مكررة، hero-controller، تمييز مصدر onAction (action, 'touch'|'phone')، ومنع تكرار
// نتائج onOffer لنفس الحدث. hideLegacy افتراضيًا false هنا: إخفاء موبايل index القديم
// قرار صريح لمختار بعد نقل محتوى الجيران/السكن عبر hostSlot، لا افتراضي صامت.
// لمس مركّب أصلًا عند المضيف: مرّر مقبضه opts.touch فيُتبنى (وضع/تعطيل/تفاعل يصلونه)،
// لكن لا تعيد تمرير onInput/onAction/onLook المسجلة أصلًا على ذلك اللمس: تتسلسل فوقها
// فيزدوج الأكشن وتلف الكاميرا ضعفًا. الطريق الآمن: الشريحة تركّب اللمس بنفسها (شيل
// سطر mountTouchControls القديم) والـcallbacks مرة واحدة هنا. بعد التركيب افحص
// touchWarning/legacyWarning/reason صراحة: ok:true وحده ليس دليل توصيل كامل.
// عقد game: money/familyNeed/familyPaid إلزامية (غيابها افتراضيات اقتصادية صامتة لا فشل)،
// battery/volume/muted/phoneDead اختيارية. frame مصدر حقيقة واحد: paused/mode فيه يلغي
// setPaused/setMode الخارجيين في الفريم التالي، وpaused لا يشمل phoneOpen أبدًا (بوز الشريحة
// يقفل أزرار الموبايل نفسه ويجمّد عرضه وبطاريته؛ القيادة والكيبورد مقفولان والموبايل مفتوح أصلًا)،
// وinteract لازم null صريح للإخلاء (undefined
// يبقي الكابشن)، وnavTarget+player.heading هو heading عربية (-sin,-cos) لا yaw كاميرا،
// والصوت يحتاج speedMs أو rpm (0..1 أو RPM حقيقي >1.5)؛ gear/throttle/cabin/ambience اختيارية وتُشتق من السرعة/الوضع. بوّب كيبوردك على slice.phoneOpen فتعطيل اللمس وحده لا يوقف WASD.
// ولا يُدمَّر مع الشريحة. إعدادات اللاعب من موبايل البطل تُطبق على اللمس وتُحفظ،
// والجودة تصل onSettings عند التركيب وعند كل تغيير — تطبيقها على الرندر عند المضيف.
// Fallback آمن: game غير جاهز = تحكم لمس فقط كما في النسخة الشغالة، بنفس شكل الواجهة.
import { mountTouchControls } from './touch-controls.mjs';
import { attachTouhaUi } from './wire.mjs';
import { createHeroController } from './hero-controller.mjs';

const safe = fn => { try { return fn?.(); } catch { return undefined; } };
const subscribedTouch = new WeakSet(); const GEAR_MAX = [10.5, 17, 25, 35, 47];
// ملاحة من إحداثيات العالم: اتجاه نسبي حسابه فخ إشارة صامت (سهم معكوس = لاعب تايه)،
// فالشريحة تحسبه مرة واحدة: قدام العربية (-sin h,-cos h) ويمينها (cos h,-sin h).
export function navFromWorld({ label = 'الهدف', fromX, fromZ, heading, toX, toZ } = {}) {
  if (![fromX, fromZ, heading, toX, toZ].every(Number.isFinite)) return null;
  const dx = toX - fromX, dz = toZ - fromZ;
  const fwd = dx * -Math.sin(heading) + dz * -Math.cos(heading);
  const right = dx * Math.cos(heading) + dz * -Math.sin(heading);
  return { label: typeof label === 'string' && label.trim() ? label : 'الهدف',
    distM: Math.hypot(dx, dz), bearingDeg: Math.atan2(right, fwd) * 180 / Math.PI };
}

export function mountTouhaSlice(opts = {}) {
  const o = (opts && typeof opts === 'object') ? opts : {};
  const { game = null, doc = globalThis.document, toast = null, persist = null,
          refreshHUD = null, onInput = null, onAction = null, onOffer = null,
          onLook = null, onToggle = null, hostSlot = null, hideLegacy = undefined,
          storage = undefined, steerBar = undefined, lookSensitivity = undefined,
          onSettings = null, settings = null, touch: hostTouch = null, phoneKey = null, jobSounds = true } = o;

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

  let destroyed = false, paused = false, hostPaused = false, lastRejectSig = ''; let applyPausedRef = null; // مصدر حقيقة واحد للبوز: نية المضيف × موبايل مقفول
  const adoptedTouch = !!(hostTouch && hostTouch.ok);
  const touch = adoptedTouch ? hostTouch
    : safe(() => mountTouchControls({ doc, onInput, onLook, steerBar, lookSensitivity,
        settings: settings ?? undefined,
        onAction: a => safe(() => onAction?.(a, 'touch')) }));
  const touchOk = !!(touch && touch.ok);
  let touchWarning = (!touchOk && touch?.reason === 'already_mounted') ? 'touch_already_mounted_pass_opts_touch' : null; // لمس مضيف بلا مقبض: نجاح صامت يسيب قيادة حية ورا الموبايل
  // لمس متبنّى: callbacks الشريحة تُسلسل فوق أصليي المضيف لا تُبتلع بصمت،
  // وdestroy يلغي اشتراك الشريحة وحده. مقبض قديم بلا addCallbacks = تحذير معلن.
  let unsubTouch = null, touchSubscribed = false; const doUnsub = () => { safe(() => unsubTouch?.()); unsubTouch = null; if (adoptedTouch) subscribedTouch.delete(touch); };
  // الاشتراك مؤجل لحد ما نعرف إن التركيب مش مكرر: نسخة تانية على نفس اللمس المتبنّى كانت
  // تسجّل onAction تاني فيزدوج الكلاكس/التفاعل طول ما النسخة المكررة عايشة.
  const subscribeTouch = () => { if (touchSubscribed) return; touchSubscribed = true;
    if (adoptedTouch && subscribedTouch.has(touch)) { touchWarning = touchWarning ?? 'adopted_touch_already_subscribed'; return; } // نسخة تانية على نفس اللمس لا تزدوج
    if (adoptedTouch) subscribedTouch.add(touch);
    if (adoptedTouch && (onInput || onAction || onLook) && typeof touch.addCallbacks === 'function')
      try { unsubTouch = touch.addCallbacks({ onInput, onLook,
        onAction: onAction ? a => safe(() => onAction(a, 'touch')) : null }) ?? null; }
      catch { unsubTouch = null; touchWarning = 'adopted_touch_addCallbacks_failed'; } }; // رمي اشتراك لا موت صامت بلا تحذير
  if (adoptedTouch && (onInput || onAction || onLook)) {
    if (typeof touch.addCallbacks !== 'function')
      touchWarning = 'adopted_touch_no_addCallbacks_callbacks_ignored';
    if (onLook && touch.lookEnabled === false && !touchWarning)
      touchWarning = 'adopted_touch_no_look_rebuild_with_onLook'; // اشتراك onLook على لمس بلا منطقة نظر = نظر ميت بصمت
  }
  // كابشن تفاعل ثابت كل فريم: لا نداء setInteract (قص/فحص) لنفس label+icon؛ frame هو مالك الكابشن.
  let lastInteractKey = undefined; if (!adoptedTouch) safe(() => touch?.setInteract?.(null)); // تركيب مكرر لا يمسح كابشن النسخة الحية // undefined = لسه ما اتطبقش، null = مفيش سياق
  const applyInteract = interact => {
    const key = interact === null ? null
      : (interact && typeof interact === 'object' && typeof interact.label === 'string')
        ? interact.label + '\0' + (typeof interact.icon === 'string' ? interact.icon : '') : undefined;
    if (key !== undefined && key === lastInteractKey) return;
    lastInteractKey = key;
    try { touch?.setInteract?.(interact); } catch {} };
  const hideLegacyEff = hideLegacy === undefined ? !!hostSlot : !!hideLegacy; // hostSlot نقل المحتوى خلاص: افتراضي إخفاء القديم، وإلا زرّا موبايل باتباع المثال نفسه
  const legacyWarning = (!hideLegacyEff && safe(() => doc?.getElementById?.('phoneBtn') || doc?.getElementById?.('phone')))
    ? 'legacy_phone_visible_pass_hideLegacy_or_hostSlot' : null; // زرّي موبايل قدام اللاعب: فخ مرئي لا صامت، بلا تغيير سلوك
  if (legacyWarning) safe(() => console.warn('[touha]', legacyWarning));
  const destroyTouch = () => { if (!adoptedTouch) safe(() => touch?.destroy?.()); }; // لمس المضيف يفضل عايش بعدنا

  // fallback لمس فقط بنفس شكل النجاح كاملًا: مضيف بلا فحص ok لا يقع ولا يرمي.
  const adoptedOrig = adoptedTouch ? { mode: touch.mode, enabled: touch.enabled } : null; // fallback يرجّع لمس المضيف لوضعه، لا يسيبه معطّلًا/على رجليه
  let fallbackTouched = false; // نسخة مكررة ما استعملتش اللمس: تدميرها لا يسترجع وضعًا قديمًا فوق بوز/موبايل النسخة الأصلية
  let savedFb = null; try { const st = storage === false ? null : (storage ?? globalThis.localStorage); savedFb = JSON.parse(st?.getItem?.('touha-phone-v1') ?? 'null')?.settings ?? null; } catch {}
  let fbSettings = { buttonScale: 1, vibration: true, lookSensitivity: 1, steerSensitivity: 1, quality: 'medium',
    ...(savedFb && typeof savedFb === 'object' ? savedFb : {}),
    ...(settings && typeof settings === 'object' ? Object.fromEntries(Object.entries(settings).filter(([,v]) => v !== undefined)) : {}) }; // fallback لا يطمس جودة محفوظة بـmedium
  if (!['low','medium','high'].includes(fbSettings.quality)) fbSettings.quality = 'medium';
  const fallback = (reason, inert = false) => { if (!inert && touchOk) safe(() => onSettings?.({ ...fbSettings }, { ...fbSettings })); /* فشل كامل بلا لمس لا يفرض جودة */ return ({ // inert: نسخة مكررة لا تحرّك لمس النسخة الحية ولا تفك بوزها
    ok: touchOk, reason, touch: touchOk ? touch : null, touha: null, heroCtl: null, touchWarning, legacyWarning,
    get phoneOpen() { return false; }, get paused() { return paused; },
    get input() { return touchOk ? touch.input() : null; },
    frame(f = {}) { if (destroyed || inert) return false;
      const fr = (f && typeof f === 'object') ? f : {};
      if (fr.mode !== undefined && fr.mode !== 'foot' && fr.mode !== 'drive') return { ok: false, reason: 'unknown_mode' };
      if (typeof fr.paused === 'boolean' || fr.paused === 'true' || fr.paused === 'false') { paused = fr.paused === true || fr.paused === 'true'; fallbackTouched = true; try { touch?.setEnabled?.(!paused); } catch {} }
      if (fr.mode !== undefined && touchOk) { fallbackTouched = true; try { touch.setMode(fr.mode); } catch {} }
      if ('interact' in fr) applyInteract(fr.interact);
      return touchOk; },
    offer: () => ({ ok: false, reason }), notify: () => ({ ok: false, reason }),
    get settings() { return { ...fbSettings, ...(touchOk ? touch.settings : {}) }; },
    setSettings: p2 => { if (destroyed || inert || !p2 || typeof p2 !== 'object') return false; fbSettings = { ...fbSettings, ...p2 }; if (!['low','medium','high'].includes(fbSettings.quality)) fbSettings.quality = 'medium'; if (touchOk) safe(() => touch.setSettings(p2)); safe(() => onSettings?.({ ...p2, quality: fbSettings.quality }, { ...fbSettings })); return { ...fbSettings }; },
    setMode: m => { if (inert) return { ok: false, reason }; if (destroyed) return { ok: false, reason: 'destroyed' }; if (!touchOk) return { ok: false, reason: 'no_touch' };
      if (m !== 'foot' && m !== 'drive') return { ok: false, reason: 'unknown_mode' }; fallbackTouched = true;
      return { ok: true, mode: touch.setMode(m) }; }, // fallback يرفض وضعًا فاسدًا زي hero-controller، وبعد destroy لا يحرّك لمس المضيف
    setCarry: () => ({ ok: false, reason }), gearShift: () => ({ ok: false, reason }),
    refreshHost: () => false, ledger: () => false, sfx: () => false, setAmbience: () => false, trafficHorn: () => false, setCabin: () => false, stopTransients: () => false, event: () => false, setStamina: () => false,
    charge: () => 0, chargeTo: () => 0, cancelJob: () => ({ ok: false, reason }),
    setJobStage: () => ({ ok: false, reason }), restoreJob: () => ({ ok: false, reason }), reset: () => { if (inert) return { ok: false, reason }; if (destroyed) return { ok: false, reason: 'destroyed' }; fallbackTouched = true; paused = false; // destroy يسترجع لمس المضيف بعد reset
      lastInteractKey = null; safe(() => touch?.setInteract?.(null)); safe(() => touch?.setMode?.('drive')); safe(() => touch?.clearLatches?.()); safe(() => touch?.setEnabled?.(true)); return { ok: touchOk, reason }; }, // fallback: لاتشات لعبة قديمة لا تعيش ولو مفيش game
    rolloverDay: () => ({ ok: false, reason }),
    setPaused(v) { if (inert) return paused; if (destroyed) return false; paused = v === 'false' ? false : !!v; fallbackTouched = true; try { touch?.setEnabled?.(!paused); } catch {} return paused; },
    destroy() { if (destroyed) return; destroyed = true; paused = false; if (!inert) { lastInteractKey = null; safe(() => touch?.setInteract?.(null)); } doUnsub();
      if (adoptedOrig && fallbackTouched) { safe(() => touch.setMode?.(adoptedOrig.mode)); safe(() => touch.setEnabled?.(adoptedOrig.enabled)); } destroyTouch(); },
  }); };

  if (!game || typeof game !== 'object') { subscribeTouch();
    return fallback(touchOk ? 'touch_only_no_game' : 'no_game_no_touch'); }

  const heroCtl = createHeroController({ touch: touchOk ? touch : null });
  const initialSettings = { ...(settings && typeof settings === 'object' ? settings : {}),
    ...(lookSensitivity !== undefined ? { lookSensitivity } : {}) }; // حساسية صريحة من المضيف لا تطمسها افتراضيات
  const touha = attachTouhaUi({ game, doc, toast, persist, refreshHUD, hostSlot, hideLegacy: hideLegacyEff, storage, phoneKey,
    settings: Object.keys(initialSettings).length ? initialSettings : null, jobSounds,
    touchButtons: false, // تحكم اللمس مركّب قبلها: لا زرّي كلاكس/تفاعل
    onSettings: (partial, all) => { safe(() => touch?.setSettings?.(all)); safe(() => onSettings?.(partial, all)); },
    onAction: a => safe(() => onAction?.(a, 'phone')),
    onOffer: emitOffer,
    onToggle: open => { safe(() => heroCtl.phoneToggled(open)); safe(() => applyPausedRef?.()); safe(() => onToggle?.(open)); } }); // قفل موبايل وقائمة مفتوحة: البوز يشتغل فورًا لا فريم جاي
  if (!touha.ok) { // فشل الواجهة لا يموّت اللمس الشغال: fallback لمس فقط معلن
    safe(() => heroCtl.destroy());
    if (touha.reason !== 'already_mounted') subscribeTouch(); // مكرر: لا اشتراك تاني على نفس اللمس فيزدوج الأكشن
    return fallback(touchOk ? `touch_only_${touha.reason ?? 'ui_failed'}` : (touha.reason ?? 'ui_failed'), touha.reason === 'already_mounted');
  }
  subscribeTouch();
  applyPausedRef = () => { paused = hostPaused && !touha.phone?.open; safe(() => touha.setPaused(paused)); safe(() => heroCtl.setHostEnabled(!paused)); };
  safe(() => heroCtl.setAudio({ step: (...a) => touha.step(...a), sfx: n => touha.sfx(n) })); // خطوات/خبطة ببوابة بوز/تعليق لا كائن خام
  if (!adoptedTouch) safe(() => touch?.setInteract?.(null)); // زر تفاعل بلا سياق باهت من أول فريم، لا دوسة في الهوا
  safe(() => touch?.setSettings?.(touha.settings)); // إعدادات محفوظة تُطبق على اللمس عند التركيب
  safe(() => onSettings?.({ ...touha.settings }, touha.settings)); // أول نداء partial=all: تطبيق partial.quality وحده لا يفوّت الجودة المحفوظة
  // كائنات فريم معاد استعمالها: syncAudio/setNav يقرآنها لحظيًا ولا يحتفظان بها، فلا تخصيص كل فريم.
  const audioFrame = { engineOn: undefined, rpm: undefined, load: 0.3, hornHeld: false, stamina: undefined };
  const navFrame = { label: 'الهدف', distM: undefined, bearingDeg: undefined };

  let derivedGear = 1, lastSpeedMs = null, smoothLoad = 0.12, lastGearSeen = null, prevMode = heroCtl.mode; // ناقل مشتق بهيستيريسيس: حد النقلة لا يهتز ولا يصوّت كل فريم
  return {
    ok: true, touch: touchOk ? touch : null, touha, heroCtl, touchWarning, legacyWarning,
    get phoneOpen() { return !!touha.phone?.open; }, get paused() { return paused; },
    get input() { return touchOk ? touch.input() : null; }, // استطلاع بدل callbacks: المضيف يبوّب كيبورده من حلقته
    // نداء فريم واحد عند المضيف. mode/carry: نزول/ركوب وحمل (رفض hands_full يرجع
    // مرة واحدة لا يحجب نتيجة البطل كل فريم)، interact/nav كل فريم، hero لخطوة البطل.
    frame(f = {}) {
      if (destroyed) return false;
      const fr = (f && typeof f === 'object') ? f : {};
      if (typeof fr.paused === 'boolean' || fr.paused === 'true' || fr.paused === 'false') { fr.paused = fr.paused === true || fr.paused === 'true'; // نص dataset زي setPaused
        // paused قائمة/قبل البدء بس: تمرير phoneOpen فيه كان يجمّد البطارية والعروض والموبايل مفتوح (دمج e62984f) فالشريحة تستثني فتح موبايلها بنفسها
        hostPaused = fr.paused; applyPausedRef(); // نفس نية المضيف من frame أو setPaused: نتيجة واحدة
      }
      const wantMode = fr.mode ?? fr.hero?.mode; // hero.mode مقبول زي mode العلوي
      let modeResult = null;
      const keepReject = r => { if (r && r.ok === false && !(modeResult && modeResult.ok === false)) modeResult = r; else if (!modeResult) modeResult = r ?? modeResult; }; // رفض carry لا يدفنه نجاح mode
      const applyCarry = () => { if (fr.carry !== undefined && fr.carry !== heroCtl.carry)
        keepReject(safe(() => heroCtl.setCarry(fr.carry))); };
      const applyMode = () => { if (wantMode !== undefined && wantMode !== heroCtl.mode)
        keepReject(safe(() => heroCtl.setMode(wantMode))); };
      if (wantMode === 'drive') { applyCarry(); applyMode(); } // فضّي الإيد قبل الركوب
      else { applyMode(); applyCarry(); } // انزل الأول ثم اشيل الشنطة، في نفس الفريم
      if (destroyed) return false; // destroy من onInput أثناء applyMode/Carry
      if (heroCtl.mode !== prevMode) { prevMode = heroCtl.mode; if (!paused) safe(() => touha.event('door')); }
      if ('interact' in fr) applyInteract(fr.interact); // كابشن ثابت: لا قص/فحص نص كل فريم
      if ('nav' in fr) safe(() => touha.setNav(fr.nav));
      else if (fr.navTarget && fr.player) { const nav = navFromWorld({ label: fr.navTarget.label,
        fromX: fr.player.x, fromZ: fr.player.z, heading: fr.player.heading, toX: fr.navTarget.x, toZ: fr.navTarget.z });
        if (nav) { navFrame.label = nav.label; navFrame.distM = nav.distM; navFrame.bearingDeg = nav.bearingDeg; safe(() => touha.setNav(navFrame)); }
        else safe(() => touha.setNav(null)); } // كائن ملاحة واحد معاد استعماله، والسهم محسوب صح مرة واحدة
      else if ('navTarget' in fr) safe(() => touha.setNav(null)); // هدف خلص: حبة قديمة مجمدة على راكب منتهٍ لا تعيش
      safe(() => touha.sync(fr.dt)); if (destroyed) return false; // destroy من onOffer أثناء sync
      { const needInp = !paused && (fr.hornHeld === undefined ||
          (fr.load === undefined && ((fr.throttle === undefined && fr.reverse === undefined) || fr.brake === undefined)));
        const inp = touchOk && needInp ? safe(() => touch.input()) : null; // بوز/قيم صريحة: لا استطلاع لمس كل فريم
        const hasAudio = fr.rpm !== undefined || fr.hornHeld !== undefined || fr.engineOn !== undefined || fr.speedMs !== undefined || fr.gear !== undefined || fr.throttle !== undefined;
        const speedAbs = Number.isFinite(fr.speedMs) ? Math.abs(fr.speedMs) : NaN;
        const gearMax = GEAR_MAX; // م/ث تقريبية لعربية مصرية قديمة
        const gearRaw = (typeof fr.gear === 'number' || (typeof fr.gear === 'string' && fr.gear.trim() !== '')) ? Number(fr.gear) : NaN; // null/''/true لا تصبح مور
        const explicitGear = Number.isFinite(gearRaw) ? Math.min(5, Math.max(-1, Math.trunc(gearRaw))) : null;
        let teleport = false;
        if (explicitGear === null && Number.isFinite(fr.speedMs)) {
          if (fr.speedMs < -0.1) derivedGear = -1;
          else if (derivedGear < 1 || lastSpeedMs === null || Math.abs(fr.speedMs - lastSpeedMs) > 12) {
            teleport = lastSpeedMs !== null && Math.abs(fr.speedMs - lastSpeedMs) > 12;
            derivedGear = 1; while (derivedGear < 5 && fr.speedMs > gearMax[derivedGear - 1] * 0.88) derivedGear += 1;
          } else {
            while (derivedGear < 5 && fr.speedMs > gearMax[derivedGear - 1] * 0.88) derivedGear += 1;
            while (derivedGear > 1 && fr.speedMs < gearMax[derivedGear - 2] * 0.62) derivedGear -= 1;
          }
        }
        const gear = explicitGear ?? (Number.isFinite(fr.speedMs) ? derivedGear : undefined);
        const kb = fr.hero?.keyboard;
        const throttle = Number.isFinite(fr.throttle) ? Math.min(1, Math.max(0, fr.throttle))
          : Number.isFinite(fr.reverse) ? Math.min(1, Math.max(0, fr.reverse)) * 0.5
          : inp?.gas ? 1 : (kb && Number.isFinite(kb.z) && kb.z > 0 ? Math.min(1, kb.z) : null); // دعسة كيبورد W تزوّد زي اللمس
        const brakeIn = Number.isFinite(fr.brake) ? Math.min(1, Math.max(0, fr.brake)) : inp?.brake ? 1 : (kb && Number.isFinite(kb.z) && kb.z < 0 ? Math.min(1, -kb.z) : 0);
        const dtA = Number.isFinite(fr.dt) && fr.dt > 0 ? Math.min(0.05, fr.dt) : 1 / 60; // قص محاكاة index: صرير فرامل لا يختفي عند لاج
        const accel = Number.isFinite(fr.speedMs) && lastSpeedMs !== null && !teleport ? (fr.speedMs - lastSpeedMs) / dtA : 0;
        const loadTarget = fr.load !== undefined ? Math.min(1, Math.max(0, Number(fr.load) || 0))
          : throttle !== null ? Math.min(1, throttle * (brakeIn > 0.5 ? 0.35 : 1))
          : brakeIn > 0 ? 0.03 : Math.min(1, Math.max(0.05, 0.35 + accel * 0.18)); // رفع رجل/فرملة يقفل الحمل، تثبيت سرعة وسط
        smoothLoad = fr.load !== undefined ? loadTarget : smoothLoad + (loadTarget - smoothLoad) * Math.min(1, dtA * 8); // صريح يكسب فورًا، مشتق يتنعّم
        if (Number.isFinite(fr.speedMs)) lastSpeedMs = fr.speedMs;
        const band = gear === -1 ? Math.min(1, speedAbs / 4.2)
          : gear === 0 ? 0
          : Number.isFinite(speedAbs) && gear ? Math.min(1, Math.max(0,
              (speedAbs - (gear === 1 ? 0 : gearMax[gear - 2] * 0.62)) /
              (gearMax[gear - 1] * 0.88 - (gear === 1 ? 0 : gearMax[gear - 2] * 0.62)))) : NaN;
        const rpmRaw = (typeof fr.rpm === 'number' || (typeof fr.rpm === 'string' && fr.rpm.trim() !== '')) ? Number(fr.rpm) : NaN;
        const rpm = Number.isFinite(rpmRaw) ? (rpmRaw > 1.5 ? Math.min(1, Math.max(0, (rpmRaw - 900) / 4100)) : Math.min(1, Math.max(0, rpmRaw)))
          : Number.isFinite(band) ? Math.min(1, (speedAbs < 0.1 && throttle > 0
              ? 0.03 + throttle * 0.55 // تزويد واقف في المور/الأول
              : 0.03 + band * 0.62 + (throttle ?? 0) * 0.10)) : undefined; // سلانسيه قريب 900 لفة لا 2000، وهبوط واضح عند النقلة
        const foot = wantMode === 'foot' || heroCtl.mode === 'foot';
        if (gear != null && lastGearSeen != null && gear !== lastGearSeen && !foot && !paused) safe(() => heroCtl.gearShift(0.7)); // يد على الفتيس مع صوت النقلة
        if (gear != null) lastGearSeen = gear;
        if (!foot && !paused && brakeIn > 0.5 && Number.isFinite(speedAbs) && speedAbs > 8 && accel < -4) safe(() => touha.sfx('brake')); // صرير فرملة جامدة، خنق المحرك يمنع التكرار
        safe(() => touch?.setBrakeLabel?.(Number.isFinite(fr.speedMs) && fr.speedMs > 0.5 ? 'فرامل' : 'رجوع'));
        audioFrame.engineOn = hasAudio ? (fr.engineOn ?? (foot ? false : true)) : undefined;
        audioFrame.rpm = hasAudio ? rpm : undefined; audioFrame.gear = gear; audioFrame.gearSound = !teleport; // نقلة صريحة مع rpm حقيقي تصوّت زي المشتقة
        audioFrame.load = smoothLoad;
        audioFrame.cabin = fr.cabin ?? fr.insideCar ?? (foot ? 0 : hasAudio ? 0.72 : undefined);
        audioFrame.hornHeld = foot ? false : fr.hornHeld ?? inp?.hornHeld ?? false;
        audioFrame.ambience = fr.ambience ?? (foot ? 0.45 : 0.3 + Math.min(0.35, (Number.isFinite(speedAbs) ? speedAbs : 0) / 30 * 0.35));
        audioFrame.stamina = heroCtl.hero?.stamina;
        safe(() => touha.syncAudio(audioFrame)); } // كائن صوت واحد معاد استعماله؛ هوا سرعة فوق شارع أساسي، وصريح المضيف يكسب
      let heroResult = null;
      if (fr.hero && typeof fr.hero === 'object') {
        try { heroResult = heroCtl.step(fr.hero.dt ?? fr.dt, { ...fr.hero, surface: fr.hero.surface ?? fr.surface, phone: touha.phone }) ?? null; } catch {} }
      if (modeResult && modeResult.ok === false) {
        const sig = `${wantMode}|${fr.carry}|${modeResult.reason}`;
        if (sig !== lastRejectSig) { lastRejectSig = sig; return modeResult; } // رفض متكرر بنفس الحالة لا يحجب البطل
      } else lastRejectSig = '';
      return heroResult ?? true;
    },
    offer: o2 => { // id يُعاد استعماله بعد إلغاء من الشريط/انتهاء: نسيان التوقيع قبل العرض الجديد لو مفيش حي بنفس id، فالقبول التاني يوصل المضيف
      const live = touha.phone?.offer, job = touha.phone?.activeJob;
      if (o2 && o2.id !== undefined) { const nk = (o2.kind === 'delivery' ? 'delivery' : 'job');
        const liveSame = live && String(live.id) === String(o2.id) && (live.kind === 'delivery' ? 'delivery' : 'job') === nk;
        const jobSame = job && String(job.id) === String(o2.id) && (job.kind === 'delivery' ? 'delivery' : 'job') === nk;
        if (!liveSame && !jobSame) forgetOffer({ kind: nk, id: o2.id }); } // id لكل نظام لوحده: طلب job X شغال لا يحجب انتهاء delivery X المعاد، والعكس
      return touha.offer(o2); },
    notify: (ch, text) => touha.notify(ch, text),
    charge: s => touha.charge(s),
    chargeTo: t => touha.chargeTo(t),
    cancelJob: () => { const r = touha.cancelJob(); if (r?.ok) forgetOffer(r.offer); return r; },
    setJobStage: s => { const before = touha.phone?.activeJob; const r = touha.setJobStage(s);
      if (s === 'done' || s === 'cancelled') forgetOffer(before); return r; }, // id معاد استعماله بعد الإنهاء يعيش
    ledger: (label, delta, opts) => touha.ledger(label, delta, opts),
    restoreJob: job => touha.restoreJob(job),
    get settings() { return touha.settings; },
    setSettings: p2 => touha.setSettings(p2),
    setMode: m => { const r = heroCtl.setMode(m); if (r?.ok) lastRejectSig = ''; return r; }, setCarry: c => { const r = heroCtl.setCarry(c); if (r?.ok) lastRejectSig = ''; return r; }, // إصلاح مباشر لا يحجب رفضًا جديدًا
    gearShift: sec => heroCtl.gearShift(sec), refreshHost: () => touha.hud?.refreshHost?.() ?? false,
    sfx: name => touha.sfx(name), setAmbience: lv => touha.setAmbience(lv), trafficHorn: o => touha.trafficHorn(o), setCabin: v => touha.setCabin(v), stopTransients: () => touha.stopTransients(), event: name => touha.event(name), setStamina: v => touha.setStamina(v), // شكل النجاح زي fallback: مضيف لا يرمي TypeError لما اللعبة جاهزة
    rolloverDay: (need, dayKey) => { seenOfferEvents.clear(); return touha.rolloverDay(need, dayKey); }, // مفتاح اليوم يوصل: تكرار لا يحيي مدفوع // يوم جديد: id الأمس لا يحجب عرض النهارده
    reset(o2) { if (destroyed) return { ok: false, reason: 'destroyed' }; seenOfferEvents.clear(); lastRejectSig = ''; paused = false; hostPaused = false; derivedGear = 1; lastSpeedMs = null; smoothLoad = 0.12; lastGearSeen = null; prevMode = 'drive'; lastInteractKey = null; safe(() => touch?.setInteract?.(null)); safe(() => heroCtl.reset()); safe(() => touch?.clearLatches?.()); safe(() => touch?.setMode?.('drive')); return touha.reset(o2); }, // بطل/وضع/بوز لا يورثوا؛ وبعد destroy لا تحريك للمس مضيف
    setPaused(v) { if (destroyed) return false; hostPaused = v === 'false' ? false : !!v; applyPausedRef(); return paused; },
    destroy() { if (destroyed) return; destroyed = true; paused = false; hostPaused = false;
      safe(() => touch?.setInteract?.(null)); // teardown لمس/بطل قبل إعلانات touha: إعادة تركيب داخل onOffer تنجح
      doUnsub(); safe(() => heroCtl.destroy());
      if (adoptedOrig) { safe(() => touch.setMode?.(adoptedOrig.mode)); safe(() => touch.setEnabled?.(adoptedOrig.enabled)); } destroyTouch();
      safe(() => touha.destroy()); },
  };
}
