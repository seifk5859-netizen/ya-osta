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
  mother: { name: 'الأم', opts: { height: 1.60, build: 1.15, skin: 0xb07d5f,
    shirt: 0x1f6464, pants: 0x3b332e, shoe: 0x5a3a28, hijab: 0x7b2d3b,
    robe: 0x1f6464, longSleeve: true } },
  father: { name: 'الأب', opts: { height: 1.72, build: 1.08, skin: 0xa9764f,
    shirt: 0xc9d4dc, pants: 0x4a4238, shoe: 0x2b211a, hair: 0x8f8f8a,
    beard: 0x9a9a94, longSleeve: true } },
  sister: { name: 'الأخت', opts: { height: 1.62, build: 0.90, skin: 0xb87a52,
    shirt: 0x2c4a7c, pants: 0x4a4f57, shoe: 0x20242b, hijab: 0xf5efe3,
    backpack: 0xb85c70, longSleeve: true } },
  brother: { name: 'الأخ', opts: { height: 1.55, build: 0.90, skin: 0xb07a4f,
    shirt: 0xc1272d, pants: 0x1e2a44, shoe: 0xf2f2f2, hair: 0x1a120b,
    shorts: true, longSleeve: false } },
  bawab: { name: 'البواب', opts: { height: 1.68, build: 1.05, skin: 0x8a5a3b,
    shirt: 0x9a8f7a, pants: 0x6b6257, shoe: 0x4a3220, hair: 0xd8d8d2,
    robe: 0x9a8f7a, cap: 0xf2eee3, beard: 0xcfcfc8, longSleeve: true } },
  hagg_mahmoud: { name: 'الحاج محمود', opts: { height: 1.67, build: 0.90,
    skin: 0xa9714b, shirt: 0xf2efe6, pants: 0xe9e4d8, shoe: 0x5c3a21,
    hair: 0xe8e8e6, robe: 0xf2efe6, cap: 0xfafaf7, beard: 0xededed,
    longSleeve: true } },
  umm_karim: { name: 'أم كريم', opts: { height: 1.62, build: 1.12,
    skin: 0xc68863, shirt: 0x4a235a, pants: 0x2e2a33, shoe: 0x1f1b1e,
    hijab: 0xd81b60, robe: 0x4a235a, longSleeve: true } },
  ostaz_samy: { name: 'الأستاذ سامي', opts: { height: 1.72, build: 0.95,
    skin: 0xb97a56, shirt: 0xd7e6f2, pants: 0x2e3440, shoe: 0x1a1512,
    hair: 0x2b211c, glasses: 0x3a2418, longSleeve: true } },
  doaa_nurse: { name: 'دعاء', opts: { height: 1.64, build: 0.98,
    skin: 0xb87a56, shirt: 0x2a7f7f, pants: 0x1f5f66, shoe: 0xf2f0eb,
    hijab: 0xc9a0a0, glasses: 0x2b2b2b, longSleeve: true } },
  karim_student: { name: 'كريم', opts: { height: 1.76, build: 0.92,
    skin: 0xa9714b, shirt: 0x2e4a62, pants: 0x23262b, shoe: 0xe8e6df,
    hair: 0x17120f, backpack: 0x6b7c3f, longSleeve: true } },
  abu_fady: { name: 'أبو فادي', opts: { height: 1.78, build: 1.18,
    skin: 0xa9744f, shirt: 0x546e7a, pants: 0x333a45, shoe: 0x3e2f28,
    hair: 0x2a2320, moustache: 0x4a403a, apron: 0x6b4a2f,
    longSleeve: true } },
});

export const CAST_IDS = Object.freeze(Object.keys(CAST));

/* مظهر شخصية بالـid، أو null لغير المعروف (حفظ فاسد لا يوقع المشهد).
   extra يضيف/يبدّل خيارات مثل detail:'low' للمشاة البعيدين. */
export function castOpts(id, extra = {}) {
  if (!Object.hasOwn(CAST, id)) return null;
  return { ...CAST[id].opts, ...(extra && typeof extra === 'object' ? extra : {}) };
}

export function makeCastMember(THREE, id, extra = {}) {
  const opts = castOpts(id, extra);
  if (!opts) return null;
  const person = makePerson(THREE, opts);
  person.userData.castId = id;
  person.userData.castName = CAST[id].name;
  return person;
}
