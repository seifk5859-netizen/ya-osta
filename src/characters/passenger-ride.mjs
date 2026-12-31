/* راكب التاكسي راكبًا فعلًا — شريحة شهد (شخصيات، seq249/275).
 * قبل الوحدة دي كان الراكب يختفي لحظة الركوب وطول المشوار كله:
 * لا جسم قاعد في الكنبة ولا مشي للباب. الوحدة نقية بلا THREE:
 *  - موضع القعدة في الكنبة الخلفية بإحداثيات عربية تامر المحلية
 *    (car_model.mjs: الأمام -Z، الكنبة وسادتها عند z=1.03 وسطحها
 *    y=0.685، مساند x=-0.45/0/0.45، السقف 1.45م).
 *  - نقطة الباب الخلفي عالميًا من موضع التاكسي واتجاهه، واختيار
 *    الجانب الأقرب للراكب حتى لا يعبر جسم العربية.
 *  - خطوة مشي ركوب/نزول بسرعة ثابتة بلا تجاوز الهدف.
 * اتفاق index: mesh.rotation.y = player.heading، والأمام العالمي
 * (-sin h, -cos h). نقطة محلية (lx,lz) تتحول عالميًا بـ:
 *   x = px + lx*cos h + lz*sin h
 *   z = pz - lx*sin h + lz*cos h
 * مدخلات فاسدة (NaN/نص) لا تسمّم النتيجة: ترجع قيمًا آمنة. */

const fin = (v, d = 0) => (Number.isFinite(v) ? v : d);

/* قعدة الكنبة: x=0.45 على مسند اليمين، z=0.86 على النصف الأمامي
 * من الوسادة (0.78..1.28): القعود عند مركز الوسادة z=1.03 يضع
 * الرأس عبر مستوى الزجاج الخلفي المائل (y=1.20-0.866(z-1.05))
 * لأن سقف الموديل ينتهي عند z=0.80. seatHeight=0.31 هو فرق
 * الوسادة عن أرضية الخلفية الحقيقي (0.685-0.375) فشكل الفخذ
 * والساق صادق، وy=0.16 بدل أرضية 0.375 غوص جسم كامل 0.215م:
 * الحوض عند 0.58م وتاج أطول راكب ~1.375م تحت باطن السقف
 * 1.404م عند x=0.45، ومؤخرة الرأس خلف مستوى الزجاج بهامش
 * ~9مم بفحص FK (عند z=0.90 كانت تعبره 32مم). عيوب معلنة:
 * الغوص، وفجوة أكبر عن مسند الظهر، وساق تخترق أرضية الخلفية
 * مخفية بالعتبة — كلها مفروضة بهندسة الموديل. */
export const BACK_SEAT = Object.freeze({
  x: 0.45, y: 0.16, z: 0.86, seatHeight: 0.31,
  cushionTopY: 0.685, roofY: 1.404,
});

/* نقطة الوقوف عند الباب الخلفي: خارج جسم العربية (نصف العرض
 * 0.90م) بهامش خطوة، وعلى محور الكنبة طوليًا. */
export const REAR_DOOR = Object.freeze({ x: 1.12, z: 0.95 });

export const RIDE_WALK_SPEED = 1.45; // م/ث: مشي ركوب مستعجل خفيف

/* نقطة محلية في العربية إلى عالمية. taxi={x,z,heading}. */
export function taxiLocalToWorld(taxi, lx, lz) {
  const px = fin(taxi?.x), pz = fin(taxi?.z), h = fin(taxi?.heading);
  const c = Math.cos(h), s = Math.sin(h);
  const x = fin(lx), z = fin(lz);
  return { x: px + x * c + z * s, z: pz - x * s + z * c };
}

/* جانب الباب الأقرب لنقطة الراكب: +1 يمين العربية، -1 شمالها.
 * نقطة فاسدة = +1 (جانب الرصيف غالبًا) بلا NaN. */
export function rearDoorSide(taxi, point) {
  const right = taxiLocalToWorld(taxi, REAR_DOOR.x, REAR_DOOR.z);
  const left = taxiLocalToWorld(taxi, -REAR_DOOR.x, REAR_DOOR.z);
  const px = fin(point?.x, right.x), pz = fin(point?.z, right.z);
  const dr = (px - right.x) ** 2 + (pz - right.z) ** 2;
  const dl = (px - left.x) ** 2 + (pz - left.z) ** 2;
  return dl < dr ? -1 : 1;
}

/* نقطة الباب الخلفي العالمية لجانب معين (أو الأقرب لنقطة). */
export function rearDoorPoint(taxi, sideOrPoint) {
  const side = sideOrPoint === 1 || sideOrPoint === -1
    ? sideOrPoint : rearDoorSide(taxi, sideOrPoint);
  return { ...taxiLocalToWorld(taxi, side * REAR_DOOR.x, REAR_DOOR.z), side };
}

/* خطوة مشي من pos نحو target خلال dt: موضع جديد واتجاه وجه
 * (rotation.y لشخصية أمامها +Z = atan2(dx,dz)) وdone عند الوصول.
 * لا تجاوز للهدف أبدًا، وdt فاسد/سالب = لا حركة. */
export function walkStep(pos, target, dt, speed = RIDE_WALK_SPEED) {
  const x = fin(pos?.x), z = fin(pos?.z);
  const tx = fin(target?.x, x), tz = fin(target?.z, z);
  const dx = tx - x, dz = tz - z;
  const dist = Math.hypot(dx, dz);
  const step = Math.max(0, fin(dt)) * Math.max(0, fin(speed, RIDE_WALK_SPEED));
  if (dist <= Math.max(step, 0.02)) {
    return { x: tx, z: tz, heading: dist > 1e-6 ? Math.atan2(dx, dz) : fin(pos?.heading),
      dist: 0, done: true };
  }
  const k = step / dist;
  return { x: x + dx * k, z: z + dz * k, heading: Math.atan2(dx, dz),
    dist: dist - step, done: false };
}
