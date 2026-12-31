/* وضعية سواقة البطل — نسخة مصححة الاتجاه (r181)
 *
 * العيب اللي سيف شافه: «لف يمين الشخصية تلف شمال». السبب حسابي:
 * steer>0 = لف شمال (driving.mjs + ArrowLeft في المضيف)، واللف
 * الشمال يدوّر الطارة عكس عقارب الساعة في عين السواق، لكن
 * الوضعية القديمة (ui/touha/hero.mjs) كانت تحسب زاوية الرسغ
 * th = base - steer*2.4 والمضيف يدوّر الطارة rotation.z=-steer*2.4،
 * فالطارة والإيدين والراس كلهم يلفوا يمين والعربية تلف شمال.
 * هنا الإشارة واحدة في كل حتة: th = base + steer*2.4، والصدر
 * والراس يلفوا ناحية الملف، وعقد الطارة في المضيف يبقى
 * rotation.z = STEERING_WHEEL_SIGN * steer * 2.4 (= +steer*2.4).
 *
 * الإيد الداخلية تنزل على مقبض الفتيس في بوابته الحقيقية
 * (GEAR_GATE في car_model: عصا على كونسول x=0 لا برّاه)،
 * والأصابع تلف حوالين أنبوب الطارة/المقبض لا كف مسطحة في الهوا.
 * نفس توقيع poseHeroDrive عشان التوصيل سطر import واحد.
 * حساب نقي قابل للاختبار في Node بلا THREE (عدا curlHand).
 */
import { curlHand } from "./person.mjs";
import { GEAR_KNOB, gearKnobPos } from "../vehicles/car_model.mjs";

export const DRIVE_SEAT = Object.freeze({ x: -0.38, y: -0.36, z: 0.02 });
export const DRIVE_WHEEL = Object.freeze(
  { x: -0.38, y: 0.92, z: -0.48, radius: 0.171 }); // 0.19 × مقياس حامل 0.9
export { GEAR_KNOB, gearKnobPos };

const clamp = (v, a, b) =>
  Math.max(a, Math.min(b, Number.isFinite(v) ? v : 0));

/* نقطة رسغ على إطار الطارة بإحداثيات العربية. baseAngle صفر =
 * 3 o'clock (ناحية الكونسول)، π = 9 o'clock (ناحية الباب).
 * steer موجب (شمال) يزوّد الزاوية: نقطة 3 تطلع لفوق = عكس
 * عقارب الساعة في عين السواق. الرسغ خلف الأنبوب ناحية السواق. */
/* r194 hand-over-hand shuffle: hands ride the rim, then re-grip
 * instead of crossing to swapped top/bottom at full lock (138
 * degrees held 9-3 read as broken arms, and a hand parked at
 * 12 o'clock hides behind the dash). Hand travel caps at ~49
 * degrees so both grips stay readable on the rim sides; the
 * rim marker still shows full lock. Direction never flips. */
export function handSteerAngle(steer) {
  const s = clamp(steer, -1, 1), a = Math.abs(s);
  if (a <= 0.5) return s * 1.4;
  const u = (a - 0.5) / 0.5, smooth = u * u * (3 - 2 * u);
  return Math.sign(s) * (0.7 + 0.15 * smooth);
}
export function rimWristCar(baseAngle, steer) {
  const s = clamp(steer, -1, 1);
  const th = baseAngle + handSteerAngle(s), r = DRIVE_WHEEL.radius;
  const lx = r * Math.cos(th), ly = r * Math.sin(th);
  const behind = 0.055 + 0.035 * Math.max(0, Math.abs(s) - 0.7) / 0.3;
  return [DRIVE_WHEEL.x + lx,
    DRIVE_WHEEL.y + ly * Math.cos(0.42),
    DRIVE_WHEEL.z - ly * Math.sin(0.42) + behind];
}
export const gearWristCar = (gear = 0) => {
  const k = gearKnobPos(gear);
  return [k.x - 0.050, k.y + 0.060, k.z + 0.015]; // قياس FK: الأصابع تمتد +x ‏12سم من الرسغ، فالرسغ شمال المقبض والكف فوقه
};

const ARM_L1 = 0.29, ARM_L2 = 0.26; // عضد/ساعد person.mjs
function solveArm(shoulder, target, pole) {
  const d = target.map((v, i) => v - shoulder[i]);
  const dist = Math.hypot(...d);
  const clamped = Math.max(0.16, Math.min(ARM_L1 + ARM_L2 - 0.012, dist));
  const axis = dist > 1e-9 ? d.map(v => v / dist) : [0, -1, 0];
  const wrist = shoulder.map((v, i) => v + axis[i] * clamped);
  const a = (ARM_L1 ** 2 - ARM_L2 ** 2 + clamped ** 2) / (2 * clamped);
  const h = Math.sqrt(Math.max(0, ARM_L1 ** 2 - a * a));
  const pd = pole.reduce((n, v, i) => n + v * axis[i], 0);
  let perp = pole.map((v, i) => v - axis[i] * pd);
  const pl = Math.hypot(...perp) || 1; perp = perp.map(v => v / pl);
  const elbow = shoulder.map((v, i) => v + axis[i] * a + perp[i] * h);
  const dir = (from, to) => { const v = to.map((c, i) => c - from[i]);
    const l = Math.hypot(...v) || 1; return v.map(c => c / l); };
  return { wrist, elbow, upperDir: dir(shoulder, elbow),
    foreDir: dir(elbow, wrist), reachError: Math.abs(dist - clamped) };
}
const eulerForDir = d => ({ x: Math.atan2(-d[2], -d[1]),
  z: Math.asin(clamp(d[0], -1, 1)) });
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
  const upperM = chestMatrix(upper.x, 0, upper.z);
  const total = chestM.map((r, i) => r.map((_, j) =>
    chestM[i][0] * upperM[0][j] + chestM[i][1] * upperM[1][j]
    + chestM[i][2] * upperM[2][j]));
  const fore = eulerForDir(matTVec(total, ik.foreDir));
  return { upper, fore, wrist: ik.wrist, elbow: ik.elbow,
    reachError: ik.reachError };
}

export function drivePoseAngles(steer = 0, gearT = 0, opts = {}) {
  const s = clamp(steer, -1, 1), g0 = clamp(gearT, 0, 1);
  const g = g0 * g0 * (3 - 2 * g0);
  const o = (opts && typeof opts === "object") ? opts : {};
  const pitch = clamp(o.pitch ?? 0, -1, 1), roll = clamp(o.roll ?? 0, -1, 1);
  const height = Number.isFinite(o.height) && o.height > 0 ? o.height : 1.76;
  const SY = height / 1.72;
  const carToLocal = ([x, y, z]) => [
    -(x - DRIVE_SEAT.x) / SY, (y - DRIVE_SEAT.y) / SY,
    -(z - DRIVE_SEAT.z) / SY];
  /* r194 reverse look-back: the host already passes reverse, the
   * pose ignored it, so the driver reversed staring forward.
   * Chest twists and head turns over the right shoulder, glance
   * dies; reverse01 lets poseDriver smooth the twist. */
  const rev = clamp(o.reverse01 ?? (o.reverse ? 1 : 0), 0, 1);
  // صدر وراس ناحية الملف (شمال موجب)، وميل لقدام عند آخر اللفة
  const chestX = 0.10 + pitch * 0.07 + s * s * 0.10 + rev * 0.06;
  const chestY = s * 0.30 * (1 - rev) - rev * 0.42, chestZ = roll * 0.06;
  const chestM = chestMatrix(chestX, chestY, chestZ);
  const shoulder = side => {
    const off = matVec(chestM, [side * 0.192, 0.20, 0]);
    return [off[0], 1.22 + off[1], off[2]];
  };
  const rimIn = carToLocal(rimWristCar(0, s));
  const rimOut = carToLocal(rimWristCar(Math.PI, s));
  const gearW = carToLocal(gearWristCar(o.gear ?? 0));
  const lift = Math.sin(g * Math.PI) * 0.055;
  const targetIn = rimIn.map((v, i) =>
    v + (gearW[i] - v) * g + (i === 1 ? lift : 0));
  const inArm = armAngles(shoulder(-1), targetIn, [-0.35, -1, -0.30], chestM);
  const outArm = armAngles(shoulder(1), rimOut, [0.55, -1, -0.30], chestM);
  const thr = clamp(o.throttle ?? 0, 0, 1), brk = clamp(o.brake ?? 0, 0, 1);
  const clu = clamp(o.clutch ?? 0, 0, 1);
  /* r187 alive layer (Seif: sterile character): breathing, a slow
   * glance that dies out as lock grows, road/engine vibration that
   * scales with speed+throttle, and a slow grip squeeze. Every term
   * is sin(t*..) so t=0 (and any host that never passes t to the pure
   * function) reproduces the old pose exactly; poseDriver supplies a
   * real clock so it lives in game with no host change. Amplitudes
   * stay under ~1.5deg: hands stay glued to the rim (IK targets
   * unchanged), only chest/head/grip breathe around them. */
  const t = Number.isFinite(o.t) ? o.t : 0;
  const speed01 = clamp(o.speed01 ?? 0, 0, 1);
  const breath = Math.sin(t * 1.7) * 0.009;
  const glance = Math.sin(t * 0.37) * 0.055 * (1 - Math.abs(s));
  const vibAmp = 0.0015 + speed01 * 0.006 + thr * 0.003;
  const vib = Math.sin(t * 47) * vibAmp;
  const gripLoad = clamp((o.gripLoad ?? 0) + Math.sin(t * 0.9) * 0.06
    + Math.abs(s) * 0.10, 0, 1);
  return {
    wheel: s * 2.4, // rotation.z الطارة في المضيف بنفس الإشارة
    handWheel: handSteerAngle(s), reverse01: rev,
    thighX: -1.42, shinX: 1.34,
    footLX: 0.10 - thr * 0.22 - brk * 0.10, shinLX: 1.34 - brk * 0.06,
    footRX: 0.10 - clu * 0.30, shinRX: 1.34 - clu * 0.14,
    thighRX: -1.42 + clu * 0.05,
    chestX: chestX + breath + vib * 0.6, chestY,
    chestZ: chestZ - s * 0.045 + vib, // كتف ينزل ناحية الملف + اهتزاز طريق
    headY: s * 0.34 * (1 - rev) + glance * (1 - rev) - rev * 0.78,
    headZ: -roll * 0.08 - vib * 0.8,
    headX: pitch * 0.04 - breath * 0.7,
    upperArmLX: inArm.upper.x, upperArmLZ: inArm.upper.z,
    forearmLX: inArm.fore.x, forearmLZ: inArm.fore.z,
    upperArmRX: outArm.upper.x, upperArmRZ: outArm.upper.z,
    forearmRX: outArm.fore.x, forearmRZ: outArm.fore.z,
    wristIn: inArm.wrist, wristOut: outArm.wrist,
    elbowIn: inArm.elbow, elbowOut: outArm.elbow,
    reachErrorIn: inArm.reachError, reachErrorOut: outArm.reachError,
    gearBlend: g, gripLoad, breath, glance: glance * (1 - rev), vib,
    curlScale: 0.96 + gripLoad * 0.14,
    thumbScale: 0.95 + gripLoad * 0.25,
  };
}

/* قبضة أنبوب 34مم: عقلات وسطى/بعيدة تلف حوالينه والخنصر أثنى،
 * إبهام يقابل على وجه الطارة. قبضة مقبض: كف من فوق وأصابع تنزل
 * حوالين كرة 62مم. */
const WHEEL_GRIP = [[0.72, 1.02, 0.62], [0.80, 1.10, 0.68],
  [0.88, 1.16, 0.72], [0.98, 1.24, 0.78]];
const GEAR_GRIP = [[0.78, 0.95, 0.60], [0.86, 1.02, 0.66],
  [0.94, 1.08, 0.70], [1.02, 1.14, 0.74]];
const THUMB_GRIP = [0.50, 0.52, 0.34];
const wheelGrip = WHEEL_GRIP.map(f => [...f]);
const gearGrip = GEAR_GRIP.map(f => [...f]);
const thumbScratch = [...THUMB_GRIP];

export function poseDriver(hero, steer = 0, gearT = 0, opts = {}) {
  const b = hero.userData.bones;
  const tNow = Number.isFinite(opts?.t) ? opts.t
    : (typeof performance !== "undefined" ? performance.now() / 1000 : 0);
  // r194 smooth the reverse twist over ~0.3 s; first call snaps so
  // a hero seated already in reverse does not swing on spawn.
  const revTarget = clamp(opts?.reverse01 ?? (opts?.reverse ? 1 : 0), 0, 1);
  const ud = hero.userData;
  if (!Number.isFinite(ud._revBlend)) ud._revBlend = revTarget;
  else {
    const dt = clamp(tNow - (ud._revAt ?? tNow), 0, 0.1);
    ud._revBlend += clamp(revTarget - ud._revBlend, -dt * 3.5, dt * 3.5);
  }
  ud._revAt = tNow;
  const a = drivePoseAngles(steer, gearT,
    { height: hero.userData.height, ...opts, reverse01: ud._revBlend,
      // r187: live clock unless the host/tests pin t explicitly.
      t: tNow });
  for (const name in b) {
    b[name].rotation.x = 0; b[name].rotation.y = 0; b[name].rotation.z = 0;
  }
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
  /* رسغ يلف مع الطارة: كف على الأنبوب لا على حافته؛ وعلى الفتيس
   * كف من فوق المقبض. دوران الرسغ يتبع زاوية الطارة جزئيًا. */
  b.handL.rotation.x = -0.35 + a.gearBlend * 0.22;
  b.handL.rotation.z = (0.30 - a.handWheel * 0.23) * (1 - a.gearBlend);
  b.handL.rotation.y = -1.15 * a.gearBlend; // كف فوق المقبض لا ممتدة جانبيًا
  b.handR.rotation.x = -0.35;
  b.handR.rotation.z = -0.30 - a.handWheel * 0.23;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
    const w = WHEEL_GRIP[i][j] * a.curlScale;
    wheelGrip[i][j] = w;
    gearGrip[i][j] = w + (GEAR_GRIP[i][j] * a.curlScale - w) * a.gearBlend;
  }
  for (let j = 0; j < 3; j++) thumbScratch[j] = THUMB_GRIP[j] * a.thumbScale;
  curlHand(b, "R", wheelGrip, thumbScratch);
  curlHand(b, "L", gearGrip, thumbScratch);
  return a;
}
