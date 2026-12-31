/* راكب التاكسي راكبًا فعلًا — شريحة شهد (شخصيات، seq249/275) +
 * إصلاح تدقيق 2026-12-31 (شريحة C): باب خلفي بمحور، boarding
 * صريحة، عداد بعد القعود، نزول ماشيًا، وقعود بلا غوص.
 * الوحدة نقية بلا THREE:
 *  - موضع القعدة في الكنبة الخلفية بإحداثيات عربية تامر المحلية
 *    (car_model.mjs: الأمام -Z).
 *  - نقطة الباب الخلفي عالميًا من موضع التاكسي واتجاهه، واختيار
 *    الجانب الأقرب للراكب حتى لا يعبر جسم العربية.
 *  - خطوة مشي ركوب/نزول بسرعة ثابتة بلا تجاوز الهدف.
 * اتفاق index: mesh.rotation.y = player.heading، والأمام العالمي
 * (-sin h, -cos h). نقطة محلية (lx,lz) تتحول عالميًا بـ:
 *   x = px + lx*cos h + lz*sin h
 *   z = pz - lx*sin h + lz*cos h
 * مدخلات فاسدة (NaN/نص) لا تسمّم النتيجة: ترجع قيمًا آمنة. */

const fin = (v, d = 0) => (Number.isFinite(v) ? v : d);

/* قعدة الكنبة بعد إصلاح الغوص: الكنبة نفسها نزلت 0.13م في
 * car_model (كتلة الكنبة 988..1062) فسطح وسادتها 0.555م بدل
 * 0.685م، وأصل جسم الراكب على أرضية الخلفية الحقيقية 0.375م
 * لا تحتها: seatHeight=0.18 هو فرق الوسادة عن الأرضية، فحوض
 * poseSit عند 0.375+0.18+0.11=0.665م ومؤخرته (الحوض-0.11)
 * على سطح الوسادة بالضبط بلا غوص، وقدماه على الأرضية لا
 * تخترقانها. الثمن المعلن: سقف 1.45م ووسادة 0.555م يتركان
 * 0.85م فوق الوسادة، فأطول راكب (1.74م، تاج فوق الحوض
 * ~0.80م) يميل لقدام ميلانًا محسوبًا بطوله (seatLeanForHeight)
 * زي راكب بيوطّي في تاكسي واطي، بدل ما كان غائصًا 0.215م في
 * الوسادة وساقه تخترق الأرضية. z=0.86 على النصف الأمامي من
 * الوسادة (0.78..1.28) حتى لا يعبر الرأس مستوى الزجاج الخلفي
 * المائل، والميلان لقدام يبعده عنه أكثر. */
export const BACK_SEAT = Object.freeze({
  x: 0.45, y: 0.375, z: 1.00, seatHeight: 0.18, // سند فخذ 220مم لا قعدة على شفة الوسادة (11:42 FK)
  cushionTopY: 0.555, floorY: 0.375, roofY: 1.404,
});

/* ميلان الجذع لقدام (راديان) اللازم عشان تاج راكب بطول height
 * يفضل تحت باطن السقف بهامش 20مم وهو قاعد على الوسادة بلا
 * غوص. التاج فوق الحوض ~0.786م عند طول مرجعي 1.72م ويتناسب
 * مع الطول. طول فاسد = أطول راكب معروف (1.74) احتياطًا. */
export function seatLeanForHeight(height) {
  const h = Number.isFinite(height) && height > 0.8 && height < 2.2
    ? height : 1.74;
  const hipsY = BACK_SEAT.y + BACK_SEAT.seatHeight + 0.135; // نفس إزاحة poseSit (08:57)
  const crownAboveHips = 0.786 * (h / 1.72);
  const cos = (BACK_SEAT.roofY - 0.02 - hipsY) / crownAboveHips;
  return Math.max(0, Math.min(0.65, Math.acos(Math.min(1, Math.max(0.55, cos))) + 0.09)); // هامش تاج مع تعويض الرقبة (11:42 FK) // FK فعلي: تعويض الرقبة يلغي جزءًا فالتاج كان يخترق السقف 14مم (09:27)
}

/* نقطة الوقوف عند الباب الخلفي: خارج جسم العربية (نصف العرض
 * 0.90م) بهامش خطوة، وعلى محور فتحة الباب نفسه (الباب z من
 * 0.18 لـ1.00 في car_model، فالوقوف عند 0.72 قدام الفتحة لا
 * عند حافتها الخلفية). */
export const REAR_DOOR = Object.freeze({ x: 1.12, z: 0.72 });

/* قعدة على نفس جانب الباب: راكب الشمال لا يعبر الكنبة (08:42) */
export const backSeatForSide = side => Object.freeze({
  ...BACK_SEAT, x: (side === -1 ? -1 : 1) * BACK_SEAT.x });

/* جهة كتف حزام الأمان (person.mjs seatbelt) من موضع القعدة في
 * العربية: القاعد ملفوف rotation.y=π فمحور x المحلي معكوس عن
 * محور العربية، والحزام ينزل من الكتف الخارجي ناحية القائم
 * لقفل الحوض الداخلي. قعدة الكنبة يمين (+0.45) = حزام -1،
 * وقعدة السواق شمال (-0.38) = +1 (نفس حزام r163). موضع
 * صفري/فاسد = 0 بلا حزام، لا جهة مخمّنة. */
export function seatbeltSideForSeatX(seatX) {
  if (!Number.isFinite(seatX) || seatX === 0) return 0;
  return seatX > 0 ? -1 : 1;
}

/* نقطة انتظار خارج قوس تأرجح ضلفة الباب (نصف قطر 0.82م من
   المفصلة) حتى يكتمل الفتح، ثم خطوة أخيرة لنقطة الباب (08:42) */
export const doorWaitPoint = side => Object.freeze({
  x: (side === -1 ? -1 : 1) * 1.70, z: 1.45 });

/* مفصلة الضلفة الخلفية وقوسها (12:57): الحافة الأمامية
   (0.88, 0.18) وطول الضلفة 0.82م. نقطة الباب (1.12,0.72)
   على 0.59م من المفصلة = داخل القوس، فهي نقطة عبور فقط:
   لا وقوف عندها أثناء الفتح ولا قفل والجسم عندها. نقطة
   التجمع 1.65م جانبًا على 1.13م من المفصلة = خارج القوس
   بهامش جسم كامل (0.82+0.23=1.05). */
export const DOOR_HINGE = Object.freeze({ x: 0.88, z: 0.18, radius: 0.82 });
export const BOARD_STAGING = Object.freeze({ x: 1.65, z: BACK_SEAT.z });

/* ملف فرملة مشي الباب (12:57): سرعة مرغوبة تصل لصفر عند
   الهدف بدل أرضية 0.35 من سرعة الإبحار ثم وقوف لحظي من
   0.51م/ث منتصف خطوة. أرضية 0.12م/ث أخيرة حتى لا يعلق
   الجسم على بُعد سنتيمترات، وactual في المضيف لا تتجاوزها. */
export function walkSpeedForDist(speed, dist) {
  const sp = Math.max(0, fin(speed, RIDE_WALK_SPEED));
  const d = Math.max(0, fin(dist));
  return Math.min(sp, Math.max(0.12, Math.sqrt(2 * 1.8 * Math.max(d - 0.01, 0))));
}

export const RIDE_WALK_SPEED = 1.45; // م/ث: مشي ركوب مستعجل خفيف

/* توقيتات مراحل الباب/الدخول/الخروج (ثوانٍ): الباب يفتح قبل
 * ما الجسم يتحرك، ويقفل بعد ما يقعد/يخرج، فلا عبور من باب
 * مقفول ولا قفل على جسم في الفتحة. */
export const DOOR_TIMING = Object.freeze({
  open: 0.45, enter: 0.85, close: 0.45, exit: 0.85,
});

export const clamp01 = v => Math.min(1, Math.max(0, fin(v)));

/* توقيت ربط/فك حزام الأمان (ثوانٍ): الربط أبطأ من الفك زي
 * سحب الحزام وشدّه مقابل طقة الفك وارتداده. */
export const SEATBELT_TIMING = Object.freeze({ buckle: 0.55, unbuckle: 0.40 });

/* بداية ظهور قطعة القفل في person.mjs (نافذة buckle
 * [0.82, 1]): طقة الربط عند عبورها لا عند بدء سحب الحزام،
 * فالصوت يطابق القفل المرئي (~0.45ث من 0.55ث) لا يسبقه.
 * عبور واحد فقط: فك/عكس/ثبات/قيم فاسدة = لا طقة، وقفزة
 * فريم طويلة من قبل العتبة لما بعدها = طقة واحدة لا صفر. */
export const SEATBELT_BUCKLE_AT = 0.82;
export function seatbeltBuckleClickDue(previous, next, target) {
  if (!Number.isFinite(previous) || !Number.isFinite(next)
      || !Number.isFinite(target)) return false;
  const prev = clamp01(previous), cur = clamp01(next);
  return clamp01(target) > prev && prev < SEATBELT_BUCKLE_AT
    && cur >= SEATBELT_BUCKLE_AT;
}

/* خطوة تقدم الحزام نحو هدفه (1 ربط، 0 فك) خلال dt بلا تجاوز:
 * المعدل من SEATBELT_TIMING حسب الاتجاه، فالعكس في منتصف
 * الانتقال يكمل من موضعه بمدة تناسب المسافة الباقية.
 * dt فاسد/سالب/صفر (إيقاف) = لا حركة، وهدف فاسد = ثبات. */
export function seatbeltProgressStep(current, target, dt) {
  const cur = clamp01(fin(current));
  const tgt = Number.isFinite(target) ? clamp01(target) : cur;
  const step = Math.max(0, fin(dt))
    / (tgt > cur ? SEATBELT_TIMING.buckle : SEATBELT_TIMING.unbuckle);
  if (tgt > cur) return Math.min(tgt, cur + step);
  if (tgt < cur) return Math.max(tgt, cur - step);
  return cur;
}

/* تنعيم بداية/نهاية حركة (باب/دخول/خروج): لا قفزة سرعة. */
export const smooth01 = v => { const t = clamp01(v); return t * t * (3 - 2 * t); };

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
  /* وجه بسقف دوران 2.2راد/ث: تغيير المقطع كان يقلب الجسم
     لحظيًا والقدمان مزروعتان (12:42). بلا heading سابق = مباشر. */
  const desired = dist > 1e-6 ? Math.atan2(dx, dz) : fin(pos?.heading);
  /* dt صفر/فاسد (إيقاف): لا حركة ولا قفزة وجه لاتجاه الهدف
     ولا وصول وهمي واللعبة موقوفة (12:57) */
  if (!(fin(dt) > 0)) return { x, z, heading: fin(pos?.heading, desired),
    dist, done: dist <= 1e-6 };
  let heading = desired;
  if (Number.isFinite(pos?.heading)) {
    let dy = desired - pos.heading;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const cap = 2.2 * Math.min(0.1, fin(dt));
    heading = pos.heading + Math.max(-cap, Math.min(cap, dy));
  }
  /* وصول فقط حين تكفي الخطوة فعلًا: عتبة 2سم كانت تقطعها
     في فريم واحد فتقفز السرعة الفعلية لـ1.2-2.4م/ث حسب dt
     والسعة والميل معها (12:57) */
  if (dist <= step) {
    return { x: tx, z: tz, heading, dist: 0, done: true };
  }
  const k = step / dist;
  return { x: x + dx * k, z: z + dz * k, heading,
    dist: dist - step, done: false };
}

/* انتظار الراكب (12:42): بعيد/بلا خط نظر/البطل ماشيًا = مسح
   رأس على الشارع بلا تلويح، متوسط = نوبات تلويح، قريب بخط
   نظر = تلويح مستمر برفع متدرج مع الاقتراب. elapsed من بدء
   الانتظار لا ساعة مطلقة. */
export function waitingPoseAt(o = {}) {
  const elapsed = Math.max(0, fin(o?.elapsed));
  const dist = Number.isFinite(o?.dist) ? Math.max(0, o.dist) : 999;
  const seed = fin(o?.seed);
  /* مسح سكادي بثباتات (يسار/وسط/يمين) لا بندول جيبي (13:12) */
  const scanSeg = Math.floor((elapsed + seed * 2.3) / 2.2);
  const scanTargets = [-0.55, -0.15, 0.30, 0.58, 0.05];
  const scanIdx = ((scanSeg % 5) + 5) % 5;
  const scanF = ((elapsed + seed * 2.3) % 2.2) / 2.2;
  const scanE = smooth01(Math.min(1, scanF / 0.18));
  const scanYaw = scanTargets[(scanIdx + 4) % 5]
    + (scanTargets[scanIdx] - scanTargets[(scanIdx + 4) % 5]) * scanE;
  let waveAmount = 0;
  if (o?.clear !== false && o?.onFoot !== true && dist <= 48) {
    const cycle = 5.5 + (Math.abs(Math.sin(seed * 12.9)) * 3); // دورة نوبة لكل راكب 5.5-8.5ث
    const ph = (elapsed + seed * 1.7) % cycle;
    const burstLen = 2.4 + Math.min(1.2, elapsed / 25); // تصعيد مع طول الانتظار
    const burst = ph < burstLen ? Math.min(1, ph / 0.4, (burstLen - ph) / 0.4) : 0;
    /* قريب: واجب النوبة يكبر بدل أرضية نصف رفعة مجمّدة عند
       18-24م كانت تمثالًا نصف مشاور (13:12) */
    const nearDuty = clamp01((24 - dist) / 6);
    const nearBurst = ph < burstLen + nearDuty * (cycle - burstLen)
      ? Math.min(1, ph / 0.4) : 0;
    waveAmount = dist <= 18 ? Math.max(burst, nearBurst) : burst;
    if (dist > 45) waveAmount *= clamp01((48 - dist) / 3); // هستيريسيس حد 45/48 فلا قفزة ذراع
  }
  /* تنعيم زمني اختياري من المضيف: prevAmount+dt يمنع قفزة
     1→0 عند فقد خط النظر/المشي (13:12) */
  if (Number.isFinite(o?.prevAmount) && Number.isFinite(o?.dt) && o.dt > 0) {
    const rate = waveAmount > o.prevAmount ? o.dt / 0.35 : o.dt / 0.5;
    waveAmount = o.prevAmount + Math.max(-rate, Math.min(rate, waveAmount - o.prevAmount));
  }
  return { waveAmount, scanYaw, waveT: elapsed,
    faceActor: waveAmount > 0.05 || (o?.clear !== false && dist < 60) };
}

/* ضمّ قدمين أثناء الانزلاق القاعد (13:12): الجذر يتحرك أفقيًا
   وposeSit يزرع النعلين فكانا يجرّان على الأرضية/العتبة،
   والزحف الجانبي على الكنبة 0.90م في 0.45ث أسوأها. tuck>0
   كلما تحرك الجذر وهو قاعد، ويصفر عند زرع القدمين. */
export const footTuckFor = (stage, k) => {
  const x = clamp01(k);
  if (stage === 'enter') return smooth01((x - 0.30) / 0.25) * (1 - smooth01((x - 0.85) / 0.15));
  if (stage === 'exit') return (1 - smooth01((x - 0.30) / 0.30)) * smooth01(x / 0.12 + 0.25);
  if (stage === 'bench') return Math.sin(Math.PI * x) ** 0.7; // زحف كنبة: ضمّ كامل منتصف الزحف
  return 0;
};

/* لف جسم بسقف معدل ومنطقة ميتة، بديل lookAt اللحظي (12:42) */
export function turnTowardYaw(cur, target, dt, maxRate = 1.4) {
  const c = fin(cur), tg = fin(target, c);
  let dy = tg - c; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  if (Math.abs(dy) < 0.03) return c;
  const cap = Math.max(0, fin(maxRate, 1.4)) * Math.max(0, Math.min(0.1, fin(dt)));
  return c + Math.max(-cap, Math.min(cap, dy));
}

/* مقدار قعود الدخول/الخروج (12:57 قلب ترتيب 12:42): الصعود
   واقفًا أولًا كان يرفع التاج لـ2.06م داخل سيدان سقفها
   1.404م (FK: اختراق 0.65م للطويل). الناس تقعد منحنية عند
   العتبة ثم تنزلق على الكنبة: القعود يسبق العبور الأفقي
   (المضيف يؤجل x/z بـhk)، والخروج ينزلق للباب ثم يقف. */
export const sitAmountFor = (stage, k) => stage === 'enter'
  ? smooth01((clamp01(k) - 0.05) / 0.50)
  : 1 - smooth01((clamp01(k) - 0.30) / 0.55);
export const rideRootYK = (stage, k) => stage === 'enter'
  ? smooth01(clamp01(k) / 0.45)
  : smooth01((clamp01(k) - 0.45) / 0.55);
