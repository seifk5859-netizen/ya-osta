// أصوات إجرائية بالكامل بـ WebAudio — صفر ملفات صوت، صفر نماذج خارجية.
// جولة 48 (أمر سيف seq249: الأصوات عقيمة): إعادة بناء من الأول — ضجيج إجرائي
// جولة 49: أصوات قصيرة قابلة للإيقاف عند البوز/التدمير، غيارات وحجب كابينة.
// مشترك + فلاتر وتشبع ونبض احتراق للموتور، كلاكس بفورمانت، أجواء شارع،
// كلاكسات مرور بعيدة، خطوات بسطح، باب بمزلاج، نقود معدنية، فرامل ومارش وفتيس.
// كل عقدة إضافية كشف ميزة: متصفح/محاكاة بلا buffer/panner/shaper يرجع لمسار
// المذبذب القديم بلا كسر عقد. يبدأ فقط بعد إيماءة. سقف أصوات موسيقية حسب الجودة (low:8/medium:12/high:20؛ LFO/ضجيج مساعد خارج العدّ).
import { PASSENGER_VOICE_OPTIONS, planPassengerVoice } from './passenger-voice.mjs';
/** Guarded HTMLMediaElement.play (r199 seq994 log: «play() interrupted
 *  by pause()» + «element has no supported sources»). Never call play
 *  on an element with no src/currentSrc and no <source> child — that
 *  rejection is guaranteed noise. AbortError (a pause()/load() raced
 *  the play request) is swallowed: it is the expected outcome of
 *  stopping, not a failure. Every other rejection is reported through
 *  onError so real failures still reach the log. Returns a promise of
 *  true only when playback actually started. */
export async function playMediaSafely(el, onError = null) {
  if (!el || typeof el.play !== 'function') return false;
  const src = el.currentSrc || el.src || '';
  let hasSourceChild = false;
  try { hasSourceChild = !!(el.querySelector && el.querySelector('source[src]')); } catch {}
  if (!src && !hasSourceChild) return false; // no supported sources: do not even ask
  try { await el.play(); return true; }
  catch (e) {
    if (e && e.name === 'AbortError') return false; // interrupted by pause: expected
    try { onError?.(e); } catch {}
    return false;
  }
}
const clamp01 = v => v === Infinity || (typeof v === 'string' && v.trim() !== '' && +v === Infinity) ? 1 : v === -Infinity || (typeof v === 'string' && v.trim() !== '' && +v === -Infinity) ? 0 : Math.min(1, Math.max(0, Number.isFinite(v) ? v : (typeof v === 'string' && v.trim() !== '' && Number.isFinite(+v) ? +v : 0))); // r60: Infinity ممتلئ زي clamp01 الموبايل، لا حجم يصمت/أجواء تقف/كابينة تفتح
/* r349 مستويات معلنة مطابقة للفعلية: موتور سلانسيه .090 وحمل .070 ولفات .018، كلاكس نبضة .185 وممسوك .140، غماز .20/.17 وجسم .070، راديو باص 0.42. صفر ملفات، كلها مولّدة، والقياس هارنس لا سماع جهاز. */
export const AUDIO_LEVELS = Object.freeze({
  engineIdle: 0.090, engineLoad: 0.070, engineRpm: 0.018,
  hornPulse: 0.185, hornHeld: 0.140, /* r332 ممسوك بذروة النبضة نفسها: 0.160 ذروته 0.497 فوق النبضة 0.426 رغم كسب أقل */ /* r330 ممسوك كان أضعف RMS من النبضة وبbarely فوق الموتور */ /* r247 بوقان في فلتر مشترك ذروتهما 2.42x الكسب: 0.17 ذروة0.528 أعلى من النبضة0.426 */ /* r231 ممسوك بوقين في كسب واحد: 0.22 ذروته 0.499 أعلى من النبضة +3.6dB ويضخ الكمبريسور مع راديو وموتور */ /* r229 ممسوك كان +1.6dB بس فوق دعسة كاملة */
  indicatorOn: 0.20, indicatorOff: 0.17, /* r330 طقة غماز كانت بذروة الكلاكس */ /* r275 غماز مدفون 7-10dB تحت دعسة كاملة */ indicatorBody: 0.070, /* r256 غماز كان ذروة -23dB وRMS -35dB فمدفون تحت الموتور */ /* r229 طقة الغماز كانت تحت الموتور 13dB بغلاف أسي وباندباس ضيق */
  radioBus: 0.42 /* r319 راديو كان أعلى من الموتور 3.4-6.3dB بمحاكاة DSP، نزل ~3.4dB تحت الموتور فعلًا */, /* r280 راديو كان يساوي الكلاكس RMS ويعلو على السلانسيه 5.6dB وأخبار ذروتها 0.322 تضخ الكمبريسور */ /* r229 باص 0.5 دفن الراديو 10-19dB تحت الموتور */
});
export function createAudioEngine(opts = {}) {
  const { volume = 0.8 } = (opts && typeof opts === 'object') ? opts : {};
  let maxVoices = Math.min(32, Math.max(1, Math.floor(Number.isFinite(opts?.maxVoices) ? opts.maxVoices : (typeof opts?.maxVoices==='string' && opts.maxVoices.trim() !== '' && Number.isFinite(+opts.maxVoices) ? +opts.maxVoices : 12))));
  let ctx = null, master = null, compNode = null, outside = null, outsideGain = null, resumePending = false, resumePendingAt = 0, noiseFailAt = -1e9, active = 0, muted = false, unlocked = false, generation = 0;
  let engine = null, engineWatch = null, lastEngineCall = 0, crankUntil = 0; // مارش شغال: نغمة الموتور تستنى اللقطة لا تزنّ فوق الكرنك
  let noiseBuf = null, ambience = null, ambienceLevel = 0, cabin = 0; // بفر مشترك + أجواء واحدة + حجب كابينة 0..1
  const transients = new Set(); // كل نغمة/دفقة قصيرة مسجلة: بوز/تدمير يوقفها لا ترن ورا القائمة
  let hornNode = null, hornWatch = null, hornCapped = false, hornWant = false, hornHeldSince = 0, ambTailUntil = 0, ambRetry205 = null, fading = 0, hornPulse = 0, hornPulseUntil = 0, pendingHorn = 0; // ختم زمني بصلاحية 1.5ث // تلاشي محسوب في السقف ولو active اتخصم // لاتش سقف: نداء كل فريم لا يعيد كلاكس عالق // كلاكس مستمر: عقدة واحدة طول الضغط // عقدة موتور واحدة + watchdog ضد زنّ الخلفية
  let visHandler242 = null; // r242 مستمع إخفاء لكل نسخة محرك
  let lastToneStop = null;
  let radioStation = 'off', radioTimer = null, radioStep = 0, radioPaused = false, radioResume351 = false, /* r352 استئناف راديو يحفظ خطوته بلا وشوشة تنقّل */ curTag = null, ambTimer = null, radioStatic = null, footSide = 1;
  let passengerVoiceUntil310 = 0; let passengerDuckTimer314 = null; let radioBus = null, radioTuneUntil = 0, radioNotes = 0; const RADIO_BUS_GAIN = AUDIO_LEVELS.radioBus; // r226 راديو 0.5 لا ينافس الموتور
  const lastAt = { horn: -9, notify: -9, cash: -9, step: -9, door: -9, doorOpen: -9, doorClose: -9, sfx: -9, traffic: -9, brake: -9, starter: -9 }; // خنق ضد التكديس والقص
  let level = (!(typeof volume === 'number' || (typeof volume === 'string' && volume.trim() !== '')) || Number.isNaN(+volume)) ? 0.8 : clamp01(volume); // true/null/نص فارغ فاسد لا يصمّت اللعبة

  function stopTransients() {
    // r77 لا لاتش راديو هنا: الكتم/حجم صفر/مكالمة كانوا يقتلون الراديو للأبد بعد الفك؛ البوز في wire يضبط setRadioPaused صراحة وبوابة ready توقف النغمات أثناء الكتم
    let stopped = 0;
    for (const e of [...transients]) if (e.stop()) stopped += 1;
    hornPulse = 0; hornPulseUntil = 0; crankUntil = 0; pendingHorn = 0; lastAt.step = -9; passengerVoiceUntil310 = 0; if (passengerDuckTimer314) { clearTimeout(passengerDuckTimer314); passengerDuckTimer314 = null; } try { applyDuck349(0.04); } catch {} /* r349 إيقاف معاينة كان يرجّع طبقات الموتور مخفّضة أو يكسر داكينج كلاكس */ /* r343 إيقاف معاينة بدري كان يسيب outside مخفضًا للأبد */ /* r314 إيقاف معاينة راكب بدري كان يسيب حفرة راديو لنهايتها المجدولة */ if (hornPulseDuck270) { clearTimeout(hornPulseDuck270); hornPulseDuck270 = null; if (!hornNode && !hornWant) duckForHorn269(false); } /* r310 إيقاف عابرين أثناء نبضة كان يترك الميكس مخفّضًا بلا كلاكس */ // r65: بوز/مكالمة لا يبعث نبضة كلاكس بعد الرجوع // مارش اتقطع ببوز/كتم/مكالمة: قفل الكرنك لا يؤخر موتور ما بعد الفك
    if (stopped > 0) for (const k in lastAt) lastAt[k] = -9; // صوت اتقطع: ختم خنقه لا ياكل الضغطة الجاية (كان مبلوعًا في تعليق)
    if (hornWant && !hornNode && !hornCapped) setHorn(true); // سقف فضي بالإيقاف الصريح: كلاكس ممسوك/أجواء معلّقة يعيدان المحاولة لا صمت للأبد
    else if (ambienceLevel > 0.01 && !ambience && !hornNode) setAmbienceInner(ambienceLevel);
    return stopped;
  }
  function registerTransient(src, nodes, tag343 = null, soft343 = false) {
    const e = { gen: generation, done: false, tag: tag343 ?? curTag, soft: !!soft343, /* r343 وسوم حماية السقف كانت ميتة: tone/burst لا يمرران tag وsoft لا تُسند */
      finish(retryHorn = true, keepNodes = false) { if (e.done) return false; e.done = true; transients.delete(e);
        if (e.gen === generation) { active = Math.max(0, active - 1);
          if (retryHorn && hornWant && !hornNode && !hornCapped) setHorn(true); if (retryHorn && ambienceLevel > 0.01 && !ambience && !hornNode) setAmbienceInner(ambienceLevel); }
        const disc = () => { for (const n of nodes) { try { n?.disconnect?.(); } catch {} } };
        if (keepNodes) { const tm = setTimeout(disc, 12); tm?.unref?.(); } else disc();
        return true; },
      stop() { if (e.done) return false;
        if (ctx?.state === 'running') { const gNode = nodes.find(n => typeof GainNode !== 'undefined' && n instanceof GainNode) || nodes.filter(n => n?.gain?.setTargetAtTime).at(-1); /* r229 find كان يلتقط gain الفلتر فالتلاشي ميت وطقة قطع عند البوز */
          if (gNode) { try { gNode.gain.cancelScheduledValues?.(ctx.currentTime); gNode.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.002); src.stop(ctx.currentTime + 0.008);
            return e.finish(true, true); /* r79 إيقاف راديو: كلاكس مستني يعيد المحاولة */ } catch {} } }
        try { src.stop(ctx?.currentTime ?? 0); } catch { try { src.stop(); } catch {} }
        return e.finish(true); } }; // r79 زي stopTransients
    transients.add(e); active += 1; return e;
  }
  function resumeCtx(mine) { if (resumePending && Date.now() - resumePendingAt < 1000) return; resumePending = true; resumePendingAt = Date.now(); const genR = generation; // r69 resume معلّق بلا رد: إعادة بعد ثانية لا صمت دائم
    try { const pr = mine.resume(); if (pr?.then) pr.then(() => { if (genR !== generation) return; resumePending = false; if (mine !== ctx) return; unlocked = ctx?.state === 'running'; if (unlocked) { if (ambienceLevel > 0.01) setAmbienceInner(ambienceLevel); if (pendingHorn) { const fresh = Date.now() - pendingHorn < 1500; pendingHorn = 0; if (fresh) api.horn(); } if (hornWant && !hornNode && !hornCapped) setHorn(true); } }).catch(() => { if (genR === generation) resumePending = false; if (mine === ctx) unlocked = false; }); else resumePending = false; } catch { resumePending = false; } }
  function ensure() { // يُستدعى من unlock فقط (إيماءة مستخدم): لا جدولة أصوات قديمة قبل الفتح
    try {
      if (ctx && ctx.state !== 'closed') {
        if (ctx.state === 'suspended' || ctx.state === 'interrupted')
          resumeCtx(ctx);
        unlocked = ctx.state === 'running'; if (unlocked && ambienceLevel > 0.01) setAmbienceInner(ambienceLevel); return unlocked; // لا كذب: معلّق يعني مش مفتوح
      }
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC(); generation += 1; resumePending = false; noiseFailAt = -1e9; active = 0; fading = 0; duckState280 = null; passengerVoiceUntil310 = 0; if (passengerDuckTimer314) { clearTimeout(passengerDuckTimer314); passengerDuckTimer314 = null; } /* r314 زمن معاينة راكب بسياق قديم كان يقتلها ساعة بعد إعادة الفتح */ if (hornPulseDuck270) { clearTimeout(hornPulseDuck270); hornPulseDuck270 = null; } /* r291 إغلاق خارجي أثناء نبضة كان يورّث حالة داكينج فأول كلاكس بعد إعادة الفتح بلا داكينج */ /* commentSwallow142 r69 التعليق السطري كان يبلع تصفير حالة السياق الميت فسياق جديد يرث عقد موتور/كلاكس/أجواء من سياق مقفول ونبضة/كرنك قدام */ hornPulse = 0; hornPulseUntil = 0; crankUntil = 0; hornHeldSince = 0; engine = null; hornNode = null; noiseBuf = null; ambience = null; radioBus = null; /* r269 سياق جديد لا يرث سقف كلاكس منتهيًا */ radioTuneUntil = 0; transients.clear(); hornCapped = false; if (engineWatch) { clearInterval(engineWatch); engineWatch = null; }
      if (hornWatch) { clearTimeout(hornWatch); hornWatch = null; } if (ambTimer) { clearTimeout(ambTimer); ambTimer = null; } if (ambRetry205) { clearTimeout(ambRetry205); ambRetry205 = null; } if (radioTimer) { clearInterval(radioTimer); radioTimer = null; } radioStatic = null; /* r250 إعادة فتح بعد إغلاق خارجي كانت تسرّب مؤقّتات وتقتل الوشوشة للأبد */ // مؤقّت سياق ميت لا يقتل كلاكس السياق الجديد
      for (const k in lastAt) lastAt[k] = -9; // أختام خنق السياق القديم لا تصمّت الجديد
      { const mine = ctx; try { mine.addEventListener?.('statechange', () => { if (mine !== ctx) return; unlocked = ctx?.state === 'running'; if (!unlocked) { hornWant = false; hornCapped = false; hornHeldSince = 0; pendingHorn = 0; stopHornInner(); /* r343 لاتش سقف كان يعدي المقاطعة فيقتل أول ضغطة بعد الرجوع */ /* r326 مقاطعة سياق>10ث كانت تقتل كلاكس الرجوع عكس التعليق */ stopTransients(); } else { if (ambienceLevel > 0.01) setAmbienceInner(ambienceLevel); if (pendingHorn) { const fresh = Date.now() - pendingHorn < 1500; pendingHorn = 0; if (fresh) api.horn(); } if (hornWant && !hornNode && !hornCapped) setHorn(true); } }); } catch {} } // r73 مقاطعة مكالمة تصفّر رغبة الكلاكس: صوبع اترفع أثناءها لا يزن بعد الرجوع، وفريم المضيف يعيد التأكيد لو لسه ممسوك
      try { if (visHandler242) globalThis.document?.removeEventListener?.('visibilitychange', visHandler242); visHandler242 = () => { if (globalThis.document.hidden) { hornWant = false; hornCapped = false; hornHeldSince = 0; stopHornInner(); /* r343 */ /* r326 إخفاء طويل لا يورث سقف كلاكس */ stopTransients(); stopEngine(); stopAmbienceInner(); if (radioTimer) { clearInterval(radioTimer); radioTimer = null; } } else { if (ambienceLevel > 0.01 && !muted && level > 0) setAmbienceInner(ambienceLevel); if (radioStation !== 'off' && !radioTimer && !radioPaused) { const st302 = radioStation; radioStation = 'off'; radioResume351 = true; try { api.setRadio(st302); } catch {} } /* r352 إظهار تبويب يكمل الجملة */ } }; /* r302 راديو كان يموت للأبد بعد إخفاء/إظهار التبويب: مؤقته يُقتل عند الإخفاء ولا يُبنى عند الإظهار فمحطة مختارة صامتة لحد تبديلها يدويًا */ /* r300 إخفاء التبويب كان يسيب موتور وأجواء وراديو يرنوا للأبد */ globalThis.document?.addEventListener?.('visibilitychange', visHandler242); } catch {} /* r242 مستمع إخفاء عالمي كان مربوطًا بأول محرك للأبد فإعادة التركيب بلا حماية */ /* r219 أحداث عالقة في تبويب مخفي: مؤقتات مخنوقة وAudioContext شغال */ master = ctx.createGain();
      master.gain.value = muted ? 0 : level;
      try { radioBus = ctx.createGain(); radioBus.gain.value = RADIO_BUS_GAIN; radioBus.connect(master); } catch { radioBus = null; } // r205 فشل الباص يرجع التوصيل المباشر بـmaster
      try { if (!ctx.createDynamicsCompressor) throw 0; // محدِّد: تكديس الأصوات لا يقصّ؛ رميه لا يقتل الصوت كله
        const comp = ctx.createDynamicsCompressor(); compNode = comp; let hpOk220 = false; // r66 يُفصل عند close
        comp.threshold.value = -6; comp.ratio.value = 20; /* r332 ليميتر حقيقي: كمبريسور -4.5/14 كان يقص عند التكديس */ /* r224 كمبريسور -9/20 كان ميكس دائم يخفض 3.7dB ويضخ مع كل نغمة */ /* r214 الكمبريسور كان يشتغل على الموتور لوحده في دعسة كاملة فيسحق تباين الحمل والكلاكس فوقه */ comp.knee.value = 2; comp.attack.value = 0.001; /* r332 */ comp.release.value = 0.14; /* r219 ليميتر حقيقي لا كمبريسور يسحق الموتور */ try { const hp217 = ctx.createBiquadFilter(); hp217.type = 'highpass'; hp217.frequency.value = 28; /* r231 هاي-باس 40 كان ياكل أساسي سلانسيه 30Hz ‏-6.2dB */ /* r224 هاي-باس 60 كان يخفض أساسي سلانسيه 30Hz بنحو 12dB */ hp217.Q.value = 0.7; master.disconnect(); master.connect(hp217); hp217.connect(comp); hpOk220 = true; } catch {} /* r219 هاي-باس 60 */ if (!hpOk220) master.connect(comp); comp.connect(ctx.destination); /* r220 توصيل ماستر مزدوج كان +6dB وقصّ/ضخ ليميتر دائم ويلغي الهاي-باس */
      } catch { master.connect(ctx.destination); }
      try { outside = ctx.createBiquadFilter(); outside.type = 'lowpass'; outside.Q.value = 0.4;
        outside.frequency.value = 18000 * Math.pow(0.12, cabin) /* r275 لو-باس خارجي 900Hz مع كسب مخنوق دفن الشارع */;
        outsideGain = ctx.createGain(); outsideGain.gain.value = 1 - cabin * 0.35;
        outside.connect(outsideGain); outsideGain.connect(master);
      } catch { outside = null; outsideGain = null; } // باص خارجي واحد: كابينة تكتم الشارع لا كلاكس اللاعب/الموبايل
      if (ctx.state === 'suspended' || ctx.state === 'interrupted') resumeCtx(ctx); // r66 حارس in-flight
      unlocked = ctx.state === 'running';
      if (unlocked && ambienceLevel > 0.01) setAmbienceInner(ambienceLevel);
      if (unlocked) { if (ambienceLevel > 0.01) setAmbienceInner(ambienceLevel); if (hornWant && !hornNode && !hornCapped) setHorn(true); } // كلاكس مضغوط قبل أول فتح يبدأ عند الفتح
      if (radioStation !== 'off' && !radioTimer) { const st252 = radioStation; radioStation = 'off'; radioResume351 = true; try { api.setRadio(st252); } catch {} } /* r352 */ /* r252 راديو كان يموت للأبد بعد إعادة فتح السياق وaudible تكذب */
      return unlocked;
    } catch { try { ctx?.close?.()?.catch?.(() => {}); } catch {} ctx = null; master = null; radioBus = null; outside = null; /* r270 فشل فتح كان يسيب radioBus وهميًا */ outsideGain = null; engine = null; hornNode = null; ambience = null; noiseBuf = null; transients.clear(); compNode = null; unlocked = false; active = 0; fading = 0; if (hornWatch) { clearTimeout(hornWatch); hornWatch = null; } if (engineWatch) { clearInterval(engineWatch); engineWatch = null; } return false; } // فشل إعادة فتح لا يكذب unlocked/hornOn
  }

  function tone({ freq = 440, freqEnd = null, type = 'sine', dur = 0.2, gain = 0.2, delay = 0, pan = null, outside: isOutside = false, sustain = false, formant = null, priority = false, detune = 0, radio = false, decayTo = 0, tag = null }) { /* r242 decayTo: نغمة راديو تهبط لجزء من كسبها لا لصفر فلا تُدفن */
    if (muted || level <= 0 || globalThis.document?.hidden || !unlocked || !ctx || ctx.state !== 'running' || (active + fading >= maxVoices + (priority === true ? 6 : priority === 'soft' ? 2 : 0))) return false; /* r332 نغمة كانت تهرب من إخفاء التبويب وحجم صفر لأن tone لا يفحص hidden/level */ // r65: هامش سلامة +6 محجوز (r83): soft+2 وكلاكس2 وخبطة2 معًا لا يصمّت أحدهما الآخر // أولوية سلامة تتجاوز بسقف محدود +2 لا بلا حد تتجاوز سقفًا مالئه غير الأجواء // معلّق: لا جدولة تنفجر عند الاستئناف
    const t0 = ctx.currentTime + delay;
    let osc = null, g = null, entry = null;
    try {
      osc = ctx.createOscillator(); g = ctx.createGain();
      osc.type = type;
      if (detune) { try { osc.detune.value = detune; } catch {} } // r127 انحراف سنتات اختياري: سماعة راديو مش مذبذب معمل
      osc.frequency.setValueAtTime(freq, t0);
      if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0); // هجوم 4ms: لا طقطقة بدء
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.004);
      if (sustain && dur > 0.08) { g.gain.setValueAtTime(Math.max(0.0002, gain), t0 + dur - 0.04); } // كلاكس/مارش يفضل حاضرًا لآخره لا نفخة متلاشية
      else if (decayTo > 0 && dur > 0.08) { g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * decayTo), t0 + dur - 0.04); g.gain.setValueAtTime(Math.max(0.0002, gain * decayTo), t0 + dur - 0.04); } /* r242 غلاف راديو كان يهبط أسيًا لصفر فRMS الليد -39dB تحت السلانسيه */
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      let oscOut = osc;
      if (formant) { try { const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = formant; bp.Q.value = 0.55; osc.connect(bp); oscOut = bp; } catch {} }
      oscOut.connect(g);
      let out = g;
      if (pan !== null && ctx.createStereoPanner) { try { const pn = ctx.createStereoPanner(); pn.pan.value = Number.isFinite(pan) ? Math.min(1, Math.max(-1, pan)) : 0; g.connect(pn); out = pn; } catch {} }
      if (radio && !radioBus) { try { const fg324 = ctx.createGain(); fg324.gain.value = RADIO_BUS_GAIN * duckFactor349('radio') /* r349 */; out.connect(fg324); fg324.connect(master); out = fg324; } catch { out.connect(master); } } else out.connect(isOutside && outside ? outside : (radio && radioBus ? radioBus : master)); /* r324 فشل باص الراديو كان يوصّل مباشرة بكسب وحدة أعلى 7.54dB وبلا داكينج */
      entry = registerTransient(osc, [osc, oscOut, g, out], tag, priority === 'soft'); /* r343 */
      osc.onended = () => entry.finish(); // صوت فضي: كلاكس ممسوك يبدأ بلا نداء جديد
      osc.start(t0); osc.stop(t0 + dur + 0.02);
      lastToneStop = () => entry.stop(); return true;
    } catch {
      if (entry) entry.finish(false);
      try { osc?.disconnect?.(); } catch {} try { g?.disconnect?.(); } catch {}
      return false;
    }
  }

  // ضجيج إجرائي: بفر 1.2ث وردي تقريبي (ترشيح قطب واحد أثناء الملء) يُبنى مرة
  // واحدة لكل سياق ويُشارك. غياب createBuffer يرجع null والمسارات القديمة تكمل.
  function noise() {
    if (noiseBuf) return noiseBuf;
    if (Date.now() - noiseFailAt < 5000) return null; // r69 فشل بفر لا يُعاد كل فريم
    try {
      if (!ctx?.createBuffer || !ctx?.createBufferSource) return null;
      const rate = ctx.sampleRate || 44100, len = Math.floor(rate * 1.2);
      const fade = Math.min(4096, len >> 3);
      const buf = ctx.createBuffer(1, len, rate), ch = buf.getChannelData(0);
      const extra = new Float32Array(fade);
      let lp = 0, peak = 0;
      for (let i = 0; i < len + fade; i++) { const w = Math.random() * 2 - 1; lp += 0.28 * (w - lp); const v = lp * 2.4; if (i < len) ch[i] = v; else extra[i - len] = v; peak = Math.max(peak, Math.abs(v)); }
      const norm = peak > 0.9 ? 0.9 / peak : 1;
      for (let i = 0; i < len; i++) ch[i] *= norm;
      for (let i = 0; i < fade; i++) { const t = i / fade; ch[i] = ch[i] * t + extra[i] * norm * (1 - t); } // استمرارية لوب: رأس يذوب في ما بعد النهاية لا قفزة
      noiseBuf = buf; return buf;
    } catch { noiseFailAt = Date.now(); return null; }
  }
  // دفقة ضجيج مفلترة بصوت واحد محسوب في السقف. false لو مفيش buffer/سقف مليان.
  function burst({ dur = 0.15, gain = 0.15, type = 'lowpass', freq = 800, freqEnd = null, q = 0.7, delay = 0, pan = null, outside: isOutside = false, sustain = false, priority = false, radio = false, decayTo = 0, tag = null } = {}) { /* r280 غلاف أسي لصفر كان يقتل RMS بعامل0.26 فأصوات مدفونة 14-35dB */
    if (!ready() || active + fading >= maxVoices + (priority === true ? 6 : priority === 'soft' ? 2 : 0)) return false;
    const buf = noise(); if (!buf) return false;
    const t0 = ctx.currentTime + delay;
    let src = null, f = null, g = null, entry = null;
    try {
      src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      src.playbackRate.value = 0.85 + Math.random() * 0.3; // كل دفقة مختلفة: لا تكرار آلي
      f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
      f.frequency.setValueAtTime(freq, t0);
      if (freqEnd) f.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), t0 + dur);
      g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + Math.min(0.012, dur * 0.3));
      if (sustain && dur > 0.08) g.gain.setValueAtTime(Math.max(0.0002, gain), t0 + dur - 0.04); else if (decayTo > 0 && dur > 0.08) g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * decayTo), t0 + dur * 0.7);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g);
      let out = g;
      if (pan !== null && ctx.createStereoPanner) { try { const pn = ctx.createStereoPanner(); pn.pan.value = Number.isFinite(pan) ? Math.min(1, Math.max(-1, pan)) : 0; g.connect(pn); out = pn; } catch { out = g; } } // r76 panner رامٍ لا يقتل الدفقة كلها
      if (radio && !radioBus) { try { const fg324 = ctx.createGain(); fg324.gain.value = RADIO_BUS_GAIN * duckFactor349('radio') /* r349 */; out.connect(fg324); fg324.connect(master); out = fg324; } catch { out.connect(master); } } else out.connect(isOutside && outside ? outside : (radio && radioBus ? radioBus : master)); /* r324 وشوشة/دفقات راديو بلا باص بنفس كسب الباص والداكينج */
      entry = registerTransient(src, [src, f, g, out], tag, priority === 'soft'); /* r343 */
      src.onended = () => entry.finish();
      src.start(t0, Math.random() * 0.8); src.stop(t0 + dur + 0.02);
      return true;
    } catch {
      if (entry) entry.finish(false);
      try { src?.disconnect?.(); } catch {} try { f?.disconnect?.(); } catch {} try { g?.disconnect?.(); } catch {}
      return false;
    }
  }

  const ready = () => !muted && level > 0 && unlocked && ctx && ctx.state === 'running' && !globalThis.document?.hidden; /* r330 أجواء/أصوات كانت تنبعث في تبويب مخفي عبر مسار API المباشر */ // حجم صفر = صمت لا يختم خنق
  function cool(key, gap) { if (!ready()) return false; // الختم عند النجاح بس: كتم/تعليق لا يبلع الصوت الجاي
    return (ctx.currentTime - (lastAt[key] ?? -9)) >= gap; } // مفتاح sfx:* جديد لا NaN يقتل الصوت
  const stamp = key => { lastAt[key] = ctx?.currentTime ?? 0; };
  function fadeTimer(fin, ms, stopAt) { if (typeof setTimeout !== 'function') return; const gen = generation; let tries247 = 0; const tick = () => { if (gen !== generation) return; if (ctx?.state === 'closed') { fin(); return; } if (ctx && ctx.state !== 'running') { if (++tries247 > 40) { tries247 = 0; } /* r343 تنفيذ fin بعد تعليق طويل كان يحرر السقف والموتور/الكلاكس لسه هيرنوا بره السقف */ /* r247 استطلاع بلا سقف طول مكالمة معلقة */ setTimeout(tick, 250)?.unref?.(); return; } if (ctx && ctx.currentTime < stopAt) { setTimeout(tick, 60)?.unref?.(); return; } fin(); }; setTimeout(tick, ms)?.unref?.(); } // تلاشي بزمن السياق: تجميد مكالمة لا يحرّر سقفًا لسه هيرن عند الرجوع
  function stopEngine() {
    if (engineWatch) { clearInterval(engineWatch); engineWatch = null; }
    if (!engine) return false;
    const e = engine; engine = null;
    if (ctx && ctx.state && ctx.state !== 'running') { try { e.osc.stop(); e.sub?.stop(); e.lfo?.stop(); e.rough?.stop(); e.noiseSrc?.stop(); } catch {}
      try { e.osc.disconnect(); e.sub?.disconnect(); e.subGain?.disconnect(); e.filter?.disconnect(); e.shaper?.disconnect(); e.g.disconnect(); e.lfo?.disconnect(); e.depth?.disconnect(); e.noiseSrc?.disconnect(); e.noiseFilter?.disconnect(); e.noiseGain?.disconnect(); e.roadFilter?.disconnect(); e.roadGain?.disconnect(); e.rough?.disconnect(); e.rdepth?.disconnect(); e.intakeFilter?.disconnect(); e.intakeGain?.disconnect(); e.barkFilter?.disconnect(); e.barkGain?.disconnect(); } catch {}
      if (e.gen === generation) active = Math.max(0, active - (e.voices ?? 2)); return true; }
    try { for (const n340 of [e.g,e.noiseGain,e.roadGain,e.intakeGain,e.barkGain,e.depth]) n340?.gain.cancelScheduledValues?.(ctx.currentTime); /* r342 سبايك مجدول t+0.14 كان يلغي تلاشي الإيقاف ويبعث الموتور بعد البوز/الإخفاء */ e.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05); e.noiseGain?.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05); e.roadGain?.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05); e.intakeGain?.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05); e.barkGain?.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05); e.depth?.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05); } catch {} // عادم يتلاشى مع المذبذبين لا قطع مفاجئ
    try { e.osc.stop(ctx.currentTime + 0.25); e.sub?.stop(ctx.currentTime + 0.25); e.lfo?.stop(ctx.currentTime + 0.25); e.rough?.stop(ctx.currentTime + 0.25); e.noiseSrc?.stop(ctx.currentTime + 0.25); } catch {}
    if (e.gen === generation) { active = Math.max(0, active - (e.voices ?? 2)); fading += (e.voices ?? 2); // موتور مذبذبان: يُحسب صوتين في السقف // تلاشي 0.25ث محسوب: دورات سريعة لا تكدّس فوق السقف
      let done = false; const gen = generation; const fin = () => { if (!done) { done = true; if (gen === generation) { fading = Math.max(0, fading - (e.voices ?? 2)); if (hornWant && !hornNode && !hornCapped) setHorn(true); if (ambienceLevel > 0.01 && !ambience && !hornNode) setAmbienceInner(ambienceLevel); } } }; // سقف فضي: كلاكس ممسوك يبدأ وأجواء مطرودة ترجع
      e.osc.onended = () => { fin(); try { e.osc.disconnect(); e.sub?.disconnect(); e.subGain?.disconnect(); e.filter.disconnect(); e.shaper?.disconnect(); e.g.disconnect(); e.lfo?.disconnect(); e.depth?.disconnect(); e.noiseSrc?.disconnect(); e.noiseFilter?.disconnect(); e.noiseGain?.disconnect(); e.roadFilter?.disconnect(); e.roadGain?.disconnect(); e.rough?.disconnect(); e.rdepth?.disconnect(); e.intakeFilter?.disconnect(); e.intakeGain?.disconnect(); e.barkFilter?.disconnect(); e.barkGain?.disconnect(); } catch {} };
      fadeTimer(fin, 300, ctx.currentTime + 0.25); }
    return true;
  }

  let duckState280 = null;
  function duckFactor349(bus) { const pass349 = !!(ctx && ctx.currentTime < passengerVoiceUntil310); if (bus === 'radio') return Math.min(1, duckState280 ? 0.39 : 1, pass349 ? 0.30 : 1 /* r354 داكينج راكب معكوس: راديو -14.9dB وموتور -6.9dB فالمعاينة مدفونة بالموتور */ /* r353 كلام راكب فوق أخبار بنفس التيمبر SNR 3-6dB بس: داكينج راديو أعمق */); if (bus === 'outside') return Math.min(1, duckState280 ? 0.4 : 1, pass349 ? 0.30 : 1); return Math.min(1, duckState280 ? 0.5 : 1, pass349 ? 0.30 : 1); /* r354 توحيد داكينج راكب حول -10dB */ } /* r349 مالك داكينج واحد: عامل كل باص = min(كلاكس، راكب) */
  function applyDuck349(tau = 0.04) { if (!ctx) return; const dk349 = duckFactor349('engine');
    try { if (radioBus) { radioBus.gain.cancelScheduledValues?.(ctx.currentTime); radioBus.gain.setTargetAtTime(RADIO_BUS_GAIN * duckFactor349('radio'), ctx.currentTime, tau); } } catch {}
    try { if (engine?.g) { engine.g.gain.cancelScheduledValues?.(ctx.currentTime); engine.g.gain.setTargetAtTime((engine.baseGain269 ?? engine.g.gain.value) * dk349, ctx.currentTime, tau); }
      const b349 = engine?.bases291; if (b349) { engine.barkGain?.gain.cancelScheduledValues?.(ctx.currentTime); engine.intakeGain?.gain.cancelScheduledValues?.(ctx.currentTime); engine.noiseGain?.gain.cancelScheduledValues?.(ctx.currentTime); engine.roadGain?.gain.cancelScheduledValues?.(ctx.currentTime); engine.depth?.gain.cancelScheduledValues?.(ctx.currentTime);
        engine.barkGain?.gain.setTargetAtTime(b349.bark * dk349 * (1 - cabin * 0.35) * b349.dist, ctx.currentTime, tau); engine.intakeGain?.gain.setTargetAtTime(b349.intake * dk349 * (1 - cabin * 0.5) * b349.dist, ctx.currentTime, tau); engine.noiseGain?.gain.setTargetAtTime(b349.noise * dk349 * (1 - cabin * 0.35) * b349.dist, ctx.currentTime, tau); engine.roadGain?.gain.setTargetAtTime(b349.road * dk349 * (1 - cabin * 0.45) * b349.dist, ctx.currentTime, tau); engine.depth?.gain.setTargetAtTime((engine.depthBase291 ?? 0) * dk349, ctx.currentTime, tau); } } catch {}
    try { if (outsideGain) { outsideGain.gain.cancelScheduledValues?.(ctx.currentTime); outsideGain.gain.setTargetAtTime((1 - cabin * 0.35) * duckFactor349('outside'), ctx.currentTime, tau); } } catch {} }
  function duckForHorn269(on269) { if (duckState280 === on269) return; duckState280 = on269; /* r280 داكينج idempotent فعلًا لا 3 setTargetAtTime كل فريم */ // r269 داكينج: الكلاكس كان +1.3dB بس فوق دعسة كاملة ومساوي للميكس مع راديو
    const tau291 = on269 ? 0.003 : 0.04; /* r310 تحرر داكينج أسرع: حفرة 320ms بعد سكوت النبضة */ /* r291 هجوم 10ms كان يسيب أول 30ms من الكلاكس فوق ميكس شبه كامل وقمته في 8ms */
    applyDuck349(tau291); } /* r349 فك كلاكس أثناء راكب كان يرجّع الموتور والأجواء كاملين فوقه */
  let hornPulseDuck270 = null; function duckForHorn270Pulse() { duckForHorn269(true); if (hornPulseDuck270) clearTimeout(hornPulseDuck270); hornPulseDuck270 = setTimeout(() => { hornPulseDuck270 = null; if (!hornNode && !hornWant) duckForHorn269(false); }, 460); hornPulseDuck270?.unref?.(); /* r310 فك داكينج النبضة عند نهايتها لا بعدها */ } /* r270 فك داكينج النبضة بعد 0.5ث ما لم يمسك كلاكس */
  function stopHornInner() {
    if (!hornPulseDuck270) duckForHorn269(false); /* r280 نبضة كلاكس: setHorn(false) كل فريم كان يفك الداكينج فورًا فترن النبضة بلا داكينج و180 حدث أتمتة/فريم */
    if (hornWatch) { clearTimeout(hornWatch); hornWatch = null; }
    if (!hornNode) { if (!hornWant && ambienceLevel > 0.01 && !ambience) setAmbienceInner(ambienceLevel); return false; } // r80 سقف 10ث أوقف الكلاكس والأجواء مطرودة، ورفع الصوبع بعدها كان يرجع هنا فلا ترجع الأجواء للأبد
    const h = hornNode; hornNode = null;
    if (ctx && ctx.state && ctx.state !== 'running') { try { h.a.stop(); h.b?.stop(); } catch {}
      try { h.a.disconnect(); h.b?.disconnect(); h.bp?.disconnect(); h.bp2?.disconnect(); h.g2?.disconnect(); h.g.disconnect(); } catch {}
      if (h.gen === generation) active = Math.max(0, active - h.voices); return true; }
    try { h.g.gain.cancelScheduledValues?.(ctx.currentTime); h.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.03); } catch {} /* r342 */
    try { h.a.stop(ctx.currentTime + 0.15); h.b?.stop(ctx.currentTime + 0.15); } catch {}
    if (h.gen === generation) { active = Math.max(0, active - h.voices); fading += h.voices;
      let done = false; const gen = generation; const fin = () => { if (!done) { done = true; if (gen === generation) { fading = Math.max(0, fading - h.voices); if (hornWant && !hornNode && !hornCapped) setHorn(true); if (!hornWant && ambienceLevel > 0.01 && !ambience) setAmbienceInner(ambienceLevel); } } }; // تلاشي الكلاكس كان يحجز رجوع الأجواء فتموت للأبد عند مضيف change-only
      h.a.onended = () => { fin(); try { h.a.disconnect(); h.b?.disconnect(); h.bp?.disconnect(); h.bp2?.disconnect(); h.g2?.disconnect(); h.g.disconnect(); } catch {} };
      fadeTimer(fin, 200, ctx.currentTime + 0.15); } if (!hornWant && ambienceLevel > 0.01) setAmbienceInner(ambienceLevel); // كلاكس طرد الأجواء: ترجع بعد رفعه
    return true;
  }
  function stopAmbienceInner(evict = false) {
    if (ambRetry205 && !evict) { clearTimeout(ambRetry205); ambRetry205 = null; } /* r247 مؤقت رجوع أجواء كان يعبر الإغلاق ويطلق في سياق جديد */
    if (ambTimer) { clearTimeout(ambTimer); ambTimer = null; }
    if (!ambience) return false;
    const a = ambience; ambience = null;
    if (ctx && ctx.state && ctx.state !== 'running') { try { a.src.stop(); a.lfo.stop(); } catch {}
      try { a.src.disconnect(); a.f.disconnect(); a.g.disconnect(); a.lfo.disconnect(); a.depth.disconnect(); a.mf?.disconnect(); a.mg?.disconnect(); a.mdepth?.disconnect(); } catch {}
      if (a.gen === generation) active = Math.max(0, active - 1); return true; }
    if (evict) ambTailUntil = Date.now() + 650; // r85 ذيل مطرود يرن 0.6ث: إعادة إنشاء فوقه مصدران؛ إيقاف مقصود/حجم يرجع فورًا
    try { for (const n340 of [a.g,a.depth,a.mg,a.mdepth]) n340?.gain.cancelScheduledValues?.(ctx.currentTime); a.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.2); a.depth?.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.2); a.mg?.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.2); a.mdepth?.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.2); } catch {} // عمق LFO ينزل معها: لا ضجيج متبقٍّ ورا البوز ثم طقة قطع
    try { a.src.stop(ctx.currentTime + 0.6); a.lfo.stop(ctx.currentTime + 0.6); } catch {}
    if (a.gen === generation) { active = Math.max(0, active - 1); if (!evict) fading += 1; // طرد أولوية: تلاشي الأجواء الهادئ لا يحجز مكان crash/كلاكس
      let done = false; const gen = generation;
      const fin = () => { if (!done) { done = true; if (gen === generation && !evict) { fading = Math.max(0, fading - 1); if (hornWant && !hornNode && !hornCapped) setHorn(true); else if (ambienceLevel > 0.01 && !ambience && !hornNode) setAmbienceInner(ambienceLevel); } } }; // تلاشي خلص: أجواء مطلوبة ترجع لا تموت عند سقف ضيق
      a.src.onended = () => { fin(); try { a.src.disconnect(); a.f.disconnect(); a.g.disconnect(); a.lfo.disconnect(); a.depth.disconnect(); a.mf?.disconnect(); a.mg?.disconnect(); a.mdepth?.disconnect(); } catch {} };
      fadeTimer(fin, 700, ctx.currentTime + 0.6); }
    return true;
  }
  function setAmbienceInner(level01 = 0) {
    const lv = clamp01(level01); ambienceLevel = lv;
    if (lv <= 0.01) return stopAmbienceInner();
    if (!ready()) return false; // المستوى محفوظ: فك كتم/حجم/فتح يعيده
    let made = null;
    try {
      if (!ambience) {
        const buf = noise(); if (!buf) { if (!ambRetry205) { ambRetry205 = setTimeout(() => { ambRetry205 = null; if (ambienceLevel > 0.01 && !ambience) setAmbienceInner(ambienceLevel); }, 5100); ambRetry205?.unref?.(); } return false; } /* r310 فشل بفر ضجيج مرة كان يقتل الأجواء للأبد */ if (active + fading >= maxVoices) return false; if (Date.now() < ambTailUntil) { if (!ambRetry205) ambRetry205 = setTimeout(() => { ambRetry205 = null; if (ambienceLevel > 0.01 && !ambience) setAmbienceInner(ambienceLevel); }, ambTailUntil - Date.now() + 10); return false; } // r207 أجواء مطرودة كانت تموت للأبد عند مضيف change-only // r85 لا مصدر ثانٍ فوق ذيل الأول
        const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.playbackRate.value = 0.6;
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 380; f.Q.value = 0.4;
        const g = ctx.createGain(); g.gain.value = 0.0001;
        const lfo = ctx.createOscillator(), depth = ctx.createGain();
        lfo.type = 'sine'; lfo.frequency.value = 0.07; depth.gain.value = 0.006;
        src.connect(f); f.connect(g); g.connect(outside ?? master);
        lfo.connect(depth); depth.connect(g.gain);
        made = { src, f, g, lfo, depth, gen: generation };
        // r127 طبقة همهمة مدينة (مرور بعيد/أصوات شارع مكتومة) من نفس المصدر:
        // باندباس وسطي بموجة عكسية من نفس LFO فالشارع يتنفس طبقتين لا همهمة
        // واحدة مسطحة. اختيارية وفشلها لا يقتل الأجواء، وجزء من صوتها الواحد.
        try { const mf = ctx.createBiquadFilter(); mf.type = 'bandpass'; mf.frequency.value = 1100; mf.Q.value = 0.45;
          const mg = ctx.createGain(); mg.gain.value = 0.0001;
          const mdepth = ctx.createGain(); mdepth.gain.value = -0.003;
          src.connect(mf); mf.connect(mg); mg.connect(outside ?? master);
          lfo.connect(mdepth); mdepth.connect(mg.gain);
          made.mf = mf; made.mg = mg; made.mdepth = mdepth;
        } catch {}
        src.start(); lfo.start(); ambience = made; active += 1; // لا زومبي: الحفظ بعد نجاح البدء بس
        /* عربية تعدي بعيد كل 7-14ث: وشوشة تعبر من ودن لودن فوق
           الهمهمة، بمستوى الزحمة نفسه. مؤقّت واحد يموت مع الأجواء
           ولا يزاحم سقف الأصوات (يُتخطى لو مليان). */
        const passBy = () => { ambTimer = null;
          if (!ambience) return;
          if (ready() && ambienceLevel > 0.05 && active + fading < maxVoices - 2) {
            const dir = Math.random() < 0.5 ? -1 : 1, g0 = 0.04 + ambienceLevel * 0.16 /* r300 عربية عابرة كانت مدفونة تحت أجوائها 13dB */; /* r256 مرور عابر كان RMS -49.5dB ميتًا على سماعة موبايل */
            burst({ dur: 0.9, gain: g0, type: 'bandpass', freq: 500, freqEnd: 950, q: 0.8, pan: dir * 0.75, outside: true, sustain: true });
            burst({ dur: 0.9, gain: g0 * 0.9, type: 'bandpass', freq: 950, freqEnd: 420, q: 0.8, pan: -dir * 0.75, outside: true, sustain: true, delay: 0.55 });
          }
          ambTimer = setTimeout(passBy, 7000 + Math.random() * 7000); ambTimer?.unref?.();
        };
        ambTimer = setTimeout(passBy, 4000 + Math.random() * 6000); ambTimer?.unref?.();
      }
      if (ambience.applied !== undefined && Math.abs(lv - ambience.applied) < 0.01) return true; // نداء كل فريم بنفس المستوى: لا 3 أحداث أتمتة/فريم
      // متدرج: الكسب كل تطبيق، والفلتر/العمق فقط عند تغير محسوس منذ آخر
      // تطبيق لهما (ثابت زمني 0.6ث يمتص الباقي) — منحدر مستوى كان 3 أحداث/فريم
      const doF = ambience.appliedF === undefined || Math.abs(lv - ambience.appliedF) >= 0.05;
      const doD = ambience.appliedD === undefined || Math.abs(lv - ambience.appliedD) >= 0.1;
      ambience.g.gain.setTargetAtTime(0.02 + 0.48 * Math.pow(lv, 1.3) /* r310 أرضية أجواء كانت قفزة من الصمت ومدى مضغوط */, /* r256 أجواء lv0.45 كانت -36.8dB وlv0.3 نحو -46dB: أرضية ترفع الهادئ والسقف ثابت 0.5 */ /* r252 أجواء كانت -23dB تحت الموتور داخل الكابينة */ /* r250 أرضية 0.05 كانت قفزة من الصمت ومدى المستوى كله 12.5dB فالشارع الهادئ لا يهدأ */ /* r247 أجواء قصوى RMS -40.8 غير مسموعة: باندباس ياكل عامل 0.1 */ /* r234 أجواء الشارع كانت −44dBFS عند أقصى مستوى فغير مسموعة على سماعة موبايل */ ctx.currentTime, made ? 0.15 : 0.6); // r67 رجوع أجواء مطرودة بهجوم سريع: هبطة شارع 38% لثانية كانت مسموعة
      try { ambience.mg?.gain.setTargetAtTime(lv * 0.02 + lv * lv * 0.10 /* r300 همهمة lv=1 كانت تدفن سلانسيه الكابينة */, /* r256 همهمة مدينة كانت RMS -49.9dB ميتة */ /* r252 أرضية همهمة ثابتة كانت تعلو على الرئيسي عند lv صغير */ ctx.currentTime, made ? 0.15 : 0.6); } catch {} // r127 الهمهمة تظهر مع الزحمة بس (تربيعي): شارع هادي يفضل هادي
      if (doF) { ambience.f.frequency.setTargetAtTime(280 + lv * 420, ctx.currentTime, 0.6);
        try { ambience.mf?.frequency.setTargetAtTime(850 + lv * 650, ctx.currentTime, 0.6); } catch {} }
      if (doD) { ambience.depth.gain.setTargetAtTime(Math.min(lv * 0.004 + lv * lv * 0.02, Math.pow(lv, 1.3) * 0.2), /* r252 عمق LFO كان يعكس قطبية الكسب عند lv صغير */ ctx.currentTime, 0.6);
        try { ambience.mdepth?.gain.setTargetAtTime(-Math.min(0.0015 + lv * 0.006, (0.002 + lv * lv * 0.02) * 0.4), ctx.currentTime, 0.6) /* r204 همهمة لا تختفي */; } catch {} }
      ambience.applied = lv; if (doF) ambience.appliedF = lv; if (doD) ambience.appliedD = lv; // ختم بعد نجاح الأتمتة: رمية لا تضيّع تغيير المستوى للأبد
      return true;
    } catch {
      if (ambTimer) { clearTimeout(ambTimer); ambTimer = null; } /* r343 مؤقت pass-by كان يعيش بعد فشل فتشتغل سلسلتان */
      if (made && ambience === made) { ambience = null; active = Math.max(0, active - 1); }
      if (made) { try { made.src.stop(); made.lfo.stop(); } catch {} try { made.src.disconnect(); made.f.disconnect(); made.g.disconnect(); made.lfo.disconnect(); made.depth.disconnect(); made.mf?.disconnect(); made.mg?.disconnect(); made.mdepth?.disconnect(); } catch {} }
      return false;
    }
  }
  function setHorn(on) { on = on === true || on === 'true';
      if (!on) { hornWant = false; hornCapped = false; hornHeldSince = 0; pendingHorn = 0; return stopHornInner(); } // r85 رفع الصوبع وحده يصفّر سقف الضغطة // r65: رفع/بوز أثناء مكالمة لا يرن كلاكس بعد الرجوع
      if (globalThis.document?.hidden || muted || level <= 0) return false; /* r342 لاتش كلاكس بلا انتهاء كان يرن وحده بعد إظهار/إشعار */ hornWant = true; if (hornCapped) return false;
      if (hornNode) return true;
      if (hornPulse > 0 && ctx && ctx.currentTime < hornPulseUntil) return false; // نبضة شغالة بزمن السياق: مكالمة تجمّد الزمن فلا كلاكس مزدوج عند الرجوع
      if (hornPulse > 0) { hornPulse = 0; hornPulseUntil = 0; } // نبضة خلصت بزمن السياق ولو مؤقّت الحائط اتأخر
      if (!ready()) return false;
      // أولوية سلامة: الكلاكس يطرد أجواء الشارع، ولو الموتور وحده مالئ سقفًا
      // ضيقًا (Low) يتجاوزه بصوتيه بدل الصمت طول القيادة.
      if (active + fading + Math.min(2, maxVoices) > maxVoices + 6 && ambience && active + fading + Math.min(2, maxVoices) - 1 <= maxVoices + 6) stopAmbienceInner(true); // r66 طرد عند حاجة فعلية فوق هامش السلامة
      if (active + fading + Math.min(2, maxVoices) > maxVoices + 6) return false; // كلاكس سلامة له هامش فوق أولويات غير سلامة: إشعار عرض لا يصمّته
      let made = null;
      try {
        const a = ctx.createOscillator(), b = maxVoices >= 2 ? ctx.createOscillator() : null;
        const g = ctx.createGain();
        /* seq874 كلاكس مزدوج حقيقي: بوقان 400/500Hz (النسبة الشائعة في كلاكس
           العربية) بموجة منشارية غنية بالهارمونيات لا مربع إلكتروني، وهبوط تردد
           هجومي بسيط 3% زي ضغط الهوا أول ما البوق يفتح. */
        a.type = 'sawtooth'; try { a.detune.value = -4; if (b) b.detune.value = 4; } catch {} /* r217 نفس خفقان النبضة في الممسوك */ a.frequency.setValueAtTime(412, ctx.currentTime);
        a.frequency.exponentialRampToValueAtTime(400, ctx.currentTime + 0.06);
        a.frequency.exponentialRampToValueAtTime(392, ctx.currentTime + 1.0); /* r194 هبوط جهد كلاكس ممسوك */
        if (b) { b.type = 'sawtooth'; b.frequency.setValueAtTime(515, ctx.currentTime);
          b.frequency.exponentialRampToValueAtTime(500, ctx.currentTime + 0.06);
          b.frequency.exponentialRampToValueAtTime(490, ctx.currentTime + 1.0); }
        g.gain.setValueAtTime(0.0001, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(AUDIO_LEVELS.hornHeld, ctx.currentTime + 0.008); /* r226 ممسوك 0.15: 0.36 مشتركة كانت عند حد القص مع موتور وراديو */
        // فورمانت بوق: باندباس حوالين 950Hz يخلي المربعين صوت كلاكس عربية
        // حقيقي بدل بيب إلكتروني. اختياري: فشله يرجع للتوصيل المباشر.
        let hornOut = g, bp2 = null, g2 = null;
        try { const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 950; bp.Q.value = 0.34; // r181 فورمانت بوق أعرض: جسم البوقين يعدي لا نغمة ضيقة
          a.connect(bp); b?.connect(bp); bp.connect(g); hornOut = bp;
          /* r187 فورمانت تاني موازٍ ~1900Hz بكسب 0.35: بوق حقيقي له
             رنين جسم+فوهة، وفورمانت واحد كان بيخلي الكلاكس رفيع/إلكتروني
             على سماعة موبايل. عقد فلتر بس، صفر أصوات محسوبة زيادة. */
          try { bp2 = ctx.createBiquadFilter(); bp2.type = 'bandpass'; bp2.frequency.value = 1900; bp2.Q.value = 0.9;
            g2 = ctx.createGain(); g2.gain.value = 0.35;
            a.connect(bp2); b?.connect(bp2); bp2.connect(g2); g2.connect(g); } catch { bp2 = null; g2 = null; }
        } catch { a.connect(g); b?.connect(g); }
        g.connect(master);
        made = { a, b, g, bp: hornOut !== g ? hornOut : null, bp2, g2, gen: generation, voices: b ? 2 : 1 };
        a.start(); b?.start();
        burst({ dur: 0.05, gain: 0.035, type: 'bandpass', freq: 1250, q: 0.8, priority: 'soft' }); /* r181 طقة هوا/غشاء أول ما البوق يفتح */
        hornNode = made; active += made.voices; duckForHorn269(true); /* r269 راديو 0.9→0.35 وجسم موتور -4dB طول الكلاكس */
        if (!hornHeldSince) hornHeldSince = Date.now(); // r85 كتم/حجم صفر لا يزرعان سقف 10ث جديدًا والصوبع ممسوك
        if (typeof setTimeout === 'function') { hornWatch = setTimeout(() => { if (hornNode !== made) return; if (ctx?.state !== 'running') { stopHornInner(); return; } hornCapped = true; stopHornInner(); if (ambienceLevel > 0.01 && !muted && level > 0) setAmbienceInner(ambienceLevel); }, Math.max(0, 10000 - (Date.now() - hornHeldSince))); // r82 أجواء ترجع بعد سقف كلاكس ولو الصوبع ممسوك // انقطاع مكالمة >10ث بلا صوت: لا لاتش يقتل كلاكس ممسوك بعد الرجوع، hornWant يعيده بسقف جديد
          hornWatch?.unref?.(); } // مؤقّت كلاكس قديم لا يقتل الجديد
        return true;
      } catch {
        if (made) { if (hornNode===made) active = Math.max(0, active - made.voices); hornNode = null;
          try { made.a.stop(); made.b?.stop(); } catch {}
          try { made.a.disconnect(); made.b?.disconnect(); made.bp?.disconnect(); made.bp2?.disconnect(); made.g2?.disconnect(); made.g.disconnect(); } catch {} }
        return false;
      }
    }
  function priorityRoom(need, margin = 4) { if (active + fading + need <= maxVoices + margin) return true; { const radioN302 = [...transients].filter(e => e.tag === 'radio').length; if (active + fading + need - radioN302 - (ambience ? 1 : 0) > maxVoices + margin) return false; } /* r302 كان يقتل كل نغمات الراديو ثم يفشل في إسماع الصوت: حفرة راديو بلا مقابل */ if (ambience && active + fading + need - 1 <= maxVoices + margin) stopAmbienceInner(true);
    for (const e of [...transients]) { if (active + fading + need <= maxVoices + margin) break; if (e.tag === 'radio') e.stop(); } // r85 راديو خلفي لا يتغلب على إشعار عرض/باب/نقود
    if (ambience && active + fading + need > maxVoices + margin && active + fading + need - 1 <= maxVoices + margin) stopAmbienceInner(true); /* lensFix148 طرد مشترك أجواء+راديو يكفي: إشعار عرض/نقود لا يضيع والأجواء تنجو */
    return active + fading + need <= maxVoices + margin; } // r69 طرد أجواء بلا فايدة ممنوع: الصوت يفشل والأجواء تموت معه // r66 طرد بس عند حاجة فعلية فوق هامش الأولوية نفسه // طرد الأجواء بس عند حاجة فعلية: نغمة أولوية لها سماح، وطرد بلا لزوم = هبطة شارع مسموعة عند رجوعها // crash/brake يطردان الأجواء ولا يصمتان عند امتلاء السقف
  const api = {
    unlock: ensure,
    get maxVoices() { return maxVoices; },
    setMaxVoices(v) { const n = (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) ? Math.floor(Number(v)) : NaN; if (!Number.isFinite(n)) return maxVoices; maxVoices = Math.min(32, Math.max(1, n)); if (ambience && active + fading > maxVoices) stopAmbienceInner(true); /* r60: تصغير الجودة يطرد الأجواء فوق السقف الجديد، مستواها محفوظ وترجع عند فضاء */
      for (const e of [...transients]) { if (active + fading <= maxVoices + 4) break; if (e.tag === 'radio') e.stop(); } // r85 تصغير جودة كان يسيب 14 صوتًا فوق سقف 8 فيصمّت كلاكس السلامة رغم هامش +6
      { let stoppedPassenger332 = false; const rank340 = e => e.tag === 'passenger' ? 1 : (e.tag === 'horn' || e.tag === 'crash' || e.tag === 'indicator' || e.tag === 'lowFuel' || e.tag === 'reverseBeep') ? 9 : e.soft ? 0 : 2; for (const e of [...transients].sort((a,b) => rank340(a) - rank340(b))) { if (active + fading <= maxVoices + 4) break; if (rank340(e) >= 9) continue; /* r342 تصغير الجودة كان يقتل بيب كلاكس/كراش/غماز بترتيب الإدخال */ if (e.tag === 'passenger') stoppedPassenger332 = true; e.stop(); } if (stoppedPassenger332) { passengerVoiceUntil310 = 0; if (passengerDuckTimer314) { clearTimeout(passengerDuckTimer314); passengerDuckTimer314 = null; } applyDuck349(0.04); /* r349 */ } } /* r332 إيقاف معاينة راكب بتصغير الجودة كان يترك حفرة داكينج ويحبس المعاينة الجاية */ if (ambienceLevel > 0.01) setAmbienceInner(ambienceLevel); if (hornWant && !hornNode && !hornCapped) setHorn(true); return maxVoices; }, // جودة تغيّر سقف الأصوات فعلًا
    // الكتم على master بس: إيقاف الموتور وإعادة إنشائه عند فك الكتم كان بيكدّس
    // مذبذبين متداخلين 0.25ث كل دورة. العقدة الواحدة تفضل عايشة صامتة.
    setMuted(v) { muted = v === true || v === 'true'; try { if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : level, ctx.currentTime, 0.02); } catch {} if (muted) { if (radioTimer) { clearInterval(radioTimer); clearTimeout(radioTimer); radioTimer = null; } /* r354 مؤقت راديو كان يصحى 15840 مرة/ساعة في الكتم */ pendingHorn = 0; hornHeldSince = 0; /* lensFix151 كتم طويل كان يفعّل سقف 10ث فيقتل كلاكس ممسوك بعد فكه عكس التعليق */ stopHornInner(); stopTransients(); stopEngine(); stopAmbienceInner(); } else { if (radioStation !== 'off' && !radioTimer && !radioPaused && level > 0) { const st354 = radioStation; radioStation = 'off'; radioResume351 = true; try { api.setRadio(st354); } catch {} } if (ambienceLevel > 0.01 && level > 0) /* r310 كتم كان يترك موتورًا وأجواء حيّين صامتين ونفخة عند الفك عكس حجم صفر */ setAmbienceInner(ambienceLevel); if (hornWant && !hornNode && !hornCapped) setHorn(true); } }, // سقف 10ث لاتش: كتم وفك لا يهزموه والصوبع ما اترفعش، وكتم طويل لا يفعّل السقف فيقتل كلاكس ممسوك بعد فكه
    get volume() { return level; },
    setVolume(v) { if (!(typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) || Number.isNaN(+v)) return level; level = clamp01(v); /* Symbol/BigInt لا يرمي ولا يصمّت */ try { if (master && ctx && !muted) master.gain.setTargetAtTime(level, ctx.currentTime, 0.02); } catch {} if (level<=0) { if (radioTimer) { clearInterval(radioTimer); clearTimeout(radioTimer); radioTimer = null; } /* r354 */ pendingHorn = 0; hornHeldSince = 0; /* lensFix151 حجم صفر طويل نفس قتل الكلاكس الممسوك */ stopHornInner(); stopTransients(); stopEngine(); stopAmbienceInner(); } else { if (radioStation !== 'off' && !radioTimer && !radioPaused && !muted) { const st354b = radioStation; radioStation = 'off'; radioResume351 = true; try { api.setRadio(st354b); } catch {} } if (ambienceLevel > 0.01 && !muted) setAmbienceInner(ambienceLevel); if (hornWant && !hornNode && !hornCapped) setHorn(true); } }, // صفر يوقف القائم لا يحجز أصوات صامتة
    get activeVoices() { return ctx?.state === 'closed' ? 0 : active; }, // سياق مقفول من برّه: الحالة لا تكذب
    get unlocked() { return unlocked && ctx?.state === 'running'; },
    // موتور مستمر: المضيف ينادي setEngine(rpm01, load01) كل فريم بسعر رخيص،
    // والتردد/الفلتر/الكسب بيتنعموا بـsetTargetAtTime فلا تقطيع ولا تكديس عقد.
    setEngine(rpm01 = 0, load01 = 0, opts = {}) {
      const nowMs = Date.now(); // ساعة حائط واحدة للنداء كله: كانت حتى 5 قراءات/فريم
      if (engine) lastEngineCall = nowMs; // كتم مع نداء مستمر: العقدة تفضل عايشة صامتة، لا قتل watchdog
      if (!ready()) { if (globalThis.document?.hidden) stopEngine(); return false; } /* r332 موتور كان يهرب من إخفاء التبويب لأن setEngine لا يستخدم ready() */ // حجم صفر لا يحجز صوتًا صامتًا يحجب الكلاكس
      if (!engine && ctx.currentTime < crankUntil) { lastEngineCall = nowMs; return false; } // r60: كرنك المارش لسه شغال، الموتور يلقط بعده لا فوقه (المضيف ينادي كل فريم)
      const rpm = clamp01(rpm01), load = clamp01(load01), t = ctx.currentTime;
      const gearRaw = (opts && typeof opts === 'object' && (typeof opts.gear === 'number' || (typeof opts.gear === 'string' && opts.gear.trim() !== ''))) ? Number(opts.gear) : NaN; // null/''/true لا تصبح مور/غيار1
      const gear = Number.isFinite(gearRaw) ? Math.min(5, Math.max(-1, Math.trunc(gearRaw))) : null; // -1 ريفرس، 0 مور، 1..5
      const gainRaw = (opts && typeof opts === 'object' && (typeof opts.gain === 'number' || (typeof opts.gain === 'string' && opts.gain.trim() !== ''))) ? Number(opts.gain) : NaN;
      const distGain = Number.isFinite(gainRaw) ? clamp01(gainRaw) : 1; // بعد البطل عن التاكسي يخفت السلانسيه
      const speedRaw = (opts && typeof opts === 'object' && (typeof opts.speed === 'number' || (typeof opts.speed === 'string' && opts.speed.trim() !== ''))) ? Number(opts.speed) : NaN;
      const speed01 = Number.isFinite(speedRaw) ? clamp01(speedRaw) : (engine?.speed01 ?? 0); // سرعة طريق لضجيج كاوتش/هوا، غيابها يبقي آخر قيمة
      const moto = (opts && typeof opts === 'object' && opts.type === 'motorcycle'); // سلندر واحد: لفات أعلى ونبض أخشن من موتور عربية
      // عتبة تغيير: نداء كل فريم بنفس القيم لا يراكم أحداث أتمتة على العقد
      lastEngineCall = nowMs; // النداء نفسه دليل حياة: ثبات rpm لا يقتل الموتور
      if (engine && Math.abs(rpm - engine.rpm) < 0.012 && Math.abs(load - engine.load) < 0.012 && gear === (engine.gear ?? null) && moto === !!engine.moto && Math.abs(distGain - (engine.distGain ?? 1)) < 0.02 && Math.abs(speed01 - (engine.speed01 ?? 0)) < 0.03) return true;
      if (engine && !engine.cabinDirty && moto === !!engine.moto && nowMs - (engine.autoAt ?? 0) < 100 && !(gear !== (engine.gear ?? null) && nowMs - (engine.gearAutoAt ?? 0) >= 100)) return true; // تبديل عربية/موتوسيكل فوري لا يبتلعه الخنق // r69 نقلة حقيقية فورية مرة، اهتزاز حول الريفرس مخنوق // r69 اهتزاز حول الريفرس لا يهزم الخنق، أتمتة 10/ث بتنعيم // r66 اهتزاز داخل نفس اتجاه الغيار لا يهزم الخنق، وريفرس/مور فوري // لا تخزين قيمة غير مطبقة: عتبة الثبات كانت تبتلع آخر دعسة مستقرة للأبد // أتمتة 20/ث تكفي مع ثوابت تنعيم 0.05-0.09
      let made = null;
      try {
        if (!engine) {
          if (active + fading + Math.min(2, maxVoices) > maxVoices && ambience && active + fading + Math.min(2, maxVoices) - 1 <= maxVoices) stopAmbienceInner(true); // r81 موتور يطرد الأجواء زي الكلاكس: عابرون كانوا يصمّتون صوتًا أساسيًا والأجواء تفضل
          if (active + fading + Math.min(2, maxVoices) > maxVoices) return false;
          const osc = ctx.createOscillator(), sub = maxVoices >= 2 ? ctx.createOscillator() : null;
          const filter = ctx.createBiquadFilter(), g = ctx.createGain();
          /* seq874: sawtooth خام كان زنّة مذبذب لا محرك. موجة دورية بهارمونيات
             متناقصة 1/n^1.35 مع تقوية فردية = نبضة احتراق عادم، وفشلها يرجع sawtooth. */
          osc.type = 'sawtooth';
          try { if (ctx.createPeriodicWave && osc.setPeriodicWave) {
            const N = 24, real = new Float32Array(N + 1), imag = new Float32Array(N + 1);
            for (let n = 1; n <= N; n++) imag[n] = (n % 2 ? 1 : 0.5) / Math.pow(n, 0.78) * (1 + 1.1 * Math.exp(-((n - 10) * (n - 10)) / 32)) /* r222 جسم موتور في 240-420Hz يُسمع على سماعة موبايل لا أساسي 30Hz */ /* r219 سلانسيه 87.8% طاقته تحت 150Hz فالشارع يبتلعه على سماعة موبايل: هارمونيات أغنى ونتوء فورمانت أعلى */; /* r181 سماعة الموبايل لا تسمع أساسي 27-80Hz: جسم الموتور في توافقيات 300-900Hz، فكومة فردية أغنى ونتوء فورمانت حوالين التوافقية 8 */
            osc.setPeriodicWave(ctx.createPeriodicWave(real, imag, { disableNormalization: false }));
          } } catch {}
          if (sub) sub.type = 'triangle'; // جسم كرنك منخفض لا مربع حاد
          try { if (sub) sub.detune.value = -5; } catch {} // r127 سب منحرف 5 سنت: جسم موتور مش نسخة مطابقة
          filter.type = 'lowpass'; filter.Q.value = 2;
          g.gain.value = 0.0001;
          osc.connect(filter); let subGain = null; if (sub) { subGain = ctx.createGain(); subGain.gain.value = 0.25; /* r275 سبّ كان يُسند على engine وهو لسه null: TypeError يبتلعه catch فالموتور ميت في كل الجودات الحقيقية */ /* r270 سبّ أخف وتسريب عقدة يتيمة اتقفل */ sub.connect(subGain); subGain.connect(filter); } /* r184 السب كان كامل السعة مع الرئيسي فيدخل المشبّع بـ~2.0 ويقص؛ نص سعة جسم بلا تشويه */
          // r127 تشبع عادم خفيف (كان موعودًا في ترويسة الملف وغير منفذ): منحنى tanh
          // ثابت يُبنى مرة عند إنشاء الموتور، وفشله يرجع للتوصيل المباشر بلا كسر.
          let shaper = null;
          try { if (!ctx.createWaveShaper) throw 0; shaper = ctx.createWaveShaper();
            const curve = new Float32Array(256);
            for (let i = 0; i < 256; i++) { const x = i / 127.5 - 1; curve[i] = Math.tanh(1.6 * x) / Math.tanh(1.6); /* r219 تشبع مسطح كان يمحو تباين الحمل: طابع واحد لكل اللفات */ /* r170 seq874 تشبع عادم أقوى: موتور يخبط لا يزن */ }
            shaper.curve = curve; shaper.oversample = '2x';
            filter.connect(shaper); shaper.connect(g);
          } catch { shaper = null; filter.connect(g); }
          g.connect(master);
          made = { osc, sub, subGain, filter, shaper, g, gen: generation, rpm: -1, load: -1, gear: null, voices: sub ? 2 : 1 }; // قبل start: فشل التاني لا يسرّب الأول
          try { const f0 = moto ? 55 + rpm * 260 : 30 + rpm * 136.7; /* r214 سلّم نغمة الموتور كان مفترض 810-6000 لفة واللعبة 900-4800: أعلى 3 أنصاف تون عند الأقصى */ osc.frequency.value = f0; if (sub) sub.frequency.value = f0 / 2; filter.frequency.value = Math.max(950, 760 + rpm * (moto ? 2400 : 1250)); } catch {} /* r188 المذبذب كان يبدأ 440Hz الافتراضية فيزحلق نازلًا ~150ms فوق المارش عند كل تشغيل؛ التردد مضبوط قبل start */
          osc.start(); sub?.start();
          // جولة 48: نبض احتراق (AM على الكسب بتردد الإشعال) + ضجيج عادم
          // مفلتر + تشبع خفيف. كلها اختيارية: فشلها لا يقتل الموتور الأساسي،
          // ولا تُحسب أصواتًا إضافية (جزء من صوت الموتور الواحد في الميزانية).
          try {
            const lfo = ctx.createOscillator(), depth = ctx.createGain();
            lfo.type = 'sine'; lfo.frequency.value = 27; depth.gain.value = 0.0001; /* r187 نبض يبدأ من صفر لا يعكس قطبية أول إطارات الموتور */
            lfo.connect(depth); depth.connect(g.gain); lfo.start();
            made.lfo = lfo; made.depth = depth;
            /* seq874 خشونة سلانسيه: اهتزاز لفات ~11Hz على detune، يختفي مع الدعسة
               فالمحرك يطقطق واقفًا ويستقر ماشيًا زي الحقيقي. */
            try { const rough = ctx.createOscillator(), rdepth = ctx.createGain();
              rough.type = 'sine'; rough.frequency.value = 11; rdepth.gain.value = 14;
              rough.connect(rdepth); rdepth.connect(osc.detune); rough.start();
              made.rough = rough; made.rdepth = rdepth; } catch {}
          } catch {}
          try {
            const buf = noise();
            if (buf) {
              const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
              const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 0.6;
              const ng = ctx.createGain(); ng.gain.value = 0.012;
              src.connect(bp); bp.connect(ng); ng.connect(master); src.start();
              made.noiseSrc = src; made.noiseFilter = bp; made.noiseGain = ng;
              /* طبقة طريق/هوا من نفس مصدر الضجيج: كاوتش على أسفلت
                 يعلو تربيعيًا مع السرعة ويتكتم جوه الكابينة، فالسرعة
                 تُسمع لا الموتور بس. جزء من صوت الموتور في السقف. */
              try { const rf = ctx.createBiquadFilter(); rf.type = 'bandpass';
                rf.frequency.value = 650; rf.Q.value = 0.45;
                const rg = ctx.createGain(); rg.gain.value = 0.0001;
                src.connect(rf); rf.connect(rg); rg.connect(master);
                made.roadFilter = rf; made.roadGain = rg;
              } catch {}
              /* seq874 صفير سحب الهواء تحت الدعسة: باندباس عالٍ من نفس مصدر الضجيج،
                 يظهر مع الحمل×اللفات بس فالدعسة تُسمع قبل ما السرعة تزيد. */
              try { const inf = ctx.createBiquadFilter(); inf.type = 'bandpass';
                inf.frequency.value = 1400; inf.Q.value = 0.7;
                const ing = ctx.createGain(); ing.gain.value = 0.0001;
                src.connect(inf); inf.connect(ing); ing.connect(master);
                made.intakeFilter = inf; made.intakeGain = ing;
              } catch {}
              /* r181 نباح عادم من نفس مصدر الضجيج: باندباس منخفض-وسط يخبط مع
                 الحمل فوق نفخ العادم العريض، فالدعسة لها صدر مسموع لا صفير بس.
                 جزء من صوت الموتور المحسوب، وفشله لا يقتل الموتور. */
              try { const bf = ctx.createBiquadFilter(); bf.type = 'bandpass';
                bf.frequency.value = 340; bf.Q.value = 1.1;
                const bg = ctx.createGain(); bg.gain.value = 0.0001;
                src.connect(bf); bf.connect(bg); bg.connect(master);
                made.barkFilter = bf; made.barkGain = bg;
              } catch {}
            }
          } catch {}
          engine = made; active += made.voices;
        }
        /* seq874 تردد إشعال حقيقي: 4 سلندر 4 أشواط = نبضتان/لفة؛ سلانسيه 800rpm
           = 27Hz إشعال وخط أحمر 6000 = 200Hz. القديم 48Hz سلانسيه كان صوت 1800rpm زنّان. */
        const f = moto ? 55 + rpm * 260 : 30 + rpm * 136.7;
        engine.osc.frequency.setTargetAtTime(f, t, 0.05);
        engine.sub?.frequency.setTargetAtTime(f / 2, t, 0.05);
        engine.filter.frequency.setTargetAtTime((Math.max(950, 760 + rpm * (moto ? 2400 : 1250)) + load * 450) * (1 - cabin * 0.15), t, 0.08); /* r185 دمج: لو-باس واسع + عامل كابينة أخف */
        try { engine.filter.Q.setTargetAtTime(Math.min(1.4, 0.8 + load * 0.5 + (gear === -1 ? 0.1 : 0)), t, 0.1) /* r204 Q رنين +15dB */; } catch {} // r127 رنين عادم يفتح مع الدعسة لا فلتر ثابت
        const baseGain187 = (AUDIO_LEVELS.engineIdle + load * (gear === 0 ? 0.046 : AUDIO_LEVELS.engineLoad) + rpm * AUDIO_LEVELS.engineRpm) /* r188 سلانسيه مسموع على سماعة موبايل لا مدفون تحت الأجواء، والسقف الأقصى أقل */ * (1 - cabin * 0.18) * distGain; engine.baseGain269 = baseGain187; engine.g.gain.setTargetAtTime(baseGain187 * duckFactor349('engine') /* r349 */ /* r285 نبضة كلاكس كانت تفقد داكينج الموتور بعد 100ms */ /* r270 أتمتة موتور بنفس داكينج الكلاكس الأعمق */, t, 0.045); /* r269 أتمتة موتور لا تلغي داكينج الكلاكس */ /* r247 دعسة كانت تتأخر سمعيًا 270ms ل95% */ // r127 حضور أوضح فوق أجواء الشارع بلا قص (المحدِّد وراه) // مور: دعسة حرة أخف عادمًا من شد غيار
        // نبض الإشعال: 4 سلندر 4 أشواط = نبضتان لكل لفة؛ العمق يكبر مع الحمل
        // فالسلانسيه يطقطق والدعسة تزمجر، بدل زنّة مذبذب ناعمة عقيمة.
        try { engine.lfo?.frequency.setTargetAtTime(Math.max(16, f), t, 0.05); // AM بتردد الإشعال نفسه لا نصفه
          engine.depthBase291 = Math.min((0.016 + load * (gear === 0 ? 0.014 : 0.026) + (1 - rpm) * 0.014) * (moto ? 1.7 : 1) * distGain, baseGain187 * 0.45); engine.depth?.gain.setTargetAtTime(engine.depthBase291 * duckFactor349('engine') /* r349 */, t, 0.08); /* r291 عمق نبض الإشعال بلا داكينج كان يلغي نصف داكينج جسم الموتور */ /* r187 نبض موتوسيكل كان يقارب/يتجاوز 100% في الكابينة فيعكس قطبية الصوت؛ سقف 45% من الأساسي */ } catch {} // seq874 نبض أعمق: سلانسيه يطقطق ودعسة تزمجر
        try { engine.rdepth?.gain.setTargetAtTime((1 - rpm) * (1 - load * 0.7) * 16, t, 0.12); engine.rough?.frequency.setTargetAtTime(6.5 + rpm * 9, t, 0.15); } catch {} // r217 صيد سلانسيه بطيء 6.5Hz يسرع مع اللفات بدل 11 ثابتة، والخشونة تموت مع الحمل — نفس LFO الموجود، صفر أصوات جديدة
        const barkBase256 = 0.09 + load * 0.06 + rpm * 0.02, intakeBase256 = load * load * (0.012 + rpm * 0.02), noiseBase256 = 0.06 + load * (gear === 0 ? 0.024 : 0.034) + rpm * 0.02 + (gear === -1 ? 0.02 * Math.max(speed01, rpm * 0.7) : 0); engine.bases291 = { bark: barkBase256, intake: intakeBase256, noise: noiseBase256, road: speed01 * speed01 * 0.075, dist: distGain }; /* r291 خطوط أساس الطبقات للداكينج المباشر عند ثبات اللفات */ /* r256 خط أساس واحد للأساس والسبايك والرجوع: سبايك محسوب من أساس قديم كان هبطة -4.1dB لحظة الدعسة */
        try { engine.intakeFilter?.frequency.setTargetAtTime(900 + rpm * 900 + load * 300, t, 0.1);
          engine.intakeGain?.gain.setTargetAtTime(intakeBase256 * duckFactor349('engine') /* r349 */ * (1 - cabin * 0.5) * distGain, t, 0.1); /* r252 سحب مدفون */ } catch {}
        try { engine.barkFilter?.frequency.setTargetAtTime(300 + rpm * 520 + load * 160, t, 0.08);
          engine.barkGain?.gain.setTargetAtTime(barkBase256 * duckFactor349('engine') /* r349 */ * (1 - cabin * 0.35) * distGain, t, 0.08); /* r252 نباح عادم كان -21dB تحت جسم الموتور فالموتور عقيم */ } catch {} /* r181 نباح يعلو مع الحمل */
        try { engine.noiseSrc?.playbackRate.setTargetAtTime(0.65 + rpm * 1.05, t, 0.1); } catch {} // r127 نفخ العادم يسرع مع اللفات لا ضجيج بسرعة ثابتة
        try { engine.noiseFilter?.frequency.setTargetAtTime((430 + rpm * 650 /* r175 نفخ عادم سلانسيه في نطاق سماعة الموبايل */ + load * 340 + (gear === -1 ? 650 * Math.max(speed01, rpm * 0.7) : 0)) * (1 - cabin * 0.4), t, 0.08); // ريفرس: صفارة تروس فوق العادم
          engine.noiseGain?.gain.setTargetAtTime(noiseBase256 * duckFactor349('engine') /* r349 */ /* r291 طبقة نفخ العادم كانت بلا داكينج أصلًا وترن بكاملها فوق الكلاكس */ /* r252 نفخ عادم مدفون */ * (1 - cabin * 0.35) * distGain, t, 0.09); } catch {}
        try { engine.roadFilter?.frequency.setTargetAtTime(450 + speed01 * 650, t, 0.15); /* r188 وشوشة سرعة أقل: طريق/سحب كانا ينافسان جسم الموتور */
          engine.roadGain?.gain.setTargetAtTime(speed01 * speed01 * 0.075 * duckFactor349('engine') /* r349 */ /* r291 عامل داكينج الطريق كان مكررًا مرتين فانهار -12dB مع كل نبضة ورجع بقفزة */ * (1 - cabin * 0.45) * distGain, t, 0.15); /* r252 طريق/سحب كان -31dB تحت الموتور */ } catch {}
        /* رفع رجل فجأة من دعسة: فرقعة عادم قصيرة (burble) مرة
           واحدة مخنوقة، لا كل رفع صغير */
        /* r187 دعسة مفاجئة (tip-in): نباح سحب قصير مرة مخنوقة،
           فالدعسة تتسمع لحظيًا قبل ما اللفات تطلع، عكس فرقعة رفع الرجل. */
        if (engine.load >= 0 && load > engine.load + 0.38 && rpm > 0.12
            && nowMs - (engine.tipInAt ?? 0) > 700) {
          engine.tipInAt = nowMs;
          // رفع لحظي لكسب نباح/سحب موجودين أصلًا: صفر أصوات محسوبة
          // زيادة (نبضة burst كانت هتكسر سقف الأصوات واختبار الموتور).
          try { engine.barkGain?.gain.setTargetAtTime(Math.max(0.055, barkBase256 * 1.5) * duckFactor349('engine') /* r349 */ * (1 - cabin * 0.35) * distGain, t, 0.02); /* r291 سبايك دعسة كان يخترق داكينج الكلاكس */ /* r256 سبايك من خط الأساس الحالي */ /* r231 سبايك tip-in بلا عامل كابينة كان يقفز +11.8dB سحب جوه الكابينة */
            engine.intakeGain?.gain.setTargetAtTime(Math.max(0.030, intakeBase256 * 1.5) * duckFactor349('engine') /* r349 */ * (1 - cabin * 0.5) * distGain, t, 0.02);
            engine.barkGain?.gain.setTargetAtTime(barkBase256 * duckFactor349('engine') /* r349 */ * (1 - cabin * 0.35) * distGain, t + 0.14, 0.05); /* r252 رجوع نباح = خط الأساس */ /* r208 سبايك كان هدفًا نهائيًا يفضل دائم لو القيم ثبتت والنداء الجاي early-return */
            engine.intakeGain?.gain.setTargetAtTime(intakeBase256 * duckFactor349('engine') /* r349 */ * (1 - cabin * 0.5) * distGain, t + 0.14, 0.05); } catch {}
        }
        if (engine.load > 0.55 && load < engine.load - 0.38 && rpm > 0.32
            && nowMs - (engine.burbleAt ?? 0) > 900) {
          engine.burbleAt = nowMs;
          burst({ dur: 0.09, gain: 0.05, type: 'lowpass', freq: 520, freqEnd: 240, priority: 'soft' });
          burst({ dur: 0.07, gain: 0.035, type: 'lowpass', freq: 430, freqEnd: 200, delay: 0.11, priority: 'soft' });
        }
        /* r194 gear-change thunk from existing engine layers only
           (zero counted voices): exhaust bark spikes, intake dips,
           so a shift is heard as a mechanical event, not just an
           rpm number changing. Reverse engage thunks deeper. */
        if (engine.gear != null && gear != null && gear !== engine.gear && engine.gear !== 0 && gear !== 0
            && nowMs - (engine.shiftAt ?? 0) > 350) {
          engine.shiftAt = nowMs;
          try { engine.barkGain?.gain.setTargetAtTime(Math.max(gear === -1 ? 0.075 : 0.06, barkBase256 * 1.7) * duckFactor349('engine') /* r349 */ * (1 - cabin * 0.35) * distGain, t, 0.015); /* r296 سبايك نقلة كان يخترق داكينج الكلاكس */ /* r256 خبطة نقلة من خط الأساس الحالي لا هبطة */ /* r231 خبطة نقلة كانت هبطة -1.5dB عند دعسة كاملة بره الكابينة */
            engine.intakeGain?.gain.setTargetAtTime(0.002 * distGain, t, 0.015);
            engine.noiseGain?.gain.setTargetAtTime(Math.max(0.045, noiseBase256 * 1.6) * duckFactor349('engine') /* r349 */ * (1 - cabin * 0.35) * distGain, t, 0.015); /* r296 ضجيج نقلة كان يخترق الداكينج */ /* r256 ضجيج نقلة من خط الأساس الحالي شامل حد الريفرس */ /* r231 سبايك ضجيج النقلة نسبي وبعامل كابينة */
            engine.barkGain?.gain.setTargetAtTime(barkBase256 * duckFactor349('engine') /* r349 */ * (1 - cabin * 0.35) * distGain, t + 0.16, 0.05); /* r296 رجوع مجدول كان يلغي الداكينج أو يعلّق الموتور مخفّضًا */ /* r252 رجوع نباح = خط الأساس */ /* r208 رجوع مجدول: نقلة ثم سرعة ثابتة كانت تسيب bark عالي وintake ميت للأبد */
            engine.intakeGain?.gain.setTargetAtTime(intakeBase256 * duckFactor349('engine') /* r349 */ * (1 - cabin * 0.5) * distGain, t + 0.16, 0.05); /* r296 رجوع سحب مجدول بلا عامل داكينج */
            engine.noiseGain?.gain.setTargetAtTime(noiseBase256 * duckFactor349('engine') /* r349 */ * (1 - cabin * 0.35) * distGain, t + 0.16, 0.05); /* r252 رجوع ضجيج = خط الأساس شامل حد الريفرس */ } catch {}
        }
        if (engine.gear != null && gear !== engine.gear) engine.gearAutoAt = nowMs; engine.rpm = rpm; engine.load = load; engine.gear = gear; engine.moto = moto; engine.cabinDirty = false; engine.distGain = distGain; engine.speed01 = speed01; engine.autoAt = nowMs; lastEngineCall = nowMs;
        if (!engineWatch && typeof setInterval === 'function') {
          // المضيف وقف النداء (بوز/تبويب مخفي/نزول من العربية): الموتور يسكت بدل الزنّ للأبد
          engineWatch = setInterval(() => { if (engine && Date.now() - lastEngineCall > 1500) stopEngine(); }, 250);
          engineWatch?.unref?.();
        }
        return true;
      } catch { // فشل إنشاء/أتمتة لا يسمم المحرك ولا يسرّب عدّاد أصوات
        if (made) { if (engine===made) active = Math.max(0, active - (made.voices ?? 2)); engine = null;
          try { made.osc.stop(); made.sub?.stop(); made.lfo?.stop(); made.rough?.stop(); made.noiseSrc?.stop(); } catch {}
          try { made.osc.disconnect(); made.sub?.disconnect(); made.subGain?.disconnect(); made.filter.disconnect(); made.shaper?.disconnect(); made.g.disconnect(); made.lfo?.disconnect(); made.depth?.disconnect(); made.rough?.disconnect(); made.rdepth?.disconnect(); made.noiseSrc?.disconnect(); made.noiseFilter?.disconnect(); made.noiseGain?.disconnect(); made.roadFilter?.disconnect(); made.roadGain?.disconnect(); made.intakeFilter?.disconnect(); made.intakeGain?.disconnect(); made.barkFilter?.disconnect(); made.barkGain?.disconnect(); } catch {} } // r85 سلسلة عادم فاشلة كانت تفضل موصولة بـmaster للأبد
        return false;
      }
    },
    stopEngine,
    stopTransients,
    get transientVoices() { return ctx?.state === 'closed' ? 0 : transients.size; }, // r66 قفل خارجي لا يكذب
    get cabin() { return cabin; },
    setCabin(v) { const next = (v === true ? 1 : v === false ? 0 : clamp01(v));
      if (Math.abs(next - cabin) < 0.01) return cabin; cabin = next; // r66 عتبة كالأجواء
      if (engine) { engine.rpm = -1; engine.cabinDirty = true; } // r66 تطبيق كابينة مرة واحدة بلا تصفير autoAt كل تذبذب
      if (outside && ctx) { try { outside.frequency.setTargetAtTime(18000 * Math.pow(0.12, cabin) /* r275 لو-باس خارجي 900Hz مع كسب مخنوق دفن الشارع */, ctx.currentTime, 0.12); /* r247 إغلاق باب كان يتمطط 750ms */
        outsideGain?.gain.setTargetAtTime((1 - cabin * 0.35) * duckFactor349('outside') /* r349 كابينة كانت تلغي داكينج الراكب عن الأجواء */ /* r285 كابينة أثناء نبضة كانت تفك داكينج الخارجي */, ctx.currentTime, 0.12) /* r275 تغيير كابينة أثناء الكلاكس كان يلغي داكينج الخارجي بقفزة +8dB */; } catch {} }
      return cabin; }, // جوه العربية: الشارع مكتوم والموتور أعمق، بره يرجع مفتوح
    get engineOn() { return !!engine && ctx?.state !== 'closed'; },
    close() { duckState280 = null; passengerVoiceUntil310 = 0; if (passengerDuckTimer314) { clearTimeout(passengerDuckTimer314); passengerDuckTimer314 = null; } /* r314 إغلاق لا يورّث خنق معاينة راكب */ if (hornPulseDuck270) { clearTimeout(hornPulseDuck270); hornPulseDuck270 = null; } /* r285 حالة داكينج عبرت الإغلاق فقتلت داكينج أول كلاكس بعد إعادة الفتح */ if (ambRetry205) { clearTimeout(ambRetry205); ambRetry205 = null; } try { if (visHandler242) globalThis.document?.removeEventListener?.('visibilitychange', visHandler242); visHandler242 = null; } catch {} if (radioTimer) { clearInterval(radioTimer); radioTimer = null; } if (ambTimer) { clearTimeout(ambTimer); ambTimer = null; } radioStatic = null; radioStation = 'off'; radioPaused = false; ambienceLevel = 0; resumePending = false; const og = outsideGain, oc = outside, mc = master, cp = compNode, rb205 = radioBus; outsideGain = null; outside = null; compNode = null; radioBus = null; radioTuneUntil = 0; unlocked = false; active = 0; fading = 0; hornPulse = 0; hornPulseUntil = 0; crankUntil = 0; generation += 1; engine = null; hornNode = null; noiseBuf = null; ambience = null; cabin = 0; transients.clear(); transients.clear(); hornCapped = false; hornWant = false; pendingHorn = 0; hornHeldSince = 0; /* lensFix151 إغلاق طويل لا يورّث سقف كلاكس منتهيًا */ if (hornWatch) { clearTimeout(hornWatch); hornWatch = null; }
      if (engineWatch) { clearInterval(engineWatch); engineWatch = null; }
      try { oc?.disconnect?.(); og?.disconnect?.(); mc?.disconnect?.(); cp?.disconnect?.(); rb205?.disconnect?.(); } catch {} // r66 فصل السلسلة كلها
      try { ctx?.close?.()?.catch?.(() => {}); } catch {}
      ctx = null; master = null; },
    get muted() { return muted; },
    horn() { // كلاكس مصري: نغمتان معًا أو لا شيء، ولا نبضة فوق كلاكس ممسوك
      if (hornNode || hornWant) return false;
      if (!ready()) { if (!muted && level > 0 && ctx && ctx.state !== 'closed') { pendingHorn = Date.now(); ensure(); } return false; } // نبضة أثناء استئناف سياق لا تضيع
      if (!cool('horn', 0.46)) return false;
      if (active + fading + Math.min(2, maxVoices) > maxVoices + 6 && ambience && active + fading + Math.min(2, maxVoices) - 1 <= maxVoices + 6) stopAmbienceInner(true); // r66
      if (active + fading + Math.min(2, maxVoices) > maxVoices + 6) return false;
      const a = tone({ freq: 412, freqEnd: 392, type: 'sawtooth', dur: 0.45, gain: AUDIO_LEVELS.hornPulse, sustain: true, formant: 950, priority: true, tag: 'horn', detune: -4 /* r343 */ }); /* r217 انحراف سنتات بين البوقين: خفقان بوق حقيقي لا مذبذبان ملزوقان */ /* r214 نبضة بوقين 0.21+0.21 كانت أعلى من الممسوك المشترك 0.32 بـ2.4dB: الطقة أعلى من الضغطة الطويلة */ /* r242 seq874 بوق منخفض: الإعلان كان مبلوعًا في تعليق سطري ففشل نغمة واحدة يرمي ReferenceError */ const stopA = lastToneStop;
      const b = maxVoices >= 2 ? tone({ freq: 515, freqEnd: 490, type: 'sawtooth', dur: 0.45, gain: AUDIO_LEVELS.hornPulse, sustain: true, formant: 950, priority: true, tag: 'horn', detune: 4 /* r343 */ }) : a; /* r242 seq874 بوق عالٍ */ const stopB = lastToneStop;
      if (a && !b) { stopA?.(); return false; } // نغمتان أو لا شيء ولا ختم خنق على نصف كلاكس
      if (!a && b) { stopB?.(); return false; } // فشل الأولى لا يترك الثانية ترن وحدها
      if (a || b) { duckForHorn270Pulse(); burst({ dur: 0.05, gain: 0.05, type: 'bandpass', freq: 1250, q: 0.8, priority: 'soft' }); stamp('horn'); /* r270 نبضة الكلاكس كانت بلا داكينج أصلًا */ /* r222 طقة غشاء أوضح */ /* r181 طقة هوا النبضة */ hornPulse += 1; hornPulseUntil = Math.max(hornPulseUntil, (ctx?.currentTime ?? 0) + 0.47);
        if (typeof setTimeout === 'function') { const gen = generation; const retry = () => { if (gen !== generation) return; if (ctx?.state === 'closed') { hornPulse = 0; hornPulseUntil = 0; return; } if (ctx && ctx.state !== 'running') { setTimeout(retry, 250)?.unref?.(); return; } if (ctx && ctx.currentTime < hornPulseUntil) { setTimeout(retry, 120)?.unref?.(); return; } hornPulse = Math.max(0, hornPulse - 1); if (!hornPulse) hornPulseUntil = 0; if (hornWant && !hornNode) setHorn(true); }; setTimeout(retry, 500)?.unref?.(); } } // مؤقّت نبضة بجيل وبزمن السياق: انقطاع مكالمة لا يركّب كلاكس ممسوك فوق نبضة لسه بترن
      return a && b;
    },
    // كلاكس مستمر طول الضغط: المضيف ينادي setHorn(input.hornHeld) عند التغير أو كل فريم (idempotent).
    // سقف أمان 10 ثوانٍ: ضغطة عالقة (pointerup ضائع) لا تزنّ للأبد.
    setHorn,
    stopHorn() { hornWant = false; hornCapped = false; hornHeldSince = 0; pendingHorn = 0; return stopHornInner(); } /* r326 إيقاف صريح كان يورث لاتش10ث فيقتل أول ضغطة بعد11ث */, // إيقاف صريح يمسح اللاتش: لا رجوع لوحده بعد 300ms
    get hornOn() { return !!hornNode && ctx?.state !== 'closed'; }, // قفل خارجي: لا كذب
    door(kind='close') { const opening = kind === 'open'; if (!cool(opening ? 'doorOpen' : 'doorClose', 0.18)) return false; if (ready()) priorityRoom(5, 2); /* r324 حجز الباب بعدد طبقاته الحقيقي */ /* r275 باب يلعب 4-5 طبقات وحجزه صوتان فطبقاته تموت على Low */ // r82 باب soft: لا طرد أجواء بلا فايدة // r72 صوتان أولوية لا نص صوت // r69 حاجة صوت واحد بهامش سلامة // باب يحتاج صوتين أولوية
      const latch = burst({ dur: opening ? 0.07 : 0.04, gain: opening ? 0.20 : 0.16, /* r291 فتح باب مدفون وغير متناسق مع القفل بـ12.6dB */ type: 'bandpass', freq: opening ? 1250 : 1800, freqEnd: opening ? 2100 : 1200, q: 1.6, priority: 'soft' }) /* r81 غير سلامة: هامش +4 للكلاكس/الخبطة بس */;
      const thud = opening ? true : tone({ freq: 130, freqEnd: 62, type: 'triangle', dur: 0.2, gain: 0.26, delay: 0.03, priority: 'soft' }) /* r81 غير سلامة: هامش +4 للكلاكس/الخبطة بس */;
      burst({ dur: opening ? 0.28 : 0.1, gain: opening ? 0.09 : 0.025, type: 'bandpass', freq: opening ? 520 : 700, freqEnd: opening ? 980 : 420, q: opening ? 2 : 6, delay: 0.02, priority: 'soft' }); /* r352 طبقات ثانوية بلا soft كانت تموت رغم حجز الهامش */ /* r291 صرير فتح Q=6 كان مخنوقًا */ // فتح: صرير صاعد بلا خبطة؛ قفل: خبطة قصيرة
      /* طبقات باب حقيقية: فتح = شفط جوان ثم خبطة وقوف خفيفة آخر
         المشوار؛ قفل = وشوشة هوا قبل المزلاج وطقة مزلاج ثانية */
      if (opening) { burst({ dur: 0.16, gain: 0.06, type: 'lowpass', freq: 900, freqEnd: 500, delay: 0.01, priority: 'soft' }); /* r352 */
        tone({ freq: 105, freqEnd: 70, type: 'triangle', dur: 0.10, gain: 0.07, delay: 0.34, priority: 'soft' }); /* r352 */ }
      else { burst({ dur: 0.14, gain: 0.035, type: 'bandpass', freq: 1400, freqEnd: 700, q: 0.8, priority: 'soft' }); /* r352 */
        burst({ dur: 0.03, gain: 0.09, type: 'bandpass', freq: 2300, q: 2, delay: 0.055, priority: 'soft' }); /* r352 */ }
      const ok = opening ? latch : (latch || thud); if (ok) stamp(opening ? 'doorOpen' : 'doorClose'); /* r275 فتح باب كان يكذب نجاحًا دائمًا thud=true فيختم خنقًا على صمت */ return !!ok; },
    cash() { // نقود: رنة معدنية بتوافقيات غير متناغمة + حفيف ورق
      if (!cool('cash', 0.25)) return false; if (ready()) priorityRoom(3, 2); /* r324 أجرة/نقود 3 طبقات لا حجز طبقتين */
      const a = tone({ freq: 2093, dur: 0.22, gain: 0.13, /* r275 نقود مدفونة تحت سلانسيه وراديو */ priority: 'soft' }); const stopA = lastToneStop; // أولوية فعلية: طرد الأجواء ثم الصمت عند السقف كان عكس الوعد
      const b = maxVoices >= 2 ? tone({ freq: 2960, dur: 0.16, gain: 0.08, delay: 0.015, priority: 'soft' }) : a; const stopB = lastToneStop;
      if (a && !b) { stopA?.(); return false; }
      if (!a && b) { stopB?.(); return false; }
      burst({ dur: 0.14, gain: 0.05, type: 'highpass', freq: 3200, delay: 0.05, priority: 'soft' }); /* r352 */ // حفيف فلوس ورق
      if (a || b) stamp('cash');
      return a && b;
    },
    notify(kind = 'message') { // إشعار مميز بالأذن: عرض شغل أعلى، بيت أدفأ، رسالة وسط
      const base = kind === 'offer' ? [1047, 1568] : kind === 'family' ? [659, 880] : [880, 1318];
      const nk = 'notify:' + (kind === 'offer' || kind === 'family' ? kind : 'message'); if (!cool(nk, 0.4)) return false; if (ready()) priorityRoom(3, 2); /* r324 إشعار 3 طبقات */ // صوتان soft على قد الحاجة: حجز 3 بهامش 2 كان يصمّت الإشعار والراديو شغال // r76 خنق لكل نوع // r66 soft هامشها 2 // عرض شغل لا يضيع صوته عند سقف مليان
      const a = tone({ freq: base[0], dur: 0.14, gain: 0.09, priority: 'soft' }); const stopA = lastToneStop; // عرض شغل لا يضيع صوته فعلًا
      const b = maxVoices >= 2 ? tone({ freq: base[1], dur: 0.22, gain: 0.09, delay: 0.11, priority: 'soft' }) : a; const stopB = lastToneStop;
      if (a && !b) { stopA?.(); return false; }
      if (!a && b) { stopB?.(); return false; }
      tone({ freq: 2637, dur: 0.1, gain: 0.02, delay: 0.11, priority: 'soft' }); /* r352 */ // لمعة توافقية
      if (a || b) stamp(nk);
      return a && b;
    },
    sfx(name, opts = null) { /* r264 opts لحدث الدريناج: سرعة/جهة/محور/نوع */ // أحداث موصلة كلها بلعب فعلي (حارس يتامى في chars-sound): crash/success/lowFuel/buy/expire/click/lowBattery/brake/starter/stall/gear/gearGrind/belt/key/passengerIn/fare/fuelStart/fuelDone/slidingDoor/reverseBeep/handbrake/passBy/repair/eat/chargePlug
      const table = { crash: [180, 45, 'sawtooth', 0.35, 0.2] /* r219 أسوأ تكديس كان 1.155 فيقص في أول 1ms */, success: [784, 1175, 'sine', 0.25, 0.14],
        lowFuel: [520, 390, 'square', 0.22, 0.12] /* r354 تحذير بنزين كان مدفونًا 8dB تحت سلانسيه+طرب */, buy: [990, 1320, 'sine', 0.12, 0.1],
        expire: [660, 440, 'triangle', 0.25, 0.1], click: [1500, 1200, 'square', 0.04, 0.04],
        lowBattery: [740, 554, 'square', 0.2, 0.07], reject: [392, 330, 'triangle', 0.12, 0.06] };
      if (!Object.hasOwn(table, name) && !['brake', 'starter', 'gear', 'belt', 'key', 'passengerIn', 'fare', 'fuelStart', 'fuelDone', 'slidingDoor', 'reverseBeep', 'handbrake', 'passBy', 'carryLift', 'carrySet', 'carrySlosh', 'strapCreak', 'stall', 'gearGrind', 'repair', 'eat', 'chargePlug', 'tyreScrub', 'indicator', 'indicatorOn', 'indicatorOff', 'drainCover'].includes(name)) return false;
      if (name === 'starter' && engine) return false; // مارش والموتور داير حالة مستحيلة
      if (!cool('sfx:' + name, { crash: 0.45, brake: 0.42, starter: 0.85 /* r342 فرامل مدتها0.45 وخنقها0.5 فهبطة كل نصف ثانية */, gear: 0.22, fuelStart: 0.8, passengerIn: 0.3, fare: 0.25, key: 0.22, fuelDone: 0.25, slidingDoor: 0.6, reverseBeep: 0.7, handbrake: 0.3, passBy: 1.2, carryLift: 0.3, carrySet: 0.3, carrySlosh: 0.34, strapCreak: 0.4, stall: 0.8, gearGrind: 0.5, repair: 0.6, eat: 0.5, chargePlug: 0.4, tyreScrub: 0.45, indicator: 0.3 /* r342 كاوتش مدته0.5 وخنقه0.9 فصمت0.4ث بين الصرخات */, indicatorOn: 0.15, indicatorOff: 0.15, drainCover: 0.09 }[name] ?? 0.12)) return false; /* r264 خنق دريناج90ms: أمامي وخلفي ضربتين لا ضربة واحدة مبلوعة */ // خنق لكل اسم أولًا: مخنوق لا يطرد أجواء؛ gear 0.22 نقلتان سريعتان لا تبلع الثانية
      if (name === 'crash' && ready()) priorityRoom(2, 6); /* r83 هامش سلامة +6: كلاكس+خبطة معًا فوق soft+2 كان الثاني يصمت */ else if (['starter','fuelStart','fuelDone'].includes(name) && ready()) priorityRoom(2, 2); else if (name === 'gear' && ready()) priorityRoom(3, 2); /* r291 غماز بلا priorityRoom: طرده الأجواء وقتل نغمات الراديو مع كل ومضة أبشع من موت طقة عند سقف مليان، وطبقاته soft بهامش +2 */ /* r204 غماز/فتيس 3 طبقات */ else if (['indicator','indicatorOn','indicatorOff'].includes(name) && ready()) priorityRoom(2, 3); /* r349 غماز كان يفقد طبقاته/يصمت عند تشبع هامش soft بلا طرد زخرفي */ else if (name === 'repair' && ready()) priorityRoom(6, 2); else if (name === 'eat' && ready()) priorityRoom(3, 2); else if (['passBy','reverseBeep'].includes(name) && ready()) priorityRoom(2, 2); /* r352 حجز بعدد الطبقات الحقيقي وpassBy/reverseBeep بلا حجز كانا يصمتان */ else if (['brake','slidingDoor','handbrake','carryLift','carrySet','stall','gearGrind','chargePlug','tyreScrub','drainCover' /* r300 غماز كان يطرد الأجواء والراديو عكس تعليقه */].includes(name) && ready()) priorityRoom(name === 'handbrake' ? 4 : 1, 2); /* r324 فرامل يد 4 طبقات */ /* r82 هامش على قد soft */ else if (['passengerIn','fare'].includes(name) && ready()) priorityRoom(3, 2); /* r324 راكب/أجرة 3 طبقات */ /* r83 كان مبلوعًا في تعليق r82 فأولوية راكب/أجرة ميتة */
      else if (['lowFuel','lowBattery','expire','success','buy','reject','belt'].includes(name) && ready()) priorityRoom(1, 2); else if (name === 'key' && ready()) priorityRoom(2, 2); /* r150 حدث مرة واحدة لا يموت صامتًا */ // r69 تحذير نغمة واحدة // r67 تحذير يُستهلك مرة واحدة لا يصمت عند سقف مليان // أجرة/راكب/تموين أولوية زي cash: لا صمت عند سقف مليان وإشعار موبايل يعدي // مارش/نقلة لا يضيعان عند سقف مليان والانتقال يُستهلك // فرامل صوت واحد: لا طرد أجواء ومكان فاضي
      let ok = false;
      if (name === 'crash') { // خبطة: ضجيج جسم + خبط منخفض + رنة صاج
        ok = burst({ dur: 0.4, gain: 0.32, type: 'lowpass', freq: 900, freqEnd: 160, priority: true, tag: 'crash' }) /* r343 */
          || tone({ freq: 180, freqEnd: 45, type: 'sawtooth', dur: 0.35, gain: 0.3, priority: true });
        tone({ freq: 110, freqEnd: 48, type: 'triangle', dur: 0.35, gain: 0.28, priority: true, tag: 'crash' }); /* r343 */
        tone({ freq: 1244, freqEnd: 932, type: 'triangle', dur: 0.3, gain: 0.035, delay: 0.03 });
      } else if (name === 'brake') { // صرير فرامل: ضجيج ضيق عالي ينزل
        const brakeK324 = Math.min(1, Math.max(0.35, (Number.isFinite(opts?.speed) ? Math.abs(opts.speed) : 14) / 22)) * Math.min(1, Math.max(0.45, (Number.isFinite(opts?.decel) ? Math.abs(opts.decel) : 5) / 7)); ok = burst({ dur: 0.45, gain: 0.24 * brakeK324 /* r332 صرير فرامل كان أعلى كسب مفرد مستدام فوق الكلاكس */, type: 'bandpass', freq: 2300 + 500 * brakeK324, freqEnd: 1750 + 250 * brakeK324, q: 1.4, /* r324 صرير فرامل متناسب مع السرعة والتباطؤ لا كسب ثابت وإعادة حادة */ /* r275 فرامل تحت الدعسة الكاملة 8dB RMS */ sustain: true, priority: 'soft' }) /* r256 فرامل Q4 كانت RMS -33dB رغم كسبها: باند أوسع يسمع */ /* r252 صرير فرامل كان RMS -54.5 داخل الكابينة -31dB تحت الموتور: باص خارجي ياكل 3400Hz */ /* r250 فرامل RMS -49dBFS مدفونة -25dB تحت الموتور وكانت تُسمع كاملة داخل الكابينة */ /* r82 فرامل غير سلامة: هامش +4 كلاكس/خبطة بس */
          || tone({ freq: 3200, freqEnd: 2400, type: 'sine', dur: 0.4, gain: 0.04, priority: 'soft' });
      } else if (name === 'starter') { // مارش: نبضات كرنك ثم يلقط
        ok = tone({ freq: 95, freqEnd: 70, type: 'sawtooth', dur: 0.55, gain: 0.1, sustain: true, priority: 'soft' });
        if (ok) crankUntil = (ctx?.currentTime ?? 0) + 0.55; // r72 مارش فاشل لا يقفل الموتور
        if (ok) { burst({ dur: 0.55, gain: 0.05, type: 'bandpass', freq: 600, q: 1.2, sustain: true });
          tone({ freq: 140, freqEnd: 210, type: 'sawtooth', dur: 0.25, gain: 0.08, delay: 0.55, priority: 'soft' }); }
      } else if (name === 'gear') { // r172 نقلة فتيس تتسمع: طقة بوابة ثم خبطة تعشيق أعمق
        ok = burst({ dur: 0.05, gain: 0.07, type: /* r201 طقة+خبطة+نغمة كانت 0.27 فوق الكلاكس */ 'bandpass', freq: 1500 /* r194 طقة الفتيس كانت أعلى من الكلاكس */, q: 1.6, priority: 'soft' })
          || tone({ freq: 220, freqEnd: 140, type: 'square', dur: 0.07, gain: 0.08, priority: 'soft' });
        if (ok) { burst({ dur: 0.09, gain: 0.08, type: 'bandpass', freq: 620, q: 1.1, delay: 0.055, priority: 'soft' });
          tone({ freq: 150, freqEnd: 82, type: 'triangle', dur: 0.13, gain: 0.09, delay: 0.055, priority: 'soft' }); }
      } else if (name === 'belt') { // حزام أمان: طقة قفل
        ok = burst({ dur: 0.045, gain: 0.17, type: 'bandpass', freq: 2600, q: 2, priority: 'soft' }) /* r342 طقة حزام أضعف من فتح/قفل الباب */
          || tone({ freq: 1600, type: 'square', dur: 0.04, gain: 0.05, priority: 'soft' }); // r149 حزام بعد مفتاح لا يموت
      } else if (name === 'passengerIn') { // راكب قعد والباب قفل: خبطة باب بس؛ طقة الحزام عند عبور قفله المرئي في المضيف، لا بعد 0.22ث قبل ظهوره ولا مكررة
        const latch = burst({ dur: 0.05, gain: 0.15, type: 'bandpass', freq: 1700, q: 1.5, priority: 'soft' });
        ok = latch || tone({ freq: 125, freqEnd: 60, type: 'triangle', dur: 0.18, gain: 0.24, delay: 0.03, priority: 'soft' }); if (latch) tone({ freq: 125, freqEnd: 60, type: 'triangle', dur: 0.18, gain: 0.24, delay: 0.03, priority: 'soft' });
      } else if (name === 'fare') { // قبض أجرة: معدن وورق، لا بيب نجاح عام
        ok = tone({ freq: 2093, dur: 0.22, gain: 0.13, priority: 'soft' }); /* r291 أجرة مدفونة 12dB تحت السلانسيه: بقت بمستوى النقود */
        tone({ freq: 2960, dur: 0.16, gain: 0.08, delay: 0.015, priority: 'soft' });
        burst({ dur: 0.16, gain: 0.055, type: 'highpass', freq: 3200, delay: 0.06, priority: 'soft' });
      } else if (name === 'fuelStart') { // مسدس بنزين: طقة ثم سائل يجري
        ok = burst({ dur: 0.05, gain: 0.13, type: 'bandpass', freq: 2100, q: 2, priority: 'soft' })
          || tone({ freq: 1400, freqEnd: 900, type: 'square', dur: 0.12, gain: 0.05, priority: 'soft' });
        burst({ dur: 0.7, gain: 0.10, type: 'lowpass', freq: 900, freqEnd: 620, delay: 0.06, priority: 'soft', decayTo: 0.45 }); /* r342 سائل بنزين كان يموت بعد250ms رغم مدة0.7ث */
      } else if (name === 'fuelDone') { // مسدس فصل: طقة إغلاق وخبط غطا
        const latch2 = burst({ dur: 0.05, gain: 0.15, type: 'bandpass', freq: 2400, q: 2, priority: 'soft' });
        ok = latch2 || tone({ freq: 180, freqEnd: 90, type: 'triangle', dur: 0.14, gain: 0.12, delay: 0.08, priority: 'soft' }); if (latch2) tone({ freq: 180, freqEnd: 90, type: 'triangle', dur: 0.14, gain: 0.12, delay: 0.08, priority: 'soft' });
      } else if (name === 'slidingDoor') { // باب ميكروباص منزلق: جري على السكة ثم خبطة قفل
        ok = burst({ dur: 0.42, gain: 0.11, type: 'bandpass', freq: 700, freqEnd: 1500, q: 2.5, sustain: true, priority: 'soft' })
          || tone({ freq: 320, freqEnd: 520, type: 'triangle', dur: 0.4, gain: 0.05, priority: 'soft' });
        if (ok) burst({ dur: 0.06, gain: 0.14, type: 'bandpass', freq: 1100, q: 1.2, delay: 0.44 }); // المزلاج
      } else if (name === 'reverseBeep') { // بيب رجوع نقل/ميكروباص: نغمة مربعة قصيرة مزدوجة
        ok = tone({ freq: 1046, type: 'square', dur: 0.13, gain: 0.09, priority: 'soft', tag: 'reverseBeep' }); /* r354 بيب ريفرس كان 11dB تحت سلانسيه الكابينة */ /* r353 وسم حماية تصغير الجودة كان غير ممرر فيُقتل التحذير أولًا */
        if (ok) tone({ freq: 1046, type: 'square', dur: 0.13, gain: 0.09, delay: 0.2, priority: 'soft', tag: 'reverseBeep' });
      } else if (name === 'handbrake') { // فرامل يد: تكات سقاطة صاعدة
        ok = burst({ dur: 0.03, gain: 0.11, type: 'bandpass', freq: 2400, q: 2, priority: 'soft' })
          || tone({ freq: 1500, type: 'square', dur: 0.03, gain: 0.05, priority: 'soft' });
        if (ok) for (let i = 1; i <= 3; i++)
          burst({ dur: 0.025, gain: 0.09, type: 'bandpass', freq: 2400 + i * 250, q: 2, delay: i * 0.055, priority: 'soft' }); /* r324 تكات سقاطة فرامل اليد كلها soft لا تموت صامتة عند السقف */
      } else if (name === 'passBy') { // عربية تعدي جنبك: هواء وكاوتش يعلو ويهبط (خارجي، تكتمه الكابينة)
        ok = burst({ dur: 0.9, gain: 0.20, type: 'lowpass', freq: 500, freqEnd: 1400, sustain: true, outside: true, priority: 'soft' }) /* r352 passBy كان يصمت كليًا عند السقف */ /* r264 passBy كان مدفونًا RMS كابينة-46dB */
          || tone({ freq: 180, freqEnd: 120, type: 'sawtooth', dur: 0.8, gain: 0.04, outside: true });
        if (ok) burst({ dur: 0.7, gain: 0.11, type: 'lowpass', freq: 1300, freqEnd: 420, delay: 0.55, sustain: true, outside: true, priority: 'soft' }); /* r352 */
      } else if (name === 'carryLift') { // رفع جركن/شنطة: مقبض يشد وخبط سائل خفيف
        ok = burst({ dur: 0.05, gain: 0.09, type: 'bandpass', freq: 900, freqEnd: 600, q: 1.6, priority: 'soft' })
          || tone({ freq: 240, freqEnd: 170, type: 'triangle', dur: 0.09, gain: 0.06, priority: 'soft' });
        if (ok) burst({ dur: 0.16, gain: 0.035, type: 'bandpass', freq: 520, freqEnd: 380, q: 2.2, delay: 0.07 });
      } else if (name === 'carrySet') { // حط الحمل على الأرض: خبطة قاعدة مكتومة
        ok = tone({ freq: 120, freqEnd: 62, type: 'triangle', dur: 0.14, gain: 0.13, priority: 'soft' });
        if (ok) burst({ dur: 0.08, gain: 0.05, type: 'lowpass', freq: 500, freqEnd: 260, delay: 0.01 });
      } else if (name === 'carrySlosh') { // سائل يخبط في جركن ماشي: وشوشة منخفضة قصيرة
        ok = burst({ dur: 0.14, gain: 0.09, type: 'bandpass', freq: 640, freqEnd: 420, q: 1.4 }) /* r264 سائل جركن كان RMS-55.9dB */
          || tone({ freq: 300, freqEnd: 220, type: 'sine', dur: 0.1, gain: 0.02 });
      } else if (name === 'tyreScrub') { // كاوتش يصرخ في ملف جامد: ضجيج ضيق عالٍ يهبط مع فك اللفة، صوت واحد بس في السقف وخنق 0.9ث
        ok = burst({ dur: 0.5, gain: 0.20, type: 'bandpass', freq: 2600, freqEnd: 1900, q: 3.5, sustain: true, priority: 'soft' }) /* r264 كاوتش ملف Q11 كان RMS-54.2dB */
          || tone({ freq: 2400, freqEnd: 1850, type: 'sine', dur: 0.45, gain: 0.028, priority: 'soft' });
      } else if (name === 'strapCreak') { // حزام/جلد يزيّق تحت شد فرملة أو ملف
        ok = burst({ dur: 0.18, gain: 0.09, type: 'bandpass', freq: 1500, freqEnd: 2100, q: 2 }) /* r264 زيق حزام كان RMS-56.1dB */
          || tone({ freq: 1250, freqEnd: 1650, type: 'sine', dur: 0.14, gain: 0.018 });
      } else if (name === 'stall') { stopEngine(); /* r300 stall كان يرن فوق سلانسيه لسه بيدور */ // موتور بطّل: فرقعات نازلة ثم سكوت
        ok = tone({ freq: 115, freqEnd: 38, type: 'sawtooth', dur: 0.5, gain: 0.11, priority: 'soft' })
          || burst({ dur: 0.4, gain: 0.09, type: 'lowpass', freq: 520, freqEnd: 160, priority: 'soft' });
        if (ok) for (let i = 0; i < 3; i++)
          burst({ dur: 0.06, gain: 0.07 - i * 0.018, type: 'lowpass', freq: 620 - i * 150, delay: 0.10 + i * 0.14 });
      } else if (name === 'gearGrind') { // ريفرس والعربية ماشية: طحن تروس
        ok = burst({ dur: 0.28, gain: 0.11, decayTo: 0.5, type: 'bandpass', freq: 2800, freqEnd: 1850, q: 2.5, priority: 'soft' }) /* r354 طحن غيار كان يموت بالغلاف الأسي بعد 100ms */ /* r264 طحن غيار كان RMS-48dB */
          || tone({ freq: 1450, freqEnd: 920, type: 'square', dur: 0.22, gain: 0.035, priority: 'soft' });
        if (ok) burst({ dur: 0.16, gain: 0.08, type: 'bandpass', freq: 3300, freqEnd: 2400, q: 3, delay: 0.07 });
      } else if (name === 'drainCover') { /* r264 غطاء/شبكة دريناج: حدث المضيف كان يتبعت ولا مستمع له فالعبور صامت؛ معدن قصير + ثد، كسب مع السرعة وبان جهة العجلة */
        const d264 = (opts && typeof opts === 'object') ? opts : {}; const spd264 = Number.isFinite(+d264.speedMps) ? Math.abs(+d264.speedMps) : 5; const k264 = Math.min(1, Math.max(0.25, spd264 / 12)); const pan264 = d264.side === 'left' ? -0.45 : d264.side === 'right' ? 0.45 : 0; const grate264 = d264.kind === 'grate';
        ok = burst({ dur: grate264 ? 0.09 : 0.07, gain: 0.06 + 0.10 * k264, type: 'bandpass', freq: grate264 ? 2600 : 2100, freqEnd: grate264 ? 1900 : 1500, q: 3, pan: pan264, priority: 'soft' })
          || tone({ freq: 140, freqEnd: 80, type: 'triangle', dur: 0.09, gain: 0.05 + 0.05 * k264, pan: pan264, priority: 'soft' });
        if (ok) tone({ freq: 140, freqEnd: 80, type: 'triangle', dur: 0.09, gain: 0.05 + 0.05 * k264, pan: pan264, priority: 'soft' });
      } else if (name === 'repair') { // ميكانيكي: سقاطة مفتاح ثم خبطة صاج
        ok = burst({ dur: 0.03, gain: 0.15, type: 'bandpass', freq: 1850, q: 2.5, priority: 'soft' })
          || tone({ freq: 1250, type: 'square', dur: 0.04, gain: 0.05, priority: 'soft' });
        if (ok) { for (let i = 1; i <= 4; i++)
            burst({ dur: 0.025, gain: 0.085, type: 'bandpass', freq: 1850 + i * 140, q: 2.5, delay: i * 0.07, priority: 'soft' }); /* r352 سقاطة إصلاح كانت طقة واحدة عند السقف */
          tone({ freq: 640, freqEnd: 415, type: 'triangle', dur: 0.16, gain: 0.09, delay: 0.36, priority: 'soft' }); /* r352 */ }
      } else if (name === 'eat') { // أكل: مضغتان وبلعة، لا رنة شراء عامة
        ok = burst({ dur: 0.12, gain: 0.055, type: 'lowpass', freq: 720, freqEnd: 430, priority: 'soft' })
          || tone({ freq: 320, freqEnd: 210, type: 'sine', dur: 0.12, gain: 0.04, priority: 'soft' });
        if (ok) { burst({ dur: 0.11, gain: 0.045, type: 'lowpass', freq: 660, freqEnd: 400, delay: 0.19, priority: 'soft' }); /* r352 مضغة ثانية كانت تموت عند السقف */
          tone({ freq: 300, freqEnd: 175, type: 'sine', dur: 0.16, gain: 0.035, delay: 0.36, priority: 'soft' }); /* r352 */ }
      } else if (name === 'chargePlug') { // فيشة شحن موبايل: طقة توصيل ونغمة تأكيد
        ok = burst({ dur: 0.04, gain: 0.15, type: 'bandpass', freq: 2470, q: 2, priority: 'soft' })
          || tone({ freq: 1500, type: 'square', dur: 0.04, gain: 0.045, priority: 'soft' });
        if (ok) tone({ freq: 880, freqEnd: 1318, type: 'sine', dur: 0.15, gain: 0.055, delay: 0.06, priority: 'soft' }); /* r352 */
      } else if (name === 'indicator' || name === 'indicatorOn' || name === 'indicatorOff') { // r181 تيك على حافة التنوير وتاك على حافة الفصل فعلًا: جدولة 95ms كانت تيجي واللمبة منوّرة (دورة 667ms تنوير 367) فتيك-تاك مضغوط وصمت طويل
        const on181 = name !== 'indicatorOff';
        ok = burst({ tag: 'indicator', dur: on181 ? 0.035 : 0.03, gain: on181 ? AUDIO_LEVELS.indicatorOn : AUDIO_LEVELS.indicatorOff /* r217 طقة ريليه أقصر وأحدّ لا نفخة 50ms */ /* r214 ريليه الغماز كان يبتلع سلانسيه الكابينة كله كل ومضة */ /* r201 ريليه+جسم+تكة كان 0.17 يبتلع سلانسيه الكابينة */ /* r199 ريليه غماز كان أعلى من الكلاكس +5.5dB */, type: 'bandpass', freq: on181 ? 2600 : 1500, q: 2.2, priority: 'soft' }) /* r337 غماز كان ياكل هامش +6 فيؤخر كلاكس السلامة */ /* r332 غماز كان يصمت عند سقف low المليان */
          || tone({ freq: on181 ? 1700 : 1200, type: 'square', dur: 0.018, gain: 0.03, priority: 'soft' });
        if (ok) { tone({ freq: 150, freqEnd: 98, type: 'triangle', dur: 0.045, gain: on181 ? AUDIO_LEVELS.indicatorBody : 0.040, priority: 'soft', tag: 'indicator' }); /* r342 جسم غماز كان يستهلك هامش سلامة الكلاكس/الحادث */ /* r332 جسم الغماز مع طقته عند السقف */ /* r217 جسم ريليه أعمق تحت الطقة */ /* r214 جسم التاك أهدى من التيك زي الحقيقي */ /* r187 جسم ريليه أعمق تحت التيك */
          burst({ dur: 0.018, gain: on181 ? 0.009 : 0.007, type: 'bandpass', freq: 2900, q: 2.4, delay: 0.045, priority: 'soft' }); } /* r187 تكة استقرار ذراع الريليه بعد 45ms: تيك-تك صغير زي الحقيقي لا طقة واحدة مسطحة */
      } else if (name === 'key') { // مفتاح/ريموت: بيب قصير مزدوج أو لا شيء
        if (maxVoices >= 2 && active + fading + 2 > maxVoices + 2) return false; // r149 سقف soft بعد priorityRoom // r66 نصف صوت بلا ختم خنق ممنوع
        ok = tone({ freq: 1568, type: 'square', dur: 0.07, gain: 0.09, priority: 'soft' }); /* r275 مفتاح -26dB ذروة مدفون */
        if (ok) tone({ freq: 1568, type: 'square', dur: 0.07, gain: 0.09, delay: 0.13, priority: 'soft' });
      } else {
        const t = table[name];
        ok = tone({ freq: t[0], freqEnd: t[1], type: t[2], dur: t[3], gain: t[4], tag: name === 'lowFuel' ? 'lowFuel' : undefined, priority: ['lowFuel','lowBattery','expire','success','buy','reject'].includes(name) ? 'soft' : undefined }); /* r353 */ /* r149 click وحده أدنى عمدًا */ // r67 تحذير بأولوية فعلية لا طرد أجواء ثم صمت
      }
      if (ok) stamp('sfx:' + name); return !!ok; },
    step(speed = 1.4, delay = 0, surface = 'asphalt', opts = null) { const carryW = opts?.carry === 'bag' ? 1 : opts?.carry === 'tray' ? 0.5 : 0; // شايل جركن: خطوة أتقل وأعمق
      const v = Number.isFinite(speed) ? Math.min(4.2, Math.max(0.3, speed)) : 1.4;
      const d = Number.isFinite(delay) ? Math.min(1, Math.max(0, delay)) : 0; const gap = v > 2 ? 0.12 : 0.18;
      if (!ready() || (ctx.currentTime + d) - (lastAt.step ?? -9) < gap) return false; // خطوة مجدولة بعد فريم بطيء: الخنق على زمن سماعها لا زمن النداء
      if (maxVoices >= 2 && active + fading + 2 > maxVoices) return false; // r66 خطوة صوتين أو لا شيء بلا ختم
      // سطح: أسفلت خشن، بلاط طقة، تراب مكتوم. ضجيج كعب + خبط جسم.
      const surfTable = { asphalt: [1400, 0.075], tile: [2600, 0.05], dirt: [520, 0.1] }; const surf = Object.hasOwn(surfTable, surface) ? surfTable[surface] : surfTable.asphalt; // constructor/__proto__ كانا NaN
      footSide = -footSide; // قدم يمين/شمال بالتبادل: بان خفيف لا خطوة في النص دايمًا
      const pan = footSide * 0.16;
      const scuff = burst({ dur: surf[1], gain: 0.05 + v * 0.014, type: 'bandpass', freq: surf[0] * (0.9 + Math.random() * 0.25), q: 0.9, delay: d, pan });
      const thump = tone({ freq: (90 + v * 14) * (1 - carryW * 0.18), freqEnd: (55 + v * 8) * (1 - carryW * 0.15), type: 'triangle', dur: v > 2 ? 0.055 : 0.07, gain: (0.05 + v * 0.01) * (1 + carryW * 0.45), delay: d, pan });
      burst({ dur: 0.035, gain: 0.022 + v * 0.006, type: 'bandpass', freq: surf[0] * 1.5, q: 1.1, delay: d + Math.min(0.09, 0.16 / v), pan }); // صباع القدم بعد الكعب بفاصل يقصر مع السرعة
      const ok = scuff || thump;
      if (ok) lastAt.step = ctx.currentTime + d; return !!ok; },
    // أجواء شارع مصري: همهمة مدينة منخفضة من ضجيج مفلتر بموجة بطيئة.
    // المضيف ينادي setAmbience(level01) عند تغير الزحمة/المكان؛ عقدة واحدة
    // بصوت واحد في السقف، و0 يطفيها. بلا buffer ترجع false بأمان.
    // r205 راديو مسموع فعلًا (دليل r198/r199: المحطة اتبدلت بلا صوت 6ث).
    // أسباب الصمت القديمة: كسب محطة .016-.045 أي 12-30dB تحت الموتور
    // (.078-.158) فتتغطى، وبوابة active>=maxVoices-3 كانت تُسكت التكة
    // كلها على Low (موتور2+أجواء1+وشوشة1=4 وأي عابر يبلغ 5)، ولا
    // استئناف سياق من مسار الراديو نفسه. الإصلاح: باص مستقل، كسب
    // بمستوى الموتور لا فوقه، نواة المحطة أولًا بأولوية soft فالزخرفة
    // تسقط عند السقف لا المحطة، تشويش تنقّل قصير ثم محطة واضحة،
    // واستئناف سياق معلّق عند التبديل/فك البوز (الضغطة في index تستدعي
    // unlock أولًا فالاستئناف داخل إيماءة المستخدم). كله مولّد محليًا.
    setRadio(station) { const stopRadio = () => { for (const e of [...transients]) if (e.tag === 'radio') e.stop(); radioStatic = null; }; if (!['off','shaabi','tarab','news'].includes(station)) return radioStation; const st = station; /* r285 محطة مجهولة كانت تطفي الراديو */
      if (st === radioStation && (st === 'off' || radioTimer)) { if (st !== 'off' && ctx && ctx.state !== 'running' && ctx.state !== 'closed') resumeCtx(ctx); return radioStation; }
      const resume351 = radioResume351; radioResume351 = false; stopRadio(); radioStation = st; if (!resume351) radioStep = 0; radioTuneUntil = 0; /* r352 */ // r72 نغمة المحطة القديمة لا تكمل فوق الجديدة/بعد القفل
      if (radioTimer) { clearInterval(radioTimer); radioTimer = null; }
      if (st === 'off') return radioStation;
      if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') resumeCtx(ctx); // سياق معلّق: التبديل نفسه يطلب الاستئناف لا صمت للأبد
      if (!radioPaused && ready() && !resume351) { curTag = 'radio'; try { burst({ dur: 0.3, /* r352 وشوشة تنقّل عند تبديل محطة بس لا فك بوز */ decayTo: 0.5, /* r337 تشويش تنقل كان مدفونًا -26dB بغلاف أسي لصفر */ gain: 0.11, type: 'bandpass', freq: 2100, freqEnd: 850, q: 0.55, radio: true, priority: 'soft' }); } finally { curTag = null; }
        radioTuneUntil = ctx.currentTime + 0.3; } // تشويش تنقّل مسموع ثم محطة واضحة، لا قطع صامت ولا نغمة فوق الوشوشة
      const bpm = st === 'shaabi' ? 132 : st === 'tarab' ? 84 : 60;
      const tick = () => { if (radioPaused || !ready() || radioStation !== st) return; curTag = 'radio'; try {
        /* وشوشة سماعة راديو ثابتة تحت المحطة (مصدر ضجيج واحد،
           صوت واحد في السقف) تُبنى مرة وتُستعاد لو أوقفها بوز */
        if ((!radioStatic || radioStatic.done) && active + fading < maxVoices - 1) { try {
          const buf = noise();
          if (buf) { const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.playbackRate.value = 1.7;
            const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 0.35;
            const g = ctx.createGain(); g.gain.value = 0.0001; try { g.gain.setTargetAtTime(0.07, ctx.currentTime, 0.03) /* r275 وشوشة مدفونة 23dB تحت الليد */ /* r270 وشوشة أقل قناعًا فوق الليد */; } catch { g.gain.value = 0.075; } /* r256 وشوشة راديو كانت -44.7dB ميتة */ /* r250 وشوشة كانت تبدأ بطقة -33dBFS عند كل إعادة بناء */
            src.connect(bp); bp.connect(g); if (radioBus) g.connect(radioBus); else { const fg332 = ctx.createGain(); fg332.gain.value = RADIO_BUS_GAIN * duckFactor349('radio') /* r349 */; g.connect(fg332); fg332.connect(master); } /* r332 وشوشة راديو كانت تهرب من الباص والداكينج عند فشل إنشائه فتعلو 7.5dB */
            const entry = registerTransient(src, [src, bp, g]);
            entry.tag = 'radio'; radioStatic = entry;
            src.onended = () => { if (radioStatic === entry) radioStatic = null; entry.finish(); };
            try { try { src.start(); } catch { if (radioStatic === entry) radioStatic = null; entry.finish?.(false); } } /* r285 فشل start وشوشة كان يسرّب صوتًا من السقف للأبد */ catch { if (radioStatic === entry) radioStatic = null; entry.finish?.(false); } } /* r285 فشل start وشوشة كان يسرّب صوتًا من السقف للأبد */
        } catch {} }
        if (ctx.currentTime < radioTuneUntil) return; // لسه بنتنقّل: الوشوشة بس، النغمة تبدأ واضحة
        const s = radioStep++;
        const crowded = active + fading >= maxVoices - 1; const corePrio = crowded ? 'soft' : false; // سقف ضيق: النواة بس بأولوية، لا صمت كامل ولا تجاوز سقف في العادي
        if (st === 'shaabi') { // شعبي بمقسوم: دم دم تك دم تك + باص حجاز وليد مزخرف، النواة أولًا
          const step8 = s % 8;
          if (step8 === 0 || step8 === 2 || step8 === 5) { if (tone({ freq: 165, freqEnd: 72, type: 'sine', dur: .17, gain: step8 === 0 ? .19 : .15, radio: true, priority: corePrio })) radioNotes++;
            burst({ dur: .03, gain: .065, type: 'bandpass', freq: 950, q: 0.9, radio: true }); } // طقة جلد الدم: سماعة موبايل لا تسمع 52Hz وحدها
          const lead = [440,466.2,554.4,659.3,554.4,466.2,440,392][step8];
          if (s % 2 === 1) { if (tone({ freq: lead, type: 'square', dur: .15, gain: .20, /* r353 ليد شعبي كان فوق سلانسيه الكابينة +1..2.3dB خلاف نية r319 */ /* r324 شعبي كان مدفونًا ~5dB تحت طرب/أخبار بعد خفض الباص: trim +3dB ولسه تحت ذروتهما */ /* r275 ليد شعبي كان أعلى من الكلاكس RMS قبل الداكينج */ /* r270 ليد شعبي كان مدفونًا بالفورمانت والغلاف RMS -29dB */ /* r256 ليد شعبي يتعادل مع باقي المحطات */ formant: 950, detune: 6, radio: true, priority: corePrio, decayTo: 0.55 }) /* r242 ليد شعبي كان مدفونًا بالغلاف والفورمانت */) radioNotes++;
            if (!crowded && step8 === 3) tone({ freq: lead * 1.059, type: 'square', dur: .07, gain: .035, delay: .09, formant: 1400, detune: 6, radio: true }); } // زخرفة نصف تون حجازية
          if (!crowded && s % 2 === 0) tone({ freq: [110,110,130.8,110,98,98,146.8,130.8][Math.floor(s/2) % 8] * 2, type: 'triangle', dur: .2, gain: .085, radio: true }); // باص أوكتاف أعلى: يُسمع على سماعة موبايل
          if (!crowded && (step8 === 4 || step8 === 7)) burst({ dur: .045, gain: .10, type: 'bandpass', freq: 3200, q: 1.1, radio: true }); // تك
          if (!crowded && step8 === 6) burst({ dur: .05, gain: .07, type: 'highpass', freq: 6500, radio: true }); // صاجات
        } else if (st === 'tarab') { // طرب: جملة عود بسكتات تنفس + رق + قرار منخفض
          const oud = [293.7,311.1,370,440,0,370,311.1,293.7,261.6,293.7,370,440,523.3,0,440,293.7][s % 16];
          if (oud && tone({ freq: oud, type: 'triangle', dur: .32, gain: .30, /* r275 طرب كان تحت موتور الدعسة وذروته 8dB تحت الأخبار */ /* r270 طرب أعلى */ /* r256 طرب كان أعلى المحطات بـ8dB عن الأخبار */ formant: 700 /* r270 فورمانت أقرب للأساسي */ /* r247 فورمانت900 ياكل 8.5dB من عود الطرب فكان مدفونًا 10dB تحت الأخبار */, detune: -4, radio: true, priority: corePrio, decayTo: 0.4 })) radioNotes++;
          if (!crowded && s % 8 === 0) tone({ freq: 146.8, type: 'sine', dur: .8, gain: .06, radio: true });
          if (!crowded && s % 4 === 2) burst({ dur: .04, gain: .04, type: 'highpass', freq: 7000, radio: true });
        } else { // أخبار وطريق: كلام مذيع تركيبي بجمل وسكتات + تنبيه مرور، بلا أي صوت حقيقي
          const phrase = s % 12;
          if (phrase < 8 && s % 2 === 0) { const f0 = 145 + ((s * 7) % 5) * 16;
            if (tone({ freq: f0, freqEnd: f0 * 0.92, type: 'sawtooth', dur: .34, gain: .34, /* r353 مذيع أخبار كان فوق سلانسيه الكابينة */ /* r349 أخبار كانت أضعف المحطات ~6dB RMS فنطقت أوضح */ /* r256 أخبار كانت أضعف المحطات RMS -29.5dB */ formant: 450 /* r270 */ /* r247 أخبار ذروتها -16 مقابل طرب -25.9 بنفس الكسب الاسمي */, detune: -8, radio: true, priority: corePrio, decayTo: 0.55 /* r349 */ })) radioNotes++; }
          if (!crowded && phrase === 9) burst({ dur: .3, gain: .02, type: 'bandpass', freq: 2400, q: 0.5, radio: true }); // وشوشة بين الجمل
          if (s % 32 === 31) { tone({ freq: 880, type: 'sine', dur: .12, gain: .05, radio: true, priority: 'soft' }); tone({ freq: 880, type: 'sine', dur: .12, gain: .05, delay: .18, radio: true }); }
        } } finally { curTag = null; } };
      const stepMs231 = 60000 / bpm / 2; radioTimer = setTimeout(() => { tick(); radioTimer = setInterval(tick, stepMs231); radioTimer?.unref?.(); }, 330); radioTimer?.unref?.(); /* r231 kick+interval كانا يلزقان أول نغمتين (طرب فجوة 27ms بدل 357) */
      return radioStation; },
    get radio() { return radioStation; },
    get radioPaused() { return radioPaused; },
    // حالة معلنة للواجهة/اللوج: المحطة، السياق، الكتم، وعدد النغمات
    // المجدولة فعلًا — «شغال» لا تُقال إلا وaudible حقيقية.
    get radioState() { const running = !!(unlocked && ctx?.state === 'running');
      return { station: radioStation, paused: radioPaused, ctx: ctx?.state ?? 'none', unlocked: running,
        muted, volume: level, busGain: radioBus ? radioBus.gain.value : 0 /* r270 busGain كان يكذب أثناء الداكينج */, notes: radioNotes, voices: active,
        audible: radioStation !== 'off' && !!radioTimer && !radioPaused && running && !muted && level > 0 && !globalThis.document?.hidden /* r342 راديو كان يدّعي مسموعًا وهو صامت في تبويب مخفي */ /* r252 بلا مؤقّت لا صوت */ }; },
    setRadioPaused(v) { radioPaused = !!v; if (radioPaused) { if (radioTimer) { clearInterval(radioTimer); clearTimeout(radioTimer); radioTimer = null; } /* r326 مؤقت راديو كان يستيقظ ~15800مرة/ساعة في البوز بلا عمل */ for (const e of [...transients]) if (e.tag === 'radio') e.stop(); radioStatic = null; }
      else { if (radioStation !== 'off' && ctx && ctx.state !== 'running' && ctx.state !== 'closed') resumeCtx(ctx); if (radioStation !== 'off' && !radioTimer) { const st302 = radioStation; radioStation = 'off'; radioResume351 = true; try { api.setRadio(st302); } catch {} } } /* r352 */ /* r302 فك بوز راديو مؤقته مقتول بالإخفاء كان صمتًا للأبد */ // فك بوز من ضغطة: استئناف لا صمت
      return radioPaused; },
    setAmbience: setAmbienceInner,
    stopAmbience() { ambienceLevel = 0; return stopAmbienceInner(); }, // إيقاف صريح لا يُبعث بعد كتم؛ الطرد/البوز داخليان يحتفظان بالمستوى
    get ambienceOn() { return !!ambience && ctx?.state !== 'closed'; },
    // كلاكس مرور بعيد: نغمتان مكتومتان بمسافة واتجاه. المضيف/المرور يناديه
    // عند كلاكس عربية تانية؛ الخنق يمنع سيل كلاكسات يغطي صوت اللاعب.
    trafficHorn(o) { const { dist = 30, pan = 0 } = (o && typeof o === 'object') ? o : {}; // null لا يرمي للمضيف
      const d = Number.isFinite(dist) ? Math.min(160, Math.max(4, dist)) : 30;
      if (active + fading + Math.min(2, maxVoices) > maxVoices + 2 || !cool('traffic', 0.9)) return false; /* r291 بوابة صلبة كانت ترفض كلاكس المرور دائمًا على Low والراديو شغال */ // مكان لصوتين قبل البدء: لا تدوير عقد بلا صوت
      const gain = Math.max(0.012, Math.min(0.10, 2.0 / (d + 10))); /* r337 كلاكس مرور كان +2.5dB فوق كلاكس اللاعب حتى 16م ويضخ الليميتر 5dB */ /* r330 كلاكس مرور كان مدفونًا 11-22dB تحت الموتور عند 18-80م */ /* r310 كلاكس مرور بلا إحساس مسافة عند الطرفين */ /* r291 بعيد 80م كان -13dB تحت السلانسيه */ /* r256 كلاكس مرور بعيد كان ميتًا داخل الكابينة عند 30-160م */ /* r231 أرضية 0.02 كانت تجمد مستوى كلاكس المرور من 60 لـ160م */ /* r219 كلاكس مرور 80م كان يبتلع في الأجواء */ /* r204 كلاكس مرور مسافة حقيقية */ // r73 أرضية كسب: كلاكس 80م كان تحت الأجواء بـ15dB فمهدور // 1/d: 160م أبعد بجد من 80م لا أرضية مسطحة // كابينة تكتمه عبر باص الخارجي
      const lp = Math.max(380, 2600 - d * 14); /* r231 تيمبر البعيد كان يجمد عند 500Hz */ // البعيد مكتوم: العالي يضيع في الهوا
      const formant291 = Math.max(500, Math.min(950, 950 - (d - 20) * 7.5)); /* r291 فورمانت المسافة كان ثابت 950 في كل المدى المستعمل 18-80م */ const a = tone({ freq: 392, type: 'sawtooth' /* r337 مربعة أعلى RMS من منشار اللاعب */, dur: 0.32, gain, pan, outside: true, sustain: true, formant: formant291, priority: 'soft' }); const stopA = lastToneStop;
      const b = maxVoices >= 2 ? tone({ freq: 494, type: 'sawtooth', dur: 0.32, gain: gain * 0.85, pan, outside: true, sustain: true, formant: formant291, priority: 'soft' }) : a; const stopB = lastToneStop; // النغمتان نفسهن على باص الخارجي والبان، لا الضجيج بس
      if (a && !b) { stopA?.(); return false; }
      if (!a && b) { stopB?.(); return false; }
      burst({ dur: 0.3, gain: gain * 0.35, type: 'lowpass', freq: lp, pan, outside: true, sustain: true, priority: 'soft' }); // هواء/جسم البوق
      if (a || b) stamp('traffic');
      return !!(a && b);
    },
    // عينات صوت راكب للاختيار بس (passenger-voice.mjs): الافتراضي
    // none ولا تشغيل تلقائي في اللعب. صوت واحد في السقف: مذبذب
    // واحد ترددُه وفورمانتُه وكسبُه مجدولة مقطعًا مقطعًا.
    get passengerVoiceOptions() { return PASSENGER_VOICE_OPTIONS; },
    passengerVoicePreview(id, kind = 'sample') {
      const plan = planPassengerVoice(id, kind);
      if (!plan) return false; // none/مجهول: صمت مقصود لا خطأ
      const planDur302 = plan[plan.length - 1].delay + plan[plan.length - 1].dur; if (ctx && ctx.currentTime < passengerVoiceUntil310) return false; /* r310 معاينة تانية كانت تركب فوق الأولى لأن الخنق يقارن بالخطة الجديدة */ if (!cool('passengerVoice', planDur302 + 0.05)) return false; /* r302 خنق 0.9ث أقصر من عينة الحاج 1.31ث فمعاينة تانية تركب فوق الأولى وتضاعف المستوى */
      if (ready()) priorityRoom(1, 2);
      if (active + fading >= maxVoices + 2) return false;
      const t0 = ctx.currentTime + 0.02;
      let osc = null, bp = null, g = null, entry = null;
      try {
        osc = ctx.createOscillator(); osc.type = 'sawtooth';
        bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.1;
        let bp2 = null, g2 = null;
        try { bp2 = ctx.createBiquadFilter(); bp2.type = 'bandpass'; bp2.Q.value = 2.2;
          g2 = ctx.createGain(); g2.gain.value = 0.35; } catch {} // فورمانت ثانٍ أضعف
        g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0);
        for (const s of plan) {
          const a = t0 + s.delay, b = a + s.dur;
          osc.frequency.setValueAtTime(Math.max(40, s.freq), a);
          osc.frequency.exponentialRampToValueAtTime(Math.max(40, s.freqEnd), b);
          if (s.wobble) for (let k = 1; k <= 2; k++) // رعشة الحاج: تذبذب تردد خفيف
            osc.frequency.linearRampToValueAtTime(Math.max(40, s.freq * (1 + (k % 2 ? s.wobble : -s.wobble))), a + s.dur * k / 3); /* r352 رعشة الحاج كانت قفزات تردد لا اهتزاز */
          bp.frequency.setValueAtTime(s.formant, a);
          bp.frequency.exponentialRampToValueAtTime(s.formant * 1.12, b);
          if (bp2) { bp2.frequency.setValueAtTime(s.formant2 ?? s.formant * 2.4, a);
            bp2.frequency.exponentialRampToValueAtTime((s.formant2 ?? s.formant * 2.4) * 1.08, b); }
          g.gain.setValueAtTime(0.0001, a);
          g.gain.linearRampToValueAtTime(Math.max(0.0002, s.gain), a + Math.min(s.attack ?? 0.035, s.dur * 0.3)); /* r302 هجوم أسي كان صامتًا عمليًا لحد 90% من زمنه ثم قفزة: خطي يوصل نص الذروة في نص الهجوم */
          g.gain.setValueAtTime(Math.max(0.0002, s.gain), Math.max(a + 0.04, b - Math.min(0.06, s.dur * 0.35)));
          g.gain.exponentialRampToValueAtTime(0.0001, b); /* r302 تحرر ثابت 45ms كان 42% من أقصر مقطع وقطعًا مفاجئًا في أطوله */
        }
        const end = t0 + plan[plan.length - 1].delay + plan[plan.length - 1].dur;
        osc.connect(bp); bp.connect(g); g.connect(master);
        if (bp2 && g2) { osc.connect(bp2); bp2.connect(g2); g2.connect(g); }
        curTag = 'passenger'; entry = registerTransient(osc, [osc, bp, g, bp2, g2]); curTag = null; /* r332 وسم معاينة الراكب عشان تصغير الجودة ينضف داكينجها */
        osc.onended = () => entry.finish();
        osc.start(t0); osc.stop(end + 0.03); passengerVoiceUntil310 = end; try { applyDuck349(0.03); if (passengerDuckTimer314) clearTimeout(passengerDuckTimer314); const duckRelease351 = () => { if (ctx && ctx.currentTime < passengerVoiceUntil310 - 0.001) { passengerDuckTimer314 = setTimeout(duckRelease351, Math.max(5, (passengerVoiceUntil310 - ctx.currentTime) * 1000 + 20)); passengerDuckTimer314?.unref?.(); return; } passengerDuckTimer314 = null; applyDuck349(0.08); }; passengerDuckTimer314 = setTimeout(duckRelease351, Math.max(0, (end - ctx.currentTime) * 1000)); /* r352 مؤقّت حائط مبكر كان يسيب الراديو مخفّضًا للأبد */ passengerDuckTimer314?.unref?.(); } catch {} /* r349 معاينة راكب بداكينج مالك واحد للموتور وطبقاته والأجواء والراديو */ /* r324 راكب يبدأ أثناء كلاكس ممسوك ينزّل الراديو فورًا لهدف الراكب النسبي، ولا يرفعه عند انتهائه فوق داكينج الكلاكس */ /* r314 مالك داكينج راكب واحد: لا رجوع مجدول يكسر كلاكسًا ولا كلاكس يكسر راكبًا */
        stamp('passengerVoice');
        return true;
      } catch {
        if (entry) entry.finish(false);
        try { osc?.disconnect?.(); bp?.disconnect?.(); g?.disconnect?.(); } catch {}
        return false;
      }
    },
    };
  return api;
}
