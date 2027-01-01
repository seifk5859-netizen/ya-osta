// محول توصيل آمن لشريحة توحة — سطر واحد عند مختار في التكامل، بلا لمس منطق اللعبة:
//   import { attachTouhaUi } from './src/ui/touha/wire.mjs';
//   const touha = attachTouhaUi({ game, toast, persist, refreshHUD, onToggle, onAction, onOffer, hostSlot });
  //   // hostSlot(el,app): محتوى المضيف (جيران/سكن) جوه لوحة الموبايل؛ syncAudio({rpm,load,gear,cabin,hornHeld,ambience}) كل فريم للموتور/الكلاكس المستمر، وصوت index القديم يتشال عند الدمج
  //   // onToggle(open): عطّل قيادة اللمس/الكيبورد والموبايل مفتوح؛ onOffer(r): نفّذ القبول/الانتهاء مرة واحدة بـr.offer.kind+':'+r.offer.id (id لكل نظام لوحده)
  //   // hideLegacy=true افتراضيًا بيخفي موبايل index القديم (جيران/سكن/طاقة): انقل محتواه أو مرّر hideLegacy=false بقرار
//   // في الحلقة كل فريم: touha.sync() بلا وسيط (زمن داخلي حقيقي) أو touha.sync(rawDt) قبل أي قصّ (التحديث الداخلي مخنوق ≤6/ثانية،
//   //   فتح الموبايل: onToggle(true) عند المضيف = بوابة كيبورد/لمس + فرملة ناعمة، لا تجميد عالم؛ العرض يُرسل والمضيف فاضي وقبوله يولّد الراكب/الطلب، والأجرة النهائية قرار مضيف يُكتب؛ شحن كامل = chargeTo(1)؛ لعبة جديدة = reset()
//   //   لكن dt لازم يكون زمن الإطار كله وإلا العروض والبطارية تبطأ عشر مرات)
// لا يستبدل HUD الحالي ولا يخصم فلوس بنفسه إلا عبر sendFamilyNeeds ثم يعكسها على game.
import { createPhoneState, restorePhoneState, notify, drainBattery, chargeBattery, batteryDead, BATTERY_DRAIN_OPEN, BATTERY_DRAIN_CLOSED, BATTERY_CHARGE, setOffer, tickOffer, setJobStage, restoreJob, clamp01, phoneSafeKey } from './phone-state.mjs';
import { createAudioEngine } from './audio-engine.mjs';
import { createTouhaHud } from './hud.mjs';

const num = (v, d = 0) => v === Infinity || v === -Infinity ? d : Number.isFinite(v) ? v : (typeof v === 'string' && v.trim() !== '' && Number.isFinite(+v) ? +v : d); /* r280 فلوس نصية '1e999' كانت مليار جنيه: ثغرة r270 أغلقت الرقمي وبقي النصي */ // Infinity تشبع عند السقوف لا تتصفر: familyPaid لانهائي لا يحيي يومًا مدفوعًا
const safe = fn => { try { fn?.(); } catch {} };
const hostBool = v => v === 'false' || v === '0' ? false : !!v; // 1/'true' تشغيل، 'false'/'0'/0 إيقاف
const boolVal = v => (typeof v === 'boolean' || v === 1 || v === 0 || v === 'true' || v === 'false' || v === '1' || v === '0') ? hostBool(v) : undefined; // فاسد = غير مصرّح لا false يطفي كلاكس ممسوك
const deadApi = reason => ({ ok: false, reason, phone: null, audio: null, hud: null, sync: () => false,
  notify: () => ({ ok: false, reason }), offer: () => ({ ok: false, reason }),
  charge: () => 0, chargeTo: () => 0, setPaused: () => false, cancelJob: () => ({ ok: false, reason }), reset: () => ({ ok: false, reason }), setNav: () => false, ledger: () => false, setJobStage: () => ({ ok: false, reason }), restoreJob: () => ({ ok: false, reason }), setStamina: () => false, syncAudio: () => false, sfx: () => false, passengerVoicePreview: () => false, passengerVoiceOptions: [], step: () => false, setAmbience: () => false, trafficHorn: () => false, setCabin: () => false, stopTransients: () => false, event: () => false, setSettings: () => false, settings: { buttonScale: 1, textScale: 1, vibration: true, lookSensitivity: 1, steerSensitivity: 1, quality: 'medium', gearbox: 'auto', radio: 'off' }, rolloverDay: () => ({ ok: false, reason }), setHostStale: () => false, get hostStale() { return false; }, destroy() {} }); // r70 deadApi بنفس شكل النجاح فعلًا // نفس شكل النجاح: المضيف لا يقع

export function attachTouhaUi(opts = {}) { // أي رمي تركيب (getter/doc/audio/game setter) = deadApi لا موت مضيف، وبلا تعديل game/legacy/صوت
  const o = (opts && typeof opts === 'object') ? opts : {}; const rd = k => { try { return o[k]; } catch { return undefined; } };
  const game = rd('game'), doc = rd('doc') ?? globalThis.document, audio = rd('audio'), hideLegacy = rd('hideLegacy') ?? true;
  const snap = {}; if (game && typeof game === 'object') for (const k of ['money','familyNeed','familyPaid','battery','volume','muted','phoneDead'])
    try { snap[k] = { own: Object.hasOwn(game, k), v: game[k], readOk: true }; } catch { snap[k] = { own: Object.hasOwn(game, k), readOk: false }; } // r66 getter رامٍ: الاستعادة لا تمسح خاصية المضيف
  let aSnap = null; try { if (audio) aSnap = { volume: audio.volume, muted: audio.muted }; } catch {}
  const legacyEls = (boolVal(hideLegacy) ?? true) ? ['phoneBtn','phone','objective'].map(id => { try { return doc?.getElementById?.(id); } catch { return null; } }).filter(Boolean) : [];
  const legacyDisp = legacyEls.map(el => { try { return el.style?.display ?? ''; } catch { return ''; } });
  const restore = () => { for (const k of Object.keys(snap)) try { if (snap[k].readOk === false) continue; if (snap[k].own) game[k] = snap[k].v; else delete game[k]; } catch {} // r67 getter رامٍ: فشل attach لا يمسح فلوس المضيف بـundefined
    legacyEls.forEach((el, i) => { try { if (el.style) el.style.display = legacyDisp[i]; } catch {} });
    if (audio && aSnap) { try { if (aSnap.volume !== undefined) audio.setVolume?.(aSnap.volume); } catch {} try { if (aSnap.muted !== undefined) audio.setMuted?.(!!aSnap.muted); } catch {} } };
  try { const r = attachTouhaUiInner(opts); if (!r?.ok) restore(); return r; } catch { restore(); return deadApi('attach_failed'); } }
function attachTouhaUiInner(opts = {}) {
  const { game, doc = globalThis.document, toast = null, persist = null,
          refreshHUD = null, audio = null, onToggle = null, onAction = null, onOffer = null, hideLegacy = true, touchButtons = null, hostSlot = null, storage = undefined, onSettings = null, settings: initialSettings = null, phoneKey = null, canOpenPhone = null, jobSounds = true } =
    (opts && typeof opts === 'object') ? opts : {};
  if (!game || typeof game !== 'object') return deadApi('no_game');
  const hostSlotFn = typeof hostSlot === 'function' ? hostSlot : null; // r67 hostSlot غير دالة لا يخفي القديم ويضيّع المحتوى
  try { for (const k of ['money','familyNeed','familyPaid','battery','volume','muted','phoneDead']) if (k in game) game[k] = game[k];
    if (!Object.isExtensible(game) && ['money','familyNeed','familyPaid','battery','volume','muted','phoneDead'].some(k => !(k in game))) return deadApi('game_readonly'); } catch { return deadApi('game_readonly'); } // game مجمّد فاضي: إضافة مفاتيح التطبيع ترمي، شكل آمن لا استثناء
  if (!doc?.createElement || !doc.body) return deadApi('no_dom'); // فشل توصيل لا يعدّل game
  if (['touha-phone','touha-phone-btn','touha-offer','touha-touch','touha-nav','touha-jobstrip','touha-stamina'].some(id => doc.getElementById?.(id))) return deadApi('already_mounted'); // أي بقايا تركيب تمنع ازدواج ids // تركيب تاني فاشل لا يعدّل game التاني
  const gameSnap = {}; for (const k of ['money','familyNeed','familyPaid','battery','volume','muted','phoneDead'])
    try { gameSnap[k] = { own: Object.hasOwn(game, k), v: game[k], readOk: true }; } catch { gameSnap[k] = { own: false, v: undefined, readOk: false }; } // r67 rollback داخلي كان ميتًا بلا readOk // r60 rollback: فشل HUD بعد التطبيع/تطبيق الحجم والكتم لا يعدّل game/صوت المضيف
  let audioSnap = null; try { if (audio) audioSnap = { volume: audio.volume, muted: audio.muted }; } catch {}
  // تطبيع مصدر الحقيقة وكتابته راجعًا: familyPaid فاسد (NaN/نص) لا يعيد إحياء الاحتياج
  const has = k => Object.hasOwn(game, k) && game[k] !== undefined && game[k] !== null;
  game.familyNeed = Math.min(1e9, Math.ceil(Math.max(0, num(game.familyNeed, has('familyNeed') ? 0 : 180)))); // فاسد صريح غير غايب: NaN لا يخلق فلوس/حاجة
  game.familyPaid = Math.floor(Math.max(0, num(game.familyPaid, 0))); /* r326 مدفوع لا يقص بالحاجة الحالية */ // تقريب المدفوع لفوق إكمال مجاني
  game.money = Math.min(1e9, Math.floor(Math.max(0, num(game.money, has('money') ? 0 : 240)))); // تقريب الفلوس لفوق يخلق جنيهات
  // حفظ محلي خاص بتوحة: persist المضيف قائمة بيضاء تبلع بطارية/كتم/حجم، فإعادة تحميل لا تحيي موبايل ميت. storage:false للإيقاف
  const store = storage === false ? null : (storage ?? (() => { try { return globalThis.localStorage ?? null; } catch { return null; } })());
  let savedLocal = null; try { savedLocal = JSON.parse(store?.getItem?.('touha-phone-v1') ?? 'null'); } catch {}
  const saved01 = v => Number.isFinite(num(v, NaN)) || v === Infinity || v === -Infinity
    || (typeof v === 'string' && v.trim() !== '' && Math.abs(+v) === Infinity) ? clamp01(v) : null; // r60: 'Infinity' بطارية/حجم ممتلئان زي phone-state، لا افتراضي 0.82/0.8
  if (savedLocal && typeof savedLocal === 'object') {
    if (saved01(savedLocal.battery) !== null) game.battery = saved01(savedLocal.battery);
    if (typeof savedLocal.phoneDead === 'boolean') game.phoneDead = savedLocal.phoneDead;
    if (savedLocal.phoneDead === true && saved01(savedLocal.battery) === null) game.battery = 0.05; // موت محفوظ بلا بطارية لا يُبعث حيًا 82%
    if (saved01(savedLocal.volume) !== null) game.volume = saved01(savedLocal.volume);
    if (typeof savedLocal.muted === 'boolean' || savedLocal.muted === 'true' || savedLocal.muted === 'false') game.muted = savedLocal.muted === true || savedLocal.muted === 'true';
  }
  const pickSettings = v => { const o = {}; if (!v || typeof v !== 'object') return o;
    for (const k of ['buttonScale','textScale','vibration','lookSensitivity','steerSensitivity','quality','gearbox','radio'])
      try { if (v[k] !== undefined) o[k] = v[k]; } catch {} return o; }; // getter رامٍ/مفاتيح غريبة لا تدخل الإعدادات
  const cleanSettings = (v, prev = null) => { const o = pickSettings(v);
    const clampS = (v, lo, hi, d) => v === Infinity || (typeof v === 'string' && +v === Infinity) ? hi
      : v === -Infinity || (typeof v === 'string' && +v === -Infinity) ? lo
      : Number.isFinite(num(v, NaN)) ? Math.min(hi, Math.max(lo, num(v))) : d; // r60: حساسية/حجم Infinity لآخر النطاق لا للافتراضي
    const pv = prev ?? {}; // حقل فاسد في partial يرجع لقيمة اللاعب السابقة لا الافتراضي: لا مسح إعداداته
    return { buttonScale: clampS(o.buttonScale, 1, 1.3, pv.buttonScale ?? 1), textScale: clampS(o.textScale, 1, 1.3, pv.textScale ?? 1), // r74 خط وصول محفوظ زي الأزرار // قيم مضيف وسيطة تُقص لا تُستبدل بصمت
      vibration: boolVal(o.vibration) ?? (pv.vibration ?? true), // r67 '0'/0 اهتزاز مطفي زي باقي boolVal
      lookSensitivity: clampS(o.lookSensitivity, 0.3, 3, pv.lookSensitivity ?? 1),
      steerSensitivity: clampS(o.steerSensitivity, 0.3, 3, pv.steerSensitivity ?? 1),
      quality: ['low', 'medium', 'high'].includes(o.quality) ? o.quality : (pv.quality ?? 'medium'),
      gearbox: ['auto','manual'].includes(o.gearbox) ? o.gearbox : (pv.gearbox ?? 'auto'), // r71 فتيس مانويل/أوتوماتيك بأمر سيف seq432
      radio: ['off','shaabi','tarab','news'].includes(o.radio) ? o.radio : (pv.radio ?? 'off') }; }; // راديو/كاسيت العربية seq432
  let playerSettings = cleanSettings(pickSettings(initialSettings), cleanSettings(pickSettings(savedLocal?.settings))); // r67 أولي فاسد لا يطمس محفوظ اللاعب // undefined صريح لا يمسح محفوظًا // إعداد صريح من المضيف يكسب المحفوظ // إعدادات لاعب محفوظة محليًا: إعادة تحميل لا ترجع أزرار صغيرة
  const cleanLedger = arr => { if (!Array.isArray(arr)) return []; const out76 = []; for (let i = arr.length - 1, scanned = 0; i >= 0 && scanned < 8192 && out76.length < 8; i--, scanned++) { const x = arr[i]; if (x && typeof x.label === 'string' && x.label.trim() && Number.isFinite(num(x.delta, NaN))) { const d76 = Math.max(-1e9, Math.min(1e9, Math.round(num(x.delta)))); if (d76) out76.push({ label: [...x.label.trim()].slice(0, 60).join(''), delta: d76, ...(x.cash === false ? { cash: false } : {}) }); /* r149 علم غير النقدي يعيش cleanLedger زي phone-state */ } } return out76.reverse(); }; // r76 مسح خلفي محدود: خردة ذيل لا تطرد صالحًا ولا label ضخم يُنشر // r70 فلترة قبل القص: خردة الذيل لا تطرد قيدًا صالحًا: لا label ضخم ولا delta مستحيل يخنق كل حفظ
  const phone = createPhoneState({ wallet: game.money, familyNeed: Math.max(0, game.familyNeed - game.familyPaid),
    battery: saved01(game.battery) ?? (game.phoneDead ? 0 : 0.82) }); /* r326 بطارية مضيف Infinity كانت تقرأ82% أو ميتة عكس كل مسارات التشبع */ // r149 phoneDead وحده بلا battery لا يُبعث 82%
  if (game.phoneDead && phone.battery <= 0.05) { phone.dead = true; phone.open = false; }
  game.battery = phone.battery; game.phoneDead = batteryDead(phone); // كتابة راجعة فورًا زي الفلوس
  phone.familySentToday = game.familyPaid;
  { const rs = restorePhoneState(savedLocal && typeof savedLocal === 'object' ? savedLocal : {}, savedLocal && Number.isFinite(savedLocal.at) ? Math.max(0, (Date.now() - savedLocal.at) / 1000) : 0); /* r270 عمر الحفظ عند التركيب */ // r65: أيام/رسائل/شارات تعيش إعادة التحميل، لا حاجة بيت تتضاعف
    phone.rolloverDays = rs.rolloverDays; phone.lastRolloverDay = rs.lastRolloverDay;
    phone.history = rs.history; phone.unread = rs.unread; phone.inbox = rs.inbox;
    phone.ledger = cleanLedger(savedLocal?.ledger); if (rs.offer) phone.offer = rs.offer; if (rs.nextOffer) phone.nextOffer = rs.nextOffer; if (rs.activeJob) phone.activeJob = rs.activeJob; for (const d340 of (rs.droppedOffers332 ?? (rs.droppedQueued320 ? [rs.droppedQueued320] : []))) safe(() => onOffer?.({ ok: true, expired: true, accepted: false, queued: true, offer: d340 })); } /* r342 ساقطو الاستعادة كانوا يتجاهلون عند التركيب الأول */ /* r247 عروض/طلب محفوظ كان يختفي عند أول sync */
  const ownAudio = !audio;
  const savedVol = saved01(game.volume) ?? NaN; // حجم Infinity ممتلئ لا افتراضي
  const snd = audio ?? createAudioEngine({ maxVoices: { low: 8, medium: 12, high: 20 }[playerSettings?.quality] ?? 12, volume: Number.isFinite(savedVol) ? savedVol : 0.8 });
  if (Number.isFinite(savedVol)) { try { snd.setVolume?.(savedVol); } catch {} } // حجم نصي محفوظ يُقرأ لا يُستبدل
  if (game.muted === true || game.muted === 'true') { try { snd.setMuted?.(true); } catch {} } // 'false' نصية لا تكتم
  game.volume = snd.volume ?? game.volume; game.muted = !!snd.muted; // 'false' نصية لا تفضل truthy عند المضيف
  const rollbackAttach = () => { // فشل بناء HUD: game وصوت المضيف يرجعان كما كانا، لا تطبيع/كتم يتيم
    for (const k of Object.keys(gameSnap)) try { if (!gameSnap[k].readOk) continue; if (gameSnap[k].own) game[k] = gameSnap[k].v; else delete game[k]; } catch {} // r66
    if (!ownAudio && audioSnap) { try { if (audioSnap.volume !== undefined) snd.setVolume?.(audioSnap.volume); } catch {}
      try { if (audioSnap.muted !== undefined) snd.setMuted?.(!!audioSnap.muted); } catch {} } };
  let destroyed = false;
  const stamp = v => { const n = num(v, NaN); return Number.isFinite(n) && n >= 0 ? Math.min(n, Date.now() + 600000) : 0; }; // r70 طابع نصي رقمي يُحلَّل لا يصفر تبنّي الأحدث // r68 ختم ساعة منحرفة يُقصّ ويُدمج بالحقل لا يُطمس كليًا // ختم ≥2^53 كان يكسر مزامنة التبويبات نهائيًا
  let lastSavedJson = savedLocal && typeof savedLocal === 'object' && !Array.isArray(savedLocal) ? JSON.stringify(Object.fromEntries(Object.entries(savedLocal).filter(([k]) => k !== 'at'))) : '', lastSavedAt = stamp(savedLocal?.at), lastSavedWriteAt = 0, lastStoreReadAt = 0, lastCheckedJson = '', lastCheckedAt = 0, lastSavedDead = null, lastSavedVol = null, lastSavedMuted = null, lastSavedSettings = null, localWarned = false;
  let settingsRef = null, settingsJson = ''; // playerSettings يُستبدل لا يُعدَّل في مكانه: JSON الإعدادات يُبنى عند الاستبدال بس
  let chkBatt = null, chkDead = null, chkVol = null, chkMuted = null, chkSettings = null; // حقول آخر فحص: نفس الجسم لا يُسلسل كل مزامنة
  const warnLocalSave = () => { if (store && !localWarned) { localWarned = true; if (audible()) safe(() => toast?.('حفظ الموبايل ما تمش ⚠️ مساحة المتصفح مليانة — البطارية والإعدادات ممكن ترجع بعد إعادة التحميل')); else pendingAlerts145.saveWarn = true; } }; /* alertSuspend145 تحذير كوتا أثناء التعليق كان توستًا لا يُرى ولاتش يتحرق */ // r60: كوتا صامتة كانت تبعث موبايل ميت/إعدادات قديمة بلا تفسير
  const battRound = () => { const r = Math.floor(phone.battery * 1000) / 1000; return phone.battery > 0.05 && r <= 0.05 ? 0.051 : r; }; /* r256 تقريب لأقرب 1% كان يمنح شحنًا مجانيًا بإعادة التحميل حول 5.5% للأبد: لأسفل بدقة 0.1% ولا عبور للاتش الموت */
  let hud324 = null, offerAlert324 = null, pendingAdopt324 = null, pendingRollover324 = null, pendingPassenger324 = null; const flushAdopt324 = () => { if (!pendingAdopt324) return; const p324 = pendingAdopt324; pendingAdopt324 = null; if (p324.guardKey) hud324?.guardPromoted?.(p324.guardKey); if (p324.alertKey) offerAlert324?.(p324.alertKey); }; /* r324 تبنّي تبويب آخر كان يبدّل العرض تحت صباع اللاعب بلا حارس/تنبيه */
  const saveLocal = (force = false, adopt = true, changed = null) => { try { if (hostStale) changed = []; /* r69 تبويب stale يتبنّى بس ولا يكتب فوق الحي بأي فعل */ lastSavedAt = stamp(lastSavedAt);
      const sndVol = () => { try { return snd.volume; } catch { return undefined; } }, sndMut = () => { try { return !!snd.muted; } catch { return false; } };
      const localBody = () => ({ battery: battRound(), phoneDead: !!phone.dead, volume: sndVol(), muted: sndMut(), settings: playerSettings, rolloverDays: phone.rolloverDays ?? [], lastRolloverDay: phone.lastRolloverDay ?? null, history: phone.history, unread: phone.unread, inbox: phone.inbox, ledger: phone.ledger ?? [], offer: phone.offer ?? null, nextOffer: phone.nextOffer ?? null, activeJob: phone.activeJob ?? null }); /* r247 localBody كان يمحو العروض والطلب النشط من الحفظ */ // r65
      const battR = battRound(), deadB = !!phone.dead, volB = sndVol(), mutB = sndMut();
      if (!force && battR === chkBatt && deadB === chkDead && volB === chkVol && mutB === chkMuted
          && playerSettings === chkSettings && Date.now() - lastCheckedAt < 1000) return; // نفس الجسم المفحوص بحقوله: لا تسلسل/قراءة/تحليل كل مزامنة
      if (playerSettings !== settingsRef) { settingsRef = playerSettings; settingsJson = JSON.stringify(playerSettings); }
      const numJson = v => Number.isFinite(v) ? String(v) : 'null'; // نفس إخراج JSON.stringify للأرقام/NaN
      const bodyJson0 = JSON.stringify(localBody()); // r65: جسم كامل بأيامه ورسائله، لا تسلسل يدوي ينسى حقولًا
      if (!force && bodyJson0 === lastCheckedJson && Date.now() - lastCheckedAt < 1000) return; // نفس الجسم المفحوص: لا قراءة/تحليل كل مزامنة
      let cur = null; try { cur = JSON.parse(store?.getItem?.('touha-phone-v1') ?? 'null'); } catch { cur = null; } // JSON فاسد لا يجمّد الحفظ للأبد: يُستبدل بقائمة بيضاء
      lastStoreReadAt = Date.now(); lastCheckedJson = bodyJson0; lastCheckedAt = lastStoreReadAt;
      chkBatt = battR; chkDead = deadB; chkVol = volB; chkMuted = mutB; chkSettings = playerSettings;
      if (adopt && cur && stamp(cur.at) > 0 && (stamp(cur.at) > lastSavedAt || (stamp(cur.at) === lastSavedAt && lastSavedJson && JSON.stringify(Object.fromEntries(Object.entries(cur).filter(([k]) => k !== 'at'))) !== lastSavedJson))) { /* نفس الميلي ثانية وجسم مختلف: تبنّي لا طمس */ cur.at = stamp(cur.at);
        const intended = changed ? Object.fromEntries(changed.map(k => typeof k === 'string' ? [k, localBody()[k]] : ['settings', Object.fromEntries((k.settings ?? []).filter(x => x in playerSettings).map(x => [x, playerSettings[x]]))])) : null; const localActiveKey330 = phone.activeJob ? String(phone.activeJob.kind).toLowerCase() + ':' + phone.activeJob.id : null; const localOfferKey332 = phone.offer ? String(phone.offer.kind).toLowerCase() + ':' + phone.offer.id : null; const localNextKey332 = phone.nextOffer ? String(phone.nextOffer.kind).toLowerCase() + ':' + phone.nextOffer.id : null; /* r332 هوية العرض/المنتظر المحلي قبل التبنّي */ /* r330 هوية الطلب المحلي قبل التبنّي */ // فعل صريح: الحقل المتغير بس يكسب — والإعدادات بمفتاحها لا الكائن كله، فتغيير اهتزاز لا يطمس حجم/جودة تبويب أحدث
        lastSavedAt = cur.at; const { at: _at, ...curBody } = cur; lastSavedJson = JSON.stringify(curBody); lastSavedDead = cur.phoneDead ?? null; lastSavedVol = cur.volume ?? null; lastSavedMuted = cur.muted ?? null; // جسم بلا at: مقارنة الحفظ المتماثل تتطابق فلا كتابات متكررة بين التبويبين
        if (saved01(cur.battery) !== null) { const wasDeadA = phone.dead, wasOpenA = phone.open; phone.battery = saved01(cur.battery); phone.dead = phone.battery <= 0.05; if (phone.dead) phone.open = false; if (phone.dead && (!wasDeadA || wasOpenA)) deathPending = true; game.battery = phone.battery; game.phoneDead = batteryDead(phone); lastBattery = phone.battery; } // بطارية ≤٥٪ ميتة ولو الحفظ قال phoneDead:false
        if (saved01(cur.volume) !== null) { try { snd.setVolume?.(saved01(cur.volume)); } catch {} game.volume = snd.volume; }
        if (typeof cur.muted === 'boolean' || cur.muted === 'true' || cur.muted === 'false') { try { snd.setMuted?.(cur.muted === true || cur.muted === 'true'); } catch {} game.muted = !!snd.muted; }
        { const oldOffer324 = phone.offer, oldKey324 = oldOffer324 ? oldOffer324.kind + ':' + oldOffer324.id : null; const rs2 = restorePhoneState(cur, Number.isFinite(cur.at) ? Math.max(0, (Date.now() - cur.at) / 1000) : 0); /* r270 تبنّي أحدث لا يبعث مهلة مجمدة */ if ('rolloverDays' in cur || 'lastRolloverDay' in cur) { phone.rolloverDays = rs2.rolloverDays; phone.lastRolloverDay = rs2.lastRolloverDay; } if ('history' in cur) phone.history = rs2.history; if ('unread' in cur) phone.unread = rs2.unread; if ('inbox' in cur) phone.inbox = rs2.inbox; if ('ledger' in cur) phone.ledger = cleanLedger(cur.ledger); if ('offer' in cur) phone.offer = rs2.offer; if ('nextOffer' in cur) phone.nextOffer = rs2.nextOffer; if ('activeJob' in cur) phone.activeJob = rs2.activeJob; const newKey324 = phone.offer ? phone.offer.kind + ':' + phone.offer.id : null; if (newKey324 && newKey324 !== oldKey324) { pendingAdopt324 = { guardKey: newKey324, alertKey: newKey324 }; flushAdopt324(); } if (oldOffer324 && oldKey324 !== newKey324 && !(phone.nextOffer && String(phone.nextOffer.kind).toLowerCase() + ':' + phone.nextOffer.id === String(oldOffer324.kind).toLowerCase() + ':' + oldOffer324.id) && !(phone.activeJob && String(phone.activeJob.kind).toLowerCase() + ':' + phone.activeJob.id === String(oldOffer324.kind).toLowerCase() + ':' + oldOffer324.id)) safe(() => onOffer?.({ ok: true, expired: true, accepted: false, offer: oldOffer324 })); /* r332 إبلاغ انتهاء كاذب لعرض قُبل/نُزّل في تبويب آخر: الفحص كان بالمرجع لا الهوية */ for (const d340 of (rs2.droppedOffers332 ?? (rs2.droppedQueued320 ? [rs2.droppedQueued320] : []))) safe(() => onOffer?.({ ok: true, expired: true, accepted: false, queued: true, offer: d340 })); /* r342 ساقط ثانٍ كان يضيع عند التبنّي */ } /* r324 عرض متبنّى جديد محروس ومنبّه، والمختفي/المسقط يُبلَّغان مرة */ // r66 تبنّي تبويب بدفتر منظّف
        if (cur.settings) { const before = { ...playerSettings }; playerSettings = cleanSettings(cur.settings, playerSettings); hud?.setSettings?.(playerSettings); const diff = {}; for (const k of Object.keys(playerSettings)) if (before[k] !== playerSettings[k]) diff[k] = playerSettings[k]; if (Object.keys(diff).length) { safe(() => snd.setMaxVoices?.({ low: 8, medium: 12, high: 20 }[playerSettings.quality] ?? 12)); if ('radio' in diff) safe(() => snd.setRadio?.(playerSettings.radio)); /* r332 محطة متبنّاة كانت معلّقة على syncAudio وحده فلا تطبق أثناء بوز/تركيب */ if (!destroyed) safe(() => onSettings?.(diff, { ...playerSettings })); } } // تبنّي تبويب: partial حقيقي لا فاضي يضيّع الجودة
        if (!changed || !changed.length) { const repaired = localBody();
          if (!hostStale && JSON.stringify(repaired) !== lastSavedJson) { const atR = Math.max(Date.now(), cur.at + 1); try { store?.setItem?.('touha-phone-v1', JSON.stringify({ ...repaired, at: atR })); lastSavedJson = JSON.stringify(repaired); lastSavedAt = atR; localWarned = false; pendingAlerts145.saveWarn = false /* actSuspend146 حفظ نجح بعد فشل مخفي: تحذير قديم لا يطلع كاذبًا عند الرجوع */; } catch { warnLocalSave(); } } // حفظ أحدث ناقص يُصلح بقائمة بيضاء: موبايل ميت لا يبعث عند الإغلاق
          return; }
        // إعادة تطبيق الحقل المتغير فوق المُعتمد، وكتابة جسم مدموج لا جسم التبويب القديم كله
        if ('settings' in intended) { playerSettings = cleanSettings({ ...playerSettings, ...intended.settings }, playerSettings); hud?.setSettings?.(playerSettings); }
        if ('muted' in intended) { try { snd.setMuted?.(intended.muted); } catch {} game.muted = !!snd.muted; }
        if ('volume' in intended) { try { snd.setVolume?.(intended.volume); } catch {} game.volume = snd.volume; }
        if ('battery' in intended) { const merged = Math.max(phone.battery, intended.battery); phone.battery = merged; phone.dead = merged <= 0.05; game.battery = merged; game.phoneDead = batteryDead(phone); lastBattery = merged; } // شحن تبويبين: الأعلى يكسب لا الأقدم
        if ('activeJob' in intended && intended.activeJob === null && phone.activeJob && (String(phone.activeJob.kind).toLowerCase() + ':' + phone.activeJob.id) !== localActiveKey330) delete intended.activeJob; /* r330 انتهاء عرض في تبويب كان يمسح طلبًا مقبولًا في تبويب آخر لم يكن معروفًا محليًا */
        if ('offer' in intended && intended.offer === null && phone.offer && (String(phone.offer.kind).toLowerCase() + ':' + phone.offer.id) !== localOfferKey332) delete intended.offer; /* r332 تبنّي تبويب آخر كان يعيد تطبيق حقول محلية لم تتغير فيطمس عرضًا حيًا مختلف الهوية بصمت (شحن يدرج عروضًا دائمًا) */
        if ('nextOffer' in intended && intended.nextOffer === null && phone.nextOffer && (String(phone.nextOffer.kind).toLowerCase() + ':' + phone.nextOffer.id) !== localNextKey332) delete intended.nextOffer; /* r332 نفس طمس المنتظر الحي */
        for (const k of Object.keys(intended)) if (!['settings','muted','volume','battery','phoneDead'].includes(k)) phone[k] = intended[k]; // r66 الحقل المتغير يرجع لذاكرة الموبايل لا الجسم بس: يوم لا يترحّل مرتين ورسالة لا تتمسح
        if ('rolloverDays' in intended) { const uni = [...new Set([...(phone.rolloverDays ?? []), ...intended.rolloverDays])].slice(-512) /* r314 ذاكرة أيام wire كانت 31 فتُحيي يومًا مدفوعًا بعد 32 يوم رغم إصلاح phone-state */; phone.rolloverDays = uni; intended.rolloverDays = uni; }
        if ('ledger' in intended) { const pool = [...(phone.ledger ?? [])]; const uniL = [...pool]; for (const e2 of intended.ledger ?? []) { const i2 = pool.findIndex(x => x && e2 && x.label === e2.label && x.delta === e2.delta && (x.cash === false) === (e2.cash === false)); /* r149 دين ومصروف نقدي متماثلان لا ينهاران */ if (i2 >= 0) pool.splice(i2, 1); else uniL.push(e2); } phone.ledger = uniL.slice(-8); intended.ledger = phone.ledger; } // r68 اتحاد دفتر بلا انهيار قيدين متماثلين مشروعين // r66 اتحاد أيام التبويبين لا استبدال يضيّع يومًا
        const body = { ...localBody(), ...intended, ...( 'settings' in intended ? { settings: playerSettings } : {}), ...( 'battery' in intended ? { battery: battRound(), phoneDead: !!phone.dead } : {}) };
        const json = JSON.stringify(body); if (json === lastSavedJson) return;
        const at1 = Math.max(Date.now(), cur.at + 1, lastSavedAt + 1); store?.setItem?.('touha-phone-v1', JSON.stringify({ ...body, at: at1 })); // كتابة فاشلة (quota) لا تُعلَّم محفوظة فإعادة نفس الحفظ تنجح
        lastSavedDead = body.phoneDead; lastSavedVol = body.volume; lastSavedMuted = body.muted; lastSavedSettings = JSON.stringify(body.settings); lastSavedWriteAt = Date.now();
        lastSavedJson = json; lastSavedAt = at1; localWarned = false; pendingAlerts145.saveWarn = false /* actSuspend146 حفظ نجح بعد فشل مخفي: تحذير قديم لا يطلع كاذبًا عند الرجوع */; return; }
      if (hostStale) return; // r69 لا كتابة من تبويب قديم ولو الحفظ أقدم
      const body = localBody();
      const json = bodyJson0; // r69 نفس الجسم المحسوب: لا stringify ثانية
      if (json === lastSavedJson) { // مقارنة حقول لا تسلسل جسم المخزن كله
        const curOk = cur && typeof cur === 'object' && cur.battery === body.battery && cur.phoneDead === body.phoneDead
          && cur.volume === body.volume && cur.muted === body.muted
          && JSON.stringify(cur.settings) === settingsJson
          && JSON.stringify(cur.rolloverDays ?? []) === JSON.stringify(body.rolloverDays ?? [])
          && JSON.stringify(cur.history ?? null) === JSON.stringify(body.history ?? null)
          && (cur.lastRolloverDay ?? null) === (body.lastRolloverDay ?? null)
          && JSON.stringify(cur.unread ?? null) === JSON.stringify(body.unread ?? null)
          && JSON.stringify(cur.inbox ?? null) === JSON.stringify(body.inbox ?? null)
          && JSON.stringify(cur.ledger ?? null) === JSON.stringify(body.ledger ?? null) && JSON.stringify(cur.offer ?? null) === JSON.stringify(body.offer ?? null) && JSON.stringify(cur.nextOffer ?? null) === JSON.stringify(body.nextOffer ?? null) && JSON.stringify(cur.activeJob ?? null) === JSON.stringify(body.activeJob ?? null) // r66 حذف خارجي لحقول r65 يُصلح لا يكذب dedupe
          && Object.keys(cur).every(k => ['battery','phoneDead','volume','muted','settings','at','rolloverDays','lastRolloverDay','history','unread','inbox','ledger','offer','nextOffer','activeJob'].includes(k));
        if (curOk) return; /* حُذف/فُسد خارجيًا: أعد الكتابة لا كذبة dedupe */ }
      const urgent = body.phoneDead !== lastSavedDead || body.volume !== lastSavedVol || body.muted !== lastSavedMuted || settingsJson !== lastSavedSettings;
      if (!force && !urgent && Date.now() - lastSavedWriteAt < 5000) return; // أفعال صريحة تحفظ فورًا لا تضيع بالخنق // بطارية float تتغير كل sync: كتابة كل 5ث بس، والموت/الصوت فورًا
      const at2 = Math.max(Date.now(), stamp(cur?.at) + 1, lastSavedAt + 1); store?.setItem?.('touha-phone-v1', json.slice(0, -1) + ',"at":' + at2 + '}'); // فشل كتابة لا يبتلع إعادة المحاولة بنفس الجسم
      lastSavedDead = body.phoneDead; lastSavedVol = body.volume; lastSavedMuted = body.muted; lastSavedSettings = settingsJson; lastSavedWriteAt = Date.now();
      lastSavedJson = json; lastSavedAt = at2; localWarned = false; pendingAlerts145.saveWarn = false /* actSuspend146 حفظ نجح بعد فشل مخفي: تحذير قديم لا يطلع كاذبًا عند الرجوع */; } catch { warnLocalSave(); } }; // طابع أحدث من أي تبويب: الفعل الصريح يكسب في حقله بس

  const legacy = (boolVal(hideLegacy) ?? true) ? ['phoneBtn', 'phone', 'objective'] /* الهدف القديم والحبة فوق بعض */.map(id => doc?.getElementById?.(id)).filter(Boolean) : [];
  const legacyDisplay = legacy.map(el => { try { return el.style?.cssText ?? ''; } catch { return ''; } });
  for (const el of legacy) try { if (!el.style) continue; if (el.id === 'objective') { el.style.position = 'absolute'; el.style.width = '1px'; el.style.height = '1px'; el.style.overflow = 'hidden'; el.style.clipPath = 'inset(50%)'; el.style.whiteSpace = 'nowrap'; el.style.margin = '-1px'; el.style.padding = '0'; el.style.border = '0'; el.style.pointerEvents = 'none'; } else el.style.display = 'none'; } catch {} /* r256 الهدف القديم role=status كان display:none فيخرج من شجرة الوصول ولا تُعلن تحديثاته: مخفي بصريًا بس */ // عنصر قديم رامٍ لا يمنع تركيب الشريحة
  let deathPending = false, pendingAlerts145 = { offerKey: null, expired: false, death: false, msg: null, saveWarn: false, revive146: false, jobSfx146: null, toast146: null }, pendingLedger = [], /* alertSuspend145 إعلانات مرة واحدة أثناء التعليق/البوز تتخزن وتطلع عند الرجوع */ lastBattery = phone.battery, lastNeed = game.familyNeed, lastPaid = game.familyPaid, lastMoney = game.money; let hostStale = false; const pushLedger = (label, delta, cash) => { if (delta) { phone.ledger = [...phone.ledger, { label, delta, ...(cash === false ? { cash: false } : {}) }].slice(-8); /* r149 قيد دين مميز لا حركة محفظة */ if (!hostStale) saveLocal(true, true, ['ledger']); } }; // r68 قيد فوري لا خنق يطمسه تبويب آخر، وتبويب stale لا يكتب دفترًا // r67 قيد دفتر لا يضيع عند تبنّي تبويب أحدث // آخر قيم كتبناها: تغيير المضيف يُعتمد، وNaN لحظي لا يخلق حاجة 180
  const resync = () => { try { resyncInner(); } catch {} }; // r67 game مجمّد/getter رامٍ بعد التركيب لا يرمي للمضيف ولا يجمّد العروض
  const resyncInner = () => {
    const wasDead = batteryDead(phone), wasOpenR = phone.open;
    game.familyNeed = Math.min(1e9, Math.ceil(Math.max(0, num(game.familyNeed, lastNeed)))); lastNeed = game.familyNeed;
    game.familyPaid = Math.floor(Math.max(0, num(game.familyPaid, lastPaid))); lastPaid = game.familyPaid; /* r326 خفض الحاجة مؤقتا كان يقص المدفوع فيدفع اللاعب80 مرتين عند رجوعها */ // NaN لحظي لا يحيي طلبات مدفوعة
    if (Number.isFinite(game.money) || (typeof game.money === 'string' && game.money.trim() !== '' && Number.isFinite(+game.money)))
      game.money = Math.min(1e9, Math.floor(Math.max(0, num(game.money, 0))));
    else game.money = phone.wallet; // NaN لحظي من المضيف لا يصفّر الفلوس نهائيًا
    if (pendingLedger.length) pendingLedger = pendingLedger.filter(x => Date.now() - x.at <= 10000); // وسم قديم لا يلوّن حركة بعدين
    if (game.money !== lastMoney) { const deltaM = game.money - lastMoney;
      let pendSum = 0; for (const x of pendingLedger) pendSum += x.delta;
      if (pendingLedger.length && pendSum === deltaM) for (const x of pendingLedger) pushLedger(x.label, x.delta);
      else { for (const x of pendingLedger) pushLedger(x.label, x.delta); const rest = deltaM - pendSum; if (rest) pushLedger(rest > 0 ? 'دخل' : 'مصروف', rest); } // وسم دين لا يسمّم قيد الأجرة التالي: القيود أحداث لا مطابقة صافي
      pendingLedger = []; lastMoney = game.money; } // دفتر محفظة من فرق المضيف، لا شغل عند مختار
    phone.wallet = game.money;
    phone.familyNeed = Math.max(0, game.familyNeed - game.familyPaid);
    phone.familySentToday = game.familyPaid;
    const extBatt = resetting ? NaN : (saved01(game.battery) ?? NaN); /* r326 ضبط بطارية Infinity أثناء اللعب كان يتجاهل ويكتب فوقه القديم */ // أثناء reset بطارية opts حاكمة: callback يصفّر game.battery ثم يعرض شغلانة لا يقتلها
    if (Number.isFinite(extBatt) && Math.abs(extBatt - lastBattery) > 1e-9) { game.battery = extBatt;
      phone.battery = Math.min(1, Math.max(0, game.battery));
      if (phone.battery > 0.05) phone.dead = false;
      else if (game.phoneDead || phone.battery <= 0) { phone.dead = true; phone.open = false; } // صفر خارجي لاتش
    }
    if (!resetting && game.phoneDead === true && !phone.dead && phone.battery <= 0.05) { phone.dead = true; phone.open = false; } // موت خارجي بلا تغيير رقم بطارية يُحترم
    game.battery = phone.battery; game.phoneDead = batteryDead(phone); lastBattery = phone.battery;
    if (!wasDead && batteryDead(phone)) deathPending = true; // أي مسار يقتل البطارية يبلّغ مرة واحدة مركزيًا
    if (wasOpenR && !phone.open && batteryDead(phone)) deathPending = true;
  };
  const announceDeath = () => { if (!deathPending) return; saveLocal(true, true, []); if (!batteryDead(phone)) { deathPending = false; return; } deathPending = false; // r70 شحن تبويب آخر في المخزن قبل إعلان الموت لا يقتل العرض
    const lost = null, lostNext = null; phone.dead = true; phone.open = false; /* r219 موت البطارية كان يقتل العرض الحالي والمنتظر عكس تجميد phone-state والاستعادة بعد reload: العرض يتجمد لحد الشحن والبانر مخفي وهو ميت */ // إعلان الموت يقفل فعلًا قبل callbacks، لا إعلان تاني في resync الجاي
    safe(() => onToggle?.(false));
    if (audible()) safe(() => toast?.('الموبايل فصل شحن 🔋 اشحنه في العربية')); else pendingAlerts145.death = true; /* alertSuspend145 موت أثناء التعليق: توست الفصل يستنى الرجوع ولو اتشحن قبلها يتلغي */
    /* r219 لا إبلاغ انتهاء لعرض مجمد */
    /* r219 منتظر لم يظهر قط لا يبلغ منتهيًا */
    saveLocal(); safe(persist); };
  let lastGearSoundAt = 0, lastGearDir = 0; let acc = 0, resetting = false, wasOpen = false, lowWarned = false, lastSyncAt = null, paused = false;
  let passNameRaw, passName = 'راكب', passDestRaw, passDest = 'مشوار';
  let lastAmbience = 0, lastGear = null, lastCabin = 0, urgentWarnedKey = null, lastEngineOn = false, starterPending = false, starterUntil = 0, starterRetryAt = 0, resetGen = 0; // r66 مارش معلّق له انتهاء: فك كتم بعد دقيقة قيادة لا يكرنك // أول تشغيل مارش، والركوب على داير بلا مارش (engineOn إشعال لا وضع)
  const gearOpts = { gear: null }; // خيارات موتور خدش: setEngine يقرأها لحظيًا
  const buzz = pattern => { if (playerSettings.vibration) { try { globalThis.navigator?.vibrate?.(pattern); } catch {} } }; // بوز يطفي الأجواء ويرجعها، ونقلة غيار تصوّت مرة واحدة
  let suspended = (() => { try { return !!doc.hidden; } catch { return false; } })(), gestured = false, hiddenAccum = 0, suspendedSince = suspended ? Date.now() : null, /* lensFix148 تركيب في تبويب خلفي معلّق من أول فريم: لا صوت خلفية ولا لاتش محروق */ lastStaminaPct = null, lastNavObj = null, lastNavRaw = null; // إخفاء/بلور/مكالمة: إسكات فوري وبوابة على syncAudio/sfx
  const gesture = e => { if (e?.isTrusted === false) return; /* r324 حدث اصطناعي كان يفك تعليق wire ويوقظ الصوت بعد blur */ if (destroyed) return; gestured = true; const wasS = suspended; if (!doc.hidden) suspended = false; /* lensFix148 إيماءة والتبويب مخفي لا تفك التعليق */
    if (snd.unlocked !== true) safe(() => snd.unlock?.());
    if (wasS && !paused && !doc.hidden && !hostStale) { safe(() => snd.setRadioPaused?.(false)); /* r352 إيماءة كانت تحيي صوت stale */ safe(() => snd.setCabin?.(lastCabin)); /* commentSwallow142 r72 إيماءة قبل focus لا تقتل الراديو للأبد، والتعليق السطري كان يبلع استعادة الأجواء فإيماءة تفك التعليق قبل focus تسيب الشارع ساكتًا لو المضيف change-only */ if (lastAmbience > 0.01) safe(() => snd.setAmbience?.(lastAmbience));
      safe(() => { if (hud?.hornHeld?.() > 0) snd.setHorn?.(true); }); } if (!doc.hidden) flushPendingAlerts145(); }; // r60: إيماءة سبقت focus لا تبلع استعادة الأجواء/الكابينة/الكلاكس الممسوك // المستمع يفضل: سياق اتقطع يرجع بأول إيماءة
  const onSuspend = e => { if (e?.isTrusted === false) return; /* r342 blur مصنّع كان يقتل الصوت ويبطئ نزيف البطارية */ if (destroyed || suspended) return; suspended = true; suspendedSince = Date.now();
    try { snd.stopEngine?.(); snd.setHorn?.(false); snd.stopAmbience?.(); snd.stopTransients?.(); snd.setRadioPaused?.(true); } catch {}
    if (!hostStale) resync(); saveLocal(true, true, []); }; // r79 قيد دفتر معلق لا يضيع عند إخفاء/قفل قبل أول sync، وحفظ يثبت قبل ما التبويب يموت
  const onResume = e => { if (e?.isTrusted === false) return; /* r324 استئناف اصطناعي لا يوقظ صوت نافذة غير مركزة */ if (destroyed || doc.hidden) return; const was = suspended; suspended = false;
    if (suspendedSince !== null) { if (!paused) hiddenAccum += Math.max(0, (Date.now() - suspendedSince) / 1000); suspendedSince = null; } /* lensFix148 إخفاء أثناء البوز لا يحوّل لعبًا مرئيًا لمعدل بطارية المقفول */ // مدة الإخفاء تخصم بمعدل الشاشة المقفولة لا المفتوحة
    if ((was || gestured) && snd.unlocked !== true) safe(() => snd.unlock?.());
    if (was && !paused && !hostStale) { safe(() => snd.setRadioPaused?.(false)); safe(() => snd.setCabin?.(lastCabin)); } /* r352 focus كان يحيي صوت stale */ // راديو يرجع مع الاستئناف، وكابينة اتسجلت أثناء التعليق تتطبق عند الرجوع ولو المضيف change-only
    if (was && !paused && !hostStale && lastAmbience > 0.01) safe(() => snd.setAmbience?.(lastAmbience)); safe(() => { if (was && !paused && !hostStale && hud?.hornHeld?.() > 0) snd.setHorn?.(true); }); /* r352 */ flushPendingAlerts145(); }; // كلاكس HUD ممسوك يرجع بعد blur والصوبع ضاغط // أجواء التعليق ترجع عند الرجوع ولو المضيف change-only
  const onVisibility = e => { if (doc.hidden) onSuspend(e); else onResume(e); };
  const view = doc.defaultView ?? null;
  const lifecycle = [[doc, 'pointerdown', gesture], [doc, 'keydown', gesture], [doc, 'touchstart', gesture],
    [doc, 'visibilitychange', onVisibility], [doc, 'freeze', onSuspend], [doc, 'resume', onResume],
    ...(view ? [[view, 'pagehide', onSuspend], [view, 'pageshow', onResume], [view, 'blur', onSuspend], [view, 'focus', onResume]] : [])];
  for (const [t, k, f] of lifecycle) try { t.addEventListener?.(k, f); } catch {}
  const unlisten = () => { for (const [t, k, f] of lifecycle) try { t.removeEventListener?.(k, f); } catch {} };
  const audible = () => !paused && !suspended && !hostStale; /* r343 تبويب stale كان يرن ويصحّي الصوت */ // بوابة صوت واحدة: بلور/إخفاء لا يسرّب إشعار موبايل
  const flushPendingAlerts145 = () => { if (!audible() || destroyed) return; const p = pendingAlerts145;
    if (p.offerKey) { const k = phone.offer ? phone.offer.kind + ':' + phone.offer.id : null; const want = p.offerKey; p.offerKey = null; if (k === want && !batteryDead(phone)) { safe(() => snd.notify?.('offer')); buzz([80, 40, 80]); } } /* alertSuspend145 عرض وصل/اترقى أثناء التعليق يرن عند الرجوع لو لسه هو الصالح، ولو خلص/اتحسم يتلغي */
    if (p.expired) { p.expired = false; safe(() => snd.sfx?.('expire')); safe(() => toast?.('العرض راح عليك ⏰')); }
    if (p.death) { p.death = false; if (batteryDead(phone)) safe(() => toast?.('الموبايل فصل شحن 🔋 اشحنه في العربية')); }
    if (p.msg) { const m = p.msg; p.msg = null; if (!batteryDead(phone) && !(phone.open && phone.app === m.channel)) { safe(() => snd.notify?.(m.channel === 'family' ? 'family' : 'message')); safe(() => toast?.(m.text)); } }
    if (p.revive146) { p.revive146 = false; if (!batteryDead(phone)) safe(() => snd.sfx?.('success')); } /* actSuspend146 إحياء بالشحن أثناء التعليق صوته يستنى الرجوع ولو مات تاني يتلغي */
    if (p.jobSfx146) { const j = p.jobSfx146; p.jobSfx146 = null; safe(() => snd.sfx?.(j)); } /* actSuspend146 ركوب/قبض أثناء التعليق يصوّت عند الرجوع، والأحدث يطمس الأقدم */
    if (p.toast146) { const t = p.toast146; p.toast146 = null; if (!t.ifNoJob || !phone.activeJob) safe(() => toast?.(t.text)); } /* actSuspend146 توست إلغاء/رفض إلغاء لا يتحرق مش متشاف، ولو طلب جديد اشتغل قبل الرجوع يتلغي */
    if (p.saveWarn) { p.saveWarn = false; safe(() => toast?.('حفظ الموبايل ما تمش ⚠️ مساحة المتصفح مليانة — البطارية والإعدادات ممكن ترجع بعد إعادة التحميل')); } };
  const offerAlert145 = key => { if (!key) return; if (audible() && !batteryDead(phone)) { safe(() => snd.notify?.('offer')); buzz([80, 40, 80]); } else pendingAlerts145.offerKey = key; }; offerAlert324 = offerAlert145; flushAdopt324();
  const announceTick = tick => { if (tick.expired || tick.expiredQueued || tick.expiredPromoted || tick.promoted) saveLocal(true, true, ['offer', 'nextOffer', 'activeJob']); /* r256 انتقال عرض حاسم يتحفظ قبل إبلاغ المضيف لا بعد خنق 5ث */ if (tick.promoted && phone.offer) { hud?.guardPromoted?.(phone.offer.kind + ':' + phone.offer.id); offerAlert145(phone.offer.kind + ':' + phone.offer.id); } // ترقية بانتهاء طبيعي محمية من دوسة كانت رايحة للسابق
    if (tick.expiredQueued) safe(() => onOffer?.({ ok: true, expired: true, accepted: false, queued: true, offer: tick.expiredQueued }));
    if (tick.expired) { if (audible()) { safe(() => snd.sfx?.('expire')); safe(() => toast?.('العرض راح عليك ⏰')); } else pendingAlerts145.expired = true; /* alertSuspend145 انتهاء أثناء التعليق لا يضيع توسته */ safe(() => onOffer?.({ ok: true, expired: true, accepted: false, offer: tick.expired })); }
    if (tick.expiredPromoted) safe(() => onOffer?.({ ok: true, expired: true, accepted: false, offer: tick.expiredPromoted })); };
  let hud; try { hud = createTouhaHud({ // أزرار HUD اللمسية تُخفى تلقائيًا لو تحكم القيادة مركّب: لا ازدواج كلاكس
    doc, phone, audio: snd, onAction, onOffer: r => { saveLocal(true, true, ['offer', 'nextOffer', 'activeJob']); safe(() => onOffer?.(r)); }, /* r256 قرار قبول/رفض من HUD يتحفظ قبل callback المضيف: قتل التبويب خلال 5ث كان يبعث العرض المرفوض */ onToast: toast, phoneKey, canOpenPhone, touchButtons: touchButtons ?? !doc?.getElementById?.('touha-drive'), onBeforeSendFamily: () => { saveLocal(true, true, []); resync(); announceDeath(); }, onBeforeRespond: () => { saveLocal(true, true, []); resync(); announceDeath(); if (acc > 0) { const t = tickOffer(phone, acc); acc = 0; announceTick(t); } }, hostSlot: hostSlotFn, // قبول بعد مهلة حقيقية والsync مخنوق: الزمن المتراكم يُحسم قبل القبول
    onCancelJob: () => api.cancelJob(), // زر شريط الطلب يوصل لنفس إلغاء المضيف
    onToggle(open) { wasOpen = open; safe(() => onToggle?.(open)); },
    onMuted() { if (hostStale) { saveLocal(true, true, []); safe(() => toast?.('تبويب قديم — حدّث الصفحة ⚠️')); return; } game.muted = !!snd.muted; saveLocal(true, true, ['muted']); announceDeath(); safe(persist); }, // تبنّي بطارية ميتة من تبويب آخر يُعلن فورًا
    onVolume(v) { if (hostStale) { saveLocal(true, true, []); safe(() => toast?.('تبويب قديم — حدّث الصفحة ⚠️')); return; } game.volume = v; saveLocal(true, true, ['volume']); announceDeath(); safe(persist); },
    settings: playerSettings,
    onSettings(partial) { if (hostStale) { saveLocal(true, true, []); try { hud?.setSettings?.(playerSettings); } catch {} safe(() => toast?.('تبويب قديم — حدّث الصفحة ⚠️')); return; } const beforeS2 = { ...playerSettings }; playerSettings = cleanSettings({ ...playerSettings, ...partial }, playerSettings); const cleanPartial = {}; for (const k of Object.keys(partial ?? {})) if (k in playerSettings && (beforeS2[k] !== playerSettings[k] || k === 'gearbox')) cleanPartial[k] = playerSettings[k]; /* اختيار فتيس صريح يوصل المضيف حتى لو الشريحة شايفاه مختارًا أصلًا: اختلاف مضيف/شريحة كان يبلع التبديل لأوتوماتيك فيفضل مانويل مبطّل (لعب حي r154/r155) */ saveLocal(true, true, [{ settings: Object.keys(cleanPartial) }]); announceDeath(); safe(() => snd.setMaxVoices?.({ low: 8, medium: 12, high: 20 }[playerSettings.quality] ?? 12)); safe(() => onSettings?.(cleanPartial, { ...playerSettings })); }, // جودة = سقف أصوات فعلي // partial معقّم زي all: المضيف لا يطبق قيمة مختلفة عن الشريحة
    onSendFamily(r) {
      if (hostStale) { saveLocal(true, true, []); announceDeath(); safe(() => toast?.('تبويب قديم — حدّث الصفحة ⚠️')); return; } // r73 stale كان يخصم طلبات البيت فعليًا
      if (!r.ok) { safe(() => toast?.(r.message ?? 'مش مكفي دلوقتي')); return; }
      const sent = Math.min(Math.max(0, num(r.sent, 0)), Math.max(0, game.familyNeed - game.familyPaid), game.money);
      if (sent <= 0) return;
      game.money -= sent;
      try { game.familyPaid += sent; } catch { try { game.money += sent; } catch {} safe(() => toast?.('الإرسال ما تمش ⚠️ حاول تاني')); return; } // r82 setter رامٍ: لا خصم بلا دفع ودفتر كاذب
      lastMoney = game.money; // دلتا لا كتابة مطلقة
      phone.wallet = game.money; phone.familySentToday = game.familyPaid;
      phone.familyNeed = Math.max(0, game.familyNeed - game.familyPaid);
      let savedOk = true; try { savedOk = persist?.() !== false; } catch { savedOk = false; } /* r342 حفظ المضيف قبل قيد الدفتر: فشل الثاني كان يدفع اللاعب تاني والدفتر يتضاعف */
      if (savedOk) pushLedger('طلبات البيت', -sent); else { try { game.money += sent; game.familyPaid -= sent; } catch {} phone.wallet = game.money; phone.familySentToday = game.familyPaid; phone.familyNeed = Math.max(0, game.familyNeed - game.familyPaid); lastMoney = game.money; }
      safe(refreshHUD); // r65: فشل حفظ لا يُعلن نجاحًا فيتضاعف الخصم بعد reload
      safe(() => toast?.(savedOk ? 'بعت طلبات البيت 🏠 البيت بيدعيلك' : 'اتبعتت بس الحفظ ما تمش ⚠️ ممكن تتخصم تاني بعد إعادة التحميل'));
    },
  }); hud324 = hud; flushAdopt324(); } catch { unlisten(); for (const id324 of ['touha-phone','touha-phone-btn','touha-offer','touha-touch','touha-nav','touha-jobstrip','touha-stamina','touha-phone-style']) { try { doc.getElementById?.(id324)?.remove?.(); } catch {} } /* r324 رمي أثناء بناء HUD كان يسرّب عناصر حية ويحبس إعادة التركيب */ legacy.forEach((el, i) => { if (el.style) el.style.cssText = legacyDisplay[i]; }); if (ownAudio) { try { snd.close?.(); } catch {} } rollbackAttach(); return deadApi('hud_failed'); } // فشل بناء HUD لا يرمي ولا يسيب القديم مخفيًا ولا game/صوتًا معدّلين
  if (!hud.ok) { unlisten(); legacy.forEach((el, i) => { if (el.style) el.style.cssText = legacyDisplay[i]; }); if (ownAudio) { try { snd.close?.(); } catch {} } rollbackAttach(); return deadApi(hud.reason ?? 'hud_failed'); }

  const api = {
    ok: true, phone, audio: snd, hud,
    // مزامنة رخيصة: المضيف ينادي كل فريم، والتنفيذ الفعلي ≤6 مرات/ثانية.
    setPaused(v) { if (destroyed) return false; const bv = boolVal(v); if (bv === undefined) return paused; const nextPaused = bv; if (nextPaused === paused) return paused; paused = nextPaused; lastSyncAt = null; acc = 0; hud?.setPaused?.(paused); if (paused) { try { snd.stopEngine?.(); snd.setHorn?.(false); snd.stopAmbience?.(); snd.stopTransients?.(); snd.setRadioPaused?.(true); } catch {} } else if (!suspended && !hostStale) { let gm2; /* r352 فك بوز أثناء stale كان يحيي الراديو/الأجواء */ try { gm2 = game.muted; } catch {} const em = gm2 === true || gm2 === 'true' ? true : gm2 === false || gm2 === 'false' ? false : null; if (em !== null && em !== !!snd.muted) { try { snd.setMuted?.(em); } catch {} } let gv2; try { gv2 = game.volume; } catch {} const ev = num(gv2, NaN); if (Number.isFinite(ev) && Math.abs(ev - (snd.volume ?? ev)) > 1e-9) { try { snd.setVolume?.(ev); } catch {} } try { snd.setCabin?.(lastCabin); } catch {} if (lastAmbience > 0.01) { try { snd.setAmbience?.(lastAmbience); } catch {} } try { snd.setRadioPaused?.(false); } catch {} } flushPendingAlerts145(); return paused; }, // فك بوز برمجي والتبويب مخفي لا يصحّي الشارع، وكابينة البوز تتطبق عند الفك, // بوز: لا أجواء ولا صوت مجدول ورا القائمة، وفكه يرجع مستوى الشارع // frame({paused}) كل فريم: إعادة التطبيق كانت تصفّر المتراكم فتتجمد العروض والبطارية للأبد؛ بانر/شريط مخفيان في البوز
    sync(dt) {
      if (destroyed || paused) return false;
      if (hostStale) { const now264 = Date.now(); if (now264 - (api._staleAt264 || 0) < 500) return false; api._staleAt264 = now264; saveLocal(true, true, []); return hud.update(); } /* r264 فرع stale كان يبني JSON ويقرأ localStorage ويحدّث HUD كل فريم؛ مرتين/ثانية تكفي لتبويب قديم */ // r76 تبويب قديم لا يقتل عروض الحي ولا يصرف بطارية ولا يبلّغ مضيفًا
      if (dt === undefined) { const now = (globalThis.performance?.now?.() ?? Date.now()) / 1000; dt = lastSyncAt === null ? 0 : Math.max(0, now - lastSyncAt); lastSyncAt = now; } // بلا وسيط: زمن حقيقي داخلي، فقصّ dt المضيف (.05) لا يطوّل مهلة العروض
      else { lastSyncAt = (globalThis.performance?.now?.() ?? Date.now()) / 1000; dt = (dt === Infinity || (typeof dt === 'string' && +dt === Infinity)) ? Infinity : num(dt, NaN); /* r326 sync('1e999') كانت تجمد العروض عكس الرقمية */ } // خلط sync(dt) وsync() لا يضاعف الزمن، وdt نصي رقمي يمشي العروض لا يجمّدها
      acc += dt === Infinity ? 3600 : Math.min(Math.max(Number.isFinite(dt) ? dt : 0, 0), 3600); // Infinity سقف لا تجميد عروض // زمن حقيقي: عرض خلفية التبويب ينتهي بمهلته فعلًا
      if (acc < 1 / 6) return false;
      const elapsed = acc; acc = 0; const gen0 = resetGen;
      resync(); announceDeath(); if (destroyed || gen0 !== resetGen) return false; // r66 reset من callback الموت: زمن اللعبة القديمة لا يقتل عرض الجديدة
      const openPre = phone.open, deadPre = batteryDead(phone); // لقطة بعد الإعلان: التحول لا يُحسب مرتين // موت خارجي قبل الخطوة: إعلان واحد فوري، لا انتهاء طبيعي كاذب
      let gm; try { gm = game.muted; } catch {} const extMuted = gm === true || gm === 'true' ? true : gm === false || gm === 'false' ? false : null;
      if (extMuted !== null && extMuted !== !!snd.muted) { try { snd.setMuted?.(extMuted); } catch {} } // كتم خارجي يُعتمد ولو نصي
      let gv; try { gv = game.volume; } catch {} const extVol = num(gv, NaN);
      if (Number.isFinite(extVol) && Math.abs(extVol - (snd.volume ?? extVol)) > 1e-9) { try { snd.setVolume?.(extVol); } catch {} }
      let gPass, gPhase, gFare; try { gPass = game.passenger; } catch {} try { gPhase = game.phase; } catch {} try { gFare = game.fare; } catch {}
      if (gPass && typeof gPass === 'object') {
        let gName, gDest; try { gName = gPass.name; } catch {} try { gDest = gPass.dest; } catch {} // r69 getter رامٍ لا يجمّد المزامنة والعروض
        if (gName !== passNameRaw) { passNameRaw = gName;
          passName = typeof passNameRaw === 'string' ? [...passNameRaw.slice(0,80)].slice(0,40).join('') : 'راكب'; } // قص الاسم/الوجهة مكاش بالنص الخام: لا spread كل مزامنة
        if (gDest !== passDestRaw) { passDestRaw = gDest;
          passDest = typeof passDestRaw === 'string' ? [...passDestRaw.slice(0,80)].slice(0,40).join('') : 'مشوار'; }
        const name = passName, dest = passDest;
        let gKind, gQuote; try { gKind = gPass.kind; } catch {} try { gQuote = gPass.fareQuote; } catch {}
        phone.job.text = gKind === 'delivery' ? (gPhase === 'dropoff' ? `الطلب معاك رايح ${dest}` : `استلم الطلب: ${name} ← ${dest}`) /* r234 بطاقة الشغلانة كانت تكتب «راكب» في الدليفري */
          : gPhase === 'dropoff' ? `معاك ${name} رايح ${dest}` : `راكب: ${name} رايح ${dest}`;
        phone.job.fare = Math.max(0, Math.round(num(gPhase === 'dropoff' ? gFare : (gQuote ?? gFare), 0))); /* r269 أجرة التاكسي صفر طول الاستلام زي الدليفري: التقريبية لحد ما العداد يشتغل */
      } else { phone.job.text = 'مفيش شغلانة دلوقتي'; phone.job.fare = 0; }
      // ترتيب زمني: العروض تعيش لحد لحظة موت البطارية بالضبط، فخطوة كبيرة
      // تساوي تقسيمها — عرض ينتهي قبل الموت ينتهي طبيعي، والباقي يموت معاها.
      const openRate = phone.open ? BATTERY_DRAIN_OPEN : BATTERY_DRAIN_CLOSED;
      hiddenAccum = Math.min(hiddenAccum, elapsed); /* r219 زمن إخفاء حقيقي كان يتسرب لخصم مستقبلي بمعدل مقفول وdt محاكاة: نحو 36% بطارية مجانية بعد إخفاء ساعة */ const hiddenAvail = hiddenAccum + (suspendedSince !== null ? Math.max(0, (Date.now() - suspendedSince) / 1000) : 0);
      let hiddenLeft = Math.min(elapsed, hiddenAvail);
      let consumedHidden280 = 0; const consumeHidden = sec => { consumedHidden280 += sec; if (sec <= hiddenAccum) hiddenAccum -= sec;
        else { const rest = hiddenAvail - consumedHidden280; hiddenAccum = 0; suspendedSince = suspendedSince !== null ? Date.now() - Math.max(0, rest) * 1000 : null; } }; /* r280 زمن مخفي كان يتحسب مرتين عند انقسام خطوة الموت فيخصم 50ث شبحية بمعدل أرخص 6 مرات */
      const drainFor = sec => { const h = Math.min(sec, hiddenLeft); if (batteryDead(phone)) { if (h > 0) { consumeHidden(h); hiddenLeft -= h; } return; } /* battLatch118 موبايل ميت عند لاتش 5% ما يكملش تفريغ لصفر: رفاعي seq616 شاف 24%→0 في دقائق ثم شحنة +18% نزلت 15% حسب مدة الموت؛ دلوقتي يقف عند 5% والشحنة تنزل 23% دايمًا، والزمن المخفي يستهلك عشان ما يخصمش بعد الإحياء */ if (h > 0) { drainBattery(phone, h, false); consumeHidden(h); hiddenLeft -= h; }
        if (sec > h && !batteryDead(phone)) drainBattery(phone, sec - h, !!phone.open); }; // الجزء المخفي بمعدل مقفول ولو اللوحة كانت مفتوحة قبل الإخفاء
      const chargeAboveLatch = phone.battery - 0.05;
      const deathIn = batteryDead(phone) || chargeAboveLatch <= 0 ? Infinity
        : chargeAboveLatch <= hiddenLeft * BATTERY_DRAIN_CLOSED ? chargeAboveLatch / BATTERY_DRAIN_CLOSED
        : hiddenLeft + (chargeAboveLatch - hiddenLeft * BATTERY_DRAIN_CLOSED) / openRate;
      const first = Math.min(elapsed, deathIn);
      announceTick(tickOffer(phone, first)); if (destroyed || gen0 !== resetGen) return false; /* commentSwallow142 reset من onOffer: زمن اللعبة القديمة لا يخصم من الجديدة، وdestroy من onOffer: لا خصم بطارية بعد التدمير، والتعليق السطري كان يبلع إنذار آخر 5 ثوانٍ كله فلا صوت ولا اهتزاز والعرض بيخلص */ { const o = phone.offer; const k = o ? o.kind + ':' + o.id : null; if (o && o.expiresIn <= 5 && o.expiresIn > 0 && urgentWarnedKey !== k && audible() && !phone.dead) /* r229 إنذار آخر 5ث كان يتحرق والبطارية ميتة فلا يعود بعد الشحن */ { urgentWarnedKey = k; /* warnSuspend144 إنذار آخر 5 ثوانٍ كان يتحرق أثناء التعليق: الصوت محروس بـaudible بس اللاتش يتحرق والاهتزاز يرن والتبويب مخفي، فالرجوع جوه المهلة بلا إنذار؛ دلوقتي اللاتش والاهتزاز يستنيا الرجوع */ safe(() => snd.sfx?.('lowBattery')); buzz(60); } if (!o) urgentWarnedKey = null; } // إنذار أخير صوت+اهتزاز مرة، لا نبض بصري بس في دوشة الشارع
      const openBefore = openPre, deadBefore = deadPre; // تحول خارجي (بطارية صفر من المضيف) يُلقط كتحول
      drainFor(first); if (first === deathIn && elapsed >= deathIn) { phone.battery = 0.05; phone.dead = true; phone.open = false; } // battLatch118 فاصلة عائمة عند اللاتش من الناحيتين: الموت يثبت عند 5% بالضبط لا 4.9999999% ولا فوقها
      if (elapsed > first) { drainFor(elapsed - first); announceTick(tickOffer(phone, elapsed - first)); if (destroyed || gen0 !== resetGen) return false; } /* r231 عمر العرض المنتظر كان يتجمد بعد موت البطارية في خطوة كبيرة فيترقى بعد سقف الانتظار */ // خطوة كبيرة تساوي تقسيمها، والعروض تنتهي بزمنها الحقيقي
      if (phone.battery <= 0.2 && phone.battery > 0.05 && !batteryDead(phone) && !lowWarned && audible()) { lowWarned = true; /* warnSuspend144 تحذير البطارية المنخفضة كان يتحرق أثناء التعليق: توست لا يُرى ولاتش يموت فالرجوع تحت 20% بلا تحذير لحد الشحن فوق 21%؛ دلوقتي يستنى الرجوع، والموت أثناء التعليق يغطيه زر اشحن وتوست الموت */ safe(() => snd.sfx?.('lowBattery')); safe(() => toast?.('بطارية الموبايل قربت تخلص 🔋 اشحنه في العربية')); } // تحذير قبل الموت لا بعده
      if (phone.battery > 0.21) lowWarned = false; // شحنة قصيرة فوق حد التحذير تعيد تسليحه // بطارية الخلفية لا تموت من غياب طويل واحد
      try { game.battery = phone.battery; game.phoneDead = batteryDead(phone); } catch {} lastBattery = phone.battery; // r68 game مجمّد لا يرمي في sync
      if (!deadBefore && batteryDead(phone)) deathPending = true;
      if (openBefore && !phone.open && batteryDead(phone)) deathPending = true;
      announceDeath(); saveLocal(); announceDeath();
      wasOpen = phone.open; flushPendingAlerts145();
      return hud.update();
    },
    charge(seconds) { // شحن في العربية: فوق ٥٪ الموبايل يرجع يفتح
      if (destroyed) return 0;
      if (hostStale) { saveLocal(true, true, []); return phone.battery; } // r69 stale يتبنّى شحن الحي لا يشحن فوقه
      const genC = resetGen; { let cur75 = null; try { cur75 = JSON.parse(store?.getItem?.('touha-phone-v1') ?? 'null'); } catch {} if (!batteryDead(phone) && cur75 && stamp(cur75.at) > lastSavedAt && saved01(cur75.battery) !== null && saved01(cur75.battery) <= 0.05) { saveLocal(true, true, []); announceDeath(); return phone.battery; } } resync(); announceDeath(); if (destroyed || genC !== resetGen) return phone.battery; // r75 شحن تبويب قديم لا يبعث موبايل قتله الحي، وشحن صريح فوق حفظ حي أحدث يكسب زي r36 // r68 reset داخل إعلان الموت: شحن قديم لا يسرّب للجديدة: لا شحن يبعث موبايل بعد التدمير ولا كتابة حفظ
      const sec324 = typeof seconds === 'string' ? seconds.trim() : seconds; if (!((sec324 === Infinity || sec324 === 'Infinity' || (typeof sec324 === 'string' && sec324 !== '' && +sec324 === Infinity)) || (Number.isFinite(num(sec324, NaN)) && num(sec324, NaN) > 0))) return phone.battery; /* r324 charge('1e999') و' Infinity ' كانا لا يشحنان إطلاقًا */ // شحن صفر/NaN لا يحفظ بلا شحن
      const wasDeadC = batteryDead(phone); const offerBeforeCharge = phone.offer; const queuedBeforeCharge252 = phone.nextOffer; const activeBeforeCharge349 = phone.activeJob; const expiredBeforeCharge151 = offerBeforeCharge && !(Number(offerBeforeCharge.expiresIn) > 0) ? offerBeforeCharge : null; const b = chargeBattery(phone, sec324); if (expiredBeforeCharge151 && phone.offer !== expiredBeforeCharge151) safe(() => onOffer?.({ ok: true, expired: true, accepted: false, offer: expiredBeforeCharge151 })); if (queuedBeforeCharge252 && phone.nextOffer !== queuedBeforeCharge252 && phone.offer !== queuedBeforeCharge252) safe(() => onOffer?.({ ok: true, expired: true, accepted: false, queued: true, offer: queuedBeforeCharge252 })); /* r252 شحن كان يبتلع منتظرًا منتهيًا بصمت فيعلق مرشح المضيف 35ث */ /* lensFix151 شحن كان يبتلع عرضًا منتهيًا بصمت فيعلق مرشح المضيف */ if (wasDeadC && !batteryDead(phone) && phone.battery <= 0.21) lowWarned = false; /* lensFix151 إحياء بشحنة صغيرة يعيد تسليح تحذير البطارية فلا موت تانٍ بلا إنذار */ if (wasDeadC && !batteryDead(phone)) { if (audible()) safe(() => snd.sfx?.('success')); else pendingAlerts145.revive146 = true; } /* actSuspend146 */ // إحياء بالشحن لا يعدي صامت
      if (phone.offer && wasDeadC && !batteryDead(phone) && !(Number(phone.offer.expiresIn) >= 3)) { try { phone.offer = { ...phone.offer, expiresIn: 3 }; } catch {} } /* r291 حارس إحياء 350ms كان يأكل مهلة متبقية أقصر منه فإحياء شكلي لا يمكن قبوله */ if (phone.offer && (phone.offer !== offerBeforeCharge || (wasDeadC && !batteryDead(phone)))) { hud?.guardPromoted?.(phone.offer.kind + ':' + phone.offer.id); offerAlert145(phone.offer.kind + ':' + phone.offer.id); } /* r219 إحياء عرض مجمد مستعاد بلا حارس 350ms ولا تنبيه */ // ترقية بالشحن تصوّت وتتحرس زي ترقية الانتهاء، لا بانر صامت
      try { game.battery = phone.battery; game.phoneDead = batteryDead(phone); } catch {} lastBattery = phone.battery;
      { const id349 = x => x ? String(x.kind).toLowerCase() + ':' + x.id : null; const changed349 = ['battery', 'phoneDead']; if (id349(phone.offer) !== id349(offerBeforeCharge)) changed349.push('offer'); if (id349(phone.nextOffer) !== id349(queuedBeforeCharge252)) changed349.push('nextOffer'); if (id349(phone.activeJob) !== id349(activeBeforeCharge349)) changed349.push('activeJob'); saveLocal(true, true, changed349); } announceDeath(); safe(persist); /* r349 شحن كان يبعث عرضًا/طلبًا قديمًا فوق حفظ تبويب أحدث لأنه يحفظ الثلاثة دائمًا */ /* r302 شحن يرقّي/يمسح عرضًا كان يحفظ البطارية بس فتبنٍّ متزامن يطمس الترقية من الحفظ */ hud.notifyChanged(); return phone.battery; // تبويب تاني قتلها أثناء الشحن: القيمة الحقيقية لا المحسوبة
    },
    chargeTo(target) { // شحن لنسبة صريحة عند البنزينة/البيت: charge(30) من صفر = ٦٪ بس، فالمثال القديم كان مضلّلًا
      if (destroyed) return 0;
      if (hostStale) { saveLocal(true, true, []); return phone.battery; } // r70 stale يتبنّى بس، لا إعلان موت/حفظ من قديم
      resync(); announceDeath(); if (destroyed) return 0; // بطارية المضيف الحالية أولًا: موت خارجي بلا sync كان يخلي chargeTo يحسب من قيمة قديمة فيرجع بلا شحن أو يهبط تحت اللاتش
      const t324 = typeof target === 'string' ? target.trim() : target; const t = t324 === Infinity || t324 === 'Infinity' || (typeof t324 === 'string' && t324 !== '' && +t324 === Infinity) ? 1 : clamp01(t324); /* r324 chargeTo('1e999') يشحن كاملًا زي charge */ if (!(t > phone.battery)) return phone.battery; // chargeTo(Infinity) شحن كامل زي charge(Infinity)
      return api.charge((t - phone.battery) / BATTERY_CHARGE); // مفكوك من الكائن لا يرمي
    },
    setJobStage(stage, opts = null) { let soundOpt; try { soundOpt = opts?.sound; } catch {} if (destroyed) return { ok: false, reason: 'destroyed' }; if (hostStale) { saveLocal(true, true, []); announceDeath(); return { ok: false, reason: 'stale' }; } { const jobId280 = phone.activeJob ? phone.activeJob.kind + ':' + phone.activeJob.id : null; saveLocal(true, true, []); if ((phone.activeJob ? phone.activeJob.kind + ':' + phone.activeJob.id : null) !== jobId280) return { ok: false, reason: 'stale' }; } /* r343 هوية kind:id لا id وحده */ /* r280 إنهاء طلب قديم كان يمسح طلبًا مقبولًا في تبويب آخر من الحفظ بلا تبنٍّ أولًا */ const prevStage = phone.activeJob?.stage ?? 'pickup'; const r = setJobStage(phone, stage); if (r.ok && (stage === 'done' || stage === 'cancelled')) { phone.nav = null; hud.resetConfirms?.(); } if (r.ok && stage === 'cancelled') pendingAlerts145.jobSfx146 = null; /* actSuspend146 إلغاء يطمس صوت ركوب معلّق */ if (r.ok && soundOpt !== false && boolVal(jobSounds) !== false && prevStage !== stage) { const js146 = stage === 'dropoff' ? 'passengerIn' : stage === 'done' ? 'fare' : null; if (js146) { if (audible()) safe(() => snd.sfx?.(js146)); else pendingAlerts145.jobSfx146 = js146; } } if (r.ok) { saveLocal(true, true, ['offer', 'nextOffer', 'activeJob']); if (r.promoted) { hud?.guardPromoted?.(r.promoted.kind + ':' + r.promoted.id); if (phone.offer === r.promoted) offerAlert145(r.promoted.kind + ':' + r.promoted.id); } if (r.expiredQueued) safe(() => onOffer?.({ ok: true, expired: true, accepted: false, queued: true, offer: r.expiredQueued })); hud.notifyChanged(); } return r; }, /* r256 مرحلة/إنهاء وترقية منتظر تتحفظ وتُعلن فورًا */ // ركوب/قبض يصوّتان من النداء القائم، مرة عند التحول بس // طلب خلص: الخريطة لا تفضل موجّهة لهدفه // pickup→dropoff→done/cancelled
    restoreJob(job) { if (destroyed) return { ok: false, reason: 'destroyed' }; if (hostStale) { saveLocal(true, true, []); announceDeath(); return { ok: false, reason: 'stale' }; } saveLocal(true, true, []); let r; try { r = restoreJob(phone, job); } catch { return { ok: false, reason: 'bad_job' }; } if (r.ok) { saveLocal(true, true, ['offer', 'nextOffer', 'activeJob']); /* r280 restoreJob كان لا يحفظ إطلاقًا فطلب مستعاد يضيع بقتل التبويب */ if (r.promoted) hud?.guardPromoted?.(r.promoted.kind + ':' + r.promoted.id); if (r.expiredQueued) safe(() => onOffer?.({ ok: true, expired: true, accepted: false, queued: true, offer: r.expiredQueued })); if (r.promoted && phone.offer === r.promoted) offerAlert145(r.promoted.kind + ':' + r.promoted.id); hud.notifyChanged(); } return r; }, /* lensFix148 ترقية restoreJob تصوّت وتتحرس وتبلّغ انتهاء المنتظر زي كل مسارات الترقية */
    reset(opts = {}) { // لعبة جديدة عند المضيف: لا بطارية ميتة/كتم موروث من جلسة سابقة على نفس المتصفح
      if (destroyed) return { ok: false, reason: 'destroyed' };
      if (hostStale) return { ok: false, reason: 'stale' }; // r69 ريسيت تبويب قديم لا يمسح حفظ الحي
      let moneySnap; try { moneySnap = game.money; } catch { return { ok: false, reason: 'bad_state' }; } // r70 getter فلوس رامٍ: رفض قبل أي تعديل لا reset نصفي
      const o = {}; // getters رامية تُقرأ بأمان قبل أي تعديل: reset نصفي بحالة متناقضة ممنوع
      if (opts && typeof opts === 'object') for (const k of ['battery', 'volume', 'muted']) { try { o[k] = opts[k]; } catch {} }
      resetGen++;
      try { store?.removeItem?.('touha-phone-v1'); } catch {} lastSavedJson = ''; lastSavedAt = Math.max(lastSavedAt, Date.now()); // طابع رتيب: تبويب قديم لا يحيي حفظ ما قبل الريسيت
      const wasOpenReset = phone.open, lostOffer = phone.offer, lostNext = phone.nextOffer, lostJob = phone.activeJob;
      acc = 0; lastSyncAt = null; hiddenAccum = 0; localWarned = false; /* lensFix148 تحذير كوتا معلّق لا يضيع للأبد لو reset والحفظ لسه فاشل */ pendingAlerts145 = { offerKey: null, expired: false, death: false, msg: null, saveWarn: false, revive146: false, jobSfx146: null, toast146: null }; if (suspendedSince !== null) suspendedSince = Date.now(); urgentWarnedKey = null; lastNavObj = null; lastStaminaPct = null; phone.battery = o.battery === undefined || !(typeof o.battery === 'number' || (typeof o.battery === 'string' && o.battery.trim() !== '')) || Number.isNaN(+o.battery) ? 0.82 : clamp01(o.battery); // بطارية فاسدة في لعبة جديدة لا تولد ميتة // إنذار عرض لعبة قديمة لا يبلع إنذار نفس id في الجديدة // زمن متراكم قبل الريسيت لا يخصم من عرض بعده
      phone.dead = phone.battery <= 0.05; phone.open = false; // سطر لوحده: تعليق كان بيبلع القفل واللاتش
      phone.offer = null; phone.nextOffer = null; phone.activeJob = null; phone.unread = { messages: 0, delivery: 0, family: 0 }; phone.inbox = {}; phone.history = { messages: [], delivery: [], family: [] }; phone.ledger = []; phone.nav = null; phone.job = { kind: 'taxi', text: 'مفيش شغلانة دلوقتي', fare: 0 }; phone.familySentToday = 0; phone.lastRolloverDay = null; phone.rolloverDays = []; lastMoney = moneySnap; /* لعبة جديدة لا تورث مفتاح يوم */ pendingLedger = [];
      try { snd.stopEngine?.(); snd.setHorn?.(false); snd.setAmbience?.(0); snd.stopTransients?.(); snd.setCabin?.(0); snd.setRadio?.('off'); snd.setRadioPaused?.(false); } catch {} lastAmbience = 0; lastGear = null; lastCabin = 0; lastEngineOn = false; starterPending = false; starterUntil = 0; // r76 تعليق كان يبلع تصفير الغيار/الكابينة/الموتور // موتور/كلاكس/أجواء/أصوات مجدولة اللعبة القديمة لا تعيش في الجديدة، ولا مارش موروث من engineOn قديم
      if (o.volume !== undefined) { try { snd.setVolume?.(o.volume); } catch {} try { game.volume = snd.volume; } catch {} } // r68 game مجمّد لا يبلع إعلانات reset // الحجم بعد الإيقاف: رفعه من صفر لا يبعث كلاكسًا ممسوكًا/أجواء لعبة قديمة لحظة ثم يقطعها
      try { snd.setMuted?.(boolVal(o.muted) ?? false); } catch {} try { game.muted = !!snd.muted; } catch {} // r65 reset({muted:1}) يكتم // لعبة جديدة بلا كتم موروث إلا لو المضيف طلبه صراحة؛ reset('false') لا يكتم
      try { game.battery = phone.battery; game.phoneDead = batteryDead(phone); } catch {} lastBattery = phone.battery; lowWarned = false; deathPending = false;
      paused = false; acc = 0; lastSyncAt = null; hud?.resetHorn?.(); hud?.setPaused?.(false); /* lensFix148 مؤقت إعادة كلاكس اللعبة القديمة لا يصحّيه في الجديدة */ // reset لعبة جديدة لا يورث بوزًا: mount يصفّر paused عنده فالشريحة كلها تتفق
      resetting = true;
      if (wasOpenReset) safe(() => onToggle?.(false)); // تصفير قبل callbacks: عرض جديد من callback يعيش لا يُمسح
      if (lostOffer) safe(() => onOffer?.({ ok: false, expired: true, accepted: false, reason: 'reset', offer: lostOffer }));
      if (lostNext) safe(() => onOffer?.({ ok: false, expired: true, accepted: false, reason: 'reset', offer: lostNext }));
      if (lostJob) safe(() => onOffer?.({ ok: false, expired: true, accepted: false, reason: 'reset', offer: lostJob }));
      resetting = false; if (destroyed) return { ok: false, reason: 'destroyed' }; // destroy من callback: لا resync/save بعد التدمير
      try { game.battery = phone.battery; game.phoneDead = batteryDead(phone); } catch {} lastBattery = phone.battery; // بطارية reset({battery}) هي الحاكمة: callback يصفّر game.battery لا يقتل موبايل اللعبة الجديدة
      hud.resetConfirms?.(); // تأكيد إلغاء/إرسال مسلّح من اللعبة القديمة لا يحسم بضغطة واحدة في الجديدة
      resync(); lastMoney = game.money; /* lensFix148 تطبيع فلوس الجديدة لا يتحسب قيد دفتر وهمي */ // محفظة/حاجة اللعبة الجديدة فورًا، لا قيم قديمة لحد أول sync
      // عقد الريسيت: المضيف يضبط فلوس/حاجة اللعبة الجديدة قبل reset() فتُعتمد هنا، وأول أجرة بعدها تدخل الدفتر لا تُبتلع
      try { game.battery = phone.battery; game.phoneDead = batteryDead(phone); } catch {} lastBattery = phone.battery;
      saveLocal(true, false); safe(persist); hud.notifyChanged(); return { ok: true, battery: phone.battery }; // reset لا يتبنى حفظ تبويب تاني: لعبة جديدة ببطارية ميتة موروثة
    },
    rolloverDay(need, dayKey = null) { // يوم جديد عند المضيف أولًا حتى لا تطمسه المزامنة
      if (destroyed) return { ok: false, reason: 'destroyed' };
      if (need === undefined || !Number.isFinite(num(need, NaN)) || num(need, NaN) < 0) return { ok: false, reason: 'bad_need' }; // r66 بلا need كان الأساس شامل المرحّل فيتضاعف أسيًا
      if (dayKey === null || dayKey === undefined) return { ok: false, reason: 'bad_day' }; // r78 بلا مفتاح يوم النداء المتكرر يضاعف طلبات البيت كل مرة (180→360) عكس phone-state
      if (phoneSafeKey(dayKey) === null) return { ok: false, reason: 'bad_day' }; // null-prototype كان يرمي في String()، وضخم كان يضخّم الحفظ خامًا
      const key = dayKey === null || dayKey === undefined ? null : phoneSafeKey(dayKey); // رقم ونص وهاش ضخم: هوية واحدة زي phone-state
      saveLocal(true, true, []); resync(); if (destroyed) return { ok: false, reason: 'destroyed' }; if (hostStale) return { ok: false, reason: 'stale' }; /* r242 rollover في تبويب stale كان يعدّل الاقتصاد بلا مفتاح يوم فتتضاعف المتأخرات */ // r66 تبنٍّ قبل الحساب: يوم سجّله تبويب أحدث لا يضيع ولا يتجدد مرتين
      const seenDays = [...new Set([...(Array.isArray(phone.rolloverDays) ? phone.rolloverDays.slice(-512).map(phoneSafeKey).filter(Boolean) : []), ...(phoneSafeKey(phone.lastRolloverDay) ? [phoneSafeKey(phone.lastRolloverDay)] : []), ...(pendingRollover324 ? [pendingRollover324] : [])])]; /* r324 يوم معلّق في الذاكرة يمنع تكرار الجلسة بلا تثبيت قبل نجاح حفظ الاقتصاد */
      if (key !== null && seenDays.includes(key))
        { let gNeedD; try { gNeedD = game.familyNeed; } catch {} return { ok: true, duplicate: true, familyNeed: num(gNeedD, lastNeed) }; } // رجوع ساعة d2→d1→d2 لا يحيي مدفوعًا
      let gNeed, gPaid; try { gNeed = game.familyNeed; } catch {} try { gPaid = game.familyPaid; } catch {}
      const curNeed = Math.min(1e9, Math.ceil(Math.max(0, num(gNeed, lastNeed))));
      const curPaid = Math.min(curNeed, Math.floor(Math.max(0, num(gPaid, lastPaid))));
      const newNeed = Math.min(1e9, Math.max(0, Math.ceil(num(need, curNeed))) + (curNeed - curPaid));
      const oldNeed148 = game.familyNeed, oldPaid148 = game.familyPaid; try { game.familyNeed = newNeed; game.familyPaid = 0; } catch { try { game.familyNeed = oldNeed148; game.familyPaid = oldPaid148; } catch {} return { ok: false, reason: 'game_readonly' }; } /* lensFix148 setter رامٍ لا يرحّل المتأخرات مرتين عند إعادة المحاولة */ // r68 فشل كتابة لا يستهلك اليوم: retry يطبّق
      if (key !== null && !hostStale) pendingRollover324 = key; /* r324 مفتاح اليوم كان يُحفظ قبل نجاح persist فيضيع تجديد حاجة البيت بعد reload */
      lastPaid = 0; resync(); announceDeath(); if (destroyed) return { ok: false, reason: 'destroyed' }; // موت خارجي قبل اليوم الجديد يتبلّغ لا يستنى sync
      if (phone.inbox) delete phone.inbox.family; if (phone.unread) phone.unread.family = 0; if (phone.history) phone.history.family = []; hud.resetConfirms?.(); hud.notifyChanged(); // رسالة وسجل وتأكيد إرسال امبارح لا يعيشوا ليوم جديد
      let persistOk324 = true; if (!hostStale) { saveLocal(true, true, ['history', 'unread', 'inbox']); try { persistOk324 = persist?.() !== false; } catch { persistOk324 = false; } if (persistOk324 && key !== null) { phone.lastRolloverDay = key; phone.rolloverDays = [...seenDays, key].slice(-512); pendingRollover324 = null; saveLocal(true, true, ['rolloverDays', 'lastRolloverDay']); } } return { ok: true, familyNeed: newNeed, ...(hostStale ? { stale: true } : {}), ...(persistOk324 ? {} : { persistFailed: true }) }; /* r324 لا تثبيت لمفتاح اليوم إلا بعد حفظ اقتصاد ناجح */ // r76 stale لا يحفظ فوق الحي // r66 مفتاح اليوم ومسح رسائل امبارح يُحفظان فورًا
    },
    offer(offer) { // المضيف يعرض شغلانة/دليفري بمهلة، والقبول/الرفض يرجع عبر onOffer
      if (destroyed) return { ok: false, reason: 'destroyed' };
      if (hostStale) { saveLocal(true, true, []); announceDeath(); return { ok: false, reason: 'stale' }; } // r73 عرض stale قابل للقبول في تبويب قديم
      if (paused) return { ok: false, reason: 'paused' }; // بوز: لا عرض ولا صوت ورا القائمة
      const genO = resetGen; saveLocal(true, true, []); chkBatt = null; lastCheckedAt = 0; resync(); announceDeath(); if (destroyed) return { ok: false, reason: 'destroyed' }; if (genO !== resetGen) return { ok: false, reason: 'reset' }; // r68 عرض لعبة قديمة لا يُزرع في الجديدة // تبنّي قسري: قبول على بطارية قتلها تبويب تاني ممنوع، وdestroy داخل callback لا يزرع عرضًا
      const shownBefore = phone.offer ? phone.offer.kind + ':' + phone.offer.id : null;
      let r; try { r = setOffer(phone, offer); } catch { return { ok: false, reason: 'bad_offer' }; } // r66 getter رامٍ في العرض لا يوقع المضيف
      if (r.ok || r.expired || r.expiredQueued) saveLocal(true, true, ['offer', 'nextOffer', 'activeJob']); /* r256 عرض جديد/منتهي يتحفظ فورًا لا بعد خنق 5ث */
      { const live302 = [phone.offer, phone.nextOffer, phone.activeJob].filter(Boolean).map(o => o.kind + ':' + o.id); /* r302 إعادة إرسال نفس العرض بعد انتهائه كانت تبعت «انتهى» والعرض حي في نفس الوقت فيلغي المضيف مرشحه ثم يوصله قبول شبحي */
      if (r.expiredQueued && !live302.includes(r.expiredQueued.kind + ':' + r.expiredQueued.id)) safe(() => onOffer?.({ ok: true, expired: true, accepted: false, queued: true, offer: r.expiredQueued }));
      if (r.expired && !live302.includes(r.expired.kind + ':' + r.expired.id)) safe(() => onOffer?.({ ok: true, expired: true, accepted: false, offer: r.expired })); } // حالي منتهي بلا tick انتهى فورًا ويُبلَّغ
      if (r.promoted) hud?.guardPromoted?.(r.promoted.kind + ':' + r.promoted.id);
      if (r.ok) { const shownNow = phone.offer ? phone.offer.kind + ':' + phone.offer.id : null;
        if (shownNow && shownNow !== shownBefore) { hud?.guardPromoted?.(shownNow); offerAlert145(shownNow); // مراجعة r156: أول ظهور كمان محروس 350ms زي المترقّي، فدوسة كانت رايحة لزر تحت البانر لا تقبله أعمى
          if (audible() && !batteryDead(phone)) safe(() => toast?.(`📱 عرض جديد: ${phone.offer.text} — اقبله أو ارفضه من البانر`)); } // لعب حي: صوت/اهتزاز وحدهما فاتوا فبدا القبول تلقائيًا؛ توست صريح قبل أي قبول
        hud.notifyChanged(); }
      return r;
    },
    notify(channel, text = null) {
      if (destroyed) return { ok: false, reason: 'destroyed' };
      if (hostStale) { saveLocal(true, true, []); announceDeath(); return { ok: false, reason: 'stale', recorded: false }; } // r73 رسالة stale تنجح وتضيع عند reload
      if (paused) { saveLocal(true, true, []); const rp = notify(phone, channel, text); if (rp.ok && typeof text === 'string' && text) pendingAlerts145 = { ...pendingAlerts145, msg: { channel, text: `${channel === 'family' ? '🏠 البيت' : channel === 'delivery' ? '🛵 دليفري' : '💬 رسالة'}: ${[...text.slice(0, 120)].slice(0, 60).join('')}` } }; if (rp.ok || rp.recorded) { saveLocal(true, true, ['history', 'unread', 'inbox']); hud.notifyChanged(); } return { ...rp, paused: true }; } // r66 رسالة ميت مسجلة تُحفظ لا تضيع عند reload
      const genN = resetGen; saveLocal(true, true, []); chkBatt = null; lastCheckedAt = 0; resync(); announceDeath(); if (destroyed) return { ok: false, reason: 'destroyed' }; if (genN !== resetGen) return { ok: false, reason: 'reset' };
      const r = notify(phone, channel, text);
      if ((r.ok || r.recorded) && !hostStale) saveLocal(true, true, ['history', 'unread', 'inbox']); // r66 // r68 تبويب stale لا يكتب رسائل فوق الحي
      if (r.recorded && !r.ok && typeof text === 'string' && text) pendingAlerts145.msg = { channel, text: `${channel === 'family' ? '🏠 البيت' : channel === 'delivery' ? '🛵 دليفري' : '💬 رسالة'}: ${[...text.slice(0, 120)].slice(0, 60).join('')}` }; /* r302 رسالة والموبايل ميت كانت تتسجل بلا رنين بعد الشحن فطلب بيت يفوت اللاعب */
      if (r.ok) { if (!audible() && !batteryDead(phone) && typeof text === 'string' && text) pendingAlerts145.msg = { channel, text: `${channel === 'family' ? '🏠 البيت' : channel === 'delivery' ? '🛵 دليفري' : '💬 رسالة'}: ${[...text.slice(0, 120)].slice(0, 60).join('')}` }; else if (audible() && !batteryDead(phone)) { safe(() => snd.notify?.(channel === 'family' ? 'family' : 'message')); if (typeof text === 'string' && text && !(phone.open && phone.app === channel)) safe(() => toast?.(`${channel === 'family' ? '🏠 البيت' : channel === 'delivery' ? '🛵 دليفري' : '💬 رسالة'}: ${[...text.slice(0, 120)].slice(0, 60).join('')}`)); } hud.notifyChanged(); } // رسالة ورا البوز تتسجل بلا صوت
      return r;
    },
    setNav(nav) { if (destroyed || hostStale) return false; /* r302 تبويب stale كان يحدّث سهم الهدف كل فريم فيوهم إن اللعب فيه صالح */ if (!nav || typeof nav !== 'object') { if (phone.nav) { phone.nav = null; hud.notifyChanged(); } return true; }
      let dRaw, rbRaw, bRaw, lRaw, fRaw, dxRaw, dzRaw; try { dRaw = nav.distM; rbRaw = nav.relativeBearingDeg; bRaw = nav.bearingDeg; lRaw = nav.label; fRaw = nav.foot; dxRaw = nav.destX ?? nav.x; dzRaw = nav.destZ ?? nav.z; } catch { return false; } // navDest110 لقطة واحدة لهوية المكان كمان // r68 لقطة واحدة: getter حالتي يرمي من تاني قراءة
      const distM = Number.isFinite(num(dRaw, NaN)) && num(dRaw) >= 0 ? Math.min(1e6, num(dRaw)) : undefined;
      const bearingDeg = Number.isFinite(num(rbRaw, NaN)) ? num(rbRaw) : Number.isFinite(num(bRaw, NaN)) ? num(bRaw) : undefined;
      const destKey110 = Number.isFinite(num(dxRaw, NaN)) && Number.isFinite(num(dzRaw, NaN)) ? Math.round(num(dxRaw) / 20) + ',' + Math.round(num(dzRaw) / 20) : null; // navDest110 دلو 20م: اهتزاز نقطة الهدف لا يعلن، ومكان تاني بنفس التسمية يعلن
      const prev = phone.nav;
      if (prev && prev === lastNavObj && lRaw === lastNavRaw) {
        const destChanged110 = prev.destKey110 !== destKey110;
        prev.distM = distM; prev.bearingDeg = bearingDeg; prev.foot = boolVal(fRaw) ?? false; prev.destKey110 = destKey110; // r69 'false' نصية لا تنقلب مشيًا
        if (destChanged110) hud.notifyChanged(); // navDest110 وجهة جديدة بنفس التسمية ترسم فورًا فتُعلن، لا تستنى تغير مسافة
        return true; }
      const rawLabel = typeof lRaw === 'string' ? lRaw.trim() : '';
      const next = { label: rawLabel ? (rawLabel.length <= 40 ? rawLabel : [...rawLabel].slice(0, 40).join('')) : 'الهدف', distM, bearingDeg, foot: boolVal(fRaw) ?? false, destKey110 }; // navDest110
      phone.nav = next; lastNavObj = next; lastNavRaw = lRaw;
      if (!prev || prev.label !== next.label || prev.destKey110 !== next.destKey110) hud.notifyChanged(); // navDest110 مكان جديد بنفس التسمية يرسم فورًا // هدف جديد/تسمية جديدة بس ترسم فورًا؛ المسافة والدرجة لا تفرضان رندر فوق سقف المزامنة
      return true; }, // سطر عند المضيف: touha.setNav({label,distM,bearingDeg})
    setHostStale(v) { const was340 = hostStale; hostStale = boolVal(v) ?? hostStale; if (hostStale !== was340) { acc = 0; lastSyncAt = null; } /* r353 زمن فترة stale كان يُحتسب كاملًا عند استعادة الملكية فيموت العرض وتنزف البطارية */ try { hud?.setHostStale?.(hostStale); } catch {} if (hostStale && !was340) { try { snd.stopEngine?.(); snd.setHorn?.(false); snd.stopAmbience?.(); snd.stopTransients?.(); snd.setRadioPaused?.(true); } catch {} } else if (!hostStale && was340 && !paused && !suspended) { try { snd.setRadioPaused?.(false); snd.setCabin?.(lastCabin); if (lastAmbience > 0.01) snd.setAmbience?.(lastAmbience); } catch {} flushPendingAlerts145(); } /* r343 رجوع حي كان يسيب الراديو معلقًا والتنبيهات محبوسة */ /* r342 stale وحده كان يسيب موتور/كلاكس/راديو شغالين في التبويب القديم */ return hostStale; }, get hostStale() { return hostStale; }, // r70 'false' نصية لا تعلّم stale وفاسد لا يغيّر // r68 تبويب قديم لا يكتب موبايل/يوم/دفتر فوق الحي
    ledger(label, delta, opts = null) { if (destroyed || hostStale) return false; let cashOpt; try { cashOpt = opts?.cash; } catch { return false; } const d0 = Math.round(num(delta, NaN)); const d = Number.isFinite(d0) ? Math.max(-1e9, Math.min(1e9, d0)) : NaN; if (!Number.isFinite(d) || !d) return false; const lab = typeof label === 'string' && label.trim() ? [...label.slice(0, 200).trim()].slice(0, 60).join('') /* r354 تسمية سداد دين كانت تُقص فيضيع «الدين نقص» */ : null; if (!lab) return false; if (cashOpt === false) { pushLedger(lab, d, false); hud.notifyChanged(); return true; } pendingLedger = [...pendingLedger, { label: lab, delta: d, at: Date.now() }].slice(-8); return true; }, // دين غير نقدي قيد فوري لا وسم ينتظر حركة فلوس لن تأتي // طابور وسوم يعيش 10ث بس // تسمية حركات الفلوس الجاية (بنزين/أجرة)
    cancelJob() { if (destroyed) return { ok: false, reason: 'destroyed' }; if (hostStale) { saveLocal(true, true, []); announceDeath(); return { ok: false, reason: 'stale' }; } { const jobId280 = phone.activeJob ? phone.activeJob.kind + ':' + phone.activeJob.id : null; saveLocal(true, true, []); if ((phone.activeJob ? phone.activeJob.kind + ':' + phone.activeJob.id : null) !== jobId280) return { ok: false, reason: 'stale' }; } /* r343 */ /* r280 إلغاء قديم يمسح طلب تبويب آخر */ if (!phone.activeJob) return { ok: false, reason: 'no_job' };
      if (phone.activeJob.stage === 'dropoff' && phone.activeJob.kind !== 'delivery') { if (audible()) safe(() => toast?.('الراكب راكب معاك خلاص 🚖 وصّله الأول')); else pendingAlerts145.toast146 = { text: 'الراكب راكب معاك خلاص 🚖 وصّله الأول', ifNoJob: false }; /* actSuspend146 */ return { ok: false, reason: 'passenger_in_car', offer: phone.activeJob }; } // r60 إلغاء راكب راكب ممنوع؛ r83 دليفري بعد الاستلام يتلغي لمسار مضيف جاهز (لا جسم/راحة) بلا عقوبة مفروضة — عقوبته قرار سيف
      const job = phone.activeJob; const r264 = setJobStage(phone, 'cancelled'); const promoted264 = r264?.promoted ?? null; const expiredQueued264 = r264?.expiredQueued ?? null; phone.nav = null; saveLocal(true, true, ['offer', 'nextOffer', 'activeJob']); if (promoted264) { hud?.guardPromoted?.(promoted264.kind + ':' + promoted264.id); if (phone.offer === promoted264) offerAlert145(promoted264.kind + ':' + promoted264.id); } /* r291 ترقية منتظر بعد إلغاء طلب كانت بلا حارس 350ms وبلا تنبيه عكس كل مسارات الترقية */ safe(() => onOffer?.({ ok: true, cancelled: true, accepted: false, offer: job, promoted: promoted264, expiredQueued: expiredQueued264 })); if (expiredQueued264) safe(() => onOffer?.({ ok: true, expired: true, accepted: false, queued: true, offer: expiredQueued264 })); /* r264 إلغاء كان يسيب المنتظر عالقًا غير مرئي عكس done؛ يترقّى أو يُبلَّغ انتهاؤه مرة ويتحفظ قبل المضيف */ /* r256 إلغاء يتحفظ قبل إبلاغ المضيف */ pendingAlerts145.jobSfx146 = null; if (audible()) safe(() => toast?.('لغيت الطلب ❌')); else pendingAlerts145.toast146 = { text: 'لغيت الطلب ❌', ifNoJob: true }; /* actSuspend146 */ hud.resetConfirms?.(); hud.notifyChanged(); return { ok: true, cancelled: true, offer: job, promoted: promoted264, expiredQueued: expiredQueued264 }; }, // غلطة قبول لا تفسد الوردية: إلغاء صريح يبلّغ المضيف
    setStamina(v){ if (destroyed) return false; const n = num(v, NaN); lastStaminaPct = Number.isFinite(n) ? Math.round(Math.min(1, Math.max(0, n)) * 100) : null; return hud.setStamina?.(Number.isFinite(n) ? n : v); },
    get settings(){ return { ...playerSettings }; },
    setSettings(partial){ if (destroyed || hostStale || !partial || typeof partial !== 'object') return false; // r69 إعدادات stale لا تكتب فوق الحي
      const picked = pickSettings(partial); const beforeS = { ...playerSettings };
      playerSettings = cleanSettings({ ...playerSettings, ...picked }, playerSettings); hud.setSettings?.(playerSettings);
      const cleanPartial = {}; for (const k of Object.keys(picked)) if (beforeS[k] !== playerSettings[k] || k === 'gearbox') cleanPartial[k] = playerSettings[k]; /* فتيس صريح لا يُبتلع كـ«بلا تغيير» */
      saveLocal(true, true, [{ settings: Object.keys(cleanPartial) }]); announceDeath(); if (destroyed) return false; // حفظ فاشل يتعاد بنفس الجسم، وتبنّي حفظ قاتل يُعلن فورًا
      safe(() => snd.setMaxVoices?.({ low: 8, medium: 12, high: 20 }[playerSettings.quality] ?? 12));
      if (Object.keys(cleanPartial).length) safe(() => onSettings?.(cleanPartial, { ...playerSettings })); // بلا تغيير لا إشعار: echo المضيف لا يدور للأبد
      return { ...playerSettings }; },
    sfx(name, opts){ if (destroyed || paused || suspended || hostStale) return false; /* r342 */ try { return !!snd.sfx?.(name, opts); } catch { return false; } }, /* r264 تفاصيل حدث الدريناج (سرعة/جهة/محور) كانت تقع عند بوابة wire */ // صوت رامٍ لا يوقع حلقة المضيف
    // عينات صوت راكب للاختيار بس: لا تشغيل في اللعب ولا افتراضي مفروض
    get passengerVoiceOptions(){ try { return snd.passengerVoiceOptions ?? []; } catch { return []; } },
    passengerVoicePreview(id, kind){ if (destroyed || paused || suspended || hostStale) return false; /* r342 */ try { snd.unlock?.(); const ok324 = !!snd.passengerVoicePreview?.(id, kind); if (ok324) { if (pendingPassenger324?.timer352) clearTimeout(pendingPassenger324.timer352); pendingPassenger324 = null; } /* r352 نجاح لاحق كان يسيب إعادة القديم ترن بعده */ if (!ok324) { if (pendingPassenger324?.timer352) clearTimeout(pendingPassenger324.timer352); pendingPassenger324 = { id, kind, at: Date.now() }; pendingPassenger324.timer352 = setTimeout(() => { const p324 = pendingPassenger324; pendingPassenger324 = null; if (p324 && !destroyed && !paused && !suspended && !hostStale && Date.now() - p324.at < 3000) /* r343 */ safe(() => snd.passengerVoicePreview?.(p324.id, p324.kind)); }, 351); } return ok324; } catch { return false; } }, /* r324 أول دوسة معاينة راكب بعد تعليق السياق كانت تضيع قبل اكتمال resume */
    step(...a){ if (destroyed || paused || suspended || hostStale) return false; /* r342 */ try { return !!snd.step?.(...a); } catch { return false; } }, // خطوات البطل ببوابة التعليق زي باقي الصوت // صوت ورا قائمة الإيقاف ضد تصميم البوز // أحداث: crash/success/lowFuel/buy/expire/click/lowBattery/brake/starter/gear/belt/key
    setAmbience(level){ if (destroyed) return false; lastAmbience = clamp01(level); return paused || suspended || hostStale ? true : /* r343 */ (() => { try { return !!snd.setAmbience?.(lastAmbience); } catch { return false; } })(); }, // تعليق: تخزين مستوى بس // أجواء شارع 0..1: البوز يطفيها ويحفظ مستواها للرجوع
    trafficHorn(o){ if (destroyed || paused || suspended || hostStale) return false; /* r342 */ try { return !!snd.trafficHorn?.(o); } catch { return false; } }, // لا كلاكس مرور في الخلفية // كلاكس مرور بعيد {dist,pan}
    setCabin(v){ if (destroyed) return false; if (hostStale) { const bv0 = boolVal(v); lastCabin = bv0 !== undefined ? (bv0 ? 1 : 0) : clamp01(v); return lastCabin; } /* r343 كابينة stale تتسجل ولا ترن */ const bv = boolVal(v); lastCabin = bv !== undefined ? (bv ? 1 : 0) : clamp01(v); // 'true' جوه العربية لا براها
      try { return snd.setCabin?.(lastCabin) ?? lastCabin; } catch { return false; } }, // 1 جوه العربية، 0 على الرجلين
    stopTransients(){ if (destroyed) return false; try { return snd.stopTransients?.() ?? false; } catch { return false; } },
    event(name){ if (destroyed || paused || suspended || hostStale || !['passengerIn','fare','fuelStart','fuelDone','door','doorOpen','doorClose'].includes(name)) return false;
      try { return name.startsWith('door') ? !!snd.door?.(name === 'doorOpen' ? 'open' : 'close') : !!snd.sfx?.(name); } catch { return false; } }, // باب موصل بأحداث ركوب/نزول فعلية؛ لا إشارة بلا زر إشارة في اللعب
    syncAudio(aIn = {}) { // كل فريم عند المضيف: موتور/كلاكس مستمر من صوت توحة وحده
      if (destroyed || !aIn || typeof aIn !== 'object') return false;
      // حقول محلية لا كائن/مصفوفة مفاتيح كل فريم؛ getter رامٍ في حقل لا يوقع فريم الصوت كله
      let engineOn, rpm, load, gearIn, gearSound, hornHeld, ambience, cabin, stamina, engineDist, radioIn, mountedIn, speed01In, vehicleTypeIn;
      try { engineOn = aIn.engineOn; } catch {}
      try { rpm = aIn.rpm; } catch {}
      try { load = aIn.load; } catch {}
      try { gearIn = aIn.gear; } catch {}
      try { gearSound = aIn.gearSound; } catch {} let starterSound; try { starterSound = aIn.starterSound; } catch {}
      try { hornHeld = aIn.hornHeld; } catch {}
      try { ambience = aIn.ambience; } catch {}
      try { cabin = aIn.cabin; } catch {}
      try { stamina = aIn.stamina; } catch {}
      try { engineDist = aIn.engineDist; } catch {} try { speed01In = aIn.speed01; } catch {} try { vehicleTypeIn = aIn.vehicleType; } catch {} try { radioIn = aIn.radio; } catch {} try { mountedIn = aIn.mounted; } catch {}
      engineOn = boolVal(engineOn); const hornCorrupt = hornHeld !== undefined && boolVal(hornHeld) === undefined; hornHeld = hornCorrupt ? false : boolVal(hornHeld); // r70 كلاكس فاسد صريح يطفي الممسوك، غير المصرّح بس يمر
      rpm = rpm === Infinity || rpm === -Infinity ? rpm : num(rpm, NaN); load = load === Infinity || load === -Infinity ? load : num(load, NaN); ambience = saved01(ambience) ?? NaN; stamina = num(stamina, NaN); // أرقام dataset النصية وInfinity تمشي زي gear/clamp01
      { const cb = boolVal(cabin); if (cb !== undefined) cabin = cb ? 1 : 0; else if (cabin !== undefined) cabin = saved01(cabin) ?? NaN; }
      if (suspended || hostStale) { if (Number.isFinite(ambience)) lastAmbience = clamp01(ambience); /* r342 syncAudio في stale زي التعليق */ const gr = (typeof gearIn === 'number' || (typeof gearIn === 'string' && gearIn.trim() !== '')) ? Number(gearIn) : NaN; if (Number.isFinite(gr)) lastGear = Math.min(5, Math.max(-1, Math.trunc(gr))); if (cabin !== undefined && Number.isFinite(cabin)) lastCabin = clamp01(cabin); return false; } // تسجيل أثناء التعليق: نقلة خلفية لا ترن عند الرجوع
      if (Number.isFinite(ambience)) lastAmbience = clamp01(ambience); // حتى في البوز: فكه يرجع آخر مستوى شارع
      const gearRaw = (typeof gearIn === 'number' || (typeof gearIn === 'string' && gearIn.trim() !== '')) ? Number(gearIn) : NaN; if (paused) { if (Number.isFinite(gearRaw)) lastGear = Math.min(5, Math.max(-1, Math.trunc(gearRaw))); if (cabin !== undefined && Number.isFinite(cabin)) lastCabin = clamp01(cabin); return false; } // نقلة أثناء البوز لا ترن بعد الفك، وكابينته تتسجل وتتطبق عند الفك
      let ok = false; const gear = Number.isFinite(gearRaw) ? Math.min(5, Math.max(-1, Math.trunc(gearRaw))) : null;
      if (cabin !== undefined && Number.isFinite(cabin)) { lastCabin = clamp01(cabin); try { snd.setCabin?.(lastCabin); } catch {} }
      const dist = (typeof engineDist === 'number' || (typeof engineDist === 'string' && engineDist.trim() !== '')) ? Number(engineDist) : NaN;
      const audible = !(dist >= 25); // r69 Infinity بعيد صامت، NaN غير مصرّح مسموع // بعيد عن التاكسي: سكوت بلا تصفير لاتش الإشعال فالرجوع بلا مارش
      try { if (engineOn === true && lastEngineOn === false && starterSound !== false) { starterPending = true; starterUntil = Date.now() + 1500; starterRetryAt = 0; }
        if (engineOn === true && starterPending && audible && Date.now() <= starterUntil && Date.now() >= starterRetryAt) { let stOk = false; try { stOk = snd.sfx?.('starter') === true; } catch {} starterPending = !stOk; starterRetryAt = Date.now() + 150; }
        if ((starterPending || starterUntil) && (Date.now() > starterUntil || (Number.isFinite(rpm) && rpm > 0.2))) { starterPending = false; starterUntil = 0; } // بلا مارش معلّق لا Date.now كل فريم
        if (engineOn === false) starterPending = false; if (engineOn !== undefined) lastEngineOn = !!engineOn; if (engineOn === false || !audible) ok = !!snd.stopEngine?.() || true; else if (Number.isFinite(rpm)) { gearOpts.gear = gear; gearOpts.speed = speed01In; gearOpts.type = vehicleTypeIn === 'motorcycle' ? 'motorcycle' : 'car'; gearOpts.gain = Number.isFinite(dist) && dist > 0 ? 1 / (1 + dist / 6) : 1; ok = !!snd.setEngine?.(rpm, Number.isFinite(load) ? load : undefined, gearOpts); } } catch {} // مارش عند انتقال التشغيل بس
      if (gear !== null && lastGear !== null && gear !== lastGear && engineOn !== false && gearSound !== false && audible && !(Number.isFinite(cabin) && cabin < 0.5)) { const dir = Math.sign(gear - lastGear), nowG = Date.now(); if (!(dir === -lastGearDir && nowG - lastGearSoundAt < 1200)) { safe(() => snd.sfx?.('gear')); lastGearSoundAt = nowG; lastGearDir = dir; } } // r68 تذبذب حد سرعة لا نقلات متكررة // نقلة حقيقية تصوّت مرة، أول قراءة لا
      if (gear !== null) lastGear = gear;
      try { if (hornHeld !== undefined) ok = !!snd.setHorn?.(hornHeld === true) || ok; } catch {} // r67 كلاكس فاسد يطفي لا يعلّق ممسوكًا
      try { if (Number.isFinite(ambience)) ok = !!snd.setAmbience?.(lastAmbience) || ok; } catch {} // أجواء من نفس نداء الفريم
      try { const st = ['off','shaabi','tarab','news'].includes(radioIn) ? radioIn : playerSettings.radio; if (snd.radio !== st) snd.setRadio?.(st); } catch {} // r71 راديو من إعدادات الموبايل، والمضيف يقدر يطفيه على الرجلين
      try { if (mountedIn !== undefined) hud.setMounted?.(!!mountedIn); } catch {} // موبايل على المثبت سايقًا وفي اليد ماشيًا
      if (Number.isFinite(stamina)) { const pct = Math.round(Math.min(1, Math.max(0, stamina)) * 100);
        if (pct !== lastStaminaPct) { lastStaminaPct = pct; hud.setStamina?.(stamina); } } // شريط تعب بلا كتابة DOM لنفس النسبة
      return ok;
    },
    destroy() {
      if (destroyed) return; destroyed = true; pendingAlerts145 = { offerKey: null, expired: false, death: false, msg: null, saveWarn: false, revive146: false, jobSfx146: null, toast146: null }; const openD = phone.open, offerD = phone.offer, nextD = phone.nextOffer, jobD343 = phone.activeJob; if (!hostStale) resync(); /* r343 */ saveLocal(true, true, []); // r79 دفتر معلق يتحفظ عند destroy // قفل تبويب قديم لا يكتب فوق شحن تبويب تاني
      phone.open = openD; phone.offer = offerD; phone.nextOffer = nextD; // تبنّي حفظ أحدث لا يبلع إعلان القفل/العروض عند التدمير
      unlisten(); // teardown قبل الإعلانات: إعادة تركيب داخل onOffer لا تصطدم ببقايا HUD
      const openX = phone.open, offerX = phone.offer === offerD ? phone.offer : null, nextX = phone.nextOffer === nextD ? phone.nextOffer : null, jobX = phone.activeJob === jobD343 ? phone.activeJob : null; /* r343 destroy لا يمسح طلب تبويب حي متبنّى */ /* r332 destroy كان يقتل عرض/منتظر تبويب آخر متبنّى أثناء الإغلاق: لا يُبلَّغ إلا ما كان محليًا أصلًا */
      phone.open = false; if (offerX) phone.offer = null; if (nextX) phone.nextOffer = null; if (jobX) phone.activeJob = null; /* r354 destroy كان ينلّل عرض/منتظر تبويب حي متبنّى صامتًا */ /* r343 طلب متبنّى يعيش */ phone.nav = null; if (!hostStale) saveLocal(true, true, ['offer', 'nextOffer', 'activeJob']); /* r296 destroy كان يعلن انتهاء العروض ويحفظها حية فتُبعث بعد reload */
      try { hud.destroy(); } catch {} // رمي teardown لا يبلع إعلانات القفل/العروض
      try { snd.stopEngine?.(); snd.setHorn?.(false); snd.setAmbience?.(0); snd.stopTransients?.(); snd.setCabin?.(0); snd.setRadio?.('off'); snd.setRadioPaused?.(false); } catch {} // r72 صوت محقون لا يورث لاتش بوز راديو // راديو لا يعيش بعد destroy ولو الصوت محقون
      if (ownAudio) { try { snd.close?.(); } catch {} }
      legacy.forEach((el, i) => { try { if (el.style) el.style.cssText = legacyDisplay[i]; } catch {} }); /* r256 استعادة cssText كاملة فالهدف المخفي بصريًا يرجع زي ما كان */ // استعادة قبل callbacks: إعادة تركيب داخل onOffer تخفيها تاني لا تُطمس
      if (openX) safe(() => onToggle?.(false));
      if (offerX && !hostStale) safe(() => onOffer?.({ ok:false, expired:true, accepted:false, reason:'destroyed', offer: offerX })); /* r310 destroy تبويب stale كان يلغي شغل التبويب الحي بإعلانات انتهاء */
      if (nextX && !hostStale) safe(() => onOffer?.({ ok:false, expired:true, accepted:false, reason:'destroyed', offer: nextX }));
      if (jobX && !hostStale) safe(() => onOffer?.({ ok:false, expired:true, accepted:false, reason:'destroyed', offer: jobX }));
    },
  };
  return api;
}
