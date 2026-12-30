// أصوات إجرائية بالكامل بـ WebAudio — صفر ملفات صوت، صفر نماذج خارجية.
// يبدأ فقط بعد إيماءة مستخدم. سقف أصوات متزامنة حسب الجودة (Low: 12).
const clamp01 = v => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));
export function createAudioEngine(opts = {}) {
  const { volume = 0.8 } = (opts && typeof opts === 'object') ? opts : {};
  const maxVoices = Math.min(32, Math.max(1, Math.floor(Number.isFinite(opts?.maxVoices) ? opts.maxVoices : 12)));
  let ctx = null, master = null, active = 0, muted = false, unlocked = false, generation = 0, lastEngine = -1;
  let level = clamp01(volume);

  function ensure() { // يُستدعى من unlock فقط (إيماءة مستخدم): لا جدولة أصوات قديمة قبل الفتح
    try {
      if (ctx && ctx.state !== 'closed') {
        if (ctx.state === 'suspended') ctx.resume()?.catch?.(() => {});
        unlocked = true; return true;
      }
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC(); generation += 1; active = 0;
      master = ctx.createGain();
      master.gain.value = muted ? 0 : level;
      master.connect(ctx.destination);
      unlocked = true;
      return true;
    } catch { ctx = null; master = null; return false; }
  }

  function tone({ freq = 440, freqEnd = null, type = 'sine', dur = 0.2, gain = 0.2, delay = 0 }) {
    if (muted || !unlocked || !ctx || ctx.state !== 'running' || active >= maxVoices) return false; // معلّق: لا جدولة تنفجر عند الاستئناف
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(master);
    active += 1; const gen = generation;
    osc.onended = () => { if (gen === generation) active = Math.max(0, active - 1); osc.disconnect(); g.disconnect(); };
    try { osc.start(t0); osc.stop(t0 + dur + 0.02); } catch { if (gen === generation) active = Math.max(0, active - 1); return false; }
    return true;
  }

  return {
    unlock: ensure,
    setMuted(v) { muted = !!v; if (master) master.gain.value = muted ? 0 : level; },
    setVolume(v) { level = clamp01(v); if (master && !muted) master.gain.value = level; },
    get activeVoices() { return active; },
    get unlocked() { return unlocked; },
    close() { unlocked = false; active = 0; generation += 1;
      try { master?.disconnect?.(); } catch {}
      try { ctx?.close?.()?.catch?.(() => {}); } catch {}
      ctx = null; master = null; },
    get muted() { return muted; },
    horn() { // كلاكس مصري: نغمتان معًا أو لا شيء عند حافة السقف
      if (active + 2 > maxVoices) return false;
      const a = tone({ freq: 370, type: 'square', dur: 0.45, gain: 0.12 });
      const b = tone({ freq: 466, type: 'square', dur: 0.45, gain: 0.12 });
      return a || b;
    },
    indicator() { return tone({ freq: 1200, type: 'square', dur: 0.05, gain: 0.05 }); },
    door() { return tone({ freq: 140, freqEnd: 70, type: 'triangle', dur: 0.18, gain: 0.25 }); },
    cash() {
      tone({ freq: 1320, dur: 0.09, gain: 0.12 });
      return tone({ freq: 1760, dur: 0.14, gain: 0.12, delay: 0.08 });
    },
    notify() {
      tone({ freq: 880, dur: 0.1, gain: 0.1 });
      return tone({ freq: 1175, dur: 0.16, gain: 0.1, delay: 0.1 });
    },
    step() { return tone({ freq: 90, freqEnd: 55, type: 'triangle', dur: 0.07, gain: 0.08 }); },
    // موتور: نغمة واحدة مستمرة يعيدها المتصل كل فريم بسعر رخيص عبر setTargetAtTime عند الدمج؛
    // هنا نبضة قصيرة للاختبار والاستعمال الخفيف فقط.
    enginePulse(rpm01 = 0.2) {
      const now = ctx?.currentTime ?? 0;
      if (now - lastEngine < 0.09) return false; // خنق: لا يلتهم سقف الأصوات كل فريم
      lastEngine = now;
      const f = 55 + clamp01(rpm01) * 165;
      return tone({ freq: f, type: 'sawtooth', dur: 0.12, gain: 0.06 });
    },
  };
}
