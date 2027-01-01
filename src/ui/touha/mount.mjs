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
import { phoneOfferId, restorePhoneState, normalizeKind } from './phone-state.mjs';

const safe = fn => { try { return fn?.(); } catch { return undefined; } };
const numStr = v => typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' && (Number.isFinite(+v) || Math.abs(+v) === Infinity) ? +v : NaN); // r67 Symbol/BigInt من المضيف كان يرمي في Math.abs قبل فحص النوع // أرقام dataset النصية وInfinity زي gear/rpm: دعسة Infinity ممتلئة لا سلانسيه
const hostBool = v => v === 'false' || v === '0' ? false : !!v;
const boolVal = v => (typeof v === 'boolean' || v === 1 || v === 0 || v === 'true' || v === 'false' || v === '1' || v === '0') ? hostBool(v) : undefined; // فاسد = غير مصرّح
const pickSettings = v => { const o = {}; if (!v || typeof v !== 'object') return o;
  for (const k of ['buttonScale','textScale','vibration','lookSensitivity','steerSensitivity','quality','gearbox','radio'])
    try { if (v[k] !== undefined) o[k] = v[k]; } catch {} return o; }; // getter رامٍ/مفاتيح غريبة لا تدخل
const subscribedTouch = new WeakSet(); const GEAR_MAX = [10.5, 17, 25, 35, 47];
// ملاحة من إحداثيات العالم: اتجاه نسبي حسابه فخ إشارة صامت (سهم معكوس = لاعب تايه)،
// فالشريحة تحسبه مرة واحدة: قدام العربية (-sin h,-cos h) ويمينها (cos h,-sin h).
export function navFromWorld(o = {}) {
  if (!o || typeof o !== 'object') return null;
  const rd = k => { try { return o[k]; } catch { return undefined; } };
  const label = rd('label') ?? 'الهدف', fromX = numStr(rd('fromX')), fromZ = numStr(rd('fromZ')),
        heading = numStr(rd('heading')), toX = numStr(rd('toX')), toZ = numStr(rd('toZ'));
  if (![fromX, fromZ, heading, toX, toZ].every(Number.isFinite)) return null; // null/getter رامٍ/نصي رقمي: لا رمي ولا رفض صامت
  const dx = toX - fromX, dz = toZ - fromZ;
  const fwd = dx * -Math.sin(heading) + dz * -Math.cos(heading);
  const right = dx * Math.cos(heading) + dz * -Math.sin(heading);
  return { label: typeof label === 'string' && label.trim() ? label : 'الهدف',
    distM: Math.abs(dx) + Math.abs(dz), bearingDeg: Math.atan2(right, fwd) * 180 / Math.PI }; // r67 مسافة طريق شبكية زي العرض/العداد لا خط مستقيم يناقضهما
}

// بيب الرجوع تجهيزة نقل/ميكروباص/أتوبيس (تعريف المحرك نفسه)،
// مش تاكسي سيدان ولا موتوسيكل: كان بيبيّب على التاكسي طول ما
// بيرجع كأنه عربية نقل. نوع فاسد/غائب = لا بيب (المضيف الحالي
// تاكسي 'car' دائمًا، والبيب يرجع وحده لما مركبة تقيلة تتلعب
// ويمرّر المضيف نوعها في frame.vehicleType).
export const reverseBeeperFor = vehicleType =>
  vehicleType === 'truck' || vehicleType === 'microbus' || vehicleType === 'bus';

export function mountTouhaSlice(opts = {}) {
  const o = (opts && typeof opts === 'object') ? opts : {};
  const get = (k, d) => { try { return o[k] === undefined ? d : o[k]; } catch { return d; } }; // r65: حارس undefined كان ميتًا (d=null) فhostSlot لا يخفي وحساسية محفوظة تُطمس // getter رامٍ في opts لا يوقع التركيب
  const game = get('game'), doc = get('doc', globalThis.document), toast = get('toast'), persist = get('persist'),
        refreshHUD = get('refreshHUD'), onInput = get('onInput'), onAction = get('onAction'), onOffer = get('onOffer'),
        onLook = get('onLook'), onToggle = get('onToggle'), hostSlot = get('hostSlot'), hideLegacy = get('hideLegacy', undefined),
        storage = get('storage', undefined), steerBar = get('steerBar', undefined), lookSensitivity = get('lookSensitivity', undefined),
        onSettings = get('onSettings'), settings = get('settings'), hostTouch = get('touch'), phoneKey = get('phoneKey'), canOpenPhone = get('canOpenPhone'), jobSounds = get('jobSounds', true);

  // منع تكرار نفس حدث العرض لو وصل من مسارين؛ توقيع JSON لا يتصادم بـ':' في id.
  // id يُعاد استعماله بعد انتهاء الطلب/يوم جديد: التوقيع يُنسى عند done/rollover/reset.
  const seenOfferEvents = new Set();
  const emitOffer = r => {
    const off = r?.offer;
    if (off && (off.kind !== undefined) && (off.id !== undefined)) {
      const sig = JSON.stringify([off.kind, phoneOfferId(off.id) ?? String(off.id), /* r201 توقيع خام وforget مهشم فلا يُنسى id الطويل أبدًا */ r.accepted ? 'accepted' : '', r.expired ? 'expired' : '',
                   r.cancelled ? 'cancelled' : '', r.queued ? 'queued' : '', r.reason ?? '']);
      if (seenOfferEvents.has(sig)) return false;
      seenOfferEvents.add(sig);
      if (seenOfferEvents.size > 64) seenOfferEvents.delete(seenOfferEvents.values().next().value);
    }
    safe(() => onOffer?.(r));
    if (r?.promoted) forgetOffer(r.promoted); /* r197 عرض مترقٍّ بنفس id: رفضه كان يبتلع بتوقيع سابقه فلا يصل المضيف */
    return true;
  };
  const forgetOffer = off => { if (!off) return; const nid = phoneOfferId(off.id); if (nid === null) return; // r68 id كائن بلا toString لا يرمي // id طويل مهشّم في phone-state: مقارنة بالخام كانت تبتلع حدث إعادة الاستعمال
    for (const sig of [...seenOfferEvents]) { try { const [k, id] = JSON.parse(sig);
      if (k === off.kind && String(id) === String(nid)) seenOfferEvents.delete(sig); } catch {} } };

  let destroyed = false, paused = false, hostPaused = false, lastRejectSig = ''; let applyPausedRef = null; let hostStale332 = false; /* r332 علم stale واحد لبوابة اللمس والبطل */ // مصدر حقيقة واحد للبوز: نية المضيف × موبايل مقفول
  const adoptedTouch = !!(hostTouch && safe(() => hostTouch.ok));
  const dupUi330 = ['touha-phone','touha-phone-btn','touha-offer','touha-touch','touha-nav','touha-jobstrip','touha-stamina']
    .some(id => safe(() => doc.getElementById?.(id))); /* r330 واجهة أجنبية قبل تركيب اللمس: لمسنا نفسه لا يعد تكرارًا */
  const dupEarly = dupUi330 || (game && typeof game === 'object' && !adoptedTouch && ['touha-drive','touha-look'].some(id => safe(() => doc.getElementById?.(id)))); /* r353 تركيب مكرر بلا game كان يركّب لمسًا حيًّا رغم inert ويسوق المضيف */ // r81 فحص التكرار قبل تركيب لمس جديد: نسخة inert كان لمسها حيًا ويسوق المضيف
  const touch = adoptedTouch ? hostTouch : dupEarly ? null
    : safe(() => mountTouchControls({ doc, onInput: onInput ? i => { if (!destroyed && !hostStale332) safe(() => onInput(i)); } : null, onLook: onLook ? l => { if (!destroyed && !hostStale332) safe(() => onLook(l)); } : null, steerBar, lookSensitivity, storage,
        settings: settings ?? undefined,
        onAction: a => { if (!destroyed && !hostStale332) safe(() => onAction?.(a, 'touch')); } })); /* r342 لمس الشريحة نفسه كان بلا بوابة stale عكس المتبنّى */
  const touchOk = !!(touch && safe(() => touch.ok));
  let touchWarning = (!touchOk && safe(() => touch?.reason) === 'already_mounted') ? 'touch_already_mounted_pass_opts_touch' : !touchOk ? 'touch_mount_failed' : null; // r67 رمي بناء لمس بلا reason كان نجاحًا صامتًا بلا تحكم // r66 فشل بناء لمس لا نجاح صامت بلا لمس // لمس مضيف بلا مقبض: نجاح صامت يسيب قيادة حية ورا الموبايل
  // لمس متبنّى: callbacks الشريحة تُسلسل فوق أصليي المضيف لا تُبتلع بصمت،
  // وdestroy يلغي اشتراك الشريحة وحده. مقبض قديم بلا addCallbacks = تحذير معلن.
  let unsubTouch = null, touchSubscribed = false, ownsSubscription = false;
  const doUnsub = () => { safe(() => unsubTouch?.()); unsubTouch = null;
    if (adoptedTouch && ownsSubscription) subscribedTouch.delete(touch); ownsSubscription = false; }; // مكرر لم يشترك: تدميره لا يسرق علامة اشتراك الحية فيزدوج الأكشن
  // الاشتراك مؤجل لحد ما نعرف إن التركيب مش مكرر: نسخة تانية على نفس اللمس المتبنّى كانت
  // تسجّل onAction تاني فيزدوج الكلاكس/التفاعل طول ما النسخة المكررة عايشة.
  const subscribeTouch = () => { if (touchSubscribed) return; touchSubscribed = true;
    if (adoptedTouch && subscribedTouch.has(touch)) { touchWarning = touchWarning ?? 'adopted_touch_already_subscribed'; return; } // نسخة تانية على نفس اللمس لا تزدوج
    if (adoptedTouch) { subscribedTouch.add(touch); ownsSubscription = true; }
    if (adoptedTouch && (onInput || onAction || onLook) && typeof safe(() => touch.addCallbacks) === 'function')
      try { unsubTouch = touch.addCallbacks({ onInput: onInput ? i => { if (!destroyed && !hostStale332) safe(() => onInput(i)); } : null, onLook: onLook ? l => { if (!destroyed && !hostStale332) safe(() => onLook(l)); } : null, /* r332 بوابة stale واحدة: لمس تبويب قديم كان يسوق خلف طبقة stale */
        onAction: onAction ? a => { if (!destroyed && !hostStale332) safe(() => onAction(a, 'touch')); } : null }) ?? null; /* r332 */ } // r67 فشل إلغاء اشتراك: callbacks لا تعيش بعد destroy ولا تتضاعف
      catch { unsubTouch = null; touchWarning = 'adopted_touch_addCallbacks_failed'; } }; // رمي اشتراك لا موت صامت بلا تحذير
  if (adoptedTouch && (onInput || onAction || onLook)) {
    if (typeof safe(() => touch.addCallbacks) !== 'function')
      touchWarning = 'adopted_touch_no_addCallbacks_callbacks_ignored';
    if (onLook && safe(() => touch.lookEnabled) === false && !touchWarning)
      touchWarning = 'adopted_touch_no_look_rebuild_with_onLook'; // اشتراك onLook على لمس بلا منطقة نظر = نظر ميت بصمت
  }
  // كابشن تفاعل ثابت كل فريم: لا نداء setInteract (قص/فحص) لنفس label+icon؛ frame هو مالك الكابشن.
  let lastInteractKey = undefined; if (!adoptedTouch) safe(() => touch?.setInteract?.(null)); // تركيب مكرر لا يمسح كابشن النسخة الحية // undefined = لسه ما اتطبقش، null = مفيش سياق
  const applyInteract = interact => {
    let label, icon; try { label = interact?.label; } catch {} try { icon = interact?.icon; } catch {} // getter رامٍ من المضيف لا يوقع الفريم
    const key = interact === null ? null
      : (interact && typeof interact === 'object' && typeof label === 'string')
        ? label + '\0' + (typeof icon === 'string' ? icon : '') : undefined;
    if (key !== undefined && key === lastInteractKey) return;
    try { touch?.setInteract?.(interact); lastInteractKey = key; } catch {} }; // مفتاح بعد نجاح النداء: رمي مرة لا يحجب الكابشن للأبد
  const hideLegacyEff = boolVal(hideLegacy) ?? (typeof hostSlot === 'function'); // r65: 'false' لا تخفي، وhostSlot غير دالة لا يخفي محتوى لن يظهر // hostSlot نقل المحتوى خلاص: افتراضي إخفاء القديم، وإلا زرّا موبايل باتباع المثال نفسه
  const legacyWarning = (!hideLegacyEff && safe(() => doc?.getElementById?.('phoneBtn') || doc?.getElementById?.('phone')))
    ? 'legacy_phone_visible_pass_hideLegacy_or_hostSlot' : null; // زرّي موبايل قدام اللاعب: فخ مرئي لا صامت، بلا تغيير سلوك
  if (legacyWarning) safe(() => console.warn('[touha]', legacyWarning));
  const destroyTouch = () => { if (!adoptedTouch) safe(() => touch?.destroy?.()); }; // لمس المضيف يفضل عايش بعدنا

  // fallback لمس فقط بنفس شكل النجاح كاملًا: مضيف بلا فحص ok لا يقع ولا يرمي.
  const adoptedOrig = adoptedTouch ? { mode: safe(() => touch.mode), enabled: safe(() => touch.enabled) } : null; // fallback يرجّع لمس المضيف لوضعه، لا يسيبه معطّلًا/على رجليه
  let fallbackTouched = false; // نسخة مكررة ما استعملتش اللمس: تدميرها لا يسترجع وضعًا قديمًا فوق بوز/موبايل النسخة الأصلية
  let savedFb = null; try { const st = storage === false ? null : (storage ?? globalThis.localStorage); savedFb = JSON.parse(st?.getItem?.('touha-phone-v1') ?? 'null')?.settings ?? null; } catch {}
  const cleanFb = (v, prev = null) => { const o = (v && typeof v === 'object') ? v : {}; const pv = prev ?? {};
    const numFb = x => Number.isFinite(x) ? x : (typeof x === 'string' && x.trim() !== '' && Number.isFinite(+x) ? +x : NaN);
    const clampFb = (x, lo, hi, d) => x === Infinity || (typeof x === 'string' && +x === Infinity) ? hi
      : x === -Infinity || (typeof x === 'string' && +x === -Infinity) ? lo
      : Number.isFinite(numFb(x)) ? Math.min(hi, Math.max(lo, numFb(x))) : d;
    return { buttonScale: clampFb(o.buttonScale, 1, 1.3, pv.buttonScale ?? 1), textScale: clampFb(o.textScale, 1, 1.3, pv.textScale ?? 1), // r74
      vibration: o.vibration === false || o.vibration === 'false' ? false : o.vibration === true || o.vibration === 'true' ? true : (pv.vibration ?? true),
      lookSensitivity: clampFb(o.lookSensitivity, 0.3, 3, pv.lookSensitivity ?? 1),
      steerSensitivity: clampFb(o.steerSensitivity, 0.3, 3, pv.steerSensitivity ?? 1),
      quality: ['low', 'medium', 'high'].includes(o.quality) ? o.quality : (pv.quality ?? 'medium'),
      gearbox: ['auto','manual'].includes(o.gearbox) ? o.gearbox : (pv.gearbox ?? 'auto'),
      radio: ['off','shaabi','tarab','news'].includes(o.radio) ? o.radio : (pv.radio ?? 'off') }; }; // r71 seq432 // fallback زي wire: محفوظ فاسد لا يوصل المضيف buttonScale=99
  let fbSettings = cleanFb(pickSettings(settings), cleanFb(pickSettings(savedFb))); // r67 إعداد أولي فاسد لا يطمس المحفوظ لافتراضيات // fallback لا يطمس جودة محفوظة بـmedium ولا يرمي من getter إعدادات
  let fbWarned = false, fbDirty = false, fbStale = false; // r69 fallback stale لا يكتب فوق الحي // r66 كوتا fallback تُعاد ولو القيمة لم تتغير
  const persistFbSettings = partial => { if (fbStale) return; try { // r69 // r60: إعدادات fallback كانت تضيع عند إعادة التحميل — تُحفظ مع بطارية/حجم/كتم الحفظ الحالي بلا طمسها
      const st = storage === false ? null : (storage ?? globalThis.localStorage); if (!st) return;
      let cur = null; try { cur = JSON.parse(st.getItem?.('touha-phone-v1') ?? 'null'); } catch {}
      const base = {}; if (cur && typeof cur === 'object' && !Array.isArray(cur)) { // r68 حقول فاسدة ضخمة تُنظَّف لا تُنسخ خامًا فتفشل كل كتابة كوتا
        const rsFb = restorePhoneState(cur, Number.isFinite(cur.at) ? Math.max(0, (Date.now() - cur.at) / 1000) : 0); /* r275 fallback كان يبعث مهلة منتهية من ساعات ويختمها بوقت جديد */
        const numFb2 = x => Number.isFinite(x) ? x : (typeof x === 'string' && x.trim() !== '' && Number.isFinite(+x) ? +x : NaN);
        base.battery = Number.isFinite(numFb2(cur.battery)) ? Math.min(1, Math.max(0, numFb2(cur.battery))) : (cur.phoneDead === true ? 0 : 0.82); // r149 fallback: ميت محفوظ بلا بطارية لا يُبعث // r69 بطارية نصية '0.04' لا تتبعث 0.82
        base.phoneDead = base.battery <= 0.05; base.volume = Number.isFinite(numFb2(cur.volume)) ? Math.min(1, Math.max(0, numFb2(cur.volume))) : 0.8; // r69 ميت يشتق من البطارية لا علم 'false'
        base.muted = cur.muted === true || cur.muted === 'true';
        base.rolloverDays = rsFb.rolloverDays; base.lastRolloverDay = rsFb.lastRolloverDay;
        base.history = rsFb.history; base.unread = rsFb.unread; base.inbox = rsFb.inbox;
        if ('offer' in cur) base.offer = rsFb.offer; if ('nextOffer' in cur) base.nextOffer = rsFb.nextOffer; if ('activeJob' in cur) base.activeJob = rsFb.activeJob; /* r324 حفظ إعدادات fallback لا يعيد كتابة حقول عرض غائبة/مسقطة فوق الحفظ */ base.app = rsFb.app; base.job = rsFb.job; base.familySentToday = rsFb.familySentToday; base.wallet = rsFb.wallet; base.familyNeed = rsFb.familyNeed; /* r220 حفظ إعدادات fallback كان يمسح العرض والطلب النشط من حفظ الموبايل فيرجعان null بعد reload */
        if (Array.isArray(cur.ledger)) base.ledger = cur.ledger; }
      if (Array.isArray(base.ledger)) base.ledger = base.ledger.slice(-512).filter(x => x && typeof x.label === 'string' && Number.isFinite(+x.delta)).map(x => ({ label: [...x.label].slice(0, 60).join(''), delta: Math.max(-1e9, Math.min(1e9, Math.round(+x.delta))), ...(x.cash === false ? { cash: false } : {}) })) /* r149 علم غير النقدي يعيش fallback */.filter(x => x.delta).slice(-8);
      const merged = cleanFb({ ...(cur?.settings && typeof cur.settings === 'object' ? cur.settings : {}), ...(fbDirty ? fbSettings : {}), ...partial }, fbSettings); // r72 إعادة كوتا: المحلي المتسخ يكسب لا القديم المخزن // مفتاح متغير بس يكسب: تبويب تاني غيّر مفتاحًا آخر لا يُطمس
      fbSettings = merged;
      const at = Math.max(Date.now(), Number.isFinite(cur?.at) ? Math.min(cur.at, Date.now() + 600000) + 1 : 0); // r72 ختم مستقبلي لا يرجع بالحفظ للوراء
      st.setItem?.('touha-phone-v1', JSON.stringify({ ...base, settings: { ...merged }, at })); fbWarned = false; fbDirty = false;
    } catch { fbDirty = true; if (!fbWarned) { fbWarned = true; safe(() => toast?.('حفظ الإعدادات ما تمش ⚠️ مساحة المتصفح مليانة')); } } }; // r66
  const fallback = (reason, inert = false) => { inert = inert || dupUi330 || (adoptedTouch && !ownsSubscription && subscribedTouch.has(touch)); /* r330 نسخة مكررة بلا game كانت تكتب فوق الحية */ // r84 مكرر على لمس متبنّى بلا game كان يسوق لمس الحية ويفك بوزها
    if (!inert && touchOk) { if (!adoptedTouch) safe(() => touch.setSettings?.(fbSettings)); // r60: محفوظ يُطبق على لمسنا فعلًا لا جودة بس للمضيف وافتراضيات للمس؛ لمس مضيف متبنّى بإعداداته لا يُطمس
      safe(() => onSettings?.({ ...fbSettings }, { ...fbSettings })); } /* فشل كامل بلا لمس لا يفرض جودة */ return ({ // inert: نسخة مكررة لا تحرّك لمس النسخة الحية ولا تفك بوزها
    ok: touchOk, reason, touch: touchOk ? touch : null, touha: null, heroCtl: null, touchWarning, legacyWarning, // r81 لمس جديد لا يُركّب أصلًا عند التكرار (dupEarly)
    get phoneOpen() { return false; }, get phone() { return null; }, closePhone: () => false, get paused() { return paused; }, get hostPaused() { return paused; }, // r69 phone معلن null لا undefined يكسر فحص المضيف
    get input() { return !inert && !fbStale && touchOk ? (safe(() => touch.input?.()) ?? null) : null; }, /* r352 إدخال fallback stale كان حيًا */ // r81 inert لا يعرض إدخال النسخة الحية
    frame(f = {}) { if (destroyed || inert || fbStale) return false; /* r337 fallback stale كان يفعّل اللمس ويبدل وضعه */
      const fr = (f && typeof f === 'object') ? f : {};
      const modeIn = safe(() => fr.mode);
      const pv = boolVal(safe(() => fr.paused)); if (pv !== undefined) { paused = pv; fallbackTouched = true; try { touch?.setEnabled?.(!paused); } catch {} } // وضع فاسد لا يبتلع البوز: لمس حي ورا قائمة ممنوع
      if (safe(() => 'interact' in fr)) applyInteract(safe(() => fr.interact));
      if (modeIn !== undefined && modeIn !== 'foot' && modeIn !== 'drive') return { ok: false, reason: 'unknown_mode' };
      if (modeIn !== undefined && touchOk) { fallbackTouched = true; try { touch.setMode(modeIn); } catch {} }
      return touchOk; },
    offer: () => ({ ok: false, reason }), notify: () => ({ ok: false, reason }),
    get settings() { return cleanFb({ ...fbSettings, ...pickSettings(touchOk ? safe(() => touch.settings) : null) }, fbSettings); }, // خام لمس لا يطمس المنظف
    setSettings: p2 => { if (destroyed || inert || fbStale || !p2 || typeof p2 !== 'object') return false; // r69
      const picked = pickSettings(p2), beforeS = { ...fbSettings };
      fbSettings = cleanFb({ ...fbSettings, ...picked }, fbSettings);
      const cleanPartial = {}; for (const k of Object.keys(picked)) if (beforeS[k] !== fbSettings[k] || k === 'gearbox') cleanPartial[k] = fbSettings[k]; /* فتيس صريح لا يُبتلع كـ«بلا تغيير» */
      if (touchOk) safe(() => touch.setSettings(cleanPartial));
      if (Object.keys(cleanPartial).length) { persistFbSettings(cleanPartial); safe(() => onSettings?.(cleanPartial, { ...fbSettings })); } else if (fbDirty) persistFbSettings({}); // r66 إعادة كوتا بنفس القيمة
      return { ...fbSettings }; }, // partial معقّم زي wire: المضيف لا يطبق قيمة مختلفة عن الشريحة
    setMode: m => { if (inert || fbStale) return { ok: false, reason: fbStale ? 'stale' : reason }; /* r337 */ if (destroyed) return { ok: false, reason: 'destroyed' }; if (!touchOk) return { ok: false, reason: 'no_touch' };
      if (m !== 'foot' && m !== 'drive') return { ok: false, reason: 'unknown_mode' }; fallbackTouched = true;
      try { return { ok: true, mode: touch.setMode(m) }; } catch { return { ok: false, reason: 'touch_failed' }; } }, // fallback يرفض وضعًا فاسدًا زي hero-controller، وبعد destroy لا يحرّك لمس المضيف
    setCarry: () => ({ ok: false, reason }), setStrap: () => ({ ok: false, reason }), /* lensFix151 fallback بلا setStrap كان يكسر تكافؤ الشكل بـTypeError */ gearShift: () => ({ ok: false, reason }),
    refreshHost: () => false, ledger: () => false, setHostStale: v => { fbStale = boolVal(v) ?? fbStale; hostStale332 = fbStale; if (!inert) { try { touch?.setEnabled?.(!paused && !fbStale); } catch {} } return fbStale; } /* r352 فك stale يعيد تفعيل اللمس حسب نية البوز */ /* r342 علم fallback ماكانش يوصل لبوابة اللمس */, get hostStale() { return fbStale; }, sfx: () => false, passengerVoicePreview: () => false, passengerVoiceOptions: [], setAmbience: () => false, trafficHorn: () => false, setCabin: () => false, stopTransients: () => false, event: () => false, setStamina: () => false,
    charge: () => 0, chargeTo: () => 0, cancelJob: () => ({ ok: false, reason }),
    setJobStage: () => ({ ok: false, reason }), restoreJob: () => ({ ok: false, reason }), reset: o2 => { if (inert) return { ok: false, reason }; if (destroyed) return { ok: false, reason: 'destroyed' }; if (fbStale) return { ok: false, reason: 'stale' }; const ro = {}; if (o2 && typeof o2 === 'object') for (const k of ['battery','volume','muted']) { try { ro[k] = o2[k]; } catch {} } const numReset = (v, d) => (typeof v === 'number' || typeof v === 'string') && !Number.isNaN(+v) ? Math.min(1, Math.max(0, +v === Infinity ? 1 : +v)) : d; const rBatt = numReset(ro.battery, 0.82); const rVol = numReset(ro.volume, 0.8); const rMuted = boolVal(ro.muted) ?? false; fallbackTouched = true; paused = false; // r70 opts reset تُطبق في fallback زي wire
      try { const st = storage === false ? null : (storage ?? globalThis.localStorage); st?.setItem?.('touha-phone-v1', JSON.stringify({ offer: null, nextOffer: null, activeJob: null, battery: rBatt, phoneDead: /* r252 ريسيت بلا حقول عرض كان يبعث شغلانة اللعبة القديمة من تبويب حي */ rBatt <= 0.05, volume: rVol, muted: rMuted, settings: { ...fbSettings }, rolloverDays: [], lastRolloverDay: null, history: { messages: [], delivery: [], family: [] }, unread: { messages: 0, delivery: 0, family: 0 }, inbox: {}, ledger: [], at: (() => { let c2 = null; try { const st2 = storage === false ? null : (storage ?? globalThis.localStorage); c2 = JSON.parse(st2?.getItem?.('touha-phone-v1') ?? 'null'); } catch {} return Math.max(Date.now(), Number.isFinite(c2?.at) ? Math.min(c2.at, Date.now() + 600000) + 1 : 0); })() })); fbDirty = false; } catch { fbDirty = true; safe(() => toast?.('حفظ الموبايل ما تمش ⚠️ مساحة المتصفح مليانة')); } // r70 كوتا reset fallback معلنة لا نجاح كاذب
      lastInteractKey = null; safe(() => touch?.setInteract?.(null)); safe(() => touch?.setMode?.('drive')); safe(() => touch?.clearLatches?.()); safe(() => touch?.setEnabled?.(true)); return { ok: touchOk, reason, saved: !fbDirty }; }, // fallback: لاتشات لعبة قديمة لا تعيش ولو مفيش game
    rolloverDay: () => ({ ok: false, reason }),
    setPaused(v) { if (inert) return paused; if (destroyed) return false; const bv = boolVal(v); if (bv === undefined) return paused; paused = bv; fallbackTouched = true; try { touch?.setEnabled?.(!paused && !fbStale); } catch {} return paused; }, /* r352 فك بوز fallback كان يفعّل لمس stale */ // فاسد/undefined تجاهل لا فك بوز
    destroy() { if (destroyed) return; destroyed = true; paused = false; if (!inert && lastInteractKey) { lastInteractKey = null; safe(() => touch?.setInteract?.(null)); } if (!inert && onInput) safe(() => onInput({ gas: false, brake: false, handbrake: false, left: false, right: false, steer: 0, hornHeld: false })); doUnsub(); // r67 fallback destroy يصفّر إدخالًا عالقًا عند المضيف
      if (adoptedOrig && fallbackTouched) { if (adoptedOrig.mode !== undefined) safe(() => touch.setMode?.(adoptedOrig.mode)); if (adoptedOrig.enabled !== undefined) safe(() => touch.setEnabled?.(adoptedOrig.enabled)); } destroyTouch(); },
  }); };

  if (!game || typeof game !== 'object') { const dupTouchOnly332 = !adoptedTouch && ['touha-drive','touha-look'].some(id => safe(() => doc.getElementById?.(id))); subscribeTouch();
    return fallback(touchOk ? 'touch_only_no_game' : 'no_game_no_touch', dupTouchOnly332); } /* r332 تركيب touch-only مكرر كان غير inert فيمسح بطارية/عروض النسخة الحية */

  const dupDoc = dupUi330; /* r330 dupDoc كان يلتقط touha-drive/touha-look من لمس الشريحة نفسه فheroCtl.touch=null دائمًا والمشي باللمس ميت */ /* r324 لمس-فقط ثم شريحة كاملة كان ينجح كاذبًا واللمس القديم حي بلا بوابة */
  const heroCtl = createHeroController({ touch: touchOk && !dupDoc ? touch : null });
  const initialSettings = { ...pickSettings(settings),
    ...(lookSensitivity !== undefined ? { lookSensitivity } : {}) }; // حساسية صريحة من المضيف لا تطمسها افتراضيات
  const touha = safe(() => attachTouhaUi({ game, doc, toast, persist, refreshHUD, hostSlot, hideLegacy: hideLegacyEff, storage, phoneKey, canOpenPhone,
    settings: Object.keys(initialSettings).length ? initialSettings : null, jobSounds,
    touchButtons: false, // تحكم اللمس مركّب قبلها: لا زرّي كلاكس/تفاعل
    onSettings: (partial, all) => { safe(() => touch?.setSettings?.(all)); safe(() => onSettings?.(partial, all)); },
    onAction: a => safe(() => onAction?.(a, 'phone')),
    onOffer: emitOffer,
    onToggle: open => { safe(() => heroCtl.phoneToggled(open)); safe(() => applyPausedRef?.()); safe(() => onToggle?.(open)); } }))
    ?? { ok: false, reason: 'ui_failed' }; // رمي توصيل = fallback لمس فقط معلن لا موت مضيف // قفل موبايل وقائمة مفتوحة: البوز يشتغل فورًا لا فريم جاي
  if (!touha.ok) { // فشل الواجهة لا يموّت اللمس الشغال: fallback لمس فقط معلن
    safe(() => heroCtl.destroy());
    if (touha.reason !== 'already_mounted') subscribeTouch(); // مكرر: لا اشتراك تاني على نفس اللمس فيزدوج الأكشن
    return fallback(touchOk ? `touch_only_${touha.reason ?? 'ui_failed'}` : (touha.reason ?? 'ui_failed'), touha.reason === 'already_mounted');
  }
  subscribeTouch();
  const onDrain264 = e => { if (destroyed || paused || hostPaused) return; const d264 = e?.detail ?? {}; if (d264.phase && d264.phase !== 'enter') return; safe(() => touha.sfx('drainCover', d264)); }; /* r264 حدث yaosta:drainage-crossing من المضيف كان بلا مستمع فغطاء الحديد صامت؛ دخول بس، والخلفي حدثه لوحده */
  const drainTarget351 = doc?.defaultView ?? globalThis; try { drainTarget351.addEventListener?.('yaosta:drainage-crossing', onDrain264); } catch {} /* r352 مستمع دريناج على نافذة الـdoc لا globalThis */
  let lastPausedKey = null; applyPausedRef = () => { paused = hostPaused && !touha.phone?.open; const key = (hostPaused ? 2 : 0) + (paused ? 1 : 0); if (key === lastPausedKey) return; lastPausedKey = key; safe(() => touha.setPaused(paused)); safe(() => heroCtl.setHostEnabled(!hostPaused)); }; // r65: بوز ثابت كل فريم لا يعيد تطبيق مسكات // بوز مضيف + موبايل مفتوح: بطارية/عروض حية وبطل/لمس واقفين، لا مشي ورا القائمة
  safe(() => heroCtl.setAudio({ step: (...a) => touha.step(...a), sfx: n => touha.sfx(n) })); // خطوات/خبطة ببوابة بوز/تعليق لا كائن خام
  if (!adoptedTouch) safe(() => touch?.setInteract?.(null)); // زر تفاعل بلا سياق باهت من أول فريم، لا دوسة في الهوا
  safe(() => touch?.setSettings?.(touha.settings)); // إعدادات محفوظة تُطبق على اللمس عند التركيب
  safe(() => onSettings?.({ ...touha.settings }, touha.settings)); // أول نداء partial=all: تطبيق partial.quality وحده لا يفوّت الجودة المحفوظة
  // كائنات فريم معاد استعمالها: syncAudio/setNav يقرآنها لحظيًا ولا يحتفظان بها، فلا تخصيص كل فريم.
  const audioFrame = { engineOn: undefined, rpm: undefined, load: 0.3, hornHeld: false, stamina: undefined };
  const navFrame = { label: 'الهدف', distM: undefined, bearingDeg: undefined, destX: undefined, destZ: undefined }; // navDest110 هوية مكان الوجهة تعدي مع التسمية
  const FRAME_KEYS = ['dt','paused','mode','carry','strap','sway','vehicleType','handbrake','bar','lean','steer','interact','nav','navTarget','player','speedMs','rpm','gear','throttle','reverse','brake','load','hornHeld','engineOn','engineDist','cabin','insideCar','ambience','surface','hero','radio','mounted','gearbox'];
  const HERO_KEYS = ['keyboard','gameHeading','cameraYaw','colliders','dynamicColliders','surface','wheel','canRun','sway','bar','lean','steer'];
  const frScratch = {}, heroInScratch = {}; let frameDepth = 0; // خدش إطار: إعادة دخول من callback تأخذ كائنات جديدة فلا تُطمس اللقطة الخارجية

  let derivedGear = 1, lastSpeedMs = null, smoothLoad = 0.12, lastGearSeen = null, prevMode = null, resetGen = 0, lastBrakeLabel = null, prevHandbrake = null; // ناقل مشتق بهيستيريسيس: حد النقلة لا يهتز ولا يصوّت كل فريم
  let frameSeq = 0;
  const frameInner = (f, fr, heroIn) => {
      if (destroyed) return false;
      const myFrame = ++frameSeq, gen0 = resetGen;
      const src = (f && typeof f === 'object') ? f : {};
      // لقطة آمنة في خدش: لا تعديل على كائن المضيف (مجمد يرمي) ولا getter رامٍ يوقع الفريم
      for (const k of FRAME_KEYS) try { fr[k] = src[k]; } catch { fr[k] = undefined; }
      let hasInteract = false, hasNav = false, hasNavTarget = false;
      try { hasInteract = 'interact' in src; } catch {}
      try { hasNav = 'nav' in src; } catch {}
      try { hasNavTarget = 'navTarget' in src; } catch {}
      if (fr.speedMs !== undefined) fr.speedMs = numStr(fr.speedMs); // أرقام dataset النصية تمشي زي gear/rpm
      if (fr.throttle !== undefined) fr.throttle = numStr(fr.throttle);
      if (fr.brake !== undefined) fr.brake = numStr(fr.brake);
      if (fr.reverse !== undefined) fr.reverse = numStr(fr.reverse);
      if (fr.load !== undefined) fr.load = numStr(fr.load);
      if (fr.ambience !== undefined) fr.ambience = numStr(fr.ambience);
      if (fr.dt !== undefined && fr.dt !== Infinity) fr.dt = numStr(fr.dt);
      { const bv = boolVal(fr.hornHeld); fr.hornHeld = bv !== undefined ? bv : (fr.hornHeld === undefined ? undefined : false); } // r70 كلاكس فاسد صريح يطفي لا يجمّد ممسوكًا
      { const bv = boolVal(fr.engineOn); fr.engineOn = bv; } // فاسد = غير مصرّح لا تشغيل على الرجلين
      { const cb = boolVal(fr.cabin ?? fr.insideCar); if (cb !== undefined) fr.cabin = cb ? 1 : 0;
        else if (fr.cabin !== undefined || fr.insideCar !== undefined) { const cv = numStr(fr.cabin ?? fr.insideCar); fr.cabin = Number.isFinite(cv) ? cv : undefined; } }
      if (fr.ambience !== undefined && !Number.isFinite(fr.ambience)) fr.ambience = undefined; // أجواء فاسدة لا تجمّد آخر مستوى
      const pv = boolVal(fr.paused);
      if (pv !== undefined) { // paused:1/'true' زي setPaused، بلا كتابة في كائن المضيف
        // paused قائمة/قبل البدء بس: تمرير phoneOpen فيه كان يجمّد البطارية والعروض والموبايل مفتوح (دمج e62984f) فالشريحة تستثني فتح موبايلها بنفسها
        hostPaused = pv; applyPausedRef(); // نفس نية المضيف من frame أو setPaused: نتيجة واحدة
      }
      let heroModeIn; if (fr.hero && typeof fr.hero === 'object') { try { heroModeIn = fr.hero.mode; } catch {} }
      const wantMode = fr.mode ?? heroModeIn; // hero.mode مقبول زي mode العلوي
      let modeResult = null; // رفض carry لا يدفنه نجاح mode، بلا إغلاقات كل فريم
      for (let pass = 0; pass < 2 && !hostStale332; pass++) { /* r349 وضع/حمل كانا يتحركان في تبويب stale */
        const doCarry = (wantMode === 'drive' || wantMode === 'motorcycle') ? pass === 0 : pass === 1; // فضّي الإيد قبل الركوب؛ انزل الأول ثم اشيل الشنطة
        let r;
        if (doCarry) { if (fr.carry === undefined || fr.carry === heroCtl.carry) continue;
          try { r = heroCtl.setCarry(fr.carry); } catch {} }
        else { if (wantMode === undefined || wantMode === heroCtl.mode) continue;
          try { r = heroCtl.setMode(wantMode, { vehicleSpeed: Number.isFinite(fr.speedMs) ? fr.speedMs : lastSpeedMs }); } catch {} } /* r324 بوابة سرعة الركوب/النزول كانت ميتة في التوصيل الفعلي */
        if (r && r.ok === false && !(modeResult && modeResult.ok === false)) modeResult = r;
        else if (!modeResult) modeResult = r ?? modeResult;
      }
      if (destroyed || gen0 !== resetGen || myFrame !== frameSeq) return false; // destroy/reset/frame متداخل من callback: فريم قديم لا يكمل فوق الجديد
      if (fr.strap !== undefined && heroCtl.mode === 'foot' && !hostStale332) /* r349 */ { try { heroCtl.setStrap(fr.strap); } catch {} } // حزام من حالة المضيف كل فريم، والحدث عند التبديل بس
      if (heroCtl.mode !== prevMode) { const hadPrev = prevMode !== null, wasMode = prevMode; prevMode = heroCtl.mode;
        if (hadPrev && !paused && wasMode !== 'motorcycle' && heroCtl.mode !== 'motorcycle') { try { touha.event(heroCtl.mode === 'foot' ? 'doorOpen' : 'doorClose'); } catch {} try { heroCtl.doorPull?.(0.8, { vehicleSpeed: Number.isFinite(fr.speedMs) ? fr.speedMs : lastSpeedMs }); } catch {} } } // باب عربية بس: الجادون بلا باب
      if (hasInteract) applyInteract(fr.interact); // كابشن ثابت: لا قص/فحص نص كل فريم
      if (fr.nav != null) { try { touha.setNav(fr.nav); } catch {} }
      else if (fr.navTarget && fr.player) { // ملاحة سكالرية في navFrame: بلا كائن وسيط/نتيجة كل فريم
        let nLabel, pX, pZ, pH, tX, tZ;
        try { nLabel = fr.navTarget.label; } catch {}
        try { pX = fr.player.x; } catch {} try { pZ = fr.player.z; } catch {}
        try { pH = fr.player.heading; } catch {}
        try { tX = fr.navTarget.x; } catch {} try { tZ = fr.navTarget.z; } catch {} let nFoot; try { nFoot = fr.navTarget.foot; } catch {} // r69 foot يوصل الحبة
        const fromX = numStr(pX), fromZ = numStr(pZ), heading = numStr(pH), toX = numStr(tX), toZ = numStr(tZ); // إحداثيات نصية تمشي، وgetter رامٍ لا يوقع الفريم
        if (Number.isFinite(fromX) && Number.isFinite(fromZ) && Number.isFinite(heading)
            && Number.isFinite(toX) && Number.isFinite(toZ)) {
          const dx = toX - fromX, dz = toZ - fromZ;
          const fwd = dx * -Math.sin(heading) + dz * -Math.cos(heading);
          const right = dx * Math.cos(heading) + dz * -Math.sin(heading);
          navFrame.label = typeof nLabel === 'string' && nLabel.trim() ? nLabel : 'الهدف';
          navFrame.distM = Math.abs(dx) + Math.abs(dz); // r67 مسافة طريق واحدة في الشريط والحبة والعرض
          navFrame.bearingDeg = Math.atan2(right, fwd) * 180 / Math.PI; navFrame.foot = boolVal(nFoot) ?? false; navFrame.destX = toX; navFrame.destZ = toZ; // navDest110 نفس x/z اللي المضيف بعتهما، بلا كائن جديد
          try { touha.setNav(navFrame); } catch {}
        } else { try { touha.setNav(null); } catch {} } } // كائن ملاحة واحد معاد استعماله، والسهم محسوب صح مرة واحدة
      else if (hasNav || hasNavTarget) { try { touha.setNav(null); } catch {} } // هدف خلص: حبة قديمة مجمدة على راكب منتهٍ لا تعيش، وnav:undefined لا يلغي navTarget صالحًا
      const genAtSync = resetGen; try { touha.sync(fr.dt); } catch {} if (destroyed || resetGen !== genAtSync || myFrame !== frameSeq) return false; // متداخل أثناء sync: الخارجي لا يخطو بالبطل مرة تانية // destroy/reset من onOffer أثناء sync: صوت اللعبة القديمة لا يبعث في الجديدة
      { const needInp = !paused && (fr.hornHeld === undefined ||
          (fr.load === undefined && ((fr.throttle === undefined && fr.reverse === undefined) || fr.brake === undefined)));
        let inp = null; if (touchOk && needInp) { try { const rawInp = touch.input(); inp = {}; for (const k of ['gas','brake','hornHeld']) { try { inp[k] = rawInp?.[k]; } catch {} } } catch {} } // r72 getters لمس متبنّى لا ترمي من frame وتجمّد البطل // بوز/قيم صريحة: لا استطلاع لمس كل فريم
        const hasAudio = fr.rpm !== undefined || fr.hornHeld !== undefined || fr.engineOn !== undefined || fr.speedMs !== undefined || fr.gear !== undefined || fr.throttle !== undefined;
        const speedAbs = Number.isFinite(fr.speedMs) ? Math.abs(fr.speedMs) : NaN;
        const gearMax = GEAR_MAX; // م/ث تقريبية لعربية مصرية قديمة
        const gearRaw = (typeof fr.gear === 'number' || (typeof fr.gear === 'string' && fr.gear.trim() !== '')) ? Number(fr.gear) : NaN; // null/''/true لا تصبح مور
        const explicitGear = Number.isFinite(gearRaw) ? Math.min(5, Math.max(-1, Math.trunc(gearRaw))) : null;
        let teleport = Number.isFinite(fr.speedMs) && lastSpeedMs !== null && Math.abs(fr.speedMs - lastSpeedMs) > 12; // r60: قفزة سرعة بغيار صريح (respawn) لا تصوّت نقلة ولا تحرك اليد
        if (explicitGear === null && Number.isFinite(fr.speedMs)) {
          if (fr.speedMs < -0.1) derivedGear = -1;
          else if (derivedGear < 1 || lastSpeedMs === null || teleport) {
            derivedGear = 1; while (derivedGear < 5 && fr.speedMs > gearMax[derivedGear - 1] * 0.88) derivedGear += 1;
          } else {
            while (derivedGear < 5 && fr.speedMs > gearMax[derivedGear - 1] * 0.88) derivedGear += 1;
            while (derivedGear > 1 && fr.speedMs < gearMax[derivedGear - 2] * 0.62) derivedGear -= 1;
          }
        }
        const gear = explicitGear ?? (Number.isFinite(fr.speedMs) ? derivedGear : undefined);
        let kbZIn; try { kbZIn = fr.hero?.keyboard?.z; } catch {}
        const kbZ = numStr(kbZIn);
        const throttle = Number.isFinite(fr.throttle) || Math.abs(fr.throttle) === Infinity ? Math.min(1, Math.max(0, fr.throttle))
          : Number.isFinite(fr.reverse) || Math.abs(fr.reverse) === Infinity ? Math.min(1, Math.max(0, fr.reverse)) * 0.5
          : inp?.gas ? 1 : (kbZ > 0 ? Math.min(1, kbZ) : null); // دعسة كيبورد W/Infinity تزوّد زي اللمس
        const brakeIn = Number.isFinite(fr.brake) || Math.abs(fr.brake) === Infinity ? Math.min(1, Math.max(0, fr.brake)) : inp?.brake ? 1 : (kbZ < 0 ? Math.min(1, -kbZ) : 0);
        const dtA = Number.isFinite(fr.dt) && fr.dt > 0 ? Math.min(0.05, fr.dt) : 1 / 60; const dtReal324 = Number.isFinite(fr.dt) && fr.dt > 0 ? Math.min(0.5, fr.dt) : dtA; // قص محاكاة index: صرير فرامل لا يختفي عند لاج
        const accel = Number.isFinite(fr.speedMs) && lastSpeedMs !== null && !teleport ? (fr.speedMs - lastSpeedMs) / dtReal324 : 0; /* r324 تسارع فرامل بـdt مقصوص كان إنذارًا كاذبًا تحت اللاج */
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
          : Number.isFinite(band) ? Math.min(1, (gear === 0
              ? 0.03 + (throttle ?? 0) * 0.55 // r60: مور متدحرج دعسته تزوّد بحرية زي الواقف، لا سلانسيه بسرعة طريق
              : speedAbs < 0.1 && throttle > 0
              ? 0.03 + throttle * 0.55 // تزويد واقف في الأول/الريفرس
              : 0.03 + band * 0.62 + (throttle ?? 0) * 0.10)) : undefined; // سلانسيه قريب 900 لفة لا 2000، وهبوط واضح عند النقلة
        const foot = wantMode === 'foot' || heroCtl.mode === 'foot';
        if (gear != null && (fr.gearbox === 'manual' || gear === -1 || lastGearSeen === -1) && lastGearSeen != null && gear !== lastGearSeen && heroCtl.mode === 'drive' && !paused && !teleport && !hostStale332) { try { heroCtl.gearShift(0.7); } /* r349 يد غيار stale */ catch {} } // r219 أوتوماتيك D/R: يد 3D على العصاية ويد HUD على الطارة كانت شبحية — gearShift للاتنين // يد فتيس عربية بس، الجادون إيداه ثابتتان // يد على الفتيس مع صوت النقلة، لا مع respawn
        if (gear != null) lastGearSeen = gear;
        if (!foot && !paused && brakeIn > 0.5 && Number.isFinite(speedAbs) && speedAbs > 8 && accel < -4) { try { touha.sfx('brake', { speed: speedAbs, decel: -accel }); } catch {} } // صرير فرملة جامدة، خنق المحرك يمنع التكرار
        if (!foot && !paused && gear === -1 && reverseBeeperFor(fr.vehicleType) && (Number(fr.reverse) > 0 || (Number.isFinite(fr.speedMs) && fr.speedMs < -0.3))) { try { touha.sfx('reverseBeep'); } catch {} } // بيب رجوع نقل/ميكروباص/أتوبيس بس طول ما بيرجع فعلًا، خنق المحرك يباعد النبضات؛ تاكسي/موتوسيكل بلا بيب
        { const hb = boolVal(fr.handbrake); // فرامل يد: صوت سقاطة عند التبديل الفعلي بس، لا عند أول قراءة مستعادة
          if (hb !== undefined) { if (prevHandbrake !== null && hb !== prevHandbrake && !paused) { try { touha.sfx('handbrake'); } catch {} } prevHandbrake = hb; } }
        { const bl = fr.gearbox === 'manual' ? 'فرامل' /* r214 كابشن «رجوع» كاذب في مانويل R: الفرامل فرملة دايمًا من r208 والبنزين دواسة الرجوع */ : (Number.isFinite(fr.speedMs) && fr.speedMs > 0.5 ? 'فرامل' : 'رجوع'); if (bl !== lastBrakeLabel) { lastBrakeLabel = bl; try { touch?.setBrakeLabel?.(bl); } catch {} } } // نداء عند التبديل بس لا كل فريم
        audioFrame.engineOn = hasAudio ? (hostPaused ? undefined : (fr.engineOn ?? (foot ? false : true))) : undefined; // r73 بوز لا يطفئ الإشعال في اللقطة: فكه كان يكرنك مارش تاني والموبايل مفتوح // r65: بوز مضيف والموبايل مفتوح لا صوت قيادة ورا القائمة
        audioFrame.rpm = hasAudio && !hostPaused ? rpm : undefined; audioFrame.gear = hostPaused ? undefined : gear; /* r78 بوز مضيف: لا موتور/نقلة ورا القائمة */ audioFrame.gearSound = !teleport && !foot && fr.gearbox === 'manual'; // r69 // نقلة صريحة مع rpm حقيقي تصوّت زي المشتقة
        audioFrame.load = smoothLoad;
        audioFrame.speed01 = Number.isFinite(speedAbs) ? Math.min(1, speedAbs / 44) : 0; // سرعة طريق لضجيج كاوتش/هوا في الموتور
        audioFrame.cabin = fr.cabin ?? fr.insideCar ?? (foot || heroCtl.mode === 'motorcycle' ? 0 : hasAudio ? 0.72 : undefined); // جادون مكشوف: شارع مفتوح لا كابينة
        audioFrame.vehicleType = fr.vehicleType ?? (heroCtl.mode === 'motorcycle' ? 'motorcycle' : 'car');
        audioFrame.engineDist = fr.engineDist; audioFrame.starterSound = !foot;
        audioFrame.hornHeld = (foot || hostPaused) ? false : fr.hornHeld ?? inp?.hornHeld ?? false;
        audioFrame.radio = foot || hostPaused || heroCtl.mode === 'motorcycle' ? 'off' : (fr.radio ?? touha.settings?.radio ?? 'off'); /* r78 راديو يقف ورا بوز المضيف */ audioFrame.mounted = heroCtl.mode === 'drive'; // r71 seq432 راديو العربية وموبايل على المثبت سايقًا، في اليد على الرجلين
        audioFrame.ambience = hostPaused ? 0 : fr.ambience ?? (foot ? 0.45 : 0.3 + Math.min(0.35, (Number.isFinite(speedAbs) ? speedAbs : 0) / 30 * 0.35));
        audioFrame.stamina = heroCtl.hero?.stamina;
        try { touha.syncAudio(audioFrame); } catch {} } // كائن صوت واحد معاد استعماله؛ هوا سرعة فوق شارع أساسي، وصريح المضيف يكسب
      if (destroyed || gen0 !== resetGen || myFrame !== frameSeq) return false; // r66 callback بعد sync لا يخطو بالبطل مرتين
      let heroResult = null;
      if (fr.hero && typeof fr.hero === 'object' && !hostStale332) { /* r332 خطوة بطل أثناء stale كانت تحرّك البطل في تبويب ميت */
        for (const k of HERO_KEYS) try { heroIn[k] = fr.hero[k]; } catch { heroIn[k] = undefined; } // getter رامٍ في hero لا يبتلع خطوة البطل كلها
        heroIn.surface = heroIn.surface ?? fr.surface; heroIn.phone = touha.phone;
        heroIn.sway = heroIn.sway ?? fr.sway; heroIn.bar = heroIn.bar ?? fr.bar; heroIn.lean = heroIn.lean ?? fr.lean; heroIn.steer = heroIn.steer ?? fr.steer;
        let heroDt; try { heroDt = fr.hero.dt; } catch {}
        try { heroResult = heroCtl.step(heroDt ?? fr.dt, heroIn) ?? null; } catch {} }
      if (modeResult && modeResult.ok === false) {
        const sig = `${typeof wantMode === 'string' ? wantMode : typeof wantMode}|${typeof fr.carry === 'string' ? fr.carry : typeof fr.carry}|${modeResult.reason}`; // r65: Symbol/toString رامٍ لا يرمي في حلقة المضيف
        if (sig !== lastRejectSig) { lastRejectSig = sig; return modeResult; } // رفض متكرر بنفس الحالة لا يحجب البطل
      } else lastRejectSig = '';
      return heroResult ?? true;
      };
  return {
    ok: true, reason: null, touch: touchOk ? touch : null, touha, heroCtl, touchWarning, legacyWarning, // r82 تكافؤ شكل نجاح/fallback
    get phoneOpen() { return !!touha.phone?.open; }, get phone() { return touha.phone ?? null; }, closePhone: () => destroyed ? false : (touha.hud?.closePhone?.() ?? false), /* r310 delegations بعد destroy كانت تحرّك HUD ميتًا */ get paused() { return paused; }, get hostPaused() { return hostPaused; }, /* r291 المضيف يقفل الموبايل بنداء مباشر لا حدث اصطناعي */ // r69 المضيف يقرأ slice.phone فعلًا: why/fareCap/comfort كانت ميتة
    get input() { return !destroyed && !hostStale332 && touchOk ? (safe(() => touch.input?.()) ?? null) : null; }, /* r343 استطلاع إدخال stale كان يسوق المضيف */ /* r337 إدخال كان يعيش بعد destroy مع لمس متبنى */ // استطلاع بدل callbacks: المضيف يبوّب كيبورده من حلقته
    // نداء فريم واحد عند المضيف. mode/carry: نزول/ركوب وحمل (رفض hands_full يرجع
    // مرة واحدة لا يحجب نتيجة البطل كل فريم)، interact/nav كل فريم، hero لخطوة البطل.
    frame(f = {}) {
      const fr = frameDepth ? {} : frScratch, heroIn = frameDepth ? {} : heroInScratch;
      frameDepth++;
      try { return frameInner(f, fr, heroIn); } finally { frameDepth--; }
    },
    offer: o2 => { if (destroyed) return { ok: false, reason: 'destroyed' }; // id يُعاد استعماله بعد إلغاء من الشريط/انتهاء: نسيان التوقيع قبل العرض الجديد لو مفيش حي بنفس id، فالقبول التاني يوصل المضيف
      const live = touha.phone?.offer, job = touha.phone?.activeJob;
      const oid = safe(() => o2?.id), okind = safe(() => o2?.kind);
      if (o2 && oid !== undefined) { const nk = normalizeKind(okind); /* r256 'Delivery' كانت تنسى توقيع نظام غلط */
        const liveSame = live && phoneOfferId(oid) !== null && String(live.id) === String(phoneOfferId(oid)) && normalizeKind(live.kind) === nk;
        const jobSame = job && phoneOfferId(oid) !== null && String(job.id) === String(phoneOfferId(oid)) && normalizeKind(job.kind) === nk;
        if (!liveSame && !jobSame) forgetOffer({ kind: nk, id: oid }); } // id لكل نظام لوحده: طلب job X شغال لا يحجب انتهاء delivery X المعاد، والعكس
      return touha.offer(o2); },
    notify: (ch, text) => touha.notify(ch, text),
    charge: s => touha.charge(s),
    chargeTo: t => touha.chargeTo(t),
    cancelJob: () => { const r = touha.cancelJob(); if (r?.ok) forgetOffer(r.offer); return r; },
    setJobStage: (s, opts) => { const before = touha.phone?.activeJob; const r = touha.setJobStage(s, opts);
      if (r?.ok && (s === 'done' || s === 'cancelled')) forgetOffer(before); return r; /* lensFix151 نسيان توقيع قبل نجاح الإنهاء يفتح قبولًا مزدوجًا */ }, // id معاد استعماله بعد الإنهاء يعيش
    ledger: (label, delta, opts) => touha.ledger(label, delta, opts), setHostStale: v => { const r332 = touha.setHostStale?.(v) ?? false; hostStale332 = !!touha.hostStale; return r332; }, get hostStale() { return !!touha.hostStale; }, /* r332 */
    restoreJob: job => { const live = touha.phone?.activeJob; const jid = safe(() => job?.id), jkind = safe(() => job?.kind); if (job && jid !== undefined && !(live && phoneOfferId(jid) !== null && String(live.id) === String(phoneOfferId(jid)))) forgetOffer({ kind: normalizeKind(jkind), id: jid }); return touha.restoreJob(job); }, // إلغاء ثانٍ لنفس id مستعاد يصل المضيف
    get settings() { return touha.settings; },
    setSettings: p2 => touha.setSettings(p2),
    setStrap: v => destroyed ? { ok:false, reason:'destroyed' } : hostStale332 ? { ok:false, reason:'stale' } : heroCtl.setStrap(v), /* r349 */ setMode: (m, opts324 = null) => { if (destroyed) return { ok:false, reason:'destroyed' }; if (hostStale332) return { ok:false, reason:'stale' }; /* r349 */ const r = heroCtl.setMode(m, opts324 ?? { vehicleSpeed: lastSpeedMs }); /* r324 واجهة setMode الخارجية تمرر سرعة المركبة */ if (r?.ok) lastRejectSig = ''; return r; }, setCarry: c => { if (destroyed) return { ok:false, reason:'destroyed' }; if (hostStale332) return { ok:false, reason:'stale' }; /* r349 */ const r = heroCtl.setCarry(c); if (r?.ok) lastRejectSig = ''; return r; }, // إصلاح مباشر لا يحجب رفضًا جديدًا
    gearShift: sec => destroyed ? { ok:false, reason:'destroyed' } : hostStale332 ? { ok:false, reason:'stale' } : heroCtl.gearShift(sec), /* r349 */ refreshHost: () => destroyed ? false : (touha.hud?.refreshHost?.() ?? false),
    sfx: (name, opts) => touha.sfx(name, opts), /* r264 تفاصيل دريناج تعدي */ passengerVoicePreview: (id, kind) => touha.passengerVoicePreview?.(id, kind) ?? false, get passengerVoiceOptions() { return touha.passengerVoiceOptions ?? []; }, setAmbience: lv => touha.setAmbience(lv), trafficHorn: o => touha.trafficHorn(o), setCabin: v => touha.setCabin(v), stopTransients: () => touha.stopTransients(), event: name => touha.event(name), setStamina: v => touha.setStamina(v), // شكل النجاح زي fallback: مضيف لا يرمي TypeError لما اللعبة جاهزة
    rolloverDay: (need, dayKey) => { const r = touha.rolloverDay(need, dayKey); if (r?.ok && !r.duplicate) seenOfferEvents.clear(); return r; } /* lensFix151 rollover فاشل/مكرر لا ينسى تواقيع اليوم */, // مفتاح اليوم يوصل: تكرار لا يحيي مدفوع // يوم جديد: id الأمس لا يحجب عرض النهارده
    reset(o2) { if (destroyed) return { ok: false, reason: 'destroyed' }; if (touha.hostStale) return { ok: false, reason: 'stale' }; resetGen++; lastPausedKey = null; seenOfferEvents.clear(); lastRejectSig = ''; paused = false; hostPaused = false; derivedGear = 1; lastSpeedMs = null; smoothLoad = 0.12; lastGearSeen = null; prevMode = null; lastInteractKey = null; safe(() => touch?.setInteract?.(null)); safe(() => heroCtl.reset()); safe(() => touch?.clearLatches?.()); safe(() => touch?.setMode?.('drive')); safe(() => touch?.setEnabled?.(true)); return touha.reset(o2); }, // r65 reset أثناء البوز لا يسيب اللمس معطّلًا // بطل/وضع/بوز لا يورثوا؛ وبعد destroy لا تحريك للمس مضيف
    setPaused(v) { if (destroyed) return false; const bv = boolVal(v); if (bv === undefined) return paused; hostPaused = bv; applyPausedRef(); return paused; },
    destroy() { if (destroyed) return; destroyed = true; paused = false; hostPaused = false;
      if (onInput) safe(() => onInput({ gas: false, brake: false, handbrake: false, left: false, right: false, steer: 0, hornHeld: false })); // إدخال صفري قبل فك الاشتراك: بنزين ممسوك لا يعيش عند المضيف
      if (lastInteractKey) safe(() => touch?.setInteract?.(null)); // كابشن ما حطيناهوش لا نمسحه // teardown لمس/بطل قبل إعلانات touha: إعادة تركيب داخل onOffer تنجح
      try { drainTarget351.removeEventListener?.('yaosta:drainage-crossing', onDrain264); } catch {} /* r352 */ /* r264 مستمع دريناج لا يعيش بعد destroy فيزدوج الصوت */
      doUnsub(); safe(() => heroCtl.destroy());
      if (adoptedOrig) { if (adoptedOrig.mode !== undefined) safe(() => touch.setMode?.(adoptedOrig.mode)); if (adoptedOrig.enabled !== undefined) safe(() => touch.setEnabled?.(adoptedOrig.enabled)); } destroyTouch(); // r70 مقبض بلا mode/enabled لا يسترجع undefined
      safe(() => touha.destroy()); },
  };
}
