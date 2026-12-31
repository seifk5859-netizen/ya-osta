// عينات صوت راكب مولّدة برمجيًا (WebAudio) — خيارات لاختيار سيف،
// لا فرض: الافتراضي «none» (لا صوت راكب أصلًا)، ولا شيء هنا يشتغل
// في اللعب من نفسه؛ المعاينة بس عند طلب صريح (زر/نداء).
//
// الصراحة عن السقف: دي همهمة/نبرة كلام إجرائية (مذبذب + فورمانت
// لكل مقطع) بتوصل إحساس «راكب بيتكلم» واتجاه الجملة (تحية/استعجال/
// شكر/شكوى)، لكنها مش كلام عربي مفهوم ومش بديل تسجيل/TTS. الحكم
// بعد السماع لسيف وحده، ولا إغلاق قبل ما يسمع ويختار.

export const PASSENGER_VOICE_OPTIONS = Object.freeze([
  Object.freeze({ id: "none", label: "بدون صوت راكب (الافتراضي)",
    desc: "الكلام مكتوب بس زي دلوقتي", base: 0 }),
  Object.freeze({ id: "warm-male", label: "١ — راجل دافي هادي",
    desc: "نبرة واطية دافية، كلام على مهله", base: 108, formant: 520, rate: 0.92, gain: 0.16 }),
  Object.freeze({ id: "bright-female", label: "٢ — ست صوتها واضح",
    desc: "نبرة أعلى وأوضح، مقاطع أقصر", base: 196, formant: 880, rate: 1.08, gain: 0.13 }),
  Object.freeze({ id: "elder-calm", label: "٣ — حاج كبير على مهله",
    desc: "واطي وبطيء وفيه رعشة خفيفة", base: 92, formant: 440, rate: 0.78, gain: 0.15, wobble: 0.012 }),
  Object.freeze({ id: "young-quick", label: "٤ — شاب سريع متحمس",
    desc: "أعلى وأسرع، طاقة واستعجال", base: 148, formant: 700, rate: 1.28, gain: 0.14 }),
]);
export const passengerVoiceOption = id =>
  PASSENGER_VOICE_OPTIONS.find(o => o.id === id) ?? PASSENGER_VOICE_OPTIONS[0];

// نبرة الجملة: مضاعفات تردد لكل مقطع + طول نسبي. حتمية تمامًا
// (لا عشوائية) عشان العينة اللي سيف يسمعها هي نفسها كل مرة.
const PHRASES = Object.freeze({
  greeting: Object.freeze([[1.0, 1], [1.12, 1], [1.05, 1.2], [0.94, 1.4]]),
  hurry: Object.freeze([[1.08, 0.8], [1.18, 0.8], [1.24, 0.9], [1.16, 1.1]]),
  thanks: Object.freeze([[1.02, 1], [0.96, 1.1], [0.88, 1.5]]),
  complaint: Object.freeze([[1.14, 1], [1.02, 1], [1.10, 0.9], [0.92, 1.3]]),
  sample: Object.freeze([[1.0, 1], [1.10, 0.9], [1.04, 1], [1.14, 0.9], [0.95, 1.4]]),
});
export const PASSENGER_VOICE_PHRASES = Object.freeze(Object.keys(PHRASES));

/**
 * planPassengerVoice(id, kind) -> syllable plan or null for none/unknown.
 * Pure data: [{delay, dur, freq, freqEnd, formant, gain}] seconds/Hz.
 * The audio engine renders it as ONE voice (single oscillator whose
 * pitch/formant/gain are scheduled per syllable).
 */
export function planPassengerVoice(id, kind = "sample") {
  const opt = PASSENGER_VOICE_OPTIONS.find(o => o.id === id);
  if (!opt || opt.id === "none") return null;
  // hasOwn: kind='__proto__'/'constructor' كان يرجع كائن/دالة موروثة ويرمي على .map
  if (!Object.hasOwn(PHRASES, kind)) return null; /* r302 نوع عبارة مجهول كان يلعب sample صامتًا بينما id مجهول يرجع null: عقد واحد والمستدعي يعرف إن طلبه ما اتلعبش */ const phrase = PHRASES[kind];
  const syllable = 0.17 / opt.rate;
  let delay = 0;
  const plan = phrase.map(([mult, len], i) => {
    const dur = syllable * len;
    const freq = opt.base * mult;
    const next = phrase[i + 1] ? opt.base * phrase[i + 1][0] : freq * 0.92;
    const row = {
      delay, dur,
      freq, freqEnd: freq + (next - freq) * 0.55,
      formant: opt.formant * (0.88 + (i % 3) * 0.14),
      /* فورمانت ثانٍ أضعف: صوت مذبذب بفورمانت واحد يقرأ صفارة،
         والثاني عند ~2.4× يقرأ تجويف فم. هجوم مقطع أقصر للسريع. */
      formant2: Math.min(2600, opt.formant * (2.1 + (i % 3) * 0.3)),
      attack: 0.032 / opt.rate,
      gain: opt.gain * (i === phrase.length - 1 ? 0.82 : 1),
      wobble: opt.wobble ?? 0,
    };
    delay += dur + 0.035 / opt.rate;
    return Object.freeze(row); // العينة حتمية: صف معدل من مستدعي لا يغير اللي سيف يسمعه
  });
  return Object.freeze(plan);
}
