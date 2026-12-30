// غراء البطل: يجمع movement + grips + touch + حالة الموبايل في عقد واحد عند مختار.
//   import { createHeroController } from './src/ui/touha/hero-controller.mjs';
//   const heroCtl = createHeroController({ touch }); // الصوت ييجي بعد attach: heroCtl.setAudio(touha.audio)
//   const touha = attachTouhaUi({ game, onToggle: open => heroCtl.phoneToggled(open), onAction, onOffer, ... });
//   heroCtl.setAudio(touha.audio);
//   // كل فريم: const r = heroCtl.step(dt, { keyboard, gameHeading: player.heading, colliders, phone: touha.phone });
//   // gameHeading يتحول داخليًا (قدام العربية -Z عكس قدام البطل +Z)؛ أو cameraYaw باصطلاح البطل مباشرة.
// فتح الموبايل يضبط مسكة phone ويعطل اللمس بنفسه، وغلقه/موته يرجع مسكة الحمل
// (شنطة/صينية/فاضي) أو الدركسيون، واللمس يرجع بوضعه. لا يلمس index.html ولا game.
import { createHeroState, setGrip, stepHero } from './movement.mjs';
import { createGripAnimator, steeringHands } from './grips.mjs';
import { heroYawFromHeading } from './touch-controls.mjs';
import { batteryDead } from './phone-state.mjs';

const CARRY = ['none', 'bag', 'tray']; // اللي يتشال على الرجلين؛ phone/steering/gear حالات لا حمل
const safe = fn => { try { return fn?.(); } catch { return undefined; } };

export function createHeroController(opts = {}) {
  const { touch = null } = (opts && typeof opts === 'object') ? opts : {};
  let audio = (opts && typeof opts === 'object') ? (opts.audio ?? null) : null;
  let hero = (opts?.hero && typeof opts.hero === 'object') ? opts.hero : createHeroState();
  { const fields = [...Object.keys(createHeroState()), '_hitLatch'];
    const readonly = !Object.isExtensible(hero) || fields.some(k => { const d = Object.getOwnPropertyDescriptor(hero, k);
      return d && (('writable' in d && !d.writable) || ('set' in d && !d.set)); });
    if (readonly) hero = { ...createHeroState(), ...hero }; } // sealed/readonly جزئيًا: نسخة قابلة للكتابة، لا كذب مسكة ولا رمي في أول خطوة
  const animator = createGripAnimator('none');
  let mode = touch?.mode === 'foot' ? 'foot' : 'drive'; const origTouchMode = mode; // احترام وضع اللمس القائم: المنشئ لا يبدّل وضع مضيف، والتدمير يرجع له
  let carry = 'none';
  let phoneOpen = false;
  let hostEnabled = touch && typeof touch.enabled === 'boolean' ? touch.enabled : true; const origTouchEnabled = hostEnabled; // تدمير أثناء بوز يرجّع لمس المضيف لحالته الأصلية لا معطّلًا للأبد // بوابة قائمة/إيقاف قائمة لا تُفتح بالمنشئ
  let gearLeft = 0;         // مسكة فتيس مؤقتة أثناء النقلة ثم دركسيون
  let destroyed = false;
  const inputScratch = { x: 0, z: 0, run: false }; // إدخال مُعاد استعماله: لا كائن جديد كل فريم
  const fin0 = v => Number.isFinite(v) ? v : 0;
  const poseFields = () => ({ lean: fin0(hero.lean), turnLean: fin0(hero.turnLean), turnRate: fin0(hero.turnRate),
    gaitPhase: fin0(hero.gaitPhase), cadence: fin0(hero.cadence), stepCount: fin0(hero.stepCount),
    stepInterval: fin0(hero.cadence) > 0.2 ? 1 / hero.cadence : 0 }); // NaN لا يعدي في pose القيادة

  const gripNow = () => mode === 'drive' ? (phoneOpen ? 'phone' : gearLeft > 0 ? 'gear' : 'steering') // موبايل مفتوح في العربية: مسكته موبايل لا دركسيون
    : (phoneOpen ? 'phone' : carry);
  const apply = () => { // نقطة واحدة للحقيقة: حركة وأصابع ولمس يتفقوا دايمًا
    const g = gripNow();
    setGrip(hero, g);
    animator.setGrip(g);
    if (touch) { safe(() => touch.setMode?.(mode)); safe(() => touch.setEnabled?.(hostEnabled && !destroyed && (mode === 'foot' || !phoneOpen))); }
    return g;
  };
  apply();
  function syncPhoneInner(phone) { // كل فريم من touha.phone: موت بطارية/غلق خارجي يُلقط بلا انتظار callback
    if (destroyed || !phone || typeof phone !== 'object') return false;
    const open = (phone.open === true || phone.open === 'true') && !batteryDead(phone); // open:'false' النصية كانت تفتح // نفس حكم phone-state: NaN/'0' ميت لا مسكة موبايل للأبد
    if (open === phoneOpen) return false;
    phoneOpen = open;
    if (open) gearLeft = 0; // نقلة اتقطعت بالموبايل لا ترجع من الموت بعد قفله
    apply();
    return true;
  }

  return {
    hero, animator,
    get mode() { return mode; },
    get carry() { return carry; },
    get phoneOpen() { return phoneOpen; },
    get grip() { return gripNow(); },

    setMode(next) { // 'drive' | 'foot' — النزول من العربية والركوب
      if (destroyed) return { ok: false, reason: 'destroyed' };
      if (next !== 'drive' && next !== 'foot') return { ok: false, reason: 'unknown_mode' };
      if (next === 'drive' && mode === 'foot' && carry !== 'none')
        return { ok: false, reason: 'hands_full' }; // شنطة/صينية في الإيد: المضيف يخزنها، لا إخفاء صامت
      mode = next; hero._hitLatch = false; // خبطة بعد ركوب/نزول لا يحجبها لاتش قيادة
      if (mode === 'foot') gearLeft = 0;
      return { ok: true, mode, grip: apply() };
    },
    setHostEnabled(v) { // قائمة/إيقاف عند المضيف: قفل الموبايل لا يفتح لمسًا مقفولًا من المضيف
      if (destroyed) return { ok: false, reason: 'destroyed' };
      hostEnabled = v === true || v === 'true';
      apply();
      return { ok: true, hostEnabled };
    },
    gearShift(seconds = 0.7) { // إيد على الفتيس أثناء النقلة ثم ترجع للدركسيون وحدها
      if (destroyed) return { ok: false, reason: 'destroyed' };
      if (mode !== 'drive') return { ok: false, reason: 'not_driving' };
      if (phoneOpen) return { ok: false, reason: 'phone_open' }; // إيد على الموبايل: لا نقلة تظهر متأخرة بعد قفله
      gearLeft = Number.isFinite(seconds) ? Math.min(2, Math.max(0.1, seconds)) : 0.7;
      return { ok: true, grip: apply() };
    },
    setAudio(next) { if (destroyed) return { ok: false, reason: 'destroyed' }; audio = next ?? null; return { ok: true }; }, // صوت wire بعد إنشائه، بلا مرجع قبل وجوده
    setCarry(next) { // شنطة/صينية/فاضي — والموبايل المفتوح يغطيها مؤقتًا لا يلغيها
      if (destroyed) return { ok: false, reason: 'destroyed' };
      if (!CARRY.includes(next)) return { ok: false, reason: 'unknown_carry' };
      if (mode === 'drive' && next !== 'none') return { ok: false, reason: 'driving' }; // لا شنطة تظهر في الإيد بعد النزول متجاوزة hands_full
      carry = next;
      return { ok: true, carry, grip: apply() };
    },
    phoneToggled(open) { // من onToggle في wire: فتح يعطل اللمس ويبدل المسكة فورًا
      if (destroyed) return { ok: false, reason: 'destroyed' };
      phoneOpen = open === true || open === 'true';
      if (phoneOpen) gearLeft = 0;
      return { ok: true, phoneOpen, grip: apply() };
    },
    reset() { if (destroyed) return { ok: false, reason: 'destroyed' };
      mode = 'drive'; carry = 'none'; phoneOpen = false; gearLeft = 0; hostEnabled = true; // لعبة جديدة تفك بوابة بوز اللعبة القديمة: reset أثناء بوز لا يسيب لمسًا وبطلًا معطّلين
      hero.x = 0; hero.z = 0; hero.vx = 0; hero.vz = 0; hero.ax = 0; hero.az = 0; hero.heading = 0;
      hero.turnRate = 0; hero.lean = 0; hero.turnLean = 0; hero.gaitPhase = 0; hero.cadence = 0; hero.stride = 0; hero.stepCount = 0; hero._hitLatch = false; // طور مشية اللعبة الجديدة على نفس القدم
      hero.moving = false; hero.stamina = 1; hero.exhausted = false;
      return { ok: true, mode, carry, grip: apply() }; }, // لعبة جديدة: لا وضع/حمل/تعب/موضع موروث يرفض الركوب hands_full
    syncPhone: syncPhoneInner,
    step(dt, frame = {}) {
      const f = (frame && typeof frame === 'object') ? frame : {};
      if (destroyed) return { speed: 0, moving: false, stamina: hero.stamina, hit: false, stepped: false, steps: 0,
        grip: gripNow(), mode, pose: animator.pose(), hands: null, ...poseFields() }; // تدمير نهائي: لا apply يعيد تعطيل اللمس
      if (f.phone) syncPhoneInner(f.phone); // بلا this: فكّ step من الكائن لا يوقع اللعبة // مزامنة موبايل حتى أثناء إيقاف المضيف: قفله لا يسيب لمسًا معطّلًا بعد الرجوع
      if (!hostEnabled) return { speed: 0, moving: false, stamina: hero.stamina, hit: false, stepped: false, steps: 0,
        grip: gripNow(), mode, pose: animator.pose(), hands: null, ...poseFields() }; // قائمة/إيقاف المضيف تجمّد الحركة والمسكة، لا اللمس بس
      if (gearLeft > 0) { gearLeft -= dt === Infinity ? 0.5 : Math.min(0.5, Math.max(0, Number.isFinite(dt) ? dt : 0)); // Infinity سقف لا تجميد فتيس // زمن حقيقي كالحركة: فريم بطيء لا يطوّل مسكة الفتيس
        if (gearLeft <= 0) { gearLeft = 0; apply(); } } // رجوع اليد للدركسيون بعد النقلة
      const pose = animator.update(dt);
      if (mode === 'drive') { const dStep = dt === Infinity ? 0.5 : Math.min(0.5, Math.max(0, Number.isFinite(dt) ? dt : 0));
        hero.stamina = Math.min(1, Math.max(0, (Number.isFinite(hero.stamina) ? hero.stamina : 1) + 0.05 * dStep)); if (hero.stamina >= 0.25) hero.exhausted = false; // قاعد سايق: التعب يرجع، وInfinity بسقف 0.5ث زي باقي المسارات
        // قاعد: ميلان/إيقاع المشية ينحسران لصفر بدل تجميد آخر وضعية مشي
        const decay = Math.exp(-dStep / 0.12);
        hero.lean = fin0(hero.lean) * decay; hero.turnLean = fin0(hero.turnLean) * decay;
        hero.cadence = fin0(hero.cadence) * Math.exp(-dStep / 0.15); if (hero.cadence < 0.01) hero.cadence = 0;
        hero.turnRate = 0; hero.ax = 0; hero.az = 0; hero.vx = 0; hero.vz = 0; hero.moving = false; // مسكة موبايل في العربية canWalk: سرعة جري قديمة كانت تنزلق بعد النزول 1.49م
        // قاعد: لا مشي، بس المسكة بتتحرك لشكلها
        const g = gripNow(), wh = f.wheel ? steeringHands(f.wheel.center, f.wheel.angle, f.wheel.radius) : null;
        return { speed: 0, moving: false, stamina: hero.stamina, hit: false, stepped: false, steps: 0,
                 grip: g, mode, pose: pose.pose, ...poseFields(),
                 hands: !wh || g === 'phone' ? null : g === 'gear' ? { ...wh, right: null } : wh }; } // موبايل/فتيس: لا إيدين على الطارة معًا
      // على الرجلين: اللمس يفضل مفعّلًا والموبايل مفتوح (يمشي بمسكة موبايل ×0.72، جولة 22)؛ التعطيل للقيادة بس
      const yaw = Number.isFinite(f.cameraYaw) ? f.cameraYaw : heroYawFromHeading(f.gameHeading); const ti = touch?.heroInput ? safe(() => touch.heroInput(yaw)) : null; // gameHeading عربية يتحول، لا مشي للخلف
      const kbRaw = f.keyboard;
      const kb = kbRaw && Number.isFinite(kbRaw.x) && Number.isFinite(kbRaw.z) ? { x: kbRaw.x, z: kbRaw.z, run: kbRaw.run === true || kbRaw.run === 'true' } : null; // إدخال نصي لا يحجب اللمس
      const tiMag = ti ? Math.hypot(ti.x ?? 0, ti.z ?? 0) : 0, kbMag = kb ? Math.hypot(kb.x, kb.z) : 0;
      const src = tiMag > 0.12 && tiMag >= kbMag ? ti : kbMag > 0.05 ? kb : (tiMag > 0.12 ? ti : (ti ?? kb)); // لمس خفيف لا يحجب كيبورد أقوى
      inputScratch.x = src?.x ?? 0; inputScratch.z = src?.z ?? 0;
      inputScratch.run = src === ti ? (ti?.run === true || ti?.run === 'true') : !!kb?.run; // جري من مصدر الاتجاه بس، لا لاتش لمس يفرض جري كيبورد
      const wasHit = !!hero._hitLatch;
      const r = stepHero(hero, inputScratch, dt, f.colliders ?? [], f.dynamicColliders ?? []);
      hero._hitLatch = !!r.hit; if (r.hit && !wasHit) { safe(() => audio?.sfx?.('click')); safe(() => touch?.buzz?.(18)); }
      if (hero.exhausted) safe(() => touch?.clearRunLatch?.());
      const interval = r.stepInterval > 0 ? r.stepInterval : (r.speed > 1.4 ? 0.3 : 0.51);
      for (let i = 0; i < Math.min(3, r.steps ?? (r.stepped ? 1 : 0)); i++)
        safe(() => audio?.step?.(r.speed, i * interval, f.surface)); // فاصل إيقاع فعلي + سطح من المضيف
      return { ...r, mode, pose: pose.pose, hands: null };
    },
    destroy() { // اللمس يرجع لمضيفه مفعّلًا: لا تحكم ميت بعد التدمير
      if (destroyed) return;
      destroyed = true;
      phoneOpen = false;
      gearLeft = 0;
      try { hero.vx = 0; hero.vz = 0; hero.ax = 0; hero.az = 0; hero.turnRate = 0; hero.cadence = 0;
      hero.lean = 0; hero.turnLean = 0; hero.moving = false; } catch {} // بطل مجمّد لا يمنع استرجاع اللمس // بطل مجمّد لا يمنع استرجاع اللمس
      setGrip(hero, mode === 'drive' ? 'steering' : carry);
      animator.setGrip(hero.grip, 0); // وضعية نهائية لا أصابع مجمدة في نص انتقال
      if (touch) { safe(() => touch.setMode?.(origTouchMode)); safe(() => touch.setEnabled?.(hostEnabled)); } // بوابة مضيف قائمة لا تُفتح بالتدمير؛ mount يرجّع لمسًا متبنّى لأصله بعده // لمس متبنّى يرجع لوضعه الأصلي: تدمير لا يقلب foot لdrive والبطل بره العربية
    },
  };
}
