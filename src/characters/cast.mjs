/* طاقم العمارة: مظاهر العيلة والبواب والجيران الستة — شريحة شهد.
 *
 * أمر سيف seq249: شخصيات واقعية بجسم واحد. كل شخصية معروفة في
 * اللعبة (جداول family.mjs وneighbors.mjs) لها مظهر ثابت يميّزها
 * من بعيد: الأم بجلابية وحجاب عنابي، البواب والحاج محمود بجلابية
 * وطاقية ولحية، دعاء بزي تمريض، الأخ بشورت كورة... وكلها تُبنى
 * بنفس makePerson (SkinnedMesh واحد ورسم واحد لكل شخصية).
 *
 * الـids مطابقة تمامًا لمفاتيح SCHEDULES في family.mjs وNEIGHBORS
 * في neighbors.mjs حتى يركّبها أي مشهد على الجدول مباشرة.
 */
import { makePerson } from './person.mjs';

export const CAST = Object.freeze({
  mother: { name: 'الأم', opts: { gait: { speed: 0.82, stride: 0.9, arm: 0.65, stoop: 0.05, sway: 1.35, bob: 0.7, spread: 0.9, toe: 1.1 }, faceW: 1.06, jawW: 1.04, noseW: 1.02, browT: 0.85, eyeGap: 1.02, height: 1.58, build: 1.22, skin: 0xb07d5f,
    shirt: 0x175050, pants: 0x54463a, shoe: 0x33261e, hijab: 0x9a3548, // شريط كاحل يقرأ ضد العباية ولا قميص ميت تحتها (11:42)
    robe: 0x1c1c1e, longSleeve: // عباية سوداء يومية لا روب ملون مكرر (09:27)
     true } }, // فصل قيمة حجاب/عباية Δ12 لا صبغة فقط (seq627)
  father: { name: 'الأب', opts: { gait: { speed: 0.9, stride: 0.95, arm: 0.75, stoop: 0.08, sway: 0.85, bob: 0.8, spread: 1.15, toe: 1.2 }, faceW: 1.03, jawW: 1.08, noseW: 1.02, browT: 1.25, eyeGap: 1.03, height: 1.70, build: 1.13, skin: 0x9e6a45, // بنية تملأ فجوة (11:57) // جلد يفصل عن الحاج (11:42)
    shirt: 0x67784f, pants: 0x5b4632, shoe: 0x2b211a, hair: 0x6e6a63, // زيتوني لا يطابق جلابية الحاج (08:57)
    beard: 0x7d7a72, longSleeve: true } },
  sister: { name: 'الأخت', opts: { gait: { speed: 1.05, stride: 0.95, arm: 0.8, stoop: 0.01, sway: 1.0, bob: 1.0 }, faceW: 1.01, jawW: 0.84, noseW: // وش قلب (10:27)
       0.9, browT: 0.8, eyeGap: 1.04, height: 1.61, build: // ثانوية لا أطول من الأم (09:27)
     0.90, skin: 0xbd8558, // كان داخل تعليق فلا يُطبق (08:57)
    shirt: 0x2c4a7c, pants: 0x7a99c2, shoe: 0x20242b, hijab: 0xcfc6b4,
    backpack: 0xd64570, longSleeve: true } },
  brother: { name: 'الأخ', opts: { gait: { speed: 1.18, stride: 1.05, arm: 1.25, stoop: 0.02, sway: 0.8, bob: 1.3, knee: 1.25 }, faceW: 0.95, jawW: 0.92, noseW: 1.04, browT: 0.95, eyeGap: 0.97, height: 1.55, build: 0.82, skin: 0x8c5c34, // أقرب لعائلته لا قطيعة (10:27) // درجة أغمق توزع الطاقم بلا إيحاء مهني (09:27) // وش يبتعد عن كريم (11:42)
    shirt: 0xc1272d, pants: 0x1e2a44, shoe: 0xc9c9c7, hair: 0x1a120b,
    shorts: true, longSleeve: false } },
  bawab: { name: 'البواب', opts: { gait: { speed: 0.78, stride: 0.85, arm: 0.6, stoop: 0.12, sway: 1.1, bob: 0.6 }, faceW: 1.02, jawW: 1.1, noseW: 1.15, browT: 1.3, eyeGap: 0.96, height: 1.65, build: 1.05, skin: 0x8a6a4a, // رمادي زيتوني يفصل عن أم كريم (11:57) // بنية متوسطة تملأ فجوة النحيف/الممتلئ (11:42) // ليس الأغمق وحده (08:42)
    shirt: 0x9a8f7a, pants: 0x6b6257, shoe: 0x4a3220, hair: 0xb0aca0,
    robe: 0x5a6570, cap: 0x4a3826, beard: // جلد/جلابية لا يندمجان (09:12)
     0xa39a88, longSleeve: true } }, // طاقية أغمق من الجلابية (08:57)
  hagg_mahmoud: { name: 'الحاج محمود', opts: { gait: { speed: 0.72, stride: 0.82, arm: 0.55, stoop: 0.16, sway: 0.7, bob: 0.55, knee: 0.65 }, faceW: 0.96, jawW: 0.91, noseW: 1.08, browT: 1.35, eyeGap: 0.97, height: 1.69, build: 0.82, // نحافة شيخوخة (08:42)
    skin: 0xa9714b, shirt: 0xa89a7c, pants: 0xc2bba9, shoe: 0x5c3a21,
    hair: 0x9d988e, robe: 0xa89a7c, cap: 0xe9e3d3, beard: 0xf4f1e8, // لحية بيضاء فوق جلابية أغمق (09:12) // لحية بيضاء فعلًا فوق الجلابية (seq627)
    longSleeve: true } }, // فصل قيمة طاقية/لحية/جلابية: كانت كتلة رمادية واحدة (seq585)
  umm_karim: { name: 'أم كريم', opts: { gait: { speed: 0.85, stride: 0.92, arm: 0.7, stoop: 0.04, sway: 1.25, bob: 0.7, spread: 1.1, toe: 0.95 }, faceW: 1.08, jawW: 1.06, noseW: 0.96, browT: 0.9, eyeGap: 0.96, height: 1.65, build: 1.08,
    skin: 0xa05a3c, shirt: 0x5d3a68, pants: 0x2e2a33, shoe: 0x1f1b1e, // أقرب لابنها كريم (10:27) — r162 القيم كانت بعد // فلا تُطبق
    hijab: 0xd9a441, robe: 0x4a2f54, longSleeve: // فصل جلابية عن ما تحتها (09:27)
     true } }, // خردلي لا عنابي مكرر (08:57)
  ostaz_samy: { name: 'الأستاذ سامي', opts: { gait: { speed: 0.92, stride: 0.9, arm: 0.55, stoop: 0.1, sway: 0.65, bob: 0.7, spread: 0.8, toe: 0.7 }, faceW: 0.90, jawW: 1.03, noseW: 0.92, browT: 0.88, eyeGap: 1.04, height: 1.63, build: 0.95, // بنية متوسطة (11:42) // وش مربع ورجل قصير (10:27/08:42) — r162 height/build كانتا بعد // فلا تُطبقان
    skin: 0xc79a72, shirt: 0x87a9c6, pants: 0x77705f, shoe: 0x1a1512, // أفتح وأبرد من الأخت (11:42)
    hair: 0x2b211c, glasses: 0x3a2418, longSleeve: true } },
  doaa_nurse: { name: 'دعاء', opts: { gait: { speed: 1.15, stride: 0.98, arm: 1.1, stoop: 0.03, sway: 0.9, bob: 1.05 }, faceW: 1.04, jawW: 0.87, noseW: 0.94, browT: 1.02, eyeGap: 1.03, height: 1.67, build: 0.91, // لا توأم طول منى (11:57) // قلب ونحيفة وحاجب أسمك (10:27)
    skin: 0x96613e, shirt: 0x2f6f8f, pants: 0x265a75, shoe: 0xf0eee8,
    hijab: 0xf2efe9, longSleeve: true } }, // سكراب أزرق وحجاب أبيض يقرأ تمريضًا (09:12) // أطول وأغمق وبلا نضارة مكررة (08:42)
  karim_student: { name: 'كريم', opts: { gait: { speed: 1.12, stride: 1.12, arm: 1.05, stoop: 0.06, sway: 0.85, bob: 1.1, toe: 1.25 }, faceW: 0.92, jawW: 0.9, noseW: 1.0, browT: 1.0, eyeGap: 0.99, height: 1.76, build: 0.80, // طالب نحيف طويل (11:57) // طويل نحيف (08:42)
    skin: 0x7c4f2e, shirt: 0xe8e4da, pants: 0x33506e, shoe: // قميص أبيض وجينز يومي لا برتقالي مشبع (09:27)
     0xc4bfb2,
    hair: 0x3a2417, backpack: 0x24344d, longSleeve: false } }, // كم قصير في حر مصر (09:12)
  abu_fady: { name: 'أبو فادي', opts: { gait: { speed: 0.88, stride: 1.02, arm: 0.85, stoop: 0.03, sway: 1.1, bob: 0.8, spread: 1.5 }, faceW: 1.03, jawW: 1.06, noseW: 1.17, browT: 1.15, eyeGap: 0.94, height: 1.83, build: 1.30, // أطول الطاقم (11:57) // الفك هو المميز وممتلئ فعلًا (10:27/08:42) — r162 القيم كانت بعد // فلا تُطبق // عينان متقاربتان مع الفك العريض (11:42)
    skin: 0x8f5b38, shirt: 0x546e7a, pants: 0x333a45, shoe: 0x3e2f28,
    hair: 0x2a2320, moustache: 0x4a403a, apron: 0x4f3b2a,
    longSleeve: false } }, // مريلة وكم قصير (09:12)
});

export const CAST_IDS = Object.freeze(Object.keys(CAST));

/* مظهر شخصية بالـid، أو null لغير المعروف (حفظ فاسد لا يوقع المشهد).
   extra يضيف/يبدّل خيارات مثل detail:'low' للمشاة البعيدين. */
export function castOpts(id, extra = {}) {
  if (!Object.hasOwn(CAST, id)) return null;
  return { ...CAST[id].opts, ...(extra && typeof extra === 'object' && !Array.isArray(extra) ? extra : {}) };
}

export function makeCastMember(THREE, id, extra = {}) {
  const opts = castOpts(id, extra);
  if (!opts) return null;
  const person = makePerson(THREE, opts);
  person.userData.castId = id;
  person.userData.castName = CAST[id].name;
  return person;
}
