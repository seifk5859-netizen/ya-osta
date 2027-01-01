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
  return Math.sign(s) * (0.7 + 0.25 * smooth); // r217: يد تتبع الطارة أكثر (54° لا 49°) فلا انزلاق ظاهر، والقبضة مقاسة FK
}
export function rimWristCar(baseAngle, steer, travel, open = 0) {
  const s = clamp(steer, -1, 1);
  const tr = Number.isFinite(travel) ? travel : handSteerAngle(s);
  const op = clamp(open, 0, 1);
  const th = baseAngle + tr, r = DRIVE_WHEEL.radius;
  const lx = r * Math.cos(th), ly = r * Math.sin(th);
  /* r199: الرسغ كان 55مم خلف الأنبوب ويبعد 90مم عند آخر اللفة
     فالأصابع تلف في الهواء بعيدًا عن الطارة (قياس FK: أطراف
     46-87مم من محور الأنبوب مستقيمًا و80-144مم عند آخر اللفة،
     ومراجعة توحة seq992 «إيده مرفوعة بعيد عن الطارة»). الآن
     34مم ويقترب عند اللفة بدل أن يبعد، فتصل اليد فعلًا. */
  const behind = 0.027 - 0.005 * Math.max(0, Math.abs(s) - 0.7) / 0.3; /* r222 رسغ أقرب: خنصر كان 50مم من مركز الأنبوب FK */
  /* r231 رفع إعادة الإمساك على عمودي الطارة نحو السائق
     [0,sin.42,cos.42]×50مم: dy+20/dz+46 عند الفتح الكامل،
     بلا مكوّن جانبي فلا باب ولا تابلوه (مراجعة 4/12). */
  return [DRIVE_WHEEL.x + lx,
    DRIVE_WHEEL.y + ly * Math.cos(0.42) + op * 0.020,
    DRIVE_WHEEL.z - ly * Math.sin(0.42) + behind + op * 0.046];
}
/* r366 مركز المقبض المرسوم فعلًا: العصا في car_model تميل
   حول قاعدة y=0.695 ومركز الكرة محليًا y=0.105، فعند أي
   غيار غير المحايد ينخفض المركز المرسوم 10.1مم (3/4) إلى
   21.6مم (1/2/5/-1) تحت gearKnobPos (y=0.80 ثابت) ويقصر
   إزاحته الطولية 5.4مم. اليد كانت تستهدف gearKnobPos فتخترق
   مقاطع الوسطى/البنصر الكرة (أدنى 17.9مم من المركز ونصف
   قطرها 31) في 2/-1 وتحوم الخنصر/الإبهام 50-51.5مم في
   1/5. نفس حساب دوران أويلر XYZ في buildGearLever. */
export const gearKnobCentre = (gear = 0) => {
  const k = gearKnobPos(gear);
  const dx = k.x - GEAR_KNOB.x, dz = k.z - GEAR_KNOB.z, L = 0.105;
  const y1 = Math.sqrt(Math.max(0, L * L - dx * dx));
  return { x: k.x,
    y: 0.695 + y1 * Math.sqrt(Math.max(0, 1 - (dz / L) ** 2)),
    z: GEAR_KNOB.z + y1 * dz / L };
};
export const gearWristCar = (gear = 0) => {
  const k = gearKnobCentre(gear);
  // r217: الرسغ خلف المقبض وفوقه (ناحية السواق +z) لا شماله:
  // قياس FK قبل الإصلاح أطراف الأصابع 113-169مم من المقبض عند
  // gearT=1 (يد تحوم مفتوحة عند الورك)، لأن اتجاه الأصابع كان
  // يمتد +x بعيدًا عنه. الآن الأصابع لقدام/لتحت وتلف حوله.
  return [k.x - 0.006, k.y + 0.052, k.z + 0.068]; /* r222 كف فوق المقبض فعلًا: سبابة/إبهام كانا 53/61مم من مركزه (نصف قطره31) */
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

/* r199 قبضة على الأنبوب فعلًا: إطار كف محسوب من نقطة المسك على
 * الإطار بدل زوايا رسغ ثابتة كانت تلف الأصابع في الهواء. اتجاه
 * الأصابع قطري للداخل/الأمام من الرسغ نحو الأنبوب، وجانب
 * الإبهام لأعلى على طول المماس، فتلف العقلات حول الأنبوب
 * والإبهام يقابل على وجهه. يُحوَّل الإطار لإحداثيات الشخصية
 * (مرآة x/z) ثم يُفك عن دوران الساعد الكلي لأويلر رسغ. المعاملات
 * مضبوطة بقياس FK لمسافة قاعدة/وسط/طرف كل إصبع من محور
 * الأنبوب عبر steer -1..1 (اختبار r199 يثبت السقف). */
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm3 = v => { const l = Math.hypot(...v) || 1;
  return v.map(x => x / l); };
const mulM = (A, B) => A.map(r => B[0].map((_, j) =>
  r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
function frameFromFZ(F, Zraw) {
  const Y = F.map(v => -v);
  let Z = Zraw;
  const d = Z[0] * Y[0] + Z[1] * Y[1] + Z[2] * Y[2];
  Z = norm3(Z.map((v, i) => v - Y[i] * d));
  const X = cross3(Y, Z);
  return [[X[0], Y[0], Z[0]], [X[1], Y[1], Z[1]], [X[2], Y[2], Z[2]]];
}
function gripFrame(side, travel) {
  const sx = side < 0 ? -1 : 1;
  const th = (side < 0 ? 0 : Math.PI)
    + (Number.isFinite(travel) ? travel : 0);
  const u = [Math.cos(th), Math.sin(th) * Math.cos(0.42),
    -Math.sin(th) * Math.sin(0.42)]; // شعاعي للخارج على الإطار
  const tg = [-Math.sin(th), Math.cos(th) * Math.cos(0.42),
    -Math.cos(th) * Math.sin(0.42)]; // مماس الإطار
  const n = [0, Math.sin(0.42), Math.cos(0.42)]; // نحو السائق
  const F = norm3(u.map((v, i) => -0.30 * v - 0.30 * n[i]
    - 0.55 * sx * tg[i])); // اتجاه الأصابع: للداخل/الأمام/لأعلى قطريًا (FK r199)
  return frameFromFZ(F, tg.map(v => -sx * v)); // جانب الإبهام لأعلى
}
function gearFrame() {
  return frameFromFZ(norm3([0.06, -0.40, -0.91]), [-0.60, -0.35, -0.72]);
}
function frameToEuler(Rc, chestM, arm) {
  const M = [[-1, 0, 0], [0, 1, 0], [0, 0, -1]];
  const Rl = mulM(M, Rc); // محاور الكف من إحداثيات العربية للشخصية
  const Rfore = mulM(chestM, mulM(chestMatrix(arm.upper.x, 0, arm.upper.z),
    chestMatrix(arm.fore.x, 0, arm.fore.z)));
  const Rt = Rfore[0].map((_, j) => Rfore.map(r => r[j]));
  const R = mulM(Rt, Rl);
  return { x: Math.atan2(-R[1][2], R[2][2]),
    y: Math.asin(clamp(R[0][2], -1, 1)),
    z: Math.atan2(-R[0][1], R[0][0]) };
}
const gripHandEuler = (side, travel, chestM, arm) =>
  frameToEuler(gripFrame(side, travel), chestM, arm);
const gearHandEuler = (chestM, arm) => frameToEuler(gearFrame(), chestM, arm);

/* r232 مزج إطار كف اليد الداخلية بين الطارة والفتيس في فضاء
   العربية بكواتيرنيون slerp، لا مزج أويلر رسغ محلي: الإطاران
   المحليان شبه متقابلين (~171° عند لف شمال قوي) فكان فرع أقصر
   قوس ينقلب ويقفز اتجاه الرسغ 82-96° في خطوة gearT واحدة
   (قياس، مراجعة 9/12)، بينما إطارا الكف في فضاء العربية
   بينهما ~70° فقط فيمر الانتقال سلسًا. */
function quatFromMatrix(R) {
  const tr = R[0][0] + R[1][1] + R[2][2];
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2;
    return [(R[2][1] - R[1][2]) / s, (R[0][2] - R[2][0]) / s,
      (R[1][0] - R[0][1]) / s, s / 4]; }
  const i = R[0][0] > R[1][1] ? (R[0][0] > R[2][2] ? 0 : 2)
    : (R[1][1] > R[2][2] ? 1 : 2);
  const j = (i + 1) % 3, k = (i + 2) % 3;
  const s = Math.sqrt(1 + R[i][i] - R[j][j] - R[k][k]) * 2;
  const q = [0, 0, 0, (R[k][j] - R[j][k]) / s];
  q[i] = s / 4; q[j] = (R[j][i] + R[i][j]) / s; q[k] = (R[k][i] + R[i][k]) / s;
  return q;
}
function blendFrames(Ra, Rb, k) {
  const t = clamp(k, 0, 1);
  if (t <= 0) return Ra;
  if (t >= 1) return Rb;
  let a = quatFromMatrix(Ra); const b = quatFromMatrix(Rb);
  let dot = a.reduce((n, v, i) => n + v * b[i], 0);
  if (dot < 0) { a = a.map(v => -v); dot = -dot; }
  let q;
  if (dot > 0.9995) {
    q = a.map((v, i) => v + (b[i] - v) * t);
    const l = Math.hypot(...q) || 1; q = q.map(v => v / l);
  } else {
    const th = Math.acos(clamp(dot, -1, 1)), sn = Math.sin(th);
    const wa = Math.sin((1 - t) * th) / sn, wb = Math.sin(t * th) / sn;
    q = a.map((v, i) => v * wa + b[i] * wb);
  }
  const [x, y, z, w] = q;
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
    [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
    [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)]];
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
  const chestX = 0.10 + pitch * 0.07 + s * s * 0.17 + rev * 0.06; // r199 ميل أعمق عند آخر اللفة فتصل اليد للإطار لا تحوم فوقه
  const chestY = s * 0.34 * (1 - rev) - rev * 0.42, chestZ = roll * 0.06;
  const chestM = chestMatrix(chestX, chestY, chestZ);
  const shoulder = side => {
    const off = matVec(chestM, [side * 0.192, 0.20, 0]);
    return [off[0], 1.22 + off[1], off[2]];
  };
  /* r231 قبضة مرساة: سفر كل يد وفتحها من حالة poseDriver
     (stepGrip)؛ بلا opts يرجع السلوك القديم حرفيًا. */
  const travelL = Number.isFinite(o.travelL) ? clamp(o.travelL, -0.95, 0.95)
    : handSteerAngle(s);
  const travelR = Number.isFinite(o.travelR) ? clamp(o.travelR, -0.95, 0.95)
    : handSteerAngle(s);
  const gearGate = 1 - (() => { const u = clamp(g0 / 0.08, 0, 1);
    return u * u * (3 - 2 * u); })(); // يد الفتيس لا تعيد إمساك الطارة
  const openL = clamp(o.openL ?? 0, 0, 1) * gearGate;
  const openR = clamp(o.openR ?? 0, 0, 1);
  const rimIn = carToLocal(rimWristCar(0, s, travelL, openL));
  const rimOut = carToLocal(rimWristCar(Math.PI, s, travelR, openR));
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
    handWheel: (travelL + travelR) / 2, reverse01: rev,
    travelL, travelR, openL, openR, gearGate, // r236 بوابة إبهام الطارة
    thighX: -1.42, shinX: 1.34,
    footLX: 0.10 - thr * 0.22 - brk * 0.10, shinLX: 1.34 - brk * 0.06,
    footRX: 0.10 - clu * 0.30, shinRX: 1.34 - clu * 0.14,
    thighRX: -1.42 + clu * 0.05,
    chestX: chestX + breath + vib * 0.6, chestY,
    chestZ: chestZ - s * 0.045 + vib + (openL - openR) * 0.035, // r231 نبضة صدر ناحية اليد المرساة // كتف ينزل ناحية الملف + اهتزاز طريق
    headY: s * 0.34 * (1 - rev) + glance * (1 - rev) - rev * 0.78,
    headZ: -roll * 0.08 - vib * 0.8,
    headX: pitch * 0.04 - breath * 0.7,
    upperArmLX: inArm.upper.x, upperArmLZ: inArm.upper.z,
    forearmLX: inArm.fore.x, forearmLZ: inArm.fore.z,
    upperArmRX: outArm.upper.x, upperArmRZ: outArm.upper.z,
    forearmRX: outArm.fore.x, forearmRZ: outArm.fore.z,
    handL: frameToEuler(blendFrames(gripFrame(-1, travelL), gearFrame(), g),
      chestM, inArm), // r232 مزج إطار في فضاء العربية
    handGear: gearHandEuler(chestM,
      armAngles(shoulder(-1), gearW, [-0.35, -1, -0.30], chestM)),
    handR: gripHandEuler(1, travelR, chestM, outArm),
    wristIn: inArm.wrist, wristOut: outArm.wrist,
    elbowIn: inArm.elbow, elbowOut: outArm.elbow,
    reachErrorIn: inArm.reachError, reachErrorOut: outArm.reachError,
    gearBlend: g, gripLoad, breath, glance: glance * (1 - rev), vib,
    curlScale: 0.88 + gripLoad * 0.14, // r199 لف حول أنبوب لا قبضة هواء
    thumbScale: 0.82 + gripLoad * 0.20,
  };
}

/* قبضة أنبوب 37.8مم فعليًا (42×مقياس حامل 0.9، r232 تصحيح تعليق): عقلات وسطى/بعيدة تلف حوالينه والخنصر أثنى،
 * إبهام يقابل على وجه الطارة. قبضة مقبض: كف من فوق وأصابع تنزل
 * حوالين كرة 62مم. */
/* r235 قبضة مقاسة FK عبر steer -1..1 (12 مراجعة): اللف وحده
   ما كانش يصلح — طرف الوسطى 6مم من محور الأنبوب (غايص جواه،
   نصف سمكه 18.9) والخنصر 41مم بيحوم، ومسح اللف أثبت الخنصر
   ما ينزلش تحت 35مم بأي لف لأن قاعدته بعيدة أصلًا (كف مسطحة
   على إطار منحني). الحل تقويس كف لكل إصبع (fan عند MCP،
   موجود في curlHand) + إعادة توزيع لف: سبابة أعمق، وسطى/بنصر
   أخف، خنصر متوسط. النتيجة أطراف 19-32مم عبر المدى كله
   (كانت 4-45) ومستقيمًا 20-27 (كانت 6-42). الـfan يتلاشى مع
   فتح إعادة الإمساك ويموت عند الفتيس فلا يشد اليد وهي سايبة.
   بلا إغلاق: الشكل الحي لسه محتاج close-up وحكم سيف. */
/* r362 إعادة توزيع لف الطارة (12 مراجعة): قياس مقاطع لا أطراف
   فقط أظهر مسكة بأطراف الأصابع — العقلة القريبة تحوم مستقيمًا
   25.5/29.6/34.1/39.9مم من محور الأنبوب (سبابة..خنصر) بينما
   الأطراف ملفوفة. MCP أعمق +0.20 وPIP أخف -0.15 لكل إصبع
   (MCP أقصاه 1.21راد=69° عند حد التشريح، PIP أدناه 50°):
   القريبة مستقيمًا 22.9/26.0/30.4/36.4، وأقصى قريبة عبر
   steer -1..1 من 42.0 إلى 39.0، والأطراف مستقيمًا
   21.6/28.3/26.6/23.3 (أدنى طرف عبر المدى 17.0 بنصر عند
   أقصى لف، كان 18.6 — ثمن معلن). مرفوض مقاسًا: fan أقوى
   x1.3/x1.6 (أطراف حتى 36/41.5) وأخف x0.7، وMCP +0.35
   (أطراف حتى 15.6 داخل الأنبوب). بلا إغلاق: مركز عظمة لا
   سطح جلد، والشكل الحي محتاج close-up وحكم سيف. */
/* r363 خنصر الطارة (12 مراجعة): بعد r362 بقي الخنصر أبعد
   عقلة قريبة (36.4مم مستقيمًا، 42.0 أقصى مدى بمسح كثيف
   steer كل 0.25 — حارس r362 على شبكة أخشن قال 39.0).
   MCP عند حد التشريح 1.20 فالرافعة هي تقويس الكف: fan
   الخنصر 0.48->0.56 وحده قرب القريبة إلى 35.4 مستقيمًا
   و40.6 أقصى مدى كثيف، مع تعويض PIP 1.09->1.29 وDIP
   0.78->0.93 حتى لا يغوص الطرف: طرف مستقيم 23.3->21.0
   وأدنى طرف مدى كثيف 18.4->17.4 (فوق حارس 15، وتحت
   نصف سمك الأنبوب 18.9 عند أقصى لف — ثمن معلن كr362).
   مرفوض مقاسًا: fan 0.64/0.72 (أدنى طرف 15.1/12.7)،
   fan أخف 0.40 (قريبة 37.6)، PIP/DIP وحدهما (القريبة
   ثابتة 36.4)، MCP أخف (أسوأ). باقي الأصابع ثابتة.
   مركز عظمة لا سطح جلد، بلا إغلاق قبل close-up وحكم سيف. */
/* r364 طرف خنصر الطارة (12 مراجعة، رد نقد توحة seq1910):
   تعويض r363 ترك أدنى طرف خنصر 17.4مم تحت نصف سمك الأنبوب
   18.9 عند أقصى لف. مسح PIP/DIP أثبت الاتجاه عكس الحدس:
   تخفيف PIP يغوص بالطرف أكثر (1.09/0.78 -> 16.7)، وزيادته
   وحدها ترفعه، وإطار الكف gripFrame أي تعديل فيه يكسر
   باقي الأصابع/الإبهام مقاسًا. PIP الخنصر 1.29->1.59راد
   (91°، داخل حد تشريح ~100°) وDIP 0.93->1.03: أدنى طرف
   مدى كثيف steer كل 0.25 من 17.4 إلى 19.2مم (فوق 18.9)،
   وطرف مستقيم 20.6->21.8، والعقلة القريبة ثابتة 35.4
   مستقيمًا و40.6 أقصى مدى لأن PIP/DIP لا يحركانها، وباقي
   الأصابع ثابتة بتًّا. مرفوض: 1.49/1.03 (18.5 لسه تحت
   18.9)، 1.69/1.08 (19.8 لكن PIP 97° عند حد التشريح)،
   PIP كل الأصابع +0.20 (بنصر يغوص 17.0->16.2). حارسا
   خنصر منفصلان بالاسم في الاختبار: سقف مستقيم 36 وسقف
   مدى 41 وأرضية طرف مدى 19.0، وإرجاع PIP يفشل الأرضية.
   مركز عظمة لا سطح جلد: بنصر 17.0 وسبابة 18.0 لسه تحت
   18.9 عند أقصى لف، والقريبة 35.4 حومان معلن، والمسكة
   البصرية لسه بلا close-up لعب حي، بلا إغلاق قبل حكم سيف. */
/* r365 طرفا سبابة/بنصر الطارة (12 مراجعة، رد نقد توحة
   seq1925): كانا آخر طرفين تحت نصف سمك الأنبوب 18.9
   (سبابة 18.0 وبنصر 17.0 أدنى مدى كثيف). المسح أثبت
   الاتجاه عكس حدس الخنصر: زيادة PIP تغوص بهما أكثر
   (سبابة PIP1.42 -> 17.5، بنصر PIP1.27 -> 15.7) وDIP
   لا يحرك موضع عظمة الطرف أصلًا. سبابة MCP 1.21->1.31
   وPIP 1.22->1.17: أدنى طرف 18.0->19.8، قريبة مستقيمًا
   23.3->22.5 وأقصى مدى 39.0->37.9. بنصر MCP 0.99->0.92
   وPIP 0.87->0.67: أدنى طرف 17.0->19.6، بثمن معلن
   قريبة 30.4->31.6 مستقيمًا و35.5->36.3 أقصى مدى (حومان
   قريبة لم يُصلح). مرفوض مقاسًا: بنصر MCP0.89 وحده
   (طرف 19.0 وقريبة 32.2)، بنصر PIP0.47 وحده (19.5
   لكن لف أقل بكثير)، سبابة MCP1.36 (20.4 هامش زائد).
   وسطى/خنصر/إبهام ثابتة. الجدول يغذي gearGrip بالمزج
   فمنتصف عبور الفتيس يتغير تبعًا وخلوص المقبض غير
   مقاس هنا. مركز عظمة لا سطح جلد ولا تلامس ولا إغلاق،
   والمسكة البصرية بلا close-up لعب حي، بلا إغلاق قبل
   حكم سيف. */
const WHEEL_GRIP = [[1.31, 1.17, 0.84], [0.97, 0.87, 0.64],
  [0.92, 0.67, 0.64], [1.20, 1.59, 1.03]];
const WHEEL_FAN = [0.02, -0.48, -0.03, 0.56];
const wheelFan = [...WHEEL_FAN], gearFan = [...WHEEL_FAN];
/* r367 لف تفاضلي لمقبض الفتيس (12 مراجعة، رد نقد توحة
   seq1947): GEAR_GRIP شبه الموحد على كرة r31 كان يغوص
   بالبنصر (29.1مم غيار -1، اختراق جلد ~10مم بنصف سمك
   8.5) ويحوّم السبابة 43.4-45.4، والوسطى 33.7-37.0
   والخنصر 35.6-43.3. إزاحة رسغ واحدة خطأها متعاكس
   الإشارة (مقاس: تقريب الرسغ قطريًا يغوص بالبنصر إلى
   22.8) فالحل صف لكل إصبع: سبابة +0.12 ووسطى -0.07
   وبنصر -0.15 وخنصر -0.05 على المفاصل الثلاثة. مقاطع
   مستقرة عبر الغيارات من المركز الفعلي: سبابة
   39.0-41.3، وسطى 37.9-41.4، بنصر 37.4-43.3، خنصر
   37.1-44.8، إبهام ثابت 40.9-43.2؛ الكل >=37.1 قرب
   تلامس جلد ~39.5 (31+8.5) بلا ادعاء تلامس. مرفوض
   مقاسًا: بنصر -0.10 وحده (34.6-40.4)، سبابة +0.20
   (36.4-38.9 غوص)، وسطى -0.10 (39.7-43.3 حومان)،
   رسغ قطري ±. ثمن معلن: تدرج اللف الطبيعي انكسر
   (سبابة أشد من وسطى/بنصر)، خنصر يحوم 44.8 في غيار،
   مركز عظمة لا سطح جلد والعقلة البعيدة بعد 3L غير
   مقاسة، وقبضة الطارة ثابتة لأن المزج من WHEEL_GRIP.
   بلا إغلاق قبل لعب سيف الحي. */
/* r368 العقلة البعيدة بعد 3L قِيست أول مرة (12 مراجعة، رد
   توحة seq1959): طرف كل إصبع كان 31.3-37.4مم من المركز
   الفعلي، أي مركز عظمة الطرف عند سطح الكرة r31 واختراق
   جلد ~6مم بنصف سمك بعيدة ~6.5، رغم مقاطع r367 كلها
   >=37.1. فتح PIP/DIP لكل إصبع (سبابة -0.18/-0.34، وسطى
   وبنصر -0.10/-0.25، خنصر -0.18/-0.34): بعيدة مستقرة
   سبابة 36.4-41.2 ووسطى 37.8-41.4 وبنصر 38.3-42.1
   وخنصر 35.6-41.0، الكل >=35.6. مرفوض مقاسًا: DIP وحده
   -0.45 (خنصر 33.5 فقط)، DIP +0.15 (وسطى 29.4 غوص)،
   فتح MCP/PIP/DIP موحد (وسطى تحوم 43.6-47.6). ثمن معلن:
   وسطى/مقاطع تحوم أكثر (سبابة حتى 43.3 وخنصر 46.5 في
   غيار 1) فحارسا الحومان اتوسعا بصراحة، وإبهام بعيدة
   42.9-45.3 وطرفه 59-63 ثابت، ومركز عظمة لا جلد ولا
   مسكة بصرية ولا إغلاق قبل لعب سيف الحي. */
const GEAR_GRIP = [[1.10, 1.06, 0.50], [0.91, 0.93, 0.40],
  [0.87, 0.89, 0.35], [1.03, 0.97, 0.40]];
const THUMB_GRIP = [0.38, 0.40, 0.26]; /* r222 إبهام يقابل فعلًا لا يحوم */
const wheelGrip = WHEEL_GRIP.map(f => [...f]);
const gearGrip = GEAR_GRIP.map(f => [...f]);
const GEAR_THUMB = [0.30, 0.65, 0.40]; /* r222 إبهام فتيس بلف مختلف عن الطارة */
const thumbScratch = [...THUMB_GRIP];
const gearThumbScratch = [...GEAR_THUMB];


/* r231 إعادة إمساك متعاقبة (shuffle) بدل انزلاق قبضة مقفولة:
   قبلها اليد تتحرك 54° والطارة 137.5° فتنزلق 248مم قوس تحت
   أصابع مقفولة (قياس FK/حساب، مراجعة 1/12). الآن كل يد مرساة
   على الإطار 1:1 (سفرها يزيد بمقدار دوران الطارة نفسه، انزلاق
   صفر وهي مقفولة)، وعند |سفر|>=0.62rad يد واحدة فقط تفتح
   أصابعها وترفع رسغها 50مم وترجع 0.70rad ناحية 9-3 خلال
   ~0.26ث بينما الأخرى مرساة تشد، ثم تتبادلان. حدث زمني مرة
   واحدة: ثبات عند آخر لفة لا يترك أصابع مفتوحة مجمدة.
   حالة صريحة قابلة للاختبار؛ poseDriver يحتفظ بها في userData. */
export function makeGripState(steer = 0) {
  const tr = clamp(clamp(steer, -1, 1) * 2.4, -0.55, 0.55); // r232 إجلاس عند آخر لفة لا يطلق shuffle فورًا
  return { theta: clamp(steer, -1, 1) * 2.4, travelL: tr, travelR: tr,
    phaseL: -1, phaseR: -1, fromL: tr, fromR: tr, openL: 0, openR: 0 };
}
const sstep01 = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
export function stepGrip(st, steer, dt, gearT = 0) {
  const theta = clamp(steer, -1, 1) * 2.4;
  const dTheta = theta - st.theta;
  st.theta = theta;
  const step = clamp(dt, 0, 0.1);
  if (Math.abs(dTheta) > 0.5) { // قفزة مضيف/إجلاس: إعادة رسو بلا انزلاق وهمي
    const tr = clamp(theta, -0.55, 0.55);
    st.travelL = tr; st.travelR = tr; st.phaseL = -1; st.phaseR = -1;
    st.openL = 0; st.openR = 0; return st;
  }
  const gear = clamp(gearT, 0, 1);
  if (gear >= 0.98) // يد الفتيس ترجع للطارة على سفر مريح لا قديم
    st.travelL = handSteerAngle(clamp(steer, -1, 1)) * 0.65;
  // إطلاق إعادة إمساك: يد واحدة، يد السحب أولًا، ولا إطلاق أثناء فتيس
  if (gear > 0.08 && st.phaseL >= 0) { // r232 يد الفتيس تغادر: إلغاء مرحلتها
    st.phaseL = -1; st.openL = 0; }
  if (st.phaseL < 0 && st.phaseR < 0 && gear <= 0.08) {
    // r232 الإطلاق على السفر المتوقع بعد حركة الإطار وللخارج فقط:
    // اهتزاز حول العتبة كان يفتح اليدين بالتتابع على سفر قديم
    const need = tr => { const proj = tr + dTheta;
      return Math.abs(proj) >= 0.78
        || (Math.abs(proj) >= 0.62 && Math.abs(proj) > Math.abs(tr)); };
    const needL = need(st.travelL), needR = need(st.travelR);
    if (needL || needR) {
      const pull = theta >= 0 ? "R" : "L"; // اليد النازلة تسحب أولًا
      const first = (pull === "R" && needR) || !needL ? "R" : "L";
      st[`phase${first}`] = 0;
      st[`from${first}`] = st[`travel${first}`];
    }
  } else if (st.phaseL < 0 && st.phaseR < 0 && gear > 0.08
      && Math.abs(st.travelR) >= 0.90) { // سقف صلب: يد وحيدة تعيد رغم الفتيس
    st.phaseR = 0; st.fromR = st.travelR;
  }
  for (const side of ["L", "R"]) {
    const ph = st[`phase${side}`];
    if (ph >= 0) {
      const adv = Math.min(0.22, Math.max(step / 0.26, Math.abs(dTheta) / 0.20)); // r232 سقف إطار: عكس سريع لا ينقل اليد 0.70rad دفعة واحدة
      const p = Math.min(1, ph + adv);
      st[`phase${side}`] = p >= 1 ? -1 : p;
      const from = st[`from${side}`];
      st[`travel${side}`] = from - Math.sign(from || 1) * 0.70
        * sstep01((p - 0.15) / 0.70);
      st[`open${side}`] = sstep01(p / 0.25) * (1 - sstep01((p - 0.75) / 0.25));
      if (p >= 1) st[`open${side}`] = 0;
    } else {
      st[`travel${side}`] = clamp(st[`travel${side}`] + dTheta, -0.92, 0.92);
      st[`open${side}`] = 0;
    }
  }
  return st;
}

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
  if (!ud._gripState) ud._gripState = makeGripState(steer);
  stepGrip(ud._gripState, steer,
    clamp(tNow - (ud._gripAt ?? tNow), 0, 0.1), gearT);
  ud._gripAt = tNow;
  const gs = ud._gripState;
  const a = drivePoseAngles(steer, gearT,
    { height: hero.userData.height, ...opts, reverse01: ud._revBlend,
      travelL: gs.travelL, travelR: gs.travelR,
      openL: gs.openL, openR: gs.openR,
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
  /* r199: رسغ بإطار قبضة محسوب من نقطة المسك (gripHandEuler)
   * فالأصابع تلف حول الأنبوب فعلًا؛ اليد الداخلية تمزج لقبضة
   * الفتيس (كف من فوق المقبض) بأقصر قوس زاوي بلا قفزة لف. */
  b.handL.rotation.x = a.handL.x; // r232 المزج داخل drivePoseAngles
  b.handL.rotation.y = a.handL.y;
  b.handL.rotation.z = a.handL.z;
  b.handR.rotation.x = a.handR.x;
  b.handR.rotation.y = a.handR.y;
  b.handR.rotation.z = a.handR.z;
  /* r231 فتح تفاضلي: MCP مفصلة تبقى معلقة وPIP/DIP تفك عن
     الأنبوب، سبابة->خنصر أهدأ، واليد المرساة تشد +4% (3/12) */
  const OPEN_RETAIN = [0.30, 0.45, 0.48];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
    const w = WHEEL_GRIP[i][j] * a.curlScale
      * (1 - OPEN_RETAIN[j] * a.openR * (1 - 0.05 * i))
      * (1 + 0.04 * a.openL);
    wheelGrip[i][j] = w;
    // r217: الأصابع تفتح في منتصف العبور وتقفل على المقبض/الطارة
    const open = 1 - 0.38 * Math.sin(a.gearBlend * Math.PI);
    const wl = WHEEL_GRIP[i][j] * a.curlScale
      * (1 - OPEN_RETAIN[j] * a.openL * (1 - 0.05 * i))
      * (1 + 0.04 * a.openR);
    gearGrip[i][j] = (wl + (GEAR_GRIP[i][j] * a.curlScale - wl) * a.gearBlend) * open;
  }
  const THUMB_OPEN = [0.42, 0.38, 0.45]; // إبهام يفك القفل أولًا
  for (let j = 0; j < 3; j++) {
    thumbScratch[j] = THUMB_GRIP[j] * a.thumbScale * (1 - THUMB_OPEN[j] * a.openR);
    gearThumbScratch[j] = (THUMB_GRIP[j] * (1 - THUMB_OPEN[j] * a.openL)
      + (GEAR_THUMB[j] - THUMB_GRIP[j] * (1 - THUMB_OPEN[j] * a.openL))
      * a.gearBlend) * a.thumbScale; }
  for (let i = 0; i < 4; i++) {
    wheelFan[i] = WHEEL_FAN[i] * (1 - 0.6 * a.openR);
    gearFan[i] = WHEEL_FAN[i] * (1 - a.gearBlend) * (1 - 0.6 * a.openL);
  }
  curlHand(b, "R", wheelGrip, thumbScratch, wheelFan);
  curlHand(b, "L", gearGrip, gearThumbScratch, gearFan);
  /* r236 مقابلة إبهام الطارة (12 مراجعة): طرف الإبهام كان
     rad+28/dep+11مم مستقيمًا وrad حتى +42 عند آخر لفة — برّه
     محيط الطارة لا ضاغط على وجهها، ومسح THUMB_GRIP أثبت إن
     القيم وحدها ما تنزلش rad تحت ~25 لأن المشط مربوط بثلاثة
     محاور في curlHand. إزاحات بعد curlHand هنا فقط (سابقة
     bagGrip) مقاسة FK: الطرف rad 0..19/dep 12..22 عبر
     steer -1..1 بالإيدين (d 17..24، نصف سمك الأنبوب 18.9).
     x بنفس الإشارة وy/z بعكسها بين اليدين (مرآة). الإزاحة
     تتلاشى بدري مع فتح إعادة الإمساك (keep يموت عند
     open=0.35 قبل بدء السفر) فالإبهام يفك القفل أولًا ولا
     ينجرّ على الوجه، وتموت لليد الشمال بـgearGate لا
     gearBlend البطيء فلا تقاتل قبضة الفتيس. بلا إغلاق:
     الشكل الحي واختراق السطح لسه محتاجين close-up. */
  const keepR = 1 - sstep01(a.openR / 0.35);
  const keepL = (1 - sstep01(a.openL / 0.35)) * a.gearGate;
  if (b.thumb1R) { b.thumb1R.rotation.x += 0.34 * keepR;
    b.thumb1R.rotation.y -= 0.29 * keepR;
    b.thumb1R.rotation.z -= 0.22 * keepR; }
  if (b.thumb2R) { b.thumb2R.rotation.x -= 0.24 * keepR;
    b.thumb2R.rotation.z += 0.05 * keepR; }
  if (b.thumb1L) { b.thumb1L.rotation.x += 0.34 * keepL;
    b.thumb1L.rotation.y += 0.29 * keepL;
    b.thumb1L.rotation.z += 0.22 * keepL; }
  if (b.thumb2L) { b.thumb2L.rotation.x -= 0.24 * keepL;
    b.thumb2L.rotation.z -= 0.05 * keepL; }
  /* r369 مقابلة إبهام الفتيس (12 مراجعة، رد توحة seq1971):
     إزاحات r236 تموت بـgearGate فإبهام المقبض بلا مقابلة:
     بعيدة 42.9-45.3 وطرفه 59.2-63.0مم من المركز الفعلي،
     فجوة جلد 2-5مم وطرف عائم 28-32مم برّه سطح r31.
     مسح GEAR_THUMB أثبت زيادة اللف تبعده أكثر (0.45/0.65
     طرف 62.0-65.6) فالحل إزاحة مشط بعد curlHand بمقياس
     gearBlend: x+0.05 وz-0.15. مقاس FK مستقر كل الغيارات:
     قريبة 45.0-48.3 ووسطى 39.5-42.0 وبعيدة 40.7-43.2
     (قرب تلامس جلد ~40.5 بنصف سمك 9.5) وطرف 54.2-56.7.
     مرفوض مقاسًا: x+0.15 وحده (بعيدة 35.1-37.0 غوص)،
     z-0.20 (بعيدة 41.1-44.1 وطرف 54.0-56.1 أأمن لكن
     حومان أكثر)، تركيبة وسطى x (وسطى 36.8-38.8).
     ثمن معلن: الطرف لسه 54-57مم عائمًا برّه السطح،
     وإزاحة الطرف الافتراضية تقريبية، ومركز عظمة لا جلد
     ولا مسكة بصرية ولا إغلاق قبل لعب سيف الحي. */
  if (b.thumb1L) { b.thumb1L.rotation.x += 0.05 * a.gearBlend;
    b.thumb1L.rotation.z -= 0.15 * a.gearBlend; }
  return a;
}
