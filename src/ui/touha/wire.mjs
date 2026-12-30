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
import { createPhoneState, notify, drainBattery, chargeBattery, batteryDead, setOffer, tickOffer, setJobStage, restoreJob, clamp01 } from './phone-state.mjs';
import { createAudioEngine } from './audio-engine.mjs';
import { createTouhaHud } from './hud.mjs';

const num = (v, d = 0) => Number.isFinite(v) ? v : (typeof v === 'string' && v.trim() !== '' && Number.isFinite(+v) ? +v : d);
const safe = fn => { try { fn?.(); } catch {} };
const deadApi = reason => ({ ok: false, reason, phone: null, audio: null, hud: null, sync: () => false,
  notify: () => ({ ok: false, reason }), offer: () => ({ ok: false, reason }),
  charge: () => 0, chargeTo: () => 0, setPaused: () => false, cancelJob: () => ({ ok: false, reason }), reset: () => ({ ok: false, reason }), setNav: () => false, ledger: () => false, setJobStage: () => ({ ok: false, reason }), restoreJob: () => ({ ok: false, reason }), setStamina: () => false, syncAudio: () => false, sfx: () => false, step: () => false, setAmbience: () => false, trafficHorn: () => false, setCabin: () => false, stopTransients: () => false, event: () => false, setSettings: () => false, settings: { buttonScale: 1, vibration: true, lookSensitivity: 1, steerSensitivity: 1, quality: 'medium' }, rolloverDay: () => ({ ok: false, reason }), destroy() {} }); // نفس شكل النجاح: المضيف لا يقع

export function attachTouhaUi(opts = {}) {
  const { game, doc = globalThis.document, toast = null, persist = null,
          refreshHUD = null, audio = null, onToggle = null, onAction = null, onOffer = null, hideLegacy = true, touchButtons = null, hostSlot = null, storage = undefined, onSettings = null, settings: initialSettings = null, phoneKey = null, jobSounds = true } =
    (opts && typeof opts === 'object') ? opts : {};
  if (!game || typeof game !== 'object') return deadApi('no_game');
  try { for (const k of ['money','familyNeed','familyPaid','battery','volume','muted','phoneDead']) if (k in game) game[k] = game[k];
    if (!Object.isExtensible(game) && ['money','familyNeed','familyPaid','battery','volume','muted','phoneDead'].some(k => !(k in game))) return deadApi('game_readonly'); } catch { return deadApi('game_readonly'); } // game مجمّد فاضي: إضافة مفاتيح التطبيع ترمي، شكل آمن لا استثناء
  if (!doc?.createElement || !doc.body) return deadApi('no_dom'); // فشل توصيل لا يعدّل game
  if (['touha-phone','touha-phone-btn','touha-offer','touha-touch','touha-nav','touha-jobstrip','touha-stamina'].some(id => doc.getElementById?.(id))) return deadApi('already_mounted'); // أي بقايا تركيب تمنع ازدواج ids // تركيب تاني فاشل لا يعدّل game التاني
  // تطبيع مصدر الحقيقة وكتابته راجعًا: familyPaid فاسد (NaN/نص) لا يعيد إحياء الاحتياج
  const has = k => Object.hasOwn(game, k) && game[k] !== undefined && game[k] !== null;
  game.familyNeed = Math.min(1e9, Math.ceil(Math.max(0, num(game.familyNeed, has('familyNeed') ? 0 : 180)))); // فاسد صريح غير غايب: NaN لا يخلق فلوس/حاجة
  game.familyPaid = Math.min(game.familyNeed, Math.floor(Math.max(0, num(game.familyPaid, 0)))); // تقريب المدفوع لفوق إكمال مجاني
  game.money = Math.min(1e9, Math.floor(Math.max(0, num(game.money, has('money') ? 0 : 240)))); // تقريب الفلوس لفوق يخلق جنيهات
  // حفظ محلي خاص بتوحة: persist المضيف قائمة بيضاء تبلع بطارية/كتم/حجم، فإعادة تحميل لا تحيي موبايل ميت. storage:false للإيقاف
  const store = storage === false ? null : (storage ?? (() => { try { return globalThis.localStorage ?? null; } catch { return null; } })());
  let savedLocal = null; try { savedLocal = JSON.parse(store?.getItem?.('touha-phone-v1') ?? 'null'); } catch {}
  if (savedLocal && typeof savedLocal === 'object') {
    if (Number.isFinite(num(savedLocal.battery, NaN))) game.battery = Math.min(1, Math.max(0, num(savedLocal.battery)));
    if (typeof savedLocal.phoneDead === 'boolean') game.phoneDead = savedLocal.phoneDead;
    if (Number.isFinite(num(savedLocal.volume, NaN))) game.volume = num(savedLocal.volume);
    if (typeof savedLocal.muted === 'boolean' || savedLocal.muted === 'true' || savedLocal.muted === 'false') game.muted = savedLocal.muted === true || savedLocal.muted === 'true';
  }
  const cleanSettings = (v, prev = null) => { const o = (v && typeof v === 'object') ? v : {};
    const clampS = (v, lo, hi, d) => Number.isFinite(num(v, NaN)) ? Math.min(hi, Math.max(lo, num(v))) : d;
    const pv = prev ?? {}; // حقل فاسد في partial يرجع لقيمة اللاعب السابقة لا الافتراضي: لا مسح إعداداته
    return { buttonScale: clampS(o.buttonScale, 1, 1.3, pv.buttonScale ?? 1), // قيم مضيف وسيطة تُقص لا تُستبدل بصمت
      vibration: o.vibration === false || o.vibration === 'false' ? false : o.vibration === true || o.vibration === 'true' ? true : (pv.vibration ?? true),
      lookSensitivity: clampS(o.lookSensitivity, 0.3, 3, pv.lookSensitivity ?? 1),
      steerSensitivity: clampS(o.steerSensitivity, 0.3, 3, pv.steerSensitivity ?? 1),
      quality: ['low', 'medium', 'high'].includes(o.quality) ? o.quality : (pv.quality ?? 'medium') }; };
  let playerSettings = cleanSettings({ ...(savedLocal?.settings ?? {}), ...(initialSettings && typeof initialSettings === 'object' ? Object.fromEntries(Object.entries(initialSettings).filter(([,v]) => v !== undefined)) : {}) }); // undefined صريح لا يمسح محفوظًا // إعداد صريح من المضيف يكسب المحفوظ // إعدادات لاعب محفوظة محليًا: إعادة تحميل لا ترجع أزرار صغيرة
  const phone = createPhoneState({ wallet: game.money, familyNeed: game.familyNeed - game.familyPaid,
    battery: Number.isFinite(num(game.battery, NaN)) ? num(game.battery) : (has('battery') ? (game.phoneDead ? 0 : 0.82) : 0.82) });
  if (game.phoneDead && phone.battery <= 0.05) { phone.dead = true; phone.open = false; }
  game.battery = phone.battery; game.phoneDead = batteryDead(phone); // كتابة راجعة فورًا زي الفلوس
  phone.familySentToday = game.familyPaid;
  const ownAudio = !audio;
  const savedVol = num(game.volume, NaN);
  const snd = audio ?? createAudioEngine({ maxVoices: { low: 8, medium: 12, high: 20 }[playerSettings?.quality] ?? 12, volume: Number.isFinite(savedVol) ? savedVol : 0.8 });
  if (Number.isFinite(savedVol)) { try { snd.setVolume?.(savedVol); } catch {} } // حجم نصي محفوظ يُقرأ لا يُستبدل
  if (game.muted === true || game.muted === 'true') { try { snd.setMuted?.(true); } catch {} } // 'false' نصية لا تكتم
  game.volume = snd.volume ?? game.volume; game.muted = !!snd.muted; // 'false' نصية لا تفضل truthy عند المضيف
  let destroyed = false;
  const stamp = v => Number.isFinite(v) && v >= 0 && v <= Date.now() + 600000 ? v : 0; // ختم ≥2^53 كان يكسر مزامنة التبويبات نهائيًا
  let lastSavedJson = '', lastSavedAt = stamp(savedLocal?.at), lastSavedWriteAt = 0, lastStoreReadAt = 0, lastCheckedJson = '', lastCheckedAt = 0, lastSavedDead = null, lastSavedVol = null, lastSavedMuted = null, lastSavedSettings = null;
  const saveLocal = (force = false, adopt = true, changed = null) => { try { lastSavedAt = stamp(lastSavedAt);
      const localBody = () => ({ battery: Math.round(phone.battery * 1000) / 1000, phoneDead: !!phone.dead, volume: snd.volume, muted: !!snd.muted, settings: playerSettings });
      const bodyJson0 = JSON.stringify(localBody());
      if (!force && bodyJson0 === lastCheckedJson && Date.now() - lastCheckedAt < 1000) return; // نفس الجسم المفحوص: لا قراءة/تحليل كل مزامنة
      let cur = null; try { cur = JSON.parse(store?.getItem?.('touha-phone-v1') ?? 'null'); } catch { cur = null; } // JSON فاسد لا يجمّد الحفظ للأبد: يُستبدل بقائمة بيضاء
      lastStoreReadAt = Date.now(); lastCheckedJson = bodyJson0; lastCheckedAt = lastStoreReadAt;
      if (adopt && cur && stamp(cur.at) > 0 && (stamp(cur.at) > lastSavedAt || (stamp(cur.at) === lastSavedAt && lastSavedJson && JSON.stringify(Object.fromEntries(Object.entries(cur).filter(([k]) => k !== 'at'))) !== lastSavedJson))) { /* نفس الميلي ثانية وجسم مختلف: تبنّي لا طمس */ cur.at = stamp(cur.at);
        const intended = changed ? Object.fromEntries(changed.map(k => typeof k === 'string' ? [k, localBody()[k]] : ['settings', Object.fromEntries((k.settings ?? []).filter(x => x in playerSettings).map(x => [x, playerSettings[x]]))])) : null; // فعل صريح: الحقل المتغير بس يكسب — والإعدادات بمفتاحها لا الكائن كله، فتغيير اهتزاز لا يطمس حجم/جودة تبويب أحدث
        lastSavedAt = cur.at; const { at: _at, ...curBody } = cur; lastSavedJson = JSON.stringify(curBody); lastSavedDead = cur.phoneDead ?? null; lastSavedVol = cur.volume ?? null; lastSavedMuted = cur.muted ?? null; // جسم بلا at: مقارنة الحفظ المتماثل تتطابق فلا كتابات متكررة بين التبويبين
        if (Number.isFinite(num(cur.battery, NaN))) { const wasDeadA = phone.dead, wasOpenA = phone.open; phone.battery = Math.min(1, Math.max(0, num(cur.battery))); phone.dead = phone.battery <= 0.05; if (phone.dead) phone.open = false; if (phone.dead && (!wasDeadA || wasOpenA)) deathPending = true; game.battery = phone.battery; game.phoneDead = batteryDead(phone); lastBattery = phone.battery; } // بطارية ≤٥٪ ميتة ولو الحفظ قال phoneDead:false
        if (Number.isFinite(num(cur.volume, NaN))) { try { snd.setVolume?.(num(cur.volume)); } catch {} game.volume = snd.volume; }
        if (typeof cur.muted === 'boolean' || cur.muted === 'true' || cur.muted === 'false') { try { snd.setMuted?.(cur.muted === true || cur.muted === 'true'); } catch {} game.muted = !!snd.muted; }
        if (cur.settings) { const before = { ...playerSettings }; playerSettings = cleanSettings(cur.settings, playerSettings); hud?.setSettings?.(playerSettings); const diff = {}; for (const k of Object.keys(playerSettings)) if (before[k] !== playerSettings[k]) diff[k] = playerSettings[k]; if (Object.keys(diff).length) { safe(() => snd.setMaxVoices?.({ low: 8, medium: 12, high: 20 }[playerSettings.quality] ?? 12)); if (!destroyed) safe(() => onSettings?.(diff, { ...playerSettings })); } } // تبنّي تبويب: partial حقيقي لا فاضي يضيّع الجودة
        if (!changed || !changed.length) { const repaired = { battery: Math.round(phone.battery*1000)/1000, phoneDead: !!phone.dead, volume: snd.volume, muted: !!snd.muted, settings: playerSettings };
          if (JSON.stringify(repaired) !== lastSavedJson) { const atR = Math.max(Date.now(), cur.at + 1); try { store?.setItem?.('touha-phone-v1', JSON.stringify({ ...repaired, at: atR })); lastSavedJson = JSON.stringify(repaired); lastSavedAt = atR; } catch {} } // حفظ أحدث ناقص يُصلح بقائمة بيضاء: موبايل ميت لا يبعث عند الإغلاق
          return; }
        // إعادة تطبيق الحقل المتغير فوق المُعتمد، وكتابة جسم مدموج لا جسم التبويب القديم كله
        if ('settings' in intended) { playerSettings = cleanSettings({ ...playerSettings, ...intended.settings }, playerSettings); hud?.setSettings?.(playerSettings); }
        if ('muted' in intended) { try { snd.setMuted?.(intended.muted); } catch {} game.muted = !!snd.muted; }
        if ('volume' in intended) { try { snd.setVolume?.(intended.volume); } catch {} game.volume = snd.volume; }
        if ('battery' in intended) { const merged = Math.max(phone.battery, intended.battery); phone.battery = merged; phone.dead = merged <= 0.05; game.battery = merged; game.phoneDead = batteryDead(phone); lastBattery = merged; } // شحن تبويبين: الأعلى يكسب لا الأقدم
        const body = { battery: Math.round(phone.battery*1000)/1000, phoneDead: !!phone.dead, volume: snd.volume, muted: !!snd.muted, settings: playerSettings, ...intended, ...( 'settings' in intended ? { settings: playerSettings } : {}), ...( 'battery' in intended ? { battery: Math.round(phone.battery * 1000) / 1000, phoneDead: !!phone.dead } : {}) };
        const json = JSON.stringify(body); if (json === lastSavedJson) return;
        const at1 = Math.max(Date.now(), cur.at + 1, lastSavedAt + 1); store?.setItem?.('touha-phone-v1', JSON.stringify({ ...body, at: at1 })); // كتابة فاشلة (quota) لا تُعلَّم محفوظة فإعادة نفس الحفظ تنجح
        lastSavedDead = body.phoneDead; lastSavedVol = body.volume; lastSavedMuted = body.muted; lastSavedSettings = JSON.stringify(body.settings); lastSavedWriteAt = Date.now();
        lastSavedJson = json; lastSavedAt = at1; return; }
      const body = localBody();
      const json = JSON.stringify(body);
      if (json === lastSavedJson) { const curBody = cur && typeof cur === 'object' ? JSON.stringify(Object.fromEntries(Object.entries(cur).filter(([k]) => k !== 'at'))) : null;
        if (curBody === json) return; /* حُذف/فُسد خارجيًا: أعد الكتابة لا كذبة dedupe */ }
      const urgent = body.phoneDead !== lastSavedDead || body.volume !== lastSavedVol || body.muted !== lastSavedMuted || JSON.stringify(body.settings) !== lastSavedSettings;
      if (!force && !urgent && Date.now() - lastSavedWriteAt < 5000) return; // أفعال صريحة تحفظ فورًا لا تضيع بالخنق // بطارية float تتغير كل sync: كتابة كل 5ث بس، والموت/الصوت فورًا
      const at2 = Math.max(Date.now(), stamp(cur?.at) + 1, lastSavedAt + 1); store?.setItem?.('touha-phone-v1', JSON.stringify({ ...body, at: at2 })); // فشل كتابة لا يبتلع إعادة المحاولة بنفس الجسم
      lastSavedDead = body.phoneDead; lastSavedVol = body.volume; lastSavedMuted = body.muted; lastSavedSettings = JSON.stringify(body.settings); lastSavedWriteAt = Date.now();
      lastSavedJson = json; lastSavedAt = at2; } catch {} }; // طابع أحدث من أي تبويب: الفعل الصريح يكسب في حقله بس

  const legacy = hideLegacy ? ['phoneBtn', 'phone', 'objective'] /* الهدف القديم والحبة فوق بعض */.map(id => doc?.getElementById?.(id)).filter(Boolean) : [];
  const legacyDisplay = legacy.map(el => el.style?.display ?? '');
  for (const el of legacy) if (el.style) el.style.display = 'none';
  let deathPending = false, pendingLedger = [], lastBattery = phone.battery, lastNeed = game.familyNeed, lastPaid = game.familyPaid, lastMoney = game.money; phone.ledger = []; const pushLedger = (label, delta) => { if (delta) phone.ledger = [...phone.ledger, { label, delta }].slice(-8); }; // آخر قيم كتبناها: تغيير المضيف يُعتمد، وNaN لحظي لا يخلق حاجة 180
  const resync = () => {
    const wasDead = batteryDead(phone), wasOpenR = phone.open;
    game.familyNeed = Math.min(1e9, Math.ceil(Math.max(0, num(game.familyNeed, lastNeed)))); lastNeed = game.familyNeed;
    game.familyPaid = Math.min(game.familyNeed, Math.floor(Math.max(0, num(game.familyPaid, lastPaid)))); lastPaid = game.familyPaid; // NaN لحظي لا يحيي طلبات مدفوعة
    if (Number.isFinite(game.money) || (typeof game.money === 'string' && game.money.trim() !== '' && Number.isFinite(+game.money)))
      game.money = Math.min(1e9, Math.floor(Math.max(0, num(game.money, 0))));
    else game.money = phone.wallet; // NaN لحظي من المضيف لا يصفّر الفلوس نهائيًا
    pendingLedger = pendingLedger.filter(x => Date.now() - x.at <= 10000); // وسم قديم لا يلوّن حركة بعدين
    if (game.money !== lastMoney) { const deltaM = game.money - lastMoney;
      if (pendingLedger.length && pendingLedger.reduce((a, x) => a + x.delta, 0) === deltaM) for (const x of pendingLedger) pushLedger(x.label, x.delta);
      else { for (const x of pendingLedger) pushLedger(x.label, x.delta); pushLedger(deltaM > 0 ? 'دخل' : 'مصروف', deltaM); } // وسم دين لا يسمّم قيد الأجرة التالي: القيود أحداث لا مطابقة صافي
      pendingLedger = []; lastMoney = game.money; } // دفتر محفظة من فرق المضيف، لا شغل عند مختار
    phone.wallet = game.money;
    phone.familyNeed = game.familyNeed - game.familyPaid;
    phone.familySentToday = game.familyPaid;
    const extBatt = resetting ? NaN : num(game.battery, NaN); // أثناء reset بطارية opts حاكمة: callback يصفّر game.battery ثم يعرض شغلانة لا يقتلها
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
  const announceDeath = () => { if (!deathPending) return; deathPending = false;
    const lost = phone.offer, lostNext = phone.nextOffer; phone.offer = null; phone.nextOffer = null; phone.dead = true; phone.open = false; // إعلان الموت يقفل فعلًا قبل callbacks، لا إعلان تاني في resync الجاي
    safe(() => onToggle?.(false));
    safe(() => toast?.('الموبايل فصل شحن 🪫 اشحنه في العربية أو البيت'));
    if (lost) safe(() => onOffer?.({ ok: false, expired: true, accepted: false, reason: 'battery_dead', offer: lost }));
    if (lostNext) safe(() => onOffer?.({ ok: false, expired: true, accepted: false, reason: 'battery_dead', offer: lostNext }));
    saveLocal(); safe(persist); };
  let acc = 0, resetting = false, wasOpen = false, lowWarned = false, lastSyncAt = null, paused = false;
  let lastAmbience = 0, lastGear = null, lastCabin = 0, urgentWarnedKey = null, lastEngineOn = null;
  const buzz = pattern => { if (playerSettings.vibration) { try { globalThis.navigator?.vibrate?.(pattern); } catch {} } }; // بوز يطفي الأجواء ويرجعها، ونقلة غيار تصوّت مرة واحدة
  let suspended = false, gestured = false, hiddenAccum = 0, suspendedSince = null, lastStaminaPct = null, lastNavObj = null, lastNavRaw = null; // إخفاء/بلور/مكالمة: إسكات فوري وبوابة على syncAudio/sfx
  const gesture = () => { if (destroyed) return; gestured = true; suspended = false;
    if (snd.unlocked !== true) safe(() => snd.unlock?.()); }; // المستمع يفضل: سياق اتقطع يرجع بأول إيماءة، بلا unlock مكرر وهو مفتوح
  const onSuspend = () => { if (destroyed || suspended) return; suspended = true; suspendedSince = Date.now();
    try { snd.stopEngine?.(); snd.setHorn?.(false); snd.stopAmbience?.(); snd.stopTransients?.(); } catch {}
    saveLocal(true, true, []); }; // حفظ يثبت قبل ما التبويب يموت
  const onResume = () => { if (destroyed || doc.hidden) return; const was = suspended; suspended = false;
    if (suspendedSince !== null) { hiddenAccum += Math.max(0, (Date.now() - suspendedSince) / 1000); suspendedSince = null; } // مدة الإخفاء تخصم بمعدل الشاشة المقفولة لا المفتوحة
    if ((was || gestured) && snd.unlocked !== true) safe(() => snd.unlock?.());
    if (was && !paused && lastAmbience > 0.01) safe(() => snd.setAmbience?.(lastAmbience)); safe(() => { if (was && !paused && hud?.hornHeld?.() > 0) snd.setHorn?.(true); }); }; // كلاكس HUD ممسوك يرجع بعد blur والصوبع ضاغط // أجواء التعليق ترجع عند الرجوع ولو المضيف change-only
  const onVisibility = () => { if (doc.hidden) onSuspend(); else onResume(); };
  const view = doc.defaultView ?? null;
  const lifecycle = [[doc, 'pointerdown', gesture], [doc, 'keydown', gesture], [doc, 'touchstart', gesture],
    [doc, 'visibilitychange', onVisibility], [doc, 'freeze', onSuspend], [doc, 'resume', onResume],
    ...(view ? [[view, 'pagehide', onSuspend], [view, 'pageshow', onResume], [view, 'blur', onSuspend], [view, 'focus', onResume]] : [])];
  for (const [t, k, f] of lifecycle) try { t.addEventListener?.(k, f); } catch {}
  const unlisten = () => { for (const [t, k, f] of lifecycle) try { t.removeEventListener?.(k, f); } catch {} };
  const audible = () => !paused && !suspended; // بوابة صوت واحدة: بلور/إخفاء لا يسرّب إشعار موبايل
  const announceTick = tick => { if (tick.promoted && phone.offer) { hud?.guardPromoted?.(phone.offer.kind + ':' + phone.offer.id); if (audible()) safe(() => snd.notify?.()); } // ترقية بانتهاء طبيعي محمية من دوسة كانت رايحة للسابق
    if (tick.expiredQueued) safe(() => onOffer?.({ ok: true, expired: true, accepted: false, queued: true, offer: tick.expiredQueued }));
    if (tick.expired) { if (audible()) safe(() => snd.sfx?.('expire')); safe(() => toast?.('العرض راح عليك ⏰')); safe(() => onOffer?.({ ok: true, expired: true, accepted: false, offer: tick.expired })); }
    if (tick.expiredPromoted) safe(() => onOffer?.({ ok: true, expired: true, accepted: false, offer: tick.expiredPromoted })); };
  let hud; try { hud = createTouhaHud({ // أزرار HUD اللمسية تُخفى تلقائيًا لو تحكم القيادة مركّب: لا ازدواج كلاكس
    doc, phone, audio: snd, onAction, onOffer, onToast: toast, phoneKey, touchButtons: touchButtons ?? !doc?.getElementById?.('touha-drive'), onBeforeSendFamily: resync, onBeforeRespond: () => { resync(); announceDeath(); if (acc > 0) { const t = tickOffer(phone, acc); acc = 0; announceTick(t); } }, hostSlot, // قبول بعد مهلة حقيقية والsync مخنوق: الزمن المتراكم يُحسم قبل القبول
    onCancelJob: () => api.cancelJob(), // زر شريط الطلب يوصل لنفس إلغاء المضيف
    onToggle(open) { wasOpen = open; safe(() => onToggle?.(open)); },
    onMuted() { game.muted = !!snd.muted; saveLocal(true, true, ['muted']); announceDeath(); safe(persist); }, // تبنّي بطارية ميتة من تبويب آخر يُعلن فورًا
    onVolume(v) { game.volume = v; saveLocal(true, true, ['volume']); announceDeath(); safe(persist); },
    settings: playerSettings,
    onSettings(partial) { playerSettings = cleanSettings({ ...playerSettings, ...partial }, playerSettings); saveLocal(true, true, [{ settings: Object.keys(partial ?? {}) }]); announceDeath(); const cleanPartial = {}; for (const k of Object.keys(partial ?? {})) if (k in playerSettings) cleanPartial[k] = playerSettings[k]; safe(() => snd.setMaxVoices?.({ low: 8, medium: 12, high: 20 }[playerSettings.quality] ?? 12)); safe(() => onSettings?.(cleanPartial, { ...playerSettings })); }, // جودة = سقف أصوات فعلي // partial معقّم زي all: المضيف لا يطبق قيمة مختلفة عن الشريحة
    onSendFamily(r) {
      if (!r.ok) { safe(() => toast?.(r.message ?? 'مش مكفي دلوقتي')); return; }
      const sent = Math.min(Math.max(0, num(r.sent, 0)), game.familyNeed - game.familyPaid, game.money);
      if (sent <= 0) return;
      game.money -= sent; pushLedger('طلبات البيت', -sent); lastMoney = game.money; // دلتا لا كتابة مطلقة: لا طمس رصيد أُضيف أثناء callback
      game.familyPaid += sent;
      phone.wallet = game.money; phone.familySentToday = game.familyPaid;
      phone.familyNeed = game.familyNeed - game.familyPaid;
      safe(persist); safe(refreshHUD);
      safe(() => toast?.('بعت طلبات البيت 🏠 البيت بيدعيلك'));
    },
  }); } catch { unlisten(); legacy.forEach((el, i) => { if (el.style) el.style.display = legacyDisplay[i]; }); if (ownAudio) { try { snd.close?.(); } catch {} } return deadApi('hud_failed'); } // فشل بناء HUD لا يرمي ولا يسيب القديم مخفيًا
  if (!hud.ok) { unlisten(); legacy.forEach((el, i) => { if (el.style) el.style.display = legacyDisplay[i]; }); if (ownAudio) snd.close?.(); return deadApi(hud.reason ?? 'hud_failed'); }

  const api = {
    ok: true, phone, audio: snd, hud,
    // مزامنة رخيصة: المضيف ينادي كل فريم، والتنفيذ الفعلي ≤6 مرات/ثانية.
    setPaused(v) { if (destroyed) return false; const nextPaused = v === 'false' ? false : !!v; if (nextPaused === paused) return paused; paused = nextPaused; lastSyncAt = null; acc = 0; hud?.setPaused?.(paused); if (paused) { try { snd.stopEngine?.(); snd.setHorn?.(false); snd.stopAmbience?.(); snd.stopTransients?.(); } catch {} } else if (!suspended && lastAmbience > 0.01) { try { snd.setAmbience?.(lastAmbience); } catch {} } return paused; }, // فك بوز برمجي والتبويب مخفي لا يصحّي الشارع, // بوز: لا أجواء ولا صوت مجدول ورا القائمة، وفكه يرجع مستوى الشارع // frame({paused}) كل فريم: إعادة التطبيق كانت تصفّر المتراكم فتتجمد العروض والبطارية للأبد؛ بانر/شريط مخفيان في البوز
    sync(dt) {
      if (destroyed || paused) return false;
      if (dt === undefined) { const now = (globalThis.performance?.now?.() ?? Date.now()) / 1000; dt = lastSyncAt === null ? 0 : Math.max(0, now - lastSyncAt); lastSyncAt = now; } // بلا وسيط: زمن حقيقي داخلي، فقصّ dt المضيف (.05) لا يطوّل مهلة العروض
      else lastSyncAt = (globalThis.performance?.now?.() ?? Date.now()) / 1000; // خلط sync(dt) وsync() لا يضاعف الزمن
      acc += dt === Infinity ? 3600 : Math.min(Math.max(Number.isFinite(dt) ? dt : 0, 0), 3600); // Infinity سقف لا تجميد عروض // زمن حقيقي: عرض خلفية التبويب ينتهي بمهلته فعلًا
      if (acc < 1 / 6) return false;
      const elapsed = acc; acc = 0;
      resync(); announceDeath(); // إعلان الموت الخارجي هنا مرة واحدة
      const openPre = phone.open, deadPre = batteryDead(phone); // لقطة بعد الإعلان: التحول لا يُحسب مرتين // موت خارجي قبل الخطوة: إعلان واحد فوري، لا انتهاء طبيعي كاذب
      const extMuted = game.muted === true || game.muted === 'true' ? true : game.muted === false || game.muted === 'false' ? false : null;
      if (extMuted !== null && extMuted !== !!snd.muted) { try { snd.setMuted?.(extMuted); } catch {} } // كتم خارجي يُعتمد ولو نصي
      const extVol = num(game.volume, NaN);
      if (Number.isFinite(extVol) && Math.abs(extVol - (snd.volume ?? extVol)) > 1e-9) { try { snd.setVolume?.(extVol); } catch {} }
      if (game.passenger && typeof game.passenger === 'object') {
        const name = typeof game.passenger.name === 'string' ? [...game.passenger.name].slice(0,40).join('') : 'راكب'; // اسم بلا سقف كان يدخل مفتاح رسم JSON كل مزامنة
        const dest = typeof game.passenger.dest === 'string' ? [...game.passenger.dest].slice(0,40).join('') : 'مشوار';
        phone.job.text = game.phase === 'dropoff' ? `معاك ${name} رايح ${dest}` : `راكب: ${name} رايح ${dest}`;
        phone.job.fare = Math.max(0, Math.round(num(game.fare, 0)));
      } else { phone.job.text = 'مفيش شغلانة دلوقتي'; phone.job.fare = 0; }
      // ترتيب زمني: العروض تعيش لحد لحظة موت البطارية بالضبط، فخطوة كبيرة
      // تساوي تقسيمها — عرض ينتهي قبل الموت ينتهي طبيعي، والباقي يموت معاها.
      const openRate = phone.open ? 0.00035 : 0.00005;
      const hiddenAvail = hiddenAccum + (suspendedSince !== null ? Math.max(0, (Date.now() - suspendedSince) / 1000) : 0);
      let hiddenLeft = Math.min(elapsed, hiddenAvail);
      const consumeHidden = sec => { if (sec <= hiddenAccum) hiddenAccum -= sec;
        else { const rest = hiddenAvail - sec; hiddenAccum = 0; suspendedSince = suspendedSince !== null ? Date.now() - Math.max(0, rest) * 1000 : null; } };
      const drainFor = sec => { const h = Math.min(sec, hiddenLeft); if (h > 0) { drainBattery(phone, h, { screenOn: false }); consumeHidden(h); hiddenLeft -= h; }
        if (sec > h) drainBattery(phone, sec - h, { screenOn: phone.open }); }; // الجزء المخفي بمعدل مقفول ولو اللوحة كانت مفتوحة قبل الإخفاء
      const chargeAboveLatch = phone.battery - 0.05;
      const deathIn = batteryDead(phone) || chargeAboveLatch <= 0 ? Infinity
        : chargeAboveLatch <= hiddenLeft * 0.00005 ? chargeAboveLatch / 0.00005
        : hiddenLeft + (chargeAboveLatch - hiddenLeft * 0.00005) / openRate;
      const first = Math.min(elapsed, deathIn);
      announceTick(tickOffer(phone, first)); if (destroyed) return false; /* destroy من onOffer: لا خصم بطارية بعد التدمير */ { const o = phone.offer; const k = o ? o.kind + ':' + o.id : null; if (o && o.expiresIn <= 5 && o.expiresIn > 0 && urgentWarnedKey !== k) { urgentWarnedKey = k; if (audible()) safe(() => snd.sfx?.('lowBattery')); buzz(60); } if (!o) urgentWarnedKey = null; } // إنذار أخير صوت+اهتزاز مرة، لا نبض بصري بس في دوشة الشارع
      const openBefore = openPre, deadBefore = deadPre; // تحول خارجي (بطارية صفر من المضيف) يُلقط كتحول
      drainFor(first); if (elapsed > first) drainFor(elapsed - first); // خطوة كبيرة تساوي تقسيمها، والعروض تنتهي بزمنها الحقيقي
      if (phone.battery <= 0.2 && phone.battery > 0.05 && !batteryDead(phone) && !lowWarned) { lowWarned = true; if (audible()) safe(() => snd.sfx?.('lowBattery')); safe(() => toast?.('بطارية الموبايل قربت تخلص 🪫 اشحنه في العربية أو البيت')); } // تحذير قبل الموت لا بعده
      if (phone.battery > 0.25) lowWarned = false; // بطارية الخلفية لا تموت من غياب طويل واحد
      game.battery = phone.battery; game.phoneDead = batteryDead(phone); lastBattery = phone.battery;
      if (!deadBefore && batteryDead(phone)) deathPending = true;
      if (openBefore && !phone.open && batteryDead(phone)) deathPending = true;
      announceDeath(); saveLocal(); announceDeath();
      wasOpen = phone.open;
      return hud.update();
    },
    charge(seconds) { // شحن في العربية/البيت: فوق ٥٪ الموبايل يرجع يفتح
      if (destroyed) return 0;
      resync(); announceDeath(); // موت خارجي يُعلن قبل الإحياء، لا توست فصل بعد الشحن
      if (!(seconds === Infinity || (Number.isFinite(num(seconds, NaN)) && num(seconds, NaN) > 0))) return phone.battery; // شحن صفر/NaN لا يحفظ بلا شحن
      const wasDeadC = batteryDead(phone); const b = chargeBattery(phone, seconds); if (wasDeadC && !batteryDead(phone) && audible()) safe(() => snd.sfx?.('success')); // إحياء بالشحن لا يعدي صامت
      game.battery = phone.battery; game.phoneDead = batteryDead(phone); lastBattery = phone.battery;
      saveLocal(true, true, ['battery', 'phoneDead']); announceDeath(); safe(persist); hud.notifyChanged(); return phone.battery; // تبويب تاني قتلها أثناء الشحن: القيمة الحقيقية لا المحسوبة
    },
    chargeTo(target) { // شحن لنسبة صريحة عند البنزينة/البيت: charge(30) من صفر = ٦٪ بس، فالمثال القديم كان مضلّلًا
      if (destroyed) return 0;
      resync(); announceDeath(); // بطارية المضيف الحالية أولًا: موت خارجي بلا sync كان يخلي chargeTo يحسب من قيمة قديمة فيرجع بلا شحن أو يهبط تحت اللاتش
      const t = target === Infinity ? 1 : clamp01(target); if (!(t > phone.battery)) return phone.battery; // chargeTo(Infinity) شحن كامل زي charge(Infinity)
      return api.charge((t - phone.battery) / 0.002); // مفكوك من الكائن لا يرمي
    },
    setJobStage(stage) { if (destroyed) return { ok: false, reason: 'destroyed' }; const prevStage = phone.activeJob?.stage ?? 'pickup'; const r = setJobStage(phone, stage); if (r.ok && (stage === 'done' || stage === 'cancelled')) { phone.nav = null; hud.resetConfirms?.(); } if (r.ok && jobSounds !== false && audible() && prevStage !== stage) { if (stage === 'dropoff') safe(() => snd.sfx?.('passengerIn')); else if (stage === 'done') safe(() => snd.sfx?.('fare')); } if (r.ok) hud.notifyChanged(); return r; }, // ركوب/قبض يصوّتان من النداء القائم، مرة عند التحول بس // طلب خلص: الخريطة لا تفضل موجّهة لهدفه // pickup→dropoff→done/cancelled
    restoreJob(job) { if (destroyed) return { ok: false, reason: 'destroyed' }; const r = restoreJob(phone, job); if (r.ok) hud.notifyChanged(); return r; }, // مشوار مستعاد: بطاقة وإلغاء وأصوات مراحل حية
    reset(opts = {}) { // لعبة جديدة عند المضيف: لا بطارية ميتة/كتم موروث من جلسة سابقة على نفس المتصفح
      if (destroyed) return { ok: false, reason: 'destroyed' };
      const o = (opts && typeof opts === 'object') ? opts : {};
      try { store?.removeItem?.('touha-phone-v1'); } catch {} lastSavedJson = ''; lastSavedAt = Math.max(lastSavedAt, Date.now()); // طابع رتيب: تبويب قديم لا يحيي حفظ ما قبل الريسيت
      const wasOpenReset = phone.open, lostOffer = phone.offer, lostNext = phone.nextOffer, lostJob = phone.activeJob;
      acc = 0; lastSyncAt = null; hiddenAccum = 0; if (suspendedSince !== null) suspendedSince = Date.now(); urgentWarnedKey = null; lastNavObj = null; lastStaminaPct = null; phone.battery = clamp01(o.battery ?? 0.82); // إنذار عرض لعبة قديمة لا يبلع إنذار نفس id في الجديدة // زمن متراكم قبل الريسيت لا يخصم من عرض بعده
      phone.dead = phone.battery <= 0.05; phone.open = false; // سطر لوحده: تعليق كان بيبلع القفل واللاتش
      phone.offer = null; phone.nextOffer = null; phone.activeJob = null; phone.unread = { messages: 0, delivery: 0, family: 0 }; phone.inbox = {}; phone.history = { messages: [], delivery: [], family: [] }; phone.ledger = []; phone.nav = null; phone.job = { kind: 'taxi', text: 'مفيش شغلانة دلوقتي', fare: 0 }; phone.familySentToday = 0; phone.lastRolloverDay = null; phone.rolloverDays = []; lastMoney = game.money; /* لعبة جديدة لا تورث مفتاح يوم */ pendingLedger = [];
      if (o.volume !== undefined) { try { snd.setVolume?.(o.volume); } catch {} game.volume = snd.volume; }
      try { snd.stopEngine?.(); snd.setHorn?.(false); snd.setAmbience?.(0); snd.stopTransients?.(); snd.setCabin?.(0); } catch {} lastAmbience = 0; lastGear = null; lastCabin = 0; // موتور/كلاكس/أجواء/أصوات مجدولة اللعبة القديمة لا تعيش في الجديدة
      try { snd.setMuted?.(o.muted === true || o.muted === 'true'); } catch {} game.muted = !!snd.muted; // لعبة جديدة بلا كتم موروث إلا لو المضيف طلبه صراحة؛ reset('false') لا يكتم
      game.battery = phone.battery; game.phoneDead = batteryDead(phone); lastBattery = phone.battery; lowWarned = false; deathPending = false;
      paused = false; acc = 0; lastSyncAt = null; hud?.setPaused?.(false); // reset لعبة جديدة لا يورث بوزًا: mount يصفّر paused عنده فالشريحة كلها تتفق
      resetting = true;
      if (wasOpenReset) safe(() => onToggle?.(false)); // تصفير قبل callbacks: عرض جديد من callback يعيش لا يُمسح
      if (lostOffer) safe(() => onOffer?.({ ok: false, expired: true, accepted: false, reason: 'reset', offer: lostOffer }));
      if (lostNext) safe(() => onOffer?.({ ok: false, expired: true, accepted: false, reason: 'reset', offer: lostNext }));
      if (lostJob) safe(() => onOffer?.({ ok: false, expired: true, accepted: false, reason: 'reset', offer: lostJob }));
      resetting = false; if (destroyed) return { ok: false, reason: 'destroyed' }; // destroy من callback: لا resync/save بعد التدمير
      game.battery = phone.battery; game.phoneDead = batteryDead(phone); lastBattery = phone.battery; // بطارية reset({battery}) هي الحاكمة: callback يصفّر game.battery لا يقتل موبايل اللعبة الجديدة
      hud.resetConfirms?.(); // تأكيد إلغاء/إرسال مسلّح من اللعبة القديمة لا يحسم بضغطة واحدة في الجديدة
      resync(); // محفظة/حاجة اللعبة الجديدة فورًا، لا قيم قديمة لحد أول sync
      // عقد الريسيت: المضيف يضبط فلوس/حاجة اللعبة الجديدة قبل reset() فتُعتمد هنا، وأول أجرة بعدها تدخل الدفتر لا تُبتلع
      game.battery = phone.battery; game.phoneDead = batteryDead(phone); lastBattery = phone.battery;
      saveLocal(true, false); safe(persist); hud.notifyChanged(); return { ok: true, battery: phone.battery }; // reset لا يتبنى حفظ تبويب تاني: لعبة جديدة ببطارية ميتة موروثة
    },
    rolloverDay(need, dayKey = null) { // يوم جديد عند المضيف أولًا حتى لا تطمسه المزامنة
      if (destroyed) return { ok: false, reason: 'destroyed' };
      if (need !== undefined && (!Number.isFinite(num(need, NaN)) || num(need, NaN) < 0)) return { ok: false, reason: 'bad_need' }; // NaN/سالب لا يحيي يوم مدفوع ولا يصفّره مجانًا
      const seenDays = [...new Set([...(Array.isArray(phone.rolloverDays) ? phone.rolloverDays.map(String) : []), ...(phone.lastRolloverDay != null ? [String(phone.lastRolloverDay)] : [])])];
      if (dayKey !== null && dayKey !== undefined && seenDays.includes(String(dayKey)))
        return { ok: true, duplicate: true, familyNeed: game.familyNeed }; // رجوع ساعة d2→d1→d2 لا يحيي مدفوعًا
      if (dayKey !== null && dayKey !== undefined) { phone.lastRolloverDay = String(dayKey); phone.rolloverDays = [...seenDays, String(dayKey)].slice(-31); }
      game.familyNeed = Math.min(1e9, Math.max(0, Math.ceil(num(need, game.familyNeed)))); // ceil زي التركيب/المزامنة: تقريب مختلف كان يغيّر الحاجة جنيهًا
      game.familyPaid = 0; lastPaid = 0; resync(); announceDeath(); // موت خارجي قبل اليوم الجديد يتبلّغ لا يستنى sync
      if (phone.inbox) delete phone.inbox.family; if (phone.unread) phone.unread.family = 0; if (phone.history) phone.history.family = []; hud.resetConfirms?.(); hud.notifyChanged(); // رسالة وسجل وتأكيد إرسال امبارح لا يعيشوا ليوم جديد
      safe(persist); return { ok: true, familyNeed: game.familyNeed };
    },
    offer(offer) { // المضيف يعرض شغلانة/دليفري بمهلة، والقبول/الرفض يرجع عبر onOffer
      if (destroyed) return { ok: false, reason: 'destroyed' };
      if (paused) return { ok: false, reason: 'paused' }; // بوز: لا عرض ولا صوت ورا القائمة
      resync(); announceDeath(); // موت خارجي قبل أي sync: يبلّغ ولا بانر على موبايل ميت
      const shownBefore = phone.offer ? phone.offer.kind + ':' + phone.offer.id : null;
      const r = setOffer(phone, offer);
      if (r.expiredQueued) safe(() => onOffer?.({ ok: true, expired: true, accepted: false, queued: true, offer: r.expiredQueued }));
      if (r.expired) safe(() => onOffer?.({ ok: true, expired: true, accepted: false, offer: r.expired })); // حالي منتهي بلا tick انتهى فورًا ويُبلَّغ
      if (r.promoted) hud?.guardPromoted?.(r.promoted.kind + ':' + r.promoted.id);
      if (r.ok) { const shownNow = phone.offer ? phone.offer.kind + ':' + phone.offer.id : null;
        if (audible() && !batteryDead(phone) && shownNow && shownNow !== shownBefore) { safe(() => snd.notify?.('offer')); buzz([80, 40, 80]); } // عرض ظهر بالترقية يصوّت أيًا كان المسار، لا ورا البوز
        hud.notifyChanged(); }
      return r;
    },
    notify(channel, text = null) {
      if (destroyed) return { ok: false, reason: 'destroyed' };
      if (paused) return { ok: false, reason: 'paused' };
      resync(); announceDeath();
      const r = notify(phone, channel, text);
      if (r.ok) { if (audible() && !batteryDead(phone)) { safe(() => snd.notify?.(channel === 'family' ? 'family' : 'message')); if (typeof text === 'string' && text && !(phone.open && phone.app === channel)) safe(() => toast?.(`${channel === 'family' ? '🏠 البيت' : channel === 'delivery' ? '🛵 دليفري' : '💬 رسالة'}: ${[...text].slice(0, 60).join('')}`)); } hud.notifyChanged(); } // رسالة ورا البوز تتسجل بلا صوت
      return r;
    },
    setNav(nav) { if (destroyed) return false; if (!nav || typeof nav !== 'object') { if (phone.nav) { phone.nav = null; hud.notifyChanged(); } return true; }
      const distM = Number.isFinite(num(nav.distM, NaN)) && num(nav.distM) >= 0 ? Math.min(1e6, num(nav.distM)) : undefined;
      const bearingDeg = Number.isFinite(num(nav.relativeBearingDeg, NaN)) ? num(nav.relativeBearingDeg) : Number.isFinite(num(nav.bearingDeg, NaN)) ? num(nav.bearingDeg) : undefined; // NaN نسبي لا يحجب bearing صالح // bearing نسبي لاتجاه العربية/الشاشة: 0=قدام
      const prev = phone.nav;
      if (prev && prev === lastNavObj && nav.label === lastNavRaw) { // نفس الهدف كل فريم: تحديث صامت، ومزامنة 6/ثانية تلتقط المسافة/الاتجاه
        prev.distM = distM; prev.bearingDeg = bearingDeg;
        return true; }
      const rawLabel = typeof nav.label === 'string' ? nav.label.trim() : '';
      const next = { label: rawLabel ? (rawLabel.length <= 40 ? rawLabel : [...rawLabel].slice(0, 40).join('')) : 'الهدف', distM, bearingDeg };
      phone.nav = next; lastNavObj = next; lastNavRaw = nav.label;
      if (!prev || prev.label !== next.label) hud.notifyChanged(); // هدف جديد/تسمية جديدة بس ترسم فورًا؛ المسافة والدرجة لا تفرضان رندر فوق سقف المزامنة
      return true; }, // سطر عند المضيف: touha.setNav({label,distM,bearingDeg})
    ledger(label, delta, opts = null) { if (destroyed) return false; const d = Math.round(num(delta, NaN)); if (!Number.isFinite(d) || !d) return false; const lab = typeof label === 'string' && label.trim() ? [...label.trim()].slice(0, 30).join('') : null; if (!lab) return false; if (opts && opts.cash === false) { pushLedger(lab, d); hud.notifyChanged(); return true; } pendingLedger = [...pendingLedger, { label: lab, delta: d, at: Date.now() }].slice(-8); return true; }, // دين غير نقدي قيد فوري لا وسم ينتظر حركة فلوس لن تأتي // طابور وسوم يعيش 10ث بس // تسمية حركات الفلوس الجاية (بنزين/أجرة)
    cancelJob() { if (destroyed || !phone.activeJob) return { ok: false, reason: 'no_job' }; const job = phone.activeJob; phone.activeJob = null; phone.nav = null; safe(() => onOffer?.({ ok: true, cancelled: true, accepted: false, offer: job })); safe(() => toast?.('لغيت الطلب ❌')); hud.resetConfirms?.(); hud.notifyChanged(); return { ok: true, cancelled: true, offer: job }; }, // غلطة قبول لا تفسد الوردية: إلغاء صريح يبلّغ المضيف
    setStamina(v){ if (destroyed) return false; lastStaminaPct = Number.isFinite(v) ? Math.round(Math.min(1, Math.max(0, v)) * 100) : null; return hud.setStamina?.(v); },
    get settings(){ return { ...playerSettings }; },
    setSettings(partial){ if (destroyed || !partial || typeof partial !== 'object') return false;
      playerSettings = cleanSettings({ ...playerSettings, ...partial }, playerSettings); hud.setSettings?.(playerSettings);
      saveLocal(true, true, [{ settings: Object.keys(partial) }]); announceDeath(); if (destroyed) return false; const cleanPartial = {}; // تبنّي حفظ قاتل يُعلن فورًا
      for (const k of Object.keys(partial)) if (k in playerSettings) cleanPartial[k] = playerSettings[k]; safe(() => snd.setMaxVoices?.({ low: 8, medium: 12, high: 20 }[playerSettings.quality] ?? 12)); safe(() => onSettings?.(cleanPartial, { ...playerSettings })); return { ...playerSettings }; },
    sfx(name){ return destroyed || paused || suspended ? false : !!snd.sfx?.(name); },
    step(...a){ return destroyed || paused || suspended ? false : !!snd.step?.(...a); }, // خطوات البطل ببوابة التعليق زي باقي الصوت // صوت ورا قائمة الإيقاف ضد تصميم البوز // أحداث: crash/success/lowFuel/buy/expire/click/lowBattery/brake/starter/gear/belt/key
    setAmbience(level){ if (destroyed) return false; lastAmbience = clamp01(level); return paused || suspended ? true : !!snd.setAmbience?.(lastAmbience); }, // تعليق: تخزين مستوى بس // أجواء شارع 0..1: البوز يطفيها ويحفظ مستواها للرجوع
    trafficHorn(o){ return destroyed || paused || suspended ? false : !!snd.trafficHorn?.(o); }, // لا كلاكس مرور في الخلفية // كلاكس مرور بعيد {dist,pan}
    setCabin(v){ if (destroyed) return false; lastCabin = v === true ? 1 : v === false ? 0 : clamp01(v); try { return snd.setCabin?.(lastCabin) ?? lastCabin; } catch { return false; } }, // 1 جوه العربية، 0 على الرجلين
    stopTransients(){ return destroyed ? false : (snd.stopTransients?.() ?? false); },
    event(name){ return destroyed || paused || suspended || !['passengerIn','fare','fuelStart','fuelDone','door','indicator'].includes(name) ? false : name === 'door' ? !!snd.door?.() : name === 'indicator' ? !!snd.indicator?.() : !!snd.sfx?.(name); }, // باب/إشارة جاهزان ومختبَران: يوصلان للمضيف لا كود ميت // أحداث بلا نداء قائم: تموين/قبض صريح عند المضيف
    syncAudio(a = {}) { // كل فريم عند المضيف: موتور/كلاكس مستمر من صوت توحة وحده
      if (destroyed || !a || typeof a !== 'object') return false;
      if (suspended) { if (Number.isFinite(a.ambience)) lastAmbience = clamp01(a.ambience); const gr = (typeof a.gear === 'number' || (typeof a.gear === 'string' && a.gear.trim() !== '')) ? Number(a.gear) : NaN; if (Number.isFinite(gr)) lastGear = Math.min(5, Math.max(-1, Math.trunc(gr))); if (a.cabin !== undefined) lastCabin = a.cabin === true ? 1 : a.cabin === false ? 0 : clamp01(a.cabin); return false; } // تسجيل أثناء التعليق: نقلة خلفية لا ترن عند الرجوع
      if (Number.isFinite(a.ambience)) lastAmbience = clamp01(a.ambience); // حتى في البوز: فكه يرجع آخر مستوى شارع
      const gearRaw = (typeof a.gear === 'number' || (typeof a.gear === 'string' && a.gear.trim() !== '')) ? Number(a.gear) : NaN; if (paused) { if (Number.isFinite(gearRaw)) lastGear = Math.min(5, Math.max(-1, Math.trunc(gearRaw))); return false; } // نقلة أثناء البوز لا ترن بعد الفك
      let ok = false; const gear = Number.isFinite(gearRaw) ? Math.min(5, Math.max(-1, Math.trunc(gearRaw))) : null;
      if (a.cabin !== undefined) { lastCabin = a.cabin === true ? 1 : a.cabin === false ? 0 : clamp01(a.cabin); try { snd.setCabin?.(lastCabin); } catch {} }
      try { if (a.engineOn === true && lastEngineOn === false) safe(() => snd.sfx?.('starter')); if (a.engineOn !== undefined) lastEngineOn = !!a.engineOn; if (a.engineOn === false) ok = !!snd.stopEngine?.() || true; else if (Number.isFinite(a.rpm)) ok = !!snd.setEngine?.(a.rpm, a.load, { gear }); } catch {} // مارش عند انتقال التشغيل بس // engineOn:false يسكّت الموتور فورًا لا زنّة سلانسيه على الرجلين
      if (gear !== null && lastGear !== null && gear !== lastGear && a.engineOn !== false && a.gearSound !== false) safe(() => snd.sfx?.('gear')); // نقلة حقيقية تصوّت مرة، أول قراءة لا
      if (gear !== null) lastGear = gear;
      try { if (typeof a.hornHeld === 'boolean') ok = !!snd.setHorn?.(a.hornHeld) || ok; } catch {}
      try { if (Number.isFinite(a.ambience)) ok = !!snd.setAmbience?.(lastAmbience) || ok; } catch {} // أجواء من نفس نداء الفريم
      if (Number.isFinite(a.stamina)) { const pct = Math.round(Math.min(1, Math.max(0, a.stamina)) * 100);
        if (pct !== lastStaminaPct) { lastStaminaPct = pct; hud.setStamina?.(a.stamina); } } // شريط تعب بلا كتابة DOM لنفس النسبة
      return ok;
    },
    destroy() {
      if (destroyed) return; destroyed = true; const openD = phone.open, offerD = phone.offer, nextD = phone.nextOffer; saveLocal(true, true, []); // قفل تبويب قديم لا يكتب فوق شحن تبويب تاني
      phone.open = openD; phone.offer = offerD; phone.nextOffer = nextD; // تبنّي حفظ أحدث لا يبلع إعلان القفل/العروض عند التدمير
      unlisten(); // teardown قبل الإعلانات: إعادة تركيب داخل onOffer لا تصطدم ببقايا HUD
      const openX = phone.open, offerX = phone.offer, nextX = phone.nextOffer, jobX = phone.activeJob;
      phone.open = false; phone.offer = null; phone.nextOffer = null; phone.activeJob = null; phone.nav = null;
      hud.destroy();
      try { snd.stopEngine?.(); snd.setHorn?.(false); snd.setAmbience?.(0); snd.stopTransients?.(); snd.setCabin?.(0); } catch {}
      if (ownAudio) snd.close?.();
      legacy.forEach((el, i) => { if (el.style && el.style.display === 'none') el.style.display = legacyDisplay[i]; }); // استعادة قبل callbacks: إعادة تركيب داخل onOffer تخفيها تاني لا تُطمس
      if (openX) safe(() => onToggle?.(false));
      if (offerX) safe(() => onOffer?.({ ok:false, expired:true, accepted:false, reason:'destroyed', offer: offerX }));
      if (nextX) safe(() => onOffer?.({ ok:false, expired:true, accepted:false, reason:'destroyed', offer: nextX }));
      if (jobX) safe(() => onOffer?.({ ok:false, expired:true, accepted:false, reason:'destroyed', offer: jobX }));
    },
  };
  return api;
}
