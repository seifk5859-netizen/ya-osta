/* مظاهر ركاب التاكسي الستة — شريحة شهد (شخصيات، seq249/275).
 *
 * العيب المعلن في الجولة اللي فاتت: الركاب الستة بأسماء مختلفة
 * (منى/أم كريم/تيتة فاطمة) كانوا بيظهروا بنفس الرجل بقميص برتقالي.
 * هنا مظهر ثابت لكل راكب بنفس ترتيب جدول PASSENGERS في index.html،
 * وكل مدخل فيه id ثابت مطابق لحقل id في الجدول وcastId لو هو نفس
 * شخصية طاقم العمارة (الحاج محمود وأم كريم: مظهرهما من cast.mjs
 * مباشرة لا نسخة تنحرف، وتوأمهما في مشهد العمارة يُقمع أثناء
 * المشوار حتى لا يظهر الشخص مرتين).
 *
 * كل مظهر يُبنى بنفس makePerson (جسم واحد، رسم واحد). الأطوال
 * ≤1.74م: تاج القاعد في الكنبة (BACK_SEAT.y=0.18) تحت باطن السقف
 * 1.404م، والشنطة ممنوعة على الكل (تخبط مسند ظهر الكنبة قاعدًا). */
import { castOpts } from './cast.mjs';

export const PASSENGER_LOOKS = Object.freeze([
  { id: 'hagg_mahmoud', name: 'الحاج محمود', castId: 'hagg_mahmoud',
    opts: castOpts('hagg_mahmoud') },
  { id: 'ostaza_mona', name: 'أستاذة منى', castId: null,
    opts: { gait: { speed: 0.95, stride: 0.94, arm: 0.7, stoop: 0.04, sway: 1.15, bob: 0.75, spread: 0.9, toe: 0.9 }, height: 1.71, build: 0.89, skin: 0x74482c, faceW: 1.03, jawW: 0.93, noseW: 0.88, browT: 0.86, eyeGap: 1.08, // وش منى يبتعد عن دعاء (11:42) // حاجب يكسر الحزمة الجنسية (10:42) // وجه خاص ونحيفة ودرجة أغمق (10:27) // منى أطول من أم كريم بوضوح (08:42)
      shirt: 0xa86670, pants: 0x4a3a52, shoe: 0x3a2a20, // لا بنطلون الأب نفسه (11:42)
      hijab: 0x2e4a6b, glasses: 0x6e2434, longSleeve: true } }, // إطار أغمق عن الجلد (10:42)
  { id: 'captain_sameh', name: 'كابتن سامح', castId: null,
    opts: { gait: { speed: 1.18, stride: 1.08, arm: 1.3, stoop: -0.02, sway: 0.75, bob: 1.25, knee: 1.2, spread: 1.25, toe: 1.15 }, height: 1.74, build: 1.18, skin: 0x8a5a36, faceW: 0.98, jawW: 1.14, noseW: 1.08, browT: 1.28, eyeGap: 0.95, // فك رياضي عريض (10:27) // مميز عن البواب (09:27)
      shirt: 0x2f7350, pants: 0x3a4149, shoe: 0x8a3a30,
      hair: 0x2b1d13, moustache: 0x241a12, shorts: true, longSleeve: false } }, // سامح لا نسخة شعر عمر
  { id: 'umm_karim', name: 'أم كريم', castId: 'umm_karim',
    opts: castOpts('umm_karim') },
  { id: 'mohandes_omar', name: 'مهندس عمر', castId: null,
    opts: { gait: { speed: 0.98, stride: 0.9, arm: 0.6, stoop: 0.09, sway: 0.7, bob: 0.65, spread: 0.85, toe: 0.8 }, height: 1.62, build: 1.03, skin: 0xd0a173, faceW: 0.94, jawW: 1.00, noseW: 0.97, browT: 1.02, eyeGap: 1.01, // عمر يفترق عن سامي (11:57) // بنية متوسطة وأفتح جلد فعلًا (11:42)
      shirt: 0x9fb4a8, pants: 0x7a4a3a, shoe: 0xded8cc, // سنيكر أبيض لا توأم سامي (11:57) // حذاء خارج التعليق أخيرًا وبنطلون لا توأم كريم (10:27) // لا توأم قميص كريم (11:42)
      hair: 0x4a3421, moustache: 0x3a2a1c, longSleeve: false } }, // عمر: كم قصير وشنب خفيف فلا رجل عام بلا إكسسوار (13:12)
  { id: 'teta_fatma', name: 'تيتة فاطمة', castId: null,
    opts: { gait: { speed: 0.62, stride: 0.78, arm: 0.5, stoop: 0.18, sway: 1.2, bob: 0.45, knee: 0.6, spread: 0.95, toe: 1.2 }, height: 1.49, build: 1.20, skin: 0xb98a68, faceW: 1.10, jawW: 0.98, noseW: 1.06, browT: 0.78, eyeGap: 1.03,
      shirt: 0x6b4f3a, pants: 0x8a7a63, shoe: 0x3a2c22, // شريط كاحل يقرأ ضد العباية (11:42)
      hijab: 0x93a184, robe: 0x4e3a2c, glasses: 0x3a2a1c, // عباية أغمق من القميص لا كتلة واحدة (10:27) // عباية أفتح لا كتلة داكنة واحدة (08:57)
      longSleeve: true } },
]);

/* مدخل راكب بالـidx أو null لغير الصالح (حفظ فاسد لا يوقع المشهد:
   المستدعي يقع على أول مظهر بدل جسم مفقود). */
export function passengerEntry(idx) {
  return Number.isInteger(idx) && idx >= 0 && idx < PASSENGER_LOOKS.length
    ? PASSENGER_LOOKS[idx] : null;
}

/* خيارات مظهر راكب بالـidx (نسخة جديدة كل مرة)، أو null.
   extra يضيف detail:'low' لجسم الكنبة. */
export function passengerLook(idx, extra = {}) {
  const entry = passengerEntry(idx);
  if (!entry) return null;
  return { ...entry.opts, phone: false, // راكب لا يستخدم موبايلًا فلا عقد مخفية (11:42)
    ...(extra && typeof extra === 'object' && !Array.isArray(extra) ? extra : {}) };
}
