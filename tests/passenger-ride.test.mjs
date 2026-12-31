/* اختبارات راكب الكنبة ومشي الركوب/النزول (شهد). */
import assert from 'node:assert';
import { BACK_SEAT, DOOR_TIMING, REAR_DOOR, RIDE_WALK_SPEED,
  seatLeanForHeight, smooth01, taxiLocalToWorld,
  rearDoorSide, rearDoorPoint, walkStep, backSeatForSide, doorWaitPoint,
  waitingPoseAt, turnTowardYaw, sitAmountFor, rideRootYK }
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
assert.ok(Math.hypot(doorWaitPoint(1).x - 0.90, doorWaitPoint(1).z - 1.00) > 0.82,
  'نقطة انتظار خارج قوس تأرجح الباب');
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
assert.equal(sitAmountFor('enter', 0.3), 0, 'دخول: خطوة واقفًا قبل القعود');
assert.equal(sitAmountFor('enter', 1), 1, 'دخول كامل = قعود كامل');
assert.equal(sitAmountFor('exit', 1), 0, 'خروج كامل = وقوف');
assert.ok(rideRootYK('enter', 0.45) > 0.99 && rideRootYK('exit', 0.45) === 0,
  'ارتفاع جذر يسبق القعود ويتأخر عن الوقوف');
const cappedTurn = walkStep({ x: 0, z: 0, heading: 0 }, { x: 9, z: 0 }, 1 / 60);
assert.ok(Math.abs(cappedTurn.heading - 2.2 / 60) < 1e-9,
  'وجه مشي الباب بسقف دوران');
console.log('passenger-ride tests PASS');
