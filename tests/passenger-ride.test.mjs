/* اختبارات راكب الكنبة ومشي الركوب/النزول (شهد). */
import assert from 'node:assert';
import { BACK_SEAT, BOARD_STAGING, DOOR_HINGE, DOOR_TIMING, REAR_DOOR, RIDE_WALK_SPEED,
  seatLeanForHeight, smooth01, taxiLocalToWorld,
  rearDoorSide, rearDoorPoint, walkStep, backSeatForSide, doorWaitPoint,
  waitingPoseAt, turnTowardYaw, sitAmountFor, rideRootYK, walkSpeedForDist,
  seatbeltSideForSeatX, seatbeltProgressStep, seatbeltBuckleClickDue, footTuckFor }
  from '../src/characters/passenger-ride.mjs';

const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;

/* القعدة على الكنبة بلا غوص (تدقيق C): أصل الجسم على أرضية
 * الخلفية، المؤخرة على سطح الوسادة المنزّلة، القدم على
 * الأرضية، والتاج تحت السقف بميلان محسوب بطول الراكب. */
assert.ok(BACK_SEAT.z >= 0.95 && BACK_SEAT.z <= 1.05, 'قعدة بسند فخذ داخل الوسادة لا على شفتها (11:42)');
assert.ok(Math.abs(BACK_SEAT.x) < 0.68, 'القعدة داخل عرض الكنبة');
assert.equal(BACK_SEAT.y, BACK_SEAT.floorY, 'أصل الجسم على الأرضية لا تحتها');
assert.ok(Math.abs(BACK_SEAT.floorY + BACK_SEAT.seatHeight - BACK_SEAT.cushionTopY) < 1e-9,
  'seatHeight هو فرق الوسادة عن الأرضية بالضبط');
const hipsY = BACK_SEAT.y + BACK_SEAT.seatHeight + 0.11;
assert.ok(Math.abs((hipsY - 0.11) - BACK_SEAT.cushionTopY) < 1e-9,
  'المؤخرة على سطح الوسادة: لا غوص');
for (const h of [1.52, 1.66, 1.74]) {
  const lean = seatLeanForHeight(h);
  const crownY = hipsY + 0.786 * (h / 1.72) * Math.cos(lean);
  assert.ok(crownY < BACK_SEAT.roofY - 0.015, `تاج طول ${h} تحت السقف بميلان ${lean.toFixed(2)}`);
  assert.ok(lean >= 0 && lean < 0.65, 'ميلان معقول لا انحناء كامل');
}
assert.ok(seatLeanForHeight(1.74) > seatLeanForHeight(1.52), 'الأطول يميل أكثر');
assert.equal(seatLeanForHeight(NaN), seatLeanForHeight(1.74), 'طول فاسد = أطول راكب احتياطًا');

/* توقيتات الباب: فتح قبل الدخول وقفل بعده، وتنعيم بلا قفزة */
assert.ok(DOOR_TIMING.open > 0 && DOOR_TIMING.enter > DOOR_TIMING.open
  && DOOR_TIMING.close > 0 && DOOR_TIMING.exit > 0, 'مراحل باب/دخول/خروج موجبة');
assert.equal(smooth01(0), 0); assert.equal(smooth01(1), 1);
assert.ok(smooth01(0.5) > 0.49 && smooth01(0.5) < 0.51, 'تنعيم متماثل');
assert.equal(smooth01(NaN), 0, 'مدخل فاسد لا يفتح بابًا');

/* تحويل محلي→عالمي: أمام العربية المحلي -Z هو (-sin h,-cos h) */
for (const h of [0, Math.PI / 2, Math.PI, -2.3]) {
  const f = taxiLocalToWorld({ x: 10, z: 20, heading: h }, 0, -1);
  assert.ok(near(f.x, 10 - Math.sin(h)) && near(f.z, 20 - Math.cos(h)),
    `أمام العربية عند heading=${h}`);
  const r = taxiLocalToWorld({ x: 10, z: 20, heading: h }, 1, 0);
  assert.ok(near(r.x, 10 + Math.cos(h)) && near(r.z, 20 - Math.sin(h)),
    `يمين العربية عند heading=${h}`);
}
assert.deepEqual(taxiLocalToWorld(null, NaN, 'x'), { x: 0, z: 0 },
  'مدخل فاسد لا يسمّم التحويل');

/* جانب الباب: الأقرب للراكب، لا عبور لجسم العربية */
const taxi = { x: 0, z: 0, heading: 0 }; // أمامها -Z، يمينها +X
assert.equal(rearDoorSide(taxi, { x: 5, z: 1 }), 1, 'راكب يمين = باب يمين');
assert.equal(rearDoorSide(taxi, { x: -5, z: 1 }), -1, 'راكب شمال = باب شمال');
assert.equal(rearDoorSide(taxi, null), 1, 'نقطة فاسدة = يمين آمن');
const doorR = rearDoorPoint(taxi, { x: 5, z: 1 });
assert.ok(near(doorR.x, REAR_DOOR.x) && near(doorR.z, REAR_DOOR.z) && doorR.side === 1,
  'نقطة الباب اليمين خارج الجسم عند محور الكنبة');
assert.ok(REAR_DOOR.x > 0.90, 'الباب خارج نصف عرض العربية 0.90م');
const doorL = rearDoorPoint({ x: 0, z: 0, heading: Math.PI }, -1);
assert.ok(near(doorL.x, REAR_DOOR.x) && near(doorL.z, -REAR_DOOR.z),
  'لف العربية 180 يقلب الباب الشمال لجهة +X');

/* خطوة المشي: سرعة ثابتة، وصول بلا تجاوز، اتجاه وجه صحيح */
let p = { x: 0, z: 0, heading: 0 };
let steps = 0;
while (!p.done && steps < 1000) { p = walkStep(p, { x: 3, z: 4 }, 0.1); steps++; }
assert.ok(p.done && near(p.x, 3) && near(p.z, 4), 'وصل الهدف بالضبط بلا تجاوز');
assert.ok(near(p.heading, Math.atan2(3, 4)), 'اتجاه الوجه نحو الهدف');
const expectSteps = Math.ceil(5 / (RIDE_WALK_SPEED * 0.1));
assert.ok(Math.abs(steps - expectSteps) <= 1, 'زمن المشي على السرعة المعلنة');
assert.equal(walkStep({ x: 0, z: 0 }, { x: 9, z: 0 }, NaN).x, 0, 'dt فاسد = لا حركة');
assert.equal(walkStep({ x: 0, z: 0 }, { x: 9, z: 0 }, -5).x, 0, 'dt سالب = لا حركة للخلف');
assert.ok(walkStep({ x: 1, z: 1 }, null, 1).done, 'هدف فاسد = وصول فوري آمن');
const mid = walkStep({ x: 0, z: 0 }, { x: 10, z: 0 }, 1);
assert.ok(near(mid.x, RIDE_WALK_SPEED) && !mid.done, 'خطوة ثانية واحدة = السرعة بالمتر');


assert.equal(backSeatForSide(-1).x, -BACK_SEAT.x, 'قعدة شمال لباب شمال');
assert.equal(backSeatForSide(1).x, BACK_SEAT.x, 'قعدة يمين لباب يمين');
assert.ok(Math.hypot(doorWaitPoint(1).x - DOOR_HINGE.x,
    doorWaitPoint(1).z - DOOR_HINGE.z) > DOOR_HINGE.radius + 0.23,
  'نقطة انتظار خارج قوس تأرجح الباب من مفصلته الحقيقية');
assert.ok(Math.hypot(BOARD_STAGING.x - DOOR_HINGE.x,
    BOARD_STAGING.z - DOOR_HINGE.z) > DOOR_HINGE.radius + 0.23,
  'نقطة التجمع خارج قوس الضلفة بهامش جسم كامل (12:57)');
assert.ok(Math.hypot(REAR_DOOR.x - DOOR_HINGE.x, REAR_DOOR.z - DOOR_HINGE.z)
    < DOOR_HINGE.radius,
  'نقطة الباب داخل القوس: عبور فقط لا وقوف ولا قفل عندها');
assert.ok(seatLeanForHeight(1.74) > seatLeanForHeight(1.52),
  'الأطول يميل أكثر تحت السقف');
/* انتظار وانتقالات 12:42 */
assert.equal(waitingPoseAt({ elapsed: 5, dist: 80, clear: true }).waveAmount, 0,
  'بعيد = مسح بلا تلويح');
assert.equal(waitingPoseAt({ elapsed: 5, dist: 10, clear: false }).waveAmount, 0,
  'بلا خط نظر = بلا تلويح');
assert.ok(waitingPoseAt({ elapsed: 5, dist: 10, clear: true }).waveAmount > 0.9,
  'قريب بخط نظر = تلويح مستمر');
assert.ok(Math.abs(waitingPoseAt({ elapsed: 1, dist: 80 }).scanYaw) <= 0.62,
  'مسح انتظار محدود');
assert.ok(Math.abs(turnTowardYaw(0, Math.PI, 1 / 60) - 1.4 / 60) < 1e-9,
  'لف جسم بسقف معدل');
/* 12:57: القعود يسبق العبور (الصعود واقفًا اخترق السقف) */
assert.equal(sitAmountFor('enter', 0.05), 0, 'دخول: بداية عند العتبة');
assert.ok(Math.abs(sitAmountFor('enter', 0.3) - 0.5) < 1e-9,
  'دخول: نصف قعود عند k=0.3 قبل العبور الأفقي');
assert.equal(sitAmountFor('enter', 0.55), 1, 'قعود كامل قبل اكتمال الانزلاق');
assert.equal(sitAmountFor('enter', 1), 1, 'دخول كامل = قعود كامل');
assert.equal(sitAmountFor('exit', 0.3), 1, 'خروج: ينزلق قاعدًا للباب أولًا');
assert.equal(sitAmountFor('exit', 1), 0, 'خروج كامل = وقوف');
for (let i = 0; i <= 60; i++) {
  const k = i / 60, k2 = Math.min(1, (i + 1) / 60);
  assert.ok(Math.abs(sitAmountFor('enter', k2) - sitAmountFor('enter', k)) < 0.06,
    'قفزة قعود دخول لكل فريم محدودة');
  assert.ok(Math.abs(sitAmountFor('exit', k2) - sitAmountFor('exit', k)) < 0.06,
    'قفزة قعود خروج لكل فريم محدودة');
}
/* ملف فرملة مشي الباب + وصول بلا قفزة + إيقاف بلا حركة */
assert.ok(Math.abs(walkSpeedForDist(1.45, 0.6) - 1.45) < 0.03, 'فرملة لا تبطئ مبكرًا');
assert.ok(walkSpeedForDist(1.45, 0.1) < 0.65, 'تهدئة قرب الهدف');
assert.equal(walkSpeedForDist(1.45, 0), 0.12, 'أرضية أخيرة لا تعلق الجسم');
assert.equal(walkSpeedForDist(NaN, NaN), 0.12, 'مدخل فاسد آمن');
for (const dt of [1 / 120, 1 / 60, 1 / 30]) {
  let q = { x: 0, z: 0, heading: Math.PI / 2 }, spd = 0, lastActual = 0, guard = 0;
  while (!q.done && guard++ < 2000) {
    const dist = Math.hypot(2 - q.x, q.z);
    spd += Math.max(-2.2 * dt, Math.min(1.6 * dt, walkSpeedForDist(1.45, dist) - spd));
    const before = q.x;
    q = walkStep(q, { x: 2, z: 0 }, dt, spd);
    lastActual = Math.min(spd, Math.abs(q.x - before) / dt);
  }
  assert.ok(q.done && lastActual < 0.35, `وصول ناعم عند dt=${dt}: ${lastActual}`);
}
const pausedStep = walkStep({ x: 0, z: 0, heading: 0 }, { x: 0.01, z: 0 }, 0);
assert.ok(pausedStep.x === 0 && pausedStep.heading === 0 && !pausedStep.done,
  'إيقاف dt=0: لا حركة ولا قفزة وجه ولا وصول وهمي');
/* حزام: جانب وخطوة وطقة عند العتبة المرئية فقط */
assert.equal(seatbeltSideForSeatX(0.45), -1, 'حزام قعدة يمين من الكتف الخارجي');
assert.equal(seatbeltSideForSeatX(-0.38), 1, 'حزام سواق شمال');
assert.equal(seatbeltSideForSeatX(0), 0, 'موضع صفري بلا حزام مخمّن');
assert.ok(Math.abs(seatbeltProgressStep(0, 1, 0.11) - 0.2) < 1e-9, 'ربط بمعدل 0.55ث');
assert.ok(Math.abs(seatbeltProgressStep(1, 0, 0.10) - 0.75) < 1e-9, 'فك بمعدل 0.40ث');
assert.equal(seatbeltBuckleClickDue(0.80, 0.83, 1), true, 'طقة عند عبور 0.82');
assert.equal(seatbeltBuckleClickDue(0.82, 0.90, 1), false, 'لا طقة بعد العتبة');
assert.equal(seatbeltBuckleClickDue(0.9, 0.5, 0), false, 'فك بلا طقة قفل');
console.log('round1257 transitions PASS');
assert.ok(rideRootYK('enter', 0.45) > 0.99 && rideRootYK('exit', 0.45) === 0,
  'ارتفاع جذر يسبق القعود ويتأخر عن الوقوف');
const cappedTurn = walkStep({ x: 0, z: 0, heading: 0 }, { x: 9, z: 0 }, 1 / 60);
assert.ok(Math.abs(cappedTurn.heading - 2.2 / 60) < 1e-9,
  'وجه مشي الباب بسقف دوران');
console.log('passenger-ride tests PASS');

/* جولة 13:12: ضمّ قدمين وانتظار بلا قفزات */
assert.ok(footTuckFor('enter', 0.6) > 0.8 && footTuckFor('enter', 1) < 0.05,
  'ضمّ دخول أثناء الانزلاق ويصفر عند القعود');
assert.ok(footTuckFor('exit', 0.15) > 0.5 && footTuckFor('exit', 1) < 0.05,
  'ضمّ خروج حتى زرع القدمين');
assert.ok(footTuckFor('bench', 0.5) > 0.9 && footTuckFor('bench', 0) === 0,
  'ضمّ زحف كنبة كامل منتصفه');
{
  const smoothed = waitingPoseAt({ elapsed: 1, dist: 80, clear: false, prevAmount: 1, dt: 1 / 60 });
  assert.ok(smoothed.waveAmount > 0.9, 'فقد خط النظر ينزّل الذراع متدرجًا لا قفزة');
  let halfFrozen = 0;
  for (let t = 0; t < 30; t += 0.25)
    if (Math.abs(waitingPoseAt({ elapsed: t, dist: 21, clear: true }).waveAmount - 0.5) < 0.05) halfFrozen++;
  assert.ok(halfFrozen <= 2, `لا نصف رفعة مجمّدة عند 21م (عبور عابر بس ${halfFrozen})`);
}
console.log('round1312 ride PASS');
