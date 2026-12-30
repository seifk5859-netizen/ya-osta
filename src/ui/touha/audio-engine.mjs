// أصوات إجرائية بالكامل بـ WebAudio — صفر ملفات صوت، صفر نماذج خارجية.
// يبدأ فقط بعد إيماءة مستخدم. سقف أصوات متزامنة حسب الجودة (Low: 12).
const clamp01 = v => { const n = Number.isFinite(v) ? v : (typeof v === 'string' && v.trim() !== '' && Number.isFinite(+v) ? +v : 0); return Math.min(1, Math.max(0, n)); }; // حجم محفوظ نصي لا يصمت
export function createAudioEngine(opts = {}) {
  const { volume = 0.8 } = (opts && typeof opts === 'object') ? opts : {};
  const maxVoices = Math.min(32, Math.max(1, Math.floor(Number.isFinite(opts?.maxVoices) ? opts.maxVoices : (typeof opts?.maxVoices==='string' && Number.isFinite(+opts.maxVoices) ? +opts.maxVoices : 12))));
  let ctx = null, master = null, active = 0, muted = false, unlocked = false, generation = 0, lastEngine = -1;
  let engine = null, engineWatch = null, lastEngineCall = 0;
  let hornNode = null, hornWatch = null, hornCapped = false, hornWant = false, fading = 0, hornPulse = 0, hornPulseUntil = 0; // تلاشي محسوب في السقف ولو active اتخصم // لاتش سقف: نداء كل فريم لا يعيد كلاكس عالق // كلاكس مستمر: عقدة واحدة طول الضغط // عقدة موتور واحدة + watchdog ضد زنّ الخلفية
  let lastToneStop = null;
  const lastAt = { horn: -9, notify: -9, cash: -9, step: -9, indicator: -9, door: -9, sfx: -9 }; // خنق ضد التكديس والقص
  let level = (volume === true || volume === null || volume === undefined || (typeof volume === 'string' && volume.trim() === '')) ? 0.8 : clamp01(volume); // true/null/نص فارغ فاسد لا يصمّت اللعبة

  function ensure() { // يُستدعى من unlock فقط (إيماءة مستخدم): لا جدولة أصوات قديمة قبل الفتح
    try {
      if (ctx && ctx.state !== 'closed') {
        if (ctx.state === 'suspended' || ctx.state === 'interrupted')
          { const mine = ctx; mine.resume()?.then?.(() => { if (mine !== ctx) return; unlocked = ctx?.state === 'running'; if (unlocked && hornWant && !hornNode && !hornCapped) setHorn(true); })?.catch?.(() => { if (mine === ctx) unlocked = false; }); } // رفض سياق قديم لا يقتل الجديد
        unlocked = ctx.state === 'running'; return unlocked; // لا كذب: معلّق يعني مش مفتوح
      }
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC(); generation += 1; active = 0; fading = 0; hornPulse = 0; hornPulseUntil = 0; engine = null; hornNode = null; hornCapped = false; if (engineWatch) { clearInterval(engineWatch); engineWatch = null; }
      if (hornWatch) { clearTimeout(hornWatch); hornWatch = null; } // مؤقّت سياق ميت لا يقتل كلاكس السياق الجديد
      lastEngine = -1; for (const k in lastAt) lastAt[k] = -9; // أختام خنق السياق القديم لا تصمّت الجديد
      { const mine = ctx; try { mine.addEventListener?.('statechange', () => { if (mine !== ctx) return; unlocked = ctx?.state === 'running'; if (unlocked && hornWant && !hornNode && !hornCapped) setHorn(true); }); } catch {} } // مكالمة/انقطاع: unlocked يتبع السياق والكلاكس الممسوك يرجع
      master = ctx.createGain();
      master.gain.value = muted ? 0 : level;
      if (ctx.createDynamicsCompressor) { // محدِّد: تكديس الأصوات لا يقصّ
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -14; comp.ratio.value = 8;
        master.connect(comp); comp.connect(ctx.destination);
      } else master.connect(ctx.destination);
      if (ctx.state === 'suspended' || ctx.state === 'interrupted')
        { const mine = ctx; mine.resume()?.then?.(() => { if (mine !== ctx) return; unlocked = ctx?.state === 'running'; if (unlocked && hornWant && !hornNode && !hornCapped) setHorn(true); })?.catch?.(() => { if (mine === ctx) unlocked = false; }); } // رفض سياق قديم لا يقتل الجديد
      unlocked = ctx.state === 'running';
      if (unlocked && hornWant && !hornNode && !hornCapped) setHorn(true); // كلاكس مضغوط قبل أول فتح يبدأ عند الفتح
      return unlocked;
    } catch { try { ctx?.close?.()?.catch?.(() => {}); } catch {} ctx = null; master = null; engine = null; hornNode = null; unlocked = false; active = 0; fading = 0; if (hornWatch) { clearTimeout(hornWatch); hornWatch = null; } if (engineWatch) { clearInterval(engineWatch); engineWatch = null; } return false; } // فشل إعادة فتح لا يكذب unlocked/hornOn
  }

  function tone({ freq = 440, freqEnd = null, type = 'sine', dur = 0.2, gain = 0.2, delay = 0 }) {
    if (muted || !unlocked || !ctx || ctx.state !== 'running' || active + fading >= maxVoices) return false; // معلّق: لا جدولة تنفجر عند الاستئناف
    const t0 = ctx.currentTime + delay;
    let osc = null, g = null, counted = false;
    try {
      osc = ctx.createOscillator(); g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0); // هجوم 4ms: لا طقطقة بدء
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(master);
      active += 1; counted = true; const gen = generation;
      osc.onended = () => { if (gen === generation) { active = Math.max(0, active - 1);
          if (hornWant && !hornNode && !hornCapped) setHorn(true); } // صوت فضي: كلاكس ممسوك يبدأ بلا نداء جديد
        try { osc.disconnect(); g.disconnect(); } catch {} };
      osc.start(t0); osc.stop(t0 + dur + 0.02);
      lastToneStop = () => { try { osc.stop(); } catch {} }; return true;
    } catch {
      if (counted) active = Math.max(0, active - 1);
      try { osc?.disconnect?.(); } catch {} try { g?.disconnect?.(); } catch {}
      return false;
    }
  }

  const ready = () => !muted && level > 0 && unlocked && ctx && ctx.state === 'running'; // حجم صفر = صمت لا يختم خنق
  function cool(key, gap) { if (!ready()) return false; // الختم عند النجاح بس: كتم/تعليق لا يبلع الصوت الجاي
    return (ctx.currentTime - (lastAt[key] ?? -9)) >= gap; } // مفتاح sfx:* جديد لا NaN يقتل الصوت
  const stamp = key => { lastAt[key] = ctx?.currentTime ?? 0; };
  function stopEngine() {
    if (engineWatch) { clearInterval(engineWatch); engineWatch = null; }
    if (!engine) return false;
    const e = engine; engine = null;
    try { e.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05); } catch {}
    try { e.osc.stop(ctx.currentTime + 0.25); e.sub?.stop(ctx.currentTime + 0.25); } catch {}
    if (e.gen === generation) { active = Math.max(0, active - (e.voices ?? 2)); fading += (e.voices ?? 2); // موتور مذبذبان: يُحسب صوتين في السقف // تلاشي 0.25ث محسوب: دورات سريعة لا تكدّس فوق السقف
      let done = false; const gen = generation; const fin = () => { if (!done) { done = true; if (gen === generation) { fading = Math.max(0, fading - (e.voices ?? 2)); if (hornWant && !hornNode && !hornCapped) setHorn(true); } } }; // سقف فضي: كلاكس ممسوك يبدأ
      e.osc.onended = () => { fin(); try { e.osc.disconnect(); e.sub?.disconnect(); e.filter.disconnect(); e.g.disconnect(); } catch {} };
      if (typeof setTimeout === 'function') setTimeout(fin, 300)?.unref?.(); }
    return true;
  }

  function stopHornInner() {
    if (hornWatch) { clearTimeout(hornWatch); hornWatch = null; }
    if (!hornNode) return false;
    const h = hornNode; hornNode = null;
    try { h.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.03); } catch {}
    try { h.a.stop(ctx.currentTime + 0.15); h.b?.stop(ctx.currentTime + 0.15); } catch {}
    if (h.gen === generation) { active = Math.max(0, active - h.voices); fading += h.voices;
      let done = false; const gen = generation; const fin = () => { if (!done) { done = true; if (gen === generation) { fading = Math.max(0, fading - h.voices); if (hornWant && !hornNode && !hornCapped) setHorn(true); } } };
      h.a.onended = () => { fin(); try { h.a.disconnect(); h.b?.disconnect(); h.g.disconnect(); } catch {} };
      if (typeof setTimeout === 'function') setTimeout(fin, 200)?.unref?.(); }
    return true;
  }
  function setHorn(on) {
      if (!on) { hornWant = false; hornCapped = false; return stopHornInner(); }
      hornWant = true; if (hornCapped) return false;
      if (hornNode) return true;
      if (hornPulse > 0 && ctx && ctx.currentTime < hornPulseUntil) return false; // نبضة شغالة بزمن السياق: مكالمة تجمّد الزمن فلا كلاكس مزدوج عند الرجوع
      if (hornPulse > 0) { hornPulse = 0; hornPulseUntil = 0; } // نبضة خلصت بزمن السياق ولو مؤقّت الحائط اتأخر
      if (!ready() || active + fading + Math.min(2, maxVoices) > maxVoices) return false;
      let made = null;
      try {
        const a = ctx.createOscillator(), b = maxVoices >= 2 ? ctx.createOscillator() : null;
        const g = ctx.createGain();
        a.type = 'square'; a.frequency.value = 370;
        if (b) { b.type = 'square'; b.frequency.value = 466; }
        g.gain.setValueAtTime(0.0001, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.02);
        a.connect(g); b?.connect(g); g.connect(master);
        made = { a, b, g, gen: generation, voices: b ? 2 : 1 };
        a.start(); b?.start();
        hornNode = made; active += made.voices;
        if (typeof setTimeout === 'function') { hornWatch = setTimeout(() => { if (hornNode !== made) return; if (ctx?.state !== 'running') { stopHornInner(); return; } hornCapped = true; stopHornInner(); }, 10000); // انقطاع مكالمة >10ث بلا صوت: لا لاتش يقتل كلاكس ممسوك بعد الرجوع، hornWant يعيده بسقف جديد
          hornWatch?.unref?.(); } // مؤقّت كلاكس قديم لا يقتل الجديد
        return true;
      } catch {
        if (made) { if (hornNode===made) active = Math.max(0, active - made.voices); hornNode = null;
          try { made.a.stop(); made.b?.stop(); } catch {}
          try { made.a.disconnect(); made.b?.disconnect(); made.g.disconnect(); } catch {} }
        return false;
      }
    }
  return {
    unlock: ensure,
    // الكتم على master بس: إيقاف الموتور وإعادة إنشائه عند فك الكتم كان بيكدّس
    // مذبذبين متداخلين 0.25ث كل دورة. العقدة الواحدة تفضل عايشة صامتة.
    setMuted(v) { muted = !!v; if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : level, ctx.currentTime, 0.02); if (muted) stopHornInner(); else if (hornWant && !hornNode && !hornCapped) setHorn(true); }, // سقف 10ث لاتش: كتم وفك لا يهزموه والصوبع ما اترفعش، وكتم طويل لا يفعّل السقف فيقتل كلاكس ممسوك بعد فكه
    get volume() { return level; },
    setVolume(v) { if (!Number.isFinite(v) && !(typeof v === 'string' && v.trim() !== '' && Number.isFinite(+v))) return level; level = clamp01(+v); if (master && ctx && !muted) master.gain.setTargetAtTime(level, ctx.currentTime, 0.02); if (level<=0) { stopHornInner(); stopEngine(); } else if (hornWant && !hornNode && !hornCapped) setHorn(true); }, // صفر يوقف القائم لا يحجز أصوات صامتة
    get activeVoices() { return ctx?.state === 'closed' ? 0 : active; }, // سياق مقفول من برّه: الحالة لا تكذب
    get unlocked() { return unlocked && ctx?.state === 'running'; },
    // موتور مستمر: المضيف ينادي setEngine(rpm01, load01) كل فريم بسعر رخيص،
    // والتردد/الفلتر/الكسب بيتنعموا بـsetTargetAtTime فلا تقطيع ولا تكديس عقد.
    setEngine(rpm01 = 0, load01 = 0) {
      if (engine) lastEngineCall = Date.now(); // كتم مع نداء مستمر: العقدة تفضل عايشة صامتة، لا قتل watchdog
      if (muted || level <= 0 || !unlocked || !ctx || ctx.state !== 'running') return false; // حجم صفر لا يحجز صوتًا صامتًا يحجب الكلاكس
      const rpm = clamp01(rpm01), load = clamp01(load01), t = ctx.currentTime;
      // عتبة تغيير: نداء كل فريم بنفس القيم لا يراكم أحداث أتمتة على العقد
      lastEngineCall = Date.now(); // النداء نفسه دليل حياة: ثبات rpm لا يقتل الموتور
      if (engine && Math.abs(rpm - engine.rpm) < 0.004 && Math.abs(load - engine.load) < 0.004) return true;
      let made = null;
      try {
        if (!engine) {
          if (active + fading + Math.min(2, maxVoices) > maxVoices) return false;
          const osc = ctx.createOscillator(), sub = maxVoices >= 2 ? ctx.createOscillator() : null;
          const filter = ctx.createBiquadFilter(), g = ctx.createGain();
          osc.type = 'sawtooth'; if (sub) sub.type = 'square';
          filter.type = 'lowpass'; filter.Q.value = 2;
          g.gain.value = 0.0001;
          osc.connect(filter); sub?.connect(filter); filter.connect(g); g.connect(master);
          made = { osc, sub, filter, g, gen: generation, rpm: -1, load: -1, voices: sub ? 2 : 1 }; // قبل start: فشل التاني لا يسرّب الأول
          osc.start(); sub?.start();
          engine = made; active += made.voices;
        }
        const f = 48 + rpm * 172; // 48Hz سلانسيه لحد ~220Hz عند الخط الأحمر
        engine.osc.frequency.setTargetAtTime(f, t, 0.05);
        engine.sub?.frequency.setTargetAtTime(f / 2, t, 0.05);
        engine.filter.frequency.setTargetAtTime(320 + rpm * 1500 + load * 700, t, 0.08);
        engine.g.gain.setTargetAtTime(0.035 + load * 0.05 + rpm * 0.02, t, 0.09);
        engine.rpm = rpm; engine.load = load; lastEngineCall = Date.now();
        if (!engineWatch && typeof setInterval === 'function') {
          // المضيف وقف النداء (بوز/تبويب مخفي/نزول من العربية): الموتور يسكت بدل الزنّ للأبد
          engineWatch = setInterval(() => { if (engine && Date.now() - lastEngineCall > 400) stopEngine(); }, 250);
          engineWatch?.unref?.();
        }
        return true;
      } catch { // فشل إنشاء/أتمتة لا يسمم المحرك ولا يسرّب عدّاد أصوات
        if (made) { if (engine===made) active = Math.max(0, active - (made.voices ?? 2)); engine = null;
          try { made.osc.stop(); made.sub?.stop(); } catch {}
          try { made.osc.disconnect(); made.sub?.disconnect(); made.filter.disconnect(); made.g.disconnect(); } catch {} }
        return false;
      }
    },
    stopEngine,
    get engineOn() { return !!engine && ctx?.state !== 'closed'; },
    close() { unlocked = false; active = 0; fading = 0; hornPulse = 0; hornPulseUntil = 0; generation += 1; engine = null; hornNode = null; hornCapped = false; hornWant = false; if (hornWatch) { clearTimeout(hornWatch); hornWatch = null; } lastEngine = -1;
      if (engineWatch) { clearInterval(engineWatch); engineWatch = null; }
      try { master?.disconnect?.(); } catch {}
      try { ctx?.close?.()?.catch?.(() => {}); } catch {}
      ctx = null; master = null; },
    get muted() { return muted; },
    horn() { // كلاكس مصري: نغمتان معًا أو لا شيء، ولا نبضة فوق كلاكس ممسوك
      if (hornNode || hornWant) return false;
      if (active + fading + Math.min(2, maxVoices) > maxVoices || !cool('horn', 0.46)) return false;
      const a = tone({ freq: 370, type: 'square', dur: 0.45, gain: 0.12 }); const stopA = lastToneStop;
      const b = maxVoices >= 2 ? tone({ freq: 466, type: 'square', dur: 0.45, gain: 0.12 }) : a;
      if (a && !b) { stopA?.(); return false; } // نغمتان أو لا شيء ولا ختم خنق على نصف كلاكس
      if (a || b) { stamp('horn'); hornPulse += 1; hornPulseUntil = Math.max(hornPulseUntil, (ctx?.currentTime ?? 0) + 0.47);
        if (typeof setTimeout === 'function') { const gen = generation; const retry = () => { if (gen !== generation) return; if (ctx && ctx.state !== 'running') { setTimeout(retry, 250)?.unref?.(); return; } if (ctx && ctx.currentTime < hornPulseUntil) { setTimeout(retry, 120)?.unref?.(); return; } hornPulse = Math.max(0, hornPulse - 1); if (!hornPulse) hornPulseUntil = 0; if (hornWant && !hornNode) setHorn(true); }; setTimeout(retry, 500)?.unref?.(); } } // مؤقّت نبضة بجيل وبزمن السياق: انقطاع مكالمة لا يركّب كلاكس ممسوك فوق نبضة لسه بترن
      return a && b;
    },
    // كلاكس مستمر طول الضغط: المضيف ينادي setHorn(input.hornHeld) عند التغير أو كل فريم (idempotent).
    // سقف أمان 10 ثوانٍ: ضغطة عالقة (pointerup ضائع) لا تزنّ للأبد.
    setHorn,
    stopHorn() { hornWant = false; hornCapped = false; return stopHornInner(); }, // إيقاف صريح يمسح اللاتش: لا رجوع لوحده بعد 300ms
    get hornOn() { return !!hornNode; },
    indicator() { if (!cool('indicator', 0.3)) return false; const ok = tone({ freq: 1200, type: 'square', dur: 0.05, gain: 0.05 }); if (ok) stamp('indicator'); return ok; },
    door() { if (!cool('door', 0.25)) return false; const ok = tone({ freq: 140, freqEnd: 70, type: 'triangle', dur: 0.18, gain: 0.25 }); if (ok) stamp('door'); return ok; },
    cash() {
      if (active + fading + Math.min(2, maxVoices) > maxVoices || !cool('cash', 0.25)) return false;
      const a = tone({ freq: 1320, dur: 0.09, gain: 0.12 }); const stopA = lastToneStop;
      const b = maxVoices >= 2 ? tone({ freq: 1760, dur: 0.14, gain: 0.12, delay: 0.08 }) : a;
      if (a && !b) { stopA?.(); return false; }
      if (a || b) stamp('cash');
      return a && b;
    },
    notify() {
      if (active + fading + Math.min(2, maxVoices) > maxVoices || !cool('notify', 0.4)) return false;
      const a = tone({ freq: 880, dur: 0.1, gain: 0.1 }); const stopA = lastToneStop;
      const b = maxVoices >= 2 ? tone({ freq: 1175, dur: 0.16, gain: 0.1, delay: 0.1 }) : a;
      if (a && !b) { stopA?.(); return false; }
      if (a || b) stamp('notify');
      return a && b;
    },
    sfx(name) { // أصوات أحداث إجرائية: المضيف ينادي touha.sfx('crash'|'success'|'lowFuel'|'buy'|'expire'|'click'|'lowBattery') سطر لكل حدث
      const table = { crash: [180, 45, 'sawtooth', 0.35, 0.3], success: [784, 1175, 'sine', 0.25, 0.14],
        lowFuel: [520, 390, 'square', 0.22, 0.08], buy: [990, 1320, 'sine', 0.12, 0.1],
        expire: [660, 440, 'triangle', 0.25, 0.1], click: [1500, 1200, 'square', 0.04, 0.04],
        lowBattery: [740, 554, 'square', 0.2, 0.07] };
      const t = Object.hasOwn(table, name) ? table[name] : null; if (!t || !cool('sfx:' + name, name === 'crash' ? 0.3 : 0.12)) return false; // خنق لكل اسم: click لا يحجب crash // أسماء prototype لا تشغّل نغمة افتراضية
      const ok = tone({ freq: t[0], freqEnd: t[1], type: t[2], dur: t[3], gain: t[4] });
      if (ok) stamp('sfx:' + name); return ok; },
    step(speed = 1.4, delay = 0) { const v = Number.isFinite(speed) ? Math.min(4.2, Math.max(0.3, speed)) : 1.4;
      const d = Number.isFinite(delay) ? Math.min(1, Math.max(0, delay)) : 0; const gap = v > 2 ? 0.12 : 0.18;
      if (!ready() || (ctx.currentTime + d) - (lastAt.step ?? -9) < gap) return false; // خطوة مجدولة بعد فريم بطيء: الخنق على زمن سماعها لا زمن النداء
      const ok = tone({ freq: 90 + v * 14, freqEnd: 55 + v * 8, type: 'triangle', dur: v > 2 ? 0.055 : 0.07, gain: 0.06 + v * 0.012, delay: d });
      if (ok) lastAt.step = ctx.currentTime + d; return ok; }, // خطوة جري أسرع وأعلى من خطوة مشي، لا نغمة واحدة
    // موتور: نغمة واحدة مستمرة يعيدها المتصل كل فريم بسعر رخيص عبر setTargetAtTime عند الدمج؛
    // هنا نبضة قصيرة للاختبار والاستعمال الخفيف فقط.
    enginePulse(rpm01 = 0.2) {
      if (engine) return false; // لا موتوران فوق بعض
      if (!ready()) return false; // حجم صفر/كتم: لا صوت مستهلك بصمت
      const now = ctx?.currentTime ?? 0;
      if (now - lastEngine < 0.14) return false; // خنق أطول من المدة: لا تداخل نبضتين
      const f = 55 + clamp01(rpm01) * 165;
      const okPulse = tone({ freq: f, type: 'sawtooth', dur: 0.12, gain: 0.06 });
      if (okPulse) lastEngine = now; // الختم يستهلك عند النجاح فقط
      return okPulse;
    },
  };
}
