// غراء البطل: يجمع movement + grips + touch + حالة الموبايل في عقد واحد عند مختار.
//   import { createHeroController } from './src/ui/touha/hero-controller.mjs';
//   const heroCtl = createHeroController({ touch }); // الصوت ييجي بعد attach: heroCtl.setAudio(touha.audio)
//   const touha = attachTouhaUi({ game, onToggle: open => heroCtl.phoneToggled(open), onAction, onOffer, ... });
//   heroCtl.setAudio(touha.audio);
//   // كل فريم: const r = heroCtl.step(dt, { keyboard, gameHeading: player.heading, colliders, phone: touha.phone });
//   // gameHeading يتحول داخليًا (قدام العربية -Z عكس قدام البطل +Z)؛ أو cameraYaw باصطلاح البطل مباشرة.
// فتح الموبايل يضبط مسكة phone واللمس يفضل حيًا (مثبت عربية r72/مشي)، وغلقه/موته يرجع مسكة الحمل
// (شنطة/صينية/فاضي) أو الدركسيون، واللمس يرجع بوضعه. لا يلمس index.html ولا game.
import { createHeroState, setGrip, stepHero } from './movement.mjs';
import { createGripAnimator, steeringHands, motorcycleHands, strapHand } from './grips.mjs';
import { heroYawFromHeading } from './touch-controls.mjs';
import { batteryDead } from './phone-state.mjs';

const CARRY = ['none', 'bag', 'tray']; // اللي يتشال على الرجلين؛ phone/steering/gear حالات لا حمل
const safe = fn => { try { return fn?.(); } catch { return undefined; } };
const numStr = v => Number.isFinite(v) ? v : (typeof v === 'string' && v.trim() !== '' && Number.isFinite(+v) ? +v : NaN); // dataset نصي زي باقي العقود
const hostBool = v => v === 'false' || v === '0' ? false : !!v; // 1/'true' فتح، 'false'/'0'/0 قفل — زي setPaused عند المضيف

const touchOwners = new WeakMap();
export function createHeroController(opts = {}) {
  const o = (opts && typeof opts === 'object') ? opts : {};
  const get = k => { try { return o[k]; } catch { return undefined; } }; // getter رامٍ في opts لا يوقع المنشئ
  const touch = get('touch') ?? null;
  let audio = get('audio') ?? null;
  const heroIn = get('hero');
  let hero = (heroIn && typeof heroIn === 'object') ? heroIn : createHeroState();
  { const fields = [...Object.keys(createHeroState()), '_hitLatch'];
    const readonly = !Object.isExtensible(hero) || fields.some(k => { const d = Object.getOwnPropertyDescriptor(hero, k);
      return d && (('writable' in d && !d.writable) || ('set' in d && !d.set)); });
    if (readonly) { const base = createHeroState(); hero = { ...base };
      for (const k of Object.keys(heroIn)) { try { hero[k] = heroIn[k]; } catch {} } } } // sealed/getter رامٍ: نسخة قابلة للكتابة بقيم آمنة لكل حقل
  let mode = safe(() => touch?.mode) === 'foot' ? 'foot' : 'drive'; const origTouchMode = mode; // احترام وضع اللمس القائم: المنشئ لا يبدّل وضع مضيف، والتدمير يرجع له
  const animator = createGripAnimator(mode === 'drive' ? 'steering' : 'none'); // r264 بداية drive بأصابع none كانت تحتاج0.28ث إغلاق على الطارة؛ اليمين (فتيس/موبايل/حمل/باب)
  const animatorLeft = createGripAnimator(mode === 'drive' ? 'steering' : 'none'); // الشمال تبقى على الطارة أثناء الفتيس/الموبايل بدل ما تلبس وضعية اليمين
  let carry = 'none';
  let strap = false; // يد شمال على حزام ميكروباص معلّق، واليمين للحمل/الموبايل
  let swayPrev = { pitch: 0, roll: 0 };
  let phoneOpen = false;
  const touchEnabled0 = safe(() => touch?.enabled);
  let hostEnabled = typeof touchEnabled0 === 'boolean' ? touchEnabled0 : true; const origTouchEnabled = hostEnabled; // تدمير أثناء بوز يرجّع لمس المضيف لحالته الأصلية لا معطّلًا للأبد // بوابة قائمة/إيقاف قائمة لا تُفتح بالمنشئ
  let gearLeft = 0;         // مسكة فتيس مؤقتة أثناء النقلة ثم دركسيون
  let doorLeft = 0;
  let canRunPrev = true; // r68 حافة منع الجري تمسح اللاتش مرة واحدة         // مسكة مقبض باب مؤقتة على الرجلين ثم ترجع اليد فاضية
  let destroyed = false;
  const inputScratch = { x: 0, z: 0, run: false }; // إدخال مُعاد استعماله: لا كائن جديد كل فريم
  const fin0 = v => Number.isFinite(v) ? v : 0;
  const fillPose = r => { const hv = k => fin0(safe(() => hero[k])); r.lean = hv('lean'); r.turnLean = hv('turnLean'); r.turnRate = hv('turnRate');
    r.gaitPhase = hv('gaitPhase'); r.cadence = hv('cadence'); r.stepCount = hv('stepCount');
    r.stepInterval = r.cadence > 0.2 ? 1 / r.cadence : 0; r.gaitAmp = 0; r.strideLength = 0; r.phaseRate = 0; r.stepHeading = fin0(safe(() => hero.heading)); r.misalign = 0; return r; }; /* r353 نتيجة قيادة كانت ناقصة حقول المشي فحساب المضيف عليها NaN */ // NaN لا يعدي في pose القيادة؛ بلا كائن+spread كل فريم
  const tiScratch = { x: 0, z: 0, run: false }; // إدخال لمس خدش إن قبله touch (المتبنّى قد يرجع كائنه)

  const gripNow = () => mode === 'drive' ? (doorLeft > 0 ? 'door' : gearLeft > 0 ? 'gear' : 'steering') /* r353 موبايل العربية على المثبت لا في اليد: مسكة phone كانت تمنع الفتيس والباب رغم يد يمين حرة */ /* r195 يد على مقبض الباب لحظة الركوب قبل الطارة */ // موبايل مفتوح في العربية: مسكته موبايل لا دركسيون
    : mode === 'motorcycle' ? (phoneOpen ? 'phone' : 'motorcycle') // موبايل على الجادون: يمين للموبايل وشمال تفضل على القبضة
    : (phoneOpen ? 'phone' : doorLeft > 0 ? 'door' : carry);
  // زوج اليدين: الشمال على الطارة في الفتيس/موبايل القيادة، وفاضية في
  // حمل/باب/موبايل المشي؛ وضعية واحدة للاثنين كانت تثني رسغ الشمال
  // 14° عن الطارة أثناء كل نقلة وتقبضها قبضة موبايل وهي سايقة.
  const gripPair = () => { const g = gripNow();
    return { left: mode === 'drive' ? 'steering' : mode === 'motorcycle' ? 'motorcycle'
      : strap ? 'strap' : (phoneOpen && carry !== 'none' ? carry : 'none'), right: g }; };
  // مسكة حركة مركبة: الحزام الشمال يبطّئ فوق بطء الحمل/الموبايل اليمين
  const moveGrip = () => { const g = gripNow();
    if (mode !== 'foot' || !strap) return g === 'phone' && carry === 'bag' ? 'phoneBag' : g === 'phone' && carry === 'tray' ? 'phoneTray' : g;
    return g === 'door' ? 'doorStrap' : g === 'phone' ? (carry === 'bag' ? 'phoneStrapBag' : carry === 'tray' ? 'phoneStrapTray' : 'phoneStrap') : carry === 'bag' ? 'strapBag' : carry === 'tray' ? 'strapTray' : 'strap'; /* r242 باب+حزام مركّب */ }; /* r186 حمل لا يختفي ولا سرعته تتلغي مع موبايل وحزام */
  const posePair = () => ({ left: animatorLeft.pose(), right: animator.pose() });
  const apply = () => { // نقطة واحدة للحقيقة: حركة وأصابع ولمس يتفقوا دايمًا
    const g = gripNow();
    setGrip(hero, moveGrip());
    animator.setGrip(g, undefined, { rimThickness: /* r220 كائن المقاسات كان يقع في dur فالمقاسات ميتة وخنصر الحزام 230° بدل 181° */ 0.032, handleDiameter: g === 'bag' ? 0.028 : 0.03, knobDiameter: 0.045, thickness: 0.009, width: 0.3, headThickness: 0.006, gripDiameter: 0.032, strapWidth: 0.04 }); /* r219 تحجيم مقاس الشيء كان ميتًا بلا object */
    animatorLeft.setGrip(gripPair().left, undefined, { rimThickness: 0.032, handleDiameter: 0.028, knobDiameter: 0.045, thickness: 0.009, width: 0.3, headThickness: 0.006, gripDiameter: 0.032, strapWidth: 0.04 });
    if (touch && ownsTouch()) { try { touch.setMode?.(mode === 'motorcycle' ? 'drive' : mode); } catch {} // لمس القيادة نفسه على الجادون
      try { touch.setEnabled?.(hostEnabled && !destroyed); } catch {} }
    return g;
  };
  const ownerToken = {}; const prevOwner310 = (touch && (typeof touch === 'object' || typeof touch === 'function')) ? touchOwners.get(touch) : undefined; /* r310 مكدّس مالكي لمس */
  if (touch && (typeof touch === 'object' || typeof touch === 'function')) touchOwners.set(touch, ownerToken);
  const ownsTouch = () => !touch || touchOwners.get(touch) === ownerToken;
  apply();
  function syncPhoneInner(phone) { // كل فريم من touha.phone: موت بطارية/غلق خارجي يُلقط بلا انتظار callback
    if (destroyed || !phone || typeof phone !== 'object') return false;
    const open = hostBool(safe(() => phone.open)) && safe(() => !batteryDead(phone)) === true && !(strap && carry !== 'none'); /* r352 مزامنة موبايل كانت تتجاوز بوابة hands_full */ // بطارية getter رامٍ = ميتة لا استثناء للمضيف // open:1/'true' فتح و'false' قفل // نفس حكم phone-state: NaN/'0' ميت لا مسكة موبايل للأبد
    if (open === phoneOpen) return false;
    phoneOpen = open;
    if (open && mode !== 'drive') { gearLeft = 0; doorLeft = 0; try { touch?.clearRunLatch?.(); } catch {} } /* r354 موبايل مثبت في العربية كان يقتل يد فتيس/باب جارية */ // نقلة/باب اتقطعا بالموبايل لا يرجعان من الموت بعد قفله // r68 لاتش جري لا يبعث وحده بعد قفل الموبايل
    apply();
    return true;
  }

  return {
    hero, animator, animatorLeft, animatorRight: animator,
    get poses() { return posePair(); },
    get mode() { return mode; },
    get carry() { return carry; },
    get strap() { return strap; },
    get phoneOpen() { return phoneOpen; },
    get grip() { return gripNow(); },

    setMode(next, opts = null) { // 'drive' | 'foot' | 'motorcycle' — النزول والركوب والجادون
      if (destroyed) return { ok: false, reason: 'destroyed' };
      if (next !== 'drive' && next !== 'foot' && next !== 'motorcycle') return { ok: false, reason: 'unknown_mode' };
      if (next === mode) return { ok: true, mode, grip: gripNow() }; /* r302 مضيف يزامن الوضع كل فريم كان يقتل لاتش الجري ويفك الحزام بلا سبب */
      { let vs302; try { vs302 = opts && typeof opts === 'object' ? opts.vehicleSpeed : undefined; } catch {} const vn302 = vs302 === Infinity || vs302 === -Infinity || vs302 === 'Infinity' || vs302 === '-Infinity' ? Infinity : numStr(vs302); if (Math.abs(vn302) > 1) return { ok: false, reason: 'moving' }; } /* r353 بوابة سرعة كانت تُخترق بـInfinity */ /* r310 انتقال drive↔motorcycle بلا بوابة سرعة */ /* r302 نزول من عربية ماشية كان بلا بوابة سرعة مركبة في الشريحة */
      if ((next === 'drive' || next === 'motorcycle') && mode === 'foot' && Math.hypot(hero.vx || 0, hero.vz || 0) > 1.6) return { ok: false, reason: 'too_fast' }; /* r247 ركوب أثناء جري 4.2 كان يصفر السرعة لحظيًا بلا باب */
      if ((next === 'drive' || next === 'motorcycle') && mode === 'foot' && carry !== 'none')
        return { ok: false, reason: 'hands_full' }; // شنطة/صينية في الإيد: المضيف يخزنها، لا إخفاء صامت
      mode = next; try { touch?.clearRunLatch?.(); } catch {} // r72 لاتش جري لا ينجو من القيادة ويبعث بعد النزول
      try { hero._hitLatch = false; if (mode !== 'foot') { hero.vx = 0; hero.vz = 0; hero.ax = 0; hero.az = 0; hero.moving = false; } } catch {} // r65: بطل مجمّد لا يفسد تبديل الوضع واللمس // سرعة جري شبحية لا تنجو من الركوب والموبايل مفتوح // خبطة بعد ركوب/نزول لا يحجبها لاتش قيادة
      if (mode === 'motorcycle') { gearLeft = 0; doorLeft = 0; } /* r201 مؤقتات شبحية تعبر الجادون وتبعث عند الرجوع للعربية */ if (mode === 'foot') gearLeft = 0; else { strap = false; } /* r195 مسكة قفل الباب بعد الركوب لا تتصفر */ // ركوب ينهي الباب والحزام، نزول ينهي الفتيس
      return { ok: true, mode, grip: apply() };
    },
    setHostEnabled(v) { // قائمة/إيقاف عند المضيف: قفل الموبايل لا يفتح لمسًا مقفولًا من المضيف
      if (destroyed) return { ok: false, reason: 'destroyed' };
      if (v === undefined) return { ok: true, hostEnabled }; // undefined لحظي من المضيف لا يعطّل اللمس
      hostEnabled = hostBool(v); // setHostEnabled(1) تفعيل لا تعطيل صامت
      apply();
      return { ok: true, hostEnabled };
    },
    gearShift(seconds = 0.7) { // إيد على الفتيس أثناء النقلة ثم ترجع للدركسيون وحدها
      if (destroyed) return { ok: false, reason: 'destroyed' };
      if (mode !== 'drive') return { ok: false, reason: 'not_driving' };
      /* r353 موبايل مثبت: نقلة مسموحة والموبايل مفتوح في العربية */
      const sec = numStr(seconds); gearLeft = Number.isFinite(sec) ? Math.min(2, Math.max(0.1, sec)) : 0.7; doorLeft = 0; /* r197 مسكة فتيس كانت تموت مختفية ورا مسكة باب الركوب 0.8ث: اليد تنتقل للفتيس */
      return { ok: true, grip: apply() };
    },
    doorPull(seconds = 0.8, opts = null) { if (destroyed) return { ok: false, reason: 'destroyed' }; { let vs310r; try { vs310r = opts && typeof opts === 'object' ? opts.vehicleSpeed : undefined; } catch {} const vs310 = vs310r === Infinity || vs310r === -Infinity || vs310r === 'Infinity' || vs310r === '-Infinity' ? Infinity : numStr(vs310r); if (mode !== 'motorcycle' && (vs310 === Infinity || (Number.isFinite(vs310) && Math.abs(vs310) > 1)) /* r354 أولوية عوامل كانت ترفض أي سرعة منتهية ولو صفرًا فمسكة الباب ميتة في التوصيل الحي */) return { ok: false, reason: 'moving' }; } /* r310 شد باب قيادة على سرعة كان مسموحًا لأن hero.vx=0 */ // يد يمين على مقبض الباب أثناء الفتح ثم ترجع فاضية وحدها
      if (destroyed) return { ok: false, reason: 'destroyed' };
      if (mode === 'motorcycle') return { ok: false, reason: 'not_on_foot' }; /* r195 الركوب: قفل باب من جوه مسكة حقيقية لا مرفوضة */
      if (phoneOpen && mode !== 'drive') return { ok: false, reason: 'phone_open' }; /* r353 باب من جوه والموبايل مثبت */
      if (carry !== 'none') return { ok: false, reason: 'hands_full' }; // شنطة/صينية في نفس اليد: لا باب فوقها
      if (Math.hypot(hero.vx || 0, hero.vz || 0) > 1.6) return { ok: false, reason: 'too_fast' }; // r72 لا شد باب وانت بتعدو
      const sec = numStr(seconds); gearLeft = 0; /* r201 باب بعد نقلة كان يبعث يد الفتيس 1.8ث بلا نقلة جديدة */ doorLeft = Number.isFinite(sec) ? Math.min(2, Math.max(0.2, sec)) : 0.8;
      return { ok: true, grip: apply() };
    },
    setAudio(next) { if (destroyed) return { ok: false, reason: 'destroyed' }; audio = next ?? null; return { ok: true }; }, // صوت wire بعد إنشائه، بلا مرجع قبل وجوده
    setCarry(next) { // شنطة/صينية/فاضي — والموبايل المفتوح يغطيها مؤقتًا لا يلغيها
      if (destroyed) return { ok: false, reason: 'destroyed' };
      if (!CARRY.includes(next)) return { ok: false, reason: 'unknown_carry' };
      if (mode !== 'foot' && next !== 'none') return { ok: false, reason: 'driving' }; // لا شنطة تظهر في الإيد بعد النزول متجاوزة hands_full
      if (next !== 'none' && Math.hypot(hero.vx || 0, hero.vz || 0) > 1.6) return { ok: false, reason: 'too_fast' }; /* r247 حمل أثناء الجري بلا بوابة كالباب */
      const prevCarry = carry;
      if (next !== 'none' && strap && phoneOpen) return { ok: false, reason: 'hands_full' }; /* r324 حزام+موبايل+حاجة ثالثة بلا يد كانت تُقبل كلها */
      carry = next; if (next !== 'none') doorLeft = 0; // حمل جديد يلغي مسكة باب جارية في نفس اليد
      if (prevCarry !== next) { try { audio?.sfx?.(next === 'none' ? 'carrySet' : 'carryLift'); } catch {} } // رفع/حط الحمل يصوّت من الحدث نفسه
      return { ok: true, carry, grip: apply() };
    },
    setStrap(on) { if (destroyed) return { ok: false, reason: 'destroyed' }; if (on === undefined) return { ok: true, strap, grip: gripNow() }; /* r310 setStrap(undefined) كان يفك الحزام صامتًا */
      const want = hostBool(on); if (want && carry !== 'none' && phoneOpen) return { ok: false, reason: 'hands_full' }; /* r324 ثلاث حاجات في يدين تُرفض صراحة */
      if (want && mode !== 'foot') return { ok: false, reason: 'not_on_foot' };
      if (want && Math.hypot(hero.vx || 0, hero.vz || 0) > 1.6) return { ok: false, reason: 'too_fast' }; /* r247 حزام أثناء الجري */
      if (want === strap) return { ok: true, strap, grip: gripNow() };
      strap = want; swayPrev = { pitch: 0, roll: 0 };
      try { audio?.sfx?.('strapCreak'); } catch {} // شد الحزام/فكه يزيّق مرة
      return { ok: true, strap, grip: apply() };
    },
    phoneToggled(open) { // من onToggle في wire: فتح يبدل المسكة فورًا واللمس حي على المثبت/المشي r72
      if (destroyed) return { ok: false, reason: 'destroyed' };
      if (open === undefined) return { ok: true, phoneOpen, grip: gripNow() }; // undefined لا يقفل مسكة موبايل مفتوح ويحرر اللمس
      if (hostBool(open) && strap && carry !== 'none') return { ok: false, reason: 'hands_full' }; /* r324 موبايل ثالث فوق حزام وحمل يُرفض */
      phoneOpen = hostBool(open); // phoneToggled(1) فتح لا قفل يحرّر اللمس والموبايل مفتوح
      if (phoneOpen && mode !== 'drive') { gearLeft = 0; doorLeft = 0; try { touch?.clearRunLatch?.(); } catch {} } /* r354 فتح موبايل مثبت لا يقتل نقلة */
      return { ok: true, phoneOpen, grip: apply() };
    },
    reset() { if (destroyed) return { ok: false, reason: 'destroyed' };
      mode = 'drive'; carry = 'none'; strap = false; phoneOpen = false; gearLeft = 0; doorLeft = 0; hostEnabled = true; canRunPrev = true; swayPrev = { pitch: 0, roll: 0 }; try { animator.reset?.('steering'); animatorLeft.reset?.('steering'); } catch {} /* r242 reset كان يسيب وضعية أصابع شنطة في لعبة جديدة */ try { touch?.clearRunLatch?.(); } catch {} // لعبة جديدة تفك بوابة بوز اللعبة القديمة: reset أثناء بوز لا يسيب لمسًا وبطلًا معطّلين
      try { hero.x = 0; hero.z = 0; hero.vx = 0; hero.vz = 0; hero.ax = 0; hero.az = 0; hero.heading = 0;
      hero.turnRate = 0; hero.lean = 0; hero.turnLean = 0; hero.gaitPhase = 0; hero.cadence = 0; hero.stride = 0; hero.stepCount = 0; hero._hitLatch = false; hero.gaitAmp = 0; hero.phaseRate224 = 0; hero.strideLen224 = 0; /* r324 reset كان يسيب gaitAmp/phaseRate/stride من جري سابق */
      hero.moving = false; hero.stamina = 1; hero.exhausted = false; } catch {} // r65: بطل مجمّد لا يمنع reset اللمس/الوضع
      return { ok: true, mode, carry, grip: apply() }; }, // لعبة جديدة: لا وضع/حمل/تعب/موضع موروث يرفض الركوب hands_full
    syncPhone: syncPhoneInner,
    step(dtIn, frame = {}) {
      const dt = dtIn === Infinity ? Infinity : numStr(dtIn); // dt نصي من dataset يمشّي البطل لا يجمّده
      const f = (frame && typeof frame === 'object') ? frame : {};
      if (destroyed) return fillPose({ speed: 0, moving: false, stamina: hero.stamina, hit: false, stepped: false, steps: 0,
        grip: gripNow(), mode, pose: animator.pose(), poses: posePair(), hands: null }); // تدمير نهائي: لا apply يعيد تعطيل اللمس
      let phoneIn; try { phoneIn = f.phone; } catch {} if (phoneIn) syncPhoneInner(phoneIn); // بلا this: فكّ step من الكائن لا يوقع اللعبة // مزامنة موبايل حتى أثناء إيقاف المضيف: قفله لا يسيب لمسًا معطّلًا بعد الرجوع
      if (!hostEnabled) return fillPose({ speed: 0, moving: false, stamina: hero.stamina, hit: false, stepped: false, steps: 0,
        grip: gripNow(), mode, pose: animator.pose(), poses: posePair(), hands: null }); // قائمة/إيقاف المضيف تجمّد الحركة والمسكة، لا اللمس بس
      if (gearLeft > 0) { gearLeft -= dt === Infinity ? 0.5 : Math.min(0.5, Math.max(0, Number.isFinite(dt) ? dt : 0)); // Infinity سقف لا تجميد فتيس // زمن حقيقي كالحركة: فريم بطيء لا يطوّل مسكة الفتيس
        if (gearLeft <= 0) { gearLeft = 0; apply(); } } // رجوع اليد للدركسيون بعد النقلة
      if (doorLeft > 0) { doorLeft -= dt === Infinity ? 0.5 : Math.min(0.5, Math.max(0, Number.isFinite(dt) ? dt : 0));
        if (doorLeft <= 0) { doorLeft = 0; apply(); } } // فك مقبض الباب بعد الفتح
      const dtAnim205 = dt === Infinity ? 0.5 : Math.min(0.5, Math.max(0, Number.isFinite(dt) ? dt : 0)); // r207 dt خام سالب/ضخم كان يقفز باليد والجسم مقيد
      const pose = animator.update(dtAnim205);
      const poseL = animatorLeft.update(dtAnim205);
      if (mode === 'drive' || mode === 'motorcycle') { const dStep = dt === Infinity ? 0.5 : Math.min(0.5, Math.max(0, Number.isFinite(dt) ? dt : 0));
        try { hero.stamina = Math.min(1, Math.max(0, (Number.isFinite(hero.stamina) ? hero.stamina : 1) + 0.05 * dStep)); if (hero.stamina <= 0.05) hero.exhausted = true; else if (hero.stamina >= 0.25) hero.exhausted = false; /* r353 تعب طاقة منخفضة ما كانش يتفعّل في القيادة */ } catch {} // قاعد سايق: التعب يرجع، وInfinity بسقف 0.5ث زي باقي المسارات
        // قاعد: ميلان/إيقاع المشية ينحسران لصفر بدل تجميد آخر وضعية مشي
        const decay = Math.exp(-dStep / 0.12);
        try { hero.lean = fin0(hero.lean) * decay; hero.turnLean = fin0(hero.turnLean) * decay;
        hero.cadence = fin0(hero.cadence) * Math.exp(-dStep / 0.15); if (hero.cadence < 0.01) hero.cadence = 0;
        hero.turnRate = 0; hero.ax = 0; hero.az = 0; hero.vx = 0; hero.vz = 0; hero.moving = false; } catch {} // مسكة موبايل في العربية canWalk: سرعة جري قديمة كانت تنزلق بعد النزول 1.49م
        // قاعد: لا مشي، بس المسكة بتتحرك لشكلها
        const g = gripNow();
        if (mode === 'motorcycle') { // جادون: يدان على القبضتين تميلان مع الملف، والموبايل يحرر اليمين بس
          let barIn; try { barIn = f.bar; } catch {}
          const mh = motorcycleHands(barIn?.center, barIn?.steer ?? f.steer, barIn?.lean ?? f.lean);
          try { hero.lean = mh.lean; hero.turnLean = mh.lean; } catch {} // جسم يميل مع الموتوسيكل لا تمثال عمودي في الملف
          const r = fillPose({ speed: 0, moving: false, stamina: hero.stamina, hit: false, stepped: false, steps: 0,
                   grip: g, mode, pose: pose.pose, poses: { left: poseL.pose, right: pose.pose } });
          r.hands = g === 'motorcycle' ? mh : { ...mh, right: null, rightFrame: null, rightAngle: null, rightTangent: null }; /* r234 إطار اليمين كان يفضل فتترسم يد شبحية على الجادون وهي مشغولة */ r.lean = mh.lean; return r; }
        let wheelIn; try { wheelIn = f.wheel; } catch {} let wh = null; if (wheelIn) { try { wh = steeringHands(wheelIn.center, wheelIn.angle, wheelIn.radius); } catch {} }
        const r = fillPose({ speed: 0, moving: false, stamina: hero.stamina, hit: false, stepped: false, steps: 0,
                 grip: g, mode, pose: pose.pose, poses: { left: poseL.pose, right: pose.pose } });
        r.hands = !wh ? null : g === 'steering' ? wh : { ...wh, right: null, rightFrame: null, rightAngle: null, rightTangent: null }; /* r234 يد يمين شبحية على الطارة أثناء الفتيس/الموبايل اتشالت بإطارها لا بنقطتها بس */ return r; } // فتيس/موبايل: شمال على الطارة ويمين مشغولة، لا اختفاء اليدين
      // على الرجلين: اللمس يفضل مفعّلًا والموبايل مفتوح (يمشي بمسكة موبايل ×0.72، جولة 22)؛ التعطيل للقيادة بس
      let camYawIn; try { camYawIn = f.cameraYaw; } catch {}
      const camYaw = numStr(camYawIn);
      let headingIn; if (!Number.isFinite(camYaw)) { try { headingIn = f.gameHeading; } catch {} }
      const yaw = Number.isFinite(camYaw) ? camYaw : heroYawFromHeading(numStr(headingIn)); // gameHeading عربية يتحول، لا مشي للخلف
      let ti = null; if (touch?.heroInput) { try { ti = touch.heroInput(yaw, tiScratch); } catch {} }
      let kbRaw; try { kbRaw = f.keyboard; } catch {}
      let kbXIn, kbZIn, kbRunIn;
      if (kbRaw) { try { kbXIn = kbRaw.x; } catch {} try { kbZIn = kbRaw.z; } catch {} try { kbRunIn = kbRaw.run; } catch {} }
      const ax353 = v => v === Infinity || v === 'Infinity' ? 1 : v === -Infinity || v === '-Infinity' ? -1 : Number.isFinite(numStr(v)) ? numStr(v) : 0; const kbX = kbRaw ? ax353(kbXIn) : NaN, kbZ = kbRaw ? ax353(kbZIn) : NaN; /* r353 محور NaN واحد كان يقتل المحور السليم وInfinity كيبورد يُبتلع */
      const kbOk = !!(kbRaw && (kbX !== 0 || kbZ !== 0 || Number.isFinite(numStr(kbXIn)) || Number.isFinite(numStr(kbZIn)))); // إدخال نصي رقمي يمشي، وفاسد لا يحجب اللمس
      const kbRun = kbOk ? hostBool(kbRunIn) : false;
      const tiX = ti ? ax353(safe(() => ti.x)) : NaN, tiZ = ti ? ax353(safe(() => ti.z)) : NaN, tiRun = ti ? safe(() => ti.run) : undefined;
      const tiOk = !!ti; /* r353 */
      const tiMag = tiOk ? Math.min(1, Math.hypot(tiX, tiZ)) : 0, kbMag = kbOk ? Math.min(1, Math.hypot(kbX, kbZ)) : 0; // قطري كيبورد 1.414 لا يغلب لمسًا كاملًا 1.0 بمجرد القطر
      const useTi = tiMag > 0.12 && tiMag >= kbMag ? true : kbMag > 0.05 ? false : (tiMag > 0.12 ? true : tiOk); // لمس خفيف لا يحجب كيبورد أقوى
      inputScratch.x = useTi ? tiX : kbOk ? kbX : 0;
      inputScratch.z = useTi ? tiZ : kbOk ? kbZ : 0;
      let canRunIn; try { canRunIn = f.canRun; } catch {}
      const canRunNow = canRunIn === undefined || hostBool(canRunIn);
      if (!canRunNow) { try { touch?.clearRunLatch?.(); } catch {} } /* r332 لاتش جري كان يتعاد تسليحه أثناء منع الجري (موبايل مفتوح/طاقة قليلة) فيبعث جريًا كاملًا لوحده لما المنع يزول بلا دوسة جديدة */ // طاقة خلصت: رجوعها لا يبعث جريًا بلا دوسة
      canRunPrev = canRunNow;
      inputScratch.run = (hostBool(tiRun) || kbRun) && canRunNow; /* r332 جري هجين: Shift مع اتجاه لمس كان يموت لأن الجري مربوط بمصدر الاتجاه الغالب بس */ // بوابة جوع واحدة: جري لمس لا يتجاوزها // جري من مصدر الاتجاه بس، لا لاتش لمس يفرض جري كيبورد
      const wasHit = !!hero._hitLatch;
      let colIn, dynIn, surfIn; try { colIn = f.colliders; } catch {} try { dynIn = f.dynamicColliders; } catch {} try { surfIn = f.surface; } catch {}
      const r = stepHero(hero, inputScratch, dt, colIn ?? [], dynIn ?? []);
      hero._hitLatch = !!r.hit;
      if (r.hit && !wasHit) { try { audio?.sfx?.('click'); } catch {} try { touch?.buzz?.(18); } catch {} }
      if (hero.exhausted) { try { touch?.clearRunLatch?.(); } catch {} }
      const interval = r.stepInterval > 0 ? r.stepInterval : (r.speed > 1.4 ? 0.3 : 0.51);
      for (let i = 0; i < Math.min(3, r.steps ?? (r.stepped ? 1 : 0)); i++)
        try { audio?.step?.(r.speed, i * interval, surfIn, carry !== 'none' ? { carry } : undefined); } catch {} // خطوة أتقل وانت شايل
      const steppedNow = (r.steps ?? (r.stepped ? 1 : 0)) > 0;
      if (steppedNow && carry === 'bag') { try { audio?.sfx?.('carrySlosh'); } catch {} } // سائل الجركن يخبط مع كل خطوة (خنق المحرك يمنع السيل)
      let swayIn; try { swayIn = f.sway; } catch {}
      const sway = { pitch: Number.isFinite(swayIn?.pitch) ? Math.min(1, Math.max(-1, swayIn.pitch)) : 0,
                     roll: Number.isFinite(swayIn?.roll) ? Math.min(1, Math.max(-1, swayIn.roll)) : 0 };
      if (strap && (Math.abs(sway.pitch - swayPrev.pitch) + Math.abs(sway.roll - swayPrev.roll) > 0.3 || steppedNow))
        { try { audio?.sfx?.('strapCreak'); } catch {} } // فرملة/ملف يشد الحزام فيزيّق مع الحركة الفعلية
      swayPrev = sway;
      return { ...r, grip: gripNow(), mode, carry, strap, sway,
        pose: pose.pose, poses: { left: poseL.pose, right: pose.pose },
        hands: strap ? { left: strapHand(swayIn?.anchor, sway), right: null } : null }; // gripNow لا hero.grip: مسكة باب ظاهرة رغم إن حركة المشي على none
    },
    destroy() { // اللمس يرجع لمضيفه مفعّلًا: لا تحكم ميت بعد التدمير
      if (destroyed) return;
      destroyed = true;
      phoneOpen = false;
      gearLeft = 0;
      doorLeft = 0;
      try { hero.vx = 0; hero.vz = 0; hero.ax = 0; hero.az = 0; hero.turnRate = 0; hero.cadence = 0;
      hero.lean = 0; hero.turnLean = 0; hero.moving = false; } catch {} // بطل مجمّد لا يمنع استرجاع اللمس // بطل مجمّد لا يمنع استرجاع اللمس
      try { setGrip(hero, mode === 'drive' ? 'steering' : mode === 'motorcycle' ? 'motorcycle' : carry);
        animator.setGrip(hero.grip, 0); animatorLeft.setGrip(mode === 'drive' ? 'steering' : mode === 'motorcycle' ? 'motorcycle' : 'none', 0); /* r242 تدمير موتوسيكل كان وضعيتين none */
      } catch {} finally { if (touch && ownsTouch()) { if (prevOwner310) touchOwners.set(touch, prevOwner310); else touchOwners.delete(touch); /* r310 تدمير سارق لمس كان يقتل مالكه الأصلي للأبد */ safe(() => touch.setMode?.(origTouchMode)); safe(() => touch.setEnabled?.(hostEnabled && origTouchEnabled)); /* r310 تدمير أثناء بوز كان يترك اللمس معطّلًا للأبد */ } } // r65: grip setter رامٍ لا يمنع استرجاع اللمس // بوابة مضيف قائمة لا تُفتح بالتدمير؛ mount يرجّع لمسًا متبنّى لأصله بعده // لمس متبنّى يرجع لوضعه الأصلي: تدمير لا يقلب foot لdrive والبطل بره العربية
    },
  };
}
