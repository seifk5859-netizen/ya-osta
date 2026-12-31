/* اختبارات راكب الكنبة ومشي الركوب/النزول (شهد). */
import assert from 'node:assert';
import { BACK_SEAT, REAR_DOOR, RIDE_WALK_SPEED, taxiLocalToWorld,
  rearDoorSide, rearDoorPoint, walkStep }
  from '../src/characters/passenger-ride.mjs';

const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;

/* القعدة على الكنبة الحقيقية وتحت السقف: حوض poseSit عند
 * seatHeight+0.11 فوق أصل المجموعة، والتاج فوق الحوض بنحو
 * (1.72-0.94)م بمقياس طول الراكب 1.74/1.72. */
assert.ok(BACK_SEAT.z > 0.78 && BACK_SEAT.z <= 0.86 && BACK_SEAT.y <= 0.16, 'القعدة لقدام ولتحت: مؤخرة الرأس لا تعبر مستوى الزجاج الخلفي');
assert.ok(Math.abs(BACK_SEAT.x) < 0.68, 'القعدة داخل عرض الكنبة');
const hipsY = BACK_SEAT.y + BACK_SEAT.seatHeight + 0.11;
assert.ok(Math.abs(hipsY - 0.58) < 0.01, 'حوض الراكب غائص 20مم زيادة مقابل خلوص الزجاج');
const crownY = hipsY + (1.726 - 0.94) * (1.74 / 1.72);
assert.ok(crownY < BACK_SEAT.roofY - 0.02, 'تاج أطول راكب تحت السقف بهامش');
assert.ok(hipsY < BACK_SEAT.cushionTopY, 'الغوص المعلن: الحوض تحت سطح الوسادة');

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

console.log('passenger-ride tests PASS');
