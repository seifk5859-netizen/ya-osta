/* توصيل طاقم العمارة بالمشهد — شريحة شهد.
 *
 * الطاقم (cast.mjs) كان مظاهر وأوضاعًا بلا مكان. هنا يركب على
 * جداوله الحقيقية: العائلة والبواب من family.mjs والجيران الستة
 * من neighbors.mjs، في عمارة حقيقية من خطة المدينة (city.plan):
 * أقرب مدخل لنقطة بداية اللاعب في عمارة لا تقل عن 4 أدوار.
 * من مكانه في الجدول entrance/elevator/stairs يظهر عند المدخل،
 * ومن balcony يظهر في بلكونة دوره الفعلية من خطة المدينة، ومن
 * street يمشي على الرصيف قدام العمارة، ومن rooftop على سطحها.
 * داخل الشقة/النوم/الشغل/المدرسة/السوق/المسجد = مخفي، لأن
 * المشهد شارع ومدخل لا داخل الشقق.
 *
 * castPlacement دالة نقية قابلة للاختبار في Node بلا THREE:
 * id مجهول أو ساعة فاسدة = مخفي آمن، لا استثناء أبدًا.
 * mountCastScene لا يبني أحدًا عند التركيب (تأجيل رفاعي seq501):
 * سجلات للـ11 بطور ثابت، والبناء كسول متدرج داخل update — ظاهر
 * واحد في كل استدعاء قريب (الأرضي قبل البلكونة/السطح)، وتسخين
 * مخفي واحد كل 30 استدعاء، ولا بناء أبدًا واللاعب بعيد ≥80م.
 * أول بناء يُموضع ويُوضع في نفس الاستدعاء فلا وميض عند الأصل،
 * والمقموع لا يُبنى عاجلًا. رسم واحد لكل شخصية كما كان.
 */
import { CAST_IDS, makeCastMember } from './cast.mjs';
import { poseIdle, poseWalk, poseWave, poseSit, poseTea,
  posePhone, poseArmsCrossed, walkCycleFor, walkAmpForSpeed } from './person.mjs';
import { whereAt } from '../home/family.mjs';
import { neighborAt, NEIGHBORS } from '../home/neighbors.mjs';

const FAMILY = new Set(['mother', 'father', 'sister', 'brother', 'bawab']);
const FACE_DIR = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };
/* خانة ثابتة لكل شخصية على محور واجهة المدخل حتى لا يتداخل اثنان
 * في نفس النقطة مهما اجتمعوا (بواب وحاج وأبو فادي صباحًا). */
const SLOT = { brother: -4.5, mother: -3.6, karim_student: -2.7,
  bawab: -1.8, ostaz_samy: -0.9, father: 0, umm_karim: 0.9,
  hagg_mahmoud: 1.8, doaa_nurse: 2.7, abu_fady: 3.6, sister: 4.5 };
/* دور كل شخصية في العمارة: الجيران من NEIGHBORS، والعائلة في
 * الدور الثالث (شقة البطل) — للبلكونة والسطح فقط. */
const floorOf = id => NEIGHBORS[id]?.floor ?? 3;
/* ملف شارع حتمي لكل شخصية (13:27): كان الكل على خط 3.4م واحد
 * بتأرجح ±3م بندولي ولف فوري، فالمواجهة وجهًا لوجه هي الأصل
 * والنمط مقروء كساعة. هاش FNV بملح مستقل لكل صفة فلا ترتبط
 * السعة بالحارة بالوقفة، وبلا Math.random. الحارة 2.55-3.25م:
 * مركز داخل الرصيف حتى مع تنحٍّ مقصوص لنفس النطاق، لا أسفلت. */
const hash01 = (id, salt) => {
  let h = (2166136261 ^ Math.imul(salt + 1, 0x9e3779b9)) >>> 0;
  const str = String(id ?? '');
  for (let i = 0; i < str.length; i++)
    h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  h ^= h >>> 15; h = Math.imul(h, 2246822519);
  h ^= h >>> 13; h = Math.imul(h, 3266489917);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
};
export function streetProfileFor(id) {
  const dwellH = hash01(id, 3), poseH = hash01(id, 4);
  return Object.freeze({
    amp: 2.15 + 1.25 * hash01(id, 1),          // مشوار 4.3-6.8م لا 6 موحدة
    laneOut: 2.55 + 0.70 * hash01(id, 2),      // 2.55-3.25م من الواجهة
    dwell: dwellH < 0.25 ? 0 : 0.8 + 2.4 * dwellH, // ربعهم يلف فورًا
    dwellPose: poseH < 0.45 ? 'phone' : poseH < 0.75 ? 'idle' : 'arms',
    pace: 0.92 + 0.16 * hash01(id, 5),
  });
}
const STREET_PROFILES = Object.fromEntries(
  CAST_IDS.map(id => [id, streetProfileFor(id)]));
/* تأرجح بسرعة أثبت (13:27): asin(0.92 sin) يفلطح السرعة —
 * عند 60° من الطور السرعة 83% من الذروة بدل 50% في sin،
 * فلا زحف بندولي عند الأطراف ولا إسراع منتصف المشوار.
 * مرساة عند الطور: swing(phase)=0 فالدخول بلا قفزة. */
export function streetSwingAt(st, phase, amp) {
  if (!Number.isFinite(st) || !Number.isFinite(phase)
      || !Number.isFinite(amp)) return 0;
  const f = v => Math.asin(0.92 * Math.sin(v)) / Math.asin(0.92);
  return (f(st) - f(phase)) * amp;
}
/* تجنب تنبؤي نقي (13:27): مخروط أمامي 2.2م بدل رد فعل عند
 * 0.8م، جهة مثبّتة لا تقلب في المواجهة، إبطاء عند الانسداد،
 * ونظرة للتهديد بسقف 0.24 (فوق 0.25 يد كلاكس في poseWalk).
 * others إحداثيات مطلقة، fwd/dir متجهان، sideIn جهة مثبّتة سابقة. */
export function streetAvoidAt(x, z, fwd, dir, others, sideIn = 0) {
  if (!Number.isFinite(x) || !Number.isFinite(z)
      || !Number.isFinite(fwd?.[0]) || !Number.isFinite(fwd?.[1])
      || !Number.isFinite(dir?.[0]) || !Number.isFinite(dir?.[1]))
    return { threat: 0, side: 0, target: 0, slow: 1, lookYaw: 0, lookAmt: 0 };
  let threat = 0, side = sideIn || 0, lookYaw = 0, bestD = Infinity;
  for (const o of Array.isArray(others) ? others : []) {
    const ox = o?.[0], oz = o?.[1];
    if (!Number.isFinite(ox) || !Number.isFinite(oz)) continue;
    const rx = ox - x, rz = oz - z;
    const ahead = rx * fwd[0] + rz * fwd[1];
    const lat = rx * dir[0] + rz * dir[1];
    const d = Math.hypot(rx, rz);
    if (ahead < -0.5 || ahead > 2.2 || Math.abs(lat) > 0.75) continue;
    const urgency = 1 - Math.max(0, ahead) / 2.2;
    if (urgency > threat) {
      threat = urgency;
      if (Math.abs(lat) >= 0.15) side = -Math.sign(lat);
      else if (!side) side = 1; // مواجهة تامة: جهة ثابتة لا قلب إطاري
    }
    if (d < bestD) { bestD = d;
      const bearing = Math.atan2(rx, rz) - Math.atan2(fwd[0], fwd[1]);
      lookYaw = Math.atan2(Math.sin(bearing), Math.cos(bearing)); }
  }
  if (!threat) return { threat: 0, side: 0, target: 0, slow: 1,
    lookYaw: 0, lookAmt: 0 };
  return { threat, side,
    target: side * 0.55 * Math.min(1, threat * 1.6),
    slow: Math.max(0, Math.min(1, (2.2 * (1 - threat) - 0.40) / 1.2)),
    lookYaw: Math.max(-0.85, Math.min(0.85, lookYaw)),
    lookAmt: 0.24 * Math.min(1, threat * 1.5) };
}

/* ملف ماشي مدينة حتمي بالمؤشر (13:42): مشاة index كانوا سرعة
 * منتظمة 1.1-2.0 (44% فوق 1.6 و22% فوق 1.8، لا بطيء أصلًا)
 * ثابتة العمر كله، حارة واحدة 7.6م، مشية واحدة بلا gait، وبلا
 * وقفة وجهة أبدًا. هاش بأملاح مستقلة وصفر سحوبات rnd جديدة
 * فلا يتزحزح تسلسل توليد الركاب/المرور. الحارة 7.7-8.1م:
 * برّه الأسفلت بهامش بردورة، وكلاكس لبرّه (0.55) تحت سقف 8.9. */
export function walkerProfileFor(i) {
  const id = 'walker:' + (Number.isFinite(i) ? Math.trunc(i) : 0);
  const h = hash01(id, 11);
  const speed = h < 0.20 ? 0.82 + 1.15 * h
    : h < 0.85 ? 1.08 + 0.72 * (h - 0.20)
    : 1.58 + 1.47 * (h - 0.85); // بطيء/عادي/مستعجل، متوسط ~1.31
  const dwellH = hash01(id, 14), poseH = hash01(id, 15);
  return Object.freeze({
    speed,
    stride: 0.94 + 0.12 * hash01(id, 12),
    accelUp: 1.2 + 1.2 * hash01(id, 13),
    accelDown: 2.8 + 1.4 * hash01(id, 13),
    laneOff: 7.7 + 0.4 * hash01(id, 16),
    dwellEvery: dwellH < 0.40 ? 0 : 30 + 45 * dwellH, // 40% رايحين مشوار
    dwellPose: poseH < 0.45 ? 'phone' : poseH < 0.80 ? 'idle' : 'arms',
    scanDiv: 700 + 500 * hash01(id, 17),
    scanAmp: 0.45 + 0.30 * hash01(id, 18),
    tempoSeed: (Number.isFinite(i) ? i : 0) * 2.399,
    gait: Object.freeze({
      arm: 0.55 + 0.85 * hash01(id, 19),
      stoop: 0.14 * hash01(id, 20) * (speed < 1.1 ? 1 : 0.45),
      sway: 0.65 + 0.7 * hash01(id, 21),
      bob: 0.7 + 0.6 * hash01(id, 22),
      spread: 0.75 + 0.7 * hash01(id, 23),
    }),
  });
}
/* وقفة الدورة n: الفاصل والمدة يتبدلان برقم الدورة فلا إيقاع
 * ساعة، والمدة 2.5-6.5ث. */
export function walkerDwellFor(i, cycle) {
  const id = 'walker:' + (Number.isFinite(i) ? Math.trunc(i) : 0)
    + ':' + (Number.isFinite(cycle) ? Math.trunc(cycle) : 0);
  return Object.freeze({
    every: 30 + 45 * hash01(id, 24),
    dur: 2.5 + 4 * hash01(id, 25),
  });
}
/* انجراف إيقاع بطيء داخل الفرد: دورتان غير متناسبتين ~57/146ث،
 * مدى 0.89-1.11، أقصى تغير ~0.94%/ث أبطأ من سقف التسارع. */
export function walkerPaceAt(seed, t) {
  if (!Number.isFinite(seed) || !Number.isFinite(t)) return 1;
  return 1 + 0.07 * Math.sin(0.11 * t + seed)
    + 0.04 * Math.sin(0.043 * t + seed * 2.7);
}
/* انعكاس حد المدينة (13:42): القلب غير المشروط كان يتكرر كل
 * إطار خارج الحد وبوابة cos تجمّد الرجوع، فيمشي الماشي للخارج
 * بنصف سرعته للأبد وتفرغ المدينة. قلب مشروط بالاتجاه للخارج
 * + انعكاس التجاوز للداخل، فقلب واحد و|s|<=half دائمًا. */
export function walkerEdgeReflect(s, dir, half) {
  if (!Number.isFinite(s) || !Number.isFinite(half) || half <= 0)
    return { s: 0, dir: dir < 0 ? -1 : 1, flipped: false };
  const d = dir < 0 ? -1 : 1;
  if (s > half && d > 0) return { s: 2 * half - s, dir: -1, flipped: true };
  if (s < -half && d < 0) return { s: -2 * half - s, dir: 1, flipped: true };
  return { s: Math.max(-half, Math.min(half, s)), dir: d, flipped: false };
}
/* أسطح الوقوف الفعلية من هندسة city.mjs، وأصل الشخصية عند نعلها:
 * بلاطة الرصيف مركزها .09 وسمكها .18 فسطحها .18، ودرجة المدخل
 * سطحها .32، وبلاطة البلكونة سطحها bl.y+.29، وبلاطة السطح
 * مركزها b.h+.18 وسمكها .36 فسطحها b.h+.36. الوقوف عند صفر أو
 * bl.y أو b.h كان يغوص بالقدم 18–36سم داخل البلاطات. */
export const SURFACE_Y = Object.freeze({ sidewalk: 0.18, step: 0.32,
  balconySlab: 0.29, roofSlab: 0.36 });

/* ارتفاع سطح الوقوف عند أي نقطة في شبكة الشوارع: الأسفلت صفر
 * وبلاطة رصيف البلوك .18 (city.mjs: صندوق مركزه .09 وسمكه .18،
 * وحدّه عند حافة الأسفلت تمامًا). البطل والمشاة والراكب كانوا
 * كلهم عند صفر دائمًا فتغوص أقدامهم 18سم في الرصيف. الانتقال
 * منحدر ناعم على .7م حول البردورة بدل قفزة فورية، ومدخلات
 * فاسدة أو خارج شبكة الطرق = صفر آمن. دالة نقية للاختبار. */
export function groundYAt(x, z, roadCenters, roadHalf = 7) {
  if (!Number.isFinite(x) || !Number.isFinite(z)
      || !Array.isArray(roadCenters) || !roadCenters.length
      || !Number.isFinite(roadHalf) || roadHalf <= 0) return 0;
  let d = Infinity, lo = Infinity, hi = -Infinity;
  for (const c of roadCenters) {
    if (!Number.isFinite(c)) continue;
    d = Math.min(d, Math.abs(x - c), Math.abs(z - c));
    lo = Math.min(lo, c); hi = Math.max(hi, c);
  }
  if (!Number.isFinite(d)) return 0;
  if (x < lo - roadHalf - 1 || x > hi + roadHalf + 1
      || z < lo - roadHalf - 1 || z > hi + roadHalf + 1) return 0;
  const t = Math.min(1, Math.max(0, (d - (roadHalf - 0.3)) / 0.7));
  return SURFACE_Y.sidewalk * t * t * (3 - 2 * t);
}

const HIDDEN = Object.freeze({ visible: false, pose: 'idle',
  x: 0, y: 0, z: 0, facing: 0, place: 'hidden', activity: '' });

/* اختيار عمارة البطل من خطة المدينة: أقرب مدخل لنقطة البداية في
 * عمارة ≥4 أدوار (فيها أدوار الجيران الخمسة تقريبًا). خطة فاسدة
 * أو بلا مداخل = null والمشهد يكمل بلا طاقم. */
export function pickHomeBuilding(plan, near = { x: -3.5, z: 26 }) {
  const entrances = Array.isArray(plan?.entrances) ? plan.entrances : [];
  const buildings = Array.isArray(plan?.buildings) ? plan.buildings : [];
  const nx = Number.isFinite(near?.x) ? near.x : 0;
  const nz = Number.isFinite(near?.z) ? near.z : 0;
  let best = null;
  for (const e of entrances) {
    const b = buildings[e?.building];
    if (!b || !Number.isFinite(e.x) || !Number.isFinite(e.z)) continue;
    if (!(b.floors >= 4)) continue;
    const d = Math.hypot(e.x - nx, e.z - nz);
    if (!best || d < best.dist) best = { building: b, entrance: e, dist: d };
  }
  if (!best) return null;
  const balconies = (Array.isArray(plan.balconies) ? plan.balconies : [])
    .filter(bl => bl && buildings[bl.building] === best.building
      && Number.isFinite(bl.x) && Number.isFinite(bl.z)
      && Number.isFinite(bl.y) && Number.isFinite(bl.floor));
  return { ...best, balconies };
}

function poseFor(id, place, activity) {
  const a = typeof activity === 'string' ? activity : '';
  if (place === 'street') return 'walk';
  if (/بيسلّم|بيسلم/.test(a)) return 'wave';
  if (/شاي|قهوة|جرنال|قعدة|عصاري|سهرة|غدا وشاي|نوم خفيف/.test(a))
    /* الجلوس فقط حيث يوجد كرسي فعلًا: خاناتا البواب والحاج عند
     * المدخل. غيرهما يشرب واقفًا بدل الجلوس على هوا. */
    return place === 'entrance' && (id === 'bawab' || id === 'hagg_mahmoud')
      ? 'teaSeated' : 'tea';
  if (/موبايل|مذاكرة/.test(a)) return 'phone';
  if (/غسيل|مراقبة|شيشة|تعبانة|هوا/.test(a)) return 'arms';
  if (place === 'entrance' && (id === 'bawab' || id === 'hagg_mahmoud'))
    return 'teaSeated';
  if (place === 'elevator' || place === 'stairs')
    return id === 'bawab' ? 'idle' : 'phone';
  return 'idle';
}

/* موضع شخصية في ساعة معينة داخل عمارة البطل. يعيد دائمًا كائنًا
 * جديدًا: {visible, pose, x, y, z, facing, place, activity}. */
function basePlacement(id, hour, home) {
  if (!CAST_IDS.includes(id) || !home?.entrance || !home?.building)
    return { ...HIDDEN };
  if (!Number.isFinite(hour)) return { ...HIDDEN };
  const block = FAMILY.has(id) ? whereAt(id, hour) : neighborAt(id, hour);
  const { place, activity } = block;
  const ent = home.entrance, b = home.building;
  const dir = FACE_DIR[ent.face] ?? [0, 1];
  const tan = [dir[1], -dir[0]];
  const slot = SLOT[id] ?? 0;
  const facingOut = Math.atan2(dir[0], dir[1]);
  const at = (out, along, y = SURFACE_Y.sidewalk) => ({
    x: ent.x + dir[0] * out + tan[0] * along,
    y,
    z: ent.z + dir[1] * out + tan[1] * along,
  });
  const pose = poseFor(id, place, activity);
  switch (place) {
    case 'entrance': {
      const p = at(1.7, slot);
      return { visible: true, pose, ...p, facing: facingOut, place, activity };
    }
    case 'elevator':
    case 'stairs': {
      const p = at(0.95, slot);
      return { visible: true, pose, ...p, facing: facingOut, place, activity };
    }
    case 'street': {
      /* على الرصيف قدام العمارة في حارته الخاصة 2.55-3.25م (13:27) */
      const p = at(STREET_PROFILES[id].laneOut, slot);
      return { visible: true, pose: 'walk', ...p,
        facing: Math.atan2(tan[0], tan[1]), place, activity };
    }
    case 'balcony': {
      const floor = floorOf(id);
      /* بلكونة الدور نفسه إن وجدت، وإلا أقرب دور (أعلى دور في
       * الخطة بلا بلكونة). مسح خطي بلا نسخ/فرز كل إطار، وأول
       * عنصر عند التعادل كما كان الفرز المستقر يفعل. إزاحة خانة
       * دائمًا (لا عند اختلاف الدور فقط) حتى لا يقف اثنان من نفس
       * الدور في النقطة نفسها، ومقصوصة عند ±1م داخل خد البلكونة
       * الداخلي (1.38م) مهما كبرت الخانة. */
      let bl = null, blKey = null;
      for (const c of Array.isArray(home.balconies) ? home.balconies : []) {
        if (!c || !Number.isFinite(c.x) || !Number.isFinite(c.z)
          || !Number.isFinite(c.y) || !Number.isFinite(c.floor)) continue;
        const key = [Math.abs(c.floor - floor), c.face === ent.face ? 0 : 1];
        if (!bl || key[0] < blKey[0]
          || (key[0] === blKey[0] && key[1] < blKey[1])) { bl = c; blKey = key; }
      }
      if (!bl) return { ...HIDDEN, place, activity };
      const bd = FACE_DIR[bl.face] ?? dir;
      const bt = [bd[1], -bd[0]];
      const off = Math.max(-1, Math.min(1, slot * 0.22));
      // 0.58m من الواجهة = منتصف بلاطة البلكونة (عمقها 1.1م):
      // 0.35 كانت تلزق ظهر الشخصية في الحائط فتقرأ واقفة على
      // الواجهة نفسها (لعب حي r128/r134: شخصيتان على واجهة).
      return { visible: true, pose,
        x: bl.x + bd[0] * 0.58 + bt[0] * off,
        y: bl.y + SURFACE_Y.balconySlab,
        z: bl.z + bd[1] * 0.58 + bt[1] * off,
        facing: Math.atan2(bd[0], bd[1]), place, activity };
    }
    case 'rooftop': {
      if (!Number.isFinite(b.x) || !Number.isFinite(b.z))
        return { ...HIDDEN, place, activity };
      const roofY = Number.isFinite(b.h) ? b.h
        : Number.isFinite(b.floors) ? b.floors * 3.1 : 15.5;
      return { visible: true, pose,
        x: b.x + slot, y: roofY + SURFACE_Y.roofSlab,
        z: b.z, facing: facingOut, place, activity };
    }
    default:
      return { ...HIDDEN, place, activity };
  }
}

/* انتقالات المشي عند حدود الجدول: بدل الظهور/الاختفاء الفجائي عند
 * الخانة، الشخصية تمشي أول 0.05 ساعة لعب (3 دقائق لعب) من الباب
 * (لو جاية من داخل العمارة) أو من آخر الرصيف (لو جاية من شغل/
 * مدرسة/سوق/مسجد) أو من مكانها الأرضي السابق، وتمشي آخر 0.05
 * ساعة قبل الاختفاء إلى الباب أو آخر الرصيف حسب وجهتها. البلكونة
 * والسطح بلا مشي أرضي (طلوعها من داخل العمارة). دالة نقية من
 * الساعة فقط، فقفزة حفظ/تحميل لا تترك حالة انتقال عالقة، وكتلة
 * منتصف الليل بنفس المكان لا تصنع مشيًا وهميًا لأن الشرط اختلاف
 * المكان السابق/التالي فعلًا. */
const TRANSIT_H = 0.05;
const EXTERNAL = new Set(['work', 'school', 'market', 'mosque']);
const blockAt = (id, h) => FAMILY.has(id) ? whereAt(id, h)
  : neighborAt(id, h);
const smooth = p => p * p * (3 - 2 * p);

export function castPlacement(id, hour, home, suppressed = null) {
  /* مقموع: نفس الشخص راكب تاكسي حاليًا (الحاج/أم كريم) فلا توأم
     في العمارة والمشوار معًا. suppressed مجموعة/مصفوفة ids أو null. */
  if (suppressed && (typeof suppressed.has === 'function'
      ? suppressed.has(id) : Array.isArray(suppressed) && suppressed.includes(id)))
    return { ...HIDDEN };
  const cur = basePlacement(id, hour, home);
  if (!CAST_IDS.includes(id) || !home?.entrance || !Number.isFinite(hour))
    return cur;
  const h = ((hour % 24) + 24) % 24;
  const block = blockAt(id, h);
  const ent = home.entrance;
  const dir = FACE_DIR[ent.face] ?? [0, 1];
  const tan = [dir[1], -dir[0]];
  const slot = SLOT[id] ?? 0;
  const point = (out, along, y = SURFACE_Y.sidewalk) => ({
    x: ent.x + dir[0] * out + tan[0] * along, y,
    z: ent.z + dir[1] * out + tan[1] * along });
  /* عتبة الباب مزاحة بخانة الشخصية حتى لا يعبر اثنان نفس النقطة،
   * وآخر الرصيف في جهة خانته حتى لا يعبر أمام الكل. */
  const door = point(0.35, slot * 0.3, SURFACE_Y.step);
  const streetEnd = point(STREET_PROFILES[id].laneOut, slot + (slot >= 0 ? 7 : -7)); // نفس الحارة فلا قفزة عند حد الانتقال (13:27)
  const ground = p => p.visible && p.y < 1;
  const walkTo = (from, to, progress, base) => {
    const e = smooth(Math.min(1, Math.max(0, progress)));
    const x = from.x + (to.x - from.x) * e;
    const z = from.z + (to.z - from.z) * e;
    const dx = to.x - from.x, dz = to.z - from.z;
    const y = (from.y ?? SURFACE_Y.sidewalk)
      + ((to.y ?? SURFACE_Y.sidewalk) - (from.y ?? SURFACE_Y.sidewalk)) * e;
    return { ...base, visible: true, pose: 'walk', x, y, z,
      facing: Math.hypot(dx, dz) > 0.01 ? Math.atan2(dx, dz)
        : base.facing, transit: true };
  };
  /* خروج: آخر نافذة الانتقال قبل مكان مخفي/مرتفع */
  if (ground(cur) && block.to - h < TRANSIT_H) {
    const next = basePlacement(id, block.to + 0.001, home);
    if (!ground(next) && next.place !== cur.place) {
      const dest = EXTERNAL.has(next.place) ? streetEnd : door;
      return walkTo(cur, dest, 1 - (block.to - h) / TRANSIT_H, cur);
    }
  }
  /* دخول: أول نافذة الانتقال بعد حد الجدول */
  if (ground(cur) && h - block.from < TRANSIT_H) {
    const prev = basePlacement(id, block.from - 0.001, home);
    if (prev.place !== cur.place) {
      const start = ground(prev) ? prev
        : EXTERNAL.has(prev.place) ? streetEnd : door;
      if (Math.hypot(start.x - cur.x, start.z - cur.z) > 0.05)
        return walkTo(start, cur, (h - block.from) / TRANSIT_H, cur);
    }
  }
  /* بلكونة/سطح: خروج من باب البلكونة أو من عمق السطح مشيًا بدل
   * الظهور الفجائي في الخانة، ورجوع للداخل قبل الاختفاء. نقطة
   * البدء داخل الواجهة المعتمة (البلكونة) أو أعمق في السطح،
   * فالانتقال مقروء ولا قفزة عند حد الجدول. */
  if (cur.visible && cur.y >= 1
    && (cur.place === 'balcony' || cur.place === 'rooftop')) {
    const fx = Math.sin(cur.facing), fz = Math.cos(cur.facing);
    const depth = cur.place === 'balcony' ? 0.9 : 2.2;
    const inside = { x: cur.x - fx * depth, y: cur.y,
      z: cur.z - fz * depth };
    if (block.to - h < TRANSIT_H) {
      const next = basePlacement(id, block.to + 0.001, home);
      if (next.place !== cur.place)
        return walkTo(cur, inside, 1 - (block.to - h) / TRANSIT_H, cur);
    }
    if (h - block.from < TRANSIT_H) {
      const prev = basePlacement(id, block.from - 0.001, home);
      if (prev.place !== cur.place)
        return walkTo(inside, cur, (h - block.from) / TRANSIT_H, cur);
    }
  }
  return cur;
}

const POSES = {
  idle: (m, t) => poseIdle(m, t),
  walk: (m, t, ctx) => poseWalk(m, ctx?.phase ?? t * 6.70, ctx?.amp ?? 1.12,
    { turnRate: ctx?.turnRate, accel: ctx?.accel,
      lookYaw: ctx?.lookYaw, lookAmt: ctx?.lookAmt }), // نظرة تجنب (13:27)
  wave: (m, t, ctx) => poseWave(m, t, { waveT: t,
    amount: (t % 10) < 3 ? Math.min(1, (t % 10) / 0.4, (3 - t % 10) / 0.4) : 0 }), // تلويح نوبات 3ث/7ث لا ذراع مرفوعة 75ث (12:27)
  sit: (m, t, ctx) => poseSit(m, t, { seatHeight: 0.45, amount: ctx?.amount }),
  tea: (m, t, ctx) => poseTea(m, t, { amount: ctx?.amount }),
  teaSeated: (m, t, ctx) => poseTea(m, t, { seated: true, seatHeight: 0.45, amount: ctx?.amount }),
  phone: (m, t, ctx) => posePhone(m, t, { amount: ctx?.amount }),
  arms: (m, t, ctx) => poseArmsCrossed(m, t, { amount: ctx?.amount }),
};

/* تركيب الطاقم في المشهد. يعيد {home, update(hour, t, actorX, actorZ)}
 * أو null لو الخطة بلا عمارة مناسبة. update رخيص: مواضع من الجدول
 * كل إطار، وأوضاع للظاهرين القريبين فقط (<120م من اللاعب). */
export function mountCastScene(THREE, scene, plan, opts = {}) {
  const home = pickHomeBuilding(plan, opts.near);
  if (!home || !scene?.add) return null;
  const buildMember = typeof opts.buildMember === 'function'
    ? opts.buildMember : makeCastMember;
  const members = CAST_IDS.map((id, i) => ({ id, mesh: null,
    phase: i * 1.7, streetSince: undefined, failed: false,
    walkPhase: i * 1.7, walkAmp: 0, lastPos: null, lastT: null,
    streetClock: 0, avoid: 0, blendOff: null, blendT: 0,
    prevSpeed: 0, turnRate: 0, wasWalk: false, wasTransit: false,
    lastPose: null, poseT: 0, dwellT: 0, dwellHalf: -1, dwellPose: null,
    avoidSide: 0, lookYaw: 0, lookAmt: 0, slow: 1, dwellYaw: 0, dwellAge: 0,
    profile: STREET_PROFILES[id] }));
  /* كرسيان خشب عند المدخل لقعدة البواب والحاج (صندوق واحد لكل
   * كرسي، ارتفاعه 0.45م مطابق seatHeight في poseSit). رخيصان
   * فيبقيان عند التركيب علامة على المدخل قبل بناء البواب. */
  const ent = home.entrance;
  const dir = FACE_DIR[ent.face] ?? [0, 1];
  const tan = [dir[1], -dir[0]];
  const stoolMat = new THREE.MeshStandardMaterial(
    { color: 0x8a6a42, roughness: 0.9 });
  // الكرسيان Mesh مدمج واحد (شريحة أداء) بنفس المواضع والمقاس.
  if (THREE.BufferGeometry && THREE.Float32BufferAttribute) {
    const pos = [], nor = [], idx = [];
    for (const slot of [SLOT.bawab, SLOT.hagg_mahmoud]) {
      const cx = ent.x + dir[0] * 1.7 + tan[0] * slot;
      const cy = SURFACE_Y.sidewalk + 0.225;
      const cz = ent.z + dir[1] * 1.7 + tan[1] * slot;
      const FACES = [
        [[1, 0, 0], [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]]],
        [[-1, 0, 0], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]]],
        [[0, 1, 0], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]]],
        [[0, -1, 0], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]],
        [[0, 0, 1], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]],
        [[0, 0, -1], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]],
      ];
      for (const [n, corners] of FACES) {
        const base = pos.length / 3;
        for (const [dx, dy, dz] of corners) {
          pos.push(cx + dx * 0.22, cy + dy * 0.225, cz + dz * 0.22);
          nor.push(n[0], n[1], n[2]);
        }
        idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setIndex(idx);
    const stools = new THREE.Mesh(geo, stoolMat);
    stools.castShadow = true; stools.receiveShadow = true;
    scene.add(stools);
  } else {
    for (const slot of [SLOT.bawab, SLOT.hagg_mahmoud]) {
      const stool = new THREE.Mesh(
        new THREE.BoxGeometry(0.44, 0.45, 0.44), stoolMat);
      stool.position.set(
        ent.x + dir[0] * 1.7 + tan[0] * slot,
        SURFACE_Y.sidewalk + 0.225,
        ent.z + dir[1] * 1.7 + tan[1] * slot);
      stool.castShadow = true; stool.receiveShadow = true;
      scene.add(stool);
    }
  }
  /* بلكونات عمارة البطل على Low (لعب حي r128/r134): بلكونات
   * المدينة في مجموعة detail المخفية على Low، فشخصية البلكونة
   * كانت تقف على واجهة عارية بلا بلاطة/صدر تحتها. هنا نسخة
   * مدمجة واحدة (بلاطة+صدر+خدان) لبلكونات الطاقم المستعملة
   * فعلًا فقط، تظهر على Low وحده حتى لا تتضاعف مع بلكونات
   * المدينة على Medium/High (z-fighting). نفس مقاسات وحدة
   * city.mjs: بلاطة سطحها bl.y+.29 وعمق 1.1م وعرض 3م. */
  let balconyMesh = null;
  function buildHomeBalconies() {
    if (balconyMesh || !THREE.BufferGeometry
        || !THREE.Float32BufferAttribute) return balconyMesh;
    const used = new Map();
    for (const id of CAST_IDS) {
      const floor = floorOf(id);
      let bl = null, blKey = null;
      for (const c of home.balconies || []) {
        const key = [Math.abs(c.floor - floor), c.face === ent.face ? 0 : 1];
        if (!bl || key[0] < blKey[0]
            || (key[0] === blKey[0] && key[1] < blKey[1])) { bl = c; blKey = key; }
      }
      if (bl) used.set(`${bl.x},${bl.y},${bl.z},${bl.face}`, bl);
    }
    if (!used.size) return null;
    const pos = [], nor = [], idx = [];
    const FACES = [
      [[1, 0, 0], [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]]],
      [[-1, 0, 0], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]]],
      [[0, 1, 0], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]]],
      [[0, -1, 0], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]],
      [[0, 0, 1], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]],
      [[0, 0, -1], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]],
    ];
    const pushBox = (cx, cy, cz, sx, sy, sz) => {
      for (const [n, corners] of FACES) {
        const base = pos.length / 3;
        for (const [dx, dy, dz] of corners) {
          pos.push(cx + dx * sx / 2, cy + dy * sy / 2, cz + dz * sz / 2);
          nor.push(n[0], n[1], n[2]);
        }
        idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    };
    for (const bl of used.values()) {
      const bd = FACE_DIR[bl.face] ?? dir, bt = [bd[1], -bd[0]];
      const at = (out, along) => [bl.x + bd[0] * out + bt[0] * along,
        bl.z + bd[1] * out + bt[1] * along];
      const horiz = bd[1] !== 0; // واجهة S/N: العرض على x
      const box = (out, along, y, w, h, d) => {
        const [cx, cz] = at(out, along);
        pushBox(cx, y, cz, horiz ? w : d, h, horiz ? d : w);
      };
      box(0.55, 0, bl.y + 0.20, 3.0, 0.18, 1.1);        // بلاطة
      box(1.04, 0, bl.y + 0.59, 3.0, 0.60, 0.12);       // صدر أمامي
      box(0.55, -1.44, bl.y + 0.59, 0.12, 0.60, 1.1);   // خد أيسر
      box(0.55, 1.44, bl.y + 0.59, 0.12, 0.60, 1.1);    // خد أيمن
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setIndex(idx);
    balconyMesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial(
      { color: 0xbfae94, roughness: 0.85 }));
    balconyMesh.name = 'homeBalconiesLow';
    balconyMesh.receiveShadow = true;
    scene.add(balconyMesh);
    return balconyMesh;
  }
  function setQuality(q) {
    if (q === 'low') {
      const mesh = buildHomeBalconies();
      if (mesh) mesh.visible = true;
      return !!mesh;
    }
    if (balconyMesh) balconyMesh.visible = false;
    return false;
  }
  if (opts.quality === 'low') setQuality('low');
  let visibleCount = 0, builtCount = 0, pendingVisible = 0, warmTick = 0;
  const GROUND = new Set(['entrance', 'elevator', 'stairs', 'street']);
  function tryBuild(m) {
    try { m.mesh = buildMember(THREE, m.id, { detail: 'low', farLod: true }); } // طاقم بعيد بهندسة far لا low حتى 80م (11:42)
    catch { m.mesh = null; }
    if (!m.mesh) { m.failed = true; return; }
    m.mesh.visible = false;
    scene.add(m.mesh);
    builtCount++;
  }
  function hide(m) {
    m.streetSince = undefined;
    m.walkAmp = 0; m.lastPos = null; m.lastT = null; // عودة بلا حالة قديمة تقفز بالسعة/الاتجاه (12:42)
    m.headingY = undefined; m.streetClock = 0; m.avoid = 0;
    m.blendOff = null; m.prevSpeed = 0; m.wasWalk = false;
    m.dwellT = 0; m.dwellHalf = -1; m.dwellPose = null;
    m.avoidSide = 0; m.lookYaw = 0; m.lookAmt = 0; m.slow = 1; m.wasTransit = false;
    if (!m.mesh) return;
    m.mesh.visible = false;
    if (m.mesh.userData.phone) m.mesh.userData.phone.visible = false;
  }
  function update(hour, t, actorX = 0, actorZ = 0, suppressed = null) {
    const tt = Number.isFinite(t) ? t : 0;
    const entDist = Math.hypot(ent.x - actorX, ent.z - actorZ);
    const near = entDist < (update._near ? 84 : 78); // هستيريسيس: لا وميض ظهور/اختفاء على قوس 80م (12:27)
    update._near = near;
    visibleCount = 0; pendingVisible = 0;
    if (!near) { for (const m of members) hide(m); return 0; }
    const ps = members.map(m => castPlacement(m.id, hour, home, suppressed));
    let pick = -1;
    for (let i = 0; i < members.length; i++) {
      const m = members[i];
      if (m.mesh || m.failed || !ps[i].visible) continue;
      pendingVisible++;
      if (pick < 0 || (GROUND.has(ps[i].place)
          && !GROUND.has(ps[pick].place))) pick = i;
    }
    if (pick >= 0) {
      tryBuild(members[pick]);
      if (members[pick].mesh) pendingVisible--;
    } else if (++warmTick % 30 === 0) {
      const m = members.find(m => !m.mesh && !m.failed);
      if (m) tryBuild(m);
    }
    for (let i = 0; i < members.length; i++) {
      const m = members[i], p = ps[i];
      if (!m.mesh) continue;
      if (!p.visible) { hide(m); continue; }
      m.mesh.visible = true;
      visibleCount++;
      let { x, z } = p;
      const hdt = m.lastT === null ? 0.016
        : Math.max(0, Math.min(0.1, tt - m.lastT));
      m.turnRate = 0;
      if (p.place === 'street' && !p.transit) {
        if (m.streetSince === undefined) { m.streetSince = tt;
          m.streetClock = m.phase; m.avoid = 0; // لا تنحٍّ قديم يقفز بالدخول
          m.dwellT = 0; m.dwellHalf = -1; m.dwellPose = null; }
        const gaitSpeed = m.mesh.userData.gait?.speed ?? 1;
        const prof = m.profile;
        /* تجنب تنبؤي قبل تقدم الساعة (13:27): مخروط أمامي وجهة
         * مثبّتة وإبطاء ونظرة، محسوب من موضع الإطار السابق. */
        const px0 = m.lastPos ? m.lastPos[0] : x;
        const pz0 = m.lastPos ? m.lastPos[1] : z;
        let heading0 = Math.cos(m.streetClock) >= 0 ? 1 : -1;
        const others0 = [[actorX, actorZ]];
        for (const o of members) if (o !== m && o.lastPos) others0.push(o.lastPos);
        const av = streetAvoidAt(px0, pz0,
          [tan[0] * heading0, tan[1] * heading0], dir, others0, m.avoidSide);
        m.avoidSide = av.side;
        m.slow += (av.slow - m.slow) * Math.min(1, hdt * 5);
        m.lookYaw += (av.lookYaw - m.lookYaw) * Math.min(1, hdt * 6);
        m.lookAmt += (av.lookAmt - m.lookAmt) * Math.min(1, hdt * 6);
        /* وقفة نهاية مشوار (13:27): عند عبور طور الطرف يقف بعضهم
         * 0.8-3.2ث بموبايل/انتظار/دراعات متقاطعة بالهاش والدورة،
         * بدل لف فوري متوقع للكل. الساعة مجمدة والوضع يتجاوز walk. */
        const half = Math.floor((m.streetClock - Math.PI / 2) / Math.PI);
        if (m.dwellT > 0) {
          m.dwellAge += hdt;
          m.dwellT = Math.max(0, m.dwellT - hdt);
          if (!m.dwellT) m.dwellPose = null;
        }
        let st = m.streetClock;
        let heading = Math.cos(st) >= 0 ? 1 : -1;
        let targetYaw = m.dwellT > 0 ? m.dwellYaw // يقف بوجهه ثم يلف بعد الوقفة
          : Math.atan2(tan[0] * heading, tan[1] * heading);
        let dyaw = m.headingY === undefined ? 0 : targetYaw - m.headingY;
        dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
        /* ساعة التأرجح تقف أثناء اللف والوقفة، وتتباطأ عند انسداد:
         * معدلها من سرعة إبحار حقيقية مقسومة على السعة ومشتق الشكل
         * عند المنتصف (0.788) فذروة السرعة ~1.18×gait×pace مهما
         * طال المشوار، لا سرعة بندول تتناسب مع السعة (13:27). */
        if (Math.abs(dyaw) <= 0.25 && !m.dwellT) {
          const cruise = 1.18 * gaitSpeed * prof.pace;
          m.streetClock += hdt * cruise / (prof.amp * 0.788)
            * Math.max(0.12, m.slow);
          st = m.streetClock;
          const halfNow = Math.floor((st - Math.PI / 2) / Math.PI);
          if (halfNow !== half && halfNow !== m.dwellHalf && prof.dwell > 0) {
            m.dwellHalf = halfNow;
            const cyc = hash01(m.id + ':' + halfNow, 6);
            if (cyc > 0.3) { // لا وقفة عند كل طرف، بالدورة حتميًا
              m.dwellT = prof.dwell * (0.7 + 0.6 * cyc);
              m.dwellPose = prof.dwellPose; m.dwellAge = 0;
              m.dwellYaw = m.headingY ?? targetYaw;
            }
          }
          heading = Math.cos(st) >= 0 ? 1 : -1;
          targetYaw = m.dwellT > 0 ? m.dwellYaw
            : Math.atan2(tan[0] * heading, tan[1] * heading);
          dyaw = m.headingY === undefined ? 0 : targetYaw - m.headingY;
          dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
        }
        const swing = streetSwingAt(st, m.phase, prof.amp);
        x += tan[0] * swing; z += tan[1] * swing;
        if (m.headingY === undefined) m.headingY = targetYaw;
        else {
          const applied = Math.max(-2.0 * hdt, Math.min(2.0 * hdt, dyaw));
          m.headingY += applied;
          m.turnRate = hdt > 0 ? applied / hdt : 0;
          m.turnStep = Math.abs(applied) * 3.4; // ~3.4 خطوات في 180°
        }
        m.mesh.rotation.y = m.headingY;
        /* تنحٍّ مقصوص داخل نطاق الحارة الآمن 2.55-3.25م من الواجهة
         * فلا يدفع التجنب أحدًا للأسفلت أو الواجهة (13:27). */
        m.avoid += (av.target - m.avoid) * Math.min(1, hdt * 4);
        m.avoid = Math.max(2.55 - prof.laneOut,
          Math.min(3.25 - prof.laneOut, m.avoid));
        x += dir[0] * m.avoid; z += dir[1] * m.avoid;
      } else {
        if (p.place !== 'street') { m.streetSince = undefined;
          m.dwellT = 0; m.dwellPose = null; m.avoid = 0;
          m.lookAmt = 0; m.slow = 1; m.avoidSide = 0; }
        /* وجه بسقف دوران خارج الشارع: استقرار انتقال كان يقفز
           1.08راد في إطار (12:42) */
        if (m.headingY === undefined) m.headingY = p.facing;
        else {
          let dy = p.facing - m.headingY;
          dy = Math.atan2(Math.sin(dy), Math.cos(dy));
          const applied = Math.max(-2.2 * hdt, Math.min(2.2 * hdt, dy));
          m.headingY += applied;
          m.turnRate = hdt > 0 ? applied / hdt : 0;
        }
        m.mesh.rotation.y = m.headingY;
      }
      /* استمرارية موضع عند بدء انتقال الجدول: إزاحة التأرجح
         كانت تختفي قفزة حتى ~6م (12:42) */
      if (p.transit && !m.wasTransit && m.lastPos) {
        const ox = m.lastPos[0] - x, oz = m.lastPos[1] - z;
        m.blendOff = Math.hypot(ox, oz) > 0.3 ? [ox, oz] : null;
        m.blendT = 0;
      }
      m.wasTransit = !!p.transit;
      if (m.blendOff) {
        m.blendT += hdt;
        const u = Math.min(1, m.blendT / 1.2);
        const k = 1 - u * u * (3 - 2 * u);
        x += m.blendOff[0] * k; z += m.blendOff[1] * k;
        if (u >= 1) m.blendOff = null;
      }
      m.mesh.position.set(x, p.y, z);
      let walkCtx;
      const poseDt = m.lastT === null ? 0 : Math.max(0, tt - m.lastT);
      if (p.pose !== m.lastPose) { m.lastPose = p.pose; m.poseT = 0; }
      else m.poseT += poseDt;
      let poseName = (p.place === 'street' && m.dwellPose)
        ? m.dwellPose : p.pose; // وقفة نهاية مشوار تتجاوز walk (13:27)
      if (p.pose === 'walk') {
        const dt = poseDt;
        const rawDist = m.lastPos && dt > 0
          ? Math.hypot(x - m.lastPos[0], z - m.lastPos[1]) : 0;
        /* قفزة موضع/هتشة = إعادة دخول لا سرعة وهمية (12:42) */
        const reentry = dt >= 0.5 || rawDist > 3 * dt + 0.05;
        const dist = reentry ? 0 : rawDist;
        const speed = dt > 0 ? Math.min(2, dist / dt) : 0;
        const targetAmp = Math.min(1.45, walkAmpForSpeed(speed)
          * (m.mesh.userData.gait?.stride ?? 1));
        if (dt > 0) {
          if (!m.wasWalk || reentry) m.walkAmp = 0.85 * targetAmp; // لا تخبط طور من صفر
          const dtEff = Math.min(dt, 0.05);
          const k = targetAmp > m.walkAmp ? 6 : 9; // أسّي ثابت الإطارات
          let dAmp = (targetAmp - m.walkAmp) * (1 - Math.exp(-k * dtEff));
          dAmp = Math.max(-2.5 * dtEff, Math.min(2.5 * dtEff, dAmp)); // جر قدم مزروعة محدود
          m.walkAmp += dAmp;
        }
        if (m.turnStep) { m.walkPhase += m.turnStep;
          if (m.walkAmp < 0.55) // أرضية لف تُقترب لا تُسنَد قفزة 0.445
            m.walkAmp += (0.55 - m.walkAmp)
              * (1 - Math.exp(-9 * Math.min(dt, 0.05)));
          m.turnStep = 0; }
        m.walkPhase += Math.min(dist, 2.2 * dt) * Math.PI * 2
          / (walkCycleFor(Math.max(m.walkAmp, 0.85 * targetAmp))
            * (m.mesh.userData.heightScale || 1)); // مقام بالهدف فلا دوران طور 10× عند الإقلاع
        const accel = dt > 0
          ? Math.max(-3, Math.min(3, (speed - m.prevSpeed) / dt)) : 0;
        m.prevSpeed = speed;
        walkCtx = { phase: m.walkPhase, amp: m.walkAmp,
          turnRate: m.turnRate, accel,
          lookYaw: m.lookYaw, lookAmt: m.lookAmt,
          amount: m.dwellPose ? Math.min(1, (m.dwellAge || 0) / 0.55) : undefined };
        m.wasWalk = true;
      } else {
        /* توقف متدرج: سعة تضمحل والمشية تكمل حتى تستقر،
           ووضعيات الجدول تدخل بـamount على 0.55ث (12:42) */
        const dtEff = Math.min(poseDt, 0.05);
        if (m.walkAmp > 0.03 && (p.pose === 'idle' || p.pose === 'wave')) {
          m.walkAmp *= Math.exp(-3 * dtEff);
          poseName = 'walk';
          walkCtx = { phase: m.walkPhase, amp: m.walkAmp,
            turnRate: m.turnRate, accel: 0 };
          if (m.walkAmp <= 0.03) m.walkAmp = 0;
        } else {
          m.walkAmp *= Math.exp(-6 * dtEff);
          if (m.walkAmp < 0.01) m.walkAmp = 0;
          walkCtx = { amount: Math.min(1, m.poseT / 0.55) };
        }
        m.wasWalk = false; m.prevSpeed = 0;
      }
      if (m.lastPos) { m.lastPos[0] = x; m.lastPos[1] = z; }
      else m.lastPos = [x, z];
      m.lastT = tt;
      const distActor = Math.hypot(x - actorX, z - actorZ);
      m.mesh.userData.setDetailDistance?.(distActor); // تبديل far بعد 26م (11:42)
      if (m.mesh.userData.mesh) m.mesh.userData.mesh.castShadow = distActor < 35; // ظل بعيد لا يُرى (11:42)
      m.poseTick = (m.poseTick || 0) + 1;
      if (!(distActor > 35 && (m.poseTick + i) % 3 !== 0)) // وضع كل 3 إطارات بعيدًا مزاحًا بالفهرس فلا تكدس إطار واحد
        (POSES[poseName] ?? POSES.idle)(m.mesh, tt + m.phase, walkCtx);
    }
    return visibleCount;
  }
  return { home, members, update, setQuality,
    get balconyMesh() { return balconyMesh; },
    get visibleCount() { return visibleCount; },
    get builtCount() { return builtCount; },
    get pendingVisibleCount() { return pendingVisible; } };
}
