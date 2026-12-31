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
  wheel: Object.freeze({ x: -0.38, y: 0.92, z: -0.48, radius: 0.19 }),
  gearKnob: Object.freeze({ x: -0.10, y: 0.72, z: -0.02 }),
  walkSpeed: 1.6, runSpeed: 4.2,
});

const clamp = (v, a, b) => Math.max(a, Math.min(b, Number.isFinite(v) ? v : 0));
const lerp = (a, b, t) => a + (b - a) * t;

/* زوايا السواقة: steer -1..1 (اتفاق index)، gearT 0=إيد على الطارة
   1=إيد على الفتيس. الطارة بتلف steer*2.2 راديان والإيدين بيتبعوها
   تقريبيًا بجيب/تمام زاوية اللف على الكتف والساعد. */
export function driveAngles(steer = 0, gearT = 0) {
  const s = clamp(steer, -1, 1), g = clamp(gearT, 0, 1);
  const wheel = s * 2.2, sw = Math.sin(wheel), cw = Math.cos(wheel);
  return {
    wheel,
    hipsY: 0.94, // قبل إزاحة المقعد في group.position
    thighX: -1.42, shinX: 1.34, footX: 0.10, // قعدة: فخذ أفقي، ساق نازلة
    chestX: 0.10, headY: -s * 0.22, // ميل خفيف لقدام وبص مع اللفة
    /* الإيد الداخلية (handL بعد لف π) على الطارة وبتنزل للفتيس بدمج g */
    upperArmLX: lerp(-0.95 - 0.28 * sw, -0.48, g),
    upperArmLZ: lerp(-0.34 + 0.20 * (1 - cw), 0.10, g),
    forearmLX: lerp(-0.38 + 0.22 * sw, -0.72, g),
    /* الإيد الخارجية ثابتة على الطارة وبتطلع/تنزل مع لفها */
    upperArmRX: -0.95 + 0.28 * sw,
    upperArmRZ: 0.34 - 0.20 * (1 - cw),
    forearmRX: -0.38 - 0.22 * sw,
  };
}

/* زوايا المشي/الجري: phase طور الخطوة، run 0..1. طول الخطوة بيكبر
   مع الجري والركبة بتنثني أكتر في التأرجح، والدراعات عكس الرجلين. */
export function gaitAngles(phase = 0, run = 0) {
  const r = clamp(run, 0, 1), p = Number.isFinite(phase) ? phase : 0;
  const s = Math.sin(p), c = Math.cos(p);
  const thighAmp = lerp(0.42, 0.78, r), armAmp = lerp(0.34, 0.62, r);
  const knee = ph => 0.08 + lerp(0.85, 1.35, r) *
    Math.pow(Math.max(0, Math.sin(ph - 2.35)), 1.6);
  return {
    thighLX: -thighAmp * s, thighRX: thighAmp * s,
    shinLX: knee(p), shinRX: knee(p + Math.PI),
    footLX: -0.14 * Math.sin(p + 0.7) - knee(p) * 0.32,
    footRX: 0.14 * Math.sin(p + 0.7) - knee(p + Math.PI) * 0.32,
    upperArmLX: armAmp * s, upperArmRX: -armAmp * s,
    upperArmLZ: -0.08, upperArmRZ: 0.08,
    forearmLX: lerp(-0.32, -0.95, r) - 0.14 * Math.max(0, s),
    forearmRX: lerp(-0.32, -0.95, r) - 0.14 * Math.max(0, -s),
    hipsY: 0.94 - lerp(0.018, 0.045, r) + lerp(0.016, 0.05, r) * Math.abs(c),
    hipsRotY: 0.10 * s, hipsRotZ: 0.055 * c,
    chestX: lerp(0.07, 0.24, r), chestRotY: -0.085 * s, headY: 0.03 * s,
  };
}

/* طور الخطوة من المسافة: خطوة مشي ~0.72م وجري ~1.15م، فالقدم
   الملامسة ما تنزلقش عن الأرض مع السرعة. */
export function gaitPhase(distance, run = 0) {
  const stride = lerp(0.72, 1.15, clamp(run, 0, 1));
  return (Number.isFinite(distance) ? distance : 0) / stride * Math.PI;
}

function resetBones(b) {
  for (const name in b) { b[name].rotation.x = 0; b[name].rotation.y = 0; b[name].rotation.z = 0; }
}

export function makeHero(THREE) {
  const hero = makePerson(THREE, { ...HERO });
  hero.name = 'hero';
  hero.userData.isHero = true;
  return hero;
}

export function poseHeroDrive(hero, steer = 0, gearT = 0) {
  const b = hero.userData.bones, a = driveAngles(steer, gearT);
  resetBones(b);
  b.hips.position.y = hero.userData.baseHipsY;
  b.thighL.rotation.x = a.thighX; b.thighR.rotation.x = a.thighX;
  b.thighL.rotation.z = -0.06; b.thighR.rotation.z = 0.06;
  b.shinL.rotation.x = a.shinX; b.shinR.rotation.x = a.shinX;
  b.footL.rotation.x = a.footX; b.footR.rotation.x = a.footX;
  b.chest.rotation.x = a.chestX; b.head.rotation.y = a.headY;
  b.upperArmL.rotation.x = a.upperArmLX; b.upperArmL.rotation.z = a.upperArmLZ;
  b.forearmL.rotation.x = a.forearmLX;
  b.upperArmR.rotation.x = a.upperArmRX; b.upperArmR.rotation.z = a.upperArmRZ;
  b.forearmR.rotation.x = a.forearmRX;
  // قبضة طارة أغلق: عقلات وسطى/بعيدة تلف حوالين أنبوب ~32مم
  // والخنصر الأقصر يثني أكثر، وإبهام يقابل فوق وجه الطارة لا جنبها
  const wheelGrip = [[0.74,0.94,0.54],[0.82,1.02,0.60],[0.90,1.10,0.66],[0.98,1.18,0.72]];
  curlHand(b, 'R', wheelGrip, [0.42,0.46,0.30]);
  curlHand(b, 'L', wheelGrip.map(f=>f.map(v=>v*(1-gearT*0.18))), [0.42,0.46,0.30]);
  return a;
}

export function poseHeroGait(hero, phase = 0, run = 0) {
  const b = hero.userData.bones, a = gaitAngles(phase, run);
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
  return a;
}

export function poseHeroIdle(hero, t = 0) { return poseIdle(hero, t); }

/* عصا فتيس بس: داخلية عربية تامر فيها كراسي وتابلوه وطارة أصلًا،
   فلا نكررها. العصا عند gearKnob وبتميل مع رقم الغيار (-1..5). */
export function makeGearLever(THREE) {
  const lever = new THREE.Group(); lever.name = 'gearLever';
  lever.position.set(HERO.gearKnob.x, HERO.gearKnob.y - 0.16, HERO.gearKnob.z);
  const dark = new THREE.MeshStandardMaterial({ color: 0x23272c, roughness: .85 });
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.17, 8), dark);
  stick.position.y = 0.085;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0x111111, roughness: .5 }));
  knob.position.y = 0.17;
  lever.add(stick, knob);
  return lever;
}

export function updateGearLever(lever, gear = 1) {
  if (!lever) return;
  const tilt = { '-1': 0.30, 1: -0.26, 2: 0.18, 3: -0.18, 4: 0.10, 5: -0.10 };
  lever.rotation.x = tilt[gear] ?? 0;
}
