/* شخصية البطل الظاهرة في اللعب — شريحة الحاجة توحة (seq275)
 *
 * سيف سأل «فين شخصية البطل؟» والإجابة الصريحة كانت: مفيش بطل أصلًا
 * في index — مشاة وراكب بس، والعربية كابينتها زجاج معتم. الوحدة دي:
 *  - بطل واحد بجسم واحد SkinnedMesh من makePerson بتاعة شهد
 *    (src/characters/person.mjs، لا نماذج خارجية، رسم واحد)،
 *    بمقاساتها التشريحية (طول 1.74م) وملابس مصرية مقروءة:
 *    قميص أخضر مزرق، بنطلون غامق، حذاء بني، لحية قصيرة وطاقية صفرا.
 *  - وضعية سواقة: قاعد على كرسي السواق، رجلين مثنيين على الدواسات،
 *    إيدين على الطارة بتلف معاها، والإيد الداخلية تنزل لعصا الفتيس وقت تبديل الغيار وترجع.
 *  - مشية وجري على رجليه لما ينزل من العربية (F أو زر النزول):
 *    دراعات عكس الرجلين، ركبة تنثني في طور التأرجح بس، ميل جذع
 *    واهتزاز حوض، بلا انزلاق طور عن السرعة.
 *  - كابينة بسيطة مرئية: كرسي وتابلوه وطارة وعصا فتيس، عشان
 *    المسكات تبقى على حاجة حقيقية مش في الهوا.
 *
 * زوايا الوضعيات دوال نقية قابلة للاختبار في Node بلا THREE.
 * اتفاق الإشارة من person.mjs: الأمام +Z، الرجل/الدراع لقدام =
 * rotation.x سالب، ثني الركبة للخلف = shin rotation.x موجب.
 */
import { makePerson, poseIdle, curlHand } from '../../characters/person.mjs';

export const HERO = Object.freeze({
  height: 1.76, build: 1.04,
  shirt: 0x00796b, pants: 0x263238, skin: 0xb97a56,
  hair: 0x1a120c, shoe: 0x4a3220, beard: 0x241812, cap: 0xf9a825,
  /* مقعد السواق في عربية تامر (car_model.mjs): سواق شمال x=-0.38،
     كرسي عند z=0.14 وطارة عند (-0.38,0.92,-0.48) وسقف 1.45م.
     البطل بيلف π ليواجه -Z، فإيده الداخلية ناحية الفتيس هي handL
     في هيكل شهد. y=-0.36 يغرس الحوض في الكرسي حتى لا يخترق السقف
     (عيب معلن: قعدة أوطى من الطبيعي بقليل). */
  seat: Object.freeze({ x: -0.38, y: -0.36, z: 0.02 }),
  wheel: Object.freeze({ x: -0.38, y: 0.92, z: -0.48, radius: 0.171 }), // r170 = 0.19×0.9 مقياس حامل الطارة في car_model: الرسغ على الإطار الفعلي لا برّاه بـ19مم
  gearKnob: Object.freeze({ x: -0.10, y: 0.72, z: -0.02 }),
  walkSpeed: 1.4, runSpeed: 4.2, /* r324 سرعة مشي hero توحّدت مع movement 1.4 لا 1.6 */
});

const clamp = (v, a, b) => Number.isNaN(+v) ? 0 : Math.max(a, Math.min(b, +v)); /* r285 Infinity كانت صفرًا لا تشبعًا لطرف النطاق */
const lerp = (a, b, t) => a + (b - a) * t;

/* زوايا السواقة بـIK عظمتين حقيقي (قياس FK قبلها: الرسغان كانا
   على بعد ~0.40م من مركز الطارة — برّه الطارة نفسها بـ21سم،
   وإيد الفتيس على بعد 0.35م من المقبض، لأن rotation.z بإشارة
   الانتشار لا الإمساك). هنا الهدف نقطة رسغ خلف الطارة بـ7سم
   ناحية السائق على نفس زاوية لفّها الفعلية في index
   (rotation.z=-steer*2.4 وميل حامل -0.42 في car_model)،
   والكوع يتحل بقانون جيب التمام بقطب أسفل/للخارج/للخلف.
   steer -1..1، gearT 0=إيد داخلية على الطارة 1=على الفتيس،
   opts: throttle/brake/clutch 0..1 للدواسات، pitch/roll حركة
   عربية -1..1 (فرملة/ملف) لجذع السائق. كلها حساب نقي. */
const SY = HERO.height / 1.72;
const carToLocal = ([x, y, z]) => [ // عربية -> شخصية (لف π + مقياس)
  -(x - HERO.seat.x) / SY, (y - HERO.seat.y) / SY, -(z - HERO.seat.z) / SY];
function rimWristCar(baseAngle, steer) {
  const th = baseAngle - steer * 2.4, r = HERO.wheel.radius;
  const lx = r * Math.cos(th), ly = r * Math.sin(th);
  return [HERO.wheel.x + lx,
    HERO.wheel.y + ly * Math.cos(0.42),
    HERO.wheel.z - ly * Math.sin(0.42) + 0.07]; // رسغ خلف الطارة ناحية السائق
}
const GEAR_WRIST_CAR = [HERO.gearKnob.x, HERO.gearKnob.y + 0.075, HERO.gearKnob.z + 0.045];
const ARM_L1 = 0.29, ARM_L2 = 0.26; // عضد/ساعد person.mjs
function solveArm(shoulder, target, pole) {
  const d = [target[0] - shoulder[0], target[1] - shoulder[1], target[2] - shoulder[2]];
  let dist = Math.hypot(...d);
  const maxD = ARM_L1 + ARM_L2 - 0.012, minD = 0.16;
  const clamped = Math.max(minD, Math.min(maxD, dist));
  const axis = dist > 1e-9 ? d.map(v => v / dist) : [0, -1, 0];
  const wrist = shoulder.map((v, i) => v + axis[i] * clamped);
  const a = (ARM_L1 ** 2 - ARM_L2 ** 2 + clamped ** 2) / (2 * clamped);
  const h = Math.sqrt(Math.max(0, ARM_L1 ** 2 - a * a));
  const pd = pole[0] * axis[0] + pole[1] * axis[1] + pole[2] * axis[2];
  let perp = pole.map((v, i) => v - axis[i] * pd);
  const pl = Math.hypot(...perp) || 1; perp = perp.map(v => v / pl);
  const elbow = shoulder.map((v, i) => v + axis[i] * a + perp[i] * h);
  const dir = (from, to) => { const v = to.map((c, i) => c - from[i]);
    const l = Math.hypot(...v) || 1; return v.map(c => c / l); };
  return { wrist, elbow, upperDir: dir(shoulder, elbow),
    foreDir: dir(elbow, wrist), reachError: Math.abs(dist - clamped) };
}
/* اتجاه عظمة ابنها أسفلها (0,-1,0) -> أويلر XYZ بـy=0:
   R=Rx(x)Rz(z) يرسل (0,-1,0) إلى (sin z, -cos z cos x, -cos z sin x) */
const eulerForDir = d => ({ x: Math.atan2(-d[2], -d[1]),
  z: Math.asin(Math.max(-1, Math.min(1, d[0]))) });
/* مصفوفة دوران الصدر Rx*Ry*Rz وترانسبوزها لفكها عن الاتجاهات */
function chestMatrix(cxA, cyA, czA) {
  const cx = Math.cos(cxA), sx = Math.sin(cxA), cy = Math.cos(cyA),
    sy = Math.sin(cyA), cz = Math.cos(czA), sz = Math.sin(czA);
  return [
    [cy * cz, -cy * sz, sy],
    [cx * sz + sx * sy * cz, cx * cz - sx * sy * sz, -sx * cy],
    [sx * sz - cx * sy * cz, sx * cz + cx * sy * sz, cx * cy]];
}
const matVec = (M, v) => M.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const matTVec = (M, v) => [0, 1, 2].map(i =>
  M[0][i] * v[0] + M[1][i] * v[1] + M[2][i] * v[2]);
function armAngles(shoulder, target, pole, chestM) {
  const ik = solveArm(shoulder, target, pole);
  const upper = eulerForDir(matTVec(chestM, ik.upperDir));
  /* اتجاه الساعد في إطار العضد الكلي: (R_chest*R_upper)^T * foreDir
     — فك العضد وحده كان يبعد الرسغ 7سم عند لف الصدر */
  const upperM = chestMatrix(upper.x, 0, upper.z);
  const total = chestM.map((r, i) => r.map((_, j) =>
    chestM[i][0] * upperM[0][j] + chestM[i][1] * upperM[1][j]
    + chestM[i][2] * upperM[2][j]));
  const fore = eulerForDir(matTVec(total, ik.foreDir));
  return { upper, fore, wrist: ik.wrist, elbow: ik.elbow,
    reachError: ik.reachError };
}
export function driveAngles(steer = 0, gearT = 0, opts = {}) {
  const s = clamp(steer, -1, 1), g0 = clamp(gearT, 0, 1);
  const g = g0 * g0 * (3 - 2 * g0); // انتقال ناعم بلا قفزة سرعة
  const o = (opts && typeof opts === 'object') ? opts : {};
  const pitch = clamp(o.pitch ?? 0, -1, 1), roll = clamp(o.roll ?? 0, -1, 1);
  const chestX = 0.10 + pitch * 0.07 + Math.abs(s) * Math.abs(s) * 0.09; // يميل لقدام عند آخر اللفة فيصل بلا إعادة مسك
  const chestY = -s * 0.16; /* r343 لف 0.26 كان يبعد كتف اليد العابرة 28مم بره مدى IK فتفصل عن الطارة */ // كتف اليد العابرة يقدم مع اللفة فيصل للطارة عند آخرها
  const chestZ = roll * 0.06;
  // كتفان محليان بـFK دقيق: أصل الصدر (0,1.22,0) + دوران الصدر
  // في إزاحة الكتف (±0.192,0.20,0) — تقريب yaw وحده كان يبعد
  // الرسغ 44مم عن الطارة عند آخر اللفة
  const chestM = chestMatrix(chestX, chestY, chestZ);
  const shoulder = side => {
    const off = matVec(chestM, [side * 0.192, 0.20, 0]);
    return [off[0], 1.22 + off[1], off[2]];
  };
  // داخلية = L (ناحية الفتيس بعد لف π)، خارجية = R
  const rimIn = carToLocal(rimWristCar(0, s));
  const rimOut = carToLocal(rimWristCar(Math.PI, s));
  const gearTilt343 = Object.hasOwn({ '-1': 1, 1: 1, 2: 1, 3: 1, 4: 1, 5: 1 }, o.gear) ? ({ '-1': 0.30, 1: -0.26, 2: 0.18, 3: -0.18, 4: 0.10, 5: -0.10 })[o.gear] : 0; /* r353 غيار __proto__/constructor كان يسمم ذراع السائق NaN */ const gearW = carToLocal([GEAR_WRIST_CAR[0] + clamp(o.gearX ?? 0, -0.06, 0.06), GEAR_WRIST_CAR[1], GEAR_WRIST_CAR[2] + Math.sin(gearTilt343) * 0.17]); /* r343 يد الفتيس تتبع ميل العصا في الغيار الفعلي لا هدف ثابت */
  const lift = Math.sin(g * Math.PI) * 0.055; // الإيد تعلو فوق الكونسول في الطريق
  const targetIn = rimIn.map((v, i) => v + (gearW[i] - v) * g + (i === 1 ? lift : 0));
  const inArm = armAngles(shoulder(-1), targetIn, [-0.35, -1, -0.30], chestM);
  const outArm = armAngles(shoulder(1), rimOut, [0.55, -1, -0.30], chestM);
  const thr = clamp(o.throttle ?? 0, 0, 1), brk = clamp(o.brake ?? 0, 0, 1);
  const clu = clamp(o.clutch ?? 0, 0, 1);
  /* قبضة تشد مع حمل الملف/الفرملة: المضيف يمرر gripLoad من التسارع
     الجانبي المقاس، فالأصابع تلف أغلق على الأنبوب والإبهام يقابل
     أقوى بدل قبضة تمثال ثابتة في ملف جامد وطريق مستقيم سواء. */
  const gripLoad = clamp(o.gripLoad ?? 0, 0, 1);
  return {
    wheel: s * 2.4,
    hipsY: 0.94,
    thighX: -1.42, shinX: 1.34,
    /* دواسات: قدم داخلية (L بعد اللف = يمين السائق) بنزين/فرامل،
       خارجية دبرياش — الكاحل يشتغل والركبة تتبع قليلًا */
    footLX: 0.10 - thr * 0.22 - brk * 0.10,
    shinLX: 1.34 - brk * 0.06,
    footRX: 0.10 - clu * 0.30,
    shinRX: 1.34 - clu * 0.14,
    thighRX: -1.42 + clu * 0.05,
    chestX, chestY, chestZ, headY: -s * 0.22 - chestY * 0.5,
    headZ: -roll * 0.08, headX: pitch * 0.04,
    upperArmLX: inArm.upper.x, upperArmLZ: inArm.upper.z,
    forearmLX: inArm.fore.x, forearmLZ: inArm.fore.z,
    upperArmRX: outArm.upper.x, upperArmRZ: outArm.upper.z,
    forearmRX: outArm.fore.x, forearmRZ: outArm.fore.z,
    wristIn: inArm.wrist, wristOut: outArm.wrist,
    elbowIn: inArm.elbow, elbowOut: outArm.elbow,
    reachErrorIn: inArm.reachError, reachErrorOut: outArm.reachError,
    gearBlend: g, gripLoad,
    curlScale: 0.94 + gripLoad * 0.16, // 0.94 مرتاحة .. 1.10 شادة
    thumbScale: 0.9 + gripLoad * 0.25,
  };
}

/* زوايا المشي/الجري: phase طور الخطوة، run 0..1. طول الخطوة بيكبر
   مع الجري والركبة بتنثني أكتر في التأرجح، والدراعات عكس الرجلين. */
export function gaitAngles(phase = 0, run = 0, amp = 1) { const amp310 = amp === undefined ? 1 : Number.isFinite(amp) ? Math.min(1, Math.max(0, amp)) : 0; /* r352 amp=NaN كان سعة كاملة */ /* r310 سعة مشية من طول الخطوة الفعلي */
  const r = clamp(run, 0, 1), p = Number.isFinite(phase) ? phase : 0;
  const s = Math.sin(p), c = Math.cos(p);
  const thighAmp = (0.367 + 0.383 * r + 0.133 * r * r) * amp310, /* r342 سعة فخذ تطابق خطوة movement */ armAmp = lerp(0.34, 0.62, r) * amp310;
  // r269 طور الركبة كان معكوسًا: ثني كبير في الوقوف وقدم تجر في التأرجح.
  // دلوقتي الوقوف شبه مفرود (0.08..0.18) وذروة الثني في منتصف التأرجح.
  const knee = ph => (0.06 + lerp(0.62, 1.18, r) * Math.pow(Math.max(0, Math.sin(ph - 4.02)), 1.6) + 0.05 * Math.max(0, -Math.sin(ph))) * amp310; /* r324 ركبة hero ذروتها لمنتصف التأرجح ~320° وتتقاس بالسعة، لا ثني كامل عند سعة صفر */
  return {
    thighLX: -thighAmp * (Math.asin(0.95 * Math.sin(p)) / 1.2532), thighRX: thighAmp * (Math.asin(0.95 * Math.sin(p)) / 1.2532), /* r342 فخذ جيبي صرف كان انزلاق قدم +46..62% عند الملامسة؛ موجة مقربة للمثلث تخليه +10..26% (مسار عرض المضيف poseWalk في person.mjs عند شهد لسه مفتوح) */
    shinLX: knee(p), shinRX: knee(p + Math.PI),
    footLX: (-0.14 * Math.sin(p + 0.7) - knee(p) * 0.32) * amp310, /* r343 سعة صفر = وقوف فعلي */
    footRX: (0.14 * Math.sin(p + 0.7) - knee(p + Math.PI) * 0.32) * amp310,
    upperArmLX: armAmp * s, upperArmRX: -armAmp * s,
    upperArmLZ: -0.08 * amp310, upperArmRZ: 0.08 * amp310,
    forearmLX: (lerp(-0.32, -0.95, r) - 0.14 * Math.max(0, s)) * amp310,
    forearmRX: (lerp(-0.32, -0.95, r) - 0.14 * Math.max(0, -s)) * amp310,
    hipsY: 0.94 + (-lerp(0.018, 0.045, r) + lerp(0.016, 0.05, r) * Math.abs(c)) * amp310,
    hipsRotY: 0.10 * amp310 * s, hipsRotZ: 0.055 * amp310 * c,
    chestX: lerp(0.07, 0.24, r) * amp310, chestRotY: -0.085 * amp310 * s, headY: 0.03 * amp310 * s, /* r343 */
  };
}

/* طور الخطوة من المسافة: خطوة مشي ~0.72م وجري ~1.15م، فالقدم
   الملامسة ما تنزلقش عن الأرض مع السرعة. */
export function gaitPhase(distance, run = 0) {
  const stride = lerp(0.72, 1.45 /* r337 خطوة جري hero كانت 1.248 ضد movement 1.45 فطور القدم يسبق الصوت 16% */, clamp(run, 0, 1)); /* r324 خطوة جري hero توحّدت مع movement 1.248م لا انزلاق 8% */
  return (Number.isFinite(distance) ? distance : 0) / stride * Math.PI;
}

function resetBones(b) {
  for (const name in b) { b[name].rotation.x = 0; b[name].rotation.y = 0; b[name].rotation.z = 0; }
}

export function makeHero(THREE, opts = {}) {
  const hero = makePerson(THREE, { ...HERO, jerrycan: true, ...(opts && typeof opts === 'object' ? opts : {}) }); // جركن يظهر في إيده وهو شايل؛ القاعد بس يمرر seatbelt
  hero.name = 'hero';
  hero.userData.isHero = true;
  return hero;
}

const WHEEL_GRIP = [[0.74,0.94,0.54],[0.82,1.02,0.60],[0.90,1.10,0.66],[0.98,1.18,0.72]];
const GEAR_GRIP = [[0.62,0.72,0.42],[0.70,0.80,0.48],[0.78,0.88,0.54],[0.86,0.96,0.60]];
const THUMB_GRIP = [0.42, 0.46, 0.30];
const wheelGrip = WHEEL_GRIP.map(f => [...f]);
const gearGrip = GEAR_GRIP.map(f => [...f]);
const thumbScratch = [...THUMB_GRIP];
export function poseHeroDrive(hero, steer = 0, gearT = 0, opts = {}) {
  const b = hero.userData.bones, a = driveAngles(steer, gearT, opts);
  resetBones(b);
  b.hips.position.y = hero.userData.baseHipsY;
  b.thighL.rotation.x = a.thighX; b.thighR.rotation.x = a.thighRX;
  b.thighL.rotation.z = -0.06; b.thighR.rotation.z = 0.06;
  b.shinL.rotation.x = a.shinLX; b.shinR.rotation.x = a.shinRX;
  b.footL.rotation.x = a.footLX; b.footR.rotation.x = a.footRX;
  b.chest.rotation.x = a.chestX; b.chest.rotation.y = a.chestY;
  b.chest.rotation.z = a.chestZ;
  b.head.rotation.y = a.headY; b.head.rotation.z = a.headZ;
  b.head.rotation.x = a.headX;
  b.upperArmL.rotation.x = a.upperArmLX; b.upperArmL.rotation.z = a.upperArmLZ;
  b.forearmL.rotation.x = a.forearmLX; b.forearmL.rotation.z = a.forearmLZ;
  b.upperArmR.rotation.x = a.upperArmRX; b.upperArmR.rotation.z = a.upperArmRZ;
  b.forearmR.rotation.x = a.forearmRX; b.forearmR.rotation.z = a.forearmRZ;
  /* رسغ يلتف مع الطارة: كف على الأنبوب لا على حافته، وعلى
     الفتيس كف من فوق المقبض */
  b.handL.rotation.x = -0.35 + a.gearBlend * 0.25;
  b.handL.rotation.z = 0.30 * (1 - a.gearBlend);
  b.handR.rotation.x = -0.35; b.handR.rotation.z = -0.30;
  // قبضة طارة أغلق: عقلات وسطى/بعيدة تلف حوالين أنبوب ~32مم
  // والخنصر الأقصر يثني أكثر، وإبهام يقابل فوق وجه الطارة لا جنبها.
  // خدش ثابت معاد استعماله: صفر مصفوفات جديدة كل فريم.
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
    const w = WHEEL_GRIP[i][j] * a.curlScale; // قبضة تشد مع حمل الملف
    wheelGrip[i][j] = w;
    gearGrip[i][j] = w + (GEAR_GRIP[i][j] - w) * a.gearBlend;
  }
  for (let j = 0; j < 3; j++) thumbScratch[j] = THUMB_GRIP[j] * a.thumbScale;
  curlHand(b, 'R', wheelGrip, thumbScratch);
  curlHand(b, 'L', gearGrip, thumbScratch);
  return a;
}

export function poseHeroGait(hero, phase = 0, run = 0, amp = 1) {
  const b = hero.userData.bones, a = gaitAngles(phase, run, amp); /* r310 المضيف يمرر gaitAmp */
  resetBones(b);
  b.hips.position.y = a.hipsY;
  b.hips.rotation.y = a.hipsRotY; b.hips.rotation.z = a.hipsRotZ;
  b.chest.rotation.x = a.chestX; b.chest.rotation.y = a.chestRotY;
  b.head.rotation.y = a.headY;
  b.thighL.rotation.x = a.thighLX; b.thighR.rotation.x = a.thighRX;
  b.shinL.rotation.x = a.shinLX; b.shinR.rotation.x = a.shinRX;
  b.footL.rotation.x = a.footLX; b.footR.rotation.x = a.footRX;
  b.upperArmL.rotation.x = a.upperArmLX; b.upperArmL.rotation.z = a.upperArmLZ;
  b.upperArmR.rotation.x = a.upperArmRX; b.upperArmR.rotation.z = a.upperArmRZ;
  b.forearmL.rotation.x = a.forearmLX; b.forearmR.rotation.x = a.forearmRX;
  { const sw300 = Math.sin(Number.isFinite(phase) ? phase : 0); /* r352 طور Infinity كان NaN في أصابع اليدين */ const curl300 = base => [[base,base*0.8,base*0.55],[base*1.08,base*0.88,base*0.6],[base*1.15,base*0.95,base*0.65],[base*1.35,base*1.1,base*0.75]]; /* r300 أصابع مفرودة تمامًا أثناء المشي/الجري */
    curlHand(b, 'L', curl300(0.34 + 0.10 * Math.max(0, sw300)), [0.22,0.28,0.16]);
    curlHand(b, 'R', curl300(0.34 + 0.10 * Math.max(0, -sw300)), [0.22,0.28,0.16]); }
  return a;
}

export function poseHeroIdle(hero, t = 0) { return poseIdle(hero, t); }

/* عصا فتيس بس: داخلية عربية تامر فيها كراسي وتابلوه وطارة أصلًا،
   فلا نكررها. العصا عند gearKnob وبتميل مع رقم الغيار (-1..5). */
export function makeGearLever(THREE) {
  const lever = new THREE.Group(); lever.name = 'gearLever';
  lever.position.set(HERO.gearKnob.x, HERO.gearKnob.y - 0.16, HERO.gearKnob.z);
  // عصا+مقبض Mesh مدمج واحد بألوان رؤوس (شريحة أداء: كانا رسمين
  // و272 مثلثًا لكرة 12x10؛ دلوقتي رسم واحد وكرة 10x7).
  const parts = [
    { geo: new THREE.CylinderGeometry(0.012, 0.014, 0.17, 8), y: 0.085,
      color: [0x23 / 255, 0x27 / 255, 0x2c / 255] },
    { geo: new THREE.SphereGeometry(0.032, 10, 7), y: 0.17,
      color: [0x11 / 255, 0x11 / 255, 0x11 / 255] },
  ];
  const pos = [], nor = [], col = [], idx = [];
  let base = 0;
  for (const part of parts) {
    const p = part.geo.attributes.position, n = part.geo.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i) + part.y, p.getZ(i));
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      col.push(part.color[0], part.color[1], part.color[2]);
    }
    const index = part.geo.index;
    for (let i = 0; i < index.count; i++) idx.push(index.getX(i) + base);
    base += p.count;
    part.geo.dispose?.();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7 }));
  lever.add(mesh);
  return lever;
}

export function updateGearLever(lever, gear = 1) {
  if (!lever) return;
  const tilt = { '-1': 0.30, 1: -0.26, 2: 0.18, 3: -0.18, 4: 0.10, 5: -0.10 };
  lever.rotation.x = Object.hasOwn(tilt, gear) ? tilt[gear] : 0; /* r353 دوران عصا غير رقمي من مفتاح موروث */
}
